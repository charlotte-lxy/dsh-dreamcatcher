// 下载任务队列：并发调度、进度解析、取消、持久化与完成后处理
import fs from 'node:fs'
import path from 'node:path'
import { spawn, execFile } from 'node:child_process'
import { enginePaths, writeJsonAtomic, loadArrayFile, effectiveDownloadDir } from './store.js'
import { explainYtDlpError, formatFromInfo, ytdlpProxyFor, assertYtDlp, runYtDlp } from './ytdlp.js'
import { streamDownload } from './proxyFetch.js'
import * as hanime from './hanime.js'
import { UA } from './auth.js'
import { detectMedia, fetchTagsFor, loadTagStore, tagsForFile, saveTagStore, normalizeTagNames } from './tags.js'
import { loadSubscriptions } from './subscriptions.js'

const SITE_SET = ['bilibili', 'hanime', 'youtube', 'other']
const ACTIVE = new Set(['queued', 'downloading'])
const KNOWN_STATUS = new Set(['queued', 'downloading', 'done', 'failed', 'canceled', 'interrupted'])

function str(v) {
  return typeof v === 'string' ? v : (v == null ? '' : String(v))
}

function clampNum(n, min, max) {
  const v = Number(n)
  if (!Number.isFinite(v)) return min
  return Math.min(max, Math.max(min, v))
}

