'use strict'
import * as React from 'react'
import { rpc, errText, fmtDuration, fmtTime, SITE_TEXT } from '../api.js'
import { Btn, Checkbox, Notice, SegTabs, Spinner, Tag, Thumb, Empty } from '../ui.jsx'

const h = React.createElement

function useNotifyErr(notify) {
  return React.useCallback((e) => notify(errText(e), 'error'), [notify])
}

/** 资源获取：单资源解析下载 + B 站 UP 主视频列表批量下载。 */
export function FetchPage({ notify, auth, mode: modeProp, onModeChange }) {
  const [modeState, setModeState] = React.useState('single')
  const mode = modeProp === 'up' || modeProp === 'single' ? modeProp : modeState
  const setMode = React.useCallback((m) => {
    setModeState(m)
    if (typeof onModeChange === 'function') onModeChange(m)
  }, [onModeChange])
  const [history, setHistory] = React.useState({ single: [], up: [] })
  React.useEffect(() => {
    let alive = true
    rpc('history:list').then((all) => {
      if (alive && all && typeof all === 'object') {
        setHistory({ single: Array.isArray(all.single) ? all.single : [], up: Array.isArray(all.up) ? all.up : [] })
      }
    }).catch(() => {})
    return () => { alive = false }
  }, [])
  const remember = React.useCallback((type, rawUrl, meta) => {
    const url = String(rawUrl || '').trim()
    if (!url) return
    const extra = meta && typeof meta === 'object' ? meta : {}
    setHistory((prev) => {
      const prevList = prev[type] || []
      const old = prevList.find((it) => it && it.url === url)
      const merged = { ...(old || {}), ...extra, url, at: Date.now() }
      // 请求未带结果摘要时保留之前缓存的摘要，避免只刷新排序就把结果清掉
      if (extra.probe === undefined && old && old.probe) merged.probe = old.probe
      if (extra.data === undefined && old && old.data) merged.data = old.data
      const list = [merged, ...prevList.filter((it) => it && it.url !== url)].slice(0, 30)
      return { ...prev, [type]: list }
    })
    rpc('history:add', { type, url, meta: extra }).catch(() => {})
  }, [])
  const removeHistory = React.useCallback((type, url) => {
    setHistory((prev) => ({ ...prev, [type]: (prev[type] || []).filter((it) => it && it.url !== url) }))
    rpc('history:remove', { type, url }).catch(() => {})
  }, [])
  return h('div', { className: 'dc-page' },
    h(SegTabs, {
      value: mode, onChange: setMode,
      options: [{ value: 'single', label: '单资源' }, { value: 'up', label: 'UP 主资源（B 站）' }],
    }),
    mode === 'single'
      ? h(SingleResource, { notify, auth, history: history.single, onRemember: remember, onRemoveHistory: removeHistory })
      : h(UpResources, { notify, history: history.up, onRemember: remember, onRemoveHistory: removeHistory }),
  )
}

