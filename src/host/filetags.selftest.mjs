// 共享文件标签：纯逻辑与 FileTagsService 同步行为测试（使用内存模拟的绿联云，不访问网络）
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { ensureDirs, loadSettings, applySettingsPatch, writeJsonAtomic } from './store.js'
import {
  SHARED_TAGS_SCHEMA, SHARED_TAGS_VERSION,
  canonicalPath, normalizeTarget, emptyStore, validateStore, parseStore,
  canonicalJson, applyOperation, FileTagsService,
} from './filetags.js'

const tmpHome = path.join(os.tmpdir(), 'dc-ft-selftest-' + crypto.randomBytes(4).toString('hex'))
process.env.DSH_DREAMCATCHER_HOME = tmpHome

let passed = 0
// 进程保持器：FileTagsService 的等待定时器是 unref 的，独立脚本需要自己保持事件循环
const keepAlive = setInterval(() => {}, 60000)
function ok(name) {
  passed++
  console.log('  ✓ ' + name)
}

const A = { deviceId: 'pc-aaaa', deviceName: '电脑A' }
const B = { deviceId: 'pc-bbbb', deviceName: '电脑B' }
const T0 = Date.parse('2027-01-01T00:00:00Z')

/* ---------------- 1. 路径与目标 ---------------- */
assert.equal(canonicalPath('\\volume1\\影音库\\DreamCatcherTags\\'), '/volume1/影音库/DreamCatcherTags')
assert.equal(canonicalPath('/volume1//影音库/影片A.mp4'), '/volume1/影音库/影片A.mp4')
assert.equal(canonicalPath('/volume1'), '/volume1')
assert.throws(() => canonicalPath(''), /不能为空/)
assert.throws(() => canonicalPath('/volume2/x'), /\/volume1\//)
assert.throws(() => canonicalPath('/volume1/../etc'), /不能包含/)
assert.throws(() => canonicalPath('/volume1/./x'), /不能包含/)
assert.throws(() => canonicalPath('relative/x'), /\/volume1\//)
ok('canonicalPath：规范化反斜杠/多余斜杠/尾部斜杠，拒绝非 /volume1 与 . ..')

assert.deepEqual(normalizeTarget({ kind: 'file', path: '/volume1/影音库/a.mp4', uid: 123 }), { kind: 'file', path: '/volume1/影音库/a.mp4', uid: null })
assert.deepEqual(normalizeTarget({ kind: 'directory', path: '/volume1/影音库/子目录/' }), { kind: 'directory', path: '/volume1/影音库/子目录', uid: null })
assert.throws(() => normalizeTarget({ kind: 'symlink', path: '/volume1/x' }), /目标类型无效/)
ok('normalizeTarget：kind 校验，路径规范化，uid 统一为 null')

/* ---------------- 2. 校验与解析 ---------------- */
const s0 = emptyStore()
assert.equal(s0.schema, SHARED_TAGS_SCHEMA)
assert.equal(s0.version, SHARED_TAGS_VERSION)
assert.equal(validateStore(s0).length, 0)
assert.deepEqual(parseStore(JSON.stringify(s0)), s0)

assert.ok(validateStore({ ...s0, schema: 'other' }).some((m) => /schema/.test(m)))
assert.ok(validateStore({ ...s0, version: 2 }).some((m) => /版本/.test(m)))
assert.ok(validateStore({ ...s0, revision: -1 }).some((m) => /revision/.test(m)))
assert.ok(validateStore({ ...s0, tags: [{ id: 'tag_1', name: 'a', color: 'red', createdAt: '2027-01-01T00:00:00.000Z', createdBy: 'x' }] }).some((m) => /颜色/.test(m)))
assert.ok(validateStore({ ...s0, assignments: [{ id: 'asg_1', tagId: 'nope', target: { kind: 'file', path: '/volume1/a' }, createdAt: '2027-01-01T00:00:00.000Z', createdBy: 'x' }] }).some((m) => /不存在的标签/.test(m)))
assert.ok(validateStore({ ...s0, assignments: [{ id: 'asg_1', tagId: 't', target: { kind: 'file', path: '/volume1/a' }, createdAt: '2027-01-01T00:00:00.000Z', createdBy: 'x' }], tags: [{ id: 't', name: 'a', color: '#112233', createdAt: '2027-01-01T00:00:00.000Z', createdBy: 'x' }] }).length === 0)

let corruptErr = null
try { parseStore('{not json') } catch (err) { corruptErr = err }
assert.ok(corruptErr && corruptErr.corrupt === true && corruptErr.text === '{not json')
corruptErr = null
try { parseStore(JSON.stringify({ ...s0, schema: 'bad' })) } catch (err) { corruptErr = err }
assert.ok(corruptErr && corruptErr.corrupt === true && /schema/.test(corruptErr.message))
corruptErr = null
try { parseStore('') } catch (err) { corruptErr = err }
assert.ok(corruptErr && corruptErr.corrupt === true)
ok('parseStore/validateStore：缺字段、非法颜色、悬空分配、坏 JSON 均判为损坏并带原文')

/* ---------------- 3. 纯逻辑操作 ---------------- */
// createTag
const s1 = applyOperation(s0, { type: 'createTag', name: '  经典  ', color: '#FF8800' }, A, T0)
assert.equal(s0.revision, 0, '输入不得被修改')
assert.equal(s1.revision, 1)
assert.equal(s1.tags.length, 1)
const tag1 = s1.tags[0]
assert.ok(tag1.id.startsWith('tag_'))
assert.equal(tag1.name, '经典')
assert.equal(tag1.color, '#ff8800')
assert.equal(tag1.createdBy, 'pc-aaaa')
assert.equal(tag1.deletedAt, null)
assert.equal(s1.deviceNames['pc-aaaa'], '电脑A')
assert.equal(s1.updatedBy, 'pc-aaaa')
assert.equal(s1.updatedAt, new Date(T0).toISOString())
assert.equal(validateStore(s1).length, 0)

assert.throws(() => applyOperation(s1, { type: 'createTag', name: '经典', color: '#000000' }, B, T0), /已存在同名标签/)
assert.equal(applyOperation(s1, { type: 'createTag', name: '经典', color: '#FF8800' }, B, T0, { replay: true }), s1, '重放同色同名视为幂等')
assert.throws(() => applyOperation(s1, { type: 'createTag', name: '经典', color: '#00ff00' }, B, T0, { replay: true }), /已存在同名标签/)
assert.throws(() => applyOperation(s1, { type: 'createTag', name: '', color: '#000000' }, B, T0), /名称不能为空/)
assert.throws(() => applyOperation(s1, { type: 'createTag', name: 'x'.repeat(41), color: '#000000' }, B, T0), /不能超过 40/)
assert.throws(() => applyOperation(s1, { type: 'createTag', name: 'ok', color: 'red' }, B, T0), /颜色无效/)
assert.throws(() => applyOperation(s1, { type: 'createTag', name: 'ok', color: '#000000' }, { deviceId: '' }, T0), /设备标识/)
ok('createTag：规范化、revision/updatedAt/updatedBy/deviceNames、同名冲突与重放幂等')

// 第二台设备添加标签
const s2 = applyOperation(s1, { type: 'createTag', name: '待看', color: '#22C55E' }, B, T0 + 1000)
assert.equal(s2.revision, 2)
assert.equal(s2.updatedBy, 'pc-bbbb')
assert.equal(s2.deviceNames['pc-bbbb'], '电脑B')
assert.equal(s2.deviceNames['pc-aaaa'], '电脑A')
const tag2 = s2.tags[1]
assert.equal(tag2.name, '待看')

// updateTag
let s3 = applyOperation(s2, { type: 'updateTag', id: tag1.id, name: ' 收藏 ', color: '#123456' }, A, T0 + 2000)
assert.equal(s3.tags[0].name, '收藏')
assert.equal(s3.tags[0].color, '#123456')
assert.equal(s3.tags[0].updatedAt, new Date(T0 + 2000).toISOString())
assert.equal(s3.revision, 3)
assert.equal(applyOperation(s3, { type: 'updateTag', id: tag1.id, name: '收藏', color: '#123456' }, B, T0 + 3000), s3, '无变化返回原引用')
assert.throws(() => applyOperation(s3, { type: 'updateTag', id: tag1.id, name: '待看' }, B, T0 + 3000), /已存在同名标签/)
assert.throws(() => applyOperation(s3, { type: 'updateTag', id: 'tag_missing', name: '新名' }, B, T0 + 3000), /不存在或已删除/)
assert.equal(applyOperation(s3, { type: 'updateTag', id: 'tag_missing', name: '新名' }, B, T0 + 3000, { replay: true }), s3)
ok('updateTag：改名/改色/重名冲突/无变化幂等')

// attachTag
const filePath = '/volume1/影音库/影片A.mp4'
let s4 = applyOperation(s3, { type: 'attachTag', tagId: tag1.id, target: { kind: 'file', path: filePath } }, A, T0 + 4000)
assert.equal(s4.revision, 4)
assert.equal(s4.assignments.length, 1)
const asg = s4.assignments[0]
assert.ok(asg.id.startsWith('asg_'))
assert.equal(asg.tagId, tag1.id)
assert.equal(asg.createdBy, 'pc-aaaa')
assert.deepEqual(asg.target, { kind: 'file', path: filePath, uid: null })
assert.equal(validateStore(s4).length, 0)
assert.equal(applyOperation(s4, { type: 'attachTag', tagId: tag1.id, target: { kind: 'file', path: '\\volume1\\影音库\\影片A.mp4' } }, B, T0 + 5000), s4, '同标签同文件重复附加幂等')
s4 = applyOperation(s4, { type: 'attachTag', tagId: tag2.id, target: { kind: 'file', path: filePath } }, A, T0 + 6000)
assert.equal(s4.assignments.length, 2)
assert.equal(s4.revision, 5)
s4 = applyOperation(s4, { type: 'attachTag', tagId: tag1.id, target: { kind: 'directory', path: '/volume1/影音库/子目录/' } }, A, T0 + 7000)
assert.equal(s4.assignments.length, 3)
assert.equal(s4.revision, 6)
assert.throws(() => applyOperation(s4, { type: 'attachTag', tagId: 'tag_missing', target: { kind: 'file', path: filePath } }, A, T0 + 8000), /不存在或已删除/)
ok('attachTag：文件/目录目标、重复附加幂等、悬空标签报错')

// 重复分配校验
const dupAssign = { ...s4, assignments: [...s4.assignments, { ...s4.assignments[0], id: 'asg_dup' }] }
assert.ok(validateStore(dupAssign).some((m) => /重复标签分配/.test(m)))

// detachTag
const s5 = applyOperation(s4, { type: 'detachTag', tagId: tag1.id, target: { kind: 'file', path: filePath } }, B, T0 + 9000)
assert.equal(s5.revision, 7)
assert.ok(s5.assignments.find((a) => a.tagId === tag1.id && a.target.kind === 'file').deletedAt)
assert.equal(applyOperation(s5, { type: 'detachTag', tagId: tag1.id, target: { kind: 'file', path: filePath } }, B, T0 + 9500), s5, '重复移除幂等')
assert.equal(applyOperation(s5, { type: 'detachTag', tagId: 'tag_missing', target: { kind: 'file', path: filePath } }, B, T0 + 9600), s5)
ok('detachTag：写入墓碑、重复移除幂等')

// deleteTag 级联
const s6 = applyOperation(s5, { type: 'deleteTag', id: tag2.id }, A, T0 + 10000)
assert.equal(s6.revision, 8)
const deadTag2 = s6.tags.find((t) => t.id === tag2.id)
assert.ok(deadTag2.deletedAt)
const asgTag2 = s6.assignments.filter((a) => a.tagId === tag2.id && !a.deletedAt)
assert.equal(asgTag2.length, 0, '删除标签应级联墓碑所有未删除分配')
assert.equal(applyOperation(s6, { type: 'deleteTag', id: tag2.id }, B, T0 + 11000, { replay: true }), s6, '重放删除幂等')
assert.throws(() => applyOperation(s6, { type: 'deleteTag', id: 'tag_missing' }, B, T0 + 12000), /不存在或已删除/)
assert.equal(validateStore(s6).length, 0)
// 删除后同名可重建
const s7 = applyOperation(s6, { type: 'createTag', name: '待看', color: '#22c55e' }, B, T0 + 13000)
assert.equal(s7.tags.filter((t) => !t.deletedAt && t.name === '待看').length, 1)
assert.notEqual(s7.tags[s7.tags.length - 1].id, tag2.id, '重建标签使用新 id')
assert.throws(() => applyOperation(s7, { type: 'bogus' }, A, T0 + 14000), /未知的标签操作/)
ok('deleteTag：墓碑+级联、幂等、删除后同名可重建、未知操作报错')

// mergeTags：把多个源标签合并到目标标签
let mg = applyOperation(s0, { type: 'createTag', name: '中文字幕', color: '#112233' }, A, T0)
const mgTarget = mg.tags[0].id
mg = applyOperation(mg, { type: 'createTag', name: '中字', color: '#445566' }, A, T0 + 100)
const mgSrc1 = mg.tags[1].id
mg = applyOperation(mg, { type: 'createTag', name: '字幕', color: '#778899' }, A, T0 + 200)
const mgSrc2 = mg.tags[2].id
const mgF1 = { kind: 'file', path: '/volume1/影音库/m1.mp4' }
const mgF2 = { kind: 'file', path: '/volume1/影音库/m2.mp4' }
mg = applyOperation(mg, { type: 'attachTag', tagId: mgSrc1, target: mgF1 }, A, T0 + 300)
mg = applyOperation(mg, { type: 'attachTag', tagId: mgSrc1, target: mgF2 }, A, T0 + 400)
mg = applyOperation(mg, { type: 'attachTag', tagId: mgTarget, target: mgF1 }, A, T0 + 500)
mg = applyOperation(mg, { type: 'attachTag', tagId: mgSrc2, target: { kind: 'directory', path: '/volume1/影音库/子目录' } }, A, T0 + 600)
const mgRev = mg.revision
const mgMerged = applyOperation(mg, { type: 'mergeTags', targetId: mgTarget, sourceIds: [mgSrc1, mgSrc2] }, B, T0 + 700)
assert.equal(mgMerged.revision, mgRev + 1)
assert.equal(mgMerged.tags.find((t) => t.id === mgTarget).name, '中文字幕')
assert.equal(mgMerged.tags.find((t) => t.id === mgTarget).deletedAt, null)
assert.ok(mgMerged.tags.find((t) => t.id === mgSrc1).deletedAt)
assert.equal(mgMerged.tags.find((t) => t.id === mgSrc1).mergedInto, mgTarget)
assert.ok(mgMerged.tags.find((t) => t.id === mgSrc2).deletedAt)
assert.equal(mgMerged.tags.find((t) => t.id === mgSrc2).mergedInto, mgTarget)
const mgLive = mgMerged.assignments.filter((a) => !a.deletedAt)
assert.equal(mgLive.filter((a) => a.tagId === mgTarget && a.target.kind === 'file' && a.target.path === mgF1.path).length, 1, '目标已有同一分配时不重复')
assert.equal(mgLive.filter((a) => a.tagId === mgSrc1).length, 0, '源标签不再有活动分配')
assert.equal(mgLive.filter((a) => a.tagId === mgTarget && a.target.kind === 'file' && a.target.path === mgF2.path).length, 1, '其余文件分配改挂到目标')
assert.equal(mgLive.filter((a) => a.tagId === mgTarget && a.target.kind === 'directory').length, 1, '目录分配同样改挂')
assert.equal(validateStore(mgMerged).length, 0)
assert.equal(applyOperation(mgMerged, { type: 'mergeTags', targetId: mgTarget, sourceIds: [mgSrc1, mgSrc2] }, B, T0 + 800), mgMerged, '重放同一次合并返回原引用')
assert.equal(applyOperation(mgMerged, { type: 'mergeTags', targetId: mgTarget, sourceIds: [mgSrc1] }, B, T0 + 900), mgMerged, '只重放已合并的源也返回原引用')
assert.throws(() => applyOperation(mgMerged, { type: 'mergeTags', targetId: mgTarget, sourceIds: [mgTarget] }, B, T0 + 1000), /源标签不能与目标标签相同/)
assert.throws(() => applyOperation(mgMerged, { type: 'mergeTags', targetId: 'tag_missing', sourceIds: [mgSrc1] }, B, T0 + 1100), /目标标签不存在或已删除/)
assert.throws(() => applyOperation(mgMerged, { type: 'mergeTags', targetId: mgTarget, sourceIds: ['tag_missing'] }, B, T0 + 1200), /源标签不存在/)
assert.throws(() => applyOperation(mgMerged, { type: 'mergeTags', targetId: mgTarget, sourceIds: [] }, B, T0 + 1300), /请至少选择一个要合并的源标签/)
const mgRebuilt = applyOperation(mgMerged, { type: 'createTag', name: '中字', color: '#445566' }, B, T0 + 1400)
assert.equal(mgRebuilt.tags.filter((t) => !t.deletedAt && t.name === '中字').length, 1)
ok('mergeTags：分配改挂+去重、源标签墓碑并记录 mergedInto、重放幂等、校验错误')

// canonicalJson 键序无关
assert.equal(canonicalJson({ b: 1, a: { y: 2, x: 1 } }), canonicalJson({ a: { x: 1, y: 2 }, b: 1 }))
assert.notEqual(canonicalJson({ a: 1 }), canonicalJson({ a: 2 }))
ok('canonicalJson：对象键序无关的稳定比较')

/* ---------------- 4. FileTagsService（模拟绿联云） ---------------- */
const paths = ensureDirs()
const DIR = '/volume1/影音库/DreamCatcherTags'
const FILE = DIR + '/shared-tags.json'

function makeMock() {
  const remote = {}
  const state = { uploads: 0, hook: null, configured: true }
  const ug = {
    publicConfig: () => ({ username: 'tester', local: 'http://nas.local', remote: '', endpoint: 'local', hasPassword: true }),
    configured: () => state.configured,
    listDir: async (_paths, dir) => {
      const files = []
      for (const [p, text] of Object.entries(remote)) {
        if (p !== null && p.startsWith(dir + '/') && text !== null) {
          files.push({ name: path.posix.basename(p), path: p, size: Buffer.byteLength(text), mtime: 0 })
        }
      }
      return { path: dir, dirs: [], files }
    },
    downloadText: async (_paths, p) => {
      const t = remote[p]
      if (t === null || t === undefined) throw new Error('文件不存在')
      return t
    },
    uploadFile: async (_paths, localFile, dir) => {
      state.uploads++
      const name = path.basename(localFile)
      const key = dir.replace(/\/+$/, '') + '/' + name
      const content = fs.readFileSync(localFile, 'utf8')
      remote[key] = content
      if (state.hook) state.hook(key, content, state.uploads)
      return { bytes: Buffer.byteLength(content) }
    },
  }
  return { ug, remote, state }
}

writeJsonAtomic(paths.settingsFile, applySettingsPatch(loadSettings(paths), {
  sharedTags: { dir: DIR, enabled: true },
}))

const mock = makeMock()
const events = []
const svc = new FileTagsService(paths, mock.ug, { onState: (s) => events.push(s) })

const st0 = svc.getState()
assert.equal(st0.configured, true)
assert.equal(st0.config.dir, DIR)
assert.equal(st0.config.enabled, true)
assert.equal(st0.config.fileName, 'shared-tags.json')
assert.ok(st0.config.deviceId.startsWith('pc-'))
assert.equal(st0.store, null)
assert.equal(st0.sync.state, 'idle')

// 空远端 → 空库
let st = await svc.syncNow()
assert.equal(st.sync.state, 'synced')
assert.equal(st.store.revision, 0)
assert.deepEqual(st.store.tags, [])
assert.equal(st.store.schema, SHARED_TAGS_SCHEMA)
assert.ok(typeof st.sync.lastSyncAt === 'string')
ok('FileTagsService.syncNow：远端无 shared-tags.json 时得到合法空库')

// 创建标签 → 乐观立即返回，后台自动上传并校验
st = await svc.mutate({ type: 'createTag', name: '经典', color: '#4f8cff' })
assert.equal(st.sync.state, 'syncing', '乐观更新：不等 NAS，调用立即返回 syncing')
assert.equal(st.store.revision, 1, '乐观更新：本地快照已包含新标签')
assert.equal(st.store.tags.length, 1)
assert.equal(st.store.tags[0].name, '经典')
await svc.whenIdle()
st = svc.getState()
assert.equal(st.sync.state, 'synced')
const remoteText1 = mock.remote[FILE]
assert.ok(typeof remoteText1 === 'string')
const remoteStore1 = parseStore(remoteText1)
assert.equal(remoteStore1.revision, 1)
assert.equal(remoteStore1.tags[0].id, st.store.tags[0].id)
assert.equal(remoteStore1.updatedBy, st.config.deviceId)
assert.equal(remoteStore1.deviceNames[st.config.deviceId], st.config.deviceName)
ok('mutate createTag：写入 NAS 文件、revision 递增、deviceNames 记录本机')

// 附加标签
st = await svc.mutate({ type: 'attachTag', tagId: st.store.tags[0].id, target: { kind: 'file', path: '/volume1/影音库/电影.mp4' } })
assert.equal(st.store.assignments.length, 1, '乐观更新：本地立即出现标签分配')
await svc.whenIdle()
st = svc.getState()
assert.equal(st.sync.state, 'synced')
assert.equal(st.store.revision, 2)
assert.equal(st.store.assignments.length, 1)
assert.equal(parseStore(mock.remote[FILE]).revision, 2)
ok('mutate attachTag：分配写入并校验成功')

// 第二个实例（模拟重启/另一台设备）重新同步应读到
const svc2 = new FileTagsService(paths, mock.ug)
const st2 = await svc2.syncNow()
assert.equal(st2.store.revision, 2)
assert.equal(st2.store.tags.length, 1)
assert.equal(st2.store.assignments.length, 1)
assert.equal(st2.store.assignments[0].target.path, '/volume1/影音库/电影.mp4')
ok('新实例 syncNow：从 NAS 重新下载并看到之前创建的标签')

// 损坏保护
const goodText = mock.remote[FILE]
mock.remote[FILE] = '{not json at all'
await assert.rejects(svc.syncNow(), /损坏/)
st = svc.getState()
assert.equal(st.sync.state, 'corrupt')
assert.equal(st.corrupt, true)
assert.match(st.sync.error, /损坏/)
assert.equal(mock.remote[FILE], '{not json at all', '损坏文件不得被覆盖')
await assert.rejects(svc.mutate({ type: 'createTag', name: '不应写入', color: '#ff0000' }), /损坏/)
assert.equal(mock.remote[FILE], '{not json at all', '损坏状态下不得写入/覆盖远端文件')
assert.equal(svc.getState().pending, null)
const exported = svc.exportCorrupt()
assert.equal(fs.readFileSync(exported.path, 'utf8'), '{not json at all')
ok('损坏保护：sync/mutate 报错且不覆盖 remote，可导出原始损坏内容')

// 恢复合法内容后可再次同步
mock.remote[FILE] = goodText
st = await svc.syncNow()
assert.equal(st.sync.state, 'synced')
assert.equal(st.corrupt, false)
assert.equal(st.store.revision, 2)
ok('合法文件恢复后 syncNow 恢复为 synced')

// 冲突重放：第一次上传后，另一台设备抢先写入
const baseForConflict = parseStore(mock.remote[FILE])
const otherStore = applyOperation(baseForConflict, { type: 'createTag', name: '对方标签', color: '#ef4444' }, B, Date.now() + 100)
let fired = false
mock.state.hook = () => {
  if (!fired) {
    fired = true
    mock.remote[FILE] = JSON.stringify(otherStore)
  }
}
const uploadsBefore = mock.state.uploads
st = await svc.mutate({ type: 'createTag', name: '我的标签', color: '#4f8cff' })
await svc.whenIdle()
st = svc.getState()
assert.equal(fired, true)
assert.equal(mock.state.uploads - uploadsBefore, 2, '冲突后应重读并重放一次')
const namesAfter = st.store.tags.filter((t) => !t.deletedAt).map((t) => t.name).sort()
assert.deepEqual(namesAfter, ['对方标签', '经典', '我的标签'].sort())
assert.equal(parseStore(mock.remote[FILE]).revision, st.store.revision)
ok('冲突重放：第一次校验失败后重读最新库并重放操作，双方修改均保留')

// 连续 3 次校验失败 → 保留待重试操作
const noiseBase = parseStore(mock.remote[FILE])
let noise = 0
mock.state.hook = () => {
  noise++
  // 模拟“我们的写入被其它设备的最新版本覆盖”：远端始终不带“失败标签”
  const withNoise = applyOperation(noiseBase, { type: 'createTag', name: '干扰' + noise, color: '#06b6d4' }, B, Date.now() + noise)
  mock.remote[FILE] = JSON.stringify(withNoise)
}
const uploadsBeforeFail = mock.state.uploads
st = await svc.mutate({ type: 'createTag', name: '失败标签', color: '#f59e0b' })
assert.ok(st.store.tags.some((t) => !t.deletedAt && t.name === '失败标签'), '乐观更新：先在本地展示')
await svc.whenIdle()
assert.equal(mock.state.uploads - uploadsBeforeFail, 3, '最多尝试 3 次')
st = svc.getState()
assert.equal(st.sync.state, 'error')
assert.ok(st.pending && st.pending.type === 'createTag' && st.pending.name === '失败标签')
assert.equal(parseStore(mock.remote[FILE]).tags.some((t) => t.name === '失败标签'), false)
ok('3 次校验失败：状态 error、保留 pending 操作、不把未确认的修改当作成功')

// 重试
mock.state.hook = null
st = await svc.retryPending()
assert.equal(st.pending, null)
assert.equal(st.sync.state, 'synced')
assert.ok(st.store.tags.some((t) => !t.deletedAt && t.name === '失败标签'))
assert.equal(parseStore(mock.remote[FILE]).revision, st.store.revision)
ok('retryPending：网络/冲突恢复后重试成功并落到 NAS')

// 逻辑错误不保留 pending、不覆盖
const beforeLogic = mock.remote[FILE]
await assert.rejects(svc.mutate({ type: 'updateTag', id: 'tag_missing', name: 'x' }), /不存在或已删除/)
assert.equal(svc.getState().pending, null)
assert.equal(mock.remote[FILE], beforeLogic)
ok('逻辑错误（标签不存在）立即失败、不产生 pending')

// 禁用配置：syncNow 不请求，mutate 报错
svc.updateConfig({ enabled: false })
const uploadsBeforeDisable = mock.state.uploads
st = await svc.syncNow()
assert.equal(st.sync.state, 'disabled')
assert.equal(mock.state.uploads, uploadsBeforeDisable)
await assert.rejects(svc.mutate({ type: 'createTag', name: 'x', color: '#000000' }), /未启用/)
assert.equal(mock.state.uploads, uploadsBeforeDisable)
ok('未启用：syncNow 不发请求且返回 disabled，mutate 报错')

// 重新启用 + 未配置账号
svc.updateConfig({ enabled: true })
mock.state.configured = false
st = await svc.syncNow()
assert.equal(st.sync.state, 'error')
assert.match(st.sync.error, /尚未配置绿联云账号/)
await assert.rejects(svc.mutate({ type: 'createTag', name: 'y', color: '#000000' }), /尚未配置绿联云账号/)
mock.state.configured = true
st = await svc.syncNow()
assert.equal(st.sync.state, 'synced')
ok('未配置绿联账号：syncNow 返回 error 状态，mutate 报错，不发起请求')

// 非法目录配置被拒绝
assert.throws(() => svc.updateConfig({ dir: '/volume2/other' }), /\/volume1\//)
assert.equal(svc.getConfig().dir, DIR, '非法配置不落盘')
ok('updateConfig：非法目录被拒绝且旧配置保持')

// 远端损坏后的重置：先备份，再用合法空库覆盖
const goodBeforeReset = mock.remote[FILE]
mock.remote[FILE] = '{broken for reset'
await assert.rejects(svc.syncNow(), /损坏/)
assert.equal(mock.remote[FILE], '{broken for reset', '同步报损坏后仍不覆盖远端')
const resetRes = await svc.resetCorrupt()
assert.equal(resetRes.alreadyValid, false)
assert.ok(resetRes.backupPath && fs.existsSync(resetRes.backupPath))
assert.equal(fs.readFileSync(resetRes.backupPath, 'utf8'), '{broken for reset')
assert.equal(resetRes.state.sync.state, 'synced')
assert.equal(resetRes.state.corrupt, false)
assert.equal(parseStore(mock.remote[FILE]).tags.length, 0)
assert.equal(parseStore(mock.remote[FILE]).assignments.length, 0)
ok('resetCorrupt：备份损坏内容后用合法空库覆盖远端并同步成功')
// 远端正常时 reset 不覆盖已有数据
mock.remote[FILE] = goodBeforeReset
st = await svc.syncNow()
const again = await svc.resetCorrupt()
assert.equal(again.alreadyValid, true)
assert.equal(mock.remote[FILE], goodBeforeReset)
ok('resetCorrupt：远端正常时不改动文件')

assert.ok(events.length > 0)
assert.equal(events[events.length - 1].sync.state, svc.getState().sync.state)
ok('onState 回调随状态变化触发')

/* ---------------- 7. 评分与“按名称附加标签” ---------------- */
const rt0 = emptyStore()
assert.deepEqual(rt0.ratings, [], '空库带 ratings 数组')
const rtTarget = { kind: 'file', path: filePath }

// setRating 新增
let rt1 = applyOperation(rt0, { type: 'setRating', target: rtTarget, score: 4 }, A, T0 + 7000)
assert.equal(rt1.revision, 1)
assert.equal(rt1.ratings.length, 1)
assert.equal(rt0.ratings.length, 0, '输入库不得被修改')
assert.ok(rt1.ratings[0].id.startsWith('rat_'))
assert.equal(rt1.ratings[0].deviceId, 'pc-aaaa')
assert.equal(rt1.ratings[0].score, 4)
assert.equal(rt1.ratings[0].deletedAt, null)
assert.deepEqual(rt1.ratings[0].target, { kind: 'file', path: filePath, uid: null })
assert.equal(validateStore(rt1).length, 0)
ok('setRating：新增评分、revision 递增、校验通过')

// 同设备同目标改分：只保留一条
let rt2 = applyOperation(rt1, { type: 'setRating', target: rtTarget, score: 2 }, A, T0 + 8000)
assert.equal(rt2.ratings.length, 1)
assert.equal(rt2.ratings[0].score, 2)
assert.equal(rt2.revision, 2)
assert.equal(applyOperation(rt2, { type: 'setRating', target: rtTarget, score: 2 }, A, T0 + 9000), rt2, '同分重放幂等')
ok('setRating：同设备同目标改分只保留一条，同分幂等')

// 不同设备各自一条
let rt3 = applyOperation(rt2, { type: 'setRating', target: rtTarget, score: 5 }, B, T0 + 10000)
assert.equal(rt3.ratings.length, 2)
assert.equal(rt3.ratings.filter((r) => !r.deletedAt && r.score === 5).length, 1)
assert.equal(validateStore(rt3).length, 0)
// validateStore 拒绝重复活跃评分、非法分数
const rtDup = JSON.parse(JSON.stringify(rt3))
rtDup.ratings.push({ ...rtDup.ratings[0], id: 'rat_dup' })
assert.ok(validateStore(rtDup).some((m) => /重复评分/.test(m)), '同一设备同一目标只能有一条活跃评分')
assert.ok(validateStore({ ...rt0, ratings: [{ id: 'rat_x', target: rtTarget, deviceId: 'pc-aaaa', score: 9 }] }).some((m) => /评分/.test(m)))
assert.ok(validateStore({ ...rt0, ratings: [{ id: 'rat_x', target: rtTarget, deviceId: 'pc-aaaa', score: 0 }] }).some((m) => /评分/.test(m)))
ok('评分校验：多设备各自一条；重复活跃评分/非法分数被判损坏')

// 0 分清除（软删除）
let rt4 = applyOperation(rt3, { type: 'setRating', target: rtTarget, score: 0 }, A, T0 + 11000)
assert.equal(rt4.ratings.length, 2, '清除是软删除，不物理移除')
assert.ok(rt4.ratings.find((r) => r.deviceId === 'pc-aaaa').deletedAt)
assert.equal(rt4.ratings.filter((r) => !r.deletedAt).length, 1)
assert.equal(applyOperation(rt4, { type: 'setRating', target: rtTarget, score: 0 }, A, T0 + 12000), rt4, '已清除时再次 0 分幂等')
// 再次评分复活
let rt5 = applyOperation(rt4, { type: 'setRating', target: rtTarget, score: 3 }, A, T0 + 13000)
const rtBack = rt5.ratings.find((r) => r.deviceId === 'pc-aaaa')
assert.equal(rtBack.score, 3)
assert.equal(rtBack.deletedAt, null)
assert.equal(rt5.ratings.length, 2)
ok('setRating：0 分清零为软删除、再次评 1..5 复活同一条')

// 非法输入
for (const badScore of [-1, 6, 2.5, 'x']) {
  assert.throws(() => applyOperation(rt5, { type: 'setRating', target: rtTarget, score: badScore }, A, T0 + 14000), /评分必须是 0 到 5 的整数/)
}
assert.throws(() => applyOperation(rt5, { type: 'setRating', target: { kind: 'symlink', path: '/volume1/x' }, score: 3 }, A, T0 + 14000), /目标类型无效/)
// 文件夹目标
const rtFolder = applyOperation(rt5, { type: 'setRating', target: { kind: 'directory', path: '/volume1/影音库/子目录' }, score: 5 }, A, T0 + 14000)
assert.equal(rtFolder.ratings.length, 3)
ok('setRating：拒绝非 0..5 整数分数与非法目标；目录目标也可被评分')

// 旧库（没有 ratings 字段）仍可评分并自动补上
const rtLegacy = { ...rt0 }
delete rtLegacy.ratings
assert.equal(validateStore(rtLegacy).length, 0, '旧库缺 ratings 字段校验仍通过')
const rtLegacyNext = applyOperation(rtLegacy, { type: 'setRating', target: rtTarget, score: 5 }, A, T0 + 15000)
assert.ok(Array.isArray(rtLegacyNext.ratings) && rtLegacyNext.ratings.length === 1)
ok('setRating：旧版库缺 ratings 字段时兼容，操作后自动补出 ratings')

// createAndAttachTag
const rtT0 = emptyStore()
let rtA = applyOperation(rtT0, { type: 'createAndAttachTag', name: '  想重温  ', target: rtTarget }, A, T0 + 16000)
assert.equal(rtA.tags.length, 1)
assert.equal(rtA.tags[0].name, '想重温')
assert.ok(rtA.tags[0].color)
assert.equal(rtA.assignments.length, 1)
assert.equal(rtA.assignments[0].tagId, rtA.tags[0].id)
assert.equal(rtA.revision, 1)
assert.equal(validateStore(rtA).length, 0)
assert.equal(applyOperation(rtA, { type: 'createAndAttachTag', name: '想重温', target: rtTarget }, B, T0 + 17000), rtA, '同名标签已附加时幂等')
// 同名标签存在但未附加：复用，不新建
let rtB = applyOperation(rtA, { type: 'createAndAttachTag', name: '想重温', target: { kind: 'directory', path: '/volume1/影音库/子目录' } }, B, T0 + 18000)
assert.equal(rtB.tags.length, 1, '同名标签复用不新建')
assert.equal(rtB.assignments.length, 2)
assert.equal(rtB.revision, 2)
assert.throws(() => applyOperation(rtB, { type: 'createAndAttachTag', name: '', target: rtTarget }, A, T0 + 19000), /名称不能为空/)
ok('createAndAttachTag：不存在则创建并附加；同名复用不重复建标签；幂等')

/* ---------------- 8. 本地缓存与乐观提交 ---------------- */
const cacheFile = path.join(paths.data, 'shared-tags-cache.json')
const cacheRoot = JSON.parse(fs.readFileSync(cacheFile, 'utf8'))
assert.ok(cacheRoot && cacheRoot.store && Array.isArray(cacheRoot.pendingOps), '缓存文件包含 store 与 pendingOps')
const svcCached = new FileTagsService(paths, mock.ug)
const stCached = svcCached.getState()
assert.equal(stCached.sync.state, 'idle', '新实例未联网：状态仍是 idle')
assert.equal(stCached.store.revision, svc.getState().store.revision, '新实例（模拟重启）立即从缓存读到标签库')
assert.equal(stCached.store.tags.length, svc.getState().store.tags.length)
ok('本地缓存：重启后无需访问 NAS 即可立即展示上次的标签库')

// 让后台上传失败，验证乐观状态与 pending 被写进缓存，重启后自动续传
const baseC = parseStore(mock.remote[FILE])
let cnoise = 0
mock.state.hook = () => {
  cnoise++
  const withNoise = applyOperation(baseC, { type: 'createTag', name: '缓存干扰' + cnoise, color: '#06b6d4' }, B, Date.now() + cnoise)
  mock.remote[FILE] = JSON.stringify(withNoise)
}
st = await svc.mutate({ type: 'createTag', name: '重启后继续上传', color: '#22c55e' })
await svc.whenIdle()
assert.equal(svc.getState().sync.state, 'error')
assert.equal(svc.getState().pendingCount, 1)
assert.ok(svc.getState().store.tags.some((t) => t.name === '重启后继续上传'), '上传失败时本机仍保留乐观结果')
const svcRestart = new FileTagsService(paths, mock.ug)
const stRestart = svcRestart.getState()
assert.equal(stRestart.pendingCount, 1, '重启后从缓存恢复待上传队列')
assert.ok(stRestart.store.tags.some((t) => t.name === '重启后继续上传'), '重启后仍能看到未上传的乐观结果')
mock.state.hook = null
svcRestart.resume()
await svcRestart.whenIdle()
const stRestart2 = svcRestart.getState()
assert.equal(stRestart2.pendingCount, 0)
assert.equal(stRestart2.sync.state, 'synced')
assert.ok(parseStore(mock.remote[FILE]).tags.some((t) => t.name === '重启后继续上传'), '续传后落到 NAS')
ok('重启恢复：缓存里的待上传修改在后台自动上传，完成后状态回到 synced')

// 9. 自动同步间隔：配置为 5 秒后，定时器自动从 NAS 拉取另一台设备的修改
const svcAuto = new FileTagsService(paths, mock.ug)
svcAuto.updateConfig({ syncIntervalSec: 5 })
const autoBase = parseStore(mock.remote[FILE])
const autoName = '定时同步' + Date.now()
const autoNext = applyOperation(autoBase, { type: 'createTag', name: autoName, color: '#a855f7' }, B, Date.now())
mock.remote[FILE] = JSON.stringify(autoNext)
let autoSynced = false
const autoDeadline = Date.now() + 12000
while (Date.now() < autoDeadline) {
  await new Promise((r) => setTimeout(r, 150))
  const stAuto = svcAuto.getState()
  if (stAuto.sync.state === 'synced' && stAuto.store && stAuto.store.tags.some((t) => t.name === autoName)) { autoSynced = true; break }
}
assert.ok(autoSynced, '配置 5 秒间隔后，应自动拉取到远端新增的标签')
ok('自动同步间隔：按配置的秒数定时拉取远端更新')
svcAuto.dispose()

/* ---------------- 10. 标签群组 ---------------- */
let g = emptyStore()
g = applyOperation(g, { type: 'createTag', name: '标签甲', color: '#4f8cff' }, A, T0 + 20000)
g = applyOperation(g, { type: 'createTag', name: '标签乙', color: '#22c55e' }, A, T0 + 20001)
g = applyOperation(g, { type: 'createTag', name: '标签丙', color: '#f59e0b' }, A, T0 + 20002)
const gIdA = g.tags[0].id
const gIdB = g.tags[1].id
const gIdC = g.tags[2].id

const g1 = applyOperation(g, { type: 'createTagGroup', name: '  精选  ' }, A, T0 + 20010)
assert.ok(Array.isArray(g1.tagGroups) && g1.tagGroups.length === 1)
const grp = g1.tagGroups[0]
assert.equal(grp.name, '精选')
assert.ok(grp.id)
assert.equal(grp.deletedAt, null)
assert.equal(validateStore(g1).length, 0)
assert.throws(() => applyOperation(g1, { type: 'createTagGroup', name: '精选' }, B, T0 + 20011), /同名标签群组/)
assert.equal(applyOperation(g1, { type: 'createTagGroup', name: '精选' }, B, T0 + 20011, { replay: true }), g1, 'replay 同名群组幂等')
assert.throws(() => applyOperation(g1, { type: 'createTagGroup', name: '   ' }, B, T0 + 20012), /名称不能为空/)
ok('createTagGroup：名称去空格、活群组内重名拒绝、replay 幂等')

const gRenamed = applyOperation(g1, { type: 'updateTagGroup', id: grp.id, name: '收藏' }, B, T0 + 20020)
assert.equal(gRenamed.tagGroups[0].name, '收藏')
assert.equal(applyOperation(gRenamed, { type: 'updateTagGroup', id: grp.id, name: '收藏' }, B, T0 + 20021), gRenamed, '同名幂等')
assert.throws(() => applyOperation(g1, { type: 'updateTagGroup', id: grp.id, name: ' ' }, B, T0 + 20022), /名称不能为空/)
assert.throws(() => applyOperation(g1, { type: 'updateTagGroup', id: 'grp_nope', name: 'x' }, B, T0 + 20023), /不存在或已删除/)
ok('updateTagGroup：改名生效、同名幂等、空名/不存在拒绝')

const gGrouped = applyOperation(gRenamed, { type: 'setTagGroup', groupId: grp.id, tagIds: [gIdA, gIdB] }, B, T0 + 20030)
assert.equal(gGrouped.tags[0].groupId, grp.id)
assert.equal(gGrouped.tags[1].groupId, grp.id)
assert.ok(!gGrouped.tags[2].groupId, '未选中的标签仍不在任何群组')
assert.equal(validateStore(gGrouped).length, 0)
assert.equal(applyOperation(gGrouped, { type: 'setTagGroup', groupId: grp.id, tagIds: [gIdA, gIdB] }, B, T0 + 20031), gGrouped, '已在该群组时幂等')

const gTwo = applyOperation(gGrouped, { type: 'createTagGroup', name: '待看' }, B, T0 + 20040)
const grp2 = gTwo.tagGroups.find((x) => x.name === '待看')
assert.ok(grp2)
const gMoved = applyOperation(gTwo, { type: 'setTagGroup', groupId: grp2.id, tagIds: [gIdA] }, B, T0 + 20041)
assert.equal(gMoved.tags.find((t) => t.id === gIdA).groupId, grp2.id, '单归属：移动到新群组')
assert.equal(gMoved.tags.find((t) => t.id === gIdB).groupId, grp.id)
const gOut = applyOperation(gMoved, { type: 'setTagGroup', groupId: null, tagIds: [gIdB] }, B, T0 + 20042)
assert.equal(gOut.tags.find((t) => t.id === gIdB).groupId, null, '移出群组')
assert.throws(() => applyOperation(gRenamed, { type: 'setTagGroup', groupId: grp.id, tagIds: [] }, B, T0 + 20043), /至少选择一个标签/)
assert.throws(() => applyOperation(gRenamed, { type: 'setTagGroup', groupId: 'grp_nope', tagIds: [gIdA] }, B, T0 + 20044), /群组不存在或已删除/)
ok('setTagGroup：批量归组、单归属移动、移出群组、空选择与不存在群组拒绝')

const gDel = applyOperation(gTwo, { type: 'deleteTagGroup', id: grp.id }, B, T0 + 20050)
assert.ok(gDel.tagGroups.find((x) => x.id === grp.id).deletedAt, '群组软删')
assert.equal(gDel.tags.find((t) => t.id === gIdA).groupId, null, '删除群组后标签保留但变为未分组')
assert.equal(gDel.tags.find((t) => t.id === gIdB).groupId, null)
assert.equal(gDel.tags.length, 3)
assert.equal(validateStore(gDel).length, 0)
assert.equal(applyOperation(gDel, { type: 'deleteTagGroup', id: grp.id }, B, T0 + 20051, { replay: true }), gDel, '已删除群组的 replay 幂等')
assert.throws(() => applyOperation(gDel, { type: 'setTagGroup', groupId: grp.id, tagIds: [gIdA] }, B, T0 + 20052), /群组不存在或已删除/)
ok('deleteTagGroup：群组软删、成员标签变为未分组、replay 幂等、不能再归入已删群组')

const gLegacy = { ...emptyStore() }
delete gLegacy.tagGroups
assert.equal(validateStore(gLegacy).length, 0, '旧库缺 tagGroups 字段校验通过')
const gLegacyNext = applyOperation(gLegacy, { type: 'createTagGroup', name: '旧库新组' }, A, T0 + 20060)
assert.ok(Array.isArray(gLegacyNext.tagGroups) && gLegacyNext.tagGroups.length === 1)
assert.ok(validateStore({ ...g1, tagGroups: [{ id: 'g', name: 'x', createdAt: '2027-01-01T00:00:00.000Z', createdBy: 'x' }, { id: 'g', name: 'y', createdAt: '2027-01-01T00:00:00.000Z', createdBy: 'x' }] }).some((m) => /id 重复/.test(m)))
assert.ok(validateStore({ ...g1, tags: [...g1.tags, { id: 'tag_z', name: '悬空', color: '#4f8cff', createdAt: '2027-01-01T00:00:00.000Z', createdBy: 'x', groupId: 'grp_missing' }] }).some((m) => /不存在的标签群组/.test(m)))
ok('标签群组：旧版库缺 tagGroups 字段兼容；重复群组 id、悬空标签引用判损坏')

assert.equal(grp.color, '#4f8cff', '新建群组默认取调色板第一个颜色')
const gColor = applyOperation(g1, { type: 'updateTagGroup', id: grp.id, color: '#22c55e' }, B, T0 + 20070)
assert.equal(gColor.tagGroups[0].color, '#22c55e')
assert.equal(gColor.tagGroups[0].name, '精选', '只改颜色时保留群组名')
assert.equal(applyOperation(gColor, { type: 'updateTagGroup', id: grp.id, color: '#22c55e' }, B, T0 + 20071), gColor, '同色幂等')
assert.throws(() => applyOperation(g1, { type: 'updateTagGroup', id: grp.id, color: 'red' }, B, T0 + 20072), /颜色无效/)
const gColorNew = applyOperation(g1, { type: 'createTagGroup', name: '配色组', color: '#ec4899' }, B, T0 + 20073)
assert.equal(gColorNew.tagGroups.find((x) => x.name === '配色组').color, '#ec4899')
const gColorLegacy = { ...g1, tagGroups: [{ id: grp.id, name: grp.name, createdAt: grp.createdAt, createdBy: grp.createdBy, updatedAt: grp.updatedAt, deletedAt: null }] }
assert.equal(validateStore(gColorLegacy).length, 0, '旧群组缺 color 字段校验通过')
assert.ok(validateStore({ ...g1, tagGroups: [{ ...grp, color: 'blue' }] }).some((m) => /颜色无效/.test(m)))
ok('标签群组颜色：默认色、指定色、仅改色保留名称、非法色拒绝、旧群组缺颜色兼容')

// 清理临时目录
try { fs.rmSync(tmpHome, { recursive: true, force: true }) } catch { /* ignore */ }
clearInterval(keepAlive)

console.log(`\n共享文件标签自检全部通过（${passed} 组断言）`)
