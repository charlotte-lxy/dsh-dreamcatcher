// 自动标签：按文件名识别站点与 ID，调用对应站点接口拉取标签
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { siteFetch } from './proxyFetch.js'
import { getHome, ensureDirs, readJson, writeJsonAtomic, enginePaths } from './store.js'
import { probe as hanimeProbe } from './hanime.js'
import fs from 'node:fs'

const execFileAsync = promisify(execFile)

export const MEDIA_EXTENSIONS = ['.mp4', '.mkv', '.webm', '.flv', '.mov', '.avi', '.ts', '.m4v', '.mp3', '.m4a', '.wav', '.flac', '.ogg', '.opus', '.aac']

export function isMediaFile(name) {
  const ext = path.extname(String(name || '')).toLowerCase()
  return MEDIA_EXTENSIONS.includes(ext)
}

// 按文件名识别站点与 ID：[BV...]、[11位YouTube ID]、[3~10位数字 Hanime ID]
export function detectMedia(name) {
  const base = path.basename(String(name || ''))
  const re = /\[([^\]]+)\]/g
  let m
  while ((m = re.exec(base))) {
    const inner = m[1].trim()
    if (/^BV[0-9A-Za-z]{10}$/.test(inner)) return { site: 'bilibili', id: inner }
    if (/^\d{3,10}$/.test(inner)) return { site: 'hanime', id: inner }
    if (/^[A-Za-z0-9_-]{11}$/.test(inner) && !/^BV/i.test(inner)) return { site: 'youtube', id: inner }
  }
  return null
}

export function normalizeTagStore(raw) {
  const out = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [k, v] of Object.entries(raw)) {
    if (!v) continue
    if (Array.isArray(v)) {
      out[k] = { tags: v.filter((t) => typeof t === 'string') }
    } else if (typeof v === 'object') {
      const tags = Array.isArray(v.tags) ? v.tags.filter((t) => typeof t === 'string') : []
      out[k] = { ...v, tags }
    }
  }
  return out
}

export function loadTagStore(paths) {
  return normalizeTagStore(readJson(paths.tagsFile, {}))
}

export function saveTagStore(paths, store) {
  writeJsonAtomic(paths.tagsFile, store)
}

export function tagsForFile(store, filePath) {
  const entry = store[path.resolve(String(filePath))]
  return entry && Array.isArray(entry.tags) ? entry.tags : []
}

export function removeFileTag(store, filePath) {
  const key = path.resolve(String(filePath))
  if (Object.prototype.hasOwnProperty.call(store, key)) {
    delete store[key]
    return true
  }
  return false
}

function uniq(list) {
  const out = []
  for (const t of list || []) {
    const v = String(t || '').trim()
    if (v && !out.includes(v)) out.push(v)
  }
  return out
}

async function fetchBilibiliTags(id, opts) {
  const settings = opts.settings
  const url = `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(id)}`
  const res = await siteFetch(url, { settings, timeoutMs: 15000, headers: { Referer: 'https://www.bilibili.com/' } })
  if (!res.ok) throw new Error(`B 站接口 HTTP ${res.status}`)
  const json = await res.json()
  if (!json || json.code !== 0 || !json.data) throw new Error('B 站接口未返回视频信息')
  let tags = []
  if (Array.isArray(json.data.tags)) {
    tags = json.data.tags.map((t) => (typeof t === 'string' ? t : t && (t.tag_name || t.name))).filter(Boolean)
  }
  if (!tags.length) {
    try {
      const r2 = await siteFetch(`https://api.bilibili.com/x/tag/archive/tags?bvid=${encodeURIComponent(id)}`, { settings, timeoutMs: 12000 })
      if (r2.ok) {
        const j2 = await r2.json()
        if (j2 && j2.code === 0 && Array.isArray(j2.data)) {
          tags = j2.data.map((t) => (t && (t.tag_name || t.name)) || '').filter(Boolean)
        }
      }
    } catch { /* ignore */ }
  }
  return uniq(tags)
}

async function fetchYouTubeTags(id, opts) {
  const paths = opts.paths || ensureDirs()
  const { ytdlpPath } = enginePaths(paths)
  if (!ytdlpPath || !fs.existsSync(ytdlpPath)) throw new Error('下载引擎未就绪，请在「设置 → 更新」点击更新引擎')
  const args = ['-J', '--skip-download', '--no-warnings', '--no-playlist', '--', `https://www.youtube.com/watch?v=${id}`]
  const settings = opts.settings || {}
  const proxy = opts.proxy
  if (proxy) args.unshift('--proxy', proxy)
  const { stdout } = await execFileAsync(ytdlpPath, args, { timeout: 90000, maxBuffer: 32 * 1024 * 1024, windowsHide: true })
  const info = JSON.parse(stdout)
  return uniq(Array.isArray(info.tags) ? info.tags : [])
}

