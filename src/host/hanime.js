// Hanime1.me 解析与订阅列表（纯 Node fetch，经代理设置）
import { siteFetch, siteFetchText } from './proxyFetch.js'
import { UA } from './auth.js'

const QUALITY_TAG_RE = /^(?:\d{3,4}p|4k|8k|uhd|fhd|hd)$/i
const HANIME_ORIGIN = 'https://hanime1.me'

function sleep(ms) {
  return new Promise((resolve) => { const t = setTimeout(resolve, ms); if (t.unref) t.unref() })
}

function headersFor(referer) {
  return {
    'User-Agent': UA,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'zh-TW,zh;q=0.9,en;q=0.8',
    Referer: referer || HANIME_ORIGIN + '/',
  }
}

async function pageHtml(url, opts = {}) {
  const settings = opts.settings
  const timeoutMs = opts.timeoutMs || 20000
  let res
  try {
    res = await siteFetch(url, { settings, headers: headersFor(opts.referer), timeoutMs })
  } catch (err) {
    const msg = err && err.message ? err.message : String(err)
    if (/超时/.test(msg)) throw new Error('访问 hanime1.me 超时，请检查网络或代理设置')
    throw new Error(`访问 hanime1.me 失败：${msg}`)
  }
  let text = ''
  try { text = await res.text() } catch (err) {
    throw new Error(`读取 hanime1.me 页面失败：${err && err.message ? err.message : err}`)
  }
  if (!res.ok) {
    throw new Error(`hanime 页面 HTTP ${res.status}`)
  }
  return text
}

// 兼容旧导出：按指定 referer 抓取文本
export async function fetchText(url, opts = {}) {
  return await pageHtml(url, opts)
}

export function decodeEntities(s) {
  return String(s || '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => { try { return String.fromCodePoint(Number(n)) } catch { return '' } })
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => { try { return String.fromCodePoint(parseInt(n, 16)) } catch { return '' } })
}

export function stripTags(s) {
  return String(s || '').replace(/<[^>]*>/g, ' ')
}

export function metaContent(html, key) {
  const src = String(html || '')
  const esc = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`<meta[^>]+(?:name|property)=["']${esc}["'][^>]*content=["']([^"']*)["']`, 'i')
  const m = src.match(re)
  if (m) return decodeEntities(m[1]).trim()
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:name|property)=["']${esc}["']`, 'i')
  const m2 = src.match(re2)
  return m2 ? decodeEntities(m2[1]).trim() : ''
}

export function parseUploader(html, title) {
  const src = String(html || '')
  const a = src.match(/<a[^>]+href=["']https?:\/\/hanime1\.me\/user\/\d+[^"']*["'][^>]*>([\s\S]*?)<\/a>/i)
  if (a) {
    const t = decodeEntities(stripTags(a[1])).replace(/\s+/g, ' ').trim()
    if (t) return t
  }
  const m = String(title || '').match(/^\s*\[([^\]]+)\]/)
  return m ? m[1].trim() : ''
}

