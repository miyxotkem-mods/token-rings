/** One ring: percent used (null = no reading yet), when it resets (ISO 8601), and the percent it showed before the last write (for the sweep). */
export type Gauge = { pct: number | null; resetsAt: string | null; prev?: number | null }

export type Usage = {
  ctx: Gauge
  c5: Gauge
  c7: Gauge
  g5: Gauge
  g7: Gauge
  /** running `agy -p` tasks, one line each; absent until first read */
  tasks?: string[]
}

declare module 'claude-code' {
  interface PluginState {
    'token-rings': {
      usage: Usage
      /** ring colors on (yellow, red, green); /ring-colors flips it */
      colors: boolean
    }
  }
}
