// B 站接口（固定直连，原生 fetch）
import { UA, biliCookieHeader } from './auth.js'

export const MIXIN_TABLE = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35,
  27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
  37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4,
  22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
]
const PAGE_SIZE = 30
const PAGE_DELAY = 180
const MAX_PAGES = 200

function sleep(ms) {
  return new Promise((resolve) => { const t = setTimeout(resolve, ms); if (t.unref) t.unref() })
}

const BILI_HEADERS = {
  'User-Agent': UA,
  Referer: 'https://www.bilibili.com/',
  Origin: 'https://www.bilibili.com',
  Accept: 'application/json, text/plain, */*',
}

function biliRequestCodeMessage(code, msg) {
  if ([-352, -799, -412].includes(code)) return `B 站风控拦截（${code}），请稍后重试或确认登录态`
  if (code === -101) return '需要先登录 B 站'
  return `B 站接口返回 ${code}：${msg || '未知错误'}`
}

export function dateTextFromMs(ms) {
  const n = Number(ms) || 0
  if (n <= 0) return ''
  const d = new Date(n)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseLength(value) {
  const parts = String(value ?? '').trim().split(':').map((s) => Number(s))
  if (!parts.length || parts.some((n) => !Number.isFinite(n) || n < 0)) return 0
  let sec = 0
  for (const p of parts) sec = sec * 60 + p
  return Math.round(sec)
}

export function thumbUrl(pic) {
  let u = String(pic || '').trim()
  if (!u) return ''
  if (u.startsWith('//')) u = 'https:' + u
  else if (u.startsWith('http://')) u = 'https://' + u.slice(7)
  else if (!/^https?:\/\//i.test(u)) u = 'https://' + u
  try {
    const url = new URL(u)
    const base = url.origin + url.pathname
    return url.search ? `${base}@480w_270h_1c.webp${url.search}` : `${base}@480w_270h_1c.webp`
  } catch {
    return u
  }
}

export function mixinKey(imgUrl, subUrl) {
  const key = (u) => String(u || '').slice(String(u || '').lastIndexOf('/') + 1).split('.')[0]
  const raw = key(imgUrl) + key(subUrl)
  if (raw.length < 64) throw new Error('B 站签名数据异常，请稍后重试')
  return MIXIN_TABLE.map((i) => raw[i] || '').join('').slice(0, 32)
}

export function isChargingVideo(v) {
  return !!(v && (v.is_charging_arc || v.elec_arc_badge || Number(v.elec_arc_type) > 0))
}

export function signedSearchUrl(mid, page, mixin, specialType) {
  const params = {
    mid: String(mid),
    ps: String(PAGE_SIZE),
    pn: String(page),
    order: 'pubdate',
    platform: 'web',
    web_location: '1550101',
    wts: String(Math.floor(Date.now() / 1000)),
  }
  if (specialType) params.special_type = specialType
  const query = Object.keys(params)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(params[k]).replace(/[!'()*]/g, ''))}`)
    .join('&')
  // 使用同步简易 md5（纯 JS 实现见下），避免依赖 crypto 的异步细节
  const w_rid = md5Hex(query + mixin)
  return `https://api.bilibili.com/x/space/wbi/arc/search?${query}&w_rid=${w_rid}`
}

async function biliJson(url, opts = {}) {
  const { cookie = '', timeoutMs = 15000 } = opts
  const headers = { ...BILI_HEADERS }
  if (cookie) headers.Cookie = cookie
  let res
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) })
  } catch (err) {
    if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) throw new Error('请求 B 站超时，请稍后重试')
    throw new Error(`请求 B 站失败：${err && err.message ? err.message : err}`)
  }
  if (!res.ok) throw new Error(`B 站接口 HTTP ${res.status}`)
  let j
  try { j = await res.json() } catch { throw new Error('B 站接口返回内容无法解析') }
  if (j && typeof j.code === 'number' && j.code !== 0) throw new Error(biliRequestCodeMessage(j.code, j.message))
  return j
}

export async function fetchNav(cookie) {
  const j = await biliJson('https://api.bilibili.com/x/web-interface/nav', { cookie })
  return (j && j.data) || {}
}

/** 下载前核查：通过视频详情接口确认稿件是否仍然存在/可见。
 *  返回 { available: false, message } 表示稿件已下架/删除/不可见；其它错误（网络、超时、风控）原样抛出。 */
