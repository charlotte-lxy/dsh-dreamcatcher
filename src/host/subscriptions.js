// 订阅：预览、添加、检查更新、比较、设置、忽略、自动检测
import path from 'node:path'
import { readJson, writeJsonAtomic } from './store.js'
import { ensureDirs } from './store.js'
import { normalizeSpaceUrl, listUpVideos } from './bilibili.js'
import { parseSubscriptionUrl, listSubscription } from './hanime.js'
import { scanMedia } from './files.js'
import { normalizeTagNames } from './tags.js'

const HANIME_ORIGIN = 'https://hanime1.me'
const FILTERS = ['all', 'normal', 'charging']

function now() { return Date.now() }

export function normalizeSubscription(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const site = r.site === 'hanime' ? 'hanime' : 'bilibili'
  const sub = {
    ...r,
    key: String(r.key || ''),
    site,
    type: String(r.type || (site === 'bilibili' ? 'up' : 'playlist')),
    url: String(r.url || ''),
    name: String(r.name || ''),
    face: String(r.face || ''),
    author: String(r.author || ''),
    filter: FILTERS.includes(r.filter) ? r.filter : 'all',
    latestOnly: !!r.latestOnly && site !== 'hanime',
    fixedTags: normalizeTagNames(Array.isArray(r.fixedTags) ? r.fixedTags : []),
    autoDownload: !!r.autoDownload,
    ignored: Array.isArray(r.ignored) ? r.ignored.filter((x) => x && x.id != null) : [],
    updates: Array.isArray(r.updates) ? r.updates : [],
    addedAt: Number(r.addedAt) || 0,
    lastCheckAt: r.lastCheckAt ? Number(r.lastCheckAt) : null,
    lastCount: r.lastCount != null && Number.isFinite(Number(r.lastCount)) ? Number(r.lastCount) : null,
    lastMissing: r.lastMissing != null && Number.isFinite(Number(r.lastMissing)) ? Number(r.lastMissing) : null,
  }
  if (r.mid != null) sub.mid = r.mid
  if (r.listId != null) sub.listId = String(r.listId)
  if (r.userId != null) sub.userId = String(r.userId)
  if (r.query != null) sub.query = String(r.query)
  return sub
}

export function loadSubscriptions(paths) {
  const raw = readJson(paths.subscriptionsFile, [])
  if (!Array.isArray(raw)) return []
  return raw.map(normalizeSubscription).filter((s) => s.key)
}

export function saveSubscriptions(paths, list) {
  writeJsonAtomic(paths.subscriptionsFile, list.map(normalizeSubscription))
}

export function loadVideoCache(paths) {
  const raw = readJson(paths.videoCacheFile, {})
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
}

export function saveVideoCache(paths, cache) {
  writeJsonAtomic(paths.videoCacheFile, cache)
}

// ---------------------------------------------------------------------------
// 链接解析
// ---------------------------------------------------------------------------

/**
 * 解析订阅输入链接 → { site, meta }
 * meta: B 站 { type:'up', id:'<mid>', url }；Hanime { type, id, query?, url }
 */
export async function parseSubUrl(input) {
  const raw = String(input || '').trim()
  if (!raw) throw new Error('请输入订阅链接')
  let u
  try { u = new URL(raw) } catch { throw new Error('订阅链接格式无效，请输入完整的 http(s) 链接') }
  if (!/^https?:$/.test(u.protocol)) throw new Error('订阅链接格式无效，请输入完整的 http(s) 链接')
  let host = u.hostname.toLowerCase()
  if (host === 'b23.tv' || host === 'bili2233.cn' || host.endsWith('.b23.tv')) {
    // 短链解析重定向
    let resolved = null
    try {
      resolved = await normalizeSpaceUrl(raw)
    } catch (err) {
      throw new Error(`短链解析失败：${err && err.message ? err.message : err}`)
    }
    if (resolved && resolved.mid) return { site: 'bilibili', meta: { type: 'up', id: String(resolved.mid), url: resolved.url } }
    throw new Error('短链接未指向 B 站 UP 主空间，暂不支持该链接')
  }
  if (host === 'hanime1.me' || host.endsWith('.hanime1.me')) {
    let meta
    try { meta = parseSubscriptionUrl(raw) } catch (err) { throw new Error(err && err.message ? err.message : 'Hanime 链接无效') }
    return { site: 'hanime', meta }
  }
  if (host === 'space.bilibili.com') {
    let resolved
    try { resolved = await normalizeSpaceUrl(raw) } catch (err) { throw new Error(err && err.message ? err.message : 'B 站 UP 主空间链接无效') }
    return { site: 'bilibili', meta: { type: 'up', id: String(resolved.mid), url: resolved.url } }
  }
  if (host === 'bilibili.com' || host.endsWith('.bilibili.com')) {
    const m = u.pathname.match(/^\/space\/(\d+)/)
    if (m) return { site: 'bilibili', meta: { type: 'up', id: m[1], url: `https://space.bilibili.com/${m[1]}` } }
  }
  throw new Error('暂不支持该链接：请输入 Hanime 的播放清单/上传者/搜索链接，或 B 站 UP 主空间链接（space.bilibili.com/<mid>）')
}

