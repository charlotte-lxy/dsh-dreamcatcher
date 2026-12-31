// 代理选择与最小代理 fetch（HTTP 转发 / HTTPS CONNECT 隧道），仅用 node 内置模块
import http from 'node:http'
import https from 'node:https'
import tls from 'node:tls'
import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'

const BILI_HOSTS = ['bilibili.com', 'b23.tv', 'bili2233.cn', 'bilivideo.com', 'bilivideo.cn', 'hdslb.com', 'biliapi.net', 'biliapi.com', 'bilibili.tv']

export function isBilibiliHost(hostname) {
  const h = String(hostname || '').toLowerCase()
  return BILI_HOSTS.some((d) => h === d || h.endsWith('.' + d))
}

export function isBilibiliUrl(url) {
  try { return isBilibiliHost(new URL(url).hostname) } catch { return false }
}

let sysProxyCache = { at: 0, value: null }
const SYS_PROXY_TTL = 15000

function runRegQuery() {
  return new Promise((resolve) => {
    try {
      const child = execFile('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'], { windowsHide: true, timeout: 4000 }, (err, stdout) => {
        resolve(err ? '' : String(stdout || ''))
      })
      child.on('error', () => resolve(''))
    } catch {
      resolve('')
    }
  })
}

function parseRegValues(text) {
  const out = {}
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = line.match(/^\s+(\S+)\s+(REG_\w+)\s+(.*)$/)
    if (m) out[m[1]] = m[3].trim()
  }
  return out
}

export function parseSystemProxyValues(values) {
  const enableRaw = String(values.ProxyEnable || '0')
  const enabled = enableRaw === '1' || enableRaw.toLowerCase() === '0x1'
  if (!enabled) return null
  let server = String(values.ProxyServer || '').trim()
  if (!server) return null
  if (server.includes('=')) {
    const parts = {}
    for (const seg of server.split(';')) {
      const i = seg.indexOf('=')
      if (i > 0) parts[seg.slice(0, i).trim().toLowerCase()] = seg.slice(i + 1).trim()
    }
    server = parts.https || parts.http || parts.socks || ''
  }
  if (!server) return null
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(server)) server = 'http://' + server
  return server
}

export async function systemProxy() {
  const now = Date.now()
  if (sysProxyCache.at && now - sysProxyCache.at < SYS_PROXY_TTL) return sysProxyCache.value
  let value = null
  if (process.platform === 'win32') {
    const text = await runRegQuery()
    value = parseSystemProxyValues(parseRegValues(text))
  }
  sysProxyCache = { at: now, value }
  return value
}

export function clearSystemProxyCache() {
  sysProxyCache = { at: 0, value: null }
}

// 返回该 URL 实际应使用的代理（null 表示直连）
export async function resolveProxyFor(url, settings) {
  let host = ''
  try { host = new URL(url).hostname } catch { return null }
  if (isBilibiliHost(host)) return null
  const s = settings || {}
  if (s.proxyMode === 'direct') return null
  if (s.proxyMode === 'custom') return String(s.proxyUrl || '').trim() || null
  // system
  return await systemProxy()
}

function parseProxy(proxyUrl) {
  let u
  try { u = new URL(proxyUrl) } catch { throw new Error('代理地址无效：' + proxyUrl) }
  const proto = u.protocol.toLowerCase()
  if (proto.startsWith('socks')) {
    throw new Error('当前代理是 SOCKS 协议，原生请求暂不支持；请把代理设置为 HTTP 代理或切换为直连')
  }
  if (proto !== 'http:' && proto !== 'https:') throw new Error('不支持的代理协议：' + proto)
  const port = u.port ? Number(u.port) : (proto === 'https:' ? 443 : 80)
  let auth = ''
  if (u.username || u.password) {
    auth = 'Basic ' + Buffer.from(`${decodeURIComponent(u.username)}:${decodeURIComponent(u.password)}`).toString('base64')
  }
  return { protocol: proto, host: u.hostname, port, auth }
}

function makeHeaders(raw) {
  const headers = raw && typeof raw === 'object' ? raw : {}
  const out = {}
  for (const [k, v] of Object.entries(headers)) {
    if (v !== undefined && v !== null) out[k] = String(v)
  }
  return out
}

