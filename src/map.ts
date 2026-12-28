import {
  type World,
  type Config,
  type Town,
  initial,
  hash,
  rand,
  offset,
  around,
  clamp,
  bridgeSpan,
  dist,
  row,
} from './model'
// Height and humidity share the seed but use separate smooth noise fields.
function noise(seed: number, x: number, y: number) {
  const f = (a: number, b: number) => hash(seed + '_' + a + '_' + b + '~' + seed) / 4294967296
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j
  return (
    (1 - v) * (f(i, j) * (1 - u) + f(i + 1, j) * u) + v * (f(i, j + 1) * (1 - u) + f(i + 1, j + 1) * u)
  )
}
export function base(config: Config = initial) {
  const { big, seed } = config,
    W = big ? 192 : 64,
    H = big ? 128 : 40,
    N = W * H,
    k = hash(seed)
  const w: World = {
    ...config,
    w: W,
    h: H,
    rng: k,
    t: 0,
    rivers: [],
    terrain: [],
    height: [],
    wet: [],
    bridges: [],
    closed: [],
    roads: [],
    trees: [],
    towns: [],
    people: [],
    events: [],
    sequence: 0,
    links: [],
    zones: [],
    burn: [],
    ledger: [],
    version: 0,
    paths: 0,
    serial: 0,
  }
  const phase = seed === initial.seed ? 0 : rand(w) * 4
  for (let y = 0; y < H; y++) {
    const d = y - H / 2
    const center = Math.round(
      W / 2 +
        Math.sin(d * 0.244 + phase) * (big ? 10 : 3.6) +
        Math.sin(d * 0.44 + phase) * (big ? 4 : 1.25),
    )
    w.rivers.push(center)
    const wd = big ? 5 : 3
    for (let x = 0; x < W; x++) {
      const e = noise(k, x / 9, y / 7) * 0.75 + noise(k + 11, x / 4, y / 3) * 0.25,
        wet = noise(k + 1, x / 6, y / 6)
      const river = Math.abs(x - center) <= wd + (Math.cos(d * 0.53) < -0.15 ? 1 : 0)
      const ridge = big
        ? e > 0.76
        : (y < 5 + Math.sin(x * 0.38) * 2 || y > 36 + Math.cos(x * 0.35) * 2) && e > 0.27
      const coast = big && Math.min(x, y, W - x, H - y) < 6 * e
      w.terrain.push(river || coast ? 1 : ridge && Math.abs(x - center) > wd + 3 ? 2 : 0)
      w.height.push(river ? 0 : Math.round(8 + e * 35 + Math.min(25, Math.abs(x - center))))
      w.wet.push(Math.round(25 + wet * 60))
    }
  }
  for (const y of big ? [35, 64, 93] : [20]) w.bridges.push(y * W + w.rivers[y])
  const road = new Set<number>()
  const locs = config.frontier
    ? []
    : big
      ? [
          [62, 35],
          [130, 35],
          [62, 93],
          [130, 93],
        ]
      : [
          [17, 20],
          [47, 20],
        ]
  for (const [id, [x, y]] of locs.entries()) {
    const at = x + y * W,
      dir = id % 2 ? -1 : 1
    const off = (u: number, v: number) => offset(w, at, dir * u, v)
    for (const i of around(w, at, big ? 15 : 11)) if (w.terrain[i] === 2) w.terrain[i] = 0
    const sites = [
      [-4, -2],
      [4, -2],
      [-5, 2],
      [3, 3],
      [-1, 4],
      [6, 1],
      [-2, -4],
      [6, -4],
      [-7, -2],
      [-5, 5],
      [1, -5],
      [-8, 2],
      [5, 6],
      [-9, 5],
      [-7, -6],
      [8, 4],
      [-2, 8],
      [8, -7],
      [4, -8],
      [-5, -9],
      [-9, -7],
      [9, 7],
      [7, 9],
      [-8, 9],
    ]
      .map(([u, v]) => off(u, v))
      .filter((i) => w.terrain[i] === 0)
    const n = big ? 250 : 30
    const v: Town = {
      id,
      at,
      name: ['دار الشمس', 'عين النهر', 'الصفصاف', 'حصن الصخر'][id],
      field: off(-4, 6),
      forest: off(-9, -4),
      gate: off(4, 0),
      granary: off(1, 1),
      houses: sites.splice(0, big ? 17 : 6),
      sites,
      grain: n * (id % 2 ? 3 : 9),
      wood: 8,
      stone: 0,
      gear: 0,
      money: 100 * n,
      price: id % 2 ? 4 : 2,
      received: 0,
      pop: n,
      net: 0,
      harvest: 0,
      stock: [],
      pending: 0,
      build: 0,
      stage: 1,
      moist: 65,
      damage: 0,
      short: 0,
    }
    w.towns.push(v)
    for (let h = 0; h < id; h++)
      w.links.push({ a: h, b: id, trust: 45, status: 'تبادل تجاري', since: 0, why: 'اتفاق التأسيس' })
    // Meandering trunk road, with straight approaches to the bridges.
    const end = w.rivers[y]
    let prev = at
    function pave(p: number) {
      while (row(w, prev) !== row(w, p)) {
        road.add(prev)
        prev += Math.sign(p - prev) * W
      }
      while (prev !== p) {
        road.add(prev)
        prev += Math.sign(p - prev)
      }
      road.add(p)
    }
    for (let j = 0; j <= Math.abs(x - end); j++) pave(off(j, j >= 4 && j <= 8 ? (id % 2 ? -1 : 1) : 0))
    for (const [a, b] of [
      [-10, 0],
      [0, -8],
      [0, 8],
      [-5, 6],
      [5, -4],
      [-9, -4],
      [5, 6],
      [-5, -3],
    ]) {
      prev = at
      pave(off(0, b))
      pave(off(a, b))
    }
  }
  if (!config.frontier && big)
    for (const x of [62, 130]) for (let y = 35; y <= 93; y++) road.add(y * W + x)
  for (const b of w.bridges) for (const i of bridgeSpan(w, b)) road.add(i)
  w.roads = [...road].filter((i) => w.terrain[i] !== 1 || w.bridges.some((b) => row(w, b) === row(w, i)))
  for (const i of w.roads) if (w.terrain[i] === 2) w.terrain[i] = 0
  for (let i = 0; i < N; i++) {
    if (w.terrain[i] || road.has(i)) continue
    const d = Math.min(...w.towns.map((v) => dist(w, i, v.at)))
    const x = i % W,
      y = row(w, i)
    if (
      d < 10 ||
      w.towns.some((v) => Math.abs(x - (v.field % W)) <= 4 && Math.abs(row(w, v.field) - y) <= 2)
    )
      continue
    const forest = noise(k + 4, x / 5, y / 4)
    if (
      rand(w) <
      clamp(
        (forest - 0.36) * 1.25 + 0.11 + (x < 6 || x > W - 7 || y < 8 || y > H - 9 ? 0.23 : 0),
        0.035,
        0.94,
      )
    )
      w.trees.push(i)
  }
  for (const v of w.towns) if (!w.trees.includes(v.forest)) w.trees.push(v.forest)
  return w
}

