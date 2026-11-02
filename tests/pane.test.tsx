import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { DIMENSIONS } from '../hooks/parse'

// A synthetic project: three rounds in docs/quality/2026-11. Every value is made up.
const score = (base: number, met: string[] = [], unscored: string[] = []) => JSON.stringify({
  dimensions: DIMENSIONS.map((id, n) => ({
    id, score: unscored.includes(id) ? null : base + n / 10, target_met: met.includes(id),
    critical_blockers: id === 'security' ? [{ id: 'security.example' }] : [],
  })),
})
const FILES: Record<string, string> = {
  'rounds.json': JSON.stringify({ rounds: [
    { label: 'Base', score: 'base-score.json' },
    { label: 'R1', score: 'r1-score.json' },
    { label: 'R2', score: 'r2-score.json' },
  ] }),
  'base-score.json': score(2),
  'r1-score.json': score(9, ['tests', 'performance']),
  'r2-score.json': score(9, ['tests', 'performance'], ['accessibility']),
}

// The latest round's rows, as drawn: score, mark, dimension.
const LATEST = [
  ' 9.0 · functional', ' 9.1 · reliability', ' 9.2 ! security', ' 9.3 · maintainability',
  ' 9.4 ✓ tests', ' n/a ? accessibility', ' 9.6 ✓ performance', ' 9.7 · reproducibility',
]

/** Stands in for the engine: a docs/quality tree in memory, a clock, the command and the pane. */
async function start($: Engine, on: On, files: Record<string, string> | null = FILES, opened: string[] = []) {
  mock.clock(on, { now: Date.UTC(2026, 10, 2) })
  const missing = { deny: 'ENOENT' }
  on('fs.list', (_, e) => (files && e.path.endsWith('docs/quality')
    ? { value: ['2026-10', '2026-11'].map(name => ({ name, kind: 'dir' as const, size: 0, mtimeMs: 0, isLink: false })) }
    : missing))
  on('fs.read', (_, e) => {
    const text = files?.[e.path.split('/').at(-1) ?? '']
    return text !== undefined && e.path.includes('docs/quality/2026-11/') ? { value: text } : missing
  })
  on('command.register', () => ({ value: { command: 'quality-dashboard' } }))
  on('ui.open', (_, e) => { opened.push(e.id); return { value: { isPlaced: true } } })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
}

const run = ($: Engine) => $.command.run({
  command: 'quality-dashboard', args: '', origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 80 },
})

const textOf = (node: unknown): string => typeof node === 'string' ? node
  : ((node as { children?: unknown[] } | null)?.children ?? []).map(textOf).join('')

async function rows($: Engine, width: number): Promise<string[]> {
  const ui = await $.ui.mount({
    plugin: 'quality-dashboard', surface: 'terminal', component: 'Pane', requestId: 'quality-dashboard',
    props: { title: 'Quality ratings', isFocused: false, bodyColumns: width, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
  })
  const tree = await ui.drawn()
  await ui.unmount()
  const children = (tree as { children?: unknown[] }).children
  return children ? children.map(textOf) : [textOf(tree)]
}

test('/quality-dashboard opens the pane and names the folder it read', async ($, on) => {
  const opened: string[] = []
  await start($, on, FILES, opened)
  expect((await run($)).text).toBe('Reading docs/quality/2026-11 (3 rounds).')
  expect(opened).toEqual(['quality-dashboard'])
})

test('the by-round table shows each round with its exact mark', async ($, on) => {
  await start($, on)
  const drawn = await rows($, 100)
  expect(drawn).toContain('dimension         Base    R1    R2')
  expect(drawn).toContain('security          2.2!  9.2!  9.2!')
  expect(drawn).toContain('tests             2.4·  9.4✓  9.4✓')
  expect(drawn).toContain('accessibility     2.5·  9.5·  n/a?')
})

test('a malformed score file shows one plain line', async ($, on) => {
  await start($, on, { ...FILES, 'r1-score.json': '{ not json' })
  const message = 'docs/quality/2026-11/r1-score.json is not valid JSON with a "dimensions" list.'
  expect((await run($)).text).toBe(message)
  expect(await rows($, 60)).toEqual([message])
})

test('a missing folder shows one plain line', async ($, on) => {
  await start($, on, null)
  expect((await run($)).text).toBe('No docs/quality folder in this project. See README.')
})

test('at 28 and 100 columns every row fits and shows its exact mark', async ($, on) => {
  await start($, on)
  for (const width of [28, 100]) {
    const drawn = await rows($, width)
    for (const row of drawn) expect(row.length).toBeLessThanOrEqual(width)
    expect(drawn[0]).toBe('R2: 2 of 8 meet 9.5')
    expect(drawn.slice(3, 11)).toEqual(LATEST)
    expect(drawn.join('\n')).toContain('✓ meets 9.5')
  }
  // Too narrow for three rounds: the table keeps the baseline and the newest round.
  expect(await rows($, 28)).toContain('dimension         Base    R2')
})
