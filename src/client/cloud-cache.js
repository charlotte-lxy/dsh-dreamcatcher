'use strict'
/** 云文件本地缓存：目录结构（localStorage）与视频首帧缩略图（IndexedDB）。 */

const DIR_PREFIX = 'dc.clouddir.v1:'
const LAST_DIR_KEY = 'dc.cloudfiles.lastdir.v1'
const FILTER_KEY = 'dc.cloudfiles.filter.v1'
const DB_NAME = 'dreamcatcher-media-cache'
const DB_VERSION = 1
const STORE = 'thumbs'
const THUMB_LIMIT = 400

function ls() {
  try { return window.localStorage } catch { return null }
}

export function readLastDir() {
  const s = ls()
  if (!s) return ''
  try { return s.getItem(LAST_DIR_KEY) || '' } catch { return '' }
}

export function writeLastDir(p) {
  const s = ls()
  if (!s) return
  try { s.setItem(LAST_DIR_KEY, String(p || '')) } catch { /* ignore */ }
}

export function readCloudFilter() {
  const s = ls()
  if (!s) return 'all'
  try {
    const v = s.getItem(FILTER_KEY)
    return v === 'video' || v === 'audio' || v === 'image' || v === 'other' ? v : 'all'
  } catch { return 'all' }
}

export function writeCloudFilter(f) {
  const s = ls()
  if (!s) return
  try { s.setItem(FILTER_KEY, String(f || 'all')) } catch { /* ignore */ }
}

const SORT_KEY = 'dc.cloudfiles.sort.v1'
const DISPLAY_KEY = 'dc.cloudfiles.display.v1'
const ADV_FILTER_KEY = 'dc.cloudfiles.advfilter.v1'
const SORT_KEYS = ['name', 'mtime', 'ctime', 'size', 'rating']
const RATING_VALUES = ['all', 'none', '1', '2', '3', '4', '5']
const DATE_VALUES = ['all', 'today', '7d', '30d', '90d']

export function readCloudSort() {
  const def = { key: 'name', dir: 'asc' }
  const s = ls()
  if (!s) return def
  try {
    const raw = s.getItem(SORT_KEY)
    if (!raw) return def
    const d = JSON.parse(raw)
    if (!d || !SORT_KEYS.includes(d.key)) return def
    return { key: d.key, dir: d.dir === 'desc' ? 'desc' : 'asc' }
  } catch { return def }
}

export function writeCloudSort(v) {
  const s = ls()
  if (!s) return
  try {
    s.setItem(SORT_KEY, JSON.stringify({
      key: SORT_KEYS.includes(v && v.key) ? v.key : 'name',
      dir: v && v.dir === 'desc' ? 'desc' : 'asc',
    }))
  } catch { /* ignore */ }
}

export function readCloudDisplay() {
  const def = { uploadDate: true, size: true, tags: true, rating: true }
  const s = ls()
  if (!s) return def
  try {
    const raw = s.getItem(DISPLAY_KEY)
    if (!raw) return def
    const d = JSON.parse(raw)
    if (!d || typeof d !== 'object') return def
    const out = { ...def }
    for (const k of ['uploadDate', 'size', 'tags', 'rating']) if (typeof d[k] === 'boolean') out[k] = d[k]
    return out
  } catch { return def }
}

export function writeCloudDisplay(v) {
  const s = ls()
  if (!s) return
  try {
    const src = v || {}
    s.setItem(DISPLAY_KEY, JSON.stringify({
      uploadDate: !!src.uploadDate, size: !!src.size, tags: !!src.tags, rating: !!src.rating,
    }))
  } catch { /* ignore */ }
}

export function readCloudAdvFilter() {
  const def = { tags: [], tagMode: 'any', untagged: false, rating: 'all', date: 'all' }
  const s = ls()
  if (!s) return def
  try {
    const raw = s.getItem(ADV_FILTER_KEY)
    if (!raw) return def
    const d = JSON.parse(raw)
    if (!d || typeof d !== 'object') return def
    return {
      tags: Array.isArray(d.tags) ? d.tags.filter((x) => typeof x === 'string' && x) : [],
      tagMode: d.tagMode === 'all' ? 'all' : 'any',
      untagged: !!d.untagged,
      rating: RATING_VALUES.includes(d.rating) ? d.rating : 'all',
      date: DATE_VALUES.includes(d.date) ? d.date : 'all',
    }
  } catch { return def }
}

