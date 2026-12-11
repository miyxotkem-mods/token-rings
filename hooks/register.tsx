import { atom, read, update } from 'claude-code'
import type { Engine, Register, SessionRateLimit } from 'claude-code'

import type { Gauge, Usage } from '../types'


const EMPTY: Gauge = { pct: null, resetsAt: null }
const usage = atom({ plugin: 'token-rings', key: 'usage' } as const, {
  ctx: EMPTY, c5: EMPTY, c7: EMPTY, g5: EMPTY, g7: EMPTY,
} as Usage)
// /ring-colors: yellow, red and green on or off; the pulse, the ! and the check stay either way
const colors = atom({ plugin: 'token-rings', key: 'colors' } as const, true)

// monochrome: white figures and arcs on a dark track, gray labels
const FG = '#ececec'
const MUTED = '#9a9a9a'
const TRACK = '#4a4a4a'
const YELLOW = '#ffcc4d' // arc and figure from WARN, red from DANGER; both pulse
const RED = '#ff5f56'
const GREEN = '#5dcaa5' // a full quota (0% used)
const WARN = 70
const DANGER = 90
const isFull = (p: number | null) => p !== null && Math.round(p) <= 0
const ink = (p: number | null, colored = true) =>
  p === null ? MUTED : !colored ? FG : p >= DANGER ? RED : p >= WARN ? YELLOW : isFull(p) ? GREEN : FG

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


const R = 7
const RING = 2 * R + 3 // ring plus its stroke

const svgOf = (width: number, height: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" >${body}</svg>`

// One ring as its own small image. Motion is CSS inside it: the arc sweeps from its last reading (gauge.prev),
// and a yellow or red one pulses. Spent (100%) it carries a !; full (0%) it is a whole ring with a check. Just refilled,
// the ring spins once as it draws itself whole, then the check is drawn in. Just spent, the ring closes, a red wave
// runs out through it, and the ! fades in.
const CHECK_LEN = 8.1 // length of the check's path, for drawing it in
export function drawRing(g: Gauge, colored = true): string {
  const C = 2 * Math.PI * R
  const c = RING / 2
  const arc = (p: number) => ((Math.min(100, Math.max(0, p)) / 100) * C).toFixed(1)
  const parts = [`<circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="${TRACK}" stroke-width="2.5"/>`]
  const css = ['@keyframes pulse{50%{opacity:.35}}', '@media (prefers-reduced-motion:reduce){*{animation:none!important}}']
  if (g.pct !== null) {
    const full = isFull(g.pct)
    const refilled = full && g.prev != null && Math.round(g.prev) > 0
    const spent = g.pct >= 100 && g.prev != null && Math.round(g.prev) < 100
    const anims: string[] = []
    if (refilled) {
      css.push(`@keyframes sweep{from{stroke-dasharray:0 ${C.toFixed(1)}}}`, '@keyframes spin{from{transform:rotate(-360deg)}}',
        `@keyframes tick{from{stroke-dashoffset:${CHECK_LEN}}}`)
      anims.push('sweep 1s ease-in-out')
    } else if (g.prev != null && Math.round(g.prev) !== Math.round(g.pct)) {
      css.push(`@keyframes sweep{from{stroke-dasharray:${arc(g.prev)} ${C.toFixed(1)}}}`)
      anims.push('sweep .9s ease-out')
    }
    // yellow pulses slowly; red, faster
    if (g.pct >= WARN) anims.push(`pulse ${g.pct >= DANGER ? '0.8s' : '2s'} ease-in-out infinite`)
    const style = anims.length ? ` style="animation:${anims.join(',')}"` : ''
    const color = ink(g.pct, colored)
    const ring = `<circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="${arc(full ? 100 : g.pct)} ${C.toFixed(1)}" transform="rotate(-90 ${c} ${c})"${style}/>`
    parts.push(refilled ? `<g style="transform-origin:${c}px ${c}px;animation:spin 1s ease-in-out">${ring}</g>` : ring)
    if (g.pct >= 100) {
      // the image ends just past the ring, so the wave starts inside it and fades at the edge
      if (spent) {
        css.push('@keyframes wave{from{transform:scale(.45);opacity:0}15%{opacity:.9}to{transform:scale(1.18);opacity:0}}', '@keyframes show{from{opacity:0}}')
        parts.push(`<circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="${color}" stroke-width="1.2" style="transform-box:view-box;transform-origin:${c}px ${c}px;animation:wave .9s ease-out .9s both"/>`)
      }
      const bang = spent ? ' style="animation:show .3s ease-out .9s backwards,pulse 0.8s ease-in-out 1.2s infinite"' : style
      parts.push(`<g fill="${color}"${bang}><rect x="${c - 0.9}" y="4.4" width="1.8" height="5.4" rx="0.9"/><circle cx="${c}" cy="12.2" r="1"/></g>`)
    } else if (full) {
      const draw = refilled ? ` stroke-dasharray="${CHECK_LEN}" style="animation:tick .4s ease-out 1s both"` : ''
      parts.push(`<path d="M5.7 8.8l2 2 3.6-3.8" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"${draw}/>`)
    }
  }
  return svgOf(RING, RING, `<style>${css.join('')}</style>${parts.join('')}`)
}

// The thin rule between the Claude and Gemini groups
const DIVIDER = svgOf(1, RING, `<line x1="0.5" y1="1" x2="0.5" y2="${RING - 1}" stroke="${TRACK}" stroke-width="1"/>`)

// A clear patch laid over the word "Gemini" that carries the tooltip. Drawn interactive (a frame), it reloads only when
// the tooltip changes, and being clear, that reload shows nothing.
export const TIP_W = 48
export const TIP_H = 20
const escXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
export const drawTip = (tooltip: string) =>
  svgOf(TIP_W, TIP_H, `<title>${escXml(tooltip)}</title><rect width="100%" height="100%" fill="transparent" style="cursor:default"/>`)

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

const EFFORTS = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max']

// One entry per running `agy -p` task (a delegate, review or team worker), from LIST_AGY's "<brief line>\t<--model value>"
// lines: the first line of the brief that is not a heading, cut short, then its model and effort, as in
// "Implement the climb card [gemini-4-hydrogen · xhigh]". agy names a model "<family>-<effort>".
export function parseAgyTasks(stdout: string): string[] {
  return stdout.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
    const [brief = '', model = ''] = l.split('\t')
    const title = brief.length > 48 ? `${brief.slice(0, 47).trimEnd()}…` : brief
    if (!model) return title
    const dash = model.lastIndexOf('-')
    const effort = model.slice(dash + 1)
    return EFFORTS.includes(effort) ? `${title} [${model.slice(0, dash)} · ${effort}]` : `${title} [${model}]`
  })
}

