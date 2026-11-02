// Turns rounds.json and the score files it lists into rounds for the pane.
import type { Dimension, Round } from '../types'

export const DIMENSIONS = ['functional', 'reliability', 'security', 'maintainability', 'tests',
  'accessibility', 'performance', 'reproducibility'] as const

export const TARGET = 9.5

type Entry = { label: string, score: string }

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const json = (text: string): unknown => {
  try { return JSON.parse(text) } catch { return undefined }
}

/** A plain file name in the same folder: no folder, no "..". */
export const isPlainName = (name: unknown): name is string =>
  typeof name === 'string' && name !== '' && !/[\\/]/.test(name) && !name.includes('..')

/** rounds.json: `{ "rounds": [{ "label", "score" }] }`. Returns the entries or a problem. */
export function parseRounds(text: string, file: string): Entry[] | string {
  const value = json(text)
  const rounds = isRecord(value) ? value.rounds : undefined
  if (!Array.isArray(rounds)) return `${file} is not valid JSON with a "rounds" list.`
  const entries: Entry[] = []
  for (const [index, round] of rounds.entries()) {
    const entry = isRecord(round) ? round : {}
    if (!isPlainName(entry.score)) return `Round ${index + 1} in ${file} needs a plain score file name.`
    const label = typeof entry.label === 'string' && entry.label.trim() ? entry.label.trim() : `R${index + 1}`
    entries.push({ label: label.slice(0, 32), score: entry.score })
  }
  return entries
}

/** One score file. Returns the round or a problem. */
export function parseScore(text: string, file: string, label: string): Round | string {
  const value = json(text)
  if (!isRecord(value) || !Array.isArray(value.dimensions)) {
    return `${file} is not valid JSON with a "dimensions" list.`
  }
  const dimensions: Dimension[] = []
  for (const d of value.dimensions) {
    if (!isRecord(d) || typeof d.id !== 'string') continue
    const score = typeof d.score === 'number' && Number.isFinite(d.score) ? d.score : null
    const blockers = Array.isArray(d.critical_blockers) ? d.critical_blockers.length : 0
    dimensions.push({ id: d.id, score, met: d.target_met === true, blockers })
  }
  return { label, dimensions }
}
