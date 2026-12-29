export const jobs = ['تاجر', 'مزارع', 'حطّاب', 'بنّاء', 'حارس', 'طفل']
export const seasons = ['الربيع', 'الصيف', 'الخريف', 'الشتاء']
export const tools = {
  inspect: 'فحص',
  rain: 'مطر',
  dry: 'جفاف',
  tree: 'غابة',
  gift: 'موارد',
  bridge: 'جسر',
  fire: 'حريق',
  flood: 'فيضان',
}
export type Tool = keyof typeof tools
export type CouncilOrder = {
  tool: 'council'
  at: number
  from: number
  decision: 'alliance' | 'raid' | 'peace' | 'leave' | 'aid'
}
export const edicts = ['succession', 'exempt', 'normal', 'heavy', 'revolt'] as const
export type Edict = { tool: 'court'; at: number; decision: (typeof edicts)[number] }
export type HouseOrder = {
  tool: 'house'
  at: number
  decision: 'wedding' | 'mediate' | 'loyalists' | 'challenger'
  bride?: number
}
export const palaceMoves = ['assassinate', 'incite', 'protect', 'sponsor'] as const
export type PalaceOrder = {
  tool: 'palace'
  at: number
  to: number
  target: number
  decision: (typeof palaceMoves)[number]
}
export type Scheme = {
  warned?: boolean
  from: number
  king: number
  to: number
  target: number
  kind: 'assassinate' | 'incite'
  since: number
  due: number
  chance: number
}
export type Patron = { from: number; king: number; prince: number; side: 0 | 1; units?: number[] }
export type Reign = { seat: number; king: number; since: number; until?: number }
export type Agent = {
  id: number
  name: string
  home: number
  at: number
  state: 'idle' | 'travel' | 'inside' | 'exposed' | 'prison'
  until: number
  to?: number
  alert?: string
  seen?: number
}
export type SpyOrder = {
  tool: 'spy'
  at: number
  agent: number
  to: number
  decision: 'send' | 'arrest' | 'release' | 'recall'
}
export type Action =
  | import('./ages').Edict20
  | import('./civic').Order
  | SpyOrder
  | PalaceOrder
  | { tool: Tool; at: number }
  | CouncilOrder
  | Edict
  | HouseOrder
export type Wedding = { from: number; to: number; king: number; bride: number; since: number }
export type Contest = {
  father: number
  heir: number
  rival: number
  princes: number[]
  rebels: number[]
  phase: 'council' | 'battle'
  until: number
  front: number
  tension: number
  rounds: number
  losses: [number, number]
  patrons?: Patron[]
  backed?: 0 | 1
  last: number
}

export const frontier: Config = { seed: 'dawn-41', big: false, frontier: true }
export const era: Config = { ...frontier, realms: true }
export const dynasty: Config = { ...era, crowns: true }
export const succession: Config = { ...dynasty, feuds: true }
export const courts: Config = { ...succession, intrigue: true }
export type Throne = { king: number; heir?: number; since: number; line: number[] }
export type Revolt = { leader: number; until: number }
export type Plot = {
  at: number
  field: number
  timber: number
  fertility: number
  water: number
  safety: number
  score: number
  votes: number
}
export type Colony = {
  origin: number
  phase: number
  options: Plot[]
  cost: number
  target: number
  settled: number
  fort: number
  progress: number
  woodSpent: number
  lastShift?: number
}
export const phases = [
  'استكشاف',
  'ارتحال',
  'معسكر',
  'مخزن',
  'حقل',
  'المسكن الأول',
  'المسكن الثاني',
  'المسكن الثالث',
  'دار المجلس',
  'قرية قائمة',
]
export type Campaign = {
  front?: import('./civic').Front
  from: number
  to: number
  units: number[]
  support: number[]
  started: number
  round: number
  losses: number[]
  last: number
  blocked: number
}
export type Pact = {
  embassy?: boolean
  open?: boolean
  safe?: number
  attack?: boolean
  federal?: boolean
  pressure: number
  aid: number
  battles: number
  until: number
  war?: Campaign
  verdict: string
  rivalry: number
  royal?: boolean
  scandalUntil?: number
  fallen?: number
}

