// 绿联 NAS 客户端：账号配置、RSA 登录、目录浏览与分块上传
// 由原版 Electron 主进程 main/ugreen.js 迁移为直接运行的 ESM 模块，所有入口第一个参数为 paths（ensureDirs() 返回值）
import fs from 'node:fs'
import path from 'node:path'
import https from 'node:https'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import { readJson, writeJsonAtomic } from './store.js'

const CHUNK = 8 * 1024 * 1024
// 服务端 token 有效期约 30 分钟，留点余量
const TOKEN_TTL = 20 * 60 * 1000
const NO_CREDENTIALS = '还没有填写绿联云账号或密码'
const INVALID_ENDPOINT = '端地址类型无效，仅支持 local 或 remote'

function accountsFile(paths) {
  return path.join(paths.data, 'accounts.json')
}

function sessionFile(paths) {
  return path.join(paths.data, 'ugreen-session.json')
}

/* ---------------- 密码保护 ---------------- */

let safeStorageState
function getSafeStorage() {
  if (safeStorageState !== undefined) return safeStorageState
  safeStorageState = null
  try {
    const require = createRequire(import.meta.url)
    const electron = require('electron')
    const ss = electron && (electron.safeStorage || (electron.remote && electron.remote.safeStorage))
    if (
      ss &&
      typeof ss.isEncryptionAvailable === 'function' &&
      typeof ss.encryptString === 'function' &&
      typeof ss.decryptString === 'function'
    ) {
      safeStorageState = ss
    }
  } catch {
    safeStorageState = null
  }
  return safeStorageState
}

function encrypt(plain) {
  const ss = getSafeStorage()
  try {
    if (ss && ss.isEncryptionAvailable()) {
      return 'enc:' + ss.encryptString(plain).toString('base64')
    }
  } catch {
    /* 加密不可用时退化为编码保存，避免功能直接不可用 */
  }
  return 'raw:' + Buffer.from(String(plain), 'utf8').toString('base64')
}

function decodeRawBody(body) {
  const s = String(body || '')
  // 新格式是 base64；同时兼容旧版 'raw:' + 明文
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(s) && s.length % 4 === 0) {
    try {
      const text = Buffer.from(s, 'base64').toString('utf8')
      if (Buffer.from(text, 'utf8').toString('base64') === s) return text
    } catch {
      /* 非 base64，按旧版明文处理 */
    }
  }
  return s
}

function decrypt(secret) {
  if (!secret) return ''
  const s = String(secret)
  if (s.startsWith('enc:')) {
    try {
      const ss = getSafeStorage()
      if (ss) return ss.decryptString(Buffer.from(s.slice(4), 'base64'))
    } catch {
      /* 解密失败按未配置处理 */
    }
    return ''
  }
  if (s.startsWith('raw:')) return decodeRawBody(s.slice(4))
  return s
}

/* ---------------- 配置 ---------------- */

function rawAccounts(paths) {
  const v = readJson(accountsFile(paths), {})
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
}

export function getConfig(paths) {
  const ug = rawAccounts(paths).ugreen || {}
  // 新字段名为 password（保存密文），同时兼容旧版 secret 字段
  const stored = ug.password !== undefined && ug.password !== null ? ug.password : (ug.secret || '')
  return {
    username: String(ug.username || ''),
    password: decrypt(stored),
    local: String(ug.local || ''),
    remote: String(ug.remote || ''),
    endpoint: ug.endpoint === 'remote' ? 'remote' : 'local',
  }
}

// 给渲染进程看的状态，绝不回传密码原文
export function publicConfig(paths) {
  const c = getConfig(paths)
  return {
    username: c.username,
    local: c.local,
    remote: c.remote,
    endpoint: c.endpoint,
    hasPassword: !!c.password,
  }
}

