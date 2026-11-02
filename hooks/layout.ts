// The pane's lines for a width. Score rows, the table and the legend fit the width; a long round
// label or folder name can make the first two lines longer, and the pane cuts those at the edge.
// Every status has a text mark.
import type { Dimension, Round } from '../types'
import { DIMENSIONS, TARGET } from './parse'

type Tone = 'success' | 'warning' | 'error' | 'inactive'
export type Span = { text: string, tone?: Tone, dim?: boolean, bold?: boolean }
type Line = Span[]

const STATUS = {
  met: { mark: '✓', tone: 'success', word: `meets ${TARGET}` },
  below: { mark: '·', tone: 'warning', word: 'below' },
  blocked: { mark: '!', tone: 'error', word: 'blocker' },
  none: { mark: '?', tone: 'inactive', word: 'not scored' },
} as const

const NAME_COLUMN = 16
const ROUND_COLUMN = 6

function statusOf(d: Dimension | undefined) {
  if (!d || d.score === null) return STATUS.none
  if (d.met) return STATUS.met
  return d.blockers > 0 ? STATUS.blocked : STATUS.below
}

const scoreText = (d: Dimension | undefined) => (d?.score == null ? 'n/a' : d.score.toFixed(1)).padStart(4)
const find = (round: Round | undefined, id: string) => round?.dimensions.find(d => d.id === id)

/** The baseline, then as many of the newest rounds as fit. */
function shownRounds(rounds: Round[], width: number): Round[] {
  const room = Math.max(1, Math.floor((width - NAME_COLUMN) / ROUND_COLUMN))
  return rounds.length <= room ? rounds : [rounds[0]!, ...rounds.slice(rounds.length - room + 1)].slice(0, room)
}

function table(rounds: Round[], width: number): Line[] {
  if (rounds.length < 2) return []
  const shown = shownRounds(rounds, width)
  const head = shown.map(r => r.label.slice(0, ROUND_COLUMN - 1).padStart(ROUND_COLUMN)).join('')
  return [
    [{ text: ' ' }],
    [{ text: 'By round', bold: true }],
    [{ text: 'dimension'.padEnd(NAME_COLUMN) + head, dim: true }],
    ...DIMENSIONS.map((id): Line => [
      { text: id.padEnd(NAME_COLUMN) },
      ...shown.map((r): Span => {
        const d = find(r, id)
        const s = statusOf(d)
        return { text: `${scoreText(d).padStart(ROUND_COLUMN - 1)}${s.mark}`, tone: s.tone }
      }),
    ]),
  ]
}

function legend(width: number): Line[] {
  const packed: string[] = []
  for (const s of Object.values(STATUS)) {
    const word = `${s.mark} ${s.word}`
    const last = packed.at(-1)
    if (last !== undefined && last.length + 2 + word.length <= width) packed[packed.length - 1] = `${last}  ${word}`
    else packed.push(word)
  }
  return packed.map(text => [{ text, dim: true }])
}

/** Lines for the latest round's dimensions, the by-round table, and the legend. */
export function paneLines(folder: string, rounds: Round[], width: number): Line[] {
  const latest = rounds.at(-1)
  const met = DIMENSIONS.filter(id => statusOf(find(latest, id)) === STATUS.met).length
  return [
    [{ text: `${latest?.label ?? ''}: ${met} of ${DIMENSIONS.length} meet ${TARGET}`, bold: true }],
    [{ text: folder, dim: true }],
    [{ text: ' ' }],
    ...DIMENSIONS.map((id): Line => {
      const d = find(latest, id)
      const s = statusOf(d)
      return [{ text: `${scoreText(d)} ${s.mark}`, tone: s.tone }, { text: ` ${id}` }]
    }),
    ...table(rounds, width),
    [{ text: ' ' }],
    ...legend(width),
  ]
}