// shortcut: Windows only (PowerShell + CIM); elsewhere the list stays unknown, add a ps-based query if that matters
const LIST_AGY = [
  '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
  `Get-CimInstance Win32_Process -Filter "Name='agy.exe'" | ForEach-Object {`,
  `  $c = $_.CommandLine; $i = $c.IndexOf(' -p ')`,
  `  if ($i -ge 0) {`,
  `    $l = $c.Substring($i + 4).TrimStart(' ', '"') -split '\\r?\\n' | ForEach-Object { $_.Trim() } | Where-Object { $_ -and -not $_.StartsWith('#') } | Select-Object -First 1`,
  `    if (-not $l) { $l = 'agy task' }`,
  // the last --model on the line: the brief before it may quote the flag too
  `    $m = [regex]::Matches($c, '--model\\s+"?([^\\s"]+)') | Select-Object -Last 1`,
  `    $l + [char]9 + $(if ($m) { $m.Groups[1].Value } else { '' })`,
  `  }`,
  `}`,
].join('\n')

// The Gemini tooltip, on one line: the app's tooltips fold line breaks
export function geminiTooltip(tasks: readonly string[] | null | undefined): string {
  if (!tasks) return 'Gemini: background tasks not read yet'
  if (!tasks.length) return 'Gemini: no background tasks'
  return `Gemini: ${tasks.length} background task${tasks.length > 1 ? 's' : ''} — ${tasks.join(' · ')}`
}

let geminiBusy = false // agy can take seconds; never stack runs

// Readings shared by all sessions through $.store (one JSON file they all read). A session's own rate limits are those
// of its last request, so an idle one would show old figures; and one agy run after a turn serves every session.
type SharedClaude = { c5: Gauge; c7: Gauge; at: number }
type SharedGemini = { g5?: Gauge; g7?: Gauge; tasks?: string[]; at: number }
const GEMINI_EVERY = 55000 // a session starting this soon after another's reading takes it instead of running agy

// the store is a file on disk: take only what has the shape we wrote
export const stamped = <T extends { at: number }>(v: unknown): T | null =>
  v && typeof v === 'object' && typeof (v as { at?: unknown }).at === 'number' ? v as T : null

export const newest = <T extends { at: number }>(a: T | null, b: T | null): T | null =>
  !a ? b : !b ? a : b.at > a.at ? b : a

let mine: SharedClaude | null = null // this session's last fresh rate limits

async function readClaude($: Engine) {
  const s = await $.session.usage()
  const shared = stamped<SharedClaude>(await $.store.get('claude').catch(() => null))
  const best = newest(mine, shared)
  await update($, usage, u => apply(u, {
    ctx: { pct: s.context.percent ?? u.ctx.pct, resetsAt: null },
    c5: best ? best.c5 : s.rateLimits.length ? fromLimits(s.rateLimits, 'five_hour') : u.c5,
    c7: best ? best.c7 : s.rateLimits.length ? fromLimits(s.rateLimits, 'seven_day') : u.c7,
  }))
}

