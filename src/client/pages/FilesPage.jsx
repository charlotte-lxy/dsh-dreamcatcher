'use strict'
import * as React from 'react'
import { rpc, errText, fmtSize, fmtTime } from '../api.js'
import { Btn, Tag, SegTabs, Empty, Notice, Spinner, Modal } from '../ui.jsx'
import { CloudVideoDialog } from './CloudVideo.jsx'

const h = React.createElement
const AUDIO_RE = /\.(mp3|m4a|flac|opus|wav|aac|ogg|wma)$/i

function normalize(res) {
  const arr = Array.isArray(res) ? res : (res && Array.isArray(res.files) ? res.files : [])
  return arr.map((f, i) => {
    const path = f.path || ''
    const name = f.name || (path ? String(path).split(/[\\/]/).pop() : '')
    const type = f.type === 'audio' || (!f.type && AUDIO_RE.test(path || name)) ? 'audio' : 'video'
    return {
      key: path || String(i),
      name,
      fullName: f.fullName || f.filename || name,
      path,
      size: Number(f.size) || 0,
      mtime: Number(f.mtime) || 0,
      type,
      tags: Array.isArray(f.tags) ? f.tags : [],
      taggable: f.taggable !== false,
      tagged: !!f.tagged,
    }
  })
}

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch { /* 回退到 execCommand */ }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return !!ok
  } catch { return false }
}

function FileRow({ f, copying, onCopy, onRemove }) {
  const [showAll, setShowAll] = React.useState(false)
  const shown = showAll ? f.tags : f.tags.slice(0, 8)
  return h('div', { className: 'dc-item', style: { alignItems: 'flex-start' } },
    h(Tag, { tone: f.type === 'audio' ? 'brand' : null }, f.type === 'audio' ? '音频' : '视频'),
    h('div', { className: 'dc-grow', style: { minWidth: 0 } },
      h('div', { style: { fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: f.path },
        f.name || f.fullName || '（未命名）'),
      h('div', { className: 'dc-item-sub' },
        h('span', null, fmtSize(f.size)),
        f.mtime ? h('span', null, fmtTime(f.mtime)) : null,
        f.path ? h('span', { title: f.path, style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 420 } }, f.path) : null),
      h('div', { className: 'dc-tags', style: { marginTop: 4 } },
        f.tags.length
          ? shown.map((t, i) => h(Tag, { key: `${t}-${i}`, title: String(t) }, String(t)))
          : f.taggable
            ? h('span', { className: 'dc-hint' }, '尚未打标')
            : h('span', { className: 'dc-hint' }, '无可用标签'),
        f.tags.length > 8
          ? h('button', { type: 'button', className: 'dc-link', onClick: () => setShowAll((v) => !v) }, showAll ? '收起' : `+${f.tags.length - 8}`)
          : null)),
    h('div', { className: 'dc-row', style: { gap: 6, flexShrink: 0 } },
      h(Btn, { size: 'sm', variant: 'ghost', onClick: () => onCopy(f.path, '路径'), disabled: !f.path, title: '复制完整路径' }, copying ? '复制中…' : '复制路径'),
      h(Btn, { size: 'sm', variant: 'ghost', onClick: () => onRemove(f) }, '删除')))
}

