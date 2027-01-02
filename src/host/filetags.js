// 共享文件标签：存储模型（唯一事实源为 NAS 共享目录中的 shared-tags.json）
// 纯逻辑 + FileTagsService（串行队列、拉取/变更重放、损坏保护）
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { loadSettings, applySettingsPatch, writeJsonAtomic } from './store.js'

export const SHARED_TAGS_SCHEMA = 'dreamcatcher.shared-tags'
export const SHARED_TAGS_VERSION = 1
export const SHARED_TAGS_FILE = 'shared-tags.json'
export const MAX_STORE_BYTES = 2 * 1024 * 1024
export const TAG_COLORS = ['#4f8cff', '#22c55e', '#f59e0b', '#ef4444', '#a855f7', '#06b6d4', '#ec4899', '#84cc16']

const NAME_MAX = 40
const COLOR_RE = /^#[0-9a-fA-F]{6}$/
const MAX_ATTEMPTS = 3
const WAIT_BEFORE_VERIFY_MS = 400
const VERIFY_RETRY_MS = 350
const VERIFY_RETRIES = 3

function nowIso(now) {
  const t = now === undefined || now === null ? Date.now() : now
  return new Date(t).toISOString()
}

function errText(err) {
  return String(err && err.message ? err.message : err || '') || '未知错误'
}

function logical(message) {
  const e = new Error(message)
  e.definite = true
  return e
}

function sleep(ms) {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms)
    if (t.unref) t.unref()
  })
}

