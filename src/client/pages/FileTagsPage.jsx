'use strict'
import * as React from 'react'
import { rpc, subscribeEvents, errText, fmtTime, fmtSize } from '../api.js'
import { Btn, Field, TextInput, Select, Checkbox, Notice, Spinner, Empty, Tag, Modal, Divider } from '../ui.jsx'
import { CloudDirPicker } from './Dialogs.jsx'

const h = React.createElement

const DEFAULT_COLOR = '#4f8cff'
const PALETTE = ['#4f8cff', '#22c55e', '#f59e0b', '#ef4444', '#a855f7', '#06b6d4', '#ec4899', '#64748b']

const SYNC_TEXT = { disabled: '未启用', syncing: '同步中…', synced: '已同步', error: '出错了', corrupt: '文件损坏', idle: '尚未同步' }

function Dot({ color, size = 10 }) {
  return h('span', { style: { display: 'inline-block', width: size, height: size, borderRadius: '50%', background: color || DEFAULT_COLOR, flex: '0 0 auto' } })
}

/** 绿联云文件/目录选择器：进入目录、上一级、点目录进入、点文件选择为文件目标。 */
function TargetPicker({ initialPath, onPick, onClose }) {
  const [data, setData] = React.useState({ path: initialPath || '/volume1', dirs: [], files: [] })
  const [loading, setLoading] = React.useState(false)
  const [err, setErr] = React.useState('')

  const load = React.useCallback(async (p) => {
    setLoading(true); setErr('')
    try {
      const res = await rpc('ugreen:listDir', { path: p })
      setData({ path: (res && res.path) || p, dirs: (res && res.dirs) || [], files: (res && res.files) || [] })
    } catch (e) { setErr(errText(e)) } finally { setLoading(false) }
  }, [])

  React.useEffect(() => { load(initialPath || '/volume1') }, [initialPath, load])

  const parentOf = (p) => {
    const parts = String(p || '').split('/').filter(Boolean)
    if (parts.length <= 1) return '/volume1'
    return '/' + parts.slice(0, -1).join('/')
  }
  const pick = (t) => { onPick(t); onClose && onClose() }
  const cur = data.path

  return h(Modal, {
    title: '选择文件或目录（绿联云）', onClose, width: 620,
    footer: h(React.Fragment, null,
      h(Btn, { onClick: onClose }, '取消'),
      h(Btn, { variant: 'primary', disabled: loading || !cur, onClick: () => pick({ kind: 'directory', path: cur }) }, '选择当前目录'),
    ),
  },
  h('div', { className: 'dc-col', style: { gap: 10 } },
    h('div', { className: 'dc-row', style: { gap: 6 } },
      h('span', { className: 'dc-hint', style: { flex: '1 1 auto', wordBreak: 'break-all', fontWeight: 600 } }, cur),
      h(Btn, { size: 'sm', onClick: () => load(parentOf(cur)), disabled: loading || cur === '/volume1' }, '上一级'),
    ),
    h('div', { className: 'dc-hint' }, '点击目录进入；点击文件把该文件作为标签目标；点底部按钮把当前目录作为标签目标。'),
    err ? h(Notice, { tone: 'error' }, err) : null,
    loading
      ? h('div', { className: 'dc-empty' }, h(Spinner, { label: '正在读取目录…' }))
      : (data.dirs.length || data.files.length)
        ? h('div', { className: 'dc-col', style: { gap: 2, maxHeight: 340, overflow: 'auto' } },
          data.dirs.map((d) => h('button', {
            key: 'd:' + (d.path || d.name), type: 'button', title: d.path || d.name,
            style: { textAlign: 'left', cursor: 'pointer', border: 'none', background: 'transparent', color: 'inherit', padding: '7px 10px', borderRadius: 6, fontSize: 13 },
            onClick: () => load(d.path || `${cur}/${d.name}`),
          }, `📁 ${d.name}`)),
          data.files.map((f) => h('button', {
            key: 'f:' + (f.path || f.name), type: 'button', title: f.path || f.name,
            style: { textAlign: 'left', cursor: 'pointer', border: 'none', background: 'transparent', color: 'inherit', padding: '7px 10px', borderRadius: 6, fontSize: 13, display: 'flex', gap: 8 },
            onClick: () => pick({ kind: 'file', path: f.path || `${cur}/${f.name}` }),
          },
          h('span', { style: { flex: '1 1 auto', wordBreak: 'break-all' } }, `📄 ${f.name}`),
          h('span', { className: 'dc-hint' }, fmtSize(f.size)))))
        : h('div', { className: 'dc-empty' }, '此目录为空（可把当前目录本身作为标签目标）'),
  ))
}