export function saveConfig(paths, patch) {
  const p = patch && typeof patch === 'object' && !Array.isArray(patch) ? patch : {}
  const accounts = rawAccounts(paths)
  const prev = accounts.ugreen && typeof accounts.ugreen === 'object' && !Array.isArray(accounts.ugreen) ? accounts.ugreen : {}
  const next = { ...prev }
  if (typeof p.username === 'string') next.username = p.username.trim()
  if (typeof p.local === 'string') next.local = p.local.trim()
  if (typeof p.remote === 'string') next.remote = p.remote.trim()
  if (p.endpoint !== undefined && p.endpoint !== null && p.endpoint !== '') {
    if (p.endpoint !== 'local' && p.endpoint !== 'remote') throw new Error(INVALID_ENDPOINT)
    next.endpoint = p.endpoint
  }
  if (typeof p.password === 'string' && p.password) next.password = encrypt(p.password)

  const username = String(next.username ?? '').trim()
  const local = String(next.local ?? '').trim()
  const remote = String(next.remote ?? '').trim()
  if (!username) throw new Error('先填写账号')
  if (!local && !remote) throw new Error('至少填写一个地址')
  next.username = username
  next.local = local
  next.remote = remote
  if (next.endpoint !== 'local' && next.endpoint !== 'remote') next.endpoint = 'local'

  accounts.ugreen = next
  writeJsonAtomic(accountsFile(paths), accounts)
  clearSession(paths)
  return publicConfig(paths)
}

// 是否配置了账号密码：自动上传只据此决定要不要跑，token 过期会在上传时自动重新登录。
// 不能看本地 token 缓存，token 只有 20 分钟有效期，过期后自动上传会静默失效。
export function configured(paths) {
  const c = getConfig(paths)
  return !!(c.username && c.password)
}

function baseUrl(cfg) {
  const c = cfg || {}
  const url = c.endpoint === 'remote' ? c.remote : c.local
  if (!url) throw new Error(c.endpoint === 'remote' ? '还没有填写绿联云远程地址' : '还没有填写绿联云局域网地址')
  return String(url).replace(/\/+$/, '')
}

/* ---------------- 会话 ---------------- */

function readSession(paths) {
  const raw = readJson(sessionFile(paths), null)
  if (!raw || typeof raw !== 'object') return { base: '', token: '', ts: 0 }
  return { base: String(raw.base || ''), token: String(raw.token || ''), ts: Number(raw.ts) || 0 }
}

function writeSession(paths, v) {
  writeJsonAtomic(sessionFile(paths), v)
}

export function clearSession(paths) {
  const empty = { base: '', token: '', ts: 0 }
  writeJsonAtomic(sessionFile(paths), empty)
}

/* ---------------- HTTP ---------------- */

// 局域网地址是 IP + 自签证书，只对 IP 主机放宽证书校验
function isIpHost(host) {
  const h = String(host || '').replace(/^\[/, '').replace(/\]$/, '')
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(h) || h.includes(':')
}

function hostOf(u) {
  return String((u && u.hostname) || '').replace(/^\[|\]$/g, '')
}

function netErrText(err) {
  const code = (err && err.code) || ''
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return '域名解析失败，检查远程地址是否填写正确'
  if (code === 'ECONNREFUSED') return '连接被拒绝，检查 NAS 是否开启该端口'
  if (code === 'ETIMEDOUT') return '连接超时，检查网络或 NAS 是否在线'
  if (code === 'CERT_HAS_EXPIRED') return '证书已过期'
  return String((err && err.message) || err)
}

function request(urlStr, { method = 'GET', headers = {}, body, timeout = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    let u
    try {
      u = new URL(urlStr)
    } catch {
      return reject(new Error('地址格式不对：' + urlStr))
    }
    const req = https.request(
      {
        hostname: hostOf(u),
        port: u.port || 443,
        path: u.pathname + u.search,
        method,
        headers,
        timeout,
        agent: new https.Agent({ rejectUnauthorized: !isIpHost(u.hostname), keepAlive: false }),
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }))
      }
    )
    req.on('timeout', () => req.destroy(new Error('连接超时，检查地址和网络')))
    req.on('error', (err) => reject(new Error(netErrText(err))))
    if (body) req.write(body)
    req.end()
  })
}

function parseJson(res, what) {
  try {
    return JSON.parse(res.body.toString('utf8'))
  } catch {
    throw new Error(`${what} 返回的不是 JSON（HTTP ${res.status}）`)
  }
}

async function postJson(url, obj) {
  const body = Buffer.from(JSON.stringify(obj || {}), 'utf8')
  const res = await request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': body.length },
    body,
  })
  return res
}

/* ---------------- 登录 ---------------- */

