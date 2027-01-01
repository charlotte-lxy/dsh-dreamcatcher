'use strict'
import * as React from 'react'
import { rpc, errText, fmtSize, fmtTime, streamUrl } from '../api.js'
import { Btn, SegTabs, Spinner, Notice, Modal, Empty } from '../ui.jsx'
import {
  readDirCache, writeDirCache, readLastDir, writeLastDir, readCloudFilter, writeCloudFilter,
  thumbKeyOf, getThumb, putThumb,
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
  const seqRef = React.useRef(0)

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

  const counts = React.useMemo(() => {
    const c = { video: 0, audio: 0, image: 0, other: 0 }
    for (const f of files) c[kindOf(f.name)] += 1
    return c
  }, [files])

  const q = kw.trim().toLowerCase()
  const shownDirs = dirs.filter((d) => !q || String(d.name || '').toLowerCase().includes(q))
  const shownFiles = files.filter((f) => (filter === 'all' || kindOf(f.name) === filter) && (!q || String(f.name || '').toLowerCase().includes(q)))
  const crumbs = crumbsOf(cur)

  const openDir = (p) => {
    if (!p) return
    setKw('')
    setViewing(null)
    writeLastDir(p)
    load(p)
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

  return h('div', { className: 'dc-col', style: { gap: 10 } },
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
        h('span', { className: 'dc-hint' }, '点击文件夹进入 · 点击文件在线查看')),
      err ? h('div', { style: { marginTop: 10 } }, h(Notice, { tone: 'error' }, err)) : null,
      loading
        ? h('div', { className: 'dc-empty' }, h(Spinner, { label: '正在读取绿联云目录…' }))
        : (shownDirs.length || shownFiles.length)
          ? h('div', { className: 'dc-cf-grid' },
            shownDirs.map((d) => h('button', {
              key: 'd:' + (d.path || d.name), type: 'button', className: 'dc-cf-tile',
              title: d.path || d.name, onClick: () => openDir(d.path || joinSeg(cur, d.name)),
            },
              h('div', { className: 'dc-cf-thumb-wrap' }, h('div', { className: 'dc-cf-thumb dc-cf-thumb-icon dc-cf-folder-icon' }, '📁')),
              h('div', { className: 'dc-cf-tile-name' }, d.name || '未命名'),
              h('div', { className: 'dc-cf-tile-sub' }, h('span', null, '文件夹')))),
            shownFiles.map((f) => {
              const kind = kindOf(f.name)
              return h('button', {
                key: 'f:' + (f.path || f.name), type: 'button', className: 'dc-cf-tile',
                title: f.path || f.name, onClick: () => setViewing({ file: f, kind }),
              },
                h('div', { className: 'dc-cf-thumb-wrap' }, h(Thumb, { kind, path: f.path, name: f.name, paused: !!viewing, cacheKey: thumbKeyOf(f) })),
                h('div', { className: 'dc-cf-tile-name' }, f.name || '未命名'),
                h('div', { className: 'dc-cf-tile-sub' },
                  h('span', null, KIND_LABEL[kind]),
                  h('span', null, fmtSize(f.size)),
                  f.mtime ? h('span', null, fmtTime(f.mtime)) : null))
            }))
          : h(Empty, null, q || filter !== 'all' ? '没有匹配的文件或文件夹' : '此目录下没有子文件夹或文件'),
      err && !loading ? h('div', { className: 'dc-row', style: { marginTop: 10 } }, h(Btn, { onClick: () => load(cur) }, '重试读取')) : null),
    h(Notice, null, '浏览绿联云上的文件夹与文件：图片、视频会显示缩略图，点击文件即可在线查看（视频、音频、图片）。目录结构和视频缩略图会缓存在本机浏览器里，再次打开时先显示本地缓存并在后台核对最新内容。请先在「设置 → 账号」中登录绿联云。'),
    viewing ? h(PreviewDialog, { viewing, onClose: () => setViewing(null) }) : null)
}