export function FilesPage({ notify, filesTick }) {
  const [filter, setFilter] = React.useState('all')
  const [data, setData] = React.useState(null)
  const [loading, setLoading] = React.useState(false)
  const [tagging, setTagging] = React.useState(false)
  const [copying, setCopying] = React.useState(false)
  const [removing, setRemoving] = React.useState(null)
  const [deleting, setDeleting] = React.useState(false)
  const [showCloud, setShowCloud] = React.useState(false)
  const dataRef = React.useRef(null)
  dataRef.current = data

  const load = React.useCallback(async (silent) => {
    if (!silent) setLoading(true)
    try {
      const res = await rpc('files:list')
      const root = res && (res.root || res.dir || res.downloadDir) ? (res.root || res.dir || res.downloadDir) : ''
      setData({ files: normalize(res), root })
    } catch (e) {
      notify(errText(e), 'error')
      setData({ files: [], root: '' })
    } finally { if (!silent) setLoading(false) }
  }, [notify])

  React.useEffect(() => { load() }, [load])
  const lastTick = React.useRef(filesTick)
  React.useEffect(() => {
    if (lastTick.current === filesTick) return
    lastTick.current = filesTick
    load(true)
  }, [filesTick, load])

  const copy = async (text, label) => {
    if (!text) return
    setCopying(true)
    const ok = await copyText(text)
    setCopying(false)
    if (ok) notify(`${label}已复制`)
    else notify(`复制失败，请手动选择复制：${text}`, 'error')
  }

  const openRoot = async () => {
    const root = dataRef.current && dataRef.current.root
    if (!root) { notify('尚未获取到下载目录', 'error'); return }
    try {
      await rpc('files:open', { path: root })
    } catch (e) {
      notify('当前版本不支持直接打开文件夹，请复制目录后手动打开。', 'error')
    }
  }

  const tagAll = async () => {
    setTagging(true)
    try {
      const res = await rpc('tags:tagAll')
      const r = res || {}
      notify(`一键打标完成：新增 ${r.tagged || 0} 个，已有 ${r.already || 0} 个，无标签 ${r.empty || 0} 个，无法识别 ${r.unrecognized || 0} 个${r.failed ? `，失败 ${r.failed} 个` : ''}`)
      await load(true)
    } catch (e) { notify(errText(e), 'error') } finally { setTagging(false) }
  }

  const doRemove = async () => {
    if (!removing) return
    setDeleting(true)
    try {
      await rpc('files:trash', { path: removing.path })
      notify('已将文件移至回收站')
      setRemoving(null)
      await load(true)
    } catch (e) { notify(errText(e), 'error') } finally { setDeleting(false) }
  }

  const files = data ? data.files : []
  const shown = files.filter((f) => filter === 'all' || f.type === filter)
  const totalSize = files.reduce((a, f) => a + f.size, 0)
  const root = data && data.root ? data.root : ''

  return h('div', { className: 'dc-col', style: { gap: 10 } },
    h('div', { className: 'dc-row' },
      h('div', { className: 'dc-h2' }, '资源管理'),
      h('span', { className: 'dc-grow' }),
      h('span', { className: 'dc-hint' }, `共 ${files.length} 个媒体文件 · ${fmtSize(totalSize)}`)),
    h('div', { className: 'dc-card' },
      h('div', { className: 'dc-row', style: { gap: 8 } },
        h('span', { className: 'dc-hint', style: { flexShrink: 0 } }, '下载目录'),
        h('span', {
          className: 'dc-grow', title: root || '尚未获取',
          style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 12.5 },
        }, root || '—'),
        h(Btn, { size: 'sm', onClick: () => copy(root, '目录'), disabled: !root || copying }, '复制目录'),
        h(Btn, { size: 'sm', onClick: openRoot, disabled: !root }, '打开目录'),
        h(Btn, { size: 'sm', onClick: () => setShowCloud(true), disabled: !data }, '云视频'),
        h(Btn, { size: 'sm', onClick: tagAll, disabled: tagging || loading }, tagging ? h(Spinner, { label: '打标中' }) : '一键打标'),
        h(Btn, { size: 'sm', onClick: () => load() , disabled: loading }, loading ? '刷新中…' : '刷新')),
      h('div', { className: 'dc-row', style: { marginTop: 10 } },
        h(SegTabs, {
          value: filter, onChange: setFilter, size: 'sm',
          options: [
            { value: 'all', label: '全部', count: files.length },
            { value: 'video', label: '视频', count: files.filter((f) => f.type === 'video').length },
            { value: 'audio', label: '音频', count: files.filter((f) => f.type === 'audio').length },
          ],
        }),
        h('span', { className: 'dc-grow' }),
        h('span', { className: 'dc-hint' }, '按修改时间从新到旧')),
      h('div', { className: 'dc-hint', style: { marginTop: 8 } },
        '标签来自哔哩哔哩、YouTube 与 Hanime 的视频标签；「一键打标」会根据文件名识别 B 站 BV 号、YouTube 视频 ID 或 Hanime 数字 ID，为缺失标签的本地文件补齐标签。删除操作会将文件移至系统回收站。'),
      loading && !data
        ? h('div', { className: 'dc-empty' }, h(Spinner, { label: '正在扫描下载目录…' }))
        : shown.length
          ? h('div', { className: 'dc-col', style: { gap: 0, marginTop: 10 } },
            shown.map((f) => h(FileRow, { key: f.key, f, copying, onCopy: copy, onRemove: setRemoving })))
          : h(Empty, null, files.length ? '当前筛选下没有文件' : '下载目录中还没有媒体文件。在「资源获取」中下载的视频会出现在这里。')),
    removing ? h(Modal, {
      title: '删除文件', width: 460, onClose: () => { if (!deleting) setRemoving(null) },
      footer: h(React.Fragment, null,
        h(Btn, { onClick: () => setRemoving(null), disabled: deleting }, '取消'),
        h(Btn, { variant: 'danger', onClick: doRemove, disabled: deleting }, deleting ? h(Spinner, null) : '移到回收站')),
    }, h('div', { className: 'dc-col', style: { gap: 8 } },
      h('div', null, '确定删除以下文件吗？'),
      h('div', { className: 'dc-hint', style: { wordBreak: 'break-all' } }, removing.path || removing.name),
      h('div', { className: 'dc-hint' }, '文件会被移动到系统回收站，可稍后恢复。')))
      : null,
    showCloud ? h(CloudVideoDialog, { notify, onClose: () => setShowCloud(false) }) : null)
}
