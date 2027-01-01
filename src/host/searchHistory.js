// 搜索记录持久化：单资源链接与 UP 主空间链接各自保存一份最近使用列表，
// 并缓存结果摘要（标题 / BV 号 / 缩略图 / 上次解析结果或视频列表），
// 点击记录时可直接恢复上次结果，无需重新请求。旧数据（仅 url/at）仍兼容。
import path from 'node:path'
import { readJson, writeJsonAtomic } from './store.js'

export const SEARCH_HISTORY_LIMIT = 30
export const SEARCH_HISTORY_TYPES = ['single', 'up']

const MAX_FORMATS = 100
const MAX_VIDEOS = 500

function fileOf(paths) {
  return path.join(paths.data, 'search-history.json')
}

function str(v, max = 512) {
  if (typeof v !== 'string') return ''
  return v.length > max ? v.slice(0, max) : v
}

function num(v) {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

function sanitizeProbe(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return null
  const probe = {
    site: str(p.site, 20),
    id: str(p.id, 64),
    title: str(p.title, 300),
    uploader: str(p.uploader, 120),
    uploader_id: str(p.uploader_id, 64),
    duration: num(p.duration),
    thumbnail: str(p.thumbnail, 2048),
    webpage_url: str(p.webpage_url, 2048),
    upowerExclusive: Boolean(p.upowerExclusive),
  }
  if (Array.isArray(p.formats)) {
    probe.formats = p.formats.slice(0, MAX_FORMATS).map((f) => ({
      height: num(f && f.height),
      format_id: str(f && f.format_id, 60),
      ext: str(f && f.ext, 16),
      vcodec: str(f && f.vcodec, 40),
      acodec: str(f && f.acodec, 40),
      filesize: num(f && f.filesize),
      filesize_approx: num(f && f.filesize_approx),
      tbr: num(f && f.tbr),
    }))
  }
  if (Array.isArray(p.tags)) {
    probe.tags = p.tags.slice(0, 20).map((x) => (typeof x === 'string' ? x.slice(0, 60) : '')).filter(Boolean)
  }
  if (Array.isArray(p.warnings)) {
    probe.warnings = p.warnings.slice(0, 10).map((x) => (typeof x === 'string' ? x.slice(0, 300) : '')).filter(Boolean)
  }
  return probe
}

function sanitizeVideo(v) {
  if (!v || typeof v !== 'object') return null
  const id = str(v.id, 40)
  if (!id) return null
  return {
    id,
    url: str(v.url, 2048),
    title: str(v.title, 300),
    thumb: str(v.thumb, 2048),
    duration: num(v.duration),
    created: num(v.created),
    dateText: str(v.dateText, 40),
    author: str(v.author, 120),
    charging: Boolean(v.charging),
    site: 'bilibili',
  }
}

function sanitizeUpData(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null
  const videos = Array.isArray(d.videos) ? d.videos.slice(0, MAX_VIDEOS).map(sanitizeVideo).filter(Boolean) : []
  return {
    mid: num(d.mid),
    url: str(d.url, 2048),
    author: str(d.author || d.name, 120),
    face: str(d.face, 2048),
    total: num(d.total),
    listTotal: num(d.listTotal),
    stopped: Boolean(d.stopped),
    videos,
  }
}

function normalizeRecord(item, type) {
  const base = item && typeof item === 'object' && !Array.isArray(item) ? item : {}
  const rawUrl = typeof item === 'string' ? item : (typeof base.url === 'string' ? base.url : '')
  const url = String(rawUrl).trim()
  if (!url || url.length > 2048) return null
  const at = num(base.at)
  if (type === 'single') {
    const probe = sanitizeProbe(base.probe)
    const rec = {
      url,
      at,
      title: str(base.title || (probe && probe.title) || '', 300),
      bvid: str(base.bvid || (probe && probe.id) || '', 40),
      thumb: str(base.thumb || (probe && probe.thumbnail) || '', 2048),
      site: str(base.site || (probe && probe.site) || '', 20),
    }
    if (probe) rec.probe = probe
    return rec
  }
  const data = sanitizeUpData(base.data)
  const latest = data && data.videos.length ? data.videos[0] : null
  const rec = {
    url,
    at,
    name: str(base.name || (data && data.author) || '', 120),
    face: str(base.face || (data && data.face) || '', 2048),
    title: str(base.title || (latest && latest.title) || '', 300),
    bvid: str(base.bvid || (latest && latest.id) || '', 40),
    thumb: str(base.thumb || (latest && latest.thumb) || '', 2048),
  }
  if (data) rec.data = data
  return rec
}

export function normalizeSearchHistory(raw) {
  const out = { single: [], up: [] }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const type of SEARCH_HISTORY_TYPES) {
    const seen = new Set()
    const list = Array.isArray(raw[type]) ? raw[type] : []
    for (const item of list) {
      const rec = normalizeRecord(item, type)
      if (!rec || seen.has(rec.url)) continue
      seen.add(rec.url)
      out[type].push(rec)
      if (out[type].length >= SEARCH_HISTORY_LIMIT) break
    }
  }
  return out
}

export function listSearchHistory(paths) {
  return normalizeSearchHistory(readJson(fileOf(paths), null))
}

export function addSearchHistory(paths, type, url, meta) {
  if (!SEARCH_HISTORY_TYPES.includes(type)) throw new Error('搜索记录类型仅支持 single 或 up')
  const value = String(url == null ? '' : url).trim()
  if (!value) throw new Error('缺少搜索内容')
  if (value.length > 2048) throw new Error('搜索内容过长')
  const data = listSearchHistory(paths)
  const prev = data[type].find((it) => it.url === value) || {}
  const patch = meta && typeof meta === 'object' && !Array.isArray(meta) ? meta : {}
  const merged = { ...prev, ...patch, url: value, at: Date.now() }
  // 未提供结果摘要时保留之前缓存的摘要，避免仅刷新排序就把结果清掉
  if ((patch.probe === undefined || patch.probe === null) && prev.probe) merged.probe = prev.probe
  if ((patch.data === undefined || patch.data === null) && prev.data) merged.data = prev.data
  const rec = normalizeRecord(merged, type)
  if (!rec) throw new Error('搜索内容过长')
  data[type] = [rec, ...data[type].filter((it) => it.url !== value)].slice(0, SEARCH_HISTORY_LIMIT)
  writeJsonAtomic(fileOf(paths), data)
  return { type, items: data[type] }
}

export function removeSearchHistory(paths, type, url) {
  if (!SEARCH_HISTORY_TYPES.includes(type)) throw new Error('搜索记录类型仅支持 single 或 up')
  const value = String(url == null ? '' : url).trim()
  const data = listSearchHistory(paths)
  const before = data[type].length
  data[type] = data[type].filter((it) => it.url !== value)
  if (data[type].length !== before) writeJsonAtomic(fileOf(paths), data)
  return { type, items: data[type] }
}
