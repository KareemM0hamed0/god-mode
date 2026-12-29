import { losses, note } from './life'
import {
  type Person,
  type World,
  type Town,
  type HouseOrder,
  type Contest,
  clamp,
  hash,
  relation,
  milestone,
  addEvent,
  dist,
  resetProvince,
} from './model'
import { lord, members, standing, stateName } from './realms'
import { realign, guards, update } from './diplomacy'
import { deploy, settlePatrons, hostile } from './intrigue'
import { nextStep } from './map'

const DAY = 24
const side = (c: Contest, id: number): 0 | 1 => (c.rebels.includes(id) ? 1 : 0)
const houses = (w: World) => w.towns.filter((v) => v.throne && standing(v) && v.id === lord(v))
export const descendants = (w: World, king: number) =>
  w.people.filter((p) => p.hp && p.father === king).sort((a, b) => b.age - a.age || a.id - b.id)
const single = (p: Person) => p.hp > 0 && p.spouse === undefined && p.age >= 18
function ancestors(w: World, p: Person) {
  const people = new Set<number>(),
    families = new Set<number>()
  const todo = [p]
  while (todo.length) {
    const q = todo.pop()!
    if (people.has(q.id)) continue
    people.add(q.id)
    if (q.houseId !== undefined) families.add(q.houseId)
    for (const id of [q.mother, q.father]) if (id !== undefined) todo.push(w.people[id])
  }
  return families
}
export function candidates(w: World, v: Town) {
  const options: { bride: number; to: number; relation: string; score: number }[] = []
  if (!w.feuds || !v.throne || v.crisis) return options
  const king = w.people[v.throne.king]
  if (!king.male || !single(king)) return options
  const family = ancestors(w, king)
  for (const court of houses(w)) {
    if (
      court === v ||
      (w.intrigue && hostile(w, v.id, court.id)) ||
      court.crisis ||
      w.weddings?.some(
        (m) => (m.from === v.id && m.to === court.id) || (m.from === court.id && m.to === v.id),
      )
    )
      continue
    const prince = w.people[court.throne!.king]
    if (king.houseId === prince.houseId) continue
    if (
      w.links.some((l) => {
        if (!l.pact?.war) return false
        const a = lord(w.towns[l.a]),
          b = lord(w.towns[l.b])
        return (a === v.id && b === court.id) || (a === court.id && b === v.id)
      })
    )
      continue
    const route = nextStep(w, v.at, court.at)
    if (route < 0) continue
    const pact = relation(w, v.id, court.id)
    for (const p of w.people) {
      if (
        p.male ||
        !single(p) ||
        p.id === prince.id ||
        p.home !== court.id ||
        p.houseId !== prince.houseId ||
        p.levy ||
        p.duty !== undefined
      )
        continue
      if ([...ancestors(w, p)].some((f) => family.has(f))) continue
      const title =
        p.father === prince.id
          ? 'ابنة الحاكم'
          : p.father !== undefined && p.father === prince.father
            ? 'أخت الحاكم'
            : 'من البيت الملكي'
      const score =
        pact.trust +
        members(w, court).length * 10 +
        (title === 'ابنة الحاكم' ? 15 : 0) -
        Math.floor(dist(w, v.at, court.at) / (w.big ? 4 : 2))
      options.push({ bride: p.id, to: court.id, relation: title, score })
    }
  }
  return options.sort((a, b) => b.score - a.score || a.bride - b.bride)
}