function makeResponse(status, statusText, rawHeaders, body) {
  const headerObj = {
    get(name) {
      const key = String(name).toLowerCase()
      for (const [k, v] of Object.entries(rawHeaders)) {
        if (k.toLowerCase() === key) return Array.isArray(v) ? v.join(', ') : (v == null ? null : String(v))
      }
      return null
    },
    getSetCookie() {
      const v = rawHeaders['set-cookie']
      if (!v) return []
      return Array.isArray(v) ? v : [v]
    },
  }
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: statusText || '',
    headers: headerObj,
    url: '',
    _body: body,
    async text() { return body.toString('utf8') },
    async json() { return JSON.parse(body.toString('utf8')) },
    async arrayBuffer() { return body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) },
    async buffer() { return body },
  }
}

function requestOnce(targetUrl, opts) {
  return new Promise((resolve, reject) => {
    const proxy = parseProxy(opts.proxyUrl)
    const isHttpsTarget = targetUrl.protocol === 'https:'
    const targetPort = targetUrl.port ? Number(targetUrl.port) : (isHttpsTarget ? 443 : 80)
    const method = (opts.method || 'GET').toUpperCase()
    const headers = makeHeaders(opts.headers)
    if (!('host' in headers) && !('Host' in headers)) headers.Host = targetUrl.host
    headers.Connection = 'close'
    const body = opts.body === undefined || opts.body === null ? null : (Buffer.isBuffer(opts.body) ? opts.body : Buffer.from(String(opts.body)))
    if (body) headers['Content-Length'] = String(body.length)
    let settled = false
    let activeReq = null
    let activeSocket = null
    const finish = (fn, val) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (opts.signal) opts.signal.removeEventListener('abort', onAbort)
      fn(val)
    }
    const fail = (err) => finish(reject, err instanceof Error ? err : new Error(String(err)))
    const onAbort = () => {
      try { activeReq && activeReq.destroy() } catch { /* ignore */ }
      try { activeSocket && activeSocket.destroy() } catch { /* ignore */ }
      fail(new Error('请求已取消'))
    }
    const timer = setTimeout(() => {
      try { activeReq && activeReq.destroy() } catch { /* ignore */ }
      try { activeSocket && activeSocket.destroy() } catch { /* ignore */ }
      fail(new Error('请求超时'))
    }, opts.timeoutMs || 20000)
    if (timer.unref) timer.unref()
    if (opts.signal) {
      if (opts.signal.aborted) { onAbort(); return }
      opts.signal.addEventListener('abort', onAbort, { once: true })
    }

    const proxyMod = proxy.protocol === 'https:' ? https : http
    const proxyAuthHeaders = proxy.auth ? { 'Proxy-Authorization': proxy.auth } : {}

    const readResponse = (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => {
        const buf = Buffer.concat(chunks)
        const resp = makeResponse(res.statusCode || 0, res.statusMessage || '', res.headers || {}, buf)
        resp.url = opts.url || ''
        finish(resolve, resp)
      })
      res.on('error', fail)
    }

    try {
      if (isHttpsTarget) {
        // HTTPS：先向代理发 CONNECT，建立到目标的 TLS 隧道
        activeReq = proxyMod.request({
          host: proxy.host,
          port: proxy.port,
          method: 'CONNECT',
          path: `${targetUrl.hostname}:${targetPort}`,
          headers: { Host: `${targetUrl.hostname}:${targetPort}`, ...proxyAuthHeaders },
          agent: false,
        })
        activeReq.on('connect', (connectRes, socket) => {
          activeSocket = socket
          if (connectRes.statusCode !== 200) {
            socket.destroy()
            fail(new Error(`代理 CONNECT 失败：HTTP ${connectRes.statusCode}`))
            return
          }
          const tlsSocket = tls.connect({ socket, servername: targetUrl.hostname })
          activeSocket = tlsSocket
          tlsSocket.on('error', (err) => fail(new Error(`代理隧道 TLS 握手失败：${err.message}`)))
          tlsSocket.once('secureConnect', () => {
            const realReq = https.request({
              host: targetUrl.hostname,
              port: targetPort,
              path: (targetUrl.pathname || '/') + (targetUrl.search || ''),
              method,
              headers,
              agent: false,
              createConnection: () => tlsSocket,
            })
            activeReq = realReq
            realReq.on('response', readResponse)
            realReq.on('error', fail)
            if (body) realReq.write(body)
            realReq.end()
          })
        })
        activeReq.on('error', fail)
        activeReq.end()
      } else {
        // HTTP：经代理普通转发（请求行使用绝对 URL）
        activeReq = proxyMod.request({
          host: proxy.host,
          port: proxy.port,
          method,
          path: targetUrl.href,
          headers: { ...headers, ...proxyAuthHeaders },
          agent: false,
        })
        activeReq.on('response', readResponse)
        activeReq.on('error', fail)
        if (body) activeReq.write(body)
        activeReq.end()
      }
    } catch (err) {
      fail(err)
    }
  })
}

