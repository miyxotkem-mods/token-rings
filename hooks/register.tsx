import { atom, read, update } from 'claude-code'
import type { Engine, Register, SessionRateLimit } from 'claude-code'

import type { Gauge, Usage } from '../types'


const EMPTY: Gauge = { pct: null, resetsAt: null }
const usage = atom({ plugin: 'token-rings', key: 'usage' } as const, {
  ctx: EMPTY, c5: EMPTY, c7: EMPTY, g5: EMPTY, g7: EMPTY,
} as Usage)

// monochrome: white figures and arcs on a dark track, gray labels
const FG = '#ececec'
const MUTED = '#9a9a9a'
const TRACK = '#4a4a4a'
const YELLOW = '#ffcc4d' // arc and figure from WARN, red from DANGER; both pulse
const RED = '#ff5f56'
const WARN = 80
const DANGER = 90
const ink = (p: number | null) => (p === null ? MUTED : p >= DANGER ? RED : p >= WARN ? YELLOW : FG)

// "3h30", "2d8h", "12m"; empty once the reset time has passed or is unknown
export function untilReset(iso: string | null, now: number): string {
  if (!iso) return ''
  const mins = Math.floor((Date.parse(iso) - now) / 60000)
  if (!(mins > 0)) return ''
  if (mins >= 1440) return `${Math.floor(mins / 1440)}d${Math.floor((mins % 1440) / 60)}h`
  if (mins >= 60) return `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, '0')}`
  return `${mins}m`
}