function makeTaskId() {
  return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

function inferSite(url) {
  let host = ''
  try { host = new URL(url).hostname.toLowerCase() } catch { return 'other' }
  if (host === 'bilibili.com' || host.endsWith('.bilibili.com') || host === 'b23.tv' || host.endsWith('.b23.tv') || host.endsWith('bilivideo.com')) return 'bilibili'
  if (host === 'hanime1.me' || host.endsWith('.hanime1.me')) return 'hanime'
  if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be') return 'youtube'
  return 'other'
}

function videoIdFromUrl(url, site) {
  const s = String(url || '')
  if (site === 'bilibili') {
    const m = s.match(/\b(BV[0-9A-Za-z]{10})\b/)
    if (m) return m[1]
    const av = s.match(/\/video\/av(\d+)/i)
    if (av) return 'av' + av[1]
    return ''
  }
  if (site === 'hanime') return hanime.parseId(s) || ''
  if (site === 'youtube') {
    const m = s.match(/[?&]v=([A-Za-z0-9_-]{11})/) || s.match(/youtu\.be\/([A-Za-z0-9_-]{11})/) || s.match(/\/shorts\/([A-Za-z0-9_-]{11})/)
    return m ? m[1] : ''
  }
  return ''
}

function normalizeStoredTask(raw) {
  const t = raw && typeof raw === 'object' ? raw : {}
  const status = KNOWN_STATUS.has(t.status) ? t.status : 'failed'
  const interrupted = status === 'queued' || status === 'downloading' || status === 'running'
  return {
    id: typeof t.id === 'string' && t.id ? t.id : makeTaskId(),
    url: str(t.url),
    site: SITE_SET.includes(t.site) ? t.site : 'other',
    title: str(t.title),
    uploader: str(t.uploader),
    thumbnail: str(t.thumbnail),
    status: interrupted ? 'interrupted' : status,
    percent: interrupted ? clampNum(t.percent, 0, 100) : clampNum(t.percent, 0, 100),
    speed: 0,
    eta: null,
    bytes: Math.max(0, Number(t.bytes) || 0),
    total: Math.max(0, Number(t.total) || 0),
    filename: str(t.filename),
    error: interrupted ? '上次下载被中断，可重新下载' : str(t.error),
    warning: str(t.warning),
    audioOnly: !!t.audioOnly,
    format: str(t.format),
    maxHeight: Math.max(0, Number(t.maxHeight) || 0),
    duration: Math.max(0, Number(t.duration) || 0),
    videoId: str(t.videoId),
    subKey: str(t.subKey),
    created: Number(t.created) > 0 ? Number(t.created) : Date.now(),
    updated: Date.now(),
  }
}

function publicTask(t) {
  return {
    id: t.id,
    url: t.url,
    site: t.site,
    title: t.title,
    uploader: t.uploader,
    thumbnail: t.thumbnail,
    status: t.status,
    percent: t.percent,
    speed: t.speed,
    eta: t.eta,
    bytes: t.bytes,
    total: t.total,
    filename: t.filename,
    error: t.error,
    warning: t.warning,
    audioOnly: t.audioOnly,
    format: t.format,
    maxHeight: t.maxHeight,
    duration: t.duration,
    videoId: t.videoId,
    subKey: t.subKey,
    created: t.created,
    updated: t.updated,
  }
}

function parseClock(text) {
  const s = String(text || '').trim()
  if (!/^\d+(?::\d+){1,2}$/.test(s)) return NaN
  const parts = s.split(':').map(Number)
  let sec = 0
  for (const p of parts) sec = sec * 60 + p
  return sec
}

function parseHumanSize(value, unit) {
  const n = Number(value)
  if (!Number.isFinite(n)) return NaN
  const u = String(unit || '').toUpperCase()
  const mul = u.startsWith('T') ? 1024 ** 4 : u.startsWith('G') ? 1024 ** 3 : u.startsWith('M') ? 1024 ** 2 : u.startsWith('K') ? 1024 : 1
  return n * mul
}

// 旧式进度行：`[download]  12.3% of ~ 100.00MiB at 1.23MiB/s ETA 00:10`
function parseLegacyProgressLine(line) {
  const m = line.match(/^\[download\]\s+(\d+(?:\.\d+)?)%\s+of\s+~?\s*([\d.]+)\s*([KMGT]?i?B)(?:\s+at\s+([\d.]+)\s*([KMGT]?i?B)\/s)?/)
  if (!m) return null
  const percent = Number(m[1])
  const total = parseHumanSize(m[2], m[3])
  const speed = m[4] ? parseHumanSize(m[4], m[5]) : NaN
  const em = line.match(/ETA\s+(\d+(?::\d+){1,2})/)
  const eta = em ? parseClock(em[1]) : NaN
  return { percent, total, speed, eta, bytes: Number.isFinite(total) ? Math.round(total * percent / 100) : NaN }
}

function makeLineSplitter(onLine) {
  let buf = ''
  return {
    push(chunk) {
      buf += String(chunk)
      let idx
      while ((idx = buf.search(/\r\n|\n|\r/)) >= 0) {
        const line = buf.slice(0, idx)
        buf = buf.slice(idx + (buf[idx] === '\r' && buf[idx + 1] === '\n' ? 2 : 1))
        if (line.trim()) onLine(line)
      }
      if (buf.length > 1024 * 1024) buf = buf.slice(-4096)
    },
    flush() {
      const rest = buf
      buf = ''
      if (rest.trim()) onLine(rest)
    },
  }
}

function scanRecentFiles(root, since) {
  const out = []
  const maxDepth = 4
  function walk(dir, depth) {
    if (depth > maxDepth) return
    let entries = []
    try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const ent of entries) {
      const full = path.join(dir, ent.name)
      if (ent.isDirectory()) { walk(full, depth + 1); continue }
      if (!ent.isFile()) continue
      const ext = path.extname(ent.name).toLowerCase()
      if (!['.mp4', '.mkv', '.webm', '.flv', '.mov', '.avi', '.ts', '.m4v', '.mp3', '.m4a', '.wav', '.flac', '.ogg', '.opus', '.aac'].includes(ext)) continue
      let st
      try { st = fs.statSync(full) } catch { continue }
      if (st.mtimeMs >= since - 5000 && st.size > 0) out.push({ file: full, mtime: st.mtimeMs, size: st.size })
    }
  }
  walk(root, 0)
  out.sort((a, b) => b.mtime - a.mtime)
  return out
}

function probeDuration(ffmpegPath, file) {
  return new Promise((resolve) => {
    let done = false
    const finish = (v) => { if (!done) { done = true; resolve(v) } }
    try {
      const child = execFile(ffmpegPath, ['-hide_banner', '-i', file], { timeout: 20000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
        const text = String(stderr || '') + String(stdout || '')
        const m = text.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
        if (!m) return finish(null)
        finish(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]))
      })
      child.on('error', () => finish(null))
      const t = setTimeout(() => { try { child.kill() } catch { /* ignore */ } finish(null) }, 25000)
      if (t.unref) t.unref()
    } catch {
      finish(null)
    }
  })
}

