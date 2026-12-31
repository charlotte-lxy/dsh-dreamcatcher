// yt-dlp 子进程封装与引擎更新
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { enginePaths, engineStatus, writeJsonAtomic } from './store.js'
import { resolveProxyFor, siteFetch } from './proxyFetch.js'
import { extractZipToFile } from './zip.js'

export const ENGINE_MISSING_MESSAGE = '下载引擎未就绪，请在「设置 → 更新」点击更新引擎'

const YTDLP_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe'
const FFMPEG_ZIP_URL = 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip'

export function assertYtDlp(paths) {
  const { ytdlpPath } = enginePaths(paths)
  if (!ytdlpPath || !fs.existsSync(ytdlpPath)) throw new Error(ENGINE_MISSING_MESSAGE)
  return ytdlpPath
}

export async function ytdlpProxyFor(url, settings) {
  return (await resolveProxyFor(url, settings)) || ''
}

/**
 * 运行 yt-dlp 并收集输出。opts: { onSpawn?, timeoutMs?, signal?, onStdout?, onStderr? }
 */
export function runYtDlp(paths, args, opts = {}) {
  const exe = assertYtDlp(paths)
  return new Promise((resolve, reject) => {
    let child
    try {
      child = spawn(exe, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (err) {
      reject(new Error(`无法启动下载引擎：${err && err.message ? err.message : err}`))
      return
    }
    if (opts.onSpawn) { try { opts.onSpawn(child) } catch { /* ignore */ } }
    let stdout = ''
    let stderr = ''
    let settled = false
    let timer = null
    const cleanup = () => { if (timer) { clearTimeout(timer); timer = null } if (opts.signal) opts.signal.removeEventListener('abort', onAbort) }
    const onAbort = () => { if (child.pid) { try { spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }) } catch { /* ignore */ } } }
    const finish = (err, value) => { if (settled) return; settled = true; cleanup(); err ? reject(err) : resolve(value) }
    if (opts.timeoutMs) {
      timer = setTimeout(() => {
        if (child.pid) { try { spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }) } catch { /* ignore */ } }
        finish(new Error('下载引擎执行超时，请检查网络或代理设置'))
      }, opts.timeoutMs)
      if (timer.unref) timer.unref()
    }
    if (opts.signal) {
      if (opts.signal.aborted) onAbort()
      else opts.signal.addEventListener('abort', onAbort, { once: true })
    }
    child.stdout.on('data', (d) => { const s = d.toString('utf8'); stdout += s; if (opts.onStdout) { try { opts.onStdout(s) } catch { /* ignore */ } } })
    child.stderr.on('data', (d) => { const s = d.toString('utf8'); stderr += s; if (opts.onStderr) { try { opts.onStderr(s) } catch { /* ignore */ } } })
    child.on('error', (err) => finish(new Error(`无法启动下载引擎：${err && err.message ? err.message : err}`)))
    child.on('close', (code, signal) => finish(null, { code, signal, stdout, stderr }))
  })
}

export function explainYtDlpError(stderr, fallback) {
  const text = String(stderr || '')
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const errLine = lines.find((l) => /^ERROR:/i.test(l))
  const msg = (errLine || lines[lines.length - 1] || fallback || 'yt-dlp 执行失败').replace(/^ERROR:\s*/i, '')
  if (/Sign in to confirm|需要登录|login required|Sign in|cookies/i.test(msg) && /bilibili|B站/i.test(msg + ' ' + text + ' ' + fallback)) {
    return `该视频可能需要登录后观看：${msg}。请先在「账号」中扫码登录或导入 Cookie 后重试`
  }
  if (/upower|charging|充电/i.test(msg)) return `该视频可能为充电专属内容：${msg}`
  if (/Unsupported URL/i.test(msg)) return `不支持的链接：${msg}`
  return msg
}

export function parseYtDlpJson(stdout) {
  const text = String(stdout || '').trim()
  if (!text) throw new Error('下载引擎没有返回任何信息')
  try { return JSON.parse(text) } catch {
    // 有时 stdout 前面混入日志行，取最后一个 JSON 行
    const lines = text.split(/\r?\n/).filter((l) => l.trim().startsWith('{'))
    for (let i = lines.length - 1; i >= 0; i--) {
      try { return JSON.parse(lines[i]) } catch { /* continue */ }
    }
    throw new Error('无法解析下载引擎返回的信息')
  }
}

