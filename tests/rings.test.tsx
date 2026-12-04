import { expect, test } from 'claude-code/testing'

import { apply, drawLabel, drawSvg, geminiNote, geminiTooltip, parseAgyTasks, parseAgyUsage, untilReset } from '../hooks/register'

const NOW = Date.parse('2026-12-03T12:00:00Z')

test('reset countdown reads like the desktop app', async () => {
  expect(untilReset('2026-12-03T15:30:00Z', NOW)).toBe('3h30')
  expect(untilReset('2026-12-05T20:00:00Z', NOW)).toBe('2d8h')
  expect(untilReset('2026-12-03T12:12:30Z', NOW)).toBe('12m')
  expect(untilReset('2026-12-03T11:00:00Z', NOW)).toBe('')
  expect(untilReset(null, NOW)).toBe('')
})

test('rings are white on gray, and unknown shows --%', async () => {
  const { source, width } = drawSvg(
    [
      { name: 'Claude', color: '#e8835f', rings: [{ gauge: { pct: 42, resetsAt: null }, label: 'context' }, { gauge: { pct: 93, resetsAt: '2026-12-03T15:30:00Z' }, label: '5h' }] },
      { name: 'Gemini', color: '#5fafff', rings: [{ gauge: { pct: null, resetsAt: null }, label: '7d' }] },
    ],
    NOW,
  )
  expect(source.startsWith('<svg')).toBe(true)
  expect(source).toContain('#ececec" font-weight="600">42%')
  expect(source).toContain('#ff5f56" font-weight="600" class="warn">93%')
  expect(source).toContain('5h · 3h30')
  expect(source).toContain('--%')
  expect(width).toBeGreaterThan(200)
})

test('the band draws the rings on the desktop', async ($, on) => {
  on('clock.now', () => ({ value: NOW }))
  const ui = await $.ui.mount({ plugin: 'token-rings', surface: 'desktop', component: 'AbovePrompt', props: { hasSurvey: false } as never })
  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  const svg = await ui.find({ type: 'Svg' }) as { props?: { isInteractive?: boolean } } | undefined
  expect(svg?.props?.isInteractive).toBeUndefined()
  await ui.unmount()
})

test('agy usage --json becomes used percent per window', async () => {
  const out = JSON.stringify({ command: { data: { groups: [{ buckets: [
    { window: 'weekly', remaining_fraction: 0.8643, reset_time: '2026-12-08T06:32:00Z' },
    { window: '5h', remaining_fraction: 0.7826, reset_time: '2026-12-03T15:28:29Z' },
  ] }] } } })
  expect(parseAgyUsage(out)).toEqual({
    g5: { pct: 22, resetsAt: '2026-12-03T15:28:29Z' },
    g7: { pct: 14, resetsAt: '2026-12-08T06:32:00Z' },
  })
  expect(parseAgyUsage('{}')).toBeNull()
})

test('a window is yellow from 80% and red from 90%', () => {
  const g = (pct: number | null) => ({ pct, resetsAt: null })
  const { source } = drawSvg([{ name: 'Claude', color: '#fff', rings: [79, 80, 89, 90].map(p => ({ gauge: g(p), label: 'a' })) }], 0)
  expect(source.match(/#ffcc4d/g)?.length).toBe(4) // 80% and 89%: arc + figure each
  expect(source.match(/#ff5f56/g)?.length).toBe(2) // 90%: arc + figure
})

const ring = (pct: number | null, prev?: number | null) => ({ gauge: { pct, resetsAt: null, prev }, label: 'x' })

test('a changed ring sweeps from its last reading, an unchanged one does not', () => {
  const { source } = drawSvg([{ name: 'Claude', color: '#fff', rings: [ring(50, 20), ring(30, 30)] }], 0)
  expect(source.match(/@keyframes s\d/g)?.length).toBe(1)
  expect(source).toContain('prefers-reduced-motion')
})

test('yellow and red rings pulse', () => {
  const { source } = drawSvg([{ name: 'Gemini', color: '#fff', rings: [ring(85), ring(10)] }], 0)
  expect(source.match(/pulse 2s/g)?.length).toBe(2) // the 85% arc (inline) + the .warn rule
  expect(source).toContain('class="warn"')
})

test('the Gemini group ends with its background task count', () => {
  expect(geminiNote(['Write the login form', 'Add unit tests'])).toBe('2 tác vụ nền')
  expect(geminiNote([])).toBe('')
  expect(geminiNote(undefined)).toBe('')
  const { source } = drawSvg([{ name: 'Gemini', color: '#fff', note: '2 tác vụ nền', rings: [ring(1)] }], 0)
  expect(source).toContain('>2 tác vụ nền</text>')
})

test('the task listing becomes one trimmed line per task', () => {
  expect(parseAgyTasks('Write the login form\r\n  Add unit tests\r\n\r\n')).toEqual(['Write the login form', 'Add unit tests'])
  expect(parseAgyTasks('x'.repeat(100))[0]).toHaveLength(70)
  expect(parseAgyTasks('')).toEqual([])
})

test('a write settles every ring, so only rings it changed sweep', () => {
  const g = (pct: number) => ({ pct, resetsAt: null })
  const u = { ctx: g(10), c5: g(20), c7: g(30), g5: g(40), g7: g(50) }
  const v = apply(u, { c5: g(25) })
  expect(v.c5.prev).toBe(20)
  expect(v.ctx.prev).toBe(10)
  expect(apply(v, { c5: g(25), ctx: g(10) })).toBe(v) // nothing shown changed: no new drawing
  const w = apply(v, { tasks: [] }) // first listing: unknown becomes empty, a change
  expect(w).not.toBe(v)
  expect(apply(w, { tasks: [] })).toBe(w)
  expect(apply(v, { g5: g(41) }).c5.prev).toBe(25)
})

test('only the Gemini label carries the tooltip; the rings beside it have no name', () => {
  const tip = geminiTooltip(['Write the login form', 'Add unit tests'])
  expect(tip.split('\n')).toEqual(['Gemini: 2 tác vụ đang chạy nền', '• Write the login form', '• Add unit tests'])
  expect(geminiTooltip([])).toContain('không có')
  expect(drawLabel('Gemini', tip).source).toContain('<title>Gemini: 2 tác vụ')
  const rings = drawSvg([{ name: '', color: '#fff', rings: [ring(1)] }], 0, { left: 0 }).source
  expect(rings).not.toContain('font-weight="600">Gemini')
  expect(rings).not.toContain('<title>')
})
