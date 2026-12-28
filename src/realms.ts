import { type World, type Town, type Person, milestone, rand, dist, royal, resetProvince } from './model'
import { plan } from './founding'
import { nextStep } from './map'

export const lord = (v: Town) => v.ruler ?? v.id
export const sameFlag = (a: Town, b: Town) => lord(a) === lord(b)
export const standing = (v: Town) => v.pop > 0 && (!v.colony || v.colony.phase === 9)
export const members = (w: World, v: Town) => w.towns.filter((t) => standing(t) && sameFlag(t, v))
export const rank = (n: number) => (n >= 4 ? 'إمبراطورية' : n >= 2 ? 'مملكة' : 'قرية مستقلة')
export function stateName(w: World, v: Town) {
  const root = w.towns[lord(v)],
    n = members(w, v).length
  return (n > 1 ? rank(n) + ' ' : root.principality ? 'إمارة ' : '') + root.name
}
export const splitAt = (w: World) => (w.big ? 254 : 34)
export const townLimit = (w: World) => (w.big ? 16 : 10)
const names = [
  'مرج الزيتون',
  'تلّ القمر',
  'وادي النخيل',
  'عين الغزال',
  'ربوة الندى',
  'دار الريح',
  'روض السنابل',
  'دفّة الوادي',
  'برج الفجر',
  'سهل التين',
  'الواحة',
  'السدرة',
]
function impediment(w: World, v: Town) {
  if (w.towns[lord(v)].crisis) return 'تأجيل الرحيل لحين حسم العرش'
  if (v.revolt) return 'الرحيل مؤجّل حتى ينتهي التمرّد'
  if (!standing(v)) return 'بانتظار اكتمال التأسيس'
  if (w.towns.length >= townLimit(w)) return 'بلغ الوادي حدّ القرى'
  if (v.pop < splitAt(w)) return 'نمو السكان'
  if (v.lastSplit !== undefined && w.t - v.lastSplit < 24 * 30) return 'استعادة الموارد بعد الرحيل'
  if (w.links.some((l) => l.pact?.war && (l.a === v.id || l.b === v.id)))
    return 'الرحيل مؤجّل حتى انتهاء الحرب'
  if (v.grain < v.pop * 3 + (w.big ? 48 : 12) * 7) return 'تجميع مؤونة الرحلة'
  return ''
}
export function expansion(w: World, v: Town) {
  return impediment(w, v) || v.expeditionDelay || 'البحث عن موقع آمن كل ٥ أيام'
}

