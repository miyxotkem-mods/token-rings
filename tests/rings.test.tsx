import { expect, test } from 'claude-code/testing'

import { apply, dogTurn, drawDog, drawRing, drawTip, geminiTooltip, newest, parseAgyTasks, parseAgyUsage, stamped, untilReset } from '../hooks/register'

const NOW = Date.parse('2026-12-03T12:00:00Z')

test('reset countdown reads like the desktop app', async () => {
  expect(untilReset('2026-12-03T15:30:00Z', NOW)).toBe('3h30')
  expect(untilReset('2026-12-05T20:00:00Z', NOW)).toBe('2d8h')
  expect(untilReset('2026-12-03T12:12:30Z', NOW)).toBe('12m')
  expect(untilReset('2026-12-03T11:00:00Z', NOW)).toBe('')
  expect(untilReset(null, NOW)).toBe('')
})

const g = (pct: number | null, prev?: number | null) => ({ pct, resetsAt: null, prev })

test('a ring is white on gray, and an unknown one is the track alone', () => {
  const ring = drawRing(g(42))
  expect(ring.startsWith('<svg')).toBe(true)
  expect(ring).toContain('stroke="#ececec"')
  expect(drawRing(g(null)).match(/<circle/g)?.length).toBe(1)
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

test('a ring is yellow from 70% and red from 90%, and both pulse', () => {
  expect(drawRing(g(69))).not.toContain('#ffcc4d')
  expect(drawRing(g(70))).toContain('stroke="#ffcc4d"')
  expect(drawRing(g(89))).toContain('stroke="#ffcc4d"')
  expect(drawRing(g(90))).toContain('stroke="#ff5f56"')
  expect(drawRing(g(85))).toContain('pulse 2s')
  expect(drawRing(g(10))).not.toContain('pulse 2s')
  expect(drawRing(g(95))).toContain('pulse 0.8s')
  expect(drawRing(g(95))).not.toContain('pulse 2s')
})

test('a changed ring sweeps from its last reading, an unchanged one does not', () => {
  expect(drawRing(g(50, 20))).toContain('@keyframes sweep{from{stroke-dasharray:8.8')
  expect(drawRing(g(30, 30))).not.toContain('sweep')
  expect(drawRing(g(30))).toContain('prefers-reduced-motion')
})

test('a write settles every ring, so only rings it changed sweep', () => {
  const g = (pct: number) => ({ pct, resetsAt: null })
  const u = { ctx: g(10), c5: g(20), c7: g(30), g5: g(40), g7: g(50) }
  const v = apply(u, { c5: g(25) })
  expect(v.c5.prev).toBe(20)
  expect(v.ctx.prev).toBe(10)
  expect(apply(v, { c5: g(25), ctx: g(10) })).toBe(v) // nothing shown changed: no new drawing
  expect(apply(v, { g5: g(41) }).c5.prev).toBe(25)
})

test('each task becomes a short title with its model and effort', () => {
  expect(parseAgyTasks('Write the login form\tgemini-4-hydrogen-xhigh\r\n  Add unit tests\tgemini-3.8-flash-low\r\n\r\n'))
    .toEqual(['Write the login form [gemini-4-hydrogen · xhigh]', 'Add unit tests [gemini-3.8-flash · low]'])
  expect(parseAgyTasks('Fix it\tsome-model')).toEqual(['Fix it [some-model]']) // no effort suffix: the model as given
  expect(parseAgyTasks('Fix it\t')).toEqual(['Fix it']) // no --model at all
  expect(parseAgyTasks(`${'x'.repeat(100)}\tgemini-4-neon-high`)).toEqual([`${'x'.repeat(47)}… [gemini-4-neon · high]`])
  expect(parseAgyTasks('')).toEqual([])
})

test('the Gemini tooltip lists the tasks on one line, in English, in a clear patch', () => {
  expect(geminiTooltip(['Write the login form [gemini-4-hydrogen · xhigh]', 'Add unit tests [gemini-3.8-flash · low]']))
    .toBe('Gemini: 2 background tasks — Write the login form [gemini-4-hydrogen · xhigh] · Add unit tests [gemini-3.8-flash · low]')
  expect(geminiTooltip(['One'])).toBe('Gemini: 1 background task — One')
  expect(geminiTooltip([])).toBe('Gemini: no background tasks')
  expect(geminiTooltip(undefined)).toBe('Gemini: background tasks not read yet')
  const tip = drawTip('a <b> & c')
  expect(tip).toContain('<title>a &lt;b> &amp; c</title>')
  expect(tip).toContain('fill="transparent"')
})

test('a new task list is a change, the same list is not', () => {
  const g = (pct: number) => ({ pct, resetsAt: null })
  const u = { ctx: g(1), c5: g(2), c7: g(3), g5: g(4), g7: g(5) }
  const v = apply(u, { tasks: [] })
  expect(v).not.toBe(u)
  expect(apply(v, { tasks: [] })).toBe(v)
})

test('sessions share the newest reading, and ignore a store value of another shape', () => {
  const old = { at: 1 }, fresh = { at: 2 }
  expect(newest(old, fresh)).toBe(fresh)
  expect(newest(fresh, old)).toBe(fresh)
  expect(newest(null, old)).toBe(old)
  expect(newest(old, null)).toBe(old)
  expect(newest(null, null)).toBeNull()
  expect(stamped({ at: 5, c5: {} })).toEqual({ at: 5, c5: {} })
  expect(stamped({ c5: {} })).toBeNull()
  expect(stamped('x')).toBeNull()
  expect(stamped(undefined)).toBeNull()
})

test('a spent ring carries a ! and pulses; a full one is a whole green ring with a check', () => {
  expect(drawRing(g(100))).toContain('<rect')
  expect(drawRing(g(100))).toContain('pulse 0.8s')
  expect(drawRing(g(99))).not.toContain('<rect')
  const full = drawRing(g(0))
  expect(full).toContain('stroke="#5dcaa5"')
  expect(full).toContain('<path')
  expect(full).toContain('stroke-dasharray="44.0')
  expect(drawRing(g(3))).not.toContain('<path')
})

test('a refilled ring spins as it draws itself whole, then draws its check; a full one stays still', () => {
  const refilled = drawRing(g(0, 64))
  expect(refilled).toContain('@keyframes sweep{from{stroke-dasharray:0 ')
  expect(refilled).toContain('animation:spin 1s')
  expect(refilled).toContain('animation:tick .4s ease-out 1s both')
  for (const still of [drawRing(g(0, 0)), drawRing(g(0))]) {
    expect(still).not.toContain('spin')
    expect(still).not.toContain('tick')
  }
})

test('colors off: white rings, but the pulse, the ! and the check stay', () => {
  for (const p of [0, 80, 95, 100]) {
    const ring = drawRing(g(p), false)
    expect(ring).not.toMatch(/#ffcc4d|#ff5f56|#5dcaa5/)
  }
  expect(drawRing(g(80), false)).toContain('pulse 2s')
  expect(drawRing(g(100), false)).toContain('<rect')
  expect(drawRing(g(0), false)).toContain('<path')
})

test('/ring-colors flips the colors and keeps the choice for every session', async ($, on) => {
  const saved: unknown[] = []
  on('store.set', (_, e) => { saved.push((e as { value: unknown }).value); return { value: { isSet: true } } })
  const run = () => $.command.run({ command: 'ring-colors' } as never) as Promise<{ text: string }>
  expect((await run()).text).toBe('Ring colors off.')
  expect((await run()).text).toBe('Ring colors on.')
  expect(saved).toEqual([false, true])
})

test('a ring just spent sends a wave through it and fades its ! in; one that stays spent only pulses', () => {
  const spent = drawRing(g(100, 93))
  expect(spent).toContain('animation:wave .9s ease-out .9s both')
  expect(spent).toContain('animation:show .3s ease-out .9s backwards,pulse 0.8s')
  for (const still of [drawRing(g(100, 100)), drawRing(g(100))]) {
    expect(still).not.toContain('wave')
    expect(still).toContain('pulse 0.8s')
  }
})

test('the dog always faces the way it runs, and snatches the name when the name goes', () => {
  const turn = dogTurn()
  turn.forEach(([p, x, f], i) => {
    if (!i) return
    const [q, w] = turn[i - 1]
    expect(p).toBeGreaterThan(q)
    if (x !== w) expect(Math.sign(x - w)).toBe(f)
  })
  expect(turn.find(([, , f], i) => i && f === -1 && turn[i + 1]?.[1] === turn[i][1])?.[0]).toBe(76) // the snatch, 38% of the period
  const claude = drawDog('Claude', false)
  expect(claude).toContain('0%,38%{transform:scale(1);opacity:1}')
  expect(claude).toContain('>Claude</text>')
  expect(claude).not.toContain('-30s')
  expect(drawDog('Gemini', true)).toContain('linear -30s infinite')
  expect(drawDog('a<b', false)).toContain('a&lt;b')
})

test('the band draws each group name with its dog', async ($, on) => {
  on('clock.now', () => ({ value: NOW }))
  const ui = await $.ui.mount({ plugin: 'token-rings', surface: 'desktop', component: 'AbovePrompt', props: { hasSurvey: false } as never })
  const svgs = await ui.findAll({ type: 'Svg' }) as { props?: { alt?: string } }[]
  expect(svgs.map(s => s.props?.alt)).toEqual(expect.arrayContaining(['Claude', 'Gemini']))
  await ui.unmount()
})
