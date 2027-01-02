'use strict'
import * as React from 'react'
import { rpc, errText, fmtSize, fmtTime, streamUrl, subscribeEvents } from '../api.js'
import { Btn, SegTabs, Spinner, Notice, Modal, Empty, Checkbox, Select } from '../ui.jsx'
import {
  readDirCache, writeDirCache, readLastDir, writeLastDir, readCloudFilter, writeCloudFilter,
  thumbKeyOf, getThumb, putThumb,
  readCloudSort, writeCloudSort, readCloudDisplay, writeCloudDisplay, readCloudAdvFilter, writeCloudAdvFilter,
} from '../cloud-cache.js'

const h = React.createElement

const VIDEO_RE = /\.(mp4|m4v|mov|webm|mkv|avi|ts|flv)$/i
const AUDIO_RE = /\.(mp3|m4a|flac|wav|aac|ogg|opus)$/i
const IMAGE_RE = /\.(jpg|jpeg|png|gif|webp|bmp|avif)$/i

const KIND_LABEL = { video: '视频', audio: '音频', image: '图片', other: '文件' }

function kindOf(name) {
  const s = String(name || '')
  if (VIDEO_RE.test(s)) return 'video'
  if (AUDIO_RE.test(s)) return 'audio'
  if (IMAGE_RE.test(s)) return 'image'
  return 'other'
}

function joinSeg(base, name) {
  return base === '/' ? '/' + name : `${base}/${name}`
}

function parentOf(p) {
  const parts = String(p || '').split('/').filter(Boolean)
  if (parts.length <= 1) return '/volume1'
  return '/' + parts.slice(0, -1).join('/')
}

function crumbsOf(p) {
  const parts = String(p || '').split('/').filter(Boolean)
  return parts.map((name, i) => ({ name, path: '/' + parts.slice(0, i + 1).join('/') }))
}

// 视频缩略图：离屏 <video> 捕获首帧到 canvas 后立即释放 src 与连接。
// 直接常驻 <video preload="metadata"> 缩略图会长期占用开放式 Range 连接，目录里视频多时会占满
// 浏览器同源连接池，导致播放时拖动进度条发出的新 Range 请求排队、迟迟跳不过去。
const THUMB_CONCURRENCY = 2
const THUMB_CACHE_MAX = 160
const videoThumbs = new Map() // cacheKey -> dataURL | null(失败)
const thumbQueue = []
let thumbsActive = 0

function rememberThumb(cacheKey, value) {
  if (videoThumbs.has(cacheKey)) videoThumbs.delete(cacheKey)
  videoThumbs.set(cacheKey, value)
  while (videoThumbs.size > THUMB_CACHE_MAX) videoThumbs.delete(videoThumbs.keys().next().value)
}

function pumpThumbs() {
  while (thumbsActive < THUMB_CONCURRENCY && thumbQueue.length) {
    const item = thumbQueue.shift()
    if (item.cancelled) { item.resolve(null); continue }
    thumbsActive += 1
    Promise.resolve().then(() => item.task()).then((v) => item.resolve(v), () => item.resolve(null)).finally(() => {
      thumbsActive -= 1
      pumpThumbs()
    })
  }
}

function requestVideoThumb(cacheKey, src) {
  let cancelled = false
  let abortActive = null
  const item = {
    cancelled: false,
    resolve: () => {},
    task: () => new Promise((resolve) => {
      let done = false
      let timer = null
      const video = document.createElement('video')
      video.muted = true
      video.playsInline = true
      video.preload = 'metadata'
      video.crossOrigin = 'anonymous' // 独立媒体服务跨源提供流，抓帧需要 CORS 模式
      video.tabIndex = -1
      video.setAttribute('aria-hidden', 'true')
      function finish(value) {
        if (done) return
        done = true
        clearTimeout(timer)
        abortActive = null
        video.removeEventListener('loadeddata', draw)
        video.removeEventListener('canplay', draw)
        video.removeEventListener('seeked', draw)
        video.removeEventListener('error', onError)
        video.removeAttribute('src')
        try { video.load() } catch (e) { /* ignore */ }
        if (!cancelled && value) rememberThumb(cacheKey, value)
        resolve(value)
      }
      function draw() {
        if (done) return
        try {
          if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return
          const w = 320
          const hgt = Math.max(1, Math.round(w * video.videoHeight / video.videoWidth))
          const canvas = document.createElement('canvas')
          canvas.width = w
          canvas.height = hgt
          const ctx = canvas.getContext('2d')
          ctx.fillStyle = '#000'
          ctx.fillRect(0, 0, w, hgt)
          ctx.drawImage(video, 0, 0, w, hgt)
          finish(canvas.toDataURL('image/jpeg', 0.72))
        } catch (e) { finish(null) }
      }
      function onError() { finish(null) }
      timer = setTimeout(() => finish(null), 15000)
      abortActive = () => finish(null)
      video.addEventListener('loadeddata', draw)
      video.addEventListener('canplay', draw)
      video.addEventListener('seeked', draw)
      video.addEventListener('error', onError)
      video.src = src + '#t=0.5'
    }),
  }
  let settled = false
  const promise = new Promise((resolve) => {
    item.resolve = (value) => {
      if (settled) return
      settled = true
      resolve(value)
    }
  })
  thumbQueue.push(item)
  pumpThumbs()
  return {
    promise,
    cancel() {
      cancelled = true
      item.cancelled = true
      if (abortActive) abortActive()
      else item.resolve(null)
    },
  }
}