async function fetchHanimeTags(id, opts) {
  const settings = opts.settings
  const info = await hanimeProbe(`https://hanime1.me/watch?v=${id}`, { settings })
  return uniq(info.tags || [])
}

export async function fetchTagsFor(site, id, opts = {}) {
  const paths = opts.paths || ensureDirs()
  const settings = opts.settings || {}
  if (site === 'bilibili') return await fetchBilibiliTags(id, { settings })
  if (site === 'youtube') return await fetchYouTubeTags(id, { paths, settings, proxy: opts.proxy })
  if (site === 'hanime') return await fetchHanimeTags(id, { settings })
  throw new Error('不支持的标签站点：' + site)
}

// 供外部调用的通用拉取接口：fetchTags(文件名, opts) → 标签数组
export async function fetchTags(name, opts = {}) {
  const paths = opts.paths || ensureDirs()
  const settings = opts.settings || {}
  const media = opts.media || detectMedia(name)
  if (!media) throw new Error('无法从文件名识别视频 ID')
  const tags = await fetchTagsFor(media.site, media.id, { paths, settings, proxy: opts.proxy })
  return tags
}

/**
 * 遍历下载目录的全部媒体文件并补全标签。
 * 返回 { result, store }：result 为契约计数，store 为更新后的标签映射。
 */
export async function tagAll(opts = {}) {
  const paths = opts.paths || ensureDirs()
  const settings = opts.settings || {}
  const root = opts.root || paths.downloads
  const store = opts.store || loadTagStore(paths)
  const changedBefore = JSON.stringify(store)
  const list = opts.files || scanMediaFiles(root, { maxDepth: 6, maxItems: 3000 }).files
  const result = { total: list.length, targets: 0, tagged: 0, empty: 0, failed: 0, already: 0, unrecognized: 0 }
  for (const f of list) {
    if (opts.signal && opts.signal.aborted) break
    const media = detectMedia(f.name)
    if (!media) { result.unrecognized += 1; continue }
    const key = path.resolve(f.path)
    const existing = tagsForFile(store, key)
    if (existing.length) { result.already += 1; continue }
    if (store[key] && store[key].fetchedAt && Array.isArray(store[key].tags) && store[key].tags.length === 0) {
      // 之前拉取过但结果为空：仍计为 empty，避免反复请求
      result.empty += 1
      continue
    }
    result.targets += 1
    try {
      const tags = uniq(await fetchTagsFor(media.site, media.id, { paths, settings, proxy: opts.proxy }))
      store[key] = { site: media.site, id: media.id, tags, fetchedAt: Date.now() }
      if (tags.length) result.tagged += 1
      else result.empty += 1
    } catch (err) {
      result.failed += 1
      if (opts.onError) { try { opts.onError(f, err) } catch { /* ignore */ } }
    }
    if (opts.onProgress) { try { opts.onProgress({ ...result }) } catch { /* ignore */ } }
  }
  if (JSON.stringify(store) !== changedBefore) saveTagStore(paths, store)
  return { result, store }
}

// 供 files.js 复用的扫描器（避免循环依赖，独立实现最小版）
export function scanMediaFiles(root, opts = {}) {
  const maxDepth = opts.maxDepth ?? 6
  const maxItems = opts.maxItems ?? 3000
  const rootAbs = path.resolve(root)
  const out = []
  let truncated = false
  function walk(dir, depth) {
    if (depth > maxDepth || truncated) return
    let entries = []
    try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const ent of entries) {
      if (truncated) return
      const full = path.join(dir, ent.name)
      if (ent.isSymbolicLink()) continue
      if (ent.isDirectory()) { walk(full, depth + 1); continue }
      if (!ent.isFile()) continue
      if (!isMediaFile(ent.name)) continue
      let st
      try { st = fs.statSync(full) } catch { continue }
      if (out.length >= maxItems) { truncated = true; return }
      out.push({ name: ent.name, path: path.resolve(full), size: st.size, mtime: st.mtimeMs })
    }
  }
  if (fs.existsSync(rootAbs)) walk(rootAbs, 0)
  return { root: rootAbs, files: out, truncated }
}

export { getHome }
