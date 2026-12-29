import { dispute, inheritConflict } from './succession'
import {
  type World,
  type Town,
  type Person,
  type Edict,
  dist,
  hash,
  milestone,
  clamp,
  resetProvince,
} from './model'
import { members, lord, rank, standing, stateName } from './realms'
import { guards, realign } from './diplomacy'
import { nextStep } from './map'

const DAY = 24
export const adultAge = 16
export const generationStep = 4 * DAY
export const lifeLimit = (w: World, p: Person) => 72 + (hash(w.seed + '-life-' + p.id) % 14)
export const rebelAt = 90
export const isProvince = (v: Town) => standing(v) && lord(v) !== v.id
const senior = (a: Person, b: Person) => b.age - a.age || a.born - b.born || a.id - b.id

// Blood relationships use person IDs. Founders sharing a household aren't
// automatically related as father and son.
export function sons(w: World, p: Person) {
  return w.people
    .filter((child) => child.hp && child.male && child.father === p.id && child.home === p.home)
    .sort(senior)
}
export function chooseParent(w: World, v: Town) {
  const king = v.throne && w.people[v.throne.king]
  if (
    king &&
    king.hp &&
    king.age >= 18 &&
    (!sons(w, king).length ||
      (w.feuds && king.male && w.people.filter((p) => p.hp && p.father === king.id).length < 4))
  )
    return king
  const adults = w.people.filter((p) => p.home === v.id && p.hp && p.age >= 18 && p.male)
  return (
    adults[(w.t / 120 - 1) % adults.length] ??
    w.people.find((p) => p.home === v.id && p.age >= 18 && p.hp)
  )
}
function elect(w: World, v: Town) {
  const locals = w.people.filter((p) => p.home === v.id && p.hp).sort(senior)
  const male = locals.filter((p) => p.male)
  return male.find((p) => p.age >= adultAge && sons(w, p).length) ?? male[0] ?? locals[0]
}
function remember(p: Person, text: string) {
  p.memory.unshift(text)
  p.memory.length = Math.min(p.memory.length, 6)
}
export function updateCrowns(w: World) {
  for (const v of w.towns) {
    if (!standing(v) || lord(v) !== v.id || (!v.principality && members(w, v).length < 2)) {
      if (v.throne) delete v.throne
      continue
    }
    const elected = v.nation && [2, 3, 4, 6].includes(v.nation.rule)
    const court = v.throne
    const previous = court && w.people[court.king]
    if (court && previous?.hp && previous.home === v.id) {
      if (w.t % DAY === 0 || (court.heir !== undefined && !w.people[court.heir]?.hp)) {
        const heir = elected ? undefined : sons(w, previous)[0]
        if (heir && court.heir !== heir.id)
          milestone(w, v.at, 'أصبح ' + heir.name + ' وليّ عهد ' + stateName(w, v), 'crown')
        court.heir = heir?.id
      }
      continue
    }
    if (w.intrigue && previous && !previous.hp && v.crisis && inheritConflict(w, v, v.crisis)) continue
    if (w.feuds) delete v.crisis
    const successor = !elected && previous ? sons(w, previous)[0] : undefined
    const delegate = w.people[v.nation?.leader ?? -1]
    const king =
      elected && delegate?.hp && delegate.home === v.id ? delegate : (successor ?? elect(w, v))
    const heir = elected ? undefined : sons(w, king)[0]
    v.throne = {
      king: king.id,
      heir: heir?.id,
      since: w.t,
      line: [...(court?.line ?? []), king.id].slice(-12),
    }
    if (previous) {
      milestone(w, v.at, 'وفاة ' + previous.name + ' حاكم ' + stateName(w, v), 'skull')
      for (const province of members(w, v))
        if (province !== v)
          province.unrest = clamp((province.unrest ?? 0) + (successor ? 8 : 18), 0, 100)
    }
    const text = successor
      ? 'ورث ' + king.name + ' العرش عن أبيه ' + previous!.name
      : (previous ? 'اختار المجلس ' + king.name + ' لغياب ابن حيّ' : 'تُوّج ' + king.name) +
        ' لحكم ' +
        stateName(w, v)
    remember(king, text)
    milestone(w, v.at, text + (king.age < adultAge ? ' • بوصاية المجلس' : ''), 'crown')
    if (w.feuds && previous && successor) dispute(w, v, previous, sons(w, previous))
  }
}