export async function checkVideoAvailable(bvid, opts = {}) {
  const id = String(bvid || '').trim()
  if (!/^BV[0-9A-Za-z]{10}$/.test(id)) return { available: true, checked: false }
  const cookie = opts.cookie !== undefined ? opts.cookie : (opts.paths ? biliCookieHeader(opts.paths) : '')
  try {
    await biliJson(`https://api.bilibili.com/x/web-interface/view?bvid=${id}`, { cookie, timeoutMs: opts.timeoutMs || 12000 })
    return { available: true, checked: true }
  } catch (err) {
    const msg = String(err && err.message ? err.message : err)
    if (/-404|62002|62004|62012|啥都木有|稿件不可见/.test(msg)) return { available: false, checked: true, message: msg }
    throw err
  }
}

export async function fetchUpProfile(mid, opts = {}) {
  try {
    const cookie = opts.cookie ?? biliCookieHeader(opts.paths)
    const j = await biliJson(`https://api.bilibili.com/x/web-interface/card?mid=${encodeURIComponent(mid)}`, { cookie })
    const card = (j && j.data && j.data.card) || {}
    return {
      mid: Number(mid) || Number(card.mid) || 0,
      name: String(card.name || ''),
      face: thumbFace(card.face),
    }
  } catch {
    return { mid: Number(mid) || 0, name: '', face: '' }
  }
}

function thumbFace(face) {
  let f = String(face || '')
  if (!f) return ''
  if (f.startsWith('//')) f = 'https:' + f
  return f
}

// 解析 b23.tv / bili2233.cn 短链，返回最终 URL
export async function resolveShortUrl(input) {
  let current = String(input || '').trim()
  for (let i = 0; i < 6; i++) {
    let u
    try { u = new URL(current) } catch { return current }
    const host = u.hostname.toLowerCase()
    if (!/(^|\.)b23\.tv$|(^|\.)bili2233\.cn$/.test(host)) return current
    let res
    try {
      res = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': UA, Referer: 'https://www.bilibili.com/' },
        signal: AbortSignal.timeout(10000),
      })
    } catch (err) {
      if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) throw new Error('解析 B 站短链超时，请稍后重试')
      throw new Error(`解析 B 站短链失败：${err && err.message ? err.message : err}`)
    }
    const loc = res.headers.get('location')
    try { if (res.body && res.body.cancel) await res.body.cancel() } catch { /* ignore */ }
    if (loc) {
      current = new URL(loc, current).href
      continue
    }
    return current
  }
  return current
}

export function parseMid(input) {
  const m = String(input || '').trim().match(/(?:^https?:\/\/)?(?:www\.|m\.)?space\.bilibili\.com\/(\d+)(?:\/(?:video|upload\/video)?)?\/*(?:[?#].*)?$/i)
  if (m) return Number(m[1])
  return 0
}

// 规范化 UP 主空间链接（支持短链），失败给出清晰中文错误
export async function normalizeSpaceUrl(input) {
  const raw = String(input || '').trim()
  if (!raw) throw new Error('请输入 UP 主空间链接')
  let finalUrl = raw
  if (/^https?:\/\/(?:www\.)?(?:b23\.tv|bili2233\.cn)\//i.test(raw)) {
    finalUrl = await resolveShortUrl(raw)
  }
  const mid = parseMid(finalUrl)
  if (!mid) {
    if (/space\.bilibili\.com/i.test(finalUrl)) throw new Error('无法识别 UP 主 UID，请使用 space.bilibili.com/<mid> 形式的链接')
    throw new Error('目前只支持 B 站 UP 主空间链接（space.bilibili.com/<mid>）')
  }
  return { mid, url: `https://space.bilibili.com/${mid}` }
}

async function fetchVideoPages(mid, mixin, specialType, opts = {}) {
  const stopIds = opts.stopIds instanceof Set ? opts.stopIds : new Set(opts.stopIds || [])
  const cookie = opts.cookie ?? ''
  const videos = []
  let total = 0
  let hit = false
  let page = 1
  for (; page <= MAX_PAGES; page++) {
    const url = signedSearchUrl(mid, page, mixin, specialType)
    const j = await biliJson(url, { cookie })
    const d = (j && j.data) || {}
    const list = (d.list && Array.isArray(d.list.vlist)) ? d.list.vlist : []
    if (d.page && Number.isFinite(Number(d.page.count))) total = Number(d.page.count)
    for (const v of list) {
      const id = String(v.bvid || '')
      if (!id) continue
      if (stopIds.has(id)) { hit = true; break }
      videos.push({
        id,
        url: `https://www.bilibili.com/video/${id}`,
        title: String(v.title || '').replace(/<[^>]+>/g, ''),
        thumb: thumbUrl(v.pic),
        duration: parseLength(v.length),
        created: Number(v.created) * 1000 || 0,
        dateText: dateTextFromMs(Number(v.created) * 1000 || 0),
        author: String(v.author || ''),
        charging: isChargingVideo(v),
        site: 'bilibili',
      })
    }
    if (hit) break
    const count = Number(d.page && d.page.count) || 0
    if (!list.length || page * PAGE_SIZE >= count) break
    await sleep(PAGE_DELAY)
  }
  return { videos, total, hit }
}

export async function listUpVideos(input, opts = {}) {
  const { mid, url } = await normalizeSpaceUrl(input)
  const cookie = opts.cookie !== undefined ? opts.cookie : biliCookieHeader(opts.paths)
  let mixin = ''
  try {
    const nav = await fetchNav(cookie)
    if (nav && nav.wbi_img) mixin = mixinKey(nav.wbi_img.img_url, nav.wbi_img.sub_url)
  } catch {
    // 没有签名密钥时仍尝试请求（可能被风控）
    mixin = ''
  }
  if (opts.onProgress) { try { opts.onProgress({ mid, page: 0, total: 0 }) } catch { /* ignore */ } }
  const merge = new Map()
  let total = 0
  let stopped = false
  // 先普通视频（不含充电专属），再充电专属
  const lists = ['', 'charging']
  for (const specialType of lists) {
    const r = await fetchVideoPages(mid, mixin, specialType, { cookie, stopIds: opts.stopIds })
    if (r.total > total) total = Math.max(total, r.total)
    if (r.hit) stopped = true
    for (const v of r.videos) {
      const prev = merge.get(v.id)
      if (prev) {
        // 充电列表的数据更准确地标注 charging
        merge.set(v.id, {
          ...prev,
          ...v,
          charging: prev.charging || v.charging,
          thumb: v.thumb || prev.thumb,
          title: v.title || prev.title,
        })
      } else {
        merge.set(v.id, v)
      }
    }
  }
  const videos = Array.from(merge.values()).sort((a, b) => b.created - a.created)
  const stoppedOut = stopped
  const profile = await fetchUpProfile(mid, { cookie })
  const author = profile.name || (videos[0] ? videos[0].author : '') || ''
  return { mid, url, author, face: profile.face || '', total: videos.length, listTotal: total, stopped: stoppedOut, videos }
}