export function writeCloudAdvFilter(v) {
  const s = ls()
  if (!s) return
  try {
    const src = v || {}
    s.setItem(ADV_FILTER_KEY, JSON.stringify({
      tags: Array.isArray(src.tags) ? src.tags.filter((x) => typeof x === 'string' && x) : [],
      tagMode: src.tagMode === 'all' ? 'all' : 'any',
      untagged: !!src.untagged,
      rating: RATING_VALUES.includes(src.rating) ? src.rating : 'all',
      date: DATE_VALUES.includes(src.date) ? src.date : 'all',
    }))
  } catch { /* ignore */ }
}

/** 读取某个目录的本地缓存；没有缓存或数据损坏时返回 null。 */
export function readDirCache(path) {
  const s = ls()
  if (!s) return null
  try {
    const raw = s.getItem(DIR_PREFIX + path)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!data || !Array.isArray(data.dirs) || !Array.isArray(data.files)) return null
    return { dirs: data.dirs, files: data.files, ts: Number(data.ts) || 0 }
  } catch { return null }
}

/** 写入某个目录的本地缓存，返回写入时间戳；配额不足等写入失败时静默返回 0。 */
export function writeDirCache(path, dirs, files) {
  const s = ls()
  if (!s) return 0
  const ts = Date.now()
  try {
    s.setItem(DIR_PREFIX + path, JSON.stringify({ ts, dirs: dirs || [], files: files || [] }))
    return ts
  } catch { return 0 }
}

/** 视频缩略图缓存键：同一文件大小与修改时间变化后自动失效。 */
export function thumbKeyOf(file) {
  return `${(file && file.path) || ''}|${Number((file && file.size) || 0)}|${Number((file && file.mtime) || 0)}`
}

let dbPromise = null

function openDb() {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') { resolve(null); return }
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch { resolve(null) }
  })
  return dbPromise
}

/** 读取已缓存的视频首帧图（dataURL）；未命中或不可用时返回空字符串。 */
export async function getThumb(key) {
  const db = await openDb()
  if (!db) return ''
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).get(key)
      req.onsuccess = () => {
        const raw = req.result
        const v = raw && typeof raw === 'object' ? raw.dataUrl : raw
        resolve(typeof v === 'string' && v.startsWith('data:image/') ? v : '')
      }
      req.onerror = () => resolve('')
    } catch { resolve('') }
  })
}

/** 缓存视频首帧图；超过上限时按写入时间淘汰最旧的一批。 */
export async function putThumb(key, dataUrl) {
  const db = await openDb()
  if (!db) return
  try {
    const tx = db.transaction(STORE, 'readwrite')
    const st = tx.objectStore(STORE)
    st.put({ dataUrl, ts: Date.now() }, key)
    tx.oncomplete = () => { pruneThumbs(db).catch(() => {}) }
  } catch { /* ignore */ }
}

function pruneThumbs(db) {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite')
      const st = tx.objectStore(STORE)
      const cnt = st.count()
      cnt.onsuccess = () => {
        const count = cnt.result
        if (count <= THUMB_LIMIT) { resolve(); return }
        const all = st.getAll()
        const keys = st.getAllKeys()
        keys.onsuccess = () => {
          try {
            const rows = (all.result || []).map((v, i) => ({ key: keys.result[i], ts: (v && v.ts) || 0 }))
            rows.sort((a, b) => a.ts - b.ts)
            const remove = Math.max(0, count - Math.floor(THUMB_LIMIT * 0.8))
            for (const r of rows.slice(0, remove)) st.delete(r.key)
          } catch { /* ignore */ }
          resolve()
        }
        keys.onerror = () => resolve()
      }
      cnt.onerror = () => resolve()
    } catch { resolve() }
  })
}

/** 清空目录结构缓存（设置或测试用）。 */
export function clearDirCache() {
  const s = ls()
  if (!s) return
  try {
    const keys = []
    for (let i = 0; i < s.length; i += 1) {
      const k = s.key(i)
      if (k && k.startsWith(DIR_PREFIX)) keys.push(k)
    }
    for (const k of keys) s.removeItem(k)
  } catch { /* ignore */ }
}
