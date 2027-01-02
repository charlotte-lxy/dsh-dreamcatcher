'use strict'
import * as React from 'react'
import { rpc, errText, fmtSpeed, fmtEta, fmtSize, fmtPercent, fmtTime, STATUS_TEXT } from '../api.js'
import { Btn, Checkbox, Field, Modal, Notice, Progress, SegTabs, Spinner, Tag } from '../ui.jsx'

const h = React.createElement

function TaskRow({ t, onCancel, onRemove }) {
  const active = t.status === 'downloading' || t.status === 'queued'
  const tone = t.status === 'done' ? 'ok' : t.status === 'failed' ? 'danger' : t.status === 'downloading' ? 'brand' : ''
  return h('div', { className: 'dc-item', style: { flexWrap: 'nowrap', alignItems: 'flex-start' } },
    h('div', { className: 'dc-grow' },
      h('div', { className: 'dc-row', style: { gap: 6 } },
        h(Tag, { tone }, STATUS_TEXT[t.status] || t.status),
        h('span', { className: 'dc-item-title', style: { display: 'inline' } }, t.title || t.url || '（无标题）')),
      active
        ? h('div', { style: { margin: '6px 0 2px' } }, h(Progress, { percent: t.percent }))
        : null,
      active
        ? h('div', { className: 'dc-item-sub' },
          h('span', null, fmtPercent(t.percent)),
          t.total ? h('span', null, `${fmtSize(t.bytes || 0)} / ${fmtSize(t.total)}`) : (t.bytes ? h('span', null, fmtSize(t.bytes)) : null),
          t.speed ? h('span', null, fmtSpeed(t.speed)) : null,
          Number(t.eta) > 0 ? h('span', null, `剩余 ${fmtEta(t.eta)}`) : null,
          t.filename ? h('span', { title: t.filename }, t.filename) : null)
        : h('div', { className: 'dc-item-sub' },
          h('span', null, fmtTime(t.updated || t.created)),
          t.warning ? h('span', { style: { color: '#c2710c' } }, `⚠ ${t.warning}`) : null,
          t.error ? h('span', { style: { color: '#e5484d' }, title: t.error }, `✕ ${t.error}`) : null)),
    active
      ? h(Btn, { size: 'sm', variant: 'danger', onClick: () => onCancel(t.id) }, '取消')
      : h(Btn, { size: 'sm', variant: 'ghost', onClick: () => onRemove(t.id) }, '移除'),
  )
}

