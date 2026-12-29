import { campaign, city, capture, equip, tactics } from './civic'
import { lead, rankGuard } from './life'
import { sameFlag, claim, standing } from './realms'
import {
  type World,
  type Town,
  type Link,
  type CouncilOrder,
  type Person,
  dist,
  addEvent,
  clamp,
  relation,
  cap,
  rand,
} from './model'
import { nextStep } from './map'

export const established = standing
export const guards = (w: World, id: number) =>
  w.people.filter(
    (p) =>
      p.home === id &&
      p.hp &&
      p.job === 4 &&
      p.wallet?.jail === undefined &&
      !p.levy &&
      p.duty === undefined,
  )
const pair = (w: World, l: Link) => w.towns[l.a].name + ' و' + w.towns[l.b].name
const available = (w: World, v: Town) => guards(w, v.id).filter((p) => p.hp >= 50)
export const enemies = (l: Link) => ['حرب', 'حظر', 'نزاع'].includes(l.status)
export function update(w: World, l: Link, status: string, why: string) {
  if (l.status === 'تحالف' && status !== 'تحالف') {
    for (const other of w.links) {
      const war = other.pact?.war
      if (!war || ![l.a, l.b].includes(war.to)) continue
      const ally = war.to === l.a ? l.b : l.a
      war.support = war.support.filter((id) => {
        const p = w.people[id]
        if (p.home !== ally) return true
        delete p.duty
        p.task = 12
        p.target = w.towns[ally].at
        p.goal = 'عودة من الجبهة'
        p.reason = why
        return false
      })
    }
  }
  l.status = status
  l.since = w.t
  l.why = why
  addEvent(
    w,
    w.towns[l.a].at,
    status + ' بين ' + pair(w, l) + ' • ' + why,
    status === 'حرب' ? 'swords' : 'flag',
  )
}
function sendAid(w: World, l: Link, donor: Town, b: Town) {
  const n = Math.min(
    Math.max(0, donor.grain - donor.pop * 2),
    Math.ceil(b.pop * 0.8),
    cap(b) - b.grain - b.pending,
  )
  if (n < 1 || nextStep(w, donor.at, b.at) < 0) return false
  donor.grain -= n
  b.grain += n
  l.pact!.aid += n
  l.trust = Math.min(100, l.trust + 8)
  l.why = 'معونة من ' + donor.name + ' إلى ' + b.name
  addEvent(w, b.at, l.why + ' • ' + n + ' حبوب', 'grain', -1, b.grain - n, b.grain)
  return true
}
function enlist(w: World, l: Link, v: Town, n: number, attacking: boolean) {
  const party = available(w, v)
    .sort((a, b) => rankGuard(b, l.pact!.war!.to) - rankGuard(a, l.pact!.war!.to) || a.id - b.id)
    .slice(0, n)
  const supply = w.big ? 6 : 3
  const ids: number[] = []
  for (const p of party) {
    if (v.grain < supply) break
    v.grain -= supply
    w.ledger[0] -= supply
    p.rations += supply
    if (w.lives && attacking && !ids.length) lead(w, p, l.pact!.war!.to)
    p.duty = w.links.indexOf(l)
    p.wait = 0
    p.task = 11
    p.target = w.towns[l.pact!.war!.to].at
    p.goal = attacking ? 'التقدم نحو ' + w.towns[l.pact!.war!.to].name : 'نجدة الحليف'
    p.reason = l.why
    p.scores = [
      [p.goal, 100],
      ['دورية', 25],
    ]
    if (w.civic) equip(w, v, p, ids.length)
    ids.push(p.id)
  }
  return ids
}
function declare(w: World, l: Link, a: Town, b: Town, why: string) {
  const pact = l.pact!
  if (
    (pact.safe ?? 0) > w.t ||
    l.pact?.royal ||
    w.towns[a.ruler ?? a.id].crisis ||
    w.towns[b.ruler ?? b.id].crisis ||
    sameFlag(a, b) ||
    a.revolt ||
    b.revolt
  )
    return false
  const n = available(w, a).length
  if (!n || a.grain < (w.big ? 6 : 3) || nextStep(w, a.at, b.at) < 0) return false
  pact.war = {
    from: a.id,
    to: b.id,
    units: [],
    support: [],
    round: 0,
    started: w.t,
    last: w.t,
    losses: [0, 0],
    blocked: 0,
  }
  pact.battles++
  l.trust = 0
  update(w, l, 'حرب', why)
  const war = pact.war
  war.units = enlist(w, l, a, Math.max(1, Math.ceil(n * 0.8)), true)
  for (const ally of w.towns) {
    if (ally === a || ally === b || ally.revolt || !established(ally)) continue
    const treaty = relation(w, ally.id, b.id)
    const allyPact = relation(w, ally.id, a.id)
    if (
      allyPact.pact?.attack &&
      allyPact.status === 'تحالف' &&
      !sameFlag(ally, b) &&
      treaty.status !== 'تحالف' &&
      nextStep(w, ally.at, b.at) >= 0
    ) {
      war.units.push(...enlist(w, l, ally, Math.ceil(available(w, ally).length / 2), false))
      continue
    }
    if (
      (!sameFlag(ally, b) && treaty.status !== 'تحالف') ||
      sameFlag(ally, a) ||
      (!sameFlag(ally, b) && relation(w, ally.id, a.id).status === 'تحالف') ||
      nextStep(w, ally.at, b.at) < 0
    )
      continue
    const support = enlist(w, l, ally, Math.ceil(available(w, ally).length * 0.6), false)
    if (support.length) {
      war.support.push(...support)
      addEvent(
        w,
        ally.at,
        'أرسلت ' + ally.name + ' نجدة إلى ' + b.name + ' • القوة ' + support.length,
        'shield',
      )
    }
  }
  return true
}
function cease(w: World, l: Link, reason: string) {
  const pact = l.pact!,
    war = pact.war
  if (war)
    for (const id of [...war.units, ...war.support]) {
      const p = w.people[id]
      delete p.duty
      p.task = 0
      p.wait = 0
      if (p.hp) {
        p.task = 12
        p.target = w.towns[p.home].at
        p.goal = 'عودة من الجبهة'
        p.reason = reason
      }
    }
  pact.fallen = (pact.fallen || 0) + (war ? war.losses[0] + war.losses[1] : 0)
  delete pact.war
  pact.verdict = reason
  pact.until = w.t + 24 * 12
  pact.pressure = 10
  l.trust = 36
  update(w, l, 'هدنة', reason)
}
// An annexation ends campaigns involving the captured territory and recalls its deployed guards.
function annex(w: World, a: Town, b: Town) {
  const captured = claim(w, a, b)
  realign(w, captured, a)
}
export function realign(w: World, captured: Town[], a: Town) {
  const ids = new Set(captured.map((t) => t.id))
  for (const link of w.links) {
    const war = link.pact!.war
    if (
      war &&
      (ids.has(link.a) || ids.has(link.b) || war.support.some((i) => ids.has(w.people[i].home)))
    )
      cease(w, link, 'انسحاب بعد انتقال الحكم')
    if (!ids.has(link.a) && !ids.has(link.b)) continue
    const internal = sameFlag(w.towns[link.a], w.towns[link.b])
    link.status = internal ? 'راية واحدة' : 'هدنة'
    link.why = internal
      ? 'دفاع مشترك تحت حكم ' + w.towns[a.ruler ?? a.id].name
      : 'انتقال الحكم ووقف القتال'
    link.since = w.t
    link.trust = internal ? 100 : 35
    link.pact!.pressure = 0
    link.pact!.until = internal ? 0 : w.t + 24 * 12
  }
}
export function militaryMove(w: World, p: Person) {
  const war = w.links[p.duty!].pact!.war!
  const destination = w.towns[war.front?.regroup && p.home === war.from ? war.from : war.to].at
  if (dist(w, p.at, destination) <= 1) {
    p.goal = p.home === war.from ? 'حصار' : 'دفاع عن الحليف'
    return
  }
  const n = nextStep(w, p.at, destination)
  if (n >= 0) {
    p.at = n
    if (p.wallet?.unit === 2 && dist(w, n, destination) > 1) {
      const fast = nextStep(w, n, destination)
      if (fast >= 0) p.at = fast
    }
    w.paths++
  } else p.reason = 'انقطع طريق الإمداد'
}
export function battles(w: World) {
  for (const l of w.links) {
    const pact = l.pact!,
      war = pact.war
    if (!war) continue
    const a = w.towns[war.from],
      b = w.towns[war.to]
    const attacking = war.units
      .map((i) => w.people[i])
      .filter((p) => p.hp && p.wallet?.jail === undefined)
    if (!attacking.length || !a.pop || !b.pop) {
      cease(w, l, 'توقّف القتال لنفاد القوة')
      continue
    }
    if (nextStep(w, a.at, b.at) < 0) war.blocked++
    else war.blocked = 0
    if (war.blocked >= 18 || w.t - war.started >= (w.big ? 240 : 120)) {
      cease(w, l, war.blocked ? 'انسحاب بسبب انقطاع الطريق' : 'نفاد مؤونة الحملة')
      continue
    }
    if (w.civic && !campaign(w, war, a, b, attacking)) {
      cease(w, l, 'تمرّد الجيش')
      continue
    }
    if (war.front?.regroup) continue
    const local = attacking.filter((p) => dist(w, p.at, b.at) <= 2)
    if (!local.length || w.t - war.last < 8) continue
    const defenders = [...guards(w, b.id), ...war.support.map((i) => w.people[i])].filter(
      (p) => p.hp && p.wallet?.jail === undefined && dist(w, p.at, b.at) <= 5,
    )
    const power = (fighters: Person[]) =>
      fighters.reduce(
        (s, p) =>
          s +
          ((6 +
            p.skill +
            (p.life
              ? (p.life.traits.bravery - 50) / 50 +
                (p.life.grudge === (p.home === a.id ? b.id : a.id) ? 2 : 0)
              : 0)) *
            p.hp) /
            100,
        0,
      )
    const result = w.civic
      ? tactics(w, war, local, defenders)
      : { strike: 0, defend: 0, surrender: false }
    const attack = result.strike + power(local) * (0.9 + rand(w) * 0.3)
    const defense = result.defend + power(defenders) + b.colony!.fort * 2
    const win = result.surrender || attack + (a.nation?.era ?? 0) > defense + (b.nation?.era ?? 0)
    const targets = result.surrender ? [] : win ? defenders : local
    war.last = w.t
    war.round++
    for (let i = 0; i < Math.ceil(targets.length / 3); i++) {
      const p = targets[(i + war.round) % targets.length]
      p.hp = Math.max(p.eternal ? 1 : 0, p.hp - 35)
      if (!p.hp) {
        w.towns[p.home].pop--
        if (p.life) p.life.killer = win ? a.id : b.id
        if (w.intrigue) p.death = { tick: w.t, cause: 'في معركة ' + b.name }
        war.losses[win ? 1 : 0]++
        addEvent(w, p.at, 'سقط ' + p.name + ' في معركة ' + b.name, 'swords', p.id)
      }
    }
    if (win && b.colony!.fort) {
      b.colony!.fort = Math.max(
        0,
        b.colony!.fort - (local.some((p) => [4, 6].includes(p.wallet?.unit ?? -1)) ? 2 : 1),
      )
      w.version++
    }
    addEvent(
      w,
      b.at,
      'جولة ' + war.round + ' عند ' + b.name + ' • تفوّق ' + (win ? a.name : b.name),
      'swords',
    )
    if (war.front)
      war.front.morale = clamp(
        war.front.morale + (win ? 3 : -18) - (war.front.plan === 3 ? 4 : 0),
        0,
        100,
      )
    if (result.surrender || war.round >= 4 || !defenders.length || local.every((p) => !p.hp)) {
      if (war.front && !result.surrender) capture(w, war, targets, win ? a : b)
      if (win && local.some((p) => p.hp)) {
        const loot = result.surrender
          ? 0
          : Math.min(
              Math.floor(b.grain / 5),
              Math.max(0, cap(a) - a.grain - a.pending),
              local.length * 10,
            )
        const gold = result.surrender ? 0 : Math.min(Math.floor(b.money / 10), local.length * 35)
        b.grain -= loot
        a.grain += loot
        b.money -= gold
        a.money += gold
        if (!result.surrender) b.damage = Math.min(8, b.damage + 3)
        if (!result.surrender && b.houses.length > 1) {
          b.sites.unshift(b.houses.pop()!)
          w.serial++
        }
        cease(w, l, 'انتصار ' + a.name + ' • غنائم ' + loot + ' حبوب و' + gold + ' ذهب')
        if (w.realms) annex(w, a, b)
        if (w.civic) {
          city(b).governor = local.find((p) => p.hp)?.id
          city(b).resistance = result.surrender ? 0 : 12
        }
      } else cease(w, l, 'صدّت ' + b.name + ' الهجوم')
    }
  }
}
export function council(w: World, order: CouncilOrder) {
  const l = w.links[order.at]
  if (!w.frontier || !l?.pact || ![l.a, l.b].includes(order.from))
    throw Error('اختر طرفين من عصر التأسيس')
  const a = w.towns[order.from],
    b = w.towns[l.a === a.id ? l.b : l.a]
  if (!established(a) || !established(b)) throw Error('يجب أن تتأسس القريتان أولًا')
  if (l.pact.royal && order.decision !== 'aid') throw Error('الزواج الملكي يضمن الدفاع المشترك')
  if (order.decision === 'raid' && (w.towns[a.ruler ?? a.id].crisis || w.towns[b.ruler ?? b.id].crisis))
    throw Error('صراع العرش يوقف الحملات الجديدة')
  if ((a.revolt || b.revolt) && order.decision !== 'peace')
    throw Error('القرية في تمرّد حتى حسم الاستقلال')
  if (sameFlag(a, b) && order.decision !== 'aid') throw Error('القريتان تحت راية واحدة')
  switch (order.decision) {
    case 'alliance':
      if ((l.pact.scandalUntil ?? 0) > w.t) throw Error('المؤامرة المكشوفة تمنع التحالف مؤقتًا')
      if (l.status === 'حرب' || l.status === 'تحالف' || l.pact.until > w.t)
        throw Error('لا يمكن عقد الميثاق الآن')
      if (l.trust < 40) throw Error('ارفع الثقة إلى 40 بإرسال معونة')
      l.trust = Math.max(70, l.trust)
      l.pact.pressure = 0
      update(w, l, 'تحالف', 'ميثاق دفاع مشترك')
      break
    case 'leave':
      if (l.status !== 'تحالف') throw Error('لا يوجد ميثاق')
      l.trust = 30
      l.pact.pressure = 45
      update(w, l, 'حياد', 'فسخ الميثاق')
      break
    case 'raid':
      if (l.status === 'حرب' || l.status === 'تحالف' || l.pact.until > w.t)
        throw Error('يوجد تحالف أو حرب أو هدنة سارية')
      if (!declare(w, l, a, b, 'قرار المجلس • هجوم ' + a.name + ' على ' + b.name))
        throw Error('يلزم طريق مفتوح وحرس ومؤونة')
      break
    case 'peace':
      if (!l.pact.war) throw Error('لا توجد حرب')
      cease(w, l, 'وساطة المجلس')
      break
    case 'aid':
      if (l.pact.war || !sendAid(w, l, a, b)) throw Error('يلزم سلام وطريق وفائض يزيد على مؤونة يومين')
      break
  }
}
export function diplomacy(w: World) {
  for (const l of w.links) {
    const a = w.towns[l.a],
      b = w.towns[l.b],
      p = l.pact!
    if (!a.pop || !b.pop) {
      if (!p.war && l.status !== 'انقطاع') update(w, l, 'انقطاع', 'خلوّ إحدى القريتين من السكان')
      continue
    }
    if (!established(a) || !established(b) || p.war || p.until > w.t) continue
    if (a.revolt || b.revolt || w.towns[a.ruler ?? a.id].crisis || w.towns[b.ruler ?? b.id].crisis)
      continue
    if ((p.scandalUntil ?? 0) > w.t && !sameFlag(a, b) && !p.royal) continue
    if (sameFlag(a, b) || p.royal) {
      if (a.grain < a.pop * 2 && b.grain > b.pop * 3) sendAid(w, l, b, a)
      else if (b.grain < b.pop * 2 && a.grain > a.pop * 3) sendAid(w, l, a, b)
      continue
    }
    const proximity = dist(w, a.at, b.at) / (w.big ? 3 : 1)
    const competitor = proximity < 27 && p.rivalry >= 13
    const shortage = a.short > 0 || b.short > 0
    const tension =
      (w.saga ? (a.nation?.strategy === 0 ? 3 : -2) : 0) +
      (competitor ? 8 : 0) +
      (shortage ? 7 : 0) +
      (p.rivalry > 23 ? 3 : 0)
    if (l.status === 'هدنة') {
      update(w, l, 'حياد', 'انقضت الهدنة')
      continue
    }
    if (l.status === 'تحالف') {
      if (a.grain < a.pop * 2 && b.grain > b.pop * 3) sendAid(w, l, b, a)
      else if (b.grain < b.pop * 2 && a.grain > a.pop * 3) sendAid(w, l, a, b)
      const split = w.towns.some(
        (v) =>
          v !== a &&
          v !== b &&
          ((relation(w, v.id, a.id).status === 'حرب' && relation(w, v.id, b.id).status === 'تحالف') ||
            (relation(w, v.id, b.id).status === 'حرب' && relation(w, v.id, a.id).status === 'تحالف')),
      )
      if (split) l.trust -= 7
      else l.trust = Math.min(100, l.trust + 1)
      if (l.trust < 42) update(w, l, 'حياد', 'تعارض التزامات الحلفاء')
      continue
    }
    p.pressure = clamp(p.pressure + tension - (competitor ? 0 : 3), 0, 100)
    l.trust = clamp(l.trust + (competitor ? -3 : 2) - (shortage ? 2 : 0), 0, 100)
    if (w.t - l.since < 72) continue
    if (p.pressure >= 72 && l.trust < 36) {
      const from = a.grain / a.pop < b.grain / b.pop ? a : b
      declare(
        w,
        l,
        from,
        from === a ? b : a,
        shortage ? 'صراع على الغذاء' : 'تنافس على الأراضي المتجاورة',
      )
    } else if (l.status !== 'حظر' && p.pressure >= 45 && l.trust < 36)
      update(w, l, 'حظر', 'خلاف على موارد الحدود')
    else if (l.trust >= 66 && p.pressure < 22 && nextStep(w, a.at, b.at) >= 0)
      update(w, l, 'تحالف', 'تعاون مستمر ودفاع مشترك')
    else if (
      l.status !== 'تبادل تجاري' &&
      l.trust >= 41 &&
      p.pressure < 40 &&
      nextStep(w, a.at, b.at) >= 0
    )
      update(w, l, 'تبادل تجاري', 'أمان طريق القوافل')
  }
}
