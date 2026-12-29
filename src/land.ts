import { lord } from './realms'
import { type World, hash, row, bridgeSpan, clamp, season } from './model'
import { brush, type Pen, surface, drawTree, house, bivouac, palisade, flag, colors } from './pixels'
export const tile = 16
export const xy = (w: World, i: number) => [(i % w.w) * tile + 8, row(w, i) * tile + 8]
function hill(c: Pen, x: number, y: number, h: number, seed: number) {
  const { box: b, int, oval: o } = brush(c, seed)
  o(x, y, h, 5, '#42573580')
  for (let j = 0; j < h; j++) {
    const d = Math.floor(j * 0.9) + int(2),
      edge = Math.floor(j * 0.24) + int(4)
    b(x - d - 1, y - h + j, 2 * d + 3, 2, '#34474b')
    b(x - d, y - h + j, d * 2 + 1, 1, '#596266')
    b(x - d, y - h + j, d + edge, 1, '#938780')
    b(x - d, y - h + j, Math.max(1, d - edge), 1, '#b3a58f')
    if (j < h * 0.38 + int(7)) {
      b(x - d, y - h + j, d * 2 + 1, 1, '#c3dce0')
      b(x - d, y - h + j, d + edge, 1, '#fcf6dc')
    } else for (let a = 0; a < 3; a++) b(x + int(2 * d) - d, y - h + j, 2 + int(3), 1, '#353e4f55')
  }
}
function field(c: Pen, x: number, y: number, seed: number) {
  const { box: b, int, oval: o } = brush(c, seed)
  for (const side of [-1, 1]) {
    const left = x + side * 26 - 23
    b(left - 1, y - 15, 48, 34, '#566632')
    b(left, y - 15, 46, 32, '#8b512a')
    for (let i = 0; i < 7; i++) {
      const t = left + 2 + i * 6
      b(t, y - 15, 4, 31, '#c48027')
      for (let j = 0; j < 15; j++) {
        const a = t + int(3),
          h = y - 17 + j * 2
        b(a, h, 2, 4, '#eeae23')
        b(a - 1, h, 3, 2, int(2) ? '#ffde4c' : '#ffca32')
        b(a, h - 1, 1, 2, '#ffff83')
      }
    }
    for (const yy of [y - 17, y + 15]) {
      b(left - 1, yy, 48, 2, '#65391d')
      b(left, yy, 47, 1, '#e8ad5e')
      for (let j = 0; j < 6; j++) {
        b(left + j * 9, yy - 2, 2, 7, '#623621')
        b(left + j * 9, yy - 2, 2, 2, '#fad077')
      }
    }
  }
  o(x + 52, y + 3, 15, 4, '#414f2766')
  b(x + 41, y - 18, 22, 22, '#5a3222')
  b(x + 43, y - 17, 17, 20, '#f2ce8a')
  for (let j = 0; j < 13; j++) {
    b(x + 51 - j, y - 31 + j, 1 + j * 2, 1, j % 3 ? '#bf4d21' : '#ea7829')
  }
  b(x + 49, y - 6, 5, 10, '#703820')
}
function bridge(c: Pen, x: number, y: number, width: number, cut: boolean) {
  const { box: b, int, oval: o } = brush(c)
  const l = x - width / 2 - 7,
    r = x + width / 2 + 7
  for (let i = l; i < r; i++) {
    const h = Math.floor((Math.abs(x - i) / width) * 8)
    if (cut && Math.abs(i - x) < width * 0.34 + int(3)) continue
    b(i, y - 10 + h, 1, 29, '#122b4066')
    b(i, y - 13 + h, 1, 25, '#492a23')
    b(i, y - 12 + h, 1, 19, ['#774329', '#c0813e', '#e7a553', '#e4a251', '#d69445', '#9e5629'][i % 6])
    b(i, y - 10 + h + int(14), 1, 4, '#693a1b55')
    for (const q of [-21, 1]) {
      b(i, y + q + h, 1, 3, '#562c21')
      b(i, y + q + h, 1, 1, '#ffca6a')
      if ((i - l) % 14 < 3) {
        b(i, y + q - 2 + h, 1, 13, '#61361e')
        b(i, y + q - 2 + h, 1, 2, '#eaa353')
      }
    }
  }
  for (const a of [l, r - 3])
    for (const dy of [-19, 4]) {
      o(a, y + dy + 11, 6, 2, '#382c2580')
      b(a - 3, y + dy - 4, 7, 15, '#3b2823')
      b(a - 2, y + dy - 3, 4, 13, '#93532e')
      b(a - 3, y + dy - 4, 7, 3, '#ffc76b')
      b(a - 2, y + dy - 2, 2, 12, '#c78640')
      b(a - 3, y + dy + 3, 7, 2, '#3a2720')
    }
}
export function ground(w: World) {
  const W = w.w * tile,
    H = w.h * tile,
    c = surface(W, H)
  const { box: b, int, oval: o, r } = brush(c, hash(w.seed))
  const grass =
    season(w) === 3
      ? ['#94b394', '#97bd9c', '#a4c7ab', '#b4ceaa', '#cfddbd']
      : season(w) === 2
        ? ['#859845', '#98aa44', '#a4af4b', '#aeb64a', '#bfc24c']
        : ['#689d40', '#70ac43', '#81b948', '#8cc44a', '#98cb50']
  const left: number[] = [],
    right: number[] = []
  for (let y = 0; y < H; y++) {
    const ry = y / 16,
      iy = Math.floor(ry),
      x = w.rivers[iy],
      start = iy * w.w + x
    let l = start,
      a = start
    while (w.terrain[l - 1] === 1 && l % w.w > 0) l--
    while (w.terrain[a + 1] === 1 && a % w.w < w.w - 1) a++
    const mix = ry - iy - 0.5,
      j = clamp(iy + Math.sign(mix), 0, w.h - 1)
    const shift = Math.round((w.rivers[j] - x) * Math.abs(mix) * 16 + Math.sin(y * 0.072) * 5)
    left[y] = (l % w.w) * 16 + shift + int(3)
    right[y] = ((a % w.w) + 1) * 16 + shift + int(3)
  }
  for (const edge of [left, right]) {
    const data = edge.slice()
    for (let y = 5; y < H - 5; y++) {
      let sum = 0
      for (let k = -5; k <= 5; k++) sum += data[y + k]
      edge[y] = Math.round(sum / 11) + int(3) - 1
    }
  }
  for (let y = 0; y < H; y += 4)
    for (let x = 0; x < W; x += 4) {
      const i = Math.floor(x / 16) + Math.floor(y / 16) * w.w
      const n =
        Math.sin(x * 0.047 + y * 0.018) +
        Math.sin(y * 0.067 + x * 0.024) +
        Math.sin(x * 0.09 + y * 0.12) * 0.45 +
        (r() - 0.5) * 1.4
      b(
        x,
        y,
        4,
        4,
        w.terrain[i] === 1 && Math.abs(x / 16 - w.rivers[row(w, i)]) > 10
          ? '#2c90b4'
          : grass[clamp(Math.round(2 + n * 0.64), 0, 4)],
      )
    }
  for (let i = 0; i < (W * H) / 23; i++) {
    const x = int(W),
      y = int(H)
    b(x, y, 2 + int(4), 1, int(2) ? '#d8e94e55' : '#35683944')
    if (i % 5 === 0) {
      b(x, y, 1, 3, '#528631')
      b(x - 2, y + 1, 2, 1, '#5b9139')
      b(x + 1, y + 1, 2, 1, '#4a8f33')
      if (i % 35 === 0) {
        const col = ['#fff4ce', '#ffcf28', '#fb8162'][int(3)]
        for (let j = 0; j < 4; j++) {
          const u = x + int(9),
            v = y + int(6)
          b(u, v + 1, 2, 2, '#5e8a37')
          b(u, v, 2, 2, col)
        }
      }
    }
  }
  for (let y = 0; y < H; y++) {
    const l = left[y],
      a = right[y]
    b(l - 7, y, a - l + 14, 1, '#bfc455')
    b(l - 5, y, a - l + 10, 1, '#ebc66e')
    b(l - 2, y, a - l + 4, 1, '#9e6f3e')
    b(l, y, a - l, 1, '#624938')
    b(l + 2, y, a - l - 4, 1, '#8adbcc')
    b(l + 4, y, a - l - 8, 1, '#40c6ce')
    b(l + 8 + int(3), y, a - l - 18, 1, '#25afce')
    b(l + 15 + int(6), y, a - l - 35, 1, '#239aca')
    b(l + 26 + int(6), y, a - l - 59, 1, '#258bc1')
    if (y % 3 === 0) {
      const t = int(a - l - 9)
      b(l + t + 3, y, 3 + int(7), 1, '#9deef28a')
      b(int(2) ? l + 3 : a - 6, y, 3, 1, '#e1fff7')
    }
  }
  for (let j = 0; j < H / 6; j++) {
    const y = int(H),
      x = (int(2) ? left[y] : right[y]) + int(15) - 7
    if (int(3)) {
      o(x, y, 3, 2, '#435951')
      o(x, y - 1, 2, 2, '#8f9081')
      b(x - 2, y - 2, 3, 1, '#e8deb2')
    } else for (let i = 0; i < 7; i++) b(x + int(8), y - 4, 1, 3 + int(4), i % 2 ? '#456532' : '#638631')
  }
  for (const [cell, value] of Object.entries(w.saga?.edits ?? {})) {
    const [x, y] = xy(w, +cell)
    b(x - 8, y - 8, 16, 16, value === 1 ? '#2c90b4' : value === 2 ? '#706d62' : grass[2])
    if (value === 1) b(x - 4, y, 7, 1, '#86dbdc')
    if (value === 2) hill(c, x, y, 8, Number(cell))
  }
  // Scatter the path edges so the trade routes blend into the grass.
  const roads = new Set(w.roads)
  for (const i of roads) {
    if (w.terrain[i] === 1) continue
    const [x, y] = xy(w, i)
    for (const j of [0, 1, w.w]) {
      if (!roads.has(i + j)) continue
      const wide = Math.abs(y / 16 - w.h / 2) < 2 ? 6 : 4
      for (let d = 0; d <= (j ? 16 : 0); d += 2) {
        const u = x + (j === 1 ? d : 0),
          v = y + (j === w.w ? d : 0)
        if (u >= left[v] && u <= right[v]) continue
        o(u, v, wide + 2, wide + 1, '#c8a656')
        o(u, v, wide + 1, wide, '#f0cd7c')
      }
    }
  }
  for (const i of w.roads)
    if (!w.terrain[i]) {
      const [x, y] = xy(w, i)
      for (let j = 0; j < 24; j++)
        b(x + int(15) - 7, y + int(13) - 6, 1 + int(3), 1, j % 2 ? '#a66b3b7f' : '#ffefb283')
    }
  for (let i = 0; i < w.terrain.length; i++)
    if (w.terrain[i] === 2 && int(3) === 0) {
      const [x, y] = xy(w, i)
      hill(c, x, y, 24 + int(42), i)
    }
  for (const v of w.towns) {
    if (v.colony && v.colony.phase < 5) continue
    const [x, y] = xy(w, v.field)
    field(c, x, y, 1)
  }
  return c.canvas
}
const forest = new Map<number, HTMLCanvasElement>()
export function terrain(w: World, base: HTMLCanvasElement, prev?: HTMLCanvasElement) {
  const c = prev?.getContext('2d') ?? surface(base.width, base.height)
  c.drawImage(base, 0, 0)
  const trees = new Set(w.trees)
  if (w.frontier)
    for (const v of w.towns) {
      const [x, y] = xy(w, v.at)
      const { oval, box, int } = brush(c, v.at)
      if (v.colony!.phase === 1) continue
      oval(x, y, 43, 29, '#95b948')
      oval(x, y, 33, 19, '#ceaf5a')
      for (let j = 0; j < 75; j++)
        box(x - 30 + int(59), y - 15 + int(30), 2 + int(3), 1, j % 2 ? '#f6d18b' : '#a68a39')
      for (let t = -2; t < 4; t++) for (let u = -3; u <= 3; u++) trees.delete(v.at + t * w.w + u)
    }
  for (let i = 0; i < w.terrain.length; i++) {
    if (trees.has(i)) {
      const [x, y] = xy(w, i)
      const { int } = brush(c, i * 23765)
      if (
        w.bridges.some(
          (b) =>
            Math.abs(row(w, b) - row(w, i)) < 3 && Math.abs((b % w.w) - (i % w.w)) < (w.big ? 10 : 7),
        )
      )
        continue
      const kind = int(11) === 0 ? 3 : y < 150 || y > base.height - 140 ? 2 : int(3)
      const key = kind * 4 + (i % 4)
      if (!forest.has(key)) {
        const ctx = surface(36, 40)
        drawTree(ctx, 16, 35, kind, key * 43)
        forest.set(key, ctx.canvas)
      }
      c.drawImage(forest.get(key)!, x + int(9) - 20, y + int(9) - 39)
    }
  }
  for (const v of w.towns) {
    v.houses.forEach((i, j) => {
      const [x, y] = xy(w, i)
      house(c, x, y + 6, lord(v), false, j)
    })
    const [x, y] = xy(w, v.at)
    const colony = v.colony
    if (!colony || colony.phase === 9) {
      house(c, x, y + 3, lord(v), true)
      if (colony?.fort) palisade(c, x, y + 2, colony.fort)
    } else if (colony.phase === 1) {
      flag(c, x, y - 14, colors[lord(v)])
    } else bivouac(c, x, y, v.id)
    if (colony && colony.phase >= 4) {
      const [a, d] = xy(w, v.granary)
      house(c, a, d + 4, lord(v), false, 1)
    }
  }
  for (const a of w.bridges) {
    const [x, y] = xy(w, a)
    bridge(c, x, y, bridgeSpan(w, a).length * 16 + 4, w.closed.includes(a))
  }
  return c.canvas
}
