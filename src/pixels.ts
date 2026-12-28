import { rand } from './model'
export function surface(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  return ctx
}
export type Pen = CanvasRenderingContext2D
export function brush(c: Pen, seed = 1) {
  const gen = { rng: seed },
    r = () => rand(gen),
    int = (n: number) => Math.floor(r() * n)
  function box(x: number, y: number, w: number, h: number, col: string) {
    c.fillStyle = col
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  function oval(x: number, y: number, w: number, h: number, col: string) {
    for (let j = -h; j <= h; j++) {
      const d = Math.round(w * Math.sqrt(1 - (j * j) / (h + 0.3) ** 2))
      box(x - d, y + j, d * 2 + 1, 1, col)
    }
  }
  function line(x: number, y: number, a: number, b: number, col: string, s = 1) {
    const n = Math.max(1, Math.abs(a - x), Math.abs(b - y))
    for (let i = 0; i <= n; i++) box(x + (i * (a - x)) / n, y + (i * (b - y)) / n, s, s, col)
  }
  function tri(x: number, y: number, w: number, h: number, col: string) {
    for (let j = 0; j < h; j++) {
      const d = Math.floor((w * j) / (h - 1))
      box(x - d, y + j, 2 * d + 1, 1, col)
    }
  }
  return { box, oval, line, tri, r, int }
}
const ink = '#261b27',
  high = '#fff4b8',
  gold = '#ffc336',
  wood = '#884225',
  hide = '#4e2d27'
export function flag(c: Pen, x: number, y: number, col: string) {
  const { box: b } = brush(c)
  b(x, y, 1, 14, hide)
  b(x - 1, y - 1, 3, 2, gold)
  b(x + 1, y + 1, 9, 5, ink)
  b(x + 4, y + 2, 8, 5, ink)
  b(x + 1, y + 1, 8, 4, col)
  b(x + 6, y + 2, 5, 4, col)
  b(x + 1, y + 1, 6, 1, '#ffffff70')
  b(x + 3, y + 2, 2, 2, high)
}
export const colors = [
  '#ee5034',
  '#399bff',
  '#964be3',
  '#1cb589',
  '#f6bd31',
  '#633ee5',
  '#049caf',
  '#ec5892',
  '#6558ff',
  '#ed7321',
  '#70bc27',
  '#4771bf',
  '#b73b64',
  '#158265',
  '#8135aa',
  '#b68a35',
]
export function drawTree(c: Pen, x: number, y: number, kind: number, seed: number) {
  const { box: b, oval: o, int: n, tri } = brush(c, seed)
  const pine = kind === 2
  const [d, s, m, l, h] = [
    ['#1c4c35', '#256536', '#428b33', '#79b536', '#bad94a'],
    ['#164838', '#1d673d', '#319347', '#5fbb43', '#9ddd52'],
    ['#143e35', '#1c5b41', '#24774a', '#429844', '#86be4a'],
    ['#613827', '#9a501f', '#d67f24', '#efad27', '#ffda43'],
  ][kind]
  o(x + 2, y, 10, 3, '#23412d66')
  b(x - 2, y - 11, 5, 12, '#412929')
  b(x - 1, y - 8, 3, 8, '#874a29')
  b(x - 1, y - 6, 1, 6, '#c08743')
  if (pine) {
    for (let j = 0; j < 3; j++) {
      const a = y - 22 - j * 6,
        t = 10 - j * 2
      tri(x, a, t, 17, d)
      tri(x - 1, a, t - 1, 14, s)
      tri(x - 1, a, t - 2, 11, m)
      for (let i = 0; i < 14; i++) b(x + n(2 * t) - t, a + 12 + n(4), 2, 2, d)
      for (let i = 1; i < 12; i++) b(x - Math.floor((i * t) / 16), a + i, 2 + n(3), 1, i % 3 ? l : h)
    }
    return
  }
  for (const [u, v, w] of [
    [0, -13, 10],
    [-6, -12, 6],
    [6, -14, 6],
    [2, -19, 8],
    [-5, -18, 6],
    [0, -22, 6],
  ]) {
    o(x + u, y + v, w, w - 1, d)
    o(x + u - 1, y + v - 1, w - 1, w - 2, s)
  }
  for (const [u, v, w] of [
    [0, -10, 5],
    [-6, -12, 5],
    [6, -14, 5],
    [-1, -16, 6],
    [-6, -18, 4],
    [4, -20, 5],
    [-1, -23, 5],
  ]) {
    o(x + u, y + v, w, w - 2, m)
    o(x + u - 1, y + v - 2, w - 1, w - 3, l)
    for (let i = 0; i < 11; i++)
      b(x + u + n(w * 2) - w, y + v + n(6) - 4, n(3) + 1, 2, i < 4 ? m : i < 8 ? l : h)
    b(x + u - 3, y + v - 3, 4, 1, h)
  }
}
export function house(c: Pen, x: number, y: number, id: number, big = false, style = 0) {
  const { box: b, oval: o, line } = brush(c)
  const [r1, r2, r3, r4] = [
    ['#652731', '#ac3828', '#e4572b', '#ff9645'],
    ['#253352', '#2d558b', '#367db7', '#65b6dc'],
    ['#403261', '#613b84', '#9652c9', '#cd8add'],
    ['#174945', '#19745f', '#319b75', '#74d197'],
    ['#8f4520', '#c27620', '#f4b331', '#ffe68b'],
    ['#37226a', '#5336ab', '#785ae2', '#ba99fd'],
    ['#154058', '#107588', '#28afba', '#7dece6'],
    ['#771e46', '#ac315a', '#dc5882', '#ff99ab'],
    ['#372980', '#483ba9', '#6256ef', '#acb9ff'],
    ['#773c15', '#ab481b', '#ed7321', '#ffb658'],
    ['#284518', '#4a8119', '#70bc27', '#b6e75f'],
    ['#192d5a', '#26508c', '#4771bf', '#97ccff'],
    ['#6e183d', '#9d2b51', '#cd436f', '#ffa5bc'],
    ['#134247', '#086059', '#158265', '#5ad1ac'],
    ['#451652', '#692b8e', '#a74eca', '#cf91ee'],
    ['#63401e', '#9a6f2c', '#cfa144', '#ffe694'],
  ][id]
  const cream = '#ffe2a0',
    plaster = '#dfa768'
  function roof(x: number, y: number, w: number, h: number, peak: number) {
    for (let i = 0; i < h; i++) {
      const t = Math.floor(((w - peak) * i) / (h - 1)) + peak
      b(x - t - 1, y + i, t * 2 + 3, 2, ink)
      b(x - t, y + i, 2 * t + 1, 1, r2)
      b(x - t, y + i, Math.round(t * 1.4), 1, i % 4 === 3 ? r2 : r3)
      if (i % 4 === 0) b(x - t + 1, y + i, t, 1, r4)
      if (i % 4 === 2) for (let j = 2; j < t * 2; j += 5) b(x - t + j, y + i, 2, 1, r1)
      b(x - t, y + i, 2, 1, r4)
      b(x + t - 1, y + i, 2, 1, r1)
    }
    b(x - w - 1, y + h, w * 2 + 3, 2, ink)
    b(x - w, y + h, w * 2, 1, r1)
  }
  function hall(x: number, y: number, w: number, h: number) {
    b(x - w - 1, y - h, w * 2 + 3, h + 2, ink)
    b(x - w, y - h, w * 2 + 1, h, plaster)
    b(x - w + 1, y - h, w * 1.34, h, cream)
    b(x + w - 3, y - h, 4, h, '#a4603b')
    for (const j of [-w, w, Math.floor(w * 0.37)]) b(x + j, y - h, 2, h, hide)
    b(x - w, y - 2, w * 2, 2, hide)
    b(x - w, y - h, w * 2, 3, '#643426aa')
    for (const u of [-w + 3, w - 6]) {
      b(x + u, y - 10, 4, 6, hide)
      b(x + u + 1, y - 9, 2, 3, '#ffb735')
      b(x + u, y - 8, 4, 1, wood)
      b(x + u - 1, y - 5, 6, 1, wood)
    }
    b(x - 3, y - 8, 6, 8, hide)
    b(x - 2, y - 7, 4, 7, wood)
    b(x + 1, y - 4, 1, 1, gold)
    b(x - 4, y, 8, 1, '#ae8566')
  }
  o(x + 3, y + 1, big ? 29 : 17, big ? 7 : 4, '#29422d66')
  if (big) {
    for (const j of [-16, 16]) {
      hall(x + j, y - 3, 7, 24)
      b(x + j - 7, y - 18, 15, 2, hide)
      b(x + j - 2, y - 25, 4, 6, ink)
      b(x + j - 1, y - 24, 2, 4, gold)
      roof(x + j, y - 43, 9, 15, 0)
    }
    hall(x, y, 14, 23)
    roof(x, y - 39, 16, 16, 6)
    b(x - 5, y - 13, 10, 13, hide)
    b(x - 4, y - 12, 8, 12, wood)
    b(x, y - 12, 1, 12, hide)
    b(x - 4, y - 9, 8, 1, ink)
    b(x - 4, y - 3, 8, 1, ink)
    b(x - 8, y - 17, 16, 4, r2)
    b(x - 8, y - 17, 16, 1, r4)
    b(x - 4, y - 31, 9, 8, hide)
    b(x - 3, y - 30, 7, 6, cream)
    b(x - 1, y - 29, 3, 5, ink)
    flag(c, x, y - 53, colors[id])
  } else {
    hall(x, y, 12, 13)
    b(x + 5, y - 29, 5, 12, hide)
    b(x + 6, y - 28, 3, 11, '#ba8861')
    b(x + 4, y - 30, 7, 3, hide)
    roof(x, y - 26, 15, 12, 6)
    if (style % 2 === 0) {
      b(x - 7, y - 18, 10, 5, cream)
      b(x - 4, y - 19, 4, 5, hide)
      b(x - 3, y - 18, 2, 3, gold)
      roof(x - 2, y - 24, 6, 5, 1)
    }
    if (style % 3 === 1) {
      for (let i = 0; i < 6; i++) b(x - 12 + i * 4, y - 13, 4, 4, i % 2 ? r3 : cream)
      line(x - 12, y - 9, x + 11, y - 9, hide)
    }
  }
}
export function person(c: Pen, x: number, y: number, id: number, job: number) {
  const { box: b, oval: o } = brush(c)
  o(x, y, 5, 1, '#22332c66')
  b(x - 3, y - 5, 6, 6, ink)
  b(x - 4, y - 6, 8, 5, ink)
  b(x - 3, y - 6, 6, 4, colors[id])
  b(x - 2, y - 6, 1, 4, high)
  b(x - 4, y - 4, 2, 2, '#f6a359')
  b(x - 4, y - 12, 8, 6, ink)
  b(x - 3, y - 11, 6, 4, '#ffd18c')
  b(x + 1, y - 10, 1, 2, ink)
  b(x - 3, y - 11, 1, 3, wood)
  const cap = job === 1 ? '#f8b635' : job === 4 ? '#aab8bb' : colors[id]
  b(x - 4, y - 14, 7, 4, ink)
  b(x - 3, y - 13, 5, 3, cap)
  b(x - 5, y - 12, 10, 2, ink)
  b(x - 4, y - 12, 8, 1, cap)
}
export function cart(c: Pen, x: number, y: number) {
  const { box: b, oval: o } = brush(c)
  o(x, y, 17, 3, '#26392577')
  b(x - 14, y - 9, 24, 8, ink)
  b(x - 13, y - 8, 22, 5, '#aa5b24')
  b(x - 13, y - 7, 22, 1, gold)
  for (const a of [-9, 5]) {
    o(x + a, y - 2, 4, 4, ink)
    o(x + a, y - 2, 3, 3, wood)
    o(x + a, y - 2, 1, 1, gold)
  }
  b(x - 13, y - 18, 18, 10, hide)
  b(x - 10, y - 20, 12, 4, hide)
  b(x - 12, y - 17, 16, 8, '#f2ce88')
  b(x - 10, y - 19, 12, 8, '#fff4d0')
  for (const a of [-10, -4, 2]) b(x + a, y - 19, 1, 10, '#b78251')
  b(x + 1, y - 16, 3, 7, hide)
  b(x + 8, y - 6, 8, 2, wood)
  person(c, x + 14, y, 0, 0)
}
export function iconCanvas(name: string) {
  const c = surface(24, 24),
    { box: b, oval: o, line: l, tri } = brush(c)
  const white = '#fff1c2',
    blue = '#59bafb'
  if (name === 'spy') {
    for (let y = 0; y < 19; y++) {
      const r = Math.min(10, 3 + Math.floor(y * 0.7))
      b(12 - r, y + 2, r * 2, 1, y < 10 ? '#60e1cf' : '#217782')
      b(14 - r, y + 3, r * 2 - 4, 1, '#13243b')
    }
    b(5, 10, 14, 5, '#090d20')
    b(7, 11, 4, 2, '#ffda75')
    b(14, 11, 4, 2, '#ffda75')
    b(8, 16, 9, 2, '#32969e')
  } else if (name === 'mask') {
    for (let y = 0; y < 15; y++) {
      const w = 10 - Math.max(0, y - 7)
      b(12 - w, y + 6, w * 2, 1, '#3e214f')
      b(12 - w, y + 4, w * 2, 1, y < 2 ? '#ffe194' : y % 3 ? '#b06cf3' : '#8552cf')
    }
    for (const x of [4, 14]) {
      b(x, 8, 6, 5, '#231636')
      b(x + 1, 9, 4, 2, '#ffcf71')
    }
    b(11, 8, 2, 8, '#f8d1fc')
    b(11, 17, 2, 2, '#5d236d')
  } else if (name === 'banner') {
    b(5, 3, 2, 20, '#9d5726')
    b(4, 1, 4, 4, white)
    for (let i = 0; i < 14; i++) {
      const top = 4 + Math.round(Math.sin(i * 0.39) * 1.5)
      b(7 + i, top, 1, 12, '#a56819')
      b(7 + i, top, 1, 10, '#ffdc77')
      b(7 + i, top + 1, 1, 8, i < 8 ? '#25a8a2' : '#16697c')
    }
    b(12, 9, 4, 3, white)
  } else if (name === 'pedigree') {
    b(11, 6, 2, 7, gold)
    b(3, 11, 18, 2, gold)
    for (const x of [4, 12, 20]) {
      b(x - 1, 13, 2, 5, gold)
      b(x - 3, 16, 6, 6, '#804329')
      b(x - 3, 15, 6, 6, white)
      b(x - 2, 16, 4, 4, '#35a19d')
    }
    b(8, 1, 8, 7, gold)
    b(10, 2, 4, 4, white)
  } else if (name === 'shield') {
    for (let y = 0; y < 20; y++) {
      const d = 9 - Math.max(0, Math.floor((y - 10) * 0.9))
      b(12 - d, y + 2, 2 * d + 1, 1, '#813820')
      b(12 - d, y + 1, 2 * d + 1, 1, y % 4 === 1 ? white : gold)
      if (y >= 2 && y < 17) {
        b(14 - d, y + 1, d * 2 - 3, 1, '#2a5996')
        b(14 - d, y + 1, d - 1, 1, '#448cda')
      }
    }
    b(11, 5, 3, 11, white)
    b(7, 8, 11, 3, white)
  } else if (name === 'swords') {
    for (let j = 0; j < 2; j++) {
      c.save()
      if (j) {
        c.translate(24, 0)
        c.scale(-1, 1)
      }
      l(2, 1, 16, 15, '#101d30', 5)
      l(2, 1, 16, 15, '#8dbbdc', 3)
      l(2, 1, 16, 15, white, 2)
      l(16, 16, 21, 21, '#9c3c19', 3)
      l(12, 19, 19, 12, '#b46424', 3)
      l(12, 19, 19, 12, gold, 2)
      b(20, 20, 3, 3, gold)
      c.restore()
    }
  } else if (name === 'rings') {
    for (const x of [8, 16]) {
      for (let j = -7; j <= 7; j++)
        for (let i = -7; i <= 7; i++) {
          const d = Math.round(Math.hypot(i, j))
          if (d <= 7 && d >= 5)
            b(x + i, 14 + j, 1, 1, d === 7 ? '#8e4217' : j < 0 ? '#ffed8c' : '#ffb128')
        }
    }
    b(11, 0, 2, 6, '#fff7af')
    b(9, 2, 6, 2, '#fff7af')
    b(11, 2, 2, 2, '#ffffff')
  } else if (name === 'crown') {
    for (let i = 0; i < 20; i++) {
      const h = 6 + Math.floor(Math.max(0, 7 - Math.abs(i - 9.5) * 1.45, 6 - Math.min(i, 19 - i) * 1.4))
      b(i + 2, 17 - h, 1, h, '#b9631c')
      b(i + 2, 16 - h, 1, h - 2, gold)
      b(i + 2, 16 - h, 1, 2, high)
    }
    for (const x of [2, 11, 20]) {
      b(x - 1, x === 11 ? 1 : 3, 3, 3, gold)
      b(x, x === 11 ? 1 : 3, 1, 1, white)
    }
    b(3, 18, 18, 3, '#d47f1f')
    b(3, 18, 18, 1, high)
    b(5, 19, 14, 1, gold)
    b(10, 10, 4, 4, '#bf421d')
    b(11, 10, 2, 2, '#ff9261')
  } else if (name === 'grain') {
    for (const x of [6, 12, 18]) {
      const y = x === 12 ? 2 : 5
      l(11, 22, x, y + 5, wood, 2)
      l(11, 21, x, y + 5, gold)
      for (let j = 0; j < 3; j++) {
        b(x - 3, y + j * 3, 3, 3, '#dc8319')
        b(x - 3, y + j * 3, 2, 2, high)
        b(x + 1, y + j * 3 + 1, 3, 3, gold)
        b(x + 2, y + j * 3, 2, 2, '#ffdf48')
      }
      b(x, y - 2, 2, 4, gold)
    }
  } else if (name === 'coin' || name === 'gift') {
    for (const x of [7, 15])
      for (let i = 0; i < (x === 7 ? 3 : 5); i++) {
        o(x, 19 - i * 3, 6, 3, '#813714')
        o(x, 18 - i * 3, 6, 2, '#eb8a19')
        o(x, 17 - i * 3, 5, 2, '#ffe657')
        o(x, 17 - i * 3, 3, 1, '#ffaf22')
        b(x - 4, 16 - i * 3, 2, 2, white)
      }
  } else if (name === 'wood') {
    for (const [x, y] of [
      [5, 18],
      [12, 19],
      [8, 13],
    ]) {
      l(x, y, x + 7, y - 8, hide, 5)
      l(x, y - 2, x + 7, y - 10, '#a64d21', 4)
      l(x, y - 2, x + 7, y - 10, '#de8442', 2)
      o(x, y, 4, 4, hide)
      o(x, y, 3, 3, '#ffc471')
      o(x, y, 1, 1, wood)
    }
  } else if (name === 'people') {
    person(c, 17, 19, 0, 1)
    person(c, 6, 19, 2, 3)
    person(c, 12, 22, 1, 4)
  } else if (name === 'house') {
    c.scale(0.69, 0.69)
    house(c, 17, 30, 0)
  } else if (name === 'cart') {
    c.scale(0.61, 0.61)
    cart(c, 17, 31)
  } else if (name === 'tree') {
    c.scale(0.64, 0.64)
    drawTree(c, 25, 30, 2, 50)
    drawTree(c, 13, 34, 0, 21)
  } else if (name === 'dry' || name === 'sun') {
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      l(
        10 + Math.cos(a) * 8,
        10 + Math.sin(a) * 8,
        10 + Math.cos(a) * 10,
        10 + Math.sin(a) * 10,
        gold,
        3,
      )
    }
    o(11, 11, 7, 7, '#ed661c')
    o(11, 10, 6, 6, gold)
    o(10, 9, 4, 4, '#ffeb5a')
    b(8, 7, 3, 2, white)
  } else if (name === 'rain') {
    for (const [x, y] of [
      [6, 9],
      [10, 6],
      [16, 8],
      [18, 10],
    ]) {
      o(x, y, 5, 4, '#658acc')
      o(x, y - 2, 4, 3, '#e2f6ff')
    }
    b(4, 10, 16, 3, '#96c8ef')
    for (const x of [5, 10, 15, 20]) l(x, 15, x - 2, 18 + (x % 2) * 2, blue, 2)
  } else if (name === 'flood') {
    o(12, 13, 9, 9, '#2170d0')
    o(15, 13, 6, 6, '#60dcff')
    o(18, 13, 5, 4, '#222839')
    for (let i = 0; i < 5; i++) {
      b(i * 4, 18 + (i % 2) * 2, 5, 3, blue)
      b(i * 4, 17 + (i % 2) * 2, 4, 2, '#b2fdff')
    }
    b(10, 3, 10, 3, '#daf9ff')
    b(6, 5, 9, 3, '#74d5ff')
    b(3, 8, 5, 4, blue)
    b(1, 12, 5, 5, '#51ddff')
  } else if (name === 'fire') {
    o(11, 15, 8, 7, '#ca3021')
    tri(6, 6, 4, 11, '#ed4421')
    tri(12, 0, 4, 14, '#ff6120')
    tri(17, 5, 3, 11, '#f9441b')
    o(11, 15, 6, 6, '#ff961b')
    tri(10, 6, 4, 11, '#ff9716')
    tri(13, 10, 3, 10, gold)
    o(11, 18, 3, 3, '#ffe662')
    b(11, 17, 2, 4, white)
  } else if (name === 'bridge') {
    for (let i = 0; i < 5; i++) b(i * 5, 18 + (i % 2), 4, 2, blue)
    for (let x = 1; x < 23; x++) {
      const y = Math.round((x - 12) ** 2 / 22)
      b(x, 9 + y, 1, 5, hide)
      b(x, 9 + y, 1, 3, '#d98640')
      b(x, 4 + y, 1, 2, '#ffe086')
      if (x % 4 === 1) b(x, 4 + y, 2, 11, wood)
    }
  } else if (name === 'scroll') {
    b(4, 3, 15, 16, '#b77942')
    b(5, 3, 13, 15, '#f3cc85')
    b(6, 4, 11, 13, white)
    for (const y of [7, 10, 13]) b(8, y, y === 13 ? 5 : 8, 1, '#985736')
    b(3, 2, 18, 3, '#e9a94d')
    b(4, 2, 16, 1, high)
    b(2, 17, 18, 4, '#ba7536')
    b(2, 17, 16, 2, '#ffdf95')
  } else if (name === 'flag') {
    c.scale(1.5, 1.5)
    flag(c, 3, 2, '#ed5033')
  } else if (name === 'time') {
    b(4, 1, 16, 3, '#c47b31')
    b(5, 1, 14, 1, high)
    b(4, 20, 16, 3, '#c47b31')
    b(5, 20, 14, 1, gold)
    for (let j = 0; j < 8; j++) {
      const a = Math.min(6, 8 - j)
      b(12 - a, j + 4, a * 2, 1, '#fee7bd')
      b(12 - a, 19 - j, a * 2, 1, '#afdadd')
      if (j > 2) b(13 - a, j + 4, a * 2 - 2, 1, '#ffa51d')
    }
    tri(11, 14, 5, 6, gold)
  } else {
    l(13, 14, 19, 20, hide, 5)
    l(14, 14, 20, 20, '#cd7937', 3)
    l(15, 14, 20, 19, gold)
    o(9, 9, 9, 9, ink)
    o(9, 9, 8, 8, gold)
    o(9, 9, 6, 6, '#28638b')
    o(9, 8, 5, 5, '#70cae4')
    b(6, 5, 4, 2, '#f2ffff')
    b(5, 7, 2, 2, white)
  }
  return c.canvas
}