export function subscriptionKey(site, meta) {
  if (site === 'bilibili') return `bilibili:up:${meta.id}`
  if (meta.type === 'playlist') return `hanime:playlist:${meta.id}`
  if (meta.type === 'uploader') return `hanime:uploader:${meta.id}`
  if (meta.type === 'search') return `hanime:search:${meta.id}`
  throw new Error('不支持的订阅类型：' + meta.type)
}

function hanimeUrlFor(meta) {
  if (meta.url) return meta.url
  if (meta.type === 'playlist') return `${HANIME_ORIGIN}/playlist?list=${encodeURIComponent(meta.id)}&sort=latest`
  if (meta.type === 'uploader') return `${HANIME_ORIGIN}/user/${meta.id}`
  if (meta.type === 'search') return `${HANIME_ORIGIN}/search?query=${encodeURIComponent(meta.query || meta.id)}`
  return ''
}

export function metaOfSubscription(sub) {
  if (sub.site === 'bilibili') return { type: 'up', id: String(sub.mid || sub.key.split(':').pop()), url: sub.url || `https://space.bilibili.com/${sub.mid}` }
  const type = sub.type
  if (type === 'playlist') return { type, id: sub.listId || sub.key.split(':').slice(2).join(':'), url: sub.url }
  if (type === 'uploader') return { type, id: sub.userId || sub.key.split(':').slice(2).join(':'), url: sub.url }
  if (type === 'search') return { type, id: sub.query || sub.key.split(':').slice(2).join(':'), query: sub.query || sub.key.split(':').slice(2).join(':'), url: sub.url }
  throw new Error('不支持的订阅类型：' + type)
}

/**
 * 拉取订阅的全部视频（最新在前）。
 */
export async function fetchSubscriptionVideos(site, meta, opts = {}) {
  const paths = opts.paths || ensureDirs()
  const settings = opts.settings || {}
  if (site === 'bilibili') {
    const res = await listUpVideos(meta.url || `https://space.bilibili.com/${meta.id}`, { paths, settings })
    const videos = (res.videos || []).slice().sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0))
    return { site: 'bilibili', type: 'up', id: String(res.mid || meta.id), url: `https://space.bilibili.com/${res.mid || meta.id}`, name: res.author || `UP 主 ${meta.id}`, author: res.author || '', face: res.face || '', videos }
  }
  const res = await listSubscription(meta, { settings, paths })
  const videos = (res.videos || []).slice().sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0))
  return { ...res, videos }
}

// ---------------------------------------------------------------------------
// 本地下载索引
// ---------------------------------------------------------------------------

export function buildLocalIndex(root) {
  const scan = scanMedia(root)
  const bvid = new Map()
  const hanime = new Map()
  for (const f of scan.files) {
    const base = f.rawName
    const bvRe = /\[(BV[0-9A-Za-z]{10})\]/g
    let m
    while ((m = bvRe.exec(base))) {
      if (!bvid.has(m[1])) bvid.set(m[1], f.path)
    }
    const idRe = /\[(\d{3,10})\]/g
    let last = ''
    while ((m = idRe.exec(base))) last = m[1]
    if (last && !hanime.has(last)) hanime.set(last, f.path)
  }
  return { bvid, hanime, root: scan.root, count: scan.files.length }
}

function localPathOf(site, id, index) {
  if (site === 'bilibili') return index.bvid.get(String(id)) || ''
  return index.hanime.get(String(id)) || ''
}

