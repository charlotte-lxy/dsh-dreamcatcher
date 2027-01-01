'use strict'
/** 客户端与宿主之间的同源 HTTP 桥：RPC（POST JSON）与事件（SSE）。 */
export const PREFIX = '/api/dsh-dreamcatcher'

let mediaBase = ''

/** 设置本机独立媒体服务的基址；传空字符串表示回退同源路由（远程访问 DSH 时使用）。 */
export function setMediaBase(base) {
  mediaBase = typeof base === 'string' ? base.replace(/\/+$/, '') : ''
}

/** 当前使用的本机媒体基址，未启用独立媒体服务时为空字符串。 */
export function getMediaBase() {
  return mediaBase
}

/** 绿联云视频流地址：/stream?path=... 支持 Range，可直接作为 <video src> 使用。 */
export function streamUrl(path) {
  const base = mediaBase || PREFIX
  return `${base}/stream?path=${encodeURIComponent(String(path || ''))}`
}

export async function rpc(channel, args = {}) {
  const res = await fetch(`${PREFIX}/rpc`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ channel, args }),
  })
  if (!res.ok) throw new Error(`宿主请求失败（HTTP ${res.status}）`)
  let data
  try {
    data = await res.json()
  } catch {
    throw new Error('宿主返回了无法解析的数据')
  }
  if (!data || data.ok !== true) {
    throw new Error((data && data.error && data.error.message) || '操作失败')
  }
  return data.result
}

/** 订阅宿主 SSE；返回取消函数。EventSource 自带断线重连。 */
export function subscribeEvents(onEvent) {
  let es = null
  let closed = false
  try {
    es = new EventSource(`${PREFIX}/events`)
  } catch {
    return () => {}
  }
  es.onmessage = (ev) => {
    try {
      const msg = JSON.parse(ev.data)
      if (msg && typeof msg.channel === 'string') onEvent(msg.channel, msg.args)
    } catch { /* 忽略坏帧 */ }
  }
  es.onerror = () => { /* 浏览器自动重连 */ }
  return () => {
    closed = true
    if (es) es.close()
  }
}

export function errText(err) {
  if (!err) return '未知错误'
  return err.message || String(err)
}

export function fmtSize(bytes) {
  const n = Number(bytes) || 0
  if (n <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  let v = n
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++ }
  return `${i === 0 ? v : v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)} ${units[i]}`
}

export function fmtSpeed(bytesPerSec) {
  const n = Number(bytesPerSec) || 0
  if (n <= 0) return '—'
  return `${fmtSize(n)}/s`
}

export function fmtDuration(sec) {
  const n = Math.max(0, Math.round(Number(sec) || 0))
  if (!n) return '—'
  const h = Math.floor(n / 3600)
  const m = Math.floor((n % 3600) / 60)
  const s = n % 60
  const two = (x) => String(x).padStart(2, '0')
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}

export function fmtEta(sec) {
  const n = Number(sec)
  if (!Number.isFinite(n) || n < 0) return '—'
  if (n < 60) return `${Math.round(n)} 秒`
  if (n < 3600) return `${Math.floor(n / 60)} 分 ${Math.round(n % 60)} 秒`
  return `${Math.floor(n / 3600)} 小时 ${Math.floor((n % 3600) / 60)} 分`
}

export function fmtPercent(p) {
  const n = Number(p)
  if (!Number.isFinite(n)) return ''
  return `${n.toFixed(1)}%`
}

export function fmtTime(ts) {
  if (!ts) return '—'
  const d = new Date(ts)
  if (isNaN(d.getTime())) return '—'
  const two = (x) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
}

export const STATUS_TEXT = {
  queued: '排队中',
  downloading: '下载中',
  done: '已完成',
  failed: '失败',
  canceled: '已取消',
  interrupted: '被中断',
}

export const FILTER_TEXT = { all: '全部视频', normal: '仅普通视频', charging: '仅充电视频' }
export const TYPE_TEXT = { up: 'B站 UP主', playlist: 'Hanime 播放清单', uploader: 'Hanime 上传者', search: 'Hanime 搜索' }

export const SITE_TEXT = { bilibili: '哔哩哔哩', hanime: 'Hanime1.me', youtube: 'YouTube', other: '其他站点' }