export type Config = {
  seed: string
  big: boolean
  frontier?: boolean
  realms?: boolean
  crowns?: boolean
  feuds?: boolean
  intrigue?: boolean
  finalAge?: boolean
  civic?: boolean
  lives?: boolean
  espionage?: boolean
}
export const initial = { seed: 'wadi-42', big: false }
export type Town = {
  nation?: import('./ages').Nation
  city?: import('./civic').City
  nextScheme?: number
  crisis?: Contest
  principality?: boolean
  throne?: Throne
  unrest?: number
  tax?: 0 | 2 | 5
  revolt?: Revolt
  calmUntil?: number
  agitation?: number
  lastDues?: number
  grievance?: string
  liberation?: number
  ruler?: number
  parent?: number
  lastSplit?: number
  expeditionDelay?: string
  foundedBy?: number
  annexed?: number
  tribute?: number
  claim?: string
  id: number
  name: string
  at: number
  field: number
  forest: number
  gate: number
  granary: number
  houses: number[]
  sites: number[]
  wood: number
  grain: number
  stone: number
  gear: number
  money: number
  price: number
  received: number
  pop: number
  net: number
  harvest: number
  stock: number[]
  pending: number
  build: number
  stage: number
  moist: number
  damage: number
  colony?: Colony
  short: number
}
export type Person = {
  eternal?: boolean
  destination?: number
  wallet?: import('./civic').Wallet
  life?: import('./life').Life
  death?: { tick: number; cause: string }
  unions?: { person: number; since: number }[]
  houseId?: number
  mother?: number
  spouse?: number
  levy?: { seat: number; side: 0 | 1 }
  male?: boolean
  father?: number
  id: number
  name: string
  home: number
  at: number
  age: number
  job: number
  hp: number
  rations: number
  hunger: number
  energy: number
  skill: number
  family: number
  kin: number
  target: number
  goal: string
  reason: string
  scores: [string, number][]
  memory: string[]
  cargo: number
  to: number
  cost: number
  failed: number
  wait: number
  born: number
  duty?: number
  task: number
}
export type EventRow = {
  tick: number
  id: number
  at: number
  text: string
  icon: string
  person: number
  from?: number
  to?: number
  cause?: number
}
export type Link = {
  a: number
  b: number
  pact?: Pact
  trust: number
  status: string
  since: number
  why: string
}
export type World = Config & {
  borders20?: string[]
  saga?: import('./ages').Saga
  agents?: Agent[]
  reports?: { seat: number; text: string; at: number; tick: number; kind: 'army' | 'plot' | 'news' }[]
  w: number
  h: number
  t: number
  rng: number
  rivers: number[]
  terrain: number[]
  height: number[]
  wet: number[]
  bridges: number[]
  closed: number[]
  roads: number[]
  trees: number[]
  towns: Town[]
  people: Person[]
  events: EventRow[]
  chronicle?: EventRow[]
  schemes?: Scheme[]
  reigns?: Reign[]
  weddings?: Wedding[]
  sequence: number
  links: Link[]
  zones: { tool: Tool; at: number; end: number }[]
  burn: number[]
  ledger: number[]
  version: number
  paths: number
  serial: number
}
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))
export function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
export function rand(w: { rng: number }) {
  w.rng = (Math.imul(w.rng, 1664525) + 1013904223) >>> 0
  return w.rng / 4294967296
}
export const row = (w: { w: number }, i: number) => Math.floor(i / w.w)
export const dist = (w: { w: number }, i: number, j: number) =>
  Math.abs((i % w.w) - (j % w.w)) + Math.abs(row(w, i) - row(w, j))