// 经指定代理请求，支持重定向跟随
export async function proxyRequest(rawUrl, opts) {
  let current = new URL(rawUrl)
  let method = (opts.method || 'GET').toUpperCase()
  let body = opts.body
  const headers = makeHeaders(opts.headers)
  const maxHops = opts.followRedirects === false ? 0 : (opts.maxRedirects ?? 5)
  for (let hop = 0; ; hop++) {
    const res = await requestOnce(current, { ...opts, method, body, headers, url: current.href })
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get('location')
      if (!loc || hop >= maxHops) return res
      const next = new URL(loc, current)
      if (next.hostname !== current.hostname) {
        delete headers.host
        delete headers.Host
      }
      if (next.hostname !== current.hostname) { /* 保留显式 Host 会造成错误 */ }
      current = next
      if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === 'POST')) {
        method = 'GET'
        body = undefined
        delete headers['Content-Length']
        delete headers['content-length']
      }
      continue
    }
    return res
  }
}

// 规范化比较两个代理地址是否指向同一个代理（协议/主机/端口/认证一致）
function sameProxy(a, b) {
  try {
    const norm = (raw) => {
      let s = String(raw || '').trim()
      if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'http://' + s
      const u = new URL(s)
      const port = u.port || (u.protocol === 'https:' ? '443' : '80')
      return `${u.protocol}//${u.username}:${u.password}@${u.hostname.toLowerCase()}:${port}`
    }
    return norm(a) === norm(b)
  } catch {
    return false
  }
}

// Node 全局 fetch 是否已由环境代理接管，且其代理与我们解析到的代理是同一个。
// 这时直接使用内置 fetch（流式、压缩、重定向都更可靠），避免自实现 CONNECT 的兼容问题。
function envProxyHandles(proxyUrl) {
  if (process.env.NODE_USE_ENV_PROXY !== '1') return false
  const raw = process.env.HTTPS_PROXY || process.env.HTTP_PROXY || process.env.https_proxy || process.env.http_proxy || ''
  if (!raw) return false
  return sameProxy(raw, proxyUrl)
}

// 按设置选择代理的 fetch（直连走原生全局 fetch，代理走自实现）
export async function siteFetch(url, opts = {}) {
  const settings = opts.settings
  const proxyUrl = await resolveProxyFor(url, settings)
  const method = (opts.method || 'GET').toUpperCase()
  const headers = makeHeaders(opts.headers)
  const timeoutMs = opts.timeoutMs || 20000
  if (!proxyUrl || envProxyHandles(proxyUrl)) {
    const signals = []
    if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
      const t = AbortSignal.timeout(timeoutMs)
      signals.push(t)
    }
    if (opts.signal) signals.push(opts.signal)
    let signal
    if (signals.length === 1) signal = signals[0]
    else if (signals.length > 1) signal = AbortSignal.any(signals)
    const init = { method, headers: { ...headers }, signal, redirect: opts.followRedirects === false ? 'manual' : 'follow' }
    if (opts.body !== undefined && opts.body !== null && method !== 'GET' && method !== 'HEAD') init.body = opts.body
    try {
      return await fetch(url, init)
    } catch (err) {
      if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        const e = new Error('请求超时')
        e.code = 'ETIMEDOUT'
        throw e
      }
      throw err
    }
  }
  return await proxyRequest(url, {
    method,
    headers,
    body: opts.body,
    proxyUrl,
    timeoutMs,
    signal: opts.signal,
    followRedirects: opts.followRedirects,
    maxRedirects: opts.maxRedirects,
  })
}