export class TaskManager {
  constructor(opts = {}) {
    this.paths = opts.paths
    this.getSettings = typeof opts.getSettings === 'function' ? opts.getSettings : () => opts.settings || {}
    this.broadcast = typeof opts.broadcast === 'function' ? opts.broadcast : () => {}
    this.onDownloadDone = typeof opts.onDownloadDone === 'function' ? opts.onDownloadDone : null
    this.tasks = []
    this.runtime = new Map()
    this._idleWaiters = []
    this._disposed = false
    this._progressDirty = false
    this._progressTimer = null
    this._loadHistory()
    this._progressTimer = setInterval(() => {
      if (this._progressDirty && !this._disposed) {
        this._progressDirty = false
        this._emit()
      }
    }, 700)
    if (this._progressTimer.unref) this._progressTimer.unref()
  }

  _loadHistory() {
    let list = []
    try { list = loadArrayFile(this.paths.historyFile) } catch { list = [] }
    const seen = new Set()
    const out = []
    for (const raw of Array.isArray(list) ? list : []) {
      const t = normalizeStoredTask(raw)
      if (seen.has(t.id)) continue
      seen.add(t.id)
      out.push(t)
    }
    // 保持“最新在前”的顺序
    out.sort((a, b) => b.created - a.created)
    let cut = 0
    const kept = []
    for (const t of out) {
      if (ACTIVE.has(t.status)) { kept.push(t); continue }
      if (cut < 50) { kept.push(t); cut += 1 }
    }
    this.tasks = kept
    if (kept.length !== (Array.isArray(list) ? list.length : 0) || kept.some((t) => t.status === 'interrupted')) {
      this._persist()
    }
  }

  _persist() {
    try {
      const dir = path.dirname(this.paths.historyFile)
      fs.mkdirSync(dir, { recursive: true })
      writeJsonAtomic(this.paths.historyFile, this.tasks.map(publicTask))
    } catch { /* 持久化失败不影响下载 */ }
  }

  _hasActive() {
    return this.tasks.some((t) => ACTIVE.has(t.status))
  }

  _emit() {
    try { this.broadcast('tasks', this.list()) } catch { /* ignore */ }
    if (!this._hasActive() && this._idleWaiters.length) {
      const ws = this._idleWaiters.splice(0)
      for (const w of ws) { try { w() } catch { /* ignore */ } }
    }
  }

  list() {
    return this.tasks.map(publicTask)
  }

  _trimFinished() {
    const kept = []
    let finished = 0
    for (const t of this.tasks) {
      if (ACTIVE.has(t.status)) { kept.push(t); continue }
      if (finished < 50) { kept.push(t); finished += 1 }
    }
    this.tasks = kept
  }