// force: after a turn, read now rather than take another session's reading up to GEMINI_EVERY old
async function readGemini($: Engine, force = false) {
  if (geminiBusy) return
  geminiBusy = true
  try {
    const now = await $.clock.now()
    let shared: SharedGemini | null = null
    let version: number | undefined
    try {
      const held = await $.store.get('gemini', { isVersioned: true })
      shared = stamped<SharedGemini>(held.value)
      version = held.version
    } catch {
      // store locked or unreadable: read agy here, as before
    }
    if (!force && shared && now - shared.at < GEMINI_EVERY) {
      const { g5, g7, tasks } = shared
      await update($, usage, u => apply(u, { ...(g5 && { g5 }), ...(g7 && { g7 }), ...(tasks && { tasks }) }))
      return
    }
    // claim this run, so the other sessions take its result instead of starting agy themselves
    if (version !== undefined) {
      const claim = await $.store.set('gemini', { ...shared, at: now }, { ifVersion: version }).catch(() => null)
      if (claim && !claim.isSet) return
    }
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
    await $.store.set('gemini', { ...shared, ...patch, at: now }).catch(() => {})
    await update($, usage, u => apply(u, patch))
  } finally {
    geminiBusy = false
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await readClaude($)
    void readGemini($) // not awaited: agy takes seconds and the session should not wait on it
    // every minute: Claude rings and reset countdowns. Gemini only after each turn (below):
    // agy opens console windows for its MCP servers, which flashed on screen every minute
    const syncColors = async () => {
      const v = await $.store.get('colors').catch(() => null)
      if (typeof v === 'boolean') await update($, colors, () => v)
    }
    await syncColors()
    await $.command.register({ name: 'ring-colors', description: 'Turn the ring colors (yellow, red, green) on or off' })
    $.clock.every(60000, () => {
      void syncColors().catch(() => {})
      void readClaude($).catch(() => {})
    })
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    // fresh from this session's own request: hand it to the idle sessions too
    if (e.rateLimits.length) {
      mine = { c5: fromLimits(e.rateLimits, 'five_hour'), c7: fromLimits(e.rateLimits, 'seven_day'), at: await $.clock.now() }
      void $.store.set('claude', mine).catch(() => {})
    }
    await update($, usage, u => apply(u, {
      ctx: { pct: e.context.percent ?? u.ctx.pct, resetsAt: null },
      c5: e.rateLimits.length && mine ? mine.c5 : u.c5,
      c7: e.rateLimits.length && mine ? mine.c7 : u.c7,
    }))
    return next(e)
  })

  on('command.run', { command: 'ring-colors' }, async $ => {
    let lit = true
    await update($, colors, v => (lit = !v))
    await $.store.set('colors', lit).catch(() => {}) // every session, and the next ones
    return { text: `Ring colors ${lit ? 'on' : 'off'}.` }
  })

  on('turn.complete', async ($, e, next) => {
    void readGemini($, true)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    // the terminal has no Svg
    if (e.props.hasSurvey || e.surface === 'terminal') return next(e)
    const u = await read($, usage)
    const colored = await read($, colors)
    // Rings are small plain images, which swap without a flash; figures and labels are the app's own Text, so the app
    // measures them. Items never shrink or wrap, and the row spreads them evenly across the band.
    const now = await $.clock.now()
    const { Svg, Box, Text } = $.ui.resolve(e)
    const pct = (g: Gauge) => (g.pct === null ? '--%' : `${Math.round(g.pct)}%`)
    const tip = geminiTooltip(u.tasks)
    const item =(key: string, g: Gauge, name: string, lead?: JSX.Element) => {
      const left = untilReset(g.resetsAt, now)
      return (
        <Box key={key} flexDirection="row" alignItems="center" gap="sm" flexShrink={0}>
          {lead}
          <Svg source={drawRing(g, colored)} alt={`${name} ${pct(g)}`} width={RING} height={RING} />
          <Text size="footnote" tabular wrap="truncate-end">
            <Text color={ink(g.pct, colored)} weight="semibold">{pct(g)}</Text>
            <Text color={MUTED}>{left ? ` ${name} · ${left}` : ` ${name}`}</Text>
          </Text>
        </Box>
      )
    }
    const name = (text: string) => <Text size="footnote" color={FG} weight="semibold" wrap="truncate-end">{text}</Text>
    // five items: equal padding at both ends, the room left over spread evenly between items (the gap is only a minimum);
    // each group's name rides in its first item, the divider before "Gemini"
    // paddingTop: the band sits its row ~2 px high; 0.15 of a cell above it (~3 px) lowers it ~1.5 px to the middle ("xs" was too much)
    return (
      <Box flexDirection="row" alignItems="center" justifyContent="space-between" flexGrow={1} width="100%" gap="sm" paddingX="md" paddingTop={0.15}>
        {item('ctx', u.ctx, 'context', name('Claude'))}
        {item('c5', u.c5, '5h')}
        {item('c7', u.c7, '7d')}
        {item('g5', u.g5, '5h', (
          <Box flexDirection="row" alignItems="center" gap="md">
            <Svg source={DIVIDER} alt="" width={1} height={RING} />
            <Box position="relative">
              {name('Gemini')}
              <Box position="absolute" top={0} left={0}>
                <Svg source={drawTip(tip)} alt={tip} width={TIP_W} height={TIP_H} isInteractive />
              </Box>
            </Box>
          </Box>
        ))}
        {item('g7', u.g7, '7d')}
      </Box>
    )
  })
}
