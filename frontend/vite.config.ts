import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'

// 本应用没有按需拆分的 CSS，动态导入也不需要预载依赖。Vite 仍会给 import()
// 包一层 __vitePreload 并引入辅助包；打包后把它折回直接执行，首载不再多一条脚本。
function inlinePreloadHelper(): Plugin {
  return {
    name: 'inline-preload-helper',
    enforce: 'post' as const,
    generateBundle(_options, bundle) {
      const helperFiles: string[] = []
      for (const item of Object.values(bundle)) {
        if (item.type !== 'chunk') continue
        if (item.fileName.includes('preload-helper')) {
          helperFiles.push(item.fileName)
          continue
        }
        const alias = item.code.match(/import\s*\{\s*_\s+as\s+([\w$]+)\s*\}\s*from\s*"[^"]*preload-helper[^"]*"/)?.[1]
        if (alias) item.code = inlineCalls(item.code, alias)
        item.code = item.code
          .replace(/import\s*\{\s*_\s+as\s+[\w$]+\s*\}\s*from\s*"[^"]*preload-helper[^"]*"\s*;/g, '')
          .replace(/import"[^"]*preload-helper[^"]*";/g, '')
      }
      // 调用已内联，辅助包不再被任何脚本引用，直接从产物里去掉。
      for (const fileName of helperFiles) {
        if (!Object.values(bundle).some(
          (item) => item.type === 'chunk' && item.fileName !== fileName && item.code.includes(fileName),
        )) {
          delete bundle[fileName]
        }
      }
    },
  }
}

/** 把 alias(fn, []) 形式的预载调用折成 fn()。 */
function inlineCalls(code: string, alias: string): string {
  let out = ''
  let cursor = 0
  while (true) {
    const start = code.indexOf(`${alias}(`, cursor)
    if (start < 0) break
    // 只处理函数字面量或 import() 箭头函数开头的调用
    const tail = code.slice(start + alias.length + 1)
    if (!/^(\s*)(async\s*)?(\(|\w+\s*=>|\(\)\s*=>)/.test(tail)) {
      out += code.slice(cursor, start + alias.length)
      cursor = start + alias.length
      continue
    }
    const open = start + alias.length
    const end = matchCallEnd(code, open)
    if (end < 0) break
    let args = code.slice(open + 1, end).trimEnd()
    args = args.replace(/,\s*__VITE_PRELOAD__\s*$/, '').replace(/,\s*[[]\s*[]]\s*$/, '').trimEnd()
    const asyncFn = /^\s*async\s/.test(args)
    const body = asyncFn ? `(await (${args}))` : args
    out += code.slice(cursor, start) + (asyncFn ? body : `(${body})()`)
    cursor = end + 1
  }
  return out + code.slice(cursor)
}

/** 从 '(' 位置起返回配对 ')' 的下标。 */
function matchCallEnd(code: string, open: number): number {
  let depth = 0
  for (let i = open; i < code.length; i++) {
    if (code[i] === '(') depth++
    else if (code[i] === ')') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

// 各页面从本地数据服务读取记录，入口位于 src/api/local-service.ts。
export default defineConfig({
  plugins: [vue(), inlinePreloadHelper()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    // 关掉自动打开页面：起服务时只打印地址，不拉起浏览器
    open: false,
    strictPort: false,
  },
  build: {
    outDir: 'dist',
    // 应用没有按需拆分的 CSS，预载依赖为空；兼容脚本也不必注入。
    modulePreload: {
      polyfill: false,
      resolveDependencies: () => [],
    },
    rollupOptions: { input: { app: 'index.html', desk: 'desk.html' } },
    sourcemap: false,
  },
})
