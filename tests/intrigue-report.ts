import { strict as assert } from 'node:assert'
import { writeFileSync } from 'node:fs'
import { act, createWorld, hashState, run, check } from '../src/engine'
import { courts, day, type World } from '../src/model'
import { History } from '../src/history'
import { options } from '../src/intrigue'
import { sons } from '../src/dynasty'

function inspect(w: World) {
  const label = w.seed + ' day ' + day(w.t)
  assert.ok(check(w), label + ' accounts')
  const open = w.reigns!.filter((r) => r.until === undefined)
  assert.equal(open.length, w.towns.filter((v) => v.throne).length, label + ' reigns')
  for (const r of open) {
    const seat = w.towns[r.seat],
      p = w.people[r.king]
    assert.equal(seat.throne?.king, r.king, label)
    assert.ok(p.hp && p.home === r.seat, label)
    assert.equal(seat.throne?.heir, sons(w, p)[0]?.id, label + ' heir')
    if (seat.crisis) {
      const c = seat.crisis
      const donors = new Set()
      for (const a of c.patrons ?? []) {
        assert.ok(a.from !== seat.id && !donors.has(a.from))
        donors.add(a.from)
        assert.equal(a.prince, a.side ? c.rival : c.heir)
        for (const i of a.units ?? [])
          if (w.people[i].hp) assert.equal(w.people[i].levy?.seat, r.seat, label)
      }
    }
  }
  for (const p of w.people) {
    assert.equal(!p.hp, !!p.death, label + ' death ' + p.id)
    if (p.spouse !== undefined) {
      assert.equal(w.people[p.spouse].spouse, p.id)
      assert.equal(p.unions?.at(-1)?.person, p.spouse)
    }
    if (p.father !== undefined) assert.ok(p.father < p.id && w.people[p.father].male)
    if (p.mother !== undefined) assert.ok(p.mother < p.id && !w.people[p.mother].male)
    if (p.levy) assert.ok(w.towns[p.levy.seat].crisis?.phase === 'battle' && p.duty === undefined)
  }
  for (const s of w.schemes ?? []) {
    assert.ok(s.due > w.t && s.to !== s.from && w.people[s.target].hp)
    assert.equal(w.towns[s.from].throne?.king, s.king)
  }
}
function archive(h: History, name: string) {
  const save = h.save()
  const copy = History.load(JSON.parse(JSON.stringify(save)))
  assert.equal(hashState(copy.w), hashState(h.w))
  const outcomes = []
  for (const [i, b] of save.branches.entries()) {
    h.jump(i, b.end)
    copy.jump(i, b.end)
    assert.equal(hashState(copy.w), hashState(h.w))
    inspect(h.w)
    outcomes.push({
      branch: b.name,
      day: day(h.w.t),
      monarchs: h.w.towns
        .filter((t) => t.throne)
        .map((t) => t.name + ' • ' + h.w.people[t.throne!.king].name),
    })
  }
  writeFileSync(name + '.json', JSON.stringify(save, null, 2))
  console.log(name, outcomes)
  return outcomes
}
const first = new History(courts)
first.advance(129 * 24)
first.active.name = 'سقوط تميم'
first.fork('حماية تميم')
first.apply({ tool: 'palace', at: 1, to: 0, decision: 'protect', target: first.w.towns[1].throne!.king })
first.compare(0, 1, 133 * 24)
first.jump(0, 129 * 24)
const schemes = archive(first, 'Palace-Plots')
const h = new History({ ...courts, seed: 'valley-2' })
h.advance(123 * 24)
h.active.name = 'من غير تدخّل'
for (const o of options(h.w, 1).filter((o) => o.decision === 'sponsor')) {
  h.jump(0, 123 * 24)
  h.fork('دعم ' + h.w.people[o.target].name)
  h.apply({ tool: o.tool, at: o.at, to: o.to, decision: o.decision, target: o.target })
  h.advance(5 * 24)
}
h.jump(0, 128 * 24)
h.jump(0, 123 * 24)
const war = archive(h, 'Foreign-Crowns')
const runs = []
for (const seed of [
  courts.seed,
  ...Array.from({ length: 8 }, (_, i) => 'valley-' + i),
  'dawn-1',
  'dawn-3',
  'dawn-5',
  'large',
]) {
  const w = createWorld({ ...courts, seed, big: seed === 'large' })
  const events: { day: number; text: string }[] = []
  for (let i = 0; i < 205; i++) {
    const start = w.sequence
    run(w, 24)
    inspect(w)
    for (const e of w.chronicle ?? []) {
      if (e.id <= start) break
      if (
        ['mask', 'banner'].includes(e.icon) ||
        /^(اغتيال|أحبط|فشلت مؤامرة|زواج |حرب أهلية|حسم صراع|انقسام المملكة)/.test(e.text)
      )
        events.push({ day: day(e.tick), text: e.text })
    }
  }
  const count = (s: string) => events.filter((e) => e.text.startsWith(s)).length
  const stats = {
    seed,
    days: 205,
    houses: new Set(w.reigns!.map((e) => w.people[e.king].houseId)).size,
    reigns: w.reigns!.length,
    schemes: count('مؤامرة '),
    assassinations: count('اغتيال '),
    stopped: count('أحبط'),
    incited: count('نجح التحريض'),
    failures: count('فشلت مؤامرة'),
    cancelled: count('أُلغيت'),
    foreignSupport: count('دعم خارجي'),
    civilWars: count('حرب أهلية'),
  }
  console.log(JSON.stringify(stats))
  runs.push({ ...stats, events })
}
writeFileSync('intrigue-report.json', JSON.stringify({ schemes, war, runs }, null, 2))