export async function checkUpower(input, opts = {}) {
  const cookie = opts.cookie !== undefined ? opts.cookie : biliCookieHeader(opts.paths)
  let bvid = ''
  const s = String(input || '')
  const m = s.match(/BV[0-9A-Za-z]{10}/)
  if (m) bvid = m[0]
  if (!bvid) return { upowerExclusive: false }
  try {
    const j = await biliJson(`https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`, { cookie })
    const d = (j && j.data) || {}
    return { upowerExclusive: !!(d.is_upower_exclusive || d.is_upower_exclusive === 1) }
  } catch {
    return { upowerExclusive: false }
  }
}

// ---------------------------------------------------------------
// 同步 MD5（RFC 1321），用于 WBI 签名（w_rid）
// ---------------------------------------------------------------
function md5Hex(input) {
  const bytes = typeof input === 'string' ? utf8Bytes(input) : input
  const len = bytes.length
  const bitLen = len * 8
  const paddedLen = (((len + 8) >> 6) + 1) << 6
  const buf = new Uint8Array(paddedLen)
  buf.set(bytes)
  buf[len] = 0x80
  const dv = new DataView(buf.buffer)
  dv.setUint32(paddedLen - 8, bitLen >>> 0, true)
  dv.setUint32(paddedLen - 4, Math.floor(bitLen / 0x100000000), true)
  const K = new Uint32Array(64)
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0
  const S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ]
  let a0 = 0x67452301
  let b0 = 0xefcdab89
  let c0 = 0x98badcfe
  let d0 = 0x10325476
  const M = new Uint32Array(16)
  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) M[i] = dv.getUint32(off + i * 4, true)
    let A = a0, B = b0, C = c0, D = d0
    for (let i = 0; i < 64; i++) {
      let F, g
      if (i < 16) { F = (B & C) | (~B & D); g = i }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16 }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16 }
      else { F = C ^ (B | ~D); g = (7 * i) % 16 }
      F = (F + A + K[i] + M[g]) >>> 0
      A = D; D = C; C = B
      B = (B + ((F << S[i]) | (F >>> (32 - S[i])))) >>> 0
    }
    a0 = (a0 + A) >>> 0
    b0 = (b0 + B) >>> 0
    c0 = (c0 + C) >>> 0
    d0 = (d0 + D) >>> 0
  }
  const out = new Uint8Array(16)
  const odv = new DataView(out.buffer)
  odv.setUint32(0, a0, true); odv.setUint32(4, b0, true); odv.setUint32(8, c0, true); odv.setUint32(12, d0, true)
  let hex = ''
  for (const b of out) hex += b.toString(16).padStart(2, '0')
  return hex
}

function utf8Bytes(s) {
  return new TextEncoder().encode(s)
}

export const _internal = { md5Hex }