function UploadsPanel({ uploads, uploadProg, notify, onChanged }) {
  const [busyId, setBusyId] = React.useState('')
  const [clearingLocal, setClearingLocal] = React.useState('')
  const [clearingAll, setClearingAll] = React.useState(false)
  const list = Array.isArray(uploads) ? uploads : []
  const prog = uploadProg && typeof uploadProg === 'object' && uploadProg.phase ? uploadProg : null
  const progPercent = prog && Number(prog.total) > 0 ? Math.max(0, Math.min(100, (Number(prog.done) || 0) / Number(prog.total) * 100)) : 0

  const sync = async (t) => {
    setBusyId(t.id)
    try {
      const res = await rpc('subs:sync', { key: t.subKey })
      notify(res && res.message ? res.message : '云同步完成')
      onChanged && onChanged()
    } catch (e) { notify(errText(e), 'error') } finally { setBusyId('') }
  }
  const clearLocal = async (t) => {
    setClearingLocal(t.id)
    try {
      const res = await rpc('uploads:clearLocal', { id: t.id })
      if (res && res.error) notify(`删除本地已上传文件：删除 ${res.deleted || 0} 个，保留 ${res.kept || 0} 个，失败 ${res.failed || 0} 个：${res.error}`, 'error')
      else notify(`已删除本地已上传文件 ${res && res.deleted || 0} 个（保留 ${res && res.kept || 0} 个未上传/大小不一致的文件）`)
      onChanged && onChanged()
    } catch (e) { notify(errText(e), 'error') } finally { setClearingLocal('') }
  }
  const clearHistory = async () => {
    setClearingAll(true)
    try {
      await rpc('uploads:clearHistory')
      notify('已清除上传记录（云端文件与云同步设置保留）')
      onChanged && onChanged()
    } catch (e) { notify(errText(e), 'error') } finally { setClearingAll(false) }
  }

  return h(React.Fragment, null,
    prog
      ? h('div', { className: 'dc-card dc-col', style: { gap: 6, marginBottom: 10 } },
        h('div', { className: 'dc-row', style: { gap: 6 } },
          h(Tag, { tone: prog.phase === 'error' ? 'danger' : prog.phase === 'done' ? 'ok' : 'brand' }, prog.phase === 'error' ? '上传失败' : prog.phase === 'done' ? '已上传' : '上传中'),
          h('span', { className: 'dc-item-title', style: { display: 'inline' } }, prog.file || ''),
          h('span', { className: 'dc-grow' }),
          h('span', { className: 'dc-hint' }, prog.count ? `${Number(prog.index) || 1} / ${Number(prog.count)}` : '')),
        h(Progress, { percent: progPercent }),
        h('div', { className: 'dc-item-sub' },
          h('span', null, fmtPercent(progPercent)),
          h('span', null, `${fmtSize(prog.done || 0)} / ${fmtSize(prog.total || 0)}`),
          prog.taskName ? h('span', null, prog.taskName) : null,
          prog.dest ? h('span', { title: prog.dest }, prog.dest) : null,
          prog.error ? h('span', { style: { color: '#e5484d' } }, prog.error) : null))
      : null,
    h('div', { className: 'dc-row', style: { marginBottom: 8 } },
      h('span', { className: 'dc-hint' }, '每个订阅的云同步配置显示在下方；可在「订阅设置」中开启或修改。'),
      h('span', { className: 'dc-grow' }),
      h(Btn, { size: 'sm', onClick: clearHistory, disabled: clearingAll || !list.some((t) => t.last) }, clearingAll ? h(Spinner, null) : '清除上传记录')),
    list.length
      ? h('div', { className: 'dc-col', style: { gap: 8 } }, list.map((t) => h('div', { key: t.id, className: 'dc-card dc-col', style: { gap: 6 } },
        h('div', { className: 'dc-row', style: { gap: 6, flexWrap: 'wrap' } },
          h(Tag, { tone: t.mode === 'auto' ? 'ok' : 'brand' }, t.mode === 'auto' ? '自动上传' : '手动同步'),
          h('span', { className: 'dc-item-title', style: { display: 'inline' } }, t.subName || t.subKey),
          t.deleteLocal ? h(Tag, null, '上传后删本地') : null,
          h('span', { className: 'dc-grow' }),
          h(Btn, { size: 'sm', variant: 'primary', disabled: !!busyId, onClick: () => sync(t) }, busyId === t.id ? h(Spinner, { label: '上传中' }) : '立即同步'),
          h(Btn, { size: 'sm', disabled: !!clearingLocal, onClick: () => clearLocal(t), title: '只删除云端存在同名同大小的本地文件' }, clearingLocal === t.id ? h(Spinner, null) : '删除本地已上传文件')),
        h('div', { className: 'dc-hint', style: { wordBreak: 'break-all' } }, `上传位置：${t.dest}`),
        t.last
          ? h('div', { className: 'dc-item-sub' },
            h('span', null, `上次同步 ${fmtTime(t.last.at || t.lastRunAt)}`),
            h('span', null, `上传 ${t.last.uploaded || 0} 个 · 跳过 ${t.last.skipped || 0} 个 · 失败 ${t.last.failed || 0} 个`),
            t.last.bytes ? h('span', null, fmtSize(t.last.bytes)) : null,
            t.last.error ? h('span', { style: { color: '#e5484d' }, title: t.last.error }, t.last.error) : null)
          : h('div', { className: 'dc-hint' }, '尚未同步过')))
      )
      : h('div', { className: 'dc-empty' }, '暂无上传任务。可在「订阅设置」中开启云同步（绿联云）并选择上传位置。'))
}

