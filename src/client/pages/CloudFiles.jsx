'use strict'
import * as React from 'react'
import { rpc, errText, fmtSize, fmtTime, streamUrl } from '../api.js'
import { Btn, SegTabs, Spinner, Notice, Modal, Empty } from '../ui.jsx'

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

// 缩略图：图片直接用流地址懒加载；视频用 <video> 首帧（#t=0.5）；音频与其他类型用图标兜底。
function Thumb({ kind, path, name }) {
  const [failed, setFailed] = React.useState(false)
  const src = streamUrl(path)
  if (kind === 'image' && !failed) {
    return h('img', {
      className: 'dc-cf-thumb', src, alt: name || '图片', loading: 'lazy', decoding: 'async',
      onError: () => setFailed(true),
    })
  }
  if (kind === 'video' && !failed) {
    return h(React.Fragment, null,
      h('video', {
        className: 'dc-cf-thumb', key: path, src: src + '#t=0.5', muted: true, playsInline: true,
        preload: 'metadata', tabIndex: -1, 'aria-hidden': 'true',
        onError: () => setFailed(true),
      }),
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

// 云文件：浏览绿联云上的文件夹与文件，图片/视频显示缩略图，支持在线查看视频、音频、图片。
export function CloudFiles({ notify }) {
  const [cur, setCur] = React.useState('/volume1')
  const [dirs, setDirs] = React.useState([])
  const [files, setFiles] = React.useState([])
  const [loading, setLoading] = React.useState(false)
  const [err, setErr] = React.useState('')
  const [filter, setFilter] = React.useState('all')
  const [kw, setKw] = React.useState('')
  const [viewing, setViewing] = React.useState(null)

  const load = React.useCallback(async (p) => {
    setLoading(true); setErr('')
    try {
      const res = await rpc('ugreen:listDir', { path: p })
      setCur(res && res.path ? res.path : p)
      setDirs((res && res.dirs) || [])
      setFiles((res && res.files) || [])
    } catch (e) {
      setErr(errText(e)); setDirs([]); setFiles([])
    } finally { setLoading(false) }
  }, [])

  React.useEffect(() => { load('/volume1') }, [load])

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
    setFilter('all')
    setViewing(null)
    load(p)
  }

  return h('div', { className: 'dc-col', style: { gap: 10 } },
    h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap' } },
      h('div', { className: 'dc-h2' }, '云文件'),
      h('span', { className: 'dc-hint' }, `${dirs.length} 个文件夹 · ${files.length} 个文件`),
      h('span', { className: 'dc-grow' }),
      h(Btn, { size: 'sm', onClick: () => load(cur), disabled: loading }, loading ? '刷新中…' : '刷新')),
    h('div', { className: 'dc-card' },
      h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap' } },
        h(Btn, { size: 'sm', onClick: () => load(parentOf(cur)), disabled: loading || cur === '/volume1' }, '← 上一级'),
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
          value: filter, onChange: setFilter, size: 'sm',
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
                h('div', { className: 'dc-cf-thumb-wrap' }, h(Thumb, { kind, path: f.path, name: f.name })),
                h('div', { className: 'dc-cf-tile-name' }, f.name || '未命名'),
                h('div', { className: 'dc-cf-tile-sub' },
                  h('span', null, KIND_LABEL[kind]),
                  h('span', null, fmtSize(f.size)),
                  f.mtime ? h('span', null, fmtTime(f.mtime)) : null))
            }))
          : h(Empty, null, q || filter !== 'all' ? '没有匹配的文件或文件夹' : '此目录下没有子文件夹或文件'),
      err && !loading ? h('div', { className: 'dc-row', style: { marginTop: 10 } }, h(Btn, { onClick: () => load(cur) }, '重试读取')) : null),
    h(Notice, null, '浏览绿联云上的文件夹与文件：图片、视频会显示缩略图，点击文件即可在线查看（视频、音频、图片）。请先在「设置 → 账号」中登录绿联云。'),
    viewing ? h(PreviewDialog, { viewing, onClose: () => setViewing(null) }) : null)
}
