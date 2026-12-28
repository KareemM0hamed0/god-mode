import { it, expect } from 'vitest'
import { courts } from '../src/model'
import { check, createWorld, hashState, run } from '../src/engine'
import { History } from '../src/history'
import {
  city,
  free,
  policy,
  settle,
  wallet,
  meal,
  freight,
  blocked,
  capture,
  campaign,
} from '../src/civic'
const config = { ...courts, espionage: true, lives: true, civic: true }
it('balances purchases, borrowing and collection without charging the estate twice', () => {
  const w = createWorld(config),
    v = w.towns[0],
    p = w.people[0],
    c = city(v)
  c.level = 1
  c.bank = 60
  const total = () => v.money + c.bank + p.life!.assets
  const start = total()
  meal(w, v, p)
  expect(wallet(p).spent).toBeGreaterThan(0)
  policy(w, { tool: 'policy', at: 0, value: 0, decision: 'credit' })
  expect(total()).toBe(start)
  expect(() => policy(w, { tool: 'policy', at: 0, value: 0, decision: 'credit' })).toThrow()
  p.hp = 0
  settle(w, p)
  settle(w, p)
  expect(c.loans).toBe(0)
  expect(total()).toBe(start)
})
it('enforces tariffs, pays commissions and restores cargo when trade is suspended', () => {
  const w = createWorld(config),
    [a, b] = w.towns,
    p = w.people[0],
    f = wallet(p)
  const total = () => a.money + b.money + p.life!.assets
  const before = total()
  b.ruler = 1
  a.ruler = 0
  p.at = b.at
  f.lot = { from: 0, to: 1, good: 2, n: 3, cost: 30, sent: 0, illicit: false }
  freight(w, p)
  expect(city(b).customs).toBe(3)
  expect(city(b).stock[2]).toBe(3)
  expect(f.earned).toBeGreaterThan(0)
  expect(total()).toBe(before)
  w.links.find((l) => l.a === 0 && l.b === 1)!.status = 'حظر'
  f.lot = { from: 0, to: 1, good: 2, n: 3, cost: 30, sent: 0, illicit: false }
  freight(w, p)
  expect(city(a).stock[2]).toBe(3)
  expect(total()).toBe(before)
})
it('keeps policies across save, replay, bankruptcy and construction', () => {
  const h = new History(config)
  h.advance(40 * 24)
  const c = city(h.w.towns[0])
  expect(c.trades).toBeGreaterThan(0)
  expect(c.bad).toBeGreaterThan(0)
  const prev = c.sites.length
  h.apply({ tool: 'policy', decision: 'tax', at: 0, value: 35 })
  h.apply({ tool: 'policy', decision: 'build', at: 0, value: 20 })
  h.advance(24 * 18)
  expect(c.sites.length).toBeGreaterThan(prev)
  expect(c.sites.some((s) => s.kind === 20)).toBe(true)
  expect(check(h.w)).toBe(true)
  expect(h.save().version).toBe(11)
  expect(hashState(History.load(h.save()).w)).toBe(hashState(h.w))
}, 60000)
it('tracks real soldiers, interrupted supplies and release from captivity', () => {
  const w = createWorld(config)
  run(w, 24 * 15)
  const war = w.links.find((l) => l.pact?.war?.from === 0)!.pact!.war!,
    a = w.towns[0],
    b = w.towns[1]
  const party = war.units.map((i) => w.people[i])
  expect(war.front!.roster.length).toBe(party.length)
  party[0].at = b.at
  expect(blocked(w, b)).toBe(true)
  const morale = war.front!.morale
  war.blocked = 1
  campaign(w, war, a, b, party)
  expect(war.front!.morale).toBeLessThan(morale)
  capture(w, war, party, b)
  expect(city(b).prisoners).toBe(1)
  const prisoner = party.find((p) => p.wallet?.jail === 1)!
  free(w, prisoner)
  expect(city(b).prisoners).toBe(0)
  expect(check(w)).toBe(true)
}, 30000)
it('keeps the previous era intact', () => {
  const h = new History({ ...courts, espionage: true, lives: true })
  expect(h.save().version).toBe(8)
  expect(History.load(h.save()).w.civic).toBeUndefined()
})
it('stops a lawful shipment after sanctions and lets smugglers bypass customs', () => {
  const w = createWorld(config),
    [a, b] = w.towns,
    p = w.people[0],
    f = wallet(p)
  p.at = b.at
  policy(w, { at: 0, tool: 'policy', decision: 'ban', value: 1 })
  const lot = { from: 0, to: 1, good: 1, n: 3, cost: 30, sent: 0, illicit: false }
  f.lot = lot
  freight(w, p)
  expect(city(b).stock[1]).toBe(0)
  f.lot = { ...lot, illicit: true }
  freight(w, p)
  expect(city(b).stock[1]).toBe(3)
  expect(city(b).customs).toBe(0)
  expect(city(a).shadow).toBe(1)
})
