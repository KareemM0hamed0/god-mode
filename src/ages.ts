import { territories } from './territory'
import { spyOrder } from './spies'
import {
  type World,
  type Town,
  type Person,
  hash,
  day,
  relation,
  clamp,
  around,
  dist,
  milestone,
  cap,
  resetProvince,
} from './model'
import { city, free, has } from './civic'
import { note } from './life'
import { council, realign } from './diplomacy'
import { lord, standing } from './realms'
import { nextStep } from './map'

export const chapters = [
  'الدبلوماسية',
  'المخابرات',
  'الحكم',
  'العلوم',
  'المحيطات',
  'الطبيعة',
  'الثقافة',
  'القدرات',
  'التاريخ',
]
export const regimes = [
  'الملكية المطلقة',
  'الملكية الدستورية',
  'الجمهورية',
  'الحكم العسكري',
  'مجلس القبائل',
  'الإمبراطورية',
  'الاتحاد الفيدرالي',
]
export const parties = ['العمال', 'التجار', 'الحرس']
export const eras = [
  'الحجري',
  'الزراعي',
  'البرونزي',
  'الحديدي',
  'القديم',
  'الوسيط',
  'النهضة',
  'الصناعي',
  'الحديث',
  'الرقمي',
  'المستقبل',
]
export const discoveries = [
  'إيقاد النار',
  'الري وتربية الحيوان',
  'العجلة وصهر المعادن',
  'الحدادة',
  'الكتابة والهندسة',
  'الطواحين',
  'الطباعة والملاحة',
  'المحرك البخاري',
  'الكهرباء',
  'الحوسبة',
  'الروبوتات والفضاء',
]
export const sciences = ['الهندسة', 'الطب', 'الملاحة']
export const disasters = [
  'زلزال',
  'بركان',
  'فيضان',
  'تسونامي',
  'إعصار',
  'حريق',
  'مجاعة',
  'نيزك',
  'وباء',
  'جفاف',
  'عصر جليدي',
]
export const missions = [
  'سرقة معرفة',
  'نشر شائعات',
  'تمويل تمرّد',
  'اعتراض رسالة',
  'تجنيد عميل مزدوج',
  'تضليل عسكري',
]
export const languages = [
  'الشمسية',
  'النهرية',
  'الصفصافية',
  'الصخرية',
  'المرجية',
  'القمرية',
  'الواحية',
  'الساحلية',
]
export const faiths = ['حراس الفجر', 'أبناء المدّ', 'درب النجوم', 'عهد الزيتون', 'ميزان الريح']
export const treaties = [
  'سفارة',
  'عدم اعتداء',
  'تجارة حرة',
  'دفاع مشترك',
  'حلف هجومي',
  'تبادل الأسرى',
  'اتحاد فيدرالي',
  'شراء إقليم',
  'مؤتمر سلام',
]
export const gifts = ['الخلود', 'العبقرية', 'البطولة', 'الإحياء', 'الولاء', 'التحكم']
export type Edict20 = { tool: 'age'; at: number; tab: number; op: string; n: number; target: number }
export type Nation = {
  rule: number
  votes: number[]
  leader?: number
  minister?: number
  approval: number
  corrupt: number
  law: number
  strike: number
  term: number
  strategy: number
  science: number[]
  focus: number
  era: number
  patents: { name: string; by: number; tick: number }[]
  orbit: boolean
  spies: number
  chief?: number
  xp: number
  security: number
  double?: number
  falseUntil: number
  sick: number
  isolate: boolean
  pollution: number
  wild: number[]
  climate: number
  remedy: boolean
  lang: number
  faith: number
  influence: number
  fusion?: number
  art: string[]
  temple: boolean
  festival: number
  relics: number
}
export type Ocean = {
  name: string
  x: number
  y: number
  known: number[]
  owner?: number
  people: number
  pirates: number
  freedom: number
  free: boolean
  culture: number
}
export type Saga = {
  news: { t: number; v: number; tab: number; s: string }[]
  heroes: { id: number; title: string; v: number; monument: boolean }[]
  islands: Ocean[]
  voyages: { from: number; dest: number; arrival: number; start: number; escort: boolean }[]
  maps: { t: number; towns: number[][] }[]
  ruins: { at: number; v: number; era: number; name: string; loot: number }[]
  animals: { at: number; kind: number; home: number }[]
  hazards: { at: number; kind: number; until: number }[]
  cold: number
  conference: number
  terrainKey: number
  epoch: number
  edits: Record<number, number>
}
export function nation(v: Town): Nation {
  return (v.nation ??= {
    rule: 0,
    votes: [0, 0, 0],
    approval: 65,
    corrupt: 10,
    law: 0,
    strike: 0,
    term: 0,
    strategy: v.id % 3,
    science: [0, 0, 0],
    focus: v.id % 3,
    era: 0,
    patents: [],
    orbit: false,
    spies: 2,
    xp: 0,
    security: 0,
    falseUntil: 0,
    sick: 0,
    isolate: false,
    pollution: 0,
    wild: [12, 6, 3],
    climate: 0,
    remedy: false,
    lang: v.id % 8,
    faith: v.id % 5,
    influence: 10,
    art: [],
    temple: false,
    festival: 0,
    relics: 0,
  })
}
export function startSaga(w: World) {
  w.saga = {
    news: [],
    heroes: [],
    maps: [],
    voyages: [],
    ruins: [],
    hazards: [],
    animals: [],
    cold: 0,
    conference: 0,
    terrainKey: 0,
    epoch: 0,
    edits: {},
    islands: Array.from({ length: 12 }, (_, i) => {
      const seed = hash(w.seed + 'isle' + i)
      return {
        name: [
          'أرض العنبر',
          'جزيرة اللؤلؤ',
          'رأس الضباب',
          'أرخبيل الرياح',
          'قارة الياقوت',
          'ساحل الصمت',
          'مضيق الهلال',
          'جبل المرجان',
          'أرض الأرز',
          'خليج الذهب',
          'عين البرق',
          'القارة البعيدة',
        ][i],
        x: 15 + (i % 4) * 23 + (seed % 9),
        y: 14 + Math.floor(i / 4) * 32 + ((seed >> 8) % 9),
        known: [],
        people: i % 4 === 0 ? 30 : 0,
        pirates: seed % 4,
        freedom: 0,
        free: false,
        culture: seed % 8,
      }
    }),
  }
  w.towns.forEach(nation)
  recordMap(w)
}
function recordMap(w: World) {
  const s = w.saga!
  let cells = ''
  for (const [i, x] of territories(w).entries())
    cells +=
      x >= 0 ? String.fromCharCode(65 + x) : w.terrain[i] === 1 ? '~' : w.terrain[i] === 2 ? '^' : '.'
  const frames = (w.borders20 ??= [])
  frames.push(cells)
  if (frames.length > 120) frames.splice(1, 1)
  s.maps.push({ t: w.t, towns: w.towns.map((v) => [v.at, lord(v), v.pop, nation(v).era]) })
  if (s.maps.length > 120) s.maps.splice(1, 1)
}
function news(w: World, v: Town, tab: number, s: string) {
  const rows = w.saga!.news
  rows.unshift({ t: w.t, v: v.id, tab, s })
  if (rows.length > 240) rows.pop()
  milestone(
    w,
    v.at,
    s,
    ['flag', 'spy', 'crown', 'house', 'cart', 'fire', 'rings', 'star', 'banner'][tab],
  )
}
function spend(w: World, v: Town, cost: number) {
  if (v.money < cost) throw Error('الخزينة تحتاج ' + cost + ' ذهب')
  v.money -= cost
  w.ledger[2] -= cost
}
function legend(w: World, v: Town, p: Person, title: string) {
  const s = w.saga!
  if (s.heroes.some((h) => h.id === p.id)) return
  s.heroes.unshift({ id: p.id, v: v.id, title, monument: false })
  p.life!.reputation = 100
  note(w, p, 'لقبي • ' + title)
  news(w, v, 8, p.name + ' • ' + title)
}
function elect(w: World, v: Town, people: Person[], forced = false) {
  const n = nation(v),
    adults = people.filter((p) => p.age >= 18 && p.wallet?.jail === undefined)
  if (!adults.length) return
  n.votes = [0, 0, 0]
  for (const p of adults) n.votes[p.job === 4 ? 2 : p.job === 0 || p.life!.assets >= 75 ? 1 : 0]++
  const party = n.votes.indexOf(Math.max(...n.votes))
  const score = (p: Person) =>
    p.life!.traits.charm +
    p.life!.reputation +
    (n.rule === 3
      ? p.job === 4
        ? 300
        : 0
      : n.rule === 4
        ? p.age * 5
        : (party === 2 ? 4 : party === 1 ? 0 : 1) === p.job
          ? 50
          : 0)
  const candidates = adults.sort((a, b) => score(b) - score(a))
  const leader = candidates[0]
  n.leader = leader.id
  n.minister = candidates[1]?.id
  n.term = w.t + 24 * 24
  if ([2, 3, 4, 6].includes(n.rule) && v.throne && !v.crisis) {
    v.throne.king = leader.id
    v.throne.since = w.t
    delete v.throne.heir
    v.throne.line = [...v.throne.line, leader.id].slice(-12)
  }
  if (n.rule === 1 || n.rule === 2 || n.rule === 6) city(v).tax = [15, 0, 35][party]
  if (forced || n.rule !== 0)
    news(
      w,
      v,
      2,
      regimes[n.rule] + ' • ' + leader.name + ' • كتلة ' + parties[party] + ' تتصدر في ' + v.name,
    )
}
function research(w: World, v: Town, people: Person[], points: number) {
  const n = nation(v)
  n.science[n.focus] += points
  const next = 40 * (n.era + 1) + n.era * n.era * 2
  if (n.era >= 10 || n.science.reduce((a, b) => a + b, 0) < next) return
  const author = people
    .filter((p) => p.age >= 16)
    .sort((a, b) => b.life!.traits.wit + b.life!.study - a.life!.traits.wit - a.life!.study)[0]
  if (!author) return
  n.era++
  const name = discoveries[n.era]
  n.patents.push({ name, by: author.id, tick: w.t })
  note(w, author, 'اكتشفت ' + name)
  news(w, v, 3, author.name + ' يكتشف ' + name + ' في ' + v.name)
  if (n.era === 6) legend(w, v, author, 'المخترع الكبير')
  if (n.era >= 3) v.gear = Math.min(12, v.gear + 1)
}
function voyage(w: World, v: Town, i: number, escort: boolean) {
  const s = w.saga!,
    isle = s.islands[i],
    c = city(v)
  if (!isle || !has(v, 10) || !c.ships || s.voyages.some((a) => a.from === v.id))
    throw Error('يلزم ميناء وسفينة متاحة')
  if (escort && c.ships < 2) throw Error('الحراسة تحتاج سفينتين')
  spend(w, v, escort ? 18 : 8)
  c.ships -= escort ? 2 : 1
  const days = Math.max(2, 5 + Math.floor(isle.x / 20) - Math.floor(nation(v).science[2] / 60))
  s.voyages.push({ from: v.id, dest: i, start: w.t, arrival: w.t + 24 * days, escort })
  news(w, v, 4, 'أبحر أسطول ' + v.name + ' نحو القطاع ' + (i + 1))
}
function seas(w: World) {
  const s = w.saga!
  s.voyages = s.voyages.filter((a) => {
    if (w.t < a.arrival) return true
    const v = w.towns[a.from],
      isle = s.islands[a.dest],
      c = city(v)
    const occupied = isle.owner !== undefined && isle.owner !== v.id
    const pirate = isle.pirates >= 2 && !a.escort
    if (pirate || (occupied && !a.escort && relation(w, v.id, isle.owner!).status === 'حرب')) {
      isle.pirates = Math.max(0, isle.pirates - 1)
      news(w, v, 4, 'خسارة سفينة أمام ' + (pirate ? 'القراصنة' : 'أسطول الخصم'))
      return false
    }
    c.ships += a.escort ? 2 : 1
    if (a.escort) isle.pirates = 0
    if (!isle.known.includes(v.id)) {
      isle.known.push(v.id)
      news(
        w,
        v,
        4,
        'اكتشاف ' + isle.name + (isle.people ? ' • لقاء شعب يتحدث ' + languages[isle.culture] : ''),
      )
      const explorer = w.people.find((p) => p.hp && p.home === v.id && p.job === 0)
      if (explorer) legend(w, v, explorer, 'مستكشف البحار')
    } else if (occupied && a.escort && relation(w, v.id, isle.owner!).status === 'حرب') {
      const rival = city(w.towns[isle.owner!])
      if (rival.ships < 2) {
        isle.owner = v.id
        news(w, v, 4, 'السيطرة البحرية على ' + isle.name)
      } else {
        c.ships--
        rival.ships--
        news(w, v, 4, 'اشتباك بحري عند ' + isle.name)
      }
    } else {
      spend(w, v, -24)
      c.stock[a.dest % 6] += 6
      nation(v).fusion = isle.culture
      news(w, v, 4, 'عاد الأسطول من ' + isle.name + ' بست وحدات و24 ذهبًا')
    }
    return false
  })
  for (const i of s.islands)
    if (i.owner !== undefined) {
      const v = w.towns[i.owner]
      if (w.t % 120 === 0) {
        i.people++
        i.freedom += city(v).tax >= 35 ? 14 : 4
        spend(w, v, -6)
      }
      if (i.freedom >= 100 || !v.pop) {
        delete i.owner
        i.free = true
        news(w, v, 4, 'استقلال ' + i.name)
      }
    }
}
function calamity(w: World, v: Town, k: number) {
  const s = w.saga!,
    n = nation(v)
  if (!disasters[k]) throw Error('حدث غير صالح')
  s.hazards.push({ at: v.at, kind: k, until: w.t + 120 })
  if (k === 8) {
    for (const p of w.people
      .filter((p) => p.hp && p.home === v.id)
      .slice(0, Math.max(2, Math.ceil(v.pop / 5))))
      p.life!.sick = 6
    n.sick = w.people.filter((p) => p.hp && p.home === v.id && p.life!.sick).length
  } else if (k === 10) s.cold = w.t + 480
  else if (k === 9 || k === 6) {
    v.moist = 5
    w.zones.push({ tool: 'dry', at: v.field, end: w.t + 240 })
  } else {
    v.damage = Math.min(10, v.damage + 3)
    if ([0, 1, 7].includes(k)) {
      const site = city(v).sites.pop()
      if (site) s.ruins.push({ at: site.at, v: v.id, era: n.era, name: v.name, loot: 40 })
      if (k === 7) {
        n.era = Math.max(0, n.era - 2)
        n.science = n.science.map((x) => Math.floor(x / 2))
      }
    }
    if ([1, 5, 7].includes(k)) {
      w.burn.push(v.forest)
      w.zones.push({ tool: 'fire', at: v.forest, end: w.t + 48 })
    }
    if ([2, 3, 4].includes(k)) w.zones.push({ tool: 'flood', at: v.field, end: w.t + 72 })
    w.serial++
    w.version++
  }
  const lost = Math.floor(v.grain * (k === 6 ? 0.75 : k === 8 ? 0 : 0.22))
  v.grain -= lost
  w.ledger[0] -= lost
  news(w, v, 5, disasters[k] + ' في ' + v.name + ' • فقدت ' + lost + ' حبوب')
}
function treaty(w: World, v: Town, b: Town, k: number) {
  if (!b || v === b || !standing(b) || !standing(v) || !treaties[k]) throw Error('اختر مدينتين قائمتين')
  const l = relation(w, v.id, b.id),
    p = l.pact!
  if (p.war && ![5, 8].includes(k)) throw Error('تفاوض على السلام أولًا')
  if (k === 0) {
    l.trust = Math.min(100, l.trust + 15)
    p.embassy = true
  }
  if (k === 1) {
    p.safe = w.t + 720
    l.why = 'ميثاق عدم اعتداء'
  }
  if (k === 2) {
    p.open = true
    if (l.status === 'حظر' || l.status === 'نزاع') l.status = 'تبادل تجاري'
    city(v).bans = city(v).bans.filter((i) => i !== b.id)
    city(b).bans = city(b).bans.filter((i) => i !== v.id)
  }
  if (k === 3 || k === 4 || k === 6) {
    if (l.trust < 35) throw Error('يلزم 35 ثقة • أرسل سفيرًا')
    l.status = 'تحالف'
    l.trust = Math.max(l.trust, 72)
    p.attack = k === 4
    p.federal = k === 6
    if (k === 6) {
      nation(v).rule = nation(b).rule = 6
      p.open = true
      p.safe = w.t + 1440
    }
  }
  if (k === 5)
    for (const a of w.agents ?? [])
      if (
        a.state === 'prison' &&
        ((a.home === v.id && a.to === b.id) || (a.home === b.id && a.to === v.id))
      )
        spyOrder(w, { tool: 'spy', agent: a.id, at: a.to!, decision: 'release', to: 0 })
  if (k === 5)
    for (const q of w.people)
      if (
        q.wallet?.jail !== undefined &&
        ((q.home === v.id && q.wallet.jail === b.id) || (q.home === b.id && q.wallet.jail === v.id))
      )
        free(w, q)
  if (k === 7) {
    const seller = w.towns[lord(b)]
    if (
      seller === b ||
      lord(v) === seller.id ||
      seller.crisis ||
      b.revolt ||
      w.links.some((x) => x.pact?.war && [x.a, x.b].includes(b.id))
    )
      throw Error('اختر إقليمًا أجنبيًا تابعًا ومستقرًا')
    const sum = 100 + b.pop * 3
    if (v.money < sum) throw Error('الثمن ' + sum + ' ذهب')
    v.money -= sum
    seller.money += sum
    resetProvince(b)
    b.ruler = lord(v)
    b.unrest = 25
    realign(w, [b], v)
    w.version++
  }
  if (k === 8) {
    w.saga!.conference++
    for (const x of w.links)
      if (
        x.pact?.war &&
        standing(w.towns[x.a]) &&
        standing(w.towns[x.b]) &&
        !w.towns[x.a].revolt &&
        !w.towns[x.b].revolt
      )
        council(w, { tool: 'council', at: w.links.indexOf(x), from: x.a, decision: 'peace' })
  }
  news(w, v, 0, treaties[k] + ' • ' + v.name + ' و' + b.name)
}
function intelligence(w: World, v: Town, b: Town, k: number) {
  const n = nation(v)
  if (!b || b === v || !missions[k] || !n.spies) throw Error('اختر هدفًا آخر')
  const other = nation(b)
  spend(w, v, 12)
  n.xp += 3
  const exposed =
    hash([w.seed, w.t, k, n.xp, v.id, b.id].join('/')) % 100 <
    clamp(30 + other.security - n.xp / 3 - n.spies * 2, 5, 85)
  let result = missions[k] + ' في ' + b.name
  if (exposed) {
    n.spies--
    relation(w, v.id, b.id).trust = Math.max(0, relation(w, v.id, b.id).trust - 15)
    result = 'انكشاف الشبكة • ' + result
  } else if (other.double === v.id) {
    n.approval = Math.max(0, n.approval - 8)
    result = 'عميل مزدوج سرّب خطة ' + v.name
  } else if (k === 0) {
    n.science[n.focus] += Math.min(22, 3 + other.era * 3)
  } else if (k === 1) other.approval = Math.max(0, other.approval - 16)
  else if (k === 2) {
    b.unrest = clamp((b.unrest ?? 0) + 30, 0, 100)
    other.strike = w.t + 96
  } else if (k === 3)
    result +=
      ' • الخزينة ' +
      b.money +
      ' • الحرس ' +
      w.people.filter((p) => p.home === b.id && p.hp && p.job === 4).length +
      ' • ' +
      (w.schemes?.find((a) => a.from === b.id)?.kind === 'assassinate' ? 'أمر اغتيال' : 'لا أمر اغتيال')
  else if (k === 4) n.double = b.id
  else other.falseUntil = w.t + 240
  news(w, v, 1, result)
}
function reform(w: World, v: Town, k: number, people: Person[]) {
  if (!regimes[k]) throw Error('نظام غير متاح')
  const n = nation(v)
  n.rule = k
  n.approval = 60
  n.corrupt = 10
  n.strike = 0
  elect(w, v, people, true)
}
export function ageOrder(w: World, o: Edict20, spawn: (v: Town) => Person) {
  const s = w.saga,
    v = w.towns[o.at],
    k = o.n,
    b = w.towns[o.target],
    p = w.people[o.target]
  if (!s || !v || k < 0 || !Number.isSafeInteger(k) || !Number.isSafeInteger(o.target) || o.target < 0)
    throw Error('قرار غير صالح')
  const n = nation(v),
    people = w.people.filter((q) => q.hp && q.home === v.id)
  const invalid = () => {
    throw Error('القرار غير متاح الآن')
  }
  if (o.op === 'treaty') return treaty(w, v, b, k)
  if (o.op === 'spy') return intelligence(w, v, b, k)
  if (o.op === 'rule') return reform(w, v, k, people)
  if (o.op === 'voyage') return voyage(w, v, k, !!o.target)
  if (o.op === 'weather') return calamity(w, v, k)
  if (
    o.op === 'walk' &&
    p &&
    p.home === v.id &&
    p.hp &&
    !p.cargo &&
    !p.wallet?.lot &&
    p.duty === undefined &&
    !p.levy &&
    p.wallet?.jail === undefined &&
    k < w.terrain.length &&
    nextStep(w, p.at, k) >= 0
  ) {
    p.destination = k
    p.wait = 0
    note(w, p, 'اتبعت إشارة من السماء')
    return
  }
  if (o.op === 'lightning' && p && p.home === v.id && p.hp) {
    p.hp = Math.max(1, p.hp - 65)
    news(w, v, 7, 'أصابت صاعقة ' + p.name)
    return
  }
  if (o.op === 'restore' && s.ruins[k] && !w.towns[s.ruins[k].v].pop && standing(v)) {
    const r = s.ruins[k],
      old = w.towns[r.v]
    spend(w, v, 60)
    const q = spawn(old)
    old.pop++
    old.ruler = old.id
    old.principality = true
    old.unrest = 0
    nation(old).era = r.era
    nation(old).influence = 20
    s.ruins.splice(k, 1)
    w.version++
    news(w, old, 8, 'إعادة تأسيس ' + old.name + ' بقيادة ' + q.name)
    return
  }
  if (o.op === 'rename' && s.heroes[k] && s.heroes[k].v === v.id && s.heroes[k].monument) {
    v.name = 'مدينة ' + w.people[s.heroes[k].id].name
    news(w, v, 8, 'تسمية ' + v.name)
    return
  }
  if (o.op === 'justice' && n.minister !== undefined) {
    const official = w.people[n.minister]
    if (!official.hp || n.corrupt < 10) return invalid()
    const fine = Math.min(10, official.life!.assets)
    official.life!.assets -= fine
    spend(w, v, -fine)
    n.corrupt = Math.max(0, n.corrupt - 15)
    note(w, official, 'غرامة من محكمة المدينة')
    news(w, v, 2, 'محاكمة ' + official.name + ' وردّ ' + fine + ' ذهب إلى الخزينة')
    return
  }
  if (o.op === 'strategy' && k < 3) n.strategy = k
  else if (o.op === 'train') {
    spend(w, v, 15)
    n.xp += 12
    n.spies = Math.min(12, n.spies + 1)
  } else if (o.op === 'counter') {
    spend(w, v, 15)
    n.security = Math.min(55, n.security + 12)
    for (const t of w.towns) if (t.nation?.double === v.id) delete t.nation.double
  } else if (o.op === 'law' && k < 3) {
    n.law = k
    n.approval = clamp(n.approval + 5, 0, 100)
  } else if (o.op === 'vote') return elect(w, v, people, true)
  else if (o.op === 'focus' && sciences[k]) n.focus = k
  else if (o.op === 'fund') {
    spend(w, v, 30)
    research(w, v, people, 20)
  } else if (o.op === 'space' && n.era === 10 && !n.orbit) {
    spend(w, v, 80)
    n.orbit = true
    news(w, v, 3, 'إطلاق أول بعثة فضائية من ' + v.name)
    return
  } else if (o.op === 'colony' && s.islands[k]?.known.includes(v.id)) {
    const isle = s.islands[k]
    if (isle.owner !== undefined || isle.free || isle.people || v.grain < 20) return invalid()
    spend(w, v, 50)
    v.grain -= 20
    w.ledger[0] -= 20
    isle.owner = v.id
    isle.people = 8
    news(w, v, 4, 'تأسيس مستعمرة ' + isle.name)
    return
  } else if (o.op === 'liberty' && s.islands[k]?.owner === v.id) {
    s.islands[k].freedom = 100
  } else if (o.op === 'isolate') n.isolate = !n.isolate
  else if (o.op === 'clean') {
    spend(w, v, 10)
    n.pollution = Math.max(0, n.pollution - 25)
  } else if (o.op === 'cure') {
    spend(w, v, 20)
    for (const q of people) q.life!.sick = 0
    n.sick = 0
  } else if (o.op === 'festival') {
    spend(w, v, 18)
    n.festival = w.t + 120
    n.influence += 10
    n.approval = Math.min(100, n.approval + 12)
  } else if (o.op === 'temple' && !n.temple) {
    spend(w, v, 35)
    n.temple = true
  } else if (o.op === 'faith' && faiths[k]) n.faith = k
  else if (o.op === 'gift' && p && p.home === v.id && gifts[k]) {
    if (k === 3 && !p.hp) {
      p.hp = 100
      p.hunger = 0
      p.energy = 100
      p.task = 0
      p.age = Math.min(55, p.age)
      p.at = v.at
      delete p.duty
      delete p.levy
      delete p.death
      delete p.life!.settled
      delete p.life!.killer
      p.life!.sick = 0
      v.pop++
    } else if (!p.hp) return invalid()
    else if (k === 0) p.eternal = !p.eternal
    else if (k === 1) {
      p.life!.traits.wit = 100
      p.life!.study = 100
      p.skill = 10
    } else if (k === 2) legend(w, v, p, 'بطل الشعب')
    else if (k === 4) {
      p.life!.traits.loyalty = 100
      p.life!.traits.betrayal = 0
    } else if (
      k === 5 &&
      p.age >= 16 &&
      !p.cargo &&
      !p.wallet?.lot &&
      p.duty === undefined &&
      !p.levy &&
      p.wallet?.jail === undefined
    ) {
      p.job = (p.job + 1) % 5
      p.task = 0
    } else return invalid()
    note(w, p, 'تدخّل القدر • ' + gifts[k])
    news(w, v, 7, p.name + ' • ' + gifts[k])
    return
  } else if (o.op === 'spawn' && standing(v) && people.length < 1500) {
    const q = spawn(v)
    v.pop++
    news(w, v, 7, 'ظهر ' + q.name + ' في ' + v.name)
    return
  } else if (o.op === 'wealth') spend(w, v, -1000)
  else if (o.op === 'oracle') {
    n.approval = 100
    v.unrest = 0
    news(w, v, 7, 'نبوءة السلام • توحّد أهل ' + v.name)
    return
  } else if (o.op === 'advance') {
    research(
      w,
      v,
      people,
      Math.max(0, 40 * (n.era + 1) + n.era * n.era * 2 - n.science.reduce((a, b) => a + b, 0)),
    )
  } else if (o.op === 'beasts' && k < 3) {
    n.wild[k] += 5
    s.animals.push({ kind: k, at: v.at, home: v.id })
  } else if (o.op === 'terrain' && k < 4 && o.target < w.terrain.length) {
    const protectedTiles = new Set([
      ...w.roads,
      ...w.bridges,
      ...w.towns.flatMap((t) => [
        t.at,
        t.field,
        t.gate,
        t.granary,
        t.forest,
        ...t.houses,
        ...t.sites,
        ...(t.city?.sites.map((r) => r.at) ?? []),
        t.city?.project?.at,
      ]),
      ...w.people.filter((q) => q.hp).map((q) => q.at),
    ])
    const cells = around(w, o.target, k === 3 ? 4 : 2).filter((i) => !protectedTiles.has(i))
    if (!cells.length) return invalid()
    for (const i of cells) {
      w.terrain[i] = k === 3 ? 1 : k
      s.edits[i] = w.terrain[i]
      w.height[i] = k === 2 ? 95 : k === 0 ? 40 : 0
    }
    w.trees = w.trees.filter((i) => !cells.includes(i))
    w.version++
    w.serial++
    s.terrainKey = hash(w.terrain.join(''))
  } else if (o.op === 'dig' && s.ruins[k]) {
    const ruin = s.ruins[k]
    s.ruins.splice(k, 1)
    n.relics++
    spend(w, v, -ruin.loot)
    n.era = Math.max(n.era, ruin.era)
    news(w, v, 8, 'استعادة معرفة ' + ruin.name + ' والعثور على ' + ruin.loot + ' ذهب')
    return
  } else if (o.op === 'statue' && s.heroes[k] && !s.heroes[k].monument) {
    spend(w, v, 20)
    s.heroes[k].monument = true
    n.influence += 20
  } else return invalid()
  news(
    w,
    v,
    o.tab,
    v.name +
      ' • ' +
      (
        {
          strategy: 'تغيير السياسة الخارجية',
          train: 'تدريب الشبكة',
          counter: 'كشف العملاء المزدوجين',
          law: 'إقرار قانون',
          focus: 'تخصيص البحث',
          fund: 'منحة بحثية',
          liberty: 'قرار الاستقلال',
          isolate: n.isolate ? 'فرض الحجر' : 'رفع الحجر',
          clean: 'تنظيف البيئة',
          cure: 'علاج السكان',
          festival: 'مهرجان المدينة',
          temple: 'بناء معبد',
          faith: 'تغير المعتقد',
          wealth: 'هبة الخزينة',
          advance: 'معرفة جديدة',
          beasts: 'إطلاق حيوانات',
          terrain: 'تغيير التضاريس',
          dig: 'تنقيب',
          statue: 'نصب تذكاري',
        } as Record<string, string>
      )[o.op],
  )
}
export function dailySaga(w: World) {
  const s = w.saga!,
    d = w.t / 24
  s.hazards = s.hazards.filter((h) => h.until > w.t)
  seas(w)
  for (const v of w.towns) {
    const n = nation(v),
      c = city(v)
    if (!standing(v)) {
      if (!v.pop && n.influence > 0) {
        s.ruins.push({ at: v.at, v: v.id, era: n.era, name: v.name, loot: 80 })
        news(w, v, 8, 'سقوط ' + v.name)
        n.influence = 0
      }
      continue
    }
    const locals = w.people.filter((p) => p.hp && p.home === v.id),
      roll = hash(w.seed + 'age' + v.id + '/' + d)
    if (!w.people[n.chief ?? -1]?.hp)
      n.chief = locals
        .filter((p) => p.age >= 18)
        .sort((a, b) => b.life!.traits.wit - a.life!.traits.wit)[0]?.id
    if (n.term <= w.t || !w.people[n.leader ?? -1]?.hp) elect(w, v, locals)
    if (d % 6 === 0) {
      n.corrupt = clamp(n.corrupt + (n.law === 1 || has(v, 13) ? -3 : 3), 0, 100)
      n.approval = clamp(
        n.approval +
          2 +
          (n.festival > w.t ? 4 : 0) -
          (v.short ? 10 : 0) -
          Math.floor(n.corrupt / 10) -
          (c.bankrupt ? 9 : 0) -
          (c.tax >= 35 ? 5 : 0) +
          (n.law === 2 ? 3 : 0),
        0,
        100,
      )
      if (n.corrupt >= 30 && v.money >= 5 && n.minister !== undefined && w.people[n.minister]?.hp) {
        spend(w, v, 5)
        w.people[n.minister].life!.assets += 5
      }
      if (n.law === 2)
        for (const p of locals.filter((p) => p.life!.assets < 15).slice(0, 10))
          if (v.money > 0) {
            spend(w, v, 1)
            p.life!.assets++
          }
      if (n.approval < 35) {
        n.strike = w.t + 72
        news(w, v, 2, 'إضراب العمال في ' + v.name)
      }
      if (n.approval < 18) {
        news(w, v, 2, 'ثورة شعبية في ' + v.name)
        reform(w, v, n.rule === 2 ? 4 : 2, locals)
      }
    }
    if (n.strike <= w.t)
      research(
        w,
        v,
        locals,
        1 +
          Number(has(v, 3)) +
          Number(has(v, 16)) * 2 +
          Number(has(v, 12)) +
          Math.floor(locals.filter((q) => q.life!.study > 60).length / 10),
      )
    if (n.science[0] >= 40 && d % 3 === 0) c.energy += 2
    n.remedy = n.science[1] >= 45 || n.era >= 8
    if (d % 10 === 0) {
      const list = w.towns.filter((t) => t !== v && standing(t))
      const t = list[roll % list.length]
      if (t) {
        const l = relation(w, v.id, t.id)
        if (l.pact?.embassy || l.status === 'تحالف' || l.pact?.open) {
          n.science[n.focus] += Math.max(0, nation(t).era - n.era)
          if (nation(t).influence > n.influence) n.fusion = nation(t).lang
          if (nation(t).temple && nation(t).influence > n.influence + 15) n.faith = nation(t).faith
        }
        if (!l.pact?.war && v.id < t.id && lord(v) !== lord(t) && !l.pact?.embassy && n.strategy !== 0)
          treaty(w, v, t, 0)
        if (n.strategy === 1 && l.trust > 54 && !l.pact?.war && !l.pact?.open) treaty(w, v, t, 2)
        if (n.strategy === 2 && !l.pact?.war && (l.pact?.safe ?? 0) < w.t) treaty(w, v, t, 1)
        if (v.money >= 40 && n.spies && l.trust < 40) intelligence(w, v, t, roll % missions.length)
      }
    }
    if (d % 30 === 0) {
      const artist = locals[roll % locals.length]
      if (artist) {
        const text = ['ديوان', 'ملحمة', 'لوحة', 'أنشودة'][roll % 4] + ' ' + v.name + ' • ' + artist.name
        n.art.unshift(text)
        n.art.length = Math.min(n.art.length, 10)
        n.influence += n.temple ? 10 : 5
        news(w, v, 6, text)
        if (d % 90 === 0) legend(w, v, artist, 'صانع التراث')
      }
    }
    if (
      d % 12 === 0 &&
      has(v, 10) &&
      c.ships &&
      v.money >= 30 &&
      !s.voyages.some((x) => x.from === v.id)
    )
      voyage(w, v, (d / 12 + v.id) % 12, false)
    if (d % 8 === 0) {
      n.pollution = clamp(n.pollution + (has(v, 9) ? 5 : 0) - (n.law === 0 ? 1 : 4), 0, 100)
      n.climate = clamp(n.pollution / 5 + (s.cold > w.t ? -20 : 0), -20, 20)
      for (let k = 0; k < 3; k++)
        if (n.wild[k]) {
          n.wild[k] = clamp(n.wild[k] + (n.pollution > 55 ? -2 : ((roll + k) % 3) - 1), 0, 25)
          if (!n.wild[k])
            news(w, v, 5, 'انقراض محلي • ' + ['الغزلان', 'الأغنام', 'الذئاب'][k] + ' في ' + v.name)
          if (n.wild[k] && !s.animals.some((a) => a.home === v.id && a.kind === k))
            s.animals.push({ at: v.at, home: v.id, kind: k })
        }
      if (n.wild[2] > n.wild[0] && n.wild[1]) n.wild[1]--
      if (n.wild[1] && v.grain + v.pending < cap(v)) {
        v.grain++
        w.ledger[0]++
      }
    }
    if (d % 36 === v.id && d > 20) calamity(w, v, roll % disasters.length)
    n.sick = locals.filter((p) => p.life!.sick).length
    if (n.fusion !== undefined && n.faith !== v.id % 5 && n.approval < 40 && d % 12 === 0) {
      v.unrest = Math.min(100, (v.unrest ?? 0) + 6)
      news(w, v, 6, 'توتر بين التقاليد في ' + v.name)
    }
    if (n.sick && !n.isolate && n.sick >= v.pop / 8 && d % 3 === 0) {
      const q = locals[roll % locals.length]
      if (q && !q.life!.sick) q.life!.sick = 4
    }
    if (n.remedy) for (const p of locals) if (p.life!.sick) p.life!.sick--
    if (n.sick > v.pop / 3 && !n.isolate) {
      const dest = w.towns.find(
        (t) => t !== v && standing(t) && !t.nation?.isolate && relation(w, v.id, t.id).pact?.open,
      )
      const traveler = dest && w.people.find((p) => p.hp && p.home === dest.id)
      if (traveler) traveler.life!.sick = 4
    }
    if (!s.heroes.some((h) => h.v === v.id) && d % 20 === 0) {
      const leader = locals.find((q) => q.life!.captain)
      if (leader) legend(w, v, leader, 'قائد الجبهة')
    }
  }
  s.animals = s.animals.filter((a) => nation(w.towns[a.home]).wild[a.kind] > 0)
  for (const a of s.animals) {
    const opts = around(w, a.at, 3).filter((i) => !w.terrain[i])
    if (opts.length) a.at = opts[hash(w.seed + d + '/' + a.at + a.kind) % opts.length]
  }
  if (d % 30 === 0) {
    const seats = w.towns.filter((t) => standing(t) && lord(t) === t.id)
    const empire = seats.find((t) => w.towns.filter((b) => lord(b) === t.id).length >= 4)
    if (empire) {
      const group = seats.filter((t) => t !== empire)
      for (const t of group.slice(1)) {
        const a = group[0],
          l = relation(w, t.id, a.id)
        if (!l.pact?.war && l.status !== 'تحالف') {
          l.status = 'تحالف'
          l.trust = 75
          news(w, t, 0, 'تحالف توازن مع ' + a.name + ' أمام توسع ' + empire.name)
        }
      }
    }
  }
  if (d % 5 === 0) recordMap(w)
}
