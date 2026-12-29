import { profile } from './life'
import { candidates, descendants, strength } from './succession'
import { revoltPower } from './dynasty'
import { History } from './history'
import { preview } from './engine'
import { registry } from './intrigue'
import { initial, courts } from './model'
let watch = false,
  watchCrown = false
let pendingFrame = false,
  lastFrame = 0
let h = new History({ ...courts, espionage: true, lives: true, civic: true, finalAge: true }),
  speed = 0,
  last = performance.now(),
  debt = 0,
  selected = -1,
  times: number[] = [],
  stamp = '',
  actual = 0,
  rateAt = last,
  count = 0
function send() {
  pendingFrame = true
  lastFrame = performance.now()
  const w = h.w
  const { people, reigns, borders20, roads, rivers, terrain, trees, height, wet, ...world } = w
  const royals: Record<number, unknown> = {}
  const houses: Record<number, unknown> = {}
  const fronts: Record<number, unknown> = {}
  if (w.crowns)
    for (const t of w.towns) {
      const throne = t.throne
      if (throne) {
        const children = w.feuds ? descendants(w, throne.king).map((p) => p.id) : []
        const offers = w.feuds ? candidates(w, t) : []
        if (w.feuds) houses[t.id] = { children, offers, forces: t.crisis ? strength(w, t) : undefined }
        for (const i of [
          ...throne.line,
          throne.heir,
          people[throne.king].spouse,
          ...children,
          ...offers.map((c) => c.bride),
          ...(t.crisis?.princes ?? []),
          ...(w.weddings?.map((m) => m.bride) ?? []),
        ]) {
          if (i === undefined) continue
          const { name, hp, id, age, male, father, mother, spouse, home } = people[i]
          royals[id] = { id, name, hp, age, male, father, mother, spouse, home }
        }
      }
      if (t.revolt?.leader === t.id) {
        const { bloc, rebels, defense, connected } = revoltPower(w, t)
        fronts[t.id] = { rebels, defense, connected, bloc: bloc.map((v) => v.name) }
      }
    }
  const key = [w.seed, w.big, w.serial, w.version, Math.floor(w.t / 720)].join('/')
  const ground =
    stamp === key
      ? null
      : stamp && !w.saga
        ? { trees, roads }
        : { roads, rivers, terrain, trees, height, wet }
  stamp = key
  const figures = new Int32Array(people.length * 4)
  for (let i = 0; i < people.length; i++) {
    const p = people[i]
    figures.set(
      [
        p.hp ? p.at : -1,
        p.job,
        p.home,
        p.levy
          ? p.levy.side === 0
            ? -3
            : -4
          : p.duty === undefined
            ? (p.wallet?.lot?.n ?? p.cargo)
            : w.links[p.duty].pact?.war?.from === p.home
              ? -1
              : -2,
      ],
      i * 4,
    )
  }
  ;(self as unknown as Worker).postMessage(
    {
      kind: 'view',
      world,
      royals,
      houses,
      fronts,
      ground,
      figures,
      speed,
      selected,
      person: people[selected],
      current: h.current,
      branches: h.branches.map((b) => ({ start: b.start, end: b.end, name: b.name })),
      canUndo: h.active.orders.some((o) => o.t <= h.w.t),
      p95: [...times].sort((a, b) => a - b)[Math.floor(times.length * 0.95)] || 0,
      actual,
    },
    [figures.buffer],
  )
}
function save(auto = false) {
  postMessage({ kind: 'save', data: h.save(), auto })
}
onmessage = ({ data: m }) => {
  try {
    if (m.kind === 'ack') {
      pendingFrame = false
      return
    }
    const { id, t } = m
    switch (m.kind) {
      case 'worldbook': {
        speed = debt = 0
        const w = h.w
        postMessage({
          kind: 'worldbook',
          borders: m.tab === 8 ? w.borders20 : undefined,
          id,
          tab: m.tab,
          target: m.target,
          people: w.people.map((p) => ({
            id: p.id,
            name: p.name,
            home: p.home,
            hp: p.hp,
            age: p.age,
            job: p.job,
            eternal: p.eternal,
          })),
          reigns: w.reigns,
        })
        return
      }
      case 'bio':
        speed = debt = 0
        if (h.w.people[id]?.life) postMessage({ kind: 'bio', data: profile(h.w, id) })
        return
      case 'registry':
        speed = debt = 0
        send()
        postMessage({ kind: 'registry', screen: m.screen, id, book: registry(h.w) })
        return
      case 'watchCrown':
        watchCrown = !!m.enabled
        return
      case 'watch':
        watch = !!m.enabled
        return
      case 'speed':
        speed = m.speed
        debt = 0
        last = performance.now()
        break
      case 'select':
        selected = id
        break
      case 'advance':
        speed = 0
        h.advance(m.n)
        break
      case 'new':
        h = new History(m.config || initial)
        if (m.days) h.advance(m.days * 24)
        times = []
        stamp = ''
        speed = 0
        selected = -1
        break
      case 'save':
        save()
        return
      case 'export':
        postMessage({ kind: 'export', data: h.save() })
        return
      case 'load':
        h = History.load(m.data)
        stamp = ''
        selected = -1
        speed = 0
        break
      case 'jump':
        speed = 0
        h.jump(id, t)
        stamp = ''
        break
      case 'undo':
        speed = 0
        h.undo()
        stamp = ''
        break
      case 'fork':
        speed = 0
        h.fork(m.name)
        break
      case 'compare':
        speed = 0
        postMessage({ kind: 'compare', results: h.compare(id, m.other, t), t, other: m.other, id })
        break
      case 'preview':
        speed = 0
        postMessage({ kind: 'preview', ...preview(h.w, m.action) })
        break
      case 'act':
        h.apply(m.action)
        if (m.action.tool === 'council') postMessage({ kind: 'accepted' })
        stamp = ''
        break
      case 'demo': {
        speed = 0
        selected = -1
        stamp = ''
        h = new History()
        h.fork('الجسر المهدوم')
        h.apply({ tool: 'bridge', at: h.w.bridges[0] })
        h.advance(720)
        postMessage({ kind: 'compare', results: h.compare(0, 1, 720), t: 720, id: 0, other: 1 })
        break
      }
    }
    if (
      !m.linked &&
      ['demo', 'load', 'new', 'undo', 'fork', 'act', 'advance', 'jump', 'compare'].includes(m.kind)
    )
      save(true)
    send()
    if (m.kind === 'act' && m.action.tool === 'age' && m.action.op !== 'walk')
      postMessage({
        kind: 'screen',
        key: 'world:' + m.action.at + ':' + m.action.tab + ':' + m.action.target,
      })
    if (m.kind === 'act' && m.action.tool === 'policy')
      postMessage({
        kind: 'screen',
        key:
          m.action.decision === 'credit'
            ? 'bio:' + m.action.value
            : 'city:' +
              m.action.at +
              ':' +
              (['plan', 'release', 'deal'].includes(m.action.decision)
                ? 2
                : m.action.decision === 'build'
                  ? 1
                  : 0),
      })
    if (m.kind === 'act' && m.action.tool === 'spy')
      postMessage({ kind: 'screen', key: 'intel:' + m.action.at })
    if (m.kind === 'new' && m.screen) postMessage({ kind: 'screen', key: m.screen })
    if (m.kind === 'act' && m.action.tool === 'palace')
      postMessage({
        kind: 'registry',
        screen: 'desk',
        id: m.action.at,
        book: registry(h.w),
        notice: h.w.chronicle?.[0]?.text,
      })
    if (m.kind === 'act' && ['court', 'house'].includes(m.action.tool))
      postMessage({ kind: 'enacted', id: m.action.at, house: m.action.tool === 'house' })
  } catch (e) {
    postMessage({ kind: 'error', text: (e as Error).message })
  }
}
setInterval(() => {
  const now = performance.now()
  if (speed) {
    debt += (Math.min(now - last, 250) * speed) / 250
    let changed = false
    while (debt >= 1 && performance.now() - now < 25) {
      const t = performance.now()
      const previous = watch ? h.w.links.map((l) => l.pact?.battles) : null
      const seq = h.w.sequence
      h.advance(1)
      const change =
        watchCrown &&
        h.w.crowns &&
        h.w.chronicle?.find(
          (e) =>
            e.id > seq &&
            (e.icon === 'crown' ||
              e.icon === 'spy' ||
              e.icon === 'rings' ||
              e.icon === 'mask' ||
              e.icon === 'banner' ||
              e.text.startsWith('اغتيال ') ||
              e.text.startsWith('حرب أهلية') ||
              e.text.startsWith('تمرّد') ||
              e.text.startsWith('استقلال ')) &&
            !e.text.startsWith('أصبح '),
        )
      if (change) {
        speed = debt = 0
        send()
        postMessage({ kind: 'royalAlarm', text: change.text, at: change.at })
        save(true)
        break
      }
      if (previous && h.w.links.some((l, i) => l.pact?.battles !== (previous[i] ?? 0))) {
        speed = 0
        debt = 0
        send()
        postMessage({ kind: 'alarm' })
        save(true)
        break
      }
      times.push(performance.now() - t)
      if (times.length > 150) times.shift()
      debt--
      count++
      changed = true
      if (h.w.t % 240 === 0) save(true)
    }
    if (changed && !pendingFrame && now - lastFrame >= 32) send()
  }
  if (now - rateAt >= 1000) {
    actual = (count * 250) / (now - rateAt)
    count = 0
    rateAt = now
  }
  last = now
}, 12)
send()
