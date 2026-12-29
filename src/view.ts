import { lord } from './realms'
import { territories, reach } from './territory'
import { CanvasRenderer, Container, Sprite, Texture } from 'pixi.js'
import { type World, type Tool, season, clamp, rand, around, dist, bridgeSpan, row } from './model'
import { xy, terrain, tile, ground } from './land'
import { person, cart, colors, surface, brush, iconCanvas } from './pixels'
import { flooded } from './map'
const pixels = new Map<string, HTMLCanvasElement>()
export function img(name: string) {
  if (!pixels.has(name)) pixels.set(name, iconCanvas(name))
  return pixels.get(name)!
}
export const root = document.querySelector<HTMLElement>('#map')!
const bg = document.querySelector<HTMLCanvasElement>('#ground')!
const fx = document.querySelector<HTMLCanvasElement>('#fx')!
const mini = document.querySelector<HTMLCanvasElement>('#mini')!
const layer = new Container()
const renderer = new CanvasRenderer()
let ready = false
renderer
  .init({
    canvas: document.querySelector<HTMLCanvasElement>('#people')!,
    backgroundAlpha: 0,
    roundPixels: true,
    width: root.clientWidth,
    height: root.clientHeight,
  })
  .then(() => {
    ready = true
  })
const textures = new Map<number, Texture>()
const figures: Sprite[] = []
function getTex(key: number) {
  if (!textures.has(key)) {
    const c = surface(40, 28)
    if (key === 1000) cart(c, 19, 24)
    else person(c, 20, 24, Math.floor(key / 10), key % 10)
    const t = Texture.from(c.canvas)
    t.source.scaleMode = 'nearest'
    textures.set(key, t)
  }
  return textures.get(key)!
}
export const camera = {
  x: 512,
  y: 320,
  z: 1,
  select: -1,
  focus: -1,
  track: false,
  area: [] as number[],
  tool: 'inspect' as Tool,
  hover: -1,
  overlay: '',
  borders: true,
  reduced: matchMedia('(prefers-reduced-motion:reduce)').matches,
  fps: 0,
}
let w: World,
  land: HTMLCanvasElement,
  positions: Int32Array = new Int32Array(),
  old: Int32Array = new Int32Array(),
  at = 0,
  duration = 0,
  cx = 0,
  cy = 0,
  baseZoom = 1
let baseMap: HTMLCanvasElement,
  bKey = ''
let groundKey = '',
  changed = true,
  force = true,
  minimap: HTMLCanvasElement
const spots: { x: number; y: number; id: number }[] = []
export function position(e: PointerEvent | WheelEvent) {
  const { left, top } = root.getBoundingClientRect()
  const u = Math.floor((e.clientX - left - cx) / camera.z / tile),
    v = Math.floor((e.clientY - top - cy) / camera.z / tile)
  return !w || u < 0 || v < 0 || u >= w.w || v >= w.h ? -1 : v * w.w + u
}
export function actorAt(e: PointerEvent) {
  const x = (e.clientX - cx) / camera.z,
    y = (e.clientY - root.getBoundingClientRect().top - cy) / camera.z
  let best = -1,
    d = Math.max(9, 13 / camera.z)
  for (const p of spots) {
    const n = Math.hypot(x - p.x, y - p.y + 6) - (positions[p.id * 4 + 3] ? 6 : 0)
    if (n < d) {
      best = p.id
      d = n
    }
  }
  return best
}
function zoomBase() {
  return Math.max(root.clientWidth / (w.w * 16), root.clientHeight / (w.h * 16))
}
export function home() {
  if (!w) return
  camera.track = false
  baseZoom = zoomBase()
  camera.z = w.big
    ? Math.max(baseZoom, Math.min(root.clientHeight / 1440, root.clientWidth / 1700))
    : Math.max(baseZoom, Math.min(1.9, root.clientWidth / 935))
  if (w.realms && !w.big && w.towns.length > 4) camera.z = baseZoom
  camera.x = w.w * 8 + 5
  camera.y = w.h * 8 + (w.big ? 60 : 5)
  if (root.clientWidth < 621) {
    if (w.big) {
      camera.x = 62 * 16
      camera.y = 35 * 16
      camera.z = 0.84
    } else {
      camera.x = 390
      camera.z = Math.min(baseZoom, 1.07)
    }
  }
  if (w.frontier && root.clientWidth < 621) {
    ;[camera.x, camera.y] = xy(w, w.towns[0].at)
    camera.z = Math.max(0.78, camera.z * 0.81)
  }
  changed = true
}
export function center(i: number) {
  if (i < 0 || !w) return
  ;[camera.x, camera.y] = xy(w, i)
  changed = true
}
export function zoom(f: number, px = root.clientWidth / 2, py = root.clientHeight / 2) {
  const z = camera.z
  camera.z = clamp(
    z * f,
    root.clientWidth < 621
      ? Math.min(baseZoom, 0.58)
      : Math.min(baseZoom, Math.max(0.5, root.clientWidth / (w.w * 16))),
    Math.max(5, baseZoom * 2),
  )
  camera.x += (px - root.clientWidth / 2) * (1 / z - 1 / camera.z)
  camera.y += (py - root.clientHeight / 2) * (1 / z - 1 / camera.z)
  changed = true
}
export function pan(x: number, y: number) {
  camera.track = false
  camera.x -= x / camera.z
  camera.y -= y / camera.z
  changed = true
}
let owners = new Int16Array(0),
  borderKey = '',
  territoryLayer: HTMLCanvasElement | undefined
