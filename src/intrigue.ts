import {
  type World,
  type Person,
  type Scheme,
  type Contest,
  type PalaceOrder,
  type Patron,
  type Town,
  clamp,
  hash,
  milestone,
  relation,
  royal,
} from './model'
import { guards, update } from './diplomacy'
import { members, lord } from './realms'
import { nextStep } from './map'

const DAY = 24
export const expenses = { assassinate: 90, incite: 55, sponsor: 80, protect: 40 }
export const hostile = (w: World, a: number, b: number) =>
  (relation(w, a, b).pact?.scandalUntil ?? 0) > w.t ||
  !!w.schemes?.some((p) => (p.from === a && p.to === b) || (p.from === b && p.to === a))
const sameCourt = (w: World, id: number, king: number) =>
  w.towns[id]?.throne?.king === king && w.people[king]?.hp
function eligible(w: World, seat: Town, p: Person) {
  const king = seat.throne?.king
  return (
    king !== undefined &&
    p.hp &&
    p.home === seat.id &&
    (p.id === king || seat.crisis?.princes.includes(p.id) || (p.male && p.father === king))
  )
}
export type Option = PalaceOrder & { cost: number; chance: number }
function withCost(a: PalaceOrder, chance = 100): Option {
  return { ...a, cost: expenses[a.decision], chance }
}
export function options(w: World, at: number) {
  const v = w.towns[at],
    out: Option[] = []
  if (!w.intrigue || !v?.throne) return out
  const king = w.people[v.throne.king]
  for (const s of w.schemes ?? [])
    if (s.to === at)
      out.push(withCost({ tool: 'palace', at, decision: 'protect', to: s.from, target: s.target }))
  if (v.crisis || king.age < 16 || !king.hp) return out
  const busy = (v.nextScheme ?? 0) > w.t || w.schemes?.some((s) => s.from === at)
  for (const b of w.towns) {
    if (b === v || !b.throne || nextStep(w, v.at, b.at) < 0) continue
    const to = b.id,
      other = w.people[b.throne.king],
      c = b.crisis
    const pact = relation(w, at, to).pact!
    const backing = c?.patrons?.some((a) => a.from === at)
    if (c && !backing && !w.schemes?.some((s) => s.from === at && s.to === to) && !pact.war) {
      for (const target of [c.heir, c.rival])
        out.push(withCost({ tool: 'palace', at, to, decision: 'sponsor', target }))
    }
    if (
      busy ||
      backing ||
      pact.royal ||
      king.houseId === other.houseId ||
      w.schemes?.some((s) => s.to === to)
    )
      continue
    const security = guards(w, to).length * 3 + (b.colony?.fort ?? 0) * 4
    const chance = clamp(58 + king.skill * 3 - security + (c ? 10 : 0), 25, 85)
    for (const p of w.people)
      if (eligible(w, b, p))
        out.push(
          withCost(
            { tool: 'palace', at, to, decision: 'assassinate', target: p.id },
            p === other ? chance : Math.min(90, chance + 8),
          ),
        )
    if (members(w, b).length > 1)
      out.push(
        withCost(
          { tool: 'palace', at, to, decision: 'incite', target: other.id },
          Math.min(95, chance + 18),
        ),
      )
  }
  return out
}

