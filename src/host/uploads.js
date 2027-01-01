// 上传任务：一个任务 = 一个订阅 + 绿联云目录 + 同步方式
// 比对基准直接取绿联云目录列表（同名同大小即视为已上传），不额外维护清单文件
import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { readJson, writeJsonAtomic, enginePaths } from './store.js'
import { scanMedia } from './files.js'
import { detectMedia } from './tags.js'
import * as ug from './ugreen.js'

const MAX_TASKS = 50
const NOT_CONFIGURED = '请先在设置中配置并登录绿联云'

function tasksFile(paths) {
  return path.join(paths.data, 'upload-tasks.json')
}

function normalizeTask(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const subKey = String(raw.subKey || '').trim()
  const dest = String(raw.dest || '').trim()
  if (!subKey || !dest) return null
  const autoUpload = raw.autoUpload !== undefined ? !!raw.autoUpload : raw.mode === 'auto'
  const lastRunAt = raw.lastRunAt !== undefined && raw.lastRunAt !== null && Number.isFinite(Number(raw.lastRunAt))
    ? Number(raw.lastRunAt)
    : null
  return {
    id: String(raw.id || ('up' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8))),
    subKey,
    subName: String(raw.subName || ''),
    dest,
    mode: autoUpload ? 'auto' : 'manual',
    autoUpload,
    deleteLocal: !!raw.deleteLocal,
    enabled: raw.enabled !== false,
    createdAt: Number(raw.createdAt) || Date.now(),
    lastRunAt,
    last: raw.last && typeof raw.last === 'object' && !Array.isArray(raw.last) ? { ...raw.last } : null,
  }
}

function readTasks(paths) {
  const raw = readJson(tasksFile(paths), [])
  if (!Array.isArray(raw)) return []
  const out = []
  for (const item of raw) {
    const t = normalizeTask(item)
    if (t) out.push(t)
  }
  return out
}

function saveAll(paths, list) {
  const out = []
  for (const item of Array.isArray(list) ? list : []) {
    const t = normalizeTask(item)
    if (t) out.push(t)
  }
  out.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
  writeJsonAtomic(tasksFile(paths), out.slice(0, MAX_TASKS))
}

// 任务列表：新→旧
export function listTasks(paths) {
  return readTasks(paths).sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
}

export function taskForSub(paths, subKey) {
  const key = String(subKey || '').trim()
  if (!key) return null
  return listTasks(paths).find((t) => t.subKey === key) || null
}

function updateTask(paths, id, patch) {
  const l = readTasks(paths)
  const i = l.findIndex((t) => t.id === id)
  if (i < 0) return null
  l[i] = normalizeTask({ ...l[i], ...patch })
  saveAll(paths, l)
  return l[i]
}

// 云同步设置挂在订阅上：一个订阅只保留一个任务，配置了就更新，没配置就新建
export function setCloud(paths, { subKey, subName, dest, autoUpload, deleteLocal } = {}) {
  const key = String(subKey || '').trim()
  if (!key) throw new Error('缺少订阅')
  const dir = String(dest || '').trim()
  if (!dir) throw new Error('缺少上传位置')
  const l = readTasks(paths)
  const i = l.findIndex((t) => t.subKey === key)
  const auto = !!autoUpload
  const rec = {
    subName: String(subName || (i >= 0 ? l[i].subName : '') || ''),
    dest: dir,
    mode: auto ? 'auto' : 'manual',
    autoUpload: auto,
    deleteLocal: !!deleteLocal,
    enabled: true,
  }
  if (i >= 0) l[i] = normalizeTask({ ...l[i], ...rec })
  else l.unshift(normalizeTask({ subKey: key, ...rec }))
  saveAll(paths, l.slice(0, MAX_TASKS))
  return taskForSub(paths, key)
}

export function clearCloud(paths, subKey) {
  const key = String(subKey || '').trim()
  const before = readTasks(paths)
  const kept = before.filter((t) => t.subKey !== key)
  if (kept.length === before.length) return 0
  saveAll(paths, kept)
  return before.length - kept.length
}

export function clearHistory(paths) {
  const l = readTasks(paths)
  let changed = 0
  for (const t of l) {
    if (!t.last) continue
    t.last = null
    changed += 1
  }
  if (changed) saveAll(paths, l)
  return changed
}

/* ---------------- 候选与时长探测 ---------------- */

// 与 tasks.js 内未导出的 probeDuration 等价：调用 ffmpeg 解析 Duration，失败返回 null
function probeDuration(ffmpegPath, file) {
  return new Promise((resolve) => {
    let done = false
    const finish = (v) => { if (!done) { done = true; resolve(v) } }
    try {
      const child = execFile(ffmpegPath, ['-hide_banner', '-i', file], { timeout: 20000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
        const text = String(stderr || '') + String(stdout || '')
        const m = text.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
        if (!m) return finish(null)
        finish(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]))
      })
      child.on('error', () => finish(null))
      const t = setTimeout(() => { try { child.kill() } catch { /* ignore */ } finish(null) }, 25000)
      if (t.unref) t.unref()
    } catch {
      finish(null)
    }
  })
}

