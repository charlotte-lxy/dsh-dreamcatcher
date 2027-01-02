'use strict'
import * as React from 'react'
import { rpc, errText, fmtDuration, fmtTime, fmtPercent, FILTER_TEXT, TYPE_TEXT, SITE_TEXT } from '../api.js'
import { Btn, Tag, Thumb, Notice, Spinner, Empty, Modal } from '../ui.jsx'

const h = React.createElement

function pickComparison(res) {
  if (!res) return null
  if (Array.isArray(res.videos)) return res
  if (res.comparison && Array.isArray(res.comparison.videos)) return res.comparison
  return null
}

function isPending(v) {
  if (v.pending === true) return true
  if (v.pending === false) return false
  return !v.downloaded && !v.ignored
}

function videoDate(v) {
  return v.dateText || (v.created ? fmtTime(v.created) : '')
}

function PreviewBox({ preview, more, onMore, adding, onAdd, onCancel, notify }) {
  const videos = Array.isArray(preview.videos) ? preview.videos : []
  const total = preview.total != null ? preview.total : videos.length
  const downloaded = preview.downloaded != null ? preview.downloaded : 0
  const missing = preview.missing != null ? preview.missing : Math.max(0, total - downloaded)
  return h('div', { className: 'dc-card dc-pop', style: { marginTop: 12 } },
    h('div', { className: 'dc-row', style: { alignItems: 'flex-start', gap: 12 } },
      h(Thumb, { src: preview.face, w: 84, hgt: 84, radius: 8 }),
      h('div', { className: 'dc-col dc-grow', style: { gap: 4 } },
        h('div', { className: 'dc-row', style: { gap: 6 } },
          h('span', { className: 'dc-h2' }, preview.name || '（无名称）'),
          preview.type ? h(Tag, { tone: 'brand' }, TYPE_TEXT[preview.type] || preview.type) : null,
          preview.site ? h(Tag, null, SITE_TEXT[preview.site] || preview.site) : null),
        preview.author ? h('div', { className: 'dc-hint' }, preview.author) : null,
        h('div', { className: 'dc-item-sub' },
          h('span', null, `共 ${total} 个视频`),
          h('span', null, `本地已下载 ${downloaded} 个`),
          h('span', null, `待下载 ${missing} 个`)),
        preview.exist
          ? h(Notice, { tone: 'warn' }, '该订阅已存在：添加将更新视频列表，但保留你已有的更新范围、自动下载、忽略清单等设置。')
          : null)),
    videos.length
      ? h('div', { className: 'dc-col', style: { gap: 0, marginTop: 10 } },
        videos.slice(0, more).map((v) => h('div', { key: v.id, className: 'dc-item' },
          h(Thumb, { src: v.thumb, w: 64, hgt: 36 }),
          h('span', { className: 'dc-grow' },
            h('div', { className: 'dc-item-title' }, v.title || v.id),
            h('div', { className: 'dc-item-sub' },
              h('span', null, fmtDuration(v.duration)),
              videoDate(v) ? h('span', null, videoDate(v)) : null,
              v.charging ? h(Tag, { tone: 'warn' }, '充电专属') : null)))))
      : null,
    videos.length > more
      ? h('div', { className: 'dc-row', style: { marginTop: 8 } },
        h(Btn, { size: 'sm', onClick: onMore }, `查看更多（已显示 ${more} / ${videos.length}）`),
        videos.length >= 200 ? h('span', { className: 'dc-hint' }, '预览最多展示前 200 个视频；添加后可查看完整待下载列表。') : null)
      : null,
    h('div', { className: 'dc-row', style: { marginTop: 10 } },
      h(Btn, { variant: 'primary', onClick: onAdd, disabled: adding }, adding ? h(Spinner, null) : preview.exist ? '更新订阅（保留设置）' : '添加订阅'),
      h(Btn, { onClick: onCancel, disabled: adding }, '取消')))
}