function loginErrorText(body) {
  const code = body && body.code
  const msg = String((body && body.msg) || '')
  if (code === 1201 || /password/i.test(msg)) return '账号或密码不正确'
  if (code === 1010 || /token/i.test(msg)) return '登录失败：' + (msg || '凭证无效')
  return `登录失败：${msg || '未知错误'}${code ? `（${code}）` : ''}`
}

async function login(paths, cfg) {
  const c = cfg || getConfig(paths)
  if (!c.username || !c.password) throw new Error(NO_CREDENTIALS)
  const base = baseUrl(c)

  const check = await postJson(base + '/ugreen/v1/verify/check', { username: c.username })
  const rsaB64 = check.headers['x-rsa-token']
  if (!rsaB64) throw new Error('服务端没有返回公钥，可能不是绿联 NAS 的地址')

  // 服务端的 PEM 头写的是 RSA PUBLIC KEY，但体内是 SPKI 结构，按 DER 依次尝试更稳
  const pem = Buffer.from(rsaB64, 'base64').toString('utf8')
  const der = Buffer.from(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''), 'base64')
  let key = null
  for (const type of ['spki', 'pkcs1']) {
    try {
      key = crypto.createPublicKey({ key: der, format: 'der', type })
      break
    } catch {
      /* 换下一种结构 */
    }
  }
  if (!key) throw new Error('无法解析服务端返回的公钥')

  const encrypted = crypto
    .publicEncrypt({ key, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(c.password, 'utf8'))
    .toString('base64')

  const res = await postJson(base + '/ugreen/v1/verify/login', {
    username: c.username,
    password: encrypted,
    keepalive: false,
    otp: false,
    is_simple: false,
  })
  const body = parseJson(res, '登录')
  if (body.code !== 200 || !body.data || !body.data.token) throw new Error(loginErrorText(body))
  writeSession(paths, { base, token: body.data.token, ts: Date.now() })
  return body.data.token
}

async function ensureToken(paths, cfg, force) {
  const c = cfg || getConfig(paths)
  const base = baseUrl(c)
  const sess = readSession(paths)
  if (!force && sess.token && sess.base === base && Date.now() - sess.ts < TOKEN_TTL) return sess.token
  return login(paths, c)
}

export async function test(paths, force = false) {
  const c = getConfig(paths)
  const head = { username: c.username, endpoint: c.endpoint }
  if (!c.username || !c.password) return { ok: false, error: NO_CREDENTIALS, ...head }
  try {
    await ensureToken(paths, c, force)
    return { ok: true, ...head }
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err), ...head }
  }
}

/* ---------------- 业务接口 ---------------- */

// 业务接口只认 URL 查询参数里的 token，放请求头会报 1010 Token cannot be empty
async function api(paths, cfg, apiPath, { method = 'GET', query = {}, body, retry = true } = {}) {
  const c = cfg || getConfig(paths)
  const token = await ensureToken(paths, c)
  const u = new URL(baseUrl(c) + apiPath)
  u.searchParams.set('token', token)
  for (const [k, v] of Object.entries(query || {})) u.searchParams.set(k, String(v))

  const res = body !== undefined
    ? await postJson(u.toString(), body)
    : await request(u.toString(), { method })
  const json = parseJson(res, apiPath)
  if (retry && (json.code === 1010 || json.code === 1114)) {
    clearSession(paths)
    return api(paths, c, apiPath, { method, query, body, retry: false })
  }
  return json
}

function checkOk(json, what) {
  if (!json || json.code !== 200) {
    const code = json && json.code
    throw new Error(`${what}失败：${(json && json.msg) || '未知错误'}${code ? `（${code}）` : ''}`)
  }
  return json
}

// /volume1 本身不可列（1301），一级共享目录只能通过共享文件夹接口取
async function listShares(paths) {
  const json = checkOk(
    await api(paths, null, '/ugreen/v1/filemgr/getSharedFolderList', {
      method: 'GET',
      query: { page: 1, limit: 200 },
    }),
    '读取共享文件夹'
  )
  const list = (json.data && json.data.data) || []
  const dirs = []
  for (const s of list) {
    const name = String(s.name || '')
    const p = String(s.path || '')
    if (name && p) dirs.push({ name, path: p })
  }
  return dirs
}