// 供 clearUploadedLocal 使用：本地候选文件（扫描下载目录下的全部媒体，交由同名同大小比对决定去留）
function localMedia(downloadDir) {
  if (!downloadDir) return []
  let scan
  try { scan = scanMedia(downloadDir) } catch { return [] }
  return (scan.files || []).map((f) => ({ path: f.path, size: f.size, name: f.rawName || path.basename(f.path) }))
}

/**
 * 已下载到本地的候选文件。
 * opts: { downloadDir, sub（normalizeSubscription 对象）, videos（视频缓存数组）, paths? }
 * 兼容第三个参数传入 paths；opts 中可选 probeDuration(!) / ffmpegPath 供测试注入。
 */
export async function candidates(task, opts = {}, maybePaths = null) {
  const o = opts && typeof opts === 'object' ? opts : {}
  const paths = o.paths || maybePaths || null
  const downloadDir = o.downloadDir || ''
  const sub = o.sub
  const videos = o.videos
  if (!task || !sub || typeof sub !== 'object' || !sub.site) return []
  if (!Array.isArray(videos) || !videos.length) return []
  if (!downloadDir) return []

  const byId = new Map()
  for (const v of videos) {
    if (v && v.id !== undefined && v.id !== null) byId.set(String(v.id), v)
  }
  if (!byId.size) return []

  let scan
  try { scan = scanMedia(downloadDir) } catch { return [] }

  let ffmpegPath = ''
  let ffmpegExists = false
  const injectedProbe = typeof o.probeDuration === 'function' ? o.probeDuration : null
  if (injectedProbe) {
    ffmpegPath = String(o.ffmpegPath || 'ffmpeg')
    ffmpegExists = o.ffmpegExists === undefined ? true : !!o.ffmpegExists
  } else if (o.ffmpegPath) {
    ffmpegPath = String(o.ffmpegPath)
    try { ffmpegExists = fs.existsSync(ffmpegPath) } catch { ffmpegExists = false }
  } else if (paths) {
    try {
      const ep = enginePaths(paths)
      ffmpegPath = ep.ffmpegPath || ep.ffmpeg || ''
      if (ffmpegPath) ffmpegExists = fs.existsSync(ffmpegPath)
    } catch {
      ffmpegPath = ''
      ffmpegExists = false
    }
  }
  const probe = injectedProbe || probeDuration

  const out = []
  for (const f of scan.files || []) {
    const media = detectMedia(f.rawName)
    if (!media || media.site !== sub.site) continue
    const video = byId.get(String(media.id))
    if (!video) continue
    const expected = Number(video.duration) || 0
    if (expected > 0 && ffmpegExists && ffmpegPath) {
      let actual = null
      try { actual = await probe(ffmpegPath, f.path) } catch { actual = null }
      if (actual !== null && actual !== undefined && Number.isFinite(Number(actual)) && Number(actual) < 0.9 * expected) {
        // 实际时长明显短于预期，视为试看片段，不列候选
        continue
      }
    }
    out.push({ path: f.path, size: f.size, name: f.rawName || path.basename(f.path) })
  }
  return out
}

/* ---------------- 执行 ---------------- */

const running = new Map()

async function doRun(paths, task, opts = {}) {
  const { downloadDir, sub, videos, only, onProgress } = opts || {}
  const result = { uploaded: 0, skipped: 0, failed: 0, bytes: 0, files: [], error: '', at: Date.now() }
  const emit = (ev) => {
    if (typeof onProgress !== 'function') return
    try { onProgress(ev) } catch { /* 进度回调异常不影响上传 */ }
  }
  try {
    if (!ug.configured(paths)) throw new Error(NOT_CONFIGURED)
    await ug.ensureDir(paths, task.dest)
    const remote = await ug.listDir(paths, task.dest)
    const have = new Set(((remote && remote.files) || []).map((f) => f.name + '\u0000' + f.size))

    let items = await candidates(task, {
      downloadDir,
      sub,
      videos,
      paths,
      probeDuration: opts.probeDuration,
      ffmpegPath: opts.ffmpegPath,
      ffmpegExists: opts.ffmpegExists,
    })
    if (only) {
      const target = path.resolve(String(only))
      items = items.filter((i) => path.resolve(i.path) === target)
    }
    const count = items.length
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      const name = path.basename(item.path)
      const key = name + '\u0000' + item.size
      if (have.has(key)) {
        result.skipped += 1
        continue
      }
      const base = {
        taskId: task.id,
        taskName: task.subName,
        dest: task.dest,
        file: name,
        filePath: item.path,
        index: i + 1,
        count,
      }
      emit({ ...base, phase: 'start', done: 0, total: item.size })
      try {
        await ug.uploadFile(paths, item.path, task.dest, (done, total) => {
          emit({ ...base, phase: 'chunk', done, total })
        })
        result.uploaded += 1
        result.bytes += item.size
        result.files.push(name)
        have.add(key)
        emit({ ...base, phase: 'done', done: item.size, total: item.size })
        if (task.deleteLocal) fs.promises.rm(item.path, { force: true }).catch(() => {})
      } catch (err) {
        const msg = String((err && err.message) || err)
        result.failed += 1
        if (!result.error) result.error = msg
        emit({ ...base, phase: 'error', done: 0, total: item.size, error: msg })
      }
    }
  } catch (err) {
    result.failed += 1
    const msg = String((err && err.message) || err)
    if (!result.error) result.error = msg
  }
  const last = {
    at: result.at,
    uploaded: result.uploaded,
    skipped: result.skipped,
    failed: result.failed,
    bytes: result.bytes,
    error: result.error,
  }
  if (result.files.length) last.files = result.files.slice()
  try {
    updateTask(paths, task.id, { lastRunAt: result.at, last })
  } catch {
    /* 历史写入失败不影响上传结果 */
  }
  return result
}