export function TasksDialog({ tasks, uploads, uploadProg, notify, onClose, onUploadsChanged }) {
  const [tab, setTab] = React.useState('download')
  const [filter, setFilter] = React.useState('all')
  const [busy, setBusy] = React.useState(false)
  const uploadsList = Array.isArray(uploads) ? uploads : []
  const running = tasks.filter((t) => t.status === 'downloading' || t.status === 'queued')
  const history = tasks.filter((t) => !(t.status === 'downloading' || t.status === 'queued'))
  const shownRunning = filter === 'done' ? [] : running
  const shownHistory = filter === 'downloading' ? [] : history

  const cancel = async (id) => {
    try { await rpc('video:cancel', { id }); notify('已请求取消下载') } catch (e) { notify(errText(e), 'error') }
  }
  const removeTask = async (id) => {
    try { await rpc('tasks:remove', { id }) } catch (e) { notify(errText(e), 'error') }
  }
  const clearHistory = async () => {
    setBusy(true)
    try { await rpc('tasks:clear'); notify('已清除历史记录（进行中的任务保留）') } catch (e) { notify(errText(e), 'error') } finally { setBusy(false) }
  }

  return h(Modal, {
    title: '任务列表', onClose, width: 780,
    footer: h(Btn, { onClick: onClose }, '关闭'),
  },
  h('div', { className: 'dc-row', style: { marginBottom: 10 } },
    h(SegTabs, {
      value: tab, onChange: setTab,
      options: [{ value: 'download', label: '下载', count: tasks.length }, { value: 'upload', label: '上传', count: uploadsList.length }],
    })),
  tab === 'upload'
    ? h(UploadsPanel, { uploads: uploadsList, uploadProg, notify, onChanged: onUploadsChanged })
    : h(React.Fragment, null,
      h('div', { className: 'dc-row', style: { marginBottom: 8 } },
        h(SegTabs, {
          value: filter, onChange: setFilter, size: 'sm',
          options: [{ value: 'all', label: '全部' }, { value: 'downloading', label: '下载中' }, { value: 'done', label: '已结束' }],
        }),
        h('span', { className: 'dc-grow' }),
        h(Btn, { size: 'sm', onClick: clearHistory, disabled: busy || !history.length }, busy ? h(Spinner, null) : '清除记录')),
      shownRunning.length
        ? h('div', { className: 'dc-col', style: { gap: 0 } }, shownRunning.map((t) => h(TaskRow, { key: t.id, t, onCancel: cancel, onRemove: removeTask })))
        : null,
      shownHistory.length
        ? h('div', { className: 'dc-col', style: { gap: 0 } }, shownHistory.slice(0, 200).map((t) => h(TaskRow, { key: t.id, t, onCancel: cancel, onRemove: removeTask })))
        : (!shownRunning.length ? h('div', { className: 'dc-empty' }, filter === 'all' ? '暂无下载任务' : '没有符合条件的任务') : null),
      filter === 'all' && running.length && !history.length ? h('div', { className: 'dc-hint', style: { marginTop: 6 } }, '历史记录会在任务结束后出现在这里。') : null,
      history.length > 200 ? h('div', { className: 'dc-hint', style: { marginTop: 6 } }, '仅显示最近 200 条历史任务。') : null))
}