export async function listDir(paths, dirPath) {
  if (dirPath === '/volume1') {
    const dirs = (await listShares(paths)).sort((a, b) => a.name.localeCompare(b.name, 'zh'))
    return { path: dirPath, dirs, files: [] }
  }
  const json = checkOk(
    await api(paths, null, '/ugreen/v2/filemgr/getDirFileListV2', {
      method: 'POST',
      body: {
        limit: 500,
        page: 1,
        data_type: 2,
        left_no_page_show: false,
        left_count: 5500,
        show_dir: true,
        version: 1,
        path: dirPath,
      },
    }),
    '读取目录'
  )
  const list = (json.data && json.data.right_files && json.data.right_files.files) || []
  const dirs = []
  const files = []
  for (const f of list) {
    const mtime = Number(f.mtime) || 0
    const ctime = Number(f.ctime) || 0
    const atime = Number(f.atime) || 0
    const ext = String(f.ext || '').replace(/^\./, '').toLowerCase()
    if (f.file_type === 1) dirs.push({ name: f.name, path: f.path, mtime, ctime, atime })
    else files.push({ name: f.name, path: f.path, size: Number(f.size) || 0, mtime, ctime, atime, ext })
  }
  dirs.sort((a, b) => a.name.localeCompare(b.name, 'zh'))
  return { path: dirPath, dirs, files }
}

// 逐级创建，已存在不算失败
export async function ensureDir(paths, dirPath) {
  const parts = String(dirPath).split('/').filter(Boolean)
  for (let i = 2; i <= parts.length; i++) {
    const p = '/' + parts.slice(0, i).join('/')
    const json = await api(paths, null, '/ugreen/v1/filemgr/createFolder', {
      method: 'POST',
      body: { path: p, action_type: 1 },
    })
    if (json.code !== 200 && json.code !== 1365 && !/exist/i.test(String(json.msg))) {
      throw new Error(`创建目录 ${p} 失败：${json.msg || json.code}`)
    }
  }
}

function uploadChunk(base, token, meta, piece) {
  return new Promise((resolve, reject) => {
    const ugParam = JSON.stringify({
      uuid: meta.uuid,
      file_name: encodeURIComponent(meta.name),
      action_type: 1,
      size: meta.size,
      current_size: piece.length,
      resume: true,
      dir: encodeURIComponent(meta.dir),
      change_time: meta.mtimeSec,
      is_live_photo: false,
      first_request: false,
      begin_size: meta.offset,
    })
    const u = new URL(base + '/ugreen/v1/filemgr/fileUploadV2')
    u.searchParams.set('token', token)
    const req = https.request(
      {
        hostname: hostOf(u),
        port: u.port || 443,
        path: u.pathname + u.search,
        method: 'POST',
        timeout: 180000,
        agent: new https.Agent({ rejectUnauthorized: !isIpHost(u.hostname), keepAlive: false }),
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': piece.length,
          'Content-Disposition': `attachment; filename="${encodeURIComponent(meta.name)}"`,
          'ug-param': ugParam,
        },
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
          } catch {
            reject(new Error(`上传响应异常（HTTP ${res.status}）`))
          }
        })
      }
    )
    req.on('timeout', () => req.destroy(new Error('上传超时')))
    req.on('error', (err) => reject(new Error(netErrText(err))))
    req.write(piece)
    req.end()
  })
}

// 按块上传单个文件；中途失败直接抛错，不静默重试以免产生重复文件
export async function uploadFile(paths, localPath, destDir, onProgress) {
  const cfg = getConfig(paths)
  const base = baseUrl(cfg)
  const stat = fs.statSync(localPath)
  const name = path.basename(localPath)
  const token = await ensureToken(paths, cfg)
  const meta = {
    uuid: crypto.randomUUID(),
    name,
    dir: destDir,
    size: stat.size,
    mtimeSec: Math.floor(stat.mtimeMs / 1000),
    offset: 0,
  }

  if (stat.size === 0) {
    const empty = await uploadChunk(base, token, meta, Buffer.alloc(0))
    if (empty.code !== 200) throw new Error(`上传 ${name} 失败：${empty.msg || empty.code}`)
    if (onProgress) onProgress(0, 0)
    return 0
  }

  const fd = fs.openSync(localPath, 'r')
  let sent = 0
  try {
    while (sent < stat.size) {
      const want = Math.min(CHUNK, stat.size - sent)
      const buf = Buffer.allocUnsafe(want)
      fs.readSync(fd, buf, 0, want, sent)
      meta.offset = sent
      const res = await uploadChunk(base, token, meta, buf)
      if (res.code !== 200) throw new Error(`上传 ${name} 失败：${res.msg || res.code}`)
      sent += want
      if (onProgress) onProgress(sent, stat.size)
    }
  } finally {
    fs.closeSync(fd)
  }
  return sent
}

