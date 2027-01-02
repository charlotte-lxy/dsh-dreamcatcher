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

// 自动标签规范化：去首尾空白、折叠连续空白、全半角统一（NFKC）、剥离控制字符、最长 40 字
export const TAG_NAME_MAX = 40

// 自动标签同义映射表：key 为规范化小写名，value 为规范显示名。
// 只收录语义确定、合并后不会丢失信息的同义词；新增规则在此追加（value 不再链式映射）。
export const TAG_ALIASES = {
  '中字': '中文字幕',
}

export function cleanTagName(raw) {
  let s = String(raw == null ? '' : raw)
  try { s = s.normalize('NFKC') } catch { /* 保留原样 */ }
  s = s.replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, ' ')
  return s.slice(0, TAG_NAME_MAX)
}

// 规范显示名：先按 cleanTagName 清理，再查同义映射表
export function canonicalTagName(raw) {
  const s = cleanTagName(raw)
  if (!s) return ''
  const alias = TAG_ALIASES[s.toLowerCase()]
  return alias || s
}

// 规范键：同义、大小写、全半角、空白差异都归到同一个键
export function canonicalTagKey(name) {
  return canonicalTagName(name).toLowerCase()
}

// 规范化并去重（规范键相同视为同一标签，保留首次出现的显示写法）
export function normalizeTagNames(list) {
  const out = []
  const seen = new Set()
  for (const t of list || []) {
    const name = canonicalTagName(t)
    if (!name) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(name)
  }
  return out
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
  return entry && Array.isArray(entry.tags) ? normalizeTagNames(entry.tags) : []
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
      const tags = normalizeTagNames(await fetchTagsFor(media.site, media.id, { paths, settings, proxy: opts.proxy }))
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

/* ---------------- 自动标签治理（改名 / 合并 / 删除 / 规范化） ---------------- */

function storeHasTagKey(store, key) {
  for (const v of Object.values(store)) {
    if (!v || !Array.isArray(v.tags)) continue
    for (const t of v.tags) {
      if (typeof t === 'string' && canonicalTagKey(t) === key) return true
    }
  }
  return false
}

// 把 tags 中规范键落在 matchKeys 的项改写为 toName，并与已有的 toName 去重。
// 没有任何命中时返回 null（表示该条目保持不变）。
function replaceTagNames(tags, matchKeys, toName) {
  const toKey = canonicalTagKey(toName)
  const out = []
  const seen = new Set()
  let hit = false
  for (const t of tags) {
    const k = canonicalTagKey(t)
    let name = t
    if (matchKeys.has(k)) { name = toName; hit = true }
    const nk = canonicalTagKey(name)
    if (seen.has(nk)) {
      if (matchKeys.has(k) || nk === toKey) hit = true
      continue
    }
    seen.add(nk)
    out.push(name)
  }
  return hit ? out : null
}

/**
 * 在自动标签存储 { 文件路径: { tags: string[], ... } } 上应用一个治理操作，返回新存储（不修改入参）。
 * 支持：
 *   { type: 'renameTag', from, to }        全库改名；目标名已存在时报错并提示改用合并
 *   { type: 'mergeTags', from: string[], to } 把多个标签并入目标名（已存在则去重）
 *   { type: 'deleteTag', name }            从所有文件移除该标签
 *   { type: 'normalize' }                  按规范化规则统一写法并去重
 * 返回 { store, changed, affectedFiles, result }。
 */
export function applyAutoTagOp(store, op) {
  const o = op && typeof op === 'object' && !Array.isArray(op) ? op : {}
  const type = String(o.type || '')
  const src = store && typeof store === 'object' && !Array.isArray(store) ? store : {}
  const base = normalizeTagStore(JSON.parse(JSON.stringify(src)))
  let next = {}
  let affectedFiles = 0
  const result = { type, affectedFiles: 0 }

  if (type === 'renameTag') {
    const fromName = canonicalTagName(o.from)
    const toName = canonicalTagName(o.to)
    if (!fromName) throw new Error('原标签名不能为空')
    if (!toName) throw new Error('新标签名不能为空')
    const fromKey = fromName.toLowerCase()
    const toKey = toName.toLowerCase()
    if (fromKey !== toKey && storeHasTagKey(base, toKey)) throw new Error(`已存在标签「${toName}」，请改用合并`)
    for (const [k, v] of Object.entries(base)) {
      const replaced = replaceTagNames(Array.isArray(v.tags) ? v.tags : [], new Set([fromKey]), toName)
      if (replaced) { next[k] = { ...v, tags: replaced }; affectedFiles++ }
      else next[k] = v
    }
    result.from = fromName
    result.to = toName
  } else if (type === 'mergeTags') {
    const toName = canonicalTagName(o.to)
    if (!toName) throw new Error('目标标签名不能为空')
    const toKey = toName.toLowerCase()
    const rawFrom = Array.isArray(o.from) ? o.from : (o.from === undefined || o.from === null ? [] : [o.from])
    const keys = new Set()
    for (const f of rawFrom) {
      const k = canonicalTagKey(f)
      if (k && k !== toKey) keys.add(k)
    }
    if (!keys.size) throw new Error('请至少选择一个要合并的源标签')
    // 目标自身也统一成 toName 的写法
    keys.add(toKey)
    for (const [k, v] of Object.entries(base)) {
      const replaced = replaceTagNames(Array.isArray(v.tags) ? v.tags : [], keys, toName)
      if (replaced) { next[k] = { ...v, tags: replaced }; affectedFiles++ }
      else next[k] = v
    }
    result.from = [...keys].filter((k) => k !== toKey)
    result.to = toName
  } else if (type === 'deleteTag') {
    const name = canonicalTagName(o.name)
    if (!name) throw new Error('标签名不能为空')
    const key = name.toLowerCase()
    for (const [k, v] of Object.entries(base)) {
      const tags = Array.isArray(v.tags) ? v.tags : []
      const out = tags.filter((t) => canonicalTagKey(t) !== key)
      if (out.length !== tags.length) { next[k] = { ...v, tags: out }; affectedFiles++ }
      else next[k] = v
    }
    result.name = name
  } else if (type === 'normalize') {
    for (const [k, v] of Object.entries(base)) {
      const tags = Array.isArray(v.tags) ? v.tags : []
      const out = normalizeTagNames(tags)
      if (JSON.stringify(out) !== JSON.stringify(tags)) { next[k] = { ...v, tags: out }; affectedFiles++ }
      else next[k] = v
    }
  } else if (type === 'attachTags') {
    const names = normalizeTagNames(Array.isArray(o.tags) ? o.tags : (o.tags == null ? [] : [o.tags]))
    if (!names.length) throw new Error('请至少提供一个要添加的标签')
    const rawPaths = Array.isArray(o.paths) ? o.paths : (o.paths == null ? [] : [o.paths])
    const targets = [...new Set(rawPaths.map((p) => path.resolve(String(p || ''))).filter(Boolean))]
    if (!targets.length) throw new Error('请至少选择一个文件')
    for (const [k, v] of Object.entries(base)) next[k] = v
    for (const k of targets) {
      const v = base[k]
      const cur = v && Array.isArray(v.tags) ? normalizeTagNames(v.tags) : []
      const merged = normalizeTagNames(cur.concat(names))
      if (JSON.stringify(merged) !== JSON.stringify(cur)) {
        next[k] = { ...(v || {}), tags: merged }
        affectedFiles++
      }
    }
    result.added = names
    result.targets = targets.length
  } else if (type === 'detachTags') {
    const rawTags = Array.isArray(o.tags) ? o.tags : (o.tags == null ? [] : [o.tags])
    const keys = new Set(rawTags.map((t) => canonicalTagKey(t)).filter(Boolean))
    if (!keys.size) throw new Error('请至少提供一个要移除的标签')
    const rawPaths = Array.isArray(o.paths) ? o.paths : (o.paths == null ? [] : [o.paths])
    const targets = [...new Set(rawPaths.map((p) => path.resolve(String(p || ''))).filter(Boolean))]
    if (!targets.length) throw new Error('请至少选择一个文件')
    const targetSet = new Set(targets)
    for (const [k, v] of Object.entries(base)) {
      if (!targetSet.has(k)) { next[k] = v; continue }
      const tags = Array.isArray(v.tags) ? v.tags : []
      const out = tags.filter((t) => !keys.has(canonicalTagKey(t)))
      if (out.length === tags.length) { next[k] = v; continue }
      affectedFiles++
      if (out.length) next[k] = { ...v, tags: out }
    }
    result.removed = [...keys]
    result.targets = targets.length
  } else {
    throw new Error('未知的自动标签操作')
  }

  result.affectedFiles = affectedFiles
  return { store: affectedFiles > 0 ? next : base, changed: affectedFiles > 0, affectedFiles, result }
}

// 读取 tags.json、应用治理操作并在有变化时写回；返回变更摘要（不含完整 store）
export function runAutoTagOp(paths, op) {
  const store = loadTagStore(paths)
  const out = applyAutoTagOp(store, op)
  if (out.changed) saveTagStore(paths, out.store)
  return { changed: out.changed, affectedFiles: out.affectedFiles, result: out.result }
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