// 绿联云目录选择器：只显示文件夹，可进入子目录、上一级、新建文件夹、选择当前目录
export function CloudDirPicker({ initialPath, onPick, onClose, notify }) {
  const [cur, setCur] = React.useState(initialPath || '/volume1')
  const [dirs, setDirs] = React.useState([])
  const [files, setFiles] = React.useState([])
  const [loading, setLoading] = React.useState(false)
  const [err, setErr] = React.useState('')
  const [newName, setNewName] = React.useState('')
  const [making, setMaking] = React.useState(false)

  const load = React.useCallback(async (p) => {
    setLoading(true); setErr('')
    try {
      const res = await rpc('ugreen:listDir', { path: p })
      setCur(res && res.path ? res.path : p)
      setDirs((res && res.dirs) || [])
      setFiles((res && res.files) || [])
    } catch (e) { setErr(errText(e)); setDirs([]); setFiles([]) } finally { setLoading(false) }
  }, [])

  React.useEffect(() => { load(initialPath || '/volume1') }, [initialPath, load])

  const join = (base, name) => (base === '/' ? '/' + name : `${base}/${name}`)
  const parentOf = (p) => {
    const parts = String(p || '').split('/').filter(Boolean)
    if (parts.length <= 1) return '/volume1'
    return '/' + parts.slice(0, -1).join('/')
  }
  const mkdir = async () => {
    const nm = String(newName || '').trim()
    if (!nm) return notify('请输入文件夹名称', 'error')
    if (/[\\/:*?"<>|]/.test(nm)) return notify('文件夹名称不能包含 \\ / : * ? " < > |', 'error')
    if (cur === '/volume1') return notify('不能在共享根目录下新建：请先进入一个共享文件夹', 'error')
    setMaking(true)
    try {
      const target = join(cur, nm)
      await rpc('ugreen:mkdir', { path: target })
      notify(`已创建文件夹：${nm}`)
      setNewName('')
      await load(target)
    } catch (e) { notify(errText(e), 'error') } finally { setMaking(false) }
  }

  return h(Modal, {
    title: '选择上传位置（绿联云）', onClose, width: 560,
    footer: h(React.Fragment, null,
      h(Btn, { onClick: onClose }, '取消'),
      h(Btn, { variant: 'primary', onClick: () => { onPick(cur); onClose && onClose() }, disabled: loading }, '选择当前目录')),
  },
  h('div', { className: 'dc-col', style: { gap: 10 } },
    h('div', { className: 'dc-row', style: { gap: 6 } },
      h('span', { className: 'dc-hint', style: { flex: '1 1 auto', wordBreak: 'break-all', fontWeight: 600 } }, cur),
      h(Btn, { size: 'sm', onClick: () => load(parentOf(cur)), disabled: loading || cur === '/volume1' }, '上一级')),
    h('div', { className: 'dc-row', style: { gap: 6 } },
      h('input', {
        className: 'dc-input', style: { flex: '1 1 auto' }, placeholder: '新建文件夹名称', value: newName, maxLength: 80,
        onChange: (e) => setNewName(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') mkdir() },
      }),
      h(Btn, { size: 'sm', onClick: mkdir, disabled: making || loading || cur === '/volume1' }, making ? h(Spinner, null) : '新建文件夹')),
    h('div', { className: 'dc-hint' }, '顶部为个人 / 共享根目录；进入共享文件夹后可新建子文件夹。'),
    err ? h(Notice, { tone: 'error' }, err) : null,
    loading
      ? h('div', { className: 'dc-empty' }, h(Spinner, { label: '正在读取目录…' }))
      : dirs.length
        ? h('div', { className: 'dc-col', style: { gap: 2, maxHeight: 300, overflow: 'auto' } },
          dirs.map((d) => h('button', {
            key: d.path || d.name, type: 'button', title: d.path || d.name,
            style: { textAlign: 'left', cursor: 'pointer', border: 'none', background: 'transparent', color: 'inherit', padding: '8px 10px', borderRadius: 6, fontSize: 13 },
            onClick: () => load(d.path || join(cur, d.name)),
          }, `📁 ${d.name}`)))
        : h('div', { className: 'dc-empty' }, '此目录下没有子文件夹（可直接点击「选择当前目录」）'),
    h('div', { className: 'dc-hint' }, `只显示文件夹（此处另有 ${files.length} 个文件未显示）。`)))
}

export function SubSettingsDialog({ sub, notify, onClose, onSaved }) {
  const [name, setName] = React.useState(sub.name || '')
  const [filter, setFilter] = React.useState(sub.filter || 'all')
  const [latestOnly, setLatestOnly] = React.useState(!!sub.latestOnly)
  const [autoDownload, setAutoDownload] = React.useState(!!sub.autoDownload)
  const [busy, setBusy] = React.useState(false)
  const [fixedTags, setFixedTags] = React.useState(Array.isArray(sub.fixedTags) ? sub.fixedTags.slice() : [])
  const [fixInput, setFixInput] = React.useState('')
  const [cloudOn, setCloudOn] = React.useState(!!(sub.cloud && sub.cloud.provider === 'ugreen'))
  const [dest, setDest] = React.useState((sub.cloud && sub.cloud.dest) || '')
  const [autoUpload, setAutoUpload] = React.useState(!!(sub.cloud && sub.cloud.autoUpload))
  const [deleteLocal, setDeleteLocal] = React.useState(!!(sub.cloud && sub.cloud.deleteLocal))
  const [ug, setUg] = React.useState(null)
  const [ugStatus, setUgStatus] = React.useState(null)
  const [pickerOpen, setPickerOpen] = React.useState(false)

  React.useEffect(() => {
    let alive = true
    rpc('ugreen:config')
      .then((res) => { if (alive) { setUg(res && res.config); setUgStatus(res && res.status) } })
      .catch(() => { if (alive) setUgStatus({ ok: false, error: '无法读取绿联云配置' }) })
    return () => { alive = false }
  }, [])

  const addFixed = (raw) => {
    const parts = String(raw || '').split(/[,，、\n]/).map((s) => s.trim()).filter(Boolean)
    if (!parts.length) return
    const next = fixedTags.slice()
    for (const p of parts) {
      const name = p.slice(0, 40)
      if (name && !next.some((t) => t.toLowerCase() === name.toLowerCase()) && next.length < 20) next.push(name)
    }
    setFixedTags(next)
    setFixInput('')
  }

  const save = async () => {
    if (!name.trim()) return notify('订阅名称不能为空', 'error')
    if (cloudOn && !String(dest || '').trim()) return notify('请先在「云同步（绿联云）」中选择上传位置', 'error')
    setBusy(true)
    try {
      const cloud = cloudOn
        ? { provider: 'ugreen', dest: String(dest).trim(), autoUpload: !!autoUpload, deleteLocal: !!deleteLocal }
        : null
      await rpc('subs:settings', {
        key: sub.key, name: name.trim(), filter,
        latestOnly: sub.site === 'bilibili' ? latestOnly : false,
        autoDownload,
        fixedTags,
        cloud,
      })
      notify('订阅设置已保存')
      onSaved && onSaved()
      onClose && onClose()
    } catch (e) { notify(errText(e), 'error') } finally { setBusy(false) }
  }

  return h(React.Fragment, null,
    h(Modal, {
      title: '订阅设置', onClose, width: 520,
      footer: h(React.Fragment, null,
        h(Btn, { onClick: onClose }, '取消'),
        h(Btn, { variant: 'primary', onClick: save, disabled: busy }, busy ? h(Spinner, null) : '保存')),
    },
    h('div', { className: 'dc-col', style: { gap: 12 } },
      h(Field, { label: '订阅名称', hint: '最多 60 个字符' },
        h('input', { className: 'dc-input', value: name, maxLength: 60, onChange: (e) => setName(e.target.value) })),
      h(Field, { label: '更新范围' },
        h('select', { className: 'dc-input dc-select', value: filter, onChange: (e) => setFilter(e.target.value) },
          h('option', { value: 'all' }, '全部视频'),
          h('option', { value: 'normal' }, '仅普通视频'),
          h('option', { value: 'charging' }, '仅充电视频'))),
      sub.site === 'bilibili'
        ? h('div', { className: 'dc-col', style: { gap: 4 } },
          h(Checkbox, { checked: latestOnly, onChange: setLatestOnly, label: '仅拉取最新视频（遇到已下载 / 已忽略的视频即停止向前翻页）' }),
          h('span', { className: 'dc-hint' }, '开启后可减少请求；关闭时会翻完整个列表以发现所有待下载视频。'))
        : h('div', { className: 'dc-hint' }, '「仅拉取最新视频」仅 B 站 UP 主订阅可用。'),
      h('div', { className: 'dc-col', style: { gap: 4 } },
        h(Checkbox, { checked: autoDownload, onChange: setAutoDownload, label: '发现新视频时自动下载' }),
        h('span', { className: 'dc-hint' }, '后台自动检测需在「设置 → 订阅下载」中开启；检测间隔也在那里设置。')),
      h(Field, { label: '固定标签', hint: '下载完成后自动附加到该订阅下载的文件上（可选，最多 20 个）' },
        h('div', { className: 'dc-col', style: { gap: 6 } },
          fixedTags.length
            ? h('div', { className: 'dc-row', style: { gap: 4, flexWrap: 'wrap' } },
              fixedTags.map((t, i) => h('span', { key: `${t}-${i}`, className: 'dc-tag', title: t },
                t,
                h('button', { type: 'button', className: 'dc-link', title: '移除该固定标签', onClick: () => setFixedTags(fixedTags.filter((_, j) => j !== i)) }, '×'))))
            : null,
          h('div', { className: 'dc-row', style: { gap: 6 } },
            h('input', {
              className: 'dc-input', style: { flex: '1 1 auto' }, value: fixInput, maxLength: 200,
              placeholder: '输入标签名，回车或逗号分隔添加',
              onChange: (e) => setFixInput(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') { e.preventDefault(); addFixed(fixInput) } },
            }),
            h(Btn, { size: 'sm', onClick: () => addFixed(fixInput), disabled: !fixInput.trim() }, '添加')))),
      h(Field, { label: '云同步（绿联云）' },
        h('div', { className: 'dc-col', style: { gap: 6 } },
          h(Checkbox, { checked: cloudOn, onChange: setCloudOn, label: '开启云同步：把该订阅已下载的媒体上传到绿联云' }),
          cloudOn
            ? h(React.Fragment, null,
              h('div', { className: 'dc-hint' },
                ug && ug.hasPassword
                  ? `绿联云账号：${ug.username || '（未填）'}（${ugStatus && ugStatus.ok ? '已登录' : '未登录：' + ((ugStatus && ugStatus.error) || '请先在设置中登录')}）`
                  : '尚未配置绿联云账号：请先到「设置 → 账号管理 → 绿联云」填写账号并登录。'),
              h('div', { className: 'dc-row', style: { gap: 6 } },
                h('input', { className: 'dc-input', style: { flex: '1 1 auto' }, value: dest, placeholder: '上传位置（请在右侧选择）', readOnly: true, title: dest }),
                h(Btn, { size: 'sm', onClick: () => setPickerOpen(true) }, '浏览目录…')),
              h(Checkbox, { checked: autoUpload, onChange: setAutoUpload, label: '下载完成后自动上传新完成的视频' }),
              h(Checkbox, { checked: deleteLocal, onChange: setDeleteLocal, label: '上传成功后删除本地文件' }),
              h('span', { className: 'dc-hint' }, '同名同大小视为已上传，自动跳过；展开订阅卡片后可用「立即同步」。'))
            : h('span', { className: 'dc-hint' }, '关闭后保存会删除该订阅的云同步设置；已上传到云端和本地的文件不受影响。'))),
      sub.ignored && sub.ignored.length
        ? h('div', { className: 'dc-hint' }, `该订阅有 ${sub.ignored.length} 个已忽略的视频，可在订阅详情中恢复。`)
        : null)),
    pickerOpen
      ? h(CloudDirPicker, {
        initialPath: dest || '/volume1', notify,
        onClose: () => setPickerOpen(false),
        onPick: (p) => { setDest(p); setCloudOn(true) },
      })
      : null)
}
