import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Round, Snapshot } from '../types'
import { paneLines } from './layout'
import type { Span } from './layout'
import { isPlainName, parseRounds, parseScore } from './parse'

const PANE = 'quality-dashboard'
const ROOT = 'docs/quality'
const POLL_MS = 10_000
const empty: Snapshot = { folder: null, rounds: [], problem: null }

// Change the tag when Snapshot's fields change, so a value an older version stored is declined.
const snapshot = atom({ plugin: 'quality-dashboard', key: 'snapshot' } as const, empty, { shape: 'snapshot-3' })

/** Reads docs/quality/<newest folder>/rounds.json and the score files it lists. */
async function load($: EngineInterface): Promise<Snapshot> {
  const entries = await $.fs.list(ROOT).catch(() => null)
  if (!entries) return { ...empty, problem: `No ${ROOT} folder in this project. See README.` }
  const name = entries.filter(e => e.kind === 'dir' && isPlainName(e.name)).map(e => e.name).sort().at(-1)
  if (!name) return { ...empty, problem: `${ROOT} holds no folder. See README.` }
  const folder = `${ROOT}/${name}`
  const fail = (problem: string): Snapshot => ({ folder, rounds: [], problem })
  const readText = (file: string) => $.fs.read(`${folder}/${file}`).catch(() => null)

  const manifest = await readText('rounds.json')
  if (manifest === null) return fail(`${folder}/rounds.json is missing. See README.`)
  const listed = parseRounds(manifest, `${folder}/rounds.json`)
  if (typeof listed === 'string') return fail(listed)
  if (listed.length === 0) return fail(`${folder}/rounds.json lists no rounds yet.`)
  const rounds: Round[] = []
  for (const entry of listed) {
    const text = await readText(entry.score)
    if (text === null) return fail(`${folder}/${entry.score} is missing.`)
    const round = parseScore(text, `${folder}/${entry.score}`, entry.label)
    if (typeof round === 'string') return fail(round)
    rounds.push(round)
  }
  return { folder, rounds, problem: null }
}

async function refresh($: EngineInterface): Promise<Snapshot> {
  const next = await load($)
  const current = await read($, snapshot)
  if (JSON.stringify(current) !== JSON.stringify(next)) await update($, snapshot, () => next)
  return next
}

const styleOf = (span: Span) => ({
  ...(span.tone ? { color: span.tone } : {}),
  ...(span.dim ? { dimColor: true } : {}),
  ...(span.bold ? { weight: 'bold' as const } : {}),
})

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: PANE, description: 'Show quality ratings: baseline, each round, and the latest' })
    await refresh($).catch(() => undefined)
    $.clock.every(POLL_MS, () => void refresh($).catch(() => undefined))
    return next(e)
  })

  on('command.run', { command: PANE }, async $ => {
    const { folder, rounds, problem } = await refresh($)
    await $.ui.open({ id: PANE, title: 'Quality ratings' })
    return { text: problem ?? `Reading ${folder} (${rounds.length} round${rounds.length === 1 ? '' : 's'}).` }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const { folder, rounds, problem } = await read($, snapshot)
    if (problem !== null || folder === null) return <Text color="warning">{problem ?? 'Reading…'}</Text>
    return (
      <Box flexDirection="column">
        {paneLines(folder, rounds, e.props.bodyColumns).map(line => (
          <Text mono wrap="truncate-end">
            {line.map(span => <Text {...styleOf(span)}>{span.text}</Text>)}
          </Text>
        ))}
      </Box>
    )
  })
}
