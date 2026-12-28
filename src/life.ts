import { settle } from './civic'
import {
  type Person,
  type World,
  type Town,
  hash,
  day,
  dist,
  royal,
  relation,
  addEvent,
  clamp,
} from './model'
import { nextStep } from './map'

export const labels = {
  wit: 'الذكاء',
  bravery: 'الشجاعة',
  drive: 'الطموح',
  greed: 'الجشع',
  loyalty: 'الوفاء',
  betrayal: 'الميل للخيانة',
  charm: 'الكاريزما',
  command: 'القيادة',
  cruelty: 'القسوة',
  mercy: 'الرحمة',
  vengeance: 'الانتقام',
  honor: 'الشرف',
}
export type Life = {
  traits: Record<keyof typeof labels, number>
  reputation: number
  assets: number
  study: number
  experience: number
  sick: number
  home: number
  friends: number[]
  foes: number[]
  love?: number
  grudge?: number
  killer?: number
  settled?: boolean
  captain?: boolean
  diary: { date: number; text: string; who?: number }[]
}
export function note(w: World, p: Person, text: string, who?: number) {
  const list = p.life!.diary
  list.unshift({ date: day(w.t), text, who })
  if (list.length > 40) list.length = 40
}
export function initialize(w: World, p: Person) {
  const roll = (key: string) => hash(w.seed + '#' + p.id + ':' + key) % 101
  const traits = {} as Life['traits']
  for (const k of Object.keys(labels) as (keyof typeof labels)[]) {
    const parents = [p.father, p.mother].flatMap((id) =>
      id === undefined ? [] : [w.people[id].life!.traits[k]],
    )
    traits[k] = Math.round((roll(k) * 2 + parents.reduce((s, n) => s + n, 0)) / (2 + parents.length))
  }
  p.life = {
    traits,
    reputation: 40,
    assets: p.age ? 5 + roll('property') : 0,
    study: 0,
    experience: 0,
    sick: 0,
    home: p.home,
    friends: [],
    foes: [],
    diary: [],
  }
  note(w, p, (p.age ? 'بدأت رحلتي في ' : 'وُلدت في ') + w.towns[p.home].name)
  for (const id of [p.father, p.mother])
    if (id !== undefined) note(w, w.people[id], 'وُلد لي ' + p.name, p.id)
}
export function parent(w: World, v: Town) {
  const fathers = w.people.filter(
    (p) =>
      p.hp &&
      p.male &&
      p.age >= 18 &&
      p.home === v.id &&
      p.spouse !== undefined &&
      w.people[p.spouse].hp &&
      w.people[p.spouse].age >= 18 &&
      w.people[p.spouse].age <= 49,
  )
  return (
    fathers.find(
      (p) => p.id === v.throne?.king && w.people.filter((c) => c.father === p.id && c.hp).length < 3,
    ) ?? fathers[Math.floor(w.t / 120) % fathers.length]
  )
}
function closeKin(w: World, p: Person, q: Person) {
  function family(x: Person) {
    const set = new Set([x.houseId])
    for (const i of [x.mother, x.father])
      if (i !== undefined) {
        const a = w.people[i]
        set.add(a.houseId)
        for (const j of [a.mother, a.father]) if (j !== undefined) set.add(w.people[j].houseId)
      }
    return set
  }
  const relatives = family(p)
  return [...family(q)].some((id) => relatives.has(id))
}
function bond(w: World, p: Person, q: Person, hostile: boolean) {
  for (const [a, b] of [
    [p, q],
    [q, p],
  ]) {
    const l = a.life!
    const group = hostile ? l.foes : l.friends
    if (group.includes(b.id)) continue
    if (hostile) l.friends = l.friends.filter((i) => i !== b.id)
    group.unshift(b.id)
    if (group.length > 6) group.pop()
    note(w, a, (hostile ? 'نشبت عداوة مع ' : 'صادقت ') + b.name, b.id)
  }
}
export function losses(w: World) {
  for (const p of w.people) {
    const l = p.life!
    if (p.hp || l.settled) continue
    l.settled = true
    if (w.civic) settle(w, p)
    note(w, p, 'الوفاة ' + (p.death?.cause ?? ''))
    const heirs = w.people.filter(
      (q) => q.hp && (q.father === p.id || q.mother === p.id || q.id === p.spouse),
    )
    if (!heirs.length)
      for (const id of [p.father, p.mother])
        if (id !== undefined && w.people[id].hp) heirs.push(w.people[id])
    for (const [i, q] of heirs.entries()) {
      const share = Math.floor(l.assets / heirs.length) + Number(i < l.assets % heirs.length)
      q.life!.assets += share
      note(w, q, 'فقدت ' + p.name + ' • ورثت ' + share + ' من الممتلكات', p.id)
      if (
        l.killer !== undefined &&
        (q.father === p.id || q.mother === p.id) &&
        dist(w, q.at, p.at) <= 6
      ) {
        q.life!.grudge = l.killer
        note(w, q, 'شهدت مقتل ' + p.name + ' على يد جيش ' + w.towns[l.killer].name, p.id)
      }
    }
    if (heirs.length) l.assets = 0
    for (const q of w.people)
      if (q.hp) {
        const s = q.life!
        if (s.love === p.id) delete s.love
        if (s.friends.includes(p.id)) note(w, q, 'رحل صديقي ' + p.name, p.id)
      }
  }
}
function relationships(w: World, p: Person, pool: Person[], roll: number) {
  const l = p.life!,
    t = l.traits
  if (p.spouse !== undefined) {
    if (!w.people[p.spouse].hp) return
    const q = w.people[p.spouse]
    l.love = q.id
    if (
      p.male &&
      w.t - (p.unions?.at(-1)?.since ?? w.t) > 96 &&
      roll % 80 === 0 &&
      !w.weddings?.some((m) => m.king === p.id && m.bride === q.id) &&
      t.betrayal + t.cruelty > t.loyalty + q.life!.traits.mercy
    ) {
      for (const [a, b] of [
        [p, q],
        [q, p],
      ]) {
        delete a.spouse
        delete a.life!.love
        note(w, a, 'انتهى زواجي بالطلاق من ' + b.name, b.id)
      }
      bond(w, p, q, true)
    }
    return
  }
  if (!p.male || p.age < 18 || royal(w, p)) return
  if (l.love !== undefined) {
    const q = w.people[l.love]
    if (
      !q.hp ||
      q.home !== p.home ||
      q.spouse !== undefined ||
      q.life!.love !== p.id ||
      l.foes.includes(q.id)
    ) {
      if (q.life!.love === p.id) delete q.life!.love
      delete l.love
      return
    }
    for (const [a, b] of [
      [p, q],
      [q, p],
    ]) {
      a.spouse = b.id
      ;(a.unions ??= []).push({ person: b.id, since: w.t })
      note(w, a, 'تزوجت ' + b.name, b.id)
    }
    return
  }
  if (roll % 14 || p.duty !== undefined) return
  const q = pool
    .filter(
      (q) =>
        !q.male &&
        q.duty === undefined &&
        !q.levy &&
        q.age >= 18 &&
        q.spouse === undefined &&
        q.life!.love === undefined &&
        !l.foes.includes(q.id) &&
        !closeKin(w, p, q),
    )
    .sort((a, b) => score(b) - score(a))[0]
  function score(q: Person) {
    return q.life!.traits.charm - 3 * Math.abs(p.age - q.age) + 50 * Number(l.friends.includes(q.id))
  }
  if (q)
    for (const [a, b] of [
      [p, q],
      [q, p],
    ]) {
      a.life!.love = b.id
      note(w, a, 'أحببت ' + b.name, b.id)
    }
}
export function rankGuard(p: Person, to: number) {
  const l = p.life
  return (
    p.skill +
    (l
      ? (l.traits.command + l.traits.bravery + l.reputation) / 60 +
        (l.grudge === to ? l.traits.vengeance / 10 : 0)
      : 0)
  )
}
export function lead(w: World, p: Person, to: number) {
  const l = p.life!
  l.captain = true
  note(w, p, (l.grudge === to ? 'قدت حملة للثأر ضد ' : 'قدت حملة نحو ') + w.towns[to].name)
  addEvent(w, p.at, 'قاد ' + p.name + ' حملة نحو ' + w.towns[to].name, 'swords', p.id)
}
export function dailyLife(w: World) {
  const groups = w.towns.map(() => [] as Person[])
  for (const p of w.people) if (p.hp) groups[p.home].push(p)
  for (const pool of groups)
    for (const p of pool) {
      const l = p.life!,
        t = l.traits,
        v = w.towns[p.home],
        roll = hash(w.seed + '@' + w.t + '-' + p.id)
      if (p.wallet?.jail !== undefined) continue
      if (l.home !== p.home) {
        note(w, p, 'انتقلت من ' + w.towns[l.home].name + ' إلى ' + v.name)
        l.home = p.home
      }
      if (l.sick) {
        if (!--l.sick) note(w, p, 'تعافيت من المرض')
      } else if (roll % 1000 < 4 + Number(p.age >= 60) * 12 + Number(p.hunger > 32) * 20) {
        l.sick = 3 + (roll % 4)
        note(w, p, 'أصبت بالمرض وأحتاج إلى الراحة')
      }
      if (p.age >= 5 && p.age < 16) {
        const old = l.study
        l.study = Math.min(100, l.study + 1 + Math.floor(t.wit / 40))
        if (old < 50 && l.study >= 50) note(w, p, 'أتممت التعليم الأساسي')
      }
      if (
        p.age >= 16 &&
        l.grudge !== undefined &&
        [0, 1, 2, 3].includes(p.job) &&
        t.vengeance + t.bravery >= 75 &&
        !p.cargo
      ) {
        p.job = 4
        p.task = 0
        note(w, p, 'انضممت للحرس للثأر من ' + w.towns[l.grudge].name)
      }
      const q = pool[roll % pool.length]
      if (
        q !== p &&
        p.age >= 5 &&
        q.age >= 5 &&
        p.spouse !== q.id &&
        l.love !== q.id &&
        p.duty === undefined &&
        q.duty === undefined
      ) {
        const other = q.life!
        if (
          l.friends.includes(q.id) &&
          l.assets &&
          other.assets < l.assets / 2 &&
          t.mercy > t.greed &&
          roll % 7 === 0
        ) {
          l.assets--
          other.assets++
          l.reputation = Math.min(100, l.reputation + 1)
          note(w, p, 'ساعدت ' + q.name + ' من ممتلكاتي', q.id)
        } else if (
          l.friends.includes(q.id) &&
          roll % 17 === 0 &&
          t.betrayal > t.honor &&
          t.greed > t.loyalty &&
          other.assets
        ) {
          other.assets--
          l.assets++
          l.reputation = Math.max(0, l.reputation - 10)
          note(w, q, 'خان ثقتي ' + p.name, q.id)
          note(w, p, 'خنت ثقة ' + q.name, q.id)
          bond(w, p, q, true)
        } else if (!l.foes.includes(q.id) && !l.friends.includes(q.id) && roll % 11 === 0)
          bond(w, p, q, t.cruelty > other.traits.mercy + t.charm / 2)
      }
      if (p.duty === undefined && !p.levy) relationships(w, p, pool, roll)
      if (
        roll % 19 === 0 &&
        p.age >= 18 &&
        p.job === 1 &&
        !p.cargo &&
        !royal(w, p) &&
        v.pop > 12 &&
        v.colony?.phase === 9 &&
        p.spouse === undefined &&
        t.drive > t.loyalty &&
        v.grain < 3 * v.pop
      ) {
        const dest = w.towns.find(
          (b) =>
            b !== v &&
            b.colony?.phase === 9 &&
            b.grain > 5 * b.pop &&
            !['حرب', 'حظر', 'نزاع'].includes(relation(w, v.id, b.id).status) &&
            relation(w, v.id, b.id).trust >= 40 &&
            nextStep(w, p.at, b.at) >= 0,
        )
        if (dest) {
          v.pop--
          v.net--
          dest.pop++
          dest.net++
          p.home = l.home = dest.id
          p.task = 12
          p.target = dest.at
          p.wait = 0
          note(w, p, 'هاجرت إلى ' + dest.name + ' بحثًا عن الرزق')
        }
      }
      l.reputation = clamp(l.reputation, 0, 100)
    }
}
export function profile(w: World, id: number) {
  const p = w.people[id],
    l = p.life!
  const links = w.people.filter((q) => q.father === id || q.mother === id).map((q) => q.id)
  const ids = new Set([
    p.father,
    p.mother,
    p.spouse,
    l.love,
    ...links,
    ...l.friends,
    ...l.foes,
    ...l.diary.map((n) => n.who),
  ])
  return {
    p,
    links,
    names: Object.fromEntries(
      [...ids].flatMap((i) =>
        i === undefined ? [] : [[i, w.people[i].name + (w.people[i].hp ? '' : ' †')]],
      ),
    ),
  }
}