export const offset = (w: { w: number }, i: number, x: number, y: number) => i + x + y * w.w
export const day = (t: number) => Math.floor(t / 24) + 1
export const season = (w: World) => Math.floor(w.t / 720) % 4
export const cap = (v: Town) => v.houses.length * 48 + v.pop * 14 + 250
export function around(w: World, i: number, r: number) {
  const a: number[] = []
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      const p = i + y * w.w + x
      if (x * x + y * y <= r * r && p >= 0 && p < w.w * w.h && Math.abs((i % w.w) - (p % w.w)) <= r)
        a.push(p)
    }
  return a
}
export function addEvent(
  w: World,
  at: number,
  text: string,
  icon: string,
  person = -1,
  from?: number,
  to?: number,
  cause?: number,
) {
  const e = { id: ++w.sequence, tick: w.t, at, text, icon, person, from, to, cause }
  if (
    w.saga &&
    ['swords', 'crown', 'banner', 'skull'].includes(icon) &&
    !text.startsWith('جولة ') &&
    !text.startsWith('توفي ') &&
    !w.saga.news.some((q) => q.t === w.t && q.s === text)
  ) {
    const v = w.towns.find((v) => v.at === at) ?? w.towns[w.people[person]?.home ?? 0]
    w.saga.news.unshift({ t: w.t, v: v.id, tab: 8, s: text })
    if (w.saga.news.length > 240) w.saga.news.pop()
  }
  w.events.unshift(e)
  if (w.events.length > 160) w.events.pop()
  if (person >= 0) {
    const p = w.people[person]
    p.memory.unshift(text)
    p.memory.length = Math.min(6, p.memory.length)
  }
  return e
}
export function bridgeSpan(w: World, at: number) {
  let a = at,
    b = at
  while (w.terrain[a - 1] === 1 && a % w.w > 0) a--
  while (w.terrain[b + 1] === 1 && b % w.w < w.w - 1) b++
  return Array.from({ length: b - a + 1 }, (_, i) => a + i)
}
export function nearest(w: World, at: number, arr: number[]) {
  return arr.reduce((a, b) => (dist(w, a, at) <= dist(w, b, at) ? a : b))
}
export const relation = (w: World, a: number, b: number) =>
  w.links.find((l) => l.a === Math.min(a, b) && l.b === Math.max(a, b))!
export const names =
  'سليم ليلى عمر سلمى يامن هند نور زيد مريم آدم جنى فارس تميم يارا مالك هاجر كريم ريم آسر ندى سامي رنا حاتم هالة محمود بثينة رائد فاطمة حسام زينة'.split(
    ' ',
  )
export const families =
  'النجار المصري العطار البحيري الشامي البستاني الفارسي الغزالي الصياد الأنصاري الحداد النخلي الكندي السقا العسّاف'.split(
    ' ',
  )

// Keep a separate history for political changes even after the activity log rolls over.
export function milestone(w: World, at: number, text: string, icon: string) {
  const entry = addEvent(w, at, text, icon)
  const history = (w.chronicle ??= [])
  history.unshift(entry)
  if (history.length > 64) history.pop()
}

export const royal = (w: World, p: Person) =>
  w.crowns &&
  ((w.feuds &&
    (p.wallet?.jail !== undefined ||
      !!p.wallet?.lot ||
      (p.spouse !== undefined &&
        (!w.lives ||
          w.towns.some((v) => v.throne?.king === p.spouse) ||
          w.weddings?.some((m) => m.king === p.id || m.bride === p.id))) ||
      p.levy !== undefined ||
      w.towns.some((v) => v.crisis?.princes.includes(p.id)))) ||
    w.towns.some(
      (t) =>
        t.throne?.king === p.id || (p.male && p.father !== undefined && p.father === t.throne?.king),
    ))
export function resetProvince(v: Town) {
  delete v.nextScheme
  delete v.crisis
  delete v.principality
  delete v.throne
  delete v.tax
  delete v.revolt
  delete v.calmUntil
  delete v.agitation
  delete v.lastDues
  delete v.grievance
  delete v.unrest
  delete v.liberation
}
