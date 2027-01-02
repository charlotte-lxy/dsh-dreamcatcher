'use strict'
/** 界面样式（前缀 dc-，颜色全部取自 DSH 主题 token，深浅主题自适应）。 */
export const CSS = `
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
`