// 同一任务同时只跑一次：后来的请求排队等前一次跑完再跑，
// 这样两个文件同时下载完成时，第二个不会被「任务正在执行」直接丢掉
async function runOne(paths, task, opts = {}) {
  const key = `${paths.home || paths.data}\u0000${task.id}`
  for (;;) {
    const prev = running.get(key)
    if (prev) {
      try { await prev } catch { /* 前一次失败不影响这一次 */ }
      continue
    }
    const job = doRun(paths, task, opts || {})
    running.set(key, job)
    try {
      return await job
    } finally {
      if (running.get(key) === job) running.delete(key)
    }
  }
}

export async function runTask(paths, taskId, opts = {}) {
  const task = listTasks(paths).find((t) => t.id === taskId)
  if (!task) throw new Error('上传任务不存在')
  return runOne(paths, task, opts || {})
}

// 下载完成：只传刚下完的那一个文件，没完成的文件根本不会走到这里
export async function autoAfterDownload(paths, subKey, filePath, opts = {}) {
  if (!subKey || !filePath) return []
  if (!ug.configured(paths)) return []
  const key = String(subKey).trim()
  const targets = listTasks(paths).filter((t) => t.subKey === key && t.enabled && t.mode === 'auto')
  const out = []
  for (const t of targets) {
    try {
      const result = await runOne(paths, t, { ...(opts || {}), only: filePath })
      out.push({ taskId: t.id, result })
    } catch (err) {
      out.push({ taskId: t.id, result: { failed: 1, error: String((err && err.message) || err) } })
    }
  }
  return out
}

// 启动时补一次全量自动同步，覆盖关闭程序期间漏掉的文件
export async function autoAll(paths, opts = {}) {
  if (!ug.configured(paths)) return []
  const out = []
  for (const t of listTasks(paths).filter((x) => x.mode === 'auto' && x.enabled)) {
    try {
      const result = await runOne(paths, t, opts || {})
      out.push({ taskId: t.id, result })
    } catch (err) {
      out.push({ taskId: t.id, result: { failed: 1, error: String((err && err.message) || err) } })
    }
  }
  return out
}

// 该订阅已上传到云端的文件名：只查它自己任务的目录，未登录或没有任务时返回空
export async function uploadedNames(paths, subKey) {
  const names = new Set()
  if (!ug.configured(paths)) return names
  const key = String(subKey || '').trim()
  const tasks = listTasks(paths).filter((t) => t.subKey === key && t.enabled)
  if (!tasks.length) return names
  for (const dest of new Set(tasks.map((t) => t.dest))) {
    try {
      const r = await ug.listDir(paths, dest)
      for (const f of (r && r.files) || []) names.add(f.name)
    } catch {
      /* 目录暂时不可用就当没上传过，不影响本地比对 */
    }
  }
  return names
}

// 删除本地已上传到本任务目录的文件：只删云端同名同大小的，没传过或大小不同的保留
export async function clearUploadedLocal(paths, taskId, opts = {}) {
  const task = listTasks(paths).find((t) => t.id === taskId)
  if (!task) throw new Error('上传任务不存在')
  const result = { deleted: 0, kept: 0, failed: 0, bytes: 0, error: '' }
  try {
    if (!ug.configured(paths)) throw new Error(NOT_CONFIGURED)
    await ug.ensureDir(paths, task.dest)
    const remote = await ug.listDir(paths, task.dest)
    const have = new Set(((remote && remote.files) || []).map((f) => f.name + '\u0000' + f.size))
    const local = localMedia(opts && opts.downloadDir)
    for (const item of local) {
      const name = path.basename(item.path)
      if (!have.has(name + '\u0000' + item.size)) {
        result.kept += 1
        continue
      }
      try {
        await fs.promises.rm(item.path, { force: true })
        result.deleted += 1
        result.bytes += item.size
      } catch (err) {
        result.failed += 1
        if (!result.error) result.error = String((err && err.message) || err)
      }
    }
  } catch (err) {
    result.failed += 1
    if (!result.error) result.error = String((err && err.message) || err)
  }
  return result
}
