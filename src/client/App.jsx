'use strict'
import * as React from 'react'
import { rpc, subscribeEvents, errText, fmtSpeed, setMediaBase } from './api.js'
import { Spinner, Modal, Btn, SegTabs, Tag, Notice, Progress, TextInput, Checkbox, Field } from './ui.jsx'
import { DreamCatcherIcon } from './icon.jsx'
import { FetchPage } from './pages/FetchPage.jsx'
import { SubsPage } from './pages/SubsPage.jsx'
import { FilesPage } from './pages/FilesPage.jsx'
import { CloudFiles } from './pages/CloudFiles.jsx'
import { FileTagsPage } from './pages/FileTagsPage.jsx'
import { SettingsPage } from './pages/SettingsPage.jsx'
import { TasksDialog, SubSettingsDialog } from './pages/Dialogs.jsx'

const h = React.createElement

const NAV = [
  { id: 'fetch', label: '资源获取' },
  { id: 'subs', label: '订阅' },
  { id: 'files', label: '资源管理' },
  { id: 'cloud', label: '云文件' },
  { id: 'filetags', label: '共享标签' },
  { id: 'settings', label: '设置' },
]

function loadUi(key, fallback) {
  try {
    const v = window.localStorage.getItem(key)
    return v == null ? fallback : v
  } catch { return fallback }
}

function saveUi(key, value) {
  try { window.localStorage.setItem(key, value) } catch { /* 隐私模式或配额不足时忽略 */ }
}

