import {
  type World,
  type Town,
  type Person,
  type Plot,
  addEvent,
  around,
  clamp,
  dist,
  nearest,
  rand,
  row,
  phases,
} from './model'
import { nextStep, canWalk } from './map'

// Camps start in different catchments. The start is never a predetermined town site.
export function assemble(w: World) {
  const n = w.big ? 250 : 30
  for (let id = 0; id < 4; id++) {
    const x = Math.floor(w.w * ((id % 2 ? 0.69 : 0.31) + (rand(w) - 0.5) * 0.08))
    const y = Math.floor(w.h * ((id < 2 ? 0.32 : 0.68) + (rand(w) - 0.5) * 0.09))
    const start = y * w.w + x
    const at = nearest(
      w,
      start,
      around(w, start, 14).filter((i) => !w.terrain[i] && around(w, i, 2).every((j) => !w.terrain[j])),
    )
    const v: Town = {
      id,
      ...(w.realms ? { ruler: id } : {}),
      name: ['دار الشمس', 'عين النهر', 'الصفصاف', 'حصن الصخر'][id],
      at,
      field: at,
      granary: at,
      gate: at,
      forest: at,
      houses: [],
      sites: [],
      grain: n * 8,
      wood: 0,
      stone: 0,
      gear: 0,
      money: n * 40,
      price: 4,
      received: 0,
      pop: n,
      net: 0,
      harvest: 0,
      stock: [],
      pending: 0,
      build: 0,
      stage: 0,
      moist: 50,
      damage: 0,
      short: 0,
      colony: {
        origin: at,
        phase: 0,
        options: [],
        cost: 0,
        target: at,
        settled: -1,
        fort: 0,
        progress: 0,
        woodSpent: 0,
      },
    }
    w.towns.push(v)
    for (let a = 0; a < id; a++) {
      const rivalry = Math.floor(rand(w) * 30)
      w.links.push({
        a,
        b: id,
        trust: 54 - Math.round(rivalry * 0.45),
        status: 'حياد',
        since: 0,
        why: 'لم تلتقِ الجماعتان بعد',
        pact: { pressure: 0, aid: 0, battles: 0, until: 0, verdict: '', rivalry },
      })
    }
  }
}
const eligible = (w: World, p: number) => !w.terrain[p] && canWalk(w, p)
function plots(w: World, v: Town, party?: Person[]) {
  const origin = v.colony!.origin,
    forest = new Set(w.trees)
  const max = party ? (w.big ? 43 : 23) : (w.big ? 21 : 9) + (w.t >= 32 ? 4 : 0)
  const options: Plot[] = []
  const pool = around(w, origin, max).filter((i) => {
    const y = row(w, i),
      x = i % w.w
    return (
      dist(w, i, origin) >= 3 &&
      x >= (party ? 6 : 8) &&
      x < w.w - (party ? 6 : 8) &&
      y >= (party ? 6 : 8) &&
      y < w.h - (party ? 6 : 7) &&
      eligible(w, i) &&
      x < w.rivers[y] === (party ? origin % w.w < w.rivers[row(w, origin)] : v.id % 2 === 0) &&
      Math.abs(x - w.rivers[y]) >= (w.big ? 11 : 8) &&
      w.towns.every((b) => v === b || dist(w, b.at, i) >= (w.big ? 29 : 13))
    )
  })
  // Reachability from the party is checked with a single reverse route tree.
  for (const at of pool) {
    if (nextStep(w, at, origin) < 0) continue
    if (
      party &&
      w.towns.some((t) => dist(w, at, t.field) < 7 || t.houses.some((h) => dist(w, at, h) < 4))
    )
      continue
    const land = around(w, at, 5)
    if (land.filter((i) => eligible(w, i)).length < 65) continue
    const farms = [-1, 1]
      .flatMap((a) => [-1, 1].map((b) => at + a * 3 + b * 4 * w.w))
      .filter((f) => around(w, f, 3).every((i) => eligible(w, i)))
    if (!farms.length) continue
    const soil = (f: number) => {
      let n = w.wet[f]
      for (const zone of w.zones)
        if (dist(w, f, zone.at) <= 5) n += zone.tool === 'rain' ? 25 : zone.tool === 'dry' ? -55 : 0
      return clamp(n, 0, 100)
    }
    const field = farms.sort((a, b) => soil(b) - soil(a))[0]
    const timber = land.filter((i) => forest.has(i)).length
    if (timber < 3 && (party || w.t < 32)) continue
    const fertility = soil(field)
    if (
      party &&
      (fertility < 35 ||
        w.towns.some(
          (t) =>
            dist(w, t.field, field) < 9 ||
            dist(w, t.at, field) < 6 ||
            t.houses.some((i) => dist(w, i, field) < 5),
        ))
    )
      continue
    const safety = clamp(
      w.height[at] +
        Math.min(...w.towns.filter((t) => v !== t).map((t) => dist(w, t.at, at))) -
        w.zones.reduce(
          (n, z) => n + (dist(w, at, z.at) < 9 && ['dry', 'fire', 'flood'].includes(z.tool) ? 70 : 0),
          0,
        ),
      0,
      100,
    )
    const water = clamp(112 - 3 * Math.abs((at % w.w) - w.rivers[row(w, at)]), 0, 100)
    options.push({ at, field, timber, fertility, safety, water, votes: 0, score: 0 })
  }
  const people = party ?? w.people.filter((p) => p.home === v.id && p.hp)
  for (const p of people) {
    let best = -Infinity,
      first: Plot | undefined
    for (const q of options) {
      const score =
        q.fertility * (p.job === 1 ? 3 : 1) +
        Math.min(q.timber * 4, 100) * (p.job === 2 || p.job === 3 ? 3 : 1) +
        q.safety * (p.job === 4 ? 3 : 1) +
        q.water * (p.job === 0 ? 3 : 1) -
        dist(w, p.at, q.at) * 2
      q.score += score
      if (score > best) {
        first = q
        best = score
      }
    }
    if (first) first.votes++
  }
  for (const q of options) q.score = Math.round(q.score / Math.max(1, people.length))
  return options.sort((a, b) => b.votes - a.votes || b.score - a.score || a.at - b.at).slice(0, 3)
}
export function plan(w: World, v: Town, party?: Person[]) {
  const c = v.colony!
  const candidates = plots(w, v, party)
  const winner = candidates[0]
  if (!winner) return false
  c.options = candidates
  v.at = winner.at
  v.field = winner.field
  v.moist = winner.fertility
  v.gate = v.at
  v.granary = v.at
  // Keep houses clear of the field, the council hall and adjacent properties.
  const vacant = around(w, v.at, 10).filter(
    (i) =>
      eligible(w, i) &&
      dist(w, v.at, i) > 2 &&
      (Math.abs((i % w.w) - (v.field % w.w)) > 4 || Math.abs(row(w, i) - row(w, v.field)) > 2) &&
      w.towns.every(
        (other) =>
          v === other ||
          (dist(w, other.at, i) > 6 &&
            !other.sites.includes(i) &&
            (!party || (!other.houses.includes(i) && dist(w, other.field, i) > 4))),
      ),
  )
  vacant.sort((a, b) => dist(w, a, v.at) - dist(w, b, v.at) || w.height[b] - w.height[a])
  for (const i of vacant) {
    if (v.sites.every((j) => dist(w, i, j) >= 4)) v.sites.push(i)
    if (v.sites.length === 24) break
  }
  if (party && v.sites.length < 5) return false
  v.granary = v.sites.shift() ?? v.at
  v.gate = v.sites.shift() ?? v.at
  c.phase = 1
  c.target = v.at
  w.serial++
  addEvent(
    w,
    v.at,
    v.name +
      ' اختارت موقعًا بأصوات ' +
      winner.votes +
      ' من ' +
      v.pop +
      ' • خصوبة ' +
      winner.fertility +
      '٪',
    'flag',
  )
  return true
}
function project(w: World, v: Town) {
  const c = v.colony!
  c.progress = 0
  c.target =
    [v.at, v.at, v.at, v.granary, v.field, v.sites[0], v.sites[0], v.sites[0], v.at, v.at][c.phase] ??
    v.at
  c.cost = [0, 0, 4, 8, 8, 8, 8, 8, 12, 0][c.phase]
  for (const p of w.people)
    if (p.home === v.id && p.hp && !p.cargo) {
      p.task = 0
      p.wait = 0
    }
}
function complete(w: World, v: Town) {
  const c = v.colony!
  const at = c.target
  if (c.phase >= 5 && c.phase <= 7 && v.sites.length) v.houses.push(v.sites.shift()!)
  const footprint = around(w, at, c.phase === 4 ? 4 : 1)
  w.trees = w.trees.filter((i) => !footprint.includes(i))
  addEvent(w, at, 'أنجزت ' + v.name + ' بناء ' + phases[c.phase], 'house')
  c.phase++
  w.serial++
  if (c.phase === 9) {
    c.settled = w.t
    v.stage = 1
    addEvent(w, v.at, 'تأسست قرية ' + v.name + ' بعد استهلاك ' + c.woodSpent + ' خشب', 'flag')
    // Connect the new village to its field, granary and the closest usable crossing.
    const road = new Set(w.roads)
    for (const end of [
      ...(v.parent !== undefined ? [w.towns[v.parent].at] : []),
      v.granary,
      v.field,
      v.gate,
      ...v.houses,
      nearest(w, v.at, w.bridges),
    ]) {
      let pos = v.at
      for (let i = 0; i < w.w + w.h && pos !== end; i++) {
        const n = nextStep(w, pos, end)
        if (n < 0) break
        road.add(n)
        pos = n
      }
    }
    w.roads = [...road]
    w.serial++
  }
  project(w, v)
}
export function construction(w: World) {
  for (const v of w.towns) {
    const c = v.colony!
    if (!v.pop || c.phase >= 9) continue
    if (!c.phase && w.t % 8 === 0) plan(w, v)
    if (c.phase === 1) {
      const arrivals = w.people.filter((p) => p.hp && p.home === v.id && dist(w, p.at, v.at) <= 1).length
      if (arrivals >= Math.ceil(v.pop * 0.55)) {
        c.phase = 2
        project(w, v)
        addEvent(w, v.at, 'وصلت جماعة ' + v.name + ' وبدأ جمع الخشب', 'wood')
      }
    }
    if (c.phase >= 2 && c.phase < 9 && c.progress >= c.cost) complete(w, v)
    if (c.phase >= 2 && (!w.trees.includes(v.forest) || !canWalk(w, v.forest))) {
      const trees = w.trees.filter(
        (i) =>
          dist(w, v.at, i) < 22 &&
          eligible(w, i) &&
          i % w.w < w.rivers[row(w, i)] ===
            (v.parent !== undefined ? v.at % w.w < w.rivers[row(w, v.at)] : v.id % 2 === 0),
      )
      const accessible = trees.filter((i) => nextStep(w, i, v.at) >= 0)
      if (accessible.length) v.forest = nearest(w, v.at, accessible)
    }
  }
}
export function founderTask(w: World, p: Person) {
  const v = w.towns[p.home],
    c = v.colony!
  if (c.phase === 0) {
    p.target = p.at
    p.goal = 'مسح الأرض'
    p.reason = 'مقارنة المياه والتربة والأخشاب والأمان'
  } else if (c.phase === 1) {
    p.target = v.at
    p.goal = 'الارتحال إلى الموقع المختار'
    p.reason = 'الموقع الفائز بتصويت الجماعة'
  } else if (p.job === 2) {
    p.target = v.forest
    p.goal = 'قطع خشب للبناء'
    p.reason = 'تجهيز مواد ' + phases[c.phase]
  } else {
    p.target = c.target
    p.goal = 'بناء ' + phases[c.phase]
    p.reason = 'المتبقي ' + (c.cost - c.progress) + ' خشب'
  }
  p.task = 10
  p.scores = [
    [p.goal, 100],
    ['انتظار', 0],
  ]
}
export function founderMove(w: World, p: Person) {
  const v = w.towns[p.home],
    c = v.colony!
  if (p.hunger >= 24 && v.grain > 0) {
    v.grain--
    w.ledger[0]--
    p.hunger -= 24
  }
  founderTask(w, p)
  if (p.at !== p.target) {
    const next = nextStep(w, p.at, p.target)
    if (next >= 0) p.at = next
    else p.reason = 'الطريق مغلق • انتظار زوال الخطر'
    return
  }
  if (c.phase < 2) return
  if (p.job === 2) {
    const i = w.trees.indexOf(p.at)
    if (i >= 0 && v.wood < 64) {
      w.trees.splice(i, 1)
      w.version++
      v.wood += 4
      w.ledger[1] += 4
    }
  } else if (c.progress < c.cost && v.wood > 0 && canWalk(w, c.target) && w.t % 2 === 0) {
    // One unit per crew shift, even when hundreds of people are on site.
    if (w.t !== c.lastShift) {
      c.progress++
      v.wood--
      w.ledger[1]--
      c.woodSpent++
      c.lastShift = w.t
    }
  }
}