// 缩略图：图片直接用流地址懒加载；视频优先用内存/IndexedDB 中缓存的首帧图，再不行就现场抓帧；
// 音频与其他类型用图标兜底。
function Thumb({ kind, path, name, paused, cacheKey }) {
  const key = cacheKey || path
  const [bad, setBad] = React.useState(false)
  const [phase, setPhase] = React.useState('pending') // 视频：pending | ok | failed
  const [poster, setPoster] = React.useState('')
  const src = streamUrl(path)

  React.useEffect(() => {
    setBad(false)
    if (kind !== 'video') return undefined
    if (paused) return undefined // 预览打开时暂停缩略图：取消排队与正在捕获的任务，把连接和带宽让给播放器
    const cached = videoThumbs.get(key) // undefined=未缓存，null=失败，字符串=首帧图
    if (cached) { setPoster(cached); setPhase('ok'); return undefined }
    if (cached === null) { setPoster(''); setPhase('failed'); return undefined }
    setPoster('')
    setPhase('pending')
    let alive = true
    let pending = null
    getThumb(key).then((stored) => {
      if (!alive) return
      if (stored) {
        rememberThumb(key, stored)
        setPoster(stored)
        setPhase('ok')
        return
      }
      const req = requestVideoThumb(key, src)
      pending = req
      req.promise.then((value) => {
        if (!alive) return
        if (value) {
          putThumb(key, value).catch(() => {})
          setPoster(value)
          setPhase('ok')
        } else setPhase('failed')
      })
    }).catch(() => { if (alive) setPhase('failed') })
    return () => { alive = false; if (pending) pending.cancel() }
  }, [kind, path, src, paused, key])

  if (kind === 'image' && !bad) {
    return h('img', {
      className: 'dc-cf-thumb', src, alt: name || '图片', loading: 'lazy', decoding: 'async',
      onError: () => setBad(true),
    })
  }
  if (kind === 'video' && phase !== 'failed') {
    return h(React.Fragment, null,
      phase === 'ok' && poster
        ? h('img', { className: 'dc-cf-thumb', src: poster, alt: name || '视频', draggable: false })
        : h('div', { className: 'dc-cf-thumb dc-cf-thumb-pending' }),
      h('span', { className: 'dc-cf-play' }, '▶'))
  }
  return h('div', { className: 'dc-cf-thumb dc-cf-thumb-icon' }, kind === 'video' ? '🎬' : kind === 'audio' ? '🎵' : kind === 'image' ? '🖼️' : '📄')
}

function PreviewDialog({ viewing, onClose }) {
  const { file, kind } = viewing
  const [err, setErr] = React.useState(false)
  React.useEffect(() => { setErr(false) }, [file && file.path])
  const src = file && file.path ? streamUrl(file.path) : ''
  let media = null
  if (kind === 'video') {
    media = h('video', {
      key: file.path, className: 'dc-cf-viewer-media', controls: true, autoPlay: true, playsInline: true,
      preload: 'metadata', src, onError: () => setErr(true),
    })
  } else if (kind === 'audio') {
    media = h('div', { className: 'dc-cf-audio' },
      h('div', { className: 'dc-cf-audio-icon' }, '🎵'),
      h('div', { className: 'dc-cf-audio-name' }, file.name || '未知音频'),
      h('audio', {
        key: file.path, controls: true, autoPlay: true, preload: 'metadata', src,
        style: { width: '100%' }, onError: () => setErr(true),
      }))
  } else if (kind === 'image') {
    media = h('img', {
      key: file.path, className: 'dc-cf-viewer-img', src, alt: file.name || '图片',
      onError: () => setErr(true),
    })
  } else {
    media = h(Notice, null, '该文件类型暂不支持在线查看（当前支持视频、音频、图片）。')
  }
  return h(Modal, { title: file.name || '文件预览', width: 920, onClose },
    h('div', { className: 'dc-col', style: { gap: 10 } },
      media,
      err ? h(Notice, { tone: 'error' }, '当前浏览器无法播放或显示该文件，可能是格式不受支持（如 H.265/AVI）或读取文件失败。') : null,
      h('div', { className: 'dc-hint', style: { wordBreak: 'break-all' } }, file.path || ''),
      h('div', { className: 'dc-row', style: { gap: 12, flexWrap: 'wrap' } },
        h('span', { className: 'dc-hint' }, `类型：${KIND_LABEL[kind] || '文件'}`),
        h('span', { className: 'dc-hint' }, `大小：${fmtSize(file.size)}`),
        file.mtime ? h('span', { className: 'dc-hint' }, `修改时间：${fmtTime(file.mtime)}`) : null),
      kind === 'video' || kind === 'audio'
        ? h('div', { className: 'dc-hint' }, '媒体从绿联云流式转发到当前页面播放（支持拖动进度），不会保存到本机。')
        : null))
}

function fmtStamp(ts) {
  const n = Number(ts)
  if (!Number.isFinite(n) || n <= 0) return '—'
  return fmtTime(n < 1e12 ? n * 1000 : n)
}

function formatOf(item) {
  if (!item) return '—'
  if (item.kind === 'directory') return '文件夹'
  const ext = String(item.ext || '').replace(/^\./, '').trim()
  if (ext) return ext.toUpperCase()
  const m = /\.([A-Za-z0-9]+)$/.exec(String(item.name || ''))
  return m ? m[1].toUpperCase() : '—'
}

function ratingSummary(ratings, target) {
  const counts = [0, 0, 0, 0, 0, 0]
  let sum = 0
  for (const r of (Array.isArray(ratings) ? ratings : [])) {
    if (!r || r.deletedAt || !r.target) continue
    if (r.target.kind !== target.kind || r.target.path !== target.path) continue
    const s = Number(r.score)
    if (!Number.isInteger(s) || s < 1 || s > 5) continue
    counts[s] += 1
    sum += s
  }
  const count = counts[1] + counts[2] + counts[3] + counts[4] + counts[5]
  return { count, avg: count ? sum / count : 0, counts }
}

function fmtDay(ts) {
  const n = Number(ts)
  if (!Number.isFinite(n) || n <= 0) return ''
  return fmtTime(n < 1e12 ? n * 1000 : n).slice(0, 10)
}

