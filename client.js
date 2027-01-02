/** dsh-dreamcatcher client — 由 `npm run build` 从 src/client 构建，请勿手改 */
window.__ModuleLoader__.load({
  id: 'dsh-dreamcatcher',
  factory(require) {

"use strict";
var __dshDreamCatcherClient = (() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/client/index.jsx
  var index_exports = {};
  __export(index_exports, {
    PANEL_ID: () => PANEL_ID,
    TITLE: () => TITLE,
    apply: () => apply,
    inject: () => inject
  });
  var React12 = __toESM(__require("react"), 1);

  // src/client/App.jsx
  var React11 = __toESM(__require("react"), 1);

  // src/client/api.js
  var PREFIX = "/api/dsh-dreamcatcher";
  var mediaBase = "";
  function setMediaBase(base) {
    mediaBase = typeof base === "string" ? base.replace(/\/+$/, "") : "";
  }
  function streamUrl(path) {
    const base = mediaBase || PREFIX;
    return `${base}/stream?path=${encodeURIComponent(String(path || ""))}`;
  }
  async function rpc(channel, args = {}) {
    const res = await fetch(`${PREFIX}/rpc`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ channel, args })
    });
    if (!res.ok) throw new Error(`宿主请求失败（HTTP ${res.status}）`);
    let data;
    try {
      data = await res.json();
    } catch {
      throw new Error("宿主返回了无法解析的数据");
    }
    if (!data || data.ok !== true) {
      throw new Error(data && data.error && data.error.message || "操作失败");
    }
    return data.result;
  }
  function subscribeEvents(onEvent) {
    let es = null;
    let closed = false;
    try {
      es = new EventSource(`${PREFIX}/events`);
    } catch {
      return () => {
      };
    }
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg && typeof msg.channel === "string") onEvent(msg.channel, msg.args);
      } catch {
      }
    };
    es.onerror = () => {
    };
    return () => {
      closed = true;
      if (es) es.close();
    };
  }
  function errText(err) {
    if (!err) return "未知错误";
    return err.message || String(err);
  }
  function fmtSize(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let i = 0;
    let v = n;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return `${i === 0 ? v : v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)} ${units[i]}`;
  }
  function fmtSpeed(bytesPerSec) {
    const n = Number(bytesPerSec) || 0;
    if (n <= 0) return "—";
    return `${fmtSize(n)}/s`;
  }
  function fmtDuration(sec) {
    const n = Math.max(0, Math.round(Number(sec) || 0));
    if (!n) return "—";
    const h13 = Math.floor(n / 3600);
    const m = Math.floor(n % 3600 / 60);
    const s = n % 60;
    const two = (x) => String(x).padStart(2, "0");
    return h13 > 0 ? `${h13}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
  }
  function fmtEta(sec) {
    const n = Number(sec);
    if (!Number.isFinite(n) || n < 0) return "—";
    if (n < 60) return `${Math.round(n)} 秒`;
    if (n < 3600) return `${Math.floor(n / 60)} 分 ${Math.round(n % 60)} 秒`;
    return `${Math.floor(n / 3600)} 小时 ${Math.floor(n % 3600 / 60)} 分`;
  }
  function fmtPercent(p) {
    const n = Number(p);
    if (!Number.isFinite(n)) return "";
    return `${n.toFixed(1)}%`;
  }
  function fmtTime(ts) {
    if (!ts) return "—";
    const d = new Date(ts);
    if (isNaN(d.getTime())) return "—";
    const two = (x) => String(x).padStart(2, "0");
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
  }
  var STATUS_TEXT = {
    queued: "排队中",
    downloading: "下载中",
    done: "已完成",
    failed: "失败",
    canceled: "已取消",
    interrupted: "被中断"
  };
  var FILTER_TEXT = { all: "全部视频", normal: "仅普通视频", charging: "仅充电视频" };
  var TYPE_TEXT = { up: "B站 UP主", playlist: "Hanime 播放清单", uploader: "Hanime 上传者", search: "Hanime 搜索" };
  var SITE_TEXT = { bilibili: "哔哩哔哩", hanime: "Hanime1.me", youtube: "YouTube", other: "其他站点" };

  // src/client/ui.jsx
  var React = __toESM(__require("react"), 1);
  var h = React.createElement;
  function Btn({ children, variant = "default", size, ...rest }) {
    return h("button", { type: "button", className: `dc-btn dc-btn-${variant}${size === "sm" ? " dc-btn-sm" : ""}`, ...rest }, children);
  }
  function Field({ label, hint, children, inline }) {
    return h(
      "label",
      { className: `dc-field${inline ? " dc-field-inline" : ""}` },
      label ? h("span", { className: "dc-field-label" }, label) : null,
      h("span", { className: "dc-field-ctl" }, children),
      hint ? h("span", { className: "dc-hint" }, hint) : null
    );
  }
  function TextInput({ value, onChange, ...rest }) {
    return h("input", { className: "dc-input", value: value ?? "", onChange: (e) => onChange && onChange(e.target.value), ...rest });
  }
  function Select({ value, onChange, options, ...rest }) {
    return h(
      "select",
      { className: "dc-input dc-select", value, onChange: (e) => onChange && onChange(e.target.value), ...rest },
      options.map((o) => h("option", { key: o.value, value: o.value }, o.label))
    );
  }
  function Checkbox({ checked, onChange, label, disabled, title }) {
    return h(
      "label",
      { className: `dc-check${disabled ? " dc-disabled" : ""}`, title },
      h("input", { type: "checkbox", checked: !!checked, disabled: !!disabled, onChange: (e) => onChange && onChange(e.target.checked) }),
      h("span", null, label)
    );
  }
  function SegTabs({ value, options, onChange, size }) {
    return h(
      "div",
      { className: `dc-seg${size === "sm" ? " dc-seg-sm" : ""}`, role: "tablist" },
      options.map((o) => h("button", {
        key: o.value,
        type: "button",
        role: "tab",
        "aria-selected": value === o.value,
        className: `dc-seg-btn${value === o.value ? " is-active" : ""}`,
        onClick: () => onChange(o.value)
      }, o.label, o.count != null ? h("span", { className: "dc-seg-count" }, o.count) : null))
    );
  }
  function Tag({ children, tone, title }) {
    return h("span", { className: `dc-tag${tone ? ` dc-tag-${tone}` : ""}`, title }, children);
  }
  function Spinner({ label }) {
    return h("span", { className: "dc-spinner-wrap" }, h("span", { className: "dc-spinner", "aria-hidden": true }), label ? h("span", null, label) : null);
  }
  function Empty({ children }) {
    return h("div", { className: "dc-empty" }, children || "暂无内容");
  }
  function Notice({ tone, children }) {
    return h("div", { className: `dc-notice${tone ? ` dc-notice-${tone}` : ""}` }, children);
  }
  function Progress({ percent, tone }) {
    const p = Math.max(0, Math.min(100, Number(percent) || 0));
    return h(
      "div",
      { className: "dc-progress", role: "progressbar", "aria-valuenow": Math.round(p), "aria-valuemin": 0, "aria-valuemax": 100 },
      h("div", { className: `dc-progress-fill${tone ? ` dc-progress-${tone}` : ""}`, style: { width: `${p}%` } })
    );
  }
  function Modal({ title, onClose, children, footer, width = 620 }) {
    React.useEffect(() => {
      const onKey = (e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose && onClose();
        }
      };
      document.addEventListener("keydown", onKey, true);
      return () => document.removeEventListener("keydown", onKey, true);
    }, [onClose]);
    return h(
      "div",
      { className: "dc-modal-mask", onMouseDown: (e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      } },
      h(
        "div",
        { className: "dc-modal", style: { maxWidth: width }, role: "dialog", "aria-modal": true, "aria-label": title },
        h(
          "div",
          { className: "dc-modal-head" },
          h("div", { className: "dc-modal-title" }, title),
          h("button", { type: "button", className: "dc-x", "aria-label": "关闭", onClick: onClose }, "✕")
        ),
        h("div", { className: "dc-modal-body" }, children),
        footer ? h("div", { className: "dc-modal-foot" }, footer) : null
      )
    );
  }
  function Thumb({ src, w = 96, hgt = 54, radius = 4 }) {
    const [bad, setBad] = React.useState(false);
    React.useEffect(() => {
      setBad(false);
    }, [src]);
    const style = { width: w, height: hgt };
    if (!src || bad) {
      return h("div", { className: "dc-thumb dc-thumb-empty", style }, h("span", null, "无封面"));
    }
    return h("img", { className: "dc-thumb", style: { ...style, borderRadius: radius }, src, alt: "", loading: "lazy", referrerPolicy: "no-referrer", onError: () => setBad(true) });
  }
  function Divider() {
    return h("div", { className: "dc-divider" });
  }

  // src/client/icon.jsx
  var React2 = __toESM(__require("react"), 1);
  var h2 = React2.createElement;
  function DreamCatcherIcon({ size = 18 }) {
    return h2(
      "svg",
      {
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.5,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": true,
        focusable: false,
        style: { display: "block", flex: "none" }
      },
      h2("circle", { cx: 12, cy: 9.5, r: 6.75 }),
      h2("path", { d: "M12 2.75 15.8 9.5 12 16.25 8.2 9.5Z" }),
      h2("path", { d: "M8.2 9.5h7.6" }),
      h2("path", { d: "M12 16.25v3" }),
      h2("path", {
        d: "M12 19.2c-1.7.6-2.4 1.9-2.2 3.4 1.5-.4 2.1-1.9 2.2-3.4Zm0 0c1.7.6 2.4 1.9 2.2 3.4-1.5-.4-2.1-1.9-2.2-3.4Z",
        fill: "currentColor",
        stroke: "none"
      })
    );
  }

  // src/client/pages/FetchPage.jsx
  var React3 = __toESM(__require("react"), 1);
  var h3 = React3.createElement;
  function useNotifyErr(notify) {
    return React3.useCallback((e) => notify(errText(e), "error"), [notify]);
  }
  function FetchPage({ notify, auth, mode: modeProp, onModeChange }) {
    const [modeState, setModeState] = React3.useState("single");
    const mode = modeProp === "up" || modeProp === "single" ? modeProp : modeState;
    const setMode = React3.useCallback((m) => {
      setModeState(m);
      if (typeof onModeChange === "function") onModeChange(m);
    }, [onModeChange]);
    const [history, setHistory] = React3.useState({ single: [], up: [] });
    React3.useEffect(() => {
      let alive = true;
      rpc("history:list").then((all) => {
        if (alive && all && typeof all === "object") {
          setHistory({ single: Array.isArray(all.single) ? all.single : [], up: Array.isArray(all.up) ? all.up : [] });
        }
      }).catch(() => {
      });
      return () => {
        alive = false;
      };
    }, []);
    const remember = React3.useCallback((type, rawUrl, meta) => {
      const url = String(rawUrl || "").trim();
      if (!url) return;
      const extra = meta && typeof meta === "object" ? meta : {};
      setHistory((prev) => {
        const prevList = prev[type] || [];
        const old = prevList.find((it) => it && it.url === url);
        const merged = { ...old || {}, ...extra, url, at: Date.now() };
        if (extra.probe === void 0 && old && old.probe) merged.probe = old.probe;
        if (extra.data === void 0 && old && old.data) merged.data = old.data;
        const list = [merged, ...prevList.filter((it) => it && it.url !== url)].slice(0, 30);
        return { ...prev, [type]: list };
      });
      rpc("history:add", { type, url, meta: extra }).catch(() => {
      });
    }, []);
    const removeHistory = React3.useCallback((type, url) => {
      setHistory((prev) => ({ ...prev, [type]: (prev[type] || []).filter((it) => it && it.url !== url) }));
      rpc("history:remove", { type, url }).catch(() => {
      });
    }, []);
    return h3(
      "div",
      { className: "dc-page" },
      h3(SegTabs, {
        value: mode,
        onChange: setMode,
        options: [{ value: "single", label: "单资源" }, { value: "up", label: "UP 主资源（B 站）" }]
      }),
      mode === "single" ? h3(SingleResource, { notify, auth, history: history.single, onRemember: remember, onRemoveHistory: removeHistory }) : h3(UpResources, { notify, history: history.up, onRemember: remember, onRemoveHistory: removeHistory })
    );
  }
  function SingleResource({ notify, auth, history, onRemember, onRemoveHistory }) {
    const fail = useNotifyErr(notify);
    const [url, setUrl] = React3.useState("");
    const [probing, setProbing] = React3.useState(false);
    const [probe, setProbe] = React3.useState(null);
    const [probeErr, setProbeErr] = React3.useState("");
    const [audioOnly, setAudioOnly] = React3.useState(false);
    const [maxHeight, setMaxHeight] = React3.useState("0");
    const [submitting, setSubmitting] = React3.useState(false);
    const doProbe = async (input) => {
      const u = String(input === void 0 ? url : input).trim();
      if (!u || probing) return;
      setProbing(true);
      setProbeErr("");
      setProbe(null);
      try {
        const info = await rpc("video:probe", { url: u });
        setProbe(info || null);
        setMaxHeight("0");
        setAudioOnly(false);
        if (info && onRemember) {
          onRemember("single", u, {
            title: info.title || "",
            bvid: info.id || "",
            thumb: info.thumbnail || "",
            site: info.site || "",
            probe: info
          });
        }
      } catch (e) {
        setProbeErr(errText(e));
      } finally {
        setProbing(false);
      }
    };
    const doDownload = async () => {
      if (!probe || submitting) return;
      setSubmitting(true);
      setProbeErr("");
      try {
        const res = await rpc("video:download", {
          url: probe.webpage_url || url.trim(),
          site: probe.site,
          id: probe.id,
          title: probe.title,
          uploader: probe.uploader,
          duration: probe.duration,
          thumbnail: probe.thumbnail,
          audioOnly,
          maxHeight: audioOnly ? 0 : Number(maxHeight) || 0
        });
        notify(`已加入下载队列：${probe.title || probe.id || ""}`);
        if (!res || !res.taskId) notify("任务已提交，请在上方「任务列表」查看进度");
      } catch (e) {
        setProbeErr(errText(e));
        fail(e);
      } finally {
        setSubmitting(false);
      }
    };
    const pickHistory = (it) => {
      if (!it) return;
      setUrl(it.url);
      setProbeErr("");
      setMaxHeight("0");
      setAudioOnly(false);
      if (it.probe && typeof it.probe === "object") {
        setProbe(it.probe);
        return;
      }
      setProbe(null);
      doProbe(it.url);
    };
    const heights = React3.useMemo(() => {
      const list = probe && probe.formats || [];
      return [...new Set(list.map((f) => Number(f.height) || 0).filter((x) => x > 0))].sort((a, b) => b - a);
    }, [probe]);
    return h3(
      React3.Fragment,
      null,
      h3(
        "div",
        { className: "dc-card" },
        h3(
          "div",
          { className: "dc-row-nowrap" },
          h3("input", {
            className: "dc-input dc-grow",
            placeholder: "粘贴视频链接：bilibili.com/video/BV… / hanime1.me/watch?v=… / YouTube 链接",
            value: url,
            onChange: (e) => setUrl(e.target.value),
            onKeyDown: (e) => {
              if (e.key === "Enter") doProbe();
            },
            "aria-label": "视频链接",
            spellCheck: false
          }),
          h3(Btn, { variant: "primary", onClick: () => doProbe(), disabled: probing || !url.trim() }, probing ? h3(Spinner, null) : "解析")
        ),
        probeErr ? h3("div", { style: { marginTop: 8 } }, h3(Notice, { tone: "error" }, probeErr)) : null,
        !auth || !auth.loggedIn ? h3("div", { className: "dc-hint", style: { marginTop: 8 } }, "提示：尚未登录 B 站，普通视频可下载；充电专属内容需先到「设置 → 账号」扫码登录。") : null
      ),
      h3(SearchHistory, {
        title: "单资源搜索记录",
        items: history || [],
        hint: "点击记录直接查看上次结果，无需重新搜索",
        onPick: pickHistory,
        onRemove: (u) => onRemoveHistory && onRemoveHistory("single", u)
      }),
      probe ? h3(
        "div",
        { className: "dc-card dc-pop" },
        h3(
          "div",
          { className: "dc-row", style: { marginBottom: 8 } },
          h3(Tag, { tone: "brand" }, SITE_TEXT[probe.site] || probe.site || "视频"),
          probe.upowerExclusive ? h3(Tag, { tone: "warn" }, "充电专属") : null,
          h3("span", { className: "dc-hint" }, probe.id || "")
        ),
        h3(
          "div",
          { className: "dc-row", style: { alignItems: "flex-start", gap: 12 } },
          h3(Thumb, { src: probe.thumbnail, w: 176, hgt: 100 }),
          h3(
            "div",
            { className: "dc-grow dc-col", style: { gap: 4 } },
            h3("div", { className: "dc-h3", style: { wordBreak: "break-word" } }, probe.title || "（无标题）"),
            h3(
              "div",
              { className: "dc-item-sub" },
              h3("span", null, probe.uploader || "未知作者"),
              h3("span", null, fmtDuration(probe.duration)),
              probe.tags && probe.tags.length ? h3("span", null, probe.tags.slice(0, 6).map((t) => `#${t}`).join(" ")) : null
            ),
            probe.warnings && probe.warnings.length ? probe.warnings.map((w, i) => h3(Notice, { key: i, tone: "warn" }, w)) : null
          )
        ),
        h3("div", { className: "dc-divider" }),
        h3(
          "div",
          { className: "dc-row", style: { alignItems: "flex-end" } },
          h3(
            "label",
            { className: "dc-field", style: { width: 200 } },
            h3("span", { className: "dc-field-label" }, "画质"),
            h3(
              "select",
              {
                className: "dc-input dc-select",
                value: maxHeight,
                disabled: audioOnly,
                onChange: (e) => setMaxHeight(e.target.value)
              },
              h3("option", { value: "0" }, "最高画质（默认）"),
              heights.map((hh) => h3("option", { key: hh, value: String(hh) }, `不超过 ${hh}p`))
            )
          ),
          h3(
            "div",
            { style: { paddingBottom: 6 } },
            h3(Checkbox, { checked: audioOnly, onChange: setAudioOnly, label: "仅下载音频" })
          ),
          h3("span", { className: "dc-grow" }),
          h3(Btn, { variant: "primary", onClick: doDownload, disabled: submitting }, submitting ? h3(Spinner, null) : audioOnly ? "下载音频" : "下载")
        ),
        h3(
          "div",
          { className: "dc-hint", style: { marginTop: 6 } },
          probe.site === "bilibili" ? "命名：上传者_上传日期_标题[BV 号]（B 站充电视频若只能取到试看片段，完成后会提示）。" : probe.site === "hanime" ? `命名：上传者_上传日期_标题 [${probe.id || "id"}]` : "将使用 yt-dlp 的默认命名模板（上传者_上传日期_标题 [id]）。"
        )
      ) : null
    );
  }
  function ym(ts) {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return "";
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }
  function UpResources({ notify, history, onRemember, onRemoveHistory }) {
    const [upUrl, setUpUrl] = React3.useState("");
    const [upLoading, setUpLoading] = React3.useState(false);
    const [upData, setUpData] = React3.useState(null);
    const [upErr, setUpErr] = React3.useState("");
    const [sel, setSel] = React3.useState(() => /* @__PURE__ */ new Set());
    const [fCharge, setFCharge] = React3.useState("all");
    const [mFrom, setMFrom] = React3.useState("");
    const [mTo, setMTo] = React3.useState("");
    const [durMin, setDurMin] = React3.useState("");
    const [durMax, setDurMax] = React3.useState("");
    const [batchBusy, setBatchBusy] = React3.useState(false);
    const resetFilters = () => {
      setFCharge("all");
      setMFrom("");
      setMTo("");
      setDurMin("");
      setDurMax("");
    };
    const doList = async (input) => {
      const u = String(input === void 0 ? upUrl : input).trim();
      if (!u || upLoading) return;
      setUpLoading(true);
      setUpErr("");
      setUpData(null);
      setSel(/* @__PURE__ */ new Set());
      try {
        const data = await rpc("up:list", { url: u });
        const videos = (data && data.videos || []).slice().sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0));
        const merged = { ...data, videos };
        setUpData(merged);
        resetFilters();
        if (onRemember) {
          const latest = videos[0] || null;
          onRemember("up", u, {
            name: merged.author || merged.name || "",
            face: merged.face || "",
            mid: merged.mid || 0,
            title: latest ? latest.title || "" : "",
            bvid: latest ? latest.id || "" : "",
            thumb: latest ? latest.thumb || "" : "",
            total: merged.total || videos.length,
            data: merged
          });
        }
      } catch (e) {
        setUpErr(errText(e));
      } finally {
        setUpLoading(false);
      }
    };
    const pickUpHistory = (it) => {
      if (!it) return;
      setUpUrl(it.url);
      setUpErr("");
      setSel(/* @__PURE__ */ new Set());
      if (it.data && Array.isArray(it.data.videos)) {
        const videos = it.data.videos.slice().sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0));
        setUpData({ ...it.data, videos });
        resetFilters();
        return;
      }
      setUpData(null);
      doList(it.url);
    };
    const err = React3.useMemo(() => {
      const mn = durMin.trim() === "" ? null : Number(durMin);
      const mx = durMax.trim() === "" ? null : Number(durMax);
      if (mn !== null && (!Number.isFinite(mn) || mn < 0)) return "最短时长需为不小于 0 的数字";
      if (mx !== null && (!Number.isFinite(mx) || mx < 0)) return "最长时长需为不小于 0 的数字";
      if (mn !== null && mx !== null && mn > mx) return "最短时长不能大于最长时长";
      return "";
    }, [durMin, durMax]);
    const visible = React3.useMemo(() => {
      if (!upData) return [];
      const mn = durMin.trim() === "" ? null : Number(durMin);
      const mx = durMax.trim() === "" ? null : Number(durMax);
      return upData.videos.filter((v) => {
        if (fCharge === "charging" && !v.charging) return false;
        if (fCharge === "normal" && v.charging) return false;
        if (mFrom && ym(v.created) && ym(v.created) < mFrom) return false;
        if (mTo && ym(v.created) && ym(v.created) > mTo) return false;
        if ((mn !== null || mx !== null) && !err) {
          const m = (Number(v.duration) || 0) / 60;
          if (mn !== null && m < mn) return false;
          if (mx !== null && m > mx) return false;
        }
        return true;
      });
    }, [upData, fCharge, mFrom, mTo, durMin, durMax, err]);
    const toggle = (id) => {
      setSel((prev) => {
        const n = new Set(prev);
        n.has(id) ? n.delete(id) : n.add(id);
        return n;
      });
    };
    const selectVisible = () => setSel((prev) => {
      const n = new Set(prev);
      visible.forEach((v) => n.add(v.id));
      return n;
    });
    const unselectVisible = () => setSel((prev) => {
      const n = new Set(prev);
      visible.forEach((v) => n.delete(v.id));
      return n;
    });
    const batchDownload = async () => {
      if (!upData || batchBusy) return;
      const chosen = upData.videos.filter((v) => sel.has(v.id));
      if (!chosen.length) return notify("请先勾选要下载的视频");
      setBatchBusy(true);
      let ok = 0;
      const fails = [];
      for (const v of chosen) {
        try {
          await rpc("video:download", {
            url: v.url,
            site: "bilibili",
            id: v.id,
            title: v.title,
            uploader: upData.author || upData.name || "",
            duration: v.duration,
            thumbnail: v.thumb
          });
          ok++;
        } catch (e) {
          fails.push(errText(e));
        }
      }
      setBatchBusy(false);
      if (fails.length) notify(`已加入下载队列 ${ok} 个，失败 ${fails.length} 个：${fails[0]}`, "error");
      else notify(`已加入下载队列 ${ok} 个视频`);
    };
    return h3(
      React3.Fragment,
      null,
      h3(
        "div",
        { className: "dc-card" },
        h3(
          "div",
          { className: "dc-row-nowrap" },
          h3("input", {
            className: "dc-input dc-grow",
            placeholder: "粘贴 B 站 UP 主空间链接：https://space.bilibili.com/<mid>（也支持 b23.tv 短链）",
            value: upUrl,
            onChange: (e) => setUpUrl(e.target.value),
            onKeyDown: (e) => {
              if (e.key === "Enter") doList();
            },
            "aria-label": "UP 主空间链接",
            spellCheck: false
          }),
          h3(Btn, { variant: "primary", onClick: () => doList(), disabled: upLoading || !upUrl.trim() }, upLoading ? h3(Spinner, null) : "获取视频列表")
        ),
        upErr ? h3("div", { style: { marginTop: 8 } }, h3(Notice, { tone: "error" }, upErr)) : null,
        upLoading ? h3("div", { className: "dc-hint", style: { marginTop: 8 } }, "正在获取 UP 主的全部视频（含充电视频），数量多时需要稍等…") : null
      ),
      h3(SearchHistory, {
        title: "UP 主搜索记录",
        items: history || [],
        hint: "点击记录直接查看上次的视频列表，无需重新搜索",
        onPick: pickUpHistory,
        onRemove: (u) => onRemoveHistory && onRemoveHistory("up", u)
      }),
      upData ? h3(
        "div",
        { className: "dc-card" },
        h3(
          "div",
          { className: "dc-row" },
          upData.face ? h3("img", { src: upData.face, alt: "", style: { width: 34, height: 34, borderRadius: "50%", objectFit: "cover" }, referrerPolicy: "no-referrer" }) : null,
          h3("span", { className: "dc-h2" }, upData.author || upData.name || `UP ${upData.mid || ""}`),
          h3(Tag, { tone: "brand" }, "B 站 UP 主"),
          h3("span", { className: "dc-hint" }, `共 ${upData.total || upData.videos.length} 个视频 · 当前筛选可见 ${visible.length} 个`)
        ),
        h3("div", { className: "dc-divider" }),
        h3(
          "div",
          { className: "dc-filters", role: "group", "aria-label": "筛选视频" },
          h3(
            "label",
            { className: "dc-field" },
            h3("span", { className: "dc-field-label" }, "充电状态"),
            h3(
              "select",
              { className: "dc-input dc-select", value: fCharge, onChange: (e) => setFCharge(e.target.value) },
              h3("option", { value: "all" }, "全部"),
              h3("option", { value: "normal" }, "仅普通视频"),
              h3("option", { value: "charging" }, "仅充电视频")
            )
          ),
          h3(
            "label",
            { className: "dc-field" },
            h3("span", { className: "dc-field-label" }, "上传月份起"),
            h3("input", { type: "month", className: "dc-input", value: mFrom, onChange: (e) => setMFrom(e.target.value) })
          ),
          h3(
            "label",
            { className: "dc-field" },
            h3("span", { className: "dc-field-label" }, "上传月份止"),
            h3("input", { type: "month", className: "dc-input", value: mTo, onChange: (e) => setMTo(e.target.value) })
          ),
          h3(
            "label",
            { className: "dc-field" },
            h3("span", { className: "dc-field-label" }, "时长 ≥（分钟）"),
            h3("input", { type: "number", min: 0, className: "dc-input", value: durMin, onChange: (e) => setDurMin(e.target.value), placeholder: "不限" })
          ),
          h3(
            "label",
            { className: "dc-field" },
            h3("span", { className: "dc-field-label" }, "时长 ≤（分钟）"),
            h3("input", { type: "number", min: 0, className: "dc-input", value: durMax, onChange: (e) => setDurMax(e.target.value), placeholder: "不限" })
          ),
          h3(Btn, { variant: "ghost", size: "sm", onClick: resetFilters }, "重置筛选")
        ),
        err ? h3("div", { style: { marginTop: 6 } }, h3(Notice, { tone: "error" }, err)) : null,
        h3(
          "div",
          { className: "dc-row", style: { marginTop: 10 } },
          h3(Btn, { size: "sm", onClick: selectVisible, disabled: !visible.length }, "全选当前可见"),
          h3(Btn, { size: "sm", onClick: unselectVisible, disabled: !visible.length }, "取消当前可见"),
          h3(Btn, { size: "sm", variant: "ghost", onClick: () => setSel(/* @__PURE__ */ new Set()), disabled: !sel.size }, "清空选择"),
          h3("span", { className: "dc-hint" }, `已选 ${sel.size} 个`),
          h3("span", { className: "dc-grow" }),
          h3(Btn, { variant: "primary", size: "sm", onClick: batchDownload, disabled: batchBusy || !sel.size }, batchBusy ? h3(Spinner, null) : `批量下载（${sel.size}）`)
        ),
        h3("div", { className: "dc-divider" }),
        visible.length === 0 ? h3(Empty, null, "没有符合当前筛选条件的视频") : visible.slice(0, 400).map((v) => h3(
          "label",
          { key: v.id, className: "dc-item", style: { cursor: "pointer" } },
          h3("input", { type: "checkbox", checked: sel.has(v.id), onChange: () => toggle(v.id), style: { accentColor: "var(--dc-brand)", margin: 0 } }),
          h3(Thumb, { src: v.thumb, w: 80, hgt: 45 }),
          h3(
            "span",
            { className: "dc-grow" },
            h3("span", { className: "dc-item-title" }, v.title),
            h3(
              "span",
              { className: "dc-item-sub" },
              h3("span", null, fmtDuration(v.duration)),
              v.dateText ? h3("span", null, v.dateText) : v.created ? h3("span", null, fmtTime(v.created).slice(0, 10)) : null,
              v.charging ? h3(Tag, { tone: "warn" }, "充电") : null
            )
          )
        )),
        visible.length > 400 ? h3("div", { className: "dc-hint", style: { marginTop: 6 } }, `当前可见 ${visible.length} 个，仅渲染前 400 个。请用筛选缩小范围后再勾选。`) : null
      ) : !upLoading && !upErr ? h3(Notice, null, "输入 UP 主空间链接后点击「获取视频列表」。列表包含普通视频与充电专属视频，可用上传月份、时长、充电状态筛选后批量下载。") : null
    );
  }
  function SearchHistory({ title, items, hint, onPick, onRemove }) {
    const has = items && items.length > 0;
    return h3(
      "div",
      { className: "dc-card", "data-history": "search" },
      h3(
        "div",
        { className: "dc-card-head" },
        h3("span", { className: "dc-h2" }, title || "搜索记录"),
        has ? h3("span", { className: "dc-hint" }, hint || "") : null
      ),
      has ? h3("div", { className: "dc-history-list" }, items.map((it) => {
        const hasProbe = !!(it.probe && typeof it.probe === "object");
        const hasData = !!(it.data && Array.isArray(it.data.videos));
        const legacy = !hasProbe && !hasData;
        const m = String(it.url || "").match(/BV[0-9A-Za-z]{10}/);
        const bvid = it.bvid || (m ? m[0] : "");
        const label = it.title || (legacy ? bvid ? "视频（未缓存标题）" : "旧版搜索记录" : "（无标题）");
        return h3(
          "div",
          { key: it.url, className: "dc-history-item" },
          h3(
            "button",
            { type: "button", className: "dc-history-link", title: legacy ? "点击重新解析该记录" : "点击直接查看上次结果", onClick: () => onPick(it) },
            h3(Thumb, { src: it.thumb, w: 96, hgt: 54 }),
            h3(
              "span",
              { className: "dc-history-info" },
              h3("span", { className: "dc-history-title" }, label),
              h3(
                "span",
                { className: "dc-history-sub" },
                bvid ? h3("span", { className: "dc-history-bv" }, bvid) : null,
                it.name ? h3("span", null, `UP 主 · ${it.name}`) : null,
                hasProbe && it.probe.uploader ? h3("span", null, it.probe.uploader) : null,
                hasProbe && Number(it.probe.duration) > 0 ? h3("span", null, fmtDuration(it.probe.duration)) : null,
                hasData ? h3("span", null, `共 ${it.data.total || it.data.videos.length} 个视频`) : null,
                legacy ? h3("span", null, "点击重新解析") : null
              )
            )
          ),
          h3(Btn, { size: "sm", variant: "ghost", "aria-label": `删除搜索记录 ${label}`, onClick: () => onRemove(it.url) }, "删除")
        );
      })) : h3("div", { className: "dc-hint", style: { marginTop: 4 } }, "暂无搜索记录")
    );
  }

  // src/client/pages/SubsPage.jsx
  var React4 = __toESM(__require("react"), 1);
  var h4 = React4.createElement;
  function pickComparison(res) {
    if (!res) return null;
    if (Array.isArray(res.videos)) return res;
    if (res.comparison && Array.isArray(res.comparison.videos)) return res.comparison;
    return null;
  }
  function isPending(v) {
    if (v.pending === true) return true;
    if (v.pending === false) return false;
    return !v.downloaded && !v.ignored;
  }
  function videoDate(v) {
    return v.dateText || (v.created ? fmtTime(v.created) : "");
  }
  function PreviewBox({ preview, more, onMore, adding, onAdd, onCancel, notify }) {
    const videos = Array.isArray(preview.videos) ? preview.videos : [];
    const total = preview.total != null ? preview.total : videos.length;
    const downloaded = preview.downloaded != null ? preview.downloaded : 0;
    const missing = preview.missing != null ? preview.missing : Math.max(0, total - downloaded);
    return h4(
      "div",
      { className: "dc-card dc-pop", style: { marginTop: 12 } },
      h4(
        "div",
        { className: "dc-row", style: { alignItems: "flex-start", gap: 12 } },
        h4(Thumb, { src: preview.face, w: 84, hgt: 84, radius: 8 }),
        h4(
          "div",
          { className: "dc-col dc-grow", style: { gap: 4 } },
          h4(
            "div",
            { className: "dc-row", style: { gap: 6 } },
            h4("span", { className: "dc-h2" }, preview.name || "（无名称）"),
            preview.type ? h4(Tag, { tone: "brand" }, TYPE_TEXT[preview.type] || preview.type) : null,
            preview.site ? h4(Tag, null, SITE_TEXT[preview.site] || preview.site) : null
          ),
          preview.author ? h4("div", { className: "dc-hint" }, preview.author) : null,
          h4(
            "div",
            { className: "dc-item-sub" },
            h4("span", null, `共 ${total} 个视频`),
            h4("span", null, `本地已下载 ${downloaded} 个`),
            h4("span", null, `待下载 ${missing} 个`)
          ),
          preview.exist ? h4(Notice, { tone: "warn" }, "该订阅已存在：添加将更新视频列表，但保留你已有的更新范围、自动下载、忽略清单等设置。") : null
        )
      ),
      videos.length ? h4(
        "div",
        { className: "dc-col", style: { gap: 0, marginTop: 10 } },
        videos.slice(0, more).map((v) => h4(
          "div",
          { key: v.id, className: "dc-item" },
          h4(Thumb, { src: v.thumb, w: 64, hgt: 36 }),
          h4(
            "span",
            { className: "dc-grow" },
            h4("div", { className: "dc-item-title" }, v.title || v.id),
            h4(
              "div",
              { className: "dc-item-sub" },
              h4("span", null, fmtDuration(v.duration)),
              videoDate(v) ? h4("span", null, videoDate(v)) : null,
              v.charging ? h4(Tag, { tone: "warn" }, "充电专属") : null
            )
          )
        ))
      ) : null,
      videos.length > more ? h4(
        "div",
        { className: "dc-row", style: { marginTop: 8 } },
        h4(Btn, { size: "sm", onClick: onMore }, `查看更多（已显示 ${more} / ${videos.length}）`),
        videos.length >= 200 ? h4("span", { className: "dc-hint" }, "预览最多展示前 200 个视频；添加后可查看完整待下载列表。") : null
      ) : null,
      h4(
        "div",
        { className: "dc-row", style: { marginTop: 10 } },
        h4(Btn, { variant: "primary", onClick: onAdd, disabled: adding }, adding ? h4(Spinner, null) : preview.exist ? "更新订阅（保留设置）" : "添加订阅"),
        h4(Btn, { onClick: onCancel, disabled: adding }, "取消")
      )
    );
  }
  function SubCard({ sub, expanded, compare, compareLoading, selected, setSelected, busyKey, downloading, notify, reloadSubs, onOpenSettings, onToggleExpand, onCheck, onRefreshCompare, onRemove }) {
    const isOpen = expanded === sub.key;
    const busy = busyKey === sub.key;
    const videos = compare && Array.isArray(compare.videos) ? compare.videos : [];
    const [syncing, setSyncing] = React4.useState(false);
    const cloudCfg = sub.cloud && sub.cloud.provider === "ugreen" ? sub.cloud : null;
    const doSync = async () => {
      if (syncing) return;
      if (!cloudCfg || !cloudCfg.dest) {
        notify("请先在「订阅设置」中选择云同步上传位置", "error");
        return;
      }
      setSyncing(true);
      try {
        const res = await rpc("subs:sync", { key: sub.key });
        notify(res && res.message ? res.message : "云同步完成");
        await reloadSubs();
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setSyncing(false);
      }
    };
    const pendingVideos = videos.filter(isPending);
    const ignored = Array.isArray(sub.ignored) ? sub.ignored : [];
    const updatesCount = Array.isArray(sub.updates) ? sub.updates.length : null;
    const total = sub.totalCount != null ? sub.totalCount : sub.lastCount != null ? sub.lastCount : sub.videos != null && Array.isArray(sub.videos) ? sub.videos.length : "—";
    const sel = selected || /* @__PURE__ */ new Set();
    const selectedPending = pendingVideos.filter((v) => sel.has(v.id));
    const toggleSel = (id) => {
      const next = new Set(sel);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      setSelected(next);
    };
    const selectAll = () => setSelected(new Set(pendingVideos.map((v) => v.id)));
    const selectNone = () => setSelected(/* @__PURE__ */ new Set());
    const ignoreMany = async (ids) => {
      if (!ids.length) return;
      try {
        await rpc("subs:ignore", { key: sub.key, ids });
        notify(ids.length === 1 ? "已忽略该视频" : `已忽略 ${ids.length} 个视频`);
        await reloadSubs();
        await onRefreshCompare(sub.key, "compare");
      } catch (e) {
        notify(errText(e), "error");
      }
    };
    const unignore = async (id) => {
      try {
        await rpc("subs:unignore", { key: sub.key, ids: [id] });
        notify("已恢复该视频");
        await reloadSubs();
        await onRefreshCompare(sub.key, "check");
      } catch (e) {
        notify(errText(e), "error");
      }
    };
    const downloadSelected = async () => {
      if (!selectedPending.length) return;
      let ok = 0;
      let firstErr = "";
      for (const v of selectedPending) {
        try {
          await rpc("video:download", {
            url: v.url || v.webpage_url || "",
            site: sub.site,
            id: v.id,
            title: v.title || v.id,
            uploader: v.subAuthor || sub.author || sub.name || "",
            duration: Number(v.duration) || 0,
            thumbnail: v.thumb || "",
            subKey: sub.key
          });
          ok++;
        } catch (e) {
          if (!firstErr) firstErr = errText(e);
        }
      }
      if (firstErr) notify(`已加入下载队列 ${ok} 个，失败 ${selectedPending.length - ok} 个：${firstErr}`, ok ? "info" : "error");
      else notify(`已加入下载队列 ${ok} 个视频`);
      setSelected(/* @__PURE__ */ new Set());
    };
    return h4(
      "div",
      { className: "dc-card" },
      h4(
        "div",
        { className: "dc-row", style: { alignItems: "flex-start", gap: 12 } },
        h4(Thumb, { src: sub.face, w: 64, hgt: 64, radius: 8 }),
        h4(
          "div",
          { className: "dc-col dc-grow", style: { gap: 3 } },
          h4(
            "div",
            { className: "dc-row", style: { gap: 6 } },
            h4("span", { className: "dc-h2" }, sub.name || sub.key),
            h4(Tag, { tone: "brand" }, TYPE_TEXT[sub.type] || sub.type || "订阅"),
            h4(Tag, null, SITE_TEXT[sub.site] || sub.site || ""),
            sub.autoDownload ? h4(Tag, { tone: "ok" }, "自动下载") : null,
            sub.latestOnly ? h4(Tag, null, "仅拉最新") : null,
            sub.filter && sub.filter !== "all" ? h4(Tag, null, FILTER_TEXT[sub.filter] || sub.filter) : null,
            cloudCfg ? h4(Tag, { tone: "brand" }, "云同步") : null,
            sub.fixedTags && sub.fixedTags.length ? h4(Tag, null, `固定标签 ${sub.fixedTags.length}`) : null
          ),
          h4(
            "div",
            { className: "dc-item-sub" },
            h4("span", null, `视频总数 ${total}`),
            h4("span", null, `待下载 ${updatesCount != null ? updatesCount : "—"} 个`),
            h4("span", null, `忽略 ${ignored.length} 个`),
            h4("span", null, `上次检查 ${sub.lastCheckAt ? fmtTime(sub.lastCheckAt) : "尚未检查"}`)
          ),
          cloudCfg ? h4(
            "div",
            { className: "dc-item-sub" },
            h4("span", null, `云同步：${cloudCfg.dest || "未选择上传位置"}`),
            cloudCfg.autoUpload ? h4("span", null, "下载完成自动上传") : h4("span", null, "手动同步"),
            cloudCfg.deleteLocal ? h4("span", null, "上传成功后删除本地") : null
          ) : null,
          sub.author && sub.author !== sub.name ? h4("div", { className: "dc-hint" }, sub.author) : null
        ),
        sub.fixedTags && sub.fixedTags.length ? h4(
          "div",
          { className: "dc-row", style: { gap: 4, flexWrap: "wrap", marginTop: 2 } },
          h4("span", { className: "dc-hint" }, "固定标签"),
          sub.fixedTags.map((t, i) => h4(Tag, { key: `${t}-${i}`, title: String(t) }, String(t)))
        ) : null,
        h4(
          "div",
          { className: "dc-row", style: { gap: 6, flexShrink: 0 } },
          h4(
            Btn,
            { size: "sm", onClick: () => onCheck(sub), disabled: busy || compareLoading },
            busy ? h4(Spinner, { label: "检查中" }) : "检查更新"
          ),
          h4(Btn, { size: "sm", onClick: () => onOpenSettings(sub.key) }, "订阅设置"),
          h4(Btn, { size: "sm", variant: "ghost", onClick: () => onToggleExpand(sub) }, isOpen ? "收起" : "展开")
        )
      ),
      isOpen ? h4(
        "div",
        { style: { marginTop: 10 } },
        cloudCfg ? h4(
          "div",
          { className: "dc-card dc-col", style: { gap: 6, marginBottom: 10 } },
          h4(
            "div",
            { className: "dc-row", style: { gap: 8 } },
            h4("span", { className: "dc-h3" }, "云同步（绿联云）"),
            h4("span", { className: "dc-grow" }),
            h4(Btn, { size: "sm", variant: "primary", onClick: doSync, disabled: syncing || downloading }, syncing ? h4(Spinner, { label: "同步中" }) : "立即同步")
          ),
          h4("div", { className: "dc-hint" }, `上传位置：${cloudCfg.dest || "未选择"}`),
          cloudCfg.lastRunAt ? h4("div", { className: "dc-hint" }, `上次同步：${fmtTime(cloudCfg.lastRunAt)}${cloudCfg.last ? ` · 上传 ${cloudCfg.last.uploaded || 0} · 跳过 ${cloudCfg.last.skipped || 0} · 失败 ${cloudCfg.last.failed || 0}` : ""}${cloudCfg.last && cloudCfg.last.error ? ` · ${cloudCfg.last.error}` : ""}`) : null
        ) : h4("div", { className: "dc-hint", style: { marginBottom: 8 } }, "未开启云同步：可在「订阅设置」中选择绿联云上传位置并开启自动上传。"),
        compareLoading ? h4("div", { className: "dc-empty" }, h4(Spinner, { label: "正在比较订阅与本地文件…" })) : !compare ? h4(
          "div",
          { className: "dc-row" },
          h4(Notice, { tone: "error" }, "尚未获取比较结果"),
          h4(Btn, { size: "sm", onClick: () => onRefreshCompare(sub.key, "compare") }, "重新比较")
        ) : h4(
          React4.Fragment,
          null,
          h4(
            "div",
            { className: "dc-row", style: { gap: 8 } },
            h4(Btn, { size: "sm", onClick: selectAll, disabled: !pendingVideos.length || downloading }, "全选待下载"),
            h4(Btn, { size: "sm", onClick: selectNone, disabled: !selectedPending.length || downloading }, "取消选择"),
            h4("span", { className: "dc-hint" }, `待下载 ${pendingVideos.length} 个 · 已选 ${selectedPending.length} 个`),
            h4("span", { className: "dc-grow" }),
            h4(
              Btn,
              { size: "sm", onClick: () => ignoreMany(selectedPending.map((v) => v.id)), disabled: !selectedPending.length || downloading },
              `批量忽略（${selectedPending.length}）`
            ),
            h4(
              Btn,
              { size: "sm", variant: "primary", onClick: downloadSelected, disabled: !selectedPending.length || downloading },
              downloading ? h4(Spinner, { label: "加入中" }) : `批量下载（${selectedPending.length}）`
            )
          ),
          pendingVideos.length ? h4(
            "div",
            { className: "dc-col", style: { gap: 0, marginTop: 8 } },
            pendingVideos.slice(0, 300).map((v) => h4(
              "div",
              { key: v.id, className: "dc-item" },
              h4("input", { type: "checkbox", checked: sel.has(v.id), onChange: () => toggleSel(v.id), disabled: downloading, "aria-label": `选择 ${v.title || v.id}` }),
              h4(Thumb, { src: v.thumb, w: 64, hgt: 36 }),
              h4(
                "span",
                { className: "dc-grow" },
                h4("div", { className: "dc-item-title" }, v.title || v.id),
                h4(
                  "div",
                  { className: "dc-item-sub" },
                  h4("span", null, fmtDuration(v.duration)),
                  videoDate(v) ? h4("span", null, videoDate(v)) : null,
                  v.charging ? h4(Tag, { tone: "warn" }, "充电专属") : null
                )
              ),
              h4(Btn, { size: "sm", variant: "ghost", onClick: () => ignoreMany([v.id]), disabled: downloading }, "忽略")
            )),
            pendingVideos.length > 300 ? h4("div", { className: "dc-hint", style: { marginTop: 6 } }, "待下载视频较多，仅列出前 300 个；可使用“全选待下载”后批量下载。") : null
          ) : h4(Empty, null, "没有待下载的视频。可点击“检查更新”重新获取。"),
          compare.videos && compare.videos.length > pendingVideos.length ? h4(
            "div",
            { className: "dc-hint", style: { marginTop: 6 } },
            `比较结果：共 ${compare.videos.length} 个视频，其中待下载 ${pendingVideos.length} 个；已下载或已忽略的不在此列。`
          ) : null,
          ignored.length ? h4(
            "div",
            { style: { marginTop: 8 } },
            h4("div", { className: "dc-h3" }, `忽略清单（${ignored.length}）`),
            ignored.map((it) => h4(
              "div",
              { key: it.id, className: "dc-item" },
              h4(
                "span",
                { className: "dc-grow" },
                h4("div", { className: "dc-item-title" }, it.title || it.id),
                h4(
                  "div",
                  { className: "dc-item-sub" },
                  h4("span", null, fmtDuration(it.duration)),
                  it.ignoredAt ? h4("span", null, `忽略于 ${fmtTime(it.ignoredAt)}`) : null
                )
              ),
              h4(Btn, { size: "sm", variant: "ghost", onClick: () => unignore(it.id) }, "恢复")
            ))
          ) : null
        )
      ) : null,
      !isOpen ? h4(
        "div",
        { className: "dc-row", style: { marginTop: 8 } },
        h4(Btn, { size: "sm", variant: "ghost", onClick: () => onRemove(sub) }, "取消订阅")
      ) : null
    );
  }
  function SubsPage({ subs, settings, notify, auth, reloadSubs, doneTick, tasks, onOpenSettings }) {
    const [url, setUrl] = React4.useState("");
    const [previewLoading, setPreviewLoading] = React4.useState(false);
    const [preview, setPreview] = React4.useState(null);
    const [previewMore, setPreviewMore] = React4.useState(10);
    const [previewErr, setPreviewErr] = React4.useState("");
    const [adding, setAdding] = React4.useState(false);
    const [expanded, setExpanded] = React4.useState(null);
    const [compare, setCompare] = React4.useState(null);
    const [compareKey, setCompareKey] = React4.useState(null);
    const [compareLoading, setCompareLoading] = React4.useState(false);
    const [selected, setSelected] = React4.useState({});
    const [busyKey, setBusyKey] = React4.useState(null);
    const [downloading, setDownloading] = React4.useState(false);
    const [removing, setRemoving] = React4.useState(null);
    const sRef = React4.useRef({});
    sRef.current = { expanded, compare };
    const refreshCompare = React4.useCallback(async (key, mode) => {
      setCompareKey(key);
      setCompareLoading(true);
      try {
        const res = await rpc(mode === "check" ? "subs:check" : "subs:compare", { key });
        const cmp = pickComparison(res) || res && res.comparison || null;
        setCompare(cmp);
        setSelected((prev) => {
          const next = { ...prev };
          const set = /* @__PURE__ */ new Set();
          if (cmp && Array.isArray(cmp.videos)) {
            for (const v of cmp.videos) {
              if (isPending(v) && v.selected) set.add(v.id);
            }
            if (!set.size && cmp.videos) {
              for (const v of cmp.videos) if (isPending(v)) set.add(v.id);
            }
          }
          next[key] = set;
          return next;
        });
        return cmp;
      } catch (e) {
        notify(errText(e), "error");
        return null;
      } finally {
        setCompareLoading(false);
      }
    }, [notify]);
    const check = React4.useCallback(async (sub) => {
      setBusyKey(sub.key);
      try {
        const cmp = await refreshCompare(sub.key, "check");
        if (cmp) notify(`「${sub.name || sub.key}」检查完成：待下载 ${(cmp.videos || []).filter(isPending).length} 个`);
        await reloadSubs();
      } finally {
        setBusyKey(null);
      }
    }, [refreshCompare, reloadSubs, notify]);
    const toggleExpand = React4.useCallback(async (sub) => {
      if (sRef.current.expanded === sub.key) {
        setExpanded(null);
        setCompare(null);
        setCompareKey(null);
        return;
      }
      setExpanded(sub.key);
      setCompare(null);
      setCompareKey(sub.key);
      await refreshCompare(sub.key, "compare");
    }, [refreshCompare]);
    const doPreview = async () => {
      const u = url.trim();
      if (!u) {
        notify("请先粘贴订阅链接", "error");
        return;
      }
      setPreviewLoading(true);
      setPreviewErr("");
      setPreview(null);
      try {
        const res = await rpc("subs:preview", { url: u });
        setPreview(res || null);
        setPreviewMore(10);
      } catch (e) {
        setPreviewErr(errText(e));
      } finally {
        setPreviewLoading(false);
      }
    };
    const doAdd = async () => {
      if (!preview) return;
      setAdding(true);
      try {
        const res = await rpc("subs:addPreview", { url: preview.url || url.trim() });
        const exist = !!(preview.exist || res && res.exist);
        notify(exist ? "已更新订阅（保留原有设置）" : "订阅已添加");
        setPreview(null);
        setUrl("");
        await reloadSubs();
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setAdding(false);
      }
    };
    const askRemove = (sub) => setRemoving(sub);
    const doRemove = async () => {
      if (!removing) return;
      const key = removing.key;
      setRemoving(null);
      try {
        await rpc("subs:remove", { key });
        notify("已取消订阅（已下载的文件保留）");
        if (sRef.current.expanded === key) {
          setExpanded(null);
          setCompare(null);
          setCompareKey(null);
        }
        await reloadSubs();
      } catch (e) {
        notify(errText(e), "error");
      }
    };
    const lastDone = React4.useRef(doneTick);
    React4.useEffect(() => {
      if (lastDone.current === doneTick) return;
      lastDone.current = doneTick;
      const cur = sRef.current.expanded;
      if (cur) refreshCompare(cur, "compare");
    }, [doneTick, refreshCompare]);
    const list = Array.isArray(subs) ? subs : [];
    const sorted = list.slice().sort((a, b) => (Number(b.addedAt) || 0) - (Number(a.addedAt) || 0));
    const biliNotLogged = auth && auth.loggedIn === false;
    return h4(
      "div",
      { className: "dc-col", style: { gap: 12 } },
      h4("div", { className: "dc-h2" }, "订阅"),
      biliNotLogged ? h4(Notice, { tone: "warn" }, "尚未登录哔哩哔哩：检查 B 站订阅、获取 UP 主列表等操作需要先在「设置 → 账号」中登录；Hanime 订阅不受影响。") : null,
      h4(
        "div",
        { className: "dc-card" },
        h4("div", { className: "dc-h3" }, "添加订阅"),
        h4(
          "div",
          { className: "dc-row", style: { gap: 8 } },
          h4("input", {
            className: "dc-input dc-grow",
            value: url,
            onChange: (e) => setUrl(e.target.value),
            placeholder: "粘贴 B 站 UP 主空间链接 / b23.tv 短链，或 hanime1.me 的播放清单、上传者、搜索链接",
            onKeyDown: (e) => {
              if (e.key === "Enter") doPreview();
            },
            "aria-label": "订阅链接"
          }),
          h4(Btn, { variant: "primary", onClick: doPreview, disabled: previewLoading || !url.trim() }, previewLoading ? h4(Spinner, { label: "搜索中" }) : "搜索订阅")
        ),
        h4(
          "div",
          { className: "dc-hint", style: { marginTop: 6 } },
          "支持：B 站 UP 主空间（space.bilibili.com/<mid> 或 b23.tv 短链）；Hanime1.me 播放清单（/playlist?list=…）、上传者（/user/<数字>）、搜索（/search?query=…）。"
        ),
        previewErr ? h4("div", { style: { marginTop: 10 } }, h4(Notice, { tone: "error" }, previewErr)) : null,
        preview ? h4(PreviewBox, {
          preview,
          more: previewMore,
          adding,
          onMore: () => setPreviewMore((n) => n + 10),
          onAdd: doAdd,
          onCancel: () => {
            setPreview(null);
            setPreviewErr("");
          },
          notify
        }) : null
      ),
      h4(
        "div",
        { className: "dc-row" },
        h4("div", { className: "dc-h3" }, `我的订阅（${list.length}）`),
        h4("span", { className: "dc-grow" }),
        h4(
          "span",
          { className: "dc-hint" },
          settings && settings.subAutoCheck ? `后台自动检测已开启：每 ${settings.subCheckInterval || 60} 分钟` : "后台自动检测未开启（可在「设置 → 订阅下载」中开启）"
        )
      ),
      sorted.length ? sorted.map((sub) => h4(SubCard, {
        key: sub.key,
        sub,
        expanded: expanded === sub.key,
        compare: compareKey === sub.key ? compare : null,
        compareLoading: compareLoading && compareKey === sub.key,
        selected: selected[sub.key],
        setSelected: (next) => setSelected((prev) => ({ ...prev, [sub.key]: next })),
        busyKey,
        downloading,
        notify,
        reloadSubs,
        onOpenSettings: onOpenSettings || (() => {
        }),
        onToggleExpand: toggleExpand,
        onCheck: check,
        onRefreshCompare: refreshCompare,
        onRemove: askRemove
      })) : h4("div", { className: "dc-empty" }, "还没有订阅。在上方粘贴链接，搜索后添加到订阅列表。"),
      removing ? h4(Modal, {
        title: "取消订阅",
        width: 440,
        onClose: () => setRemoving(null),
        footer: h4(
          React4.Fragment,
          null,
          h4(Btn, { onClick: () => setRemoving(null) }, "再想想"),
          h4(Btn, { variant: "danger", onClick: doRemove }, "确定取消订阅")
        )
      }, h4(
        "div",
        { className: "dc-col", style: { gap: 8 } },
        h4("div", null, `确定取消订阅「${removing.name || removing.key}」吗？`),
        h4("div", { className: "dc-hint" }, "这会删除订阅及其设置（更新范围、自动下载、忽略清单、云同步设置等），但不会删除已经下载到本地的文件和已上传到云端的内容。")
      )) : null
    );
  }

  // src/client/pages/FilesPage.jsx
  var React6 = __toESM(__require("react"), 1);

  // src/client/pages/CloudVideo.jsx
  var React5 = __toESM(__require("react"), 1);
  var h5 = React5.createElement;
  var VIDEO_RE = /\.(mp4|m4v|mov|webm|mkv|avi|ts|flv)$/i;
  function CloudVideoDialog({ notify, onClose }) {
    const [cur, setCur] = React5.useState("/volume1");
    const [dirs, setDirs] = React5.useState([]);
    const [files, setFiles] = React5.useState([]);
    const [loading, setLoading] = React5.useState(false);
    const [err, setErr] = React5.useState("");
    const [playing, setPlaying] = React5.useState(null);
    const [videoErr, setVideoErr] = React5.useState(false);
    const load = React5.useCallback(async (p) => {
      setLoading(true);
      setErr("");
      try {
        const res = await rpc("ugreen:listDir", { path: p });
        setCur(res && res.path ? res.path : p);
        setDirs(res && res.dirs || []);
        setFiles((res && res.files || []).filter((f) => VIDEO_RE.test(String(f.name || f.path || ""))));
      } catch (e) {
        setErr(errText(e));
        setDirs([]);
        setFiles([]);
      } finally {
        setLoading(false);
      }
    }, []);
    React5.useEffect(() => {
      load("/volume1");
    }, [load]);
    const join = (base, name) => base === "/" ? "/" + name : `${base}/${name}`;
    const parentOf2 = (p) => {
      const parts = String(p || "").split("/").filter(Boolean);
      if (parts.length <= 1) return "/volume1";
      return "/" + parts.slice(0, -1).join("/");
    };
    const play = (f) => {
      setVideoErr(false);
      setPlaying(f);
    };
    const back = () => {
      setPlaying(null);
      setVideoErr(false);
    };
    const body = playing ? h5(
      "div",
      { className: "dc-col", style: { gap: 10 } },
      h5(
        "div",
        { className: "dc-row", style: { gap: 8 } },
        h5(Btn, { size: "sm", onClick: back }, "← 返回列表"),
        h5("span", { className: "dc-grow", style: { fontWeight: 600, wordBreak: "break-all" } }, playing.name || "云端视频")
      ),
      h5("video", {
        key: playing.path,
        controls: true,
        autoPlay: true,
        playsInline: true,
        preload: "metadata",
        src: streamUrl(playing.path),
        style: { width: "100%", maxHeight: "62vh", background: "#000", borderRadius: 8, display: "block" },
        onError: () => setVideoErr(true)
      }),
      videoErr ? h5(Notice, { tone: "error" }, "当前浏览器无法播放该视频，或视频流加载失败。请确认文件是浏览器支持的格式（如 H.264/AAC 的 MP4），稍后可重试。") : null,
      h5("div", { className: "dc-hint", style: { wordBreak: "break-all" } }, playing.path),
      h5("div", { className: "dc-hint" }, "视频从绿联云流式转发到当前页面播放，不会保存到本机；拖动进度条是否流畅取决于当前网络与线路速度。")
    ) : h5(
      "div",
      { className: "dc-col", style: { gap: 10 } },
      h5(
        "div",
        { className: "dc-row", style: { gap: 6 } },
        h5("span", { className: "dc-hint", style: { flex: "1 1 auto", wordBreak: "break-all", fontWeight: 600 } }, cur),
        h5(Btn, { size: "sm", onClick: () => load(parentOf2(cur)), disabled: loading || cur === "/volume1" }, "上一级"),
        h5(Btn, { size: "sm", onClick: () => load(cur), disabled: loading }, loading ? "刷新中…" : "刷新")
      ),
      h5(Notice, null, "选择绿联云上的视频文件，在内置播放器中直接观看（无需下载到本机）。浏览前请先在「设置 → 账号」中登录绿联云。"),
      err ? h5(Notice, { tone: "error" }, err) : null,
      loading ? h5("div", { className: "dc-empty" }, h5(Spinner, { label: "正在读取目录…" })) : h5(
        "div",
        { className: "dc-col", style: { gap: 2, maxHeight: 420, overflow: "auto" } },
        dirs.length ? dirs.map((d) => h5("button", {
          key: "d:" + (d.path || d.name),
          type: "button",
          title: d.path || d.name,
          className: "dc-cloud-entry",
          onClick: () => load(d.path || join(cur, d.name))
        }, `📁 ${d.name}`)) : null,
        files.length ? files.map((f) => h5(
          "button",
          {
            key: "f:" + (f.path || f.name),
            type: "button",
            title: f.path || f.name,
            className: "dc-cloud-entry",
            onClick: () => play(f)
          },
          h5("span", { className: "dc-cloud-name" }, `▶ ${f.name}`),
          h5("span", { className: "dc-hint" }, fmtSize(f.size))
        )) : null,
        !dirs.length && !files.length && !err ? h5("div", { className: "dc-empty" }, "此目录下没有子文件夹或可播放的视频（支持 mp4 / mkv / webm / mov 等）") : null
      )
    );
    return h5(Modal, { title: "绿联云视频", onClose, width: 860 }, body);
  }

  // src/client/pages/FilesPage.jsx
  var h6 = React6.createElement;
  var AUDIO_RE = /\.(mp3|m4a|flac|opus|wav|aac|ogg|wma)$/i;
  function normalize(res) {
    const arr = Array.isArray(res) ? res : res && Array.isArray(res.files) ? res.files : [];
    return arr.map((f, i) => {
      const path = f.path || "";
      const name = f.name || (path ? String(path).split(/[\\/]/).pop() : "");
      const type = f.type === "audio" || !f.type && AUDIO_RE.test(path || name) ? "audio" : "video";
      return {
        key: path || String(i),
        name,
        fullName: f.fullName || f.filename || name,
        path,
        size: Number(f.size) || 0,
        mtime: Number(f.mtime) || 0,
        type,
        tags: Array.isArray(f.tags) ? f.tags : [],
        taggable: f.taggable !== false,
        tagged: !!f.tagged,
        site: f.site ? String(f.site) : "",
        duration: Number(f.duration) || 0
      };
    });
  }
  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return !!ok;
    } catch {
      return false;
    }
  }
  function FileRow({ f, copying, onCopy, onRemove, checked, onToggle }) {
    const [showAll, setShowAll] = React6.useState(false);
    const shown = showAll ? f.tags : f.tags.slice(0, 8);
    return h6(
      "div",
      { className: "dc-item", style: { alignItems: "flex-start" } },
      h6("input", {
        type: "checkbox",
        checked: !!checked,
        "aria-label": "选择该文件",
        style: { marginTop: 3, flexShrink: 0, cursor: "pointer" },
        onChange: () => onToggle(f.key)
      }),
      h6(Tag, { tone: f.type === "audio" ? "brand" : null }, f.type === "audio" ? "音频" : "视频"),
      h6(
        "div",
        { className: "dc-grow", style: { minWidth: 0 } },
        h6(
          "div",
          { style: { fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title: f.path },
          f.name || f.fullName || "（未命名）"
        ),
        h6(
          "div",
          { className: "dc-item-sub" },
          h6("span", null, fmtSize(f.size)),
          f.mtime ? h6("span", null, fmtTime(f.mtime)) : null,
          f.path ? h6("span", { title: f.path, style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 420 } }, f.path) : null
        ),
        h6(
          "div",
          { className: "dc-tags", style: { marginTop: 4 } },
          f.tags.length ? shown.map((t, i) => h6(Tag, { key: `${t}-${i}`, title: String(t) }, String(t))) : f.taggable ? h6("span", { className: "dc-hint" }, "尚未打标") : h6("span", { className: "dc-hint" }, "无可用标签"),
          f.tags.length > 8 ? h6("button", { type: "button", className: "dc-link", onClick: () => setShowAll((v) => !v) }, showAll ? "收起" : `+${f.tags.length - 8}`) : null
        )
      ),
      h6(
        "div",
        { className: "dc-row", style: { gap: 6, flexShrink: 0 } },
        h6(Btn, { size: "sm", variant: "ghost", onClick: () => onCopy(f.path, "路径"), disabled: !f.path, title: "复制完整路径" }, copying ? "复制中…" : "复制路径"),
        h6(Btn, { size: "sm", variant: "ghost", onClick: () => onRemove(f) }, "删除")
      )
    );
  }
  function AutoTagDialog({ files, notify, onClose, onChanged }) {
    const [busy, setBusy] = React6.useState("");
    const [err, setErr] = React6.useState("");
    const [editing, setEditing] = React6.useState("");
    const [editName, setEditName] = React6.useState("");
    const [merging, setMerging] = React6.useState("");
    const [mergeTo, setMergeTo] = React6.useState("");
    const [deleting, setDeleting] = React6.useState("");
    const agg = React6.useMemo(() => {
      const map = /* @__PURE__ */ new Map();
      for (const f of files) {
        for (const t of f.tags || []) {
          const display = String(t);
          const key = display.toLowerCase();
          const row = map.get(key) || { key, name: display, count: 0 };
          row.count += 1;
          map.set(key, row);
        }
      }
      return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    }, [files]);
    const clearRows = () => {
      setEditing("");
      setEditName("");
      setMerging("");
      setMergeTo("");
      setDeleting("");
      setErr("");
    };
    const runOp = async (op) => {
      setBusy("op");
      setErr("");
      try {
        const res = await rpc("tags:apply", { op });
        if (res && res.changed) notify(`已更新 ${res.affectedFiles} 个文件的自动标签`);
        else notify("没有需要变更的标签");
        await onChanged();
        return res;
      } catch (e) {
        const m = errText(e);
        setErr(m);
        notify(m, "error");
        return null;
      } finally {
        setBusy("");
      }
    };
    const saveEdit = async (row) => {
      const to = editName.trim();
      if (!to) {
        setErr("请输入新的标签名");
        return;
      }
      if (to === row.name) {
        setEditing("");
        setEditName("");
        return;
      }
      if (agg.some((r) => r.key === to.toLowerCase())) {
        setErr(`已存在标签「${to}」，请使用「合并」`);
        return;
      }
      const res = await runOp({ type: "renameTag", from: row.name, to });
      if (res) {
        setEditing("");
        setEditName("");
      }
    };
    const saveMerge = async (row) => {
      if (!mergeTo) {
        setErr("请选择要合并到的目标标签");
        return;
      }
      const res = await runOp({ type: "mergeTags", from: [row.name], to: mergeTo });
      if (res) {
        setMerging("");
        setMergeTo("");
      }
    };
    const removeTag = async (row) => {
      const res = await runOp({ type: "deleteTag", name: row.name });
      if (res) setDeleting("");
    };
    const normalizeAll = async () => {
      clearRows();
      await runOp({ type: "normalize" });
    };
    const opBusy = busy === "op";
    const mergeOptions = (row) => [{ value: "", label: "选择目标标签…" }].concat(
      agg.filter((r) => r.key !== row.key).map((r) => ({ value: r.name, label: r.name }))
    );
    return h6(
      Modal,
      {
        title: "整理自动标签",
        onClose,
        width: 660,
        footer: h6(
          React6.Fragment,
          null,
          h6(Btn, { size: "sm", disabled: opBusy || !agg.length, onClick: normalizeAll, title: "统一空白、全半角、大小写与内置同义标签，并去重" }, "一键规范化"),
          h6("span", { className: "dc-grow" }),
          h6(Btn, { onClick: onClose }, "关闭")
        )
      },
      h6(
        "div",
        { className: "dc-col", style: { gap: 10 } },
        h6(
          "div",
          { className: "dc-hint" },
          `共 ${agg.length} 个自动标签，来自 ${files.length} 个媒体文件。自动标签由站点原始标签生成：改名或合并会改写所有文件上的同名标签，删除会从所有文件上移除该标签。`
        ),
        err ? h6(Notice, { tone: "error" }, err) : null,
        agg.length ? h6(
          "div",
          { className: "dc-col", style: { gap: 2, maxHeight: 380, overflow: "auto" } },
          agg.map((row) => h6(
            "div",
            { key: row.key, className: "dc-row", style: { gap: 8, alignItems: "center", padding: "4px 0" } },
            editing === row.key ? h6(
              React6.Fragment,
              null,
              h6("span", { className: "dc-tag", style: { flex: "0 0 auto" } }, row.name),
              h6("span", { className: "dc-hint", style: { flex: "0 0 auto" } }, "→"),
              h6("input", {
                className: "dc-input",
                style: { width: 170 },
                maxLength: 40,
                value: editName,
                placeholder: "新的标签名",
                onChange: (e) => setEditName(e.target.value),
                onKeyDown: (e) => {
                  if (e.key === "Enter") saveEdit(row);
                }
              }),
              h6(Btn, { size: "sm", variant: "primary", disabled: opBusy, onClick: () => saveEdit(row) }, "保存"),
              h6(Btn, { size: "sm", onClick: () => {
                setEditing("");
                setEditName("");
                setErr("");
              } }, "取消")
            ) : merging === row.key ? h6(
              React6.Fragment,
              null,
              h6("span", { className: "dc-tag", style: { flex: "0 0 auto" } }, row.name),
              h6("span", { className: "dc-hint", style: { flex: "0 0 auto" } }, "→"),
              h6(Select, { value: mergeTo, style: { width: 170 }, options: mergeOptions(row), onChange: setMergeTo }),
              h6(Btn, { size: "sm", variant: "primary", disabled: opBusy || !mergeTo, onClick: () => saveMerge(row) }, "合并"),
              h6(Btn, { size: "sm", onClick: () => {
                setMerging("");
                setMergeTo("");
                setErr("");
              } }, "取消")
            ) : deleting === row.key ? h6(
              React6.Fragment,
              null,
              h6("span", { className: "dc-file-name", style: { flex: "1 1 auto" } }, `从所有文件移除「${row.name}」？`),
              h6(Btn, { size: "sm", variant: "danger", disabled: opBusy, onClick: () => removeTag(row) }, "确认删除"),
              h6(Btn, { size: "sm", onClick: () => {
                setDeleting("");
                setErr("");
              } }, "取消")
            ) : h6(
              React6.Fragment,
              null,
              h6("span", { className: "dc-tag", style: { flex: "1 1 auto", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title: row.name }, row.name),
              h6("span", { className: "dc-hint", style: { flex: "0 0 auto" } }, `${row.count} 个文件`),
              h6(Btn, { size: "sm", onClick: () => {
                setEditing(row.key);
                setEditName(row.name);
                setMerging("");
                setDeleting("");
                setErr("");
              }, disabled: opBusy }, "改名"),
              h6(Btn, { size: "sm", onClick: () => {
                setMerging(row.key);
                setMergeTo("");
                setEditing("");
                setDeleting("");
                setErr("");
              }, disabled: opBusy }, "合并"),
              h6(Btn, { size: "sm", variant: "ghost", onClick: () => {
                setDeleting(row.key);
                setEditing("");
                setMerging("");
                setErr("");
              }, disabled: opBusy }, "删除")
            )
          ))
        ) : h6("div", { className: "dc-empty" }, "当前没有自动标签可整理。先在资源管理中点击「一键打标」，或先下载带标签的视频。")
      )
    );
  }
  function BatchTagDialog({ picked, existingTags, notify, onClose, onChanged }) {
    const [addList, setAddList] = React6.useState([]);
    const [remList, setRemList] = React6.useState([]);
    const [input, setInput] = React6.useState("");
    const [busy, setBusy] = React6.useState(false);
    const [err, setErr] = React6.useState("");
    const keyOf = (s) => String(s).toLowerCase();
    const cycle = (name) => {
      const inAdd = addList.some((t) => keyOf(t) === keyOf(name));
      const inRem = remList.some((t) => keyOf(t) === keyOf(name));
      if (!inAdd && !inRem) {
        setAddList([...addList, name]);
        return;
      }
      if (inAdd) {
        setAddList(addList.filter((t) => keyOf(t) !== keyOf(name)));
        setRemList([...remList, name]);
        return;
      }
      setRemList(remList.filter((t) => keyOf(t) !== keyOf(name)));
    };
    const addTyped = (raw) => {
      const parts = String(raw || "").split(/[,，、\n]/).map((s) => s.trim()).filter(Boolean);
      if (!parts.length) return;
      const nextAdd = addList.slice();
      let nextRem = remList.slice();
      for (const p of parts) {
        const name = p.slice(0, 40);
        if (!name) continue;
        const k = keyOf(name);
        nextRem = nextRem.filter((t) => keyOf(t) !== k);
        if (!nextAdd.some((t) => keyOf(t) === k) && nextAdd.length < 20) nextAdd.push(name);
      }
      setAddList(nextAdd);
      setRemList(nextRem);
      setInput("");
    };
    const apply2 = async () => {
      if (busy) return;
      if (!addList.length && !remList.length) {
        setErr("请先选择或输入要添加 / 移除的标签");
        return;
      }
      setBusy(true);
      setErr("");
      const paths = picked.map((f) => f.path).filter(Boolean);
      try {
        let changed = 0;
        if (addList.length) {
          const res = await rpc("tags:apply", { op: { type: "attachTags", paths, tags: addList } });
          changed += res && res.affectedFiles || 0;
        }
        if (remList.length) {
          const res = await rpc("tags:apply", { op: { type: "detachTags", paths, tags: remList } });
          changed += res && res.affectedFiles || 0;
        }
        notify(changed ? `批量打标完成：更新 ${changed} 处文件标签` : "没有需要变更的标签");
        await onChanged();
        onClose();
      } catch (e) {
        const m = errText(e);
        setErr(m);
        notify(m, "error");
      } finally {
        setBusy(false);
      }
    };
    return h6(
      Modal,
      {
        title: `批量打标（${picked.length} 个文件）`,
        onClose,
        width: 640,
        footer: h6(
          React6.Fragment,
          null,
          h6(Btn, { onClick: onClose, disabled: busy }, "取消"),
          h6(
            Btn,
            { variant: "primary", onClick: apply2, disabled: busy || !addList.length && !remList.length },
            busy ? h6(Spinner, { label: "应用中" }) : "应用到所选文件"
          )
        )
      },
      h6(
        "div",
        { className: "dc-col", style: { gap: 10 } },
        h6("div", { className: "dc-hint" }, `已选 ${picked.length} 个文件。可以给它们同时添加多个标签，或移除指定标签。`),
        err ? h6(Notice, { tone: "error" }, err) : null,
        h6(
          "div",
          { className: "dc-col", style: { gap: 4 } },
          h6("div", { className: "dc-h3" }, "现有标签"),
          existingTags.length ? h6(
            "div",
            { className: "dc-row", style: { gap: 4, flexWrap: "wrap" } },
            existingTags.map((t) => {
              const inAdd = addList.some((x) => keyOf(x) === keyOf(t));
              const inRem = remList.some((x) => keyOf(x) === keyOf(t));
              return h6("button", {
                key: t,
                type: "button",
                className: "dc-tag",
                title: "点击切换：待添加 → 待移除 → 取消",
                style: { cursor: "pointer", textDecoration: inRem ? "line-through" : "none", opacity: inRem ? 0.7 : 1, borderColor: inAdd ? "var(--dc-brand)" : void 0 },
                onClick: () => cycle(t)
              }, (inAdd ? "+ " : inRem ? "− " : "") + t);
            })
          ) : h6("span", { className: "dc-hint" }, "当前文件还没有自动标签，可在下方输入新标签。")
        ),
        h6(
          "div",
          { className: "dc-col", style: { gap: 4 } },
          h6("div", { className: "dc-h3" }, "新标签"),
          h6(
            "div",
            { className: "dc-row", style: { gap: 6 } },
            h6("input", {
              className: "dc-input",
              style: { flex: "1 1 auto" },
              value: input,
              maxLength: 200,
              placeholder: "输入标签名，回车或逗号分隔添加",
              onChange: (e) => setInput(e.target.value),
              onKeyDown: (e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTyped(input);
                }
              }
            }),
            h6(Btn, { size: "sm", onClick: () => addTyped(input), disabled: !input.trim() }, "加入待添加")
          )
        ),
        h6(
          "div",
          { className: "dc-col", style: { gap: 4 } },
          h6("div", { className: "dc-h3" }, "将执行的操作"),
          addList.length ? h6(
            "div",
            { className: "dc-row", style: { gap: 4, flexWrap: "wrap" } },
            h6("span", { className: "dc-hint" }, "添加"),
            addList.map((t, i) => h6(Tag, { key: `a-${t}-${i}`, tone: "ok", title: String(t) }, String(t)))
          ) : h6("span", { className: "dc-hint" }, "不添加标签"),
          remList.length ? h6(
            "div",
            { className: "dc-row", style: { gap: 4, flexWrap: "wrap" } },
            h6("span", { className: "dc-hint" }, "移除"),
            remList.map((t, i) => h6(Tag, { key: `r-${t}-${i}`, title: String(t) }, String(t)))
          ) : h6("span", { className: "dc-hint" }, "不移除标签")
        )
      )
    );
  }
  function FilesPage({ notify, filesTick }) {
    const [filter, setFilter] = React6.useState("all");
    const [data, setData] = React6.useState(null);
    const [loading, setLoading] = React6.useState(false);
    const [tagging, setTagging] = React6.useState(false);
    const [copying, setCopying] = React6.useState(false);
    const [removing, setRemoving] = React6.useState(null);
    const [deleting, setDeleting] = React6.useState(false);
    const [showCloud, setShowCloud] = React6.useState(false);
    const [showTagTool, setShowTagTool] = React6.useState(false);
    const [sel, setSel] = React6.useState(() => /* @__PURE__ */ new Set());
    const [batchOpen, setBatchOpen] = React6.useState(false);
    const [tagInc, setTagInc] = React6.useState([]);
    const [tagExc, setTagExc] = React6.useState([]);
    const [siteFilter, setSiteFilter] = React6.useState("all");
    const [durFilter, setDurFilter] = React6.useState("all");
    const dataRef = React6.useRef(null);
    dataRef.current = data;
    const load = React6.useCallback(async (silent) => {
      if (!silent) setLoading(true);
      try {
        const res = await rpc("files:list");
        const root2 = res && (res.root || res.dir || res.downloadDir) ? res.root || res.dir || res.downloadDir : "";
        setData({ files: normalize(res), root: root2 });
      } catch (e) {
        notify(errText(e), "error");
        setData({ files: [], root: "" });
      } finally {
        if (!silent) setLoading(false);
      }
    }, [notify]);
    React6.useEffect(() => {
      load();
    }, [load]);
    React6.useEffect(() => {
      if (!data) return;
      const keys = new Set((data.files || []).map((f) => f.key));
      setSel((prev) => {
        let changed = false;
        const next = /* @__PURE__ */ new Set();
        for (const k of prev) {
          if (keys.has(k)) next.add(k);
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, [data]);
    const lastTick = React6.useRef(filesTick);
    React6.useEffect(() => {
      if (lastTick.current === filesTick) return;
      lastTick.current = filesTick;
      load(true);
    }, [filesTick, load]);
    const copy = async (text, label) => {
      if (!text) return;
      setCopying(true);
      const ok = await copyText(text);
      setCopying(false);
      if (ok) notify(`${label}已复制`);
      else notify(`复制失败，请手动选择复制：${text}`, "error");
    };
    const openRoot = async () => {
      const root2 = dataRef.current && dataRef.current.root;
      if (!root2) {
        notify("尚未获取到下载目录", "error");
        return;
      }
      try {
        await rpc("files:open", { path: root2 });
      } catch (e) {
        notify("当前版本不支持直接打开文件夹，请复制目录后手动打开。", "error");
      }
    };
    const tagAll = async () => {
      setTagging(true);
      try {
        const res = await rpc("tags:tagAll");
        const r = res || {};
        notify(`一键打标完成：新增 ${r.tagged || 0} 个，已有 ${r.already || 0} 个，无标签 ${r.empty || 0} 个，无法识别 ${r.unrecognized || 0} 个${r.failed ? `，失败 ${r.failed} 个` : ""}`);
        await load(true);
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setTagging(false);
      }
    };
    const doRemove = async () => {
      if (!removing) return;
      setDeleting(true);
      try {
        await rpc("files:trash", { path: removing.path });
        notify("已将文件移至回收站");
        setRemoving(null);
        await load(true);
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setDeleting(false);
      }
    };
    const files = data ? data.files : [];
    const tagKey = (s) => String(s).toLowerCase();
    const allTags = React6.useMemo(() => {
      const map = /* @__PURE__ */ new Map();
      for (const f of files) {
        for (const t of f.tags || []) {
          const k = tagKey(t);
          if (!map.has(k)) map.set(k, String(t));
        }
      }
      return [...map.values()].sort((a, b) => a.localeCompare(b));
    }, [files]);
    const activeFilters = (tagInc.length ? 1 : 0) + (tagExc.length ? 1 : 0) + (siteFilter !== "all" ? 1 : 0) + (durFilter !== "all" ? 1 : 0);
    const shown = files.filter((f) => {
      if (filter !== "all" && f.type !== filter) return false;
      const keys = (f.tags || []).map(tagKey);
      if (tagInc.length && !tagInc.some((t) => keys.includes(tagKey(t)))) return false;
      if (tagExc.length && tagExc.some((t) => keys.includes(tagKey(t)))) return false;
      if (siteFilter !== "all" && f.site !== siteFilter) return false;
      if (durFilter !== "all") {
        const d = Number(f.duration) || 0;
        if (!d) return false;
        if (durFilter === "lt10" && !(d < 600)) return false;
        if (durFilter === "10to30" && !(d >= 600 && d < 1800)) return false;
        if (durFilter === "30to60" && !(d >= 1800 && d < 3600)) return false;
        if (durFilter === "gt60" && !(d >= 3600)) return false;
      }
      return true;
    });
    const totalSize = files.reduce((a, f) => a + f.size, 0);
    const root = data && data.root ? data.root : "";
    const shownKeys = shown.map((f) => f.key);
    const selectedFiles = files.filter((f) => sel.has(f.key));
    const toggleSel = (key) => {
      setSel((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    };
    const selectAllShown = () => setSel(new Set(shownKeys));
    const clearSel = () => setSel(/* @__PURE__ */ new Set());
    const toggleTagFilter = (name) => {
      const k = tagKey(name);
      if (tagInc.some((t) => tagKey(t) === k)) {
        setTagInc(tagInc.filter((t) => tagKey(t) !== k));
        setTagExc([...tagExc, name]);
      } else if (tagExc.some((t) => tagKey(t) === k)) {
        setTagExc(tagExc.filter((t) => tagKey(t) !== k));
      } else {
        setTagInc([...tagInc, name]);
      }
    };
    const clearFilters = () => {
      setTagInc([]);
      setTagExc([]);
      setSiteFilter("all");
      setDurFilter("all");
    };
    return h6(
      "div",
      { className: "dc-col", style: { gap: 10 } },
      h6(
        "div",
        { className: "dc-row" },
        h6("div", { className: "dc-h2" }, "资源管理"),
        h6("span", { className: "dc-grow" }),
        h6("span", { className: "dc-hint" }, `共 ${files.length} 个媒体文件 · ${fmtSize(totalSize)}`)
      ),
      h6(
        "div",
        { className: "dc-card" },
        h6(
          "div",
          { className: "dc-row", style: { gap: 8 } },
          h6("span", { className: "dc-hint", style: { flexShrink: 0 } }, "下载目录"),
          h6("span", {
            className: "dc-grow",
            title: root || "尚未获取",
            style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12.5 }
          }, root || "—"),
          h6(Btn, { size: "sm", onClick: () => copy(root, "目录"), disabled: !root || copying }, "复制目录"),
          h6(Btn, { size: "sm", onClick: openRoot, disabled: !root }, "打开目录"),
          h6(Btn, { size: "sm", onClick: () => setShowCloud(true), disabled: !data }, "云视频"),
          h6(Btn, { size: "sm", onClick: () => setShowTagTool(true), disabled: !data || loading }, "整理标签"),
          h6(Btn, { size: "sm", onClick: tagAll, disabled: tagging || loading }, tagging ? h6(Spinner, { label: "打标中" }) : "一键打标"),
          h6(Btn, { size: "sm", onClick: () => load(), disabled: loading }, loading ? "刷新中…" : "刷新")
        ),
        h6(
          "div",
          { className: "dc-row", style: { marginTop: 10 } },
          h6(SegTabs, {
            value: filter,
            onChange: setFilter,
            size: "sm",
            options: [
              { value: "all", label: "全部", count: files.length },
              { value: "video", label: "视频", count: files.filter((f) => f.type === "video").length },
              { value: "audio", label: "音频", count: files.filter((f) => f.type === "audio").length }
            ]
          }),
          h6("span", { className: "dc-grow" }),
          h6("span", { className: "dc-hint" }, "按修改时间从新到旧")
        ),
        // —— P2：内存过滤条（不持久化） ——
        h6(
          "div",
          { className: "dc-col", style: { gap: 6, marginTop: 10, padding: "8px 10px", border: "1px solid var(--dc-border-soft)", borderRadius: 8 } },
          h6(
            "div",
            { className: "dc-row", style: { gap: 6, flexWrap: "wrap", alignItems: "center" } },
            h6("span", { className: "dc-hint", style: { flexShrink: 0 } }, "标签筛选"),
            allTags.length ? allTags.map((t) => {
              const inc = tagInc.some((x) => tagKey(x) === tagKey(t));
              const exc = tagExc.some((x) => tagKey(x) === tagKey(t));
              return h6("button", {
                key: t,
                type: "button",
                className: "dc-tag",
                title: "点击循环切换：包含 → 不含 → 取消",
                style: { cursor: "pointer", textDecoration: exc ? "line-through" : "none", opacity: exc ? 0.75 : 1, borderColor: inc ? "var(--dc-brand)" : void 0, fontWeight: inc || exc ? 600 : 400 },
                onClick: () => toggleTagFilter(t)
              }, (inc ? "+ " : exc ? "− " : "") + t);
            }) : h6("span", { className: "dc-hint" }, "暂无自动标签"),
            h6("span", { className: "dc-grow" }),
            activeFilters ? h6(Btn, { size: "sm", onClick: clearFilters }, `清除筛选（${activeFilters}）`) : null
          ),
          h6(
            "div",
            { className: "dc-row", style: { gap: 8, flexWrap: "wrap", alignItems: "center" } },
            h6("span", { className: "dc-hint", style: { flexShrink: 0 } }, "站点"),
            h6(Select, {
              value: siteFilter,
              style: { width: 140 },
              onChange: (v) => setSiteFilter(v || "all"),
              options: [
                { value: "all", label: "全部站点" },
                { value: "bilibili", label: "哔哩哔哩" },
                { value: "youtube", label: "YouTube" },
                { value: "hanime", label: "Hanime" },
                { value: "other", label: "其他 / 未知" }
              ]
            }),
            h6("span", { className: "dc-hint", style: { flexShrink: 0 } }, "时长"),
            h6(Select, {
              value: durFilter,
              style: { width: 150 },
              onChange: (v) => setDurFilter(v || "all"),
              options: [
                { value: "all", label: "不限时长" },
                { value: "lt10", label: "10 分钟以内" },
                { value: "10to30", label: "10–30 分钟" },
                { value: "30to60", label: "30–60 分钟" },
                { value: "gt60", label: "60 分钟以上" }
              ]
            }),
            h6("span", { className: "dc-hint" }, "标签与站点、时长组合生效；时长来自下载记录，无记录的文件在按时长筛选时不显示。")
          ),
          activeFilters ? h6("div", { className: "dc-hint" }, `已启用 ${activeFilters} 组筛选，当前显示 ${shown.length} / ${files.length} 个文件（仅本次会话有效，不保存）`) : null
        ),
        h6(
          "div",
          { className: "dc-row", style: { marginTop: 10, gap: 8, flexWrap: "wrap", alignItems: "center" } },
          h6(Btn, { size: "sm", onClick: selectAllShown, disabled: !shown.length || loading }, "全选当前"),
          h6(Btn, { size: "sm", onClick: clearSel, disabled: !sel.size }, "清空选择"),
          h6("span", { className: "dc-hint" }, `已选 ${selectedFiles.length} 个`),
          h6("span", { className: "dc-grow" }),
          h6(Btn, { size: "sm", variant: "primary", onClick: () => setBatchOpen(true), disabled: !selectedFiles.length || loading }, `批量打标（${selectedFiles.length}）`)
        ),
        h6(
          "div",
          { className: "dc-hint", style: { marginTop: 8 } },
          "标签来自哔哩哔哩、YouTube 与 Hanime 的视频标签；「一键打标」会根据文件名识别 B 站 BV 号、YouTube 视频 ID 或 Hanime 数字 ID，为缺失标签的本地文件补齐标签。删除操作会将文件移至系统回收站。"
        ),
        loading && !data ? h6("div", { className: "dc-empty" }, h6(Spinner, { label: "正在扫描下载目录…" })) : shown.length ? h6(
          "div",
          { className: "dc-col", style: { gap: 0, marginTop: 10 } },
          shown.map((f) => h6(FileRow, { key: f.key, f, copying, onCopy: copy, onRemove: setRemoving, checked: sel.has(f.key), onToggle: toggleSel }))
        ) : h6(Empty, null, files.length ? "当前筛选下没有文件" : "下载目录中还没有媒体文件。在「资源获取」中下载的视频会出现在这里。")
      ),
      removing ? h6(Modal, {
        title: "删除文件",
        width: 460,
        onClose: () => {
          if (!deleting) setRemoving(null);
        },
        footer: h6(
          React6.Fragment,
          null,
          h6(Btn, { onClick: () => setRemoving(null), disabled: deleting }, "取消"),
          h6(Btn, { variant: "danger", onClick: doRemove, disabled: deleting }, deleting ? h6(Spinner, null) : "移到回收站")
        )
      }, h6(
        "div",
        { className: "dc-col", style: { gap: 8 } },
        h6("div", null, "确定删除以下文件吗？"),
        h6("div", { className: "dc-hint", style: { wordBreak: "break-all" } }, removing.path || removing.name),
        h6("div", { className: "dc-hint" }, "文件会被移动到系统回收站，可稍后恢复。")
      )) : null,
      showTagTool ? h6(AutoTagDialog, { files, notify, onClose: () => setShowTagTool(false), onChanged: () => load(true) }) : null,
      batchOpen ? h6(BatchTagDialog, { picked: selectedFiles, existingTags: allTags, notify, onClose: () => setBatchOpen(false), onChanged: () => load(true) }) : null,
      showCloud ? h6(CloudVideoDialog, { notify, onClose: () => setShowCloud(false) }) : null
    );
  }

  // src/client/pages/CloudFiles.jsx
  var React7 = __toESM(__require("react"), 1);

  // src/client/cloud-cache.js
  var DIR_PREFIX = "dc.clouddir.v1:";
  var LAST_DIR_KEY = "dc.cloudfiles.lastdir.v1";
  var FILTER_KEY = "dc.cloudfiles.filter.v1";
  var DB_NAME = "dreamcatcher-media-cache";
  var DB_VERSION = 1;
  var STORE = "thumbs";
  var THUMB_LIMIT = 400;
  function ls() {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }
  function readLastDir() {
    const s = ls();
    if (!s) return "";
    try {
      return s.getItem(LAST_DIR_KEY) || "";
    } catch {
      return "";
    }
  }
  function writeLastDir(p) {
    const s = ls();
    if (!s) return;
    try {
      s.setItem(LAST_DIR_KEY, String(p || ""));
    } catch {
    }
  }
  function readCloudFilter() {
    const s = ls();
    if (!s) return "all";
    try {
      const v = s.getItem(FILTER_KEY);
      return v === "video" || v === "audio" || v === "image" || v === "other" ? v : "all";
    } catch {
      return "all";
    }
  }
  function writeCloudFilter(f) {
    const s = ls();
    if (!s) return;
    try {
      s.setItem(FILTER_KEY, String(f || "all"));
    } catch {
    }
  }
  var SORT_KEY = "dc.cloudfiles.sort.v1";
  var DISPLAY_KEY = "dc.cloudfiles.display.v1";
  var ADV_FILTER_KEY = "dc.cloudfiles.advfilter.v1";
  var SORT_KEYS = ["name", "mtime", "ctime", "size", "rating"];
  var RATING_VALUES = ["all", "none", "1", "2", "3", "4", "5"];
  var DATE_VALUES = ["all", "today", "7d", "30d", "90d"];
  function readCloudSort() {
    const def = { key: "name", dir: "asc" };
    const s = ls();
    if (!s) return def;
    try {
      const raw = s.getItem(SORT_KEY);
      if (!raw) return def;
      const d = JSON.parse(raw);
      if (!d || !SORT_KEYS.includes(d.key)) return def;
      return { key: d.key, dir: d.dir === "desc" ? "desc" : "asc" };
    } catch {
      return def;
    }
  }
  function writeCloudSort(v) {
    const s = ls();
    if (!s) return;
    try {
      s.setItem(SORT_KEY, JSON.stringify({
        key: SORT_KEYS.includes(v && v.key) ? v.key : "name",
        dir: v && v.dir === "desc" ? "desc" : "asc"
      }));
    } catch {
    }
  }
  function readCloudDisplay() {
    const def = { uploadDate: true, size: true, tags: true, rating: true };
    const s = ls();
    if (!s) return def;
    try {
      const raw = s.getItem(DISPLAY_KEY);
      if (!raw) return def;
      const d = JSON.parse(raw);
      if (!d || typeof d !== "object") return def;
      const out = { ...def };
      for (const k of ["uploadDate", "size", "tags", "rating"]) if (typeof d[k] === "boolean") out[k] = d[k];
      return out;
    } catch {
      return def;
    }
  }
  function writeCloudDisplay(v) {
    const s = ls();
    if (!s) return;
    try {
      const src = v || {};
      s.setItem(DISPLAY_KEY, JSON.stringify({
        uploadDate: !!src.uploadDate,
        size: !!src.size,
        tags: !!src.tags,
        rating: !!src.rating
      }));
    } catch {
    }
  }
  function readCloudAdvFilter() {
    const def = { tags: [], tagMode: "any", untagged: false, rating: "all", date: "all" };
    const s = ls();
    if (!s) return def;
    try {
      const raw = s.getItem(ADV_FILTER_KEY);
      if (!raw) return def;
      const d = JSON.parse(raw);
      if (!d || typeof d !== "object") return def;
      return {
        tags: Array.isArray(d.tags) ? d.tags.filter((x) => typeof x === "string" && x) : [],
        tagMode: d.tagMode === "all" ? "all" : "any",
        untagged: !!d.untagged,
        rating: RATING_VALUES.includes(d.rating) ? d.rating : "all",
        date: DATE_VALUES.includes(d.date) ? d.date : "all"
      };
    } catch {
      return def;
    }
  }
  function writeCloudAdvFilter(v) {
    const s = ls();
    if (!s) return;
    try {
      const src = v || {};
      s.setItem(ADV_FILTER_KEY, JSON.stringify({
        tags: Array.isArray(src.tags) ? src.tags.filter((x) => typeof x === "string" && x) : [],
        tagMode: src.tagMode === "all" ? "all" : "any",
        untagged: !!src.untagged,
        rating: RATING_VALUES.includes(src.rating) ? src.rating : "all",
        date: DATE_VALUES.includes(src.date) ? src.date : "all"
      }));
    } catch {
    }
  }
  function readDirCache(path) {
    const s = ls();
    if (!s) return null;
    try {
      const raw = s.getItem(DIR_PREFIX + path);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.dirs) || !Array.isArray(data.files)) return null;
      return { dirs: data.dirs, files: data.files, ts: Number(data.ts) || 0 };
    } catch {
      return null;
    }
  }
  function writeDirCache(path, dirs, files) {
    const s = ls();
    if (!s) return 0;
    const ts = Date.now();
    try {
      s.setItem(DIR_PREFIX + path, JSON.stringify({ ts, dirs: dirs || [], files: files || [] }));
      return ts;
    } catch {
      return 0;
    }
  }
  function thumbKeyOf(file) {
    return `${file && file.path || ""}|${Number(file && file.size || 0)}|${Number(file && file.mtime || 0)}`;
  }
  var dbPromise = null;
  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      try {
        if (typeof indexedDB === "undefined") {
          resolve(null);
          return;
        }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return dbPromise;
  }
  async function getThumb(key) {
    const db = await openDb();
    if (!db) return "";
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE, "readonly");
        const req = tx.objectStore(STORE).get(key);
        req.onsuccess = () => {
          const raw = req.result;
          const v = raw && typeof raw === "object" ? raw.dataUrl : raw;
          resolve(typeof v === "string" && v.startsWith("data:image/") ? v : "");
        };
        req.onerror = () => resolve("");
      } catch {
        resolve("");
      }
    });
  }
  async function putThumb(key, dataUrl) {
    const db = await openDb();
    if (!db) return;
    try {
      const tx = db.transaction(STORE, "readwrite");
      const st = tx.objectStore(STORE);
      st.put({ dataUrl, ts: Date.now() }, key);
      tx.oncomplete = () => {
        pruneThumbs(db).catch(() => {
        });
      };
    } catch {
    }
  }
  function pruneThumbs(db) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE, "readwrite");
        const st = tx.objectStore(STORE);
        const cnt = st.count();
        cnt.onsuccess = () => {
          const count = cnt.result;
          if (count <= THUMB_LIMIT) {
            resolve();
            return;
          }
          const all = st.getAll();
          const keys = st.getAllKeys();
          keys.onsuccess = () => {
            try {
              const rows = (all.result || []).map((v, i) => ({ key: keys.result[i], ts: v && v.ts || 0 }));
              rows.sort((a, b) => a.ts - b.ts);
              const remove = Math.max(0, count - Math.floor(THUMB_LIMIT * 0.8));
              for (const r of rows.slice(0, remove)) st.delete(r.key);
            } catch {
            }
            resolve();
          };
          keys.onerror = () => resolve();
        };
        cnt.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  // src/client/pages/CloudFiles.jsx
  var h7 = React7.createElement;
  var VIDEO_RE2 = /\.(mp4|m4v|mov|webm|mkv|avi|ts|flv)$/i;
  var AUDIO_RE2 = /\.(mp3|m4a|flac|wav|aac|ogg|opus)$/i;
  var IMAGE_RE = /\.(jpg|jpeg|png|gif|webp|bmp|avif)$/i;
  var KIND_LABEL = { video: "视频", audio: "音频", image: "图片", other: "文件" };
  function kindOf(name) {
    const s = String(name || "");
    if (VIDEO_RE2.test(s)) return "video";
    if (AUDIO_RE2.test(s)) return "audio";
    if (IMAGE_RE.test(s)) return "image";
    return "other";
  }
  function joinSeg(base, name) {
    return base === "/" ? "/" + name : `${base}/${name}`;
  }
  function parentOf(p) {
    const parts = String(p || "").split("/").filter(Boolean);
    if (parts.length <= 1) return "/volume1";
    return "/" + parts.slice(0, -1).join("/");
  }
  function crumbsOf(p) {
    const parts = String(p || "").split("/").filter(Boolean);
    return parts.map((name, i) => ({ name, path: "/" + parts.slice(0, i + 1).join("/") }));
  }
  var THUMB_CONCURRENCY = 2;
  var THUMB_CACHE_MAX = 160;
  var videoThumbs = /* @__PURE__ */ new Map();
  var thumbQueue = [];
  var thumbsActive = 0;
  function rememberThumb(cacheKey, value) {
    if (videoThumbs.has(cacheKey)) videoThumbs.delete(cacheKey);
    videoThumbs.set(cacheKey, value);
    while (videoThumbs.size > THUMB_CACHE_MAX) videoThumbs.delete(videoThumbs.keys().next().value);
  }
  function pumpThumbs() {
    while (thumbsActive < THUMB_CONCURRENCY && thumbQueue.length) {
      const item = thumbQueue.shift();
      if (item.cancelled) {
        item.resolve(null);
        continue;
      }
      thumbsActive += 1;
      Promise.resolve().then(() => item.task()).then((v) => item.resolve(v), () => item.resolve(null)).finally(() => {
        thumbsActive -= 1;
        pumpThumbs();
      });
    }
  }
  function requestVideoThumb(cacheKey, src) {
    let cancelled = false;
    let abortActive = null;
    const item = {
      cancelled: false,
      resolve: () => {
      },
      task: () => new Promise((resolve) => {
        let done = false;
        let timer = null;
        const video = document.createElement("video");
        video.muted = true;
        video.playsInline = true;
        video.preload = "metadata";
        video.crossOrigin = "anonymous";
        video.tabIndex = -1;
        video.setAttribute("aria-hidden", "true");
        function finish(value) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          abortActive = null;
          video.removeEventListener("loadeddata", draw);
          video.removeEventListener("canplay", draw);
          video.removeEventListener("seeked", draw);
          video.removeEventListener("error", onError);
          video.removeAttribute("src");
          try {
            video.load();
          } catch (e) {
          }
          if (!cancelled && value) rememberThumb(cacheKey, value);
          resolve(value);
        }
        function draw() {
          if (done) return;
          try {
            if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
            const w = 320;
            const hgt = Math.max(1, Math.round(w * video.videoHeight / video.videoWidth));
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = hgt;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#000";
            ctx.fillRect(0, 0, w, hgt);
            ctx.drawImage(video, 0, 0, w, hgt);
            finish(canvas.toDataURL("image/jpeg", 0.72));
          } catch (e) {
            finish(null);
          }
        }
        function onError() {
          finish(null);
        }
        timer = setTimeout(() => finish(null), 15e3);
        abortActive = () => finish(null);
        video.addEventListener("loadeddata", draw);
        video.addEventListener("canplay", draw);
        video.addEventListener("seeked", draw);
        video.addEventListener("error", onError);
        video.src = src + "#t=0.5";
      })
    };
    let settled = false;
    const promise = new Promise((resolve) => {
      item.resolve = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
    });
    thumbQueue.push(item);
    pumpThumbs();
    return {
      promise,
      cancel() {
        cancelled = true;
        item.cancelled = true;
        if (abortActive) abortActive();
        else item.resolve(null);
      }
    };
  }
  function Thumb2({ kind, path, name, paused, cacheKey }) {
    const key = cacheKey || path;
    const [bad, setBad] = React7.useState(false);
    const [phase, setPhase] = React7.useState("pending");
    const [poster, setPoster] = React7.useState("");
    const src = streamUrl(path);
    React7.useEffect(() => {
      setBad(false);
      if (kind !== "video") return void 0;
      if (paused) return void 0;
      const cached = videoThumbs.get(key);
      if (cached) {
        setPoster(cached);
        setPhase("ok");
        return void 0;
      }
      if (cached === null) {
        setPoster("");
        setPhase("failed");
        return void 0;
      }
      setPoster("");
      setPhase("pending");
      let alive = true;
      let pending = null;
      getThumb(key).then((stored) => {
        if (!alive) return;
        if (stored) {
          rememberThumb(key, stored);
          setPoster(stored);
          setPhase("ok");
          return;
        }
        const req = requestVideoThumb(key, src);
        pending = req;
        req.promise.then((value) => {
          if (!alive) return;
          if (value) {
            putThumb(key, value).catch(() => {
            });
            setPoster(value);
            setPhase("ok");
          } else setPhase("failed");
        });
      }).catch(() => {
        if (alive) setPhase("failed");
      });
      return () => {
        alive = false;
        if (pending) pending.cancel();
      };
    }, [kind, path, src, paused, key]);
    if (kind === "image" && !bad) {
      return h7("img", {
        className: "dc-cf-thumb",
        src,
        alt: name || "图片",
        loading: "lazy",
        decoding: "async",
        onError: () => setBad(true)
      });
    }
    if (kind === "video" && phase !== "failed") {
      return h7(
        React7.Fragment,
        null,
        phase === "ok" && poster ? h7("img", { className: "dc-cf-thumb", src: poster, alt: name || "视频", draggable: false }) : h7("div", { className: "dc-cf-thumb dc-cf-thumb-pending" }),
        h7("span", { className: "dc-cf-play" }, "▶")
      );
    }
    return h7("div", { className: "dc-cf-thumb dc-cf-thumb-icon" }, kind === "video" ? "🎬" : kind === "audio" ? "🎵" : kind === "image" ? "🖼️" : "📄");
  }
  function PreviewDialog({ viewing, onClose }) {
    const { file, kind } = viewing;
    const [err, setErr] = React7.useState(false);
    React7.useEffect(() => {
      setErr(false);
    }, [file && file.path]);
    const src = file && file.path ? streamUrl(file.path) : "";
    let media = null;
    if (kind === "video") {
      media = h7("video", {
        key: file.path,
        className: "dc-cf-viewer-media",
        controls: true,
        autoPlay: true,
        playsInline: true,
        preload: "metadata",
        src,
        onError: () => setErr(true)
      });
    } else if (kind === "audio") {
      media = h7(
        "div",
        { className: "dc-cf-audio" },
        h7("div", { className: "dc-cf-audio-icon" }, "🎵"),
        h7("div", { className: "dc-cf-audio-name" }, file.name || "未知音频"),
        h7("audio", {
          key: file.path,
          controls: true,
          autoPlay: true,
          preload: "metadata",
          src,
          style: { width: "100%" },
          onError: () => setErr(true)
        })
      );
    } else if (kind === "image") {
      media = h7("img", {
        key: file.path,
        className: "dc-cf-viewer-img",
        src,
        alt: file.name || "图片",
        onError: () => setErr(true)
      });
    } else {
      media = h7(Notice, null, "该文件类型暂不支持在线查看（当前支持视频、音频、图片）。");
    }
    return h7(
      Modal,
      { title: file.name || "文件预览", width: 920, onClose },
      h7(
        "div",
        { className: "dc-col", style: { gap: 10 } },
        media,
        err ? h7(Notice, { tone: "error" }, "当前浏览器无法播放或显示该文件，可能是格式不受支持（如 H.265/AVI）或读取文件失败。") : null,
        h7("div", { className: "dc-hint", style: { wordBreak: "break-all" } }, file.path || ""),
        h7(
          "div",
          { className: "dc-row", style: { gap: 12, flexWrap: "wrap" } },
          h7("span", { className: "dc-hint" }, `类型：${KIND_LABEL[kind] || "文件"}`),
          h7("span", { className: "dc-hint" }, `大小：${fmtSize(file.size)}`),
          file.mtime ? h7("span", { className: "dc-hint" }, `修改时间：${fmtTime(file.mtime)}`) : null
        ),
        kind === "video" || kind === "audio" ? h7("div", { className: "dc-hint" }, "媒体从绿联云流式转发到当前页面播放（支持拖动进度），不会保存到本机。") : null
      )
    );
  }
  function fmtStamp(ts) {
    const n = Number(ts);
    if (!Number.isFinite(n) || n <= 0) return "—";
    return fmtTime(n < 1e12 ? n * 1e3 : n);
  }
  function formatOf(item) {
    if (!item) return "—";
    if (item.kind === "directory") return "文件夹";
    const ext = String(item.ext || "").replace(/^\./, "").trim();
    if (ext) return ext.toUpperCase();
    const m = /\.([A-Za-z0-9]+)$/.exec(String(item.name || ""));
    return m ? m[1].toUpperCase() : "—";
  }
  function ratingSummary(ratings, target) {
    const counts = [0, 0, 0, 0, 0, 0];
    let sum = 0;
    for (const r of Array.isArray(ratings) ? ratings : []) {
      if (!r || r.deletedAt || !r.target) continue;
      if (r.target.kind !== target.kind || r.target.path !== target.path) continue;
      const s = Number(r.score);
      if (!Number.isInteger(s) || s < 1 || s > 5) continue;
      counts[s] += 1;
      sum += s;
    }
    const count = counts[1] + counts[2] + counts[3] + counts[4] + counts[5];
    return { count, avg: count ? sum / count : 0, counts };
  }
  function fmtDay(ts) {
    const n = Number(ts);
    if (!Number.isFinite(n) || n <= 0) return "";
    return fmtTime(n < 1e12 ? n * 1e3 : n).slice(0, 10);
  }
  function fmtAvg(avg) {
    const n = Math.round(Number(avg) * 10) / 10;
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
  }
  var SORT_OPTIONS = [
    { key: "name", label: "名称" },
    { key: "mtime", label: "修改日期" },
    { key: "ctime", label: "上传日期" },
    { key: "size", label: "文件大小" },
    { key: "rating", label: "总评分" }
  ];
  var RATING_FILTER_OPTIONS = [
    { value: "all", label: "不限" },
    { value: "none", label: "未评分" },
    { value: "1", label: "1 星及以上" },
    { value: "2", label: "2 星及以上" },
    { value: "3", label: "3 星及以上" },
    { value: "4", label: "4 星及以上" },
    { value: "5", label: "5 星及以上" }
  ];
  var DATE_FILTER_OPTIONS = [
    { value: "all", label: "不限" },
    { value: "today", label: "今天" },
    { value: "7d", label: "近 7 天" },
    { value: "30d", label: "近 30 天" },
    { value: "90d", label: "近 90 天" }
  ];
  var DISPLAY_OPTIONS = [
    { key: "uploadDate", label: "显示上传日期" },
    { key: "size", label: "显示文件大小" },
    { key: "tags", label: "显示标签" },
    { key: "rating", label: "显示评分" }
  ];
  function TileTags({ tags }) {
    const shown = tags.slice(0, 5);
    const rest = tags.length - shown.length;
    return h7(
      "div",
      { className: "dc-cf-tile-tags" },
      shown.map((t) => h7(
        "span",
        { key: t.id, className: "dc-cf-tile-tag", title: t.name },
        h7("i", { style: { background: t.color || "#4f8cff" } }),
        h7("span", null, t.name)
      )),
      rest > 0 ? h7("span", { className: "dc-cf-tile-more" }, `+${rest}`) : null
    );
  }
  function FilterPanel({ adv, tags, onChange, onClear }) {
    const toggleTag = (id) => {
      const nextTags = adv.tags.includes(id) ? adv.tags.filter((x) => x !== id) : [...adv.tags, id];
      onChange({ tags: nextTags, untagged: false });
    };
    return h7(
      React7.Fragment,
      null,
      h7(
        "div",
        { className: "dc-cf-pop-sec" },
        h7("div", { className: "dc-cf-pop-title" }, "标签"),
        tags.length ? h7("div", { className: "dc-cf-pop-chips" }, tags.map((t) => h7("button", {
          key: t.id,
          type: "button",
          className: "dc-cf-pop-chip" + (adv.tags.includes(t.id) ? " is-on" : ""),
          onClick: () => toggleTag(t.id)
        }, h7("span", { className: "dc-cf-chip-dot", style: { background: t.color || "#4f8cff" } }), h7("span", null, t.name)))) : h7("div", { className: "dc-cf-pop-hint" }, "还没有共享标签"),
        h7(
          "div",
          { className: "dc-cf-pop-row" },
          h7("span", { className: "dc-cf-pop-label" }, "匹配"),
          ["any", "all"].map((m) => h7("button", {
            key: m,
            type: "button",
            className: "dc-cf-pop-chip" + (adv.tagMode === m ? " is-on" : ""),
            onClick: () => onChange({ tagMode: m })
          }, m === "any" ? "任一标签" : "全部标签"))
        ),
        h7(Checkbox, {
          checked: !!adv.untagged,
          onChange: (c) => onChange({ untagged: c, tags: c ? [] : adv.tags }),
          label: "只看未打标签"
        })
      ),
      h7(
        "div",
        { className: "dc-cf-pop-sec" },
        h7("div", { className: "dc-cf-pop-title" }, "总评分"),
        h7(Select, { value: adv.rating, onChange: (v) => onChange({ rating: v }), options: RATING_FILTER_OPTIONS }),
        h7("div", { className: "dc-cf-pop-hint" }, "评分筛选只作用于文件（按所有设备平均分）")
      ),
      h7(
        "div",
        { className: "dc-cf-pop-sec" },
        h7("div", { className: "dc-cf-pop-title" }, "修改日期"),
        h7(Select, { value: adv.date, onChange: (v) => onChange({ date: v }), options: DATE_FILTER_OPTIONS })
      ),
      h7("button", { type: "button", className: "dc-cf-pop-clear", onClick: onClear }, "清除筛选")
    );
  }
  function SortPanel({ sortCfg, onChange }) {
    return h7(
      React7.Fragment,
      null,
      h7("div", { className: "dc-cf-pop-title" }, "排序方式"),
      h7(
        "div",
        { className: "dc-cf-pop-list" },
        SORT_OPTIONS.map((o) => h7("button", {
          key: o.key,
          type: "button",
          className: "dc-cf-pop-opt" + (sortCfg.key === o.key ? " is-on" : ""),
          onClick: () => onChange({ key: o.key })
        }, o.label, sortCfg.key === o.key ? h7("span", { className: "dc-cf-pop-opt-mark" }, sortCfg.dir === "desc" ? "↓" : "↑") : null))
      ),
      h7("div", { className: "dc-cf-pop-sep" }),
      h7(
        "div",
        { className: "dc-cf-pop-row" },
        h7("span", { className: "dc-cf-pop-label" }, "方向"),
        h7(
          "div",
          { className: "dc-cf-seg" },
          h7("button", { type: "button", className: sortCfg.dir === "asc" ? "is-on" : "", onClick: () => onChange({ dir: "asc" }) }, "↑ 升序"),
          h7("button", { type: "button", className: sortCfg.dir === "desc" ? "is-on" : "", onClick: () => onChange({ dir: "desc" }) }, "↓ 降序")
        )
      ),
      h7("div", { className: "dc-cf-pop-hint" }, "文件夹始终排在最前（按名称升序）。")
    );
  }
  function DisplayPanel({ display, onChange }) {
    return h7(
      React7.Fragment,
      null,
      h7("div", { className: "dc-cf-pop-title" }, "在文件和文件夹条目中显示"),
      DISPLAY_OPTIONS.map((o) => h7(Checkbox, {
        key: o.key,
        checked: !!display[o.key],
        onChange: (c) => onChange({ [o.key]: c }),
        label: o.label
      })),
      h7("div", { className: "dc-cf-pop-hint" }, "上传日期取 NAS 的创建时间；文件夹只显示名称和标签，评分显示所有设备的平均分。")
    );
  }
  var CF_RECENT_KEY = "dc.cloudfiles.recentTags.v1";
  function readRecentTagIds() {
    try {
      const a = JSON.parse(localStorage.getItem(CF_RECENT_KEY) || "[]");
      return Array.isArray(a) ? a.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  }
  function rememberRecentTag(id) {
    if (!id) return;
    try {
      const a = readRecentTagIds().filter((x) => x !== id);
      a.unshift(id);
      localStorage.setItem(CF_RECENT_KEY, JSON.stringify(a.slice(0, 16)));
    } catch {
    }
  }
  var cfPathNorm = (p) => String(p || "").replace(/\\/g, "/").replace(/\/+$/, "") || "/";
  function cfIsAncestor(dir, path) {
    const d = cfPathNorm(dir);
    const p = cfPathNorm(path);
    if (!d || d === p) return false;
    return d === "/" ? p.startsWith("/") : p.startsWith(d + "/");
  }
  function inheritedTagIds(assignments, path) {
    const ids = [];
    for (const a of assignments) {
      if (!a || a.deletedAt || !a.target || a.target.kind !== "directory") continue;
      if (!cfIsAncestor(a.target.path, path)) continue;
      if (!ids.includes(a.tagId)) ids.push(a.tagId);
    }
    return ids;
  }
  function cfParentPath(p) {
    const s = cfPathNorm(p);
    const i = s.lastIndexOf("/");
    return i <= 0 ? "/" : s.slice(0, i);
  }
  function FileDetailSidebar({ item, onOpen, onClose, ft, onMutate, onRetry, notify }) {
    const kind = item.kind;
    const target = { kind, path: item.path };
    const store = ft && ft.store || { tags: [], assignments: [], ratings: [] };
    const liveTags = (store.tags || []).filter((t) => t && !t.deletedAt);
    const liveAssign = (store.assignments || []).filter((a) => a && !a.deletedAt);
    const liveRatings = (store.ratings || []).filter((r) => r && !r.deletedAt);
    const liveGroups = (store && store.tagGroups || []).filter((g) => g && !g.deletedAt);
    const deviceId = ft && ft.config && ft.config.deviceId || "";
    const attached = liveAssign.filter((a) => a.target && a.target.kind === kind && a.target.path === item.path).map((a) => liveTags.find((t) => t.id === a.tagId)).filter(Boolean);
    const attachedIds = new Set(attached.map((t) => t.id));
    const inheritedIdsAll = inheritedTagIds(liveAssign, item.path);
    const inheritedIdSet = new Set(inheritedIdsAll);
    const inherited = inheritedIdsAll.filter((id) => !attachedIds.has(id)).map((id) => liveTags.find((t) => t.id === id)).filter(Boolean);
    const [q, setQ] = React7.useState("");
    const [busy, setBusy] = React7.useState("");
    const [err, setErr] = React7.useState("");
    const [hoverStar, setHoverStar] = React7.useState(0);
    const [recent, setRecent] = React7.useState(() => readRecentTagIds());
    React7.useEffect(() => {
      setQ("");
      setBusy("");
      setErr("");
      setHoverStar(0);
      setRecent(readRecentTagIds());
    }, [kind, item.path]);
    const enabled = !!(ft && ft.config && ft.config.enabled);
    const query = q.trim();
    const ql = query.toLowerCase();
    const groupOf = (t) => t && t.groupId ? liveGroups.find((g) => g.id === t.groupId) || null : null;
    const groupNameMatches = (t) => {
      const g = groupOf(t);
      return !!g && String(g.name || "").toLowerCase().includes(ql);
    };
    const available = liveTags.filter((t) => !attachedIds.has(t.id) && !inheritedIdSet.has(t.id)).sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "zh"));
    const qCandidates = query ? available.filter((t) => String(t.name || "").toLowerCase().includes(ql) || groupNameMatches(t)) : [];
    const exact = query ? liveTags.find((t) => String(t.name || "").trim().toLowerCase() === ql) : null;
    const canCreate = !!query && !exact;
    const useCount = /* @__PURE__ */ new Map();
    for (const a of liveAssign) useCount.set(a.tagId, (useCount.get(a.tagId) || 0) + 1);
    const popular = available.filter((t) => useCount.get(t.id)).sort((a, b) => (useCount.get(b.id) || 0) - (useCount.get(a.id) || 0)).slice(0, 8);
    const recentTags = [];
    for (const id of recent) {
      const t = liveTags.find((x) => x.id === id);
      if (t && !attachedIds.has(t.id) && !inheritedIdSet.has(t.id) && !recentTags.some((x) => x.id === t.id)) recentTags.push(t);
      if (recentTags.length >= 8) break;
    }
    const recCount = /* @__PURE__ */ new Map();
    const parent = cfParentPath(item.path);
    for (const a of liveAssign) {
      if (!a.target || cfPathNorm(a.target.path) === cfPathNorm(item.path)) continue;
      if (cfParentPath(a.target.path) !== parent) continue;
      recCount.set(a.tagId, (recCount.get(a.tagId) || 0) + 1);
    }
    const recommended = [...recCount.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => liveTags.find((t) => t.id === id)).filter((t) => t && !attachedIds.has(t.id) && !inheritedIdSet.has(t.id)).slice(0, 8);
    const run = async (key, op) => {
      if (busy) return null;
      setBusy(key);
      setErr("");
      try {
        const res = await onMutate(op);
        return res === void 0 ? true : res;
      } catch (e) {
        setErr(errText(e));
        if (notify) notify(errText(e), "error");
        return null;
      } finally {
        setBusy("");
      }
    };
    const recentAfter = (id) => {
      if (!id) return;
      rememberRecentTag(id);
      setRecent(readRecentTagIds());
    };
    const attach = async (t) => {
      const ok = await run("tag:" + t.id, { type: "attachTag", tagId: t.id, target });
      if (ok) recentAfter(t.id);
    };
    const detach = (t) => run("tag:" + t.id, { type: "detachTag", tagId: t.id, target });
    const createAndAttach = async () => {
      if (!query) return;
      const res = await run("tag:new", { type: "createAndAttachTag", name: query, target });
      if (!res) return;
      setQ("");
      const tags = res && res.store && Array.isArray(res.store.tags) ? res.store.tags : [];
      const hit = tags.find((t) => t && !t.deletedAt && String(t.name || "").trim().toLowerCase() === ql);
      if (hit) recentAfter(hit.id);
    };
    const onTagKey = (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      if (exact) {
        if (!attachedIds.has(exact.id) && !inheritedIdSet.has(exact.id)) attach(exact);
      } else if (canCreate) createAndAttach();
    };
    const summary = ratingSummary(store.ratings, target);
    const mine = liveRatings.find((r) => r.deviceId === deviceId && r.target && r.target.kind === kind && r.target.path === item.path);
    const myScore = mine ? Number(mine.score) || 0 : 0;
    const shownScore = hoverStar || myScore;
    const fact = (label, value, title) => h7(
      "div",
      { className: "dc-cf-fact" },
      h7("dt", null, label),
      h7("dd", { title: title || void 0 }, value)
    );
    const rateRows = [5, 4, 3, 2, 1].map((s) => {
      const c = summary.counts[s];
      const pct = summary.count ? Math.round(c / summary.count * 100) : 0;
      return h7(
        "div",
        { key: s, className: "dc-cf-rate-row", title: `${s} 星：${c} 个评分` },
        h7("span", { className: "dc-cf-rate-stars" }, "★".repeat(s)),
        h7("span", { className: "dc-cf-rate-bar" }, h7("span", { className: "dc-cf-rate-fill", style: { width: pct + "%" } })),
        h7("span", { className: "dc-cf-rate-num" }, `${c}/${summary.count}`)
      );
    });
    const renderOpt = (t) => h7(
      "button",
      {
        key: t.id,
        type: "button",
        className: "dc-cf-tagopt",
        disabled: !!busy,
        title: t.name,
        onClick: () => attach(t)
      },
      h7("span", { className: "dc-cf-chip-dot", style: { background: t.color || "#4f8cff" } }),
      h7("span", { className: "dc-cf-tagopt-name" }, t.name),
      busy === "tag:" + t.id ? h7("span", { className: "dc-hint" }, "添加中…") : null
    );
    const groupList = (list) => {
      const map = /* @__PURE__ */ new Map();
      for (const t of list) {
        const g = groupOf(t);
        const key = g ? g.id : "";
        const row = map.get(key) || { key, name: g ? g.name : "未分组", color: g ? g.color || "#4f8cff" : "", items: [] };
        row.items.push(t);
        map.set(key, row);
      }
      return [...map.values()].sort((a, b) => (a.key === "" ? 1 : 0) - (b.key === "" ? 1 : 0) || a.name.localeCompare(b.name, "zh"));
    };
    const renderGroup = (grp) => h7(
      "div",
      { key: "g:" + (grp.key || "_none"), className: "dc-cf-taggrp" },
      h7("div", { className: "dc-cf-taggrp-name" }, grp.color ? h7("span", { className: "dc-cf-chip-dot", style: { background: grp.color } }) : null, grp.name),
      h7("div", { className: "dc-cf-taggrp-items" }, grp.items.map(renderOpt))
    );
    const renderQuick = (label, list) => list.length ? h7(
      "div",
      { className: "dc-cf-taggrp" },
      h7("div", { className: "dc-cf-taggrp-name" }, label),
      h7("div", { className: "dc-cf-taggrp-items" }, list.map(renderOpt))
    ) : null;
    const syncState = ft && ft.sync && ft.sync.state || "";
    const pendingCount = Number(ft && ft.pendingCount) || 0;
    return h7(
      "aside",
      { className: "dc-cf-side", "aria-label": "文件详情" },
      h7(
        "div",
        { className: "dc-cf-side-head" },
        h7("div", { className: "dc-cf-side-title" }, item.name || "未命名"),
        h7("span", { className: "dc-grow" }),
        h7("button", { type: "button", className: "dc-cf-side-open", onClick: onOpen, title: kind === "directory" ? "进入此文件夹" : "打开 / 播放在线预览" }, kind === "directory" ? "进入" : "打开 / 播放"),
        h7("button", { type: "button", className: "dc-cf-side-close", onClick: onClose, title: "关闭侧边栏", "aria-label": "关闭侧边栏" }, "×")
      ),
      h7(
        "section",
        { className: "dc-cf-side-sec" },
        h7("div", { className: "dc-cf-sec-title" }, "文件详情"),
        h7(
          "dl",
          { className: "dc-cf-facts" },
          fact("文件名", item.name || "未命名"),
          fact("格式", formatOf(item)),
          kind === "directory" ? null : fact("大小", fmtSize(item.size)),
          fact("创建日期", fmtStamp(item.ctime)),
          fact("上传日期", "—", "绿联云列表接口未提供单独的上传时间"),
          fact("修改日期", fmtStamp(item.mtime)),
          fact("访问日期", fmtStamp(item.atime)),
          fact("路径", item.path || "—")
        )
      ),
      h7(
        "section",
        { className: "dc-cf-side-sec" },
        h7("div", { className: "dc-cf-sec-title" }, "标签"),
        enabled ? h7(
          React7.Fragment,
          null,
          attached.length ? h7("div", { className: "dc-cf-chips" }, attached.map((t) => h7(
            "span",
            { key: t.id, className: "dc-cf-chip", title: t.name },
            h7("span", { className: "dc-cf-chip-dot", style: { background: t.color || "#4f8cff" } }),
            h7("span", { className: "dc-cf-chip-name" }, t.name),
            h7("button", {
              type: "button",
              className: "dc-cf-chip-x",
              title: `移除标签「${t.name}」`,
              "aria-label": `移除标签 ${t.name}`,
              disabled: !!busy,
              onClick: () => detach(t)
            }, "×")
          ))) : inherited.length ? null : h7("div", { className: "dc-hint" }, "还没有标签"),
          inherited.length ? h7(
            "div",
            { className: "dc-cf-inherit" },
            h7("div", { className: "dc-cf-inherit-title" }, "继承自上级文件夹（只读）"),
            h7("div", { className: "dc-cf-chips" }, inherited.map((t) => h7(
              "span",
              { key: "inh-" + t.id, className: "dc-cf-chip is-inherited", title: `继承自上级文件夹：${t.name}` },
              h7("span", { className: "dc-cf-chip-dot", style: { background: t.color || "#4f8cff" } }),
              h7("span", { className: "dc-cf-chip-name" }, t.name)
            )))
          ) : null,
          h7("input", {
            className: "dc-input",
            placeholder: "搜索或输入标签，回车添加 / 新建…",
            value: q,
            "aria-label": "添加标签",
            onChange: (e) => setQ(e.target.value),
            onKeyDown: onTagKey
          }),
          h7(
            "div",
            { className: "dc-cf-taglist" },
            query ? qCandidates.length ? groupList(qCandidates).map(renderGroup) : canCreate ? null : h7("div", { className: "dc-hint", style: { padding: "6px 8px" } }, "没有匹配的标签") : h7(
              React7.Fragment,
              null,
              renderQuick("常用", popular),
              renderQuick("最近使用", recentTags),
              renderQuick("推荐（同目录常用）", recommended),
              available.length ? groupList(available).map(renderGroup) : h7("div", { className: "dc-hint", style: { padding: "6px 8px" } }, "所有标签都已添加")
            ),
            canCreate ? h7(
              "button",
              { type: "button", className: "dc-cf-tagopt dc-cf-tagopt-new", disabled: !!busy, onClick: createAndAttach },
              h7("span", null, "＋"),
              h7("span", null, `创建「${query}」并添加`)
            ) : null
          )
        ) : h7("div", { className: "dc-hint" }, ft ? "共享文件标签未启用：请先到「共享文件标签」页面启用并选择共享目录。" : "共享文件标签状态读取中…"),
        enabled && !(ft && ft.store) ? h7("div", { className: "dc-hint" }, "尚未同步共享标签：请到「共享文件标签」页面点「立即同步」。") : null
      ),
      kind === "file" ? h7(
        "section",
        { className: "dc-cf-side-sec" },
        h7("div", { className: "dc-cf-sec-title" }, "评分"),
        h7(
          "div",
          { className: "dc-cf-rating-overall" },
          h7("span", { className: "dc-cf-rating-avg" }, summary.count ? summary.avg.toFixed(1) : "—"),
          h7("span", { className: "dc-cf-rating-count" }, summary.count ? `${summary.count} 个评分` : "暂无评分")
        ),
        h7("div", { className: "dc-cf-rate-rows" }, rateRows),
        h7(
          "div",
          { className: "dc-cf-rate-mine" },
          h7("div", { className: "dc-cf-rate-mine-title" }, "个人评分"),
          h7(
            "div",
            { className: "dc-cf-stars", onMouseLeave: () => setHoverStar(0) },
            [1, 2, 3, 4, 5].map((i) => h7("button", {
              key: i,
              type: "button",
              className: "dc-cf-star" + (i <= shownScore ? " is-on" : ""),
              disabled: !enabled || !!busy,
              title: i === myScore ? "再次点击清除我的评分" : `评 ${i} 星`,
              "aria-label": i === myScore ? "清除我的评分" : `评 ${i} 星`,
              onMouseEnter: () => setHoverStar(i),
              onFocus: () => setHoverStar(i),
              onBlur: () => setHoverStar(0),
              onClick: () => run("rate", { type: "setRating", score: i === myScore ? 0 : i, target })
            }, "★"))
          ),
          h7("div", { className: "dc-cf-myrating" }, busy === "rate" ? "保存评分中…" : myScore ? `我的评分：${myScore} 星（点击已选中的星可清除）` : "未评分 · 0 分不计入总评")
        )
      ) : null,
      enabled ? syncState === "error" ? h7(
        "div",
        { className: "dc-cf-side-sync" },
        h7("span", { className: "dc-cf-side-err" }, "后台同步失败：" + (ft.sync && ft.sync.error || "未知错误") + "（本机修改已保留）"),
        h7("button", { type: "button", className: "dc-cf-side-open", onClick: onRetry }, "重试上传")
      ) : syncState === "corrupt" ? h7("div", { className: "dc-cf-side-sync" }, h7("span", { className: "dc-cf-side-err" }, "共享标签文件已损坏，自动同步已停止，请到「共享文件标签」页面处理。")) : syncState === "syncing" ? h7("div", { className: "dc-cf-side-sync" }, h7("span", { className: "dc-hint" }, pendingCount ? `本机已保存，正在后台上传…（待上传 ${pendingCount} 项）` : "正在后台同步共享标签…")) : pendingCount > 0 ? h7("div", { className: "dc-cf-side-sync" }, h7("span", { className: "dc-hint" }, `本机已保存，待上传 ${pendingCount} 项`)) : null : null,
      err ? h7("div", { className: "dc-cf-side-err" }, err) : null
    );
  }
  function CloudFiles({ notify }) {
    const [cur, setCur] = React7.useState(() => readLastDir() || "/volume1");
    const [dirs, setDirs] = React7.useState([]);
    const [files, setFiles] = React7.useState([]);
    const [loading, setLoading] = React7.useState(true);
    const [refreshing, setRefreshing] = React7.useState(false);
    const [fromCache, setFromCache] = React7.useState(false);
    const [cacheTs, setCacheTs] = React7.useState(0);
    const [err, setErr] = React7.useState("");
    const [filter, setFilter] = React7.useState(() => readCloudFilter());
    const [kw, setKw] = React7.useState("");
    const [viewing, setViewing] = React7.useState(null);
    const [selected, setSelected] = React7.useState(null);
    const [sideOpen, setSideOpen] = React7.useState(false);
    const [ft, setFt] = React7.useState(null);
    const [sortCfg, setSortCfg] = React7.useState(() => readCloudSort());
    const [display, setDisplay] = React7.useState(() => readCloudDisplay());
    const [adv, setAdv] = React7.useState(() => readCloudAdvFilter());
    const [menu, setMenu] = React7.useState("");
    const seqRef = React7.useRef(0);
    const clickTimer = React7.useRef(null);
    const toolsRef = React7.useRef(null);
    const load = React7.useCallback(async (p) => {
      const cached = readDirCache(p);
      const seq = ++seqRef.current;
      setErr("");
      setCur(p);
      if (cached) {
        setDirs(cached.dirs);
        setFiles(cached.files);
        setCacheTs(cached.ts);
        setFromCache(true);
        setLoading(false);
      } else {
        setDirs([]);
        setFiles([]);
        setCacheTs(0);
        setFromCache(false);
        setLoading(true);
      }
      setRefreshing(true);
      try {
        const res = await rpc("ugreen:listDir", { path: p });
        if (seq !== seqRef.current) return;
        const nextDirs = res && Array.isArray(res.dirs) ? res.dirs : [];
        const nextFiles = res && Array.isArray(res.files) ? res.files : [];
        const ts = writeDirCache(p, nextDirs, nextFiles);
        setDirs(nextDirs);
        setFiles(nextFiles);
        setFromCache(false);
        setCacheTs(ts || Date.now());
      } catch (e) {
        if (seq !== seqRef.current) return;
        if (cached) setErr(`后台核对失败，当前显示的是本地缓存：${errText(e)}`);
        else {
          setErr(errText(e));
          setDirs([]);
          setFiles([]);
        }
      } finally {
        if (seq === seqRef.current) {
          setRefreshing(false);
          setLoading(false);
        }
      }
    }, []);
    React7.useEffect(() => {
      load(cur);
    }, []);
    React7.useEffect(() => () => {
      if (clickTimer.current) clearTimeout(clickTimer.current);
    }, []);
    React7.useEffect(() => {
      let alive = true;
      rpc("filetags:get").then((s) => {
        if (!alive) return;
        setFt(s);
        if (s && s.configured && s.config && s.config.enabled && s.sync && s.sync.state !== "corrupt") {
          rpc("filetags:sync").then((s2) => {
            if (alive && s2) setFt(s2);
          }, () => {
          });
        }
      }, () => {
      });
      const off = subscribeEvents((channel, args) => {
        if (channel === "filetags:state" && args) setFt(args);
      });
      return () => {
        alive = false;
        if (typeof off === "function") off();
      };
    }, []);
    const mutateFt = React7.useCallback(async (op) => {
      const s = await rpc("filetags:mutate", { op });
      if (s) setFt(s);
      return s;
    }, []);
    const retryFt = React7.useCallback(async () => {
      try {
        const s = await rpc("filetags:retry");
        if (s) setFt(s);
      } catch (e) {
        if (notify) notify(errText(e), "error");
      }
    }, [notify]);
    React7.useEffect(() => {
      if (!menu) return void 0;
      const onDown = (e) => {
        if (toolsRef.current && !toolsRef.current.contains(e.target)) setMenu("");
      };
      const onKey = (e) => {
        if (e.key === "Escape") setMenu("");
      };
      document.addEventListener("mousedown", onDown);
      document.addEventListener("keydown", onKey);
      return () => {
        document.removeEventListener("mousedown", onDown);
        document.removeEventListener("keydown", onKey);
      };
    }, [menu]);
    const changeSort = (patch) => {
      const next = { ...sortCfg, ...patch };
      setSortCfg(next);
      writeCloudSort(next);
    };
    const changeDisplay = (patch) => {
      const next = { ...display, ...patch };
      setDisplay(next);
      writeCloudDisplay(next);
    };
    const changeAdv = (patch) => {
      const next = { ...adv, ...patch };
      setAdv(next);
      writeCloudAdvFilter(next);
    };
    const clearAdv = () => {
      const next = { tags: [], tagMode: "any", untagged: false, rating: "all", date: "all" };
      setAdv(next);
      writeCloudAdvFilter(next);
    };
    const counts = React7.useMemo(() => {
      const c = { video: 0, audio: 0, image: 0, other: 0 };
      for (const f of files) c[kindOf(f.name)] += 1;
      return c;
    }, [files]);
    const store = ft && ft.store || null;
    const sharedTags = React7.useMemo(() => (store && store.tags || []).filter((t) => t && !t.deletedAt), [store]);
    const sharedAssign = React7.useMemo(() => (store && store.assignments || []).filter((a) => a && !a.deletedAt), [store]);
    const sharedRatings = React7.useMemo(() => (store && store.ratings || []).filter((r) => r && !r.deletedAt), [store]);
    const tagById = React7.useMemo(() => {
      const m = {};
      for (const t of sharedTags) m[t.id] = t;
      return m;
    }, [sharedTags]);
    const tagsOf = (kind, path) => {
      const ids = [];
      for (const a of sharedAssign) {
        if (a.target && a.target.kind === kind && a.target.path === path && tagById[a.tagId] && !ids.includes(a.tagId)) ids.push(a.tagId);
      }
      for (const id of inheritedTagIds(sharedAssign, path)) {
        if (tagById[id] && !ids.includes(id)) ids.push(id);
      }
      return ids.map((id) => tagById[id]);
    };
    const hasAdvFilter = adv.tags.length > 0 || adv.untagged || adv.rating !== "all" || adv.date !== "all";
    const activeFilterCount = (adv.tags.length ? 1 : 0) + (adv.untagged ? 1 : 0) + (adv.rating !== "all" ? 1 : 0) + (adv.date !== "all" ? 1 : 0);
    const ratingActive = adv.rating !== "all";
    const dateCutoff = (() => {
      if (adv.date === "today") {
        const d = /* @__PURE__ */ new Date();
        d.setHours(0, 0, 0, 0);
        return d.getTime();
      }
      const days = adv.date === "7d" ? 7 : adv.date === "30d" ? 30 : adv.date === "90d" ? 90 : 0;
      return days ? Date.now() - days * 864e5 : 0;
    })();
    const timeOk = (ts) => {
      if (adv.date === "all") return true;
      const n = Number(ts) || 0;
      if (n <= 0) return false;
      return (n < 1e12 ? n * 1e3 : n) >= dateCutoff;
    };
    const tagsOk = (tags) => {
      if (adv.untagged) return tags.length === 0;
      if (!adv.tags.length) return true;
      const ids = tags.map((t) => t.id);
      return adv.tagMode === "all" ? adv.tags.every((id) => ids.includes(id)) : adv.tags.some((id) => ids.includes(id));
    };
    const ratingOk = (rs) => {
      if (adv.rating === "all") return true;
      if (adv.rating === "none") return rs.count === 0;
      return rs.count > 0 && rs.avg >= Number(adv.rating);
    };
    const nameCmp = (a, b) => String(a.name || "").localeCompare(String(b.name || ""), "zh", { numeric: true, sensitivity: "base" });
    const dirMul = sortCfg.dir === "desc" ? -1 : 1;
    const sortFiles = (a, b) => {
      let r = 0;
      if (sortCfg.key === "name") r = nameCmp(a, b);
      else if (sortCfg.key === "size") r = (Number(a.size) || 0) - (Number(b.size) || 0);
      else if (sortCfg.key === "mtime") r = (Number(a.mtime) || 0) - (Number(b.mtime) || 0);
      else if (sortCfg.key === "ctime") r = (Number(a.ctime) || 0) - (Number(b.ctime) || 0);
      else if (sortCfg.key === "rating") {
        const ha = a._rating.count > 0;
        const hb = b._rating.count > 0;
        if (ha !== hb) return ha ? -1 : 1;
        if (!ha) return nameCmp(a, b);
        r = a._rating.avg - b._rating.avg;
        if (r === 0) r = nameCmp(a, b);
        return r * dirMul;
      }
      if (r === 0) r = nameCmp(a, b);
      return r * dirMul;
    };
    const q = kw.trim().toLowerCase();
    const decoratedDirs = dirs.map((d) => {
      const path = d.path || joinSeg(cur, d.name);
      return { ...d, path, kind: "directory", _tags: tagsOf("directory", path) };
    });
    const shownDirs = decoratedDirs.filter((d) => (!q || String(d.name || "").toLowerCase().includes(q)) && tagsOk(d._tags) && timeOk(d.mtime) && !ratingActive).sort((a, b) => nameCmp(a, b));
    const decoratedFiles = files.map((f) => {
      const path = f.path || joinSeg(cur, f.name);
      return { ...f, path, kind: kindOf(f.name), _tags: tagsOf("file", path), _rating: ratingSummary(sharedRatings, { kind: "file", path }) };
    });
    const shownFiles = decoratedFiles.filter((f) => (filter === "all" || f.kind === filter) && (!q || String(f.name || "").toLowerCase().includes(q)) && tagsOk(f._tags) && ratingOk(f._rating) && timeOk(f.mtime)).sort(sortFiles);
    const crumbs = crumbsOf(cur);
    const openDir = (p) => {
      if (!p) return;
      if (clickTimer.current) {
        clearTimeout(clickTimer.current);
        clickTimer.current = null;
      }
      setKw("");
      setViewing(null);
      setSelected(null);
      setSideOpen(false);
      writeLastDir(p);
      load(p);
    };
    const openItem = (item) => {
      if (!item) return;
      if (item.kind === "directory") openDir(item.path);
      else setViewing({ file: item, kind: kindOf(item.name) });
    };
    const clearClickTimer = () => {
      if (clickTimer.current) {
        clearTimeout(clickTimer.current);
        clickTimer.current = null;
      }
    };
    const pick = (item) => {
      if (!item) return;
      clearClickTimer();
      setSelected(item);
      if (sideOpen) return;
      clickTimer.current = setTimeout(() => {
        clickTimer.current = null;
        setSideOpen(true);
      }, 220);
    };
    const openNow = (item) => {
      if (!item) return;
      clearClickTimer();
      openItem(item);
    };
    const changeFilter = (v) => {
      setFilter(v);
      writeCloudFilter(v);
    };
    const statusText = refreshing ? "后台核对中…" : fromCache ? `本地缓存 · ${cacheTs ? fmtTime(cacheTs) : "尚未核对"}` : cacheTs ? `已同步 · ${fmtTime(cacheTs)}` : "";
    return h7(
      React7.Fragment,
      null,
      h7(
        "div",
        { className: "dc-cf-layout" },
        h7(
          "div",
          { className: "dc-cf-main" },
          h7(
            "div",
            { className: "dc-row", style: { gap: 8, flexWrap: "wrap" } },
            h7("div", { className: "dc-h2" }, "云文件"),
            h7("span", { className: "dc-hint" }, `${dirs.length} 个文件夹 · ${files.length} 个文件`),
            statusText ? h7("span", { className: "dc-hint", title: "目录结构会缓存在本机浏览器，后台核对最新内容" }, statusText) : null,
            h7("span", { className: "dc-grow" }),
            h7(Btn, { size: "sm", onClick: () => load(cur), disabled: refreshing }, refreshing ? "核对中…" : "刷新")
          ),
          h7(
            "div",
            { className: "dc-card" },
            h7(
              "div",
              { className: "dc-row", style: { gap: 8, flexWrap: "wrap" } },
              h7(Btn, { size: "sm", onClick: () => openDir(parentOf(cur)), disabled: loading || cur === "/volume1" }, "← 上一级"),
              h7("div", { className: "dc-cf-crumbs" }, crumbs.map((c, i) => h7(
                React7.Fragment,
                { key: c.path },
                i ? h7("span", { className: "dc-hint" }, "/") : null,
                h7("button", {
                  type: "button",
                  className: "dc-cf-crumb",
                  title: c.path,
                  disabled: loading,
                  onClick: () => {
                    if (c.path !== cur) openDir(c.path);
                  }
                }, c.name)
              ))),
              h7("span", { className: "dc-grow" }),
              h7("input", {
                className: "dc-input dc-cf-search",
                placeholder: "在当前目录搜索…",
                value: kw,
                onChange: (e) => setKw(e.target.value),
                "aria-label": "在当前目录搜索"
              })
            ),
            h7(
              "div",
              { className: "dc-row", style: { gap: 8, marginTop: 10, flexWrap: "wrap" } },
              h7(SegTabs, {
                value: filter,
                onChange: changeFilter,
                size: "sm",
                options: [
                  { value: "all", label: "全部", count: files.length },
                  { value: "video", label: "视频", count: counts.video },
                  { value: "audio", label: "音频", count: counts.audio },
                  { value: "image", label: "图片", count: counts.image },
                  { value: "other", label: "其他", count: counts.other }
                ]
              }),
              h7("span", { className: "dc-grow" }),
              h7(
                "div",
                { className: "dc-cf-tools", ref: toolsRef },
                h7("button", {
                  type: "button",
                  className: "dc-cf-tool" + (menu === "filter" ? " is-open" : ""),
                  "aria-expanded": menu === "filter",
                  onClick: () => setMenu(menu === "filter" ? "" : "filter")
                }, "筛选", activeFilterCount ? h7("span", { className: "dc-cf-tool-badge" }, activeFilterCount) : null),
                h7("button", {
                  type: "button",
                  className: "dc-cf-tool" + (menu === "sort" ? " is-open" : ""),
                  "aria-expanded": menu === "sort",
                  onClick: () => setMenu(menu === "sort" ? "" : "sort")
                }, "排序"),
                h7("button", {
                  type: "button",
                  className: "dc-cf-tool" + (menu === "display" ? " is-open" : ""),
                  "aria-expanded": menu === "display",
                  onClick: () => setMenu(menu === "display" ? "" : "display")
                }, "显示设置"),
                menu === "filter" ? h7("div", { className: "dc-cf-pop" }, h7(FilterPanel, { adv, tags: sharedTags, onChange: changeAdv, onClear: clearAdv })) : null,
                menu === "sort" ? h7("div", { className: "dc-cf-pop dc-cf-pop-sort" }, h7(SortPanel, { sortCfg, onChange: changeSort })) : null,
                menu === "display" ? h7("div", { className: "dc-cf-pop dc-cf-pop-display" }, h7(DisplayPanel, { display, onChange: changeDisplay })) : null
              )
            ),
            err ? h7("div", { style: { marginTop: 10 } }, h7(Notice, { tone: "error" }, err)) : null,
            loading ? h7("div", { className: "dc-empty" }, h7(Spinner, { label: "正在读取绿联云目录…" })) : shownDirs.length || shownFiles.length ? h7(
              "div",
              { className: "dc-cf-grid" },
              shownDirs.map((d) => {
                const dp = d.path;
                const sel = !!selected && selected.kind === "directory" && selected.path === dp;
                const dtags = display.tags ? d._tags : [];
                return h7(
                  "button",
                  {
                    key: "d:" + dp,
                    type: "button",
                    className: "dc-cf-tile" + (sel ? " is-selected" : ""),
                    title: dp,
                    onClick: () => pick({ ...d, path: dp, kind: "directory" }),
                    onDoubleClick: () => openNow({ ...d, path: dp, kind: "directory" })
                  },
                  h7("div", { className: "dc-cf-thumb-wrap" }, h7("div", { className: "dc-cf-thumb dc-cf-thumb-icon dc-cf-folder-icon" }, "📁")),
                  h7("div", { className: "dc-cf-tile-name" }, d.name || "未命名"),
                  h7("div", { className: "dc-cf-tile-sub" }, h7("span", null, "文件夹")),
                  dtags.length ? h7(TileTags, { tags: dtags }) : null
                );
              }),
              shownFiles.map((f) => {
                const kind = f.kind;
                const fp = f.path;
                const sel = !!selected && selected.kind === "file" && selected.path === fp;
                const ftags = display.tags ? f._tags : [];
                const rs = f._rating;
                const showRating = display.rating && rs.count > 0;
                return h7(
                  "button",
                  {
                    key: "f:" + fp,
                    type: "button",
                    className: "dc-cf-tile" + (sel ? " is-selected" : ""),
                    title: fp,
                    onClick: () => pick({ ...f, path: fp, kind: "file" }),
                    onDoubleClick: () => openNow({ ...f, path: fp, kind: "file" })
                  },
                  h7("div", { className: "dc-cf-thumb-wrap" }, h7(Thumb2, { kind, path: fp, name: f.name, paused: !!viewing, cacheKey: thumbKeyOf(f) })),
                  h7("div", { className: "dc-cf-tile-name" }, f.name || "未命名"),
                  h7(
                    "div",
                    { className: "dc-cf-tile-sub" },
                    h7("span", null, KIND_LABEL[kind]),
                    display.size ? h7("span", null, fmtSize(f.size)) : null,
                    display.uploadDate && f.ctime ? h7("span", { title: "上传日期（创建时间）" }, fmtDay(f.ctime)) : null,
                    showRating ? h7("span", { className: "dc-cf-tile-rating", title: `总评分 ${fmtAvg(rs.avg)}（${rs.count} 个评分）` }, "★ ", fmtAvg(rs.avg)) : null
                  ),
                  ftags.length ? h7(TileTags, { tags: ftags }) : null
                );
              })
            ) : h7(Empty, null, q || filter !== "all" || hasAdvFilter ? "没有匹配的文件或文件夹" : "此目录下没有子文件夹或文件"),
            err && !loading ? h7("div", { className: "dc-row", style: { marginTop: 10 } }, h7(Btn, { onClick: () => load(cur) }, "重试读取")) : null
          ),
          h7(Notice, null, "浏览绿联云上的文件夹与文件：图片、视频会显示缩略图；单击文件或文件夹会在右侧展开详情（文件信息、标签、评分），双击文件即可在线查看（视频、音频、图片），双击文件夹进入。目录结构和视频缩略图会缓存在本机浏览器里，再次打开时先显示本地缓存并在后台核对最新内容。请先在「设置 → 账号」中登录绿联云。")
        ),
        selected && sideOpen ? h7(FileDetailSidebar, {
          item: selected,
          ft,
          notify,
          onMutate: mutateFt,
          onRetry: retryFt,
          onOpen: () => openNow(selected),
          onClose: () => {
            clearClickTimer();
            setSelected(null);
            setSideOpen(false);
          }
        }) : null
      ),
      viewing ? h7(PreviewDialog, { viewing, onClose: () => setViewing(null) }) : null
    );
  }

  // src/client/pages/FileTagsPage.jsx
  var React9 = __toESM(__require("react"), 1);

  // src/client/pages/Dialogs.jsx
  var React8 = __toESM(__require("react"), 1);
  var h8 = React8.createElement;
  function TaskRow({ t, onCancel, onRemove }) {
    const active = t.status === "downloading" || t.status === "queued";
    const tone = t.status === "done" ? "ok" : t.status === "failed" ? "danger" : t.status === "downloading" ? "brand" : "";
    return h8(
      "div",
      { className: "dc-item", style: { flexWrap: "nowrap", alignItems: "flex-start" } },
      h8(
        "div",
        { className: "dc-grow" },
        h8(
          "div",
          { className: "dc-row", style: { gap: 6 } },
          h8(Tag, { tone }, STATUS_TEXT[t.status] || t.status),
          h8("span", { className: "dc-item-title", style: { display: "inline" } }, t.title || t.url || "（无标题）")
        ),
        active ? h8("div", { style: { margin: "6px 0 2px" } }, h8(Progress, { percent: t.percent })) : null,
        active ? h8(
          "div",
          { className: "dc-item-sub" },
          h8("span", null, fmtPercent(t.percent)),
          t.total ? h8("span", null, `${fmtSize(t.bytes || 0)} / ${fmtSize(t.total)}`) : t.bytes ? h8("span", null, fmtSize(t.bytes)) : null,
          t.speed ? h8("span", null, fmtSpeed(t.speed)) : null,
          Number(t.eta) > 0 ? h8("span", null, `剩余 ${fmtEta(t.eta)}`) : null,
          t.filename ? h8("span", { title: t.filename }, t.filename) : null
        ) : h8(
          "div",
          { className: "dc-item-sub" },
          h8("span", null, fmtTime(t.updated || t.created)),
          t.warning ? h8("span", { style: { color: "#c2710c" } }, `⚠ ${t.warning}`) : null,
          t.error ? h8("span", { style: { color: "#e5484d" }, title: t.error }, `✕ ${t.error}`) : null
        )
      ),
      active ? h8(Btn, { size: "sm", variant: "danger", onClick: () => onCancel(t.id) }, "取消") : h8(Btn, { size: "sm", variant: "ghost", onClick: () => onRemove(t.id) }, "移除")
    );
  }
  function UploadsPanel({ uploads, uploadProg, notify, onChanged }) {
    const [busyId, setBusyId] = React8.useState("");
    const [clearingLocal, setClearingLocal] = React8.useState("");
    const [clearingAll, setClearingAll] = React8.useState(false);
    const list = Array.isArray(uploads) ? uploads : [];
    const prog = uploadProg && typeof uploadProg === "object" && uploadProg.phase ? uploadProg : null;
    const progPercent = prog && Number(prog.total) > 0 ? Math.max(0, Math.min(100, (Number(prog.done) || 0) / Number(prog.total) * 100)) : 0;
    const sync = async (t) => {
      setBusyId(t.id);
      try {
        const res = await rpc("subs:sync", { key: t.subKey });
        notify(res && res.message ? res.message : "云同步完成");
        onChanged && onChanged();
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setBusyId("");
      }
    };
    const clearLocal = async (t) => {
      setClearingLocal(t.id);
      try {
        const res = await rpc("uploads:clearLocal", { id: t.id });
        if (res && res.error) notify(`删除本地已上传文件：删除 ${res.deleted || 0} 个，保留 ${res.kept || 0} 个，失败 ${res.failed || 0} 个：${res.error}`, "error");
        else notify(`已删除本地已上传文件 ${res && res.deleted || 0} 个（保留 ${res && res.kept || 0} 个未上传/大小不一致的文件）`);
        onChanged && onChanged();
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setClearingLocal("");
      }
    };
    const clearHistory = async () => {
      setClearingAll(true);
      try {
        await rpc("uploads:clearHistory");
        notify("已清除上传记录（云端文件与云同步设置保留）");
        onChanged && onChanged();
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setClearingAll(false);
      }
    };
    return h8(
      React8.Fragment,
      null,
      prog ? h8(
        "div",
        { className: "dc-card dc-col", style: { gap: 6, marginBottom: 10 } },
        h8(
          "div",
          { className: "dc-row", style: { gap: 6 } },
          h8(Tag, { tone: prog.phase === "error" ? "danger" : prog.phase === "done" ? "ok" : "brand" }, prog.phase === "error" ? "上传失败" : prog.phase === "done" ? "已上传" : "上传中"),
          h8("span", { className: "dc-item-title", style: { display: "inline" } }, prog.file || ""),
          h8("span", { className: "dc-grow" }),
          h8("span", { className: "dc-hint" }, prog.count ? `${Number(prog.index) || 1} / ${Number(prog.count)}` : "")
        ),
        h8(Progress, { percent: progPercent }),
        h8(
          "div",
          { className: "dc-item-sub" },
          h8("span", null, fmtPercent(progPercent)),
          h8("span", null, `${fmtSize(prog.done || 0)} / ${fmtSize(prog.total || 0)}`),
          prog.taskName ? h8("span", null, prog.taskName) : null,
          prog.dest ? h8("span", { title: prog.dest }, prog.dest) : null,
          prog.error ? h8("span", { style: { color: "#e5484d" } }, prog.error) : null
        )
      ) : null,
      h8(
        "div",
        { className: "dc-row", style: { marginBottom: 8 } },
        h8("span", { className: "dc-hint" }, "每个订阅的云同步配置显示在下方；可在「订阅设置」中开启或修改。"),
        h8("span", { className: "dc-grow" }),
        h8(Btn, { size: "sm", onClick: clearHistory, disabled: clearingAll || !list.some((t) => t.last) }, clearingAll ? h8(Spinner, null) : "清除上传记录")
      ),
      list.length ? h8(
        "div",
        { className: "dc-col", style: { gap: 8 } },
        list.map((t) => h8(
          "div",
          { key: t.id, className: "dc-card dc-col", style: { gap: 6 } },
          h8(
            "div",
            { className: "dc-row", style: { gap: 6, flexWrap: "wrap" } },
            h8(Tag, { tone: t.mode === "auto" ? "ok" : "brand" }, t.mode === "auto" ? "自动上传" : "手动同步"),
            h8("span", { className: "dc-item-title", style: { display: "inline" } }, t.subName || t.subKey),
            t.deleteLocal ? h8(Tag, null, "上传后删本地") : null,
            h8("span", { className: "dc-grow" }),
            h8(Btn, { size: "sm", variant: "primary", disabled: !!busyId, onClick: () => sync(t) }, busyId === t.id ? h8(Spinner, { label: "上传中" }) : "立即同步"),
            h8(Btn, { size: "sm", disabled: !!clearingLocal, onClick: () => clearLocal(t), title: "只删除云端存在同名同大小的本地文件" }, clearingLocal === t.id ? h8(Spinner, null) : "删除本地已上传文件")
          ),
          h8("div", { className: "dc-hint", style: { wordBreak: "break-all" } }, `上传位置：${t.dest}`),
          t.last ? h8(
            "div",
            { className: "dc-item-sub" },
            h8("span", null, `上次同步 ${fmtTime(t.last.at || t.lastRunAt)}`),
            h8("span", null, `上传 ${t.last.uploaded || 0} 个 · 跳过 ${t.last.skipped || 0} 个 · 失败 ${t.last.failed || 0} 个`),
            t.last.bytes ? h8("span", null, fmtSize(t.last.bytes)) : null,
            t.last.error ? h8("span", { style: { color: "#e5484d" }, title: t.last.error }, t.last.error) : null
          ) : h8("div", { className: "dc-hint" }, "尚未同步过")
        ))
      ) : h8("div", { className: "dc-empty" }, "暂无上传任务。可在「订阅设置」中开启云同步（绿联云）并选择上传位置。")
    );
  }
  function TasksDialog({ tasks, uploads, uploadProg, notify, onClose, onUploadsChanged }) {
    const [tab, setTab] = React8.useState("download");
    const [filter, setFilter] = React8.useState("all");
    const [busy, setBusy] = React8.useState(false);
    const uploadsList = Array.isArray(uploads) ? uploads : [];
    const running = tasks.filter((t) => t.status === "downloading" || t.status === "queued");
    const history = tasks.filter((t) => !(t.status === "downloading" || t.status === "queued"));
    const shownRunning = filter === "done" ? [] : running;
    const shownHistory = filter === "downloading" ? [] : history;
    const cancel = async (id) => {
      try {
        await rpc("video:cancel", { id });
        notify("已请求取消下载");
      } catch (e) {
        notify(errText(e), "error");
      }
    };
    const removeTask = async (id) => {
      try {
        await rpc("tasks:remove", { id });
      } catch (e) {
        notify(errText(e), "error");
      }
    };
    const clearHistory = async () => {
      setBusy(true);
      try {
        await rpc("tasks:clear");
        notify("已清除历史记录（进行中的任务保留）");
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setBusy(false);
      }
    };
    return h8(
      Modal,
      {
        title: "任务列表",
        onClose,
        width: 780,
        footer: h8(Btn, { onClick: onClose }, "关闭")
      },
      h8(
        "div",
        { className: "dc-row", style: { marginBottom: 10 } },
        h8(SegTabs, {
          value: tab,
          onChange: setTab,
          options: [{ value: "download", label: "下载", count: tasks.length }, { value: "upload", label: "上传", count: uploadsList.length }]
        })
      ),
      tab === "upload" ? h8(UploadsPanel, { uploads: uploadsList, uploadProg, notify, onChanged: onUploadsChanged }) : h8(
        React8.Fragment,
        null,
        h8(
          "div",
          { className: "dc-row", style: { marginBottom: 8 } },
          h8(SegTabs, {
            value: filter,
            onChange: setFilter,
            size: "sm",
            options: [{ value: "all", label: "全部" }, { value: "downloading", label: "下载中" }, { value: "done", label: "已结束" }]
          }),
          h8("span", { className: "dc-grow" }),
          h8(Btn, { size: "sm", onClick: clearHistory, disabled: busy || !history.length }, busy ? h8(Spinner, null) : "清除记录")
        ),
        shownRunning.length ? h8("div", { className: "dc-col", style: { gap: 0 } }, shownRunning.map((t) => h8(TaskRow, { key: t.id, t, onCancel: cancel, onRemove: removeTask }))) : null,
        shownHistory.length ? h8("div", { className: "dc-col", style: { gap: 0 } }, shownHistory.slice(0, 200).map((t) => h8(TaskRow, { key: t.id, t, onCancel: cancel, onRemove: removeTask }))) : !shownRunning.length ? h8("div", { className: "dc-empty" }, filter === "all" ? "暂无下载任务" : "没有符合条件的任务") : null,
        filter === "all" && running.length && !history.length ? h8("div", { className: "dc-hint", style: { marginTop: 6 } }, "历史记录会在任务结束后出现在这里。") : null,
        history.length > 200 ? h8("div", { className: "dc-hint", style: { marginTop: 6 } }, "仅显示最近 200 条历史任务。") : null
      )
    );
  }
  function CloudDirPicker({ initialPath, onPick, onClose, notify }) {
    const [cur, setCur] = React8.useState(initialPath || "/volume1");
    const [dirs, setDirs] = React8.useState([]);
    const [files, setFiles] = React8.useState([]);
    const [loading, setLoading] = React8.useState(false);
    const [err, setErr] = React8.useState("");
    const [newName, setNewName] = React8.useState("");
    const [making, setMaking] = React8.useState(false);
    const load = React8.useCallback(async (p) => {
      setLoading(true);
      setErr("");
      try {
        const res = await rpc("ugreen:listDir", { path: p });
        setCur(res && res.path ? res.path : p);
        setDirs(res && res.dirs || []);
        setFiles(res && res.files || []);
      } catch (e) {
        setErr(errText(e));
        setDirs([]);
        setFiles([]);
      } finally {
        setLoading(false);
      }
    }, []);
    React8.useEffect(() => {
      load(initialPath || "/volume1");
    }, [initialPath, load]);
    const join = (base, name) => base === "/" ? "/" + name : `${base}/${name}`;
    const parentOf2 = (p) => {
      const parts = String(p || "").split("/").filter(Boolean);
      if (parts.length <= 1) return "/volume1";
      return "/" + parts.slice(0, -1).join("/");
    };
    const mkdir = async () => {
      const nm = String(newName || "").trim();
      if (!nm) return notify("请输入文件夹名称", "error");
      if (/[\\/:*?"<>|]/.test(nm)) return notify('文件夹名称不能包含 \\ / : * ? " < > |', "error");
      if (cur === "/volume1") return notify("不能在共享根目录下新建：请先进入一个共享文件夹", "error");
      setMaking(true);
      try {
        const target = join(cur, nm);
        await rpc("ugreen:mkdir", { path: target });
        notify(`已创建文件夹：${nm}`);
        setNewName("");
        await load(target);
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setMaking(false);
      }
    };
    return h8(
      Modal,
      {
        title: "选择上传位置（绿联云）",
        onClose,
        width: 560,
        footer: h8(
          React8.Fragment,
          null,
          h8(Btn, { onClick: onClose }, "取消"),
          h8(Btn, { variant: "primary", onClick: () => {
            onPick(cur);
            onClose && onClose();
          }, disabled: loading }, "选择当前目录")
        )
      },
      h8(
        "div",
        { className: "dc-col", style: { gap: 10 } },
        h8(
          "div",
          { className: "dc-row", style: { gap: 6 } },
          h8("span", { className: "dc-hint", style: { flex: "1 1 auto", wordBreak: "break-all", fontWeight: 600 } }, cur),
          h8(Btn, { size: "sm", onClick: () => load(parentOf2(cur)), disabled: loading || cur === "/volume1" }, "上一级")
        ),
        h8(
          "div",
          { className: "dc-row", style: { gap: 6 } },
          h8("input", {
            className: "dc-input",
            style: { flex: "1 1 auto" },
            placeholder: "新建文件夹名称",
            value: newName,
            maxLength: 80,
            onChange: (e) => setNewName(e.target.value),
            onKeyDown: (e) => {
              if (e.key === "Enter") mkdir();
            }
          }),
          h8(Btn, { size: "sm", onClick: mkdir, disabled: making || loading || cur === "/volume1" }, making ? h8(Spinner, null) : "新建文件夹")
        ),
        h8("div", { className: "dc-hint" }, "顶部为个人 / 共享根目录；进入共享文件夹后可新建子文件夹。"),
        err ? h8(Notice, { tone: "error" }, err) : null,
        loading ? h8("div", { className: "dc-empty" }, h8(Spinner, { label: "正在读取目录…" })) : dirs.length ? h8(
          "div",
          { className: "dc-col", style: { gap: 2, maxHeight: 300, overflow: "auto" } },
          dirs.map((d) => h8("button", {
            key: d.path || d.name,
            type: "button",
            title: d.path || d.name,
            style: { textAlign: "left", cursor: "pointer", border: "none", background: "transparent", color: "inherit", padding: "8px 10px", borderRadius: 6, fontSize: 13 },
            onClick: () => load(d.path || join(cur, d.name))
          }, `📁 ${d.name}`))
        ) : h8("div", { className: "dc-empty" }, "此目录下没有子文件夹（可直接点击「选择当前目录」）"),
        h8("div", { className: "dc-hint" }, `只显示文件夹（此处另有 ${files.length} 个文件未显示）。`)
      )
    );
  }
  function SubSettingsDialog({ sub, notify, onClose, onSaved }) {
    const [name, setName] = React8.useState(sub.name || "");
    const [filter, setFilter] = React8.useState(sub.filter || "all");
    const [latestOnly, setLatestOnly] = React8.useState(!!sub.latestOnly);
    const [autoDownload, setAutoDownload] = React8.useState(!!sub.autoDownload);
    const [busy, setBusy] = React8.useState(false);
    const [fixedTags, setFixedTags] = React8.useState(Array.isArray(sub.fixedTags) ? sub.fixedTags.slice() : []);
    const [fixInput, setFixInput] = React8.useState("");
    const [cloudOn, setCloudOn] = React8.useState(!!(sub.cloud && sub.cloud.provider === "ugreen"));
    const [dest, setDest] = React8.useState(sub.cloud && sub.cloud.dest || "");
    const [autoUpload, setAutoUpload] = React8.useState(!!(sub.cloud && sub.cloud.autoUpload));
    const [deleteLocal, setDeleteLocal] = React8.useState(!!(sub.cloud && sub.cloud.deleteLocal));
    const [ug, setUg] = React8.useState(null);
    const [ugStatus, setUgStatus] = React8.useState(null);
    const [pickerOpen, setPickerOpen] = React8.useState(false);
    React8.useEffect(() => {
      let alive = true;
      rpc("ugreen:config").then((res) => {
        if (alive) {
          setUg(res && res.config);
          setUgStatus(res && res.status);
        }
      }).catch(() => {
        if (alive) setUgStatus({ ok: false, error: "无法读取绿联云配置" });
      });
      return () => {
        alive = false;
      };
    }, []);
    const addFixed = (raw) => {
      const parts = String(raw || "").split(/[,，、\n]/).map((s) => s.trim()).filter(Boolean);
      if (!parts.length) return;
      const next = fixedTags.slice();
      for (const p of parts) {
        const name2 = p.slice(0, 40);
        if (name2 && !next.some((t) => t.toLowerCase() === name2.toLowerCase()) && next.length < 20) next.push(name2);
      }
      setFixedTags(next);
      setFixInput("");
    };
    const save = async () => {
      if (!name.trim()) return notify("订阅名称不能为空", "error");
      if (cloudOn && !String(dest || "").trim()) return notify("请先在「云同步（绿联云）」中选择上传位置", "error");
      setBusy(true);
      try {
        const cloud = cloudOn ? { provider: "ugreen", dest: String(dest).trim(), autoUpload: !!autoUpload, deleteLocal: !!deleteLocal } : null;
        await rpc("subs:settings", {
          key: sub.key,
          name: name.trim(),
          filter,
          latestOnly: sub.site === "bilibili" ? latestOnly : false,
          autoDownload,
          fixedTags,
          cloud
        });
        notify("订阅设置已保存");
        onSaved && onSaved();
        onClose && onClose();
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setBusy(false);
      }
    };
    return h8(
      React8.Fragment,
      null,
      h8(
        Modal,
        {
          title: "订阅设置",
          onClose,
          width: 520,
          footer: h8(
            React8.Fragment,
            null,
            h8(Btn, { onClick: onClose }, "取消"),
            h8(Btn, { variant: "primary", onClick: save, disabled: busy }, busy ? h8(Spinner, null) : "保存")
          )
        },
        h8(
          "div",
          { className: "dc-col", style: { gap: 12 } },
          h8(
            Field,
            { label: "订阅名称", hint: "最多 60 个字符" },
            h8("input", { className: "dc-input", value: name, maxLength: 60, onChange: (e) => setName(e.target.value) })
          ),
          h8(
            Field,
            { label: "更新范围" },
            h8(
              "select",
              { className: "dc-input dc-select", value: filter, onChange: (e) => setFilter(e.target.value) },
              h8("option", { value: "all" }, "全部视频"),
              h8("option", { value: "normal" }, "仅普通视频"),
              h8("option", { value: "charging" }, "仅充电视频")
            )
          ),
          sub.site === "bilibili" ? h8(
            "div",
            { className: "dc-col", style: { gap: 4 } },
            h8(Checkbox, { checked: latestOnly, onChange: setLatestOnly, label: "仅拉取最新视频（遇到已下载 / 已忽略的视频即停止向前翻页）" }),
            h8("span", { className: "dc-hint" }, "开启后可减少请求；关闭时会翻完整个列表以发现所有待下载视频。")
          ) : h8("div", { className: "dc-hint" }, "「仅拉取最新视频」仅 B 站 UP 主订阅可用。"),
          h8(
            "div",
            { className: "dc-col", style: { gap: 4 } },
            h8(Checkbox, { checked: autoDownload, onChange: setAutoDownload, label: "发现新视频时自动下载" }),
            h8("span", { className: "dc-hint" }, "后台自动检测需在「设置 → 订阅下载」中开启；检测间隔也在那里设置。")
          ),
          h8(
            Field,
            { label: "固定标签", hint: "下载完成后自动附加到该订阅下载的文件上（可选，最多 20 个）" },
            h8(
              "div",
              { className: "dc-col", style: { gap: 6 } },
              fixedTags.length ? h8(
                "div",
                { className: "dc-row", style: { gap: 4, flexWrap: "wrap" } },
                fixedTags.map((t, i) => h8(
                  "span",
                  { key: `${t}-${i}`, className: "dc-tag", title: t },
                  t,
                  h8("button", { type: "button", className: "dc-link", title: "移除该固定标签", onClick: () => setFixedTags(fixedTags.filter((_, j) => j !== i)) }, "×")
                ))
              ) : null,
              h8(
                "div",
                { className: "dc-row", style: { gap: 6 } },
                h8("input", {
                  className: "dc-input",
                  style: { flex: "1 1 auto" },
                  value: fixInput,
                  maxLength: 200,
                  placeholder: "输入标签名，回车或逗号分隔添加",
                  onChange: (e) => setFixInput(e.target.value),
                  onKeyDown: (e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addFixed(fixInput);
                    }
                  }
                }),
                h8(Btn, { size: "sm", onClick: () => addFixed(fixInput), disabled: !fixInput.trim() }, "添加")
              )
            )
          ),
          h8(
            Field,
            { label: "云同步（绿联云）" },
            h8(
              "div",
              { className: "dc-col", style: { gap: 6 } },
              h8(Checkbox, { checked: cloudOn, onChange: setCloudOn, label: "开启云同步：把该订阅已下载的媒体上传到绿联云" }),
              cloudOn ? h8(
                React8.Fragment,
                null,
                h8(
                  "div",
                  { className: "dc-hint" },
                  ug && ug.hasPassword ? `绿联云账号：${ug.username || "（未填）"}（${ugStatus && ugStatus.ok ? "已登录" : "未登录：" + (ugStatus && ugStatus.error || "请先在设置中登录")}）` : "尚未配置绿联云账号：请先到「设置 → 账号管理 → 绿联云」填写账号并登录。"
                ),
                h8(
                  "div",
                  { className: "dc-row", style: { gap: 6 } },
                  h8("input", { className: "dc-input", style: { flex: "1 1 auto" }, value: dest, placeholder: "上传位置（请在右侧选择）", readOnly: true, title: dest }),
                  h8(Btn, { size: "sm", onClick: () => setPickerOpen(true) }, "浏览目录…")
                ),
                h8(Checkbox, { checked: autoUpload, onChange: setAutoUpload, label: "下载完成后自动上传新完成的视频" }),
                h8(Checkbox, { checked: deleteLocal, onChange: setDeleteLocal, label: "上传成功后删除本地文件" }),
                h8("span", { className: "dc-hint" }, "同名同大小视为已上传，自动跳过；展开订阅卡片后可用「立即同步」。")
              ) : h8("span", { className: "dc-hint" }, "关闭后保存会删除该订阅的云同步设置；已上传到云端和本地的文件不受影响。")
            )
          ),
          sub.ignored && sub.ignored.length ? h8("div", { className: "dc-hint" }, `该订阅有 ${sub.ignored.length} 个已忽略的视频，可在订阅详情中恢复。`) : null
        )
      ),
      pickerOpen ? h8(CloudDirPicker, {
        initialPath: dest || "/volume1",
        notify,
        onClose: () => setPickerOpen(false),
        onPick: (p) => {
          setDest(p);
          setCloudOn(true);
        }
      }) : null
    );
  }

  // src/client/pages/FileTagsPage.jsx
  var h9 = React9.createElement;
  var DEFAULT_COLOR = "#4f8cff";
  var PALETTE = ["#4f8cff", "#22c55e", "#f59e0b", "#ef4444", "#a855f7", "#06b6d4", "#ec4899", "#64748b"];
  var SYNC_TEXT = { disabled: "未启用", syncing: "同步中…", synced: "已同步", error: "出错了", corrupt: "文件损坏", idle: "尚未同步" };
  function Dot({ color, size = 10 }) {
    return h9("span", { style: { display: "inline-block", width: size, height: size, borderRadius: "50%", background: color || DEFAULT_COLOR, flex: "0 0 auto" } });
  }
  function FileTagsPage({ notify }) {
    const [st, setSt] = React9.useState(null);
    const [form, setForm] = React9.useState({ enabled: false, dir: "", fileName: "shared-tags.json", syncIntervalSec: 60, deviceName: "" });
    const [loading, setLoading] = React9.useState(true);
    const [saving, setSaving] = React9.useState(false);
    const [syncing, setSyncing] = React9.useState(false);
    const [busy, setBusy] = React9.useState("");
    const [dirOpen, setDirOpen] = React9.useState(false);
    const [newName, setNewName] = React9.useState("");
    const [newColor, setNewColor] = React9.useState(DEFAULT_COLOR);
    const [editingId, setEditingId] = React9.useState(null);
    const [editName, setEditName] = React9.useState("");
    const [delTag, setDelTag] = React9.useState(null);
    const [selectedIds, setSelectedIds] = React9.useState([]);
    const [batchOpen, setBatchOpen] = React9.useState(false);
    const [batchTarget, setBatchTarget] = React9.useState("");
    const [batchGroup, setBatchGroup] = React9.useState("");
    const [batchNewGroup, setBatchNewGroup] = React9.useState("");
    const [newGroupName, setNewGroupName] = React9.useState("");
    const [editingGroupId, setEditingGroupId] = React9.useState(null);
    const [editGroupName, setEditGroupName] = React9.useState("");
    const [delGroup, setDelGroup] = React9.useState(null);
    const [err, setErr] = React9.useState("");
    const [confirmReset, setConfirmReset] = React9.useState(false);
    const syncForm = React9.useCallback((s) => {
      if (!s || !s.config) return;
      setForm({ enabled: !!s.config.enabled, dir: s.config.dir || "", fileName: s.config.fileName || "shared-tags.json", syncIntervalSec: s.config.syncIntervalSec || 60, deviceName: s.config.deviceName || "" });
    }, []);
    const load = React9.useCallback(async () => {
      setLoading(true);
      setErr("");
      try {
        const s = await rpc("filetags:get");
        setSt(s);
        syncForm(s);
      } catch (e) {
        setErr(errText(e));
      } finally {
        setLoading(false);
      }
    }, [syncForm]);
    React9.useEffect(() => {
      load();
      const off = subscribeEvents((channel, args) => {
        if (channel === "filetags:state" && args) setSt(args);
      });
      return off;
    }, [load]);
    const config = st && st.config || {};
    const store = st && st.store || { tags: [], assignments: [], ratings: [], tagGroups: [], revision: 0, deviceNames: {} };
    const liveTags = (store.tags || []).filter((t) => !t.deletedAt);
    const liveAssign = (store.assignments || []).filter((a) => !a.deletedAt);
    const liveGroups = (store.tagGroups || []).filter((g) => !g.deletedAt);
    const tagName = (id) => {
      const t = liveTags.find((x) => x.id === id);
      return t ? t.name : "已删除标签";
    };
    const tagColor = (id) => {
      const t = liveTags.find((x) => x.id === id);
      return t ? t.color : "#94a3b8";
    };
    const groupName = (id) => {
      const g = liveGroups.find((x) => x.id === id);
      return g ? g.name : "";
    };
    const syncState = st && st.sync && st.sync.state || "idle";
    const corrupt = !!(st && st.corrupt);
    const pickedIds = selectedIds.filter((id) => liveTags.some((t) => t.id === id));
    const pickedTags = liveTags.filter((t) => pickedIds.includes(t.id));
    const allSelected = liveTags.length > 0 && pickedIds.length === liveTags.length;
    const run = async (key, fn, okMsg) => {
      setBusy(key);
      try {
        const res = await fn();
        if (res && typeof res === "object" && ("sync" in res || "config" in res)) {
          setSt(res);
          syncForm(res);
        }
        if (okMsg) notify(okMsg);
        return res;
      } catch (e) {
        notify(errText(e), "error");
        return null;
      } finally {
        setBusy("");
      }
    };
    const saveConfig = async () => {
      setSaving(true);
      try {
        const res = await rpc("filetags:saveConfig", {
          enabled: !!form.enabled,
          dir: String(form.dir || "").trim(),
          syncIntervalSec: Number(form.syncIntervalSec) || 60,
          deviceName: String(form.deviceName || "").trim()
        });
        setSt(res);
        syncForm(res);
        notify("共享标签配置已保存");
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setSaving(false);
      }
    };
    const syncNow = async () => {
      setSyncing(true);
      try {
        const res = await rpc("filetags:sync");
        setSt(res);
        const state = res && res.sync && res.sync.state;
        if (state === "error") notify(res.sync && res.sync.error || "同步失败", "error");
        else if (state === "corrupt") notify("共享标签文件损坏，已停止同步且未覆盖远端文件", "error");
        else notify("共享标签已同步");
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setSyncing(false);
      }
    };
    const mutate = (op, okMsg) => run("mutate", () => rpc("filetags:mutate", { op }), okMsg);
    const doReset = async () => {
      setConfirmReset(false);
      setBusy("reset");
      try {
        const res = await rpc("filetags:reset");
        if (res && res.state) setSt(res.state);
        if (res && res.alreadyValid) notify("远端共享标签文件正常，已重新同步");
        else if (res && res.backupPath) notify(`远端已重置为空标签库，原损坏内容已备份到：${res.backupPath}`);
        else notify("远端已重置为空标签库");
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setBusy("");
      }
    };
    const createTag = async () => {
      const name = newName.trim();
      if (!name) return notify("请输入标签名称", "error");
      const r = await mutate({ type: "createTag", name, color: newColor });
      if (r) {
        setNewName("");
        notify(`已创建标签「${name}」`);
      }
    };
    const renameTag = async (t) => {
      const name = editName.trim();
      if (!name) return notify("请输入标签名称", "error");
      const r = await mutate({ type: "updateTag", id: t.id, name });
      if (r) {
        setEditingId(null);
        notify(`标签已改名为「${name}」`);
      }
    };
    const recolorTag = async (t, color) => {
      if (!color || color.toLowerCase() === String(t.color || "").toLowerCase()) return;
      await mutate({ type: "updateTag", id: t.id, color });
    };
    const removeTag = async (t) => {
      const r = await mutate({ type: "deleteTag", id: t.id });
      if (r) {
        setDelTag(null);
        setSelectedIds((ids) => ids.filter((id) => id !== t.id));
        notify(`已删除标签「${t.name}」及其全部分配`);
      }
    };
    const detach = (a) => mutate({ type: "detachTag", target: a.target, tagId: a.tagId }, "已移除标签");
    const toggleSelected = (id, on) => setSelectedIds((ids) => on ? ids.includes(id) ? ids : ids.concat(id) : ids.filter((x) => x !== id));
    const toggleAll = (on) => setSelectedIds(on ? liveTags.map((t) => t.id) : []);
    const openBatch = () => {
      if (!pickedIds.length) return notify("先勾选要批量编辑的标签", "error");
      setBatchTarget("");
      setBatchGroup("");
      setBatchNewGroup("");
      setBatchOpen(true);
      setEditingId(null);
      setDelTag(null);
    };
    const closeBatch = () => {
      setBatchOpen(false);
      setBatchTarget("");
      setBatchGroup("");
      setBatchNewGroup("");
    };
    const doBatchMerge = async () => {
      if (pickedIds.length < 2) return notify("至少勾选两个标签才能合并", "error");
      if (!batchTarget) return notify("请选择合并后保留的标签", "error");
      const keep = liveTags.find((t) => t.id === batchTarget);
      const sources = pickedIds.filter((id) => id !== batchTarget);
      const r = await mutate({ type: "mergeTags", targetId: batchTarget, sourceIds: sources });
      if (r) {
        const keepId = batchTarget;
        closeBatch();
        setSelectedIds([keepId]);
        notify(`已把 ${sources.length} 个标签合并到「${keep ? keep.name : "目标标签"}」`);
      }
    };
    const doBatchGroup = async () => {
      if (!pickedTags.length) return notify("先勾选要加入群组的标签", "error");
      const gid = String(batchGroup || "");
      const g = gid ? liveGroups.find((x) => x.id === gid) : null;
      if (gid && !g) return notify("目标群组已不存在，请重新选择", "error");
      const r = await mutate({ type: "setTagGroup", tagIds: pickedIds, groupId: gid || null });
      if (r) {
        closeBatch();
        notify(g ? `已把 ${pickedIds.length} 个标签加入群组「${g.name}」` : `已把 ${pickedIds.length} 个标签移出群组`);
      }
    };
    const addGroup = async () => {
      const n = newGroupName.trim();
      if (!n) return notify("请输入群组名称", "error");
      const r = await mutate({ type: "createTagGroup", name: n });
      if (r) {
        setNewGroupName("");
        notify(`已创建标签群组「${n}」`);
      }
    };
    const addGroupForBatch = async () => {
      const n = batchNewGroup.trim();
      if (!n) return notify("请输入群组名称", "error");
      const r = await mutate({ type: "createTagGroup", name: n });
      if (r) {
        const g = (r.store && r.store.tagGroups || []).find((x) => !x.deletedAt && String(x.name || "").toLowerCase() === n.toLowerCase());
        setBatchGroup(g ? g.id : "");
        setBatchNewGroup("");
        notify(`已创建标签群组「${n}」，已选中它`);
      }
    };
    const renameGroup = async (g) => {
      const name = editGroupName.trim();
      if (!name) return notify("请输入群组名称", "error");
      const r = await mutate({ type: "updateTagGroup", id: g.id, name });
      if (r) {
        setEditingGroupId(null);
        notify(`群组已改名为「${name}」`);
      }
    };
    const setGroupColor = async (g, color) => {
      const r = await mutate({ type: "updateTagGroup", id: g.id, color });
      if (r) notify(`已更新群组「${g.name}」的颜色`);
    };
    const removeGroup = async (g) => {
      const r = await mutate({ type: "deleteTagGroup", id: g.id });
      if (r) {
        setDelGroup(null);
        notify(`已删除群组「${g.name}」，其中的标签已变为未分组`);
      }
    };
    if (loading) return h9("div", { className: "dc-page" }, h9("div", { className: "dc-empty" }, h9(Spinner, { label: "正在读取共享文件标签…" })));
    if (err) {
      return h9(
        "div",
        { className: "dc-page" },
        h9(Notice, { tone: "error" }, `读取共享文件标签失败：${err}`),
        h9("div", { className: "dc-row" }, h9(Btn, { onClick: load }, "重试"))
      );
    }
    if (!st) return h9("div", { className: "dc-page" }, h9(Empty));
    return h9(
      "div",
      { className: "dc-page" },
      h9("div", { className: "dc-h2" }, "共享文件标签"),
      h9("div", { className: "dc-hint" }, "把文件或目录的标签保存在绿联云共享目录的一个 JSON 文件里，多台电脑打开共享标签即可看到同一份标签。冲突时自动重读并重放本机操作，不会把未确认的修改当成功。"),
      !st.configured ? h9(Notice, { tone: "warn" }, "尚未配置绿联云账号：请先到「设置 → 账号」填写绿联云账号并登录，然后回到本页同步。") : null,
      corrupt ? h9(Notice, { tone: "error" }, "共享标签文件已损坏：同步/修改已停止，不会覆盖远端文件。请先修复或替换远端文件，再点「立即同步」；也可以导出原始损坏内容备份。") : null,
      st.pending ? h9(Notice, { tone: "warn" }, `有未确认的修改待重试：${st.pending.type || "修改"}${st.pending.name ? `「${st.pending.name}」` : ""}。`) : null,
      st.sync && st.sync.error && syncState !== "corrupt" ? h9(Notice, { tone: "error" }, `同步出错：${st.sync.error}`) : null,
      h9(
        "div",
        { className: "dc-card" },
        h9(
          "div",
          { className: "dc-card-head" },
          h9("div", { className: "dc-h3" }, "同步状态"),
          h9(Tag, { tone: syncState === "synced" ? "ok" : syncState === "error" || syncState === "corrupt" ? "danger" : syncState === "disabled" ? "" : "warn" }, SYNC_TEXT[syncState] || syncState)
        ),
        h9(
          "div",
          { className: "dc-row", style: { gap: 8, flexWrap: "wrap", alignItems: "center" } },
          h9("span", { className: "dc-small" }, "当前版本 revision：", h9("b", null, String(store.revision || 0))),
          h9("span", { className: "dc-small" }, `标签 ${liveTags.length} 个 · 分配 ${liveAssign.length} 条`),
          h9("span", { className: "dc-small dc-muted" }, `上次同步：${st.sync && st.sync.lastSyncAt ? fmtTime(st.sync.lastSyncAt) : "—"}`),
          h9("span", { className: "dc-grow" }),
          h9(Btn, { variant: "primary", size: "sm", disabled: syncing || syncState === "syncing" || !config.enabled || !config.dir || !st.configured, onClick: syncNow }, syncing || syncState === "syncing" ? h9(Spinner, { label: "同步中…" }) : "立即同步"),
          st.pending ? h9(Btn, { size: "sm", disabled: busy === "mutate" || syncing, onClick: () => run("mutate", () => rpc("filetags:retry"), "待重试的修改已重试") }, busy === "mutate" ? h9(Spinner, { label: "重试中…" }) : "重试待确认修改") : null,
          corrupt ? h9(Btn, { size: "sm", onClick: () => run("corrupt", () => rpc("filetags:exportCorrupt"), "已导出损坏文件内容") }, "导出损坏内容") : null,
          corrupt ? h9(Btn, { size: "sm", variant: "danger", disabled: busy === "reset" || syncing, onClick: () => setConfirmReset(true) }, busy === "reset" ? h9(Spinner, { label: "重置中…" }) : "重置为空库") : null
        )
      ),
      h9(
        "div",
        { className: "dc-card" },
        h9("div", { className: "dc-card-head" }, h9("div", { className: "dc-h3" }, "基本配置")),
        h9(
          "div",
          { className: "dc-col", style: { gap: 10 } },
          h9(Checkbox, { checked: !!form.enabled, label: "启用共享文件标签（在共享目录读写 shared-tags.json）", onChange: (v) => setForm({ ...form, enabled: v }) }),
          h9(
            Field,
            { label: "共享标签目录", hint: "选择绿联云里的共享文件夹（例如 影音库/DreamCatcherTags）。目录下的 shared-tags.json 由插件自动创建与更新。" },
            h9(
              "div",
              { className: "dc-row", style: { gap: 8 } },
              h9("span", { className: "dc-hint", style: { flex: "1 1 auto", wordBreak: "break-all", fontWeight: 600 } }, form.dir || "（未选择）"),
              h9(Btn, { size: "sm", onClick: () => setDirOpen(true) }, "选择共享目录")
            )
          ),
          h9(
            "div",
            { className: "dc-row", style: { gap: 12, flexWrap: "wrap" } },
            h9(Field, { label: "文件名" }, h9(TextInput, { value: form.fileName || "shared-tags.json", disabled: true, style: { width: 200 } })),
            h9(Field, { label: "自动同步间隔（秒）" }, h9(TextInput, { type: "number", min: 5, max: 3600, value: String(form.syncIntervalSec), style: { width: 110 }, onChange: (v) => setForm({ ...form, syncIntervalSec: Number(v) || 0 }) })),
            h9(Field, { label: "本机设备名" }, h9(TextInput, { value: form.deviceName, maxLength: 40, placeholder: "例如 客厅电脑", style: { width: 180 }, onChange: (v) => setForm({ ...form, deviceName: v }) }))
          ),
          h9("div", { className: "dc-hint" }, `本机设备 ID：${config.deviceId || "（保存后生成）"}（只读）`),
          h9(
            "div",
            { className: "dc-row" },
            h9(Btn, { variant: "primary", disabled: saving || busy === "mutate", onClick: saveConfig }, saving ? h9(Spinner, { label: "保存中…" }) : "保存配置"),
            h9("span", { className: "dc-hint" }, "保存后生效；启用后可在上面点「立即同步」。")
          )
        )
      ),
      h9(
        "div",
        { className: "dc-card" },
        h9("div", { className: "dc-card-head" }, h9("div", { className: "dc-h3" }, "标签")),
        h9(
          "div",
          { className: "dc-row", style: { gap: 8, flexWrap: "wrap", alignItems: "center" } },
          h9("input", { className: "dc-input", style: { flex: "1 1 160px", minWidth: 140 }, placeholder: "新标签名称（最多 40 字）", maxLength: 40, value: newName, onChange: (e) => setNewName(e.target.value), onKeyDown: (e) => {
            if (e.key === "Enter") createTag();
          } }),
          h9("input", { type: "color", value: newColor, onChange: (e) => setNewColor(e.target.value), title: "标签颜色", style: { width: 40, height: 34, padding: 2, borderRadius: 6, border: "1px solid var(--dsw-alias-border-l2, #3a3a3a)", background: "transparent", cursor: "pointer" } }),
          h9(Btn, { variant: "primary", onClick: createTag, disabled: busy === "mutate" }, busy === "mutate" ? h9(Spinner, { label: "提交中…" }) : "新建标签")
        ),
        h9(
          "div",
          { className: "dc-row", style: { gap: 6, flexWrap: "wrap", marginTop: 8 } },
          PALETTE.map((c) => h9("button", { key: c, type: "button", title: "选择颜色 " + c, onClick: () => setNewColor(c), style: { width: 20, height: 20, borderRadius: "50%", background: c, border: newColor.toLowerCase() === c ? "2px solid var(--dsw-alias-label-primary, #e5e5e5)" : "1px solid transparent", cursor: "pointer", padding: 0 } }))
        ),
        h9(Divider),
        h9(
          "div",
          { className: "dc-row", style: { gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 8 } },
          h9(Checkbox, { checked: allSelected, label: `全选（已选 ${pickedIds.length} / ${liveTags.length}）`, onChange: toggleAll }),
          h9("span", { className: "dc-grow" }),
          h9(Btn, { size: "sm", variant: "primary", disabled: busy === "mutate" || !liveTags.length, onClick: openBatch }, "批量编辑")
        ),
        liveTags.length ? h9(
          "div",
          { className: "dc-col", style: { gap: 4 } },
          liveTags.map((t) => h9(
            "div",
            { key: t.id, className: "dc-row dc-file-row", style: { gap: 8, alignItems: "center" } },
            h9("input", { type: "checkbox", checked: pickedIds.includes(t.id), title: "选择此标签", onChange: (e) => toggleSelected(t.id, e.target.checked), style: { cursor: "pointer" } }),
            h9(Dot, { color: t.color }),
            editingId === t.id ? h9(
              React9.Fragment,
              null,
              h9(TextInput, { value: editName, maxLength: 40, style: { width: 180 }, onChange: setEditName }),
              h9(Btn, { size: "sm", variant: "primary", onClick: () => renameTag(t), disabled: busy === "mutate" }, "保存"),
              h9(Btn, { size: "sm", onClick: () => setEditingId(null) }, "取消")
            ) : h9("span", { className: "dc-file-name", style: { flex: "1 1 auto" } }, t.name),
            t.groupId && groupName(t.groupId) ? h9("span", { className: "dc-tag", title: "所属标签群组" }, groupName(t.groupId)) : null,
            h9("span", { className: "dc-hint" }, t.color),
            h9("input", { type: "color", value: t.color, title: "修改颜色", onChange: (e) => {
              recolorTag(t, e.target.value);
            }, style: { width: 32, height: 26, padding: 1, borderRadius: 5, border: "1px solid var(--dsw-alias-border-l2, #3a3a3a)", background: "transparent", cursor: "pointer" } }),
            editingId === t.id ? null : h9(Btn, { size: "sm", onClick: () => {
              setEditingId(t.id);
              setEditName(t.name);
            }, disabled: busy === "mutate" }, "改名"),
            h9(Btn, { size: "sm", variant: "danger", onClick: () => setDelTag(t), disabled: busy === "mutate" }, "删除")
          ))
        ) : h9("div", { className: "dc-empty" }, "还没有标签。先在上面创建一个，然后在云文件页给文件或目录打标签。")
      ),
      h9(
        "div",
        { className: "dc-card" },
        h9("div", { className: "dc-card-head" }, h9("div", { className: "dc-h3" }, `标签群组（${liveGroups.length}）`)),
        h9("div", { className: "dc-hint" }, "标签群组是标签的单层分组：一个标签最多属于一个群组；删除群组不会删除标签，只会把标签变为未分组。"),
        h9(
          "div",
          { className: "dc-row", style: { gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 8 } },
          h9("input", { className: "dc-input", style: { flex: "1 1 160px", minWidth: 140 }, placeholder: "新群组名称（最多 40 字）", maxLength: 40, value: newGroupName, onChange: (e) => setNewGroupName(e.target.value), onKeyDown: (e) => {
            if (e.key === "Enter") addGroup();
          } }),
          h9(Btn, { variant: "primary", onClick: addGroup, disabled: busy === "mutate" }, busy === "mutate" ? h9(Spinner, { label: "提交中…" }) : "新建群组")
        ),
        liveGroups.length ? h9(
          "div",
          { className: "dc-col", style: { gap: 4, marginTop: 8 } },
          liveGroups.map((g) => h9(
            "div",
            { key: g.id, className: "dc-row dc-file-row", style: { gap: 8, alignItems: "center" } },
            editingGroupId === g.id ? h9(
              React9.Fragment,
              null,
              h9(TextInput, { value: editGroupName, maxLength: 40, style: { width: 180 }, onChange: setEditGroupName }),
              h9(Btn, { size: "sm", variant: "primary", onClick: () => renameGroup(g), disabled: busy === "mutate" }, "保存"),
              h9(Btn, { size: "sm", onClick: () => setEditingGroupId(null) }, "取消")
            ) : h9(
              "span",
              { className: "dc-row", style: { flex: "1 1 auto", gap: 8, alignItems: "center", minWidth: 0 } },
              h9("span", { style: { width: 10, height: 10, borderRadius: "50%", flex: "0 0 auto", background: g.color || "#4f8cff" } }),
              h9("span", { className: "dc-file-name", style: { minWidth: 0 } }, g.name)
            ),
            editingGroupId === g.id ? null : h9("input", {
              type: "color",
              value: (g.color || "#4f8cff").toLowerCase(),
              title: "群组颜色",
              "aria-label": `群组「${g.name}」的颜色`,
              style: { width: 30, height: 24, padding: 0, border: "none", background: "transparent", cursor: "pointer" },
              disabled: busy === "mutate",
              onChange: (e) => setGroupColor(g, e.target.value)
            }),
            h9("span", { className: "dc-hint" }, `${liveTags.filter((t) => t.groupId === g.id).length} 个标签`),
            editingGroupId === g.id ? null : h9(Btn, { size: "sm", onClick: () => {
              setEditingGroupId(g.id);
              setEditGroupName(g.name);
            }, disabled: busy === "mutate" }, "改名"),
            h9(Btn, { size: "sm", variant: "danger", onClick: () => setDelGroup(g), disabled: busy === "mutate" }, "删除")
          ))
        ) : h9("div", { className: "dc-empty" }, "还没有标签群组。先在上面创建一个，然后在「批量编辑」里把标签加入群组。")
      ),
      h9(
        "div",
        { className: "dc-card" },
        h9("div", { className: "dc-card-head" }, h9("div", { className: "dc-h3" }, `全部标签分配（${liveAssign.length}）`)),
        liveAssign.length ? h9(
          "div",
          { className: "dc-col", style: { gap: 4, maxHeight: 360, overflow: "auto" } },
          liveAssign.map((a) => h9(
            "div",
            { key: a.id, className: "dc-row dc-file-row", style: { gap: 8, alignItems: "center" } },
            h9("span", { className: "dc-hint", style: { flex: "0 0 auto" } }, a.target && a.target.kind === "directory" ? "📁" : "📄"),
            h9("span", { className: "dc-file-name", style: { flex: "1 1 auto", wordBreak: "break-all" } }, a.target && a.target.path || "—"),
            h9(Dot, { color: tagColor(a.tagId), size: 8 }),
            h9("span", { className: "dc-tag" }, tagName(a.tagId)),
            h9(Btn, { size: "sm", variant: "ghost", onClick: () => detach(a), disabled: busy === "mutate" }, "移除")
          ))
        ) : h9("div", { className: "dc-empty" }, "还没有给任何文件或目录打标签。")
      ),
      dirOpen ? h9(CloudDirPicker, {
        initialPath: form.dir || "/volume1",
        notify,
        onClose: () => setDirOpen(false),
        onPick: (p) => {
          setForm({ ...form, dir: p });
        }
      }) : null,
      batchOpen ? h9(Modal, {
        title: `批量编辑（已选 ${pickedIds.length} 个标签）`,
        onClose: closeBatch,
        width: 540,
        footer: h9(React9.Fragment, null, h9(Btn, { onClick: closeBatch }, "关闭"))
      }, h9(
        "div",
        { className: "dc-col", style: { gap: 12 } },
        h9(
          "div",
          { className: "dc-row", style: { gap: 6, flexWrap: "wrap" } },
          pickedTags.map((t) => h9(
            "span",
            { key: t.id, className: "dc-tag", style: { display: "inline-flex", alignItems: "center", gap: 6 } },
            h9(Dot, { color: t.color, size: 8 }),
            t.name
          ))
        ),
        h9(Divider),
        h9(
          "div",
          { className: "dc-col", style: { gap: 8 } },
          h9("div", { className: "dc-h3" }, "合并标签"),
          h9("div", { className: "dc-hint" }, "从已选标签中指定一个保留：其余标签的文件/目录分配会并入它，然后删除其余标签。目标标签的名称和颜色保持不变；合并不可撤销。"),
          h9(
            "div",
            { className: "dc-row", style: { gap: 8, flexWrap: "wrap", alignItems: "center" } },
            h9(Select, {
              value: batchTarget,
              options: [{ value: "", label: "选择合并后保留的标签…" }].concat(pickedTags.map((t) => ({ value: t.id, label: t.name }))),
              style: { width: 260 },
              onChange: setBatchTarget
            }),
            h9(Btn, { variant: "primary", disabled: busy === "mutate" || pickedIds.length < 2 || !batchTarget, onClick: doBatchMerge }, busy === "mutate" ? h9(Spinner, { label: "合并中…" }) : `合并其余 ${Math.max(0, pickedIds.length - 1)} 个到它`)
          ),
          pickedIds.length < 2 ? h9("div", { className: "dc-hint" }, "合并至少需要勾选两个标签。") : null
        ),
        h9(Divider),
        h9(
          "div",
          { className: "dc-col", style: { gap: 8 } },
          h9("div", { className: "dc-h3" }, "加入标签群组"),
          h9("div", { className: "dc-hint" }, "标签只能属于一个群组：选择新群组会把已选标签从原群组移到该群组。"),
          h9(
            "div",
            { className: "dc-row", style: { gap: 8, flexWrap: "wrap", alignItems: "center" } },
            h9(Select, {
              value: batchGroup,
              options: [{ value: "", label: "（不分组 / 移出群组）" }].concat(liveGroups.map((g) => ({ value: g.id, label: g.name }))),
              style: { width: 260 },
              onChange: setBatchGroup
            }),
            h9(Btn, { variant: "primary", disabled: busy === "mutate" || !pickedIds.length, onClick: doBatchGroup }, busy === "mutate" ? h9(Spinner, { label: "提交中…" }) : batchGroup ? "加入所选群组" : "移出群组")
          ),
          h9(
            "div",
            { className: "dc-row", style: { gap: 8, flexWrap: "wrap", alignItems: "center" } },
            h9("input", { className: "dc-input", style: { flex: "1 1 160px", minWidth: 140 }, placeholder: "现场新建群组名称（最多 40 字）", maxLength: 40, value: batchNewGroup, onChange: (e) => setBatchNewGroup(e.target.value), onKeyDown: (e) => {
              if (e.key === "Enter") addGroupForBatch();
            } }),
            h9(Btn, { size: "sm", onClick: addGroupForBatch }, "新建并选中")
          )
        )
      )) : null,
      delGroup ? h9(Modal, {
        title: `删除标签群组「${delGroup.name}」？`,
        onClose: () => setDelGroup(null),
        width: 440,
        footer: h9(
          React9.Fragment,
          null,
          h9(Btn, { onClick: () => setDelGroup(null) }, "取消"),
          h9(Btn, { variant: "danger", disabled: busy === "mutate", onClick: () => removeGroup(delGroup) }, busy === "mutate" ? h9(Spinner, { label: "删除中…" }) : "确认删除")
        )
      }, h9("div", { className: "dc-hint" }, "删除群组不会删除标签：属于该群组的标签会变为未分组，标签的文件/目录分配保持不变。")) : null,
      delTag ? h9(Modal, {
        title: `删除标签「${delTag.name}」？`,
        onClose: () => setDelTag(null),
        width: 440,
        footer: h9(
          React9.Fragment,
          null,
          h9(Btn, { onClick: () => setDelTag(null) }, "取消"),
          h9(Btn, { variant: "danger", disabled: busy === "mutate", onClick: () => removeTag(delTag) }, busy === "mutate" ? h9(Spinner, { label: "删除中…" }) : "确认删除")
        )
      }, h9("div", { className: "dc-hint" }, "删除会同时移除这个标签在所有文件/目录上的分配，并写入共享标签库；已同步到其它电脑后不可恢复。")) : null,
      confirmReset ? h9(Modal, {
        title: "用空标签库重置共享标签文件？",
        onClose: () => setConfirmReset(false),
        width: 480,
        footer: h9(
          React9.Fragment,
          null,
          h9(Btn, { onClick: () => setConfirmReset(false) }, "取消"),
          h9(Btn, { variant: "danger", disabled: busy === "reset", onClick: doReset }, busy === "reset" ? h9(Spinner, { label: "重置中…" }) : "确认重置")
        )
      }, h9(
        "div",
        { className: "dc-col", style: { gap: 8 } },
        h9("div", null, "将先把本机读到的损坏内容备份到数据目录，然后用一个合法的空标签库覆盖绿联云上的共享标签文件，之后可继续使用。"),
        h9("div", { className: "dc-hint" }, "如果损坏文件里有需要保留的标签，请先点「导出损坏内容」并手工修复后再重置。")
      )) : null
    );
  }

  // src/client/pages/SettingsPage.jsx
  var React10 = __toESM(__require("react"), 1);
  var h10 = React10.createElement;
  function clampPercent(p) {
    const n = Number(p);
    if (!Number.isFinite(n)) return null;
    return Math.max(0, Math.min(100, n));
  }
  function engineProgressView(ev) {
    if (!ev) return null;
    const cur = ev.current === "ffmpeg" ? "ffmpeg" : "yt-dlp";
    const percent = clampPercent(ev.percent);
    const phase = ev.phase || "";
    let title = "正在更新下载引擎…";
    if (phase === "start") title = "正在准备更新下载引擎…";
    else if (phase === "download") title = `正在下载 ${cur}…`;
    else if (phase === "extract") title = `正在解压 ${cur}…`;
    else if (phase === "done") title = `${cur} 已更新`;
    else if (phase === "error") title = `更新 ${cur} 失败`;
    else if (phase === "complete") title = "下载引擎更新完成";
    const received = Number(ev.received) || 0;
    const total = Number(ev.total) || 0;
    const speed = Number(ev.speed) || 0;
    const eta = Number(ev.eta);
    const parts = [];
    if ((phase === "download" || phase === "start" || received > 0) && received > 0) {
      parts.push(total > 0 ? `${fmtSize(received)} / ${fmtSize(total)}` : fmtSize(received));
    }
    if (percent != null && (phase === "download" || phase === "done" || received > 0)) parts.push(fmtPercent(percent));
    if (speed > 0) parts.push(fmtSpeed(speed));
    if (phase === "download" && speed > 0 && Number.isFinite(eta) && eta >= 0) parts.push(`剩余 ${fmtEta(eta)}`);
    return h10(
      "div",
      { className: "dc-col", style: { gap: 6 } },
      h10(
        "div",
        { className: "dc-hint", style: { display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" } },
        h10("span", null, title),
        h10("span", null, parts.join(" · "))
      ),
      h10(Progress, { percent: percent != null ? percent : phase === "done" || phase === "complete" ? 100 : 0 })
    );
  }
  function toQrImage(res) {
    if (!res) return "";
    if (typeof res.svg === "string" && res.svg) return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(res.svg)}`;
    let image = res.png || res.image || res.dataUrl || res.qrDataUrl || "";
    if (typeof image === "string" && image && !/^(data:|https?:|blob:)/.test(image)) image = `data:image/png;base64,${image}`;
    return image;
  }
  function QRDialog({ notify, onClose, onLoggedIn }) {
    const [qr, setQr] = React10.useState(null);
    const [state, setState] = React10.useState("loading");
    const [message, setMessage] = React10.useState("");
    const keyRef = React10.useRef("");
    const aliveRef = React10.useRef(true);
    const timerRef = React10.useRef(0);
    const start = React10.useCallback(async () => {
      clearTimeout(timerRef.current);
      setState("loading");
      setMessage("");
      setQr(null);
      try {
        const res = await rpc("auth:qrStart");
        if (!aliveRef.current) return;
        const key = res && (res.qrcodeKey || res.key || res.qrKey);
        if (!key) throw new Error("宿主未返回二维码标识，请确认插件宿主已更新");
        keyRef.current = key;
        setQr({ key, image: toQrImage(res), url: res.qrUrl || res.url || "" });
        setState("waiting");
      } catch (e) {
        if (!aliveRef.current) return;
        setState("error");
        setMessage(errText(e));
      }
    }, []);
    React10.useEffect(() => {
      aliveRef.current = true;
      start();
      return () => {
        aliveRef.current = false;
        clearTimeout(timerRef.current);
      };
    }, [start]);
    React10.useEffect(() => {
      if (state !== "waiting" && state !== "scanned") return void 0;
      let stopped = false;
      const tick = async () => {
        try {
          const res = await rpc("auth:qrPoll", { qrcodeKey: keyRef.current, key: keyRef.current });
          if (stopped || !aliveRef.current) return;
          const code = res && res.code != null ? Number(res.code) : null;
          const st = String(res && (res.status || res.state) || "");
          const ok = !!(res && (res.loggedIn === true || res.loggedIn !== false && (code === 0 || st === "success" || st === "confirmed" || st === "done")));
          if (ok) {
            setState("success");
            setMessage("登录成功");
            notify("哔哩哔哩登录成功");
            onLoggedIn && onLoggedIn();
            return;
          }
          if (code === 86038 || st === "expired" || st === "timeout") {
            setState("expired");
            setMessage("二维码已过期，请重新获取");
            return;
          }
          if (code === 86090 || st === "scanned") setState("scanned");
          else if (code === 86101 || st === "waiting" || st === "new" || code == null) setState("waiting");
          else {
            setState("error");
            setMessage(res && (res.message || res.msg) || `扫码登录失败（状态 ${code != null ? code : st}）`);
            return;
          }
        } catch (e) {
          if (stopped || !aliveRef.current) return;
          setMessage(errText(e));
        }
        if (!stopped && aliveRef.current) timerRef.current = setTimeout(tick, 2e3);
      };
      timerRef.current = setTimeout(tick, 1500);
      return () => {
        stopped = true;
        clearTimeout(timerRef.current);
      };
    }, [state, notify, onLoggedIn]);
    const stateText = state === "loading" ? "正在获取二维码…" : state === "waiting" ? "请使用哔哩哔哩 App 扫描二维码登录" : state === "scanned" ? "已扫码，请在手机上确认登录" : state === "expired" ? "二维码已过期" : state === "success" ? "登录成功" : "获取二维码失败";
    return h10(
      Modal,
      { title: "哔哩哔哩扫码登录", onClose, width: 420, footer: h10(React10.Fragment, null, h10(Btn, { onClick: onClose }, "关闭")) },
      h10(
        "div",
        { className: "dc-col", style: { alignItems: "center", gap: 10 } },
        state === "loading" ? h10("div", { className: "dc-empty" }, h10(Spinner, { label: "正在获取登录二维码…" })) : qr && qr.image ? h10(
          "div",
          { style: { background: "#fff", padding: 10, borderRadius: 10, width: 210, height: 210, display: "flex", alignItems: "center", justifyContent: "center" } },
          h10("img", { src: qr.image, alt: "哔哩哔哩登录二维码", style: { width: 190, height: 190, display: qr.image.startsWith("data:") ? "block" : "none" } }),
          !qr.image.startsWith("data:") ? h10("a", { href: qr.image, target: "_blank", rel: "noreferrer" }, "打开二维码图片") : null
        ) : h10("div", { className: "dc-empty" }, "未能获取二维码图片"),
        h10("div", { style: { fontWeight: 500 } }, stateText),
        message ? h10("div", { className: "dc-hint", style: { textAlign: "center" } }, message) : null,
        state === "expired" || state === "error" ? h10(Btn, { variant: "primary", size: "sm", onClick: start }, "重新获取二维码") : null,
        state === "waiting" || state === "scanned" ? h10(Btn, { size: "sm", variant: "ghost", onClick: start }, "换一张二维码") : null,
        h10("div", { className: "dc-hint", style: { textAlign: "center" } }, "登录态会保存在本机数据目录，退出 DSH 后仍可复用；如登录失效，重新扫码即可。")
      )
    );
  }
  function CookieDialog({ notify, onClose, onLoggedIn }) {
    const [text, setText] = React10.useState("");
    const [busy, setBusy] = React10.useState(false);
    const submit = async () => {
      if (!text.trim()) {
        notify("请先粘贴 Cookie 内容", "error");
        return;
      }
      setBusy(true);
      try {
        const res = await rpc("auth:importCookies", { cookie: text.trim() });
        if (res && res.loggedIn === false) notify("Cookie 已导入，但未能确认登录状态，请检查内容是否有效");
        else notify("Cookie 已导入");
        await new Promise((r) => setTimeout(r, 300));
        onLoggedIn && onLoggedIn();
        onClose();
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setBusy(false);
      }
    };
    return h10(
      Modal,
      {
        title: "导入浏览器 Cookie",
        onClose,
        width: 560,
        footer: h10(
          React10.Fragment,
          null,
          h10(Btn, { onClick: onClose, disabled: busy }, "取消"),
          h10(Btn, { variant: "primary", onClick: submit, disabled: busy }, busy ? h10(Spinner, { label: "导入中" }) : "导入")
        )
      },
      h10(
        "div",
        { className: "dc-col", style: { gap: 8 } },
        h10(
          "div",
          { className: "dc-hint" },
          "在已登录哔哩哔哩的浏览器中打开 bilibili.com，从开发者工具 Network 面板复制任意请求的 Cookie 请求头，或粘贴 Netscape 格式的 Cookie 文本。Cookie 仅保存在本机数据目录，用于获取登录后才能访问的视频信息。"
        ),
        h10("textarea", {
          className: "dc-input dc-textarea",
          rows: 7,
          value: text,
          onChange: (e) => setText(e.target.value),
          placeholder: "SESSDATA=...; bili_jct=...; DedeUserID=...",
          spellCheck: false,
          "aria-label": "Cookie 内容",
          style: { width: "100%", boxSizing: "border-box", resize: "vertical", fontFamily: "ui-monospace, Menlo, Consolas, monospace", fontSize: 12 }
        })
      )
    );
  }
  function UgAccountCard({ notify, onChanged }) {
    const [loaded, setLoaded] = React10.useState(false);
    const [config, setConfig] = React10.useState(null);
    const [status, setStatus] = React10.useState(null);
    const [username, setUsername] = React10.useState("");
    const [password, setPassword] = React10.useState("");
    const [local, setLocal] = React10.useState("");
    const [remote, setRemote] = React10.useState("");
    const [endpoint, setEndpoint] = React10.useState("local");
    const [busy, setBusy] = React10.useState("");
    const [err, setErr] = React10.useState("");
    const load = React10.useCallback(async () => {
      try {
        const res = await rpc("ugreen:config");
        const cfg = res && res.config || {};
        setConfig(cfg);
        setStatus(res && res.status || null);
        setUsername(cfg.username || "");
        setLocal(cfg.local || "");
        setRemote(cfg.remote || "");
        const ep = cfg.endpoint === "remote" ? "remote" : "local";
        const epAddr = (ep === "remote" ? cfg.remote || "" : cfg.local || "").trim();
        const otherAddr = (ep === "remote" ? cfg.local || "" : cfg.remote || "").trim();
        setEndpoint(epAddr || !otherAddr ? ep : ep === "remote" ? "local" : "remote");
      } catch (e) {
        setErr(errText(e));
      } finally {
        setLoaded(true);
      }
    }, []);
    React10.useEffect(() => {
      load();
    }, [load]);
    const doSave = async () => {
      if (busy) return;
      if (!username.trim()) {
        notify("请填写绿联云账号", "error");
        return;
      }
      const addr = endpoint === "remote" ? remote.trim() : local.trim();
      if (!addr) {
        notify(endpoint === "remote" ? "请填写绿联云远程地址" : "请填写绿联云局域网地址", "error");
        return;
      }
      setBusy("save");
      setErr("");
      try {
        const res = await rpc("ugreen:save", { username: username.trim(), password, local: local.trim(), remote: remote.trim(), endpoint });
        const cfg = res && res.config || {};
        setConfig(cfg);
        setStatus(res && res.status || null);
        setPassword("");
        if (res && res.status && res.status.ok) notify("绿联云已保存并登录成功");
        else notify(res && res.status && res.status.error || "绿联云已保存，但登录未成功", "error");
        onChanged && onChanged();
      } catch (e) {
        setErr(errText(e));
        notify(errText(e), "error");
      } finally {
        setBusy("");
      }
    };
    const doTest = async () => {
      if (busy) return;
      setBusy("test");
      setErr("");
      try {
        const res = await rpc("ugreen:test");
        setStatus(res || null);
        if (res && res.ok) notify(`绿联云连接正常（${res.username || username}）`);
        else notify(res && res.error || "绿联云连接失败", "error");
      } catch (e) {
        setErr(errText(e));
        notify(errText(e), "error");
      } finally {
        setBusy("");
      }
    };
    const doLogout = async () => {
      if (busy) return;
      setBusy("logout");
      setErr("");
      try {
        await rpc("ugreen:logout");
        setStatus({ ok: false, error: "已退出登录（已清除会话，下次同步会自动重新登录）", username, endpoint });
        notify("已退出绿联云登录");
        onChanged && onChanged();
      } catch (e) {
        setErr(errText(e));
        notify(errText(e), "error");
      } finally {
        setBusy("");
      }
    };
    if (!loaded) {
      return h10(
        "div",
        { className: "dc-card dc-col", style: { gap: 8 } },
        h10("div", { className: "dc-h3" }, "绿联云（UGREEN）"),
        h10(Spinner, { label: "正在读取绿联云账号…" })
      );
    }
    const hasPassword = !!(config && config.hasPassword);
    const connected = !!(status && status.ok);
    return h10(
      "div",
      { className: "dc-card dc-col", style: { gap: 10 } },
      h10(
        "div",
        { className: "dc-row", style: { gap: 8, flexWrap: "wrap" } },
        h10("div", { className: "dc-h3" }, "绿联云（UGREEN）"),
        h10(Tag, { tone: connected ? "ok" : null }, connected ? "已连接" : "未连接"),
        connected ? h10("span", { className: "dc-hint" }, `账号 ${status.username || username} · ${status.endpoint === "remote" ? "远程访问" : "局域网访问"}`) : null
      ),
      h10("div", { className: "dc-hint" }, "绿联云账号用于订阅自动同步、手动同步以及上传媒体文件到 NAS。密码仅保存在本机数据目录（尽量加密存储），不会回显。"),
      h10(
        Field,
        { label: "账号" },
        h10("input", { className: "dc-input", value: username, onChange: (e) => setUsername(e.target.value), placeholder: "绿联云注册账号（手机号 / 邮箱）", spellCheck: false })
      ),
      h10(
        Field,
        { label: "密码", hint: hasPassword ? "已保存密码；留空保持不变，填写则更新。" : "账号对应的登录密码。" },
        h10("input", { className: "dc-input", type: "password", value: password, onChange: (e) => setPassword(e.target.value), placeholder: hasPassword ? "••••••••（已保存，留空不改）" : "请输入密码", autoComplete: "off", spellCheck: false })
      ),
      h10(
        Field,
        { label: "连接线路", hint: "先选择连接 NAS 使用的线路，再填写对应线路的地址。" },
        h10(
          "select",
          { className: "dc-input dc-select", value: endpoint, onChange: (e) => setEndpoint(e.target.value) },
          h10("option", { value: "local" }, "局域网"),
          h10("option", { value: "remote" }, "远程")
        )
      ),
      endpoint === "remote" ? h10(
        "div",
        { className: "dc-row", style: { gap: 10, flexWrap: "wrap", alignItems: "flex-start" } },
        h10("div", { className: "dc-grow", style: { minWidth: 220 } }, h10(
          Field,
          { label: "远程地址", hint: "外网访问时使用，例如 https://xxx.ugdocker.com" },
          h10("input", { className: "dc-input", value: remote, onChange: (e) => setRemote(e.target.value), placeholder: "https://xxx.ugdocker.com", spellCheck: false })
        ))
      ) : h10(
        "div",
        { className: "dc-row", style: { gap: 10, flexWrap: "wrap", alignItems: "flex-start" } },
        h10("div", { className: "dc-grow", style: { minWidth: 220 } }, h10(
          Field,
          { label: "局域网地址", hint: "例如 http://192.168.1.10:5000" },
          h10("input", { className: "dc-input", value: local, onChange: (e) => setLocal(e.target.value), placeholder: "http://192.168.1.10:5000", spellCheck: false })
        ))
      ),
      h10(
        "div",
        { className: "dc-row", style: { gap: 8, flexWrap: "wrap" } },
        h10(Btn, { variant: "primary", onClick: doSave, disabled: !!busy }, busy === "save" ? h10(Spinner, { label: "保存中" }) : "保存并登录"),
        connected ? h10(Btn, { onClick: doTest, disabled: !!busy }, busy === "test" ? h10(Spinner, { label: "测试中" }) : "测试连接") : null,
        connected ? h10(Btn, { variant: "danger", onClick: doLogout, disabled: !!busy }, busy === "logout" ? h10(Spinner, { label: "退出中" }) : "退出登录") : null
      ),
      err ? h10(Notice, { tone: "error" }, err) : null,
      status && !status.ok && status.error ? h10(Notice, { tone: "warn" }, status.error) : null
    );
  }
  function SettingsPage({ settings, version, auth, notify, onSettingsChanged, onRefreshAuth, onRefreshSubs, tab: tabProp, onTabChange, engineProg, autoUpdateKey, onRefreshVersion, onAutoConsumed }) {
    const [localTab, setLocalTab] = React10.useState("sub");
    const tab = tabProp || localTab;
    const setTab = (t) => {
      setLocalTab(t);
      if (onTabChange) onTabChange(t);
    };
    const [draft, setDraft] = React10.useState(null);
    const [saving, setSaving] = React10.useState(false);
    const [testing, setTesting] = React10.useState(false);
    const [testRes, setTestRes] = React10.useState(null);
    const [checking, setChecking] = React10.useState(false);
    const [updRes, setUpdRes] = React10.useState(null);
    const [updErr, setUpdErr] = React10.useState("");
    const [engineBusy, setEngineBusy] = React10.useState(false);
    const [engineRes, setEngineRes] = React10.useState(null);
    const engineBusyRef = React10.useRef(false);
    const lastAutoRef = React10.useRef(0);
    const [qrOpen, setQrOpen] = React10.useState(false);
    const [cookieOpen, setCookieOpen] = React10.useState(false);
    const [loggingOut, setLoggingOut] = React10.useState(false);
    React10.useEffect(() => {
      if (settings) setDraft({ ...settings });
    }, [settings]);
    const put = (patch) => setDraft((d) => ({ ...d || {}, ...patch }));
    const save = async (patch) => {
      setSaving(true);
      try {
        const res = await rpc("settings:set", patch);
        let next = null;
        if (res && typeof res === "object") next = res.settings || res;
        if (!next || !Object.keys(next).length) next = { ...draft || {}, ...patch };
        onSettingsChanged && onSettingsChanged(next);
        notify("设置已保存");
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setSaving(false);
      }
    };
    const saveSub = () => {
      if (!draft) return;
      const iv = Number(draft.subCheckInterval);
      if (!Number.isInteger(iv) || iv < 5 || iv > 1440) {
        notify("自动检测间隔需为 5–1440 之间的整数（分钟）", "error");
        return;
      }
      save({
        downloadDir: String(draft.downloadDir || "").trim(),
        subAutoCheck: !!draft.subAutoCheck,
        subCheckInterval: iv
      });
    };
    const saveNet = () => {
      if (!draft) return;
      const con = Number(draft.concurrency);
      if (!Number.isInteger(con) || con < 1 || con > 10) {
        notify("最大并行数需为 1–10 之间的整数", "error");
        return;
      }
      const sp = Number(draft.maxSpeed);
      if (!Number.isFinite(sp) || sp < 0) {
        notify("限速需为不小于 0 的数值（KB/s）", "error");
        return;
      }
      if (draft.proxyMode === "custom" && !String(draft.proxyUrl || "").trim()) {
        notify("自定义代理模式下需要填写代理地址", "error");
        return;
      }
      save({
        proxyMode: draft.proxyMode || "system",
        proxyUrl: String(draft.proxyUrl || "").trim(),
        concurrency: con,
        maxSpeed: Math.floor(sp)
      });
    };
    const testProxy = async () => {
      setTesting(true);
      setTestRes(null);
      try {
        const res = await rpc("proxy:test");
        setTestRes(res || {});
      } catch (e) {
        setTestRes({ error: errText(e) });
      } finally {
        setTesting(false);
      }
    };
    const checkUpdate = async () => {
      setChecking(true);
      setUpdRes(null);
      setUpdErr("");
      try {
        const res = await rpc("update:check");
        setUpdRes(res || {});
      } catch (e) {
        setUpdErr(errText(e));
      } finally {
        setChecking(false);
      }
    };
    const updateEngine = async () => {
      if (engineBusyRef.current) return;
      engineBusyRef.current = true;
      setEngineBusy(true);
      setEngineRes(null);
      try {
        const res = await rpc("engine:update");
        setEngineRes(res || {});
        const failed = res && res.ok === false;
        notify(failed ? res.error || res.message || "下载引擎更新失败" : res && res.message ? res.message : "下载引擎已更新", failed ? "error" : "info");
      } catch (e) {
        setEngineRes({ ok: false, error: errText(e) });
        notify(errText(e), "error");
      } finally {
        engineBusyRef.current = false;
        setEngineBusy(false);
        onRefreshVersion && onRefreshVersion();
      }
    };
    React10.useEffect(() => {
      const key = Number(autoUpdateKey) || 0;
      if (key > lastAutoRef.current) {
        lastAutoRef.current = key;
        updateEngine();
        onAutoConsumed && onAutoConsumed();
      }
    }, [autoUpdateKey]);
    const logout = async () => {
      setLoggingOut(true);
      try {
        await rpc("auth:logout");
        notify("已退出哔哩哔哩登录");
        onRefreshAuth && onRefreshAuth();
        onRefreshSubs && onRefreshSubs();
      } catch (e) {
        notify(errText(e), "error");
      } finally {
        setLoggingOut(false);
      }
    };
    if (!draft) {
      return h10("div", { className: "dc-page" }, h10("div", { className: "dc-empty" }, h10(Spinner, { label: "正在加载设置…" })));
    }
    const loggedIn = !!(auth && auth.loggedIn);
    const proxyMode = draft.proxyMode || "system";
    const curVer = version && version.version ? version.version : "";
    const updText = (() => {
      if (!updRes) return "";
      if (updRes.notes == null) return "";
      if (typeof updRes.notes === "string") return updRes.notes;
      if (typeof updRes.notes === "object") return updRes.notes.zh || updRes.notes.body || updRes.notes.en || "";
      return String(updRes.notes);
    })();
    return h10(
      "div",
      { className: "dc-col", style: { gap: 12 } },
      h10("div", { className: "dc-h2" }, "设置"),
      h10(SegTabs, {
        value: tab,
        onChange: setTab,
        options: [
          { value: "sub", label: "订阅下载" },
          { value: "account", label: "账号管理" },
          { value: "net", label: "网络" },
          { value: "about", label: "更新" }
        ]
      }),
      tab === "sub" && h10(
        "div",
        { className: "dc-card dc-col", style: { gap: 10 } },
        h10("div", { className: "dc-h3" }, "订阅下载"),
        h10(
          Field,
          { label: "下载目录", hint: "留空使用默认目录（插件数据目录下的 downloads）。填写绝对路径即可自定义；目录必须可写，否则宿主会报错提示。" },
          h10("input", { className: "dc-input", value: draft.downloadDir || "", placeholder: "例如 D:\\Downloads\\捕梦网", onChange: (e) => put({ downloadDir: e.target.value }), spellCheck: false })
        ),
        h10(
          "div",
          { className: "dc-col", style: { gap: 4 } },
          h10(
            "label",
            { className: "dc-check" },
            h10("input", { type: "checkbox", checked: !!draft.subAutoCheck, onChange: (e) => put({ subAutoCheck: e.target.checked }) }),
            h10("span", null, "开启后台自动检测订阅更新")
          ),
          h10("span", { className: "dc-hint" }, "默认关闭。开启后会在启动后的一个检测间隔后开始逐个订阅串行检测；首次检测只建立基线，不会自动下载也不会提示；之后对新视频自动下载仅对在「订阅设置」中开启了「发现新视频自动下载」的订阅生效。")
        ),
        h10(
          Field,
          { label: "自动检测间隔（分钟）", hint: "范围 5–1440，默认 60。修改后需保存，后台定时器会立即按新间隔生效。" },
          h10("input", { className: "dc-input", type: "number", min: 5, max: 1440, step: 1, value: draft.subCheckInterval ?? 60, onChange: (e) => put({ subCheckInterval: e.target.value === "" ? "" : Number(e.target.value) }) })
        ),
        h10(
          "div",
          { className: "dc-row" },
          h10(Btn, { variant: "primary", onClick: saveSub, disabled: saving }, saving ? h10(Spinner, null) : "保存"),
          h10("span", { className: "dc-hint" }, "保存后立即生效。")
        )
      ),
      tab === "account" && h10(
        "div",
        { className: "dc-col", style: { gap: 12 } },
        h10(
          "div",
          { className: "dc-card dc-col", style: { gap: 10 } },
          h10("div", { className: "dc-h3" }, "哔哩哔哩账号"),
          h10(
            "div",
            { className: "dc-row", style: { gap: 10 } },
            loggedIn && auth && auth.face ? h10(Thumb, { src: auth.face, w: 56, hgt: 56, radius: 28 }) : null,
            h10(
              "div",
              { className: "dc-col dc-grow", style: { gap: 3 } },
              h10(
                "div",
                { className: "dc-row", style: { gap: 8 } },
                h10(Tag, { tone: loggedIn ? "ok" : null }, loggedIn ? "已登录" : "未登录"),
                loggedIn ? h10("span", { className: "dc-h2" }, auth && (auth.uname || auth.name) || "哔哩哔哩用户") : null,
                loggedIn && auth && auth.mid ? h10("span", { className: "dc-hint" }, `UID ${auth.mid}`) : null
              ),
              h10("div", { className: "dc-hint" }, loggedIn ? "登录态已保存在本机数据目录；可用于获取 B 站订阅、UP 主列表、视频解析与打标。" : "未登录时仍可解析与下载公开视频，但登录后才能获取充电专属视频、订阅列表与个人化信息。")
            )
          ),
          loggedIn ? h10(
            "div",
            { className: "dc-row" },
            h10(Btn, { onClick: () => setQrOpen(true) }, "重新扫码登录"),
            h10(Btn, { variant: "danger", onClick: logout, disabled: loggingOut }, loggingOut ? h10(Spinner, null) : "退出登录")
          ) : h10(
            "div",
            { className: "dc-row" },
            h10(Btn, { variant: "primary", onClick: () => setQrOpen(true) }, "扫码登录"),
            h10(Btn, { onClick: () => setCookieOpen(true) }, "导入浏览器 Cookie")
          ),
          h10("div", { className: "dc-hint" }, "浏览器 Cookie 导入适合无法扫码时使用；Cookie 只保存在本机，不会上传或同步。")
        ),
        h10(UgAccountCard, { notify, onChanged: () => {
          onRefreshSubs && onRefreshSubs();
        } })
      ),
      tab === "net" && h10(
        "div",
        { className: "dc-card dc-col", style: { gap: 10 } },
        h10("div", { className: "dc-h3" }, "网络"),
        h10(
          Field,
          { label: "代理模式", hint: "B 站相关请求固定直连，不受此代理设置影响；其他站点（YouTube / Hanime 等）按此设置走代理。" },
          h10(
            "select",
            { className: "dc-input dc-select", value: proxyMode, onChange: (e) => put({ proxyMode: e.target.value }) },
            h10("option", { value: "system" }, "跟随系统代理"),
            h10("option", { value: "direct" }, "直连（不使用代理）"),
            h10("option", { value: "custom" }, "自定义代理")
          )
        ),
        proxyMode === "custom" ? h10(
          Field,
          { label: "代理地址", hint: "例如 http://127.0.0.1:7890 或 socks5://127.0.0.1:1080" },
          h10("input", { className: "dc-input", value: draft.proxyUrl || "", placeholder: "http://127.0.0.1:7890", onChange: (e) => put({ proxyUrl: e.target.value }), spellCheck: false })
        ) : null,
        h10(
          Field,
          { label: "最大并行下载数", hint: "范围 1–10，默认 2。超过并行数的下载任务会排队等待。" },
          h10("input", { className: "dc-input", type: "number", min: 1, max: 10, step: 1, value: draft.concurrency ?? 2, onChange: (e) => put({ concurrency: e.target.value === "" ? "" : Number(e.target.value) }) })
        ),
        h10(
          Field,
          { label: "限速（KB/s）", hint: "0 或留空表示不限速；填写正数表示每个下载任务的最大速度。" },
          h10("input", { className: "dc-input", type: "number", min: 0, step: 1, value: draft.maxSpeed ?? 0, onChange: (e) => put({ maxSpeed: e.target.value === "" ? 0 : Number(e.target.value) }) })
        ),
        h10(
          "div",
          { className: "dc-row" },
          h10(Btn, { variant: "primary", onClick: saveNet, disabled: saving }, saving ? h10(Spinner, null) : "保存"),
          h10(Btn, { onClick: testProxy, disabled: testing }, testing ? h10(Spinner, { label: "测试中" }) : "测试连接"),
          h10("span", { className: "dc-hint" }, "测试会分别请求 B 站与 YouTube，并显示实际使用的代理。")
        ),
        testRes ? h10(
          "div",
          { className: "dc-card dc-col", style: { gap: 6, background: "var(--dc-fill)" } },
          testRes.error ? h10(Notice, { tone: "error" }, testRes.error) : null,
          testRes.proxy != null ? h10("div", { className: "dc-hint" }, `实际代理：${testRes.proxy || "（无，直连）"}`) : null,
          testRes.bilibili ? h10(
            "div",
            { className: "dc-row", style: { gap: 8 } },
            h10(Tag, { tone: testRes.bilibili.ok ? "ok" : "danger" }, "哔哩哔哩"),
            h10("span", { className: "dc-hint" }, testRes.bilibili.ok ? `连通 · ${testRes.bilibili.ms != null ? `${testRes.bilibili.ms} ms` : "耗时未知"}` : `不可达 · ${testRes.bilibili.error || "请求失败"}`)
          ) : null,
          testRes.youtube ? h10(
            "div",
            { className: "dc-row", style: { gap: 8 } },
            h10(Tag, { tone: testRes.youtube.ok ? "ok" : "danger" }, "YouTube"),
            h10("span", { className: "dc-hint" }, testRes.youtube.ok ? `连通 · ${testRes.youtube.ms != null ? `${testRes.youtube.ms} ms` : "耗时未知"}` : `不可达 · ${testRes.youtube.error || "请求失败"}`)
          ) : null,
          !testRes.bilibili && !testRes.youtube && !testRes.error ? h10("div", { className: "dc-hint" }, "测试已完成。") : null
        ) : null
      ),
      tab === "about" && h10(
        "div",
        { className: "dc-col", style: { gap: 12 } },
        h10(
          "div",
          { className: "dc-card dc-col", style: { gap: 8 } },
          h10("div", { className: "dc-h3" }, "更新"),
          h10(
            "div",
            { className: "dc-row", style: { gap: 8 } },
            h10("span", { className: "dc-hint" }, "当前插件版本"),
            h10("span", { style: { fontWeight: 600 } }, `v${curVer || "—"}`),
            h10("span", { className: "dc-grow" }),
            h10(Btn, { size: "sm", onClick: checkUpdate, disabled: checking }, checking ? h10(Spinner, { label: "检查中" }) : "检查更新")
          ),
          h10("div", { className: "dc-hint" }, "插件本身通过 DSH 插件管理器 / 安装源升级（GitHub 仓库：charlotte-lxy/dsh-dreamcatcher）。这里的「检查更新」查询最新发布版本；下载、流媒体解析依赖插件自带的下载引擎，可在下方单独更新。"),
          updErr ? h10(Notice, { tone: "error" }, updErr) : null,
          updRes ? updRes.error ? h10(Notice, { tone: "error" }, updRes.error) : updRes.hasUpdate || updRes.latest && curVer && updRes.latest !== curVer && updRes.latest !== `v${curVer}` ? h10(
            "div",
            { className: "dc-col", style: { gap: 6 } },
            h10(Notice, { tone: "warn" }, `发现新版本：v${String(updRes.latest || "").replace(/^v/, "")}（当前 v${updRes.current || curVer}）。请通过 DSH 插件管理器更新插件，或从 GitHub Releases 重新安装。`),
            updText ? h10("div", { className: "dc-hint", style: { whiteSpace: "pre-wrap", maxHeight: 160, overflow: "auto" } }, updText) : null,
            updRes.url ? h10("a", { href: updRes.url, target: "_blank", rel: "noreferrer", style: { color: "var(--dc-brand)", fontSize: 12.5 } }, "打开发布页面") : null
          ) : h10("div", { className: "dc-hint" }, `已是最新版本（v${updRes.current || curVer || "—"}）${updRes.latest ? `，最新发布 v${String(updRes.latest).replace(/^v/, "")}` : ""}。`) : null
        ),
        h10(
          "div",
          { className: "dc-card dc-col", style: { gap: 8 } },
          h10("div", { className: "dc-h3" }, "下载引擎（yt-dlp / ffmpeg）"),
          h10("div", { className: "dc-hint" }, "流媒体解析与下载依赖插件数据目录下的 yt-dlp 与 ffmpeg。点击「更新下载引擎」会从 GitHub 检查并更新 yt-dlp（以及替换缺失的 ffmpeg）；首次使用若引擎不存在也会自动补齐，需联网下载。"),
          h10(
            "div",
            { className: "dc-row" },
            h10(Btn, { onClick: updateEngine, disabled: engineBusy }, engineBusy ? h10(Spinner, { label: "更新中，可能需要几分钟" }) : "更新下载引擎")
          ),
          engineBusy && engineProg ? engineProgressView(engineProg) : null,
          engineRes ? engineRes.ok === false ? h10(Notice, { tone: "error" }, `下载引擎更新失败：${engineRes.error || engineRes.message || "未知错误"}`) : h10(Notice, { tone: "ok" }, `${engineRes.message || "下载引擎已是最新或更新完成"}${engineRes.version ? `（yt-dlp ${engineRes.version}）` : ""}${engineRes.ffmpeg === false ? "；ffmpeg 不可用" : ""}`) : null
        )
      ),
      qrOpen ? h10(QRDialog, { notify, onClose: () => setQrOpen(false), onLoggedIn: () => {
        onRefreshAuth && onRefreshAuth();
      } }) : null,
      cookieOpen ? h10(CookieDialog, { notify, onClose: () => setCookieOpen(false), onLoggedIn: () => {
        onRefreshAuth && onRefreshAuth();
      } }) : null
    );
  }

  // src/client/App.jsx
  var h11 = React11.createElement;
  var NAV = [
    { id: "fetch", label: "资源获取" },
    { id: "subs", label: "订阅" },
    { id: "files", label: "资源管理" },
    { id: "cloud", label: "云文件" },
    { id: "filetags", label: "共享标签" },
    { id: "settings", label: "设置" }
  ];
  function loadUi(key, fallback) {
    try {
      const v = window.localStorage.getItem(key);
      return v == null ? fallback : v;
    } catch {
      return fallback;
    }
  }
  function saveUi(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
    }
  }
  function App() {
    const [nav, setNavState] = React11.useState(() => {
      const saved = loadUi("dc.ui.nav.v1", "fetch");
      return NAV.some((n) => n.id === saved) ? saved : "fetch";
    });
    const setNav = React11.useCallback((id) => {
      setNavState(id);
      saveUi("dc.ui.nav.v1", id);
    }, []);
    const [fetchMode, setFetchModeState] = React11.useState(() => loadUi("dc.ui.fetchmode.v1", "single") === "up" ? "up" : "single");
    const setFetchMode = React11.useCallback((m) => {
      const v = m === "up" ? "up" : "single";
      setFetchModeState(v);
      saveUi("dc.ui.fetchmode.v1", v);
    }, []);
    const [booting, setBooting] = React11.useState(true);
    const [bootErr, setBootErr] = React11.useState("");
    const [settings, setSettings] = React11.useState(null);
    const [tasks, setTasks] = React11.useState([]);
    const [subs, setSubs] = React11.useState([]);
    const [uploads, setUploads] = React11.useState([]);
    const [uploadProg, setUploadProg] = React11.useState(null);
    const [fileVersion, setFileVersion] = React11.useState(0);
    const [version, setVersion] = React11.useState(null);
    const [auth, setAuth] = React11.useState({ loggedIn: false });
    const [toast, setToast] = React11.useState(null);
    const [dialog, setDialog] = React11.useState(null);
    const [subSettingsKey, setSubSettingsKey] = React11.useState(null);
    const [settingsTab, setSettingsTab] = React11.useState("sub");
    const [engineProg, setEngineProg] = React11.useState(null);
    const [engineAutoKey, setEngineAutoKey] = React11.useState(0);
    const [enginePrompt, setEnginePrompt] = React11.useState(false);
    const enginePrompted = React11.useRef(false);
    const toastTimer = React11.useRef(0);
    const notify = React11.useCallback((message, kind) => {
      setToast({ message, kind: kind || "info" });
      clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), kind === "error" ? 5e3 : 3200);
    }, []);
    const reloadSubs = React11.useCallback(async () => {
      try {
        const list = await rpc("subs:list");
        setSubs(Array.isArray(list) ? list : []);
      } catch (e) {
        notify(errText(e), "error");
      }
    }, [notify]);
    const refreshUploads = React11.useCallback(async () => {
      try {
        const list = await rpc("uploads:list");
        setUploads(Array.isArray(list) ? list : []);
      } catch {
      }
    }, []);
    const refreshAuth = React11.useCallback(async () => {
      try {
        const st = await rpc("auth:status");
        setAuth(st && typeof st === "object" ? st : { loggedIn: false });
      } catch {
      }
    }, []);
    const refreshVersion = React11.useCallback(async () => {
      try {
        const v = await rpc("app:version");
        if (v) setVersion(v);
      } catch {
      }
    }, []);
    React11.useEffect(() => {
      let alive = true;
      const load = async () => {
        const mediaP = rpc("media:base").then((r) => {
          setMediaBase(r && r.base || "");
        }).catch(() => {
          setMediaBase("");
        });
        const [, s, t, sb, v, up] = await Promise.allSettled([
          mediaP,
          rpc("settings:get"),
          rpc("tasks:list"),
          rpc("subs:list"),
          rpc("app:version"),
          rpc("uploads:list")
        ]);
        if (!alive) return;
        if (s.status === "fulfilled") setSettings(s.value);
        if (t.status === "fulfilled") setTasks(Array.isArray(t.value) ? t.value : []);
        if (sb.status === "fulfilled") setSubs(Array.isArray(sb.value) ? sb.value : []);
        if (v.status === "fulfilled") {
          setVersion(v.value);
          const eng = v.value && v.value.engines;
          if (eng && (eng.ytdlp === false || eng.ffmpeg === false) && !enginePrompted.current) {
            enginePrompted.current = true;
            setEnginePrompt(true);
          }
        }
        if (up.status === "fulfilled") setUploads(Array.isArray(up.value) ? up.value : []);
        if (s.status === "rejected") setBootErr(errText(s.reason));
        setBooting(false);
      };
      load();
      refreshAuth();
      const off = subscribeEvents((channel, args) => {
        if (channel === "tasks") setTasks(Array.isArray(args) ? args : []);
        else if (channel === "subs") setSubs(Array.isArray(args) ? args : []);
        else if (channel === "upload:history") setUploads(Array.isArray(args) ? args : []);
        else if (channel === "upload:progress" && args) setUploadProg(args);
        else if (channel === "files:changed") setFileVersion((v) => v + 1);
        else if (channel === "engine:progress" && args) {
          setEngineProg(args);
          if (args.phase === "complete" || args.phase === "error") {
            rpc("app:version").then((v) => {
              if (v) setVersion(v);
            }).catch(() => {
            });
          }
        } else if (channel === "subs:auto") {
          const found = args && args.found || [];
          if (found.length) {
            const n = found.reduce((a, f) => a + (f.fresh && f.fresh.length || 0), 0);
            notify(`订阅更新：${found.map((f) => f.name).slice(0, 3).join("、")}${found.length > 3 ? " 等" : ""} 共 ${n} 个新视频`);
          }
        } else if (channel === "auto:tag" && args) {
          notify(`一键打标完成：新增标签 ${args.tagged || 0} 个，已有跳过 ${args.already || 0} 个，无法识别 ${args.unrecognized || 0} 个`);
        }
      });
      return () => {
        alive = false;
        off();
        clearTimeout(toastTimer.current);
      };
    }, [notify, refreshAuth]);
    const running = tasks.filter((t) => t.status === "downloading");
    const queued = tasks.filter((t) => t.status === "queued");
    const totalSpeed = running.reduce((a, t) => a + (Number(t.speed) || 0), 0);
    const uploadingNow = !!(uploadProg && (uploadProg.phase === "start" || uploadProg.phase === "chunk"));
    const uploadPercent = uploadProg && Number(uploadProg.total) > 0 ? Math.min(100, Math.round((Number(uploadProg.done) || 0) / Number(uploadProg.total) * 100)) : 0;
    const busy = !!(running.length || queued.length || uploadingNow);
    const subSettings = subSettingsKey ? subs.find((s) => s.key === subSettingsKey) || null : null;
    const filesTick = React11.useMemo(() => `${tasks.filter((t) => t.status === "done").length}:${fileVersion}`, [tasks, fileVersion]);
    const doneTick = React11.useMemo(() => tasks.filter((t) => t.status === "done" || t.status === "failed" || t.status === "canceled" || t.status === "interrupted").length, [tasks]);
    const openEngineUpdate = () => {
      setEnginePrompt(false);
      setSettingsTab("about");
      setNav("settings");
      setEngineAutoKey((k) => k + 1);
    };
    return h11(
      React11.Fragment,
      null,
      h11(
        "div",
        { className: "dc-top" },
        h11("span", { className: "dc-logo" }, h11(DreamCatcherIcon, { size: 20 })),
        h11("span", { className: "dc-title" }, "捕梦网"),
        version && version.version ? h11("span", { className: "dc-ver" }, `v${version.version}`) : null,
        h11("span", { className: "dc-top-spacer" }),
        h11(
          "span",
          { className: "dc-state", title: "当前下载状态" },
          h11("span", { className: `dc-state-dot${busy ? " is-busy" : ""}` }),
          running.length ? `下载中 ${running.length} 个${queued.length ? ` · 排队 ${queued.length}` : ""}${totalSpeed ? ` · ${fmtSpeed(totalSpeed)}` : ""}` : queued.length ? `排队 ${queued.length} 个` : uploadingNow ? `上传中 ${uploadPercent}%` : "空闲",
          uploadingNow && running.length ? ` · 上传 ${uploadPercent}%` : null
        ),
        h11(
          "button",
          { type: "button", className: "dc-badge-btn", onClick: () => setDialog("tasks"), title: "查看下载与上传任务列表" },
          "任务列表",
          h11("span", { className: `dc-badge-num${busy ? " is-on" : ""}` }, tasks.length + (uploadingNow ? 1 : 0))
        )
      ),
      h11(
        "div",
        { className: "dc-nav", role: "tablist" },
        NAV.map((n) => h11("button", {
          key: n.id,
          type: "button",
          role: "tab",
          "aria-selected": nav === n.id,
          className: `dc-nav-btn${nav === n.id ? " is-active" : ""}`,
          onClick: () => setNav(n.id)
        }, n.label))
      ),
      h11(
        "div",
        { className: "dc-content" },
        booting ? h11("div", { className: "dc-page" }, h11("div", { className: "dc-empty" }, h11(Spinner, { label: "正在连接捕梦网宿主…" }))) : bootErr ? h11(
          "div",
          { className: "dc-page" },
          h11(Notice, { tone: "error" }, `无法连接插件宿主：${bootErr}`),
          h11("div", { className: "dc-row" }, h11(Btn, { onClick: () => window.location.reload() }, "重新加载"))
        ) : h11(
          React11.Fragment,
          null,
          nav === "fetch" && h11(FetchPage, { settings, tasks, notify, auth, mode: fetchMode, onModeChange: setFetchMode }),
          nav === "subs" && h11(SubsPage, { subs, settings, notify, auth, reloadSubs, doneTick, tasks, onOpenSettings: (key) => {
            setSubSettingsKey(key);
            setDialog("subSettings");
          } }),
          nav === "files" && h11(FilesPage, { notify, filesTick }),
          nav === "cloud" && h11(CloudFiles, { notify }),
          nav === "filetags" && h11(FileTagsPage, { notify }),
          nav === "settings" && h11(SettingsPage, {
            settings,
            version,
            auth,
            notify,
            onSettingsChanged: setSettings,
            onRefreshAuth: refreshAuth,
            onRefreshSubs: reloadSubs,
            tab: settingsTab,
            onTabChange: setSettingsTab,
            engineProg,
            autoUpdateKey: engineAutoKey,
            onRefreshVersion: refreshVersion,
            onAutoConsumed: () => setEngineAutoKey(0),
            onTitleChange: () => {
            }
          })
        )
      ),
      toast ? h11("div", { className: `dc-toast${toast.kind === "error" ? " dc-toast-error" : ""}`, role: "status" }, toast.message) : null,
      dialog === "tasks" && h11(TasksDialog, {
        tasks,
        uploads,
        uploadProg,
        notify,
        onClose: () => setDialog(null),
        onUploadsChanged: () => {
          refreshUploads();
          reloadSubs();
        }
      }),
      dialog === "subSettings" && subSettings && h11(SubSettingsDialog, {
        sub: subSettings,
        notify,
        onClose: () => setDialog(null),
        onSaved: () => {
          reloadSubs();
        }
      }),
      enginePrompt && version && version.engines ? h11(
        Modal,
        {
          title: "未检测到下载引擎",
          onClose: () => setEnginePrompt(false),
          footer: h11(
            React11.Fragment,
            null,
            h11(Btn, { onClick: () => setEnginePrompt(false) }, "稍后再说"),
            h11(Btn, { variant: "primary", onClick: openEngineUpdate }, "一键下载并前往设置")
          )
        },
        h11(
          "div",
          { className: "dc-col", style: { gap: 10 } },
          h11("div", null, "捕梦网需要 yt-dlp 与 ffmpeg 才能解析和下载视频，当前尚未安装："),
          h11(
            "div",
            { className: "dc-row", style: { gap: 6, flexWrap: "wrap" } },
            version.engines.ytdlp === false ? h11(Tag, { tone: "warn" }, "yt-dlp 未安装") : null,
            version.engines.ffmpeg === false ? h11(Tag, { tone: "warn" }, "ffmpeg 未安装") : null
          ),
          h11("div", { className: "dc-hint" }, "点击「一键下载并前往设置」会打开「设置 → 更新」并自动开始下载（需联网，首次约 240 MB）；下载进度会显示在更新卡片中。")
        )
      ) : null
    );
  }

  // src/client/styles.js
  var CSS = `
.dc-root{--dc-bg:var(--dsw-alias-bg-layer-1,transparent);--dc-bg2:var(--dsw-alias-bg-layer-2,var(--dsw-alias-bg-layer-1,#2c2c2e));--dc-border:var(--dsw-alias-border-l2,rgba(128,128,128,.28));--dc-border-soft:var(--dsw-alias-border-l1,rgba(128,128,128,.16));--dc-text:var(--dsw-alias-label-primary,#1f2328);--dc-sub:var(--dsw-alias-label-secondary,#6b7280);--dc-brand:var(--dsw-alias-brand-primary,#4d6bfe);--dc-hover:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12));--dc-fill:rgba(128,128,128,.1);--dc-fill2:rgba(128,128,128,.16);--dc-mask:var(--dsw-alias-bg-mask-3,rgba(0,0,0,.45));--dc-on-brand:#fff;position:relative;display:flex;flex-direction:column;box-sizing:border-box;height:100%;min-height:0;width:100%;overflow:hidden;color:var(--dc-text);font:inherit;font-size:13.5px;line-height:1.5;background:transparent}
.dc-root *{box-sizing:border-box}
.dc-root :where(button){font:inherit;color:var(--dc-text)}
body[data-ds-dark-theme] .dc-root,[data-ds-dark-theme] .dc-root{--dc-on-brand:#111214}
.dc-top{flex:none;display:flex;align-items:center;gap:10px;padding:9px 18px;min-height:46px;border-bottom:1px solid var(--dc-border-soft);background:var(--dc-bg)}
.dc-top .dc-logo{color:var(--dc-brand)}
.dc-title{font-size:15px;font-weight:700;letter-spacing:.04em}
.dc-ver{font-size:11px;color:var(--dc-sub);padding:1px 6px;border:1px solid var(--dc-border-soft);border-radius:99px}
.dc-top-spacer{flex:1 1 auto}
.dc-state{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--dc-sub);white-space:nowrap}
.dc-state-dot{width:7px;height:7px;border-radius:50%;background:#34c759;display:inline-block}
.dc-state-dot.is-busy{background:var(--dc-brand);animation:dcpulse 1.2s ease-in-out infinite}
@keyframes dcpulse{0%,100%{opacity:1}50%{opacity:.35}}
.dc-badge-btn{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--dc-border-soft);background:transparent;border-radius:8px;padding:4px 10px;cursor:pointer;font-size:12px;white-space:nowrap}
.dc-badge-btn:hover{background:var(--dc-hover)}
.dc-badge-num{min-width:18px;height:18px;line-height:18px;text-align:center;border-radius:99px;background:var(--dc-fill2);font-size:11px;padding:0 4px}
.dc-badge-num.is-on{background:var(--dc-brand);color:var(--dc-on-brand)}
.dc-nav{flex:none;display:flex;gap:2px;padding:0 18px;border-bottom:1px solid var(--dc-border-soft);background:var(--dc-bg)}
.dc-nav-btn{border:0;background:transparent;padding:9px 14px 8px;font-size:13.5px;cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-1px;color:var(--dc-sub);white-space:nowrap}
.dc-nav-btn:hover{color:var(--dc-text)}
.dc-nav-btn.is-active{color:var(--dc-brand);border-bottom-color:var(--dc-brand);font-weight:600}
.dc-content{flex:1 1 auto;min-height:0;overflow:auto;padding:16px 18px 48px}
.dc-page{max-width:980px;margin:0 auto;display:flex;flex-direction:column;gap:12px}
.dc-h2{margin:0;font-size:14px;font-weight:700}
.dc-h3{margin:0;font-size:13.5px;font-weight:600}
.dc-small{font-size:12px}
.dc-muted{color:var(--dc-sub)}
.dc-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dc-nowrap{flex-wrap:nowrap}
.dc-row-nowrap{display:flex;align-items:center;gap:8px;flex-wrap:nowrap}
.dc-grow{flex:1 1 auto;min-width:0}
.dc-col{display:flex;flex-direction:column;gap:8px}
.dc-card{border:1px solid var(--dc-border-soft);border-radius:10px;padding:12px 14px;background:var(--dc-bg)}
.dc-card-head{display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap}
.dc-divider{height:1px;background:var(--dc-border-soft);margin:10px 0}
.dc-input{width:100%;border:1px solid var(--dc-border);border-radius:7px;padding:6px 9px;background:var(--dc-bg);color:var(--dc-text);font:inherit;font-size:13px;outline:none;min-width:0}
.dc-input::placeholder{color:var(--dc-sub);opacity:.75}
.dc-input:focus{border-color:var(--dc-brand)}
.dc-input:disabled{opacity:.55;cursor:not-allowed}
.dc-select{-webkit-appearance:auto;appearance:auto;cursor:pointer}
.dc-textarea{resize:vertical;min-height:64px;font-family:var(--dsw-font-mono,ui-monospace,Consolas,monospace);font-size:12px}
.dc-field{display:flex;flex-direction:column;gap:4px;align-items:stretch;min-width:0}
.dc-field-label{font-size:12px;color:var(--dc-sub)}
.dc-field-inline{flex-direction:row;align-items:center;gap:8px}
.dc-field-inline .dc-field-label{flex:none;min-width:72px}
.dc-field-ctl{min-width:0}
.dc-hint{font-size:11.5px;color:var(--dc-sub);line-height:1.45}
.dc-check{display:inline-flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;user-select:none}
.dc-check input{margin:0;accent-color:var(--dc-brand)}
.dc-disabled{opacity:.5;cursor:not-allowed}
.dc-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;border:1px solid var(--dc-border);background:var(--dc-bg);border-radius:7px;padding:5px 12px;font-size:12.5px;cursor:pointer;white-space:nowrap;line-height:1.5;color:var(--dc-text)}
.dc-btn:hover:not(:disabled){background:var(--dc-hover)}
.dc-btn:disabled{opacity:.5;cursor:not-allowed}
.dc-btn-primary{background:var(--dc-brand);border-color:var(--dc-brand);color:var(--dc-on-brand)}
.dc-btn-primary:hover:not(:disabled){background:var(--dc-brand);opacity:.88}
.dc-btn-danger{color:#e5484d;border-color:rgba(229,72,77,.5);background:transparent}
.dc-btn-danger:hover:not(:disabled){background:rgba(229,72,77,.12)}
.dc-btn-ghost{border-color:transparent;background:transparent;padding:4px 8px}
.dc-btn-ghost:hover:not(:disabled){background:var(--dc-hover)}
.dc-btn-sm{padding:2px 9px;font-size:12px;border-radius:6px}
.dc-seg{display:inline-flex;padding:2px;gap:2px;border-radius:8px;background:var(--dc-fill);align-self:flex-start}
.dc-seg-sm .dc-seg-btn{padding:2px 9px;font-size:12px}
.dc-seg-btn{border:0;background:transparent;padding:4px 12px;border-radius:6px;cursor:pointer;font-size:12.5px;color:var(--dc-sub);white-space:nowrap}
.dc-seg-btn.is-active{background:var(--dc-brand);color:var(--dc-on-brand);font-weight:600}
.dc-seg-count{margin-left:5px;font-size:11px;opacity:.8}
.dc-tag{display:inline-flex;align-items:center;font-size:11px;line-height:16px;padding:0 6px;border-radius:4px;background:var(--dc-fill2);color:var(--dc-text);white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.dc-tag-brand{background:rgba(77,107,254,.16);color:var(--dc-brand)}
.dc-tag-warn{background:rgba(217,119,6,.16);color:#c2710c}
.dc-tag-ok{background:rgba(52,199,89,.16);color:#248a3d}
.dc-tag-danger{background:rgba(229,72,77,.16);color:#d93a41}
.dc-tag-pink{background:rgba(236,72,153,.15);color:#d63d84}
.dc-thumb{display:block;object-fit:cover;background:var(--dc-fill);flex:none;border-radius:4px}
.dc-thumb-empty{display:flex;align-items:center;justify-content:center;font-size:11px;color:var(--dc-sub)}
.dc-item{display:flex;align-items:center;gap:10px;padding:7px 8px;border-radius:8px;border:1px solid transparent}
.dc-item:hover{background:var(--dc-hover)}
.dc-item + .dc-item{border-top:1px solid var(--dc-border-soft);border-radius:0}
.dc-item-title{font-weight:500;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-break:break-word}
.dc-item-sub{font-size:11.5px;color:var(--dc-sub);display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:2px}
.dc-empty{padding:22px 12px;text-align:center;color:var(--dc-sub);font-size:12.5px}
.dc-notice{border:1px solid var(--dc-border-soft);background:var(--dc-fill);border-radius:8px;padding:7px 10px;font-size:12.5px;line-height:1.5}
.dc-notice-warn{border-color:rgba(217,119,6,.4);background:rgba(217,119,6,.1)}
.dc-notice-error{border-color:rgba(229,72,77,.45);background:rgba(229,72,77,.1)}
.dc-notice-ok{border-color:rgba(52,199,89,.4);background:rgba(52,199,89,.1)}
.dc-spinner-wrap{display:inline-flex;align-items:center;gap:6px;color:var(--dc-sub);font-size:12.5px}
.dc-spinner{width:13px;height:13px;border:2px solid var(--dc-fill2);border-top-color:var(--dc-brand);border-radius:50%;display:inline-block;animation:dcspin .7s linear infinite;flex:none}
@keyframes dcspin{to{transform:rotate(360deg)}}
.dc-progress{height:5px;border-radius:99px;background:var(--dc-fill2);overflow:hidden;width:100%}
.dc-progress-fill{height:100%;border-radius:99px;background:var(--dc-brand);transition:width .25s linear}
.dc-progress-done{background:#34c759}
.dc-progress-fail{background:#e5484d}
.dc-modal-mask{position:absolute;inset:0;z-index:60;background:var(--dc-mask);display:flex;align-items:center;justify-content:center;padding:20px}
.dc-modal{width:100%;max-height:100%;display:flex;flex-direction:column;background:var(--dc-bg2);border:1px solid var(--dc-border);border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.28);overflow:hidden}
.dc-modal-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 16px;border-bottom:1px solid var(--dc-border-soft)}
.dc-modal-title{font-weight:700;font-size:14px}
.dc-x{border:0;background:transparent;cursor:pointer;font-size:13px;color:var(--dc-sub);padding:2px 6px;border-radius:6px}
.dc-x:hover{background:var(--dc-hover)}
.dc-modal-body{flex:1 1 auto;min-height:0;overflow:auto;padding:14px 16px}
.dc-modal-foot{flex:none;display:flex;justify-content:flex-end;gap:8px;padding:10px 16px;border-top:1px solid var(--dc-border-soft)}
.dc-toast{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);z-index:80;max-width:82%;background:var(--dc-bg2);border:1px solid var(--dc-border);border-radius:8px;padding:7px 14px;font-size:12.5px;box-shadow:0 6px 22px rgba(0,0,0,.22);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dc-toast-error{border-color:rgba(229,72,77,.55);color:#e5484d}
.dc-filters{display:flex;align-items:flex-end;gap:12px;flex-wrap:wrap}
.dc-filters .dc-field{width:auto}
.dc-filters .dc-input{width:120px}
.dc-tags{display:flex;gap:4px;flex-wrap:wrap;align-items:center}
.dc-file-row{display:flex;align-items:center;gap:10px;padding:8px 6px;border-bottom:1px solid var(--dc-border-soft)}
.dc-file-row:last-child{border-bottom:0}
.dc-file-name{font-weight:500;word-break:break-all}
.dc-w-110{width:110px;flex:none}
.dc-w-90{width:90px;flex:none}
.dc-w-70{width:70px;flex:none}
.dc-w-60{width:60px;flex:none}
.dc-pop{animation:dcpop .14s ease-out}
@keyframes dcpop{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
.dc-gray-bar{height:28px}
.dc-kv{display:inline-flex;gap:6px;align-items:center;font-size:12px;color:var(--dc-sub)}
.dc-kv-v{color:var(--dc-text)}
.dc-scroll-x{overflow-x:auto}
.dc-history-list{display:flex;flex-direction:column;max-height:320px;overflow-y:auto;margin-top:4px}
.dc-history-item{display:flex;align-items:center;gap:8px;padding:4px 0}
.dc-history-item + .dc-history-item{border-top:1px solid var(--dc-border-soft)}
.dc-history-link{flex:1;min-width:0;display:flex;align-items:center;gap:10px;text-align:left;border:0;background:transparent;padding:6px;border-radius:6px;cursor:pointer;color:var(--dc-text);font-size:12.5px}
.dc-history-link:hover{background:var(--dc-hover)}
.dc-history-info{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.dc-history-title{display:block;font-size:13px;font-weight:600;color:var(--dc-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dc-history-link:hover .dc-history-title{color:var(--dc-brand)}
.dc-history-sub{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:11.5px;color:var(--dc-sub)}
.dc-history-bv{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dc-sub)}
.dc-cloud-entry{display:flex;align-items:center;gap:10px;width:100%;text-align:left;cursor:pointer;border:0;background:transparent;color:var(--dc-text);padding:8px 10px;border-radius:6px;font:inherit;font-size:13px}
.dc-cloud-entry:hover{background:var(--dc-hover)}
.dc-cloud-entry + .dc-cloud-entry{border-top:1px solid var(--dc-border-soft)}
.dc-cloud-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dc-cf-crumbs{display:flex;align-items:center;flex-wrap:wrap;gap:2px;min-width:0}
.dc-cf-crumb{border:0;background:transparent;cursor:pointer;color:var(--dc-text);font:inherit;font-size:12.5px;padding:3px 6px;border-radius:5px;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dc-cf-crumb:hover{background:var(--dc-hover);color:var(--dc-brand)}
.dc-cf-crumb:disabled{cursor:default;opacity:.6}
.dc-cf-search{width:220px;flex:none}
.dc-cf-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;margin-top:10px}
.dc-cf-tile{display:flex;flex-direction:column;gap:6px;min-width:0;text-align:left;cursor:pointer;padding:8px;border:1px solid var(--dc-border-soft);border-radius:8px;background:var(--dc-bg);color:var(--dc-text);font:inherit}
.dc-cf-tile:hover{border-color:var(--dc-border);background:var(--dc-hover)}
.dc-cf-thumb-wrap{position:relative;width:100%;aspect-ratio:16/10;border-radius:6px;overflow:hidden;background:var(--dc-fill);display:flex;align-items:center;justify-content:center}
.dc-cf-thumb{width:100%;height:100%;object-fit:cover;display:block;background:var(--dc-fill)}
.dc-cf-thumb-icon{font-size:30px;display:flex;align-items:center;justify-content:center;background:transparent}
.dc-cf-thumb-pending{background:var(--dc-fill);opacity:.55}
.dc-cf-folder-icon{font-size:38px}
.dc-cf-play{position:absolute;right:8px;bottom:8px;width:26px;height:26px;border-radius:50%;background:rgba(0,0,0,.55);color:#fff;font-size:11px;line-height:26px;text-align:center;pointer-events:none}
.dc-cf-tile-name{font-size:12.5px;font-weight:500;word-break:break-all;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.4}
.dc-cf-tile-sub{display:flex;gap:6px;flex-wrap:wrap;font-size:11.5px;color:var(--dc-sub)}
.dc-cf-viewer-media{width:100%;max-height:64vh;background:#000;border-radius:8px;display:block}
.dc-cf-viewer-img{max-width:100%;max-height:68vh;display:block;margin:0 auto;border-radius:6px;object-fit:contain;background:var(--dc-fill)}
.dc-cf-audio{display:flex;flex-direction:column;align-items:center;gap:10px;padding:18px 8px;border:1px solid var(--dc-border-soft);border-radius:8px;background:var(--dc-bg)}
.dc-cf-audio-icon{font-size:40px}
.dc-cf-audio-name{font-weight:600;word-break:break-all;text-align:center}
.dc-cf-layout{display:flex;align-items:flex-start;gap:16px;position:relative;margin-right:-18px;min-height:calc(100vh - 140px)}
.dc-cf-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:10px}
.dc-cf-side{flex:0 0 340px;width:340px;position:sticky;top:0;align-self:stretch;max-height:calc(100vh - 120px);overflow:auto;border:0;border-left:1px solid var(--dc-border);border-radius:0;background:var(--dc-bg);box-shadow:none;padding:6px 18px 24px 18px;display:flex;flex-direction:column;gap:16px;z-index:1}
.dc-cf-tile.is-selected{border-color:var(--dc-brand);box-shadow:0 0 0 1px var(--dc-brand) inset;background:var(--dc-hover)}
.dc-cf-side-head{display:flex;align-items:flex-start;gap:6px}
.dc-cf-side-title{font-weight:700;font-size:14px;word-break:break-all;flex:1;min-width:0}
.dc-cf-side-open,.dc-cf-side-close{border:1px solid var(--dc-border-soft);background:transparent;cursor:pointer;color:var(--dc-text);border-radius:6px;padding:3px 8px;font:inherit;font-size:12px;flex:none;line-height:1.4}
.dc-cf-side-open:hover,.dc-cf-side-close:hover{background:var(--dc-hover);color:var(--dc-brand)}
.dc-cf-side-close{padding:3px 7px}
.dc-cf-side-sec{border-top:1px solid var(--dc-border-soft);padding-top:12px;display:flex;flex-direction:column;gap:8px}
.dc-cf-side-head + .dc-cf-side-sec{border-top:0;padding-top:0}
.dc-cf-sec-title{font-size:12.5px;font-weight:700;letter-spacing:.03em;color:var(--dc-sub)}
.dc-cf-facts{display:grid;grid-template-columns:72px minmax(0,1fr);gap:4px 10px;margin:0;font-size:12px}
.dc-cf-fact{display:contents}
.dc-cf-facts dt{color:var(--dc-sub)}
.dc-cf-facts dd{margin:0;word-break:break-all}
.dc-cf-chips{display:flex;flex-wrap:wrap;gap:6px}
.dc-cf-chip{display:inline-flex;align-items:center;gap:6px;padding:2px 4px 2px 8px;border-radius:99px;background:var(--dc-fill);font-size:12px;max-width:100%}
.dc-cf-chip-dot{width:8px;height:8px;border-radius:50%;flex:none;display:inline-block}
.dc-cf-chip-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dc-cf-chip-x{border:0;background:transparent;cursor:pointer;padding:0 2px;font-size:13px;line-height:1;opacity:0;transition:opacity .12s;color:var(--dc-sub)}
.dc-cf-chip:hover .dc-cf-chip-x,.dc-cf-chip-x:focus-visible{opacity:1}
.dc-cf-chip-x:hover{color:#ef4444}
.dc-cf-taglist{display:flex;flex-direction:column;gap:2px;max-height:180px;overflow:auto;border:1px solid var(--dc-border-soft);border-radius:8px;padding:4px}
.dc-cf-tagopt{display:flex;align-items:center;gap:8px;border:0;background:transparent;cursor:pointer;text-align:left;padding:5px 8px;border-radius:6px;font-size:12.5px;width:100%;color:var(--dc-text);font-family:inherit}
.dc-cf-tagopt:hover{background:var(--dc-hover)}
.dc-cf-tagopt:disabled{cursor:default;opacity:.6}
.dc-cf-tagopt-new{color:var(--dc-brand);font-weight:600}
.dc-cf-tagopt-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dc-cf-taggrp{display:flex;flex-direction:column;gap:3px;padding:2px 0}
.dc-cf-taggrp-name{display:flex;align-items:center;gap:5px;font-size:11px;font-weight:600;color:var(--dc-sub);letter-spacing:.03em;padding:2px 6px;line-height:1.6;word-break:break-all}
.dc-cf-taggrp-items{display:flex;flex-wrap:wrap;gap:4px}
.dc-cf-taggrp-items .dc-cf-tagopt{width:auto;max-width:100%;padding:3px 7px;font-size:12px;background:var(--dc-fill);border-radius:99px;gap:5px}
.dc-cf-taggrp-items .dc-cf-tagopt-new{background:transparent;border:1px dashed var(--dc-border)}
.dc-cf-inherit{display:flex;flex-direction:column;gap:4px;margin-top:6px;opacity:.85}
.dc-cf-inherit-title{font-size:11px;color:var(--dc-sub)}
.dc-cf-chip.is-inherited{padding-right:8px;border:1px dashed var(--dc-border);background:transparent}
.dc-cf-rating-overall{display:flex;align-items:baseline;gap:8px}
.dc-cf-rating-avg{font-size:28px;font-weight:700;line-height:1}
.dc-cf-rating-count{font-size:12px;color:var(--dc-sub)}
.dc-cf-rate-rows{display:flex;flex-direction:column;gap:4px}
.dc-cf-rate-row{display:flex;align-items:center;gap:8px;font-size:12px}
.dc-cf-rate-stars{flex:none;width:68px;color:#f5a623;font-size:12px}
.dc-cf-rate-bar{flex:1 1 auto;height:6px;border-radius:99px;background:var(--dc-fill2);overflow:hidden;display:block}
.dc-cf-rate-fill{display:block;height:100%;border-radius:99px;background:#f5a623}
.dc-cf-rate-num{flex:none;width:42px;text-align:right;color:var(--dc-sub);font-variant-numeric:tabular-nums}
.dc-cf-rate-mine{display:flex;flex-direction:column;gap:2px;margin-top:4px}
.dc-cf-rate-mine-title{font-size:12px;color:var(--dc-sub)}
.dc-cf-stars{display:inline-flex;gap:2px}
.dc-cf-star{border:0;background:transparent;cursor:pointer;padding:0 1px;font-size:24px;line-height:1;color:var(--dc-border);font-family:inherit}
.dc-cf-star.is-on{color:#f5a623}
.dc-cf-star:disabled{cursor:default;opacity:.6}
.dc-cf-myrating{font-size:12px;color:var(--dc-sub)}
.dc-cf-side-err{font-size:12px;color:#ef4444;word-break:break-all}
.dc-cf-side-sync{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.dc-cf-tools{position:relative;display:flex;align-items:center;gap:6px;flex-wrap:wrap}.dc-cf-tool{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--dc-border-soft);background:transparent;cursor:pointer;color:var(--dc-text);border-radius:6px;padding:4px 10px;font:inherit;font-size:12px;line-height:1.4}.dc-cf-tool:hover{background:var(--dc-hover);border-color:var(--dc-border)}.dc-cf-tool.is-open{border-color:var(--dc-brand);color:var(--dc-brand)}.dc-cf-tool-badge{display:inline-flex;align-items:center;justify-content:center;min-width:15px;height:15px;padding:0 4px;border-radius:99px;background:var(--dc-brand);color:var(--dc-on-brand);font-size:10px;font-weight:700;line-height:1}.dc-cf-pop{position:absolute;top:calc(100% + 6px);right:0;z-index:30;min-width:250px;max-width:min(340px,calc(100vw - 32px));max-height:70vh;overflow:auto;border:1px solid var(--dc-border);border-radius:10px;background:var(--dc-bg);box-shadow:0 12px 32px rgba(0,0,0,.28);padding:12px;display:flex;flex-direction:column;gap:10px;text-align:left}.dc-cf-pop-sec{display:flex;flex-direction:column;gap:6px}.dc-cf-pop-title{font-size:11.5px;font-weight:700;letter-spacing:.03em;color:var(--dc-sub)}.dc-cf-pop-list{display:flex;flex-direction:column;gap:2px}.dc-cf-pop-chips{display:flex;flex-wrap:wrap;gap:6px;max-height:160px;overflow:auto}.dc-cf-pop-chip{display:inline-flex;align-items:center;gap:5px;max-width:200px;border:1px solid var(--dc-border-soft);background:transparent;cursor:pointer;color:var(--dc-text);border-radius:99px;padding:2px 9px;font:inherit;font-size:12px;line-height:1.6}.dc-cf-pop-chip:hover{background:var(--dc-hover)}.dc-cf-pop-chip.is-on{border-color:var(--dc-brand);background:var(--dc-brand);color:var(--dc-on-brand)}.dc-cf-pop-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.dc-cf-pop-label{font-size:12px;color:var(--dc-sub)}.dc-cf-pop-opt{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;border:0;background:transparent;cursor:pointer;color:var(--dc-text);border-radius:6px;padding:5px 8px;font:inherit;font-size:12.5px;text-align:left}.dc-cf-pop-opt:hover{background:var(--dc-hover)}.dc-cf-pop-opt.is-on{background:var(--dc-hover);color:var(--dc-brand);font-weight:600}.dc-cf-pop-opt-mark{font-size:11px;opacity:.8}.dc-cf-pop-sep{height:1px;background:var(--dc-border-soft);margin:2px 0}.dc-cf-seg{display:inline-flex;border:1px solid var(--dc-border-soft);border-radius:6px;overflow:hidden}.dc-cf-seg button{border:0;background:transparent;cursor:pointer;color:var(--dc-text);font:inherit;font-size:12px;padding:3px 10px;line-height:1.5}.dc-cf-seg button.is-on{background:var(--dc-brand);color:var(--dc-on-brand)}.dc-cf-pop-clear{border:0;background:transparent;color:var(--dc-brand);cursor:pointer;font:inherit;font-size:12px;text-align:left;padding:2px 0;align-self:flex-start}.dc-cf-pop-hint{font-size:11.5px;color:var(--dc-sub);line-height:1.5}.dc-cf-tile-tags{display:flex;flex-wrap:wrap;gap:4px;min-width:0}.dc-cf-tile-tag{display:inline-flex;align-items:center;gap:3px;max-width:100%;font-size:10.5px;line-height:1.7;padding:0 6px;border-radius:99px;background:var(--dc-fill);color:var(--dc-text)}.dc-cf-tile-tag i{width:6px;height:6px;border-radius:50%;flex:none;display:inline-block}.dc-cf-tile-tag span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dc-cf-tile-more{font-size:10.5px;line-height:1.7;color:var(--dc-sub)}.dc-cf-tile-rating{display:inline-flex;align-items:center;gap:2px;color:#f5a623;font-variant-numeric:tabular-nums}
@media (max-width:760px){.dc-cf-layout{flex-direction:column;gap:12px;margin-right:0;min-height:0}.dc-cf-main{flex:none;width:100%}.dc-cf-side{flex:none;width:100%;position:static;max-height:none;border-left:0;border-top:1px solid var(--dc-border);padding:12px 0 0;align-self:auto}}
`;

  // src/client/index.jsx
  var h12 = React12.createElement;
  function PanelIcon({ size = 18 }) {
    return h12(DreamCatcherIcon, { size });
  }
  function Panel() {
    return h12(
      "div",
      { className: "dc-root" },
      h12("style", null, CSS),
      h12(App)
    );
  }
  var PANEL_ID = "dsh-dreamcatcher";
  var TITLE = "捕梦网";
  var inject = ["slots"];
  function apply(ctx) {
    ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL_ID }, Panel));
    ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
      name: "sidebar.panellist",
      id: PANEL_ID,
      order: 50,
      label: TITLE
    }, PanelIcon));
  }
  return __toCommonJS(index_exports);
})();

    return __dshDreamCatcherClient;
  },
});

