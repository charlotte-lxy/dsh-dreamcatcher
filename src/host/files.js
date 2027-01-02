// 本地资源管理：扫描下载目录、显示名处理、回收站、目录浏览
import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { MEDIA_EXTENSIONS, detectMedia, loadTagStore, tagsForFile, removeFileTag, saveTagStore, isMediaFile } from './tags.js'
import { readJson } from './store.js'

const AUDIO_EXT = new Set(['.mp3', '.m4a', '.wav', '.flac', '.ogg', '.opus', '.aac'])

export function mediaType(name) {
  return AUDIO_EXT.has(path.extname(String(name || '')).toLowerCase()) ? 'audio' : 'video'
}

/**
 * 递归扫描媒体文件（深度 ≤ maxDepth，数量 ≤ maxItems）。
 */
export function scanMedia(root, opts = {}) {
  const maxDepth = opts.maxDepth ?? 6
  const maxItems = opts.maxItems ?? 3000
  const rootAbs = path.resolve(String(root || ''))
  const out = []
  let truncated = false
  function walk(dir, depth) {
    if (depth > maxDepth || truncated) return
    let entries = []
    try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const ent of entries) {
      if (truncated) return
      const full = path.join(dir, ent.name)
      let st
      try { st = ent.isSymbolicLink() ? null : ent.isDirectory() ? null : fs.statSync(full) } catch { continue }
      if (ent.isDirectory()) { walk(full, depth + 1); continue }
      if (!ent.isFile()) continue
      if (!isMediaFile(ent.name)) continue
      if (!st) { try { st = fs.statSync(full) } catch { continue } }
      if (out.length >= maxItems) { truncated = true; return }
      out.push({ rawName: ent.name, path: path.resolve(full), rel: path.relative(rootAbs, full), size: st.size, mtime: st.mtimeMs })
    }
  }
  try { if (fs.statSync(rootAbs).isDirectory()) walk(rootAbs, 0) } catch { /* 目录不存在 */ }
  return { root: rootAbs, files: out, truncated }
}

/**
 * 显示名：去掉 `<上传者>_` 目录前缀与 `YYYY-MM-DD_` 日期前缀，得到“去前缀的原始名”。
 */
export function displayName(relPath, rawName) {
  const base = rawName || path.basename(relPath)
  const rel = String(relPath || '')
  const segs = rel.split(/[\\/]+/).filter(Boolean)
  const dir = segs.length > 1 ? segs[0] : ''
  const dirBase = dir.replace(/\.[A-Za-z0-9]+$/, '')
  let name = base
  if (dirBase) {
    for (const prefix of [`${dirBase}_`, `${dirBase} - `]) {
      if (name.startsWith(prefix)) { name = name.slice(prefix.length); break }
    }
  }
  // 去掉残留的 `<任意上传者>_` 前缀（仅当后面紧跟日期时）
  name = name.replace(/^[^_/\\]{1,80}_(\d{4}-\d{2}-\d{2})_/, (_m, d) => `${d}_`)
  name = name.replace(/^\d{4}-\d{2}-\d{2}_/, '')
  return name || base
}

export function listFiles(root, paths) {
  const scan = scanMedia(root)
  const store = loadTagStore(paths)
  // 下载记录里的时长与站点：用于资源页的内存筛选（未被记录的文件 duration 为 0）
  const durByName = new Map()
  const siteByName = new Map()
  try {
    const history = readJson(paths.historyFile, [])
    if (Array.isArray(history)) {
      for (const t of history) {
        if (!t || !t.filename) continue
        // publicTask 只保存最终文件名（不含目录），按文件名匹配当前目录里的媒体
        const key = path.basename(String(t.filename)).toLowerCase()
        const dur = Number(t.duration) || 0
        if (dur > 0 && !durByName.has(key)) durByName.set(key, dur)
        if (t.site && !siteByName.has(key)) siteByName.set(key, String(t.site))
      }
    }
  } catch { /* 没有下载记录时忽略 */ }
  const files = scan.files.map((f) => {
    const media = detectMedia(f.rawName)
    const tags = tagsForFile(store, f.path)
    const entry = store[path.resolve(f.path)]
    const taggable = !!media
    return {
      name: displayName(f.rel, f.rawName),
      path: f.path,
      size: f.size,
      mtime: f.mtime,
      type: mediaType(f.rawName),
      tags,
      site: (entry && entry.site) || siteByName.get(path.basename(f.path).toLowerCase()) || (media ? media.site : '') || '',
      duration: durByName.get(path.basename(f.path).toLowerCase()) || 0,
      taggable,
      tagged: tags.length > 0,
    }
  })
  files.sort((a, b) => b.mtime - a.mtime)
  return { root: scan.root, files }
}

