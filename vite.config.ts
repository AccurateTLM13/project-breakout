import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

/**
 * Two distributions, one codebase:
 *
 * - `web` / `alpha`  → modular build: tiny HTML shell, content-hashed JS/CSS/
 *   images/fonts under assets/, long-lived immutable caching, 3D engine and
 *   replay loaded on demand. Deployed to Cloudflare Pages (site, /play, alpha)
 *   and GitHub Pages.
 * - `standalone` (default) → one self-contained index.html for offline use,
 *   Electron and the file:// test harnesses.
 */
function versionFile(mode: string): Plugin {
  return {
    name: 'breakout-version-file',
    apply: 'build',
    writeBundle(options, bundle) {
      const dir = options.dir
      if (!dir) return
      const names = Object.keys(bundle)
        .filter((name) => name !== 'version.json')
        .sort()
      const hash = createHash('sha256')
      for (const name of names) {
        const item = bundle[name]
        hash.update(name)
        hash.update(item.type === 'chunk' ? item.code : item.source)
      }
      const build = hash.digest('hex').slice(0, 12)
      const htmlPath = path.join(dir, 'index.html')
      if (existsSync(htmlPath)) {
        let html = readFileSync(htmlPath, 'utf8') as string
        const metas = [`<meta name="pb-build" content="${build}" />`]
        // GitHub Pages ignores `_headers`, so mirror and alpha shells carry an
        // explicit robots meta tag. The branded public /play shell stays indexable.
        if (mode === 'mirror' || mode === 'alpha') {
          metas.push('<meta name="robots" content="noindex, nofollow" />')
        }
        html = html.replace('</head>', `    ${metas.join('\n    ')}\n  </head>`)
        writeFileSync(htmlPath, html)
      }
      writeFileSync(
        path.join(dir, 'version.json'),
        JSON.stringify({ build, files: names.length }) + '\n',
      )
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const standalone = mode !== 'web' && mode !== 'alpha' && mode !== 'mirror'
  return {
    base: './',
    define: { __VALE6F__: JSON.stringify(process.env.VALE6F === '1') },
    plugins: [
      react(),
      tailwindcss(),
      ...(standalone ? [viteSingleFile()] : [versionFile(mode)]),
    ],
    resolve: {
      alias: {
        // Build-time opt-in keeps the character, pose data and rules out of stock builds.
        ...(process.env.VALE6F === '1' ? {
          '../vale6f/rules': path.resolve(__dirname, 'src/vale6f/paint.js'),
          '../vale6f/view': path.resolve(__dirname, 'src/vale6f/athlete.js'),
        } : {}),
        '@': path.resolve(__dirname, 'src'),
        'virtual:media': path.resolve(__dirname, standalone ? 'src/art/media.standalone.ts' : 'src/art/media.web.ts'),
      },
    },
    build: standalone
      ? {}
      : {
          // Content-hashed files under assets/ so every deploy can be cached
          // immutably and an update only invalidates the files that changed.
          assetsDir: 'assets',
          rollupOptions: {
            output: {
              entryFileNames: 'assets/[name]-[hash].js',
              chunkFileNames: 'assets/[name]-[hash].js',
              assetFileNames: 'assets/[name]-[hash][extname]',
            },
          },
        },
  }
})
