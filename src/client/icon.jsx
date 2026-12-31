'use strict'
import * as React from 'react'
const h = React.createElement

/** 侧边栏与顶栏使用的自绘捕梦网图标（不依赖宿主的图标包）。 */
export function DreamCatcherIcon({ size = 18 }) {
  return h('svg', {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false,
    style: { display: 'block', flex: 'none' },
  },
  h('circle', { cx: 12, cy: 9.5, r: 6.75 }),
  h('path', { d: 'M12 2.75 15.8 9.5 12 16.25 8.2 9.5Z' }),
  h('path', { d: 'M8.2 9.5h7.6' }),
  h('path', { d: 'M12 16.25v3' }),
  h('path', {
    d: 'M12 19.2c-1.7.6-2.4 1.9-2.2 3.4 1.5-.4 2.1-1.9 2.2-3.4Zm0 0c1.7.6 2.4 1.9 2.2 3.4-1.5-.4-2.1-1.9-2.2-3.4Z',
    fill: 'currentColor', stroke: 'none',
  }))
}