/**
 * 校验目标位于下载目录内（解析符号链接/目录穿越）。
 */
export function resolveInsideRoot(root, target) {
  const rootAbs = path.resolve(String(root || ''))
  const raw = String(target || '').trim()
  if (!raw) throw new Error('缺少文件路径')
  const candidate = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(rootAbs, raw)
  let realRoot = rootAbs
  try { realRoot = fs.realpathSync(rootAbs) } catch { /* 使用原路径 */ }
  let realTarget = candidate
  try { realTarget = fs.realpathSync(candidate) } catch { /* 文件可能不存在，由后续错误处理 */ }
  const rel = path.relative(realRoot, realTarget)
  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('只能操作下载目录内的文件')
  }
  return { candidate, realTarget, rel: rel.split(path.sep).join('/') }
}

function runPowerShellRecycle(filePath) {
  return new Promise((resolve, reject) => {
    const script = "Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($env:DSH_RECYCLE_PATH,'OnlyErrorDialogs','SendToRecycleBin')"
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], {
      windowsHide: true,
      timeout: 60000,
      env: { ...process.env, DSH_RECYCLE_PATH: filePath },
    }, (err, stdout, stderr) => {
      if (err) {
        const detail = String(stderr || '').trim() || (err && err.message) || '未知错误'
        reject(new Error(`移入回收站失败：${detail}`))
        return
      }
      resolve()
    })
  })
}

export async function trashFile(root, target, paths) {
  const { realTarget } = resolveInsideRoot(root, target)
  let st
  try { st = fs.statSync(realTarget) } catch { throw new Error('文件不存在或已被移动') }
  if (!st.isFile()) throw new Error('只能删除文件，不能删除目录')
  if (process.platform === 'win32') {
    await runPowerShellRecycle(realTarget)
  } else {
    throw new Error('当前平台不支持移入系统回收站')
  }
  try {
    if (fs.existsSync(realTarget)) throw new Error('移入回收站失败：文件仍然存在')
  } catch (err) {
    if (/移入回收站失败/.test(String(err && err.message))) throw err
  }
  // 清理标签
  try {
    const store = loadTagStore(paths)
    if (removeFileTag(store, realTarget) || removeFileTag(store, path.resolve(root, String(target)))) {
      saveTagStore(paths, store)
    }
  } catch { /* 标签清理失败不影响删除 */ }
  return { ok: true }
}

export function listFolders(pathArg) {
  const raw = String(pathArg || '').trim()
  if (!raw) throw new Error('缺少目录路径')
  const abs = path.resolve(raw)
  let st
  try { st = fs.statSync(abs) } catch { throw new Error('目录不存在：' + abs) }
  if (!st.isDirectory()) throw new Error('不是目录：' + abs)
  let entries = []
  try { entries = fs.readdirSync(abs, { withFileTypes: true }) } catch (err) { throw new Error('无法读取目录：' + (err && err.message ? err.message : err)) }
  const folders = []
  for (const ent of entries) {
    if (!ent.isDirectory() || ent.name.startsWith('.')) continue
    folders.push({ name: ent.name, path: path.join(abs, ent.name) })
  }
  folders.sort((a, b) => a.name.localeCompare(b.name))
  return { path: abs, folders: folders.slice(0, 500) }
}

export { MEDIA_EXTENSIONS }
