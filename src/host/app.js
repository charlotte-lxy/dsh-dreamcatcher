// 捕梦网宿主应用层：RPC 频道分发、SSE 广播、自动订阅定时器、代理/更新检测等
import os from 'node:os'
import {
  ensureDirs, enginePaths, engineStatus, readAppVersion, loadSettings,
  applySettingsPatch, effectiveDownloadDir, writeJsonAtomic, pickSettings,
} from './store.js'
import * as auth from './auth.js'
import * as bili from './bilibili.js'
import * as hanime from './hanime.js'
import * as ytdlp from './ytdlp.js'
import * as subs from './subscriptions.js'
import * as tagsMod from './tags.js'
import * as filesMod from './files.js'
import { TaskManager } from './tasks.js'
import { siteFetch, resolveProxyFor, clearSystemProxyCache } from './proxyFetch.js'
import { listSearchHistory, addSearchHistory, removeSearchHistory } from './searchHistory.js'

const CHANNELS = new Set([
  'app:version', 'settings:get', 'settings:set',
  'auth:status', 'auth:qrStart', 'auth:qrPoll', 'auth:importCookies', 'auth:logout',
  'proxy:test', 'video:probe', 'up:list', 'video:download', 'video:cancel',
  'tasks:list', 'tasks:clear', 'tasks:remove',
  'subs:list', 'subs:preview', 'subs:addPreview', 'subs:check', 'subs:compare',
  'subs:remove', 'subs:settings', 'subs:ignore', 'subs:unignore',
  'files:list', 'tags:tagAll', 'files:trash',
  'engine:update', 'update:check', 'folders:list',
  'history:list', 'history:add', 'history:remove',
])

export function detectSite(input) {
  let host = ''
  try { host = new URL(String(input || '').trim()).hostname.toLowerCase() } catch { return 'other' }
  if (!host) return 'other'
  if (host === 'bilibili.com' || host.endsWith('.bilibili.com') || host === 'b23.tv' || host === 'bili2233.cn') return 'bilibili'
  if (host === 'hanime1.me' || host.endsWith('.hanime1.me')) return 'hanime'
  if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be') return 'youtube'
  return 'other'
}

function normVer(v) {
  return String(v == null ? '' : v).trim().replace(/^v/i, '')
}

export function compareVersions(a, b) {
  const pa = normVer(a).split(/[.\-+_]/).filter(Boolean)
  const pb = normVer(b).split(/[.\-+_]/).filter(Boolean)
  const n = Math.max(pa.length, pb.length)
  for (let i = 0; i < n; i++) {
    const x = pa[i] === undefined ? '0' : pa[i]
    const y = pb[i] === undefined ? '0' : pb[i]
    const nx = /^\d+$/.test(x) ? Number(x) : null
    const ny = /^\d+$/.test(y) ? Number(y) : null
    if (nx !== null && ny !== null) {
      if (nx !== ny) return nx > ny ? 1 : -1
    } else if (x !== y) {
      return x > y ? 1 : -1
    }
  }
  return 0
}

function withTimeout(promise, ms, message) {
  let timer = null
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message || '请求超时')), ms)
    if (timer.unref) timer.unref()
  })
  return Promise.race([promise, timeout]).finally(() => { if (timer) clearTimeout(timer) })
}

function defaultUrlFor(site, id) {
  const sid = String(id || '')
  if (site === 'bilibili' && sid) return `https://www.bilibili.com/video/${sid}`
  if (site === 'hanime' && sid) return `https://hanime1.me/watch?v=${sid}`
  if (site === 'youtube' && sid) return `https://www.youtube.com/watch?v=${sid}`
  return ''
}

function errMsg(err) {
  return err && err.message ? String(err.message) : String(err == null ? '未知错误' : err)
}

const HALF_HOUR_MS = 30 * 60 * 1000

