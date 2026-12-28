import { it, expect, beforeAll } from 'vitest'
import { type World, courts, relation, succession } from '../src/model'
import { createWorld, act, run, check, balance, hashState } from '../src/engine'
import { registry, options } from '../src/intrigue'
import { strength, candidates } from '../src/succession'
import { History } from '../src/history'
import { members } from '../src/realms'

let start: World, war: World
beforeAll(() => {
  start = run(createWorld(courts), 128 * 24)
  war = run(createWorld({ ...courts, seed: 'valley-2' }), 123 * 24)
}, 30000)
it('preserves former rulers, recorded parents, ages and death even after a house has fallen', () => {
  const { people, reigns } = registry(start)
  const [father, heir, brother, successor] = reigns
  expect(father.until).toBe(heir.since)
  expect(people[father.king].death?.tick).toBe(father.until)
  expect(people[heir.king].father).toBe(father.king)
  expect(people[brother.king].father).toBe(father.king)
  expect(brother.until).toBeLessThan(successor.since)
  expect(people[brother.king].houseId).not.toBe(people[successor.king].houseId)
  expect(people.filter((p) => p.father === heir.king)).toHaveLength(4)
})
it('retains previous marriages after death without linking the bride to children born earlier', () => {
  const w = structuredClone(start),
    v = w.towns[0],
    king = w.people[v.throne!.king]
  const bride = candidates(w, v)[0].bride
  act(w, { tool: 'house', at: 0, decision: 'wedding', bride })
  expect(options(w, 0).filter((o) => o.to === 1)).toHaveLength(0)
  expect(w.people.filter((p) => p.father === king.id).every((p) => p.mother !== bride)).toBe(true)
  act(w, { tool: 'court', decision: 'succession', at: 0 })
  expect(w.people[bride].spouse).toBeUndefined()
  expect(w.people[bride].unions![0].person).toBe(king.id)
  expect(king.unions![0].person).toBe(bride)
  expect(check(w)).toBe(true)
})
it('lets monarchs conspire autonomously, cancels a dead sponsor’s plan and triggers an actual succession', () => {
  const w = run(structuredClone(start), 24)
  expect(w.schemes).toHaveLength(2)
  expect(balance(w)[2]).toBe(balance(start)[2] - 180)
  const seat = w.towns[1],
    king = w.people[seat.throne!.king],
    heir = seat.throne!.heir
  run(w, 71)
  expect(king.hp).toBeGreaterThan(0)
  run(w, 1)
  expect(king.death?.cause).toBe('اغتيالًا')
  expect(seat.throne!.king).toBe(heir)
  expect(seat.crisis?.father).toBe(king.id)
  expect(w.schemes).toHaveLength(0)
  expect(w.chronicle!.some((e) => e.text.startsWith('أُلغيت مؤامرة'))).toBe(true)
  expect(check(w)).toBe(true)
})
it('charges for foiling a plot, exposes the aggressor across all provinces and blocks repeated orders', () => {
  const w = run(structuredClone(start), 24)
  const protect = options(w, 1).find((o) => o.decision === 'protect')!
  const t = w.towns[1],
    gold = t.money
  act(w, protect)
  expect(t.money).toBe(gold - 40)
  expect(() => act(w, protect)).toThrow()
  for (const a of members(w, t))
    for (const b of members(w, w.towns[0])) {
      const l = relation(w, a.id, b.id)
      expect(l.trust).toBe(5)
      expect(l.pact!.scandalUntil).toBe(w.t + 360)
    }
  expect(candidates(w, t)).toHaveLength(0)
  run(w, 72)
  expect(t.throne!.king).toBe(protect.target)
  expect(check(w)).toBe(true)
})
it('assassinating the crown prince promotes the next living son without removing his father', () => {
  const w = structuredClone(start),
    seat = w.towns[1],
    king = seat.throne!.king,
    heir = seat.throne!.heir!
  const o = options(w, 0).find((o) => o.target === heir)!
  act(w, o)
  expect(() => act(w, o)).toThrow()
  run(w, 72)
  expect(w.people[heir].death?.cause).toBe('اغتيالًا')
  expect(seat.throne?.king).toBe(king)
  expect(seat.throne?.heir).toBe(228)
  expect(check(w)).toBe(true)
})
it('incitement causes unrest without killing the king and rejects fabricated targets and empty treasuries', () => {
  const w = structuredClone(start),
    seat = w.towns[1],
    o = options(w, 0).find((o) => o.decision === 'incite')!
  const amount = w.towns[0].money
  expect(() => act(w, { ...o, target: 0 })).toThrow()
  expect(w.towns[0].money).toBe(amount)
  w.towns[0].money = 5
  expect(() => act(w, o)).toThrow()
  w.towns[0].money = amount
  act(w, o)
  run(w, 72)
  expect(seat.throne!.king).toBe(o.target)
  expect(w.towns[2].unrest).toBe(30)
  expect(check(w)).toBe(true)
})
it('the same civil war has three outcomes depending on deployment and the sponsored brother', () => {
  const c = war.towns[2].crisis!
  const neutral = run(structuredClone(war), 120)
  expect(neutral.towns[2].throne?.king).toBe(c.heir)
  expect(neutral.towns[0].throne?.king).toBe(c.rival)
  const decisions = options(war, 1).filter((o) => o.decision === 'sponsor')
  expect(decisions).toHaveLength(2)
  for (const a of decisions) {
    const w = structuredClone(war),
      v = w.towns[2],
      donor = w.towns[1]
    const side = a.target === c.heir ? 0 : 1
    const before = strength(w, v).total[side]
    act(w, a)
    expect(balance(w)[2]).toBe(balance(war)[2])
    expect(donor.money).toBe(war.towns[1].money - 80)
    expect(strength(w, v).total[side]).toBeGreaterThanOrEqual(before + 12)
    const units = v.crisis!.patrons![0].units!
    expect(units).toHaveLength(2)
    for (const i of units) expect(w.people[i].levy).toEqual({ seat: v.id, side })
    expect(() => act(w, decisions[1 - side])).toThrow()
    run(w, 120)
    expect(members(w, v)).toHaveLength(2)
    expect(v.throne!.king).toBe(a.target)
    expect(units.every((i) => !w.people[i].levy)).toBe(true)
    expect(check(w)).toBe(true)
  }
})
it('a foreign patron can raise tension, deploy real guards and gain an ally on victory', () => {
  const w = run(structuredClone(start), 96)
  const c = w.towns[1].crisis!
  const o = options(w, 0).find((o) => o.target === c.rival && o.decision === 'sponsor')!
  expect(c.tension).toBeLessThan(58)
  act(w, o)
  expect(c.tension).toBeGreaterThanOrEqual(58)
  run(w, 72)
  expect(c.patrons![0].units).toHaveLength(2)
  run(w, 120)
  expect(w.towns[1].throne!.king).toBe(o.target)
  expect(relation(w, 0, 1).status).toBe('تحالف')
  expect(check(w)).toBe(true)
})
it('rival courts can autonomously finance opposite sides of one war', () => {
  const w = run(createWorld({ ...courts, seed: 'dawn-1' }), 139 * 24)
  const c = w.towns[5].crisis!
  expect(c.patrons!.map((a) => a.side)).toEqual([0, 1])
  expect(c.patrons!.map((a) => a.from)).toEqual([9, 3])
  expect(check(w)).toBe(true)
}, 30000)
it('preserves pending orders and historical records on replay while keeping v5 worlds unchanged', () => {
  const h = new History(courts)
  h.advance(128 * 24)
  h.apply({ tool: 'palace', at: 0, to: 1, decision: 'assassinate', target: 42 })
  const save = h.save()
  expect(save.version).toBe(6)
  const clone = History.load(JSON.parse(JSON.stringify(save)))
  expect(hashState(h.w)).toEqual(hashState(clone.w))
  for (const x of [h, clone]) x.advance(120)
  expect(hashState(h.w)).toEqual(hashState(clone.w))
  const invalid = structuredClone(save)
  Object.assign(invalid.branches[0].orders[0], { to: 4000 })
  expect(() => History.load(invalid)).toThrow()
  const legacy = History.load(new History(succession).save())
  legacy.advance(131 * 24)
  expect(legacy.save().version).toBe(5)
  expect(legacy.w.weddings).toHaveLength(1)
  expect(legacy.w.schemes).toBeUndefined()
  expect(options(legacy.w, 0)).toHaveLength(0)
}, 30000)