function fmtAvg(avg) {
  const n = Math.round(Number(avg) * 10) / 10
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

const SORT_OPTIONS = [
  { key: 'name', label: '名称' },
  { key: 'mtime', label: '修改日期' },
  { key: 'ctime', label: '上传日期' },
  { key: 'size', label: '文件大小' },
  { key: 'rating', label: '总评分' },
]

const RATING_FILTER_OPTIONS = [
  { value: 'all', label: '不限' },
  { value: 'none', label: '未评分' },
  { value: '1', label: '1 星及以上' },
  { value: '2', label: '2 星及以上' },
  { value: '3', label: '3 星及以上' },
  { value: '4', label: '4 星及以上' },
  { value: '5', label: '5 星及以上' },
]

const DATE_FILTER_OPTIONS = [
  { value: 'all', label: '不限' },
  { value: 'today', label: '今天' },
  { value: '7d', label: '近 7 天' },
  { value: '30d', label: '近 30 天' },
  { value: '90d', label: '近 90 天' },
]

const DISPLAY_OPTIONS = [
  { key: 'uploadDate', label: '显示上传日期' },
  { key: 'size', label: '显示文件大小' },
  { key: 'tags', label: '显示标签' },
  { key: 'rating', label: '显示评分' },
]

function TileTags({ tags }) {
  const shown = tags.slice(0, 5)
  const rest = tags.length - shown.length
  return h('div', { className: 'dc-cf-tile-tags' },
    shown.map((t) => h('span', { key: t.id, className: 'dc-cf-tile-tag', title: t.name },
      h('i', { style: { background: t.color || '#4f8cff' } }), h('span', null, t.name))),
    rest > 0 ? h('span', { className: 'dc-cf-tile-more' }, `+${rest}`) : null)
}

// 筛选面板：标签（任一 / 全部、未打标签）、总评分、修改日期。
function FilterPanel({ adv, tags, onChange, onClear }) {
  const toggleTag = (id) => {
    const nextTags = adv.tags.includes(id) ? adv.tags.filter((x) => x !== id) : [...adv.tags, id]
    onChange({ tags: nextTags, untagged: false })
  }
  return h(React.Fragment, null,
    h('div', { className: 'dc-cf-pop-sec' },
      h('div', { className: 'dc-cf-pop-title' }, '标签'),
      tags.length
        ? h('div', { className: 'dc-cf-pop-chips' }, tags.map((t) => h('button', {
            key: t.id, type: 'button',
            className: 'dc-cf-pop-chip' + (adv.tags.includes(t.id) ? ' is-on' : ''),
            onClick: () => toggleTag(t.id),
          }, h('span', { className: 'dc-cf-chip-dot', style: { background: t.color || '#4f8cff' } }), h('span', null, t.name))))
        : h('div', { className: 'dc-cf-pop-hint' }, '还没有共享标签'),
      h('div', { className: 'dc-cf-pop-row' },
        h('span', { className: 'dc-cf-pop-label' }, '匹配'),
        ['any', 'all'].map((m) => h('button', {
          key: m, type: 'button',
          className: 'dc-cf-pop-chip' + (adv.tagMode === m ? ' is-on' : ''),
          onClick: () => onChange({ tagMode: m }),
        }, m === 'any' ? '任一标签' : '全部标签'))),
      h(Checkbox, {
        checked: !!adv.untagged,
        onChange: (c) => onChange({ untagged: c, tags: c ? [] : adv.tags }),
        label: '只看未打标签',
      })),
    h('div', { className: 'dc-cf-pop-sec' },
      h('div', { className: 'dc-cf-pop-title' }, '总评分'),
      h(Select, { value: adv.rating, onChange: (v) => onChange({ rating: v }), options: RATING_FILTER_OPTIONS }),
      h('div', { className: 'dc-cf-pop-hint' }, '评分筛选只作用于文件（按所有设备平均分）')),
    h('div', { className: 'dc-cf-pop-sec' },
      h('div', { className: 'dc-cf-pop-title' }, '修改日期'),
      h(Select, { value: adv.date, onChange: (v) => onChange({ date: v }), options: DATE_FILTER_OPTIONS })),
    h('button', { type: 'button', className: 'dc-cf-pop-clear', onClick: onClear }, '清除筛选'))
}

function SortPanel({ sortCfg, onChange }) {
  return h(React.Fragment, null,
    h('div', { className: 'dc-cf-pop-title' }, '排序方式'),
    h('div', { className: 'dc-cf-pop-list' },
      SORT_OPTIONS.map((o) => h('button', {
        key: o.key, type: 'button',
        className: 'dc-cf-pop-opt' + (sortCfg.key === o.key ? ' is-on' : ''),
        onClick: () => onChange({ key: o.key }),
      }, o.label, sortCfg.key === o.key ? h('span', { className: 'dc-cf-pop-opt-mark' }, sortCfg.dir === 'desc' ? '↓' : '↑') : null))),
    h('div', { className: 'dc-cf-pop-sep' }),
    h('div', { className: 'dc-cf-pop-row' },
      h('span', { className: 'dc-cf-pop-label' }, '方向'),
      h('div', { className: 'dc-cf-seg' },
        h('button', { type: 'button', className: sortCfg.dir === 'asc' ? 'is-on' : '', onClick: () => onChange({ dir: 'asc' }) }, '↑ 升序'),
        h('button', { type: 'button', className: sortCfg.dir === 'desc' ? 'is-on' : '', onClick: () => onChange({ dir: 'desc' }) }, '↓ 降序'))),
    h('div', { className: 'dc-cf-pop-hint' }, '文件夹始终排在最前（按名称升序）。'))
}

function DisplayPanel({ display, onChange }) {
  return h(React.Fragment, null,
    h('div', { className: 'dc-cf-pop-title' }, '在文件和文件夹条目中显示'),
    DISPLAY_OPTIONS.map((o) => h(Checkbox, {
      key: o.key, checked: !!display[o.key],
      onChange: (c) => onChange({ [o.key]: c }),
      label: o.label,
    })),
    h('div', { className: 'dc-cf-pop-hint' }, '上传日期取 NAS 的创建时间；文件夹只显示名称和标签，评分显示所有设备的平均分。'))
}

// 右侧详情侧边栏：文件详情、共享标签（搜索添加 / 悬浮删除）、总评分与个人评分。
// —— P1：常用 / 最近 / 推荐 + 目录标签继承（读侧计算，不写入共享存储）——
const CF_RECENT_KEY = 'dc.cloudfiles.recentTags.v1'
function readRecentTagIds() {
  try { const a = JSON.parse(localStorage.getItem(CF_RECENT_KEY) || '[]'); return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : [] } catch { return [] }
}
function rememberRecentTag(id) {
  if (!id) return
  try { const a = readRecentTagIds().filter((x) => x !== id); a.unshift(id); localStorage.setItem(CF_RECENT_KEY, JSON.stringify(a.slice(0, 16))) } catch { /* ignore */ }
}
const cfPathNorm = (p) => String(p || '').replace(/\\/g, '/').replace(/\/+$/, '') || '/'
function cfIsAncestor(dir, path) {
  const d = cfPathNorm(dir)
  const p = cfPathNorm(path)
  if (!d || d === p) return false
  return d === '/' ? p.startsWith('/') : p.startsWith(d + '/')
}
function inheritedTagIds(assignments, path) {
  const ids = []
  for (const a of assignments) {
    if (!a || a.deletedAt || !a.target || a.target.kind !== 'directory') continue
    if (!cfIsAncestor(a.target.path, path)) continue
    if (!ids.includes(a.tagId)) ids.push(a.tagId)
  }
  return ids
}
function cfParentPath(p) {
  const s = cfPathNorm(p)
  const i = s.lastIndexOf('/')
  return i <= 0 ? '/' : s.slice(0, i)
}

function FileDetailSidebar({ item, onOpen, onClose, ft, onMutate, onRetry, notify }) {
  const kind = item.kind
  const target = { kind, path: item.path }
  const store = (ft && ft.store) || { tags: [], assignments: [], ratings: [] }
  const liveTags = (store.tags || []).filter((t) => t && !t.deletedAt)
  const liveAssign = (store.assignments || []).filter((a) => a && !a.deletedAt)
  const liveRatings = (store.ratings || []).filter((r) => r && !r.deletedAt)
  const liveGroups = ((store && store.tagGroups) || []).filter((g) => g && !g.deletedAt)
  const deviceId = (ft && ft.config && ft.config.deviceId) || ''
  const attached = liveAssign
    .filter((a) => a.target && a.target.kind === kind && a.target.path === item.path)
    .map((a) => liveTags.find((t) => t.id === a.tagId))
    .filter(Boolean)
  const attachedIds = new Set(attached.map((t) => t.id))
  const inheritedIdsAll = inheritedTagIds(liveAssign, item.path)
  const inheritedIdSet = new Set(inheritedIdsAll)
  const inherited = inheritedIdsAll
    .filter((id) => !attachedIds.has(id))
    .map((id) => liveTags.find((t) => t.id === id))
    .filter(Boolean)
  const [q, setQ] = React.useState('')
  const [busy, setBusy] = React.useState('')
  const [err, setErr] = React.useState('')
  const [hoverStar, setHoverStar] = React.useState(0)
  const [recent, setRecent] = React.useState(() => readRecentTagIds())

  React.useEffect(() => { setQ(''); setBusy(''); setErr(''); setHoverStar(0); setRecent(readRecentTagIds()) }, [kind, item.path])

  const enabled = !!(ft && ft.config && ft.config.enabled)
  const query = q.trim()
  const ql = query.toLowerCase()
  const groupOf = (t) => (t && t.groupId ? liveGroups.find((g) => g.id === t.groupId) || null : null)
  const groupNameMatches = (t) => { const g = groupOf(t); return !!g && String(g.name || '').toLowerCase().includes(ql) }
  const available = liveTags
    .filter((t) => !attachedIds.has(t.id) && !inheritedIdSet.has(t.id))
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'zh'))
  const qCandidates = query
    ? available.filter((t) => String(t.name || '').toLowerCase().includes(ql) || groupNameMatches(t))
    : []
  const exact = query ? liveTags.find((t) => String(t.name || '').trim().toLowerCase() === ql) : null
  const canCreate = !!query && !exact
  const useCount = new Map()
  for (const a of liveAssign) useCount.set(a.tagId, (useCount.get(a.tagId) || 0) + 1)
  const popular = available
    .filter((t) => useCount.get(t.id))
    .sort((a, b) => (useCount.get(b.id) || 0) - (useCount.get(a.id) || 0))
    .slice(0, 8)
  const recentTags = []
  for (const id of recent) {
    const t = liveTags.find((x) => x.id === id)
    if (t && !attachedIds.has(t.id) && !inheritedIdSet.has(t.id) && !recentTags.some((x) => x.id === t.id)) recentTags.push(t)
    if (recentTags.length >= 8) break
  }
  const recCount = new Map()
  const parent = cfParentPath(item.path)
  for (const a of liveAssign) {
    if (!a.target || cfPathNorm(a.target.path) === cfPathNorm(item.path)) continue
    if (cfParentPath(a.target.path) !== parent) continue
    recCount.set(a.tagId, (recCount.get(a.tagId) || 0) + 1)
  }
  const recommended = [...recCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => liveTags.find((t) => t.id === id))
    .filter((t) => t && !attachedIds.has(t.id) && !inheritedIdSet.has(t.id))
    .slice(0, 8)

  const run = async (key, op) => {
    if (busy) return null
    setBusy(key); setErr('')
    try {
      const res = await onMutate(op)
      return res === undefined ? true : res
    } catch (e) {
      setErr(errText(e))
      if (notify) notify(errText(e), 'error')
      return null
    } finally { setBusy('') }
  }
  const recentAfter = (id) => { if (!id) return; rememberRecentTag(id); setRecent(readRecentTagIds()) }
  const attach = async (t) => {
    const ok = await run('tag:' + t.id, { type: 'attachTag', tagId: t.id, target })
    if (ok) recentAfter(t.id)
  }
  const detach = (t) => run('tag:' + t.id, { type: 'detachTag', tagId: t.id, target })
  const createAndAttach = async () => {
    if (!query) return
    const res = await run('tag:new', { type: 'createAndAttachTag', name: query, target })
    if (!res) return
    setQ('')
    const tags = (res && res.store && Array.isArray(res.store.tags)) ? res.store.tags : []
    const hit = tags.find((t) => t && !t.deletedAt && String(t.name || '').trim().toLowerCase() === ql)
    if (hit) recentAfter(hit.id)
  }
  const onTagKey = (e) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (exact) {
      if (!attachedIds.has(exact.id) && !inheritedIdSet.has(exact.id)) attach(exact)
    } else if (canCreate) createAndAttach()
  }

  const summary = ratingSummary(store.ratings, target)
  const mine = liveRatings.find((r) => r.deviceId === deviceId && r.target && r.target.kind === kind && r.target.path === item.path)
  const myScore = mine ? (Number(mine.score) || 0) : 0
  const shownScore = hoverStar || myScore

  const fact = (label, value, title) => h('div', { className: 'dc-cf-fact' },
    h('dt', null, label),
    h('dd', { title: title || undefined }, value))

  const rateRows = [5, 4, 3, 2, 1].map((s) => {
    const c = summary.counts[s]
    const pct = summary.count ? Math.round(c / summary.count * 100) : 0
    return h('div', { key: s, className: 'dc-cf-rate-row', title: `${s} 星：${c} 个评分` },
      h('span', { className: 'dc-cf-rate-stars' }, '★'.repeat(s)),
      h('span', { className: 'dc-cf-rate-bar' }, h('span', { className: 'dc-cf-rate-fill', style: { width: pct + '%' } })),
      h('span', { className: 'dc-cf-rate-num' }, `${c}/${summary.count}`))
  })

  const renderOpt = (t) => h('button', {
    key: t.id, type: 'button', className: 'dc-cf-tagopt', disabled: !!busy, title: t.name,
    onClick: () => attach(t),
  },
    h('span', { className: 'dc-cf-chip-dot', style: { background: t.color || '#4f8cff' } }),
    h('span', { className: 'dc-cf-tagopt-name' }, t.name),
    busy === 'tag:' + t.id ? h('span', { className: 'dc-hint' }, '添加中…') : null)
  const groupList = (list) => {
    const map = new Map()
    for (const t of list) {
      const g = groupOf(t)
      const key = g ? g.id : ''
      const row = map.get(key) || { key, name: g ? g.name : '未分组', color: g ? (g.color || '#4f8cff') : '', items: [] }
      row.items.push(t)
      map.set(key, row)
    }
    return [...map.values()].sort((a, b) => (a.key === '' ? 1 : 0) - (b.key === '' ? 1 : 0) || a.name.localeCompare(b.name, 'zh'))
  }
  const renderGroup = (grp) => h('div', { key: 'g:' + (grp.key || '_none'), className: 'dc-cf-taggrp' },
    h('div', { className: 'dc-cf-taggrp-name' }, grp.color ? h('span', { className: 'dc-cf-chip-dot', style: { background: grp.color } }) : null, grp.name),
    h('div', { className: 'dc-cf-taggrp-items' }, grp.items.map(renderOpt)))
  const renderQuick = (label, list) => (list.length
    ? h('div', { className: 'dc-cf-taggrp' },
      h('div', { className: 'dc-cf-taggrp-name' }, label),
      h('div', { className: 'dc-cf-taggrp-items' }, list.map(renderOpt)))
    : null)

  const syncState = (ft && ft.sync && ft.sync.state) || ''
  const pendingCount = Number(ft && ft.pendingCount) || 0

  return h('aside', { className: 'dc-cf-side', 'aria-label': '文件详情' },
    h('div', { className: 'dc-cf-side-head' },
      h('div', { className: 'dc-cf-side-title' }, item.name || '未命名'),
      h('span', { className: 'dc-grow' }),
      h('button', { type: 'button', className: 'dc-cf-side-open', onClick: onOpen, title: kind === 'directory' ? '进入此文件夹' : '打开 / 播放在线预览' }, kind === 'directory' ? '进入' : '打开 / 播放'),
      h('button', { type: 'button', className: 'dc-cf-side-close', onClick: onClose, title: '关闭侧边栏', 'aria-label': '关闭侧边栏' }, '×')),

    h('section', { className: 'dc-cf-side-sec' },
      h('div', { className: 'dc-cf-sec-title' }, '文件详情'),
      h('dl', { className: 'dc-cf-facts' },
        fact('文件名', item.name || '未命名'),
        fact('格式', formatOf(item)),
        kind === 'directory' ? null : fact('大小', fmtSize(item.size)),
        fact('创建日期', fmtStamp(item.ctime)),
        fact('上传日期', '—', '绿联云列表接口未提供单独的上传时间'),
        fact('修改日期', fmtStamp(item.mtime)),
        fact('访问日期', fmtStamp(item.atime)),
        fact('路径', item.path || '—'))),

    h('section', { className: 'dc-cf-side-sec' },
      h('div', { className: 'dc-cf-sec-title' }, '标签'),
      enabled
        ? h(React.Fragment, null,
          attached.length
            ? h('div', { className: 'dc-cf-chips' }, attached.map((t) => h('span', { key: t.id, className: 'dc-cf-chip', title: t.name },
              h('span', { className: 'dc-cf-chip-dot', style: { background: t.color || '#4f8cff' } }),
              h('span', { className: 'dc-cf-chip-name' }, t.name),
              h('button', {
                type: 'button', className: 'dc-cf-chip-x', title: `移除标签「${t.name}」`, 'aria-label': `移除标签 ${t.name}`,
                disabled: !!busy, onClick: () => detach(t),
              }, '×'))))
            : (inherited.length ? null : h('div', { className: 'dc-hint' }, '还没有标签')),
          inherited.length
            ? h('div', { className: 'dc-cf-inherit' },
              h('div', { className: 'dc-cf-inherit-title' }, '继承自上级文件夹（只读）'),
              h('div', { className: 'dc-cf-chips' }, inherited.map((t) => h('span', { key: 'inh-' + t.id, className: 'dc-cf-chip is-inherited', title: `继承自上级文件夹：${t.name}` },
                h('span', { className: 'dc-cf-chip-dot', style: { background: t.color || '#4f8cff' } }),
                h('span', { className: 'dc-cf-chip-name' }, t.name)))))
            : null,
          h('input', {
            className: 'dc-input', placeholder: '搜索或输入标签，回车添加 / 新建…', value: q, 'aria-label': '添加标签',
            onChange: (e) => setQ(e.target.value), onKeyDown: onTagKey,
          }),
          h('div', { className: 'dc-cf-taglist' },
            query
              ? (qCandidates.length
                ? groupList(qCandidates).map(renderGroup)
                : (canCreate ? null : h('div', { className: 'dc-hint', style: { padding: '6px 8px' } }, '没有匹配的标签')))
              : h(React.Fragment, null,
                renderQuick('常用', popular),
                renderQuick('最近使用', recentTags),
                renderQuick('推荐（同目录常用）', recommended),
                available.length
                  ? groupList(available).map(renderGroup)
                  : h('div', { className: 'dc-hint', style: { padding: '6px 8px' } }, '所有标签都已添加')),
            canCreate ? h('button', { type: 'button', className: 'dc-cf-tagopt dc-cf-tagopt-new', disabled: !!busy, onClick: createAndAttach },
              h('span', null, '＋'),
              h('span', null, `创建「${query}」并添加`)) : null))
        : h('div', { className: 'dc-hint' }, ft ? '共享文件标签未启用：请先到「共享文件标签」页面启用并选择共享目录。' : '共享文件标签状态读取中…'),
      enabled && !(ft && ft.store) ? h('div', { className: 'dc-hint' }, '尚未同步共享标签：请到「共享文件标签」页面点「立即同步」。') : null),

    kind === 'file' ? h('section', { className: 'dc-cf-side-sec' },
      h('div', { className: 'dc-cf-sec-title' }, '评分'),
      h('div', { className: 'dc-cf-rating-overall' },
        h('span', { className: 'dc-cf-rating-avg' }, summary.count ? summary.avg.toFixed(1) : '—'),
        h('span', { className: 'dc-cf-rating-count' }, summary.count ? `${summary.count} 个评分` : '暂无评分')),
      h('div', { className: 'dc-cf-rate-rows' }, rateRows),
      h('div', { className: 'dc-cf-rate-mine' },
        h('div', { className: 'dc-cf-rate-mine-title' }, '个人评分'),
        h('div', { className: 'dc-cf-stars', onMouseLeave: () => setHoverStar(0) },
          [1, 2, 3, 4, 5].map((i) => h('button', {
            key: i, type: 'button',
            className: 'dc-cf-star' + (i <= shownScore ? ' is-on' : ''),
            disabled: !enabled || !!busy,
            title: i === myScore ? '再次点击清除我的评分' : `评 ${i} 星`,
            'aria-label': i === myScore ? '清除我的评分' : `评 ${i} 星`,
            onMouseEnter: () => setHoverStar(i),
            onFocus: () => setHoverStar(i),
            onBlur: () => setHoverStar(0),
            onClick: () => run('rate', { type: 'setRating', score: i === myScore ? 0 : i, target }),
          }, '★'))),
        h('div', { className: 'dc-cf-myrating' }, busy === 'rate' ? '保存评分中…' : (myScore ? `我的评分：${myScore} 星（点击已选中的星可清除）` : '未评分 · 0 分不计入总评'))))
      : null,
    enabled ? (syncState === 'error'
      ? h('div', { className: 'dc-cf-side-sync' },
        h('span', { className: 'dc-cf-side-err' }, '后台同步失败：' + ((ft.sync && ft.sync.error) || '未知错误') + '（本机修改已保留）'),
        h('button', { type: 'button', className: 'dc-cf-side-open', onClick: onRetry }, '重试上传'))
      : syncState === 'corrupt'
        ? h('div', { className: 'dc-cf-side-sync' }, h('span', { className: 'dc-cf-side-err' }, '共享标签文件已损坏，自动同步已停止，请到「共享文件标签」页面处理。'))
        : syncState === 'syncing'
          ? h('div', { className: 'dc-cf-side-sync' }, h('span', { className: 'dc-hint' }, pendingCount ? `本机已保存，正在后台上传…（待上传 ${pendingCount} 项）` : '正在后台同步共享标签…'))
          : pendingCount > 0
            ? h('div', { className: 'dc-cf-side-sync' }, h('span', { className: 'dc-hint' }, `本机已保存，待上传 ${pendingCount} 项`))
            : null) : null,
    err ? h('div', { className: 'dc-cf-side-err' }, err) : null
  )
}

