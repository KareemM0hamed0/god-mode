import {
  type World,
  type Person,
  type Town,
  type Campaign,
  bridgeSpan,
  day,
  around,
  dist,
  hash,
  clamp,
  relation,
  addEvent,
} from './model'
import { nextStep } from './map'
import { note } from './life'
export const goods = [
  'الحديد',
  'الذهب الخام',
  'الفحم',
  'الخيول',
  'النفط',
  'اليورانيوم',
  'الحجر',
  'الخشب',
  'القمح',
]
export const uses = [
  'تسليح وبناء',
  'سك النقود',
  'وقود المصانع',
  'فرسان وقوافل',
  'محركات الأسطول',
  'طاقة الصناعة',
  'أساسات وأسوار',
  'مبانٍ وسفن',
  'غذاء وتموين',
]
export const buildings = [
  'السوق',
  'المنجم',
  'المخزن',
  'المدرسة',
  'المستشفى',
  'برج المراقبة',
  'الطريق',
  'المصرف',
  'القلعة',
  'المصنع',
  'الميناء',
  'حوض السفن',
  'المكتبة',
  'المحكمة',
  'السجن',
  'قناة الري',
  'الجامعة',
  'القصر',
  'المتحف',
  'الجسر',
  'عجيبة المدينة',
]
export const levels = ['مخيم', 'قرية', 'بلدة', 'مدينة', 'عاصمة', 'مدينة عظمى']
export const units = ['مشاة', 'رماة', 'فرسان', 'حرس ملكي', 'مهندسون', 'مرتزقة', 'وحدة حصار', 'أسطول']
export const plans = ['التفاف', 'كمين', 'حصار', 'اقتحام']
export type Order = {
  tool: 'policy'
  at: number
  decision: 'ban' | 'tax' | 'tariff' | 'build' | 'plan' | 'release' | 'deal' | 'credit'
  value: number
}
export type Wallet = {
  earned: number
  spent: number
  tax: number
  owe: number
  due: number
  bank: number
  defaults: number
  unit?: number
  jail?: number
  until?: number
  lot?: {
    from: number
    to: number
    good: number
    n: number
    cost: number
    sent: number
    illicit: boolean
  }
}
export type Front = {
  roster: { id: number; unit: number; name: string }[]
  leader: number
  morale: number
  plan: number
  line: boolean
  regroup: number
  captured: number
  ships: number
  offer: boolean
}
export type City = {
  bans: number[]
  stock: number[]
  prices: number[]
  mint: number
  rate: number
  inflation: number
  tax: number
  tariff: number
  bank: number
  bad: number
  poor: number
  rich: number
  income: number
  customs: number
  trades: number
  shadow: number
  cartel: number
  arrears: number
  bankrupt: boolean
  plan: number
  level: number
  workers: number
  sites: { at: number; kind: number }[]
  project?: { at: number; kind: number; done: number; need: number }
  priority?: number
  news: string[]
  governor?: number
  resistance: number
  ships: number
  energy: number
  prisoners: number
  loans: number
  average: number
  routes: { at: number; to: number; name: string }[]
  coup?: number
}
export function city(v: Town): City {
  return (v.city ??= {
    bans: [],
    stock: Array(6).fill(0),
    prices: [4, 8, 3, 6, 7, 12, 2, 2, 3],
    mint: 0,
    rate: 100,
    inflation: 0,
    tax: 15,
    tariff: 10,
    bank: 0,
    bad: 0,
    poor: 0,
    rich: 0,
    income: 0,
    customs: 0,
    trades: 0,
    shadow: 0,
    cartel: -1,
    arrears: 0,
    bankrupt: false,
    plan: v.id % 4,
    level: 0,
    workers: 0,
    sites: [],
    news: [],
    resistance: 0,
    ships: 0,
    energy: 0,
    prisoners: 0,
    loans: 0,
    average: 0,
    routes: [],
  })
}
export function wallet(p: Person): Wallet {
  return (p.wallet ??= { earned: 0, spent: 0, tax: 0, owe: 0, due: 0, bank: 0, defaults: 0 })
}
export function has(v: Town, i: number) {
  return !!v.city?.sites.some((s) => s.kind === i)
}
export function qty(v: Town, i: number) {
  return i === 6 ? v.stone : i === 7 ? v.wood : i === 8 ? v.grain : city(v).stock[i]
}
export function currency(w: World, v: Town) {
  const t = w.towns[v.ruler ?? v.id]
  return ['دينار', 'درهم', 'تاج', 'ريال'][t.id % 4] + ' ' + t.name
}
export function fx(w: World, v: Town) {
  return w.towns[v.ruler ?? v.id].city?.rate ?? 100
}
function log(w: World, v: Town, s: string) {
  const a = city(v).news
  a.unshift('يوم ' + day(w.t) + ' • ' + s)
  if (a.length > 12) a.pop()
}
function gold(w: World, v: Town, n: number) {
  v.money += n
  w.ledger[2] += n
}
function pay(w: World, v: Town, p: Person, n: number) {
  const a = city(v),
    f = wallet(p)
  const tax = Math.round((n * a.tax) / 100)
  gold(w, v, tax - n)
  p.life!.assets += n - tax
  f.earned += n
  f.tax += tax
  a.income += tax
}
export function meal(w: World, v: Town, p: Person) {
  if (!w.civic || p.age < 16 || !city(v).level) return
  const n = Math.min(p.life!.assets, Math.ceil((city(v).prices[8] * fx(w, v)) / 300))
  gold(w, v, n)
  wallet(p).spent += n
  p.life!.assets -= n
}
function loan(w: World, p: Person, v: Town) {
  const c = city(v),
    f = wallet(p)
  if (f.jail !== undefined || c.bank < 20 || f.owe || p.age < 18 || !p.hp || f.defaults >= 2)
    throw Error('القرض غير متاح')
  c.bank -= 20
  p.life!.assets += 20
  f.owe = has(v, 7) ? 21 : 23
  f.due = w.t + 240
  f.bank = v.id
  c.loans += f.owe
  note(w, p, 'اقترضت 20 ذهبًا من ' + v.name + ' • المستحق ' + f.owe)
}
export function settle(w: World, p: Person) {
  const f = p.wallet
  if (!f?.owe || (p.hp && f.due > w.t)) return
  const v = w.towns[f.bank],
    b = city(v),
    n = Math.min(f.owe, p.life!.assets)
  b.bank += n
  p.life!.assets -= n
  b.loans -= f.owe
  if (n < f.owe) {
    b.bad += f.owe - n
    f.defaults++
    p.life!.reputation = Math.max(0, p.life!.reputation - 15)
    log(w, v, 'إفلاس ' + p.name + ' • شطب ' + (f.owe - n))
  }
  note(w, p, n < f.owe ? 'تعثّرت في سداد القرض' : 'سددت قرضي')
  f.owe = 0
}
export function policy(w: World, o: Order) {
  const v = w.towns[o.at],
    n = o.value
  if (!w.civic || !v || !Number.isInteger(n) || n < 0) throw Error('قرار غير صالح')
  const c = city(v)
  if (o.decision === 'ban' && w.towns[n] && n !== v.id) {
    if (c.bans.includes(n)) c.bans = c.bans.filter((id) => id !== n)
    else c.bans.push(n)
    log(w, v, (c.bans.includes(n) ? 'فرض حظر تجاري على ' : 'رفع الحظر عن ') + w.towns[n].name)
    return
  } else if (o.decision === 'tax' && [0, 15, 35].includes(n)) c.tax = n
  else if (o.decision === 'tariff' && [0, 10, 40].includes(n)) c.tariff = n
  else if (o.decision === 'plan' && plans[n]) c.plan = n
  else if (o.decision === 'build' && buildings[n] && !has(v, n) && c.project?.kind !== n) c.priority = n
  else if (o.decision === 'credit' && w.people[n]?.home === v.id) return loan(w, w.people[n], v)
  else if (o.decision === 'release')
    for (const p of w.people) {
      if (p.wallet?.jail === v.id) free(w, p)
    }
  else if (o.decision === 'deal') {
    const war = w.links.map((l) => l.pact?.war).find((a) => a?.from === v.id && a.to === n)
    if (!war?.front) throw Error('انتهت الحملة')
    war.front.offer = true
  } else throw Error('قرار غير متاح')
  log(
    w,
    v,
    {
      ban: 'عقوبات',
      tax: 'ضريبة الدخل ' + n + '٪',
      tariff: 'الجمارك ' + n + '٪',
      plan: 'خطة ' + plans[n],
      build: 'أولوية ' + buildings[n],
      release: 'إطلاق الأسرى',
      deal: 'عرض استسلام مقابل الأمان',
      credit: '',
    }[o.decision],
  )
}
function grow(w: World, v: Town, locals: Person[]) {
  const c = city(v),
    d = Math.floor(w.t / 24)
  const builders = locals.filter((p) => p.job === 3 && p.wallet?.jail === undefined && !p.life!.sick)
  c.workers = builders.length
  const skilled = locals.filter(
    (p) => p.age >= 16 && p.job !== 4 && p.duty === undefined && p.wallet?.jail === undefined,
  )
  if (!skilled.length) return
  if (v.wood < 6 && skilled.length >= 3 && d % 2 === 0) {
    const tree = w.trees.find((i) => dist(w, v.at, i) <= 15 && nextStep(w, v.at, i) >= 0)
    if (tree !== undefined) {
      w.trees.splice(w.trees.indexOf(tree), 1)
      v.wood += 4
      w.ledger[1] += 4
      w.version++
    }
  }
  const deposit = hash(w.seed + 'ore' + v.id) % 6
  for (let i = 0; i < 6; i++) {
    const yieldDay = i === deposit || i === 0 || d % (i + 2) === 0
    if (yieldDay) c.stock[i] = Math.min(200, c.stock[i] + (i === deposit ? 3 : 1) + Number(has(v, 1)))
  }
  v.stone += Math.min(3, skilled.length)
  if (c.stock[1] >= 2 && v.money < 60 * v.pop) {
    c.stock[1] -= 2
    c.mint += 20
    gold(w, v, 20)
  }
  if (has(v, 9) && c.stock[2] && c.stock[0]) {
    c.stock[0]--
    c.stock[2]--
    c.energy++
    if (c.stock[5] && d % 4 === 0) {
      c.stock[5]--
      c.energy += 6
    }
    v.gear = Math.min(12, v.gear + 1)
  }
  if (has(v, 11) && v.wood >= 4 && c.stock[4] && c.ships < 4) {
    v.wood -= 4
    w.ledger[1] -= 4
    c.stock[4]--
    c.ships++
  }
  if (has(v, 15)) v.moist = Math.min(100, v.moist + 10)
  if (has(v, 13) || has(v, 17) || has(v, 18) || has(v, 20))
    v.unrest = Math.max(0, (v.unrest ?? 0) - 1 - Number(has(v, 20)))
  if (has(v, 4)) for (const p of locals) if (p.life!.sick) p.hp = Math.min(100, p.hp + 5)
  if (has(v, 3))
    for (const p of locals)
      if (p.age >= 5 && p.age < 16)
        p.life!.study = Math.min(100, p.life!.study + 1 + Number(has(v, 12)) + Number(has(v, 16)))
  if (!c.workers && skilled.length > 4) {
    const trainee = skilled.find((p) => p.job === 1 && !p.cargo)
    if (trainee) {
      trainee.job = 3
      trainee.task = 0
      note(w, trainee, 'تعلمت البناء لحاجة المدينة')
    }
  }
  if (!c.project && c.sites.length < buildings.length && c.workers) {
    const k = c.priority ?? buildings.findIndex((_, i) => !has(v, i))
    const wood = 2 + Math.floor(k / 6),
      stone = 3 + (k % 5)
    const used = new Set(
      w.towns.flatMap((t) => [
        t.at,
        t.gate,
        t.granary,
        t.field,
        t.forest,
        ...t.houses,
        ...t.sites,
        ...(t.city?.sites ?? []).map((s) => s.at),
        t.city?.project?.at,
      ]),
    )
    const river = w.rivers
      .map((x, y) => y * w.w + x)
      .filter((i) => w.terrain[i] === 1 && !used.has(i) && !w.bridges.some((j) => dist(w, i, j) < 4))
      .sort((a, b) => dist(w, a, v.at) - dist(w, b, v.at))[0]
    const at =
      k === 19 && river !== undefined
        ? river
        : around(w, v.at, 10)
            .filter(
              (i) => !w.terrain[i] && !used.has(i) && dist(w, i, v.at) >= 3 && !w.trees.includes(i),
            )
            .sort((a, b) =>
              k === 10 || k === 11 || k === 19
                ? Math.abs((a % w.w) - w.rivers[Math.floor(a / w.w)]) -
                  Math.abs((b % w.w) - w.rivers[Math.floor(b / w.w)])
                : dist(w, v.at, a) - dist(w, v.at, b),
            )[0]
    if (at !== undefined && v.wood >= wood && v.stone >= stone && c.stock[0] >= 1) {
      v.wood -= wood
      w.ledger[1] -= wood
      v.stone -= stone
      c.stock[0]--
      delete c.priority
      c.project = { kind: k, at, done: 0, need: 5 + Math.floor(k / 3) + (k === 20 ? 14 : 0) }
    }
  }
  const site = c.project
  if (site && c.workers) {
    site.done += Math.min(5, c.workers) + Number(c.energy > 0)
    if (c.energy) c.energy--
    if (site.done >= site.need) {
      const i = site.kind
      c.sites.push({ at: site.at, kind: i })
      delete c.project
      if (i === 5 || i === 8) v.colony!.fort += i === 8 ? 2 : 1
      if (i === 19 && w.terrain[site.at] === 1) {
        w.serial++
        w.bridges.push(site.at)
        w.roads.push(...bridgeSpan(w, site.at))
      }
      if (i === 6 || i === 19) {
        for (const cell of around(w, v.at, 4))
          if (!w.terrain[cell] && !w.roads.includes(cell)) w.roads.push(cell)
        if (i === 19) {
          let from = v.at
          for (let j = 0; j < 100 && from !== site.at; j++) {
            const n = nextStep(w, from, site.at)
            if (n < 0) break
            from = n
            if (!w.roads.includes(n)) w.roads.push(n)
          }
        }
        w.serial++
        w.version++
      }
      log(w, v, 'اكتمل ' + buildings[i])
      addEvent(w, site.at, 'اكتمل ' + buildings[i] + ' في ' + v.name, 'house')
    }
  }
}
export function sanctioned(a: Town, b: Town) {
  return a.city?.bans.includes(b.id) || b.city?.bans.includes(a.id)
}
export function blocked(w: World, v: Town) {
  return w.links.some((l) => {
    const a = l.pact?.war
    return (
      a && a.to === v.id && a.units.some((id) => w.people[id].hp && dist(w, w.people[id].at, v.at) <= 3)
    )
  })
}
function dispatch(w: World, v: Town, p: Person) {
  if (
    p.cargo ||
    wallet(p).lot ||
    p.duty !== undefined ||
    p.levy ||
    p.hunger > 24 ||
    p.task === 12 ||
    p.wallet?.jail !== undefined
  )
    return
  const c = city(v)
  for (const b of w.towns) {
    if (
      v.nation?.isolate ||
      b.nation?.isolate ||
      v === b ||
      !b.city?.level ||
      !b.pop ||
      blocked(w, b) ||
      blocked(w, v)
    )
      continue
    const status = relation(w, v.id, b.id).status
    if (status === 'حرب') continue
    const illicit =
      !!sanctioned(v, b) ||
      status === 'حظر' ||
      status === 'نزاع' ||
      (!relation(w, v.id, b.id).pact?.open && b.city.tariff >= 40)
    if (illicit && p.life!.traits.greed <= p.life!.traits.honor) continue
    const good = c.stock.findIndex(
      (n, i) => n >= 6 && n > b.city!.stock[i] + 3 && b.city!.prices[i] > c.prices[i],
    )
    if (good < 0 || nextStep(w, p.at, b.at) < 0) continue
    const n = Math.min(c.stock[good] - 3, has(v, 0) ? 5 : 3),
      cost = Math.max(1, Math.round((n * c.prices[good] * fx(w, b)) / fx(w, v)))
    if (b.money < cost) continue
    if (w.big) {
      const supply = Math.min(10, Math.max(0, v.grain - v.pop))
      if (supply < 3) continue
      w.ledger[0] -= supply
      v.grain -= supply
      p.rations += supply
    }
    c.stock[good] -= n
    wallet(p).lot = { from: v.id, to: b.id, good, n, cost, sent: w.t, illicit }
    p.goal = (illicit ? 'تهريب ' : 'تصدير ') + goods[good]
    p.reason = 'فرق الأسعار مع ' + b.name
    p.task = 0
    return
  }
}
export function freight(w: World, p: Person) {
  const f = p.wallet,
    lot = f?.lot
  if (!lot || !f) return false
  const v = w.towns[lot.from],
    b = w.towns[lot.to],
    c = city(v),
    dest = city(b)
  const n = nextStep(w, p.at, b.at),
    status = relation(w, v.id, b.id).status
  if (
    !p.hp ||
    p.home !== v.id ||
    blocked(w, v) ||
    blocked(w, b) ||
    v.nation?.isolate ||
    b.nation?.isolate ||
    status === 'حرب' ||
    (!lot.illicit && (sanctioned(v, b) || ['حظر', 'نزاع'].includes(status))) ||
    w.t - lot.sent > (w.big ? 360 : 120) ||
    p.hunger > 46 ||
    n < 0 ||
    b.money < lot.cost
  ) {
    c.stock[lot.good] += lot.n
    delete f.lot
    p.task = 0
    return false
  }
  p.at = n
  if (p.at !== b.at) return true
  const fee =
    lot.illicit || relation(w, v.id, b.id).pact?.open || v.ruler === b.ruler
      ? 0
      : Math.floor((lot.cost * dest.tariff) / 100)
  const net = lot.cost - fee
  v.money += net
  b.money -= net
  dest.customs += fee
  dest.stock[lot.good] += lot.n
  const share = Math.min(net, Math.ceil(net * (lot.illicit ? 0.5 : 0.2)))
  pay(w, v, p, share)
  c.trades++
  if (lot.illicit) c.shadow++
  const s =
    p.name +
    ' • من ' +
    v.name +
    ' • ' +
    lot.n +
    ' ' +
    goods[lot.good] +
    ' إلى ' +
    b.name +
    ' • ' +
    net +
    ' ذهب' +
    (lot.illicit ? ' • سوق سوداء' : '')
  log(w, v, s)
  log(w, b, s)
  note(w, p, 'عمولة ' + share + ' • ' + s)
  delete f.lot
  p.task = 12
  p.target = v.at
  return true
}
export function economy(w: World) {
  const d = w.t / 24
  const groups = w.towns.map(() => [] as Person[])
  for (const p of w.people) if (p.hp) groups[p.home].push(p)
  for (const v of w.towns) {
    const c = city(v),
      locals = groups[v.id]
    if (!locals.length || v.colony?.phase !== 9) continue
    if (!c.level) {
      const reserve = Math.min(Math.floor(v.money / 5), 200)
      gold(w, v, -reserve)
      c.bank += reserve
    }
    c.level =
      c.sites.length >= 17 && v.pop >= 40
        ? 5
        : v.throne
          ? 4
          : c.sites.length >= 7
            ? 3
            : c.sites.length >= 2
              ? 2
              : 1
    grow(w, v, locals)
    const prev = c.prices.reduce((a, b) => a + b, 0)
    c.rate = clamp(100 + Math.floor(c.mint / 20) - c.stock[1] + (c.bankrupt ? 45 : 0), 60, 230)
    c.cartel = c.stock.findIndex(
      (x, i) => x >= 10 && x * 2 > w.towns.reduce((a, t) => a + (t.city?.stock[i] ?? 0), 0),
    )
    c.prices = c.prices.map((_, i) =>
      clamp(
        Math.round(
          (i === 8 ? v.price : ([4, 8, 3, 6, 7, 12, 2, 2][i] * (v.pop / 5 + 8)) / (qty(v, i) + 4)) *
            (i === c.cartel ? 1.6 : 1) *
            (1 + c.mint / 5000),
        ),
        1,
        60,
      ),
    )
    c.inflation = Math.round(100 * (c.prices.reduce((a, b) => a + b, 0) / prev - 1))
    if (c.resistance > 0) {
      v.unrest = Math.min(
        100,
        (v.unrest ?? 0) +
          (c.governor === undefined
            ? 5
            : Math.max(1, 5 - Math.floor(w.people[c.governor].life!.traits.charm / 20))),
      )
      c.resistance--
    }
    if (!locals.some((p) => p.job === 0) && locals.length > 12) {
      const trader = locals.find(
        (p) => p.job === 1 && p.age >= 18 && p.life!.traits.charm > 55 && !p.levy,
      )
      if (trader) {
        trader.job = 0
        trader.task = 0
        note(w, trader, 'بدأت التجارة لغياب التجار')
      }
    }
    const payDay = d % 3 === 0
    let missed = false
    for (const p of locals) {
      const f = wallet(p),
        l = p.life!
      settle(w, p)
      if (f.jail !== undefined) {
        if (w.t >= f.until!) free(w, p)
        continue
      }
      if (payDay && p.age >= 16) {
        const wage = 4 + Math.floor(p.skill / 3) + (p.job === 4 ? 2 : 0)
        if (v.money >= wage) pay(w, v, p, wage)
        else missed = true
      }
      if (l.assets < 4 && p.age >= 18 && !f.owe && f.defaults < 2 && c.bank >= 20) loan(w, p, v)
      if (p.job === 0 && d % 2 === 0) dispatch(w, v, p)
    }
    if (payDay) c.arrears = missed ? c.arrears + 1 : 0
    if (c.arrears >= 2 && !c.bankrupt) {
      c.bankrupt = true
      log(w, v, 'إفلاس الخزينة وتأخر الأجور')
      v.unrest = Math.min(100, (v.unrest ?? 0) + 20)
    }
    if (!c.arrears) c.bankrupt = false
    if (c.bankrupt && c.bank > 40) {
      c.bank -= 20
      gold(w, v, 20)
      log(w, v, 'دعم الخزينة من احتياطي البنك • 20 ذهب')
    }
    if (v.ruler === v.id) {
      delete c.governor
      c.resistance = 0
    } else if (c.governor !== undefined && !w.people[c.governor].hp) delete c.governor
    if (c.arrears >= 3 && v.throne && !v.crisis && d - (c.coup ?? -30) > 30) {
      const leader = locals
        .filter(
          (p) =>
            p.job === 4 &&
            p.age >= 18 &&
            p.id !== v.throne!.king &&
            p.wallet?.jail === undefined &&
            p.duty === undefined &&
            !p.levy,
        )
        .sort((a, b) => b.life!.traits.command - a.life!.traits.command)[0]
      if (leader) {
        c.coup = d
        v.throne.king = leader.id
        delete v.throne.heir
        v.throne.since = w.t
        v.throne.line.push(leader.id)
        const s = 'انقلاب عسكري بقيادة ' + leader.name + ' بسبب الأجور'
        log(w, v, s)
        addEvent(w, v.at, s, 'crown', leader.id)
        note(w, leader, s)
      }
    }
    c.poor = locals.filter((p) => p.life!.assets < 20).length
    c.rich = locals.filter((p) => p.life!.assets >= 100).length
    c.average = Math.round(locals.reduce((s, p) => s + p.life!.assets, 0) / locals.length)
    c.routes = locals
      .filter((p) => p.wallet?.lot)
      .map((p) => ({ name: p.name, at: p.at, to: p.wallet!.lot!.to }))
  }
}
export function free(w: World, p: Person) {
  const f = wallet(p)
  if (f.jail === undefined) return
  city(w.towns[f.jail]).prisoners--
  delete f.jail
  delete f.until
  p.task = 12
  p.target = w.towns[p.home].at
  note(w, p, 'خرجت من الأسر')
}
export function equip(w: World, v: Town, p: Person, index: number) {
  const c = city(v),
    f = wallet(p)
  const preference = [v.throne ? 3 : 0, 2, 1, 4, 6, 5, 7, 0][
    (index + ((v.id + Math.floor(w.t / 120)) % 8)) % 8
  ]
  f.unit = 0
  if (preference === 7) {
    if (c.ships) f.unit = 7
  } else if (preference === 5) {
    if (v.money >= 10) {
      pay(w, v, p, 10)
      f.unit = 5
    }
  } else if (preference === 2) {
    if (c.stock[3]) {
      c.stock[3]--
      f.unit = 2
    }
  } else if (c.stock[0]) {
    c.stock[0]--
    f.unit = preference
  }
  p.reason = units[f.unit] + ' • ' + plans[c.plan] + ' • كتيبة ' + (1 + Math.floor(index / 3))
}
export function campaign(w: World, war: Campaign, a: Town, b: Town, party: Person[]) {
  const c = city(a),
    front = (war.front ??= {
      roster: party.map((p) => ({ id: p.id, name: p.name, unit: p.wallet?.unit ?? 0 })),
      leader: party[0].id,
      morale: 85,
      plan: c.plan,
      line: true,
      regroup: 0,
      captured: 0,
      ships: 0,
      offer: false,
    })
  if (!w.people[front.leader].hp) {
    front.leader = party[0].id
    log(w, a, 'تولّى القيادة ' + party[0].name)
  }
  front.plan = c.plan
  if (w.t % 24 === 0) {
    front.line = !blocked(w, a) && !war.blocked && a.grain >= party.length
    if (front.line) {
      for (const p of party)
        if (!p.rations) {
          a.grain--
          w.ledger[0]--
          p.rations++
        }
    }
    front.morale = clamp(
      front.morale -
        ((a.nation?.falseUntil ?? 0) > w.t ? 15 : 0) +
        (front.line ? 3 : -21) -
        c.arrears * 4,
      0,
      100,
    )
    if (front.morale < 42 && !front.regroup) {
      front.regroup = w.t + 12
      log(w, a, 'انسحاب تكتيكي لإعادة التجمع')
    }
    if (front.morale < 18) {
      log(w, a, 'تمرّد الجنود ورفضوا متابعة القتال')
      return false
    }
  }
  if (front.regroup && w.t >= front.regroup) {
    front.regroup = 0
    front.morale += 8
  }
  return true
}
export function tactics(w: World, war: Campaign, party: Person[], defenders: Person[]) {
  const f = war.front!,
    a = w.towns[war.from],
    b = w.towns[war.to],
    c = city(a)
  const bonus = party.reduce(
    (n, p) =>
      n + [1, war.round === 0 ? 5 : 1, 3, 4, 2, 3, b.colony!.fort ? 6 : 1, 2][p.wallet?.unit ?? 0],
    0,
  )
  const terrain = w.height[b.at] - w.height[a.at]
  const navy = c.ships && has(a, 10) && has(b, 10) ? Math.min(c.ships, 3) : 0
  if (navy && !war.round) {
    f.ships = navy
    const rival = city(b)
    if (rival.ships) {
      if (rival.ships >= navy) c.ships--
      else rival.ships--
      log(w, a, 'اشتباك الأسطول عند ميناء ' + b.name)
    }
  }
  const strength = bonus + navy * 2 + w.people[f.leader].life!.traits.command / 25
  const forest = around(w, b.at, 4).some((i) => w.trees.includes(i))
  const effect = [party.length > 1 ? 4 : 0, forest ? 6 : 0, war.round * 2, 4][f.plan]
  const surrender =
    f.offer && (b.grain < b.pop * 2 || party.length > defenders.length * 2 || !b.colony!.fort)
  if (f.offer) {
    log(w, a, surrender ? 'قبول تسليم ' + b.name : 'رفض تسليم ' + b.name)
    f.offer = false
  }
  return {
    strike: ((strength + effect) * f.morale) / 100,
    defend: Math.max(0, terrain / 6) + Number(forest) * 2 + Number(has(b, 5)) * 2,
    surrender,
  }
}
export function capture(w: World, war: Campaign, losers: Person[], jail: Town) {
  const p = losers.find(
    (p) => p.hp && p.wallet?.jail === undefined && p.id !== w.towns[p.home].throne?.king,
  )
  if (!p) return
  const f = wallet(p)
  f.jail = jail.id
  f.until = w.t + 24 * (has(jail, 14) ? 9 : 5)
  p.at = jail.at
  p.goal = 'أسير في ' + jail.name
  city(jail).prisoners++
  war.front!.captured++
  note(w, p, p.goal)
  log(w, jail, 'أسر ' + p.name)
}
