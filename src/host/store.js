// 本地数据目录、原子写与设置存取
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const FALLBACK_VERSION = '0.1.0'
let cachedVersion = null

export function readAppVersion() {
  if (cachedVersion) return cachedVersion
  try {
    const file = new URL('../../package.json', import.meta.url)
    const pkg = JSON.parse(fs.readFileSync(file, 'utf8'))
    cachedVersion = (pkg && typeof pkg.version === 'string' && pkg.version) || FALLBACK_VERSION
  } catch {
    cachedVersion = FALLBACK_VERSION
  }
  return cachedVersion
}

export function getHome() {
  const env = process.env.DSH_DREAMCATCHER_HOME
  if (env && env.trim()) return path.resolve(env.trim())
  return path.join(os.homedir(), '.dsh', 'dreamcatcher')
}

export function ensureDirs() {
  const home = getHome()
  const paths = {
    home,
    data: path.join(home, 'data'),
    downloads: path.join(home, 'downloads'),
    bin: path.join(home, 'bin'),
    tmp: path.join(home, 'tmp'),
    logs: path.join(home, 'logs'),
  }
  for (const dir of Object.values(paths)) fs.mkdirSync(dir, { recursive: true })
  paths.settingsFile = path.join(paths.data, 'settings.json')
  paths.subscriptionsFile = path.join(paths.data, 'subscriptions.json')
  paths.tagsFile = path.join(paths.data, 'tags.json')
  paths.cookieFile = path.join(paths.data, 'cookies.txt')
  paths.historyFile = path.join(paths.data, 'history.json')
  paths.videoCacheFile = path.join(paths.data, 'sub-videos.json')
  return paths
}

function envPath(name) {
  const v = process.env[name]
  return v && v.trim() ? v.trim() : ''
}

export function enginePaths(paths) {
  return {
    ytdlpPath: envPath('DSH_DREAMCATCHER_YTDLP') || path.join(paths.bin, 'yt-dlp.exe'),
    ffmpegPath: envPath('DSH_DREAMCATCHER_FFMPEG') || path.join(paths.bin, 'ffmpeg.exe'),
  }
}

export function engineStatus(engines) {
  return {
    ytdlp: fs.existsSync(engines.ytdlpPath),
    ffmpeg: fs.existsSync(engines.ffmpegPath),
    ytdlpPath: engines.ytdlpPath,
    ffmpegPath: engines.ffmpegPath,
  }
}