/* ---------------- 视频流 ---------------- */

function openHttpsStream(urlStr, { method = 'GET', headers = {}, timeout = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    let u
    try {
      u = new URL(urlStr)
    } catch {
      return reject(new Error('地址格式不对：' + urlStr))
    }
    const req = https.request(
      {
        hostname: hostOf(u),
        port: u.port || 443,
        path: u.pathname + u.search,
        method,
        headers,
        timeout,
        agent: new https.Agent({ rejectUnauthorized: !isIpHost(u.hostname), keepAlive: false }),
      },
      (res) => resolve({ req, res })
    )
    req.on('timeout', () => req.destroy(new Error('连接超时，检查地址和网络')))
    req.on('error', (err) => reject(new Error(netErrText(err))))
    req.end()
  })
}

// 打开绿联云文件的下载流（支持 Range）。返回 { status, headers, stream }，stream 为尚未消费的上游响应对象，
// 调用方负责把 stream 通过 pipe 转发给 HTTP 响应，并在客户端断开时销毁它。
// token 过期（业务码 1010/1114）时清空本地会话并重试一次。
const STREAM_MIME = {
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska',
  avi: 'video/x-msvideo', ts: 'video/mp2t', flv: 'video/x-flv',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', flac: 'audio/flac', wav: 'audio/wav', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/ogg',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', avif: 'image/avif',
}
const STREAM_EXT_RE = /\.(mp4|m4v|mov|webm|mkv|avi|ts|flv|mp3|m4a|flac|wav|aac|ogg|opus|jpg|jpeg|png|gif|webp|bmp|avif)$/i
// 根据扩展名返回浏览器可用的媒体 MIME；未知类型返回空字符串。
export function mediaMime(remotePath) {
  const m = /\.([A-Za-z0-9]{1,8})$/.exec(String(remotePath || ''))
  return m ? (STREAM_MIME[m[1].toLowerCase()] || '') : ''
}
export async function openFileStream(paths, remotePath, { method = 'GET', range, retry = true } = {}) {
  const p = String(remotePath || '').trim()
  if (!p.startsWith('/')) throw new Error('文件路径无效')
  if (p === '/volume1' || p.endsWith('/')) throw new Error('只能选择具体文件，不能选择目录')
  const baseName = p.slice(p.lastIndexOf('/') + 1)
  if (!baseName || !STREAM_EXT_RE.test(baseName)) {
    throw new Error('只能选择具体的视频、音频或图片文件')
  }
  const cfg = getConfig(paths)
  const base = baseUrl(cfg)
  const token = await ensureToken(paths, cfg)
  const u = new URL(base + '/ugreen/v1/filemgr/downloadFile')
  u.searchParams.set('paths', p)
  u.searchParams.set('token', token)
  const upMethod = method === 'HEAD' ? 'GET' : method
  const upRange = method === 'HEAD' ? (range || 'bytes=0-0') : range
  const headers = { 'Accept-Encoding': 'identity' }
  if (upRange) headers.Range = String(upRange)
  const { res } = await openHttpsStream(u.toString(), { method: upMethod, headers })
  const status = res.statusCode || 0
  const ct = String(res.headers['content-type'] || '')
  const okStatus = status === 200 || status === 206 || status === 416
  const ok = okStatus && !/application\/json|application\/zip|text\/html/i.test(ct)
  if (!ok) {
    if (!/application\/json/i.test(ct)) {
      try { res.destroy() } catch { /* ignore */ }
      const msg = status === 401 || status === 403
        ? '绿联云登录已失效，请到「设置 → 账号」重新登录'
        : `读取云端文件失败（HTTP ${status}${ct ? '，' + ct : ''}）`
      throw new Error(msg)
    }
    const chunks = []
    try {
      for await (const c of res) chunks.push(Buffer.from(c))
    } catch {
      /* 读取错误响应失败时忽略，仅用于拼接提示 */
    }
    let json = null
    try {
      json = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch {
      /* 不是 JSON */
    }
    const code = json && json.code
    if (code === 1010 || code === 1114) {
      clearSession(paths)
      if (retry) return openFileStream(paths, p, { method, range, retry: false })
    }
    const msg = (json && (json.msg || json.message)) || (status === 401 || status === 403
      ? '绿联云登录已失效，请到「设置 → 账号」重新登录'
      : `读取云端文件失败（HTTP ${status}）`)
    throw new Error(msg)
  }
  return { status, headers: res.headers, stream: res }
}

/* ---------------- 通用文件下载（小文件，如共享标签 JSON） ---------------- */

function readAllLimited(res, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    let done = false
    const fail = (err) => {
      if (done) return
      done = true
      try { res.destroy() } catch { /* ignore */ }
      reject(err)
    }
    res.on('data', (c) => {
      if (done) return
      total += c.length
      if (total > maxBytes) {
        fail(new Error(`文件过大（超过 ${maxBytes} 字节限制）`))
        return
      }
      chunks.push(c)
    })
    res.on('end', () => {
      if (done) return
      done = true
      resolve(Buffer.concat(chunks))
    })
    res.on('error', (err) => fail(new Error(netErrText(err))))
    res.on('aborted', () => fail(new Error('下载中断')))
  })
}