function split(w: World, v: Town) {
  if (impediment(w, v)) return
  const residents = w.people.filter(
    (p) =>
      p.home === v.id &&
      !royal(w, p) &&
      p.hp >= 65 &&
      p.duty === undefined &&
      !p.cargo &&
      p.age >= 16 &&
      p.task !== 12 &&
      dist(w, v.at, p.at) < 18,
  )
  const team: Person[] = []
  const training: number[] = []
  const scale = w.big ? 4 : 1
  v.expeditionDelay = 'بانتظار توافر عمّال وحرس مع بقاء طاقم في القرية'
  // Keep the last worker of each profession in the original town.
  for (const [job, n] of [
    [2, 2],
    [3, 1],
    [4, 1],
  ]) {
    const workers = residents.filter((p) => p.job === job)
    const count = n * scale
    if (workers.length === 0 || (job === 4 && workers.length <= count)) return
    const volunteers = Math.min(workers.length - 1, count)
    if (volunteers > 0) team.push(...workers.slice(-volunteers))
    for (let k = volunteers; k < count; k++) training.push(job)
  }
  // Surplus farmers can learn construction or logging for later expeditions.
  const farmers = residents.filter((p) => p.job === 1)
  const needed = 8 * scale + training.length
  if (farmers.length < needed + 5 * scale) return
  const trainees = farmers.slice(-needed)
  team.push(...trainees)
  const id = w.towns.length,
    n = team.length,
    at = v.at
  const outpost: Town = {
    id,
    ruler: id,
    parent: v.id,
    foundedBy: n,
    name: names[id - 4],
    at,
    field: at,
    granary: at,
    gate: at,
    forest: at,
    houses: [],
    sites: [],
    grain: n * 10,
    wood: 0,
    stone: 0,
    gear: 0,
    money: Math.floor((v.money * n) / v.pop),
    price: v.price,
    received: 0,
    pop: n,
    net: n,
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
  // Commit only after the settlers have found a viable site and a route.
  v.expeditionDelay = 'بانتظار أرض خصبة بها أشجار وطريق سالك'
  if (team.some((p) => nextStep(w, p.at, at) < 0) || !plan(w, outpost, team)) return
  for (const t of w.towns) {
    const kin = t === v,
      rivalry = kin ? 0 : Math.floor(rand(w) * 30)
    w.links.push({
      a: t.id,
      b: id,
      trust: kin ? 85 : 52 - Math.floor(rivalry * 0.45),
      status: kin ? 'تحالف' : 'حياد',
      since: w.t,
      why: kin ? 'ميثاق مع القرية الأم' : 'جيران جدد',
      pact: { pressure: 0, aid: 0, battles: 0, until: 0, verdict: '', rivalry },
    })
  }
  w.towns.push(outpost)
  v.money -= outpost.money
  v.grain -= outpost.grain
  v.pop -= n
  v.net -= n
  v.lastSplit = w.t
  delete v.expeditionDelay
  training.forEach((job, i) => {
    trainees[i].job = job
    trainees[i].skill = 1
  })
  team.at(-1)!.job = 0
  const text = 'غادر ' + n + ' من سكان ' + v.name + ' لتأسيس ' + outpost.name
  for (const p of team) {
    p.home = id
    p.scores = [['الارتحال', 100]]
    p.wait = p.task = 0
    p.to = p.failed = -1
    p.target = outpost.at
    p.goal = 'تأسيس ' + outpost.name
    p.reason = 'ازدحام ' + v.name
    p.memory.unshift(text)
    p.memory.length = Math.min(6, p.memory.length)
  }
  milestone(w, at, text + ' • ' + outpost.grain + ' حبوب', 'people')
  w.version++
}

export function claim(w: World, attacker: Town, target: Town) {
  const crown = w.towns[lord(attacker)],
    old = w.towns[lord(target)]
  const prev = members(w, crown).length
  const previous = members(w, old)
  const captured = old === target ? previous : [target]
  const reason =
    (old === target && captured.length > 1 ? 'سقوط عاصمة ' : 'احتلال ') +
    target.name +
    ' بيد ' +
    attacker.name
  for (const t of captured) {
    if (w.crowns) {
      resetProvince(t)
      t.unrest = 15
      t.tax = 2
    }
    t.ruler = crown.id
    t.annexed = w.t
    t.claim = reason
    t.tribute = 0
  }
  w.version++
  const total = members(w, crown).length
  milestone(w, target.at, reason + ' • ' + captured.length + ' تحت حكم ' + crown.name, 'swords')
  if (rank(prev) !== rank(total))
    milestone(w, crown.at, 'قيام ' + stateName(w, crown) + ' • ' + total + ' قرى', 'crown')
  if (old !== target && rank(previous.length) !== rank(previous.length - 1))
    milestone(w, old.at, 'انحسر حكم ' + old.name + ' إلى ' + rank(previous.length - 1), 'flag')
  return captured
}

export function dailyRealms(w: World) {
  for (const root of w.towns) {
    if (lord(root) !== root.id || root.pop) continue
    const survivors = members(w, root).sort((a, b) => b.pop - a.pop)
    if (!survivors.length) continue
    const heir = survivors[0]
    for (const t of survivors) {
      if (w.crowns) {
        resetProvince(t)
        if (t !== heir) {
          t.unrest = 10
          t.tax = 2
        }
      }
      t.ruler = heir.id
      t.tribute = 0
      t.annexed = w.t
      t.claim = 'انتقال الحكم بعد خلوّ ' + root.name
    }
    milestone(w, heir.at, 'انتقل الحكم إلى ' + heir.name, 'crown')
    w.version++
  }
  if (w.t % 120) return
  for (const v of w.towns.slice()) {
    if (!standing(v)) continue
    const capital = w.towns[lord(v)]
    if (
      capital !== v &&
      !v.revolt &&
      !capital.crisis?.rebels.includes(v.id) &&
      v.tax !== 0 &&
      v.money > v.pop * 12 &&
      nextStep(w, v.at, capital.at) >= 0
    ) {
      const due = Math.min(v.money - v.pop * 12, Math.ceil(v.money * ((v.tax ?? 2) / 100)))
      if (w.crowns) v.lastDues = w.t
      v.money -= due
      capital.money += due
      v.tribute = (v.tribute || 0) + due
    }
    split(w, v)
  }
}