export async function siteFetchJson(url, opts = {}) {
  const res = await siteFetch(url, opts)
  const text = await res.text()
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText || ''}`.trim())
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('服务器返回的内容不是合法 JSON')
  }
}

export async function siteFetchText(url, opts = {}) {
  const res = await siteFetch(url, opts)
  const text = await res.text()
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}`)
    err.status = res.status
    err.body = text
    throw err
  }
  return text
}

// ---------------------------------------------------------------------------
// 流式下载（Hanime 直链用）：写入 <dest>.part，成功后改名，失败清理
// ---------------------------------------------------------------------------
function requestStreamOnce(targetUrl, opts) {
  return new Promise((resolve, reject) => {
    const proxy = parseProxy(opts.proxyUrl)
    const isHttpsTarget = targetUrl.protocol === 'https:'
    const targetPort = targetUrl.port ? Number(targetUrl.port) : (isHttpsTarget ? 443 : 80)
    const method = (opts.method || 'GET').toUpperCase()
    const headers = makeHeaders(opts.headers)
    if (!('host' in headers) && !('Host' in headers)) headers.Host = targetUrl.host
    headers.Connection = 'close'
    let settled = false
    let activeReq = null
    let activeSocket = null
    const finish = (fn, val) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      fn(val)
    }
    const fail = (err) => finish(reject, err instanceof Error ? err : new Error(String(err)))
    const timer = setTimeout(() => {
      try { activeReq && activeReq.destroy() } catch { /* ignore */ }
      try { activeSocket && activeSocket.destroy() } catch { /* ignore */ }
      fail(new Error('请求超时'))
    }, opts.timeoutMs || 20000)
    if (timer.unref) timer.unref()
    const onResponse = (res) => finish(resolve, res)
    const proxyMod = proxy.protocol === 'https:' ? https : http
    const proxyAuthHeaders = proxy.auth ? { 'Proxy-Authorization': proxy.auth } : {}
    try {
      if (isHttpsTarget) {
        activeReq = proxyMod.request({
          host: proxy.host,
          port: proxy.port,
          method: 'CONNECT',
          path: `${targetUrl.hostname}:${targetPort}`,
          headers: { Host: `${targetUrl.hostname}:${targetPort}`, ...proxyAuthHeaders },
          agent: false,
        })
        activeReq.on('connect', (connectRes, socket) => {
          activeSocket = socket
          if (connectRes.statusCode !== 200) {
            socket.destroy()
            fail(new Error(`代理 CONNECT 失败：HTTP ${connectRes.statusCode}`))
            return
          }
          const tlsSocket = tls.connect({ socket, servername: targetUrl.hostname })
          activeSocket = tlsSocket
          tlsSocket.on('error', (err) => fail(new Error(`代理隧道 TLS 握手失败：${err.message}`)))
          tlsSocket.once('secureConnect', () => {
            const realReq = https.request({
              host: targetUrl.hostname,
              port: targetPort,
              path: (targetUrl.pathname || '/') + (targetUrl.search || ''),
              method,
              headers,
              agent: false,
              createConnection: () => tlsSocket,
            })
            activeReq = realReq
            realReq.on('response', onResponse)
            realReq.on('error', fail)
            realReq.end()
          })
        })
        activeReq.on('error', fail)
        activeReq.end()
      } else {
        activeReq = proxyMod.request({
          host: proxy.host,
          port: proxy.port,
          method,
          path: targetUrl.href,
          headers: { ...headers, ...proxyAuthHeaders },
          agent: false,
        })
        activeReq.on('response', onResponse)
        activeReq.on('error', fail)
        activeReq.end()
      }
    } catch (err) {
      fail(err)
    }
  })
}

async function pipeNodeStreamToFile(stream, filePath, opts) {
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(filePath)
    let bytes = 0
    let settled = false
    let onAbort = null
    const fail = (err) => {
      if (settled) return
      settled = true
      try { out.destroy() } catch { /* ignore */ }
      try { stream.destroy() } catch { /* ignore */ }
      if (opts.signal && onAbort) opts.signal.removeEventListener('abort', onAbort)
      reject(err instanceof Error ? err : new Error(String(err)))
    }
    onAbort = () => fail(new Error('已取消'))
    if (opts.signal) {
      if (opts.signal.aborted) { fail(new Error('已取消')); return }
      opts.signal.addEventListener('abort', onAbort, { once: true })
    }
    stream.on('data', (c) => {
      bytes += c.length
      if (opts.onProgress) { try { opts.onProgress({ bytes, total: opts.total || 0 }) } catch { /* ignore */ } }
    })
    stream.on('error', (err) => fail(err))
    out.on('error', (err) => fail(err))
    out.on('finish', () => {
      if (settled) return
      settled = true
      if (opts.signal && onAbort) opts.signal.removeEventListener('abort', onAbort)
      resolve({ bytes })
    })
    stream.pipe(out)
  })
}

