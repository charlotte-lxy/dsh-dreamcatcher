'use strict'
import * as React from 'react'
import { rpc, errText, fmtSize, streamUrl } from '../api.js'
import { Btn, Spinner, Notice, Modal } from '../ui.jsx'

const h = React.createElement
const VIDEO_RE = /\.(mp4|m4v|mov|webm|mkv|avi|ts|flv)$/i

// 绿联云视频：浏览绿联云目录并直接在内置播放器中播放（经宿主 /stream 代理转发，支持 Range / 拖动进度）
export function CloudVideoDialog({ notify, onClose }) {
  const [cur, setCur] = React.useState('/volume1')
  const [dirs, setDirs] = React.useState([])
  const [files, setFiles] = React.useState([])
  const [loading, setLoading] = React.useState(false)
  const [err, setErr] = React.useState('')
  const [playing, setPlaying] = React.useState(null)
  const [videoErr, setVideoErr] = React.useState(false)

  const load = React.useCallback(async (p) => {
    setLoading(true); setErr('')
    try {
      const res = await rpc('ugreen:listDir', { path: p })
      setCur(res && res.path ? res.path : p)
      setDirs((res && res.dirs) || [])
      setFiles(((res && res.files) || []).filter((f) => VIDEO_RE.test(String(f.name || f.path || ''))))
    } catch (e) {
      setErr(errText(e)); setDirs([]); setFiles([])
    } finally { setLoading(false) }
  }, [])

  React.useEffect(() => { load('/volume1') }, [load])

  const join = (base, name) => (base === '/' ? '/' + name : `${base}/${name}`)
  const parentOf = (p) => {
    const parts = String(p || '').split('/').filter(Boolean)
    if (parts.length <= 1) return '/volume1'
    return '/' + parts.slice(0, -1).join('/')
  }
  const play = (f) => { setVideoErr(false); setPlaying(f) }
  const back = () => { setPlaying(null); setVideoErr(false) }

  const body = playing
    ? h('div', { className: 'dc-col', style: { gap: 10 } },
      h('div', { className: 'dc-row', style: { gap: 8 } },
        h(Btn, { size: 'sm', onClick: back }, '← 返回列表'),
        h('span', { className: 'dc-grow', style: { fontWeight: 600, wordBreak: 'break-all' } }, playing.name || '云端视频')),
      h('video', {
        key: playing.path,
        controls: true, autoPlay: true, playsInline: true, preload: 'metadata',
        src: streamUrl(playing.path),
        style: { width: '100%', maxHeight: '62vh', background: '#000', borderRadius: 8, display: 'block' },
        onError: () => setVideoErr(true),
      }),
      videoErr ? h(Notice, { tone: 'error' }, '当前浏览器无法播放该视频，或视频流加载失败。请确认文件是浏览器支持的格式（如 H.264/AAC 的 MP4），稍后可重试。') : null,
      h('div', { className: 'dc-hint', style: { wordBreak: 'break-all' } }, playing.path),
      h('div', { className: 'dc-hint' }, '视频从绿联云流式转发到当前页面播放，不会保存到本机；拖动进度条是否流畅取决于当前网络与线路速度。'))
    : h('div', { className: 'dc-col', style: { gap: 10 } },
      h('div', { className: 'dc-row', style: { gap: 6 } },
        h('span', { className: 'dc-hint', style: { flex: '1 1 auto', wordBreak: 'break-all', fontWeight: 600 } }, cur),
        h(Btn, { size: 'sm', onClick: () => load(parentOf(cur)), disabled: loading || cur === '/volume1' }, '上一级'),
        h(Btn, { size: 'sm', onClick: () => load(cur), disabled: loading }, loading ? '刷新中…' : '刷新')),
      h(Notice, null, '选择绿联云上的视频文件，在内置播放器中直接观看（无需下载到本机）。浏览前请先在「设置 → 账号」中登录绿联云。'),
      err ? h(Notice, { tone: 'error' }, err) : null,
      loading
        ? h('div', { className: 'dc-empty' }, h(Spinner, { label: '正在读取目录…' }))
        : h('div', { className: 'dc-col', style: { gap: 2, maxHeight: 420, overflow: 'auto' } },
          dirs.length
            ? dirs.map((d) => h('button', {
              key: 'd:' + (d.path || d.name), type: 'button', title: d.path || d.name,
              className: 'dc-cloud-entry',
              onClick: () => load(d.path || join(cur, d.name)),
            }, `📁 ${d.name}`))
            : null,
          files.length
            ? files.map((f) => h('button', {
              key: 'f:' + (f.path || f.name), type: 'button', title: f.path || f.name,
              className: 'dc-cloud-entry',
              onClick: () => play(f),
            },
            h('span', { className: 'dc-cloud-name' }, `▶ ${f.name}`),
            h('span', { className: 'dc-hint' }, fmtSize(f.size))))
            : null,
          !dirs.length && !files.length && !err
            ? h('div', { className: 'dc-empty' }, '此目录下没有子文件夹或可播放的视频（支持 mp4 / mkv / webm / mov 等）')
            : null))

  return h(Modal, { title: '绿联云视频', onClose, width: 860 }, body)
}
