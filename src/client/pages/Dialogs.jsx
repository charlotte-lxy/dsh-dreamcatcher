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

export function TasksDialog({ tasks, notify, onClose }) {
  const [tab, setTab] = React.useState('download')
  const [filter, setFilter] = React.useState('all')
  const [busy, setBusy] = React.useState(false)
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
      options: [{ value: 'download', label: '下载', count: tasks.length }, { value: 'upload', label: '上传' }],
    })),
  tab === 'upload'
    ? h(Notice, null, '上传与云同步（绿联云）将在后续版本提供；当前版本仅包含下载任务。')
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

export function SubSettingsDialog({ sub, notify, onClose, onSaved }) {
  const [name, setName] = React.useState(sub.name || '')
  const [filter, setFilter] = React.useState(sub.filter || 'all')
  const [latestOnly, setLatestOnly] = React.useState(!!sub.latestOnly)
  const [autoDownload, setAutoDownload] = React.useState(!!sub.autoDownload)
  const [busy, setBusy] = React.useState(false)

  const save = async () => {
    if (!name.trim()) return notify('订阅名称不能为空', 'error')
    setBusy(true)
    try {
      await rpc('subs:settings', {
        key: sub.key, name: name.trim(), filter,
        latestOnly: sub.site === 'bilibili' ? latestOnly : false,
        autoDownload,
      })
      notify('订阅设置已保存')
      onSaved && onSaved()
      onClose && onClose()
    } catch (e) { notify(errText(e), 'error') } finally { setBusy(false) }
  }

  return h(Modal, {
    title: '订阅设置', onClose, width: 500,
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
    h(Notice, null, '云同步与自动上传将在后续版本提供；当前版本不会上传云端。'),
    sub.ignored && sub.ignored.length
      ? h('div', { className: 'dc-hint' }, `该订阅有 ${sub.ignored.length} 个已忽略的视频，可在订阅详情中恢复。`)
      : null))
}