/**
 * yt-dlp -J 探测。返回原始 info 对象。
 */
export async function ytDlpInfo(url, opts = {}) {
  const { paths, settings = {}, signal, timeoutMs = 90000 } = opts
  const args = ['-J', '--no-warnings', '--skip-download', '--no-playlist', '--no-progress']
  const proxy = await ytdlpProxyFor(url, settings)
  if (proxy) args.push('--proxy', proxy)
  if (opts.cookieFile) args.push('--cookies', opts.cookieFile)
  args.push('--', url)
  const res = await runYtDlp(paths, args, { timeoutMs, signal })
  if (res.code !== 0) throw new Error(explainYtDlpError(res.stderr, '获取视频信息失败'))
  return parseYtDlpJson(res.stdout)
}

export function formatLabel(f) {
  const h = Number(f.height) || 0
  const ext = f.ext ? String(f.ext) : ''
  const codec = f.vcodec && f.vcodec !== 'none' ? String(f.vcodec).split('.')[0] : ''
  const parts = []
  if (h > 0) parts.push(`${h}p`)
  else if (f.format_note) parts.push(String(f.format_note))
  else parts.push('audio-only')
  if (ext) parts.push(ext)
  if (codec && codec !== 'none') parts.push(codec)
  if (f.filesize || f.filesize_approx) parts.push(formatBytes(f.filesize || f.filesize_approx))
  return parts.join(' · ')
}

