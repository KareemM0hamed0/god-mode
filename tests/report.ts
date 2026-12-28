import { createWorld, act, run, check, hashState } from '../src/engine'
import { measure } from '../src/history'
import { writeFileSync } from 'node:fs'
const report = []
for (const config of [
  { seed: 'wadi-42', big: false, closed: false },
  { seed: 'wadi-42', big: false, closed: true },
  ...Array.from({ length: 10 }, (_, i) => ({ seed: 'stability-' + i, big: false, closed: false })),
  { seed: 'thousand-1', big: true, closed: false },
]) {
  const w = createWorld(config)
  if (config.closed) act(w, { tool: 'bridge', at: w.bridges[0] })
  const days = config.seed.startsWith('stability') ? 120 : 30
  let min = Infinity
  const milestones = []
  for (let i = 1; i <= days; i++) {
    run(w, 24)
    if (!check(w)) throw new Error('invariant failed on day ' + i + ' of ' + w.seed)
    min = Math.min(
      min,
      w.towns.reduce((a, b) => a + b.pop, 0),
    )
    if ([1, 10, 30, 90, 120].includes(i)) milestones.push({ day: i, towns: measure(w) })
  }
  report.push({ ...config, days, min, milestones, hash: hashState(w) })
  console.log(config.seed, config.closed, measure(w))
}
writeFileSync('simulation-report.json', JSON.stringify(report, null, 2))
