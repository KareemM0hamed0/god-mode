import { it, expect } from 'vitest'
import { frontier, type CouncilOrder, type World } from '../src/model'
import { createWorld, step, run, act, hashState, check } from '../src/engine'
import { History } from '../src/history'
const issue = (w: World, decision: CouncilOrder['decision'], at: number, from: number) =>
  act(w, { tool: 'council', decision, at, from })
it('builds settlements from zero with real worker shifts and wood consumption', () => {
  const w = createWorld(frontier)
  expect(w.towns.every((v) => !v.houses.length && !v.wood && !v.colony!.phase)).toBe(true)
  const reached = new Set<number>()
  for (let t = 0; t < 215; t++) {
    reached.add(w.towns[0].colony!.phase)
    step(w)
    expect(check(w)).toBe(true)
  }
  expect([...reached]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  for (const v of w.towns) {
    const c = v.colony!
    expect(v.at).not.toBe(c.origin)
    expect(w.terrain[v.at]).toBe(0)
    expect(c.woodSpent).toBe(56)
    expect(v.houses.length).toBeGreaterThanOrEqual(3)
    expect(c.options[0].votes).toBeGreaterThan(0)
  }
})
it('changes the winning site after drought without changing the seed', () => {
  const a = run(createWorld(frontier), 8)
  const b = createWorld(frontier)
  act(b, { tool: 'dry', at: a.towns[0].at })
  run(b, 8)
  expect(a.towns[0].at).not.toBe(b.towns[0].at)
  expect(run(createWorld(frontier), 8).towns[0].at).toBe(a.towns[0].at)
})
it('cannot construct an empty village without timber', () => {
  const w = run(createWorld(frontier), 8)
  w.trees = []
  run(w, 50)
  expect(
    w.towns.every((v) => v.colony?.phase === 2 && !v.wood && !v.colony.progress && !v.houses.length),
  ).toBe(true)
})
it('autonomously forms alliances, fights, reinforces and settles into truce', () => {
  const w = createWorld(frontier)
  const states = new Set<string>()
  let aid = false
  for (let i = 0; i < 24 * 22; i++) {
    step(w)
    for (const l of w.links) {
      states.add(l.status)
      if (l.pact!.war?.support.length) aid = true
    }
  }
  for (const s of ['حياد', 'تبادل تجاري', 'تحالف', 'حظر', 'حرب', 'هدنة'])
    expect(states.has(s)).toBe(true)
  expect(aid).toBe(true)
  expect(w.links.some((l) => l.pact!.verdict)).toBe(true)
  expect(check(w)).toBe(true)
})
it('uses actual guards, levies provisions and recalls troops after a bridge cut', () => {
  const w = run(createWorld(frontier), 240)
  issue(w, 'alliance', 2, 1)
  const before = w.towns[0].grain
  issue(w, 'raid', 0, 0)
  const war = w.links[0].pact!.war!
  const p = w.people[war.units[0]]
  expect(war.support.length).toBeGreaterThan(0)
  expect(w.towns[0].grain).toBeLessThan(before)
  const at = p.at
  step(w)
  expect(p.at).not.toBe(at)
  act(w, { tool: 'bridge', at: w.bridges[0] })
  run(w, 18)
  expect(w.links[0].status).toBe('هدنة')
  expect(w.links[0].pact!.verdict).toContain('انقطاع')
  expect(p.duty).toBeUndefined()
  expect(check(w)).toBe(true)
})
it('does not allow raids on allies or during an armistice, transfers food exactly once', () => {
  const w = run(createWorld(frontier), 240)
  const a = w.towns[1].grain,
    b = w.towns[2].grain
  issue(w, 'aid', 2, 1)
  expect(w.towns[1].grain).toBeLessThan(a)
  expect(w.towns[1].grain + w.towns[2].grain).toBe(a + b)
  issue(w, 'alliance', 2, 1)
  expect(() => issue(w, 'raid', 2, 1)).toThrow()
  issue(w, 'leave', 2, 1)
  issue(w, 'raid', 2, 1)
  issue(w, 'peace', 2, 1)
  expect(() => issue(w, 'raid', 2, 1)).toThrow()
  expect(check(w)).toBe(true)
})
it('restores a war in flight and forks the action without changing the saved future', () => {
  const h = new History(frontier)
  h.advance(240)
  h.apply({ tool: 'council', decision: 'alliance', at: 2, from: 1 })
  h.apply({ tool: 'council', decision: 'raid', at: 0, from: 0 })
  h.advance(7)
  const copy = History.load(JSON.parse(JSON.stringify(h.save())))
  expect(hashState(h.w)).toBe(hashState(copy.w))
  h.advance(200)
  copy.advance(200)
  expect(hashState(h.w)).toBe(hashState(copy.w))
  copy.undo()
  expect(copy.w.links[2].status).toBe('تحالف')
  expect(copy.w.links[0].pact!.war).toBeUndefined()
  copy.jump(0, 447)
  expect(hashState(h.w)).toBe(hashState(copy.w))
})
it('supports 1000 settlers without losing the accounts', () => {
  const w = run(createWorld({ ...frontier, big: true, seed: 'thousand-1' }), 24 * 15)
  expect(w.towns.every((v) => v.colony?.phase === 9)).toBe(true)
  expect(check(w)).toBe(true)
}, 30000)
it('recalls reinforcements after ending a pact', () => {
  const w = run(createWorld(frontier), 240)
  issue(w, 'alliance', 2, 1)
  issue(w, 'raid', 0, 0)
  const war = w.links[0].pact!.war!
  const supporter = war.support[0]
  issue(w, 'leave', 2, 1)
  expect(war.support).toHaveLength(0)
  expect(w.people[supporter].duty).toBeUndefined()
  expect(w.people[supporter].task).toBe(12)
})
it('does not fork the past on a rejected declaration', () => {
  const h = new History(frontier)
  h.advance(240)
  h.jump(0, 2)
  expect(() => h.apply({ tool: 'council', at: 0, from: 0, decision: 'raid' })).toThrow()
  expect(h.branches).toHaveLength(1)
})