export function App() {
  const [nav, setNavState] = React.useState(() => {
    const saved = loadUi('dc.ui.nav.v1', 'fetch')
    return NAV.some((n) => n.id === saved) ? saved : 'fetch'
  })
  const setNav = React.useCallback((id) => { setNavState(id); saveUi('dc.ui.nav.v1', id) }, [])
  const [fetchMode, setFetchModeState] = React.useState(() => (loadUi('dc.ui.fetchmode.v1', 'single') === 'up' ? 'up' : 'single'))
  const setFetchMode = React.useCallback((m) => {
    const v = m === 'up' ? 'up' : 'single'
    setFetchModeState(v)
    saveUi('dc.ui.fetchmode.v1', v)
  }, [])
  const [booting, setBooting] = React.useState(true)
  const [bootErr, setBootErr] = React.useState('')
  const [settings, setSettings] = React.useState(null)
  const [tasks, setTasks] = React.useState([])
  const [subs, setSubs] = React.useState([])
  const [uploads, setUploads] = React.useState([])
  const [uploadProg, setUploadProg] = React.useState(null)
  const [fileVersion, setFileVersion] = React.useState(0)
  const [version, setVersion] = React.useState(null)
  const [auth, setAuth] = React.useState({ loggedIn: false })
  const [toast, setToast] = React.useState(null)
  const [dialog, setDialog] = React.useState(null)
  const [subSettingsKey, setSubSettingsKey] = React.useState(null)
  const [settingsTab, setSettingsTab] = React.useState('sub')
  const [engineProg, setEngineProg] = React.useState(null)
  const [engineAutoKey, setEngineAutoKey] = React.useState(0)
  const [enginePrompt, setEnginePrompt] = React.useState(false)
  const enginePrompted = React.useRef(false)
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

  const refreshUploads = React.useCallback(async () => {
    try {
      const list = await rpc('uploads:list')
      setUploads(Array.isArray(list) ? list : [])
    } catch { /* 上传列表刷新失败时保持原状态 */ }
  }, [])

  const refreshAuth = React.useCallback(async () => {
    try {
      const st = await rpc('auth:status')
      setAuth(st && typeof st === 'object' ? st : { loggedIn: false })
    } catch { /* 未登录或网络失败时保持上个状态 */ }
  }, [])

  const refreshVersion = React.useCallback(async () => {
    try {
      const v = await rpc('app:version')
      if (v) setVersion(v)
    } catch { /* 版本信息刷新失败时忽略 */ }
  }, [])

  React.useEffect(() => {
    let alive = true
    const load = async () => {
      const mediaP = rpc('media:base').then((r) => { setMediaBase((r && r.base) || '') }).catch(() => { setMediaBase('') })
      const [, s, t, sb, v, up] = await Promise.allSettled([
        mediaP,
        rpc('settings:get'), rpc('tasks:list'), rpc('subs:list'), rpc('app:version'), rpc('uploads:list'),
      ])
      if (!alive) return
      if (s.status === 'fulfilled') setSettings(s.value)
      if (t.status === 'fulfilled') setTasks(Array.isArray(t.value) ? t.value : [])
      if (sb.status === 'fulfilled') setSubs(Array.isArray(sb.value) ? sb.value : [])
      if (v.status === 'fulfilled') {
        setVersion(v.value)
        const eng = v.value && v.value.engines
        if (eng && (eng.ytdlp === false || eng.ffmpeg === false) && !enginePrompted.current) {
          enginePrompted.current = true
          setEnginePrompt(true)
        }
      }
      if (up.status === 'fulfilled') setUploads(Array.isArray(up.value) ? up.value : [])
      if (s.status === 'rejected') setBootErr(errText(s.reason))
      setBooting(false)
    }
    load()
    refreshAuth()
    const off = subscribeEvents((channel, args) => {
      if (channel === 'tasks') setTasks(Array.isArray(args) ? args : [])
      else if (channel === 'subs') setSubs(Array.isArray(args) ? args : [])
      else if (channel === 'upload:history') setUploads(Array.isArray(args) ? args : [])
      else if (channel === 'upload:progress' && args) setUploadProg(args)
      else if (channel === 'files:changed') setFileVersion((v) => v + 1)
      else if (channel === 'engine:progress' && args) {
        setEngineProg(args)
        if (args.phase === 'complete' || args.phase === 'error') {
          rpc('app:version').then((v) => { if (v) setVersion(v) }).catch(() => {})
        }
      }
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
  const uploadingNow = !!(uploadProg && (uploadProg.phase === 'start' || uploadProg.phase === 'chunk'))
  const uploadPercent = uploadProg && Number(uploadProg.total) > 0
    ? Math.min(100, Math.round((Number(uploadProg.done) || 0) / Number(uploadProg.total) * 100)) : 0
  const busy = !!(running.length || queued.length || uploadingNow)
  const subSettings = subSettingsKey ? subs.find((s) => s.key === subSettingsKey) || null : null
  const filesTick = React.useMemo(() => `${tasks.filter((t) => t.status === 'done').length}:${fileVersion}`, [tasks, fileVersion])
  const doneTick = React.useMemo(() => tasks.filter((t) => t.status === 'done' || t.status === 'failed' || t.status === 'canceled' || t.status === 'interrupted').length, [tasks])

  const openEngineUpdate = () => {
    setEnginePrompt(false)
    setSettingsTab('about')
    setNav('settings')
    setEngineAutoKey((k) => k + 1)
  }

  return h(React.Fragment, null,
    h('div', { className: 'dc-top' },
      h('span', { className: 'dc-logo' }, h(DreamCatcherIcon, { size: 20 })),
      h('span', { className: 'dc-title' }, '捕梦网'),
      version && version.version ? h('span', { className: 'dc-ver' }, `v${version.version}`) : null,
      h('span', { className: 'dc-top-spacer' }),
      h('span', { className: 'dc-state', title: '当前下载状态' },
        h('span', { className: `dc-state-dot${busy ? ' is-busy' : ''}` }),
        running.length
          ? `下载中 ${running.length} 个${queued.length ? ` · 排队 ${queued.length}` : ''}${totalSpeed ? ` · ${fmtSpeed(totalSpeed)}` : ''}`
          : queued.length ? `排队 ${queued.length} 个` : (uploadingNow ? `上传中 ${uploadPercent}%` : '空闲'),
        uploadingNow && running.length ? ` · 上传 ${uploadPercent}%` : null),
      h('button', { type: 'button', className: 'dc-badge-btn', onClick: () => setDialog('tasks'), title: '查看下载与上传任务列表' },
        '任务列表',
        h('span', { className: `dc-badge-num${busy ? ' is-on' : ''}` }, tasks.length + (uploadingNow ? 1 : 0)))),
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
            nav === 'fetch' && h(FetchPage, { settings, tasks, notify, auth, mode: fetchMode, onModeChange: setFetchMode }),
            nav === 'subs' && h(SubsPage, { subs, settings, notify, auth, reloadSubs, doneTick, tasks, onOpenSettings: (key) => { setSubSettingsKey(key); setDialog('subSettings') } }),
            nav === 'files' && h(FilesPage, { notify, filesTick }),
            nav === 'cloud' && h(CloudFiles, { notify }),
            nav === 'filetags' && h(FileTagsPage, { notify }),
            nav === 'settings' && h(SettingsPage, {
              settings, version, auth, notify,
              onSettingsChanged: setSettings, onRefreshAuth: refreshAuth,
              onRefreshSubs: reloadSubs,
              tab: settingsTab, onTabChange: setSettingsTab,
              engineProg, autoUpdateKey: engineAutoKey, onRefreshVersion: refreshVersion,
              onAutoConsumed: () => setEngineAutoKey(0),
              onTitleChange: () => { },
            }))),
    toast ? h('div', { className: `dc-toast${toast.kind === 'error' ? ' dc-toast-error' : ''}`, role: 'status' }, toast.message) : null,
    dialog === 'tasks' && h(TasksDialog, {
      tasks, uploads, uploadProg, notify,
      onClose: () => setDialog(null),
      onUploadsChanged: () => { refreshUploads(); reloadSubs() },
    }),
    dialog === 'subSettings' && subSettings && h(SubSettingsDialog, {
      sub: subSettings, notify,
      onClose: () => setDialog(null),
      onSaved: () => { reloadSubs() },
    }),
    enginePrompt && version && version.engines
      ? h(Modal, {
        title: '未检测到下载引擎',
        onClose: () => setEnginePrompt(false),
        footer: h(React.Fragment, null,
          h(Btn, { onClick: () => setEnginePrompt(false) }, '稍后再说'),
          h(Btn, { variant: 'primary', onClick: openEngineUpdate }, '一键下载并前往设置')),
      },
        h('div', { className: 'dc-col', style: { gap: 10 } },
          h('div', null, '捕梦网需要 yt-dlp 与 ffmpeg 才能解析和下载视频，当前尚未安装：'),
          h('div', { className: 'dc-row', style: { gap: 6, flexWrap: 'wrap' } },
            version.engines.ytdlp === false ? h(Tag, { tone: 'warn' }, 'yt-dlp 未安装') : null,
            version.engines.ffmpeg === false ? h(Tag, { tone: 'warn' }, 'ffmpeg 未安装') : null),
          h('div', { className: 'dc-hint' }, '点击「一键下载并前往设置」会打开「设置 → 更新」并自动开始下载（需联网，首次约 240 MB）；下载进度会显示在更新卡片中。')))
      : null,
  )
}
