'use strict'
/**
 * 构建客户端：src/client/index.jsx → client.js（IIFE，包在
 * window.__ModuleLoader__.load(...factory(require){...}) 里，React 由宿主传入）。
 */
import { build } from 'esbuild'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

await build({
  entryPoints: [path.join(root, 'src/client/index.jsx')],
  outfile: path.join(root, 'client.js'),
  bundle: true,
  format: 'iife',
  globalName: '__dshDreamCatcherClient',
  platform: 'browser',
  target: ['chrome100', 'firefox100', 'safari15'],
  jsx: 'transform',
  jsxFactory: 'React.createElement',
  jsxFragment: 'React.Fragment',
  external: ['react'],
  charset: 'utf8',
  logLevel: 'info',
  legalComments: 'none',
  banner: {
    js: '/** dsh-dreamcatcher client — 由 `npm run build` 从 src/client 构建，请勿手改 */\nwindow.__ModuleLoader__.load({\n  id: \'dsh-dreamcatcher\',\n  factory(require) {\n',
  },
  footer: {
    js: '\n    return __dshDreamCatcherClient;\n  },\n});\n',
  },
})