// 下载绿联云上的任意文件到内存（带大小上限）。仅用于共享标签 JSON 这类小文件；
// token 过期（1010/1114）时清空本地会话并重试一次。
export async function downloadBuffer(paths, remotePath, { maxBytes = 2 * 1024 * 1024, retry = true } = {}) {
  const p = String(remotePath || '').trim()
  if (!p.startsWith('/volume1/') || p.includes('\0') || p.split('/').some((s) => s === '..')) {
    throw new Error('文件路径无效')
  }
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) throw new Error('下载大小限制无效')
  const cfg = getConfig(paths)
  const base = baseUrl(cfg)
  const token = await ensureToken(paths, cfg)
  const u = new URL(base + '/ugreen/v1/filemgr/downloadFile')
  u.searchParams.set('paths', p)
  u.searchParams.set('token', token)
  u.searchParams.set('coding', '1')
  const { res } = await openHttpsStream(u.toString(), {
    method: 'GET',
    headers: {
      'UG-Agent': 'PC/WEB',
      'User-Feature': 'Windows',
      Accept: '*/*',
      'Accept-Encoding': 'identity',
      Range: `bytes=0-${maxBytes}`,
    },
    timeout: 60000,
  })
  const status = res.statusCode || 0
  const ct = String(res.headers['content-type'] || '')
  if (status !== 200 && status !== 206) {
    const body = await readAllLimited(res, 64 * 1024).catch(() => Buffer.alloc(0))
    let json = null
    try { json = JSON.parse(body.toString('utf8')) } catch { /* 不是 JSON */ }
    if (json && (json.code === 1010 || json.code === 1114)) {
      clearSession(paths)
      if (retry) return downloadBuffer(paths, remotePath, { maxBytes, retry: false })
    }
    const msg = (json && (json.msg || json.message)) || (status === 401 || status === 403
      ? '绿联云登录已失效，请到「设置 → 账号」重新登录'
      : `读取云端文件失败（HTTP ${status}）`)
    throw new Error(msg)
  }
  const buf = await readAllLimited(res, maxBytes)
  const head = buf.subarray(0, 64).toString('utf8').trimStart().toLowerCase()
  if (/text\/html|application\/zip/i.test(ct) || head.startsWith('<!doctype') || head.startsWith('<html')) {
    throw new Error('读取云端文件失败：返回的不是文件内容（可能登录已失效）')
  }
  return buf
}

export async function downloadText(paths, remotePath, opts = {}) {
  const buf = await downloadBuffer(paths, remotePath, opts)
  return buf.toString('utf8')
}