  enqueue(rawSpec = {}) {
    if (this._disposed) throw new Error('插件已卸载，无法创建下载任务')
    const spec = rawSpec && typeof rawSpec === 'object' ? rawSpec : {}
    let url = typeof spec.url === 'string' ? spec.url.trim() : ''
    const siteHint = typeof spec.site === 'string' ? spec.site.trim().toLowerCase() : ''
    const site0 = SITE_SET.includes(siteHint) ? siteHint : ''
    const specId = spec.id == null ? '' : String(spec.id).trim()
    if (!url && specId) {
      if (site0 === 'bilibili' || (!site0 && /^BV[0-9A-Za-z]{10}$/.test(specId))) url = `https://www.bilibili.com/video/${specId}`
      else if (site0 === 'hanime' || (!site0 && /^\d{3,10}$/.test(specId))) url = `https://hanime1.me/watch?v=${specId}`
      else if (site0 === 'youtube' || (!site0 && /^[A-Za-z0-9_-]{11}$/.test(specId))) url = `https://www.youtube.com/watch?v=${specId}`
    }
    if (!url) throw new Error('缺少视频链接')
    if (!/^https?:\/\//i.test(url)) throw new Error('视频链接必须以 http:// 或 https:// 开头')
    const site = site0 || inferSite(url)
    const audioOnly = !!spec.audioOnly
    const format = typeof spec.format === 'string' ? spec.format.trim() : ''
    const maxHeight = Math.min(4320, Math.max(0, Math.round(Number(spec.maxHeight) || 0)))
    const videoId = (site === 'bilibili' || site === 'hanime' || site === 'youtube' ? videoIdFromUrl(url, site) : '') || (site === 'bilibili' || site === 'hanime' || site === 'youtube' ? specId : '')
    const now = Date.now()
    const task = {
      id: makeTaskId(),
      url,
      site,
      title: str(spec.title),
      uploader: str(spec.uploader),
      thumbnail: str(spec.thumbnail),
      status: 'queued',
      percent: 0,
      speed: 0,
      eta: null,
      bytes: 0,
      total: 0,
      filename: '',
      error: '',
      warning: '',
      audioOnly,
      format,
      maxHeight,
      duration: Math.max(0, Number(spec.duration) || 0),
      videoId,
      subKey: str(spec.subKey),
      created: now,
      updated: now,
    }
    this.runtime.set(task.id, {
      child: null, pid: null, abort: null, cancelRequested: false,
      filePath: '', startedAt: now, lastT: 0, lastB: 0,
    })
    this.tasks.unshift(task)
    this._trimFinished()
    this._persist()
    this._pump()
    this._emit()
    return { taskId: task.id, task: publicTask(task) }
  }

  _pump() {
    if (this._disposed) return
    const settings = this.getSettings() || {}
    const limit = Math.min(10, Math.max(1, Math.round(Number(settings.concurrency) || 2)))
    let active = this.tasks.filter((t) => t.status === 'downloading').length
    const queued = this.tasks.filter((t) => t.status === 'queued').sort((a, b) => a.created - b.created)
    for (const task of queued) {
      if (active >= limit || this._disposed) break
      const rt = this.runtime.get(task.id)
      if (!rt) continue
      active += 1
      task.status = 'downloading'
      task.updated = Date.now()
      task.speed = 0
      task.eta = null
      rt.startedAt = task.updated
      this._persist()
      this._run(task, rt).catch(() => { /* _run 内部已处理 */ })
    }
  }

  async _run(task, rt) {
    const settings = this.getSettings() || {}
    let error = null
    try {
      if (task.site === 'hanime') await this._runHanime(task, rt, settings)
      else await this._runYtDlp(task, rt, settings)
    } catch (err) {
      error = err && err.message ? err.message : String(err)
    }
    if (!error && !rt.cancelRequested && !this._disposed) {
      try { await this._afterSuccess(task, settings) } catch { /* 后处理失败不影响下载结果 */ }
    }
    this._finish(task, rt, error)
  }

  _finish(task, rt, error) {
    if (this.runtime.get(task.id) === rt) this.runtime.delete(task.id)
    const exists = this.tasks.includes(task)
    if (!exists) {
      // 任务已被用户移除：只做收尾
      this._pump()
      return
    }
    const now = Date.now()
    task.updated = now
    task.speed = 0
    task.eta = null
    const wasCanceled = rt.cancelRequested || task.status === 'canceled'
    if (this._disposed) {
      if (task.status === 'downloading' || task.status === 'queued') {
        task.status = 'interrupted'
        task.error = '插件已卸载或被重载，下载被中断'
      }
    } else if (wasCanceled) {
      task.status = 'canceled'
      task.error = ''
    } else if (error) {
      task.status = 'failed'
      task.error = error
    } else {
      task.status = 'done'
      task.percent = 100
      task.error = ''
    }
    this._trimFinished()
    this._persist()
    this._emit()
    this._pump()
    if (task.status === 'done' && task.filename && this.onDownloadDone) {
      try { this.onDownloadDone(publicTask(task), this.getSettings() || {}) } catch { /* 后处理通知失败不影响任务 */ }
    }
  }

  _applyProgress(task, rt, p) {
    if (!task || !rt || rt.cancelRequested) return
    const now = Date.now()
    let { bytes, total, speed, eta } = p || {}
    const b = Number(bytes)
    if (Number.isFinite(b) && b >= 0) {
      const prevBytes = rt.lastB || 0
      const prevT = rt.lastT || 0
      if ((!Number.isFinite(speed) || speed <= 0) && prevT && now > prevT && b >= prevBytes) {
        speed = (b - prevBytes) / ((now - prevT) / 1000)
      }
      rt.lastT = now
      rt.lastB = b
      task.bytes = b
    }
    const tot = Number(total)
    if (Number.isFinite(tot) && tot > 0) task.total = tot
    if (task.total > 0 && task.bytes > 0) {
      const pct = Math.min(100, Math.floor(task.bytes / task.total * 100))
      if (pct > task.percent) task.percent = pct
    }
    const sp = Number(speed)
    task.speed = Number.isFinite(sp) && sp > 0 ? Math.round(sp) : 0
    const et = Number(eta)
    task.eta = Number.isFinite(et) && et >= 0 ? Math.round(et) : (task.total > 0 && task.speed > 0 ? Math.max(0, Math.round((task.total - task.bytes) / task.speed)) : null)
    task.updated = now
    this._progressDirty = true
  }

  async _runYtDlp(task, rt, settings) {
    const paths = this.paths
    assertYtDlp(paths)
    const outDir = effectiveDownloadDir(paths, settings)
    fs.mkdirSync(outDir, { recursive: true })
    const proxy = await ytdlpProxyFor(task.url, settings)
    if (rt.cancelRequested) return
    const { ffmpegPath } = enginePaths(paths)
    const hasFfmpeg = !!ffmpegPath && fs.existsSync(ffmpegPath)
    const fmt = formatFromInfo(null, { audioOnly: task.audioOnly, format: task.format, maxHeight: task.maxHeight })
    const template = path.join(outDir, '%(uploader).60B', '%(uploader).60B_%(upload_date>%Y-%m-%d)s_%(title).120B [%(id)s].%(ext)s')
    const progressTemplate = 'download:__DC_PROGRESS__ %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s %(progress.speed)s %(progress.eta)s'
    const args = [
      '--no-warnings', '--no-playlist', '--newline', '--no-colors', '--windows-filenames',
      '--progress-template', progressTemplate,
      '--print', 'after_move:__DC_FILE__%(filepath)s',
      '--no-simulate',
      '-f', fmt,
      '-o', template,
    ]
    if (proxy) args.push('--proxy', proxy)
    if (task.site === 'bilibili') {
      try {
        if (fs.existsSync(paths.cookieFile) && fs.readFileSync(paths.cookieFile, 'utf8').trim()) args.push('--cookies', paths.cookieFile)
      } catch { /* ignore */ }
    }
    if (task.audioOnly) args.push('--extract-audio', '--audio-format', 'mp3', '--audio-quality', '0')
    if (hasFfmpeg) args.push('--ffmpeg-location', ffmpegPath)
    const maxSpeed = Number(settings.maxSpeed)
    if (Number.isFinite(maxSpeed) && maxSpeed > 0) args.push('--limit-rate', `${Math.round(maxSpeed)}K`)
    args.push('--', task.url)

    let lastMerged = ''
    const onLine = (rawLine) => {
      const line = String(rawLine).trim()
      if (!line) return
      if (line.startsWith('__DC_FILE__')) {
        rt.filePath = line.slice('__DC_FILE__'.length).trim()
        return
      }
      if (line.startsWith('__DC_PROGRESS__')) {
        const parts = line.slice('__DC_PROGRESS__'.length).trim().split(/\s+/)
        const num = (v) => (v === undefined || v === 'NA' || v === 'None' || v === 'N/A' ? NaN : Number(v))
        const bytes = num(parts[0])
        const total = Number.isFinite(num(parts[1])) && num(parts[1]) > 0 ? num(parts[1]) : num(parts[2])
        this._applyProgress(task, rt, { bytes, total, speed: num(parts[3]), eta: num(parts[4]) })
        return
      }
      const legacy = parseLegacyProgressLine(line)
      if (legacy) {
        this._applyProgress(task, rt, { bytes: legacy.bytes, total: legacy.total, speed: legacy.speed, eta: legacy.eta })
        return
      }
      if (/^\[(?:Merger|ExtractAudio|VideoConvertor|VideoRemuxer)\]/.test(line)) {
        const mm = line.match(/(?:Merging formats into|Destination:|creating file)\s+"?([^"]+?)"?$/)
        if (mm) lastMerged = mm[1]
      }
    }
    const outSplit = makeLineSplitter(onLine)
    const errSplit = makeLineSplitter(onLine)
    const res = await runYtDlp(paths, args, {
      onSpawn: (child) => { rt.child = child; rt.pid = child.pid || null },
      onStdout: (chunk) => outSplit.push(chunk),
      onStderr: (chunk) => errSplit.push(chunk),
    })
    outSplit.flush()
    errSplit.flush()
    rt.child = null
    if (rt.cancelRequested) return
    if (res.code !== 0) {
      throw new Error(explainYtDlpError(res.stderr, '下载失败'))
    }
    let file = rt.filePath || lastMerged
    if (file && !fs.existsSync(file)) {
      const candidates = [file, path.resolve(file), path.resolve(outDir, file)]
      const found = candidates.find((p) => { try { return fs.existsSync(p) } catch { return false } })
      if (found) file = found
    }
    if (!file || !fs.existsSync(file)) {
      const recent = scanRecentFiles(outDir, rt.startedAt || task.created)
      if (recent.length) file = recent[0].file
    }
    if (!file) throw new Error('下载完成但无法定位输出文件')
    task.filename = file
    try {
      const st = fs.statSync(file)
      task.bytes = st.size
      if (!task.total || task.total < st.size) task.total = st.size
    } catch { /* ignore */ }
    try { task.percent = Math.max(task.percent, 100) } catch { task.percent = 100 }
  }

