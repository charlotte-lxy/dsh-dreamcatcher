'use strict'
import * as React from 'react'
import { App } from './App.jsx'
import { CSS } from './styles.js'
import { DreamCatcherIcon } from './icon.jsx'

const h = React.createElement

function PanelIcon({ size = 18 }) {
  return h(DreamCatcherIcon, { size })
}

function Panel() {
  return h('div', { className: 'dc-root' },
    h('style', null, CSS),
    h(App))
}

export const PANEL_ID = 'dsh-dreamcatcher'
export const TITLE = '捕梦网'

export const inject = ['slots']

export function apply(ctx) {
  // 先注册 main，保证点击侧边栏条目时 main 槽位始终能解析到组件。
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, Panel))
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist', id: PANEL_ID, order: 50, label: TITLE,
  }, PanelIcon))
}