// 云文件：浏览绿联云上的文件夹与文件。目录结构与视频缩略图缓存在本机浏览器：进入页面先显示缓存，
// 同时在后台向 NAS 核对最新目录结构；上次浏览的目录与筛选条件会被记住。
export function CloudFiles({ notify }) {
  const [cur, setCur] = React.useState(() => readLastDir() || '/volume1')
  const [dirs, setDirs] = React.useState([])
  const [files, setFiles] = React.useState([])
  const [loading, setLoading] = React.useState(true)
  const [refreshing, setRefreshing] = React.useState(false)
  const [fromCache, setFromCache] = React.useState(false)
  const [cacheTs, setCacheTs] = React.useState(0)
  const [err, setErr] = React.useState('')
  const [filter, setFilter] = React.useState(() => readCloudFilter())
  const [kw, setKw] = React.useState('')
  const [viewing, setViewing] = React.useState(null)
  const [selected, setSelected] = React.useState(null)
  const [sideOpen, setSideOpen] = React.useState(false)
  const [ft, setFt] = React.useState(null)
  const [sortCfg, setSortCfg] = React.useState(() => readCloudSort())
  const [display, setDisplay] = React.useState(() => readCloudDisplay())
  const [adv, setAdv] = React.useState(() => readCloudAdvFilter())
  const [menu, setMenu] = React.useState('')
  const seqRef = React.useRef(0)
  const clickTimer = React.useRef(null)
  const toolsRef = React.useRef(null)

  const load = React.useCallback(async (p) => {
    const cached = readDirCache(p)
    const seq = ++seqRef.current
    setErr('')
    setCur(p)
    if (cached) {
      setDirs(cached.dirs); setFiles(cached.files); setCacheTs(cached.ts); setFromCache(true); setLoading(false)
    } else {
      setDirs([]); setFiles([]); setCacheTs(0); setFromCache(false); setLoading(true)
    }
    setRefreshing(true)
    try {
      const res = await rpc('ugreen:listDir', { path: p })
      if (seq !== seqRef.current) return
      const nextDirs = (res && Array.isArray(res.dirs)) ? res.dirs : []
      const nextFiles = (res && Array.isArray(res.files)) ? res.files : []
      const ts = writeDirCache(p, nextDirs, nextFiles)
      setDirs(nextDirs); setFiles(nextFiles); setFromCache(false); setCacheTs(ts || Date.now())
    } catch (e) {
      if (seq !== seqRef.current) return
      if (cached) setErr(`后台核对失败，当前显示的是本地缓存：${errText(e)}`)
      else { setErr(errText(e)); setDirs([]); setFiles([]) }
    } finally {
      if (seq === seqRef.current) { setRefreshing(false); setLoading(false) }
    }
  }, [])

  // 仅在进入云文件页时加载上次目录：先回放本地缓存，再后台核对
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(() => { load(cur) }, [])
  React.useEffect(() => () => { if (clickTimer.current) clearTimeout(clickTimer.current) }, [])

  React.useEffect(() => {
    let alive = true
    rpc('filetags:get').then((s) => {
      if (!alive) return
      setFt(s)
      // 先用本机缓存展示标签，再在后台向 NAS 拉取最新共享标签库
      if (s && s.configured && s.config && s.config.enabled && s.sync && s.sync.state !== 'corrupt') {
        rpc('filetags:sync').then((s2) => { if (alive && s2) setFt(s2) }, () => {})
      }
    }, () => {})
    const off = subscribeEvents((channel, args) => {
      if (channel === 'filetags:state' && args) setFt(args)
    })
    return () => { alive = false; if (typeof off === 'function') off() }
  }, [])

  const mutateFt = React.useCallback(async (op) => {
    const s = await rpc('filetags:mutate', { op })
    if (s) setFt(s)
    return s
  }, [])

  const retryFt = React.useCallback(async () => {
    try {
      const s = await rpc('filetags:retry')
      if (s) setFt(s)
    } catch (e) {
      if (notify) notify(errText(e), 'error')
    }
  }, [notify])

  React.useEffect(() => {
    if (!menu) return undefined
    const onDown = (e) => { if (toolsRef.current && !toolsRef.current.contains(e.target)) setMenu('') }
    const onKey = (e) => { if (e.key === 'Escape') setMenu('') }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [menu])

  const changeSort = (patch) => { const next = { ...sortCfg, ...patch }; setSortCfg(next); writeCloudSort(next) }
  const changeDisplay = (patch) => { const next = { ...display, ...patch }; setDisplay(next); writeCloudDisplay(next) }
  const changeAdv = (patch) => { const next = { ...adv, ...patch }; setAdv(next); writeCloudAdvFilter(next) }
  const clearAdv = () => { const next = { tags: [], tagMode: 'any', untagged: false, rating: 'all', date: 'all' }; setAdv(next); writeCloudAdvFilter(next) }

  const counts = React.useMemo(() => {
    const c = { video: 0, audio: 0, image: 0, other: 0 }
    for (const f of files) c[kindOf(f.name)] += 1
    return c
  }, [files])

  const store = (ft && ft.store) || null
  const sharedTags = React.useMemo(() => ((store && store.tags) || []).filter((t) => t && !t.deletedAt), [store])
  const sharedAssign = React.useMemo(() => ((store && store.assignments) || []).filter((a) => a && !a.deletedAt), [store])
  const sharedRatings = React.useMemo(() => ((store && store.ratings) || []).filter((r) => r && !r.deletedAt), [store])
  const tagById = React.useMemo(() => { const m = {}; for (const t of sharedTags) m[t.id] = t; return m }, [sharedTags])
  const tagsOf = (kind, path) => {
    const ids = []
    for (const a of sharedAssign) {
      if (a.target && a.target.kind === kind && a.target.path === path && tagById[a.tagId] && !ids.includes(a.tagId)) ids.push(a.tagId)
    }
    for (const id of inheritedTagIds(sharedAssign, path)) {
      if (tagById[id] && !ids.includes(id)) ids.push(id)
    }
    return ids.map((id) => tagById[id])
  }

  const hasAdvFilter = adv.tags.length > 0 || adv.untagged || adv.rating !== 'all' || adv.date !== 'all'
  const activeFilterCount = (adv.tags.length ? 1 : 0) + (adv.untagged ? 1 : 0) + (adv.rating !== 'all' ? 1 : 0) + (adv.date !== 'all' ? 1 : 0)
  const ratingActive = adv.rating !== 'all'
  const dateCutoff = (() => {
    if (adv.date === 'today') { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() }
    const days = adv.date === '7d' ? 7 : adv.date === '30d' ? 30 : adv.date === '90d' ? 90 : 0
    return days ? Date.now() - days * 86400000 : 0
  })()
  const timeOk = (ts) => {
    if (adv.date === 'all') return true
    const n = Number(ts) || 0
    if (n <= 0) return false
    return (n < 1e12 ? n * 1000 : n) >= dateCutoff
  }
  const tagsOk = (tags) => {
    if (adv.untagged) return tags.length === 0
    if (!adv.tags.length) return true
    const ids = tags.map((t) => t.id)
    return adv.tagMode === 'all' ? adv.tags.every((id) => ids.includes(id)) : adv.tags.some((id) => ids.includes(id))
  }
  const ratingOk = (rs) => {
    if (adv.rating === 'all') return true
    if (adv.rating === 'none') return rs.count === 0
    return rs.count > 0 && rs.avg >= Number(adv.rating)
  }

  const nameCmp = (a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'zh', { numeric: true, sensitivity: 'base' })
  const dirMul = sortCfg.dir === 'desc' ? -1 : 1
  const sortFiles = (a, b) => {
    let r = 0
    if (sortCfg.key === 'name') r = nameCmp(a, b)
    else if (sortCfg.key === 'size') r = (Number(a.size) || 0) - (Number(b.size) || 0)
    else if (sortCfg.key === 'mtime') r = (Number(a.mtime) || 0) - (Number(b.mtime) || 0)
    else if (sortCfg.key === 'ctime') r = (Number(a.ctime) || 0) - (Number(b.ctime) || 0)
    else if (sortCfg.key === 'rating') {
      const ha = a._rating.count > 0
      const hb = b._rating.count > 0
      if (ha !== hb) return ha ? -1 : 1
      if (!ha) return nameCmp(a, b)
      r = a._rating.avg - b._rating.avg
      if (r === 0) r = nameCmp(a, b)
      return r * dirMul
    }
    if (r === 0) r = nameCmp(a, b)
    return r * dirMul
  }

  const q = kw.trim().toLowerCase()
  const decoratedDirs = dirs.map((d) => {
    const path = d.path || joinSeg(cur, d.name)
    return { ...d, path, kind: 'directory', _tags: tagsOf('directory', path) }
  })
  const shownDirs = decoratedDirs
    .filter((d) => (!q || String(d.name || '').toLowerCase().includes(q)) && tagsOk(d._tags) && timeOk(d.mtime) && !ratingActive)
    .sort((a, b) => nameCmp(a, b))
  const decoratedFiles = files.map((f) => {
    const path = f.path || joinSeg(cur, f.name)
    return { ...f, path, kind: kindOf(f.name), _tags: tagsOf('file', path), _rating: ratingSummary(sharedRatings, { kind: 'file', path }) }
  })
  const shownFiles = decoratedFiles
    .filter((f) => (filter === 'all' || f.kind === filter) && (!q || String(f.name || '').toLowerCase().includes(q)) && tagsOk(f._tags) && ratingOk(f._rating) && timeOk(f.mtime))
    .sort(sortFiles)
  const crumbs = crumbsOf(cur)

  const openDir = (p) => {
    if (!p) return
    if (clickTimer.current) { clearTimeout(clickTimer.current); clickTimer.current = null }
    setKw('')
    setViewing(null)
    setSelected(null)
    setSideOpen(false)
    writeLastDir(p)
    load(p)
  }

  const openItem = (item) => {
    if (!item) return
    if (item.kind === 'directory') openDir(item.path)
    else setViewing({ file: item, kind: kindOf(item.name) })
  }

  const clearClickTimer = () => {
    if (clickTimer.current) { clearTimeout(clickTimer.current); clickTimer.current = null }
  }

  // 单击选中；侧栏从关闭变为展开会压缩文件区并重排网格（可能连列数都少一列），
  // 所以等双击判定过去后再展开，避免第一击把网格挤走、第二击点空或点到别的文件。
  const pick = (item) => {
    if (!item) return
    clearClickTimer()
    setSelected(item)
    if (sideOpen) return
    clickTimer.current = setTimeout(() => { clickTimer.current = null; setSideOpen(true) }, 220)
  }

  const openNow = (item) => {
    if (!item) return
    clearClickTimer()
    openItem(item)
  }

  const changeFilter = (v) => {
    setFilter(v)
    writeCloudFilter(v)
  }

  const statusText = refreshing
    ? '后台核对中…'
    : fromCache
      ? `本地缓存 · ${cacheTs ? fmtTime(cacheTs) : '尚未核对'}`
      : cacheTs ? `已同步 · ${fmtTime(cacheTs)}` : ''

  return h(React.Fragment, null,
    h('div', { className: 'dc-cf-layout' },
      h('div', { className: 'dc-cf-main' },
        h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap' } },
          h('div', { className: 'dc-h2' }, '云文件'),
      h('span', { className: 'dc-hint' }, `${dirs.length} 个文件夹 · ${files.length} 个文件`),
      statusText ? h('span', { className: 'dc-hint', title: '目录结构会缓存在本机浏览器，后台核对最新内容' }, statusText) : null,
      h('span', { className: 'dc-grow' }),
      h(Btn, { size: 'sm', onClick: () => load(cur), disabled: refreshing }, refreshing ? '核对中…' : '刷新')),
    h('div', { className: 'dc-card' },
      h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap' } },
        h(Btn, { size: 'sm', onClick: () => openDir(parentOf(cur)), disabled: loading || cur === '/volume1' }, '← 上一级'),
        h('div', { className: 'dc-cf-crumbs' }, crumbs.map((c, i) => h(React.Fragment, { key: c.path },
          i ? h('span', { className: 'dc-hint' }, '/') : null,
          h('button', {
            type: 'button', className: 'dc-cf-crumb', title: c.path, disabled: loading,
            onClick: () => { if (c.path !== cur) openDir(c.path) },
          }, c.name)))),
        h('span', { className: 'dc-grow' }),
        h('input', {
          className: 'dc-input dc-cf-search', placeholder: '在当前目录搜索…', value: kw,
          onChange: (e) => setKw(e.target.value), 'aria-label': '在当前目录搜索',
        })),
      h('div', { className: 'dc-row', style: { gap: 8, marginTop: 10, flexWrap: 'wrap' } },
        h(SegTabs, {
          value: filter, onChange: changeFilter, size: 'sm',
          options: [
            { value: 'all', label: '全部', count: files.length },
            { value: 'video', label: '视频', count: counts.video },
            { value: 'audio', label: '音频', count: counts.audio },
            { value: 'image', label: '图片', count: counts.image },
            { value: 'other', label: '其他', count: counts.other },
          ],
        }),
        h('span', { className: 'dc-grow' }),
        h('div', { className: 'dc-cf-tools', ref: toolsRef },
          h('button', {
            type: 'button', className: 'dc-cf-tool' + (menu === 'filter' ? ' is-open' : ''),
            'aria-expanded': menu === 'filter',
            onClick: () => setMenu(menu === 'filter' ? '' : 'filter'),
          }, '筛选', activeFilterCount ? h('span', { className: 'dc-cf-tool-badge' }, activeFilterCount) : null),
          h('button', {
            type: 'button', className: 'dc-cf-tool' + (menu === 'sort' ? ' is-open' : ''),
            'aria-expanded': menu === 'sort',
            onClick: () => setMenu(menu === 'sort' ? '' : 'sort'),
          }, '排序'),
          h('button', {
            type: 'button', className: 'dc-cf-tool' + (menu === 'display' ? ' is-open' : ''),
            'aria-expanded': menu === 'display',
            onClick: () => setMenu(menu === 'display' ? '' : 'display'),
          }, '显示设置'),
          menu === 'filter' ? h('div', { className: 'dc-cf-pop' }, h(FilterPanel, { adv, tags: sharedTags, onChange: changeAdv, onClear: clearAdv })) : null,
          menu === 'sort' ? h('div', { className: 'dc-cf-pop dc-cf-pop-sort' }, h(SortPanel, { sortCfg, onChange: changeSort })) : null,
          menu === 'display' ? h('div', { className: 'dc-cf-pop dc-cf-pop-display' }, h(DisplayPanel, { display, onChange: changeDisplay })) : null,
        )),
      err ? h('div', { style: { marginTop: 10 } }, h(Notice, { tone: 'error' }, err)) : null,
      loading
        ? h('div', { className: 'dc-empty' }, h(Spinner, { label: '正在读取绿联云目录…' }))
        : (shownDirs.length || shownFiles.length)
          ? h('div', { className: 'dc-cf-grid' },
            shownDirs.map((d) => {
              const dp = d.path
              const sel = !!selected && selected.kind === 'directory' && selected.path === dp
              const dtags = display.tags ? d._tags : []
              return h('button', {
                key: 'd:' + dp, type: 'button', className: 'dc-cf-tile' + (sel ? ' is-selected' : ''),
                title: dp,
                onClick: () => pick({ ...d, path: dp, kind: 'directory' }),
                onDoubleClick: () => openNow({ ...d, path: dp, kind: 'directory' }),
              },
                h('div', { className: 'dc-cf-thumb-wrap' }, h('div', { className: 'dc-cf-thumb dc-cf-thumb-icon dc-cf-folder-icon' }, '📁')),
                h('div', { className: 'dc-cf-tile-name' }, d.name || '未命名'),
                h('div', { className: 'dc-cf-tile-sub' }, h('span', null, '文件夹')),
                dtags.length ? h(TileTags, { tags: dtags }) : null)
            }),
            shownFiles.map((f) => {
              const kind = f.kind
              const fp = f.path
              const sel = !!selected && selected.kind === 'file' && selected.path === fp
              const ftags = display.tags ? f._tags : []
              const rs = f._rating
              const showRating = display.rating && rs.count > 0
              return h('button', {
                key: 'f:' + fp, type: 'button', className: 'dc-cf-tile' + (sel ? ' is-selected' : ''),
                title: fp,
                onClick: () => pick({ ...f, path: fp, kind: 'file' }),
                onDoubleClick: () => openNow({ ...f, path: fp, kind: 'file' }),
              },
                h('div', { className: 'dc-cf-thumb-wrap' }, h(Thumb, { kind, path: fp, name: f.name, paused: !!viewing, cacheKey: thumbKeyOf(f) })),
                h('div', { className: 'dc-cf-tile-name' }, f.name || '未命名'),
                h('div', { className: 'dc-cf-tile-sub' },
                  h('span', null, KIND_LABEL[kind]),
                  display.size ? h('span', null, fmtSize(f.size)) : null,
                  display.uploadDate && f.ctime ? h('span', { title: '上传日期（创建时间）' }, fmtDay(f.ctime)) : null,
                  showRating ? h('span', { className: 'dc-cf-tile-rating', title: `总评分 ${fmtAvg(rs.avg)}（${rs.count} 个评分）` }, '★ ', fmtAvg(rs.avg)) : null),
                ftags.length ? h(TileTags, { tags: ftags }) : null)
            }))
          : h(Empty, null, q || filter !== 'all' || hasAdvFilter ? '没有匹配的文件或文件夹' : '此目录下没有子文件夹或文件'),
      err && !loading ? h('div', { className: 'dc-row', style: { marginTop: 10 } }, h(Btn, { onClick: () => load(cur) }, '重试读取')) : null),
        h(Notice, null, '浏览绿联云上的文件夹与文件：图片、视频会显示缩略图；单击文件或文件夹会在右侧展开详情（文件信息、标签、评分），双击文件即可在线查看（视频、音频、图片），双击文件夹进入。目录结构和视频缩略图会缓存在本机浏览器里，再次打开时先显示本地缓存并在后台核对最新内容。请先在「设置 → 账号」中登录绿联云。')),
      selected && sideOpen ? h(FileDetailSidebar, {
        item: selected, ft, notify,
        onMutate: mutateFt,
        onRetry: retryFt,
        onOpen: () => openNow(selected),
        onClose: () => { clearClickTimer(); setSelected(null); setSideOpen(false) },
      }) : null),
    viewing ? h(PreviewDialog, { viewing, onClose: () => setViewing(null) }) : null)
}
