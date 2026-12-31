'use strict'
import * as React from 'react'
import { rpc, subscribeEvents, errText, fmtSpeed } from './api.js'
import { Spinner, Modal, Btn, SegTabs, Tag, Notice, Progress, TextInput, Checkbox, Field } from './ui.jsx'
import { DreamCatcherIcon } from './icon.jsx'
import { FetchPage } from './pages/FetchPage.jsx'
import { SubsPage } from './pages/SubsPage.jsx'
import { FilesPage } from './pages/FilesPage.jsx'
import { SettingsPage } from './pages/SettingsPage.jsx'
import { TasksDialog, SubSettingsDialog } from './pages/Dialogs.jsx'

const h = React.createElement

const NAV = [
  { id: 'fetch', label: '资源获取' },
  { id: 'subs', label: '订阅' },
  { id: 'files', label: '资源管理' },
  { id: 'settings', label: '设置' },
]

export function App() {
  const [nav, setNav] = React.useState('fetch')
  const [booting, setBooting] = React.useState(true)
  const [bootErr, setBootErr] = React.useState('')
  const [settings, setSettings] = React.useState(null)
  const [tasks, setTasks] = React.useState([])
  const [subs, setSubs] = React.useState([])
  const [version, setVersion] = React.useState(null)
  const [auth, setAuth] = React.useState({ loggedIn: false })
  const [toast, setToast] = React.useState(null)
  const [dialog, setDialog] = React.useState(null)
  const [subSettingsKey, setSubSettingsKey] = React.useState(null)
  const toastTimer = React.useRef(0)

  const notify = React.useCallback((message, kind) => {
    setToast({ message, kind: kind || 'info' })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), kind === 'error' ? 5000 : 3200)
  }, [])

  const reloadSubs = React.useCallback(async () => {
    try {
      const list = await rpc('subs:list')
      setSubs(Array.isArray(list) ? list : [])
    } catch (e) { notify(errText(e), 'error') }
  }, [notify])

  const refreshAuth = React.useCallback(async () => {
    try {
      const st = await rpc('auth:status')
      setAuth(st && typeof st === 'object' ? st : { loggedIn: false })
    } catch { /* 未登录或网络失败时保持上个状态 */ }
  }, [])

  React.useEffect(() => {
    let alive = true
    const load = async () => {
      const [s, t, sb, v] = await Promise.allSettled([
        rpc('settings:get'), rpc('tasks:list'), rpc('subs:list'), rpc('app:version'),
      ])
      if (!alive) return
      if (s.status === 'fulfilled') setSettings(s.value)
      if (t.status === 'fulfilled') setTasks(Array.isArray(t.value) ? t.value : [])
      if (sb.status === 'fulfilled') setSubs(Array.isArray(sb.value) ? sb.value : [])
      if (v.status === 'fulfilled') setVersion(v.value)
      if (s.status === 'rejected') setBootErr(errText(s.reason))
      setBooting(false)
    }
    load()
    refreshAuth()
    const off = subscribeEvents((channel, args) => {
      if (channel === 'tasks') setTasks(Array.isArray(args) ? args : [])
      else if (channel === 'subs') setSubs(Array.isArray(args) ? args : [])
      else if (channel === 'subs:auto') {
        const found = (args && args.found) || []
        if (found.length) {
          const n = found.reduce((a, f) => a + ((f.fresh && f.fresh.length) || 0), 0)
          notify(`订阅更新：${found.map((f) => f.name).slice(0, 3).join('、')}${found.length > 3 ? ' 等' : ''} 共 ${n} 个新视频`)
        }
      } else if (channel === 'auto:tag' && args) {
        notify(`一键打标完成：新增标签 ${args.tagged || 0} 个，已有跳过 ${args.already || 0} 个，无法识别 ${args.unrecognized || 0} 个`)
      }
    })
    return () => { alive = false; off(); clearTimeout(toastTimer.current) }
  }, [notify, refreshAuth])

  const running = tasks.filter((t) => t.status === 'downloading')
  const queued = tasks.filter((t) => t.status === 'queued')
  const totalSpeed = running.reduce((a, t) => a + (Number(t.speed) || 0), 0)
  const subSettings = subSettingsKey ? subs.find((s) => s.key === subSettingsKey) || null : null
  const filesTick = React.useMemo(() => tasks.filter((t) => t.status === 'done').length, [tasks])
  const doneTick = React.useMemo(() => tasks.filter((t) => t.status === 'done' || t.status === 'failed' || t.status === 'canceled' || t.status === 'interrupted').length, [tasks])

  return h(React.Fragment, null,
    h('div', { className: 'dc-top' },
      h('span', { className: 'dc-logo' }, h(DreamCatcherIcon, { size: 20 })),
      h('span', { className: 'dc-title' }, '捕梦网'),
      version && version.version ? h('span', { className: 'dc-ver' }, `v${version.version}`) : null,
      h('span', { className: 'dc-top-spacer' }),
      h('span', { className: 'dc-state', title: '当前下载状态' },
        h('span', { className: `dc-state-dot${running.length || queued.length ? ' is-busy' : ''}` }),
        running.length
          ? `下载中 ${running.length} 个${queued.length ? ` · 排队 ${queued.length}` : ''}${totalSpeed ? ` · ${fmtSpeed(totalSpeed)}` : ''}`
          : queued.length ? `排队 ${queued.length} 个` : '空闲'),
      h('button', { type: 'button', className: 'dc-badge-btn', onClick: () => setDialog('tasks'), title: '查看下载任务列表' },
        '任务列表',
        h('span', { className: `dc-badge-num${running.length || queued.length ? ' is-on' : ''}` }, tasks.length))),
    h('div', { className: 'dc-nav', role: 'tablist' },
      NAV.map((n) => h('button', {
        key: n.id, type: 'button', role: 'tab', 'aria-selected': nav === n.id,
        className: `dc-nav-btn${nav === n.id ? ' is-active' : ''}`, onClick: () => setNav(n.id),
      }, n.label))),
    h('div', { className: 'dc-content' },
      booting
        ? h('div', { className: 'dc-page' }, h('div', { className: 'dc-empty' }, h(Spinner, { label: '正在连接捕梦网宿主…' })))
        : bootErr
          ? h('div', { className: 'dc-page' }, h(Notice, { tone: 'error' }, `无法连接插件宿主：${bootErr}`),
            h('div', { className: 'dc-row' }, h(Btn, { onClick: () => window.location.reload() }, '重新加载')))
          : h(React.Fragment, null,
            nav === 'fetch' && h(FetchPage, { settings, tasks, notify, auth }),
            nav === 'subs' && h(SubsPage, { subs, settings, notify, auth, reloadSubs, doneTick, tasks, onOpenSettings: (key) => { setSubSettingsKey(key); setDialog('subSettings') } }),
            nav === 'files' && h(FilesPage, { notify, filesTick }),
            nav === 'settings' && h(SettingsPage, {
              settings, version, auth, notify,
              onSettingsChanged: setSettings, onRefreshAuth: refreshAuth,
              onRefreshSubs: reloadSubs,
              onTitleChange: () => { },
            }))),
    toast ? h('div', { className: `dc-toast${toast.kind === 'error' ? ' dc-toast-error' : ''}`, role: 'status' }, toast.message) : null,
    dialog === 'tasks' && h(TasksDialog, { tasks, notify, onClose: () => setDialog(null) }),
    dialog === 'subSettings' && subSettings && h(SubSettingsDialog, {
      sub: subSettings, notify,
      onClose: () => setDialog(null),
      onSaved: () => { reloadSubs() },
    }),
  )
}