export function filterMatches(filter, v) {
  if (filter === 'normal') return !v.charging
  if (filter === 'charging') return !!v.charging
  return true
}

/**
 * 计算 comparison：用给定视频列表 + 当前本地文件/忽略状态。
 */
export function buildComparison(sub, videos, index) {
  const site = sub.site
  const ignoredIds = new Set((sub.ignored || []).map((x) => String(x.id)))
  let list = (Array.isArray(videos) ? videos : []).slice().sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0))
  if (sub.latestOnly && site === 'bilibili') {
    const out = []
    for (const v of list) {
      const lp = localPathOf(site, v.id, index)
      out.push(v)
      if (lp || ignoredIds.has(String(v.id))) break
    }
    list = out
  }
  const items = list.map((v) => {
    const localPath = localPathOf(site, v.id, index)
    const downloaded = !!localPath
    const ignored = ignoredIds.has(String(v.id))
    const pending = !downloaded && !ignored
    return { ...v, downloaded, ...(localPath ? { localPath } : {}), ignored, pending, selected: pending }
  })
  const downloaded = items.filter((v) => v.downloaded).length
  const ignored = items.filter((v) => v.ignored).length
  const pending = items.filter((v) => v.pending).length
  return { videos: items, counts: { total: items.length, downloaded, ignored, pending, missing: items.length - downloaded } }
}

export function updatesFromComparison(sub, comparison) {
  return comparison.videos
    .filter((v) => v.pending && filterMatches(sub.filter, v))
    .map((v) => ({
      id: v.id,
      title: v.title,
      url: v.url,
      duration: v.duration,
      created: v.created,
      dateText: v.dateText,
      thumb: v.thumb,
      charging: v.charging,
      subAuthor: sub.author || sub.name || '',
    }))
}

function publicVideo(v) {
  return { ...v }
}

// ---------------------------------------------------------------------------
// 预览与添加
// ---------------------------------------------------------------------------

export async function previewSubscription(inputUrl, opts = {}) {
  const paths = opts.paths || ensureDirs()
  const settings = opts.settings || {}
  const { site, meta } = await parseSubUrl(inputUrl)
  const key = subscriptionKey(site, meta)
  const info = await fetchSubscriptionVideos(site, meta, { paths, settings })
  const index = buildLocalIndex(opts.root || paths.downloads)
  const videos = info.videos || []
  let downloaded = 0
  let missing = 0
  for (const v of videos) {
    if (localPathOf(site, v.id, index)) downloaded += 1
    else missing += 1
  }
  const subs = loadSubscriptions(paths)
  const exist = subs.some((s) => s.key === key)
  return {
    key,
    exist,
    url: info.url || meta.url || inputUrl,
    name: info.name || info.author || '',
    face: info.face || '',
    site,
    type: site === 'bilibili' ? 'up' : meta.type,
    author: info.author || '',
    total: videos.length,
    downloaded,
    missing,
    videos: videos.slice(0, 200).map(publicVideo),
  }
}

function sanitizeSubName(name) {
  const s = String(name == null ? '' : name).trim()
  if (s.length > 60) throw new Error('订阅名称不能超过 60 个字符')
  return s
}