export function bivouac(c: Pen, x: number, y: number, team: number) {
  const { box: b, oval: o, line: l, tri } = brush(c)
  const dye = colors[team]
  o(x, y, 23, 8, '#15362360')
  for (const [u, v] of [
    [-14, 3],
    [12, -6],
    [0, 3],
  ]) {
    const a = x + u,
      h = y + v
    tri(a, h - 17, 13, 18, hide)
    tri(a, h - 16, 11, 16, dye)
    for (let j = 0; j < 15; j++)
      b(a - Math.floor(j * 0.7), h - 15 + j, Math.floor(j * 0.72) + 1, 1, '#ffe3a3')
    tri(a, h - 10, 5, 11, hide)
    l(a - 1, h - 17, a - 14, h, wood)
    l(a + 1, h - 17, a + 14, h, hide)
    b(a - 12, h, 25, 2, wood)
  }
  flag(c, x + 12, y - 34, dye)
  b(x + 14, y + 4, 10, 5, hide)
  b(x + 15, y + 5, 8, 2, gold)
}
export function palisade(c: Pen, x: number, y: number, strength: number) {
  const { box: b, tri } = brush(c)
  for (let i = 0; i < strength * 2; i++)
    for (const dir of [-1, 1]) {
      const u = x + dir * (12 + i * 4)
      b(u, y, 4, 11, hide)
      b(u + 1, y, 2, 9, '#d0823c')
      tri(u + 1, y - 3, 2, 4, '#f9ba61')
      b(u, y + 5, 4, 2, wood)
    }
}

