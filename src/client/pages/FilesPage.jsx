'use strict'
import * as React from 'react'
import { rpc, errText, fmtSize, fmtTime } from '../api.js'
import { Btn, Tag, SegTabs, Empty, Notice, Spinner, Modal, Select } from '../ui.jsx'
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
      site: f.site ? String(f.site) : '',
      duration: Number(f.duration) || 0,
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

function FileRow({ f, copying, onCopy, onRemove, checked, onToggle }) {
  const [showAll, setShowAll] = React.useState(false)
  const shown = showAll ? f.tags : f.tags.slice(0, 8)
  return h('div', { className: 'dc-item', style: { alignItems: 'flex-start' } },
    h('input', {
      type: 'checkbox', checked: !!checked, 'aria-label': '选择该文件',
      style: { marginTop: 3, flexShrink: 0, cursor: 'pointer' },
      onChange: () => onToggle(f.key),
    }),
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

/** 整理自动标签：改名 / 合并 / 删除 / 一键规范化（作用于所有文件上的同名标签）。 */
function AutoTagDialog({ files, notify, onClose, onChanged }) {
  const [busy, setBusy] = React.useState('')
  const [err, setErr] = React.useState('')
  const [editing, setEditing] = React.useState('')
  const [editName, setEditName] = React.useState('')
  const [merging, setMerging] = React.useState('')
  const [mergeTo, setMergeTo] = React.useState('')
  const [deleting, setDeleting] = React.useState('')

  const agg = React.useMemo(() => {
    const map = new Map()
    for (const f of files) {
      for (const t of f.tags || []) {
        const display = String(t)
        const key = display.toLowerCase()
        const row = map.get(key) || { key, name: display, count: 0 }
        row.count += 1
        map.set(key, row)
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  }, [files])

  const clearRows = () => { setEditing(''); setEditName(''); setMerging(''); setMergeTo(''); setDeleting(''); setErr('') }

  const runOp = async (op) => {
    setBusy('op'); setErr('')
    try {
      const res = await rpc('tags:apply', { op })
      if (res && res.changed) notify(`已更新 ${res.affectedFiles} 个文件的自动标签`)
      else notify('没有需要变更的标签')
      await onChanged()
      return res
    } catch (e) { const m = errText(e); setErr(m); notify(m, 'error'); return null } finally { setBusy('') }
  }

  const saveEdit = async (row) => {
    const to = editName.trim()
    if (!to) { setErr('请输入新的标签名'); return }
    if (to === row.name) { setEditing(''); setEditName(''); return }
    if (agg.some((r) => r.key === to.toLowerCase())) { setErr(`已存在标签「${to}」，请使用「合并」`); return }
    const res = await runOp({ type: 'renameTag', from: row.name, to })
    if (res) { setEditing(''); setEditName('') }
  }
  const saveMerge = async (row) => {
    if (!mergeTo) { setErr('请选择要合并到的目标标签'); return }
    const res = await runOp({ type: 'mergeTags', from: [row.name], to: mergeTo })
    if (res) { setMerging(''); setMergeTo('') }
  }
  const removeTag = async (row) => {
    const res = await runOp({ type: 'deleteTag', name: row.name })
    if (res) setDeleting('')
  }
  const normalizeAll = async () => {
    clearRows()
    await runOp({ type: 'normalize' })
  }

  const opBusy = busy === 'op'
  const mergeOptions = (row) => [{ value: '', label: '选择目标标签…' }].concat(
    agg.filter((r) => r.key !== row.key).map((r) => ({ value: r.name, label: r.name })))

  return h(Modal, {
    title: '整理自动标签', onClose, width: 660,
    footer: h(React.Fragment, null,
      h(Btn, { size: 'sm', disabled: opBusy || !agg.length, onClick: normalizeAll, title: '统一空白、全半角、大小写与内置同义标签，并去重' }, '一键规范化'),
      h('span', { className: 'dc-grow' }),
      h(Btn, { onClick: onClose }, '关闭'),
    ),
  },
  h('div', { className: 'dc-col', style: { gap: 10 } },
    h('div', { className: 'dc-hint' },
      `共 ${agg.length} 个自动标签，来自 ${files.length} 个媒体文件。自动标签由站点原始标签生成：改名或合并会改写所有文件上的同名标签，删除会从所有文件上移除该标签。`),
    err ? h(Notice, { tone: 'error' }, err) : null,
    agg.length
      ? h('div', { className: 'dc-col', style: { gap: 2, maxHeight: 380, overflow: 'auto' } },
        agg.map((row) => h('div', { key: row.key, className: 'dc-row', style: { gap: 8, alignItems: 'center', padding: '4px 0' } },
          editing === row.key
            ? h(React.Fragment, null,
              h('span', { className: 'dc-tag', style: { flex: '0 0 auto' } }, row.name),
              h('span', { className: 'dc-hint', style: { flex: '0 0 auto' } }, '→'),
              h('input', {
                className: 'dc-input', style: { width: 170 }, maxLength: 40, value: editName, placeholder: '新的标签名',
                onChange: (e) => setEditName(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') saveEdit(row) },
              }),
              h(Btn, { size: 'sm', variant: 'primary', disabled: opBusy, onClick: () => saveEdit(row) }, '保存'),
              h(Btn, { size: 'sm', onClick: () => { setEditing(''); setEditName(''); setErr('') } }, '取消'))
            : merging === row.key
              ? h(React.Fragment, null,
                h('span', { className: 'dc-tag', style: { flex: '0 0 auto' } }, row.name),
                h('span', { className: 'dc-hint', style: { flex: '0 0 auto' } }, '→'),
                h(Select, { value: mergeTo, style: { width: 170 }, options: mergeOptions(row), onChange: setMergeTo }),
                h(Btn, { size: 'sm', variant: 'primary', disabled: opBusy || !mergeTo, onClick: () => saveMerge(row) }, '合并'),
                h(Btn, { size: 'sm', onClick: () => { setMerging(''); setMergeTo(''); setErr('') } }, '取消'))
              : deleting === row.key
                ? h(React.Fragment, null,
                  h('span', { className: 'dc-file-name', style: { flex: '1 1 auto' } }, `从所有文件移除「${row.name}」？`),
                  h(Btn, { size: 'sm', variant: 'danger', disabled: opBusy, onClick: () => removeTag(row) }, '确认删除'),
                  h(Btn, { size: 'sm', onClick: () => { setDeleting(''); setErr('') } }, '取消'))
                : h(React.Fragment, null,
                  h('span', { className: 'dc-tag', style: { flex: '1 1 auto', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: row.name }, row.name),
                  h('span', { className: 'dc-hint', style: { flex: '0 0 auto' } }, `${row.count} 个文件`),
                  h(Btn, { size: 'sm', onClick: () => { setEditing(row.key); setEditName(row.name); setMerging(''); setDeleting(''); setErr('') }, disabled: opBusy }, '改名'),
                  h(Btn, { size: 'sm', onClick: () => { setMerging(row.key); setMergeTo(''); setEditing(''); setDeleting(''); setErr('') }, disabled: opBusy }, '合并'),
                  h(Btn, { size: 'sm', variant: 'ghost', onClick: () => { setDeleting(row.key); setEditing(''); setMerging(''); setErr('') }, disabled: opBusy }, '删除')))))
      : h('div', { className: 'dc-empty' }, '当前没有自动标签可整理。先在资源管理中点击「一键打标」，或先下载带标签的视频。')),
  )
}

/** P2：批量打标 —— 给选中的多个本地文件同时添加多个标签，或移除指定标签。 */
function BatchTagDialog({ picked, existingTags, notify, onClose, onChanged }) {
  const [addList, setAddList] = React.useState([])
  const [remList, setRemList] = React.useState([])
  const [input, setInput] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [err, setErr] = React.useState('')
  const keyOf = (s) => String(s).toLowerCase()

  const cycle = (name) => {
    const inAdd = addList.some((t) => keyOf(t) === keyOf(name))
    const inRem = remList.some((t) => keyOf(t) === keyOf(name))
    if (!inAdd && !inRem) { setAddList([...addList, name]); return }
    if (inAdd) {
      setAddList(addList.filter((t) => keyOf(t) !== keyOf(name)))
      setRemList([...remList, name])
      return
    }
    setRemList(remList.filter((t) => keyOf(t) !== keyOf(name)))
  }

  const addTyped = (raw) => {
    const parts = String(raw || '').split(/[,，、\n]/).map((s) => s.trim()).filter(Boolean)
    if (!parts.length) return
    const nextAdd = addList.slice()
    let nextRem = remList.slice()
    for (const p of parts) {
      const name = p.slice(0, 40)
      if (!name) continue
      const k = keyOf(name)
      nextRem = nextRem.filter((t) => keyOf(t) !== k)
      if (!nextAdd.some((t) => keyOf(t) === k) && nextAdd.length < 20) nextAdd.push(name)
    }
    setAddList(nextAdd); setRemList(nextRem); setInput('')
  }

  const apply = async () => {
    if (busy) return
    if (!addList.length && !remList.length) { setErr('请先选择或输入要添加 / 移除的标签'); return }
    setBusy(true); setErr('')
    const paths = picked.map((f) => f.path).filter(Boolean)
    try {
      let changed = 0
      if (addList.length) {
        const res = await rpc('tags:apply', { op: { type: 'attachTags', paths, tags: addList } })
        changed += (res && res.affectedFiles) || 0
      }
      if (remList.length) {
        const res = await rpc('tags:apply', { op: { type: 'detachTags', paths, tags: remList } })
        changed += (res && res.affectedFiles) || 0
      }
      notify(changed ? `批量打标完成：更新 ${changed} 处文件标签` : '没有需要变更的标签')
      await onChanged()
      onClose()
    } catch (e) { const m = errText(e); setErr(m); notify(m, 'error') } finally { setBusy(false) }
  }

  return h(Modal, {
    title: `批量打标（${picked.length} 个文件）`, onClose, width: 640,
    footer: h(React.Fragment, null,
      h(Btn, { onClick: onClose, disabled: busy }, '取消'),
      h(Btn, { variant: 'primary', onClick: apply, disabled: busy || (!addList.length && !remList.length) },
        busy ? h(Spinner, { label: '应用中' }) : '应用到所选文件')),
  },
  h('div', { className: 'dc-col', style: { gap: 10 } },
    h('div', { className: 'dc-hint' }, `已选 ${picked.length} 个文件。可以给它们同时添加多个标签，或移除指定标签。`),
    err ? h(Notice, { tone: 'error' }, err) : null,
    h('div', { className: 'dc-col', style: { gap: 4 } },
      h('div', { className: 'dc-h3' }, '现有标签'),
      existingTags.length
        ? h('div', { className: 'dc-row', style: { gap: 4, flexWrap: 'wrap' } },
          existingTags.map((t) => {
            const inAdd = addList.some((x) => keyOf(x) === keyOf(t))
            const inRem = remList.some((x) => keyOf(x) === keyOf(t))
            return h('button', {
              key: t, type: 'button', className: 'dc-tag', title: '点击切换：待添加 → 待移除 → 取消',
              style: { cursor: 'pointer', textDecoration: inRem ? 'line-through' : 'none', opacity: inRem ? 0.7 : 1, borderColor: inAdd ? 'var(--dc-brand)' : undefined },
              onClick: () => cycle(t),
            }, (inAdd ? '+ ' : inRem ? '− ' : '') + t)
          }))
        : h('span', { className: 'dc-hint' }, '当前文件还没有自动标签，可在下方输入新标签。')),
    h('div', { className: 'dc-col', style: { gap: 4 } },
      h('div', { className: 'dc-h3' }, '新标签'),
      h('div', { className: 'dc-row', style: { gap: 6 } },
        h('input', {
          className: 'dc-input', style: { flex: '1 1 auto' }, value: input, maxLength: 200,
          placeholder: '输入标签名，回车或逗号分隔添加',
          onChange: (e) => setInput(e.target.value),
          onKeyDown: (e) => { if (e.key === 'Enter') { e.preventDefault(); addTyped(input) } },
        }),
        h(Btn, { size: 'sm', onClick: () => addTyped(input), disabled: !input.trim() }, '加入待添加'))),
    h('div', { className: 'dc-col', style: { gap: 4 } },
      h('div', { className: 'dc-h3' }, '将执行的操作'),
      addList.length
        ? h('div', { className: 'dc-row', style: { gap: 4, flexWrap: 'wrap' } },
          h('span', { className: 'dc-hint' }, '添加'),
          addList.map((t, i) => h(Tag, { key: `a-${t}-${i}`, tone: 'ok', title: String(t) }, String(t))))
        : h('span', { className: 'dc-hint' }, '不添加标签'),
      remList.length
        ? h('div', { className: 'dc-row', style: { gap: 4, flexWrap: 'wrap' } },
          h('span', { className: 'dc-hint' }, '移除'),
          remList.map((t, i) => h(Tag, { key: `r-${t}-${i}`, title: String(t) }, String(t))))
        : h('span', { className: 'dc-hint' }, '不移除标签'))),
  )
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
  const [showTagTool, setShowTagTool] = React.useState(false)
  // —— P2：多选批量打标（选中集合只在当前页面会话内保留） ——
  const [sel, setSel] = React.useState(() => new Set())
  const [batchOpen, setBatchOpen] = React.useState(false)
  // —— P2：内存过滤条（标签包含/不含、站点、时长；不持久化） ——
  const [tagInc, setTagInc] = React.useState([])
  const [tagExc, setTagExc] = React.useState([])
  const [siteFilter, setSiteFilter] = React.useState('all')
  const [durFilter, setDurFilter] = React.useState('all')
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
  React.useEffect(() => {
    if (!data) return
    const keys = new Set((data.files || []).map((f) => f.key))
    setSel((prev) => {
      let changed = false
      const next = new Set()
      for (const k of prev) { if (keys.has(k)) next.add(k); else changed = true }
      return changed ? next : prev
    })
  }, [data])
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
  const tagKey = (s) => String(s).toLowerCase()
  const allTags = React.useMemo(() => {
    const map = new Map()
    for (const f of files) {
      for (const t of f.tags || []) {
        const k = tagKey(t)
        if (!map.has(k)) map.set(k, String(t))
      }
    }
    return [...map.values()].sort((a, b) => a.localeCompare(b))
  }, [files])
  const activeFilters = (tagInc.length ? 1 : 0) + (tagExc.length ? 1 : 0) + (siteFilter !== 'all' ? 1 : 0) + (durFilter !== 'all' ? 1 : 0)
  const shown = files.filter((f) => {
    if (filter !== 'all' && f.type !== filter) return false
    const keys = (f.tags || []).map(tagKey)
    if (tagInc.length && !tagInc.some((t) => keys.includes(tagKey(t)))) return false
    if (tagExc.length && tagExc.some((t) => keys.includes(tagKey(t)))) return false
    if (siteFilter !== 'all' && f.site !== siteFilter) return false
    if (durFilter !== 'all') {
      const d = Number(f.duration) || 0
      if (!d) return false
      if (durFilter === 'lt10' && !(d < 600)) return false
      if (durFilter === '10to30' && !(d >= 600 && d < 1800)) return false
      if (durFilter === '30to60' && !(d >= 1800 && d < 3600)) return false
      if (durFilter === 'gt60' && !(d >= 3600)) return false
    }
    return true
  })
  const totalSize = files.reduce((a, f) => a + f.size, 0)
  const root = data && data.root ? data.root : ''
  const shownKeys = shown.map((f) => f.key)
  const selectedFiles = files.filter((f) => sel.has(f.key))
  const toggleSel = (key) => {
    setSel((prev) => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next })
  }
  const selectAllShown = () => setSel(new Set(shownKeys))
  const clearSel = () => setSel(new Set())
  const toggleTagFilter = (name) => {
    const k = tagKey(name)
    // 三态循环：未选 → 包含 → 不含 → 未选
    if (tagInc.some((t) => tagKey(t) === k)) {
      setTagInc(tagInc.filter((t) => tagKey(t) !== k))
      setTagExc([...tagExc, name])
    } else if (tagExc.some((t) => tagKey(t) === k)) {
      setTagExc(tagExc.filter((t) => tagKey(t) !== k))
    } else {
      setTagInc([...tagInc, name])
    }
  }
  const clearFilters = () => { setTagInc([]); setTagExc([]); setSiteFilter('all'); setDurFilter('all') }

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
        h(Btn, { size: 'sm', onClick: () => setShowTagTool(true), disabled: !data || loading }, '整理标签'),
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
      // —— P2：内存过滤条（不持久化） ——
      h('div', { className: 'dc-col', style: { gap: 6, marginTop: 10, padding: '8px 10px', border: '1px solid var(--dc-border-soft)', borderRadius: 8 } },
        h('div', { className: 'dc-row', style: { gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
          h('span', { className: 'dc-hint', style: { flexShrink: 0 } }, '标签筛选'),
          allTags.length
            ? allTags.map((t) => {
              const inc = tagInc.some((x) => tagKey(x) === tagKey(t))
              const exc = tagExc.some((x) => tagKey(x) === tagKey(t))
              return h('button', {
                key: t, type: 'button', className: 'dc-tag', title: '点击循环切换：包含 → 不含 → 取消',
                style: { cursor: 'pointer', textDecoration: exc ? 'line-through' : 'none', opacity: exc ? 0.75 : 1, borderColor: inc ? 'var(--dc-brand)' : undefined, fontWeight: inc || exc ? 600 : 400 },
                onClick: () => toggleTagFilter(t),
              }, (inc ? '+ ' : exc ? '− ' : '') + t)
            })
            : h('span', { className: 'dc-hint' }, '暂无自动标签'),
          h('span', { className: 'dc-grow' }),
          activeFilters ? h(Btn, { size: 'sm', onClick: clearFilters }, `清除筛选（${activeFilters}）`) : null),
        h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
          h('span', { className: 'dc-hint', style: { flexShrink: 0 } }, '站点'),
          h(Select, {
            value: siteFilter, style: { width: 140 }, onChange: (v) => setSiteFilter(v || 'all'),
            options: [
              { value: 'all', label: '全部站点' },
              { value: 'bilibili', label: '哔哩哔哩' },
              { value: 'youtube', label: 'YouTube' },
              { value: 'hanime', label: 'Hanime' },
              { value: 'other', label: '其他 / 未知' },
            ],
          }),
          h('span', { className: 'dc-hint', style: { flexShrink: 0 } }, '时长'),
          h(Select, {
            value: durFilter, style: { width: 150 }, onChange: (v) => setDurFilter(v || 'all'),
            options: [
              { value: 'all', label: '不限时长' },
              { value: 'lt10', label: '10 分钟以内' },
              { value: '10to30', label: '10–30 分钟' },
              { value: '30to60', label: '30–60 分钟' },
              { value: 'gt60', label: '60 分钟以上' },
            ],
          }),
          h('span', { className: 'dc-hint' }, '标签与站点、时长组合生效；时长来自下载记录，无记录的文件在按时长筛选时不显示。')),
        activeFilters ? h('div', { className: 'dc-hint' }, `已启用 ${activeFilters} 组筛选，当前显示 ${shown.length} / ${files.length} 个文件（仅本次会话有效，不保存）`) : null),
      h('div', { className: 'dc-row', style: { marginTop: 10, gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
        h(Btn, { size: 'sm', onClick: selectAllShown, disabled: !shown.length || loading }, '全选当前'),
        h(Btn, { size: 'sm', onClick: clearSel, disabled: !sel.size }, '清空选择'),
        h('span', { className: 'dc-hint' }, `已选 ${selectedFiles.length} 个`),
        h('span', { className: 'dc-grow' }),
        h(Btn, { size: 'sm', variant: 'primary', onClick: () => setBatchOpen(true), disabled: !selectedFiles.length || loading }, `批量打标（${selectedFiles.length}）`)),
      h('div', { className: 'dc-hint', style: { marginTop: 8 } },
        '标签来自哔哩哔哩、YouTube 与 Hanime 的视频标签；「一键打标」会根据文件名识别 B 站 BV 号、YouTube 视频 ID 或 Hanime 数字 ID，为缺失标签的本地文件补齐标签。删除操作会将文件移至系统回收站。'),
      loading && !data
        ? h('div', { className: 'dc-empty' }, h(Spinner, { label: '正在扫描下载目录…' }))
        : shown.length
          ? h('div', { className: 'dc-col', style: { gap: 0, marginTop: 10 } },
            shown.map((f) => h(FileRow, { key: f.key, f, copying, onCopy: copy, onRemove: setRemoving, checked: sel.has(f.key), onToggle: toggleSel })))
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
    showTagTool ? h(AutoTagDialog, { files, notify, onClose: () => setShowTagTool(false), onChanged: () => load(true) }) : null,
    batchOpen ? h(BatchTagDialog, { picked: selectedFiles, existingTags: allTags, notify, onClose: () => setBatchOpen(false), onChanged: () => load(true) }) : null,
    showCloud ? h(CloudVideoDialog, { notify, onClose: () => setShowCloud(false) }) : null)
}