function startRevolt(w: World, leader: Town) {
  const root = w.towns[lord(leader)]
  const allies = members(w, root)
    .filter(
      (t) =>
        t !== leader &&
        t !== root &&
        !t.revolt &&
        (t.unrest ?? 0) >= 60 &&
        (t.calmUntil ?? 0) <= w.t &&
        nextStep(w, leader.at, t.at) >= 0,
    )
    .sort(
      (a, b) => (b.unrest ?? 0) - (a.unrest ?? 0) || dist(w, a.at, leader.at) - dist(w, b.at, leader.at),
    )
  const bloc = [leader, ...allies.slice(0, 1)]
  for (const t of bloc) t.revolt = { leader: leader.id, until: w.t + 3 * DAY }
  milestone(
    w,
    leader.at,
    'تمرّد ' + bloc.map((t) => t.name).join(' و') + ' على حكم ' + root.name + ' • توقّف دفع الذهب',
    'swords',
  )
}

// A three-day standoff. Only free guards and reachable garrisons can act.
// Food, public backing and fortifications determine the outcome without minting units.
export function revoltPower(w: World, leader: Town) {
  const root = w.towns[lord(leader)]
  const bloc = members(w, root).filter((t) => t.revolt?.leader === leader.id)
  const force = (v: Town) =>
    guards(w, v.id).reduce((n, p) => n + (p.hp / 100) * (1 + p.skill * 0.12), 0) *
    (v.grain >= v.pop ? 1 : 0.5)
  const connected = nextStep(w, root.at, leader.at) >= 0
  const rebels = bloc.reduce(
    (n, t) => n + force(t) + (t.pop * (t.unrest ?? 0)) / 1250 + (t.colony?.fort ?? 0) * 0.55,
    0,
  )
  const defense = connected
    ? force(root) * 1.5 +
      (root.colony?.fort ?? 0) +
      members(w, root)
        .filter(
          (t) => t !== root && !t.revolt && (t.unrest ?? 0) < 55 && nextStep(w, t.at, leader.at) >= 0,
        )
        .reduce((s, t) => s + force(t) * 0.5, 0)
    : 0
  return { bloc, rebels, defense, connected }
}
function resolveRevolt(w: World, leader: Town) {
  const root = w.towns[lord(leader)]
  const { bloc, rebels, defense } = revoltPower(w, leader)
  if (rebels <= defense) {
    for (const t of bloc) {
      delete t.revolt
      t.unrest = 22
      t.calmUntil = w.t + 20 * DAY
      t.grievance = 'أخمد الحرس التمرّد'
    }
    milestone(
      w,
      leader.at,
      'أخمد حرس ' + root.name + ' تمرّد ' + leader.name + ' • بقي الإقليم تابعًا',
      'shield',
    )
    return
  }
  const before = members(w, root).length
  for (const t of bloc) {
    resetProvince(t)
    t.ruler = leader.id
    t.tribute = 0
    t.annexed = t.liberation = w.t
    t.claim = 'استقلال عن ' + root.name + ' بعد التمرّد'
    if (t !== leader) {
      t.unrest = 0
      t.tax = 0
      t.calmUntil = w.t + 30 * DAY
    }
  }
  realign(w, bloc, leader)
  w.version++
  milestone(w, leader.at, 'استقلال ' + bloc.map((t) => t.name).join(' و') + ' عن ' + root.name, 'flag')
  if (bloc.length > 1)
    milestone(w, leader.at, 'قيام ' + stateName(w, leader) + ' بعد ثورة الاستقلال', 'crown')
  const after = members(w, root).length
  if (rank(before) !== rank(after))
    milestone(w, root.at, 'انحسر حكم ' + root.name + ' إلى ' + rank(after), 'flag')
}
export function politics(w: World) {
  for (const t of w.towns) {
    if (!t.revolt) continue
    const head = w.towns[t.revolt.leader]
    if (!isProvince(t) || !isProvince(head) || !head.revolt || lord(t) !== lord(head)) {
      delete t.revolt
      t.unrest = 30
    }
  }
  if (w.t % DAY === 0)
    for (const t of w.towns) {
      if (!isProvince(t) || t.revolt) continue
      const root = w.towns[lord(t)]
      if (!root.throne || root.crisis) continue
      if ((t.calmUntil ?? 0) > w.t) {
        t.grievance = 'فترة هدوء'
        continue
      }
      const hunger = t.grain < t.pop * 2,
        dues = t.lastDues === w.t
      const distant = dist(w, root.at, t.at) > (w.big ? 85 : 30)
      const strong = guards(w, root.id).length > 2 * Math.max(1, guards(w, t.id).length)
      const delta =
        (t.tax === 0 ? -2 : 1) +
        (dues ? (t.tax === 5 ? 9 : 3) : 0) +
        (hunger ? 4 : 0) +
        (distant ? 1 : 0) -
        (strong ? 1 : 0)
      t.unrest = clamp((t.unrest ?? 0) + delta, 0, 100)
      t.grievance = [
        hunger ? 'نقص المؤونة' : '',
        dues ? 'تحصيل الضريبة' : t.tax === 0 ? 'إعفاء ضريبي' : 'رفض الاحتلال',
        distant ? 'بُعد العاصمة' : '',
        strong ? 'قوة الحامية' : '',
      ]
        .filter(Boolean)
        .join(' • ')
    }
  for (const t of w.towns)
    if (t.revolt?.leader === t.id && w.t >= t.revolt.until) {
      resolveRevolt(w, t)
      if (w.t % DAY) updateCrowns(w)
    }
  if (w.t % DAY) return
  for (const t of w.towns) {
    if (!isProvince(t) || t.revolt || (t.unrest ?? 0) < rebelAt || (t.calmUntil ?? 0) > w.t) continue
    if (!w.towns[lord(t)].crisis && !members(w, t).some((v) => v.revolt)) startRevolt(w, t)
  }
}
export function decree(w: World, a: Edict, die: (p: Person) => void) {
  const v = w.towns[a.at]
  if (!w.crowns || !v || !standing(v)) throw Error('القرار متاح في عصر السلالات')
  if (w.towns[lord(v)].crisis) throw Error('يلزم حسم النزاع على العرش أولًا')
  if (a.decision === 'succession') {
    if (!v.throne) throw Error('لا يوجد عرش في هذه القرية')
    die(w.people[v.throne.king])
    updateCrowns(w)
    return
  }
  if (!isProvince(v) || v.revolt) throw Error('يلزم إقليم تابع قبل اندلاع التمرّد')
  if (a.decision === 'revolt') {
    if ((v.calmUntil ?? 0) > w.t || (v.agitation ?? -Infinity) + 10 * DAY > w.t)
      throw Error('الإقليم في فترة هدوء')
    v.agitation = w.t
    v.unrest = clamp((v.unrest ?? 0) + 35, 0, 100)
    v.grievance = 'دعم حركة الاستقلال'
    milestone(w, v.at, 'ارتفع السخط في ' + v.name + ' بعد دعم الاستقلال', 'flag')
    if (v.unrest >= rebelAt && !members(w, v).some((t) => t.revolt)) startRevolt(w, v)
    return
  }
  const rate = ({ exempt: 0, normal: 2, heavy: 5 } as const)[a.decision]
  if (typeof rate !== 'number' || rate === v.tax) throw Error('لم تتغيّر الضريبة')
  v.tax = rate
  v.grievance = rate ? 'تغيير الضريبة' : 'إعفاء ضريبي'
  milestone(w, v.at, 'ضريبة ' + v.name + ' الآن ' + rate + '٪', 'coin')
}