function isObj(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function isNonEmptyStr(v) {
  return typeof v === 'string' && v.length > 0
}

/* ---------------- 纯逻辑 ---------------- */

// 规范化 POSIX 路径：反斜杠转 /、折叠多余 /、去尾部 /；必须以 /volume1/ 开头，拒绝 . 与 ..
export function canonicalPath(raw) {
  const s = String(raw == null ? '' : raw).trim()
  if (!s) throw new Error('路径不能为空')
  if (s.includes('\0')) throw new Error('路径无效')
  let p = s.replace(/\\/g, '/').replace(/\/{2,}/g, '/')
  if (p.length > 1 && p.endsWith('/')) p = p.replace(/\/+$/, '')
  if (p && !p.startsWith('/')) p = '/' + p
  if (!(p === '/volume1' || p.startsWith('/volume1/'))) throw new Error('共享标签只支持 /volume1/ 下的路径')
  const parts = p.split('/')
  if (parts.some((x) => x === '..' || x === '.')) throw new Error('路径中不能包含 . 或 ..')
  return p
}

// 标签目标：kind = file | directory；path 规范化；uid 恒为 null（M0 实测绿联云列表没有稳定文件 ID）
export function normalizeTarget(raw) {
  const t = isObj(raw) ? raw : {}
  const kind = t.kind === 'file' || t.kind === 'directory' ? t.kind : null
  if (!kind) throw new Error('标签目标类型无效')
  const p = canonicalPath(t.path)
  return { kind, path: p, uid: null }
}

export function emptyStore() {
  return {
    schema: SHARED_TAGS_SCHEMA,
    version: SHARED_TAGS_VERSION,
    revision: 0,
    updatedAt: null,
    updatedBy: null,
    deviceNames: {},
    tags: [],
    assignments: [],
    ratings: [],
    tagGroups: [],
  }
}

function validTimeOrNull(v) {
  return v === null || v === undefined || (typeof v === 'string' && !Number.isNaN(Date.parse(v)))
}

export function validateStore(obj) {
  const errors = []
  const bad = (m) => { if (errors.length < 60) errors.push(m) }
  if (!isObj(obj)) return ['根节点不是对象']
  if (obj.schema !== SHARED_TAGS_SCHEMA) bad(`schema 必须为 ${SHARED_TAGS_SCHEMA}`)
  if (obj.version !== SHARED_TAGS_VERSION) bad(`不支持的版本 ${String(obj.version)}`)
  if (!Number.isInteger(obj.revision) || obj.revision < 0) bad('revision 必须是非负整数')
  if (obj.updatedAt !== null && typeof obj.updatedAt !== 'string') bad('updatedAt 无效')
  if (obj.updatedBy !== null && typeof obj.updatedBy !== 'string') bad('updatedBy 无效')
  if (!isObj(obj.deviceNames)) bad('deviceNames 必须是对象')
  else for (const [k, v] of Object.entries(obj.deviceNames)) {
    if (!isNonEmptyStr(k) || typeof v !== 'string') bad(`deviceNames 项无效：${String(k)}`)
  }
  if (!Array.isArray(obj.tags)) bad('tags 必须是数组')
  if (!Array.isArray(obj.assignments)) bad('assignments 必须是数组')
  if (obj.ratings !== undefined && !Array.isArray(obj.ratings)) bad('ratings 必须是数组')
  if (obj.tagGroups !== undefined && !Array.isArray(obj.tagGroups)) bad('tagGroups 必须是数组')
  if (errors.length) return errors

  const groupIds = new Set()
  const liveGroupNames = new Map()
  const groups = obj.tagGroups === undefined ? [] : obj.tagGroups
  for (const g of groups) {
    if (!isObj(g)) { bad('标签群组项必须是对象'); continue }
    if (!isNonEmptyStr(g.id)) bad('标签群组缺少 id')
    else if (groupIds.has(g.id)) bad(`标签群组 id 重复：${g.id}`)
    else groupIds.add(g.id)
    if (typeof g.name !== 'string' || !g.name.trim() || g.name.trim().length > NAME_MAX) bad(`标签群组名无效：${String(g.id)}`)
    if (!isNonEmptyStr(g.createdAt) || Number.isNaN(Date.parse(g.createdAt))) bad(`标签群组 createdAt 无效：${String(g.id)}`)
    if (!validTimeOrNull(g.updatedAt)) bad(`标签群组 updatedAt 无效：${String(g.id)}`)
    if (!isNonEmptyStr(g.createdBy)) bad(`标签群组 createdBy 无效：${String(g.id)}`)
    if (!validTimeOrNull(g.deletedAt)) bad(`标签群组 deletedAt 无效：${String(g.id)}`)
    if (g.color !== undefined && (typeof g.color !== 'string' || !COLOR_RE.test(g.color))) bad(`标签群组颜色无效：${String(g.id)}`)
    if (!g.deletedAt && typeof g.name === 'string' && g.name.trim()) {
      const nk = g.name.trim().toLowerCase()
      if (liveGroupNames.has(nk)) bad(`标签群组名重复：${g.name.trim()}`)
      else liveGroupNames.set(nk, g.id)
    }
  }

  const tagIds = new Set()
  const liveNames = new Map()
  for (const t of obj.tags) {
    if (!isObj(t)) { bad('标签项必须是对象'); continue }
    if (!isNonEmptyStr(t.id)) bad('标签缺少 id')
    else if (tagIds.has(t.id)) bad(`标签 id 重复：${t.id}`)
    else tagIds.add(t.id)
    if (typeof t.name !== 'string' || !t.name.trim() || t.name.trim().length > NAME_MAX) bad(`标签名无效：${String(t.id)}`)
    if (typeof t.color !== 'string' || !COLOR_RE.test(t.color)) bad(`标签颜色无效：${String(t.id)}`)
    if (!isNonEmptyStr(t.createdAt) || Number.isNaN(Date.parse(t.createdAt))) bad(`标签 createdAt 无效：${String(t.id)}`)
    if (!validTimeOrNull(t.updatedAt)) bad(`标签 updatedAt 无效：${String(t.id)}`)
    if (!isNonEmptyStr(t.createdBy)) bad(`标签 createdBy 无效：${String(t.id)}`)
    if (!validTimeOrNull(t.deletedAt)) bad(`标签 deletedAt 无效：${String(t.id)}`)
    if (t.groupId !== undefined && t.groupId !== null) {
      if (!isNonEmptyStr(t.groupId)) bad(`标签的群组引用无效：${String(t.id)}`)
      else if (!groupIds.has(t.groupId)) bad(`标签引用了不存在的标签群组：${String(t.id)}`)
    }
    if (!t.deletedAt && typeof t.name === 'string' && t.name.trim()) {
      const nk = t.name.trim().toLowerCase()
      if (liveNames.has(nk)) bad(`标签名重复：${t.name.trim()}`)
      else liveNames.set(nk, t.id)
    }
  }

  const assignmentIds = new Set()
  const liveAssign = new Set()
  for (const a of obj.assignments) {
    if (!isObj(a)) { bad('分配项必须是对象'); continue }
    if (!isNonEmptyStr(a.id)) bad('分配项缺少 id')
    else if (assignmentIds.has(a.id)) bad(`分配项 id 重复：${a.id}`)
    else assignmentIds.add(a.id)
    if (!isNonEmptyStr(a.tagId) || !tagIds.has(a.tagId)) bad(`分配项引用了不存在的标签：${String(a.id)}`)
    if (!isObj(a.target)) { bad(`分配项目标无效：${String(a.id)}`); continue }
    if (a.target.kind !== 'file' && a.target.kind !== 'directory') bad(`分配项目标类型无效：${String(a.id)}`)
    let p = null
    try { p = canonicalPath(a.target.path) } catch (err) { bad(`分配项目标路径无效：${errText(err)}`) }
    if (!(a.target.uid === null || a.target.uid === undefined || typeof a.target.uid === 'string' || typeof a.target.uid === 'number')) bad(`分配项目标 uid 无效：${String(a.id)}`)
    if (!isNonEmptyStr(a.createdAt) || Number.isNaN(Date.parse(a.createdAt))) bad(`分配项 createdAt 无效：${String(a.id)}`)
    if (!validTimeOrNull(a.updatedAt)) bad(`分配项 updatedAt 无效：${String(a.id)}`)
    if (!isNonEmptyStr(a.createdBy)) bad(`分配项 createdBy 无效：${String(a.id)}`)
    if (!validTimeOrNull(a.deletedAt)) bad(`分配项 deletedAt 无效：${String(a.id)}`)
    if (!a.deletedAt && p) {
      const key = `${a.tagId}\u0000${a.target.kind}\u0000${p}`
      if (liveAssign.has(key)) bad(`同一文件/目录存在重复标签分配：${p}`)
      else liveAssign.add(key)
    }
  }

  const ratingIds = new Set()
  const liveRating = new Set()
  const ratings = obj.ratings === undefined ? [] : obj.ratings
  for (const r of ratings) {
    if (!isObj(r)) { bad('评分项必须是对象'); continue }
    if (!isNonEmptyStr(r.id)) bad('评分项缺少 id')
    else if (ratingIds.has(r.id)) bad(`评分项 id 重复：${r.id}`)
    else ratingIds.add(r.id)
    if (!isObj(r.target)) { bad(`评分项目标无效：${String(r.id)}`); continue }
    if (r.target.kind !== 'file' && r.target.kind !== 'directory') bad(`评分项目标类型无效：${String(r.id)}`)
    let p = null
    try { p = canonicalPath(r.target.path) } catch (err) { bad(`评分项目标路径无效：${errText(err)}`) }
    if (!isNonEmptyStr(r.deviceId)) bad(`评分项 deviceId 无效：${String(r.id)}`)
    if (!Number.isInteger(r.score) || r.score < 1 || r.score > 5) bad(`评分项 score 无效：${String(r.id)}`)
    if (!isNonEmptyStr(r.createdAt) || Number.isNaN(Date.parse(r.createdAt))) bad(`评分项 createdAt 无效：${String(r.id)}`)
    if (!validTimeOrNull(r.updatedAt)) bad(`评分项 updatedAt 无效：${String(r.id)}`)
    if (!validTimeOrNull(r.deletedAt)) bad(`评分项 deletedAt 无效：${String(r.id)}`)
    if (!r.deletedAt && p) {
      const key = `${r.deviceId}\u0000${r.target.kind}\u0000${p}`
      if (liveRating.has(key)) bad(`同一设备对同一文件/目录存在重复评分：${p}`)
      else liveRating.add(key)
    }
  }
  return errors
}

// 解析并校验共享标签文件内容；损坏时抛出的错误带 corrupt=true 与原始文本 text
export function parseStore(text) {
  const raw = String(text == null ? '' : text)
  let obj
  try {
    obj = JSON.parse(raw)
  } catch (err) {
    const e = new Error('共享标签文件损坏：不是有效的 JSON')
    e.corrupt = true
    e.text = raw
    e.errors = [String(err && err.message ? err.message : err)]
    throw e
  }
  const errors = validateStore(obj)
  if (errors.length) {
    const e = new Error(`共享标签文件损坏：${errors[0]}`)
    e.corrupt = true
    e.text = raw
    e.errors = errors
    throw e
  }
  return obj
}

function sortDeep(v) {
  if (Array.isArray(v)) return v.map(sortDeep)
  if (isObj(v)) {
    const out = {}
    for (const k of Object.keys(v).sort()) out[k] = sortDeep(v[k])
    return out
  }
  return v
}

// 键顺序稳定的 JSON 序列化，用于比较两个标签库是否语义一致
export function canonicalJson(value) {
  return JSON.stringify(sortDeep(value))
}

function normalizeTagName(raw) {
  const name = String(raw == null ? '' : raw).trim()
  if (!name) throw logical('标签名称不能为空')
  if (name.length > NAME_MAX) throw logical(`标签名称不能超过 ${NAME_MAX} 个字符`)
  return name
}

function normalizeGroupName(raw) {
  const name = String(raw == null ? '' : raw).trim()
  if (!name) throw logical('标签群组名称不能为空')
  if (name.length > NAME_MAX) throw logical(`标签群组名称不能超过 ${NAME_MAX} 个字符`)
  return name
}

function normalizeColor(raw) {
  const color = String(raw == null ? '' : raw).trim().toLowerCase()
  if (!COLOR_RE.test(color)) throw logical('标签颜色无效（需为 #rrggbb）')
  return color
}

function actorOf(actor) {
  const id = String(actor && actor.deviceId ? actor.deviceId : '').trim()
  if (!id) throw logical('缺少设备标识')
  const name = String(actor && actor.deviceName ? actor.deviceName : '').trim() || id
  return { deviceId: id, deviceName: name }
}

function baseClone(store) {
  return JSON.parse(JSON.stringify(store))
}

function touch(next, actor, ts) {
  next.revision += 1
  next.updatedAt = ts
  next.updatedBy = actor.deviceId
  if (!isObj(next.deviceNames)) next.deviceNames = {}
  next.deviceNames[actor.deviceId] = actor.deviceName
}

function findLiveTagByName(store, name) {
  const nk = name.trim().toLowerCase()
  return store.tags.find((t) => !t.deletedAt && String(t.name || '').trim().toLowerCase() === nk) || null
}

/**
 * 在标签库上应用一个操作，返回新的标签库（不修改入参）。
 * 当操作是幂等的（目标状态已达成）时返回原 store 引用（canonicalJson 相同）。
 * opts.replay=true 表示前一次尝试可能已经写入成功，用于宽容地识别幂等。
 */
export function applyOperation(store, op, actor, now, opts = {}) {
  const o = isObj(op) ? op : {}
  const who = actorOf(actor)
  const ts = nowIso(now)
  const replay = !!opts.replay
  const next = baseClone(store)
  if (!Array.isArray(next.ratings)) next.ratings = []
  if (!Array.isArray(next.tagGroups)) next.tagGroups = []
  const type = String(o.type || '')

  if (type === 'createTag') {
    const name = normalizeTagName(o.name)
    const color = normalizeColor(o.color)
    const exists = findLiveTagByName(next, name)
    if (exists) {
      if (replay && exists.color.toLowerCase() === color) return store
      throw logical(`已存在同名标签「${name}」`)
    }
    next.tags.push({
      id: isNonEmptyStr(o.id) ? o.id : 'tag_' + crypto.randomUUID(), name, color,
      createdAt: ts, createdBy: who.deviceId, updatedAt: ts, deletedAt: null,
    })
    touch(next, who, ts)
    return next
  }

  if (type === 'updateTag') {
    const tag = next.tags.find((t) => t.id === o.id && !t.deletedAt)
    if (!tag) {
      if (replay) return store
      throw logical('标签不存在或已删除')
    }
    let name = tag.name
    let color = tag.color
    if (o.name !== undefined) {
      name = normalizeTagName(o.name)
      const dup = next.tags.find((t) => !t.deletedAt && t.id !== tag.id && String(t.name || '').trim().toLowerCase() === name.toLowerCase())
      if (dup) throw logical(`已存在同名标签「${name}」`)
    }
    if (o.color !== undefined) color = normalizeColor(o.color)
    if (name === tag.name && color === tag.color) return store
    tag.name = name
    tag.color = color
    tag.updatedAt = ts
    touch(next, who, ts)
    return next
  }

  if (type === 'deleteTag') {
    const tag = next.tags.find((t) => t.id === o.id)
    if (!tag || tag.deletedAt) {
      if (replay) return store
      throw logical('标签不存在或已删除')
    }
    tag.deletedAt = ts
    tag.updatedAt = ts
    for (const a of next.assignments) {
      if (a.tagId === o.id && !a.deletedAt) {
        a.deletedAt = ts
        a.updatedAt = ts
      }
    }
    touch(next, who, ts)
    return next
  }

  if (type === 'createTagGroup') {
    const name = normalizeGroupName(o.name)
    const exists = next.tagGroups.find((g) => !g.deletedAt && String(g.name || '').trim().toLowerCase() === name.toLowerCase())
    if (exists) {
      if (replay) return store
      throw logical(`已存在同名标签群组「${name}」`)
    }
    const liveGroupCount = next.tagGroups.filter((x) => !x.deletedAt).length
    const color = o.color === undefined || o.color === null || o.color === '' ? TAG_COLORS[liveGroupCount % TAG_COLORS.length] : normalizeColor(o.color)
    next.tagGroups.push({
      id: isNonEmptyStr(o.id) ? o.id : 'grp_' + crypto.randomUUID(), name, color,
      createdAt: ts, createdBy: who.deviceId, updatedAt: ts, deletedAt: null,
    })
    touch(next, who, ts)
    return next
  }

  if (type === 'updateTagGroup') {
    const g = next.tagGroups.find((x) => x.id === o.id && !x.deletedAt)
    if (!g) {
      if (replay) return store
      throw logical('标签群组不存在或已删除')
    }
    const name = o.name === undefined ? g.name : normalizeGroupName(o.name)
    const dup = next.tagGroups.find((x) => !x.deletedAt && x.id !== g.id && String(x.name || '').trim().toLowerCase() === name.toLowerCase())
    if (dup) throw logical(`已存在同名标签群组「${name}」`)
    const hasColor = o.color !== undefined && o.color !== null && o.color !== ''
    if (name === g.name && (!hasColor || normalizeColor(o.color) === g.color)) return store
    g.name = name
    if (hasColor) g.color = normalizeColor(o.color)
    g.updatedAt = ts
    touch(next, who, ts)
    return next
  }

  if (type === 'deleteTagGroup') {
    const g = next.tagGroups.find((x) => x.id === o.id)
    if (!g || g.deletedAt) {
      if (replay) return store
      throw logical('标签群组不存在或已删除')
    }
    g.deletedAt = ts
    g.updatedAt = ts
    for (const t of next.tags) {
      if (t.groupId === o.id) { t.groupId = null; t.updatedAt = ts }
    }
    touch(next, who, ts)
    return next
  }

  if (type === 'setTagGroup') {
    const groupId = (o.groupId === null || o.groupId === undefined || o.groupId === '') ? null : String(o.groupId)
    if (groupId) {
      const g = next.tagGroups.find((x) => x.id === groupId && !x.deletedAt)
      if (!g) throw logical('目标标签群组不存在或已删除')
    }
    const rawIds = Array.isArray(o.tagIds) ? o.tagIds.map((id) => String(id || '')) : []
    const ids = []
    for (const id of rawIds) { if (id && !ids.includes(id)) ids.push(id) }
    if (!ids.length) throw logical('请至少选择一个标签')
    const tagById = new Map(next.tags.map((t) => [t.id, t]))
    let changed = false
    for (const id of ids) {
      const t = tagById.get(id)
      if (!t) {
        if (replay) continue
        throw logical(`标签不存在：${id}`)
      }
      if (t.deletedAt) {
        if (replay) continue
        throw logical(`标签不存在或已删除：${id}`)
      }
      if ((t.groupId || null) === groupId) continue
      t.groupId = groupId
      t.updatedAt = ts
      changed = true
    }
    if (!changed) return store
    touch(next, who, ts)
    return next
  }

  // 把多个源标签合并到目标标签：源分配改挂到目标（同一目标上已有分配则不重复），源标签写墓碑。
  // 重放幂等：源标签若已合并到同一目标则跳过；所有源都已合并时返回原库引用。
  if (type === 'mergeTags') {
    const targetId = String(o.targetId || '')
    const target = next.tags.find((t) => t.id === targetId && !t.deletedAt)
    if (!target) throw logical('目标标签不存在或已删除')
    const rawSources = Array.isArray(o.sourceIds) ? o.sourceIds.map((id) => String(id || '')) : []
    const dedup = []
    for (const id of rawSources) {
      if (id && !dedup.includes(id)) dedup.push(id)
    }
    if (!dedup.length) throw logical('请至少选择一个要合并的源标签')
    if (dedup.includes(targetId)) throw logical('源标签不能与目标标签相同')
    const tagsById = new Map(next.tags.map((t) => [t.id, t]))
    const pending = []
    for (const id of dedup) {
      const s = tagsById.get(id)
      if (!s) throw logical(`源标签不存在：${id}`)
      if (s.deletedAt) {
        if (s.mergedInto === targetId) continue
        throw logical(`源标签不存在或已删除：${id}`)
      }
      pending.push(id)
    }
    if (!pending.length) return store
    const sourceSet = new Set(pending)
    const occupied = new Set()
    for (const a of next.assignments) {
      if (!a.deletedAt && a.tagId === targetId && a.target) {
        occupied.add(a.target.kind + '\u0000' + a.target.path)
      }
    }
    for (const a of next.assignments) {
      if (a.deletedAt || !sourceSet.has(a.tagId) || !a.target) continue
      const key = a.target.kind + '\u0000' + a.target.path
      if (occupied.has(key)) {
        // 目标标签已关联同一目标：源分配墓碑化，避免重复分配
        a.deletedAt = ts
        a.updatedAt = ts
      } else {
        a.tagId = targetId
        a.updatedAt = ts
        occupied.add(key)
      }
    }
    for (const id of pending) {
      const s = tagsById.get(id)
      s.deletedAt = ts
      s.mergedInto = targetId
      s.updatedAt = ts
    }
    touch(next, who, ts)
    return next
  }

  if (type === 'attachTag') {
    const tagId = String(o.tagId || '')
    const tag = next.tags.find((t) => t.id === tagId && !t.deletedAt)
    if (!tag) throw logical('标签不存在或已删除')
    const target = normalizeTarget(o.target)
    const exists = next.assignments.some((a) => !a.deletedAt && a.tagId === tagId
      && a.target && a.target.kind === target.kind && a.target.path === target.path)
    if (exists) return store
    next.assignments.push({
      id: 'asg_' + crypto.randomUUID(), tagId, target,
      createdAt: ts, createdBy: who.deviceId, updatedAt: ts, deletedAt: null,
    })
    touch(next, who, ts)
    return next
  }

  if (type === 'detachTag') {
    const tagId = String(o.tagId || '')
    const target = normalizeTarget(o.target)
    const a = next.assignments.find((x) => !x.deletedAt && x.tagId === tagId
      && x.target && x.target.kind === target.kind && x.target.path === target.path)
    if (!a) return store
    a.deletedAt = ts
    a.updatedAt = ts
    touch(next, who, ts)
    return next
  }

  // 按名称附加标签：同名标签已存在则复用，不存在则创建；已附加时幂等返回原库。
  if (type === 'createAndAttachTag') {
    const name = normalizeTagName(o.name)
    const target = normalizeTarget(o.target)
    let tag = findLiveTagByName(next, name)
    let changed = false
    if (!tag) {
      let color = null
      if (o.color !== undefined && o.color !== null && o.color !== '') color = normalizeColor(o.color)
      if (!color) {
        const used = next.tags.filter((t) => !t.deletedAt).length
        color = TAG_COLORS[used % TAG_COLORS.length]
      }
      tag = {
        id: isNonEmptyStr(o.id) ? o.id : 'tag_' + crypto.randomUUID(), name, color,
        createdAt: ts, createdBy: who.deviceId, updatedAt: ts, deletedAt: null,
      }
      next.tags.push(tag)
      changed = true
    }
    const exists = next.assignments.some((a) => !a.deletedAt && a.tagId === tag.id
      && a.target && a.target.kind === target.kind && a.target.path === target.path)
    if (!exists) {
      next.assignments.push({
        id: 'asg_' + crypto.randomUUID(), tagId: tag.id, target,
        createdAt: ts, createdBy: who.deviceId, updatedAt: ts, deletedAt: null,
      })
      changed = true
    }
    if (!changed) return store
    touch(next, who, ts)
    return next
  }

  // 评分：同一设备对同一目标只保留一条；score=0 表示清除（软删除），1..5 表示设置或改分。
  if (type === 'setRating') {
    const target = normalizeTarget(o.target)
    const score = Number(o.score)
    if (!Number.isInteger(score) || score < 0 || score > 5) throw logical('评分必须是 0 到 5 的整数')
    const existing = next.ratings.find((r) => r && r.deviceId === who.deviceId && r.target && r.target.kind === target.kind && r.target.path === target.path)
    if (score === 0) {
      if (!existing || existing.deletedAt) return store
      existing.deletedAt = ts
      existing.updatedAt = ts
      touch(next, who, ts)
      return next
    }
    if (existing) {
      if (!existing.deletedAt && existing.score === score) return store
      existing.score = score
      existing.deletedAt = null
      existing.updatedAt = ts
      touch(next, who, ts)
      return next
    }
    next.ratings.push({
      id: 'rat_' + crypto.randomUUID(), target, deviceId: who.deviceId, score,
      createdAt: ts, updatedAt: ts, deletedAt: null,
    })
    touch(next, who, ts)
    return next
  }

  throw logical('未知的标签操作')
}

/* ---------------- 服务 ---------------- */

export class FileTagsService {
  constructor(paths, ug, { onState } = {}) {
    this.paths = paths
    this.ug = ug
    this.onState = typeof onState === 'function' ? onState : () => {}
    this._store = null
    this._sync = { state: 'idle', error: null, lastSyncAt: null }
    this._lastCorruptText = null
    this._pendingOps = []
    this._chain = Promise.resolve()
    this._flushPromise = null
    this._flushActive = false
    this._cacheFile = path.join(paths.data, 'shared-tags-cache.json')
    this._loadCache()
    this._autoTimer = null
    this._armAutoSync()
  }

  // 本地缓存：上次看到的共享标签库（含尚未上传的本地修改）。重启后先展示缓存，不必等待 NAS。
  _loadCache() {
    try {
      if (!fs.existsSync(this._cacheFile)) return
      const raw = JSON.parse(fs.readFileSync(this._cacheFile, 'utf8'))
      if (!isObj(raw) || !isObj(raw.store) || validateStore(raw.store).length) return
      this._store = raw.store
      this._pendingOps = Array.isArray(raw.pendingOps) ? raw.pendingOps.filter(isObj) : []
    } catch { /* 缓存损坏或不存在：忽略，等待重新同步 */ }
  }

  _saveCache() {
    try {
      writeJsonAtomic(this._cacheFile, { store: this._store, pendingOps: this._pendingOps, savedAt: new Date().toISOString() })
    } catch { /* 缓存写入失败不影响主流程 */ }
  }

  // 自动同步：按设置里的「自动同步间隔（秒）」定时从 NAS 拉取共享标签库。
  // 保存配置、外部修改设置后重新计时；未启用或未选目录时不启动。
  _armAutoSync() {
    if (this._autoTimer) { clearInterval(this._autoTimer); this._autoTimer = null }
    let cfg
    try { cfg = this.getConfig() } catch { return }
    if (!cfg || !cfg.enabled || !cfg.dir) return
    const sec = Math.max(5, Math.min(3600, Math.round(Number(cfg.syncIntervalSec) || 60)))
    this._autoTimer = setInterval(() => {
      try {
        const cur = this.getConfig()
        if (!cur || !cur.enabled || !cur.dir) return
        if (this._sync && (this._sync.state === 'corrupt' || this._sync.state === 'syncing')) return
        this.syncNow().catch(() => { /* 失败状态由 syncNow 记录，下一轮继续重试 */ })
      } catch { /* ignore */ }
    }, sec * 1000)
    if (this._autoTimer.unref) this._autoTimer.unref()
  }

  dispose() {
    if (this._autoTimer) { clearInterval(this._autoTimer); this._autoTimer = null }
  }

  getConfig() {
    return loadSettings(this.paths).sharedTags
  }

  getState() {
    const cfg = this.getConfig()
    let login
    try {
      const pc = this.ug.publicConfig(this.paths)
      login = { hasAccount: !!(pc.username && pc.hasPassword), username: pc.username || '', endpoint: pc.endpoint }
    } catch {
      login = { hasAccount: false, username: '', endpoint: 'local' }
    }
    let configured = false
    try { configured = !!this.ug.configured(this.paths) } catch { configured = false }
    return {
      config: cfg,
      configured,
      login,
      store: this._store,
      revision: this._store ? this._store.revision : null,
      sync: { ...this._sync },
      pending: this._pendingOps.length ? this._pendingOps[0] : null,
      pendingCount: this._pendingOps.length,
      corrupt: this._sync.state === 'corrupt',
    }
  }

  _emit() {
    try { this.onState(this.getState()) } catch { /* 广播失败不影响主流程 */ }
  }

  _enqueue(fn) {
    const run = this._chain.then(fn, fn)
    this._chain = run.then(() => undefined, () => undefined)
    return run
  }

  _ensureReady() {
    let cfg = this.getConfig()
    if (!cfg.enabled) throw logical('共享文件标签未启用：请先在页面顶部勾选「启用」并选择共享目录')
    if (!cfg.dir) throw logical('还没有选择共享标签目录：请先在页面顶部选择绿联云共享目录')
    if (!this.ug.configured(this.paths)) throw logical('尚未配置绿联云账号：请先到「设置 → 账号」填写绿联云账号并登录')
    if (!cfg.deviceId || !cfg.deviceName) {
      // 首次使用：补全设备标识后重新读取
      this.updateConfig({})
      cfg = this.getConfig()
    }
    return cfg
  }

  async _pullInternal(cfg) {
    const listing = await this.ug.listDir(this.paths, cfg.dir)
    const file = (listing.files || []).find((f) => f.name === cfg.fileName)
    if (!file) return { exists: false, store: emptyStore(), text: null }
    const text = await this.ug.downloadText(this.paths, file.path, { maxBytes: MAX_STORE_BYTES })
    const store = parseStore(text)
    return { exists: true, store, text }
  }

  _setOk() {
    this._lastCorruptText = null
    this._sync = { state: 'synced', error: null, lastSyncAt: new Date().toISOString() }
  }

  // 等待当前排队的同步/上传任务全部结束（自检与页面等待用）。
  whenIdle() {
    return this._chain
  }

  // 重启后若缓存里还有未上传的本地修改，自动在后台继续上传。
  resume() {
    if (this._pendingOps.length) this._flushPending().catch(() => {})
    return this.getState()
  }

  syncNow() {
    return this._enqueue(async () => {
      const cfg = this.getConfig()
      if (!cfg.enabled || !cfg.dir) {
        this._sync = { ...this._sync, state: 'disabled', error: null }
        this._emit()
        return this.getState()
      }
      if (!this.ug.configured(this.paths)) {
        this._sync = { ...this._sync, state: 'error', error: '尚未配置绿联云账号：请先到「设置 → 账号」填写绿联云账号并登录' }
        this._emit()
        return this.getState()
      }
      // 本机还有未上传的修改：先把它们提交掉
      if (this._pendingOps.length) {
        await this._flushLoop()
        if (this._sync.state === 'error' || this._sync.state === 'corrupt') return this.getState()
      }
      this._sync = { ...this._sync, state: 'syncing', error: null }
      this._emit()
      try {
        const snap = await this._pullInternal(cfg)
        this._store = snap.store
        this._setOk()
        this._saveCache()
      } catch (err) {
        if (err && err.corrupt) {
          this._lastCorruptText = String(err.text == null ? '' : err.text)
          this._sync = { ...this._sync, state: 'corrupt', error: errText(err) }
        } else {
          this._sync = { ...this._sync, state: 'error', error: errText(err) }
        }
        this._emit()
        throw new Error(this._sync.error)
      }
      this._emit()
      return this.getState()
    })
  }

  _flushPending() {
    if (this._flushActive) {
      const cur = this._flushPromise || Promise.resolve()
      return cur.then(() => this.getState())
    }
    this._flushActive = true
    const run = this._enqueue(() => this._flushLoop())
    const p = run.catch(() => undefined).then(() => {
      if (this._flushPromise === p) this._flushPromise = null
      // flushLoop 正常结束后若又出现新的待上传操作，继续下一轮；失败则等下次操作或重试
      if (!this._flushActive && this._pendingOps.length && this._sync.state !== 'error' && this._sync.state !== 'corrupt') {
        return this._flushPending()
      }
      return this.getState()
    })
    this._flushPromise = p
    return p
  }

  // 后台队列：把 _pendingOps 里的本机修改按顺序提交到 NAS。
  // 先在最新远端库上重放全部待上传操作，再上传并轮询校验；成功后才从队列移除。
  // 失败保留队列与本地乐观状态，等待下一次操作、同步或手动重试。
  async _flushLoop() {
    try {
      await this._flushLoopInner()
    } finally {
      this._flushActive = false
    }
  }

  async _flushLoopInner() {
    let cfg
    try {
      cfg = this._ensureReady()
    } catch (err) {
      this._sync = { ...this._sync, state: 'error', error: errText(err) }
      this._emit()
      return
    }
    const actor = { deviceId: cfg.deviceId, deviceName: cfg.deviceName }
    while (this._pendingOps.length) {
      const batch = this._pendingOps.slice()
      let done = false
      let lastErr = null
      for (let attempt = 1; attempt <= MAX_ATTEMPTS && !done; attempt++) {
        this._sync = { ...this._sync, state: 'syncing', error: null }
        this._emit()
        try {
          const snap = await this._pullInternal(cfg)
          const base = snap.store
          let next = base
          for (const op of batch) next = applyOperation(next, op, actor, Date.now(), { replay: attempt > 1 })
          let finalStore = next
          if (canonicalJson(next) !== canonicalJson(base)) {
            const tmpDir = fs.mkdtempSync(path.join(this.paths.tmp, 'ft-'))
            try {
              const local = path.join(tmpDir, cfg.fileName)
              fs.writeFileSync(local, JSON.stringify(next, null, 2) + '\n', 'utf8')
              await this.ug.uploadFile(this.paths, local, cfg.dir)
            } finally {
              try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch { /* 清理失败无影响 */ }
            }
            let ok = false
            for (let i = 0; i < VERIFY_RETRIES; i++) {
              await sleep(i === 0 ? WAIT_BEFORE_VERIFY_MS : VERIFY_RETRY_MS)
              try {
                const check = await this._pullInternal(cfg)
                if (canonicalJson(check.store) === canonicalJson(next)) { ok = true; finalStore = check.store; break }
              } catch (err) {
                if (err && err.corrupt) throw err
                // 读取失败继续重试
              }
            }
            if (!ok) { lastErr = new Error('云端校验未通过，可能有其它设备同时修改，正在重试'); continue }
          }
          this._pendingOps.splice(0, batch.length)
          // 提交期间可能又有新的本机操作：把它们叠加到已确认的库上继续展示与上传
          let merged = finalStore
          try {
            for (const op of this._pendingOps) merged = applyOperation(merged, op, actor, Date.now(), { replay: true })
          } catch { merged = this._store }
          this._store = merged
          this._lastCorruptText = null
          this._sync = { ...this._sync, state: 'synced', error: null, lastSyncAt: new Date().toISOString() }
          this._saveCache()
          this._emit()
          done = true
        } catch (err) {
          if (err && err.corrupt) {
            this._lastCorruptText = String(err.text == null ? '' : err.text)
            this._pendingOps = []
            this._sync = { ...this._sync, state: 'corrupt', error: errText(err) }
            this._saveCache()
            this._emit()
            return
          }
          lastErr = err
          if (err && err.definite) break
        }
        if (attempt < MAX_ATTEMPTS) await sleep(300)
      }
      if (!done) {
        this._sync = { ...this._sync, state: 'error', error: errText(lastErr) || '共享标签修改失败' }
        this._saveCache()
        this._emit()
        return
      }
    }
  }

  // 乐观提交：先在本机快照上应用并立即返回，后台队列再上传到 NAS。
  // 本机没有快照（首次使用或缓存被清）时先同步一次再应用，这次会等网络。
  mutate(op) {
    let cfg
    try {
      cfg = this._ensureReady()
    } catch (err) {
      this._sync = { ...this._sync, state: 'error', error: errText(err) }
      this._emit()
      return Promise.reject(err)
    }
    if (this._sync.state === 'corrupt') {
      return Promise.reject(logical('共享标签文件已损坏：同步/修改已停止，请先修复或重置远端文件'))
    }
    if (!this._store) {
      return this.syncNow().then(() => {
        if (!this._store) throw new Error('共享标签尚未同步：请先点「立即同步」')
        return this.mutate(op)
      })
    }
    const actor = { deviceId: cfg.deviceId, deviceName: cfg.deviceName }
    const base = this._store
    // 新标签的 id 在本机先生成并固定到操作上：乐观展示与后台上传/重放必须得到同一个 id，
    // 否则接着对同名的附加（attachTag）在云端的重放就找不到这个标签。
    const prepared = (isObj(op) && (op.type === 'createTag' || op.type === 'createAndAttachTag') && !op.id)
      ? { ...op, id: 'tag_' + crypto.randomUUID() }
      : op
    let next
    try {
      next = applyOperation(base, prepared, actor, Date.now(), { replay: false })
    } catch (err) {
      return Promise.reject(err)
    }
    if (canonicalJson(next) === canonicalJson(base)) {
      this._emit()
      return Promise.resolve(this.getState())
    }
    this._store = next
    this._pendingOps.push(prepared)
    this._saveCache()
    this._sync = { ...this._sync, state: 'syncing', error: null }
    this._emit()
    this._flushPending().catch(() => {})
    return Promise.resolve(this.getState())
  }

  retryPending() {
    if (!this._pendingOps.length) return Promise.reject(new Error('没有待重试的修改'))
    return this._flushPending().then((st) => {
      if (st.sync.state === 'error' || st.sync.state === 'corrupt') throw new Error(st.sync.error || '共享标签修改失败')
      return st
    })
  }

  exportCorrupt() {
    if (this._lastCorruptText === null) throw new Error('当前没有可导出的损坏文件内容')
    const file = path.join(this.paths.data, `shared-tags-corrupt-${Date.now()}.json`)
    fs.writeFileSync(file, this._lastCorruptText, 'utf8')
    return { path: file }
  }

  // 远端共享标签文件损坏（或不是合法格式）时：先在本机备份损坏内容，再用合法空库覆盖远端。
  // 远端文件正常时不做任何修改，只返回 alreadyValid。
  resetCorrupt() {
    return this._enqueue(async () => {
      let cfg
      try {
        cfg = this._ensureReady()
      } catch (err) {
        this._sync = { ...this._sync, state: 'error', error: errText(err) }
        this._emit()
        throw err
      }
      this._sync = { ...this._sync, state: 'syncing', error: null }
      this._emit()
      try {
        let backupPath = null
        try {
          const snap = await this._pullInternal(cfg)
          this._store = snap.store
          this._setOk()
          this._saveCache()
          this._emit()
          return { state: this.getState(), backupPath: null, alreadyValid: true }
        } catch (err) {
          if (!(err && err.corrupt)) throw err
          const text = String(err.text == null ? '' : err.text)
          const file = path.join(this.paths.data, `shared-tags-corrupt-${Date.now()}.json`)
          fs.writeFileSync(file, text, 'utf8')
          backupPath = file
        }
        const fresh = emptyStore()
        const tmpDir = fs.mkdtempSync(path.join(this.paths.tmp, 'ft-'))
        try {
          const local = path.join(tmpDir, cfg.fileName)
          fs.writeFileSync(local, JSON.stringify(fresh, null, 2) + '\n', 'utf8')
          await this.ug.uploadFile(this.paths, local, cfg.dir)
        } finally {
          try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch { /* 清理失败无影响 */ }
        }
        let ok = false
        let lastErr = null
        for (let i = 0; i < VERIFY_RETRIES; i++) {
          await sleep(i === 0 ? WAIT_BEFORE_VERIFY_MS : VERIFY_RETRY_MS)
          try {
            const check = await this._pullInternal(cfg)
            if (canonicalJson(check.store) === canonicalJson(fresh)) {
              ok = true
              this._store = check.store
              break
            }
            lastErr = new Error('重置后的共享标签文件校验不一致')
          } catch (err) {
            if (err && err.corrupt) throw err
            lastErr = err
          }
        }
        if (!ok) throw lastErr || new Error('重置后的共享标签文件未能读回')
        this._setOk()
        this._saveCache()
        this._emit()
        return { state: this.getState(), backupPath, alreadyValid: false }
      } catch (err) {
        this._sync = { ...this._sync, state: 'error', error: errText(err) }
        this._emit()
        throw new Error(errText(err))
      }
    })
  }

  // 外部（例如「设置」里的 settings:set）改动了 sharedTags 配置时作废旧快照
  reset() {
    this._store = null
    this._pendingOps = []
    this._sync = { state: 'idle', error: null, lastSyncAt: null }
    this._lastCorruptText = null
    this._saveCache()
    this._armAutoSync()
    this._emit()
  }

  updateConfig(patch) {
    const cur = loadSettings(this.paths)
    const merged = { ...cur.sharedTags, ...(isObj(patch) ? patch : {}) }
    const next = applySettingsPatch(cur, { sharedTags: merged })
    writeJsonAtomic(this.paths.settingsFile, next)
    // 配置变化后内存快照作废，等待页面重新同步
    this._store = null
    this._pendingOps = []
    this._sync = { state: 'idle', error: null, lastSyncAt: null }
    this._saveCache()
    this._armAutoSync()
    this._emit()
    return this.getState()
  }
}
