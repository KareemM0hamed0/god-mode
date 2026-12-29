import { ageOrder, dailySaga, startSaga } from './ages'
import { sanctioned, policy, freight, economy, meal, blocked, city, has, free } from './civic'
import { initialize, dailyLife, losses, note, parent as couple } from './life'
import { spyOrder, spyStep } from './spies'
import { palaceOrder, resolveSchemes, politicalStep } from './intrigue'
import { houseOrder, houseStep, levyMove } from './succession'
import { chooseParent, updateCrowns, politics, decree, generationStep, lifeLimit, sons } from './dynasty'
import { royal } from './model'
import { dailyRealms } from './realms'
import { assemble, construction, founderTask, founderMove } from './founding'
import { battles, diplomacy, council, established, enemies, militaryMove } from './diplomacy'
import {
  jobs,
  type Person,
  type World,
  type Town,
  type Config,
  type Action,
  initial,
  rand,
  clamp,
  names,
  families,
  addEvent,
  dist,
  season,
  around,
  nearest,
  cap,
  bridgeSpan,
  relation,
  hash,
  tools,
} from './model'
import { base, nextStep, canWalk, flooded } from './map'

export function snapshot(w: World) {
  return JSON.stringify(w)
}
export function restore(data: string): World {
  return JSON.parse(data)
}
export function hashState(w: World) {
  return hash(snapshot(w))
}
export function balance(w: World) {
  const total = [0, 0, 0]
  for (const v of w.towns) {
    total[0] += v.grain
    total[1] += v.wood
    total[2] += v.money
  }
  for (const p of w.people) total[0] += p.cargo
  return total
}
export function check(w: World) {
  return (
    balance(w).every((n, i) => n === w.ledger[i]) &&
    w.towns.every(
      (v) =>
        v.pop === w.people.filter((p) => p.hp && p.home === v.id).length &&
        Math.min(v.money, v.wood, v.grain) >= 0 &&
        v.pending === w.people.reduce((n, p) => n + (p.to === v.id ? p.cargo : 0), 0),
    ) &&
    w.people.every((p) => Number.isFinite(p.hp) && p.at >= 0 && p.at < w.w * w.h)
  )
}
function spawn(w: World, v: Town, job: number, parent = -1) {
  const id = w.people.length,
    kin = parent === -1 ? Math.floor(id / 4) * 4 : parent
  const family = parent === -1 ? Math.floor(id / 4) % families.length : w.people[parent].family
  const spots = [v.at, v.gate, v.granary, v.field, v.forest, ...v.houses]
  const at =
    w.frontier && parent < 0
      ? v.at
      : id === 0
        ? Math.min(v.gate + 4, bridgeSpan(w, w.bridges[0])[0] - 1)
        : parent >= 0
          ? v.at
          : spots[Math.floor(rand(w) * spots.length)]
  const p: Person = {
    id,
    home: v.id,
    name: names[id % names.length] + ' ' + families[family],
    job,
    at,
    family,
    kin,
    born: w.t,
    age: job === 5 ? 0 : 18 + Math.floor(rand(w) * 40),
    hp: 100,
    rations: 0,
    hunger: job === 5 ? 0 : Math.floor(rand(w) * 18),
    energy: 60 + Math.floor(rand(w) * 41),
    skill: 1 + Math.floor(rand(w) * 4),
    target: at,
    goal: 'استعداد',
    reason: 'بداية اليوم',
    scores: [],
    memory: [],
    cargo: 0,
    to: -1,
    cost: 0,
    failed: -1,
    wait: 0,
    task: 0,
  }
  if (w.crowns) {
    const father = parent >= 0 ? w.people[parent] : undefined
    if (father?.male) p.father = parent
    const royalBirth = father && v.throne?.king === father.id && !sons(w, father).length
    const nameIndex = royalBirth
      ? [2, 4, 7, 9, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 0].filter(
          (i) => names[i] !== father.name.split(' ')[0],
        )[id % 14]
      : id % names.length
    p.male = [0, 2, 4, 6, 7, 9, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28].includes(nameIndex)
    p.name = names[nameIndex] + ' ' + families[p.family]
    if (w.feuds) {
      p.houseId = father?.houseId ?? Math.floor(id / 4)
      if (w.intrigue && father && !father.male) p.mother = father.id
      if (father?.male && father.spouse !== undefined && w.people[father.spouse].hp)
        p.mother = father.spouse
      if (father?.male && v.throne?.king === father.id) {
        const siblings = w.people.filter((c) => c.hp && c.father === father.id)
        const boy = siblings.filter((c) => c.male).length < 2
        const choices = names.filter(
          (n, i) =>
            [0, 2, 4, 6, 7, 9, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28].includes(i) === boy &&
            ![father, ...siblings].some((q) => q.name.split(' ')[0] === n),
        )
        p.male = boy
        if (choices.length) p.name = choices[id % choices.length] + ' ' + families[p.family]
      }
    }
  }
  if (w.lives) initialize(w, p)
  w.people.push(p)
  return p
}
export function createWorld(config: Config = initial) {
  const w = base(config)
  if (w.frontier) assemble(w)
  for (const v of w.towns) {
    for (let i = 0; i < v.pop; i++)
      spawn(w, v, i === 0 || i % 65 === 0 ? 0 : i % 11 === 0 ? 3 : i % 5 === 0 ? 2 : i % 6 === 0 ? 4 : 1)
    if (w.frontier) {
      const points = around(w, v.at, 4).filter(
        (i) =>
          !w.terrain[i] && dist(w, v.at, i) >= 3 && Math.floor(i / w.w) >= Math.floor(v.at / w.w) - 1,
      )
      if (!points.length) points.push(v.at)
      for (const p of w.people) if (p.home === v.id) p.at = points[p.id % points.length]
      addEvent(w, v.at, 'جماعة ' + v.name + ' تستكشف الوادي', 'flag')
    } else addEvent(w, v.at, 'تأسست ' + v.name + ' بـ ' + v.pop + ' نسمة', 'house', -1, 0, v.grain)
  }
  if (w.civic) w.towns.forEach(city)
  if (w.finalAge) startSaga(w)
  w.ledger = balance(w)
  if (!w.frontier) ship(w, w.people[0], w.towns[1], 20, 3)
  for (const p of w.people) decide(w, p)
  return w
}
function grain(w: World, v: Town, n: number) {
  v.grain += n
  w.ledger[0] += n
}
function wood(w: World, v: Town, n: number) {
  v.wood += n
  w.ledger[1] += n
}
function ship(w: World, p: Person, to: Town, n: number, cost: number) {
  const v = w.towns[p.home]
  // Provisions for traders travelling across the large map.
  const ration = w.big ? Math.min(3, v.grain - n) : 0
  if (ration) {
    grain(w, v, -ration)
    p.rations = ration
  }
  v.grain -= n
  to.pending += n
  p.cargo = n
  p.cost = cost
  p.to = to.id
  addEvent(w, p.at, 'قافلة إلى ' + to.name + ' تحمل ' + n + ' حبوب', 'cart', p.id, v.grain + n, v.grain)
}
function unload(w: World, p: Person, loss = false) {
  if (p.to < 0) return
  const to = w.towns[p.to],
    v = w.towns[p.home],
    qty = p.cargo,
    pay = qty * p.cost
  to.pending -= qty
  if (loss) w.ledger[0] -= qty
  else if (
    p.at === to.at &&
    (!w.civic ||
      (!v.nation?.isolate &&
        !to.nation?.isolate &&
        !sanctioned(v, to) &&
        !blocked(w, to) &&
        !enemies(relation(w, v.id, to.id)))) &&
    pay <= to.money &&
    to.grain + qty <= cap(to)
  ) {
    to.grain += qty
    to.received++
    to.money -= pay
    v.money += pay
    const l = relation(w, p.home, to.id)
    l.trust = Math.min(100, l.trust + 6)
    l.why = 'وصول شحنة من ' + v.name
    addEvent(
      w,
      p.at,
      'وصلت ' + qty + ' حبوب إلى ' + to.name + ' مقابل ' + pay + ' ذهب',
      'cart',
      p.id,
      to.grain - qty,
      to.grain,
    )
  } else {
    v.grain += qty
    addEvent(w, v.at, 'استردّت ' + v.name + ' بضاعة غير مباعة', 'grain', p.id)
  }
  p.cargo = 0
  p.to = -1
  p.cost = 0
  p.failed = -1
}
function market(w: World, p: Person, v: Town) {
  if (v.grain < v.pop * 4 || (p.failed > w.t - 36 && p.failed >= 0)) return
  let best = 0,
    dest: Town | undefined,
    amount = 0,
    price = 0
  for (const b of w.towns) {
    if (
      b.nation?.isolate ||
      v.nation?.isolate ||
      b === v ||
      !established(b) ||
      (w.civic && (sanctioned(v, b) || blocked(w, v) || blocked(w, b)))
    )
      continue
    const l = relation(w, v.id, b.id)
    if (enemies(l) || l.status === 'حياد') continue
    const n = Math.min(
      20,
      v.grain - v.pop * 3,
      b.pop * 5 - b.grain - b.pending,
      cap(b) - b.grain - b.pending,
      Math.floor(b.money / b.price),
    )
    const value = (b.price - v.price) * n - dist(w, v.at, b.at) / 5 + (l.trust - 50) / 10
    if (n > 0 && value > best && nextStep(w, v.at, b.at) >= 0) {
      best = value
      dest = b
      amount = n
      price = Math.ceil((v.price + b.price) / 2)
    }
  }
  if (dest) ship(w, p, dest, amount, price)
}
function choice(
  p: Person,
  task: number,
  target: number,
  goal: string,
  why: string,
  score: number,
  other = 0,
) {
  p.task = task
  p.target = target
  p.goal = goal
  p.reason = why
  p.scores = [
    [goal, Math.round(score)],
    ['انتظار', other],
  ]
}
export function decide(w: World, p: Person) {
  const v = w.towns[p.home]
  if (v.colony && v.colony.phase < 9) return founderTask(w, p)
  if (p.duty !== undefined) return
  if (p.cargo) {
    const b = w.towns[p.to]
    if (
      w.frontier &&
      (enemies(relation(w, v.id, b.id)) || (w.civic && (blocked(w, b) || sanctioned(v, b))))
    ) {
      choice(p, 9, v.at, 'إرجاع البضاعة', 'توقف التجارة مع الخصم', 110)
      return
    }
    const route = nextStep(w, p.at, b.at)
    if (route < 0) {
      if (p.failed < 0) {
        p.failed = w.t
        addEvent(
          w,
          p.at,
          'توقفت القافلة لانقطاع الطريق',
          'bridge',
          p.id,
          undefined,
          undefined,
          w.events.find((e) => ['bridge', 'fire', 'flood'].includes(e.icon))?.id,
        )
      }
      choice(p, 8, p.at, 'حماية الحمولة', 'الطريق مغلق ولا يوجد معبر صالح', 100)
      if (w.t - p.failed > 6 * 24 || p.hunger > 68)
        choice(p, 9, v.at, 'إرجاع البضاعة', 'طالت مدة التعطّل أو اشتدّ الجوع', 110)
    } else {
      choice(
        p,
        7,
        b.at,
        'توصيل إلى ' + b.name,
        'عقد بقيمة ' + p.cost * p.cargo + ' ذهب، المسافة ' + dist(w, p.at, b.at),
        120 - dist(w, p.at, b.at) / 3,
      )
      p.failed = -1
    }
    return
  }
  const house = v.houses[p.id % v.houses.length] ?? v.at
  const work = [
    v.at,
    v.field,
    v.forest,
    v.colony && v.sites.length && v.pop >= v.houses.length * 4 && v.grain > v.pop * 2
      ? v.sites[0]
      : v.gate,
    p.at === v.at ? v.gate : v.at,
    house,
  ][p.job]
  const value =
    36 +
    (p.life ? (p.life.traits.drive + p.life.traits.greed - 100) / 12 - (p.life.sick ? 18 : 0) : 0) +
    p.skill -
    dist(w, p.at, work) / 3 +
    (p.job === 1 && v.grain < 3 * v.pop ? 22 : 0) +
    (p.task === 3 ? 4 : 0)
  const opts: [number, number, number, string, string][] = [
    [
      1,
      v.granary,
      p.hunger * 2 + (p.task === 1 ? 12 : 0),
      'تناول الطعام',
      'الجوع ' + p.hunger + ' • يوجد طعام بالمخزن',
    ],
    [2, house, 95 - p.energy + (p.task === 2 ? 14 : 0), 'استراحة', 'الطاقة ' + p.energy + ' من 100'],
    [
      3,
      work,
      value,
      ['البحث عن صفقة', 'حصاد الحبوب', 'جمع الخشب', 'بناء وصيانة', 'دورية حراسة', 'اللعب'][p.job],
      'المهارة ' +
        p.skill +
        ' • المسافة ' +
        dist(w, p.at, work) +
        (p.job === 1 && v.grain < 3 * v.pop ? ' • نقص الحبوب' : '') +
        (p.life ? ' • الطموح ' + p.life.traits.drive + ' • الجشع ' + p.life.traits.greed : ''),
    ],
    [4, p.at, 0, 'انتظار', 'لا توجد مهمة متاحة'],
  ]
  const valid = opts
    .filter(
      ([id, to]) =>
        !(id === 1 && v.grain === 0) &&
        !(id === 3 && p.job === 2 && !w.trees.includes(work)) &&
        canWalk(w, to),
    )
    .sort((a, b) => b[2] - a[2])
  const [task, to, score, label, why] = valid[0] ?? opts[3]
  choice(p, task, to, label, why, score)
  p.scores = valid.slice(0, 2).map((a) => [a[3], Math.round(a[2])])
}
function perform(w: World, p: Person) {
  const v = w.towns[p.home]
  if (p.task === 7 || p.task === 9) {
    unload(w, p)
    return
  }
  if (p.task === 1 && v.grain > 0) {
    meal(w, v, p)
    grain(w, v, -1)
    p.hunger = Math.max(0, p.hunger - 24)
    p.hp = Math.min(100, p.hp + 3)
  }
  if (p.task === 2) p.energy = 100
  if (p.task !== 3) return
  if ((v.nation?.strike ?? 0) > w.t && p.job !== 4) {
    p.goal = 'إضراب'
    p.wait = 6
    return
  }
  if (p.life && p.job !== 5) {
    const l = p.life
    l.experience++
    if (l.experience % 20 === 0) {
      if (!w.civic) l.assets++
      l.reputation = Math.min(100, l.reputation + 1)
    }
    if (l.experience % (50 - Math.floor(l.traits.wit / 4)) === 0) p.skill = Math.min(10, p.skill + 1)
  }
  switch (p.job) {
    case 0:
      market(w, p, v)
      break
    case 1: {
      const n = Math.max(
        0,
        Math.min(
          cap(v) - v.grain - v.pending,
          Math.floor(
            (((2 + p.skill * 0.24 + v.gear * 0.03) * v.moist) / 55) *
              [1.25, 1.15, 1.3, 0.88][season(w)] +
              rand(w),
          ),
        ),
      )
      grain(w, v, n)
      v.harvest += n
      p.wait = 11
      break
    }
    case 2: {
      const i = w.trees.indexOf(p.at)
      if (i >= 0 && v.wood < 100 + v.pop) {
        w.trees.splice(i, 1)
        w.version++
        wood(w, v, 4)
        const candidates = w.trees.filter(
          (a) =>
            dist(w, a, v.at) < 20 &&
            canWalk(w, a) &&
            Math.sign((a % w.w) - w.rivers[Math.floor(a / w.w)]) === Math.sign((v.at % w.w) - w.w / 2),
        )
        if (candidates.length) v.forest = nearest(w, v.at, candidates)
      }
      p.wait = 18
      break
    }
    case 3: {
      p.wait = 12
      if (v.wood >= 3 && v.damage) {
        wood(w, v, -3)
        v.damage--
        break
      }
      if (
        v.colony &&
        v.colony.fort < 3 &&
        v.wood >= 6 &&
        w.links.some((l) => (l.a === v.id || l.b === v.id) && l.pact!.pressure > 28)
      ) {
        wood(w, v, -6)
        v.colony.fort++
        w.version++
        addEvent(w, v.at, 'تعزيز أسوار ' + v.name, 'shield')
        break
      }
      if (
        v.wood >= 2 &&
        (!v.colony || p.at === v.sites[0]) &&
        v.sites.length &&
        v.pop >= v.houses.length * 4 &&
        v.grain > v.pop * 2
      ) {
        wood(w, v, -2)
        v.build += 2
        if (v.build >= 16) {
          const at = v.sites.shift()!
          v.houses.push(at)
          if (v.colony) w.trees = w.trees.filter((i) => dist(w, i, at) > 1)
          v.build = 0
          w.serial++
          addEvent(w, at, 'اكتمل مسكن في ' + v.name, 'house', p.id)
        }
      } else if (v.wood >= 6 && v.gear < 6) {
        v.stone++
        if (v.stone >= 3) {
          v.stone -= 3
          wood(w, v, -3)
          v.gear++
        }
      }
      break
    }
    default:
      p.wait = 3
  }
  if (rand(w) < 0.025) p.skill = Math.min(10, p.skill + 1)
}
function rescue(w: World, p: Person) {
  if (!canWalk(w, p.at)) {
    const land = around(w, p.at, 12).filter((i) => canWalk(w, i) && w.terrain[i] === 0)
    if (land.length) {
      p.at = nearest(w, p.at, land)
      if (p.cargo) addEvent(w, p.at, 'نُقل التاجر مع حمولته لأقرب ضفة آمنة', 'cart', p.id)
    }
  }
}
function die(w: World, p: Person, cause: string) {
  if (p.eternal) {
    p.hp = 100
    p.hunger = 0
    return
  }
  p.hp = 0
  if (p.wallet?.lot) freight(w, p)
  if (p.wallet?.jail !== undefined) free(w, p)
  if (w.intrigue) p.death = { tick: w.t, cause }
  unload(w, p, true)
  w.towns[p.home].pop--
  addEvent(w, p.at, 'توفي ' + p.name + ' ' + cause, 'skull', p.id)
}
function live(w: World, p: Person) {
  if (!p.hp) return
  if (w.crowns && (w.t - p.born) % generationStep === 0) {
    p.age++
    if (!p.eternal && p.age >= lifeLimit(w, p)) return die(w, p, 'بسبب الشيخوخة')
    if (p.job === 5 && p.age >= 16) {
      p.job = 1
      if (p.life) {
        const l = p.life
        p.skill = Math.min(10, p.skill + Math.floor(l.study / 25))
        if (l.study >= 60 && l.traits.drive > 70) p.job = l.traits.greed > 60 ? 0 : 3
        note(w, p, 'بدأت العمل • ' + jobs[p.job])
      }
      p.task = 0
    }
  }
  if (p.life?.sick && w.t % 24 === 0) {
    p.hp = Math.max(0, p.hp - (p.age >= 60 ? 13 : 6))
    if (!p.hp) return die(w, p, 'بسبب المرض')
  }
  if (p.wallet?.jail !== undefined) {
    const prison = w.towns[p.wallet.jail]
    if (w.t >= p.wallet.until!) free(w, p)
    else {
      if (w.t % 24 === 0 && prison.grain) grain(w, prison, -1)
      return
    }
  }
  p.hunger++
  if (p.rations && p.hunger >= 24) {
    p.hunger -= 24
    p.rations--
  }
  p.energy = Math.max(0, p.energy - 1)
  if (p.hunger > 60) p.hp = Math.max(0, p.hp - 2)
  if (!p.hp) return die(w, p, 'لنقص الغذاء')
  const v = w.towns[p.home]
  if (v.colony && v.colony.phase < 9) return founderMove(w, p)
  if (p.wallet?.lot && freight(w, p)) return
  if (p.levy) return levyMove(w, p)
  if (p.duty !== undefined) return militaryMove(w, p)
  if (p.destination !== undefined) {
    const to = nextStep(w, p.at, p.destination)
    if (to < 0 || p.hunger > 42 || p.at === p.destination) {
      delete p.destination
      p.task = 0
    } else {
      p.goal = 'الانتقال بأمر اللاعب'
      p.reason = 'إشارة من السماء'
      p.at = to
      return
    }
  }
  if (p.task === 12) {
    const n = nextStep(w, p.at, v.at)
    if (n >= 0 && p.at !== v.at) {
      p.at = n
      w.paths++
      return
    }
    p.task = 0
  }
  if (p.wait > 0 && p.hunger < 32) {
    p.wait--
    return
  }
  if (!p.task || p.task === 8 || (w.t + p.id) % 9 === 0 || p.hunger === 38) decide(w, p)
  if (p.at !== p.target) {
    let n = -1
    // Fast direct legs on open ground. Use the weighted tree on longer trips.
    if (!p.cargo && dist(w, p.at, p.target) < 20 && !w.zones.length) {
      const dx = Math.sign((p.target % w.w) - (p.at % w.w)),
        dy = Math.sign(Math.floor(p.target / w.w) - Math.floor(p.at / w.w))
      if (dx && canWalk(w, p.at + dx)) n = p.at + dx
      else if (dy && canWalk(w, p.at + dy * w.w)) n = p.at + dy * w.w
    }
    if (n < 0) n = nextStep(w, p.at, p.target)
    w.paths++
    if (n >= 0) p.at = n
    else {
      decide(w, p)
      return
    }
  }
  if (p.at === p.target) {
    perform(w, p)
    if (p.task !== 8) decide(w, p)
  }
}
export function moisture(w: World, v: Town) {
  let n =
    (v.colony ? Math.round(18 + v.colony.options[0]?.fertility * 0.46) || 45 : v.id % 2 ? 29 : 65) +
    [4, -9, 8, 1][season(w)] +
    Math.round(7 * Math.sin(w.t / 91 + v.id)) +
    Math.round((w.wet[v.field] - 50) * 0.18)
  for (const z of w.zones)
    if (around(w, z.at, 5).includes(v.field))
      n += z.tool === 'rain' ? 42 : z.tool === 'dry' ? -55 : z.tool === 'flood' ? -42 : 0
  return clamp(
    n - (v.nation?.climate ?? 0) - ((w.saga?.cold ?? 0) > w.t ? 30 : 0) - v.damage * 4,
    4,
    100,
  )
}
function society(w: World) {
  for (const v of w.towns) {
    if (v.colony && !established(v)) continue
    const last = v.price
    v.stock.push(v.grain)
    if (v.stock.length > 5) v.stock.shift()
    const days = v.stock.reduce((s, n) => s + n, 0) / v.stock.length / Math.max(1, v.pop)
    v.price += Math.sign(clamp(Math.round(9 - days), 1, 12) - v.price)
    if (Math.abs(last - v.price) && v.price >= 8)
      addEvent(w, v.at, 'ارتفع ضغط الطلب في ' + v.name, 'grain', -1, last, v.price)
    const spoil = Math.floor(v.grain / (has(v, 2) ? 280 : 140))
    grain(w, v, -spoil)
    v.short = v.grain < v.pop ? v.short + 1 : 0
    v.harvest = 0
    const stage =
      v.pop < 16 || v.short > 4 ? 0 : v.houses.length >= 8 && v.grain > v.pop * 3 && v.gear ? 2 : 1
    if (v.stage !== stage) {
      v.stage = stage
      addEvent(w, v.at, v.name + ' أصبحت ' + ['مخيمًا', 'قرية', 'مدينة'][stage], 'house')
    }
    if (!v.pop) continue
    if (
      v.colony &&
      w.t % 72 === 0 &&
      v.grain > v.pop * 2 &&
      w.people.filter((p) => p.home === v.id && p.job === 4 && p.hp).length < Math.floor(v.pop / 9)
    ) {
      const recruit = w.people.find((p) => p.hp > 70 && p.home === v.id && p.job === 1)
      if (recruit) {
        recruit.job = 4
        recruit.task = 0
        recruit.skill = 1
        addEvent(w, v.at, 'انضم ' + recruit.name + ' لحرس ' + v.name, 'shield', recruit.id)
      }
    }
    if (
      w.t % 120 === 0 &&
      v.grain > v.pop * 3 &&
      v.pop < v.houses.length * (w.realms && w.big ? 32 : 7)
    ) {
      const parent = w.lives
        ? couple(w, v)
        : w.crowns
          ? chooseParent(w, v)
          : w.people.find((p) => p.hp && p.home === v.id && p.age >= 18)
      if (parent) {
        const p = spawn(w, v, 5, parent.id)
        v.pop++
        addEvent(w, v.at, 'وُلد ' + p.name + ' في ' + v.name, 'people', p.id)
      }
    }
    if (v.short >= 2) {
      const dest = w.towns.find(
        (b) =>
          b !== v &&
          (!w.frontier || (established(b) && !enemies(relation(w, b.id, v.id)))) &&
          b.grain > b.pop * 2 &&
          nextStep(w, v.at, b.at) >= 0,
      )
      const p = w.people.find(
        (p) =>
          p.hp &&
          p.home === v.id &&
          p.job === 4 &&
          p.duty === undefined &&
          (!w.lives || p.spouse === undefined) &&
          !royal(w, p),
      )
      if (p && dest) {
        p.home = dest.id
        v.pop--
        v.net--
        dest.pop++
        dest.net++
        decide(w, p)
        addEvent(w, p.at, 'هاجر ' + p.name + ' إلى ' + dest.name + ' طلبًا للطعام', 'people', p.id)
      } else {
        const worker = w.people.find((p) => p.home === v.id && p.hp && p.job === 2)
        if (worker) {
          worker.job = 1
          worker.skill = 1
          addEvent(w, worker.at, worker.name + ' تعلّم الزراعة لنقص الحبوب', 'grain', worker.id)
        }
      }
    }
  }
  if (w.realms) dailyRealms(w)
  if (w.frontier) diplomacy(w)
  else
    for (const l of w.links) {
      const a = w.towns[l.a],
        b = w.towns[l.b]
      if (a.short || b.short) {
        l.trust = Math.max(0, l.trust - 6)
        l.why = 'تنافس بسبب نقص الغذاء'
      } else if (w.t % 72 === 0) {
        l.trust = Math.min(100, l.trust + 1)
        l.why = 'استقرار الإمدادات'
      }
      if (l.status === 'نزاع') {
        for (const v of [a, b]) grain(w, v, -Math.min(v.grain, Math.ceil(v.pop * 0.15)))
      }
      if (w.t - l.since < 120) continue
      const before = l.status
      l.status =
        before === 'نزاع'
          ? 'هدنة'
          : l.trust > 69
            ? 'تحالف'
            : l.trust < 12
              ? 'نزاع'
              : l.trust < 30
                ? 'حظر'
                : 'تبادل تجاري'
      if (l.status !== before) {
        if (l.status === 'هدنة') {
          l.trust = 35
          l.why = 'تكلفة النزاع'
        }
        l.since = w.t
        addEvent(w, a.at, l.status + ' بين ' + a.name + ' و' + b.name + ' بسبب ' + l.why, 'flag')
      }
    }
  if (!w.crowns && w.t % 2880 === 0)
    for (const p of w.people) if (p.hp && ++p.age === 16 && p.job === 5) p.job = 1
  if (w.t % 72 === 0) {
    for (const v of w.towns) {
      const area = around(w, v.at, 14).filter(
        (i) => !w.terrain[i] && !w.roads.includes(i) && dist(w, i, v.at) > 10 && !w.trees.includes(i),
      )
      if (area.length) {
        const i = area[Math.floor(rand(w) * area.length)]
        w.trees.push(i)
        w.version++
        if (!w.trees.includes(v.forest)) v.forest = i
      }
    }
  }
  for (const b of [...w.closed]) {
    const v = w.towns.find(
      (v) => v.wood >= 52 && v.gear > 0 && v.grain > v.pop * 2 && w.t - eventsSince(w, b) >= 24 * 12,
    )
    if (v) {
      wood(w, v, -52)
      toggle(w, b)
      addEvent(w, b, 'أعادت ' + v.name + ' بناء الجسر', 'bridge')
    }
  }
}
function eventsSince(w: World, b: number) {
  return w.events.find((e) => e.icon === 'bridge' && e.at === b)?.tick ?? 0
}
function toggle(w: World, b: number) {
  if (w.closed.includes(b)) w.closed = w.closed.filter((a) => a !== b)
  else w.closed.push(b)
  w.version++
  w.serial++
}
export function preview(w: World, a: Action) {
  if (a.tool === 'council' || a.tool === 'court' || a.tool === 'house') throw Error('استخدم المجلس')
  let { at, tool } = a
  if (!Number.isInteger(at) || at < 0 || at >= w.w * w.h || !(tool in tools) || tool === 'inspect')
    throw Error('حدّد مكانًا صالحًا')
  const v = w.towns.reduce((u, b) => (dist(w, u.at, at) < dist(w, b.at, at) ? u : b))
  let area = around(w, at, 5),
    msg = ''
  const free = (i: number) =>
    !w.terrain[i] &&
    !w.roads.includes(i) &&
    !w.towns.some((t) => t.houses.includes(i) || dist(w, t.at, i) < 3)
  switch (tool) {
    case 'bridge': {
      const b = nearest(w, at, w.bridges)
      area = bridgeSpan(w, b)
      if (dist(w, at, nearest(w, at, area)) > 3) throw Error('اضغط على الجسر أو موقعه في النهر')
      at = b
      msg = w.closed.includes(at)
        ? 'ترميم الجسر وإعادة فتح المعبر'
        : 'هدم الجسر وإعادة حساب مسارات القوافل'
      break
    }
    case 'gift': {
      if (dist(w, at, v.at) > 10) throw Error('اختر قرية على الخريطة')
      at = v.at
      area = [at]
      msg =
        'منح ' +
        v.name +
        ' عدد ' +
        Math.min(80, Math.max(0, cap(v) - v.grain - v.pending)) +
        ' حبوب و20 خشب'
      break
    }
    case 'fire':
      area = around(w, at, 2).filter((i) => !w.terrain[i])
      msg = 'إشعال حريق قد ينتشر خلال يومين'
      break
    case 'tree':
      area = around(w, at, 3).filter((i) => free(i) && !w.trees.includes(i))
      msg = 'غرس ' + area.length + ' شجرة'
      break
    case 'flood':
      area = flooded(w, at)
      msg = 'غمر الأراضي المنخفضة 3 أيام'
      break
    default:
      area = area.filter((i) => !w.terrain[i])
      msg = (tool === 'rain' ? 'رفع' : 'خفض') + ' رطوبة التربة 7 أيام'
  }
  if (!area.length) throw Error('المنطقة غير مناسبة لهذه الأداة')
  return { area, at, msg, v: v.id }
}
export function act(w: World, a: Action) {
  if (a.tool === 'age') return ageOrder(w, a, (v) => spawn(w, v, 1))
  if (a.tool === 'policy') return policy(w, a)
  if (a.tool === 'spy') return spyOrder(w, a)
  if (a.tool === 'palace') return palaceOrder(w, a)
  if (a.tool === 'house') return houseOrder(w, a)
  if (a.tool === 'court') {
    decree(w, a, (p) => die(w, p, 'بأمر القدر'))
    if (w.feuds) houseStep(w, false)
    if (w.intrigue) politicalStep(w, false)
    return
  }
  if (a.tool === 'council') return council(w, a)
  const { area, at, msg, v } = preview(w, a),
    town = w.towns[v],
    tool = a.tool
  switch (tool) {
    case 'gift':
      grain(w, town, Math.max(0, Math.min(80, cap(town) - town.grain - town.pending)))
      wood(w, town, 20)
      break
    case 'tree':
      w.trees.push(...area)
      w.version++
      break
    case 'bridge':
      toggle(w, at)
      break
    default:
      w.zones.push({ tool, at, end: w.t + (tool === 'fire' ? 48 : tool === 'flood' ? 72 : 168) })
      if (tool === 'fire') w.burn = [...new Set([...w.burn, ...area])]
      w.version++
      w.serial++
  }
  addEvent(w, at, msg, tool)
  for (const p of w.people)
    if (p.hp) {
      rescue(w, p)
      if (p.cargo) decide(w, p)
    }
}
function environment(w: World) {
  if (w.zones.some((z) => z.end <= w.t)) {
    w.zones = w.zones.filter((z) => z.end > w.t)
    if (!w.zones.some((z) => z.tool === 'fire')) w.burn = []
    w.version++
    w.serial++
  }
  if (w.burn.length && w.t % 6 === 0) {
    const fire = new Set(w.burn)
    for (const i of w.burn) {
      for (const q of around(w, i, 1))
        if (w.trees.includes(q) && rand(w) > w.wet[q] / 100 && fire.size < 200) fire.add(q)
    }
    w.trees = w.trees.filter((q) => !fire.has(q))
    w.burn = [...fire]
    w.version++
    w.serial++
    for (const v of w.towns)
      if (v.houses.some((i) => fire.has(i)) || fire.has(v.at)) {
        wood(w, v, -Math.min(3, v.wood))
        grain(w, v, -Math.min(v.grain, 4))
        v.damage = Math.min(10, v.damage + 1)
      }
    for (const p of w.people) if (p.hp && fire.has(p.at)) rescue(w, p)
  }
  if (w.t % 6 === 0) for (const v of w.towns) v.moist += clamp(moisture(w, v) - v.moist, -8, 8)
}
export function step(w: World, commands: Action[] = []) {
  for (const a of commands) act(w, a)
  w.t++
  environment(w)
  if (w.frontier) construction(w)
  for (const p of w.people) live(w, p)
  if (w.frontier) battles(w)
  if (w.intrigue) resolveSchemes(w, (p, cause) => die(w, p, cause))
  if (w.lives && w.t % 24 === 0) {
    losses(w)
    dailyLife(w)
  }
  if (w.crowns) updateCrowns(w)
  if (w.t % 24 === 0) {
    society(w)
    if (w.civic) economy(w)
    if (w.saga) dailySaga(w)
  }
  if (w.crowns) {
    politics(w)
    if (w.t % 24 === 0) updateCrowns(w)
    if (w.feuds) houseStep(w, true)
    if (w.intrigue) politicalStep(w, true)
    if (w.espionage) spyStep(w)
  }
}
export function run(w: World, n: number) {
  for (let i = 0; i < n; i++) step(w)
  return w
}