export async function addPreviewSubscription(inputUrl, name, opts = {}) {
  const paths = opts.paths || ensureDirs()
  const settings = opts.settings || {}
  const { site, meta } = await parseSubUrl(inputUrl)
  const key = subscriptionKey(site, meta)
  const info = await fetchSubscriptionVideos(site, meta, { paths, settings })
  const videos = info.videos || []
  const index = buildLocalIndex(opts.root || paths.downloads)
  const subs = loadSubscriptions(paths)
  const existing = subs.find((s) => s.key === key) || null
  const wantName = name != null ? sanitizeSubName(name) : ''
  const base = existing ? { ...existing } : {
    key, site,
    type: site === 'bilibili' ? 'up' : meta.type,
    url: info.url || meta.url || inputUrl,
    name: wantName || info.name || info.author || key,
    face: info.face || '',
    author: info.author || '',
    filter: 'all',
    latestOnly: false,
    autoDownload: false,
    ignored: [],
    addedAt: now(),
    lastCheckAt: null,
    lastCount: null,
    lastMissing: null,
  }
  if (site === 'bilibili') base.mid = String(info.id || meta.id)
  else if (meta.type === 'playlist') base.listId = String(meta.id)
  else if (meta.type === 'uploader') base.userId = String(meta.id)
  else if (meta.type === 'search') base.query = String(meta.query || meta.id)
  base.url = info.url || meta.url || base.url
  base.face = info.face || base.face || ''
  base.author = info.author || base.author || ''
  if (wantName) base.name = wantName
  else if (!existing) base.name = info.name || info.author || key
  else base.name = existing.name
  // 先用现有 ignored 计算 comparison → updates
  const comparison = buildComparison(base, videos, index)
  base.updates = updatesFromComparison(base, comparison)
  base.lastCheckAt = now()
  base.lastCount = comparison.counts.total
  base.lastMissing = comparison.counts.missing
  delete base.needsCheck
  const next = existing ? subs.map((s) => (s.key === key ? base : s)) : [...subs, base]
  saveSubscriptions(paths, next)
  const cache = loadVideoCache(paths)
  cache[key] = { videos, checkedAt: now() }
  saveVideoCache(paths, cache)
  return { key, subscription: normalizeSubscription(base) }
}

// ---------------------------------------------------------------------------
// 检查与比较
// ---------------------------------------------------------------------------

async function refreshFromNetwork(sub, opts) {
  const paths = opts.paths || ensureDirs()
  const settings = opts.settings || {}
  const site = sub.site
  const meta = metaOfSubscription(sub)
  const info = await fetchSubscriptionVideos(site, meta, { paths, settings })
  const videos = info.videos || []
  const index = buildLocalIndex(opts.root || paths.downloads)
  const comparison = buildComparison(sub, videos, index)
  const updated = { ...sub }
  updated.name = sub.name || info.name || info.author || sub.key
  updated.face = info.face || sub.face || ''
  updated.author = info.author || sub.author || ''
  updated.url = info.url || meta.url || sub.url
  updated.updates = updatesFromComparison(updated, comparison)
  updated.lastCheckAt = now()
  updated.lastCount = comparison.counts.total
  updated.lastMissing = comparison.counts.missing
  delete updated.needsCheck
  return { updated, videos, comparison, info }
}

/**
 * subs:check —— 手动检查更新（发网络请求）
 */
export async function checkSubscription(key, opts = {}) {
  const paths = opts.paths || ensureDirs()
  const subs = loadSubscriptions(paths)
  const found = subs.find((s) => s.key === key)
  if (!found) throw new Error('订阅不存在或已被删除')
  const { updated, videos, comparison, info } = await refreshFromNetwork(found, opts)
  const next = subs.map((s) => (s.key === key ? updated : s))
  saveSubscriptions(paths, next)
  const cache = loadVideoCache(paths)
  cache[key] = { videos, checkedAt: now(), name: info.name || found.name, face: info.face || found.face, author: info.author || found.author }
  saveVideoCache(paths, cache)
  return { key, subscription: normalizeSubscription(updated), comparison, newCount: updated.updates.length }
}

/**
 * subs:compare —— 不发网络请求；无缓存则做一次检查更新
 */
export async function compareSubscription(key, opts = {}) {
  const paths = opts.paths || ensureDirs()
  const subs = loadSubscriptions(paths)
  const found = subs.find((s) => s.key === key)
  if (!found) throw new Error('订阅不存在或已被删除')
  const cache = loadVideoCache(paths)
  const entry = cache[key]
  if (!entry || !Array.isArray(entry.videos)) {
    const res = await checkSubscription(key, opts)
    return res.comparison
  }
  const index = buildLocalIndex(opts.root || paths.downloads)
  const comparison = buildComparison(found, entry.videos, index)
  const updated = { ...found }
  updated.updates = updatesFromComparison(updated, comparison)
  updated.lastCount = comparison.counts.total
  updated.lastMissing = comparison.counts.missing
  if (!updated.lastCheckAt && entry.checkedAt) updated.lastCheckAt = entry.checkedAt
  saveSubscriptions(paths, subs.map((s) => (s.key === key ? updated : s)))
  return comparison
}

// ---------------------------------------------------------------------------
// 设置 / 忽略 / 删除
// ---------------------------------------------------------------------------

