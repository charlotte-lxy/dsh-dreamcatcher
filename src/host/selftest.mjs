// 宿主侧自测：node src/host/selftest.mjs
// 使用系统临时目录下的随机 HOME，不触碰真实数据目录；可在无网络环境运行
// （设置 SELFTEST_SKIP_NETWORK=1 跳过依赖外网的 update:check 与 importCookies 验证）。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import crypto from 'node:crypto'

const HOME = path.join(os.tmpdir(), 'dsh-dc-selftest-' + crypto.randomBytes(6).toString('hex'))
process.env.DSH_DREAMCATCHER_HOME = HOME
const skipNetwork = process.env.SELFTEST_SKIP_NETWORK === '1'

let passedGroups = 0
function ok(label) {
  passedGroups++
  console.log(`  ✓ ${label}`)
}

const { getApp, releaseApp, detectSite, compareVersions } = await import('./app.js')
const { ensureDirs } = await import('./store.js')
const { readCookieJar } = await import('./auth.js')
const { loadSubscriptions, saveSubscriptions } = await import('./subscriptions.js')
const { mixinKey } = await import('./bilibili.js')
const plugin = await import('../../index.js')

let server = null
let ac = null
let appRef = null

try {
  // 1. 根入口导出
  assert.equal(typeof plugin.apply, 'function')
  assert.ok(Array.isArray(plugin.inject))
  assert.ok(plugin.inject.includes('webServer'))
  assert.equal(plugin.RPC_PATH, '/api/dsh-dreamcatcher/rpc')
  assert.equal(plugin.EVENTS_PATH, '/api/dsh-dreamcatcher/events')
  ok('index.js 导出 apply / inject=[webServer] / 路由路径常量')

  // 2. 首次启动建目录
  const paths = ensureDirs()
  assert.equal(paths.home, HOME)
  for (const sub of ['data', 'downloads', 'bin', 'tmp', 'logs']) {
    assert.ok(fs.existsSync(path.join(HOME, sub)), `缺少子目录 ${sub}`)
  }
  ok('首次启动自动创建 data/downloads/bin/tmp/logs')

  // 3. app:version
  const app = getApp()
  appRef = app
  let r = await app.rpc({ channel: 'app:version' })
  assert.equal(r.ok, true)
  assert.equal(typeof r.result.version, 'string')
  assert.ok(r.result.version.length > 0)
  assert.equal(r.result.dataDir, HOME)
  assert.equal(typeof r.result.downloadDir, 'string')
  assert.ok(fs.existsSync(r.result.downloadDir))
  assert.equal(typeof r.result.engines.ytdlp, 'boolean')
  assert.equal(typeof r.result.engines.ffmpeg, 'boolean')
  assert.equal(typeof r.result.engines.ytdlpPath, 'string')
  assert.equal(typeof r.result.engines.ffmpegPath, 'string')
  ok('app:version 返回 version/dataDir/downloadDir/engines')

  // 3.1 WBI 签名密钥（回归 0.2.4 订阅 -403）：
  // 之前 img_url 与 sub_url 直接拼接后只取末段 32 位 subKey 当密钥（未重排），导致签名无效
  assert.equal(
    mixinKey('https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png', 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png'),
    'ea1db124af3c7062474693fa704f4ff8',
  )
  assert.throws(() => mixinKey('https://i0.hdslb.com/bfs/wbi/short.png', ''), /签名数据异常/)
  ok('WBI mixinKey：标准测试向量一致，密钥数据不足时明确报错')

  // 3.5 搜索记录：single/up 分类保存、去重、删除与非法类型校验
  r = await app.rpc({ channel: 'history:list' })
  assert.equal(r.ok, true)
  assert.deepEqual(r.result, { single: [], up: [] })
  r = await app.rpc({ channel: 'history:add', args: { type: 'single', url: ' https://www.bilibili.com/video/BV1GJ411x7h7 ' } })
  assert.equal(r.ok, true)
  assert.deepEqual(r.result.items.map((x) => x.url), ['https://www.bilibili.com/video/BV1GJ411x7h7'])
  r = await app.rpc({ channel: 'history:add', args: { type: 'up', url: 'https://space.bilibili.com/777536' } })
  assert.equal(r.ok, true)
  r = await app.rpc({ channel: 'history:add', args: { type: 'single', url: 'https://www.bilibili.com/video/BV1GJ411x7h7' } })
  assert.equal(r.ok, true)
  assert.equal(r.result.items.length, 1)
  r = await app.rpc({ channel: 'history:add', args: { type: 'single', url: 'https://www.bilibili.com/video/BV1xx411c7mD' } })
  assert.equal(r.ok, true)
  assert.equal(r.result.items[0].url, 'https://www.bilibili.com/video/BV1xx411c7mD')
  assert.equal(r.result.items.length, 2)
  // 带结果摘要（标题 / BV 号 / 缩略图 / 上次解析结果）的搜索记录
  r = await app.rpc({ channel: 'history:add', args: {
    type: 'single',
    url: 'https://www.bilibili.com/video/BV1xx411c7mD',
    meta: { title: '测试视频', bvid: 'BV1xx411c7mD', thumb: 'https://i0.hdslb.com/a.jpg', probe: {
      site: 'bilibili', id: 'BV1xx411c7mD', title: '测试视频', duration: 12, thumbnail: 'https://i0.hdslb.com/a.jpg',
      formats: [{ height: 1080 }, { height: 720 }], tags: ['测试'], upowerExclusive: true, evil: 'x',
    } },
  } })
  assert.equal(r.ok, true)
  assert.equal(r.result.items[0].title, '测试视频')
  assert.equal(r.result.items[0].bvid, 'BV1xx411c7mD')
  assert.equal(r.result.items[0].thumb, 'https://i0.hdslb.com/a.jpg')
  assert.equal(r.result.items[0].probe.duration, 12)
  assert.equal(r.result.items[0].probe.formats.length, 2)
  assert.equal(r.result.items[0].probe.formats[0].height, 1080)
  assert.equal(r.result.items[0].probe.evil, undefined)
  // 再次只刷新排序（不带 meta）时保留缓存
  r = await app.rpc({ channel: 'history:add', args: { type: 'single', url: 'https://www.bilibili.com/video/BV1xx411c7mD' } })
  assert.equal(r.result.items[0].title, '测试视频')
  assert.equal(r.result.items[0].probe.duration, 12)
  r = await app.rpc({ channel: 'history:add', args: { type: 'single', url: 'https://www.bilibili.com/video/BV1GJ411x7h7' } })
  assert.equal(r.result.items[0].probe, undefined)
  // UP 主记录缓存视频列表，并以最新视频的标题/BV号/缩略图作为摘要
  r = await app.rpc({ channel: 'history:add', args: { type: 'up', url: 'https://space.bilibili.com/777536', meta: {
    name: '测试UP', data: { mid: 777536, author: '测试UP', total: 2, videos: [
      { id: 'BV1aa411c7aa', title: '最新视频', thumb: 'https://i0.hdslb.com/b.jpg', duration: 30, created: 200 },
      { id: 'BV1bb411c7bb', title: '旧视频', created: 100 },
    ] },
  } } })
  assert.equal(r.ok, true)
  assert.equal(r.result.items[0].name, '测试UP')
  assert.equal(r.result.items[0].bvid, 'BV1aa411c7aa')
  assert.equal(r.result.items[0].thumb, 'https://i0.hdslb.com/b.jpg')
  assert.equal(r.result.items[0].data.videos.length, 2)
  assert.equal(r.result.items[0].data.videos[1].title, '旧视频')
  r = await app.rpc({ channel: 'history:list' })
  assert.equal(r.result.single.length, 2)
  assert.equal(r.result.up.length, 1)
  assert.equal(r.result.single.find((x) => x.url.includes('BV1xx411c7mD')).probe.duration, 12)
  assert.equal(r.result.up[0].data.videos[0].id, 'BV1aa411c7aa')
  r = await app.rpc({ channel: 'history:remove', args: { type: 'single', url: 'https://www.bilibili.com/video/BV1xx411c7mD' } })
  assert.equal(r.ok, true)
  assert.deepEqual(r.result.items.map((x) => x.url), ['https://www.bilibili.com/video/BV1GJ411x7h7'])
  r = await app.rpc({ channel: 'history:add', args: { type: 'bogus', url: 'x' } })
  assert.equal(r.ok, false)
  assert.match(r.error.message, /single 或 up/)
  r = await app.rpc({ channel: 'history:add', args: { type: 'single', url: '   ' } })
  assert.equal(r.ok, false)
  assert.match(r.error.message, /缺少搜索内容/)
  ok('history：single/up 分类保存、去重、有序、删除、非法类型校验与结果摘要缓存')

  // 4. settings:get 默认值
  r = await app.rpc({ channel: 'settings:get' })
  assert.equal(r.ok, true)
  const defaults = { ...r.result }
  assert.equal(typeof defaults.sharedTags, 'object')
  assert.equal(defaults.sharedTags.dir, '')
  assert.equal(defaults.sharedTags.fileName, 'shared-tags.json')
  assert.equal(defaults.sharedTags.syncIntervalSec, 60)
  assert.equal(defaults.sharedTags.enabled, false)
  assert.equal(typeof defaults.sharedTags.deviceId, 'string')
  assert.equal(typeof defaults.sharedTags.deviceName, 'string')
  delete defaults.sharedTags
  assert.deepEqual(defaults, {
    proxyMode: 'system',
    proxyUrl: '',
    downloadDir: '',
    concurrency: 2,
    maxSpeed: 0,
    subAutoCheck: false,
    subCheckInterval: 60,
  })
  ok('settings:get 默认设置正确')

  // 5. settings:set clamp + 持久化
  r = await app.rpc({
    channel: 'settings:set',
    args: { concurrency: 99, maxSpeed: 123, subCheckInterval: 1, proxyMode: 'direct', proxyUrl: 'http://127.0.0.1:7890' },
  })
  assert.equal(r.ok, true)
  assert.equal(r.result.concurrency, 10)
  assert.equal(r.result.maxSpeed, 123)
  assert.equal(r.result.subCheckInterval, 5)
  assert.equal(r.result.proxyMode, 'direct')
  assert.equal(r.result.proxyUrl, 'http://127.0.0.1:7890')

  r = await app.rpc({ channel: 'settings:set', args: { concurrency: 0, maxSpeed: -5, subCheckInterval: 99999 } })
  assert.equal(r.ok, true)
  assert.equal(r.result.concurrency, 1)
  assert.equal(r.result.maxSpeed, 0)
  assert.equal(r.result.subCheckInterval, 1440)

  // 重新读取，确认已落盘
  r = await app.rpc({ channel: 'settings:get' })
  assert.equal(r.result.concurrency, 1)
  assert.equal(r.result.subCheckInterval, 1440)
  assert.equal(r.result.proxyMode, 'direct')

  // 非法值报错
  r = await app.rpc({ channel: 'settings:set', args: { proxyMode: 'bogus' } })
  assert.equal(r.ok, false)
  assert.ok(r.error.message.length > 0)
  r = await app.rpc({ channel: 'settings:set', args: { concurrency: 'abc' } })
  assert.equal(r.ok, false)
  assert.ok(r.error.message.length > 0)
  r = await app.rpc({ channel: 'settings:set', args: { proxyUrl: 'not-a-proxy' } })
  assert.equal(r.ok, false)
  assert.ok(r.error.message.length > 0)

  // 恢复默认
  r = await app.rpc({
    channel: 'settings:set',
    args: { concurrency: 2, maxSpeed: 0, subCheckInterval: 60, proxyMode: 'system', proxyUrl: '' },
  })
  assert.equal(r.ok, true)
  assert.equal(r.result.proxyMode, 'system')
  assert.equal(r.result.proxyUrl, '')
  ok('settings:set 校验/clamp/持久化/非法值报错')

  // 6. 纯逻辑频道
  r = await app.rpc({ channel: 'tasks:list' })
  assert.equal(r.ok, true)
  assert.ok(Array.isArray(r.result))
  assert.equal(r.result.length, 0)
  ok('tasks:list 返回空数组')

  r = await app.rpc({ channel: 'files:list' })
  assert.equal(r.ok, true)
  assert.equal(typeof r.result.root, 'string')
  assert.ok(Array.isArray(r.result.files))
  assert.equal(r.result.files.length, 0)
  ok('files:list 返回 {root, files}')

  r = await app.rpc({ channel: 'subs:list' })
  assert.equal(r.ok, true)
  assert.ok(Array.isArray(r.result))
  assert.equal(r.result.length, 0)
  ok('subs:list 返回空数组')

  r = await app.rpc({ channel: 'folders:list', args: { path: HOME } })
  assert.equal(r.ok, true)
  assert.ok(Array.isArray(r.result.folders))
  const names = r.result.folders.map((f) => f.name)
  assert.ok(names.includes('downloads'))
  assert.ok(names.includes('data'))
  ok('folders:list 列出子目录')

  r = await app.rpc({ channel: 'tags:tagAll' })
  assert.equal(r.ok, true)
  for (const k of ['total', 'targets', 'tagged', 'empty', 'failed', 'already', 'unrecognized']) {
    assert.equal(typeof r.result[k], 'number', `tags:tagAll 缺少计数字段 ${k}`)
  }
  assert.equal(r.result.total, 0)
  ok('tags:tagAll 空目录返回计数结构')

  // 自动标签治理：tags:apply（改名 / 合并 / 删除 / 规范化）
  const dl = path.join(HOME, 'downloads')
  const autoStore = {
    [path.join(dl, 'a.mp4')]: { site: 'bilibili', id: 'BV1aa411c7aa', tags: ['中字', 'vlog', ' VLOG ', '番剧'], fetchedAt: 1 },
    [path.join(dl, 'b.mp4')]: { site: 'bilibili', id: 'BV1bb411c7bb', tags: ['ＶＬＯＧ', '番剧', '中文字幕'], fetchedAt: 1 },
  }
  fs.writeFileSync(paths.tagsFile, JSON.stringify(autoStore))
  const tagsOf = (store, name) => Object.entries(store).find(([k]) => k.endsWith(name))[1].tags
  r = await app.rpc({ channel: 'tags:apply', args: { op: { type: 'normalize' } } })
  assert.equal(r.ok, true)
  assert.equal(r.result.changed, true)
  const afterNorm = JSON.parse(fs.readFileSync(paths.tagsFile, 'utf8'))
  assert.deepEqual(tagsOf(afterNorm, 'a.mp4'), ['中文字幕', 'vlog', '番剧'], '规范化：别名折叠、全半角与大小写统一、去重')
  assert.deepEqual(tagsOf(afterNorm, 'b.mp4'), ['VLOG', '番剧', '中文字幕'])
  ok('tags:apply normalize：别名折叠 + 全半角/大小写统一 + 去重')

  r = await app.rpc({ channel: 'tags:apply', args: { op: { type: 'normalize' } } })
  assert.equal(r.ok, true)
  assert.equal(r.result.changed, false, '已规范的库再次规范化不产生变更')
  r = await app.rpc({ channel: 'tags:apply', args: { op: { type: 'renameTag', from: '番剧', to: '动漫' } } })
  assert.equal(r.ok, true)
  assert.equal(r.result.affectedFiles, 2)
  r = await app.rpc({ channel: 'tags:apply', args: { op: { type: 'renameTag', from: '动漫', to: 'vlog' } } })
  assert.equal(r.ok, false)
  assert.match(r.error.message, /已存在标签/)
  ok('tags:apply renameTag：全库改名；目标名已存在时拒绝并提示合并')

  r = await app.rpc({ channel: 'tags:apply', args: { op: { type: 'mergeTags', from: ['动漫', 'VLOG'], to: 'vlog' } } })
  assert.equal(r.ok, true)
  assert.equal(r.result.changed, true)
  const afterMerge = JSON.parse(fs.readFileSync(paths.tagsFile, 'utf8'))
  assert.deepEqual(tagsOf(afterMerge, 'a.mp4'), ['中文字幕', 'vlog'], '合并后源标签被替换并与目标去重')
  assert.deepEqual(tagsOf(afterMerge, 'b.mp4'), ['vlog', '中文字幕'])
  r = await app.rpc({ channel: 'tags:apply', args: { op: { type: 'deleteTag', name: 'vlog' } } })
  assert.equal(r.ok, true)
  const afterDel = JSON.parse(fs.readFileSync(paths.tagsFile, 'utf8'))
  assert.deepEqual(tagsOf(afterDel, 'a.mp4'), ['中文字幕'])
  assert.deepEqual(tagsOf(afterDel, 'b.mp4'), ['中文字幕'], '删除标签只移除标签，保留文件条目')
  r = await app.rpc({ channel: 'tags:apply', args: { op: { type: 'bogus' } } })
  assert.equal(r.ok, false)
  ok('tags:apply mergeTags / deleteTag：跨文件合并去重、删除保留文件条目、未知操作报错')

  // P2：多选批量打标（attachTags / detachTags）与资源页筛选字段（site / duration）
  r = await app.rpc({ channel: 'tags:apply', args: { op: { type: 'attachTags', paths: [path.join(dl, 'a.mp4'), path.join(dl, 'b.mp4')], tags: ['精选', '精选', ' 合集 '] } } })
  assert.equal(r.ok, true)
  assert.equal(r.result.changed, true)
  assert.equal(r.result.affectedFiles, 2)
  const afterAttach = JSON.parse(fs.readFileSync(paths.tagsFile, 'utf8'))
  assert.deepEqual(tagsOf(afterAttach, 'a.mp4'), ['中文字幕', '精选', '合集'])
  assert.deepEqual(tagsOf(afterAttach, 'b.mp4'), ['中文字幕', '精选', '合集'])
  r = await app.rpc({ channel: 'tags:apply', args: { op: { type: 'attachTags', paths: [path.join(dl, 'a.mp4')], tags: ['精选'] } } })
  assert.equal(r.ok, true)
  assert.equal(r.result.changed, false, '已存在的标签不重复写入')
  r = await app.rpc({ channel: 'tags:apply', args: { op: { type: 'detachTags', paths: [path.join(dl, 'a.mp4')], tags: ['精选'] } } })
  assert.equal(r.ok, true)
  assert.equal(r.result.affectedFiles, 1)
  const afterDetach = JSON.parse(fs.readFileSync(paths.tagsFile, 'utf8'))
  assert.deepEqual(tagsOf(afterDetach, 'a.mp4'), ['中文字幕', '合集'])
  assert.deepEqual(tagsOf(afterDetach, 'b.mp4'), ['中文字幕', '精选', '合集'], '移除只影响选中的文件')
  r = await app.rpc({ channel: 'tags:apply', args: { op: { type: 'attachTags', paths: [path.join(dl, 'a.mp4')], tags: [] } } })
  assert.equal(r.ok, false)
  r = await app.rpc({ channel: 'tags:apply', args: { op: { type: 'detachTags', paths: [], tags: ['精选'] } } })
  assert.equal(r.ok, false)
  ok('tags:apply attachTags / detachTags：批量添加去重、移除仅影响选中文件、空参数拒绝')

  const cFile = path.join(dl, 'c.mp4')
  const dFile = path.join(dl, 'd.mp4')
  fs.writeFileSync(cFile, Buffer.from('x'))
  fs.writeFileSync(dFile, Buffer.from('x'))
  fs.writeFileSync(paths.historyFile, JSON.stringify([
    { id: 'h1', filename: 'c.mp4', site: 'bilibili', duration: 1300 },
    { id: 'h2', filename: 'd.mp4', site: 'youtube', duration: 7200 },
  ]))
  const storeWithC = JSON.parse(fs.readFileSync(paths.tagsFile, 'utf8'))
  storeWithC[path.resolve(cFile)] = { site: 'hanime', id: '999', tags: ['精选'], fetchedAt: 1 }
  fs.writeFileSync(paths.tagsFile, JSON.stringify(storeWithC))
  r = await app.rpc({ channel: 'files:list' })
  assert.equal(r.ok, true)
  const cInfo = r.result.files.find((f) => f.name === 'c.mp4')
  const dInfo = r.result.files.find((f) => f.name === 'd.mp4')
  assert.ok(cInfo && dInfo, 'files:list 应列出 c.mp4 与 d.mp4')
  assert.equal(cInfo.site, 'hanime', '自动标签条目的站点优先')
  assert.equal(cInfo.duration, 1300, '时长来自下载历史')
  assert.equal(dInfo.site, 'youtube', '无自动标签条目时回退到下载历史的站点')
  assert.equal(dInfo.duration, 7200)
  ok('files:list 输出 site 与 duration（自动标签条目优先、下载历史回退）')

  // 7. 认证
  r = await app.rpc({ channel: 'auth:status' })
  assert.equal(r.ok, true)
  assert.equal(r.result.loggedIn, false)
  ok('auth:status 无 cookie 时 loggedIn=false')

  r = await app.rpc({ channel: 'auth:importCookies', args: { cookie: 'bili_jct=abc' } })
  assert.equal(r.ok, false)
  assert.match(r.error.message, /SESSDATA/)
  ok('auth:importCookies 缺 SESSDATA 报错')

  if (!skipNetwork) {
    r = await app.rpc({
      channel: 'auth:importCookies',
      args: { cookie: 'SESSDATA=demo; bili_jct=xyz; DedeUserID=123; DedeUserID__ckMd5=m' },
    })
    assert.equal(r.ok, true)
    assert.equal(typeof r.result.loggedIn, 'boolean')
    const jar = readCookieJar(paths)
    assert.ok(jar.some((c) => c.name === 'SESSDATA' && c.value === 'demo'))
    assert.ok(jar.some((c) => c.name === 'bili_jct' && c.value === 'xyz'))
    ok('auth:importCookies 写入 Netscape cookie 文件')

    r = await app.rpc({ channel: 'auth:logout' })
    assert.equal(r.ok, true)
    assert.equal(r.result.ok, true)
    assert.equal(fs.existsSync(paths.cookieFile), false)
    r = await app.rpc({ channel: 'auth:status' })
    assert.equal(r.result.loggedIn, false)
    ok('auth:logout 删除 cookie 文件')
  } else {
    console.log('  - 跳过依赖外网的 auth:importCookies 成功路径（SELFTEST_SKIP_NETWORK=1）')
  }

  // 8. update:check（容忍网络失败）
  if (!skipNetwork) {
    r = await app.rpc({ channel: 'update:check' })
    assert.equal(r.ok, true)
    assert.equal(typeof r.result.current, 'string')
    assert.equal(typeof r.result.hasUpdate, 'boolean')
    assert.ok(r.result.latest === null || typeof r.result.latest === 'string')
    if (r.result.error) assert.equal(typeof r.result.error, 'string')
    else console.log(`  - update:check 最新版本：${r.result.latest}`)
    ok('update:check 返回检查结构（网络失败也返回 error 字段）')
  } else {
    console.log('  - 跳过 update:check（SELFTEST_SKIP_NETWORK=1）')
  }

  // 9. 参数校验与纯函数
  r = await app.rpc({ channel: 'no:such' })
  assert.equal(r.ok, false)
  assert.match(r.error.message, /未知频道/)
  r = await app.rpc({ channel: 'video:probe', args: {} })
  assert.equal(r.ok, false)
  assert.ok(r.error.message.length > 0)
  r = await app.rpc({ channel: 'video:probe', args: { url: 'not a url' } })
  assert.equal(r.ok, false)
  r = await app.rpc({ channel: 'video:probe', args: { url: 'https://space.bilibili.com/12345/video' } })
  assert.equal(r.ok, false)
  assert.ok(/UP 主空间/.test(r.error.message))
  r = await app.rpc({ channel: 'video:cancel', args: { id: 'nope' } })
  assert.equal(r.ok, false)
  assert.ok(r.error.message.length > 0)
  r = await app.rpc({ channel: 'tasks:list', args: [] })
  assert.equal(r.ok, false)
  r = await app.rpc({ channel: 'subs:settings', args: { key: 'x:up:1', name: 'abc' } })
  assert.equal(r.ok, false)
  assert.ok(r.error.message.length > 0)
  ok('非法参数 / 未知频道 / 缺 key 均返回 ok:false 与中文 message')

  // 订阅设置与删除（离线，不触发网络）
  const subList = loadSubscriptions(paths)
  assert.ok(Array.isArray(subList))
  subList.push({
    key: 'bilibili:up:1',
    site: 'bilibili',
    type: 'up',
    mid: '1',
    url: 'https://space.bilibili.com/1',
    name: '测试 UP 主',
    face: '',
    filter: 'all',
    latestOnly: false,
    autoDownload: false,
    ignored: [],
    updates: [],
    addedAt: Date.now(),
    lastCheckAt: null,
    lastCount: 0,
    lastMissing: 0,
  })
  saveSubscriptions(paths, subList)
  r = await app.rpc({ channel: 'subs:list' })
  assert.equal(r.ok, true)
  assert.equal(r.result.length, 1)
  assert.equal(r.result[0].key, 'bilibili:up:1')

  r = await app.rpc({ channel: 'subs:settings', args: { key: 'bilibili:up:1', name: 'a'.repeat(61) } })
  assert.equal(r.ok, false)
  assert.match(r.error.message, /60/)
  r = await app.rpc({ channel: 'subs:settings', args: { key: 'bilibili:up:1', filter: 'bogus' } })
  assert.equal(r.ok, false)
  r = await app.rpc({
    channel: 'subs:settings',
    args: { key: 'bilibili:up:1', name: '新名字', filter: 'normal', latestOnly: true, autoDownload: true },
  })
  assert.equal(r.ok, true)
  assert.equal(r.result.name, '新名字')
  assert.equal(r.result.filter, 'normal')
  assert.equal(r.result.latestOnly, true)
  assert.equal(r.result.autoDownload, true)
  ok('subs:settings 校验 name≤60 / filter 并保存设置')

  // P2：订阅级固定标签（下载完成后自动附加；规范化并校验）
  r = await app.rpc({ channel: 'subs:settings', args: { key: 'bilibili:up:1', fixedTags: [' 精选 ', '精选', '中字', '合集', 'a'.repeat(50)] } })
  assert.equal(r.ok, true)
  assert.deepEqual(r.result.fixedTags, ['精选', '中文字幕', '合集', 'a'.repeat(40)], '固定标签规范化、去重、别名折叠并截断')
  r = await app.rpc({ channel: 'subs:settings', args: { key: 'bilibili:up:1', fixedTags: 'x' } })
  assert.equal(r.ok, false)
  assert.match(r.error.message, /字符串数组/)
  ok('subs:settings fixedTags：规范化去重、长度截断、非数组拒绝')

  r = await app.rpc({ channel: 'subs:ignore', args: { key: 'bilibili:up:1', ids: ['BV1xx411c7mD'] } })
  assert.equal(r.ok, true)
  assert.ok(Array.isArray(r.result.ignored))
  assert.ok(r.result.ignored.some((x) => x.id === 'BV1xx411c7mD'))
  assert.equal(typeof r.result.ignored[0].ignoredAt, 'number')
  ok('subs:ignore 写入 ignored 条目（无缓存数据时以 id 兜底）')

  r = await app.rpc({ channel: 'subs:remove', args: { key: 'bilibili:up:1' } })
  assert.equal(r.ok, true)
  assert.equal(r.result.ok, true)
  r = await app.rpc({ channel: 'subs:list' })
  assert.equal(r.result.length, 0)
  ok('subs:remove 删除订阅（不删除文件）')

  assert.equal(detectSite('https://www.bilibili.com/video/BV1xx411c7mD'), 'bilibili')
  assert.equal(detectSite('https://b23.tv/abc'), 'bilibili')
  assert.equal(detectSite('https://hanime1.me/watch?v=123'), 'hanime')
  assert.equal(detectSite('https://www.youtube.com/watch?v=abc'), 'youtube')
  assert.equal(detectSite('https://example.com/x'), 'other')
  assert.equal(compareVersions('0.2.0', '0.1.0'), 1)
  assert.equal(compareVersions('0.1.0', '0.1.0'), 0)
  assert.equal(compareVersions('0.1.0', 'v0.2.0'), -1)
  ok('detectSite / compareVersions 纯函数')

  // 10. mock ctx 验证路由注册与 HTTP 契约
  const registrations = []
  const teardowns = []
  const mockCtx = {
    webServer: {
      register(def) {
        registrations.push(def)
        return () => { def.disposed = true }
      },
    },
    effect(fn) {
      const t = fn()
      assert.equal(typeof t, 'function')
      teardowns.push(t)
    },
  }
  plugin.apply(mockCtx)
  assert.equal(registrations.length, 3)
  const rpcDef = registrations.find((d) => d.path === '/api/dsh-dreamcatcher/rpc')
  const evDef = registrations.find((d) => d.path === '/api/dsh-dreamcatcher/events')
  const streamDef = registrations.find((d) => d.path === '/api/dsh-dreamcatcher/stream')
  assert.ok(rpcDef && evDef && streamDef)
  for (const d of registrations) {
    assert.equal(d.kind, 'exact')
    assert.equal(typeof d.handler, 'function')
  }
  assert.equal(app.rpc({ channel: 'app:version' }) instanceof Promise, true)
  assert.equal(getApp(), app)
  ok('mock ctx：register 恰好 3 次，含 rpc、events 与 stream，kind=exact，effect 注册 teardown')

  server = http.createServer((req, res) => {
    const pathname = (req.url || '').split('?')[0]
    if (pathname === '/api/dsh-dreamcatcher/rpc') return rpcDef.handler(req, res)
    if (pathname === '/api/dsh-dreamcatcher/events') return evDef.handler(req, res)
    if (pathname === '/api/dsh-dreamcatcher/stream') return streamDef.handler(req, res)
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('not found')
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`

  let resp = await fetch(base + '/api/dsh-dreamcatcher/rpc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ channel: 'app:version', args: {} }),
  })
  assert.equal(resp.status, 200)
  let json = await resp.json()
  assert.equal(json.ok, true)
  assert.equal(json.result.dataDir, HOME)
  ok('HTTP POST /rpc：合法请求返回 200 {ok:true,result}')

  resp = await fetch(base + '/api/dsh-dreamcatcher/rpc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{not json',
  })
  assert.equal(resp.status, 400)
  json = await resp.json()
  assert.equal(json.ok, false)
  assert.ok(json.error.message.length > 0)
  ok('HTTP POST /rpc：非法 JSON 返回 400 + ok:false')

  resp = await fetch(base + '/api/dsh-dreamcatcher/rpc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ channel: 'video:cancel', args: { id: 'nope' } }),
  })
  assert.equal(resp.status, 200)
  json = await resp.json()
  assert.equal(json.ok, false)
  assert.ok(json.error.message.length > 0)
  ok('HTTP POST /rpc：业务错误返回 200 + ok:false')

  resp = await fetch(base + '/api/dsh-dreamcatcher/rpc')
  assert.equal(resp.status, 405)
  await resp.text()
  ok('HTTP GET /rpc：返回 405')

  // 云视频流：缺 path 返回 400；未配置绿联云账号返回 401（不会真的访问 NAS）
  resp = await fetch(base + '/api/dsh-dreamcatcher/stream')
  assert.equal(resp.status, 400)
  json = await resp.json()
  assert.equal(json.ok, false)
  assert.ok(/path/.test(json.error.message))
  resp = await fetch(base + '/api/dsh-dreamcatcher/stream?path=' + encodeURIComponent('/volume1/影音库/示例.mp4'), {
    headers: { Range: 'bytes=0-99' },
  })
  assert.equal(resp.status, 401)
  json = await resp.json()
  assert.equal(json.ok, false)
  assert.ok(/填写绿联云/.test(json.error.message), '实际提示：' + json.error.message)
  ok('HTTP GET /stream：缺 path 返回 400；未配置绿联云账号返回 401')

  // SSE
  ac = new AbortController()
  resp = await fetch(base + '/api/dsh-dreamcatcher/events', {
    signal: ac.signal,
    headers: { Accept: 'text/event-stream' },
  })
  assert.equal(resp.status, 200)
  assert.ok(String(resp.headers.get('content-type') || '').startsWith('text/event-stream'))
  const reader = resp.body.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  async function readUntil(needle, timeoutMs = 4000) {
    const deadline = Date.now() + timeoutMs
    while (!buf.includes(needle)) {
      if (Date.now() > deadline) throw new Error('SSE 读取超时，等待：' + needle + '，已收到：' + JSON.stringify(buf))
      const { value, done } = await reader.read()
      if (done) break
      buf += decoder.decode(value, { stream: true })
    }
    return buf
  }
  await readUntil(': connected')
  assert.ok(buf.includes(': connected'))
  app.broadcast('subs', [{ key: 'demo' }])
  await readUntil('data: ')
  assert.ok(buf.includes('"channel":"subs"'))
  assert.ok(buf.includes('"key":"demo"'))
  ok('HTTP GET /events：SSE 连接即发 : connected，broadcast 推送 data: <JSON>')

  ac.abort()
  try { await reader.cancel() } catch { /* ignore */ }
  ac = null

  // teardown
  for (const t of teardowns.splice(0)) t()
  assert.ok(registrations.every((d) => d.disposed))
  ok('teardown：调用 webServer 返回的 dispose 释放路由')

  // 释放后再次 apply 应得到新实例（模块级单例状态一致）
  const registrations2 = []
  const teardowns2 = []
  const ctx2 = {
    webServer: { register(def) { registrations2.push(def); return () => {} } },
    effect(fn) { teardowns2.push(fn()) },
  }
  plugin.apply(ctx2)
  const app2 = getApp()
  assert.notEqual(app2, app)
  assert.equal(typeof app2.rpc, 'function')
  assert.equal((await app2.rpc({ channel: 'app:version' })).ok, true)
  for (const t of teardowns2) t()
  ok('dispose 后重新 apply：单例重建且频道可用')

  console.log(`\n全部通过（${passedGroups} 组断言）`)
} catch (err) {
  console.error('\n✗ 自测失败：', err && err.stack ? err.stack : err)
  try { console.error('已收到的 SSE 缓冲：', 'n/a') } catch { /* ignore */ }
  process.exitCode = 1
} finally {
  try { if (ac) ac.abort() } catch { /* ignore */ }
  if (server) {
    await new Promise((resolve) => {
      try {
        server.close(() => resolve())
        if (typeof server.closeAllConnections === 'function') server.closeAllConnections()
      } catch { resolve() }
      const t = setTimeout(resolve, 800)
      if (t.unref) t.unref()
    })
  }
  try { releaseApp() } catch { /* ignore */ }
  try { fs.rmSync(HOME, { recursive: true, force: true }) } catch { /* ignore */ }
}
