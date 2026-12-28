import { it, expect } from 'vitest'
import { createWorld, run, check, step, hashState, act, balance } from '../src/engine'
import { History } from '../src/history'
import { era, relation, dist } from '../src/model'
import { members, standing, sameFlag, rank, claim, lord, dailyRealms } from '../src/realms'
import { territories } from '../src/territory'
import { battles } from '../src/diplomacy'

it('moves existing residents and their supplies, then builds a separate allied town', () => {
  const w = run(createWorld(era), 30 * 24 - 1)
  expect(w.towns).toHaveLength(4)
  const people = w.people.map((p) => ({ at: p.at, home: p.home }))
  step(w)
  expect(w.towns).toHaveLength(5)
  const child = w.towns[4],
    parent = w.towns[child.parent!]
  const crew = w.people.filter((p) => p.home === child.id)
  expect(child.foundedBy).toBe(12)
  expect(crew).toHaveLength(12)
  for (const person of crew) {
    expect(people[person.id].home).toBe(parent.id)
    expect(dist(w, people[person.id].at, person.at)).toBeLessThanOrEqual(1)
  }
  expect(child.grain).toBe(120)
  expect(child.money).toBeGreaterThan(0)
  expect(child.colony?.phase).toBe(1)
  expect(child.colony?.options[0].votes).toBeGreaterThan(0)
  expect(child.houses).toEqual([])
  expect(child.colony!.origin).toBe(parent.at)
  expect(dist(w, parent.at, child.at)).toBeGreaterThanOrEqual(13)
  expect(relation(w, child.id, parent.id).status).toBe('تحالف')
  expect(check(w)).toBe(true)
  run(w, 9 * 24)
  expect(standing(child)).toBe(true)
  expect(child.colony?.woodSpent).toBe(56)
  expect(child.houses.length).toBeGreaterThanOrEqual(3)
  expect(sameFlag(child, parent)).toBe(false)
  expect(check(w)).toBe(true)
})

it('cancels an expedition without deducting people, food or gold when no site is viable', () => {
  const w = run(createWorld(era), 30 * 24 - 1)
  w.trees = []
  step(w)
  expect(w.towns).toHaveLength(4)
  expect(w.towns[1].pop).toBe(34)
  expect(w.towns[1].lastSplit).toBeUndefined()
  expect(w.towns[1].expeditionDelay).toContain('أرض خصبة')
  expect(check(w)).toBe(true)
})
it('produces an empire through actual campaigns and protects provinces from internal attacks', () => {
  const w = run(createWorld(era), 17 * 24)
  expect(rank(members(w, w.towns[0]).length)).toBe('مملكة')
  expect(() => act(w, { tool: 'council', at: 0, from: 1, decision: 'raid' })).toThrow('راية واحدة')
  run(w, 38 * 24)
  expect(rank(members(w, w.towns[0]).length)).toBe('إمبراطورية')
  expect(w.towns.filter(standing)).toHaveLength(8)
  expect(w.towns[1].tribute).toBeGreaterThan(0)
  expect(w.chronicle?.some((e) => e.text.includes('قيام إمبراطورية'))).toBe(true)
  expect(w.links).toHaveLength(28)
  for (const l of w.links)
    if (sameFlag(w.towns[l.a], w.towns[l.b])) {
      expect(l.pact!.war).toBeUndefined()
      expect(l.status).toBe('راية واحدة')
    }
  expect(check(w)).toBe(true)
})

it('annexes a single province or an entire realm according to the siege target', () => {
  for (const target of [1, 2]) {
    const w = run(createWorld(era), 24 * 10)
    const [a, b, c] = w.towns
    claim(w, b, c)
    const link = relation(w, a.id, target)
    act(w, { tool: 'council', at: w.links.indexOf(link), from: a.id, decision: 'raid' })
    const war = link.pact!.war!
    for (const p of w.people) p.at = war.units.includes(p.id) ? w.towns[target].at : a.at
    war.last -= 8
    battles(w)
    expect(w.towns[target].ruler).toBe(a.id)
    expect(members(w, a).length).toBe(target === 1 ? 3 : 2)
    expect(b.ruler).toBe(target === 1 ? 0 : 1)
    expect(w.people.every((p) => p.duty === undefined)).toBe(true)
    expect(check(w)).toBe(true)
  }
})

it('conserves the treasury, pauses tribute behind closed crossings and promotes a successor', () => {
  const w = run(createWorld(era), 24 * 10)
  const [a, b, c] = w.towns
  claim(w, a, b)
  const total = balance(w)
  act(w, { tool: 'bridge', at: w.bridges[0] })
  dailyRealms(w)
  expect(b.tribute).toBe(0)
  act(w, { tool: 'bridge', at: w.bridges[0] })
  dailyRealms(w)
  expect(b.tribute).toBeGreaterThan(0)
  expect(balance(w)).toEqual(total)
  claim(w, a, c)
  for (const p of w.people) if (p.home === 0) p.hp = 0
  a.pop = 0
  dailyRealms(w)
  expect(lord(b)).toBe(lord(c))
  expect(lord(b)).not.toBe(0)
  expect(check(w)).toBe(true)
})

it('keeps water and mountains unclaimed and merges land after conquest', () => {
  const w = createWorld(era)
  expect(territories(w).every((id) => id === -1)).toBe(true)
  run(w, 24 * 10)
  const before = territories(w)
  expect(before[w.towns[1].at]).toBe(1)
  run(w, 24 * 45)
  const after = territories(w)
  expect(after[w.towns[1].at]).toBe(0)
  expect(w.terrain.every((type, i) => type === 0 || after[i] === -1)).toBe(true)
  for (const v of w.towns)
    for (const plot of [v.at, v.granary, v.field, ...v.houses]) expect(after[plot]).toBe(lord(v))
})

it('replays late council actions, including a jump across the first split', () => {
  const h = new History(era)
  h.advance(55 * 24)
  h.apply({ tool: 'council', at: 6, from: 4, decision: 'leave' })
  const saved = h.save()
  expect(saved.version).toBe(3)
  const copy = History.load(JSON.parse(JSON.stringify(saved)))
  const digest = hashState(h.w)
  expect(hashState(copy.w)).toBe(digest)
  copy.jump(0, 30 * 24 - 1)
  expect(copy.w.towns).toHaveLength(4)
  copy.advance(55 * 24 - copy.w.t)
  expect(hashState(copy.w)).toBe(digest)
  expect(check(copy.w)).toBe(true)
}, 15000)
