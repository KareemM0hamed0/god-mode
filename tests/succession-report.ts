import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createWorld, check, hashState, run } from '../src/engine'
import { day, succession } from '../src/model'
import { History } from '../src/history'
import { lord, members, standing } from '../src/realms'
import { sons } from '../src/dynasty'
import { candidates } from '../src/succession'

const h = new History(succession)
h.active.name = 'حرب وانقسام'
h.advance(46 * 24)
h.fork('الوساطة وبقاء يامن')
h.apply({ tool: 'house', at: 0, decision: 'mediate' })
h.jump(0, 46 * 24)
h.fork('تأييد رائد')
h.apply({ tool: 'house', at: 0, decision: 'challenger' })
const [war, peace] = h.compare(0, 1, 54 * 24)
const [, rival] = h.compare(0, 2, 54 * 24)
h.jump(0, 46 * 24)
const save = h.save()
const copy = History.load(JSON.parse(JSON.stringify(save)))
for (const i of [0, 1, 2]) {
  h.jump(i, 54 * 24)
  copy.jump(i, 54 * 24)
  assert.equal(hashState(copy.w), hashState(h.w))
  assert.ok(check(copy.w))
  console.log(
    i,
    copy.w.towns.filter((t) => t.throne).map((t) => [t.name, copy.w.people[t.throne!.king].name]),
  )
}
writeFileSync('Thrones.json', JSON.stringify(save, null, 2))
const marriage = new History(succession)
marriage.advance(128 * 24)
marriage.active.name = 'اختيار أميرة من عين النهر'
const bride = candidates(marriage.w, marriage.w.towns[0])[0].bride
assert.ok(bride)
assert.equal(hashState(History.load(marriage.save()).w), hashState(marriage.w))
writeFileSync('Royal-Marriage.json', JSON.stringify(marriage.save(), null, 2))
const runs = []
for (const seed of [
  succession.seed,
  ...Array.from({ length: 8 }, (_, i) => 'valley-' + i),
  'dawn-1',
  'dawn-3',
  'dawn-5',
  'large',
]) {
  const w = createWorld({ ...succession, seed, big: seed === 'large' })
  const events: { day: number; text: string }[] = []
  for (let i = 0; i < 165; i++) {
    const start = w.sequence
    run(w, 24)
    assert.ok(check(w), seed + ' population and economy ' + w.t)
    for (const t of w.towns) {
      const throne = t.throne
      assert.equal(
        !!throne,
        standing(t) && t.id === lord(t) && (!!t.principality || members(w, t).length > 1),
        seed + ' crown ' + w.t,
      )
      if (throne) {
        const king = w.people[throne.king]
        assert.ok(king.hp && king.home === t.id)
        assert.equal(throne.heir, sons(w, king)[0]?.id)
      }
      if (t.crisis) {
        const c = t.crisis
        assert.equal(c.heir, t.throne!.king)
        assert.equal(w.people[c.rival].father, c.father)
        assert.ok(c.rebels.every((id) => lord(w.towns[id]) === t.id))
      }
    }
    for (const p of w.people) {
      if (p.spouse !== undefined) {
        assert.equal(w.people[p.spouse].spouse, p.id)
        assert.ok(p.hp && p.age >= 18)
      }
      if (p.levy)
        assert.ok(
          p.hp && p.duty === undefined && p.age >= 18 && w.towns[p.levy.seat].crisis?.phase === 'battle',
        )
    }
    for (const l of w.links) {
      const a = lord(w.towns[l.a]),
        b = lord(w.towns[l.b])
      const married =
        w.weddings?.some((m) => (a === m.from && b === m.to) || (a === m.to && b === m.from)) ?? false
      assert.equal(!!l.pact?.royal, married)
      if (married) assert.equal(l.status, 'تحالف')
      if (married || a === b) assert.equal(l.pact!.war, undefined)
    }
    for (const e of w.chronicle ?? []) {
      if (e.id <= start) break
      if (
        /^(زواج |انتهاء تحالف|نزاع العرش|صلح بين|حرب أهلية|حسم صراع|انقسام المملكة|انتهى صراع)/.test(
          e.text,
        )
      )
        events.push({ day: day(e.tick), text: e.text })
    }
  }
  const count = (prefix: string) => events.filter((e) => e.text.startsWith(prefix)).length
  const stats = {
    seed,
    days: 165,
    weddings: count('زواج'),
    contests: count('نزاع'),
    peace: count('صلح'),
    civilWars: count('حرب'),
    divisions: count('انقسام'),
    victories: count('حسم'),
  }
  runs.push({ ...stats, events })
  console.log(JSON.stringify(stats))
}
writeFileSync(
  'succession-report.json',
  JSON.stringify(
    { branches: [war, peace, rival].map((b) => ({ name: b.name, day: 55, rulers: b.rulers })), runs },
    null,
    2,
  ),
)