function treaties(w: World) {
  const active = w.weddings ?? []
  for (const l of w.links) {
    const a = lord(w.towns[l.a]),
      b = lord(w.towns[l.b]),
      p = l.pact!
    const married = active.some((m) => (a === m.from && b === m.to) || (b === m.from && a === m.to))
    if (married && !p.war) {
      p.royal = true
      l.trust = Math.max(90, l.trust)
      p.pressure = p.until = 0
      if (l.status !== 'تحالف') l.since = w.t
      l.status = 'تحالف'
      l.why = 'ميثاق مصاهرة ودفاع مشترك'
    } else if (p.royal) {
      delete p.royal
      if (l.status === 'تحالف') {
        l.trust = 55
        update(w, l, 'تبادل تجاري', 'انتهى ميثاق المصاهرة')
      }
    }
  }
}
function marry(w: World, v: Town, bride: number) {
  const match = candidates(w, v).find((m) => m.bride === bride)
  if (!match) throw Error('لم تعد شروط الزواج والتحالف متوفرة')
  const king = w.people[v.throne!.king],
    wife = w.people[bride]
  if (w.intrigue) {
    ;(king.unions ??= []).push({ person: wife.id, since: w.t })
    ;(wife.unions ??= []).push({ person: king.id, since: w.t })
  }
  king.spouse = wife.id
  wife.spouse = king.id
  ;(w.weddings ??= []).push({ from: v.id, to: match.to, king: king.id, bride, since: w.t })
  treaties(w)
  const text =
    'زواج ' + king.name + ' و' + wife.name + ' • تحالف ' + v.name + ' و' + w.towns[match.to].name
  for (const p of [king, wife]) {
    if (p.life) {
      p.life.love = p.spouse
      note(w, p, text, p.spouse)
    }
    p.memory.unshift(text)
    p.memory.length = Math.min(6, p.memory.length)
  }
  milestone(w, v.at, text, 'rings')
}
function validateWeddings(w: World) {
  if (!w.weddings?.length) return
  w.weddings = w.weddings.filter((m) => {
    const a = w.towns[m.from],
      b = w.towns[m.to],
      husband = w.people[m.king],
      wife = w.people[m.bride]
    if (
      husband.hp &&
      wife.hp &&
      a.throne?.king === m.king &&
      b.throne &&
      w.people[b.throne.king].houseId === wife.houseId
    )
      return true
    milestone(w, a.at, 'انتهاء تحالف المصاهرة بين ' + a.name + ' و' + b.name, 'flag')
    return false
  })
  treaties(w)
}

// Brothers can have regents. Only the existing adult village guards go to battle.
export function dispute(w: World, v: Town, father: Person, sons: Person[]) {
  if (sons.length < 2 || members(w, v).some((t) => t.revolt)) return
  const provinces = members(w, v)
    .filter((t) => t.id !== v.id)
    .sort((a, b) => (b.unrest ?? 0) - (a.unrest ?? 0) || b.pop - a.pop)
  if (!provinces.length) return
  const heir = sons[0]
  const ambition = (p: Person) => (hash(w.seed + '-claim-' + p.id) % 40) + 3 * p.skill
  const rival = sons.slice(1).sort((a, b) => ambition(b) - ambition(a) || a.id - b.id)[0]
  const rebels = provinces.slice(0, Math.ceil(provinces.length / 2)).map((t) => t.id)
  const tension = clamp(
    Math.round((provinces[0].unrest ?? 0) * 0.72) + ambition(rival) + (heir.age < 16 ? 18 : 0),
    0,
    100,
  )
  const seat = w.towns[rebels[0]]
  let front = seat.at
  for (let i = 0; i < Math.floor(dist(w, v.at, seat.at) / 2); i++) {
    const n = nextStep(w, front, v.at)
    if (n < 0 || w.terrain[n]) break
    front = n
  }
  v.crisis = {
    father: father.id,
    heir: heir.id,
    rival: rival.id,
    princes: sons.map((p) => p.id),
    rebels,
    phase: 'council',
    until: w.t + DAY * 3,
    front,
    tension,
    rounds: 0,
    losses: [0, 0],
    last: w.t,
  }
  milestone(
    w,
    v.at,
    'نزاع العرش بين ' + heir.name + ' و' + rival.name + ' • مهلة الصلح ثلاثة أيام',
    'crown',
  )
}