function fromLimits(limits: readonly SessionRateLimit[], kind: string): Gauge {
  const l = limits.find(x => x.kind === kind)
  return l ? { pct: l.percentUsed, resetsAt: l.resetsAt ?? null } : EMPTY
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

type Ring = { gauge: Gauge; label: string }
type Group = { name: string; color: string; rings: Ring[]; note?: string }

const FONT = 13
// Segoe UI advance widths in em, so text can be laid out without measuring it; anything else counts as 0.55em
const EM: Record<string, number> = {
  ' ': 0.27, '·': 0.27, '%': 0.81, '-': 0.39,
  c: 0.46, d: 0.59, e: 0.53, h: 0.56, m: 0.86, n: 0.56, o: 0.6, t: 0.33, x: 0.47,
  C: 0.6, l: 0.24, a: 0.53, u: 0.56, G: 0.68, i: 0.24,
}
for (const n of '0123456789') EM[n] = 0.57 // tabular digits
// shortcut: a fixed table, wrong by a few px if the system font is not Segoe UI
const textPx = (s: string, bold = false) =>
  [...s].reduce((w, ch) => w + (EM[ch] ?? 0.55), 0) * FONT * (bold ? 1.05 : 1)

const H = 26
const R = 8
const RING = 2 * R + 3 // ring plus its stroke
const PAD = 6 // ring to its text
const GAP = 16 // between items, and either side of the group divider
const EDGE = 8 // padding at both ends of the row

// One SVG of groups: "Claude ◯ 67% context  ◯ 93% 5h · 3h30 ..."; a group with an empty name starts at its rings.
// Each ring takes only its own text's width, so the gap after every item is the same GAP; group names share one column width.
// Motion is CSS inside the SVG: an arc sweeps from its last reading (gauge.prev), yellow and red ones pulse.
export function drawSvg(
  groups: Group[],
  now: number,
  { left = EDGE, right = EDGE }: { left?: number; right?: number } = {},
): { source: string; width: number } {
  const C = 2 * Math.PI * R
  const cy = H / 2
  const items = groups.map(g => g.rings.map(r => {
    const p = r.gauge.pct
    const pctText = p === null ? '--%' : `${Math.round(p)}%`
    const left = untilReset(r.gauge.resetsAt, now)
    return { p, prev: r.gauge.prev ?? null, pctText, rest: left ? `${r.label} · ${left}` : r.label }
  }))
  const textW = (t: { pctText: string; rest: string }) => textPx(t.pctText, true) + textPx(` ${t.rest}`)
  const nameW = Math.max(...groups.map(g => textPx(g.name, true)))
  const arc = (p: number) => ((Math.min(100, Math.max(0, p)) / 100) * C).toFixed(1)
  let x = left
  let n = 0
  const css: string[] = [
    '@keyframes pulse{50%{opacity:.35}}',
    '.warn{animation:pulse 2s ease-in-out infinite}',
    '@media (prefers-reduced-motion:reduce){*{animation:none!important}}',
  ]
  const parts: string[] = []
  groups.forEach((g, gi) => {
    if (gi > 0) {
      parts.push(`<line x1="${x + GAP}" y1="5" x2="${x + GAP}" y2="${H - 5}" stroke="${TRACK}" stroke-width="1"/>`)
      x += 2 * GAP
    }
    if (g.name) {
      parts.push(`<text x="${x}" y="${cy + 4}" fill="${FG}" font-weight="600">${g.name}</text>`)
      x += nameW + PAD + 4
    }
    items[gi]!.forEach((it, ri) => {
      if (ri > 0) x += GAP
      const cx = x + RING / 2
      const warn = it.p !== null && it.p >= WARN
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${TRACK}" stroke-width="2.5"/>`)
      if (it.p !== null) {
        const anims: string[] = []
        if (it.prev !== null && Math.round(it.prev) !== Math.round(it.p)) {
          const k = `s${n++}`
          css.push(`@keyframes ${k}{from{stroke-dasharray:${arc(it.prev)} ${C.toFixed(1)}}}`)
          anims.push(`${k} .9s ease-out`)
        }
        if (warn) anims.push('pulse 2s ease-in-out infinite')
        const style = anims.length ? ` style="animation:${anims.join(',')}"` : ''
        parts.push(`<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${ink(it.p)}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="${arc(it.p)} ${C.toFixed(1)}" transform="rotate(-90 ${cx} ${cy})"${style}/>`)
      }
      parts.push(`<text x="${x + RING + PAD}" y="${cy + 4}"><tspan fill="${ink(it.p)}" font-weight="600"${warn ? ' class="warn"' : ''}>${it.pctText}</tspan><tspan fill="${MUTED}"> ${esc(it.rest)}</tspan></text>`)
      x += RING + PAD + textW(it)
    })
    if (g.note) {
      parts.push(`<text x="${x + GAP}" y="${cy + 4}" fill="${MUTED}">${esc(g.note)}</text>`)
      x += GAP + textPx(g.note)
    }
  })
  return svgOf(Math.ceil(x + right), `<style>${css.join('')}</style>${parts.join('')}`)
}

const svgOf = (width: number, body: string) => ({
  width,
  source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${H}" viewBox="0 0 ${width} ${H}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="${FONT}" style="font-variant-numeric: tabular-nums">${body}</svg>`,
})

// "│ Gemini" alone, with the tooltip: drawn interactive, so it changes (and reloads) only when the tooltip does
export function drawLabel(name: string, tooltip: string): { source: string; width: number } {
  const x = 2 * GAP
  return svgOf(
    Math.ceil(x + textPx(name, true) + PAD + 4),
    `<line x1="${GAP}" y1="5" x2="${GAP}" y2="${H - 5}" stroke="${TRACK}" stroke-width="1"/>`
      + `<text x="${x}" y="${H / 2 + 4}" fill="${FG}" font-weight="600" style="cursor:default"><title>${esc(tooltip)}</title>${name}</text>`,
  )
}

type AgyBucket = { window?: string; remaining_fraction?: number; reset_time?: string }

// `agy usage --json` reports what is left of each window; the rings show what is used
export function parseAgyUsage(stdout: string): { g5: Gauge; g7: Gauge } | null {
  const d = JSON.parse(stdout) as { command?: { data?: { groups?: { buckets?: AgyBucket[] }[] } } }
  const buckets = d.command?.data?.groups?.[0]?.buckets
  if (!buckets) return null
  const gauge = (w: string): Gauge => {
    const b = buckets.find(x => x.window === w)
    return typeof b?.remaining_fraction === 'number'
      ? { pct: Math.round((1 - b.remaining_fraction) * 100), resetsAt: b.reset_time ?? null }
      : EMPTY
  }
  return { g5: gauge('5h'), g7: gauge('weekly') }
}

const GAUGES = ['ctx', 'c5', 'c7', 'g5', 'g7'] as const

// Every write moves each ring's prev to what it showed until now, so a redraw sweeps only the rings this write changed.
// A write that changes nothing shown keeps u itself: every new drawing reloads the bar, which flashes.
export function apply(u: Usage, patch: Partial<Usage>): Usage {
  const same = (a: Gauge, b: Gauge) => a.pct === b.pct && a.resetsAt === b.resetsAt
  const changed = GAUGES.some(k => patch[k] && !same(patch[k]!, u[k]))
    || (patch.tasks !== undefined && JSON.stringify(patch.tasks) !== JSON.stringify(u.tasks))
  if (!changed) return u
  const out: Usage = { ...u, ...patch }
  for (const k of GAUGES) out[k] = { ...(patch[k] ?? u[k]), prev: u[k].pct }
  return out
}

// One line per running `agy -p` task (a delegate, review or team worker): the first line of its brief that is not a heading.
// LIST_AGY prints those lines itself: PowerShell 5's JSON breaks on some characters briefs carry.
export function parseAgyTasks(stdout: string): string[] {
  return stdout.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
    .map(l => (l.length > 70 ? `${l.slice(0, 69)}…` : l))
}

// shortcut: Windows only (PowerShell + CIM); elsewhere the list stays unknown, add a ps-based query if that matters
const LIST_AGY = [
  '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
  `Get-CimInstance Win32_Process -Filter "Name='agy.exe'" | ForEach-Object {`,
  `  $c = $_.CommandLine; $i = $c.IndexOf(' -p ')`,
  `  if ($i -ge 0) {`,
  `    $l = $c.Substring($i + 4).TrimStart(' ', '"') -split '\\r?\\n' | ForEach-Object { $_.Trim() } | Where-Object { $_ -and -not $_.StartsWith('#') } | Select-Object -First 1`,
  `    if ($l) { $l } else { 'agy task' }`,
  `  }`,
  `}`,
].join('\n')

// After the Gemini rings: how many `agy -p` tasks run in the background; nothing while none run or the list is unknown
export function geminiNote(tasks: readonly string[] | null | undefined): string {
  return tasks?.length ? `${tasks.length} tác vụ nền` : ''
}

// The Gemini label's tooltip: one line per running task
export function geminiTooltip(tasks: readonly string[] | null | undefined): string {
  if (!tasks) return 'Gemini: chưa đọc được tác vụ chạy nền'
  if (!tasks.length) return 'Gemini: không có tác vụ nào đang chạy nền'
  return [`Gemini: ${tasks.length} tác vụ đang chạy nền`, ...tasks.map(t => `• ${t}`)].join('\n')
}

let geminiBusy = false // agy can take seconds; never stack runs

async function readClaude($: Engine) {
  const s = await $.session.usage()
  await update($, usage, u => apply(u, {
    ctx: { pct: s.context.percent ?? u.ctx.pct, resetsAt: null },
    c5: s.rateLimits.length ? fromLimits(s.rateLimits, 'five_hour') : u.c5,
    c7: s.rateLimits.length ? fromLimits(s.rateLimits, 'seven_day') : u.c7,
  }))
}

async function readGemini($: Engine) {
  if (geminiBusy) return
  geminiBusy = true
  const patch: Partial<Usage> = {}
  try {
    const { exitCode, stdout } = await $.process.run(['agy', 'usage', '--json'], { timeoutMs: 30000 })
    const g = exitCode === 0 ? parseAgyUsage(stdout) : null
    if (g) Object.assign(patch, g)
  } catch {
    // agy missing, offline or slow: keep the last reading
  }
  try {
    const r = await $.process.run(['powershell', '-NoProfile', '-NonInteractive', '-Command', LIST_AGY], { timeoutMs: 15000 })
    if (r.exitCode === 0) patch.tasks = parseAgyTasks(r.stdout)
  } catch {
    // no PowerShell: keep the last list
  }
  try {
    await update($, usage, u => apply(u, patch))
  } finally {
    geminiBusy = false
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await readClaude($)
    void readGemini($) // not awaited: agy takes seconds and the session should not wait on it
    // every minute (also redraws the reset countdowns), plus after each turn (below)
    $.clock.every(60000, () => {
      void readClaude($).catch(() => {})
      void readGemini($)
    })
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await update($, usage, u => apply(u, {
      ctx: { pct: e.context.percent ?? u.ctx.pct, resetsAt: null },
      c5: e.rateLimits.length ? fromLimits(e.rateLimits, 'five_hour') : u.c5,
      c7: e.rateLimits.length ? fromLimits(e.rateLimits, 'seven_day') : u.c7,
    }))
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    void readGemini($)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    // the terminal has no Svg
    if (e.props.hasSurvey || e.surface === 'terminal') return next(e)
    const u = await read($, usage)
    // a plain image, never isInteractive: an interactive Svg is a frame that reloads, and flashes, at every new drawing
    // Rings are plain images, which swap without a flash. Only the "│ Gemini" label is interactive, for its tooltip:
    // an interactive Svg is a frame that reloads (and flashes) at each new drawing, and the label changes only with the task list.
    const now = await $.clock.now()
    const claude = drawSvg([{ name: 'Claude', color: FG, rings: [{ gauge: u.ctx, label: 'context' }, { gauge: u.c5, label: '5h' }, { gauge: u.c7, label: '7d' }] }], now, { right: 0 })
    const tip = geminiTooltip(u.tasks)
    const label = drawLabel('Gemini', tip)
    const gemini = drawSvg([{ name: '', color: FG, note: geminiNote(u.tasks), rings: [{ gauge: u.g5, label: '5h' }, { gauge: u.g7, label: '7d' }] }], now, { left: 0 })
    const { Svg, Box } = $.ui.resolve(e)
    const pct = (g: Gauge) => (g.pct === null ? 'unknown' : `${Math.round(g.pct)}%`)
    return (
      <Box flexDirection="row" alignItems="center">
        <Svg source={claude.source} alt={`Claude context ${pct(u.ctx)}, 5-hour ${pct(u.c5)}, 7-day ${pct(u.c7)}`} width={claude.width} height={H} />
        <Svg source={label.source} alt={tip} width={label.width} height={H} isInteractive />
        <Svg source={gemini.source} alt={`Gemini 5-hour ${pct(u.g5)}, 7-day ${pct(u.g7)}`} width={gemini.width} height={H} />
      </Box>
    )
  })
}
