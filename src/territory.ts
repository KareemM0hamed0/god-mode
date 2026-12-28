import type { World, Town } from './model'
import { lord, standing } from './realms'

// Flood outward from settled villages. Each tile can pass its remaining influence
// only through land, so mountains and riverbanks remain natural borders.
export function reach(w: World, v: Town) {
  if (!w.realms || !standing(v)) return 0
  const growth =
    Math.min(4, Math.floor(v.pop / (w.big ? 65 : 10))) + Math.min(3, Math.floor(v.houses.length / 3))
  return w.big ? 17 + growth * 2 : 7 + growth
}
export function territories(w: World) {
  const owner = new Int16Array(w.w * w.h).fill(-1)
  const plots = owner.slice()
  const buckets: number[][] = Array.from({ length: 1 + 10 * (w.big ? 31 : 14) }, () => [])
  for (const v of w.towns) {
    const r = reach(w, v)
    if (!r) continue
    buckets[10 * r].push(v.at, lord(v))
    // Occupied plots retain a small local claim even at a contested frontier.
    for (const site of [v.field, v.granary, ...v.houses])
      if (!w.terrain[site]) {
        plots[site] = lord(v)
      }
  }
  for (let d = buckets.length - 1; d >= 0; d--) {
    const q = buckets[d]
    for (let j = 0; j < q.length; j += 2) {
      const i = q[j],
        king = q[j + 1]
      if (owner[i] >= 0 || (plots[i] >= 0 && plots[i] !== king)) continue
      owner[i] = king
      if (d < 10) continue
      for (let y = -1; y <= 1; y++)
        for (let x = -1; x <= 1; x++) {
          if (!x && !y) continue
          const next = i + x + y * w.w
          if (owner[next] !== -1 || w.terrain[next] || Math.abs((i % w.w) - (next % w.w)) > 1) continue
          if (x && y && (d < 14 || w.terrain[i + x] || w.terrain[i + y * w.w])) continue
          buckets[d - (x && y ? 14 : 10)].push(next, king)
        }
    }
  }
  for (let i = 0; i < plots.length; i++) if (plots[i] >= 0) owner[i] = plots[i]
  return owner
}