function formatBytes(n) {
  const v = Number(n) || 0
  if (v <= 0) return ''
  if (v < 1024) return `${v} B`
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(0)} KB`
  if (v < 1024 * 1024 * 1024) return `${(v / 1024 / 1024).toFixed(1)} MB`
  return `${(v / 1024 / 1024 / 1024).toFixed(2)} GB`
}

/**
 * 把 yt-dlp -J 的 formats 转成客户端格式列表
 */
export function toClientFormats(info) {
  const formats = Array.isArray(info && info.formats) ? info.formats : []
  const out = []
  const seen = new Set()
  const push = (id, label, height, audio) => {
    if (!id || seen.has(id)) return
    seen.add(id)
    const item = { id, label }
    if (Number.isFinite(Number(height)) && Number(height) > 0) item.height = Number(height)
    if (audio) item.audio = true
    out.push(item)
  }
  for (const f of formats) {
    if (!f || !f.format_id) continue
    const v = f.vcodec && f.vcodec !== 'none'
    const a = f.acodec && f.acodec !== 'none'
    if (v) {
      push(String(f.format_id), formatLabel(f), f.height, false)
    }
  }
  const audioFormats = formats.filter((f) => f && f.format_id && (f.vcodec === 'none' || !f.vcodec) && f.acodec && f.acodec !== 'none')
  audioFormats.sort((a, b) => (Number(b.abr) || Number(b.tbr) || 0) - (Number(a.abr) || Number(a.tbr) || 0))
  for (const f of audioFormats.slice(0, 8)) {
    push(String(f.format_id), formatLabel(f), f.height, true)
  }
  // 若只有视频（无音频）格式也保留由 yt-dlp 合并；排序：高度降序
  out.sort((a, b) => (Number(b.height) || 0) - (Number(a.height) || 0))
  return out.map((f) => {
    const item = { id: f.id, label: f.label }
    if (f.height) item.height = f.height
    if (f.audio) item.audio = true
    return item
  })
}

export function formatFromInfo(info, opts = {}) {
  const maxH = Number(opts.maxHeight) || 0
  if (opts.audioOnly) return 'bestaudio/best'
  if (opts.format) return String(opts.format)
  if (maxH > 0) return `bv*[height<=${maxH}]+ba/b[height<=${maxH}]/bv*+ba/b`
  return 'bv*+ba/b'
}

// ---------------------------------------------------------------------------
// 引擎更新
// ---------------------------------------------------------------------------

async function downloadTo(url, file, opts = {}) {
  const settings = opts.settings || {}
  const part = `${file}.part`
  let res
  try {
    res = await siteFetch(url, { settings, timeoutMs: opts.timeoutMs || 600000, followRedirects: true })
  } catch (err) {
    throw new Error(`引擎下载失败：${err && err.message ? err.message : err}`)
  }
  if (!res.ok) throw new Error(`引擎下载失败：服务器返回 HTTP ${res.status}`)
  let buf
  try {
    const ab = await res.arrayBuffer()
    buf = Buffer.from(ab)
  } catch (err) {
    throw new Error(`引擎下载中断：${err && err.message ? err.message : err}`)
  }
  if (!buf.length) throw new Error('引擎下载失败：文件为空')
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(part, buf)
    try {
      fs.renameSync(part, file)
    } catch (err) {
      throw new Error(`无法替换引擎文件（可能正在被占用）：${err && err.message ? err.message : err}`)
    }
  } finally {
    try { if (fs.existsSync(part)) fs.unlinkSync(part) } catch { /* ignore */ }
  }
  return buf.length
}

async function updateYtDlp(paths, settings) {
  const { ytdlpPath } = enginePaths(paths)
  const bytes = await downloadTo(YTDLP_URL, ytdlpPath, { settings, timeoutMs: 300000 })
  return bytes
}

async function updateFfmpeg(paths, settings) {
  const { ffmpegPath } = enginePaths(paths)
  const dir = path.dirname(ffmpegPath)
  const zipPath = path.join(paths.tmp || dir, `ffmpeg-${Date.now()}.zip`)
  const part = `${zipPath}.part`
  try {
    let res
    try {
      res = await siteFetch(FFMPEG_ZIP_URL, { settings, timeoutMs: 900000 })
    } catch (err) {
      throw new Error(`ffmpeg 下载失败：${err && err.message ? err.message : err}`)
    }
    if (!res.ok) throw new Error(`ffmpeg 下载失败：服务器返回 HTTP ${res.status}`)
    let buf
    try { buf = Buffer.from(await res.arrayBuffer()) } catch (err) {
      throw new Error(`ffmpeg 下载中断：${err && err.message ? err.message : err}`)
    }
    if (!buf.length) throw new Error('ffmpeg 下载失败：文件为空')
    fs.writeFileSync(part, buf)
    const outPart = `${ffmpegPath}.part`
    try {
      try {
        const { data } = extractZipFileFromPath(part, (name) => /(^|\/)ffmpeg\.exe$/i.test(name))
        fs.writeFileSync(outPart, data)
      } catch (err) {
        throw new Error(`ffmpeg 解压失败：${err && err.message ? err.message : err}`)
      }
      try {
        fs.renameSync(outPart, ffmpegPath)
      } catch (err) {
        throw new Error(`无法替换 ffmpeg（可能正在被占用）：${err && err.message ? err.message : err}`)
      }
    } finally {
      try { if (fs.existsSync(outPart)) fs.unlinkSync(outPart) } catch { /* ignore */ }
    }
    return buf.length
  } finally {
    try { if (fs.existsSync(part)) fs.unlinkSync(part) } catch { /* ignore */ }
    try { if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath) } catch { /* ignore */ }
  }
}

import { extractZipFile } from './zip.js'
function extractZipFileFromPath(zipPath, matcher) {
  return extractZipFile(fs.readFileSync(zipPath), matcher)
}

export async function updateEngines(paths, settings, engine) {
  const target = engine || 'all'
  if (!['yt-dlp', 'ffmpeg', 'all'].includes(target)) throw new Error('不支持的引擎类型，仅支持 yt-dlp、ffmpeg 或 all')
  const msgs = []
  if (target === 'yt-dlp' || target === 'all') {
    await updateYtDlp(paths, settings)
    msgs.push('yt-dlp 已更新')
  }
  if (target === 'ffmpeg' || target === 'all') {
    await updateFfmpeg(paths, settings)
    msgs.push('ffmpeg 已更新')
  }
  const engines = engineStatus(enginePaths(paths))
  return { ok: true, engines, message: msgs.join('，') || '引擎已更新' }
}

export { enginePaths, engineStatus, writeJsonAtomic }
