// Renders the README images from the mod's own layout code (hooks/layout.ts) with made-up scores.
// Usage: CHROME_PATH=/path/to/chrome node scripts/render-visuals.mjs
// Needs Node 22.18 or later (it loads the .ts files directly), a Chrome or Chromium binary in
// CHROME_PATH, and ImageMagick (`magick`) for the GIF. Writes docs/images/pane-*.png and pane-rounds.gif.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// hooks/*.ts import each other without the .ts extension, as the mod runtime allows. Node needs it.
registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context) } catch (error) {
      if (specifier.startsWith('.') && !specifier.endsWith('.ts')) return next(`${specifier}.ts`, context)
      throw error
    }
  },
})

const root = fileURLToPath(new URL('..', import.meta.url))
const { paneLines } = await import(pathToFileURL(join(root, 'hooks/layout.ts')).href)
const { DIMENSIONS } = await import(pathToFileURL(join(root, 'hooks/parse.ts')).href)

const chrome = process.env.CHROME_PATH
if (!chrome) {
  console.error('Set CHROME_PATH to a Chrome or Chromium binary, then run this again.')
  process.exit(1)
}

// Synthetic rounds. Every number is made up; `null` means not scored yet.
const SCORES = {
  Base: [7.0, 6.5, 5.5, 7.5, 6.0, null, 8.0, 7.0],
  R1: [8.5, 8.0, 7.5, 9.0, 8.5, 7.0, 9.5, 8.5],
  R2: [9.5, 9.5, 9.0, 9.5, 9.6, 8.5, 9.7, 9.5],
}
const round = label => ({
  label,
  dimensions: DIMENSIONS.map((id, n) => {
    const score = SCORES[label][n]
    const blockers = label === 'Base' && id === 'security' ? 1 : 0
    return { id, score, met: score !== null && score >= 9.5 && blockers === 0, blockers }
  }),
})
const rounds = Object.keys(SCORES).map(round)

// A dark terminal panel with a visible border, so it reads on GitHub's light and dark themes.
const COLORS = { success: '#3fb950', warning: '#d29922', error: '#f85149', inactive: '#8b949e' }
const FONT_PX = 15
const CHAR_PX = 9.03 // advance width of one Menlo character at 15px
const LINE_PX = 21

function page(lines, columns, rows) {
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const span = s => {
    const style = [s.tone && `color:${COLORS[s.tone]}`, s.dim && 'opacity:.62', s.bold && 'font-weight:700']
    return `<span style="${style.filter(Boolean).join(';')}">${esc(s.text)}</span>`
  }
  const body = lines.map(line => `<div>${line.map(span).join('')}</div>`).join('')
  const filler = '<div>&nbsp;</div>'.repeat(Math.max(0, rows - lines.length))
  return `<!doctype html><meta charset="utf-8"><style>
    html,body{margin:0;background:transparent}
    .win{margin:12px;border:1px solid #3d444d;border-radius:10px;background:#0d1117;color:#e6edf3;overflow:hidden;
      font:${FONT_PX}px/${LINE_PX}px Menlo,"DejaVu Sans Mono",monospace;width:${Math.ceil(columns * CHAR_PX) + 32}px}
    .bar{padding:7px 16px;border-bottom:1px solid #3d444d;color:#9198a1;font-size:13px;background:#151b23}
    .body{padding:12px 16px 14px;white-space:pre}
  </style><div class="win"><div class="bar">Quality ratings</div><div class="body">${body}${filler}</div></div>`
}

const work = mkdtempSync(join(tmpdir(), 'quality-dashboard-'))
const out = join(root, 'docs/images')
mkdirSync(out, { recursive: true })

/** One PNG of the pane at `columns` wide, padded to `rows` lines so GIF frames share a size. */
function shoot(name, shown, columns, rows) {
  const lines = paneLines('docs/quality/2026-11', shown, columns)
  const height = (rows ?? lines.length) * LINE_PX + 24 + 35 + 26
  const html = join(work, `${name}.html`)
  writeFileSync(html, page(lines, columns, rows ?? lines.length))
  const png = join(work, `${name}.png`)
  execFileSync(chrome, ['--headless', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2',
    '--default-background-color=00000000', `--window-size=${Math.ceil(columns * CHAR_PX) + 58},${height}`,
    `--screenshot=${png}`, pathToFileURL(html).href], { stdio: 'ignore' })
  return png
}

try {
  execFileSync('magick', [shoot('wide', rounds, 60), '-strip', join(out, 'pane-wide.png')])
  execFileSync('magick', [shoot('narrow', rounds, 28), '-strip', join(out, 'pane-narrow.png')])
  const rows = paneLines('', rounds, 60).length
  const frames = [1, 2, 3].map(n => shoot(`frame-${n}`, rounds.slice(0, n), 60, rows))
  execFileSync('magick', ['-delay', '160', '-loop', '0', '-dispose', 'background', ...frames,
    '-resize', '50%', '-layers', 'Optimize', '-colors', '64', join(out, 'pane-rounds.gif')])
  console.log(`Wrote pane-wide.png, pane-narrow.png and pane-rounds.gif to ${out}`)
} finally {
  rmSync(work, { recursive: true, force: true })
}