function expose(w: World, s: Scheme) {
  const a = w.towns[s.from],
    b = w.towns[s.to]
  if (!a.throne || !b.throne) return
  for (const left of members(w, a))
    for (const right of members(w, b)) {
      const l = relation(w, left.id, right.id)
      if (l.pact?.royal) continue
      l.trust = 5
      l.pact!.pressure = Math.max(65, l.pact!.pressure)
      l.pact!.scandalUntil = w.t + DAY * 15
      if (!l.pact!.war) update(w, l, 'نزاع', 'انكشاف مؤامرة ' + a.name)
    }
  milestone(
    w,
    b.at,
    'انكشفت مؤامرة ' + w.people[s.king].name + ' ضد ' + b.name + ' • انهارت الثقة',
    'mask',
  )
}
function pay(w: World, v: Town, sum: number) {
  v.money -= sum
  w.ledger[2] -= sum
}
export function palaceOrder(w: World, a: PalaceOrder) {
  const choice = options(w, a.at).find(
    (o) => o.to === a.to && o.target === a.target && o.decision === a.decision,
  )
  if (!choice) throw Error('لم تعد شروط قرار البلاط متوفرة')
  const v = w.towns[a.at],
    b = w.towns[a.to],
    king = w.people[v.throne!.king],
    target = w.people[a.target]
  if (v.money < choice.cost) throw Error('ذهب الخزينة غير كافٍ')
  if (a.decision === 'protect') {
    const s = w.schemes!.find((s) => s.to === v.id && s.from === b.id && s.target === a.target)!
    pay(w, v, choice.cost)
    w.schemes = w.schemes!.filter((k) => k !== s)
    milestone(w, v.at, 'أحبط حرس ' + v.name + ' مؤامرة ضد ' + target.name, 'shield')
    expose(w, s)
  } else if (a.decision === 'sponsor') {
    const c = b.crisis!,
      side = c.heir === target.id ? 0 : 1
    const seat = side ? w.towns[c.rebels[0]] : b
    const patron: Patron = { from: v.id, king: king.id, prince: target.id, side }
    ;(c.patrons ??= []).push(patron)
    v.money -= choice.cost
    seat.money += choice.cost
    if (c.phase === 'battle') deploy(w, b, c, patron)
    else c.tension = clamp(c.tension + (side ? 15 : -8), 0, 100)
    milestone(
      w,
      seat.at,
      'دعم خارجي • ' +
        king.name +
        ' من ' +
        v.name +
        ' يساند ' +
        target.name +
        ' بـ' +
        choice.cost +
        ' ذهبًا',
      'banner',
    )
  } else {
    pay(w, v, choice.cost)
    const s: Scheme = {
      from: v.id,
      to: b.id,
      king: king.id,
      target: target.id,
      kind: a.decision,
      since: w.t,
      due: w.t + DAY * 3,
      chance: choice.chance,
    }
    ;(w.schemes ??= []).push(s)
    v.nextScheme = w.t + DAY * 24
    milestone(
      w,
      b.at,
      'مؤامرة ' +
        king.name +
        ' • ' +
        (s.kind === 'assassinate' ? 'اغتيال ' + target.name : 'تحريض أقاليم ' + b.name) +
        ' خلال ثلاثة أيام',
      'mask',
    )
  }
}
export function deploy(w: World, v: Town, c: Contest, a: Patron) {
  const donor = w.towns[a.from]
  if (a.units || !sameCourt(w, a.from, a.king) || donor.crisis || nextStep(w, donor.at, c.front) < 0)
    return
  a.units = []
  for (const p of guards(w, a.from)) {
    if (donor.grain < donor.pop + 4 || a.units.length >= 2) break
    if (p.age < 18 || p.hp < 50 || royal(w, p) || p.cargo) continue
    donor.grain -= 4
    w.ledger[0] -= 4
    p.rations += 4
    p.levy = { seat: v.id, side: a.side }
    p.task = 11
    p.wait = 0
    p.target = c.front
    p.goal = 'نجدة ' + w.people[a.prince].name
    p.reason = 'قرار من بلاط ' + donor.name
    p.scores = [[p.goal, 100]]
    a.units.push(p.id)
  }
}
export function settlePatrons(w: World, v: Town, c: Contest) {
  for (const a of c.patrons ?? []) {
    if (!sameCourt(w, a.from, a.king)) continue
    const winner = w.towns.find((t) => t.throne?.king === a.prince)
    const b = winner ?? v
    if (b.id === a.from || lord(b) === a.from) continue
    const l = relation(w, a.from, b.id)
    const donor = w.towns[a.from]
    if (!l.pact?.war && !l.pact?.royal) {
      if (winner) {
        l.trust = Math.max(88, l.trust)
        l.pact!.pressure = 0
        l.pact!.until = 0
        delete l.pact!.scandalUntil
        update(w, l, 'تحالف', 'ردّ جميل دعم العرش')
      } else {
        l.trust = Math.max(0, l.trust - 50)
        update(w, l, 'نزاع', 'دعم المطالب الخاسر بالعرش')
      }
    }
    milestone(
      w,
      b.at,
      (winner ? 'نجح رهان ' : 'خسر بلاط ') +
        donor.name +
        (winner ? ' • توّج حليفه ' : ' رهانه على ') +
        w.people[a.prince].name,
      'banner',
    )
  }
}
function current(w: World, s: Scheme) {
  const b = w.towns[s.to],
    p = w.people[s.target]
  return (
    sameCourt(w, s.from, s.king) &&
    eligible(w, b, p) &&
    (s.kind !== 'incite' || b.throne?.king === p.id) &&
    !relation(w, s.from, s.to).pact?.royal
  )
}
function cancel(w: World, s: Scheme) {
  milestone(
    w,
    w.towns[s.to].at,
    'أُلغيت مؤامرة ' + w.people[s.king].name + ' لتغيّر الحكم أو الهدف',
    'mask',
  )
}
export function resolveSchemes(w: World, die: (p: Person, cause: string) => void) {
  if (!w.schemes?.length) return
  w.schemes = w.schemes.filter((s) => {
    if (!current(w, s)) {
      cancel(w, s)
      return false
    }
    if (w.t < s.due) return true
    const b = w.towns[s.to],
      p = w.people[s.target]
    const key = [w.seed, s.since, s.king, s.target, s.kind].join('/')
    const success = hash(key + '/result') % 100 < s.chance
    if (success && s.kind === 'assassinate' && p.eternal) {
      milestone(w, b.at, 'نجا ' + p.name + ' بفضل الخلود', 'shield')
      return false
    }
    if (success && s.kind === 'assassinate') {
      die(p, 'اغتيالًا')
      milestone(w, b.at, 'اغتيال ' + p.name + ' في ' + b.name, 'skull')
    } else if (success) {
      for (const t of members(w, b))
        if (t !== b) {
          t.unrest = clamp((t.unrest ?? 0) + 30, 0, 100)
          t.grievance = 'تحريض من بلاط أجنبي'
        }
      if (b.crisis?.phase === 'council') b.crisis.tension = clamp(b.crisis.tension + 25, 0, 100)
      milestone(w, b.at, 'نجح التحريض في ' + b.name + ' • زاد سخط الأقاليم 30 نقطة', 'mask')
    } else milestone(w, b.at, 'فشلت مؤامرة ضد ' + p.name, 'shield')
    if (!success || hash(key + '/witness') % 100 < 35) expose(w, s)
    return false
  })
}