function SingleResource({ notify, auth, history, onRemember, onRemoveHistory }) {
  const fail = useNotifyErr(notify)
  const [url, setUrl] = React.useState('')
  const [probing, setProbing] = React.useState(false)
  const [probe, setProbe] = React.useState(null)
  const [probeErr, setProbeErr] = React.useState('')
  const [audioOnly, setAudioOnly] = React.useState(false)
  const [maxHeight, setMaxHeight] = React.useState('0')
  const [submitting, setSubmitting] = React.useState(false)

  const doProbe = async (input) => {
    const u = String(input === undefined ? url : input).trim()
    if (!u || probing) return
    setProbing(true); setProbeErr(''); setProbe(null)
    try {
      const info = await rpc('video:probe', { url: u })
      setProbe(info || null)
      setMaxHeight('0'); setAudioOnly(false)
      if (info && onRemember) {
        onRemember('single', u, {
          title: info.title || '', bvid: info.id || '', thumb: info.thumbnail || '',
          site: info.site || '', probe: info,
        })
      }
    } catch (e) {
      setProbeErr(errText(e))
    } finally { setProbing(false) }
  }

  const doDownload = async () => {
    if (!probe || submitting) return
    setSubmitting(true); setProbeErr('')
    try {
      // 点下载时由宿主先确认视频仍存在/可连通（下架或消失会在此抛出错误，不会加入队列）
      const res = await rpc('video:download', {
        url: probe.webpage_url || url.trim(),
        site: probe.site, id: probe.id, title: probe.title, uploader: probe.uploader,
        duration: probe.duration, thumbnail: probe.thumbnail,
        audioOnly, maxHeight: audioOnly ? 0 : Number(maxHeight) || 0,
      })
      notify(`已加入下载队列：${probe.title || probe.id || ''}`)
      if (!res || !res.taskId) notify('任务已提交，请在上方「任务列表」查看进度')
    } catch (e) {
      setProbeErr(errText(e))
      fail(e)
    } finally { setSubmitting(false) }
  }

  const pickHistory = (it) => {
    if (!it) return
    setUrl(it.url); setProbeErr(''); setMaxHeight('0'); setAudioOnly(false)
    if (it.probe && typeof it.probe === 'object') {
      // 点击记录直接展示上次保存的解析结果，不再重新搜索
      setProbe(it.probe)
      return
    }
    // 旧记录没有缓存详情时才重新解析
    setProbe(null)
    doProbe(it.url)
  }

  const heights = React.useMemo(() => {
    const list = (probe && probe.formats) || []
    return [...new Set(list.map((f) => Number(f.height) || 0).filter((x) => x > 0))].sort((a, b) => b - a)
  }, [probe])

  return h(React.Fragment, null,
    h('div', { className: 'dc-card' },
      h('div', { className: 'dc-row-nowrap' },
        h('input', {
          className: 'dc-input dc-grow', placeholder: '粘贴视频链接：bilibili.com/video/BV… / hanime1.me/watch?v=… / YouTube 链接',
          value: url, onChange: (e) => setUrl(e.target.value),
          onKeyDown: (e) => { if (e.key === 'Enter') doProbe() },
          'aria-label': '视频链接', spellCheck: false,
        }),
        h(Btn, { variant: 'primary', onClick: () => doProbe(), disabled: probing || !url.trim() }, probing ? h(Spinner, null) : '解析')),
      probeErr ? h('div', { style: { marginTop: 8 } }, h(Notice, { tone: 'error' }, probeErr)) : null,
      !auth || !auth.loggedIn
        ? h('div', { className: 'dc-hint', style: { marginTop: 8 } }, '提示：尚未登录 B 站，普通视频可下载；充电专属内容需先到「设置 → 账号」扫码登录。')
        : null),

    h(SearchHistory, {
      title: '单资源搜索记录',
      items: history || [],
      hint: '点击记录直接查看上次结果，无需重新搜索',
      onPick: pickHistory,
      onRemove: (u) => onRemoveHistory && onRemoveHistory('single', u),
    }),

    probe
      ? h('div', { className: 'dc-card dc-pop' },
        h('div', { className: 'dc-row', style: { marginBottom: 8 } },
          h(Tag, { tone: 'brand' }, SITE_TEXT[probe.site] || probe.site || '视频'),
          probe.upowerExclusive ? h(Tag, { tone: 'warn' }, '充电专属') : null,
          h('span', { className: 'dc-hint' }, probe.id || '')),
        h('div', { className: 'dc-row', style: { alignItems: 'flex-start', gap: 12 } },
          h(Thumb, { src: probe.thumbnail, w: 176, hgt: 100 }),
          h('div', { className: 'dc-grow dc-col', style: { gap: 4 } },
            h('div', { className: 'dc-h3', style: { wordBreak: 'break-word' } }, probe.title || '（无标题）'),
            h('div', { className: 'dc-item-sub' },
              h('span', null, probe.uploader || '未知作者'),
              h('span', null, fmtDuration(probe.duration)),
              probe.tags && probe.tags.length ? h('span', null, probe.tags.slice(0, 6).map((t) => `#${t}`).join(' ')) : null),
            probe.warnings && probe.warnings.length
              ? probe.warnings.map((w, i) => h(Notice, { key: i, tone: 'warn' }, w))
              : null)),
        h('div', { className: 'dc-divider' }),
        h('div', { className: 'dc-row', style: { alignItems: 'flex-end' } },
          h('label', { className: 'dc-field', style: { width: 200 } },
            h('span', { className: 'dc-field-label' }, '画质'),
            h('select', {
              className: 'dc-input dc-select', value: maxHeight, disabled: audioOnly,
              onChange: (e) => setMaxHeight(e.target.value),
            },
            h('option', { value: '0' }, '最高画质（默认）'),
            heights.map((hh) => h('option', { key: hh, value: String(hh) }, `不超过 ${hh}p`)))),
          h('div', { style: { paddingBottom: 6 } },
            h(Checkbox, { checked: audioOnly, onChange: setAudioOnly, label: '仅下载音频' })),
          h('span', { className: 'dc-grow' }),
          h(Btn, { variant: 'primary', onClick: doDownload, disabled: submitting }, submitting ? h(Spinner, null) : audioOnly ? '下载音频' : '下载')),
        h('div', { className: 'dc-hint', style: { marginTop: 6 } },
          probe.site === 'bilibili' ? '命名：上传者_上传日期_标题[BV 号]（B 站充电视频若只能取到试看片段，完成后会提示）。' :
            probe.site === 'hanime' ? `命名：上传者_上传日期_标题 [${probe.id || 'id'}]` :
              '将使用 yt-dlp 的默认命名模板（上传者_上传日期_标题 [id]）。'))
      : null,
  )
}