  async _runHanime(task, rt, settings) {
    const url = task.url || (task.videoId ? `https://hanime1.me/watch?v=${task.videoId}` : '')
    if (!url) throw new Error('缺少 Hanime 视频链接')
    const info = await hanime.probe(url, { settings })
    if (rt.cancelRequested) return
    const fmt = hanime.pickFormat(info.formats, task.maxHeight)
    if (!fmt || !fmt.url) throw new Error('没有找到可下载的视频源')
    if (!task.title) task.title = info.title || ''
    if (!task.uploader) task.uploader = info.uploader || ''
    if (!task.thumbnail) task.thumbnail = info.thumbnail || ''
    if (!task.duration) task.duration = Number(info.duration) || 0
    if (!task.videoId) task.videoId = String(info.id || '')
    task.updated = Date.now()
    const outDir = effectiveDownloadDir(this.paths, settings)
    const out = hanime.outputPath(outDir, info, task.uploader || '')
    rt.filePath = out.file
    const controller = new AbortController()
    rt.abort = controller
    this._emit()
    const totalSize = Number(fmt.filesize) || 0
    await streamDownload(fmt.url, out.file, {
      settings,
      headers: { 'User-Agent': UA, Referer: url, Accept: '*/*' },
      signal: controller.signal,
      timeoutMs: 30 * 60 * 1000,
      onProgress: (p) => {
        this._applyProgress(task, rt, { bytes: p.bytes, total: p.total || totalSize, speed: NaN, eta: NaN })
      },
    })
    task.filename = out.file
    try {
      const st = fs.statSync(out.file)
      task.bytes = st.size
      if (!task.total || task.total < st.size) task.total = st.size
    } catch { /* ignore */ }
    task.percent = 100
  }