// Each public reign survives conquest, death and the rolling chronicle.
export function politicalStep(w: World, tick: boolean) {
  const records = (w.reigns ??= [])
  for (const r of records) if (r.until === undefined && !sameCourt(w, r.seat, r.king)) r.until = w.t
  for (const t of w.towns) {
    const throne = t.throne
    if (throne && !records.some((r) => r.seat === t.id && r.until === undefined))
      records.push({ seat: t.id, king: throne.king, since: throne.since })
  }
  if (w.schemes?.length)
    w.schemes = w.schemes.filter((s) => {
      if (current(w, s)) return true
      cancel(w, s)
      return false
    })
  if (!tick || w.t % DAY) return
  for (const v of w.towns) {
    if (!v.throne || v.crisis || w.people[v.throne.king].age < 16) continue
    const choices = options(w, v.id).filter((o) => v.money >= o.cost)
    const threat = choices.find((o) => o.decision === 'protect')
    if (threat) {
      const s = w.schemes!.find((s) => s.to === v.id)!
      if (
        (s.warned && w.t >= s.since + DAY) ||
        (w.t === s.due - DAY && hash(w.seed + '/guard/' + s.since + '/' + s.target) % 100 < 24)
      )
        palaceOrder(w, threat)
    }
    const aid = choices.find((o) => {
      if (o.decision !== 'sponsor') return false
      const c = w.towns[o.to].crisis!
      if (c.phase !== 'battle' || c.until - w.t > DAY * (w.big ? 7 : 4)) return false
      const pact = relation(w, v.id, o.to)
      const loyal = pact.status === 'تحالف' || pact.trust >= 58
      return o.target === (loyal ? c.heir : c.rival)
    })
    if (aid) {
      palaceOrder(w, aid)
      continue
    }
    if (w.t % (DAY * 3) !== 0) continue
    const foes = choices
      .filter((o) => o.decision === 'incite' || o.decision === 'assassinate')
      .filter((o) => {
        const link = relation(w, v.id, o.to)
        return link.status !== 'تحالف' && (link.trust < 45 || link.pact?.war)
      })
    if (foes.length) {
      const i = hash(w.seed + '/scheme/' + v.id + '/' + w.t) % foes.length
      palaceOrder(w, foes[i])
    }
  }
}

// Only requested when a paused player opens the archive or a council.
export function registry(w: World) {
  const people = w.people.map(
    ({ name, id, home, hp, father, mother, houseId, spouse, unions, male, death, age, born }) => ({
      name,
      id,
      home,
      hp,
      father,
      mother,
      houseId,
      spouse,
      unions,
      male,
      death,
      age,
      born,
    }),
  )
  return { people, reigns: w.reigns ?? [], choices: w.towns.flatMap((v) => options(w, v.id)) }
}