function ym(ts) {
  const d = new Date(ts)
  if (isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function UpResources({ notify, history, onRemember, onRemoveHistory }) {
  const [upUrl, setUpUrl] = React.useState('')
  const [upLoading, setUpLoading] = React.useState(false)
  const [upData, setUpData] = React.useState(null)
  const [upErr, setUpErr] = React.useState('')
  const [sel, setSel] = React.useState(() => new Set())
  const [fCharge, setFCharge] = React.useState('all')
  const [mFrom, setMFrom] = React.useState('')
  const [mTo, setMTo] = React.useState('')
  const [durMin, setDurMin] = React.useState('')
  const [durMax, setDurMax] = React.useState('')
  const [batchBusy, setBatchBusy] = React.useState(false)

  const resetFilters = () => { setFCharge('all'); setMFrom(''); setMTo(''); setDurMin(''); setDurMax('') }

  const doList = async (input) => {
    const u = String(input === undefined ? upUrl : input).trim()
    if (!u || upLoading) return
    setUpLoading(true); setUpErr(''); setUpData(null); setSel(new Set())
    try {
      const data = await rpc('up:list', { url: u })
      const videos = ((data && data.videos) || []).slice().sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0))
      const merged = { ...data, videos }
      setUpData(merged)
      resetFilters()
      if (onRemember) {
        const latest = videos[0] || null
        onRemember('up', u, {
          name: merged.author || merged.name || '',
          face: merged.face || '',
          mid: merged.mid || 0,
          title: latest ? latest.title || '' : '',
          bvid: latest ? latest.id || '' : '',
          thumb: latest ? latest.thumb || '' : '',
          total: merged.total || videos.length,
          data: merged,
        })
      }
    } catch (e) {
      setUpErr(errText(e))
    } finally { setUpLoading(false) }
  }

  const pickUpHistory = (it) => {
    if (!it) return
    setUpUrl(it.url); setUpErr(''); setSel(new Set())
    if (it.data && Array.isArray(it.data.videos)) {
      // 点击记录直接使用上次保存的视频列表，不再重新搜索
      const videos = it.data.videos.slice().sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0))
      setUpData({ ...it.data, videos })
      resetFilters()
      return
    }
    setUpData(null)
    doList(it.url)
  }

  const err = React.useMemo(() => {
    const mn = durMin.trim() === '' ? null : Number(durMin)
    const mx = durMax.trim() === '' ? null : Number(durMax)
    if (mn !== null && (!Number.isFinite(mn) || mn < 0)) return '最短时长需为不小于 0 的数字'
    if (mx !== null && (!Number.isFinite(mx) || mx < 0)) return '最长时长需为不小于 0 的数字'
    if (mn !== null && mx !== null && mn > mx) return '最短时长不能大于最长时长'
    return ''
  }, [durMin, durMax])

  const visible = React.useMemo(() => {
    if (!upData) return []
    const mn = durMin.trim() === '' ? null : Number(durMin)
    const mx = durMax.trim() === '' ? null : Number(durMax)
    return upData.videos.filter((v) => {
      if (fCharge === 'charging' && !v.charging) return false
      if (fCharge === 'normal' && v.charging) return false
      if (mFrom && ym(v.created) && ym(v.created) < mFrom) return false
      if (mTo && ym(v.created) && ym(v.created) > mTo) return false
      if ((mn !== null || mx !== null) && !err) {
        const m = (Number(v.duration) || 0) / 60
        if (mn !== null && m < mn) return false
        if (mx !== null && m > mx) return false
      }
      return true
    })
  }, [upData, fCharge, mFrom, mTo, durMin, durMax, err])

  const toggle = (id) => {
    setSel((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  }
  const selectVisible = () => setSel((prev) => { const n = new Set(prev); visible.forEach((v) => n.add(v.id)); return n })
  const unselectVisible = () => setSel((prev) => { const n = new Set(prev); visible.forEach((v) => n.delete(v.id)); return n })

  const batchDownload = async () => {
    if (!upData || batchBusy) return
    const chosen = upData.videos.filter((v) => sel.has(v.id))
    if (!chosen.length) return notify('请先勾选要下载的视频')
    setBatchBusy(true)
    let ok = 0
    const fails = []
    for (const v of chosen) {
      try {
        await rpc('video:download', {
          url: v.url, site: 'bilibili', id: v.id, title: v.title,
          uploader: upData.author || upData.name || '', duration: v.duration, thumbnail: v.thumb,
        })
        ok++
      } catch (e) {
        fails.push(errText(e))
      }
    }
    setBatchBusy(false)
    if (fails.length) notify(`已加入下载队列 ${ok} 个，失败 ${fails.length} 个：${fails[0]}`, 'error')
    else notify(`已加入下载队列 ${ok} 个视频`)
  }

  return h(React.Fragment, null,
    h('div', { className: 'dc-card' },
      h('div', { className: 'dc-row-nowrap' },
        h('input', {
          className: 'dc-input dc-grow',
          placeholder: '粘贴 B 站 UP 主空间链接：https://space.bilibili.com/<mid>（也支持 b23.tv 短链）',
          value: upUrl, onChange: (e) => setUpUrl(e.target.value),
          onKeyDown: (e) => { if (e.key === 'Enter') doList() },
          'aria-label': 'UP 主空间链接', spellCheck: false,
        }),
        h(Btn, { variant: 'primary', onClick: () => doList(), disabled: upLoading || !upUrl.trim() }, upLoading ? h(Spinner, null) : '获取视频列表')),
      upErr ? h('div', { style: { marginTop: 8 } }, h(Notice, { tone: 'error' }, upErr)) : null,
      upLoading ? h('div', { className: 'dc-hint', style: { marginTop: 8 } }, '正在获取 UP 主的全部视频（含充电视频），数量多时需要稍等…') : null),

    h(SearchHistory, {
      title: 'UP 主搜索记录',
      items: history || [],
      hint: '点击记录直接查看上次的视频列表，无需重新搜索',
      onPick: pickUpHistory,
      onRemove: (u) => onRemoveHistory && onRemoveHistory('up', u),
    }),

    upData
      ? h('div', { className: 'dc-card' },
        h('div', { className: 'dc-row' },
          upData.face ? h('img', { src: upData.face, alt: '', style: { width: 34, height: 34, borderRadius: '50%', objectFit: 'cover' }, referrerPolicy: 'no-referrer' }) : null,
          h('span', { className: 'dc-h2' }, upData.author || upData.name || `UP ${upData.mid || ''}`),
          h(Tag, { tone: 'brand' }, 'B 站 UP 主'),
          h('span', { className: 'dc-hint' }, `共 ${upData.total || upData.videos.length} 个视频 · 当前筛选可见 ${visible.length} 个`)),
        h('div', { className: 'dc-divider' }),
        h('div', { className: 'dc-filters', role: 'group', 'aria-label': '筛选视频' },
          h('label', { className: 'dc-field' },
            h('span', { className: 'dc-field-label' }, '充电状态'),
            h('select', { className: 'dc-input dc-select', value: fCharge, onChange: (e) => setFCharge(e.target.value) },
              h('option', { value: 'all' }, '全部'),
              h('option', { value: 'normal' }, '仅普通视频'),
              h('option', { value: 'charging' }, '仅充电视频'))),
          h('label', { className: 'dc-field' },
            h('span', { className: 'dc-field-label' }, '上传月份起'),
            h('input', { type: 'month', className: 'dc-input', value: mFrom, onChange: (e) => setMFrom(e.target.value) })),
          h('label', { className: 'dc-field' },
            h('span', { className: 'dc-field-label' }, '上传月份止'),
            h('input', { type: 'month', className: 'dc-input', value: mTo, onChange: (e) => setMTo(e.target.value) })),
          h('label', { className: 'dc-field' },
            h('span', { className: 'dc-field-label' }, '时长 ≥（分钟）'),
            h('input', { type: 'number', min: 0, className: 'dc-input', value: durMin, onChange: (e) => setDurMin(e.target.value), placeholder: '不限' })),
          h('label', { className: 'dc-field' },
            h('span', { className: 'dc-field-label' }, '时长 ≤（分钟）'),
            h('input', { type: 'number', min: 0, className: 'dc-input', value: durMax, onChange: (e) => setDurMax(e.target.value), placeholder: '不限' })),
          h(Btn, { variant: 'ghost', size: 'sm', onClick: resetFilters }, '重置筛选')),
        err ? h('div', { style: { marginTop: 6 } }, h(Notice, { tone: 'error' }, err)) : null,
        h('div', { className: 'dc-row', style: { marginTop: 10 } },
          h(Btn, { size: 'sm', onClick: selectVisible, disabled: !visible.length }, '全选当前可见'),
          h(Btn, { size: 'sm', onClick: unselectVisible, disabled: !visible.length }, '取消当前可见'),
          h(Btn, { size: 'sm', variant: 'ghost', onClick: () => setSel(new Set()), disabled: !sel.size }, '清空选择'),
          h('span', { className: 'dc-hint' }, `已选 ${sel.size} 个`),
          h('span', { className: 'dc-grow' }),
          h(Btn, { variant: 'primary', size: 'sm', onClick: batchDownload, disabled: batchBusy || !sel.size }, batchBusy ? h(Spinner, null) : `批量下载（${sel.size}）`)),
        h('div', { className: 'dc-divider' }),
        visible.length === 0
          ? h(Empty, null, '没有符合当前筛选条件的视频')
          : visible.slice(0, 400).map((v) => h('label', { key: v.id, className: 'dc-item', style: { cursor: 'pointer' } },
            h('input', { type: 'checkbox', checked: sel.has(v.id), onChange: () => toggle(v.id), style: { accentColor: 'var(--dc-brand)', margin: 0 } }),
            h(Thumb, { src: v.thumb, w: 80, hgt: 45 }),
            h('span', { className: 'dc-grow' },
              h('span', { className: 'dc-item-title' }, v.title),
              h('span', { className: 'dc-item-sub' },
                h('span', null, fmtDuration(v.duration)),
                v.dateText ? h('span', null, v.dateText) : (v.created ? h('span', null, fmtTime(v.created).slice(0, 10)) : null),
                v.charging ? h(Tag, { tone: 'warn' }, '充电') : null)))),
        visible.length > 400 ? h('div', { className: 'dc-hint', style: { marginTop: 6 } }, `当前可见 ${visible.length} 个，仅渲染前 400 个。请用筛选缩小范围后再勾选。`) : null)
      : (!upLoading && !upErr
        ? h(Notice, null, '输入 UP 主空间链接后点击「获取视频列表」。列表包含普通视频与充电专属视频，可用上传月份、时长、充电状态筛选后批量下载。')
        : null),
  )
}

/** 搜索记录列表：显示缩略图、视频标题与 BV 号；点击直接恢复上次结果（不重新搜索），每条带独立的「删除」按钮。 */
function SearchHistory({ title, items, hint, onPick, onRemove }) {
  const has = items && items.length > 0
  return h('div', { className: 'dc-card', 'data-history': 'search' },
    h('div', { className: 'dc-card-head' },
      h('span', { className: 'dc-h2' }, title || '搜索记录'),
      has ? h('span', { className: 'dc-hint' }, hint || '') : null),
    has
      ? h('div', { className: 'dc-history-list' }, items.map((it) => {
        const hasProbe = !!(it.probe && typeof it.probe === 'object')
        const hasData = !!(it.data && Array.isArray(it.data.videos))
        const legacy = !hasProbe && !hasData
        const m = String(it.url || '').match(/BV[0-9A-Za-z]{10}/)
        const bvid = it.bvid || (m ? m[0] : '')
        const label = it.title || (legacy ? (bvid ? '视频（未缓存标题）' : '旧版搜索记录') : '（无标题）')
        return h('div', { key: it.url, className: 'dc-history-item' },
          h('button', { type: 'button', className: 'dc-history-link', title: legacy ? '点击重新解析该记录' : '点击直接查看上次结果', onClick: () => onPick(it) },
            h(Thumb, { src: it.thumb, w: 96, hgt: 54 }),
            h('span', { className: 'dc-history-info' },
              h('span', { className: 'dc-history-title' }, label),
              h('span', { className: 'dc-history-sub' },
                bvid ? h('span', { className: 'dc-history-bv' }, bvid) : null,
                it.name ? h('span', null, `UP 主 · ${it.name}`) : null,
                hasProbe && it.probe.uploader ? h('span', null, it.probe.uploader) : null,
                hasProbe && Number(it.probe.duration) > 0 ? h('span', null, fmtDuration(it.probe.duration)) : null,
                hasData ? h('span', null, `共 ${it.data.total || it.data.videos.length} 个视频`) : null,
                legacy ? h('span', null, '点击重新解析') : null))),
          h(Btn, { size: 'sm', variant: 'ghost', 'aria-label': `删除搜索记录 ${label}`, onClick: () => onRemove(it.url) }, '删除'))
      }))
      : h('div', { className: 'dc-hint', style: { marginTop: 4 } }, '暂无搜索记录'))
}