function mutateSubscription(paths, key, fn) {
  const subs = loadSubscriptions(paths)
  const idx = subs.findIndex((s) => s.key === key)
  if (idx < 0) throw new Error('订阅不存在或已被删除')
  const updated = fn(subs[idx])
  subs[idx] = normalizeSubscription(updated)
  saveSubscriptions(paths, subs)
  return subs[idx]
}

export function removeSubscription(paths, key) {
  const subs = loadSubscriptions(paths)
  const next = subs.filter((s) => s.key !== key)
  if (next.length === subs.length) throw new Error('订阅不存在或已被删除')
  saveSubscriptions(paths, next)
  const cache = loadVideoCache(paths)
  if (cache[key]) {
    delete cache[key]
    saveVideoCache(paths, cache)
  }
  return { ok: true }
}

export function updateSubscriptionSettings(paths, key, patch = {}) {
  return mutateSubscription(paths, key, (sub) => {
    const next = { ...sub }
    if (patch.name !== undefined) {
      const n = sanitizeSubName(patch.name)
      if (!n) throw new Error('订阅名称不能为空')
      next.name = n
    }
    if (patch.filter !== undefined) {
      if (!FILTERS.includes(patch.filter)) throw new Error('过滤条件无效，仅支持 all、normal、charging')
      next.filter = patch.filter
    }
    if (patch.latestOnly !== undefined) {
      if (typeof patch.latestOnly !== 'boolean') throw new Error('latestOnly 需为布尔值')
      next.latestOnly = next.site === 'hanime' ? false : patch.latestOnly
    }
    if (patch.autoDownload !== undefined) {
      if (typeof patch.autoDownload !== 'boolean') throw new Error('autoDownload 需为布尔值')
      next.autoDownload = patch.autoDownload
    }
    if (patch.fixedTags !== undefined) {
      if (!Array.isArray(patch.fixedTags)) throw new Error('固定标签需为字符串数组')
      next.fixedTags = normalizeTagNames(patch.fixedTags.map((t) => String(t))).slice(0, 20)
    }
    // 过滤条件变化后更新待下载列表
    if (patch.filter !== undefined) {
      next.updates = next.updates.filter((v) => filterMatches(next.filter, v))
    }
    return next
  })
}

export function ignoreSubscriptionVideos(paths, key, ids) {
  if (!Array.isArray(ids) || !ids.length) throw new Error('缺少要忽略的视频 ID')
  return mutateSubscription(paths, key, (sub) => {
    const next = { ...sub }
    const ignored = Array.isArray(sub.ignored) ? sub.ignored.slice() : []
    const have = new Set(ignored.map((x) => String(x.id)))
    const cache = (loadVideoCache(paths)[key] || {}).videos || []
    const lookup = new Map()
    for (const v of [...cache, ...(sub.updates || [])]) lookup.set(String(v.id), v)
    let cursor = null
    for (const rawId of ids) {
      const id = String(rawId)
      if (!id || have.has(id)) continue
      const v = lookup.get(id) || {}
      ignored.push({
        id,
        title: v.title || id,
        created: v.created || 0,
        dateText: v.dateText || '',
        thumb: v.thumb || '',
        url: v.url || '',
        site: sub.site,
        ignoredAt: now(),
      })
      have.add(id)
    }
    next.ignored = ignored
    next.updates = (sub.updates || []).filter((u) => !ids.map(String).includes(String(u.id)))
    return next
  })
}