function SubCard({ sub, expanded, compare, compareLoading, selected, setSelected, busyKey, downloading, notify, reloadSubs, onOpenSettings, onToggleExpand, onCheck, onRefreshCompare, onRemove }) {
  const isOpen = expanded === sub.key
  const busy = busyKey === sub.key
  const videos = compare && Array.isArray(compare.videos) ? compare.videos : []
  const [syncing, setSyncing] = React.useState(false)
  const cloudCfg = sub.cloud && sub.cloud.provider === 'ugreen' ? sub.cloud : null
  const doSync = async () => {
    if (syncing) return
    if (!cloudCfg || !cloudCfg.dest) { notify('请先在「订阅设置」中选择云同步上传位置', 'error'); return }
    setSyncing(true)
    try {
      const res = await rpc('subs:sync', { key: sub.key })
      notify(res && res.message ? res.message : '云同步完成')
      await reloadSubs()
    } catch (e) { notify(errText(e), 'error') } finally { setSyncing(false) }
  }
  const pendingVideos = videos.filter(isPending)
  const ignored = Array.isArray(sub.ignored) ? sub.ignored : []
  const updatesCount = Array.isArray(sub.updates) ? sub.updates.length : null
  const total = sub.totalCount != null ? sub.totalCount : (sub.lastCount != null ? sub.lastCount : (sub.videos != null && Array.isArray(sub.videos) ? sub.videos.length : '—'))
  const sel = selected || new Set()
  const selectedPending = pendingVideos.filter((v) => sel.has(v.id))

  const toggleSel = (id) => {
    const next = new Set(sel)
    if (next.has(id)) next.delete(id); else next.add(id)
    setSelected(next)
  }
  const selectAll = () => setSelected(new Set(pendingVideos.map((v) => v.id)))
  const selectNone = () => setSelected(new Set())

  const ignoreMany = async (ids) => {
    if (!ids.length) return
    try {
      await rpc('subs:ignore', { key: sub.key, ids })
      notify(ids.length === 1 ? '已忽略该视频' : `已忽略 ${ids.length} 个视频`)
      await reloadSubs()
      await onRefreshCompare(sub.key, 'compare')
    } catch (e) { notify(errText(e), 'error') }
  }
  const unignore = async (id) => {
    try {
      await rpc('subs:unignore', { key: sub.key, ids: [id] })
      notify('已恢复该视频')
      await reloadSubs()
      await onRefreshCompare(sub.key, 'check')
    } catch (e) { notify(errText(e), 'error') }
  }
  const downloadSelected = async () => {
    if (!selectedPending.length) return
    let ok = 0
    let firstErr = ''
    for (const v of selectedPending) {
      try {
        await rpc('video:download', {
          url: v.url || v.webpage_url || '', site: sub.site, id: v.id, title: v.title || v.id,
          uploader: v.subAuthor || sub.author || sub.name || '', duration: Number(v.duration) || 0,
          thumbnail: v.thumb || '',
          subKey: sub.key,
        })
        ok++
      } catch (e) { if (!firstErr) firstErr = errText(e) }
    }
    if (firstErr) notify(`已加入下载队列 ${ok} 个，失败 ${selectedPending.length - ok} 个：${firstErr}`, ok ? 'info' : 'error')
    else notify(`已加入下载队列 ${ok} 个视频`)
    setSelected(new Set())
  }

  return h('div', { className: 'dc-card' },
    h('div', { className: 'dc-row', style: { alignItems: 'flex-start', gap: 12 } },
      h(Thumb, { src: sub.face, w: 64, hgt: 64, radius: 8 }),
      h('div', { className: 'dc-col dc-grow', style: { gap: 3 } },
        h('div', { className: 'dc-row', style: { gap: 6 } },
          h('span', { className: 'dc-h2' }, sub.name || sub.key),
          h(Tag, { tone: 'brand' }, TYPE_TEXT[sub.type] || sub.type || '订阅'),
          h(Tag, null, SITE_TEXT[sub.site] || sub.site || ''),
          sub.autoDownload ? h(Tag, { tone: 'ok' }, '自动下载') : null,
          sub.latestOnly ? h(Tag, null, '仅拉最新') : null,
          sub.filter && sub.filter !== 'all' ? h(Tag, null, FILTER_TEXT[sub.filter] || sub.filter) : null,
          cloudCfg ? h(Tag, { tone: 'brand' }, '云同步') : null,
          sub.fixedTags && sub.fixedTags.length ? h(Tag, null, `固定标签 ${sub.fixedTags.length}`) : null),
        h('div', { className: 'dc-item-sub' },
          h('span', null, `视频总数 ${total}`),
          h('span', null, `待下载 ${updatesCount != null ? updatesCount : '—'} 个`),
          h('span', null, `忽略 ${ignored.length} 个`),
          h('span', null, `上次检查 ${sub.lastCheckAt ? fmtTime(sub.lastCheckAt) : '尚未检查'}`)),
        cloudCfg
          ? h('div', { className: 'dc-item-sub' },
            h('span', null, `云同步：${cloudCfg.dest || '未选择上传位置'}`),
            cloudCfg.autoUpload ? h('span', null, '下载完成自动上传') : h('span', null, '手动同步'),
            cloudCfg.deleteLocal ? h('span', null, '上传成功后删除本地') : null)
          : null,
        sub.author && sub.author !== sub.name ? h('div', { className: 'dc-hint' }, sub.author) : null),
      sub.fixedTags && sub.fixedTags.length
        ? h('div', { className: 'dc-row', style: { gap: 4, flexWrap: 'wrap', marginTop: 2 } },
          h('span', { className: 'dc-hint' }, '固定标签'),
          sub.fixedTags.map((t, i) => h(Tag, { key: `${t}-${i}`, title: String(t) }, String(t))))
        : null,
      h('div', { className: 'dc-row', style: { gap: 6, flexShrink: 0 } },
        h(Btn, { size: 'sm', onClick: () => onCheck(sub), disabled: busy || compareLoading },
          busy ? h(Spinner, { label: '检查中' }) : '检查更新'),
        h(Btn, { size: 'sm', onClick: () => onOpenSettings(sub.key) }, '订阅设置'),
        h(Btn, { size: 'sm', variant: 'ghost', onClick: () => onToggleExpand(sub) }, isOpen ? '收起' : '展开'))),
    isOpen
      ? h('div', { style: { marginTop: 10 } },
        cloudCfg
          ? h('div', { className: 'dc-card dc-col', style: { gap: 6, marginBottom: 10 } },
            h('div', { className: 'dc-row', style: { gap: 8 } },
              h('span', { className: 'dc-h3' }, '云同步（绿联云）'),
              h('span', { className: 'dc-grow' }),
              h(Btn, { size: 'sm', variant: 'primary', onClick: doSync, disabled: syncing || downloading }, syncing ? h(Spinner, { label: '同步中' }) : '立即同步')),
            h('div', { className: 'dc-hint' }, `上传位置：${cloudCfg.dest || '未选择'}`),
            cloudCfg.lastRunAt
              ? h('div', { className: 'dc-hint' }, `上次同步：${fmtTime(cloudCfg.lastRunAt)}${cloudCfg.last ? ` · 上传 ${cloudCfg.last.uploaded || 0} · 跳过 ${cloudCfg.last.skipped || 0} · 失败 ${cloudCfg.last.failed || 0}` : ''}${cloudCfg.last && cloudCfg.last.error ? ` · ${cloudCfg.last.error}` : ''}`)
              : null)
          : h('div', { className: 'dc-hint', style: { marginBottom: 8 } }, '未开启云同步：可在「订阅设置」中选择绿联云上传位置并开启自动上传。'),
        compareLoading
          ? h('div', { className: 'dc-empty' }, h(Spinner, { label: '正在比较订阅与本地文件…' }))
          : !compare
            ? h('div', { className: 'dc-row' },
              h(Notice, { tone: 'error' }, '尚未获取比较结果'),
              h(Btn, { size: 'sm', onClick: () => onRefreshCompare(sub.key, 'compare') }, '重新比较'))
            : h(React.Fragment, null,
              h('div', { className: 'dc-row', style: { gap: 8 } },
                h(Btn, { size: 'sm', onClick: selectAll, disabled: !pendingVideos.length || downloading }, '全选待下载'),
                h(Btn, { size: 'sm', onClick: selectNone, disabled: !selectedPending.length || downloading }, '取消选择'),
                h('span', { className: 'dc-hint' }, `待下载 ${pendingVideos.length} 个 · 已选 ${selectedPending.length} 个`),
                h('span', { className: 'dc-grow' }),
                h(Btn, { size: 'sm', onClick: () => ignoreMany(selectedPending.map((v) => v.id)), disabled: !selectedPending.length || downloading },
                  `批量忽略（${selectedPending.length}）`),
                h(Btn, { size: 'sm', variant: 'primary', onClick: downloadSelected, disabled: !selectedPending.length || downloading },
                  downloading ? h(Spinner, { label: '加入中' }) : `批量下载（${selectedPending.length}）`)),
              pendingVideos.length
                ? h('div', { className: 'dc-col', style: { gap: 0, marginTop: 8 } },
                  pendingVideos.slice(0, 300).map((v) => h('div', { key: v.id, className: 'dc-item' },
                    h('input', { type: 'checkbox', checked: sel.has(v.id), onChange: () => toggleSel(v.id), disabled: downloading, 'aria-label': `选择 ${v.title || v.id}` }),
                    h(Thumb, { src: v.thumb, w: 64, hgt: 36 }),
                    h('span', { className: 'dc-grow' },
                      h('div', { className: 'dc-item-title' }, v.title || v.id),
                      h('div', { className: 'dc-item-sub' },
                        h('span', null, fmtDuration(v.duration)),
                        videoDate(v) ? h('span', null, videoDate(v)) : null,
                        v.charging ? h(Tag, { tone: 'warn' }, '充电专属') : null)),
                    h(Btn, { size: 'sm', variant: 'ghost', onClick: () => ignoreMany([v.id]), disabled: downloading }, '忽略'))),
                  pendingVideos.length > 300 ? h('div', { className: 'dc-hint', style: { marginTop: 6 } }, '待下载视频较多，仅列出前 300 个；可使用“全选待下载”后批量下载。') : null)
                : h(Empty, null, '没有待下载的视频。可点击“检查更新”重新获取。'),
              compare.videos && compare.videos.length > pendingVideos.length
                ? h('div', { className: 'dc-hint', style: { marginTop: 6 } },
                  `比较结果：共 ${compare.videos.length} 个视频，其中待下载 ${pendingVideos.length} 个；已下载或已忽略的不在此列。`)
                : null,
              ignored.length
                ? h('div', { style: { marginTop: 8 } },
                  h('div', { className: 'dc-h3' }, `忽略清单（${ignored.length}）`),
                  ignored.map((it) => h('div', { key: it.id, className: 'dc-item' },
                    h('span', { className: 'dc-grow' },
                      h('div', { className: 'dc-item-title' }, it.title || it.id),
                      h('div', { className: 'dc-item-sub' },
                        h('span', null, fmtDuration(it.duration)),
                      it.ignoredAt ? h('span', null, `忽略于 ${fmtTime(it.ignoredAt)}`) : null)),
                    h(Btn, { size: 'sm', variant: 'ghost', onClick: () => unignore(it.id) }, '恢复'))))
                : null))
      : null,
    !isOpen
      ? h('div', { className: 'dc-row', style: { marginTop: 8 } },
        h(Btn, { size: 'sm', variant: 'ghost', onClick: () => onRemove(sub) }, '取消订阅'))
      : null)
}