export class App {
  constructor() {
    this.paths = ensureDirs()
    this._settingsRaw = loadSettings(this.paths)
    this.sseClients = new Set()
    this._disposed = false
    this._subTimer = null
    this._heartbeat = null
    this._subBusy = false
    this._engineBusy = false
    this._tagBusy = false
    this.tasks = new TaskManager({
      paths: this.paths,
      getSettings: () => pickSettings(this._settingsRaw),
      broadcast: (channel, args) => this.broadcast(channel, args),
    })
    this._startHeartbeat()
    this._setupAutoSub()
  }

  // ------------------------------------------------------------------
  // 设置与目录
  // ------------------------------------------------------------------
  _settings() {
    return pickSettings(this._settingsRaw)
  }

  _downloadDir() {
    return effectiveDownloadDir(this.paths, this._settingsRaw)
  }

  _setupAutoSub() {
    if (this._subTimer) { clearInterval(this._subTimer); this._subTimer = null }
    if (this._disposed) return
    if (!this._settingsRaw.subAutoCheck) return
    const minutes = Math.max(5, Math.min(1440, Number(this._settingsRaw.subCheckInterval) || 60))
    const ms = minutes * 60 * 1000
    this._subTimer = setInterval(() => { this._runAutoSubTick() }, ms)
    if (this._subTimer.unref) this._subTimer.unref()
  }

  async _runAutoSubTick() {
    if (this._disposed || this._subBusy || !this._settingsRaw.subAutoCheck) return
    this._subBusy = true
    try {
      const found = await subs.autoCheckOnce({
        paths: this.paths,
        settings: this._settings(),
        root: this._downloadDir(),
        enqueueAutoDownload: async (sub, candidates) => this._enqueueAutoDownload(sub, candidates),
      })
      if (this._disposed) return
      if (found && Array.isArray(found.found) && found.found.length) {
        this.broadcast('subs:auto', { found: found.found })
      }
      this._broadcastSubs()
    } catch {
      // 自动检测一轮失败不打扰用户，下一轮继续
    } finally {
      this._subBusy = false
    }
  }

  async _enqueueAutoDownload(sub, candidates) {
    let enqueued = 0
    for (const v of candidates || []) {
      if (this._disposed) break
      try {
        const url = v.url || defaultUrlFor(sub.site, v.id)
        if (!url) continue
        this.tasks.enqueue({
          url,
          site: sub.site,
          id: String(v.id),
          title: v.title || '',
          uploader: v.subAuthor || sub.author || sub.name || '',
          thumbnail: v.thumb || '',
          duration: Number(v.duration) || 0,
        })
        enqueued += 1
      } catch {
        // 单条入队失败不影响其他条目
      }
    }
    return enqueued
  }

  // ------------------------------------------------------------------
  // SSE
  // ------------------------------------------------------------------
  _startHeartbeat() {
    this._heartbeat = setInterval(() => {
      for (const res of [...this.sseClients]) {
        try { res.write(': ping\n\n') } catch { this.sseClients.delete(res) }
      }
    }, 15000)
    if (this._heartbeat.unref) this._heartbeat.unref()
  }

  addSseClient(res) {
    this.sseClients.add(res)
    const cleanup = () => { this.sseClients.delete(res) }
    res.on('close', cleanup)
    res.on('error', cleanup)
  }

  broadcast(channel, args) {
    if (this._disposed) return
    let frame
    try { frame = 'data: ' + JSON.stringify({ channel, args: args === undefined ? null : args }) + '\n\n' } catch { return }
    for (const res of [...this.sseClients]) {
      try { res.write(frame) } catch { this.sseClients.delete(res) }
    }
  }

  _broadcastSubs() {
    try { this.broadcast('subs', subs.loadSubscriptions(this.paths)) } catch { /* ignore */ }
  }

  _broadcastTasks() {
    try { this.broadcast('tasks', this.tasks.list()) } catch { /* ignore */ }
  }

  // ------------------------------------------------------------------
  // 版本与更新
  // ------------------------------------------------------------------
  versionInfo() {
    const engines = enginePaths(this.paths)
    return {
      version: readAppVersion(),
      dataDir: this.paths.home,
      downloadDir: this._downloadDir(),
      engines: engineStatus(engines),
    }
  }