function release(w: World, p: Person) {
  delete p.levy
  if (!p.hp) return
  p.task = 12
  p.target = w.towns[p.home].at
  p.goal = 'العودة من الحرب الأهلية'
  p.reason = 'انتهى النزاع على الحكم'
  p.wait = 0
}
export function levyMove(w: World, p: Person) {
  const c = w.towns[p.levy!.seat].crisis
  if (!c || c.phase !== 'battle') return release(w, p)
  if (dist(w, p.at, c.front) > 1) {
    const n = nextStep(w, p.at, c.front)
    if (n >= 0) {
      p.at = n
      w.paths++
    }
  }
}
function troops(w: World, v: Town) {
  const list = [[], []] as Person[][]
  for (const p of w.people) if (p.levy?.seat === v.id && p.hp) list[p.levy.side].push(p)
  return list
}
export function strength(w: World, v: Town) {
  const c = v.crisis!
  const parties = troops(w, v)
  const support = [0, 0],
    locations = [[], []] as string[][]
  for (const t of members(w, v)) {
    const i = side(c, t.id)
    locations[i].push(t.name)
    support[i] += t.pop * 0.12 + (t.colony?.fort ?? 0) + (t.grain >= t.pop ? 1 : 0)
  }
  for (const i of [0, 1]) {
    const prince = w.people[i ? c.rival : c.heir]
    support[i] += prince.skill * 0.55 + (prince.age >= 16 ? 2 : 0) + (c.backed === i ? 10 : 0)
  }
  for (const a of c.patrons ?? []) support[a.side] += 12
  const total = parties.map(
    (ps, i) =>
      support[i] +
      ps.reduce(
        (n, p) => n + ((dist(w, p.at, c.front) <= 3 ? 1 : 0.25) * (1 + p.skill * 0.3) * p.hp) / 100,
        0,
      ),
  )
  return { locations, total, count: parties.map((ps) => ps.length) }
}
function mobilize(w: World, v: Town, c: Contest) {
  c.phase = 'battle'
  for (const a of c.patrons ?? []) deploy(w, v, c, a)
  c.until = w.t + DAY * (w.big ? 8 : 5)
  c.last = w.t
  for (const t of members(w, v)) {
    const i = side(c, t.id),
      g = guards(w, t.id).filter((p) => p.age >= 18 && !c.princes.includes(p.id) && p.hp > 40)
    for (const p of g.slice(0, Math.ceil(g.length * 0.7))) {
      if (t.grain < 4) break
      t.grain -= 4
      w.ledger[0] -= 4
      p.rations += 4
      p.levy = { seat: v.id, side: i }
      p.task = 11
      p.wait = 0
      p.target = c.front
      p.goal = 'القتال مع ' + w.people[i ? c.rival : c.heir].name
      p.reason = 'انقسمت الأقاليم حول وراثة العرش'
      p.scores = [[p.goal, 100]]
    }
  }
  milestone(
    w,
    c.front,
    'حرب أهلية في ' +
      stateName(w, v) +
      ' • انحازت ' +
      c.rebels.map((id) => w.towns[id].name).join(' و') +
      ' إلى ' +
      w.people[c.rival].name,
    'swords',
  )
}
function combat(w: World, v: Town, c: Contest) {
  if (w.t - c.last < DAY) return
  c.last = w.t
  const sides = troops(w, v).map((group) => group.filter((p) => dist(w, p.at, c.front) <= 3))
  if (sides.some((group) => !group.length)) return
  c.rounds++
  for (const i of [0, 1]) {
    const group = sides[i],
      p = group[(c.rounds - 1) % group.length]
    p.hp = Math.max(p.eternal ? 1 : 0, p.hp - 24 - Math.min(20, 2 * sides[1 - i].length))
    if (!p.hp) {
      w.towns[p.home].pop--
      if (w.intrigue) p.death = { tick: w.t, cause: 'في الحرب الأهلية' }
      c.losses[i]++
      addEvent(w, p.at, 'سقط ' + p.name + ' في الحرب الأهلية', 'swords', p.id)
    }
  }
}
function relocate(w: World, p: Person, t: Town) {
  const home = w.towns[p.home]
  if (home === t) return
  home.pop--
  home.net--
  t.pop++
  t.net++
  p.home = t.id
  p.target = t.at
  p.task = 12
  p.wait = 0
  p.goal = 'الانتقال إلى العاصمة الجديدة'
  p.reason = 'تقسيم المملكة'
}
export function inheritConflict(w: World, v: Town, c: Contest) {
  const rival = w.people[c.rival]
  if (!rival.hp || rival.home !== v.id || v.throne?.king !== c.heir) return false
  milestone(w, v.at, 'وفاة ' + w.people[c.heir].name + ' أثناء نزاع العرش', 'skull')
  finish(w, v, c, 'rival')
  return true
}
function finish(
  w: World,
  v: Town,
  c: Contest,
  result: 'heir' | 'rival' | 'partition' | 'peace' | 'abort',
) {
  delete v.crisis
  for (const p of w.people) if (p.levy?.seat === v.id) release(w, p)
  if (result === 'abort' || !v.throne) {
    milestone(w, v.at, 'انتهى صراع العرش بعد تغيّر الحكم في ' + v.name, 'flag')
    return
  }
  const heir = w.people[c.heir],
    rival = w.people[c.rival]
  const newMonarch = {
    king: rival.id,
    heir: descendants(w, rival.id).find((p) => p.male && p.home === rival.home)?.id,
    since: w.t,
    line: [...v.throne.line, rival.id].slice(-12),
  }
  if (result === 'partition') {
    const newRealm = c.rebels.map((i) => w.towns[i]),
      capital = newRealm[0]
    const line = v.throne.line.filter((id) => id !== heir.id)
    for (const t of newRealm) {
      resetProvince(t)
      t.ruler = capital.id
      t.annexed = w.t
      t.claim = 'انقسام عن ' + v.name + ' إثر الحرب الأهلية'
      t.tribute = 0
      if (t !== capital) {
        t.tax = 2
        t.unrest = 10
        t.calmUntil = w.t + 20 * DAY
      }
    }
    v.principality = members(w, v).length === 1
    capital.principality = newRealm.length === 1
    relocate(w, rival, capital)
    for (const child of descendants(w, rival.id))
      if (child.home === v.id && !child.cargo && child.duty === undefined) relocate(w, child, capital)
    capital.throne = {
      ...newMonarch,
      heir: descendants(w, rival.id).find((p) => p.male && p.home === capital.id)?.id,
      line: [...line, rival.id].slice(-12),
    }
    realign(w, newRealm, capital)
    w.version++
    milestone(
      w,
      capital.at,
      'انقسام المملكة • ' +
        heir.name +
        ' يحكم ' +
        stateName(w, v) +
        ' و' +
        rival.name +
        ' يحكم ' +
        stateName(w, capital),
      'crown',
    )
  } else {
    if (result === 'rival') v.throne = newMonarch
    const winner = result === 'rival' ? rival : heir
    milestone(
      w,
      v.at,
      (result === 'peace' ? 'صلح بين الأمراء • بقي العرش بيد ' : 'حسم صراع العرش لصالح ') + winner.name,
      'crown',
    )
  }
  if (c.patrons?.length) settlePatrons(w, v, c)
  for (const t of members(w, v))
    if (t !== v) t.unrest = clamp((t.unrest ?? 0) - (result === 'peace' ? 24 : 12), 0, 100)
}
function advanceCrisis(w: World, v: Town, c: Contest) {
  const prince = w.people[c.rival]
  if (
    !v.throne ||
    v.throne.king !== c.heir ||
    c.rebels.some((id) => !standing(w.towns[id]) || lord(w.towns[id]) !== v.id)
  )
    return finish(w, v, c, 'abort')
  if (!prince.hp) return finish(w, v, c, 'heir')
  if (c.phase === 'battle') combat(w, v, c)
  if (w.t < c.until) return
  if (c.phase === 'council') {
    if (c.tension < 58) return finish(w, v, c, 'peace')
    return mobilize(w, v, c)
  }
  const { total, count } = strength(w, v)
  if (!count[1] && count[0]) return finish(w, v, c, 'heir')
  if (!count[0] && count[1]) return finish(w, v, c, 'rival')
  const ratio = total[1] / Math.max(1, total[0])
  const household = [prince, ...descendants(w, prince.id).filter((p) => p.home === v.id)]
  const canMove = prince.home === v.id && household.every((p) => !p.cargo && p.duty === undefined)
  if (
    canMove &&
    v.pop > household.length &&
    ((ratio > 0.66 && ratio < 1.5) || nextStep(w, v.at, w.towns[c.rebels[0]].at) < 0)
  )
    return finish(w, v, c, 'partition')
  finish(w, v, c, ratio > 1 ? 'rival' : 'heir')
}
export function houseStep(w: World, tick: boolean) {
  for (const t of w.towns) if (t.crisis) advanceCrisis(w, t, t.crisis)
  if (w.lives) losses(w)
  for (const p of w.people) {
    if (p.levy && (!p.hp || w.towns[p.levy.seat].crisis?.phase !== 'battle')) release(w, p)
    if (p.spouse !== undefined && (!p.hp || !w.people[p.spouse].hp)) {
      delete w.people[p.spouse].spouse
      delete p.spouse
    }
  }
  validateWeddings(w)
  if (tick && w.t % (DAY * 5) === 0)
    for (const t of houses(w)) {
      const choice = candidates(w, t)[0]
      if (choice && choice.score >= 25) marry(w, t, choice.bride)
    }
}
export function houseOrder(w: World, a: HouseOrder) {
  const root = w.towns[a.at]
  if (!w.feuds || !root?.throne) throw Error('يلزم بلاط قائم')
  if (a.decision === 'wedding') return marry(w, root, a.bride!)
  const c = root.crisis
  if (!c) throw Error('لا يوجد صراع على العرش')
  if (a.decision === 'mediate') {
    if (c.phase !== 'council') throw Error('انتهت مهلة الوساطة')
    const sum = c.rebels.length * 40
    if (root.money < sum) throw Error('لا يكفي ذهب العاصمة')
    root.money -= sum
    for (const i of c.rebels) w.towns[i].money += 40
    finish(w, root, c, 'peace')
  } else {
    if (c.backed !== undefined) throw Error('تم حسم موقفك')
    c.backed = a.decision === 'challenger' ? 1 : 0
    c.tension = clamp(c.tension + (c.backed ? 25 : -15), 0, 100)
    milestone(w, root.at, 'أعلن المجلس تأييد ' + w.people[c.backed ? c.rival : c.heir].name, 'flag')
  }
}
