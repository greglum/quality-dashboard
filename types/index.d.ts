/** One dimension's result in one round, as read from a score file. */
export type Dimension = { id: string, score: number | null, met: boolean, blockers: number }

/** One round listed in rounds.json, in order. */
export type Round = { label: string, dimensions: Dimension[] }

/** What the pane draws: the rounds of `folder`, or one plain `problem` line. */
export type Snapshot = { folder: string | null, rounds: Round[], problem: string | null }

declare module 'claude-code' {
  interface PluginState {
    'quality-dashboard': { snapshot: Shaped<Snapshot> }
  }
}