export const rulerAt = (i: number) => owners[i] ?? -1
export function toggleBorders() {
  camera.borders = !camera.borders
  buildMini()
  changed = true
}
function paintBorders() {
  const signature = [
    w.seed,
    w.big,
    w.realms,
    ...w.towns.map((v) => [v.at, lord(v), reach(w, v), v.houses.length]),
  ].join('/')
  if (borderKey === signature) return
  borderKey = signature
  owners = territories(w)
  if (!w.realms || !owners.some((id) => id >= 0)) {
    territoryLayer = undefined
    return
  }
  const ctx = surface(w.w * tile, w.h * tile)
  const outlines = w.towns.map(() => new Path2D())
  for (let i = 0; i < owners.length; i++) {
    const id = owners[i]
    if (id < 0) continue
    const x = (i % w.w) * tile,
      y = row(w, i) * tile
    ctx.fillStyle = colors[id] + '21'
    ctx.fillRect(x, y, tile, tile)
    const path = outlines[id]
    const edge = (ax: number, ay: number, bx: number, by: number) => {
      path.moveTo(x + ax, y + ay)
      path.lineTo(x + bx, y + by)
    }
    if (i % w.w === 0 || owners[i - 1] !== id) edge(2, 0, 2, tile)
    if (i % w.w === w.w - 1 || owners[i + 1] !== id) edge(tile - 2, 0, tile - 2, tile)
    if (owners[i - w.w] !== id) edge(0, 2, tile, 2)
    if (owners[i + w.w] !== id) edge(0, tile - 2, tile, tile - 2)
  }
  ctx.lineCap = 'square'
  for (const width of [5, 3])
    outlines.forEach((path, id) => {
      ctx.lineWidth = width
      ctx.strokeStyle = width === 5 ? '#131624bb' : colors[id]
      ctx.stroke(path)
    })
  territoryLayer = ctx.canvas
}
function buildMini() {
  const c = surface(w.w, w.h),
    { box: b } = brush(c)
  for (let i = 0; i < w.terrain.length; i++)
    b(i % w.w, row(w, i), 1, 1, ['#99bb4c', '#3297c8', '#9a9485'][w.terrain[i]])
  for (const i of w.trees) b(i % w.w, row(w, i), 1, 1, '#317244')
  for (const i of w.roads) b(i % w.w, row(w, i), 1, 1, '#dfbd7a')
  if (camera.borders && w.realms)
    for (let i = 0; i < owners.length; i++)
      if (owners[i] >= 0) b(i % w.w, row(w, i), 1, 1, colors[owners[i]] + 'a8')
  for (const v of w.towns) {
    const u = v.at % w.w,
      y = row(w, v.at)
    b(u - 2, y - 2, 5, 5, '#242738')
    b(u - 1, y - 1, 3, 3, colors[lord(v)])
  }
  minimap = c.canvas
}
mini.onclick = (e) => {
  const r = mini.getBoundingClientRect()
  camera.x = ((e.clientX - r.left) / r.width) * w.w * 16
  camera.y = ((e.clientY - r.top) / r.height) * w.h * 16
  camera.track = false
  changed = true
}
export function setView(world: World, fig: Int32Array, speed: number, reset: boolean) {
  const diff = world.t - (w?.t || 0)
  w = world
  old = positions
  positions = fig
  at = performance.now()
  duration = diff > 0 && speed ? Math.min(250, (250 * diff) / speed) : 0
  if (reset || !land) {
    home()
    groundKey = ''
    force = true
  }
  const key = [
    w.seed,
    w.big,
    w.frontier,
    w.towns.map((v) => [v.at, v.colony?.phase, v.houses.length, v.colony?.fort, lord(v), reach(w, v)]),
    w.serial,
    season(w),
    w.closed,
    w.h,
    w.version,
    w.trees[0],
    w.trees.at(-1),
    w.trees.length,
  ].join(':')
  if (groundKey !== key || force) {
    const id = [
      w.seed,
      w.big,
      w.frontier,
      w.saga?.terrainKey,
      w.roads.length,
      w.towns.map((v) => (v.colony && v.colony.phase >= 5 ? v.field : 0)),
      season(w),
    ].join('/')
    if (bKey !== id) {
      baseMap = ground(w)
      bKey = id
      land = terrain(w, baseMap)
    } else land = terrain(w, baseMap, land)
    paintBorders()
    buildMini()
    groundKey = key
    changed = true
    force = false
  }
  if (camera.track && camera.select !== -1) center(fig[camera.select * 4])
}
function background(W: number, H: number) {
  const z = camera.z
  const x = Math.min(W / 2 / z, w.w * 8),
    y = Math.min(H / 2 / z, w.h * 8)
  camera.x = clamp(camera.x, x, w.w * 16 - x)
  camera.y = clamp(camera.y, y, w.h * 16 - y)
  cx = Math.round(W / 2 - camera.x * z)
  cy = Math.round(H / 2 - camera.y * z)
  const c = bg.getContext('2d')!
  c.imageSmoothingEnabled = false
  c.fillStyle = '#15222c'
  c.fillRect(0, 0, W, H)
  // Extend the scenery past the map edges for tall screens.
  if (cy > 0) {
    for (let i = 1; i <= Math.ceil(cy / (land.height * z)); i++) {
      c.save()
      c.translate(cx, cy - (i - 1) * land.height * z)
      c.scale(1, -1)
      c.drawImage(baseMap, 0, 0, land.width * z, land.height * z)
      c.restore()
      c.save()
      c.translate(cx, cy + (i + 1) * land.height * z)
      c.scale(1, -1)
      c.drawImage(baseMap, 0, 0, land.width * z, land.height * z)
      c.restore()
    }
    c.fillStyle = '#13253966'
    c.fillRect(0, 0, W, cy)
    c.fillRect(0, H - cy, W, cy)
  }
  c.drawImage(land, cx, cy, land.width * z, land.height * z)
  if (camera.borders && territoryLayer)
    c.drawImage(territoryLayer, cx, cy, land.width * z, land.height * z)
  const m = mini.getContext('2d')!
  m.imageSmoothingEnabled = false
  m.drawImage(minimap, 0, 0, mini.width, mini.height)
  m.lineWidth = 3
  m.strokeStyle = '#ffffc6'
  m.strokeRect(
    (-cx / (land.width * z)) * mini.width + 2,
    (-cy / (land.height * z)) * mini.height + 2,
    (mini.width * W) / land.width / z - 4,
    (mini.height * H) / land.height / z - 4,
  )
  const head = root.getBoundingClientRect().top
  const obstacles = ['log', 'clock', 'camera', 'miniframe', 'dock', 'worldTitle'].map((id) => {
    const b = document.getElementById(id)!.getBoundingClientRect()
    return { left: b.left, top: b.top - head, right: b.right, bottom: b.bottom - head }
  })
  const labels = w.towns.map((v) => {
    const el = document.getElementById('town' + v.id)!
    return { v, el, h: el.offsetHeight, width: el.offsetWidth }
  })
  for (const { v, el, h, width } of labels) {
    const [u, t] = xy(w, v.at)
    const x = cx + u * z,
      y = cy + t * z
    const margin = width / 2 + 6
    const left = x > 0 && x < W ? clamp(x, margin, W - margin) : x
    const above = y - (v.colony && v.colony.phase < 9 ? 46 : 58) * z
    const below = y + Math.max(18, 18 * z) + h
    const fits = (pos: number) =>
      pos > h + 4 &&
      pos < H - 5 &&
      !obstacles.some(
        (b) =>
          left + margin > b.left && left - margin < b.right && pos + 6 > b.top && pos - h - 5 < b.bottom,
      )
    const flip = w.realms && !fits(above) && fits(below)
    const pos = flip ? below : above
    el.classList.toggle('below', flip)
    el.style.left = left + 'px'
    el.style.top = pos + 'px'
    el.style.setProperty('--pointer', clamp(x - left, 12 - margin, margin - 12) + 'px')
    obstacles.push({ left: left - margin, right: left + margin, top: pos - h, bottom: pos + 20 })
  }
}
new ResizeObserver(() => {
  changed = true
}).observe(document.getElementById('log')!)
function repaint(now: number) {
  if (!w || !land || !ready) return
  const W = root.clientWidth,
    H = root.clientHeight,
    z = camera.z
  // Zoomed-out worlds use a smaller pixel buffer for moving sprites.
  const resolution = z < 0.8 ? 0.66 : 1
  const pw = Math.round(W * resolution),
    ph = Math.round(H * resolution)
  if (bg.width !== W || bg.height !== H || fx.width !== pw) {
    bg.width = W
    bg.height = H
    fx.width = pw
    fx.height = ph
    renderer.resize(pw, ph)
    for (const name of ['fx', 'people']) {
      const el = document.getElementById(name)!
      el.style.width = W + 'px'
      el.style.height = H + 'px'
    }
    changed = true
  }
  if (changed) {
    background(W, H)
    changed = false
  }
  const c = fx.getContext('2d')!
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, W, H)
  c.setTransform(z * resolution, 0, 0, z * resolution, cx * resolution, cy * resolution)
  c.imageSmoothingEnabled = false
  const { box: b, oval: o, line: l } = brush(c)
  const motion = camera.reduced ? 0 : now
  const a = duration && !camera.reduced ? clamp((now - at) / duration, 0, 1) : 1
  spots.length = 0
  layer.position.set(cx * resolution, cy * resolution)
  layer.scale.set(z * resolution)
  let num = 0
  // The overlay sits below people so construction never hides a worker.
  if (w.civic)
    for (const v of w.towns) {
      const town = v.city
      if (!town) continue
      const ink = '#243137',
        stone = '#e5caa1',
        roof = colors[lord(v)] ?? '#aa553d'
      for (const s of town.sites) {
        const [x, y] = xy(w, s.at),
          k = s.kind
        if (k === 19 && w.terrain[s.at] === 1) continue
        if (k === 15 || k === 6) {
          b(x - 8, y - 3, 16, 6, ink)
          b(x - 8, y - 2, 16, 4, k === 15 ? '#50b6de' : '#cfb580')
          for (const i of [-5, 1, 6]) b(x + i, y - 2, 1, 4, '#f3de98')
          continue
        }
        o(x, y + 4, 9, 3, '#27342370')
        if (k === 10 || k === 11) {
          for (let i = -8; i < 9; i += 4) b(x + i, y - 3, 3, 8, '#965634')
          b(x - 8, y - 3, 16, 2, ink)
          b(x - 1, y - 13, 2, 11, ink)
          for (let i = 0; i < 6; i++) b(x + 1, y - 12 + i, 1 + i, 1, '#fff3c7')
          continue
        }
        const h = [5, 8, 17, 20].includes(k) ? 16 : 10
        b(x - 7, y + 5 - h, 15, h, ink)
        b(x - 6, y + 6 - h, 13, h - 2, k === 9 || k === 1 ? '#ae7451' : stone)
        b(x + 3, y + 6 - h, 4, h - 2, '#a07c64')
        b(x - 2, y - 1, 4, 6, ink)
        if ([5, 8, 14].includes(k)) {
          b(x - 8, y + 3 - h, 17, 4, ink)
          for (let i = -7; i <= 6; i += 5) b(x + i, y + 1 - h, 3, 5, '#c6c7b8')
        } else {
          for (let i = 0; i < 6; i++) {
            b(x - 8 + i, y + 6 - h - i, 17 - 2 * i, 1, ink)
            b(x - 7 + i, y + 5 - h - i, 15 - 2 * i, 1, k === 20 ? '#ffce60' : roof)
          }
        }
        if (k === 0)
          for (let i = 0; i < 5; i++) b(x - 7 + i * 3, y - 4, 3, 4, i % 2 ? '#de7454' : '#ffe3a3')
        else if (k === 4) {
          b(x - 1, y - 7, 3, 6, '#c53732')
          b(x - 3, y - 5, 7, 2, '#c53732')
        } else if (k === 9 || k === 1) {
          b(x + 3, y - 14, 4, 10, ink)
          o(x + 5, y - 16 - (Math.floor(motion / 300) % 4), 3, 2, '#ebead595')
        } else for (const i of [-5, 4]) b(x + i, y + 8 - h, 2, 3, '#584d48')
        if (k === 17 || k === 20) b(x, y - h - 6, 2, 7, '#ffd66c')
      }
      if (town.project) {
        const s = town.project,
          [x, y] = xy(w, s.at)
        for (const i of [-7, 0, 7]) b(x + i, y - 10, 2, 15, '#75442e')
        for (let i = 0; i <= (s.done / s.need) * 3; i++) b(x - 8, y + 3 - i * 4, 18, 2, '#e3b674')
        b(x - 9, y + 6, 19, 4, ink)
        b(x - 8, y + 7, (17 * s.done) / s.need, 2, '#96e297')
      }
    }
  const kings = new Set(w.towns.map((t) => t.throne?.king))
  const density = new Map<number, number>()
  for (let i = 0; i < positions.length; i += 4) {
    const p = positions[i],
      id = i / 4
    if (p < 0) continue
    const crowd = density.get(p) ?? 0
    if (
      (w.big || w.frontier) &&
      crowd >= (z < 1 ? 2 : 6) &&
      positions[i + 3] === 0 &&
      !kings.has(id) &&
      id !== camera.select
    )
      continue
    density.set(p, crowd + 1)
    const [x, y] = xy(w, p)
    if (x * z + cx < -50 || x * z + cx > W + 50 || y * z + cy < -50 || y * z + cy > H + 50) continue
    const back = old[i],
      move = back >= 0 && dist(w, p, back) === 1 && a < 1
    const dx = move ? ((back % w.w) - (p % w.w)) * 16 * (1 - a) : 0,
      dy = move ? (row(w, back) - row(w, p)) * 16 * (1 - a) : 0
    const cargo = positions[i + 3] > 0
    const px = Math.round(x + dx + (cargo ? 0 : ((id * 31) % 23) - 11)),
      py = Math.round(
        y + dy + (cargo ? 0 : ((id * 33) % 19) - 1) + (move ? Math.sin(a * Math.PI) * 2 : 0),
      )
    if (!figures[num]) {
      const s = new Sprite()
      layer.addChild(s)
      figures.push(s)
    }
    const s = figures[num++]
    s.visible = true
    s.texture = getTex(cargo ? 1000 : lord(w.towns[positions[i + 2]]) * 10 + positions[i + 1])
    s.position.set(px - 20, py - 24)
    spots.push({ x: px, y: py, id })
    if (kings.has(id)) {
      c.drawImage(img('crown'), px - 10, py - 41, 20, 20)
    }
    if (positions[i + 3] < 0) {
      const badge = positions[i + 3]
      if (badge <= -3) b(px - 9, py - 32, 18, 18, badge === -3 ? '#9a6a1b' : '#196681')
      c.drawImage(img(badge === -1 || badge === -4 ? 'swords' : 'shield'), px - 7, py - 30, 14, 14)
    }
    if (camera.select === id || cargo) {
      const h = py - (cargo ? 30 : 23) + Math.round(Math.sin(motion * 0.004) * 2)
      for (let t = 0; t < 5; t++) b(px - 5 + t, h + t, 11 - t * 2, 1, t === 4 ? '#563022' : '#ffde4c')
    }
  }
  for (; num < figures.length; num++) figures[num].visible = false
  renderer.render(layer)
  const g = { rng: 387 }
  for (let j = 0; j < 80; j++) {
    const y = Math.floor(rand(g) * w.h * 16 + motion * 0.01) % (w.h * 16),
      x = w.rivers[Math.floor(y / 16)] * 16 + 8 + Math.round(rand(g) * 64) - 32
    b(x, y, Math.round(3 + Math.sin(motion * 0.004 + j) * 3), 1, '#aff6ffb0')
  }
  for (const a of w.agents ?? []) {
    if (a.state === 'idle') continue
    const [x, y] = xy(w, a.at)
    const left = x + (a.home % 2 ? 17 : -42) / z
    c.drawImage(img(a.state === 'prison' ? 'shield' : 'spy'), left, y - 23 / z, 26 / z, 26 / z)
    b(left, y + 3 / z, 26 / z, 3 / z, a.state === 'exposed' ? '#ff5858' : colors[a.home])
  }
  for (const s of w.schemes ?? []) {
    const [x, y] = xy(w, w.towns[s.from].at),
      [u, t] = xy(w, w.towns[s.to].at)
    const lift = s.from < s.to ? -90 : 90
    c.save()
    c.lineWidth = 3 / z
    c.strokeStyle = '#d7a5ff'
    c.setLineDash([5 / z, 5 / z])
    c.lineDashOffset = -motion / 95
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo((x + u) / 2, (y + t) / 2 + lift / z, u, t)
    c.stroke()
    c.restore()
    c.drawImage(img('mask'), (x + u) / 2 - 16 / z, (y + t) / 2 + (lift / 2 - 16) / z, 32 / z, 32 / z)
  }
  for (const m of w.weddings ?? []) {
    const [x, y] = xy(w, w.towns[m.from].at),
      [u, t] = xy(w, w.towns[m.to].at)
    c.save()
    c.strokeStyle = '#fff2a5'
    c.lineWidth = 2.5 / z
    c.setLineDash([6 / z, 4 / z])
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo((x + u) / 2, (y + t) / 2 - 42 / z, u, t)
    c.stroke()
    c.restore()
    c.drawImage(img('rings'), (x + u) / 2 - 17 / z, (y + t) / 2 - 38 / z, 34 / z, 34 / z)
  }
  for (const root of w.towns) {
    const struggle = root.crisis
    if (!struggle) continue
    const [x, y] = xy(w, struggle.front)
    for (const a of struggle.patrons ?? []) {
      const [u, t] = xy(w, w.towns[a.from].at)
      c.save()
      c.strokeStyle = a.side ? '#73fff3' : '#fff199'
      c.lineWidth = 4 / z
      c.setLineDash([3 / z, 5 / z])
      c.lineDashOffset = -motion / 80
      c.beginPath()
      c.moveTo(u, t)
      c.lineTo(x, y)
      c.stroke()
      c.restore()
      c.drawImage(img('banner'), (x + u) / 2 - 16 / z, (y + t) / 2 - 22 / z, 32 / z, 32 / z)
    }
    for (const v of w.towns)
      if (lord(v) === root.id && v.pop) {
        const [u, t] = xy(w, v.at)
        c.save()
        c.strokeStyle = struggle.rebels.includes(v.id) ? '#69e7ff' : '#ffd26b'
        c.lineWidth = 3 / z
        c.setLineDash([7 / z, 5 / z])
        c.lineDashOffset = -motion / 80
        c.beginPath()
        c.moveTo(u, t)
        c.lineTo(x, y)
        c.stroke()
        c.restore()
      }
    c.drawImage(
      img(struggle.phase === 'battle' ? 'swords' : 'crown'),
      x - 16 / z,
      y - 42 / z,
      32 / z,
      32 / z,
    )
  }
  for (const lnk of w.links) {
    if (lnk.pact?.royal) continue
    const war = lnk.pact?.war
    if (!war && camera.overlay !== 'diplomacy') continue
    if (
      !war &&
      (lnk.status === 'حياد' ||
        lnk.status === 'راية واحدة' ||
        (w.towns.length > 6 && !['تحالف', 'حظر'].includes(lnk.status)))
    )
      continue
    const [x, y] = xy(w, w.towns[war?.from ?? lnk.a].at),
      [a, d] = xy(w, w.towns[war?.to ?? lnk.b].at)
    c.save()
    c.strokeStyle = war
      ? '#fb533c'
      : lnk.status === 'تحالف'
        ? '#55ebff'
        : lnk.status === 'حظر'
          ? '#ff893c'
          : '#f8e291'
    c.lineWidth = 2.5 / z
    c.setLineDash([8 / z, 5 / z])
    c.lineDashOffset = -motion / 90
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(a, d)
    c.stroke()
    c.restore()
    if (war || lnk.status === 'تحالف')
      c.drawImage(
        img(war ? 'swords' : 'shield'),
        (x + a) / 2 - 12 / z,
        (y + d) / 2 - 12 / z,
        24 / z,
        24 / z,
      )
  }
  for (const v of w.towns) {
    const colony = v.colony
    if (v.revolt) {
      const [x, y] = xy(w, v.at)
      c.save()
      c.lineWidth = 3 / z
      c.strokeStyle = '#ffc078'
      c.setLineDash([10 / z, 5 / z])
      c.lineDashOffset = -motion / 70
      c.beginPath()
      c.ellipse(x, y - 8, 42, 26, 0, 0, Math.PI * 2)
      c.stroke()
      c.drawImage(img('swords'), x - 15 / z, y - 36 / z, 30 / z, 30 / z)
      c.restore()
    }
    if (colony && colony.phase < 9) {
      const [xx, yy] = xy(w, colony.target)
      if (colony.phase === 1) {
        const [u, t] = xy(w, colony.origin)
        c.save()
        c.strokeStyle = '#ffe493'
        c.lineWidth = 2 / z
        c.setLineDash([4, 5])
        c.lineDashOffset = -motion / 90
        c.beginPath()
        c.moveTo(u, t)
        c.lineTo(xx, yy)
        c.stroke()
        c.restore()
      }
      if (colony.cost) {
        for (const k of [-11, 9]) {
          b(xx + k, yy - 16, 3, 17, '#75442a')
          b(xx + k, yy - 16, 1, 16, '#ffc479')
        }
        l(xx - 10, yy - 15, xx + 11, yy - 2, '#ad7036', 2)
        l(xx + 10, yy - 15, xx - 10, yy - 2, '#e7ad62', 2)
        b(xx - 15, yy + 5, 31, 5, '#1e2232')
        b(xx - 14, yy + 6, Math.round((29 * colony.progress) / colony.cost), 3, '#ffd15b')
      }
      if (colony.phase < 5) continue
    }
    const [x, y] = xy(w, v.field)
    const u = x + 52,
      h = y - 18
    for (let j = 0; j < 4; j++) {
      const angle = motion * 0.00045 + j * Math.PI * 0.5
      const dx = Math.sin(angle),
        dy = Math.cos(angle)
      l(u, h, u + dx * 17, h + dy * 17, '#653d25', 2)
      for (let k = 5; k < 17; k++) {
        l(
          u + dx * k,
          h + dy * k,
          u + dx * k + dy * 4,
          h + dy * k - dx * 4,
          k % 4 === 0 ? '#956238' : '#fff6cb',
        )
      }
    }
    o(u, h, 2, 2, '#68381f')
    for (let j = 0; j < Math.min(3, v.houses.length); j++) {
      const [xx, yy] = xy(w, v.houses[j])
      const t = (motion * 0.01 + j * 9) % 24
      o(xx + 7 + t * 0.4, yy - 25 - t, 2, 2, 'rgba(250,246,213,' + (0.66 - t * 0.027) + ')')
    }
    if (camera.overlay === 'wet') {
      b(x - 50, y - 20, 99, 38, 'rgba(40,133,240,' + v.moist / 130 + ')')
    }
    if (v.build && v.sites.length) {
      const [xx, yy] = xy(w, v.sites[0])
      b(xx - 9, yy - 2, 18, 4, '#44322a')
      b(xx - 8, yy - 1, v.build, 2, '#ffc54a')
    }
  }
  for (const z of w.zones) {
    if (z.tool === 'fire') continue
    const area = z.tool === 'flood' ? flooded(w, z.at) : around(w, z.at, 5)
    for (const i of area) {
      const [x, y] = xy(w, i)
      b(
        x - 8,
        y - 8,
        16,
        16,
        z.tool === 'dry' ? '#de6e2775' : z.tool === 'rain' ? '#277ccc40' : '#1288dabc',
      )
      if (z.tool === 'rain') {
        const dy = ((motion * 0.06 + i * 3) % 18) - 9
        l(x, y + dy, x - 2, y + dy + 4, '#c0f7ff', 1)
      }
    }
  }
  for (const i of w.burn) {
    const [x, y] = xy(w, i)
    c.drawImage(img('fire'), x - 12, y - 18 + Math.round(Math.sin(i + motion * 0.01) * 2))
  }
  for (const i of w.closed) {
    const [x, y] = xy(w, i)
    c.drawImage(img('bridge'), x - 12, y - 12)
    l(x - 9, y - 9, x + 9, y + 9, '#ff6253', 2)
  }
  if (w.saga) {
    const s = w.saga
    for (const a of s.animals) {
      const [x, y] = xy(w, a.at)
      const fur = ['#bc7848', '#fff3d1', '#535565'][a.kind]
      o(x, y, 5, 3, '#372f2e')
      b(x - 4, y - 3, 8, 5, fur)
      b(x + 2, y - 5, 4, 4, fur)
      b(x + 5, y - 4, 1, 1, '#111')
      b(x - 3, y + 2, 1, 2, '#372f2e')
      b(x + 3, y + 2, 1, 2, '#372f2e')
      if (!a.kind) {
        b(x + 2, y - 8, 1, 4, '#52372a')
        b(x + 5, y - 8, 1, 4, '#52372a')
      }
    }
    for (const r of s.ruins) {
      const [x, y] = xy(w, r.at)
      for (let i = -6; i < 7; i += 4) b(x + i, y - ((i + 9) % 7), 3, 8, '#827864')
      b(x - 8, y + 4, 16, 3, '#534c41')
    }
    for (const v of w.towns) {
      const [x, y] = xy(w, v.at),
        n = v.nation
      if (!n || !v.pop) continue
      if (n.temple) {
        b(x - 24, y + 4, 13, 8, '#f1d7a5')
        for (let i = 0; i < 7; i++) b(x - 24 + i, y + 4 - i, 13 - 2 * i, 1, '#885195')
      }
      if (s.heroes.some((h) => h.v === v.id && h.monument)) {
        b(x + 16, y, 7, 11, '#9db3bc')
        b(x + 13, y + 10, 13, 3, '#615c5e')
        o(x + 19, y - 2, 3, 4, '#d0dbd8')
      }
      const data: Record<string, string> = {
        health: 'مرضى ' + n.sick,
        science: 'عصر ' + (n.era + 1),
        culture: 'نفوذ ' + n.influence,
        economy: v.money + ' ذهب',
        people: v.pop + ' نسمة',
        defense: 'حصون ' + v.colony?.fort,
        spy: 'عملاء ' + n.spies,
      }
      if (data[camera.overlay]) {
        c.save()
        c.translate(x, y + 36 / z)
        c.scale(1 / z, 1 / z)
        c.fillStyle = '#102030ee'
        c.fillRect(-45, -14, 90, 23)
        c.font = 'bold 12px sans-serif'
        c.textAlign = 'center'
        c.fillStyle = '#ffdfa2'
        c.fillText(data[camera.overlay], 0, 1)
        c.restore()
      }
    }
    for (const h of s.hazards) {
      const [x, y] = xy(w, h.at)
      c.strokeStyle = h.kind === 8 ? '#c4f466' : '#ff8559'
      c.lineWidth = 2 / z
      c.beginPath()
      c.arc(x, y, 45 + Math.sin(motion / 300) * 5, 0, Math.PI * 2)
      c.stroke()
    }
    if (w.t % 24 < 5 || w.t % 24 >= 20) {
      b(0, 0, w.w * 16, w.h * 16, '#0a1b473e')
      for (const v of w.towns)
        for (const a of v.houses) {
          const [x, y] = xy(w, a)
          b(x - 3, y - 4, 3, 3, '#ffdf82')
        }
    }
    if (s.cold > w.t || season(w) === 3)
      for (let i = 0; i < 130; i++)
        b((i * 73 + motion / 92) % (w.w * 16), (i * 51 + motion / 33) % (w.h * 16), 2, 2, '#ffffffbb')
  }
  if (camera.overlay === 'roads')
    for (const i of w.roads) {
      const [x, y] = xy(w, i)
      b(x - 5, y - 5, 10, 10, '#ffe06bb5')
    }
  const area = camera.area.length
    ? camera.area
    : camera.hover < 0 || camera.tool === 'inspect'
      ? []
      : camera.tool === 'bridge'
        ? bridgeSpan(
            w,
            w.bridges.reduce((a, b) => (dist(w, camera.hover, a) < dist(w, camera.hover, b) ? a : b)),
          )
        : around(
            w,
            camera.hover,
            ({ gift: 0, fire: 2, tree: 3, flood: 4 } as Record<string, number>)[camera.tool] ?? 5,
          )
  for (const i of area) {
    const [x, y] = xy(w, i)
    b(x - 8, y - 8, 16, 16, '#ffed785c')
  }
  if (camera.focus >= 0) {
    const [x, y] = xy(w, camera.focus)
    c.strokeStyle = '#ffe875'
    c.lineWidth = 2
    c.strokeRect(x - 10, y - 10, 20, 20)
  }
}
let frames = 0,
  last = performance.now()
function loop(now: number) {
  requestAnimationFrame(loop)
  repaint(now)
  frames++
  if (now - last >= 1000) {
    camera.fps = Math.round((frames * 1000) / (now - last))
    frames = 0
    last = now
  }
}
requestAnimationFrame(loop)
window.addEventListener('resize', () => {
  if (w) home()
})
