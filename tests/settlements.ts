import { writeFileSync } from 'node:fs'
import { createWorld, run, check, act } from '../src/engine'
import { frontier, day } from '../src/model'
import { History, measure } from '../src/history'

const settlements = []
for (let i = 0; i < 26; i++) {
  const seed = i === 0 ? frontier.seed : i === 1 ? 'dawn-7' : i === 25 ? 'thousand-1' : 'stability-' + i
  const w = createWorld({ seed, frontier: true, big: i === 25 })
  const days = w.big ? 30 : 80
  let firstWar: number | undefined, firstAlliance: number | undefined
  for (let n = 0; n < days; n++) {
    run(w, 24)
    if (!check(w)) throw Error('Broken ledger for ' + seed + ' at ' + w.t)
    if (!firstWar && w.links.some((l) => l.pact!.battles)) firstWar = day(w.t)
    if (!firstAlliance && w.links.some((l) => l.status === 'تحالف')) firstAlliance = day(w.t)
  }
  settlements.push({
    seed,
    days,
    firstWar,
    firstAlliance,
    sites: w.towns.map((v) => [v.at % w.w, Math.floor(v.at / w.w)]),
    settled: w.towns.map((v) => v.colony!.settled),
    population: w.towns.map((v) => v.pop),
    campaigns: w.links.reduce((s, l) => s + l.pact!.battles, 0),
    losses: w.links.reduce((s, l) => s + (l.pact!.fallen ?? 0), 0),
  })
}
const dry = createWorld(frontier)
const original = run(createWorld(frontier), 8)
act(dry, { tool: 'dry', at: original.towns[0].at })
run(dry, 8)
const change = [original, dry].map((w) => [w.towns[0].at % w.w, Math.floor(w.towns[0].at / w.w)])
const h = new History(frontier)
// Keep a fork at the first outbreak and compare it to an armistice on the same day.
while (h.w.t < 720 && !h.w.links.some((l) => l.pact?.war)) h.advance(1)
const when = h.w.t
if (when >= 720) throw Error('No campaign on demo seed')
h.active.name = 'دون وساطة'
h.fork('هدنة المجلس')
for (const [i, l] of h.w.links.entries()) {
  if (l.pact?.war) h.apply({ tool: 'council', at: i, from: l.a, decision: 'peace' })
}
const results = h.compare(0, 1, when + 24 * 15)
h.jump(0, when)
writeFileSync('First-War.json', JSON.stringify(h.save(), null, 2))
const saved = History.load(JSON.parse(JSON.stringify(h.save())))
if (!saved.w.links.some((l) => l.pact?.war)) throw Error('Expected an active campaign')
let changes = []
for (const id of [0, 1]) {
  saved.jump(id, when + 24 * 15)
  const end = measure(saved.w)
  if (JSON.stringify(end) !== JSON.stringify(results[id].value) || !check(saved.w))
    throw Error('Replay mismatch')
  changes.push({
    name: saved.active.name,
    towns: end,
    campaigns: saved.w.links.reduce((s, l) => s + l.pact!.battles, 0),
    losses: saved.w.links.reduce((s, l) => s + (l.pact!.fallen ?? 0), 0),
  })
}
const summary = {
  change,
  when,
  changes,
  latestFoundation: Math.max(...settlements.flatMap((s) => s.settled)),
  nonFounders: settlements.flatMap((s) => s.settled).filter((t) => t < 0).length,
  peaceful: settlements.slice(0, 25).filter((s) => !s.campaigns).length,
}
writeFileSync('frontier-report.json', JSON.stringify({ summary, settlements }, null, 2))
console.log(JSON.stringify(summary))
