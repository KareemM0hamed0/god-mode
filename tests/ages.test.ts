import { expect, it } from 'vitest'
import { courts, relation } from '../src/model'
import { check, hashState, run, createWorld, act } from '../src/engine'
import { History } from '../src/history'
import { nation, type Edict20 } from '../src/ages'
const config = { ...courts, espionage: true, lives: true, civic: true, finalAge: true }
const order = (op: string, n = 0, target = 0, tab = 0): Edict20 => ({
  tool: 'age',
  at: 0,
  op,
  n,
  target,
  tab,
})
it('records treaties, covert operations, ballots and replayable political borders', () => {
  const h = new History(config)
  h.advance(24 * 24)
  const w = h.w
  const dest = w.towns.find((b) => b.id > 0 && b.colony?.phase === 9 && !relation(w, 0, b.id).pact?.war)!
  const l = relation(w, 0, dest.id)
  h.apply(order('treaty', 0, dest.id))
  h.apply(order('treaty', 1, dest.id))
  h.apply(order('treaty', 2, dest.id))
  expect(l.pact?.safe).toBeGreaterThan(w.t)
  expect(l.pact?.open).toBe(true)
  h.apply(order('train', 0, 0, 1))
  h.apply(order('spy', 0, dest.id, 1))
  h.apply(order('rule', 2, 0, 2))
  const n = nation(w.towns[0])
  expect(n.xp).toBeGreaterThan(12)
  expect(n.rule).toBe(2)
  expect(n.votes.reduce((a, b) => a + b, 0)).toBeGreaterThan(0)
  h.advance(24 * 6)
  expect(check(w)).toBe(true)
  expect(w.borders20?.at(-1)?.length).toBe(w.w * w.h)
  expect(h.save().version).toBe(20)
  expect(hashState(History.load(h.save()).w)).toBe(hashState(w))
  const before = hashState(w)
  h.jump(0, 23 * 24)
  h.advance(7 * 24)
  expect(hashState(h.w)).toBe(before)
  h.jump(0, 23 * 24)
  h.apply(order('weather', 8, 0, 5))
  expect(h.branches.length).toBe(2)
  h.jump(0, 30 * 24)
  expect(hashState(h.w)).toBe(before)
}, 60000)
it('ties exploration, discovery and settlement to ships and actual stocks', () => {
  const w = createWorld(config)
  run(w, 70 * 24)
  const v = w.towns[0],
    s = w.saga!,
    start = v.city!.ships
  expect(start).toBeGreaterThan(1)
  act(w, order('voyage', 1, 1, 4))
  expect(v.city!.ships).toBe(start - 2)
  run(w, 24 * 10)
  expect(s.islands[1].known).toContain(0)
  act(w, order('colony', 1, 0, 4))
  expect(s.islands[1].owner).toBe(0)
  act(w, order('liberty', 1, 0, 4))
  run(w, 24)
  expect(s.islands[1].free).toBe(true)
  expect(check(w)).toBe(true)
}, 60000)
it('keeps hazards, lost knowledge, archaeology, health and beliefs interactive', () => {
  const w = createWorld(config)
  run(w, 24 * 50)
  const v = w.towns[0],
    n = nation(v),
    old = n.era
  act(w, order('weather', 7, 0, 5))
  expect(n.era).toBeLessThan(old)
  act(w, order('dig', w.saga!.ruins.length - 1, 0, 8))
  expect(n.era).toBe(old)
  act(w, order('weather', 8, 0, 5))
  expect(w.people.some((p) => p.hp && p.home === 0 && p.life!.sick)).toBe(true)
  act(w, order('cure', 0, 0, 5))
  expect(w.people.some((p) => p.hp && p.home === 0 && p.life!.sick)).toBe(false)
  act(w, order('faith', 2, 0, 6))
  expect(n.faith).toBe(2)
  expect(check(w)).toBe(true)
}, 30000)
it('changes people, geography and population without changing legacy worlds', () => {
  const w = createWorld(config)
  run(w, 24 * 15)
  const p = w.people.find((q) => q.hp && q.home === 0)!
  act(w, order('gift', 0, p.id, 7))
  expect(p.eternal).toBe(true)
  act(w, order('gift', 1, p.id, 7))
  expect(p.life!.traits.wit).toBe(100)
  const count = w.people.length
  act(w, order('spawn', 0, 0, 7))
  expect(w.people.length).toBe(count + 1)
  act(w, order('terrain', 2, w.w * 2 + 3, 7))
  expect(w.saga!.terrainKey).toBeTruthy()
  expect(check(w)).toBe(true)
  const old = new History({ ...config, finalAge: false })
  expect(old.save().version).toBe(11)
  expect(History.load(old.save()).w.saga).toBeUndefined()
}, 30000)
