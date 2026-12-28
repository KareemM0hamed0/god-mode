import { it, expect } from 'vitest'
import { createWorld, run, act, hashState, snapshot, restore, check } from '../src/engine'
it('delivers the original cargo and charges exactly once', () => {
  const w = createWorld(),
    [, b] = w.towns
  const money = b.money
  run(w, 24)
  expect(b.received).toBe(1)
  expect(money - b.money).toBe(60)
  expect(w.people[0].cargo).toBe(0)
  expect(check(w)).toBe(true)
})
it('blocks, preserves the cargo, then resumes after repair', () => {
  const w = createWorld()
  act(w, { tool: 'bridge', at: w.bridges[0] })
  run(w, 24)
  expect(w.towns[1].received).toBe(0)
  expect(w.people[0].cargo).toBe(20)
  expect(w.people[0].reason).toContain('مغلق')
  act(w, { tool: 'bridge', at: w.bridges[0] })
  run(w, 24)
  expect(w.towns[1].received).toBe(1)
})
import { History, measure } from '../src/history'
import { decide, step } from '../src/engine'
import { bridgeSpan } from '../src/model'
it('uses a longer northern crossing when the direct crossing is cut', () => {
  const w = createWorld(),
    b = w.rivers[11] + w.w * 11
  w.bridges.push(b)
  act(w, { tool: 'bridge', at: w.bridges[0] })
  let used = false
  for (let t = 0; t < 60; t++) {
    step(w)
    const pos = w.people[0].at
    if (bridgeSpan(w, b).includes(pos)) used = true
    expect(bridgeSpan(w, w.bridges[0])).not.toContain(pos)
    if (t === 23) expect(w.towns[1].received).toBe(0)
  }
  expect(used).toBe(true)
  expect(w.towns[1].received).toBe(1)
})
it('evacuates a laden merchant on collapse, accounting for every unit', () => {
  const w = createWorld()
  run(w, 7)
  expect(bridgeSpan(w, w.bridges[0])).toContain(w.people[0].at)
  act(w, { tool: 'bridge', at: w.bridges[0] })
  expect(w.terrain[w.people[0].at]).toBe(0)
  expect(check(w)).toBe(true)
  run(w, 120)
  expect(check(w)).toBe(true)
})
it('replays 2,400 ticks with equal state under different frame batching', () => {
  const replay = (batch: number) => {
    const w = createWorld()
    for (let i = 0; i < 2400; i += batch) {
      if (i === 120) act(w, { tool: 'dry', at: w.towns[1].field })
      if (i === 240) act(w, { tool: 'flood', at: w.towns[0].gate })
      if (i === 360) act(w, { tool: 'fire', at: w.towns[1].at })
      run(w, batch)
      if (!check(w)) throw Error('accounting at ' + i)
    }
    return hashState(w)
  }
  const baseline = replay(1)
  expect(replay(1)).toBe(baseline)
  expect(replay(5)).toBe(baseline)
  expect(replay(20)).toBe(baseline)
}, 30000)
it('rebuilds both histories from command-only saves, including multiple orders per tick', () => {
  const h = new History()
  h.advance(4)
  const t = h.w.t
  const a = restore(snapshot(h.w))
  h.advance(720)
  const original = hashState(h.w)
  h.jump(0, t)
  expect(hashState(h.w)).toBe(hashState(a))
  h.apply({ tool: 'bridge', at: h.w.bridges[0] })
  h.apply({ tool: 'rain', at: h.w.towns[1].field })
  h.advance(720)
  const forked = hashState(h.w)
  expect(forked).not.toBe(original)
  const imported = History.load(JSON.parse(JSON.stringify(h.save())))
  expect(hashState(imported.w)).toBe(forked)
  imported.jump(0, t + 720)
  expect(hashState(imported.w)).toBe(original)
  const out = imported.compare(0, 1, t + 720)
  expect(out[1].value).toEqual(measure(h.w))
  expect(hashState(imported.w)).toBe(original)
})
it('validates save format and order timestamps', () => {
  const data = new History().save()
  expect(() => History.load({ ...data, version: 6 })).toThrow()
  data.branches[0].orders.push({ t: 45, at: 1, tool: 'gift' })
  expect(() => History.load(data)).toThrow()
})
it('a hungry worker switches to eating, and only one worker gets the last grain', () => {
  const w = createWorld(),
    v = w.towns[0]
  const [a, b] = w.people.slice(1, 3)
  a.hunger = 0
  a.energy = 100
  decide(w, a)
  expect(a.task).toBe(3)
  v.grain = 1
  for (const p of [a, b]) {
    p.hunger = 55
    p.at = v.granary
    decide(w, p)
    expect(p.task).toBe(1)
  }
  step(w)
  expect(a.hunger).toBe(32)
  expect(b.hunger).toBe(56)
  expect(v.grain).toBeGreaterThanOrEqual(0)
})
it('drought reduces soil moisture and yields', () => {
  const a = createWorld(),
    b = restore(snapshot(a))
  act(b, { tool: 'dry', at: b.towns[0].field })
  run(a, 48)
  run(b, 48)
  expect(b.towns[0].moist).toBeLessThan(a.towns[0].moist)
  expect(b.towns[0].grain).toBeLessThan(a.towns[0].grain)
})
it('all intervention tools preserve ledgers and finite state', () => {
  const w = createWorld()
  for (const tool of ['tree', 'gift', 'fire', 'flood', 'dry', 'rain', 'bridge'] as const) {
    act(w, {
      tool,
      at: tool === 'bridge' ? w.bridges[0] : tool === 'tree' ? w.towns[0].gate : w.towns[1].field,
    })
    run(w, 25)
    expect(check(w)).toBe(true)
  }
})
it('forks before an order at tick zero and preserves the original future', () => {
  const h = new History(),
    initial = hashState(h.w)
  h.apply({ at: h.w.bridges[0], tool: 'bridge' })
  h.advance(200)
  const future = hashState(h.w)
  h.undo()
  expect(hashState(h.w)).toBe(initial)
  h.jump(0, 200)
  expect(hashState(h.w)).toBe(future)
})