export function SubsPage({ subs, settings, notify, auth, reloadSubs, doneTick, tasks, onOpenSettings }) {
  const [url, setUrl] = React.useState('')
  const [previewLoading, setPreviewLoading] = React.useState(false)
  const [preview, setPreview] = React.useState(null)
  const [previewMore, setPreviewMore] = React.useState(10)
  const [previewErr, setPreviewErr] = React.useState('')
  const [adding, setAdding] = React.useState(false)
  const [expanded, setExpanded] = React.useState(null)
  const [compare, setCompare] = React.useState(null)
  const [compareKey, setCompareKey] = React.useState(null)
  const [compareLoading, setCompareLoading] = React.useState(false)
  const [selected, setSelected] = React.useState({})
  const [busyKey, setBusyKey] = React.useState(null)
  const [downloading, setDownloading] = React.useState(false)
  const [removing, setRemoving] = React.useState(null)
  const sRef = React.useRef({})
  sRef.current = { expanded, compare }

  const refreshCompare = React.useCallback(async (key, mode) => {
    setCompareKey(key)
    setCompareLoading(true)
    try {
      const res = await rpc(mode === 'check' ? 'subs:check' : 'subs:compare', { key })
      const cmp = pickComparison(res) || (res && res.comparison) || null
      setCompare(cmp)
      setSelected((prev) => {
        const next = { ...prev }
        const set = new Set()
        if (cmp && Array.isArray(cmp.videos)) {
          for (const v of cmp.videos) {
            if (isPending(v) && v.selected) set.add(v.id)
          }
          if (!set.size && cmp.videos) {
            for (const v of cmp.videos) if (isPending(v)) set.add(v.id)
          }
        }
        next[key] = set
        return next
      })
      return cmp
    } catch (e) {
      notify(errText(e), 'error')
      return null
    } finally {
      setCompareLoading(false)
    }
  }, [notify])

  const check = React.useCallback(async (sub) => {
    setBusyKey(sub.key)
    try {
      const cmp = await refreshCompare(sub.key, 'check')
      if (cmp) notify(`「${sub.name || sub.key}」检查完成：待下载 ${(cmp.videos || []).filter(isPending).length} 个`)
      await reloadSubs()
    } finally { setBusyKey(null) }
  }, [refreshCompare, reloadSubs, notify])

  const toggleExpand = React.useCallback(async (sub) => {
    if (sRef.current.expanded === sub.key) {
      setExpanded(null)
      setCompare(null)
      setCompareKey(null)
      return
    }
    setExpanded(sub.key)
    setCompare(null)
    setCompareKey(sub.key)
    await refreshCompare(sub.key, 'compare')
  }, [refreshCompare])

  const doPreview = async () => {
    const u = url.trim()
    if (!u) { notify('请先粘贴订阅链接', 'error'); return }
    setPreviewLoading(true)
    setPreviewErr('')
    setPreview(null)
    try {
      const res = await rpc('subs:preview', { url: u })
      setPreview(res || null)
      setPreviewMore(10)
    } catch (e) {
      setPreviewErr(errText(e))
    } finally { setPreviewLoading(false) }
  }

  const doAdd = async () => {
    if (!preview) return
    setAdding(true)
    try {
      const res = await rpc('subs:addPreview', { url: preview.url || url.trim() })
      const exist = !!(preview.exist || (res && res.exist))
      notify(exist ? '已更新订阅（保留原有设置）' : '订阅已添加')
      setPreview(null)
      setUrl('')
      await reloadSubs()
    } catch (e) { notify(errText(e), 'error') } finally { setAdding(false) }
  }

  const askRemove = (sub) => setRemoving(sub)
  const doRemove = async () => {
    if (!removing) return
    const key = removing.key
    setRemoving(null)
    try {
      await rpc('subs:remove', { key })
      notify('已取消订阅（已下载的文件保留）')
      if (sRef.current.expanded === key) { setExpanded(null); setCompare(null); setCompareKey(null) }
      await reloadSubs()
    } catch (e) { notify(errText(e), 'error') }
  }

  // 下载任务结束后自动刷新当前展开的比较
  const lastDone = React.useRef(doneTick)
  React.useEffect(() => {
    if (lastDone.current === doneTick) return
    lastDone.current = doneTick
    const cur = sRef.current.expanded
    if (cur) refreshCompare(cur, 'compare')
  }, [doneTick, refreshCompare])

  const list = Array.isArray(subs) ? subs : []
  const sorted = list.slice().sort((a, b) => (Number(b.addedAt) || 0) - (Number(a.addedAt) || 0))
  const biliNotLogged = auth && auth.loggedIn === false

  return h('div', { className: 'dc-col', style: { gap: 12 } },
    h('div', { className: 'dc-h2' }, '订阅'),
    biliNotLogged
      ? h(Notice, { tone: 'warn' }, '尚未登录哔哩哔哩：检查 B 站订阅、获取 UP 主列表等操作需要先在「设置 → 账号」中登录；Hanime 订阅不受影响。')
      : null,
    h('div', { className: 'dc-card' },
      h('div', { className: 'dc-h3' }, '添加订阅'),
      h('div', { className: 'dc-row', style: { gap: 8 } },
        h('input', {
          className: 'dc-input dc-grow', value: url, onChange: (e) => setUrl(e.target.value),
          placeholder: '粘贴 B 站 UP 主空间链接 / b23.tv 短链，或 hanime1.me 的播放清单、上传者、搜索链接',
          onKeyDown: (e) => { if (e.key === 'Enter') doPreview() },
          'aria-label': '订阅链接',
        }),
        h(Btn, { variant: 'primary', onClick: doPreview, disabled: previewLoading || !url.trim() }, previewLoading ? h(Spinner, { label: '搜索中' }) : '搜索订阅')),
      h('div', { className: 'dc-hint', style: { marginTop: 6 } },
        '支持：B 站 UP 主空间（space.bilibili.com/<mid> 或 b23.tv 短链）；Hanime1.me 播放清单（/playlist?list=…）、上传者（/user/<数字>）、搜索（/search?query=…）。'),
      previewErr ? h('div', { style: { marginTop: 10 } }, h(Notice, { tone: 'error' }, previewErr)) : null,
      preview ? h(PreviewBox, {
        preview, more: previewMore, adding,
        onMore: () => setPreviewMore((n) => n + 10),
        onAdd: doAdd,
        onCancel: () => { setPreview(null); setPreviewErr('') },
        notify,
      }) : null),
    h('div', { className: 'dc-row' },
      h('div', { className: 'dc-h3' }, `我的订阅（${list.length}）`),
      h('span', { className: 'dc-grow' }),
      h('span', { className: 'dc-hint' },
        settings && settings.subAutoCheck
          ? `后台自动检测已开启：每 ${settings.subCheckInterval || 60} 分钟`
          : '后台自动检测未开启（可在「设置 → 订阅下载」中开启）')),
    sorted.length
      ? sorted.map((sub) => h(SubCard, {
        key: sub.key, sub,
        expanded: expanded === sub.key,
        compare: compareKey === sub.key ? compare : null,
        compareLoading: compareLoading && compareKey === sub.key,
        selected: selected[sub.key],
        setSelected: (next) => setSelected((prev) => ({ ...prev, [sub.key]: next })),
        busyKey, downloading, notify, reloadSubs,
        onOpenSettings: onOpenSettings || (() => {}),
        onToggleExpand: toggleExpand,
        onCheck: check,
        onRefreshCompare: refreshCompare,
        onRemove: askRemove,
      }))
      : h('div', { className: 'dc-empty' }, '还没有订阅。在上方粘贴链接，搜索后添加到订阅列表。'),
    removing ? h(Modal, {
      title: '取消订阅', width: 440,
      onClose: () => setRemoving(null),
      footer: h(React.Fragment, null,
        h(Btn, { onClick: () => setRemoving(null) }, '再想想'),
        h(Btn, { variant: 'danger', onClick: doRemove }, '确定取消订阅')),
    }, h('div', { className: 'dc-col', style: { gap: 8 } },
      h('div', null, `确定取消订阅「${removing.name || removing.key}」吗？`),
      h('div', { className: 'dc-hint' }, '这会删除订阅及其设置（更新范围、自动下载、忽略清单、云同步设置等），但不会删除已经下载到本地的文件和已上传到云端的内容。')))
      : null)
}
