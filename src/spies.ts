import { type World, type Agent, type SpyOrder, day, dist, milestone, relation } from './model'
import { lord } from './realms'
import { nextStep } from './map'
const DAY = 24
function log(w: World, seat: number, text: string, at: number, kind: 'army' | 'plot' | 'news') {
  const reports = (w.reports ??= [])
  reports.unshift({ seat, text, at, tick: w.t, kind })
  if (reports.length > 160) reports.pop()
}
function reset(w: World, a: Agent) {
  a.at = w.towns[a.home].at
  a.state = 'idle'
  a.until = w.t + DAY
  delete a.to
  delete a.alert
  delete a.seen
}
function dispatch(w: World, a: Agent, to: number) {
  a.to = to
  a.state = 'travel'
  a.until = w.t + 8 * DAY
}
function arrest(w: World, a: Agent) {
  const v = w.towns[a.to!]
  a.state = 'prison'
  a.until = w.t + 6 * DAY
  const l = relation(w, v.id, a.home)
  if (!l.pact?.royal) l.trust = Math.max(0, l.trust - 15)
  const text = 'قبض بلاط ' + v.name + ' على ' + a.name + ' جاسوس ' + w.towns[a.home].name
  milestone(w, v.at, text, 'spy')
  for (const id of [v.id, a.home]) log(w, id, text, v.at, 'news')
}
export function spyOrder(w: World, o: SpyOrder) {
  const a = w.agents?.find((q) => q.id === o.agent),
    v = w.towns[o.at]
  if (!w.espionage || !a || !v?.throne) throw Error('العميل غير متاح')
  if (o.decision === 'arrest' && a.to === v.id && a.state === 'exposed') return arrest(w, a)
  if (o.decision === 'release' && a.to === v.id && a.state === 'prison') return reset(w, a)
  if (a.home === v.id) {
    if (o.decision === 'recall' && ['travel', 'inside', 'exposed'].includes(a.state)) return reset(w, a)
    if (
      o.decision === 'send' &&
      a.state === 'idle' &&
      o.to !== v.id &&
      w.towns[o.to]?.throne &&
      nextStep(w, v.at, w.towns[o.to].at) >= 0
    )
      return dispatch(w, a, o.to)
  }
  throw Error('القرار غير متاح أو الطريق مقطوع')
}
function watch(w: World, a: Agent) {
  const v = w.towns[a.to!]
  for (const s of w.schemes ?? []) {
    if (s.from !== v.id || a.seen === s.since) continue
    a.seen = s.since
    const text =
      a.name +
      ' كشف ' +
      (s.kind === 'incite'
        ? 'تحريض أقاليم ' + w.towns[s.to].name
        : 'محاولة اغتيال ' + w.people[s.target].name) +
      ' • الحسم يوم ' +
      day(s.due)
    log(w, a.home, text, w.towns[s.to].at, 'plot')
    milestone(w, v.at, text, 'spy')
    if (s.to === a.home) s.warned = true
  }
  if (w.t % 12 && a.alert !== undefined) return
  const moves: string[] = []
  let at = v.at
  for (const l of w.links) {
    const war = l.pact?.war
    if (!war) continue
    const units = [...war.units, ...war.support]
      .map((i) => w.people[i])
      .filter((p) => p.hp && lord(w.towns[p.home]) === v.id)
    if (units.length) {
      at = units[0].at
      moves.push(
        units.length +
          ' حرس نحو ' +
          w.towns[war.to].name +
          ' • المسافة ' +
          dist(w, at, w.towns[war.to].at),
      )
    }
  }
  for (const b of w.towns)
    if (b.crisis?.phase === 'battle') {
      const n = w.people.filter(
        (p) => p.hp && p.levy?.seat === b.id && lord(w.towns[p.home]) === v.id,
      ).length
      if (n) {
        at = b.crisis.front
        moves.push(n + ' حرس على جبهة ' + b.name)
      }
    }
  const status =
    moves.join(' • ') ||
    'لا حملات متحركة • حرس العاصمة ' +
      w.people.filter((p) => p.home === v.id && p.hp && p.job === 4 && p.duty === undefined && !p.levy)
        .length
  if (a.alert !== status) log(w, a.home, v.name + ' • ' + status, at, 'army')
  a.alert = status
}
export function spyStep(w: World) {
  const seats = w.towns.filter((v) => v.throne)
  w.agents = (w.agents ?? []).filter((a) => w.towns[a.home].throne)
  for (const v of seats)
    if (!w.agents.some((a) => a.home === v.id)) {
      for (let i = 0; i < 2; i++)
        w.agents.push({
          id: v.id * 2 + i,
          name: (i ? 'الصقر' : 'الظل') + ' ' + (v.id + 1),
          home: v.id,
          at: v.at,
          state: 'idle',
          until: w.t + DAY,
        })
    }
  for (const a of w.agents) {
    if (a.state === 'idle') {
      if (w.t % DAY || w.t < a.until) continue
      const target = seats
        .filter(
          (b) =>
            b.id !== a.home &&
            !w.agents!.some((q) => q.home === a.home && q.to === b.id) &&
            nextStep(w, a.at, b.at) >= 0,
        )
        .sort((x, y) => relation(w, a.home, x.id).trust - relation(w, a.home, y.id).trust)[0]
      if (target) dispatch(w, a, target.id)
      continue
    }
    const v = w.towns[a.to!]
    if (!v?.throne) {
      reset(w, a)
      continue
    }
    if (a.state === 'travel') {
      const n = nextStep(w, a.at, v.at)
      if (n >= 0) a.at = n
      if (a.at === v.at) {
        a.state = 'inside'
        a.until =
          w.t +
          DAY *
            Math.max(
              1,
              3 +
                (a.id % 3) +
                Math.floor((w.towns[a.home].nation?.xp ?? 0) / 30) -
                Math.floor((v.nation?.security ?? 0) / 20),
            )
        log(w, a.home, a.name + ' تسلّل إلى ' + v.name, v.at, 'news')
      } else if (w.t >= a.until) reset(w, a)
    }
    if (a.state === 'inside') {
      watch(w, a)
      if (w.t >= a.until) {
        a.state = 'exposed'
        a.until = w.t + 2 * DAY
        const text = 'كشف حرس ' + v.name + ' جاسوسًا من ' + w.towns[a.home].name
        log(w, v.id, text, v.at, 'news')
        milestone(w, v.at, text, 'spy')
      }
    } else if (a.state === 'exposed' && w.t >= a.until) arrest(w, a)
    else if (a.state === 'prison' && w.t >= a.until) reset(w, a)
  }
}
