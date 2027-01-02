'use strict'
import * as React from 'react'
import { rpc, subscribeEvents, errText, fmtTime } from '../api.js'
import { Btn, Field, TextInput, Select, Checkbox, Notice, Spinner, Empty, Tag, Modal, Divider } from '../ui.jsx'
import { CloudDirPicker } from './Dialogs.jsx'

const h = React.createElement

const DEFAULT_COLOR = '#4f8cff'
const PALETTE = ['#4f8cff', '#22c55e', '#f59e0b', '#ef4444', '#a855f7', '#06b6d4', '#ec4899', '#64748b']

const SYNC_TEXT = { disabled: '未启用', syncing: '同步中…', synced: '已同步', error: '出错了', corrupt: '文件损坏', idle: '尚未同步' }

function Dot({ color, size = 10 }) {
  return h('span', { style: { display: 'inline-block', width: size, height: size, borderRadius: '50%', background: color || DEFAULT_COLOR, flex: '0 0 auto' } })
}

export function FileTagsPage({ notify }) {
  const [st, setSt] = React.useState(null)
  const [form, setForm] = React.useState({ enabled: false, dir: '', fileName: 'shared-tags.json', syncIntervalSec: 60, deviceName: '' })
  const [loading, setLoading] = React.useState(true)
  const [saving, setSaving] = React.useState(false)
  const [syncing, setSyncing] = React.useState(false)
  const [busy, setBusy] = React.useState('')
  const [dirOpen, setDirOpen] = React.useState(false)
  const [newName, setNewName] = React.useState('')
  const [newColor, setNewColor] = React.useState(DEFAULT_COLOR)
  const [editingId, setEditingId] = React.useState(null)
  const [editName, setEditName] = React.useState('')
  const [delTag, setDelTag] = React.useState(null)
  const [selectedIds, setSelectedIds] = React.useState([])
  const [batchOpen, setBatchOpen] = React.useState(false)
  const [batchTarget, setBatchTarget] = React.useState('')
  const [batchGroup, setBatchGroup] = React.useState('')
  const [batchNewGroup, setBatchNewGroup] = React.useState('')
  const [newGroupName, setNewGroupName] = React.useState('')
  const [editingGroupId, setEditingGroupId] = React.useState(null)
  const [editGroupName, setEditGroupName] = React.useState('')
  const [delGroup, setDelGroup] = React.useState(null)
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
  const store = (st && st.store) || { tags: [], assignments: [], ratings: [], tagGroups: [], revision: 0, deviceNames: {} }
  const liveTags = (store.tags || []).filter((t) => !t.deletedAt)
  const liveAssign = (store.assignments || []).filter((a) => !a.deletedAt)
  const liveGroups = (store.tagGroups || []).filter((g) => !g.deletedAt)
  const tagName = (id) => { const t = liveTags.find((x) => x.id === id); return t ? t.name : '已删除标签' }
  const tagColor = (id) => { const t = liveTags.find((x) => x.id === id); return t ? t.color : '#94a3b8' }
  const groupName = (id) => { const g = liveGroups.find((x) => x.id === id); return g ? g.name : '' }
  const syncState = (st && st.sync && st.sync.state) || 'idle'
  const corrupt = !!(st && st.corrupt)
  const pickedIds = selectedIds.filter((id) => liveTags.some((t) => t.id === id))
  const pickedTags = liveTags.filter((t) => pickedIds.includes(t.id))
  const allSelected = liveTags.length > 0 && pickedIds.length === liveTags.length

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
    if (r) { setDelTag(null); setSelectedIds((ids) => ids.filter((id) => id !== t.id)); notify(`已删除标签「${t.name}」及其全部分配`) }
  }
  const detach = (a) => mutate({ type: 'detachTag', target: a.target, tagId: a.tagId }, '已移除标签')

  const toggleSelected = (id, on) => setSelectedIds((ids) => on ? (ids.includes(id) ? ids : ids.concat(id)) : ids.filter((x) => x !== id))
  const toggleAll = (on) => setSelectedIds(on ? liveTags.map((t) => t.id) : [])
  const openBatch = () => { if (!pickedIds.length) return notify('先勾选要批量编辑的标签', 'error'); setBatchTarget(''); setBatchGroup(''); setBatchNewGroup(''); setBatchOpen(true); setEditingId(null); setDelTag(null) }
  const closeBatch = () => { setBatchOpen(false); setBatchTarget(''); setBatchGroup(''); setBatchNewGroup('') }
  const doBatchMerge = async () => {
    if (pickedIds.length < 2) return notify('至少勾选两个标签才能合并', 'error')
    if (!batchTarget) return notify('请选择合并后保留的标签', 'error')
    const keep = liveTags.find((t) => t.id === batchTarget)
    const sources = pickedIds.filter((id) => id !== batchTarget)
    const r = await mutate({ type: 'mergeTags', targetId: batchTarget, sourceIds: sources })
    if (r) {
      const keepId = batchTarget
      closeBatch()
      setSelectedIds([keepId])
      notify(`已把 ${sources.length} 个标签合并到「${keep ? keep.name : '目标标签'}」`)
    }
  }
  const doBatchGroup = async () => {
    if (!pickedTags.length) return notify('先勾选要加入群组的标签', 'error')
    const gid = String(batchGroup || '')
    const g = gid ? liveGroups.find((x) => x.id === gid) : null
    if (gid && !g) return notify('目标群组已不存在，请重新选择', 'error')
    const r = await mutate({ type: 'setTagGroup', tagIds: pickedIds, groupId: gid || null })
    if (r) {
      closeBatch()
      notify(g ? `已把 ${pickedIds.length} 个标签加入群组「${g.name}」` : `已把 ${pickedIds.length} 个标签移出群组`)
    }
  }
  const addGroup = async () => {
    const n = newGroupName.trim()
    if (!n) return notify('请输入群组名称', 'error')
    const r = await mutate({ type: 'createTagGroup', name: n })
    if (r) { setNewGroupName(''); notify(`已创建标签群组「${n}」`) }
  }
  const addGroupForBatch = async () => {
    const n = batchNewGroup.trim()
    if (!n) return notify('请输入群组名称', 'error')
    const r = await mutate({ type: 'createTagGroup', name: n })
    if (r) {
      const g = ((r.store && r.store.tagGroups) || []).find((x) => !x.deletedAt && String(x.name || '').toLowerCase() === n.toLowerCase())
      setBatchGroup(g ? g.id : '')
      setBatchNewGroup('')
      notify(`已创建标签群组「${n}」，已选中它`)
    }
  }
  const renameGroup = async (g) => {
    const name = editGroupName.trim()
    if (!name) return notify('请输入群组名称', 'error')
    const r = await mutate({ type: 'updateTagGroup', id: g.id, name })
    if (r) { setEditingGroupId(null); notify(`群组已改名为「${name}」`) }
  }
  const setGroupColor = async (g, color) => {
    const r = await mutate({ type: 'updateTagGroup', id: g.id, color })
    if (r) notify(`已更新群组「${g.name}」的颜色`)
  }
  const removeGroup = async (g) => {
    const r = await mutate({ type: 'deleteTagGroup', id: g.id })
    if (r) { setDelGroup(null); notify(`已删除群组「${g.name}」，其中的标签已变为未分组`) }
  }

  if (loading) return h('div', { className: 'dc-page' }, h('div', { className: 'dc-empty' }, h(Spinner, { label: '正在读取共享文件标签…' })))
  if (err) {
    return h('div', { className: 'dc-page' },
      h(Notice, { tone: 'error' }, `读取共享文件标签失败：${err}`),
      h('div', { className: 'dc-row' }, h(Btn, { onClick: load }, '重试')))
  }
  if (!st) return h('div', { className: 'dc-page' }, h(Empty))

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
      h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 } },
        h(Checkbox, { checked: allSelected, label: `全选（已选 ${pickedIds.length} / ${liveTags.length}）`, onChange: toggleAll }),
        h('span', { className: 'dc-grow' }),
        h(Btn, { size: 'sm', variant: 'primary', disabled: busy === 'mutate' || !liveTags.length, onClick: openBatch }, '批量编辑'),
      ),
      liveTags.length
        ? h('div', { className: 'dc-col', style: { gap: 4 } },
          liveTags.map((t) => h('div', { key: t.id, className: 'dc-row dc-file-row', style: { gap: 8, alignItems: 'center' } },
            h('input', { type: 'checkbox', checked: pickedIds.includes(t.id), title: '选择此标签', onChange: (e) => toggleSelected(t.id, e.target.checked), style: { cursor: 'pointer' } }),
            h(Dot, { color: t.color }),
            editingId === t.id
              ? h(React.Fragment, null,
                h(TextInput, { value: editName, maxLength: 40, style: { width: 180 }, onChange: setEditName }),
                h(Btn, { size: 'sm', variant: 'primary', onClick: () => renameTag(t), disabled: busy === 'mutate' }, '保存'),
                h(Btn, { size: 'sm', onClick: () => setEditingId(null) }, '取消'))
              : h('span', { className: 'dc-file-name', style: { flex: '1 1 auto' } }, t.name),
            (t.groupId && groupName(t.groupId)) ? h('span', { className: 'dc-tag', title: '所属标签群组' }, groupName(t.groupId)) : null,
            h('span', { className: 'dc-hint' }, t.color),
            h('input', { type: 'color', value: t.color, title: '修改颜色', onChange: (e) => { recolorTag(t, e.target.value) }, style: { width: 32, height: 26, padding: 1, borderRadius: 5, border: '1px solid var(--dsw-alias-border-l2, #3a3a3a)', background: 'transparent', cursor: 'pointer' } }),
            editingId === t.id ? null : h(Btn, { size: 'sm', onClick: () => { setEditingId(t.id); setEditName(t.name) }, disabled: busy === 'mutate' }, '改名'),
            h(Btn, { size: 'sm', variant: 'danger', onClick: () => setDelTag(t), disabled: busy === 'mutate' }, '删除'),
          )))
        : h('div', { className: 'dc-empty' }, '还没有标签。先在上面创建一个，然后在云文件页给文件或目录打标签。'),
    ),

    h('div', { className: 'dc-card' },
      h('div', { className: 'dc-card-head' }, h('div', { className: 'dc-h3' }, `标签群组（${liveGroups.length}）`)),
      h('div', { className: 'dc-hint' }, '标签群组是标签的单层分组：一个标签最多属于一个群组；删除群组不会删除标签，只会把标签变为未分组。'),
      h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 } },
        h('input', { className: 'dc-input', style: { flex: '1 1 160px', minWidth: 140 }, placeholder: '新群组名称（最多 40 字）', maxLength: 40, value: newGroupName, onChange: (e) => setNewGroupName(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') addGroup() } }),
        h(Btn, { variant: 'primary', onClick: addGroup, disabled: busy === 'mutate' }, busy === 'mutate' ? h(Spinner, { label: '提交中…' }) : '新建群组'),
      ),
      liveGroups.length
        ? h('div', { className: 'dc-col', style: { gap: 4, marginTop: 8 } },
          liveGroups.map((g) => h('div', { key: g.id, className: 'dc-row dc-file-row', style: { gap: 8, alignItems: 'center' } },
            editingGroupId === g.id
              ? h(React.Fragment, null,
                h(TextInput, { value: editGroupName, maxLength: 40, style: { width: 180 }, onChange: setEditGroupName }),
                h(Btn, { size: 'sm', variant: 'primary', onClick: () => renameGroup(g), disabled: busy === 'mutate' }, '保存'),
                h(Btn, { size: 'sm', onClick: () => setEditingGroupId(null) }, '取消'))
              : h('span', { className: 'dc-row', style: { flex: '1 1 auto', gap: 8, alignItems: 'center', minWidth: 0 } },
                h('span', { style: { width: 10, height: 10, borderRadius: '50%', flex: '0 0 auto', background: g.color || '#4f8cff' } }),
                h('span', { className: 'dc-file-name', style: { minWidth: 0 } }, g.name)),
            editingGroupId === g.id ? null : h('input', {
              type: 'color', value: (g.color || '#4f8cff').toLowerCase(), title: '群组颜色', 'aria-label': `群组「${g.name}」的颜色`,
              style: { width: 30, height: 24, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' },
              disabled: busy === 'mutate', onChange: (e) => setGroupColor(g, e.target.value),
            }),
            h('span', { className: 'dc-hint' }, `${liveTags.filter((t) => t.groupId === g.id).length} 个标签`),
            editingGroupId === g.id ? null : h(Btn, { size: 'sm', onClick: () => { setEditingGroupId(g.id); setEditGroupName(g.name) }, disabled: busy === 'mutate' }, '改名'),
            h(Btn, { size: 'sm', variant: 'danger', onClick: () => setDelGroup(g), disabled: busy === 'mutate' }, '删除'),
          )))
        : h('div', { className: 'dc-empty' }, '还没有标签群组。先在上面创建一个，然后在「批量编辑」里把标签加入群组。'),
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
    batchOpen ? h(Modal, {
      title: `批量编辑（已选 ${pickedIds.length} 个标签）`, onClose: closeBatch, width: 540,
      footer: h(React.Fragment, null, h(Btn, { onClick: closeBatch }, '关闭')),
    }, h('div', { className: 'dc-col', style: { gap: 12 } },
      h('div', { className: 'dc-row', style: { gap: 6, flexWrap: 'wrap' } },
        pickedTags.map((t) => h('span', { key: t.id, className: 'dc-tag', style: { display: 'inline-flex', alignItems: 'center', gap: 6 } },
          h(Dot, { color: t.color, size: 8 }), t.name)),
      ),
      h(Divider),
      h('div', { className: 'dc-col', style: { gap: 8 } },
        h('div', { className: 'dc-h3' }, '合并标签'),
        h('div', { className: 'dc-hint' }, '从已选标签中指定一个保留：其余标签的文件/目录分配会并入它，然后删除其余标签。目标标签的名称和颜色保持不变；合并不可撤销。'),
        h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
          h(Select, {
            value: batchTarget,
            options: [{ value: '', label: '选择合并后保留的标签…' }].concat(pickedTags.map((t) => ({ value: t.id, label: t.name }))),
            style: { width: 260 }, onChange: setBatchTarget,
          }),
          h(Btn, { variant: 'primary', disabled: busy === 'mutate' || pickedIds.length < 2 || !batchTarget, onClick: doBatchMerge }, busy === 'mutate' ? h(Spinner, { label: '合并中…' }) : `合并其余 ${Math.max(0, pickedIds.length - 1)} 个到它`),
        ),
        pickedIds.length < 2 ? h('div', { className: 'dc-hint' }, '合并至少需要勾选两个标签。') : null,
      ),
      h(Divider),
      h('div', { className: 'dc-col', style: { gap: 8 } },
        h('div', { className: 'dc-h3' }, '加入标签群组'),
        h('div', { className: 'dc-hint' }, '标签只能属于一个群组：选择新群组会把已选标签从原群组移到该群组。'),
        h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
          h(Select, {
            value: batchGroup,
            options: [{ value: '', label: '（不分组 / 移出群组）' }].concat(liveGroups.map((g) => ({ value: g.id, label: g.name }))),
            style: { width: 260 }, onChange: setBatchGroup,
          }),
          h(Btn, { variant: 'primary', disabled: busy === 'mutate' || !pickedIds.length, onClick: doBatchGroup }, busy === 'mutate' ? h(Spinner, { label: '提交中…' }) : (batchGroup ? '加入所选群组' : '移出群组')),
        ),
        h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
          h('input', { className: 'dc-input', style: { flex: '1 1 160px', minWidth: 140 }, placeholder: '现场新建群组名称（最多 40 字）', maxLength: 40, value: batchNewGroup, onChange: (e) => setBatchNewGroup(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') addGroupForBatch() } }),
          h(Btn, { size: 'sm', onClick: addGroupForBatch }, '新建并选中'),
        ),
      ),
    )) : null,
    delGroup ? h(Modal, {
      title: `删除标签群组「${delGroup.name}」？`, onClose: () => setDelGroup(null), width: 440,
      footer: h(React.Fragment, null,
        h(Btn, { onClick: () => setDelGroup(null) }, '取消'),
        h(Btn, { variant: 'danger', disabled: busy === 'mutate', onClick: () => removeGroup(delGroup) }, busy === 'mutate' ? h(Spinner, { label: '删除中…' }) : '确认删除'),
      ),
    }, h('div', { className: 'dc-hint' }, '删除群组不会删除标签：属于该群组的标签会变为未分组，标签的文件/目录分配保持不变。')) : null,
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
