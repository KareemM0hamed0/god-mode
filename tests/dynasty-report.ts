import { writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { createWorld, run, hashState, check } from '../src/engine'
import { History } from '../src/history'
import { dynasty, day } from '../src/model'
import { members, standing, lord, sameFlag } from '../src/realms'
import { sons } from '../src/dynasty'
const h = new History(dynasty)
h.active.name = 'ثورة الاستقلال'
h.advance(42 * 24)
h.fork('إعفاء الأقاليم من الضرائب')
for (const at of [1, 2, 3]) h.apply({ tool: 'court', at, decision: 'exempt' })
const comparison = h.compare(0, 1, 64 * 24)
h.jump(0, 42 * 24)
const save = h.save()
writeFileSync('Dynasties.json', JSON.stringify(save, null, 2))
const copy = History.load(JSON.parse(JSON.stringify(save)))
for (const id of [0, 1]) {
  h.jump(id, 64 * 24)
  copy.jump(id, 64 * 24)
  assert.equal(hashState(copy.w), hashState(h.w))
  console.log(
    id,
    copy.w.towns.map((t) => t.ruler),
  )
}
const runs = []
for (const seed of [dynasty.seed, ...Array.from({ length: 11 }, (_, i) => 'valley-' + i), 'large']) {
  const w = createWorld({ ...dynasty, seed, big: seed === 'large' })
  let crowned = 0,
    succession = 0,
    rebellion = 0,
    independence = 0,
    newKingdom = 0,
    defeat = 0
  for (let i = 0; i < 150; i++) {
    const start = w.sequence
    run(w, 24)
    assert.ok(check(w), seed + ' accounts ' + w.t)
    for (const t of w.towns) {
      const court = t.throne
      assert.equal(!!court, standing(t) && t.id === lord(t) && members(w, t).length > 1)
      if (court) {
        const king = w.people[court.king]
        assert.ok(king.hp && king.home === t.id)
        assert.equal(court.heir, sons(w, king)[0]?.id)
      }
      if (t.revolt) assert.equal(w.towns[t.revolt.leader].revolt?.leader, t.revolt.leader)
    }
    for (const l of w.links)
      if (sameFlag(w.towns[l.a], w.towns[l.b])) assert.equal(l.pact!.war, undefined)
    for (const e of w.chronicle ?? []) {
      if (e.id <= start) break
      if (e.text.startsWith('تُوّج')) crowned++
      if (e.text.startsWith('ورث ')) succession++
      if (e.text.startsWith('تمرّد ')) rebellion++
      if (e.text.startsWith('استقلال ')) independence++
      if (e.text.includes('بعد ثورة الاستقلال')) newKingdom++
      if (e.text.startsWith('أخمد ')) defeat++
    }
  }
  runs.push({ seed, days: 150, crowned, succession, rebellion, independence, newKingdom, defeat })
  console.log(runs.at(-1))
}
writeFileSync(
  'dynasty-report.json',
  JSON.stringify(
    { branches: comparison.map((b) => ({ name: b.name, day: day(24 * 64), towns: b.towns })), runs },
    null,
    2,
  ),
)
