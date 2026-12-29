import { stateName, standing } from './realms'
import { type World, type Action, type Config, initial, tools, edicts, palaceMoves } from './model'
import { createWorld, act, step, snapshot, restore } from './engine'
export type Point = number[][] // Per town: population, grain, price, arrivals, net migration
export function measure(w: World): Point {
  return w.towns.map((v) => [v.pop, v.grain, v.price, v.received, v.net])
}
type Order = Action & { t: number }
export type Branch = {
  name: string
  start: number
  end: number
  orders: Order[]
  series: Point[]
  snaps: { t: number; n: number; data: string }[]
}
type Save = {
  version: number
  config: Config
  current: number
  t: number
  branches: Pick<Branch, 'name' | 'start' | 'end' | 'orders'>[]
}
function empty(name: string): Branch {
  return { name, start: 0, end: 0, orders: [], series: [], snaps: [] }
}
export class History {
  w: World
  current = 0
  branches: Branch[] = [empty('المسار الأصلي')]
  constructor(public config: Config = initial) {
    this.w = createWorld(config)
    this.active.series.push(measure(this.w))
    this.snap()
  }
  get active() {
    return this.branches[this.current]
  }
  snap() {
    const b = this.active
    const s = { t: this.w.t, n: b.orders.length, data: snapshot(this.w) }
    b.snaps = b.snaps.filter((a) => a.t !== s.t)
    b.snaps.push(s)
    if (b.snaps.length > 10) b.snaps.splice(1, 1)
  }
  advance(n: number) {
    const b = this.active
    for (let i = 0; i < n; i++) {
      step(this.w)
      const t = this.w.t
      if (t <= b.end) for (const o of b.orders) if (o.t === t) act(this.w, o)
      b.end = Math.max(t, b.end)
      if (t % 24 === 0) b.series[t / 24] = measure(this.w)
      if (t % 120 === 0) this.snap()
    }
  }
  jump(id: number, t: number) {
    if (!this.branches[id] || !Number.isInteger(t) || t < 0) throw Error('زمن غير صالح')
    this.current = id
    const b = this.active,
      s = b.snaps.filter((s) => s.t <= t).sort((a, b) => b.t - a.t)[0]
    this.w = s ? restore(s.data) : createWorld(this.config)
    for (const o of b.orders.slice(s?.n ?? 0)) if (o.t === this.w.t) act(this.w, o)
    if (!this.w.t) b.series[0] = measure(this.w)
    this.advance(t - this.w.t)
  }
  fork(name: string) {
    const t = this.w.t,
      b = this.active
    const next = {
      ...empty(name || 'مسار ' + (this.branches.length + 1)),
      start: t,
      end: t,
      orders: b.orders.filter((o) => o.t <= t),
      series: b.series.slice(0, Math.floor(t / 24) + 1),
    }
    this.current = this.branches.push(next) - 1
    this.snap()
  }
  undo() {
    const orders = this.active.orders.filter((o) => o.t <= this.w.t)
    const last = orders.pop()
    if (!last) throw Error('لا توجد تدخلات سابقة')
    const t = last.t
    this.current =
      this.branches.push({
        ...empty('قبل التدخل ' + (this.branches.length + 1)),
        start: t,
        end: t,
        orders,
      }) - 1
    this.jump(this.current, t)
  }
  apply(a: Action) {
    // Validate commands on a copy in the past, so rejected orders cannot create branches.
    if (this.w.t < this.active.end) {
      const candidate = restore(snapshot(this.w))
      act(candidate, a)
      this.fork('')
      this.w = candidate
    } else {
      this.snap()
      act(this.w, a)
    }
    this.active.orders.push({ ...a, t: this.w.t })
    if (this.w.t % 24 === 0) this.active.series[this.w.t / 24] = measure(this.w)
  }
  compare(i: number, j: number, t: number) {
    const back = this.current,
      now = this.w
    const results = [i, j].map((id) => {
      this.jump(id, t)
      return {
        name: this.active.name,
        value: measure(this.w),
        rulers: this.w.crowns
          ? this.w.towns.map((v) => {
              const t = this.w.towns[v.ruler!].throne
              return !standing(v)
                ? 'قيد التأسيس'
                : t
                  ? stateName(this.w, v) + ' • ' + this.w.people[t.king].name
                  : 'مستقلة'
            })
          : undefined,
        towns: this.w.towns.map(({ id, name, parent, ruler }) => ({ id, name, parent, ruler })),
        series: this.active.series.slice(0, Math.floor(t / 24) + 1),
        events: this.w.events.slice(0, 6),
      }
    })
    this.current = back
    this.w = now
    return results
  }
  save(): Save {
    return {
      version: this.config.finalAge
        ? 20
        : this.config.civic
          ? 11
          : this.config.lives
            ? 8
            : this.config.espionage
              ? 7
              : this.config.intrigue
                ? 6
                : this.config.feuds
                  ? 5
                  : this.config.crowns
                    ? 4
                    : this.config.realms
                      ? 3
                      : this.config.frontier
                        ? 2
                        : 1,
      config: this.config,
      current: this.current,
      t: this.w.t,
      branches: this.branches.map(({ orders, name, start, end }) => ({ orders, name, start, end })),
    }
  }
  static load(data: Save) {
    const invalid = () => {
      throw Error('ملف غير صالح أو إصدار غير مدعوم')
    }
    const integer = (x: number, max: number) => Number.isSafeInteger(x) && x >= 0 && x <= max
    if (
      ![1, 2, 3, 4, 5, 6, 7, 8, 11, 20].includes(data?.version) ||
      data.version >= 2 !== (data.config?.frontier === true) ||
      data.version >= 3 !== (data.config?.realms === true) ||
      data.version >= 4 !== (data.config?.crowns === true) ||
      data.version >= 5 !== (data.config?.feuds === true) ||
      (data.version === 20) !== (data.config?.finalAge === true) ||
      data.version >= 11 !== (data.config?.civic === true) ||
      data.version >= 8 !== (data.config?.lives === true) ||
      data.version >= 7 !== (data.config?.espionage === true) ||
      data.version >= 6 !== (data.config?.intrigue === true) ||
      typeof data.config?.seed !== 'string' ||
      data.config.seed.length > 80 ||
      typeof data.config.big !== 'boolean' ||
      !Array.isArray(data.branches) ||
      !integer(data.current, data.branches.length - 1) ||
      data.branches.length > 100 ||
      !integer(data.t, data.branches[data.current].end)
    )
      invalid()
    const h = new History({
      seed: data.config.seed,
      big: data.config.big,
      ...(data.version >= 2 ? { frontier: true } : {}),
      ...(data.version >= 3 ? { realms: true } : {}),
      ...(data.version >= 4 ? { crowns: true } : {}),
      ...(data.version >= 5 ? { feuds: true } : {}),
      ...(data.version >= 6 ? { intrigue: true } : {}),
      ...(data.version >= 7 ? { espionage: true } : {}),
      ...(data.version >= 8 ? { lives: true } : {}),
      ...(data.version >= 11 ? { civic: true } : {}),
      ...(data.version === 20 ? { finalAge: true } : {}),
    })
    h.branches = data.branches.map((b) => {
      if (
        !integer(b.start, b.end) ||
        !integer(b.end, 2000000) ||
        typeof b.name !== 'string' ||
        b.name.length > 80 ||
        !Array.isArray(b.orders) ||
        b.orders.length > 5000
      )
        invalid()
      let prev = 0
      for (const a of b.orders) {
        if (
          (a.tool === 'age'
            ? data.version !== 20 ||
              !integer(a.at, 15) ||
              !integer(a.tab, 8) ||
              !integer(a.n, 2000000) ||
              !integer(a.target, 2000000) ||
              typeof a.op !== 'string' ||
              a.op.length > 24
            : a.tool === 'policy'
              ? data.version < 11 ||
                !integer(a.at, 15) ||
                !integer(a.value, 2000000) ||
                !['ban', 'tax', 'tariff', 'build', 'plan', 'release', 'deal', 'credit'].includes(
                  a.decision,
                )
              : a.tool === 'council'
                ? data.version < 2 ||
                  !integer(a.at, data.version >= 3 ? 119 : 5) ||
                  !integer(a.from, data.version >= 3 ? 15 : 3) ||
                  !['alliance', 'peace', 'leave', 'aid', 'raid'].includes(a.decision)
                : a.tool === 'court'
                  ? data.version < 4 || !integer(a.at, 15) || !edicts.includes(a.decision)
                  : a.tool === 'spy'
                    ? data.version < 7 ||
                      !integer(a.at, 15) ||
                      !integer(a.agent, 31) ||
                      !integer(a.to, 15) ||
                      !['send', 'recall', 'arrest', 'release'].includes(a.decision)
                    : a.tool === 'palace'
                      ? data.version < 6 ||
                        !integer(a.at, 15) ||
                        !integer(a.to, 15) ||
                        !integer(a.target, 2000000) ||
                        !palaceMoves.includes(a.decision)
                      : a.tool === 'house'
                        ? data.version < 5 ||
                          !integer(a.at, 15) ||
                          !['wedding', 'mediate', 'loyalists', 'challenger'].includes(a.decision) ||
                          (a.decision === 'wedding' && !integer(a.bride!, 2000000))
                        : !Object.hasOwn(tools, a.tool)) ||
          a.tool === 'inspect' ||
          !integer(a.at, h.w.w * h.w.h - 1) ||
          !integer(a.t, b.end) ||
          a.t < prev
        )
          invalid()
        prev = a.t
      }
      return { ...empty(b.name), start: b.start, end: b.end, orders: b.orders }
    })
    h.jump(data.current, data.t)
    return h
  }
}
