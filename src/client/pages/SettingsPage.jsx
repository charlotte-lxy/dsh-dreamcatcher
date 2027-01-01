'use strict'
import * as React from 'react'
import { rpc, errText, fmtTime, fmtSize, fmtPercent, fmtSpeed, fmtEta } from '../api.js'
import { Btn, Field, SegTabs, Notice, Spinner, Modal, Tag, Thumb, Progress } from '../ui.jsx'

const h = React.createElement

function clampPercent(p) {
  const n = Number(p)
  if (!Number.isFinite(n)) return null
  return Math.max(0, Math.min(100, n))
}

// 引擎更新进度（由宿主通过 SSE 的 engine:progress 事件推送）
function engineProgressView(ev) {
  if (!ev) return null
  const cur = ev.current === 'ffmpeg' ? 'ffmpeg' : 'yt-dlp'
  const percent = clampPercent(ev.percent)
  const phase = ev.phase || ''
  let title = '正在更新下载引擎…'
  if (phase === 'start') title = '正在准备更新下载引擎…'
  else if (phase === 'download') title = `正在下载 ${cur}…`
  else if (phase === 'extract') title = `正在解压 ${cur}…`
  else if (phase === 'done') title = `${cur} 已更新`
  else if (phase === 'error') title = `更新 ${cur} 失败`
  else if (phase === 'complete') title = '下载引擎更新完成'
  const received = Number(ev.received) || 0
  const total = Number(ev.total) || 0
  const speed = Number(ev.speed) || 0
  const eta = Number(ev.eta)
  const parts = []
  if ((phase === 'download' || phase === 'start' || received > 0) && received > 0) {
    parts.push(total > 0 ? `${fmtSize(received)} / ${fmtSize(total)}` : fmtSize(received))
  }
  if (percent != null && (phase === 'download' || phase === 'done' || received > 0)) parts.push(fmtPercent(percent))
  if (speed > 0) parts.push(fmtSpeed(speed))
  if (phase === 'download' && speed > 0 && Number.isFinite(eta) && eta >= 0) parts.push(`剩余 ${fmtEta(eta)}`)
  return h('div', { className: 'dc-col', style: { gap: 6 } },
    h('div', { className: 'dc-hint', style: { display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' } },
      h('span', null, title),
      h('span', null, parts.join(' · '))),
    h(Progress, { percent: percent != null ? percent : (phase === 'done' || phase === 'complete' ? 100 : 0) }))
}

function toQrImage(res) {
  if (!res) return ''
  if (typeof res.svg === 'string' && res.svg) return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(res.svg)}`
  let image = res.png || res.image || res.dataUrl || res.qrDataUrl || ''
  if (typeof image === 'string' && image && !/^(data:|https?:|blob:)/.test(image)) image = `data:image/png;base64,${image}`
  return image
}

function QRDialog({ notify, onClose, onLoggedIn }) {
  const [qr, setQr] = React.useState(null)
  const [state, setState] = React.useState('loading')
  const [message, setMessage] = React.useState('')
  const keyRef = React.useRef('')
  const aliveRef = React.useRef(true)
  const timerRef = React.useRef(0)

  const start = React.useCallback(async () => {
    clearTimeout(timerRef.current)
    setState('loading')
    setMessage('')
    setQr(null)
    try {
      const res = await rpc('auth:qrStart')
      if (!aliveRef.current) return
      const key = res && (res.qrcodeKey || res.key || res.qrKey)
      if (!key) throw new Error('宿主未返回二维码标识，请确认插件宿主已更新')
      keyRef.current = key
      setQr({ key, image: toQrImage(res), url: res.qrUrl || res.url || '' })
      setState('waiting')
    } catch (e) {
      if (!aliveRef.current) return
      setState('error')
      setMessage(errText(e))
    }
  }, [])

  React.useEffect(() => {
    aliveRef.current = true
    start()
    return () => { aliveRef.current = false; clearTimeout(timerRef.current) }
  }, [start])

  React.useEffect(() => {
    if (state !== 'waiting' && state !== 'scanned') return undefined
    let stopped = false
    const tick = async () => {
      try {
        const res = await rpc('auth:qrPoll', { qrcodeKey: keyRef.current, key: keyRef.current })
        if (stopped || !aliveRef.current) return
        const code = res && res.code != null ? Number(res.code) : null
        const st = String((res && (res.status || res.state)) || '')
        const ok = !!(res && (res.loggedIn === true || (res.loggedIn !== false && (code === 0 || st === 'success' || st === 'confirmed' || st === 'done'))))
        if (ok) {
          setState('success')
          setMessage('登录成功')
          notify('哔哩哔哩登录成功')
          onLoggedIn && onLoggedIn()
          return
        }
        if (code === 86038 || st === 'expired' || st === 'timeout') {
          setState('expired')
          setMessage('二维码已过期，请重新获取')
          return
        }
        if (code === 86090 || st === 'scanned') setState('scanned')
        else if (code === 86101 || st === 'waiting' || st === 'new' || code == null) setState('waiting')
        else {
          setState('error')
          setMessage((res && (res.message || res.msg)) || `扫码登录失败（状态 ${code != null ? code : st}）`)
          return
        }
      } catch (e) {
        if (stopped || !aliveRef.current) return
        setMessage(errText(e))
      }
      if (!stopped && aliveRef.current) timerRef.current = setTimeout(tick, 2000)
    }
    timerRef.current = setTimeout(tick, 1500)
    return () => { stopped = true; clearTimeout(timerRef.current) }
  }, [state, notify, onLoggedIn])

  const stateText = state === 'loading' ? '正在获取二维码…'
    : state === 'waiting' ? '请使用哔哩哔哩 App 扫描二维码登录'
      : state === 'scanned' ? '已扫码，请在手机上确认登录'
        : state === 'expired' ? '二维码已过期'
          : state === 'success' ? '登录成功'
            : '获取二维码失败'

  return h(Modal, { title: '哔哩哔哩扫码登录', onClose, width: 420, footer: h(React.Fragment, null, h(Btn, { onClick: onClose }, '关闭')) },
    h('div', { className: 'dc-col', style: { alignItems: 'center', gap: 10 } },
      state === 'loading'
        ? h('div', { className: 'dc-empty' }, h(Spinner, { label: '正在获取登录二维码…' }))
        : qr && qr.image
          ? h('div', { style: { background: '#fff', padding: 10, borderRadius: 10, width: 210, height: 210, display: 'flex', alignItems: 'center', justifyContent: 'center' } },
            h('img', { src: qr.image, alt: '哔哩哔哩登录二维码', style: { width: 190, height: 190, display: qr.image.startsWith('data:') ? 'block' : 'none' } }),
            !qr.image.startsWith('data:') ? h('a', { href: qr.image, target: '_blank', rel: 'noreferrer' }, '打开二维码图片') : null)
          : h('div', { className: 'dc-empty' }, '未能获取二维码图片'),
      h('div', { style: { fontWeight: 500 } }, stateText),
      message ? h('div', { className: 'dc-hint', style: { textAlign: 'center' } }, message) : null,
      state === 'expired' || state === 'error'
        ? h(Btn, { variant: 'primary', size: 'sm', onClick: start }, '重新获取二维码')
        : null,
      state === 'waiting' || state === 'scanned'
        ? h(Btn, { size: 'sm', variant: 'ghost', onClick: start }, '换一张二维码')
        : null,
      h('div', { className: 'dc-hint', style: { textAlign: 'center' } }, '登录态会保存在本机数据目录，退出 DSH 后仍可复用；如登录失效，重新扫码即可。')))
}

function CookieDialog({ notify, onClose, onLoggedIn }) {
  const [text, setText] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const submit = async () => {
    if (!text.trim()) { notify('请先粘贴 Cookie 内容', 'error'); return }
    setBusy(true)
    try {
      const res = await rpc('auth:importCookies', { cookie: text.trim() })
      if (res && res.loggedIn === false) notify('Cookie 已导入，但未能确认登录状态，请检查内容是否有效')
      else notify('Cookie 已导入')
      await new Promise((r) => setTimeout(r, 300))
      onLoggedIn && onLoggedIn()
      onClose()
    } catch (e) { notify(errText(e), 'error') } finally { setBusy(false) }
  }
  return h(Modal, {
    title: '导入浏览器 Cookie', onClose, width: 560,
    footer: h(React.Fragment, null,
      h(Btn, { onClick: onClose, disabled: busy }, '取消'),
      h(Btn, { variant: 'primary', onClick: submit, disabled: busy }, busy ? h(Spinner, { label: '导入中' }) : '导入')),
  },
  h('div', { className: 'dc-col', style: { gap: 8 } },
    h('div', { className: 'dc-hint' },
      '在已登录哔哩哔哩的浏览器中打开 bilibili.com，从开发者工具 Network 面板复制任意请求的 Cookie 请求头，或粘贴 Netscape 格式的 Cookie 文本。Cookie 仅保存在本机数据目录，用于获取登录后才能访问的视频信息。'),
    h('textarea', {
      className: 'dc-input dc-textarea', rows: 7, value: text, onChange: (e) => setText(e.target.value),
      placeholder: 'SESSDATA=...; bili_jct=...; DedeUserID=...', spellCheck: false, 'aria-label': 'Cookie 内容',
      style: { width: '100%', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: 12 },
    })))
}

function UgAccountCard({ notify, onChanged }) {
  const [loaded, setLoaded] = React.useState(false)
  const [config, setConfig] = React.useState(null)
  const [status, setStatus] = React.useState(null)
  const [username, setUsername] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [local, setLocal] = React.useState('')
  const [remote, setRemote] = React.useState('')
  const [endpoint, setEndpoint] = React.useState('local')
  const [busy, setBusy] = React.useState('')
  const [err, setErr] = React.useState('')

  const load = React.useCallback(async () => {
    try {
      const res = await rpc('ugreen:config')
      const cfg = (res && res.config) || {}
      setConfig(cfg)
      setStatus((res && res.status) || null)
      setUsername(cfg.username || '')
      setLocal(cfg.local || '')
      setRemote(cfg.remote || '')
      const ep = cfg.endpoint === 'remote' ? 'remote' : 'local'
      const epAddr = (ep === 'remote' ? (cfg.remote || '') : (cfg.local || '')).trim()
      const otherAddr = (ep === 'remote' ? (cfg.local || '') : (cfg.remote || '')).trim()
      // 所选线路没填地址但另一条线路有地址时，先显示有地址的那条线路
      setEndpoint(epAddr || !otherAddr ? ep : (ep === 'remote' ? 'local' : 'remote'))
    } catch (e) { setErr(errText(e)) } finally { setLoaded(true) }
  }, [])

  React.useEffect(() => { load() }, [load])

  const doSave = async () => {
    if (busy) return
    if (!username.trim()) { notify('请填写绿联云账号', 'error'); return }
    const addr = endpoint === 'remote' ? remote.trim() : local.trim()
    if (!addr) { notify(endpoint === 'remote' ? '请填写绿联云远程地址' : '请填写绿联云局域网地址', 'error'); return }
    setBusy('save')
    setErr('')
    try {
      const res = await rpc('ugreen:save', { username: username.trim(), password, local: local.trim(), remote: remote.trim(), endpoint })
      const cfg = (res && res.config) || {}
      setConfig(cfg)
      setStatus((res && res.status) || null)
      setPassword('')
      if (res && res.status && res.status.ok) notify('绿联云已保存并登录成功')
      else notify((res && res.status && res.status.error) || '绿联云已保存，但登录未成功', 'error')
      onChanged && onChanged()
    } catch (e) { setErr(errText(e)); notify(errText(e), 'error') } finally { setBusy('') }
  }

  const doTest = async () => {
    if (busy) return
    setBusy('test')
    setErr('')
    try {
      const res = await rpc('ugreen:test')
      setStatus(res || null)
      if (res && res.ok) notify(`绿联云连接正常（${res.username || username}）`)
      else notify((res && res.error) || '绿联云连接失败', 'error')
    } catch (e) { setErr(errText(e)); notify(errText(e), 'error') } finally { setBusy('') }
  }

  const doLogout = async () => {
    if (busy) return
    setBusy('logout')
    setErr('')
    try {
      await rpc('ugreen:logout')
      setStatus({ ok: false, error: '已退出登录（已清除会话，下次同步会自动重新登录）', username: username, endpoint })
      notify('已退出绿联云登录')
      onChanged && onChanged()
    } catch (e) { setErr(errText(e)); notify(errText(e), 'error') } finally { setBusy('') }
  }

  if (!loaded) {
    return h('div', { className: 'dc-card dc-col', style: { gap: 8 } },
      h('div', { className: 'dc-h3' }, '绿联云（UGREEN）'),
      h(Spinner, { label: '正在读取绿联云账号…' }))
  }

  const hasPassword = !!(config && config.hasPassword)
  const connected = !!(status && status.ok)
  return h('div', { className: 'dc-card dc-col', style: { gap: 10 } },
    h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap' } },
      h('div', { className: 'dc-h3' }, '绿联云（UGREEN）'),
      h(Tag, { tone: connected ? 'ok' : null }, connected ? '已连接' : '未连接'),
      connected ? h('span', { className: 'dc-hint' }, `账号 ${status.username || username} · ${status.endpoint === 'remote' ? '远程访问' : '局域网访问'}`) : null),
    h('div', { className: 'dc-hint' }, '绿联云账号用于订阅自动同步、手动同步以及上传媒体文件到 NAS。密码仅保存在本机数据目录（尽量加密存储），不会回显。'),
    h(Field, { label: '账号' },
      h('input', { className: 'dc-input', value: username, onChange: (e) => setUsername(e.target.value), placeholder: '绿联云注册账号（手机号 / 邮箱）', spellCheck: false })),
    h(Field, { label: '密码', hint: hasPassword ? '已保存密码；留空保持不变，填写则更新。' : '账号对应的登录密码。' },
      h('input', { className: 'dc-input', type: 'password', value: password, onChange: (e) => setPassword(e.target.value), placeholder: hasPassword ? '••••••••（已保存，留空不改）' : '请输入密码', autoComplete: 'off', spellCheck: false })),
    h(Field, { label: '连接线路', hint: '先选择连接 NAS 使用的线路，再填写对应线路的地址。' },
      h('select', { className: 'dc-input dc-select', value: endpoint, onChange: (e) => setEndpoint(e.target.value) },
        h('option', { value: 'local' }, '局域网'),
        h('option', { value: 'remote' }, '远程'))),
    endpoint === 'remote'
      ? h('div', { className: 'dc-row', style: { gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' } },
        h('div', { className: 'dc-grow', style: { minWidth: 220 } }, h(Field, { label: '远程地址', hint: '外网访问时使用，例如 https://xxx.ugdocker.com' },
          h('input', { className: 'dc-input', value: remote, onChange: (e) => setRemote(e.target.value), placeholder: 'https://xxx.ugdocker.com', spellCheck: false }))))
      : h('div', { className: 'dc-row', style: { gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' } },
        h('div', { className: 'dc-grow', style: { minWidth: 220 } }, h(Field, { label: '局域网地址', hint: '例如 http://192.168.1.10:5000' },
          h('input', { className: 'dc-input', value: local, onChange: (e) => setLocal(e.target.value), placeholder: 'http://192.168.1.10:5000', spellCheck: false })))),
    h('div', { className: 'dc-row', style: { gap: 8, flexWrap: 'wrap' } },
      h(Btn, { variant: 'primary', onClick: doSave, disabled: !!busy }, busy === 'save' ? h(Spinner, { label: '保存中' }) : '保存并登录'),
      connected ? h(Btn, { onClick: doTest, disabled: !!busy }, busy === 'test' ? h(Spinner, { label: '测试中' }) : '测试连接') : null,
      connected ? h(Btn, { variant: 'danger', onClick: doLogout, disabled: !!busy }, busy === 'logout' ? h(Spinner, { label: '退出中' }) : '退出登录') : null),
    err ? h(Notice, { tone: 'error' }, err) : null,
    status && !status.ok && status.error ? h(Notice, { tone: 'warn' }, status.error) : null)
}

export function SettingsPage({ settings, version, auth, notify, onSettingsChanged, onRefreshAuth, onRefreshSubs, tab: tabProp, onTabChange, engineProg, autoUpdateKey, onRefreshVersion, onAutoConsumed }) {
  const [localTab, setLocalTab] = React.useState('sub')
  const tab = tabProp || localTab
  const setTab = (t) => { setLocalTab(t); if (onTabChange) onTabChange(t) }
  const [draft, setDraft] = React.useState(null)
  const [saving, setSaving] = React.useState(false)
  const [testing, setTesting] = React.useState(false)
  const [testRes, setTestRes] = React.useState(null)
  const [checking, setChecking] = React.useState(false)
  const [updRes, setUpdRes] = React.useState(null)
  const [updErr, setUpdErr] = React.useState('')
  const [engineBusy, setEngineBusy] = React.useState(false)
  const [engineRes, setEngineRes] = React.useState(null)
  const engineBusyRef = React.useRef(false)
  const lastAutoRef = React.useRef(0)
  const [qrOpen, setQrOpen] = React.useState(false)
  const [cookieOpen, setCookieOpen] = React.useState(false)
  const [loggingOut, setLoggingOut] = React.useState(false)

  React.useEffect(() => {
    if (settings) setDraft({ ...settings })
  }, [settings])

  const put = (patch) => setDraft((d) => ({ ...(d || {}), ...patch }))

  const save = async (patch) => {
    setSaving(true)
    try {
      const res = await rpc('settings:set', patch)
      let next = null
      if (res && typeof res === 'object') next = res.settings || res
      if (!next || !Object.keys(next).length) next = { ...(draft || {}), ...patch }
      onSettingsChanged && onSettingsChanged(next)
      notify('设置已保存')
    } catch (e) { notify(errText(e), 'error') } finally { setSaving(false) }
  }

  const saveSub = () => {
    if (!draft) return
    const iv = Number(draft.subCheckInterval)
    if (!Number.isInteger(iv) || iv < 5 || iv > 1440) { notify('自动检测间隔需为 5–1440 之间的整数（分钟）', 'error'); return }
    save({
      downloadDir: String(draft.downloadDir || '').trim(),
      subAutoCheck: !!draft.subAutoCheck,
      subCheckInterval: iv,
    })
  }

  const saveNet = () => {
    if (!draft) return
    const con = Number(draft.concurrency)
    if (!Number.isInteger(con) || con < 1 || con > 10) { notify('最大并行数需为 1–10 之间的整数', 'error'); return }
    const sp = Number(draft.maxSpeed)
    if (!Number.isFinite(sp) || sp < 0) { notify('限速需为不小于 0 的数值（KB/s）', 'error'); return }
    if (draft.proxyMode === 'custom' && !String(draft.proxyUrl || '').trim()) { notify('自定义代理模式下需要填写代理地址', 'error'); return }
    save({
      proxyMode: draft.proxyMode || 'system',
      proxyUrl: String(draft.proxyUrl || '').trim(),
      concurrency: con,
      maxSpeed: Math.floor(sp),
    })
  }

  const testProxy = async () => {
    setTesting(true)
    setTestRes(null)
    try {
      const res = await rpc('proxy:test')
      setTestRes(res || {})
    } catch (e) {
      setTestRes({ error: errText(e) })
    } finally { setTesting(false) }
  }

  const checkUpdate = async () => {
    setChecking(true)
    setUpdRes(null)
    setUpdErr('')
    try {
      const res = await rpc('update:check')
      setUpdRes(res || {})
    } catch (e) { setUpdErr(errText(e)) } finally { setChecking(false) }
  }

  const updateEngine = async () => {
    if (engineBusyRef.current) return
    engineBusyRef.current = true
    setEngineBusy(true)
    setEngineRes(null)
    try {
      const res = await rpc('engine:update')
      setEngineRes(res || {})
      const failed = res && res.ok === false
      notify(failed ? (res.error || res.message || '下载引擎更新失败') : (res && res.message ? res.message : '下载引擎已更新'), failed ? 'error' : 'info')
    } catch (e) {
      setEngineRes({ ok: false, error: errText(e) })
      notify(errText(e), 'error')
    } finally {
      engineBusyRef.current = false
      setEngineBusy(false)
      onRefreshVersion && onRefreshVersion()
    }
  }

  // 「一键下载并前往设置」：App 递增 autoUpdateKey 后在此自动开始更新，消费后归零避免重新挂载时重复触发
  React.useEffect(() => {
    const key = Number(autoUpdateKey) || 0
    if (key > lastAutoRef.current) {
      lastAutoRef.current = key
      updateEngine()
      onAutoConsumed && onAutoConsumed()
    }
  }, [autoUpdateKey])

  const logout = async () => {
    setLoggingOut(true)
    try {
      await rpc('auth:logout')
      notify('已退出哔哩哔哩登录')
      onRefreshAuth && onRefreshAuth()
      onRefreshSubs && onRefreshSubs()
    } catch (e) { notify(errText(e), 'error') } finally { setLoggingOut(false) }
  }

  if (!draft) {
    return h('div', { className: 'dc-page' }, h('div', { className: 'dc-empty' }, h(Spinner, { label: '正在加载设置…' })))
  }

  const loggedIn = !!(auth && auth.loggedIn)
  const proxyMode = draft.proxyMode || 'system'
  const curVer = version && version.version ? version.version : ''
  const updText = (() => {
    if (!updRes) return ''
    if (updRes.notes == null) return ''
    if (typeof updRes.notes === 'string') return updRes.notes
    if (typeof updRes.notes === 'object') return updRes.notes.zh || updRes.notes.body || updRes.notes.en || ''
    return String(updRes.notes)
  })()

  return h('div', { className: 'dc-col', style: { gap: 12 } },
    h('div', { className: 'dc-h2' }, '设置'),
    h(SegTabs, {
      value: tab, onChange: setTab,
      options: [
        { value: 'sub', label: '订阅下载' },
        { value: 'account', label: '账号管理' },
        { value: 'net', label: '网络' },
        { value: 'about', label: '更新' },
      ],
    }),

    tab === 'sub' && h('div', { className: 'dc-card dc-col', style: { gap: 10 } },
      h('div', { className: 'dc-h3' }, '订阅下载'),
      h(Field, { label: '下载目录', hint: '留空使用默认目录（插件数据目录下的 downloads）。填写绝对路径即可自定义；目录必须可写，否则宿主会报错提示。' },
        h('input', { className: 'dc-input', value: draft.downloadDir || '', placeholder: '例如 D:\\Downloads\\捕梦网', onChange: (e) => put({ downloadDir: e.target.value }), spellCheck: false })),
      h('div', { className: 'dc-col', style: { gap: 4 } },
        h('label', { className: 'dc-check' },
          h('input', { type: 'checkbox', checked: !!draft.subAutoCheck, onChange: (e) => put({ subAutoCheck: e.target.checked }) }),
          h('span', null, '开启后台自动检测订阅更新')),
        h('span', { className: 'dc-hint' }, '默认关闭。开启后会在启动后的一个检测间隔后开始逐个订阅串行检测；首次检测只建立基线，不会自动下载也不会提示；之后对新视频自动下载仅对在「订阅设置」中开启了「发现新视频自动下载」的订阅生效。')),
      h(Field, { label: '自动检测间隔（分钟）', hint: '范围 5–1440，默认 60。修改后需保存，后台定时器会立即按新间隔生效。' },
        h('input', { className: 'dc-input', type: 'number', min: 5, max: 1440, step: 1, value: draft.subCheckInterval ?? 60, onChange: (e) => put({ subCheckInterval: e.target.value === '' ? '' : Number(e.target.value) }) })),
      h('div', { className: 'dc-row' },
        h(Btn, { variant: 'primary', onClick: saveSub, disabled: saving }, saving ? h(Spinner, null) : '保存'),
        h('span', { className: 'dc-hint' }, '保存后立即生效。'))),

    tab === 'account' && h('div', { className: 'dc-col', style: { gap: 12 } },
      h('div', { className: 'dc-card dc-col', style: { gap: 10 } },
        h('div', { className: 'dc-h3' }, '哔哩哔哩账号'),
        h('div', { className: 'dc-row', style: { gap: 10 } },
          loggedIn && auth && auth.face ? h(Thumb, { src: auth.face, w: 56, hgt: 56, radius: 28 }) : null,
          h('div', { className: 'dc-col dc-grow', style: { gap: 3 } },
            h('div', { className: 'dc-row', style: { gap: 8 } },
              h(Tag, { tone: loggedIn ? 'ok' : null }, loggedIn ? '已登录' : '未登录'),
              loggedIn ? h('span', { className: 'dc-h2' }, (auth && (auth.uname || auth.name)) || '哔哩哔哩用户') : null,
              loggedIn && auth && auth.mid ? h('span', { className: 'dc-hint' }, `UID ${auth.mid}`) : null),
            h('div', { className: 'dc-hint' }, loggedIn
              ? '登录态已保存在本机数据目录；可用于获取 B 站订阅、UP 主列表、视频解析与打标。'
              : '未登录时仍可解析与下载公开视频，但登录后才能获取充电专属视频、订阅列表与个人化信息。'))),
        loggedIn
          ? h('div', { className: 'dc-row' },
            h(Btn, { onClick: () => setQrOpen(true) }, '重新扫码登录'),
            h(Btn, { variant: 'danger', onClick: logout, disabled: loggingOut }, loggingOut ? h(Spinner, null) : '退出登录'))
          : h('div', { className: 'dc-row' },
            h(Btn, { variant: 'primary', onClick: () => setQrOpen(true) }, '扫码登录'),
            h(Btn, { onClick: () => setCookieOpen(true) }, '导入浏览器 Cookie')),
        h('div', { className: 'dc-hint' }, '浏览器 Cookie 导入适合无法扫码时使用；Cookie 只保存在本机，不会上传或同步。')),
      h(UgAccountCard, { notify, onChanged: () => { onRefreshSubs && onRefreshSubs() } })),

    tab === 'net' && h('div', { className: 'dc-card dc-col', style: { gap: 10 } },
      h('div', { className: 'dc-h3' }, '网络'),
      h(Field, { label: '代理模式', hint: 'B 站相关请求固定直连，不受此代理设置影响；其他站点（YouTube / Hanime 等）按此设置走代理。' },
        h('select', { className: 'dc-input dc-select', value: proxyMode, onChange: (e) => put({ proxyMode: e.target.value }) },
          h('option', { value: 'system' }, '跟随系统代理'),
          h('option', { value: 'direct' }, '直连（不使用代理）'),
          h('option', { value: 'custom' }, '自定义代理'))),
      proxyMode === 'custom'
        ? h(Field, { label: '代理地址', hint: '例如 http://127.0.0.1:7890 或 socks5://127.0.0.1:1080' },
          h('input', { className: 'dc-input', value: draft.proxyUrl || '', placeholder: 'http://127.0.0.1:7890', onChange: (e) => put({ proxyUrl: e.target.value }), spellCheck: false }))
        : null,
      h(Field, { label: '最大并行下载数', hint: '范围 1–10，默认 2。超过并行数的下载任务会排队等待。' },
        h('input', { className: 'dc-input', type: 'number', min: 1, max: 10, step: 1, value: draft.concurrency ?? 2, onChange: (e) => put({ concurrency: e.target.value === '' ? '' : Number(e.target.value) }) })),
      h(Field, { label: '限速（KB/s）', hint: '0 或留空表示不限速；填写正数表示每个下载任务的最大速度。' },
        h('input', { className: 'dc-input', type: 'number', min: 0, step: 1, value: draft.maxSpeed ?? 0, onChange: (e) => put({ maxSpeed: e.target.value === '' ? 0 : Number(e.target.value) }) })),
      h('div', { className: 'dc-row' },
        h(Btn, { variant: 'primary', onClick: saveNet, disabled: saving }, saving ? h(Spinner, null) : '保存'),
        h(Btn, { onClick: testProxy, disabled: testing }, testing ? h(Spinner, { label: '测试中' }) : '测试连接'),
        h('span', { className: 'dc-hint' }, '测试会分别请求 B 站与 YouTube，并显示实际使用的代理。')),
      testRes
        ? h('div', { className: 'dc-card dc-col', style: { gap: 6, background: 'var(--dc-fill)' } },
          testRes.error ? h(Notice, { tone: 'error' }, testRes.error) : null,
          testRes.proxy != null ? h('div', { className: 'dc-hint' }, `实际代理：${testRes.proxy || '（无，直连）'}`) : null,
          testRes.bilibili ? h('div', { className: 'dc-row', style: { gap: 8 } },
            h(Tag, { tone: testRes.bilibili.ok ? 'ok' : 'danger' }, '哔哩哔哩'),
            h('span', { className: 'dc-hint' }, testRes.bilibili.ok ? `连通 · ${testRes.bilibili.ms != null ? `${testRes.bilibili.ms} ms` : '耗时未知'}` : `不可达 · ${testRes.bilibili.error || '请求失败'}`)) : null,
          testRes.youtube ? h('div', { className: 'dc-row', style: { gap: 8 } },
            h(Tag, { tone: testRes.youtube.ok ? 'ok' : 'danger' }, 'YouTube'),
            h('span', { className: 'dc-hint' }, testRes.youtube.ok ? `连通 · ${testRes.youtube.ms != null ? `${testRes.youtube.ms} ms` : '耗时未知'}` : `不可达 · ${testRes.youtube.error || '请求失败'}`)) : null,
          !testRes.bilibili && !testRes.youtube && !testRes.error ? h('div', { className: 'dc-hint' }, '测试已完成。') : null)
        : null),

    tab === 'about' && h('div', { className: 'dc-col', style: { gap: 12 } },
      h('div', { className: 'dc-card dc-col', style: { gap: 8 } },
        h('div', { className: 'dc-h3' }, '更新'),
        h('div', { className: 'dc-row', style: { gap: 8 } },
          h('span', { className: 'dc-hint' }, '当前插件版本'),
          h('span', { style: { fontWeight: 600 } }, `v${curVer || '—'}`),
          h('span', { className: 'dc-grow' }),
          h(Btn, { size: 'sm', onClick: checkUpdate, disabled: checking }, checking ? h(Spinner, { label: '检查中' }) : '检查更新')),
        h('div', { className: 'dc-hint' }, '插件本身通过 DSH 插件管理器 / 安装源升级（GitHub 仓库：charlotte-lxy/dsh-dreamcatcher）。这里的「检查更新」查询最新发布版本；下载、流媒体解析依赖插件自带的下载引擎，可在下方单独更新。'),
        updErr ? h(Notice, { tone: 'error' }, updErr) : null,
        updRes
          ? (updRes.error
            ? h(Notice, { tone: 'error' }, updRes.error)
            : (updRes.hasUpdate || (updRes.latest && curVer && updRes.latest !== curVer && updRes.latest !== `v${curVer}`))
              ? h('div', { className: 'dc-col', style: { gap: 6 } },
                h(Notice, { tone: 'warn' }, `发现新版本：v${String(updRes.latest || '').replace(/^v/, '')}（当前 v${updRes.current || curVer}）。请通过 DSH 插件管理器更新插件，或从 GitHub Releases 重新安装。`),
                updText ? h('div', { className: 'dc-hint', style: { whiteSpace: 'pre-wrap', maxHeight: 160, overflow: 'auto' } }, updText) : null,
                updRes.url ? h('a', { href: updRes.url, target: '_blank', rel: 'noreferrer', style: { color: 'var(--dc-brand)', fontSize: 12.5 } }, '打开发布页面') : null)
              : h('div', { className: 'dc-hint' }, `已是最新版本（v${updRes.current || curVer || '—'}）${updRes.latest ? `，最新发布 v${String(updRes.latest).replace(/^v/, '')}` : ''}。`))
          : null),
      h('div', { className: 'dc-card dc-col', style: { gap: 8 } },
        h('div', { className: 'dc-h3' }, '下载引擎（yt-dlp / ffmpeg）'),
        h('div', { className: 'dc-hint' }, '流媒体解析与下载依赖插件数据目录下的 yt-dlp 与 ffmpeg。点击「更新下载引擎」会从 GitHub 检查并更新 yt-dlp（以及替换缺失的 ffmpeg）；首次使用若引擎不存在也会自动补齐，需联网下载。'),
        h('div', { className: 'dc-row' },
          h(Btn, { onClick: updateEngine, disabled: engineBusy }, engineBusy ? h(Spinner, { label: '更新中，可能需要几分钟' }) : '更新下载引擎')),
        engineBusy && engineProg ? engineProgressView(engineProg) : null,
        engineRes
          ? (engineRes.ok === false
            ? h(Notice, { tone: 'error' }, `下载引擎更新失败：${engineRes.error || engineRes.message || '未知错误'}`)
            : h(Notice, { tone: 'ok' }, `${engineRes.message || '下载引擎已是最新或更新完成'}${engineRes.version ? `（yt-dlp ${engineRes.version}）` : ''}${engineRes.ffmpeg === false ? '；ffmpeg 不可用' : ''}`))
          : null)),

    qrOpen ? h(QRDialog, { notify, onClose: () => setQrOpen(false), onLoggedIn: () => { onRefreshAuth && onRefreshAuth() } }) : null,
    cookieOpen ? h(CookieDialog, { notify, onClose: () => setCookieOpen(false), onLoggedIn: () => { onRefreshAuth && onRefreshAuth() } }) : null,
  )
}