export function FileTagsPage({ notify }) {
  const [st, setSt] = React.useState(null)
  const [form, setForm] = React.useState({ enabled: false, dir: '', fileName: 'shared-tags.json', syncIntervalSec: 60, deviceName: '' })
  const [loading, setLoading] = React.useState(true)
  const [saving, setSaving] = React.useState(false)
  const [syncing, setSyncing] = React.useState(false)
  const [busy, setBusy] = React.useState('')
  const [dirOpen, setDirOpen] = React.useState(false)
  const [targetOpen, setTargetOpen] = React.useState(false)
  const [target, setTarget] = React.useState(null)
  const [newName, setNewName] = React.useState('')
  const [newColor, setNewColor] = React.useState(DEFAULT_COLOR)
  const [editingId, setEditingId] = React.useState(null)
  const [editName, setEditName] = React.useState('')
  const [delTag, setDelTag] = React.useState(null)
  const [mergeFrom, setMergeFrom] = React.useState(null)
  const [mergeTarget, setMergeTarget] = React.useState('')
  const [attachId, setAttachId] = React.useState('')
  const [err, setErr] = React.useState('')
  const [confirmReset, setConfirmReset] = React.useState(false)

  const syncForm = React.useCallback((s) => {
    if (!s || !s.config) return
    setForm({ enabled: !!s.config.enabled, dir: s.config.dir || '', fileName: s.config.fileName || 'shared-tags.json', syncIntervalSec: s.config.syncIntervalSec || 60, deviceName: s.config.deviceName || '' })
  }, [])

  const load = React.useCallback(async () => {
    setLoading(true); setErr('')
    try {
      const s = await rpc('filetags:get')
      setSt(s); syncForm(s)
    } catch (e) { setErr(errText(e)) } finally { setLoading(false) }
  }, [syncForm])

  React.useEffect(() => {
    load()
    const off = subscribeEvents((channel, args) => {
      if (channel === 'filetags:state' && args) setSt(args)
    })
    return off
  }, [load])

  const config = (st && st.config) || {}
  const store = (st && st.store) || { tags: [], assignments: [], revision: 0, deviceNames: {} }
  const liveTags = (store.tags || []).filter((t) => !t.deletedAt)
  const liveAssign = (store.assignments || []).filter((a) => !a.deletedAt)
  const tagName = (id) => { const t = liveTags.find((x) => x.id === id); return t ? t.name : '已删除标签' }
  const tagColor = (id) => { const t = liveTags.find((x) => x.id === id); return t ? t.color : '#94a3b8' }
  const syncState = (st && st.sync && st.sync.state) || 'idle'
  const corrupt = !!(st && st.corrupt)
  const targetAssign = target ? liveAssign.filter((a) => a.target && a.target.kind === target.kind && a.target.path === target.path) : []
  const attachable = liveTags.filter((t) => !targetAssign.some((a) => a.tagId === t.id))
  const attachOptions = [{ value: '', label: '选择要附加的标签…' }].concat(attachable.map((t) => ({ value: t.id, label: t.name })))

  const run = async (key, fn, okMsg) => {
    setBusy(key)
    try {
      const res = await fn()
      if (res && typeof res === 'object' && ('sync' in res || 'config' in res)) { setSt(res); syncForm(res) }
      if (okMsg) notify(okMsg)
      return res
    } catch (e) { notify(errText(e), 'error'); return null } finally { setBusy('') }
  }

  const saveConfig = async () => {
    setSaving(true)
    try {
      const res = await rpc('filetags:saveConfig', {
        enabled: !!form.enabled,
        dir: String(form.dir || '').trim(),
        syncIntervalSec: Number(form.syncIntervalSec) || 60,
        deviceName: String(form.deviceName || '').trim(),
      })
      setSt(res); syncForm(res); notify('共享标签配置已保存')
    } catch (e) { notify(errText(e), 'error') } finally { setSaving(false) }
  }

  const syncNow = async () => {
    setSyncing(true)
    try {
      const res = await rpc('filetags:sync')
      setSt(res)
      const state = res && res.sync && res.sync.state
      if (state === 'error') notify((res.sync && res.sync.error) || '同步失败', 'error')
      else if (state === 'corrupt') notify('共享标签文件损坏，已停止同步且未覆盖远端文件', 'error')
      else notify('共享标签已同步')
    } catch (e) { notify(errText(e), 'error') } finally { setSyncing(false) }
  }

  const mutate = (op, okMsg) => run('mutate', () => rpc('filetags:mutate', { op }), okMsg)

  const doReset = async () => {
    setConfirmReset(false)
    setBusy('reset')
    try {
      const res = await rpc('filetags:reset')
      if (res && res.state) setSt(res.state)
      if (res && res.alreadyValid) notify('远端共享标签文件正常，已重新同步')
      else if (res && res.backupPath) notify(`远端已重置为空标签库，原损坏内容已备份到：${res.backupPath}`)
      else notify('远端已重置为空标签库')
    } catch (e) { notify(errText(e), 'error') } finally { setBusy('') }
  }

  const createTag = async () => {
    const name = newName.trim()
    if (!name) return notify('请输入标签名称', 'error')
    const r = await mutate({ type: 'createTag', name, color: newColor })
    if (r) { setNewName(''); notify(`已创建标签「${name}」`) }
  }
  const renameTag = async (t) => {
    const name = editName.trim()
    if (!name) return notify('请输入标签名称', 'error')
    const r = await mutate({ type: 'updateTag', id: t.id, name })
    if (r) { setEditingId(null); notify(`标签已改名为「${name}」`) }
  }
  const recolorTag = async (t, color) => {
    if (!color || color.toLowerCase() === String(t.color || '').toLowerCase()) return
    await mutate({ type: 'updateTag', id: t.id, color })
  }
  const removeTag = async (t) => {
    const r = await mutate({ type: 'deleteTag', id: t.id })
    if (r) { setDelTag(null); notify(`已删除标签「${t.name}」及其全部分配`) }
  }
  const openMerge = (t) => { setMergeFrom(t); setMergeTarget(''); setEditingId(null); setDelTag(null) }
  const doMerge = async () => {
    if (!mergeFrom || !mergeTarget) return notify('请选择目标标签', 'error')
    const src = mergeFrom
    const tgt = liveTags.find((x) => x.id === mergeTarget)
    const r = await mutate({ type: 'mergeTags', targetId: mergeTarget, sourceIds: [src.id] })
    if (r) { setMergeFrom(null); setMergeTarget(''); notify(`已把「${src.name}」合并到「${tgt ? tgt.name : '目标标签'}」`) }
  }
  const attachTag = async (t) => {
    if (!target || !t) return notify('请先选择目标并选择标签', 'error')
    const r = await mutate({ type: 'attachTag', target, tagId: t.id })
    if (r) { setAttachId(''); notify('已附加标签') }
  }
  const detach = (a) => mutate({ type: 'detachTag', target: a.target, tagId: a.tagId }, '已移除标签')

  if (loading) return h('div', { className: 'dc-page' }, h('div', { className: 'dc-empty' }, h(Spinner, { label: '正在读取共享文件标签…' })))
  if (err) {
    return h('div', { className: 'dc-page' },
      h(Notice, { tone: 'error' }, `读取共享文件标签失败：${err}`),
      h('div', { className: 'dc-row' }, h(Btn, { onClick: load }, '重试')))
  }
  if (!st) return h('div', { className: 'dc-page' }, h(Empty))

  const attachedTag = attachable.find((t) => t.id === attachId) || null

  return h('div', { className: 'dc-page' },
    h('div', { className: 'dc-h2' }, '共享文件标签'),
    h('div', { className: 'dc-hint' }, '把文件或目录的标签保存在绿联云共享目录的一个 JSON 文件里，多台电脑打开共享标签即可看到同一份标签。冲突时自动重读并重放本机操作，不会把未确认的修改当成功。'),

    (!st.configured)
      ? h(Notice, { tone: 'warn' }, '尚未配置绿联云账号：请先到「设置 → 账号」填写绿联云账号并登录，然后回到本页同步。')
      : null,
    corrupt
      ? h(Notice, { tone: 'error' }, '共享标签文件已损坏：同步/修改已停止，不会覆盖远端文件。请先修复或替换远端文件，再点「立即同步」；也可以导出原始损坏内容备份。')
      : null,
    st.pending
      ? h(Notice, { tone: 'warn' }, `有未确认的修改待重试：${st.pending.type || '修改'}${st.pending.name ? `「${st.pending.name}」` : ''}。`)
      : null,
    (st.sync && st.sync.error && syncState !== 'corrupt') ? h(Notice, { tone: 'error' }, `同步出错：${st.sync.error}`) : null,

    h('div', { className: 'dc-card' },
      h('div', { className: 'dc-card-head' },
        h('div', { className: 'dc-h3' }, '同步状态'),
        h(Tag, { tone: syncState === 'synced' ? 'ok' : (syncState === 'error' || syncState === 'corrupt' ? 'danger' : (syncState === 'disabled' ? '' : 'warn')) }, SYNC_TEXT[syncState] || syncState),
      ),
      h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
        h('span', { className: 'dc-small' }, '当前版本 revision：', h('b', null, String(store.revision || 0))),
        h('span', { className: 'dc-small' }, `标签 ${liveTags.length} 个 · 分配 ${liveAssign.length} 条`),
        h('span', { className: 'dc-small dc-muted' }, `上次同步：${st.sync && st.sync.lastSyncAt ? fmtTime(st.sync.lastSyncAt) : '—'}`),
        h('span', { className: 'dc-grow' }),
        h(Btn, { variant: 'primary', size: 'sm', disabled: syncing || syncState === 'syncing' || !config.enabled || !config.dir || !st.configured, onClick: syncNow }, (syncing || syncState === 'syncing') ? h(Spinner, { label: '同步中…' }) : '立即同步'),
        st.pending ? h(Btn, { size: 'sm', disabled: busy === 'mutate' || syncing, onClick: () => run('mutate', () => rpc('filetags:retry'), '待重试的修改已重试') }, busy === 'mutate' ? h(Spinner, { label: '重试中…' }) : '重试待确认修改') : null,
        corrupt ? h(Btn, { size: 'sm', onClick: () => run('corrupt', () => rpc('filetags:exportCorrupt'), '已导出损坏文件内容') }, '导出损坏内容') : null,
        corrupt ? h(Btn, { size: 'sm', variant: 'danger', disabled: busy === 'reset' || syncing, onClick: () => setConfirmReset(true) }, busy === 'reset' ? h(Spinner, { label: '重置中…' }) : '重置为空库') : null,
      ),
    ),

    h('div', { className: 'dc-card' },
      h('div', { className: 'dc-card-head' }, h('div', { className: 'dc-h3' }, '基本配置')),
      h('div', { className: 'dc-col', style: { gap: 10 } },
        h(Checkbox, { checked: !!form.enabled, label: '启用共享文件标签（在共享目录读写 shared-tags.json）', onChange: (v) => setForm({ ...form, enabled: v }) }),
        h(Field, { label: '共享标签目录', hint: '选择绿联云里的共享文件夹（例如 影音库/DreamCatcherTags）。目录下的 shared-tags.json 由插件自动创建与更新。' },
          h('div', { className: 'dc-row', style: { gap: 8 } },
            h('span', { className: 'dc-hint', style: { flex: '1 1 auto', wordBreak: 'break-all', fontWeight: 600 } }, form.dir || '（未选择）'),
            h(Btn, { size: 'sm', onClick: () => setDirOpen(true) }, '选择共享目录')),
        ),
        h('div', { className: 'dc-row', style: { gap: 12, flexWrap: 'wrap' } },
          h(Field, { label: '文件名' }, h(TextInput, { value: form.fileName || 'shared-tags.json', disabled: true, style: { width: 200 } })),
          h(Field, { label: '自动同步间隔（秒）' }, h(TextInput, { type: 'number', min: 5, max: 3600, value: String(form.syncIntervalSec), style: { width: 110 }, onChange: (v) => setForm({ ...form, syncIntervalSec: Number(v) || 0 }) })),
          h(Field, { label: '本机设备名' }, h(TextInput, { value: form.deviceName, maxLength: 40, placeholder: '例如 客厅电脑', style: { width: 180 }, onChange: (v) => setForm({ ...form, deviceName: v }) })),
        ),
        h('div', { className: 'dc-hint' }, `本机设备 ID：${config.deviceId || '（保存后生成）'}（只读）`),
        h('div', { className: 'dc-row' },
          h(Btn, { variant: 'primary', disabled: saving || busy === 'mutate', onClick: saveConfig }, saving ? h(Spinner, { label: '保存中…' }) : '保存配置'),
          h('span', { className: 'dc-hint' }, '保存后生效；启用后可在上面点「立即同步」。'),
        ),
      ),
    ),

    h('div', { className: 'dc-card' },
      h('div', { className: 'dc-card-head' }, h('div', { className: 'dc-h3' }, '标签')),
      h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
        h('input', { className: 'dc-input', style: { flex: '1 1 160px', minWidth: 140 }, placeholder: '新标签名称（最多 40 字）', maxLength: 40, value: newName, onChange: (e) => setNewName(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') createTag() } }),
        h('input', { type: 'color', value: newColor, onChange: (e) => setNewColor(e.target.value), title: '标签颜色', style: { width: 40, height: 34, padding: 2, borderRadius: 6, border: '1px solid var(--dsw-alias-border-l2, #3a3a3a)', background: 'transparent', cursor: 'pointer' } }),
        h(Btn, { variant: 'primary', onClick: createTag, disabled: busy === 'mutate' }, busy === 'mutate' ? h(Spinner, { label: '提交中…' }) : '新建标签'),
      ),
      h('div', { className: 'dc-row', style: { gap: 6, flexWrap: 'wrap', marginTop: 8 } },
        PALETTE.map((c) => h('button', { key: c, type: 'button', title: '选择颜色 ' + c, onClick: () => setNewColor(c), style: { width: 20, height: 20, borderRadius: '50%', background: c, border: newColor.toLowerCase() === c ? '2px solid var(--dsw-alias-label-primary, #e5e5e5)' : '1px solid transparent', cursor: 'pointer', padding: 0 } })),
      ),
      h(Divider),
      liveTags.length
        ? h('div', { className: 'dc-col', style: { gap: 4 } },
          liveTags.map((t) => h('div', { key: t.id, className: 'dc-row dc-file-row', style: { gap: 8, alignItems: 'center' } },
            h(Dot, { color: t.color }),
            editingId === t.id
              ? h(React.Fragment, null,
                h(TextInput, { value: editName, maxLength: 40, style: { width: 180 }, onChange: setEditName }),
                h(Btn, { size: 'sm', variant: 'primary', onClick: () => renameTag(t), disabled: busy === 'mutate' }, '保存'),
                h(Btn, { size: 'sm', onClick: () => setEditingId(null) }, '取消'))
              : h('span', { className: 'dc-file-name', style: { flex: '1 1 auto' } }, t.name),
            h('span', { className: 'dc-hint' }, t.color),
            h('input', { type: 'color', value: t.color, title: '修改颜色', onChange: (e) => { recolorTag(t, e.target.value) }, style: { width: 32, height: 26, padding: 1, borderRadius: 5, border: '1px solid var(--dsw-alias-border-l2, #3a3a3a)', background: 'transparent', cursor: 'pointer' } }),
            editingId === t.id ? null : h(Btn, { size: 'sm', onClick: () => { setEditingId(t.id); setEditName(t.name) }, disabled: busy === 'mutate' }, '改名'),
            editingId === t.id ? null : h(Btn, { size: 'sm', onClick: () => openMerge(t), disabled: busy === 'mutate' || liveTags.length < 2, title: '把此标签合并到另一个标签' }, '合并'),
            h(Btn, { size: 'sm', variant: 'danger', onClick: () => setDelTag(t), disabled: busy === 'mutate' }, '删除'),
          )))
        : h('div', { className: 'dc-empty' }, '还没有标签。先在上面创建一个，然后选择文件或目录给它附加标签。'),
    ),

    h('div', { className: 'dc-card' },
      h('div', { className: 'dc-card-head' }, h('div', { className: 'dc-h3' }, '给文件 / 目录打标签')),
      h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
        h('span', { className: 'dc-hint', style: { flex: '1 1 auto', wordBreak: 'break-all' } },
          target ? `${target.kind === 'directory' ? '📁 目录' : '📄 文件'}：${target.path}` : '尚未选择目标文件或目录'),
        h(Btn, { size: 'sm', onClick: () => setTargetOpen(true) }, '选择文件或目录'),
        target ? h(Btn, { size: 'sm', onClick: () => { setTarget(null); setAttachId('') } }, '清除选择') : null,
      ),
      target
        ? h(React.Fragment, null,
          h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 } },
            h('span', { className: 'dc-hint' }, '当前标签：'),
            targetAssign.length
              ? targetAssign.map((a) => h('span', { key: a.id, className: 'dc-tag', style: { display: 'inline-flex', alignItems: 'center', gap: 6 } },
                h(Dot, { color: tagColor(a.tagId), size: 8 }),
                tagName(a.tagId),
                h('button', { type: 'button', title: '移除此标签', onClick: () => detach(a), style: { border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', padding: 0, fontSize: 12 } }, '✕')))
              : h('span', { className: 'dc-hint' }, '（无）'),
          ),
          h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 } },
            attachable.length
              ? h(React.Fragment, null,
                h(Select, { value: attachId, options: attachOptions, style: { width: 220 }, onChange: setAttachId }),
                h(Btn, { size: 'sm', variant: 'primary', disabled: busy === 'mutate', onClick: () => attachTag(attachedTag) }, busy === 'mutate' ? h(Spinner, { label: '提交中…' }) : '附加标签'))
              : h('span', { className: 'dc-hint' }, liveTags.length ? '所有标签都已附加到此目标。' : '请先创建标签。'),
          ))
        : null,
    ),

    h('div', { className: 'dc-card' },
      h('div', { className: 'dc-card-head' }, h('div', { className: 'dc-h3' }, `全部标签分配（${liveAssign.length}）`)),
      liveAssign.length
        ? h('div', { className: 'dc-col', style: { gap: 4, maxHeight: 360, overflow: 'auto' } },
          liveAssign.map((a) => h('div', { key: a.id, className: 'dc-row dc-file-row', style: { gap: 8, alignItems: 'center' } },
            h('span', { className: 'dc-hint', style: { flex: '0 0 auto' } }, a.target && a.target.kind === 'directory' ? '📁' : '📄'),
            h('span', { className: 'dc-file-name', style: { flex: '1 1 auto', wordBreak: 'break-all' } }, (a.target && a.target.path) || '—'),
            h(Dot, { color: tagColor(a.tagId), size: 8 }),
            h('span', { className: 'dc-tag' }, tagName(a.tagId)),
            h(Btn, { size: 'sm', variant: 'ghost', onClick: () => detach(a), disabled: busy === 'mutate' }, '移除'),
          )))
        : h('div', { className: 'dc-empty' }, '还没有给任何文件或目录打标签。'),
    ),

    dirOpen ? h(CloudDirPicker, {
      initialPath: form.dir || '/volume1',
      notify,
      onClose: () => setDirOpen(false),
      onPick: (p) => { setForm({ ...form, dir: p }) },
    }) : null,
    targetOpen ? h(TargetPicker, {
      initialPath: (config.dir && String(config.dir).replace(/\/+$/, '')) || '/volume1',
      onClose: () => setTargetOpen(false),
      onPick: (t) => { setTarget(t); setAttachId('') },
    }) : null,
    mergeFrom ? h(Modal, {
      title: `合并标签「${mergeFrom.name}」`, onClose: () => setMergeFrom(null), width: 480,
      footer: h(React.Fragment, null,
        h(Btn, { onClick: () => setMergeFrom(null) }, '取消'),
        h(Btn, { variant: 'primary', disabled: busy === 'mutate' || !mergeTarget, onClick: doMerge }, busy === 'mutate' ? h(Spinner, { label: '合并中…' }) : '确认合并'),
      ),
    }, h('div', { className: 'dc-col', style: { gap: 10 } },
      h('div', null, `把「${mergeFrom.name}」上的所有文件/目录分配改挂到目标标签，然后删除「${mergeFrom.name}」。目标标签上已有的相同分配不会重复。`),
      h(Select, {
        value: mergeTarget,
        options: [{ value: '', label: '选择目标标签…' }].concat(liveTags.filter((x) => x.id !== mergeFrom.id).map((x) => ({ value: x.id, label: x.name }))),
        style: { width: 260 }, onChange: setMergeTarget,
      }),
      h('div', { className: 'dc-hint' }, '合并会写入共享标签库并同步到其它电脑，不可撤销。'),
    )) : null,
    delTag ? h(Modal, {
      title: `删除标签「${delTag.name}」？`, onClose: () => setDelTag(null), width: 440,
      footer: h(React.Fragment, null,
        h(Btn, { onClick: () => setDelTag(null) }, '取消'),
        h(Btn, { variant: 'danger', disabled: busy === 'mutate', onClick: () => removeTag(delTag) }, busy === 'mutate' ? h(Spinner, { label: '删除中…' }) : '确认删除'),
      ),
    }, h('div', { className: 'dc-hint' }, '删除会同时移除这个标签在所有文件/目录上的分配，并写入共享标签库；已同步到其它电脑后不可恢复。')) : null,
    confirmReset ? h(Modal, {
      title: '用空标签库重置共享标签文件？', onClose: () => setConfirmReset(false), width: 480,
      footer: h(React.Fragment, null,
        h(Btn, { onClick: () => setConfirmReset(false) }, '取消'),
        h(Btn, { variant: 'danger', disabled: busy === 'reset', onClick: doReset }, busy === 'reset' ? h(Spinner, { label: '重置中…' }) : '确认重置'),
      ),
    }, h('div', { className: 'dc-col', style: { gap: 8 } },
      h('div', null, '将先把本机读到的损坏内容备份到数据目录，然后用一个合法的空标签库覆盖绿联云上的共享标签文件，之后可继续使用。'),
      h('div', { className: 'dc-hint' }, '如果损坏文件里有需要保留的标签，请先点「导出损坏内容」并手工修复后再重置。'),
    )) : null,
  )
}