export function parseTags(html) {
  const src = String(html || '')
  const out = []
  const push = (t) => {
    const v = decodeEntities(t).trim()
    if (v && !QUALITY_TAG_RE.test(v) && !out.includes(v)) out.push(v)
  }
  const kw = metaContent(src, 'keywords')
  if (kw) for (const t of kw.split(',')) push(t)
  const idx = src.indexOf('tags%5B%5D')
  if (idx >= 0) {
    const slice = src.slice(0, idx)
    const idx2 = slice.lastIndexOf('/search?genre=')
    if (idx2 >= 0) {
      const m = slice.slice(idx2).match(/\/search\?genre=([^"'&\s]+)/)
      if (m) { try { push(decodeURIComponent(m[1].replace(/\+/g, ' '))) } catch { /* ignore */ } }
    }
  }
  return out
}

export function parseFormats(html) {
  const src = String(html || '')
  const seen = new Map()
  const add = (url, height) => {
    if (!url) return
    const h = Number(height)
    if (!Number.isFinite(h) || h <= 0) return
    const key = h
    if (!seen.has(key)) {
      seen.set(key, {
        format_id: `${h}p`,
        height: h,
        ext: 'mp4',
        vcodec: 'avc1',
        acodec: 'mp4a',
        tbr: 0,
        filesize: 0,
        note: '',
        url,
      })
    }
  }
  let m
  const sourceRe = /<source[^>]+src=["']([^"']+)["']/gi
  while ((m = sourceRe.exec(src))) {
    const url = decodeEntities(m[1])
    const hm = url.match(/-(\d{3,4})p\.(?:mp4|m3u8)(?:[?#]|$)/i)
    if (hm) add(url, hm[1])
  }
  if (!seen.size) {
    const directRe = /https?:\/\/vdownload\.hembed\.com\/[^"'\s<>]+?-\d{3,4}p\.mp4[^"'\s<>]*/gi
    while ((m = directRe.exec(src))) {
      const url = decodeEntities(m[0])
      const hm = url.match(/-(\d{3,4})p\.mp4/i)
      if (hm) add(url, hm[1])
    }
  }
  const formats = Array.from(seen.values()).sort((a, b) => b.height - a.height)
  if (!formats.length) throw new Error('没有在 hanime1.me 页面找到可下载的视频源（可能被反爬拦截，或页面已改版）')
  return formats
}

export function parsePage(html, id) {
  const titleRaw = metaContent(html, 'og:title') || stripTags((String(html).match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '')
  const title = decodeEntities(titleRaw).replace(/\s*-\s*Hanime1\.me\s*$/i, '').trim()
  const uploader = parseUploader(html, title)
  const dm = String(html).match(/\b(\d{4}-\d{2}-\d{2})\b/)
  const uploadDate = dm ? dm[1] : ''
  const dur = Number(metaContent(html, 'og:video:duration')) || 0
  return {
    id: String(id),
    site: 'hanime',
    url: `${HANIME_ORIGIN}/watch?v=${id}`,
    title: title || `Hanime ${id}`,
    uploader: uploader || 'Hanime',
    uploadDate,
    duration: Number.isFinite(dur) ? dur : 0,
    thumbnail: metaContent(html, 'og:image'),
    tags: parseTags(html),
    formats: [],
    audio: false,
  }
}

export function parseId(input) {
  let u
  try { u = new URL(String(input || '').trim()) } catch { return '' }
  const host = u.hostname.toLowerCase()
  if (host !== 'hanime1.me' && !host.endsWith('.hanime1.me')) return ''
  const v = u.searchParams.get('v')
  if (v && /^\d+$/.test(v)) return v
  const m = u.pathname.match(/\/watch\/(\d+)/)
  if (m) return m[1]
  return ''
}

export function isUrl(input) {
  return /^https?:\/\//i.test(String(input || '').trim())
}

export async function probe(input, opts = {}) {
  const raw = String(input || '').trim()
  const id = parseId(raw)
  if (!id) throw new Error('目前只支持 hanime1.me 的观看页链接（https://hanime1.me/watch?v=...）')
  const url = `${HANIME_ORIGIN}/watch?v=${id}`
  const html = await pageHtml(url, { settings: opts.settings, referer: HANIME_ORIGIN + '/' })
  const info = parsePage(html, id)
  const formats = parseFormats(html)
  if (!info.thumbnail) info.thumbnail = ''
  return { ...info, formats }
}

export function sanitizeName(s) {
  return String(s || '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '')
}

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function outputPath(outDir, info, authorOverride) {
  const uploader = sanitizeName(authorOverride || info.uploader || 'Hanime') || 'Hanime'
  const date = String(info.uploadDate || today()).replace(/[^0-9-]/g, '') || today()
  let title = String(info.title || `Hanime ${info.id}`).replace(/^\s*\[[^\]]+\]\s*/, '')
  title = sanitizeName(title).slice(0, 120).trim()
  const base = `${uploader}_${date}_${title} [${info.id}]`
  return {
    dir: requirePathJoin(outDir, uploader),
    file: requirePathJoin(outDir, uploader, base + '.mp4'),
  }
}

import path from 'node:path'
function requirePathJoin(...parts) {
  return path.join(...parts)
}

export function pickFormat(formats, maxHeight) {
  const list = Array.isArray(formats) ? formats : []
  if (!list.length) return null
  const max = Number(maxHeight) || 0
  if (!max) return list[0]
  return list.find((f) => Number(f.height) <= max) || list[0]
}

export async function fetchTags(input, opts = {}) {
  const info = await probe(input, opts)
  return info.tags || []
}

// ------------------------------------------------------------------
// 订阅列表解析
// ------------------------------------------------------------------
export function relativeToMs(text, now = Date.now()) {
  const s = String(text || '')
  const m = s.match(/(\d+)\s*(分鐘|分钟|小時|小时|天|週|周|個月|个月|年)前/)
  if (!m) return now
  const n = Number(m[1]) || 0
  const unit = m[2]
  let ms = 0
  if (/分鐘|分钟/.test(unit)) ms = n * 60 * 1000
  else if (/小時|小时/.test(unit)) ms = n * 3600 * 1000
  else if (unit === '天') ms = n * 24 * 3600 * 1000
  else if (/週|周/.test(unit)) ms = n * 7 * 24 * 3600 * 1000
  else if (/個月|个月/.test(unit)) ms = n * 30 * 24 * 3600 * 1000
  else if (unit === '年') ms = n * 365 * 24 * 3600 * 1000
  return now - ms
}

export function parseCardDate(block) {
  const src = String(block || '')
  const a = src.match(/<span[^>]*class=["'][^"']*subtitle-time[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)
  if (a) {
    const t = decodeEntities(stripTags(a[1])).trim()
    if (t) return t
  }
  const b = src.match(/<div[^>]*class=["'][^"']*meta-stats[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)
  if (b) {
    const t = decodeEntities(stripTags(b[1])).trim()
    if (t) return t
  }
  const c = src.match(/\d+\s*(?:分鐘|分钟|小時|小时|天|週|周|個月|个月|年)前/)
  return c ? c[0] : ''
}

export function parseCardTitle(block) {
  const src = String(block || '')
  let m = src.match(/<h4[^>]*class=["'][^"']*video-title[^"']*["'][^>]*>([\s\S]*?)<\/h4>/i)
  if (!m) m = src.match(/<[^>]+class=["'][^"']*title[^"']*["'][^>]*>([\s\S]*?)<\/[^>]+>/i)
  if (!m) m = src.match(/<div[^>]+title=["']([^"']*)["']/i)
  return m ? decodeEntities(stripTags(m[1])).replace(/\s+/g, ' ').trim() : ''
}

export function imgSrcByClass(block, cls) {
  const src = String(block || '')
  const esc = cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`<img[^>]*class=["'][^"']*${esc}[^"']*["'][^>]*>`, 'i')
  const tag = (src.match(re) || [])[0]
  if (!tag) return ''
  const sm = tag.match(/\b(?:data-src|data-original|src)=["']([^"']+)["']/i)
  return sm ? decodeEntities(sm[1]) : ''
}

export function parseCardThumb(block) {
  return imgSrcByClass(block, 'main-thumb') || (function () {
    const m = String(block || '').match(/<img[^>]+src=["']([^"']+)["']/i)
    return m ? decodeEntities(m[1]) : ''
  })()
}

export function parseCardUploader(block, fallback) {
  const src = String(block || '')
  let m = src.match(/<div[^>]*class=["'][^"']*meta-author[^"']*["'][^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i)
  if (!m) m = src.match(/<div[^>]*class=["'][^"']*subtitle[^"']*["'][^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i)
  if (!m) m = src.match(/<a[^>]+href=["']https?:\/\/hanime1\.me\/user\/\d+[^"']*["'][^>]*>([\s\S]*?)<\/a>/i)
  if (m) {
    const t = decodeEntities(stripTags(m[1])).replace(/\s+/g, ' ').trim()
    if (t) return t
  }
  return fallback || ''
}

function parseDurationText(block) {
  const src = String(block || '')
  const m = src.match(/<div[^>]*class=["'][^"']*duration[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)
  if (!m) return 0
  const t = decodeEntities(stripTags(m[1])).trim()
  const parts = t.split(':').map((n) => Number(n))
  if (!parts.length || parts.some((n) => !Number.isFinite(n))) return 0
  let sec = 0
  for (const p of parts) sec = sec * 60 + p
  return Math.round(sec)
}

function parseCards(html, fallbackUploader) {
  const out = []
  const seen = new Set()
  const src = String(html || '')
  let blocks = src.split(/<div[^>]*class=["'][^"']*user-tab-item-wrapper[^"']*["'][^>]*>/i).slice(1)
  if (!blocks.length) blocks = src.split(/<div[^>]*class=["'][^"']*video-item-container[^"']*["'][^>]*>/i).slice(1)
  for (const block of blocks) {
    const wm = block.match(/\/watch\?v=(\d+)/) || block.match(/watch\?v=(\d+)/)
    if (!wm) continue
    const id = wm[1]
    if (seen.has(id)) continue
    const title = parseCardTitle(block)
    if (!title) continue
    seen.add(id)
    const dateText = parseCardDate(block)
    const created = relativeToMs(dateText, Date.now())
    out.push({
      id,
      url: `${HANIME_ORIGIN}/watch?v=${id}`,
      title,
      thumb: parseCardThumb(block),
      duration: parseDurationText(block),
      created,
      dateText,
      uploader: parseCardUploader(block, fallbackUploader),
      charging: false,
      site: 'hanime',
    })
  }
  return out
}

export function parseListCards(html) {
  return parseCards(html, '')
}

export function parseSearchCards(html) {
  return parseCards(html, '')
}

export function parseSubscriptionUrl(input) {
  const raw = String(input || '').trim()
  let u
  try { u = new URL(raw) } catch { throw new Error('请输入有效的 Hanime 订阅链接') }
  const host = u.hostname.toLowerCase()
  if (host !== 'hanime1.me' && !host.endsWith('.hanime1.me')) throw new Error('目前只支持 hanime1.me 的播放清单、上传者或搜索链接')
  if (u.pathname === '/playlist') {
    const list = u.searchParams.get('list')
    if (!list || !/^[A-Za-z0-9_-]+$/.test(list)) throw new Error('Hanime 播放清单链接缺少有效的 list 参数')
    return { type: 'playlist', id: list, url: `${HANIME_ORIGIN}/playlist?list=${encodeURIComponent(list)}&sort=latest` }
  }
  const um = u.pathname.match(/^\/user\/(\d+)/)
  if (um) return { type: 'uploader', id: um[1], url: `${HANIME_ORIGIN}/user/${um[1]}` }
  if (u.pathname.startsWith('/search')) {
    const q = u.searchParams.get('query') || u.searchParams.get('q') || ''
    if (!q.trim()) throw new Error('Hanime 搜索链接缺少 query 参数')
    return { type: 'search', id: q.trim(), query: q.trim(), url: `${HANIME_ORIGIN}/search?query=${encodeURIComponent(q.trim())}` }
  }
  throw new Error('目前只支持 hanime1.me 的播放清单（/playlist?list=...）、上传者（/user/<id>）或搜索（/search?query=...）链接')
}

function maxPage(html) {
  let max = 1
  const re = /[?&]page=(\d+)/g
  let m
  while ((m = re.exec(String(html || '')))) {
    const n = Number(m[1])
    if (Number.isFinite(n) && n > max) max = n
  }
  return Math.min(50, max)
}

function dedupeVideos(videos) {
  const seen = new Set()
  const out = []
  for (const v of videos || []) {
    if (!v || !v.id || seen.has(v.id)) continue
    seen.add(v.id)
    out.push(v)
  }
  return out
}

async function collectPages(baseUrl, opts, parseHtml) {
  const settings = opts.settings
  const out = []
  let firstHtml = ''
  let firstPage = 1
  for (let page = 1; page <= 50; page++) {
    const url = page === 1 ? baseUrl : `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}page=${page}`
    const html = await pageHtml(url, { settings, referer: HANIME_ORIGIN + '/' })
    if (page === 1) { firstHtml = html; firstPage = maxPage(html) }
    const cards = parseHtml(html)
    for (const v of cards) out.push(v)
    if (opts.onProgress) { try { opts.onProgress({ page, total: dedupeVideos(out).length }) } catch { /* ignore */ } }
    if (page >= firstPage) break
    await sleep(180)
  }
  return { videos: dedupeVideos(out), firstHtml }
}

export async function listPlaylist(input, opts = {}) {
  const meta = typeof input === 'string' ? parseSubscriptionUrl(input) : input
  if (!meta || meta.type !== 'playlist') throw new Error('不是有效的 Hanime 播放清单链接')
  const base = `${HANIME_ORIGIN}/playlist?list=${encodeURIComponent(meta.id)}&sort=latest`
  const { videos, firstHtml } = await collectPages(base, opts, parseListCards)
  if (!videos.length) throw new Error('播放清单里没有找到视频')
  const html = firstHtml
  const tm = html.match(/<h1[^>]*class=["'][^"']*playlist-title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i)
  const title = tm ? decodeEntities(stripTags(tm[1])).replace(/\s+/g, ' ').trim() : ''
  const cover = imgSrcByClass(html, 'playlist-main-thumbnail')
  const am = html.match(/<a[^>]+href=["'][^"']*\/user\/\d+[^"']*["'][^>]*>([\s\S]*?)<\/a>/i)
  const author = am ? decodeEntities(stripTags(am[1])).replace(/\s+/g, ' ').trim() : ''
  return {
    site: 'hanime',
    type: 'playlist',
    id: meta.id,
    listId: meta.id,
    url: base,
    name: title || `Hanime 清单 ${meta.id}`,
    face: cover,
    author,
    videos,
  }
}

export async function listUploader(input, opts = {}) {
  const meta = typeof input === 'string' ? parseSubscriptionUrl(input) : input
  if (!meta || meta.type !== 'uploader') throw new Error('不是有效的 Hanime 上传者链接')
  const base = `${HANIME_ORIGIN}/user/${meta.id}/uploaded`
  const settings = opts.settings
  const out = []
  let firstHtml = ''
  let firstPage = 1
  for (let page = 1; page <= 50; page++) {
    const url = page === 1 ? base : `${base}?page=${page}`
    const html = await pageHtml(url, { settings, referer: HANIME_ORIGIN + '/' })
    if (page === 1) { firstHtml = html; firstPage = maxPage(html) }
    for (const v of parseCards(html, '')) out.push(v)
    if (opts.onProgress) { try { opts.onProgress({ page, total: dedupeVideos(out).length }) } catch { /* ignore */ } }
    if (page >= firstPage) break
    await sleep(180)
  }
  const videos = dedupeVideos(out)
  if (!videos.length) throw new Error('上传者页面里没有找到视频')
  const html = firstHtml
  const nm = html.match(/<h1[^>]*class=["'][^"']*profile-display-name[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i)
  let name = nm ? decodeEntities(stripTags(nm[1])).replace(/\s+/g, ' ').trim() : ''
  let face = imgSrcByClass(html, 'profile-avatar')
  if (!face) {
    const fm = html.match(/<div[^>]*class=["'][^"']*profile-avatar-wrapper[^"']*["'][^>]*>[\s\S]*?<img[^>]+src=["']([^"']+)["']/i)
    face = fm ? decodeEntities(fm[1]) : ''
  }
  return {
    site: 'hanime',
    type: 'uploader',
    id: meta.id,
    userId: meta.id,
    url: `${HANIME_ORIGIN}/user/${meta.id}`,
    name: name || `Hanime 上传者 ${meta.id}`,
    face,
    author: name || '',
    videos,
  }
}

export async function listSearch(input, opts = {}) {
  const meta = typeof input === 'string' ? parseSubscriptionUrl(input) : input
  if (!meta || meta.type !== 'search') throw new Error('不是有效的 Hanime 搜索链接')
  const q = meta.query || meta.id
  const base = `${HANIME_ORIGIN}/search?query=${encodeURIComponent(q)}`
  const { videos } = await collectPages(base, opts, parseSearchCards)
  if (!videos.length) throw new Error('搜索结果里没有找到视频')
  return {
    site: 'hanime',
    type: 'search',
    id: q,
    query: q,
    url: base,
    name: q,
    face: videos[0] ? videos[0].thumb : '',
    author: q,
    videos,
  }
}

export async function listSubscription(input, opts = {}) {
  const meta = typeof input === 'string' ? parseSubscriptionUrl(input) : input
  if (!meta || !meta.type) throw new Error('不是有效的 Hanime 订阅链接')
  if (meta.type === 'playlist') return await listPlaylist(meta, opts)
  if (meta.type === 'uploader') return await listUploader(meta, opts)
  if (meta.type === 'search') return await listSearch(meta, opts)
  throw new Error('不支持的 Hanime 订阅类型：' + meta.type)
}