// Pixel-art busts for the reigning family. The face stays tied to the resident.
const portraitCache = new Map<string, string>()
export function portrait(id: number, age: number, team: number, crowned: boolean, female = false) {
  const key = [id, age >= 52, age >= 16, team, crowned, female].join('-')
  if (portraitCache.has(key)) return portraitCache.get(key)!
  const c = surface(36, 36),
    { box: b } = brush(c)
  const tone = id % 3,
    skin = ['#f1ad69', '#e99d62', '#bc754f'][tone],
    shadow = ['#b56644', '#b15a3a', '#884037'][tone]
  const hair = age >= 52 ? '#d4c4a2' : ['#442534', '#713424', '#57352a'][id % 3]
  const dye = colors[team],
    dark = '#20192a'
  for (let y = 0; y < 36; y++) b(0, y, 36, 1, y < 17 ? '#283557' : y < 25 ? '#464672' : '#171d37')
  for (const [x, y] of [
    [4, 7],
    [30, 12],
    [7, 16],
    [25, 4],
    [32, 3],
  ])
    b(x, y, 1, 1, '#fff3b4')
  b(0, 19, 7, 9, '#202338')
  b(30, 17, 6, 13, '#202338')
  b(1, 17, 2, 5, '#202338')
  b(5, 17, 2, 5, '#202338')
  b(5, 29, 26, 7, dark)
  b(8, 27, 20, 3, dark)
  b(6, 30, 24, 6, dye)
  b(9, 28, 18, 4, dye)
  for (let i = 0; i < 6; i++) {
    b(10 + i, 28 + i, 3, 1, '#fac84d')
    b(23 - i, 28 + i, 3, 1, '#fac84d')
  }
  b(16, 32, 4, 4, '#ffa629')
  b(17, 33, 2, 2, '#affaff')
  b(9, 10, 18, 14, dark)
  b(11, 22, 14, 5, dark)
  b(13, 25, 10, 4, dark)
  b(8, 17, 20, 5, shadow)
  b(11, 12, 14, 12, shadow)
  b(12, 14, 11, 10, skin)
  b(13, 23, 9, 4, skin)
  b(10, 10, 16, 5, hair)
  b(10, 14, 2, 5, hair)
  b(24, 14, 2, 5, hair)
  b(13, 18, 2, 3, dark)
  b(20, 18, 2, 3, dark)
  b(13, 16, 3, 1, hair)
  b(20, 16, 3, 1, hair)
  b(16, 21, 2, 2, shadow)
  b(16, 24, 4, 1, dark)
  if (female) {
    for (const x of [7, 26]) {
      b(x, 14, 3, 14, hair)
      b(x + 1, 19, 2, 4, '#ffb923')
      b(x + 1, 21, 2, 2, '#ffee95')
    }
    b(15, 24, 5, 1, '#b22d4c')
    b(11, 14, 3, 2, hair)
  } else if (age >= 16) {
    b(11, 22, 2, 4, hair)
    b(23, 22, 2, 4, hair)
    b(13, 25, 10, 3, hair)
    b(15, 28, 6, 2, hair)
    b(15, 23, 6, 1, hair)
  }
  if (crowned) {
    b(8, 8, 20, 5, dark)
    b(9, 8, 18, 4, '#ec9325')
    for (let i = 0; i < 3; i++) {
      const x = 9 + i * 7,
        y = i === 1 ? 3 : 5
      b(x - 1, y - 1, 6, 9 - y + 1, dark)
      b(x, y, 4, 10 - y, '#ffbd27')
      b(x, y, 2, 2, '#ffffad')
    }
    b(9, 10, 18, 1, '#fff185')
    b(16, 8, 4, 4, '#fdec67')
    b(17, 9, 2, 2, '#cf283c')
  } else {
    b(12, 8, 11, 3, hair)
    b(14, 7, 6, 2, hair)
    b(9, 11, 18, 2, dye)
    b(17, 10, 3, 4, '#ffc341')
  }
  const url = c.canvas.toDataURL()
  portraitCache.set(key, url)
  return url
}
