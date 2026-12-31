'use strict'
import * as React from 'react'
const h = React.createElement

export function Btn({ children, variant = 'default', size, ...rest }) {
  return h('button', { type: 'button', className: `dc-btn dc-btn-${variant}${size === 'sm' ? ' dc-btn-sm' : ''}`, ...rest }, children)
}

export function Field({ label, hint, children, inline }) {
  return h('label', { className: `dc-field${inline ? ' dc-field-inline' : ''}` },
    label ? h('span', { className: 'dc-field-label' }, label) : null,
    h('span', { className: 'dc-field-ctl' }, children),
    hint ? h('span', { className: 'dc-hint' }, hint) : null,
  )
}

export function TextInput({ value, onChange, ...rest }) {
  return h('input', { className: 'dc-input', value: value ?? '', onChange: (e) => onChange && onChange(e.target.value), ...rest })
}

export function Select({ value, onChange, options, ...rest }) {
  return h('select', { className: 'dc-input dc-select', value, onChange: (e) => onChange && onChange(e.target.value), ...rest },
    options.map((o) => h('option', { key: o.value, value: o.value }, o.label)))
}

export function Checkbox({ checked, onChange, label, disabled, title }) {
  return h('label', { className: `dc-check${disabled ? ' dc-disabled' : ''}`, title },
    h('input', { type: 'checkbox', checked: !!checked, disabled: !!disabled, onChange: (e) => onChange && onChange(e.target.checked) }),
    h('span', null, label),
  )
}

export function SegTabs({ value, options, onChange, size }) {
  return h('div', { className: `dc-seg${size === 'sm' ? ' dc-seg-sm' : ''}`, role: 'tablist' },
    options.map((o) => h('button', {
      key: o.value,
      type: 'button',
      role: 'tab',
      'aria-selected': value === o.value,
      className: `dc-seg-btn${value === o.value ? ' is-active' : ''}`,
      onClick: () => onChange(o.value),
    }, o.label, o.count != null ? h('span', { className: 'dc-seg-count' }, o.count) : null)))
}

export function Tag({ children, tone, title }) {
  return h('span', { className: `dc-tag${tone ? ` dc-tag-${tone}` : ''}`, title }, children)
}

export function Spinner({ label }) {
  return h('span', { className: 'dc-spinner-wrap' }, h('span', { className: 'dc-spinner', 'aria-hidden': true }), label ? h('span', null, label) : null)
}

export function Empty({ children }) {
  return h('div', { className: 'dc-empty' }, children || '暂无内容')
}

export function Notice({ tone, children }) {
  return h('div', { className: `dc-notice${tone ? ` dc-notice-${tone}` : ''}` }, children)
}

export function Progress({ percent, tone }) {
  const p = Math.max(0, Math.min(100, Number(percent) || 0))
  return h('div', { className: 'dc-progress', role: 'progressbar', 'aria-valuenow': Math.round(p), 'aria-valuemin': 0, 'aria-valuemax': 100 },
    h('div', { className: `dc-progress-fill${tone ? ` dc-progress-${tone}` : ''}`, style: { width: `${p}%` } }))
}

export function Modal({ title, onClose, children, footer, width = 620 }) {
  React.useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose && onClose() } }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [onClose])
  return h('div', { className: 'dc-modal-mask', onMouseDown: (e) => { if (e.target === e.currentTarget && onClose) onClose() } },
    h('div', { className: 'dc-modal', style: { maxWidth: width }, role: 'dialog', 'aria-modal': true, 'aria-label': title },
      h('div', { className: 'dc-modal-head' },
        h('div', { className: 'dc-modal-title' }, title),
        h('button', { type: 'button', className: 'dc-x', 'aria-label': '关闭', onClick: onClose }, '✕')),
      h('div', { className: 'dc-modal-body' }, children),
      footer ? h('div', { className: 'dc-modal-foot' }, footer) : null))
}

export function Thumb({ src, w = 96, hgt = 54, radius = 4 }) {
  const [bad, setBad] = React.useState(false)
  React.useEffect(() => { setBad(false) }, [src])
  const style = { width: w, height: hgt }
  if (!src || bad) {
    return h('div', { className: 'dc-thumb dc-thumb-empty', style }, h('span', null, '无封面'))
  }
  return h('img', { className: 'dc-thumb', style: { ...style, borderRadius: radius }, src, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', onError: () => setBad(true) })
}

export function Row({ children, ...rest }) {
  return h('div', { className: 'dc-row', ...rest }, children)
}

export function Divider() {
  return h('div', { className: 'dc-divider' })
}

export function KeyVal({ k, children }) {
  return h('span', { className: 'dc-kv' }, h('span', { className: 'dc-kv-k' }, k), h('span', { className: 'dc-kv-v' }, children))
}
