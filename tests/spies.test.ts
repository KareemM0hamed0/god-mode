import { it, expect } from 'vitest'
import { run, createWorld, check, act } from '../src/engine'
import { courts } from '../src/model'
it('discovers plots, arrests and releases a foreign agent', () => {
  const w = createWorld({ ...courts, espionage: true })
  run(w, 129 * 24)
  expect(w.reports?.some((r) => r.kind === 'plot' && r.seat === 0)).toBe(true)
  run(w, 72)
  const a = w.agents!.find((a) => a.to === 1 && a.state === 'exposed')!
  const order = { tool: 'spy' as const, at: 1, agent: a.id, to: 0 }
  act(w, { ...order, decision: 'arrest' })
  expect(a.state).toBe('prison')
  act(w, { ...order, decision: 'release' })
  expect(a.state).toBe('idle')
  expect(check(w)).toBeTruthy()
}, 30000)
it('automatically arrests spies and tracks troops', () => {
  const w = createWorld({ ...courts, espionage: true })
  run(w, 134 * 24)
  expect(w.agents?.some((a) => a.state === 'prison')).toBe(true)
  run(w, 11 * 24)
  expect(w.reports?.some((r) => r.kind === 'army' && r.seat === 0)).toBe(true)
}, 30000)