async function pipeWebStreamToFile(body, filePath, opts) {
  const out = fs.createWriteStream(filePath)
  let bytes = 0
  const onAbort = () => { try { out.destroy(new Error('已取消')) } catch { /* ignore */ } }
  try {
    if (opts.signal) {
      if (opts.signal.aborted) throw new Error('已取消')
      opts.signal.addEventListener('abort', onAbort, { once: true })
    }
    try {
      for await (const chunk of body) {
        if (opts.signal && opts.signal.aborted) throw new Error('已取消')
        const buf = Buffer.from(chunk)
        bytes += buf.length
        if (!out.write(buf)) {
          // 背压等待：drain 后移除临时 error 监听，避免每个 chunk 累积 once('error') 监听器
          await new Promise((res, rej) => {
            const onDrain = () => { out.removeListener('error', onErr); res() }
            const onErr = (e) => { out.removeListener('drain', onDrain); rej(e) }
            out.once('drain', onDrain)
            out.once('error', onErr)
          })
        }
        if (opts.onProgress) { try { opts.onProgress({ bytes, total: opts.total || 0 }) } catch { /* ignore */ } }
      }
    } finally {
      if (opts.signal) opts.signal.removeEventListener('abort', onAbort)
    }
    await new Promise((res, rej) => out.end((err) => { if (err) rej(err); else res() }))
    return bytes
  } catch (err) {
    try { out.destroy() } catch { /* ignore */ }
    throw err
  }
}

export async function streamDownload(rawUrl, destPath, opts = {}) {
  const settings = opts.settings || {}
  const proxyUrl = await resolveProxyFor(rawUrl, settings)
  const part = destPath + '.part'
  fs.mkdirSync(path.dirname(destPath), { recursive: true })
  try {
    let bytes = 0
    if (!proxyUrl || envProxyHandles(proxyUrl)) {
      const signals = []
      if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) signals.push(AbortSignal.timeout(opts.timeoutMs || 600000))
      if (opts.signal) signals.push(opts.signal)
      const signal = signals.length === 1 ? signals[0] : signals.length > 1 ? AbortSignal.any(signals) : undefined
      let res
      try {
        res = await fetch(rawUrl, { method: 'GET', headers: makeHeaders(opts.headers), signal, redirect: 'follow' })
      } catch (err) {
        if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) throw new Error('请求超时')
        throw err
      }
      if (!res.ok) throw new Error(`下载失败：服务器返回 HTTP ${res.status}`)
      const total = Number(res.headers.get('content-length')) || 0
      if (!res.body) throw new Error('下载失败：服务器未返回内容')
      bytes = await pipeWebStreamToFile(res.body, part, { ...opts, total })
    } else {
      let current = new URL(rawUrl)
      let res = null
      for (let hop = 0; hop <= 5; hop++) {
        res = await requestStreamOnce(current, { ...opts, proxyUrl, headers: opts.headers || {} })
        const status = res.statusCode || 0
        if ([301, 302, 303, 307, 308].includes(status)) {
          const loc = res.headers.location
          res.resume()
          if (!loc) throw new Error(`下载失败：服务器返回 HTTP ${status}`)
          current = new URL(loc, current)
          continue
        }
        break
      }
      const status = res && res.statusCode ? res.statusCode : 0
      if (!res || status < 200 || status >= 300) {
        if (res) res.resume()
        throw new Error(`下载失败：服务器返回 HTTP ${status}`)
      }
      const total = Number(res.headers['content-length']) || 0
      await pipeNodeStreamToFile(res, part, { ...opts, total })
      bytes = fs.statSync(part).size
    }
    try { fs.renameSync(part, destPath) } catch (err) {
      throw new Error(`保存文件失败：${err && err.message ? err.message : err}`)
    }
    return { bytes: fs.statSync(destPath).size }
  } catch (err) {
    try { if (fs.existsSync(part)) fs.unlinkSync(part) } catch { /* ignore */ }
    throw err
  }
}