export function unignoreSubscriptionVideos(paths, key, ids) {
  if (!Array.isArray(ids) || !ids.length) throw new Error('缺少要取消忽略的视频 ID')
  const idSet = new Set(ids.map(String))
  const paths2 = paths
  let result = null
  const subs = loadSubscriptions(paths2)
  const found = subs.find((s) => s.key === key)
  if (!found) throw new Error('订阅不存在或已被删除')
  const entry = loadVideoCache(paths2)[key]
  const updated = mutateSubscription(paths2, key, (sub) => {
    const next = { ...sub }
    next.ignored = (sub.ignored || []).filter((x) => !idSet.has(String(x.id)))
    if (entry && Array.isArray(entry.videos)) {
      const index = buildLocalIndex(paths2.downloads)
      const comparison = buildComparison(next, entry.videos, index)
      next.updates = updatesFromComparison(next, comparison)
      next.lastCount = comparison.counts.total
      next.lastMissing = comparison.counts.missing
    } else {
      next.needsCheck = true
      // 无法重算：把取消忽略的条目重新放回待下载（如果缓存里找得到信息）
      const pool = [...(sub.updates || [])]
      const have = new Set(pool.map((x) => String(x.id)))
      for (const ign of sub.ignored || []) {
        if (!idSet.has(String(ign.id)) || have.has(String(ign.id))) continue
        if (!filterMatches(next.filter, ign)) continue
        pool.push({
          id: ign.id, title: ign.title, url: ign.url, duration: 0, created: ign.created || 0,
          dateText: ign.dateText || '', thumb: ign.thumb || '', charging: false, subAuthor: next.author || next.name || '',
        })
      }
      next.updates = pool
    }
    return next
  })
  result = updated
  return result
}

// ---------------------------------------------------------------------------
// 自动检测
// ---------------------------------------------------------------------------

function sleep(ms) {
  return new Promise((resolve) => { const t = setTimeout(resolve, ms); if (t.unref) t.unref() })
}

/**
 * 自动检测一轮：逐个订阅串行检查，返回新发现的视频。
 * opts: { paths, settings, enqueueAutoDownload?: (items) => void }
 */
export async function autoCheckOnce(opts = {}) {
  const paths = opts.paths || ensureDirs()
  const settings = opts.settings || {}
  const found = []
  const queue = opts.enqueueAutoDownload || null
  const cache = loadVideoCache(paths)
  let subs = loadSubscriptions(paths)
  for (const sub of subs) {
    if (opts.signal && opts.signal.aborted) break
    await sleep(500)
    // 每轮都从磁盘读取最新订阅，避免覆盖用户操作
    const latestList = loadSubscriptions(paths)
    const latest = latestList.find((s) => s.key === sub.key)
    if (!latest) continue
    let info
    try {
      info = await fetchSubscriptionVideos(latest.site, metaOfSubscription(latest), { paths, settings })
    } catch (err) {
      if (opts.onError) { try { opts.onError(latest, err) } catch { /* ignore */ } }
      continue
    }
    const videos = info.videos || []
    const prevEntry = cache[sub.key]
    const prevIds = new Set(prevEntry && Array.isArray(prevEntry.videos) ? prevEntry.videos.map((v) => String(v.id)) : [])
    const index = buildLocalIndex(opts.root || paths.downloads)
    const baseline = !latest.lastCheckAt || !prevEntry
    const comparison = buildComparison(latest, videos, index)
    const updated = { ...latest }
    updated.name = latest.name || info.name || info.author || latest.key
    updated.face = info.face || latest.face || ''
    updated.author = info.author || latest.author || ''
    updated.url = info.url || latest.url
    updated.lastCheckAt = now()
    updated.lastCount = comparison.counts.total
    updated.lastMissing = comparison.counts.missing
    updated.updates = baseline ? [] : updatesFromComparison(updated, comparison)
    delete updated.needsCheck
    // 回写订阅（重新读取以合并其他字段的最新修改）
    const curList = loadSubscriptions(paths)
    const cur = curList.find((s) => s.key === sub.key)
    if (cur) {
      const merged = { ...cur, face: updated.face, author: updated.author, url: updated.url, lastCheckAt: updated.lastCheckAt, lastCount: updated.lastCount, lastMissing: updated.lastMissing, updates: updated.updates }
      delete merged.needsCheck
      saveSubscriptions(paths, curList.map((s) => (s.key === sub.key ? merged : s)))
    }
    cache[sub.key] = { videos, checkedAt: now(), name: info.name || latest.name, face: info.face || latest.face, author: info.author || latest.author }
    saveVideoCache(paths, cache)
    if (!baseline) {
      const fresh = comparison.videos.filter((v) => !prevIds.has(String(v.id)) && filterMatches(latest.filter, v))
      if (fresh.length) {
        found.push({ key: latest.key, site: latest.site, name: latest.name, fresh })
        if (queue && latest.autoDownload) {
          const candidates = fresh.filter((v) => v.pending)
          if (candidates.length) {
            try { await queue(latest, candidates) } catch { /* ignore */ }
          }
        }
      }
    }
  }
  return { found }
}

export { FILTERS }