// Reverse Dijkstra. Retain one route tree per popular destination and expand only as far as needed.
type Field = { cost: Int32Array; next: Int32Array; heap: number[]; done: Uint8Array }
type Cache = { stamp: string; weight: Uint8Array; fields: Map<number, Field> }
const caches = new WeakMap<World, Cache>()
function cache(w: World) {
  let c = caches.get(w)
  const stamp = w.serial + '-' + Math.floor(w.t / 720)
  if (!c || stamp !== c.stamp) {
    const weight = Uint8Array.from(w.terrain, (x) =>
      x ? 0 : 5 + (Math.floor(w.t / 720) % 4 === 3 ? 2 : 0),
    )
    for (const i of w.roads) weight[i] = 3
    for (const b of w.bridges) for (const i of bridgeSpan(w, b)) weight[i] = w.closed.includes(b) ? 0 : 3
    for (const z of w.zones) if (z.tool === 'flood') for (const i of flooded(w, z.at)) weight[i] = 0
    for (const i of w.burn) weight[i] = 0
    c = { stamp, weight, fields: new Map() }
    caches.set(w, c)
  }
  return c
}
export function flooded(w: World, at: number) {
  return around(w, at, 4).filter((i) => !w.terrain[i] && w.height[i] <= w.height[at] + 8)
}
export const canWalk = (w: World, i: number) => !!cache(w).weight[i]
export function nextStep(w: World, from: number, to: number) {
  if (from === to) return from
  const { weight, fields } = cache(w),
    n = weight.length
  if (!weight[to] || !weight[from]) return -1
  let f = fields.get(to)
  if (!f) {
    if (fields.size > 144) fields.delete(fields.keys().next().value!)
    f = {
      cost: new Int32Array(n).fill(2147483647),
      next: new Int32Array(n).fill(-1),
      heap: [to],
      done: new Uint8Array(n),
    }
    f.cost[to] = 0
    fields.set(to, f)
  }
  const { done, cost, heap, next } = f
  // Packed queue key gives stable cell-index tie breaking.
  while (heap.length && !done[from]) {
    const p = heap[0] % n,
      last = heap.pop()!
    if (heap.length) {
      let j = 0
      while (j * 2 + 1 < heap.length) {
        let k = j * 2 + 1
        if (k + 1 < heap.length && heap[k + 1] < heap[k]) k++
        if (heap[k] >= last) break
        heap[j] = heap[k]
        j = k
      }
      heap[j] = last
    }
    if (done[p]) continue
    done[p] = 1
    for (const q of [p - w.w, p - 1, p + 1, p + w.w]) {
      if (!weight[q] || done[q] || Math.abs((q % w.w) - (p % w.w)) > 1) continue
      const d = cost[p] + weight[p]
      if (d >= cost[q]) continue
      cost[q] = d
      next[q] = p
      const key = d * n + q
      let j = heap.length
      while (j && heap[(j - 1) >> 1] > key) {
        heap[j] = heap[(j - 1) >> 1]
        j = (j - 1) >> 1
      }
      heap[j] = key
    }
  }
  return next[from]
}