  async _afterSuccess(task, settings) {
    if (task.status === 'canceled' || task.status === 'queued' || this._disposed) return
    const file = task.filename
    if (!file) return
    let exists = false
    try { exists = fs.existsSync(file) } catch { exists = false }
    if (!exists) return
    try {
      const st = fs.statSync(file)
      if (st.size > 0) { task.bytes = st.size; if (!task.total || task.total < st.size) task.total = st.size }
    } catch { /* ignore */ }
    // 时长校验：明显偏短则保留文件并写入 warning
    const expected = Number(task.duration) || 0
    if (expected > 0) {
      const { ffmpegPath } = enginePaths(this.paths)
      if (ffmpegPath && fs.existsSync(ffmpegPath)) {
        const actual = await probeDuration(ffmpegPath, file)
        if (actual && actual < expected * 0.9) {
          task.warning = `文件时长偏短（实际约 ${Math.round(actual)} 秒，预期约 ${Math.round(expected)} 秒），可能只下载到试看片段或片段不完整，文件已保留`
        }
      }
    }
    // 自动拉取标签（识别失败不影响下载）
    try {
      const media = detectMedia(path.basename(file))
      if (media) {
        const fetched = await fetchTagsFor(media.site, media.id, {
          paths: this.paths, settings, root: effectiveDownloadDir(this.paths, settings),
        })
        if (Array.isArray(fetched)) {
          const tags = normalizeTagNames(fetched)
          const store = loadTagStore(this.paths)
          const key = path.resolve(file)
          if (tags.length) {
            if (!tagsForFile(store, file).length) {
              store[key] = { site: media.site, id: media.id, tags, fetchedAt: Date.now() }
              saveTagStore(this.paths, store)
            }
          } else if (!store[key]) {
            store[key] = { site: media.site, id: media.id, tags: [], fetchedAt: Date.now() }
            saveTagStore(this.paths, store)
          }
        }
      }
    } catch { /* 标签拉取失败忽略 */ }
    // 订阅固定标签：下载完成的文件自动附带该订阅预设的标签（即使无法从文件名识别站点）
    try {
      if (task.subKey) {
        const sub = loadSubscriptions(this.paths).find((s) => s.key === task.subKey)
        const fixed = sub && Array.isArray(sub.fixedTags) ? normalizeTagNames(sub.fixedTags) : []
        if (fixed.length) {
          const store = loadTagStore(this.paths)
          const key = path.resolve(file)
          const entry = store[key]
          const cur = Array.isArray(entry && entry.tags) ? normalizeTagNames(entry.tags) : []
          const merged = normalizeTagNames(cur.concat(fixed))
          if (JSON.stringify(merged) !== JSON.stringify(cur)) {
            store[key] = { ...(entry || {}), tags: merged }
            saveTagStore(this.paths, store)
          }
        }
      }
    } catch { /* 固定标签失败忽略 */ }
  }

