import { writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { createWorld, hashState, check, run } from '../src/engine'
import { History } from '../src/history'
import { era, day } from '../src/model'
import { standing, lord, members, townLimit, sameFlag } from '../src/realms'
import { territories } from '../src/territory'

const h = new History(era)
h.advance(24 * 55)
h.active.name = 'إمبراطورية دار الشمس'
const save = h.save()
const copy = History.load(JSON.parse(JSON.stringify(save)))
assert.equal(hashState(copy.w), hashState(h.w))
assert.equal(members(copy.w, copy.w.towns[0]).length, 4)
assert.equal(copy.w.towns.filter(standing).length, 8)
writeFileSync('Empire.json', JSON.stringify(save, null, 2))
const milestones = h.w
  .chronicle!.map((e) => ({ day: day(e.tick), tick: e.tick, event: e.text }))
  .reverse()
const runs = []
for (const seed of [era.seed, ...Array.from({ length: 14 }, (_, i) => 'valley-' + i), 'large']) {
  const w = createWorld({ ...era, seed, big: seed === 'large' })
  let largest = 0
  let firstDeparture, firstKingdom, firstEmpire
  for (let i = 0; i < 120; i++) {
    run(w, 24)
    assert.ok(check(w), seed + ' ledger at ' + w.t)
    assert.ok(w.towns.length <= townLimit(w))
    assert.equal(w.links.length, (w.towns.length * (w.towns.length - 1)) / 2)
    for (const l of w.links)
      if (sameFlag(w.towns[l.a], w.towns[l.b])) assert.equal(l.pact!.war, undefined)
    for (const p of w.people)
      if (p.duty !== undefined) {
        const war = w.links[p.duty].pact!.war!
        assert.ok(war && (war.units.includes(p.id) || war.support.includes(p.id)))
      }
    const size = Math.max(...w.towns.map((t) => members(w, t).length))
    largest = Math.max(largest, size)
    if (w.towns.length > 4) firstDeparture ??= day(w.t)
    if (size > 1) firstKingdom ??= day(w.t)
    if (size > 3) firstEmpire ??= day(w.t)
  }
  const owners = territories(w)
  assert.ok(w.terrain.every((t, i) => !t || owners[i] === -1))
  for (const v of w.towns.filter(standing)) assert.equal(owners[v.at], lord(v))
  runs.push({
    seed,
    big: w.big,
    days: 120,
    firstDeparture,
    firstKingdom,
    firstEmpire,
    largest,
    towns: w.towns.length,
    standing: w.towns.filter(standing).length,
    rulers: w.towns.map(lord),
    people: w.towns.reduce((s, v) => s + v.pop, 0),
    territory: owners.filter((i) => i >= 0).length,
  })
}
writeFileSync('realms-report.json', JSON.stringify({ milestones, runs }, null, 2))
console.log({
  milestones,
  split: runs.filter((r) => r.firstDeparture).length,
  kingdom: runs.filter((r) => r.firstKingdom).length,
  empire: runs.filter((r) => r.firstEmpire).length,
  large: runs.at(-1),
})
