import { it, expect } from 'vitest'
import { act, createWorld, run, step, hashState, check, balance } from '../src/engine'
import { dynasty, era, relation } from '../src/model'
import { members } from '../src/realms'
import { lifeLimit, sons, updateCrowns } from '../src/dynasty'
import { History } from '../src/history'
import { territories } from '../src/territory'
const days = (n: number) => run(createWorld(dynasty), 24 * n)

it('the actual son takes his father’s crown on death while villages stay under the same capital', () => {
  const w = days(42),
    root = w.towns[0],
    court = root.throne!
  const king = w.people[court.king],
    heir = w.people[court.heir!]
  expect(king.name).toBe('سليم النجار')
  expect(heir.father).toBe(king.id)
  expect(heir.male).toBe(true)
  expect(heir.family).toBe(king.family)
  expect(heir.age).toBeLessThan(16)
  run(w, 24 * 6)
  expect(king.hp).toBe(0)
  expect(root.throne!.king).toBe(heir.id)
  expect(root.throne!.line).toEqual([king.id, heir.id])
  expect(members(w, root)).toHaveLength(4)
  expect(check(w)).toBe(true)
})

it('selects the eldest living son, skips deceased sons and unrelated household members', () => {
  const w = days(42),
    root = w.towns[0],
    king = w.people[root.throne!.king]
  const first = sons(w, king)[0]
  const children = w.people.filter((p) => p.home === root.id && p.job === 5 && p !== first)
  for (const [i, p] of children.slice(0, 2).entries()) {
    p.father = king.id
    p.male = true
    p.age = 14 - i
  }
  children[0].hp = 0
  root.pop--
  updateCrowns(w)
  expect(root.throne!.heir).toBe(children[1].id)
  const before = root.pop
  act(w, { tool: 'court', decision: 'succession', at: 0 })
  expect(root.pop).toBe(before - 1)
  expect(root.throne!.king).toBe(children[1].id)
  expect(check(w)).toBe(true)
})
it('elects a replacement if there is no son, including when age causes death', () => {
  const w = days(19),
    v = w.towns[0],
    king = w.people[v.throne!.king]
  expect(v.throne!.heir).toBeUndefined()
  king.age = lifeLimit(w, king) - 1
  run(w, 24)
  expect(king.hp).toBe(0)
  expect(w.people[v.throne!.king].hp).toBeGreaterThan(0)
  expect(w.chronicle!.some((e) => e.text.includes('لغياب ابن حيّ'))).toBe(true)
  expect(check(w)).toBe(true)
})
it('joins an uprising, suspends tribute, establishes a kingdom with a new monarch and borders', () => {
  const w = days(60),
    [capital, a, b] = w.towns
  expect(a.revolt?.leader).toBe(a.id)
  expect(b.revolt?.leader).toBe(a.id)
  const due = a.tribute
  expect(territories(w)[a.at]).toBe(capital.id)
  run(w, 71)
  expect(a.ruler).toBe(capital.id)
  expect(a.tribute).toBe(due)
  step(w)
  expect(a.ruler).toBe(a.id)
  expect(b.ruler).toBe(a.id)
  expect(members(w, a)).toHaveLength(2)
  expect(a.throne!.king).not.toBe(capital.throne!.king)
  expect(w.people[a.throne!.king].home).toBe(a.id)
  expect(territories(w)[b.at]).toBe(a.id)
  expect(relation(w, a.id, b.id).status).toBe('راية واحدة')
  expect(relation(w, a.id, capital.id).status).toBe('هدنة')
  expect(check(w)).toBe(true)
  run(w, 7 * 24)
  expect(w.towns[3].ruler).toBe(0)
  expect(w.towns[3].calmUntil).toBeGreaterThan(w.t)
  expect(w.chronicle!.some((e) => e.text.startsWith('أخمد'))).toBe(true)
})
it('permits solo independence when the crown cannot reach the province, even between daily ticks', () => {
  const w = days(35)
  run(w, 7)
  const t = w.towns[1]
  t.unrest = 70
  w.towns[2].unrest = 10
  act(w, { tool: 'bridge', at: w.bridges[0] })
  act(w, { tool: 'court', at: t.id, decision: 'revolt' })
  expect(t.revolt).toBeDefined()
  expect(() => act(w, { tool: 'court', at: t.id, decision: 'heavy' })).toThrow()
  run(w, 72)
  expect(t.ruler).toBe(t.id)
  expect(t.throne).toBeUndefined()
  expect(t.tribute).toBe(0)
  expect(t.revolt).toBeUndefined()
  expect(check(w)).toBe(true)
})
it('lets levies and relief change unrest while preserving the gold ledger', () => {
  const tax = days(33),
    exempt = structuredClone(tax)
  for (const [w, decision] of [
    [tax, 'heavy'],
    [exempt, 'exempt'],
  ] as const) {
    const before = balance(w)
    act(w, { tool: 'court', at: 1, decision })
    expect(balance(w)).toEqual(before)
    run(w, 24 * 5)
    expect(balance(w)[2]).toBe(before[2])
  }
  expect(tax.towns[1].unrest!).toBeGreaterThan(exempt.towns[1].unrest!)
  expect(tax.towns[1].tribute!).toBeGreaterThan(exempt.towns[1].tribute!)
})
it('restores royal edicts and an active rebellion, and isolates saves of earlier eras', () => {
  const h = new History(dynasty)
  h.advance(55 * 24)
  h.apply({ tool: 'court', at: 1, decision: 'revolt' })
  const save = h.save()
  expect(save.version).toBe(4)
  const copy = History.load(JSON.parse(JSON.stringify(save)))
  expect(copy.w.towns[1].revolt).toBeDefined()
  expect(hashState(copy.w)).toBe(hashState(h.w))
  h.advance(82)
  copy.advance(82)
  expect(hashState(copy.w)).toBe(hashState(h.w))
  copy.jump(0, 54 * 24)
  expect(copy.w.towns[1].revolt).toBeUndefined()
  const old = new History(era)
  old.advance(24 * 55)
  expect(History.load(old.save()).w.towns[0].throne).toBeUndefined()
  expect(() => old.apply({ tool: 'court', at: 1, decision: 'revolt' })).toThrow()
  expect(() => History.load({ ...save, version: 3 })).toThrow()
}, 20000)