  _killRuntime(rt) {
    if (!rt) return
    if (rt.abort) { try { rt.abort.abort() } catch { /* ignore */ } }
    const pid = rt.pid || (rt.child && rt.child.pid)
    if (pid) {
      rt.child = null
      try {
        const k = spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
        k.on('error', () => { /* ignore */ })
      } catch { /* ignore */ }
    }
  }

  cancel(id) {
    const task = this.tasks.find((t) => t.id === id)
    if (!task) throw new Error('任务不存在或已被清理')
    if (!ACTIVE.has(task.status)) return { ok: true }
    const rt = this.runtime.get(task.id)
    const now = Date.now()
    if (task.status === 'queued' || !rt) {
      task.status = 'canceled'
      task.speed = 0
      task.eta = null
      task.error = ''
      task.updated = now
      this.runtime.delete(task.id)
      this._persist()
      this._emit()
      this._pump()
      return { ok: true }
    }
    rt.cancelRequested = true
    task.status = 'canceled'
    task.speed = 0
    task.eta = null
    task.error = ''
    task.updated = now
    this._killRuntime(rt)
    this._persist()
    this._emit()
    return { ok: true }
  }

  clearFinished() {
    this.tasks = this.tasks.filter((t) => ACTIVE.has(t.status))
    this._persist()
    this._emit()
    return this.list()
  }

  remove(id) {
    const idx = this.tasks.findIndex((t) => t.id === id)
    if (idx < 0) throw new Error('任务不存在或已被清理')
    const task = this.tasks[idx]
    const rt = this.runtime.get(id)
    if (rt && task.status === 'downloading') {
      rt.cancelRequested = true
      rt.removed = true
      this._killRuntime(rt)
    } else if (rt && task.status === 'queued') {
      this.runtime.delete(id)
    }
    this.tasks.splice(idx, 1)
    this._persist()
    this._emit()
    return this.list()
  }

  waitIdle() {
    if (!this._hasActive() && !this.runtime.size) return Promise.resolve()
    return new Promise((resolve) => {
      this._idleWaiters.push(resolve)
      // 若此刻已没有活动任务则立即结束
      if (!this._hasActive()) {
        const ws = this._idleWaiters.splice(0)
        for (const w of ws) { try { w() } catch { /* ignore */ } }
      }
    })
  }

  dispose() {
    if (this._disposed) return
    this._disposed = true
    if (this._progressTimer) { clearInterval(this._progressTimer); this._progressTimer = null }
    for (const t of this.tasks) {
      const rt = this.runtime.get(t.id)
      if (rt) {
        rt.cancelRequested = true
        this._killRuntime(rt)
      }
      if (t.status === 'downloading' || t.status === 'queued') {
        t.status = 'interrupted'
        t.error = '插件已卸载或被重载，下载被中断'
        t.speed = 0
        t.eta = null
        t.updated = Date.now()
      }
    }
    this.runtime.clear()
    this._persist()
    for (const w of this._idleWaiters.splice(0)) { try { w() } catch { /* ignore */ } }
  }
}

export { makeTaskId, inferSite }