  async updateCheck() {
    const current = readAppVersion()
    const url = 'https://api.github.com/repos/charlotte-lxy/dsh-dreamcatcher/releases/latest'
    const fail = (message) => ({ current, latest: null, hasUpdate: false, url: null, error: String(message) })
    let res
    try {
      res = await fetch(url, {
        headers: { 'User-Agent': 'dsh-dreamcatcher/' + current, Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(10000),
      })
    } catch (err) {
      if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) return fail('检查更新超时，请稍后重试')
      return fail(`检查更新失败：${errMsg(err)}`)
    }
    if (!res.ok) return fail(`检查更新失败：HTTP ${res.status}`)
    let data
    try { data = await res.json() } catch { return fail('更新信息无法解析') }
    const latest = normVer(data && (data.tag_name || data.name)) || null
    if (!latest) return fail('更新信息缺少版本号')
    return {
      current,
      latest,
      hasUpdate: compareVersions(latest, current) > 0,
      url: (data && data.html_url) || null,
      notes: String((data && data.body) || '').slice(0, 4000),
    }
  }

  // ------------------------------------------------------------------
  // 代理测试
  // ------------------------------------------------------------------
  async _testEndpoint(url, settings, timeoutMs) {
    const started = Date.now()
    try {
      const res = await withTimeout(siteFetch(url, { settings, timeoutMs, headers: { Accept: '*/*' } }), timeoutMs + 1500, '请求超时')
      const status = res.status
      try { await res.arrayBuffer() } catch { /* ignore body errors */ }
      return { ok: !!res.ok, ms: Date.now() - started, status }
    } catch (err) {
      return { ok: false, ms: Date.now() - started, error: errMsg(err) }
    }
  }

  async proxyTest() {
    const settings = this._settings()
    let resolved = null
    try { resolved = (await resolveProxyFor('https://www.youtube.com/', settings)) || null } catch (err) {
      return {
        bilibili: await this._testEndpoint('https://api.bilibili.com/x/web-interface/nav', settings, 8000),
        youtube: { ok: false, ms: 0, error: errMsg(err) },
        resolved: null,
      }
    }
    const [bilibili, youtube] = await Promise.all([
      this._testEndpoint('https://api.bilibili.com/x/web-interface/nav', settings, 8000),
      this._testEndpoint('https://www.youtube.com/generate_204', settings, 8000),
    ])
    return { bilibili, youtube, resolved }
  }

