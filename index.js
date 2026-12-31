// dsh-dreamcatcher 宿主入口：注册 RPC 与 SSE 路由
import { getApp, releaseApp } from './src/host/app.js'

export const inject = ['webServer']

export const RPC_PATH = '/api/dsh-dreamcatcher/rpc'
export const EVENTS_PATH = '/api/dsh-dreamcatcher/events'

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
  } catch (err) {
    cleanup()
    throw err
  }
  if (typeof ctx.effect === 'function') {
    ctx.effect(() => cleanup)
  }
  return { dispose: cleanup }
}

export default { inject, apply }
