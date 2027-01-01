// dsh-dreamcatcher 宿主入口：注册 RPC 与 SSE 路由
import { getApp, releaseApp } from './src/host/app.js'
import * as ug from './src/host/ugreen.js'

export const inject = ['webServer']

export const RPC_PATH = '/api/dsh-dreamcatcher/rpc'
export const EVENTS_PATH = '/api/dsh-dreamcatcher/events'
export const STREAM_PATH = '/api/dsh-dreamcatcher/stream'

let activeRefs = 0

function runDispose(handle) {
  if (!handle) return
  try {
    if (typeof handle === 'function') handle()
    else if (typeof handle.dispose === 'function') handle.dispose()
    else if (typeof handle.close === 'function') handle.close()
  } catch {
    // 清理失败不影响后续清理
  }
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    if (req.readableEnded) { resolve(''); return }
    const chunks = []
    let total = 0
    let done = false
    const finish = (fn, value) => { if (done) return; done = true; fn(value) }
    req.on('data', (chunk) => {
      if (done) return
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      total += buf.length
      if (total > limit) {
        finish(reject, new Error('请求体过大'))
        try { req.destroy() } catch { /* ignore */ }
        return
      }
      chunks.push(buf)
    })
    req.on('end', () => finish(resolve, Buffer.concat(chunks).toString('utf8')))
    req.on('error', (err) => finish(reject, err))
    req.on('aborted', () => finish(reject, new Error('请求已中断')))
  })
}

function sendJson(res, status, body, extraHeaders) {
  if (!res || res.writableEnded) return
  try {
    const payload = JSON.stringify(body)
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(extraHeaders || {}),
    })
    res.end(payload)
  } catch {
    try { res.end() } catch { /* ignore */ }
  }
}

export function createRpcHandler(app) {
  return async function rpcHandler(req, res) {
    const method = String((req && req.method) || 'GET').toUpperCase()
    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: { message: '仅支持 POST 请求' } }, { Allow: 'POST' })
      return
    }
    let raw
    try {
      raw = await readBody(req, 1024 * 1024)
    } catch (err) {
      sendJson(res, 400, { ok: false, error: { message: err && err.message ? String(err.message) : '读取请求体失败' } })
      return
    }
    let payload
    try {
      payload = JSON.parse(raw)
    } catch {
      sendJson(res, 400, { ok: false, error: { message: '请求体不是合法的 JSON' } })
      return
    }
    let result
    try {
      result = await app.rpc(payload)
    } catch (err) {
      result = { ok: false, error: { message: err && err.message ? String(err.message) : '未知错误' } }
    }
    sendJson(res, 200, result)
  }
}

export function createEventsHandler(app) {
  return function eventsHandler(req, res) {
    const method = String((req && req.method) || 'GET').toUpperCase()
    if (method !== 'GET') {
      sendJson(res, 405, { ok: false, error: { message: '仅支持 GET 请求' } }, { Allow: 'GET' })
      return
    }
    try {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      })
      if (req.socket) {
        try { req.socket.setTimeout(0) } catch { /* ignore */ }
        try { req.socket.setNoDelay(true) } catch { /* ignore */ }
        try { req.socket.setKeepAlive(true) } catch { /* ignore */ }
      }
      res.write(': connected\n\n')
      if (typeof res.flushHeaders === 'function') res.flushHeaders()
      app.addSseClient(res)
      req.on('close', () => {
        app.sseClients.delete(res)
        try { if (!res.writableEnded) res.end() } catch { /* ignore */ }
      })
    } catch {
      try { res.end() } catch { /* ignore */ }
    }
  }
}

export function apply(ctx) {
  const app = getApp()
  const webServer = ctx && ctx.webServer
  if (!webServer || typeof webServer.register !== 'function') {
    throw new Error('webServer 服务不可用，无法注册捕梦网路由')
  }
  activeRefs += 1
  const disposers = []
  const cleanup = () => {
    for (const d of disposers.splice(0)) runDispose(d)
    activeRefs = Math.max(0, activeRefs - 1)
    if (activeRefs === 0) releaseApp()
  }
  try {
    disposers.push(webServer.register({ kind: 'exact', path: RPC_PATH, handler: createRpcHandler(app) }))
    disposers.push(webServer.register({ kind: 'exact', path: EVENTS_PATH, handler: createEventsHandler(app) }))
    disposers.push(webServer.register({ kind: 'exact', path: STREAM_PATH, handler: createStreamHandler(app) }))
  } catch (err) {
    cleanup()
    throw err
  }
  if (typeof ctx.effect === 'function') {
    ctx.effect(() => cleanup)
  }
  return { dispose: cleanup }
}

// 绿联云媒体流：把 NAS 上的视频/音频/图片通过 GET /stream?path=... 转发给浏览器，支持 Range。
export function createStreamHandler(app) {
  return async function streamHandler(req, res) {
    const method = String((req && req.method) || 'GET').toUpperCase()
    if (method !== 'GET' && method !== 'HEAD') {
      sendJson(res, 405, { ok: false, error: { message: '仅支持 GET 或 HEAD 请求' } }, { Allow: 'GET, HEAD' })
      return
    }
    let file = ''
    try {
      const u = new URL(String(req.url || ''), 'http://localhost')
      file = u.searchParams.get('path') || ''
    } catch {
      sendJson(res, 400, { ok: false, error: { message: '请求地址无效' } })
      return
    }
    if (!file) {
      sendJson(res, 400, { ok: false, error: { message: '缺少 path 参数' } })
      return
    }
    let up
    try {
      up = await ug.openFileStream(app.paths, file, {
        method,
        range: req.headers && req.headers.range,
      })
    } catch (err) {
      const message = err && err.message ? String(err.message) : '读取云端文件失败'
      const status = /没有填写绿联云账号|登录已失效|还没有填写/.test(message) ? 401 : 502
      sendJson(res, status, { ok: false, error: { message } })
      return
    }
    const stream = up.stream
    try {
      const headers = {}
      for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag']) {
        if (up.headers && up.headers[k] !== undefined) headers[k] = up.headers[k]
      }
      const mime = typeof ug.mediaMime === 'function' ? ug.mediaMime(file) : ''
      if (!headers['content-type'] || /application\/octet-stream|text\/plain/i.test(String(headers['content-type']))) {
        if (mime) headers['content-type'] = mime
      }
      if (!headers['content-type']) headers['content-type'] = 'application/octet-stream'
      if (!headers['accept-ranges']) headers['accept-ranges'] = 'bytes'
      headers['cache-control'] = 'no-store'
      let status = up.status
      if (method === 'HEAD' && !(req.headers && req.headers.range)) {
        // 上游用 GET + Range 0-0 探测；无 Range 的 HEAD 应返回 200 与完整文件长度
        const m = /\/(\d+)\s*$/.exec(String((up.headers && up.headers['content-range']) || ''))
        if (m) {
          status = 200
          headers['content-length'] = m[1]
          delete headers['content-range']
        }
      }
      res.writeHead(status, headers)
      if (method === 'HEAD') {
        try { stream.destroy() } catch { /* ignore */ }
        res.end()
        return
      }
      res.on('close', () => {
        try { if (!stream.destroyed) stream.destroy() } catch { /* ignore */ }
      })
      stream.on('error', () => {
        try { res.destroy() } catch { /* ignore */ }
      })
      stream.pipe(res)
    } catch {
      try { stream.destroy() } catch { /* ignore */ }
      try { if (!res.headersSent) sendJson(res, 502, { ok: false, error: { message: '视频流出错' } }); else res.destroy() } catch { /* ignore */ }
    }
  }
}

export default { inject, apply }