  // ------------------------------------------------------------------
  // 视频探测
  // ------------------------------------------------------------------
  async probe(args) {
    const input = String(args.url || '').trim()
    if (!input) throw new Error('请输入视频链接')
    if (!/^https?:\/\//i.test(input)) throw new Error('请输入以 http(s):// 开头的有效视频链接')
    const settings = this._settings()
    let url = input
    let site = detectSite(url)
    if (site === 'bilibili') {
      let resolvedUrl = url
      try { resolvedUrl = await bili.resolveShortUrl(url) } catch (err) { throw new Error(errMsg(err)) }
      const finalHost = (() => { try { return new URL(resolvedUrl).hostname.toLowerCase() } catch { return '' } })()
      if (finalHost === 'space.bilibili.com' || bili.parseMid(resolvedUrl)) {
        throw new Error('这是 UP 主空间链接，请使用「UP 主」列表查看视频，或到「订阅」中添加该 UP 主')
      }
      url = resolvedUrl
    }
    if (site === 'hanime') {
      return await hanime.probe(url, { settings })
    }
    return await this._probeYtDlp(url, site, settings)
  }

  async _probeYtDlp(url, site, settings) {
    const cookieFile = site === 'bilibili' && auth.hasSessionCookie(this.paths) ? this.paths.cookieFile : undefined
    let info
    try {
      info = await ytdlp.ytDlpInfo(url, { paths: this.paths, settings, cookieFile })
    } catch (err) {
      const msg = errMsg(err)
      if (msg.includes(ytdlp.ENGINE_MISSING_MESSAGE)) throw new Error(ytdlp.ENGINE_MISSING_MESSAGE)
      const joined = msg + ' ' + String(err && err.stderr ? err.stderr : '')
      if (site === 'bilibili' && /充电|upower|charging|仅.*会员|大会员/i.test(joined)) {
        throw new Error('该视频为充电专属（或需要大会员），当前账号无法获取完整内容，请在「设置 → 账号」登录已充电的账号后重试')
      }
      if (/需要登录|请登录|登录后|login required|sign in|cookies/i.test(joined) || (site === 'bilibili' && /SESSDATA|未登录/i.test(joined))) {
        throw new Error('获取视频信息需要登录：请先在「设置 → 账号」扫码登录 B 站账号后重试')
      }
      throw new Error(msg)
    }
    const warnings = []
    let upowerExclusive = false
    if (site === 'bilibili') {
      const bvid = (() => {
        const m = String(info.id || '').match(/BV[0-9A-Za-z]{10}/)
        if (m) return m[0]
        const u = String(info.webpage_url || info.original_url || url).match(/BV[0-9A-Za-z]{10}/)
        return u ? u[0] : ''
      })()
      if (bvid) {
        try {
          const up = await bili.checkUpower(bvid, { paths: this.paths })
          upowerExclusive = !!(up && up.upowerExclusive)
        } catch { upowerExclusive = false }
        if (upowerExclusive) warnings.push('该视频为充电专属，未充电账号可能只能看到试看片段')
      }
    }
    const formats = ytdlp.toClientFormats(info)
    const out = {
      site,
      id: String(info.id || ''),
      title: String(info.title || ''),
      uploader: String(info.uploader || info.channel || info.creator || (info.uploader_id != null ? info.uploader_id : '') || ''),
      duration: Number(info.duration) || 0,
      thumbnail: String(info.thumbnail || ''),
      webpage_url: String(info.webpage_url || info.original_url || url),
      tags: Array.isArray(info.tags) ? info.tags.map((t) => String(t)) : [],
      warnings,
      formats,
    }
    if (site === 'bilibili') out.upowerExclusive = upowerExclusive
    return out
  }

  // ------------------------------------------------------------------
  // 下载任务
  // ------------------------------------------------------------------
  async enqueueDownload(args) {
    const url = String(args.url || '').trim()
    const id = args.id != null ? String(args.id) : ''
    let site = String(args.site || '').trim()
    const validSites = ['bilibili', 'hanime', 'youtube', 'other']
    if (site && !validSites.includes(site)) throw new Error('不支持的站点类型：' + site)
    if (!url && !id) throw new Error('缺少视频链接')
    if (!site) site = url ? detectSite(url) : 'other'
    const finalUrl = url || defaultUrlFor(site, id)
    if (!finalUrl) throw new Error('缺少视频链接')
    if (!/^https?:\/\//i.test(finalUrl)) throw new Error('请输入以 http(s):// 开头的有效视频链接')
    const spec = {
      url: finalUrl,
      site,
      id,
      title: args.title != null ? String(args.title) : '',
      uploader: args.uploader != null ? String(args.uploader) : '',
      thumbnail: args.thumbnail != null ? String(args.thumbnail) : '',
      duration: Number(args.duration) || 0,
      audioOnly: !!args.audioOnly,
      format: args.format != null && String(args.format).trim() ? String(args.format).trim() : undefined,
      maxHeight: args.maxHeight != null && args.maxHeight !== '' ? Number(args.maxHeight) : undefined,
    }
    if (spec.maxHeight !== undefined && (!Number.isFinite(spec.maxHeight) || spec.maxHeight <= 0)) throw new Error('最高分辨率参数无效')
    // 点下载时先确认视频仍然存在、接口能连通：B 站用视频详情接口轻量检查（对 UP 主列表/搜索记录里的缓存条目同样生效）；
    // 稿件已下架/删除时给出明确提示并且不入队；连不上或接口异常时也中止并说明原因。
    if (site === 'bilibili') {
      const m = `${id} ${finalUrl}`.match(/BV[0-9A-Za-z]{10}/)
      if (m) {
        let chk
        try {
          chk = await bili.checkVideoAvailable(m[0], { paths: this.paths })
        } catch (err) {
          throw new Error(`下载前无法连接或确认视频状态，未加入下载队列：${errMsg(err)}`)
        }
        if (chk && chk.available === false) {
          throw new Error(`视频可能已下架或已消失，无法下载（${chk.message || m[0]}）`)
        }
      }
    }
    return this.tasks.enqueue(spec)
  }

  // ------------------------------------------------------------------
  // 标签与文件
  // ------------------------------------------------------------------
  async tagAll() {
    if (this._tagBusy) throw new Error('标签批量获取正在进行中，请稍候')
    this._tagBusy = true
    try {
      const out = await tagsMod.tagAll({ paths: this.paths, settings: this._settings(), root: this._downloadDir() })
      const result = out.result
      this.broadcast('auto:tag', result)
      return result
    } finally {
      this._tagBusy = false
    }
  }

  // ------------------------------------------------------------------
  // 引擎更新
  // ------------------------------------------------------------------
  async updateEngines(args) {
    const engine = args.engine == null ? 'all' : String(args.engine)
    if (!['yt-dlp', 'ffmpeg', 'all'].includes(engine)) throw new Error('engine 仅支持 yt-dlp、ffmpeg 或 all')
    if (this._engineBusy) throw new Error('引擎正在更新中，请稍候')
    this._engineBusy = true
    try {
      return await ytdlp.updateEngines(this.paths, this._settingsRaw, engine, (ev) => {
        this.broadcast('engine:progress', ev)
      })
    } finally {
      this._engineBusy = false
    }
  }

  // ------------------------------------------------------------------
  // 频道分发
  // ------------------------------------------------------------------
  async handle(channel, args) {
    const settings = this._settings()
    switch (channel) {
      case 'app:version': return this.versionInfo()
      case 'settings:get': return settings
      case 'settings:set': {
        const next = applySettingsPatch(this._settingsRaw, args)
        writeJsonAtomic(this.paths.settingsFile, next)
        this._settingsRaw = loadSettings(this.paths)
        clearSystemProxyCache()
        this._setupAutoSub()
        return this._settings()
      }
      case 'auth:status': return await auth.authStatus(this.paths)
      case 'auth:qrStart': return await auth.qrStart()
      case 'auth:qrPoll': {
        const key = String(args.key || '').trim()
        if (!key) throw new Error('缺少二维码 key')
        return await auth.qrPoll(this.paths, key)
      }
      case 'auth:importCookies': return await auth.importCookies(this.paths, String(args.cookie || ''))
      case 'auth:logout': return await auth.logout(this.paths)
      case 'proxy:test': return await this.proxyTest()
      case 'video:probe': return await this.probe(args)
      case 'up:list': {
        const url = String(args.url || '').trim()
        if (!url) throw new Error('请输入 UP 主空间链接')
        return await bili.listUpVideos(url, { paths: this.paths, settings })
      }
      case 'video:download': return await this.enqueueDownload(args)
      case 'video:cancel': return this.tasks.cancel(String(args.id || ''))
      case 'tasks:list': return this.tasks.list()
      case 'tasks:clear': return this.tasks.clearFinished()
      case 'tasks:remove': return this.tasks.remove(String(args.id || ''))
      case 'subs:list': return subs.loadSubscriptions(this.paths)
      case 'subs:preview': {
        const url = String(args.url || '').trim()
        if (!url) throw new Error('请输入订阅链接')
        return await subs.previewSubscription(url, { paths: this.paths, settings, root: this._downloadDir() })
      }
      case 'subs:addPreview': {
        const url = String(args.url || '').trim()
        if (!url) throw new Error('请输入订阅链接')
        const res = await subs.addPreviewSubscription(url, args.name, { paths: this.paths, settings, root: this._downloadDir() })
        this._broadcastSubs()
        return res
      }
      case 'subs:check': {
        const res = await subs.checkSubscription(String(args.key || ''), { paths: this.paths, settings, root: this._downloadDir() })
        this._broadcastSubs()
        return res
      }
      case 'subs:compare': {
        return await subs.compareSubscription(String(args.key || ''), { paths: this.paths, settings, root: this._downloadDir() })
      }
      case 'subs:remove': {
        const res = subs.removeSubscription(this.paths, String(args.key || ''))
        this._broadcastSubs()
        return res
      }
      case 'subs:settings': {
        const patch = {}
        for (const k of ['name', 'filter', 'latestOnly', 'autoDownload']) {
          if (Object.prototype.hasOwnProperty.call(args, k) && args[k] !== undefined) patch[k] = args[k]
        }
        const sub = subs.updateSubscriptionSettings(this.paths, String(args.key || ''), patch)
        this._broadcastSubs()
        return sub
      }
      case 'subs:ignore': {
        const ids = Array.isArray(args.ids) ? args.ids.map((x) => String(x)) : []
        const sub = subs.ignoreSubscriptionVideos(this.paths, String(args.key || ''), ids)
        this._broadcastSubs()
        return sub
      }
      case 'subs:unignore': {
        const ids = Array.isArray(args.ids) ? args.ids.map((x) => String(x)) : []
        const sub = subs.unignoreSubscriptionVideos(this.paths, String(args.key || ''), ids)
        this._broadcastSubs()
        return sub
      }
      case 'files:list': return filesMod.listFiles(this._downloadDir(), this.paths)
      case 'tags:tagAll': return await this.tagAll()
      case 'files:trash': {
        const target = String(args.path || '').trim()
        if (!target) throw new Error('缺少要删除的文件路径')
        return filesMod.trashFile(this._downloadDir(), target, this.paths)
      }
      case 'engine:update': return await this.updateEngines(args)
      case 'update:check': return await this.updateCheck()
      case 'folders:list': return filesMod.listFolders(args.path != null && String(args.path).trim() ? String(args.path) : os.homedir())
      case 'history:list': return listSearchHistory(this.paths)
      case 'history:add': return addSearchHistory(this.paths, String(args.type || ''), args.url, args.meta)
      case 'history:remove': return removeSearchHistory(this.paths, String(args.type || ''), args.url)
      default:
        throw new Error('未知频道：' + String(channel))
    }
  }

  async rpc(payload) {
    try {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('请求体必须为 JSON 对象')
      const channel = typeof payload.channel === 'string' ? payload.channel : ''
      if (!channel) throw new Error('缺少 channel 参数')
      if (!CHANNELS.has(channel)) throw new Error('未知频道：' + channel)
      let args = payload.args
      if (args === undefined || args === null) args = {}
      if (typeof args !== 'object' || Array.isArray(args)) throw new Error('args 必须为对象')
      const result = await this.handle(channel, args)
      return { ok: true, result: result === undefined ? null : result }
    } catch (err) {
      return { ok: false, error: { message: errMsg(err) || '未知错误' } }
    }
  }

  dispose() {
    if (this._disposed) return
    this._disposed = true
    if (this._subTimer) { clearInterval(this._subTimer); this._subTimer = null }
    if (this._heartbeat) { clearInterval(this._heartbeat); this._heartbeat = null }
    for (const res of [...this.sseClients]) {
      try { res.end() } catch { /* ignore */ }
    }
    this.sseClients.clear()
    try { this.tasks.dispose() } catch { /* ignore */ }
  }
}

let singleton = null

export function getApp() {
  if (!singleton || singleton._disposed) singleton = new App()
  return singleton
}

export function releaseApp() {
  if (!singleton) return
  const current = singleton
  singleton = null
  try { current.dispose() } catch { /* ignore */ }
}

export { HALF_HOUR_MS }
