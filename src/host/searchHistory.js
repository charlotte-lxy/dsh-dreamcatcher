// 搜索记录持久化：单资源链接与 UP 主空间链接各自保存一份最近使用列表。
import path from 'node:path'
import { readJson, writeJsonAtomic } from './store.js'

export const SEARCH_HISTORY_LIMIT = 30
export const SEARCH_HISTORY_TYPES = ['single', 'up']

function fileOf(paths) {
  return path.join(paths.data, 'search-history.json')
}

export function normalizeSearchHistory(raw) {
  const out = { single: [], up: [] }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const type of SEARCH_HISTORY_TYPES) {
    const seen = new Set()
    const list = Array.isArray(raw[type]) ? raw[type] : []
    for (const item of list) {
      const url = typeof item === 'string' ? item.trim() : (item && typeof item.url === 'string' ? item.url.trim() : '')
      if (!url || seen.has(url)) continue
      seen.add(url)
      out[type].push({ url, at: Number(item && item.at) || 0 })
      if (out[type].length >= SEARCH_HISTORY_LIMIT) break
    }
  }
  return out
}

export function listSearchHistory(paths) {
  return normalizeSearchHistory(readJson(fileOf(paths), null))
}

export function addSearchHistory(paths, type, url) {
  if (!SEARCH_HISTORY_TYPES.includes(type)) throw new Error('搜索记录类型仅支持 single 或 up')
  const value = String(url == null ? '' : url).trim()
  if (!value) throw new Error('缺少搜索内容')
  if (value.length > 2048) throw new Error('搜索内容过长')
  const data = listSearchHistory(paths)
  data[type] = [{ url: value, at: Date.now() }, ...data[type].filter((it) => it.url !== value)].slice(0, SEARCH_HISTORY_LIMIT)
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