export function writeTextAtomic(file, text) {
  const dir = path.dirname(file)
  fs.mkdirSync(dir, { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.tmp`
  try {
    fs.writeFileSync(tmp, text, 'utf8')
    fs.renameSync(tmp, file)
  } catch (err) {
    try { fs.rmSync(tmp, { force: true }) } catch { /* ignore */ }
    throw err
  }
}

export function writeJsonAtomic(file, value) {
  writeTextAtomic(file, JSON.stringify(value, null, 2))
}

export function readJson(file, fallback) {
  try {
    const text = fs.readFileSync(file, 'utf8')
    if (!text.trim()) return fallback
    return JSON.parse(text)
  } catch {
    return fallback
  }
}

export function loadArrayFile(file) {
  const v = readJson(file, [])
  return Array.isArray(v) ? v : []
}

export const DEFAULT_SETTINGS = Object.freeze({
  proxyMode: 'system',
  proxyUrl: '',
  downloadDir: '',
  concurrency: 2,
  maxSpeed: 0,
  subAutoCheck: false,
  subCheckInterval: 60,
})

function clampInt(value, min, max, label) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new Error(`${label}需为数字`)
  return Math.min(max, Math.max(min, Math.round(n)))
}

function validateProxyUrl(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  let u
  try {
    u = new URL(raw)
  } catch {
    throw new Error('代理地址格式无效，请填写形如 http://127.0.0.1:7890 的地址')
  }
  const proto = u.protocol.toLowerCase()
  if (!['http:', 'https:', 'socks4:', 'socks5:', 'socks5h:'].includes(proto)) {
    throw new Error('代理地址仅支持 http、https、socks4、socks5 协议')
  }
  if (!u.hostname) throw new Error('代理地址缺少主机名')
  return raw
}

export function normalizeSettings(raw) {
  const out = { ...DEFAULT_SETTINGS }
  if (!raw || typeof raw !== 'object') return out
  if (['system', 'direct', 'custom'].includes(raw.proxyMode)) out.proxyMode = raw.proxyMode
  if (typeof raw.proxyUrl === 'string') {
    try { out.proxyUrl = validateProxyUrl(raw.proxyUrl) } catch { out.proxyUrl = '' }
  }
  if (typeof raw.downloadDir === 'string') out.downloadDir = raw.downloadDir.trim()
  if (Number.isFinite(Number(raw.concurrency))) out.concurrency = Math.min(10, Math.max(1, Math.round(Number(raw.concurrency))))
  if (Number.isFinite(Number(raw.maxSpeed))) out.maxSpeed = Math.max(0, Math.round(Number(raw.maxSpeed)))
  if (typeof raw.subAutoCheck === 'boolean') out.subAutoCheck = raw.subAutoCheck
  if (Number.isFinite(Number(raw.subCheckInterval))) out.subCheckInterval = Math.min(1440, Math.max(5, Math.round(Number(raw.subCheckInterval))))
  return out
}

export function loadSettings(paths) {
  return normalizeSettings(readJson(paths.settingsFile, {}))
}

// 校验设置补丁；数值越界按契约 clamp，类型非法抛错
export function applySettingsPatch(current, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('设置参数无效')
  const next = { ...current }
  const has = (k) => Object.prototype.hasOwnProperty.call(patch, k)

  if (has('proxyMode')) {
    if (!['system', 'direct', 'custom'].includes(patch.proxyMode)) {
      throw new Error('代理模式无效，仅支持 system、direct、custom')
    }
    next.proxyMode = patch.proxyMode
  }
  if (has('proxyUrl')) {
    if (typeof patch.proxyUrl !== 'string') throw new Error('代理地址需为字符串')
    next.proxyUrl = validateProxyUrl(patch.proxyUrl)
  }
  if (has('downloadDir')) {
    if (typeof patch.downloadDir !== 'string') throw new Error('下载目录需为字符串')
    const dir = patch.downloadDir.trim()
    if (dir && !path.isAbsolute(dir)) throw new Error('下载目录必须是绝对路径')
    if (dir) {
      try {
        fs.mkdirSync(dir, { recursive: true })
      } catch (err) {
        throw new Error(`无法创建下载目录：${err && err.message ? err.message : err}`)
      }
    }
    next.downloadDir = dir
  }
  if (has('concurrency')) {
    next.concurrency = clampInt(patch.concurrency, 1, 10, '最大并行下载数')
  }
  if (has('maxSpeed')) {
    if (patch.maxSpeed === '' || patch.maxSpeed === null) next.maxSpeed = 0
    else next.maxSpeed = clampInt(patch.maxSpeed, 0, Number.MAX_SAFE_INTEGER, '下载限速')
  }
  if (has('subAutoCheck')) {
    if (typeof patch.subAutoCheck !== 'boolean') throw new Error('自动检测更新需为布尔值')
    next.subAutoCheck = patch.subAutoCheck
  }
  if (has('subCheckInterval')) {
    next.subCheckInterval = clampInt(patch.subCheckInterval, 5, 1440, '检测间隔')
  }
  return next
}

export function pickSettings(settings) {
  return {
    proxyMode: settings.proxyMode,
    proxyUrl: settings.proxyUrl,
    downloadDir: settings.downloadDir,
    concurrency: settings.concurrency,
    maxSpeed: settings.maxSpeed,
    subAutoCheck: settings.subAutoCheck,
    subCheckInterval: settings.subCheckInterval,
  }
}

export function isDirWritable(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true })
    const probe = path.join(dir, `.dsh-dc-${process.pid}-${Math.random().toString(36).slice(2, 8)}.tmp`)
    fs.writeFileSync(probe, 'ok')
    fs.rmSync(probe, { force: true })
    return true
  } catch {
    return false
  }
}

// 实际下载目录：自定义目录不可写时回退默认目录
export function effectiveDownloadDir(paths, settings) {
  const custom = settings && typeof settings.downloadDir === 'string' ? settings.downloadDir.trim() : ''
  if (custom && isDirWritable(custom)) return custom
  return paths.downloads
}
