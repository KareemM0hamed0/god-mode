import { describe, it, expect, beforeAll } from 'vitest'
import { act, run, createWorld, check, hashState, balance } from '../src/engine'
import { type World, succession, dynasty, relation } from '../src/model'
import { candidates, strength } from '../src/succession'
import { members, lord } from '../src/realms'
import { territories } from '../src/territory'
import { sons } from '../src/dynasty'
import { History } from '../src/history'

let before: World, dispute: World, proposal: World
beforeAll(() => {
  before = run(createWorld(succession), 42 * 24)
  dispute = run(structuredClone(before), 4 * 24)
  proposal = run(structuredClone(dispute), 82 * 24)
}, 30000)
describe('rival heirs', () => {
  it('the eldest is crowned on death, and a real younger brother claims the throne with provincial support', () => {
    const w = structuredClone(before),
      v = w.towns[0],
      father = w.people[v.throne!.king]
    const princes = sons(w, father)
    expect(princes.length).toBeGreaterThanOrEqual(2)
    act(w, { tool: 'court', at: 0, decision: 'succession' })
    expect(father.hp).toBe(0)
    expect(v.throne!.king).toBe(princes[0].id)
    expect(v.crisis).toMatchObject({
      father: father.id,
      heir: princes[0].id,
      rival: princes[1].id,
      phase: 'council',
      until: w.t + 72,
    })
    expect(v.crisis!.rebels.every((id) => id !== 0 && lord(w.towns[id]) === 0)).toBe(true)
    expect(check(w)).toBe(true)
  })
  it('transfers real funds for mediation and leaves a single throne', () => {
    const w = structuredClone(dispute),
      root = w.towns[0],
      c = root.crisis!,
      gold = balance(w)[2]
    const old = w.towns.map((t) => t.money)
    act(w, { tool: 'house', at: 0, decision: 'mediate' })
    expect(root.money).toBe(old[0] - 80)
    for (const id of c.rebels) expect(w.towns[id].money).toBe(old[id] + 40)
    expect(balance(w)[2]).toBe(gold)
    expect(root.crisis).toBeUndefined()
    run(w, 8 * 24)
    expect(members(w, root)).toHaveLength(4)
    expect(root.throne!.king).toBe(c.heir)
    expect(check(w)).toBe(true)
  })
  it('a low tension dispute ends peacefully after the council deadline without charging for mediation', () => {
    const w = structuredClone(dispute),
      c = w.towns[0].crisis!
    c.tension = 65
    act(w, { tool: 'house', at: 0, decision: 'loyalists' })
    expect(c.tension).toBe(50)
    run(w, c.until - w.t)
    expect(w.towns[0].crisis).toBeUndefined()
    expect(w.chronicle![0].text).toContain('صلح بين الأمراء')
    expect(w.people.some((p) => p.levy)).toBe(false)
  })
  it('mobilizes real adult guards, fights, then splits into two kingdoms with separate borders, guards and lines of succession', () => {
    const w = structuredClone(dispute),
      [v, a, b] = w.towns,
      c = v.crisis!
    expect(territories(w)[a.at]).toBe(v.id)
    run(w, c.until - w.t)
    expect(c.phase).toBe('battle')
    const party = w.people.filter((p) => p.levy)
    expect(
      party.every((p) => p.job === 4 && p.age >= 18 && p.duty === undefined && p.rations >= 4),
    ).toBe(true)
    expect(strength(w, v).count.every((n) => n > 0)).toBe(true)
    expect(() => act(w, { tool: 'house', at: 0, decision: 'mediate' })).toThrow()
    run(w, 48)
    expect(c.rounds).toBeGreaterThan(0)
    expect(party.some((p) => p.hp < 100)).toBe(true)
    run(w, c.until - w.t)
    expect(a.throne!.king).toBe(c.rival)
    expect(v.throne!.king).toBe(c.heir)
    expect(w.people[c.rival].home).toBe(a.id)
    expect(a.throne!.line).toEqual([c.father, c.rival])
    expect(v.throne!.line).toEqual([c.father, c.heir])
    expect(territories(w)[b.at]).toBe(a.id)
    expect(members(w, v)).toHaveLength(2)
    expect(members(w, a)).toHaveLength(2)
    expect(relation(w, v.id, b.id).status).toBe('هدنة')
    expect(w.people.some((p) => p.levy)).toBe(false)
    expect(check(w)).toBe(true)
  })
  it('backing is exclusive and the younger son can take the entire empire', () => {
    const w = structuredClone(dispute),
      root = w.towns[0],
      rival = root.crisis!.rival
    const pre = strength(w, root).total[1]
    act(w, { tool: 'house', decision: 'challenger', at: 0 })
    expect(strength(w, root).total[1]).toBeCloseTo(pre + 10)
    expect(() => act(w, { tool: 'house', decision: 'loyalists', at: 0 })).toThrow()
    run(w, 8 * 24)
    expect(root.throne?.king).toBe(rival)
    expect(members(w, root)).toHaveLength(4)
    expect(check(w)).toBe(true)
  })
})
describe('royal marriage', () => {
  it('excludes underage, related and already married people and rechecks the choice before execution', () => {
    const w = structuredClone(proposal),
      v = w.towns[0],
      king = w.people[v.throne!.king]
    const bride = candidates(w, v)[0].bride,
      p = w.people[bride]
    const valid = () => candidates(w, v).some((o) => o.bride === bride)
    expect(valid()).toBe(true)
    const original = p.age
    p.age = 17
    expect(valid()).toBe(false)
    expect(() => act(w, { tool: 'house', decision: 'wedding', at: 0, bride })).toThrow()
    p.age = original
    p.mother = king.id
    expect(valid()).toBe(false)
    delete p.mother
    p.spouse = 2
    expect(valid()).toBe(false)
    delete p.spouse
    king.age = 17
    expect(candidates(w, v)).toHaveLength(0)
  })
  it('the autonomous wedding binds all provinces, prohibits raids and dissolves on death', () => {
    const w = structuredClone(proposal),
      [v, a] = w.towns
    run(w, 3 * 24)
    const m = w.weddings![0],
      king = w.people[m.king],
      bride = w.people[m.bride]
    expect(king.spouse).toBe(bride.id)
    expect(bride.spouse).toBe(king.id)
    expect(bride.father).toBe(a.throne!.king)
    expect(king.houseId).not.toBe(bride.houseId)
    expect(candidates(w, v)).toHaveLength(0)
    for (const left of members(w, v))
      for (const right of members(w, a)) {
        const l = relation(w, left.id, right.id)
        expect(l.status).toBe('تحالف')
        expect(l.pact!.royal).toBe(true)
        for (const decision of ['raid', 'leave'] as const)
          expect(() =>
            act(w, { tool: 'council', decision, from: left.id, at: w.links.indexOf(l) }),
          ).toThrow(/الزواج الملكي/)
      }
    act(w, { tool: 'court', at: 0, decision: 'succession' })
    expect(bride.spouse).toBeUndefined()
    expect(w.weddings).toHaveLength(0)
    expect(w.links.some((l) => l.pact?.royal)).toBe(false)
    expect(check(w)).toBe(true)
  })
  it('sends reinforcements to the new ally against a third party', () => {
    const w = structuredClone(proposal),
      bride = candidates(w, w.towns[0])[0].bride
    act(w, { tool: 'house', decision: 'wedding', at: 0, bride })
    const from = 4
    // Isolate the third party from pre-existing truces and village alliances.
    for (const l of w.links.filter((l) => l.a === from || l.b === from)) {
      l.status = 'حياد'
      l.pact!.until = 0
    }
    const l = relation(w, from, 1)
    act(w, { tool: 'council', decision: 'raid', from, at: w.links.indexOf(l) })
    expect(l.pact!.war!.support.some((i) => w.people[i].home === 0)).toBe(true)
    expect(check(w)).toBe(true)
  })
  it('replays both house orders, rejects invalid brides and keeps old saves on their old rules', () => {
    const h = new History(succession)
    h.advance(46 * 24)
    h.fork('وساطة')
    h.apply({ tool: 'house', decision: 'mediate', at: 0 })
    h.jump(0, 128 * 24)
    const bride = candidates(h.w, h.w.towns[0])[0].bride
    h.apply({ tool: 'house', decision: 'wedding', at: 0, bride })
    const copy = History.load(JSON.parse(JSON.stringify(h.save())))
    expect(hashState(copy.w)).toBe(hashState(h.w))
    for (const sim of [h, copy]) sim.jump(1, 54 * 24)
    expect(hashState(copy.w)).toBe(hashState(h.w))
    const bad = structuredClone(h.save())
    Object.assign(bad.branches[0].orders[0], { bride: -1 })
    expect(() => History.load(bad)).toThrow()
    const old = History.load(new History(dynasty).save())
    old.advance(50 * 24)
    expect(old.save().version).toBe(4)
    expect(old.w.towns.some((v) => v.crisis)).toBe(false)
    expect(() => act(old.w, { tool: 'house', decision: 'mediate', at: 0 })).toThrow()
  }, 30000)
})
