import { expect, it } from 'vitest'
import { createWorld, run, check, hashState } from '../src/engine'
import { History } from '../src/history'
import { courts, hash } from '../src/model'
import { dailyLife, losses, rankGuard, lead } from '../src/life'
const config = { ...courts, espionage: true, lives: true }
it('preserves individual lives, divorce and two-parent births through save and rewind', () => {
  const h = new History(config)
  h.advance(12 * 24)
  const w = h.w
  expect(w.people[19].life!.diary.some((d) => d.text.includes('بالطلاق'))).toBe(true)
  for (const p of w.people) {
    expect(Object.keys(p.life!.traits)).toHaveLength(12)
    if (p.spouse !== undefined) expect(w.people[p.spouse].spouse).toBe(p.id)
  }
  expect(h.save().version).toBe(8)
  expect(hashState(History.load(h.save()).w)).toEqual(hashState(w))
  h.advance(68 * 24)
  expect(check(w)).toBe(true)
  const children = w.people.filter((p) => p.born > 0)
  expect(children.length).toBeGreaterThan(0)
  expect(children.every((p) => p.father !== undefined && p.mother !== undefined)).toBe(true)
  expect(w.people[122].life!.study).toBeGreaterThanOrEqual(50)
  const state = hashState(w)
  h.jump(0, 24 * 60)
  h.advance(20 * 24)
  expect(hashState(h.w)).toBe(state)
}, 60000)
it('splits an estate once, remembers a witnessed loss and prioritizes the enemy years later', () => {
  const w = createWorld(config)
  const [father, child, far] = w.people
  child.father = far.father = father.id
  child.age = far.age = 9
  child.job = far.job = 5
  child.at = father.at
  far.at = w.towns[2].at
  father.hp = 0
  father.life!.killer = 1
  father.life!.assets = 11
  child.life!.assets = far.life!.assets = 0
  losses(w)
  losses(w)
  expect(child.life!.assets + far.life!.assets).toBe(11)
  expect(child.life!.grudge).toBe(1)
  expect(far.life!.grudge).toBeUndefined()
  child.life!.traits.vengeance = 100
  dailyLife(w)
  expect(child.job).toBe(5)
  child.age = 29
  child.job = 1
  w.t += 20 * 96
  dailyLife(w)
  expect(child.job).toBe(4)
  expect(rankGuard(child, 1)).toBeGreaterThan(rankGuard(child, 2))
  lead(w, child, 1)
  expect(child.life!.diary[0].text).toContain('للثأر')
})
it('lets illness affect survival and permits ambitious migrants to seek surplus', () => {
  const w = createWorld(config)
  const p = w.people[1]
  p.life!.sick = 3
  p.hp = 1
  w.t = 23
  run(w, 1)
  expect(p.death?.cause).toContain('المرض')
  const m = w.people[7],
    a = w.towns[0],
    b = w.towns[1]
  a.colony!.phase = b.colony!.phase = 9
  a.grain = 0
  b.grain = b.pop * 8
  w.links.find((l) => l.a === 0 && l.b === 1)!.trust = 80
  m.life!.traits.drive = 100
  m.life!.traits.loyalty = 0
  while (hash(w.seed + '@' + w.t + '-' + m.id) % 19) w.t += 24
  dailyLife(w)
  expect(m.home).toBe(1)
  expect(m.life!.diary[0].text).toContain('هاجرت')
})
it('keeps V7 worlds on their original rules', () => {
  const h = new History({ ...courts, espionage: true })
  expect(h.save().version).toBe(7)
  expect(History.load(h.save()).w.people[0].life).toBeUndefined()
})
