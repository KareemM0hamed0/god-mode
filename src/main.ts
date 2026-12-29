import { atlasBody } from './atlas'
import { goods, uses, qty, levels, plans, buildings, units, currency, fx, has } from './civic'
import { labels, type profile } from './life'
import { lord, members, rank, sameFlag, stateName, standing, splitAt, expansion } from './realms'
import { toggleBorders, rulerAt } from './view'
import './style.css'
import {
  Play,
  Pause,
  Plus,
  Minus,
  Scan,
  ChevronUp,
  ChevronDown,
  Users,
  Flag,
  Save,
  Settings,
  StepForward,
  Layers,
  Map as MapIcon,
  Globe,
  Lightbulb,
  X,
  CircleHelp,
  ArrowLeft,
  type IconNode,
} from 'lucide'
import { camera, root, position, zoom, home, setView, pan, actorAt, center, img } from './view'
import {
  type World,
  type Action,
  type Tool,
  type Person,
  type EventRow,
  tools,
  day,
  jobs,
  seasons,
  season,
  initial,
  frontier,
  era,
  dynasty,
  succession,
  courts,
  phases,
  dist,
  row,
  cap,
  bridgeSpan,
  nearest,
} from './model'
import type { History, Branch } from './history'
import type { registry } from './intrigue'
type Book = ReturnType<typeof registry>
let book: Book
let linkedScene = new URLSearchParams(location.search).get('scene')
import { storage } from './store'
import { colors, portrait } from './pixels'
import Sim from './worker?worker&inline'
const worker = new Sim()
const el = (id: string) => document.getElementById(id)!
const dlg = el('modal') as HTMLDialogElement
const val = (id: string) => (el(id) as HTMLInputElement).value
const txt = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const svg = (nodes: IconNode) =>
  '<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  nodes
    .map(
      ([tag, p]) =>
        '<' +
        tag +
        ' ' +
        Object.entries(p)
          .map(([k, v]) => k + '="' + v + '"')
          .join(' ') +
        '/>',
    )
    .join('') +
  '</svg>'
const images = new Map<string, string>()
function pic(name: string) {
  if (!images.has(name)) images.set(name, '<img alt="" src="' + img(name).toDataURL() + '">')
  return images.get(name)!
}
function button(key: string, title: string, body = title, cls = 'sub', id = '') {
  return (
    '<button data-do="' +
    key +
    '" aria-label="' +
    title +
    '" title="' +
    title +
    '" class="' +
    cls +
    '" ' +
    (id ? 'id="' + id + '"' : '') +
    '>' +
    body +
    '</button>'
  )
}
function item(a: string, b: string | number) {
  return '<div class="item">' + a + '<b>' + b + '</b></div>'
}
const lastHtml = new Map<string, string>()
function put(id: string, text: string) {
  if (lastHtml.get(id) !== text) {
    el(id).innerHTML = text
    lastHtml.set(id, text)
  }
}
const tell = (kind: string, data: Record<string, unknown> = {}) => worker.postMessage({ kind, ...data })
let toastTimer = 0
function toast(text: string) {
  el('note').textContent = text
  el('note').hidden = false
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (el('note').hidden = true), 2700)
}
let pauseOnWar = false,
  pauseOnCrown = false
let canUndo = false
let w: World,
  speed = 0,
  branches: Branch[] = [],
  current = 0,
  p: Person | undefined,
  chosen = -1,
  cell = -1,
  pins: number[] = [],
  pending: Action | null = null,
  collapse = false,
  reset = true,
  tip = true,
  restoreSpeed = 1,
  lastSize = 0,
  statsText = '',
  summary: Compare | undefined,
  people: Int32Array,
  previewed = false
let royals: Record<
  number,
  Pick<Person, 'name' | 'hp' | 'id' | 'age' | 'male' | 'father' | 'mother' | 'home' | 'spouse'>
> = {}
let houses: Record<
  number,
  {
    children: number[]
    offers: { to: number; bride: number; relation: string; score: number }[]
    forces?: { locations: string[][]; total: number[]; count: number[] }
  }
> = {}
let fronts: Record<number, { rebels: number; defense: number; connected: boolean; bloc: string[] }> = {}
type Compare = { results: ReturnType<History['compare']>; t: number; id: number; other: number }
const touch = () => innerWidth <= 620 || innerHeight <= 600
el('crown').innerHTML = pic('crown')
el('actions').innerHTML =
  button('settings', 'الإعدادات', svg(Settings), 'square') +
  button('save', 'حفظ العالم', svg(Save), 'square') +
  button('new', 'عالم جديد', svg(Globe), 'square') +
  button('help', 'دليل اللعب', svg(CircleHelp), 'square') +
  button('council', 'مجلس القرى', pic('shield') + '<span>مجلس القرى</span>', 'sub', 'council')
el('camera').innerHTML =
  button('in', 'تقريب', svg(Plus), '') +
  button('out', 'إبعاد', svg(Minus), '') +
  button('home', 'توسيط الخريطة', svg(Scan), '') +
  button('layers', 'طبقات الخريطة', svg(Layers), '') +
  button('borders', 'حدود الدول', svg(MapIcon), '', 'borders')
el('time').innerHTML = pic('time') + '<span>خط الزمن</span>'
el('time').ariaLabel = 'خط الزمن'
let paint20: { home: number; kind: number; person?: number } | undefined
function toolbar(tool: Tool = 'inspect') {
  paint20 = undefined
  camera.tool = tool
  camera.area = []
  pending = null
  el('preview').hidden = true
  root.classList.toggle('aim', tool !== 'inspect')
  put(
    'dock',
    Object.entries(tools)
      .map(([id, title]) =>
        button('tool:' + id, title, pic(id) + '<span>' + title + '</span>', id === tool ? 'on' : ''),
      )
      .join(''),
  )
  el('hint').hidden = tool === 'inspect' ? !tip : false
  put(
    'hint',
    svg(Lightbulb) +
      (tool === 'inspect'
        ? w?.realms
          ? w.intrigue
            ? w.espionage
              ? w.lives
                ? w.civic
                  ? w.saga
                    ? 'افتح سجل الحضارات من التاج أو اختر سيناريو من عالم جديد'
                    : 'اضغط التاج لفتح الاقتصاد والمدن والجيوش أو افحص شخصًا لمراجعة حسابه'
                  : 'افحص أي شخص وافتح «قصة حياتي» أو جرّب «عائلات وذكريات» من عالم جديد'
                : 'جرّب «كشف المؤامرة» من عالم جديد'
              : 'من عالم جديد جرّب «مؤامرات القصر» أو شغّل الزمن'
            : w.feuds
              ? 'شغّل الزمن أو جرّب «صراع الإخوة» من عالم جديد'
              : w.crowns
                ? 'شغّل الزمن أو اختر «وراثة العرش» من عالم جديد'
                : 'شغّل الزمن أو افتح عصر الممالك لتجربة الإمبراطورية'
          : w?.frontier
            ? 'اضغط تشغيل وراقب اختيار الأرض وبناء القرى'
            : 'جرّب هدم الجسر وراقب مسار القافلة'
        : tool === 'bridge'
          ? 'اضغط على الجسر لهدمه أو ترميمه'
          : tool === 'gift'
            ? 'اختر قرية لمنحها موارد'
            : 'اختر موقعًا على الخريطة لمعاينة التأثير') +
      button('hint', 'إغلاق التلميح', svg(X), ''),
  )
}
toolbar()
function speedTo(n: number) {
  if (n) restoreSpeed = n
  tell('speed', { speed: n })
}
function show(title: string, body: string) {
  if (speed) speedTo(0)
  dlg.innerHTML = '<h2>' + title + button('close', 'إغلاق', svg(X), '') + '</h2>' + body
  if (!dlg.open) dlg.showModal()
  dlg.scrollTop = 0
}
function hideInfo() {
  el('info').hidden = true
  chosen = -1
  cell = -1
  camera.focus = -1
  camera.track = false
  if (camera.select >= 0) tell('select', { id: -1 })
  camera.select = -1
  p = undefined
}
function close() {
  dlg.close()
}
function refresh() {
  const totals = w.towns.reduce(
    (a, v) => [a[0] + v.pop, a[1] + v.grain, a[2] + v.wood, a[3] + v.money],
    [0, 0, 0, 0],
  )
  put(
    'stats',
    totals
      .map(
        (n, i) =>
          '<span title="' +
          ['السكان', 'الحبوب', 'الخشب', 'الذهب'][i] +
          '">' +
          pic(['people', 'grain', 'wood', 'coin'][i]) +
          n.toLocaleString('en-US') +
          '</span>',
      )
      .join(''),
  )
  el('stats').ariaLabel = 'إحصائيات العالم'
  el('council').hidden = !w.frontier
  el('council').classList.toggle(
    'war',
    w.links.some((l) => l.pact?.war) || w.towns.some((v) => v.crisis?.phase === 'battle'),
  )
  el('borders').hidden = !w.realms
  el('borders').setAttribute('aria-pressed', String(camera.borders))
  const title = el('worldTitle') as HTMLButtonElement
  title.disabled = !w.realms
  ;(el('brand') as HTMLButtonElement).disabled = !w.realms
  const crisis = w.towns.find((v) => v.crisis)
  const match = w.weddings?.at(-1)
  const threat = w.schemes?.[0]
  const openCourt = crisis?.id ?? threat?.to ?? match?.from
  title.dataset.do =
    !crisis && threat ? 'desk:' + threat.to : openCourt === undefined ? 'atlas' : 'court:' + openCourt
  title.title =
    openCourt !== undefined
      ? 'فتح بلاط ' + w.towns[openCourt].name
      : w.realms
        ? 'فتح سجل الممالك والإمبراطوريات'
        : ''
  put(
    'worldTitle',
    crisis
      ? (crisis.crisis?.phase === 'battle'
          ? pic('swords') + 'الحرب الأهلية'
          : pic('crown') + 'صراع الإخوة') +
          ' • ' +
          crisis.name
      : threat
        ? pic('mask') + 'مؤامرات القصر • ' + w.schemes!.length
        : match
          ? pic('rings') + 'حلف المصاهرة • ' + w.towns[match.from].name
          : w.realms
            ? pic('crown') +
              (w.intrigue
                ? w.espionage
                  ? w.lives
                    ? w.civic
                      ? w.saga
                        ? 'عصر الحضارات'
                        : 'عصر المدن والتجارة'
                      : 'عصر العائلات'
                    : 'عصر الجواسيس'
                  : 'عصر الدسائس'
                : w.feuds
                  ? 'صراع العروش'
                  : w.crowns
                    ? 'عصر السلالات'
                    : 'عصر الممالك')
            : w.frontier
              ? 'عصر التأسيس'
              : w.seed === initial.seed && !w.big
                ? 'وادي الجسر'
                : txt(w.seed),
  )
  put(
    'date',
    pic('sun') +
      '<strong>اليوم ' +
      day(w.t) +
      '</strong><small>' +
      seasons[season(w)] +
      ' • سنة ' +
      (Math.floor(w.t / 2880) + 1) +
      '</small>',
  )
  put(
    'speeds',
    button('play', speed ? 'إيقاف مؤقت' : 'تشغيل', svg(speed ? Pause : Play), '', 'play') +
      [1, 5, 20]
        .map((i) =>
          button('speed:' + i, 'سرعة ' + i, i + '×', (speed || restoreSpeed) === i ? 'on' : ''),
        )
        .join('') +
      button('step', 'تقدّم خطوة', svg(StepForward), ''),
  )
  put('loghead', pic('scroll') + 'سجل الأحداث' + svg(collapse ? ChevronDown : ChevronUp))
  put(
    'rows',
    collapse
      ? ''
      : w.events
          .slice(0, 3)
          .map((e) => button('event:' + e.id, e.text, pic(e.icon) + '<span>' + e.text + '</span>', ''))
          .join('') + button('events', 'كل الأحداث', 'كل الأحداث ' + svg(ArrowLeft), '', 'allEvents'),
  )
  if (el('labels').childElementCount !== w.towns.length) {
    el('labels').innerHTML = w.towns
      .map(
        (v) =>
          '<button class="town" data-do="town:' +
          v.id +
          '" id="town' +
          v.id +
          '" style="--team:' +
          colors[v.id] +
          '">' +
          svg(Flag) +
          pic('crown') +
          v.name +
          '<span>' +
          svg(Users) +
          '<b id="count' +
          v.id +
          '"></b></span><small id="phase' +
          v.id +
          '"></small></button>',
      )
      .join('')
  }
  for (const v of w.towns) el('count' + v.id).textContent = String(v.pop)
  for (const v of w.towns) {
    const war = w.links.find((l) => l.pact?.war && (l.a === v.id || l.b === v.id))
    const c = v.colony
    const phase = el('phase' + v.id)
    const town = el('town' + v.id)
    const n = w.realms && standing(v) ? members(w, v).length : 0
    const capital = (n > 1 || !!v.throne) && lord(v) === v.id
    const crisis = w.towns[lord(v)].crisis
    const rebel = crisis?.rebels.includes(v.id)
    town.classList.toggle('threat', !!w.schemes?.some((s) => s.to === v.id))
    town.classList.toggle('princeSide', !!rebel)
    town.classList.toggle('royalSide', !!crisis && !rebel)
    town.style.setProperty('--team', colors[lord(v)])
    town.classList.toggle('capital', capital)
    town.classList.toggle('rebel', !!v.revolt)
    town.classList.toggle('restless', !v.revolt && (v.unrest ?? 0) >= 65)
    town.title = w.realms && n ? stateName(w, v) : v.name
    phase.hidden = !!v.pop && (!c || (c.phase === 9 && !war && !v.throne && n <= 1))
    phase.textContent = !v.pop
      ? 'مهجورة'
      : crisis
        ? (crisis.phase === 'battle' ? 'حرب • ' : 'مع ') +
          royals[rebel ? crisis.rival : crisis.heir].name.split(' ')[0]
        : v.throne && n === 1
          ? 'إمارة • ' + royals[v.throne.king].name.split(' ')[0]
          : v.revolt
            ? 'تمرّد • ' + Math.ceil((v.revolt.until - w.t) / 24) + ' أيام'
            : war
              ? 'في حرب'
              : n > 1
                ? capital
                  ? 'عاصمة ' +
                    rank(n) +
                    (v.throne ? ' • ' + royals[v.throne.king].name.split(' ')[0] : '')
                  : (v.unrest ?? 0) >= 65
                    ? 'سخط ' + v.unrest + '٪'
                    : 'تتبع ' + w.towns[lord(v)].name
                : c
                  ? phases[c.phase] + (c.cost ? ' ' + Math.floor((c.progress * 100) / c.cost) + '%' : '')
                  : ''
  }
  if (!el('info').hidden) details()
}
function details() {
  let title = '',
    body = ''
  if (chosen >= 0 && w.towns[chosen]) {
    const v = w.towns[chosen]
    title = pic('house') + v.name
    body =
      '<p>' +
      (v.colony && v.colony.phase < 9 ? phases[v.colony.phase] : ['مخيم', 'قرية', 'مدينة'][v.stage]) +
      ' • ' +
      v.pop +
      ' نسمة • ' +
      v.houses.length +
      ' مساكن</p>' +
      realmInfo(v.id) +
      foundingInfo(v.id) +
      item('الحبوب / السعة', v.grain + ' / ' + cap(v)) +
      item('سعر وحدة الحبوب', v.price + ' ذهب') +
      item('الخشب • الحجر • الأدوات', [v.wood, v.stone, v.gear].join(' • ')) +
      item('خزينة القرية', v.money) +
      item('شحنات وصلت', v.received) +
      item('حبوب في الطريق', v.pending) +
      item('حصاد اليوم', v.harvest) +
      item('رطوبة الحقل', v.moist + '%') +
      item('صافي الهجرة', v.net) +
      (!v.colony || v.colony.phase === 9 ? item('بناء المسكن', v.build + ' / 16') : '') +
      '<h3>العلاقات</h3>' +
      w.links
        .filter((l) => l.a === v.id || l.b === v.id)
        .map(
          (l) =>
            item(w.towns[l.a === v.id ? l.b : l.a].name, l.status + ' • ' + l.trust) +
            '<small>' +
            l.why +
            '</small>',
        )
        .join('') +
      '<div class="group">' +
      (w.saga ? button('world:' + v.id + ':0', 'سجل الحضارات') : '') +
      (w.civic
        ? button(
            'city:' + v.id,
            'الاقتصاد والبناء والجيش',
            pic('coin') + 'الاقتصاد والبناء والجيش',
            'agency',
          )
        : '') +
      button('residents:' + v.id, 'السكان') +
      (!v.colony || v.colony.phase >= 5 ? button('field:' + v.id, 'الحقل') : '') +
      '</div>'
  } else if (p) {
    title = pic(p.job === 0 ? 'cart' : 'people') + p.name
    body =
      '<p>' +
      jobs[p.job] +
      ' • ' +
      p.age +
      (p.age >= 3 && p.age <= 10 ? ' سنوات • ' : ' سنة • ') +
      w.towns[p.home].name +
      '</p>' +
      (p.life
        ? button(
            'bio:' + p.id,
            'قصة حياتي',
            pic('people') + 'قصة حياتي • ' + p.life.diary.length + ' في السجل',
            'agency',
          )
        : '') +
      (w.crowns ? royalRole(p) : '') +
      (w.intrigue ? button('tree:' + p.id, 'شجرة النسب', pic('pedigree') + 'شجرة النسب', 'item') : '') +
      (w.feuds && p.spouse !== undefined
        ? button(
            'person:' + p.spouse,
            p.male ? 'تتبّع الزوجة' : 'تتبّع الزوج',
            pic('rings') + (royals[p.spouse]?.name ?? 'تتبّع شريك الزواج'),
            'item',
          )
        : '') +
      (p.mother !== undefined ? button('person:' + p.mother, 'فحص الأم') : '') +
      item('الصحة', p.hp + '%') +
      item('الجوع', p.hunger) +
      item('الطاقة', p.energy + '%') +
      item('المهارة', p.skill + '/10') +
      (p.rations ? item('مؤونة الطريق', p.rations) : '') +
      (p.cargo ? item('الحمولة', p.cargo + ' حبوب') + item('الوجهة', w.towns[p.to].name) : '') +
      (p.hp
        ? '<h3>' +
          p.goal +
          '</h3><p>ليه اختار كده؟ ' +
          p.reason +
          '</p>' +
          p.scores.map(([s, n]) => item(s, n)).join('')
        : '<h3>توفّي</h3>') +
      '<div class="group">' +
      button('follow', camera.track ? 'إيقاف المتابعة' : 'متابعة') +
      button('pin', pins.includes(p.id) ? 'إلغاء التثبيت' : 'تثبيت') +
      '</div>' +
      (p.memory.length ? '<h3>الذاكرة</h3>' + p.memory.map((e) => '<p>' + e + '</p>').join('') : '') +
      (p.id !== p.kin
        ? button('person:' + p.kin, p.father !== undefined ? 'فحص الأب' : 'فرد من العائلة')
        : '')
  } else if (cell >= 0) {
    const b = nearest(w, cell, w.bridges),
      isBridge = bridgeSpan(w, b).includes(cell)
    const v = w.towns.find((v) => (!v.colony || v.colony.phase >= 5) && dist(w, cell, v.field) < 4)
    title = isBridge
      ? 'جسر النهر'
      : v
        ? 'حقل ' + v.name
        : w.trees.includes(cell)
          ? 'غابة'
          : w.roads.includes(cell)
            ? 'طريق'
            : ['أرض عشبية', 'ماء', 'جبال'][w.terrain[cell]]
    body =
      item('الإحداثيات', (cell % w.w) + ' ، ' + row(w, cell)) +
      (w.realms
        ? item('السيادة', rulerAt(cell) < 0 ? 'خارج الحدود' : stateName(w, w.towns[rulerAt(cell)]))
        : '') +
      item('الارتفاع', w.height[cell]) +
      item('الرطوبة', (v ? v.moist : w.wet[cell]) + '%')
    if (isBridge)
      body +=
        item('حالة المعبر', w.closed.includes(b) ? 'مغلق' : 'مفتوح') +
        '<div class="group">' +
        button('cross:' + b, w.closed.includes(b) ? 'ترميم الجسر' : 'هدم الجسر') +
        '</div>'
  } else return
  put('info', '<h2>' + title + button('dismiss', 'إغلاق الفحص', svg(X), '') + '</h2>' + body)
}
function inspectPerson(id: number, follow = false) {
  close()
  hideInfo()
  toolbar()
  camera.select = id
  camera.track = follow
  tell('select', { id })
  if (people[id * 4] >= 0 && follow) center(people[id * 4])
}
function eventButton(e: EventRow) {
  return button(
    'event:' + e.id,
    e.text,
    pic(e.icon) +
      '<span>' +
      e.text +
      (e.from !== undefined ? ' <small dir="ltr">' + e.from + ' → ' + e.to + '</small>' : '') +
      '</span><b>يوم ' +
      day(e.tick) +
      '</b>',
    'item',
  )
}
function events() {
  show('سجل الأحداث', w.events.map(eventButton).join(''))
}
function settings() {
  show(
    'إدارة العالم',
    '<div class="group">' +
      button('save', 'حفظ يدوي') +
      button('restore', 'استعادة الحفظ') +
      '</div><div class="group">' +
      button('auto', 'آخر حفظ تلقائي') +
      button('download', 'تصدير JSON') +
      button('import', 'استيراد') +
      '</div><p>تُحفظ الجلسة تلقائيًا كل 10 أيام وعند التدخل. صدّر نسخة قبل تغيير المتصفح.</p><h3>تفضيلات العرض</h3><label><input type="checkbox" id="reduced" ' +
      (camera.reduced ? 'checked' : '') +
      '> تقليل الحركة</label><label><input type="checkbox" id="debug" ' +
      (el('perf').hidden ? '' : 'checked') +
      '> قياسات الأداء</label><div class="group">' +
      button('help', 'دليل اللعب') +
      button('stats', 'الإحصائيات') +
      button('new', 'عالم جديد') +
      '</div>',
  )
  el('reduced').onchange = () => (camera.reduced = !camera.reduced)
  el('debug').onchange = () => (el('perf').hidden = !el('perf').hidden)
}
function help() {
  if (w.frontier) {
    show(
      w.intrigue
        ? 'دليل عصر الدسائس'
        : w.feuds
          ? 'دليل صراع العروش'
          : w.crowns
            ? 'دليل عصر السلالات'
            : w.realms
              ? 'دليل عصر الممالك'
              : 'دليل عصر التأسيس',
      (w.espionage
        ? (w.lives
            ? '<h3>قصة حياتي</h3><p>افحص شخصًا ثم افتح قصة حياتي. اضغط اسمًا لتنتقل إلى سيرته حتى بعد وفاته. تتأثر القرارات بالطباع وبالعلاقات والخبرات. كل أربعة أيام تعادل سنة عمرية. ' +
              (w.civic
                ? 'افتح الاقتصاد من التاج لمراجعة دخل السكان والمصارف ومشاريع المدن والحملات.'
                : 'الممتلكات وحدات شخصية مستقلة عن خزينة القرية.') +
              '</p>'
            : '') +
          '<h3>ديوان الجواسيس</h3><p>اضغط التاج ثم ديوان الجواسيس. يرسل الملك عملاءه تلقائيًا. اضغط تقرير الجيش لرؤية موقعه وقت الرصد. يمكنك سحب العميل عند كشفه أو القبض عليه من البلاط الآخر.</p>'
        : '') +
        (w.intrigue
          ? '<h3>العائلات والمؤامرات</h3><p>اضغط التاج لفتح سجل الممالك، ثم شجرة النسب أو مجلس الدسائس. تتبّع الآباء والأبناء والمصاهرات بالضغط على الصور. القناع البنفسجي يعني وجود مؤامرة يمكنك إحباطها من البلاط المستهدف خلال ثلاثة أيام. عند نزاع العرش، افتح الدعم الخارجي لاختيار ملك يموّل أحد الأخوين ويرسل حرسه. يقرر الملوك أيضًا دون تدخلك.</p>'
          : '') +
        (w.feuds
          ? '<h3>الزواج والخلافة</h3><p>افتح التاج ثم البلاط الملكي. يختار الملك زوجة بالغة من بيت ملكي آخر. تتعاهد الدولتان على الدفاع المشترك ويتوقف القتال بينهما. عند وفاة الحاكم قد ينافس أحد أبنائه وليّ العهد. أمامك ثلاثة أيام للصلح، وبعدها قد تحسم الحرب العرش أو تنقسم البلاد بين الأخوين.</p>'
          : '') +
        (w.crowns
          ? '<h3>العرش والاستقلال</h3><p>من التاج افتح البلاط الملكي لتتبّع الحاكم ووليّ عهده. يرث أكبر الأبناء الذكور الأحياء، ويتولى المجلس الوصاية حتى سن 16. إذا لم يوجد ابن حي يختار المجلس حاكمًا من العاصمة. تتقدم أعمار السكان سنة كل أربعة أيام.</p><p>عند بلوغ السخط 90٪ يتمرّد الإقليم ثلاثة أيام وقد تنضم إليه قرية أخرى. من البلاط تستطيع تغيير ضريبة كل قرية أو دعم استقلالها. افتح محطات التوسّع لتعيد مشاهدة التتويج والثورة.</p>'
          : '') +
        (w.realms
          ? '<h3>من القرية إلى الإمبراطورية</h3><p>عند بلوغ ' +
            splitAt(w) +
            ' نسمة يراجع السكان كل خمسة أيام إمكانية الرحيل. يلزمهم فائض يكفي الرحلة، وعمال وحرس يبقون في القرية، وموقع مناسب. تسافر مجموعة من ' +
            (w.big ? 48 : 12) +
            ' شخصًا لتبني قرية مستقلة متحالفة مع قريتها الأم.</p><p>تضمّ القرية المنتصرة أراضي الخاسر، وسقوط عاصمة يُخضع كل أقاليمها. قريتان تصنعان مملكة وأربع قرى تصنع إمبراطورية. يعرض التاج العواصم وتبيّن الألوان حدود الحكم. استخدم زر الخريطة الجانبي لإخفاء الحدود.</p>' +
            button('atlas', 'سجل الممالك')
          : '') +
        '<h3>من جماعة رحّالة إلى قرية</h3><p>شغّل الزمن على 5×. بعد ثماني خطوات يصوّت السكان على المواقع. اضغط على اسم الجماعة لمعرفة نتيجة التصويت وما ينقص البنّائين.</p><p>تستهلك كل جماعة 56 خشبة لبناء المعسكر والمخزن والحقل وثلاثة مساكن ودار المجلس. يمكنك تغيير الظروف بالمطر أو الجفاف أو غرس الأشجار.</p><h3>مجلس القرى</h3><p>بعد الاستقرار تتفاوض القرى تلقائيًا. افتح المجلس لمتابعة العلاقات أو إرسال معونة أو عقد ميثاق أو بدء حملة. السيوف للقوات المهاجمة والدروع للنجدة. يتوقّف الزمن عند فتح المجلس، فشغّله بعد العودة للخريطة.</p><p>من عالم جديد تقدر تختار سيناريو وادي الجسر القديم. تحرّك بالسحب، واضغط المسافة لتشغيل الزمن أو إيقافه.</p><div class="group">' +
        button('council', 'مجلس القرى') +
        button('person:0', 'تتبّع سليم') +
        button('again', 'إعادة التلميح') +
        '</div>',
    )
    return
  }
  show(
    'دليل وادي الجسر',
    '<h3>هل ستصل الحبوب؟</h3><p>اضغط على القافلة أسفل السهم الذهبي لتعرف وجهتها. حرّك الخريطة بالسحب وقرّب بعجلة الفأرة أو بإصبعين. اضغط على اسم القرية لتفتح مخزنها وتشوف علاقاتها.</p><p>اختَر «جسر» ثم اضغط على المعبر وأكّد الهدم. اضغط زر التشغيل لمشاهدة النتيجة. يوقف مفتاح المسافة الزمن، وEsc يلغي الأداة.</p><h3>ماذا لو؟</h3><p>افتح خط الزمن وأنشئ مسارًا قبل التدخل، أو ارجع إلى الماضي وتدخل ليتفرّع التاريخ تلقائيًا. المقارنة بتشغّل المسارين لنفس اللحظة.</p><div class="group">' +
      button('person:0', 'تتبّع التاجر', 'تتبّع التاجر', 'primary') +
      button('time', 'خط الزمن') +
      button('again', 'إعادة التلميح') +
      '</div>',
  )
}
function stats() {
  show(
    'إحصائيات العالم',
    '<p>البذرة <b>' +
      txt(w.seed) +
      '</b> • ' +
      w.w +
      ' × ' +
      w.h +
      ' • ' +
      txt(branches[current].name) +
      '</p><table><tr><th>المستوطنة</th><th>سكان</th><th>حبوب</th><th>خشب</th><th>ذهب</th></tr>' +
      w.towns
        .map(
          (v) =>
            '<tr><td>' +
            button('town:' + v.id, v.name, v.name, '') +
            '</td><td>' +
            v.pop +
            '</td><td>' +
            v.grain +
            '</td><td>' +
            v.wood +
            '</td><td>' +
            v.money +
            '</td></tr>',
        )
        .join('') +
      '</table><h3>شخصيات مثبّتة</h3><div class="group">' +
      [...new Set([0, ...pins])]
        .map((i) => button('person:' + i, i === 0 ? 'التاجر سليم' : 'شخص ' + (i + 1)))
        .join('') +
      '</div><p dir="ltr">' +
      statsText.replaceAll('\n', ' · ') +
      '</p>',
  )
}
function timeline() {
  const b = branches[current]
  show(
    'خط الزمن',
    '<p>المسار الحالي <b>' +
      txt(b.name) +
      '</b> • اليوم ' +
      day(w.t) +
      ' • الساعة ' +
      (w.t % 24) +
      '</p>' +
      '<input type="range" min="0" max="' +
      b.end +
      '" value="' +
      w.t +
      '" id="seek" aria-label="لحظة الرجوع"><div class="group"><span id="target">الخطوة ' +
      w.t +
      '</span>' +
      button('rewind', 'اذهب للحظة') +
      button('day', 'تقدّم يومًا') +
      '</div>' +
      milestones() +
      '<h3>التواريخ المحفوظة</h3>' +
      branches
        .map((a, k) =>
          button(
            'branch:' + k,
            'فتح المسار ' + (k + 1),
            txt(a.name) + '<b>اليوم ' + day(a.end) + (current === k ? ' ✓' : '') + '</b>',
            'item',
          ),
        )
        .join('') +
      (canUndo ? '<div class="group">' + button('undo', 'فرع قبل آخر تدخل') + '</div>' : '') +
      '<div class="group"><input id="branchName" maxlength="36" placeholder="اسم المسار الجديد">' +
      button('fork', 'إنشاء فرع') +
      '</div>' +
      (branches.length > 1
        ? '<h3>قارن مسارين</h3><div class="group">' +
          ['one', 'two']
            .map(
              (s, i) =>
                '<select id="' +
                s +
                '">' +
                branches
                  .map(
                    (a, k) =>
                      '<option value="' +
                      k +
                      '" ' +
                      (k === (i ? current : current === 0 ? 1 : 0) ? 'selected' : '') +
                      '>' +
                      txt(a.name) +
                      '</option>',
                  )
                  .join('') +
                '</select>',
            )
            .join('') +
          '</div><p>المدة بعد بداية الفرع الأحدث. تُستكمل الأيام الناقصة تلقائيًا.</p><div class="group"><input type="number" min="0" max="120" value="30" id="days">' +
          button('compare', 'مقارنة') +
          '</div>'
        : '') +
      '<h3>تجربة جاهزة</h3><p>تبدأ عالم وادي الجسر من جديد وتختبر بقاء الجسر وهدمه. احفظ عالمك الحالي أولًا لو عايز ترجعلُه.</p><div class="group">' +
      button('demo', 'تجربة الجسر • 30 يومًا', 'تجربة الجسر • 30 يومًا', 'primary') +
      '</div>',
  )
  el('seek').oninput = () =>
    (el('target').textContent = 'اليوم ' + day(+val('seek')) + ' • ' + (+val('seek') % 24) + ':00')
}
function comparison(data: Compare, v = 1, k = 1) {
  const [a, b] = data.results,
    labels = ['السكان', 'الحبوب', 'السعر', 'الشحنات', 'صافي الهجرة']
  const series = [a, b].map((m) => m.series.map((p) => p[v]?.[k] ?? 0))
  const max = Math.max(...series.flat().map(Math.abs), 1)
  const chart =
    '<svg class="chart" viewBox="0 0 400 100" preserveAspectRatio="none">' +
    series
      .map(
        (s, j) =>
          '<polyline fill="none" stroke="' +
          ['#ffd062', '#79caff'][j] +
          '" stroke-width="2" points="' +
          s
            .map((y, i) =>
              [
                (i * 400) / Math.max(1, s.length - 1),
                k === 4 ? 50 - (46 * y) / max : 95 - (90 * y) / max,
              ].join(','),
            )
            .join(' ') +
          '"/>',
      )
      .join('') +
    '</svg>'
  show(
    'مقارنة التاريخين',
    '<p>بعد ' +
      Math.floor(data.t / 24) +
      ' يومًا من التأسيس • الفرق = ب − أ</p><div class="group"><select id="location">' +
      (a.towns.length >= b.towns.length ? a.towns : b.towns)
        .map(
          (t) =>
            '<option value="' +
            t.id +
            '" ' +
            (t.id === v ? 'selected' : '') +
            '>' +
            t.name +
            '</option>',
        )
        .join('') +
      '</select><select id="metric">' +
      labels
        .map(
          (l, i) => '<option value="' + i + '" ' + (i === k ? 'selected' : '') + '>' + l + '</option>',
        )
        .join('') +
      '</select></div><p><em>أ • ' +
      txt(a.name) +
      '</em> &nbsp; <span style="color:#79caff">ب • ' +
      txt(b.name) +
      '</span></p>' +
      (v >= 4
        ? '<p>أ • ' +
          comparisonOrigin(a.towns, v) +
          ' | ب • ' +
          comparisonOrigin(b.towns, v) +
          '<br>الصفر قبل رحيل المؤسسين يشير إلى أن القرية لم تظهر بعد.</p>'
        : '') +
      (a.rulers && b.rulers
        ? item('الحكم في أ', a.rulers[v] ?? 'لم تتأسس') + item('الحكم في ب', b.rulers[v] ?? 'لم تتأسس')
        : '') +
      chart +
      '<table><tr><th>المؤشر</th><th>أ</th><th>ب</th><th>الفرق</th></tr>' +
      labels
        .map(
          (l, i) =>
            '<tr><td>' +
            l +
            '</td><td>' +
            (a.value[v]?.[i] ?? 0) +
            '</td><td>' +
            (b.value[v]?.[i] ?? 0) +
            '</td><td dir="ltr">' +
            ((b.value[v]?.[i] ?? 0) - (a.value[v]?.[i] ?? 0)) +
            '</td></tr>',
        )
        .join('') +
      '</table><div class="group">' +
      button('branch:' + data.id, 'فتح أ') +
      button('branch:' + data.other, 'فتح ب') +
      button('time', 'خط الزمن') +
      '</div>' +
      data.results
        .map(
          (r, i) =>
            '<h3>أحداث ' +
            (i ? 'ب' : 'أ') +
            '</h3>' +
            r.events
              .slice(0, 3)
              .map((e) => button('past:' + i + ':' + e.tick + ':' + e.at, e.text, e.text, 'item'))
              .join(''),
        )
        .join(''),
  )
  el('location').onchange = () => comparison(data, +val('location'), k)
  el('metric').onchange = () => comparison(data, v, +val('metric'))
}
function preview(at: number) {
  hideInfo()
  speedTo(0)
  pending = { tool: camera.tool, at }
  tell('preview', { action: pending })
}
function reload() {
  close()
  hideInfo()
  reset = true
  toolbar()
  pins = []
  restoreSpeed = 1
}
function choose(v: number) {
  if (dlg.open) toolbar()
  if (camera.tool !== 'inspect') {
    preview(w.towns[v].at)
    return
  }
  close()
  hideInfo()
  chosen = v
  el('info').hidden = false
  details()
}
async function command(s: string) {
  if (!w) return
  const [key, arg, j, k] = s.split(':'),
    id = +arg
  switch (key) {
    case 'intel':
      intelPanel(id)
      break
    case 'spy':
      tell('act', {
        action: { tool: 'spy', at: id, agent: +j, decision: k, to: +(s.split(':')[4] ?? 0) },
      })
      break
    case 'lineage':
    case 'tree':
    case 'desk':
    case 'patrons':
      tell('registry', { screen: key, id })
      break
    case 'branchTree':
      treePanel(id)
      break
    case 'showDesk':
      deskPanel(id)
      break
    case 'review':
      reviewOrder(id)
      break
    case 'authorize': {
      const { tool, at, to, target, decision } = book.choices[id]
      tell('act', { action: { tool, at, to, target, decision } })
      break
    }
    case 'house': {
      tell('act', { action: { tool: 'house', at: id, decision: j, ...(k ? { bride: +k } : {}) } })
      break
    }
    case 'propose': {
      const t = w.towns[id].throne!,
        bride = royals[+j]
      show(
        'عقد الزواج الملكي',
        '<div class="duel wedding">' +
          familyPortrait(t.king, id, 'الملك') +
          pic('rings') +
          familyPortrait(+j, bride.home, 'الأميرة') +
          '</div><p>يعقد الزواج ميثاق دفاع بين ' +
          stateName(w, w.towns[id]) +
          ' و' +
          stateName(w, w.towns[bride.home]) +
          '. يشمل الميثاق كل الأقاليم ويمنع الحملات بين الدولتين.</p><div class="group">' +
          button('house:' + id + ':wedding:' + j, 'تأكيد الزواج', 'تأكيد الزواج والتحالف', 'primary') +
          button('court:' + id, 'تراجع') +
          '</div>',
      )
      break
    }
    case 'court':
      courtPanel(id)
      break
    case 'edict': {
      if (j === 'succession' && k !== 'confirm') {
        const t = w.towns[id].throne!
        show(
          'وفاة الحاكم',
          '<p>سينتهي حكم ' +
            royals[t.king].name +
            ' بوفاته الآن. ' +
            (t.heir === undefined
              ? 'سيختار المجلس حاكمًا جديدًا.'
              : 'سيرث ابنه ' + royals[t.heir].name + ' العرش.') +
            ' قد يزداد سخط الأقاليم بعد انتقال الحكم.</p><div class="group">' +
            button('edict:' + id + ':succession:confirm', 'تأكيد الوفاة', 'تأكيد الوفاة', 'danger') +
            button('court:' + id, 'تراجع') +
            '</div>',
        )
        break
      }
      tell('act', { action: { tool: 'court', at: id, decision: j } })
      break
    }
    case 'vote': {
      const v = w.towns[id],
        c = v.colony!
      show(
        'تصويت ' + v.name,
        '<p>أفضل المواقع حسب أصوات السكان. لكل شخص صوت واحد، ومهنته تحدد أهمية خصوبة الحقل والخشب والأمان والقرب من المياه. عند تعادل الأصوات يحسم متوسط التقييم النتيجة.</p>' +
          c.options
            .map(
              (q, i) =>
                '<h3>' +
                (i === 0 ? 'الموقع الفائز' : 'البديل ' + i) +
                ' • ' +
                q.votes +
                ' صوت</h3>' +
                item('خصوبة الأرض', q.fertility + '%') +
                item('أشجار قريبة', q.timber) +
                item('القرب من النهر', q.water + '/100') +
                item('الأمان', q.safety + '/100') +
                button(
                  'goto:' + q.at,
                  'مشاهدة موقع ' + (i + 1),
                  'عرض على الخريطة (' + (q.at % w.w) + '، ' + row(w, q.at) + ')',
                  'item',
                ),
            )
            .join(''),
      )
      break
    }
    case 'atlas':
      if (w.realms) atlas()
      break
    case 'borders':
      toggleBorders()
      el('borders').setAttribute('aria-pressed', String(camera.borders))
      close()
      toast(camera.borders ? 'ظهرت حدود الدول' : 'أُخفيت حدود الدول')
      break
    case 'council':
      councilPanel()
      break
    case 'politics':
      camera.overlay = camera.overlay === 'diplomacy' ? '' : 'diplomacy'
      close()
      hideInfo()
      break
    case 'pact':
      pactPanel(id, +j)
      break
    case 'decree': {
      if (k === 'raid') {
        show(
          'تأكيد الحملة',
          (w.realms
            ? '<p>الفوز يضمّ القرية إلى دولة المهاجم. إذا كانت عاصمة ستنتقل كل أقاليمها إلى المنتصر.</p>'
            : '') +
            '<p>سيخرج الحرس بمؤونة من المخزن. يمكن أن يتدخل حلفاء الخصم وتفقد القريتان بعض الحراس أو المساكن.</p><div class="group">' +
            button('decree:' + id + ':' + j + ':confirm', 'إعلان الحرب', 'إعلان الحرب', 'danger') +
            button('pact:' + id + ':' + j, 'تراجع') +
            '</div>',
        )
        break
      }
      close()
      hideInfo()
      camera.overlay = 'diplomacy'
      tell('act', {
        action: { tool: 'council', at: id, from: +j, decision: k === 'confirm' ? 'raid' : k },
      })
      break
    }
    case 'goto':
      close()
      hideInfo()
      center(id)
      camera.focus = id
      break
    case 'close':
      close()
      break
    case 'dismiss':
      hideInfo()
      break
    case 'stats':
      stats()
      break
    case 'settings':
      settings()
      break
    case 'help':
      help()
      break
    case 'again':
      tip = true
      toolbar()
      close()
      break
    case 'hint':
      tip = false
      toolbar()
      break
    case 'new':
      show(
        'إنشاء عالم',
        '<p>سيحلّ العالم الجديد محل الجلسة الحالية. يظل الحفظ اليدوي متاحًا.</p><label>بذرة الخريطة</label><input id="seed" maxlength="60" placeholder="اتركه فارغًا لبذرة عشوائية"><label><input type="checkbox" id="big" checked> عالم كبير • 1000 شخص في 4 جماعات</label><div class="group">' +
          button('generate', 'إنشاء العالم', 'إنشاء العالم', 'primary') +
          button('age20', 'عصر الحضارات • من البداية') +
          '</div><h3>سجل الحضارات • 12–20</h3><div class="group">' +
          ageScenes() +
          '</div><h3>العوالم السابقة</h3><div class="group">' +
          button('age11', 'عصر المدن والتجارة • من البداية') +
          '</div><h3>الاقتصاد والمدن والجيوش • 9–11</h3><div class="group">' +
          modernScenes() +
          '</div><h3>العوالم السابقة</h3><div class="group">' +
          button('age8', 'عصر العائلات • من البداية') +
          '</div><h3>عائلات وذكريات • الإصدار 8</h3><div class="group">' +
          scenarios8() +
          '</div><h3>عصر الجواسيس</h3><div class="group">' +
          button('age7', 'عصر الجواسيس • من البداية') +
          '</div><h3>' +
          pic('spy') +
          'عصر الجواسيس • الإصدار 7</h3><div class="group">' +
          scenarios(true) +
          '</div><h3>العوالم السابقة</h3><div class="group">' +
          button('courtAge', 'عصر الدسائس • من البداية') +
          '</div><h3>' +
          pic('mask') +
          'عصر الدسائس • الإصدار 6</h3><div class="group">' +
          scenarios() +
          '</div><h3>صراع العروش • الإصدار 5</h3><div class="group">' +
          button('feuds', 'صراع العروش • من البداية') +
          button('contest', 'صراع الإخوة • اليوم 47') +
          button('civil', 'الحرب الأهلية • اليوم 51') +
          button('divide', 'انقسام المملكة • اليوم 55') +
          button('proposal', 'الزواج الملكي • اليوم 129') +
          button('wed', 'حلف المصاهرة • اليوم 132') +
          '</div><h3>محطات من عصر السلالات</h3><div class="group">' +
          button('dynasty', 'عصر السلالات • الإصدار 4') +
          button('inherit', 'وراثة العرش • اليوم 43') +
          button('uprising', 'ثورة القرى • اليوم 61') +
          button('liberty', 'مملكتان • اليوم 65') +
          button('empire', 'إمبراطورية دار الشمس • اليوم 56') +
          '</div><h3>العوالم القديمة</h3><div class="group">' +
          button('era', 'عصر الممالك • الإصدار 3') +
          button('dawn', 'عصر التأسيس • 120 نسمة') +
          button('restart', 'إعادة وادي الجسر') +
          '</div>',
      )
      break
    case 'world':
      tell('worldbook', { id, tab: +j || 0, target: k === undefined ? undefined : +k })
      break
    case 'walk20':
      close()
      toolbar()
      paint20 = { home: id, kind: 0, person: +j }
      toast('اختر وجهة على اليابسة')
      break
    case 'paint20':
      close()
      toolbar()
      paint20 = { home: id, kind: +j }
      toast('المس أرضًا فارغة للرسم • أداة الفحص للإلغاء')
      break
    case 'turbo20':
      close()
      speedTo(id)
      break
    case 'do20': {
      const parts = s.split(':')
      tell('act', { action: { tool: 'age', at: id, tab: +j, op: k, n: +parts[4], target: +parts[5] } })
      break
    }
    case 'age20':
    case 'diplomacy12':
    case 'agents13':
    case 'ballot14':
    case 'lab15':
    case 'sea16':
    case 'earth17':
    case 'arts18':
    case 'god19':
    case 'archive20':
      scenario(key)
      break
    case 'city':
      cityPanel(id, +j || 0)
      break
    case 'policy':
      tell('act', { action: { tool: 'policy', at: id, decision: j, value: +k } })
      break
    case 'age11':
    case 'trade9':
    case 'bank9':
    case 'build10':
    case 'siege11':
      scenario(key)
      break
    case 'bio':
      tell('bio', { id })
      break
    case 'age8':
    case 'love8':
    case 'learn8':
    case 'inherit8':
    case 'witness8':
    case 'age7':
    case 'spy7':
    case 'catch7':
    case 'army7':
    case 'courtAge':
    case 'tree6':
    case 'plot6':
    case 'danger6':
    case 'heirs6':
    case 'war6':
    case 'patrons6':
      scenario(key)
      break
    case 'feuds':
    case 'contest':
    case 'civil':
    case 'divide':
    case 'proposal':
    case 'wed':
      reload()
      tell('new', {
        config: succession,
        days: (
          { contest: 46, civil: 50, divide: 54, proposal: 128, wed: 131 } as Record<string, number>
        )[key],
      })
      break
    case 'dynasty':
    case 'inherit':
    case 'uprising':
    case 'liberty':
    case 'era':
    case 'empire':
      reload()
      tell('new', {
        config: key === 'era' ? era : dynasty,
        days: ({ inherit: 42, empire: 55, uprising: 60, liberty: 64 } as Record<string, number>)[key],
      })
      break
    case 'dawn':
    case 'generate':
    case 'restart': {
      const config =
        key === 'restart'
          ? initial
          : key === 'dawn'
            ? frontier
            : {
                ...courts,
                espionage: true,
                lives: true,
                civic: true,
                finalAge: true,
                seed: val('seed').trim() || 'land-' + Date.now().toString(36),
                big: (el('big') as HTMLInputElement).checked,
              }
      reload()
      tell('new', { config })
      break
    }
    case 'save':
      tell('save')
      close()
      break
    case 'restore':
    case 'auto': {
      const data = await storage(key === 'auto' ? 'auto' : 'manual')
      close()
      if (data) {
        reload()
        tell('load', { data })
      } else toast('لا يوجد حفظ في هذه الخانة')
      break
    }
    case 'import':
      el('file').click()
      break
    case 'download':
      tell('export')
      break
    case 'layers':
      show(
        'طبقات الخريطة',
        '<div class="group">' +
          (w.realms
            ? button('borders', camera.borders ? 'إخفاء الحدود' : 'إظهار الحدود') +
              button('atlas', 'سجل الممالك')
            : '') +
          (w.saga
            ? ['health', 'science', 'culture', 'economy', 'people', 'defense', 'spy']
                .map((x, i) =>
                  button(
                    'layer:' + x,
                    ['الصحة', 'التقدم العلمي', 'الثقافة', 'الاقتصاد', 'السكان', 'الدفاع', 'المخابرات'][
                      i
                    ],
                  ),
                )
                .join('')
            : '') +
          button('layer:none', 'طبيعية') +
          button('layer:roads', 'مسارات الطرق') +
          button('layer:wet', 'رطوبة الحقول') +
          '</div><p>الأزرق الداكن يدل على رطوبة أعلى. افحص الحقل لقراءة النسبة الدقيقة.</p>',
      )
      break
    case 'layer':
      camera.overlay = arg
      close()
      break
    case 'in':
      zoom(1.25)
      break
    case 'out':
      zoom(0.8)
      break
    case 'home':
      home()
      hideInfo()
      break
    case 'log':
      if (touch()) events()
      else {
        collapse = !collapse
        refresh()
      }
      break
    case 'events':
      events()
      break
    case 'event': {
      const e = w.events.find((a) => a.id === id)
      if (!e) break
      close()
      toolbar()
      hideInfo()
      center(e.at)
      if (e.person >= 0) inspectPerson(e.person, false)
      else {
        cell = e.at
        camera.focus = e.at
        el('info').hidden = false
        details()
      }
      break
    }
    case 'person':
      inspectPerson(id, true)
      break
    case 'field':
      hideInfo()
      center(w.towns[id].field)
      cell = camera.focus = w.towns[id].field
      el('info').hidden = false
      details()
      break
    case 'town':
      if (dlg.open) center(w.towns[id].at)
      choose(id)
      break
    case 'residents': {
      let list = ''
      for (let i = 0; i < people.length; i += 4)
        if (people[i] >= 0 && people[i + 2] === id)
          list += button(
            (w.civic ? 'bio:' : 'person:') + i / 4,
            'شخص ' + (1 + i / 4),
            pic('people') + ' شخص ' + (1 + i / 4) + '<b>' + jobs[people[i + 1]] + '</b>',
            'item',
          )
      show('سكان ' + w.towns[id].name, list)
      break
    }
    case 'pin':
      if (p) {
        pins = pins.includes(p.id) ? pins.filter((i) => i !== p!.id) : [...pins, p.id]
        details()
        toast('قائمة التثبيت في إحصائيات العالم')
      }
      break
    case 'follow':
      camera.track = !camera.track
      if (p && camera.track) center(p.at)
      details()
      break
    case 'tool':
      hideInfo()
      tip = false
      toolbar(arg as Tool)
      if (arg === 'bridge' && !w.big && touch()) center(w.bridges[0])
      break
    case 'cross':
      toolbar('bridge')
      preview(id)
      break
    case 'cancel':
      toolbar()
      break
    case 'apply':
      if (pending) {
        tell('act', { action: pending })
        toolbar()
        toast('تم تنفيذ التدخل • اضغط تشغيل لمتابعة الأثر')
      }
      break
    case 'calendar':
      show(
        'الزمن',
        item('الفصل', seasons[season(w)]) +
          item('الساعة', (w.t % 24) + ':00') +
          '<p>24 خطوة في اليوم و30 يومًا في الفصل.</p><div class="group">' +
          button('step', 'تقدّم خطوة') +
          button('day', 'تقدّم يومًا') +
          button('time', 'خط الزمن') +
          '</div>',
      )
      break
    case 'step':
    case 'day':
      close()
      toolbar()
      tell('advance', { n: key === 'day' ? 24 : 1 })
      break
    case 'play':
      if (pending) toolbar()
      speedTo(speed ? 0 : restoreSpeed)
      break
    case 'speed':
      if (pending) toolbar()
      speedTo(id)
      break
    case 'time':
      toolbar()
      timeline()
      break
    case 'undo':
      hideInfo()
      close()
      tell('undo')
      toast('فتحنا مسارًا مستقلًا قبل التدخّل')
      break
    case 'fork':
      tell('fork', { name: val('branchName').trim() })
      close()
      toast('تم إنشاء مسار مستقل')
      break
    case 'moment':
      hideInfo()
      close()
      tell('jump', { id: current, t: id })
      center(+j)
      camera.focus = +j
      toast('شغّل الزمن لمتابعة الحدث')
      break
    case 'rewind': {
      const t = +val('seek')
      hideInfo()
      tell('jump', { id: current, t })
      close()
      toast('التدخل في الماضي ينشئ مسارًا جديدًا')
      break
    }
    case 'branch':
      hideInfo()
      tell('jump', { id, t: branches[id].end })
      close()
      break
    case 'past':
      if (summary) {
        hideInfo()
        tell('jump', { id: id ? summary.other : summary.id, t: +j })
        center(+k)
        camera.focus = +k
        close()
      }
      break
    case 'demo':
      reload()
      tell('demo')
      break
    case 'compare': {
      const a = +val('one'),
        b = +val('two'),
        d = +val('days')
      if (a === b || d < 0 || d > 120 || !Number.isInteger(d)) {
        ;(el('days') as HTMLInputElement).setCustomValidity(
          'اختر مسارين مختلفين ومدة صحيحة حتى 120 يومًا',
        )
        ;(el('days') as HTMLInputElement).reportValidity()
        break
      }
      tell('compare', { id: a, other: b, t: Math.max(branches[a].start, branches[b].start) + d * 24 })
      close()
      break
    }
  }
}
document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest<HTMLElement>('[data-do]')
  if (a)
    command(a.dataset.do!).catch(() => {
      close()
      toast('تعذّرت العملية. جرّب تصدير ملف الحفظ.')
    })
  else if (e.target === dlg) {
    const r = dlg.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
  }
})
el('file').onchange = async (e) => {
  const input = e.target as HTMLInputElement
  try {
    const file = input.files![0]
    if (file.size > 10e6) throw Error()
    const data = JSON.parse(await file.text())
    reload()
    tell('load', { data })
  } catch {
    close()
    toast('ملف غير صالح أو كبير جدًا')
  } finally {
    input.value = ''
  }
}
document.addEventListener('keydown', (e) => {
  if (dlg.open || ['INPUT', 'SELECT'].includes((e.target as HTMLElement).tagName)) return
  if (e.code === 'Space') {
    e.preventDefault()
    if (!e.repeat) command('play')
  }
  if (e.key === 'Escape') {
    hideInfo()
    toolbar()
  }
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && speed) speedTo(0)
})
const fingers = new Map<number, [number, number]>()
let dragged = false,
  downX = 0,
  downY = 0
function spacing() {
  const [a, b] = [...fingers.values()]
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}
root.onpointerdown = (e) => {
  if (e.button !== 0 || (e.target as Element).closest('button,.panel,#mini')) return
  downX = e.clientX
  downY = e.clientY
  fingers.set(e.pointerId, [downX, downY])
  dragged = fingers.size > 1
  root.setPointerCapture(e.pointerId)
}
root.onpointermove = (e) => {
  camera.hover = position(e)
  const prev = fingers.get(e.pointerId)
  if (!prev) return
  const s = fingers.size === 2 ? spacing() : 0
  fingers.set(e.pointerId, [e.clientX, e.clientY])
  if (s) {
    zoom(spacing() / s)
    dragged = true
  } else if (dragged || Math.hypot(e.clientX - downX, e.clientY - downY) > 5) {
    dragged = true
    pan(e.clientX - prev[0], e.clientY - prev[1])
  }
}
root.onpointercancel = (e) => fingers.delete(e.pointerId)
root.onpointerup = (e) => {
  if (!fingers.delete(e.pointerId) || dragged || !w) return
  const at = position(e)
  if (at < 0) return
  if (paint20 && w.saga) {
    const { home, kind, person } = paint20
    paint20 = undefined
    if (person !== undefined) {
      tell('act', { action: { tool: 'age', at: home, op: 'walk', tab: 7, n: at, target: person } })
      inspectPerson(person, true)
      return
    }
    tell('act', { action: { tool: 'age', at: home, op: 'terrain', tab: 7, n: kind, target: at } })
    return
  }
  if (camera.tool !== 'inspect') {
    preview(at)
    return
  }
  const id = actorAt(e)
  if (id >= 0) {
    inspectPerson(id)
    return
  }
  const site = w.towns.find((t) => t.city?.project?.at === at || t.city?.sites.some((s) => s.at === at))
  if (site) {
    cityPanel(site.id, 1)
    return
  }
  const v = w.towns.find((t) => dist(w, at, t.at) < 3 || t.houses.includes(at))
  if (v) {
    choose(v.id)
    return
  }
  hideInfo()
  cell = at
  camera.focus = at
  el('info').hidden = false
  details()
}
root.onwheel = (e) => {
  if ((e.target as Element).closest('#info')) return
  e.preventDefault()
  zoom(e.deltaY > 0 ? 0.89 : 1.12, e.clientX, e.clientY - root.getBoundingClientRect().top)
}
worker.onmessage = async ({ data: m }) => {
  if (m.kind === 'view') {
    houses = m.houses
    royals = m.royals
    fronts = m.fronts
    w = {
      ...w,
      crowns: false,
      feuds: false,
      intrigue: false,
      espionage: false,
      lives: false,
      civic: false,
      finalAge: false,
      saga: undefined,
      agents: undefined,
      reports: undefined,
      schemes: undefined,
      weddings: undefined,
      chronicle: undefined,
      realms: false,
      frontier: false,
      ...m.ground,
      ...m.world,
    }
    if (reset) {
      tip = true
      toolbar()
      camera.overlay = ''
      camera.borders = true
    }
    if (tip && w.frontier && w.t > 12) {
      tip = false
      toolbar()
    }
    canUndo = m.canUndo
    people = m.figures
    speed = m.speed
    current = m.current
    branches = m.branches
    if (camera.select === m.selected && m.person) {
      p = m.person
      el('info').hidden = false
    }
    setView(w, m.figures, speed, reset)
    refresh()
    reset = false
    statsText =
      'FPS ' +
      camera.fps +
      ' | p95 ' +
      m.p95.toFixed(2) +
      'ms\n' +
      m.actual.toFixed(1) +
      'x | ' +
      w.paths +
      ' moves | ' +
      lastSize +
      ' KB'
    el('perf').textContent = statsText
    if (summary && previewed) {
      comparison(summary)
      previewed = false
    }
    tell('ack')
    if (linkedScene) {
      const scene = linkedScene
      linkedScene = null
      if (Object.hasOwn(starts, scene)) scenario(scene, true)
    }
  } else if (m.kind === 'screen') {
    command(m.key)
  } else if (m.kind === 'worldbook' && w.saga) {
    show(pic('crown') + 'عصر الحضارات', atlasBody(w, m, button))
    if (m.tab === 8 && m.borders) {
      const canvas = el('history20') as HTMLCanvasElement
      const g = canvas.getContext('2d')!,
        cells = m.borders[+val('target20')]
      for (let i = 0; i < cells.length; i++) {
        const k = cells[i]
        g.fillStyle =
          k === '~'
            ? '#245875'
            : k === '^'
              ? '#807b70'
              : k === '.'
                ? '#394b44'
                : 'hsl(' + (k.charCodeAt(0) - 65) * 83 + ' 49% 48%)'
        g.fillRect(i % w.w, Math.floor(i / w.w), 1, 1)
      }
    }
    el('home20').onchange = () => command('world:' + val('home20') + ':' + m.tab)
    if (el('target20'))
      el('target20').onchange = () => command('world:' + m.id + ':' + m.tab + ':' + val('target20'))
  } else if (m.kind === 'bio') {
    bio(m.data)
  } else if (m.kind === 'registry') {
    book = m.book
    if (m.screen === 'desk') deskPanel(m.id, m.notice)
    else if (m.screen === 'patrons') patronPanel(m.id)
    else
      treePanel(m.screen === 'tree' ? m.id : (w.towns[m.id]?.throne?.king ?? book.reigns.at(-1)?.king))
  } else if (m.kind === 'enacted') {
    const before = dlg.scrollTop
    if (dlg.open) {
      courtPanel(w.towns[m.id].ruler ?? m.id)
      dlg.scrollTop = m.house ? 0 : before
    }
  } else if (m.kind === 'royalAlarm') {
    toast(m.text)
    camera.track = false
    center(m.at)
  } else if (m.kind === 'alarm') {
    camera.overlay = 'diplomacy'
    toast('اندلعت حرب • توقف الزمن لمراجعة الجبهة')
  } else if (m.kind === 'accepted') {
    toast('تم تسجيل قرار المجلس • شغّل الزمن لمتابعة الأثر')
  } else if (m.kind === 'preview' && pending) {
    camera.area = m.area
    el('hint').hidden = true
    el('preview').hidden = false
    put(
      'preview',
      '<div>' +
        m.msg +
        '<br><small>' +
        m.area.length +
        ' خلية متأثرة</small></div>' +
        button('apply', 'تأكيد', 'تأكيد', 'primary') +
        button('cancel', 'إلغاء'),
    )
  } else if (m.kind === 'compare') {
    summary = m
    previewed = true
  } else if (m.kind === 'save') {
    lastSize = Math.ceil(new Blob([JSON.stringify(m.data)]).size / 1024)
    try {
      await storage(m.auto ? 'auto' : 'manual', m.data)
      if (!m.auto) toast('تم حفظ العالم على هذا الجهاز')
    } catch {
      toast('الحفظ المحلي غير متاح. صدّر العالم من الإعدادات.')
    }
  } else if (m.kind === 'export') {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(m.data)], { type: 'application/json' }))
    a.download = 'god-mode.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  } else if (m.kind === 'error') toast(m.text)
}
worker.onerror = () => toast('تعذّر تشغيل المحاكاة')

function foundingInfo(id: number) {
  const v = w.towns[id],
    c = v.colony
  if (!c) return ''
  const q = c.options[0]
  return (
    '<div class="founding">' +
    (c.phase < 9
      ? '<h3>' +
        phases[c.phase] +
        '</h3>' +
        (c.cost
          ? '<progress max="' +
            c.cost +
            '" value="' +
            c.progress +
            '"></progress>' +
            item('خشب المرحلة', c.progress + ' / ' + c.cost)
          : '')
      : item('يوم التأسيس', day(c.settled)) + item('التحصين', c.fort + ' / 3')) +
    (q
      ? '<p>اختار ' +
        q.votes +
        ' من السكان هذا الموقع • خصوبة ' +
        q.fertility +
        '٪، ' +
        q.timber +
        ' شجرة قريبة، وأمان ' +
        q.safety +
        ' من 100.</p>' +
        item('خشب مستهلك في التأسيس', c.woodSpent + ' / 56') +
        button('vote:' + id, 'نتيجة التصويت', 'نتيجة التصويت وأفضل المواقع', 'item')
      : '<p>يقيّم كل شخص خصوبة التربة والقرب من النهر والأمان والأشجار حسب مهنته. شغّل الساعة لبدء التصويت.</p>') +
    '<div class="group">' +
    button('council', 'مجلس القرى') +
    button('goto:' + c.target, 'رؤية الموقع') +
    '</div></div>'
  )
}
function guardsCount(id: number) {
  let n = 0
  for (let i = 0; i < people.length; i += 4)
    if (people[i] >= 0 && people[i + 1] === 4 && people[i + 2] === id && people[i + 3] === 0) n++
  return n
}
function faction(id: number) {
  return (
    '<span class="faction" style="--team:' +
    colors[lord(w.towns[id])] +
    '">' +
    svg(Flag) +
    w.towns[id].name +
    '</span>'
  )
}
function councilPanel(filter = -1) {
  const ready = w.towns.filter((v) => v.colony?.phase === 9 && v.pop).length
  const links = w.links
    .map((l, i) => {
      if (filter >= 0 && filter !== l.a && filter !== l.b) return ''
      const active = w.towns[l.a].colony?.phase === 9 && w.towns[l.b].colony?.phase === 9
      return button(
        'pact:' + i + ':' + l.a,
        'علاقات ' + w.towns[l.a].name + ' و' + w.towns[l.b].name,
        '<span>' +
          faction(l.a) +
          ' ' +
          faction(l.b) +
          '</span><b class="badge" data-kind="' +
          l.status +
          '">' +
          (active ? (l.pact?.royal ? 'مصاهرة' : l.status) : 'قيد التأسيس') +
          '</b>' +
          svg(ArrowLeft),
        'item pair',
      )
    })
    .join('')
  show(
    'مجلس القرى',
    '<div class="overview">' +
      item(pic('house') + ' تأسست', ready + '/' + w.towns.length) +
      item(pic('shield') + ' تحالفات', w.links.filter((l) => l.status === 'تحالف').length) +
      item(pic('swords') + ' حروب', w.links.filter((l) => l.pact?.war).length) +
      '</div><p>' +
      (ready < 2
        ? 'تبدأ المفاوضات بعد استقرار جماعتين. شغّل الزمن أو تقدّم يومًا من هنا.'
        : 'اختر قريتين لمراجعة أسباب علاقتهما وإصدار قرار.') +
      '</p><label class="alarm"><input type="checkbox" id="alarm" ' +
      (pauseOnWar ? 'checked' : '') +
      '> إيقاف الزمن عند إعلان حرب جديدة</label>' +
      (w.crowns ? dynastyAlarm() : '') +
      (w.realms
        ? '<div class="group">' +
          button('atlas', 'سجل الممالك', pic('crown') + 'سجل الممالك') +
          (w.towns.length > 4
            ? '<select id="pairFilter" aria-label="تصفية العلاقات"><option value="-1">كل القرى</option>' +
              w.towns
                .map(
                  (v) =>
                    '<option value="' +
                    v.id +
                    '" ' +
                    (filter === v.id ? 'selected' : '') +
                    '>' +
                    v.name +
                    '</option>',
                )
                .join('') +
              '</select>'
            : '') +
          '</div>'
        : '') +
      links +
      '<div class="group">' +
      button('politics', camera.overlay === 'diplomacy' ? 'إخفاء العلاقات' : 'خريطة العلاقات') +
      button('day', 'تقدّم يومًا') +
      '</div><p>الأحمر للحرب، الأزرق للتحالف، البرتقالي للحظر، والذهبي للتجارة والهدنة.</p><h3>سجل المجلس</h3>' +
      (w.events
        .filter((e) =>
          ['shield', 'swords', 'flag', 'crown', 'people', 'rings', 'banner', 'mask', 'skull'].includes(
            e.icon,
          ),
        )
        .slice(0, 10)
        .map(eventButton)
        .join('') || '<p>ما زالت الجماعات تستكشف الأرض.</p>'),
  )
  bindAlarm()
  if (el('pairFilter')) el('pairFilter').onchange = () => councilPanel(+val('pairFilter'))
  el('alarm').onchange = () => {
    pauseOnWar = (el('alarm') as HTMLInputElement).checked
    tell('watch', { enabled: pauseOnWar })
  }
}
function pactPanel(index: number, from: number) {
  const l = w.links[index],
    p = l.pact!,
    war = p.war
  const to = from === l.a ? l.b : l.a,
    a = w.towns[from],
    b = w.towns[to]
  const order = (k: string, t: string, cls = 'sub') =>
    button('decree:' + index + ':' + from + ':' + k, t, t, cls)
  const ready = [a, b].every((v) => v.pop && v.colony?.phase === 9)
  const truce = p.until > w.t
  let actions = ''
  if (ready) {
    if (war)
      actions =
        order('peace', 'وساطة وهدنة', 'primary') + button('goto:' + w.towns[war.to].at, 'رؤية الجبهة')
    else if (p.royal) actions = order('aid', 'إرسال معونة') + button('court:' + lord(a), 'حلف المصاهرة')
    else if (w.towns[lord(a)].crisis || w.towns[lord(b)].crisis)
      actions = '<p>صراع العرش يوقف الحملات الجديدة.</p>'
    else if (a.revolt || b.revolt) actions = '<p>تتوقف قرارات المجلس حتى حسم التمرّد.</p>'
    else
      actions =
        order('aid', 'إرسال معونة') +
        (sameFlag(a, b)
          ? ''
          : l.status === 'تحالف'
            ? order('leave', 'فسخ الميثاق')
            : truce
              ? ''
              : (l.trust >= 40 ? order('alliance', 'ميثاق دفاع', 'primary') : '') +
                order('raid', w.realms ? 'حملة احتلال' : 'إطلاق حملة', 'danger'))
  }
  show(
    'العلاقات • ' + l.status,
    '<div class="pairDir">' +
      faction(from) +
      svg(ArrowLeft) +
      faction(to) +
      button('pact:' + index + ':' + to, 'عكس الطرفين') +
      '</div><p>' +
      l.why +
      '</p>' +
      (w.realms
        ? item('الدولة المرسلة', stateName(w, a)) + item('الدولة المستقبلة', stateName(w, b))
        : '') +
      item('الثقة', l.trust + ' / 100') +
      '<progress value="' +
      l.trust +
      '" max="100"></progress>' +
      item('التوتر', p.pressure + ' / 100') +
      '<progress class="red" value="' +
      p.pressure +
      '" max="100"></progress>' +
      item('الحرس في ' + a.name + ' و' + b.name, guardsCount(from) + ' • ' + guardsCount(to)) +
      item('الحبوب الممنوحة بين الطرفين', p.aid) +
      item('عدد الحروب', p.battles) +
      item('قتلى المعارك السابقة', p.fallen || 0) +
      (truce ? item('الهدنة المتبقية', Math.ceil((p.until - w.t) / 24) + ' يوم') : '') +
      (war
        ? '<h3>' +
          pic('swords') +
          ' هجوم ' +
          w.towns[war.from].name +
          ' على ' +
          w.towns[war.to].name +
          '</h3>' +
          item('القوة المهاجمة', war.units.filter((i) => people[i * 4] >= 0).length) +
          item('نجدة الحلفاء', war.support.filter((i) => people[i * 4] >= 0).length) +
          (war.units.some((i) => people[i * 4] >= 0)
            ? button(
                'person:' + war.units.find((i) => people[i * 4] >= 0),
                'تتبّع مهاجم',
                'تتبّع مهاجم على الخريطة',
                'item',
              )
            : '') +
          item('جولات القتال', war.round) +
          item('خسائر المهاجم والمدافع', war.losses.join(' • ')) +
          (war.blocked ? '<p>طريق الحملة مقطوع.</p>' : '')
        : p.verdict
          ? '<p>آخر نتيجة • ' + p.verdict + '</p>'
          : '') +
      '<p>' +
      (ready
        ? 'القرار يصدر من ' + a.name + '. المعونة تتطلب طريقًا وفائض يومين، والميثاق يتطلب 40 ثقة.'
        : 'لا يمكن إصدار قرار قبل تأسيس القريتين ووجود سكان فيهما.') +
      '</p>' +
      '<div class="group">' +
      actions +
      '</div><div class="group">' +
      button('council', 'رجوع للمجلس') +
      '</div>',
  )
}

function comparisonOrigin(towns: Compare['results'][number]['towns'], id: number) {
  const t = towns[id]
  if (!t) return 'لم تتأسس'
  return 'من ' + towns[t.parent!].name + ' • حكم ' + towns[t.ruler!].name
}
function realmInfo(id: number) {
  if (!w.realms) return ''
  const v = w.towns[id],
    n = members(w, v).length,
    root = w.towns[lord(v)]
  return (
    '<section class="rule" style="--team:' +
    colors[root.id] +
    '">' +
    (standing(v)
      ? item(
          root === v ? (v.throne || n > 1 ? 'العاصمة' : 'الحكم') : 'تتبع',
          root.throne || n > 1 ? stateName(w, v) : rank(n),
        ) +
        (v.claim ? '<small>' + v.claim + ' • يوم ' + day(v.annexed!) + '</small>' : '') +
        (root !== v ? item('ذهب أُرسل للعاصمة', v.tribute ?? 0) : '')
      : '') +
    (root.throne
      ? item('الحاكم', royals[root.throne.king].name) +
        (root !== v ? unrestMeter(v.id) : '') +
        button('court:' + root.id, 'البلاط الملكي', pic('crown') + 'البلاط الملكي', 'item')
      : '') +
    (v.parent !== undefined
      ? item('القرية الأم', w.towns[v.parent].name) + item('عدد المؤسسين', v.foundedBy!)
      : '') +
    (standing(v)
      ? item('حدّ الانقسام', '<bdi dir="ltr">' + v.pop + ' / ' + splitAt(w) + '</bdi>') +
        '<progress max="' +
        splitAt(w) +
        '" value="' +
        v.pop +
        '"></progress><small>' +
        expansion(w, v) +
        '</small>'
      : '') +
    button('atlas', 'سجل الممالك', pic('crown') + 'سجل الممالك', 'item') +
    '</section>'
  )
}

function atlas() {
  const states = w.towns
    .filter((v) => standing(v) && lord(v) === v.id)
    .map((capital) => {
      const towns = members(w, capital).sort((a, b) => Number(b === capital) - Number(a === capital))
      const population = towns.reduce((s, t) => s + t.pop, 0)
      let area = 0
      for (let i = 0; i < w.w * w.h; i++) if (rulerAt(i) === capital.id) area++
      return { capital, towns, population, area }
    })
    .sort((a, b) => b.towns.length - a.towns.length || b.population - a.population)
  const total = w.towns.filter(standing).length
  const building = w.towns.filter((t) => t.pop && !standing(t))
  const cards = states
    .map(
      ({ capital, towns, population, area }) =>
        '<section class="rule realmCard" style="--team:' +
        colors[capital.id] +
        '">' +
        '<h3>' +
        (capital.throne || towns.length > 1 ? pic('crown') : svg(Flag)) +
        stateName(w, capital) +
        '<small>' +
        (towns.length > 1 ? towns.length + ' قرى' : capital.throne ? 'إمارة' : 'مستقلة') +
        '</small></h3>' +
        '<p>' +
        population +
        ' نسمة • ' +
        area +
        ' مربّع أرض' +
        (towns.length > 1 ? ' • العاصمة ' + capital.name : '') +
        '</p>' +
        (capital.throne ? courtLink(capital.id) : '') +
        '<div class="chips">' +
        towns
          .map((t) => button('town:' + t.id, 'فحص ' + t.name, faction(t.id) + ' <b>' + t.pop + '</b>'))
          .join('') +
        '</div></section>',
    )
    .join('')
  show(
    'سجل الممالك والإمبراطوريات',
    '<div class="overview">' +
      item(pic('house') + ' قرى', total) +
      item(pic('flag') + ' دول', states.length) +
      item(pic('people') + ' قيد البناء', building.length) +
      '</div>' +
      '<div class="group">' +
      button('borders', camera.borders ? 'إخفاء الحدود' : 'إظهار الحدود') +
      button('council', 'مجلس القرى') +
      '</div>' +
      (w.saga
        ? button(
            'world:0:8',
            'سجل الحضارات',
            pic('crown') + 'سجل الحضارات • الدبلوماسية والعلوم والقدرات',
            'agency',
          )
        : '') +
      (w.civic
        ? button('city:0', 'الاقتصاد والمدن والجيوش', pic('coin') + 'الاقتصاد والمدن والجيوش', 'agency')
        : '') +
      (w.lives ? button('bio:0', 'قصة سليم النجار', pic('people') + 'قصة سليم النجار', 'agency') : '') +
      (w.espionage ? bureau(-1) : '') +
      (w.intrigue
        ? '<div class="courtNav">' +
          button('lineage:-1', 'شجرات النسب', pic('pedigree') + 'شجرات النسب') +
          button('desk:-1', 'مجلس الدسائس', pic('mask') + 'مجلس الدسائس') +
          '</div>'
        : '') +
      (w.crowns && states.every((s) => !s.capital.throne)
        ? '<p>يظهر البلاط الملكي عند خضوع قريتين لحاكم واحد.</p>' + button('new', 'اختيار سيناريو جاهز')
        : '') +
      (total === 0
        ? '<p>شغّل الزمن لتختار الجماعات مواقعها. تظهر الحدود بعد اكتمال دار المجلس.</p>'
        : '') +
      cards +
      (building.length
        ? '<h3>قيد التأسيس</h3>' +
          building
            .map((v) =>
              button(
                'town:' + v.id,
                'فحص ' + v.name,
                faction(v.id) +
                  ' • ' +
                  phases[v.colony!.phase] +
                  (v.parent !== undefined ? ' • من ' + w.towns[v.parent].name : ''),
                'item',
              ),
            )
            .join('')
        : '') +
      milestones() +
      '<p>قريتان تحت حكم واحد تكوّنان مملكة، وأربع قرى تكوّن إمبراطورية. تستقبل العاصمة كل خمسة أيام ضريبة الأقاليم إذا توفر طريق وفائض. النسبة الافتراضية ٢٪. عند سقوطها تنتقل كل أقاليمها للمنتصر.</p>' +
      (w.feuds
        ? '<h3>تجارب جاهزة</h3><p>احفظ جلستك يدويًا أولًا. كل تجربة تفتح عالمًا جديدًا.</p><div class="group">' +
          (w.intrigue
            ? scenarios(!!w.espionage)
            : button('contest', 'صراع الإخوة') +
              button('proposal', 'الزواج الملكي') +
              button('divide', 'انقسام المملكة')) +
          '</div>'
        : '<h3>تجربة جاهزة</h3><p>افتح عالمًا بعد 55 يومًا من المحاكاة وشاهد حدود إمبراطورية دار الشمس. سيحلّ محل الجلسة الحالية. احفظها يدويًا أولًا للعودة إليها.</p><div class="group">' +
          button(
            'empire',
            'فتح إمبراطورية دار الشمس',
            pic('crown') + 'فتح إمبراطورية دار الشمس',
            'primary',
          ) +
          '</div>'),
  )
}

function milestones() {
  if (!w.realms || !w.chronicle?.length) return ''
  return (
    '<h3>' +
    (w.feuds ? 'محطات الحكم والتوسّع' : 'محطات التوسّع') +
    '</h3><p>اضغط على الحدث للرجوع إلى اللحظة التي سبقته. يظلّ مستقبل المسار محفوظًا.</p><div class="moments">' +
    w.chronicle
      .map((e) =>
        button(
          'moment:' + Math.max(0, e.tick - 1) + ':' + e.at,
          e.text,
          pic(e.icon) + '<span>' + e.text + '</span><b>يوم ' + day(e.tick) + '</b>',
          'item',
        ),
      )
      .join('') +
    '</div>'
  )
}

function royalRole(p: Person) {
  const root = w.towns[lord(w.towns[p.home])],
    t = root.throne
  if (root.crisis?.rival === p.id)
    return button(
      'court:' + root.id,
      'صراع العرش',
      pic('swords') + 'المنافس على العرش • ' + root.name,
      'item',
    )
  const match = w.weddings?.find((m) => m.bride === p.id)
  if (match)
    return button(
      'court:' + match.from,
      'حلف المصاهرة',
      pic('rings') + 'زوجة ملك ' + w.towns[match.from].name,
      'item',
    )
  if (!t || (!t.line.includes(p.id) && t.heir !== p.id)) return ''
  const title =
    p.id === t.king ? (p.male ? 'الملك' : 'الملكة') : t.heir === p.id ? 'وليّ العهد' : 'حاكم سابق'
  return button(
    'court:' + root.id,
    'البلاط الملكي',
    pic('crown') + title + ' • ' + stateName(w, root),
    'item',
  )
}
function courtLink(id: number) {
  const root = w.towns[id],
    t = root.throne!
  const king = royals[t.king]
  return button(
    'court:' + id,
    'البلاط الملكي في ' + root.name,
    '<img class="miniBust" alt="" src="' +
      portrait(king.id, king.age, id, true, !king.male) +
      '"><span>' +
      (king.male ? 'الملك ' : 'الملكة ') +
      king.name +
      '<small>' +
      (root.crisis
        ? root.crisis.phase === 'battle'
          ? 'حرب أهلية'
          : 'نزاع على العرش'
        : w.weddings?.some((m) => m.from === id || m.to === id)
          ? 'حلف مصاهرة'
          : houses[id]?.offers.length
            ? 'زواج متاح'
            : t.heir !== undefined
              ? 'وليّ العهد • ' + royals[t.heir].name
              : king.age < 16
                ? 'وصاية المجلس'
                : 'لم يُحدّد وريث بعد') +
      '</small></span><b>البلاط الملكي</b>' +
      svg(ArrowLeft),
    'toCourt',
  )
}
function unrestMeter(id: number) {
  const v = w.towns[id],
    value = v.unrest ?? 0
  return (
    '<div class="unrest ' +
    (value >= 65 ? 'angry' : '') +
    '">' +
    item(v.revolt ? 'تمرّد للاستقلال' : 'سخط السكان', value + '٪') +
    '<div class="track"><i style="width:' +
    value +
    '%"></i></div><small>' +
    (v.revolt ? 'الضرائب معلّقة • الحسم يوم ' + day(v.revolt.until) : (v.grievance ?? 'احتلال حديث')) +
    '</small></div>'
  )
}
function royalCard(id: number, root: number, crowned: boolean) {
  const p = royals[id]
  return button(
    'person:' + id,
    'تتبّع ' + p.name,
    '<img alt="" src="' +
      portrait(id, p.age, root, crowned, !p.male) +
      '"><span><small>' +
      (crowned ? (p.male ? 'الملك' : 'الملكة') : 'وليّ العهد') +
      '</small><b>' +
      p.name +
      '</b><small>' +
      p.age +
      (p.age >= 3 && p.age <= 10 ? ' سنوات • ' : ' سنة • ') +
      (p.age < 16 && crowned ? 'وصاية المجلس' : 'صحة ' + p.hp + '٪') +
      '</small></span>',
    'portrait',
  )
}
function provinceCard(id: number) {
  const t = w.towns[id],
    rate = t.tax ?? 2
  const relief = Math.max(t.calmUntil ?? 0, (t.agitation ?? -240) + 240)
  const taxControl = (key: string, label: string, n: number) =>
    button('edict:' + id + ':' + key, label, label, n === rate ? 'active' : '')
  return (
    '<section class="province"><div class="provinceHead">' +
    button('town:' + id, 'فحص ' + t.name, faction(id) + svg(ArrowLeft), '') +
    '<small>' +
    t.pop +
    ' نسمة • ' +
    guardsCount(id) +
    ' حرس</small></div>' +
    unrestMeter(id) +
    (t.revolt || w.towns[lord(t)].crisis
      ? ''
      : '<div class="levy"><span>الضريبة</span>' +
        taxControl('exempt', 'إعفاء', 0) +
        taxControl('normal', '٢٪', 2) +
        taxControl('heavy', '٥٪', 5) +
        (relief > w.t
          ? '<small>هدوء حتى يوم ' + day(relief) + '</small>'
          : button('edict:' + id + ':revolt', 'دعم الاستقلال', 'دعم الاستقلال', 'spark')) +
        '</div>') +
    '</section>'
  )
}
function courtPanel(id: number) {
  const v = w.towns[id],
    t = v?.throne
  if (!t) return atlas()
  const provinces = members(w, v).filter((b) => b !== v)
  const protesting = provinces.find((b) => b.revolt)
  const front = protesting && fronts[protesting.revolt!.leader]
  const history = t.line.map((i) => royals[i].name).join(' ← ')
  show(
    'بلاط ' + stateName(w, v),
    (w.espionage ? bureau(id) : '') +
      (w.intrigue
        ? '<div class="courtNav">' +
          button('lineage:' + id, 'شجرة النسب', pic('pedigree') + 'شجرة النسب') +
          button(
            'desk:' + id,
            'مجلس الدسائس',
            pic('mask') + (w.schemes?.some((s) => s.to === id) ? 'خطر في البلاط' : 'مجلس الدسائس'),
          ) +
          '</div>'
        : '') +
      (v.crisis
        ? contenders(id)
        : '<div class="royalCourt" style="--team:' +
          colors[v.id] +
          '"><div class="royalPair">' +
          royalCard(t.king, id, true) +
          (t.heir !== undefined
            ? royalCard(t.heir, id, false)
            : '<div class="noHeir"><b>لا يوجد ابن وارث</b><small>يختار المجلس خلفًا عند الوفاة</small></div>') +
          '</div>' +
          '<div class="succession"><span>منذ يوم ' +
          day(t.since) +
          ' • ' +
          (t.line.length > 1 ? history : 'بداية السلالة') +
          '</span>' +
          button('edict:' + id + ':succession', 'وفاة الحاكم', 'وفاة الحاكم', 'fate') +
          '</div></div>') +
      (w.feuds && !v.crisis ? marriagePanel(id) : '') +
      (front
        ? '<section class="conflict"><h3>' +
          pic('swords') +
          ' ثورة ' +
          front.bloc.join(' و') +
          '</h3>' +
          item('قوة الثوّار', front.rebels.toFixed(1)) +
          item('قوة التاج', front.connected ? front.defense.toFixed(1) : 'طريق مقطوع') +
          '<p>يُحسم التمرّد يوم ' +
          day(protesting!.revolt!.until) +
          ' حسب الحرس المتاح والطعام والأسوار والطرق. تفوّق الثوّار يمنحهم الاستقلال.</p></section>'
        : '') +
      '<h3>الأقاليم • ' +
      provinces.length +
      '</h3><p>عند 90٪ من السخط يبدأ التمرّد. كل ٥ أيام تُجمع الضريبة. الإعفاء يخفّض السخط، ودعم الاستقلال يرفعه 35 نقطة.</p>' +
      provinces.map((t) => provinceCard(t.id)).join('') +
      dynastyAlarm() +
      (w.feuds
        ? '<p>يتوّج الابن الأكبر أولًا. قد ينافسه إخوته، ويتولى المجلس الوصاية على من هم دون 16 عامًا.</p>'
        : '<p>يرث الحكم أكبر أبناء الحاكم الذكور الأحياء. يتولى المجلس الوصاية حتى سنّ 16. اضغط صورة أي شخص لتتبّعه على الخريطة.</p>') +
      '<div class="group">' +
      button('atlas', 'سجل الممالك') +
      button('time', 'خط الزمن') +
      button('day', 'تقدّم يومًا') +
      '</div>',
  )

  bindAlarm()
}
function dynastyAlarm() {
  return (
    '<label class="alarm"><input type="checkbox" id="crownAlarm" ' +
    (pauseOnCrown ? 'checked' : '') +
    (w.intrigue
      ? '> إيقاف الزمن عند أحداث الحكم والمؤامرات والدعم الخارجي</label>'
      : w.feuds
        ? '> إيقاف الزمن عند التتويج والزواج والحرب الأهلية والثورات</label>'
        : '> إيقاف الزمن عند التتويج أو التمرّد أو الاستقلال</label>')
  )
}
function bindAlarm() {
  if (el('crownAlarm'))
    el('crownAlarm').onchange = () => {
      pauseOnCrown = (el('crownAlarm') as HTMLInputElement).checked
      tell('watchCrown', { enabled: pauseOnCrown })
    }
}

function familyPortrait(id: number, root: number, label: string) {
  const p = royals[id]
  return button(
    'person:' + id,
    'تتبّع ' + p.name,
    '<small>' +
      label +
      '</small><img alt="" src="' +
      portrait(id, p.age, root, w.towns[root].throne?.king === id, !p.male) +
      '"><b>' +
      p.name +
      '</b><small>' +
      p.age +
      (p.age >= 3 && p.age <= 10 ? ' سنوات' : ' سنة') +
      (p.age < 16 ? ' • وصاية المجلس' : '') +
      '</small>',
    'dynast',
  )
}
function contenders(id: number) {
  const v = w.towns[id],
    c = v.crisis!,
    f = houses[id].forces!,
    council = c.phase === 'council'
  const side = (i: 0 | 1) => {
    const son = i ? c.rival : c.heir
    const banner = familyPortrait(son, i ? c.rebels[0] : id, i ? 'المنافس' : 'وريث العرش')
    const promise = button(
      'house:' + id + ':' + (i ? 'challenger' : 'loyalists'),
      'تأييد ' + royals[son].name,
      'تأييد ' + royals[son].name.split(' ')[0],
      'pledge',
    )
    return (
      '<div>' +
      banner +
      '<div class="allegiance">' +
      f.locations[i].join(' • ') +
      '</div><b>قوة ' +
      f.total[i].toFixed(1) +
      '</b>' +
      (!council ? '<small>' + f.count[i] + ' حرس • خسائر ' + c.losses[i] + '</small>' : '') +
      (c.backed === undefined ? promise : c.backed === i ? '<strong>يؤيّده المجلس</strong>' : '') +
      '</div>'
    )
  }
  const sum = c.rebels.length * 40
  const share = Math.round((f.total[0] * 100) / Math.max(1, f.total[0] + f.total[1]))
  const terms = council
    ? 'عند توتّر 58٪ أو أكثر تبدأ الحرب بعد المهلة. الوساطة تدفع 40 ذهبًا لكل إقليم معارض وتُبقي العرش للوريث.'
    : 'إذا تقاربت القوّتان قد ينقسم الحكم بين الأخوين. التفوّق الحاسم يمنح المنتصر العرش كله.'
  const help =
    c.backed === undefined
      ? '<p>التأييد يضيف 10 نقاط قوة لمرّة واحدة.' +
        (council ? ' ينخفض التوتّر 15 نقطة مع الوريث ويزيد 25 مع المنافس.' : '') +
        '</p>'
      : ''
  return (
    '<section class="claimants"><h3>' +
    pic(council ? 'crown' : 'swords') +
    (council ? 'صراع الإخوة' : 'الحرب الأهلية') +
    '<small>' +
    (council ? 'مهلة الصلح حتى يوم ' : 'الحسم يوم ') +
    day(c.until) +
    '</small></h3><p>بعد وفاة ' +
    royals[c.father].name +
    '، انقسمت الأقاليم بين ابنيه.</p>' +
    '<div class="duel">' +
    side(0) +
    pic('swords') +
    side(1) +
    '</div><div class="balance"><i style="width:' +
    share +
    '%"></i></div>' +
    item(council ? 'التوتّر بين الأخوين' : 'جولات القتال', council ? c.tension + '٪' : c.rounds) +
    (w.intrigue
      ? patronSummary(id) +
        button(
          'patrons:' + id,
          'الدعم الخارجي',
          pic('banner') + 'الدعم الخارجي' + svg(ArrowLeft),
          'item patrons',
        )
      : '') +
    help +
    '<p>' +
    terms +
    '</p><div class="group">' +
    (council
      ? (v.money >= sum
          ? button(
              'house:' + id + ':mediate',
              'وساطة وإنهاء النزاع',
              'وساطة • ' + sum + ' ذهب',
              'primary',
            )
          : '<small>الوساطة تحتاج ' + sum + ' ذهبًا</small>') +
        '<small>الخزينة • ' +
        v.money +
        ' ذهب</small>'
      : button('goto:' + c.front, 'مشاهدة الجبهة', 'مشاهدة الجبهة', 'primary')) +
    '</div></section>'
  )
}
function marriagePanel(id: number) {
  const t = w.towns[id].throne!,
    king = royals[t.king],
    { offers, children } = houses[id]
  const active = w.weddings?.filter((m) => m.from === id || m.to === id) ?? []
  const match = active
    .map((m) => {
      const other = m.from === id ? m.to : m.from
      return (
        '<div class="accord"><h3>' +
        pic('rings') +
        ' حلف مصاهرة <small>منذ يوم ' +
        day(m.since) +
        '</small></h3>' +
        button(
          'court:' + other,
          'زيارة البلاط الحليف',
          royals[m.king].name +
            ' و' +
            royals[m.bride].name +
            '<b>' +
            stateName(w, w.towns[other]) +
            '</b>' +
            svg(ArrowLeft),
          'item',
        ) +
        '<p>دفاع مشترك بين كل الأقاليم. ينتهي الميثاق بوفاة أحد الزوجين أو خروج الحكم من يد الملك أو بيت الزوجة.</p></div>'
      )
    })
    .join('')
  const offerList = offers
    .map((o) => {
      const bride = royals[o.bride]
      return button(
        'propose:' + id + ':' + o.bride,
        'طلب الزواج من ' + bride.name,
        '<img class="miniBust" alt="" src="' +
          portrait(bride.id, bride.age, o.to, false, true) +
          '"><span>' +
          bride.name +
          ' • ' +
          bride.age +
          ' سنة<small>' +
          o.relation +
          ' في ' +
          stateName(w, w.towns[o.to]) +
          '</small></span><b>طلب الزواج</b>' +
          svg(ArrowLeft),
        'toCourt',
      )
    })
    .join('')
  const married = king.spouse !== undefined
  const spouse = married
    ? button(
        'person:' + king.spouse,
        'تتبّع شريك الزواج',
        pic('rings') +
          (king.male ? 'الزوجة' : 'الزوج') +
          '<b>' +
          royals[king.spouse!].name +
          '</b>' +
          svg(ArrowLeft),
        'item',
      )
    : ''
  const status = married
    ? spouse
    : !king.male
      ? '<p>يمكن لملوك آخرين طلب المصاهرة مع هذا البيت.</p>'
      : king.age < 18
        ? '<p>يمكن للملك عقد تحالف بالزواج عند بلوغ 18 سنة.</p>'
        : offerList ||
          '<p>لا توجد عروض متاحة. يشترط وجود أميرة بالغة من بيت ملكي آخر، مع طريق مفتوح وسلام بين الدولتين.</p>'
  return (
    match +
    (active.some((m) => m.from === id) ? '' : '<h3>' + pic('rings') + ' الزواج الملكي</h3>' + status) +
    (children.length
      ? '<div class="children"><strong>الأبناء</strong>' +
        children
          .map((i) =>
            button(
              'person:' + i,
              'تتبّع ' + royals[i].name,
              royals[i].name.split(' ')[0] + ' • ' + royals[i].age,
              '',
            ),
          )
          .join('') +
        '</div>'
      : '')
  )
}

const starts: Record<string, [string, number, string?, string?]> = {
  diplomacy12: ['السفارات والمعاهدات', 24, 'world:0:0'],
  agents13: ['عميل مزدوج', 40, 'world:0:1'],
  ballot14: ['انتخابات المجلس', 32, 'world:0:2'],
  lab15: ['سباق المعرفة', 85, 'world:0:3'],
  sea16: ['وراء الضباب', 70, 'world:0:4'],
  earth17: ['الأوبئة والمناخ', 50, 'world:0:5'],
  arts18: ['ملتقى الثقافات', 63, 'world:0:6'],
  god19: ['تغيير المصير', 42, 'world:0:7'],
  archive20: ['صحيفة العالم', 105, 'world:0:8'],
  trade9: ['السوق والقوافل', 40, 'city:0:0'],
  bank9: ['الائتمان والإفلاس', 80, 'city:0:0'],
  build10: ['مدينة قيد البناء', 60, 'city:0:1'],
  siege11: ['قيادة الحملة', 15, 'city:0:2'],
  love8: ['حب وطلاق', 12, 'bio:19'],
  learn8: ['من الطفولة إلى العمل', 80, 'bio:122'],
  inherit8: ['ميراث العائلة', 80, 'bio:2'],
  witness8: ['شاهد على المعركة', 220, 'bio:138'],
  spy7: ['كشف المؤامرة', 129, 'intel:0'],
  catch7: ['القبض على جاسوس', 132, 'intel:1'],
  army7: ['تحرّكات الجيوش', 145, 'intel:0'],
  tree6: ['شجرة النسب', 128, 'lineage:0'],
  plot6: ['تدبير مؤامرة', 128, 'desk:0'],
  danger6: ['مؤامرات القصر', 129, 'desk:1'],
  heirs6: ['صراع أبناء تميم', 132, 'patrons:1'],
  war6: ['تمويل أمير', 123, 'patrons:2', 'valley-2'],
  patrons6: ['حرب بالوكالة', 139, 'court:5', 'dawn-1'],
}
function ageScenes() {
  return Object.entries(starts)
    .filter(([k]) => /(1[2-9]|20)$/.test(k))
    .map(([k, [s, d]]) => button(k, s + ' • اليوم ' + (d + 1)))
    .join('')
}
function modernScenes() {
  return Object.entries(starts)
    .filter(([k]) => /[a-z](9|10|11)$/.test(k))
    .map(([k, [s, d]]) => button(k, s + ' • اليوم ' + (d + 1)))
    .join('')
}
function scenarios8() {
  return Object.entries(starts)
    .filter(([key]) => key.endsWith('8'))
    .map(([key, [name, d]]) => button(key, name + ' • اليوم ' + (d + 1)))
    .join('')
}
function scenarios(spies = false) {
  return Object.entries(starts)
    .filter(([key]) => key.endsWith(spies ? '7' : '6'))
    .map(([key, [name, d]]) => button(key, name + ' • اليوم ' + (d + 1)))
    .join('')
}
function scenario(key: string, linked = false) {
  const [, days, screen, seed] = starts[key] ?? ['', 0]
  reload()
  tell('new', {
    config: /(1[2-9]|20)$/.test(key)
      ? { ...courts, espionage: true, lives: true, civic: true, finalAge: true }
      : /(9|10|11)$/.test(key)
        ? { ...courts, espionage: true, lives: true, civic: true }
        : key.endsWith('8')
          ? { ...courts, espionage: true, lives: true }
          : key.endsWith('7')
            ? { ...courts, espionage: true }
            : seed
              ? { ...courts, seed }
              : courts,
    days,
    screen,
    linked,
  })
}

function role(id: number) {
  const p = book.people[id]
  const v = w.towns.find((q) => q.throne?.king === id)
  if (v) return (p.male ? 'ملك ' : 'ملكة ') + v.name
  if (w.towns.some((q) => q.crisis?.rival === id)) return 'المنافس على العرش'
  if (w.towns.some((q) => q.throne?.heir === id)) return 'وليّ العهد'
  const reign = book.reigns.find((r) => r.king === id)
  if (reign) return p.male ? 'حاكم سابق' : 'حاكمة سابقة'
  if (p.spouse !== undefined && w.towns.some((q) => q.throne?.king === p.spouse))
    return p.male ? 'زوج الملكة' : 'زوجة الملك'
  if ([p.father, p.mother].some((pid) => book.reigns.some((r) => r.king === pid)))
    return p.male ? 'أمير' : 'أميرة'
  return w.towns[p.home].name
}
function ageLabel(id: number) {
  const p = book.people[id]
  if (p.age <= 2) return ['أقل من سنة', 'سنة واحدة', 'سنتان'][p.age]
  return p.age + (p.age <= 10 ? ' سنوات' : ' سنة')
}
function face(id: number) {
  const p = book.people[id],
    seat = w.towns.find((v) => v.throne?.king === id)
  return '<img alt="" src="' + portrait(id, p.age, seat?.id ?? p.home, !!seat, !p.male) + '">'
}
function treePanel(id?: number) {
  const f = id === undefined ? undefined : book.people[id]
  if (!f)
    return show(
      'شجرات النسب',
      '<p>لم يتوّج أول حاكم بعد. ستحفظ السجلّات تاريخ كل عائلة من يوم تولّيها الحكم.</p>' +
        button('new', 'اختيار سيناريو جاهز'),
    )
  const kin = book.people.filter((p) => p.houseId === f.houseId)
  const crown = book.reigns.filter((r) => book.people[r.king].houseId === f.houseId)
  const parents = [f.father, f.mother].filter((i): i is number => i !== undefined)
  const kids = book.people.filter((p) => p.father === id || p.mother === id)
  const siblings = book.people.filter(
    (p) => p.id !== id && parents.some((i) => p.father === i || p.mother === i),
  )
  const rulers = [...new Set(crown.map((r) => r.king))]
  const house = (i: number) => 'بيت ' + book.people[i].name.split(' ').slice(1).join(' ')
  const archive = new Map<number, number>()
  for (const r of book.reigns) archive.set(book.people[r.king].houseId!, r.king)
  for (const r of book.reigns)
    if (r.until === undefined) archive.set(book.people[r.king].houseId!, r.king)
  if (crown.some((r) => r.king === id && r.until === undefined)) archive.set(f.houseId!, f.id)
  if (!archive.has(f.houseId!)) archive.set(f.houseId!, f.id)
  const picker =
    '<select id="dynasties" aria-label="اختيار العائلة">' +
    [...archive]
      .map(
        ([hid, i]) =>
          '<option value="' +
          i +
          '" ' +
          (hid === f.houseId ? 'selected' : '') +
          '>' +
          house(i) +
          ' • ' +
          w.towns[book.people[i].home].name +
          '</option>',
      )
      .join('') +
    '</select>'
  const node = (i: number, description: string) => {
    const p = book.people[i],
      isSelected = i === id
    const state = p.hp
      ? isSelected
        ? role(i)
        : ageLabel(i)
      : (p.male ? 'توفّي' : 'توفّيت') + (p.death ? ' • يوم ' + day(p.death.tick) : '')
    const body =
      '<small>' +
      description +
      '</small>' +
      face(i) +
      '<b>' +
      p.name +
      '</b><small>' +
      state +
      '</small>'
    const cls = 'relative' + (p.hp ? '' : ' deceased') + (isSelected ? ' focusKin' : '')
    return isSelected
      ? '<div class="' + cls + '">' + body + '</div>'
      : button('branchTree:' + i, 'نسب ' + p.name, body, cls)
  }
  const chip = (i: number) =>
    button(
      'branchTree:' + i,
      'نسب ' + book.people[i].name,
      face(i) + book.people[i].name,
      'kinChip' + (book.people[i].hp ? '' : ' deceased'),
    )
  const cards = (ids: number[], label: (i: number) => string, cls: string) =>
    '<div class="treeRow ' +
    cls +
    '">' +
    ids.map((i) => '<div>' + node(i, label(i)) + '</div>').join('') +
    '</div>'
  const relations = parents.length
    ? cards(parents, (i) => (i === f.father ? 'الأب' : 'الأم'), 'parents')
    : '<div class="roots">بداية النسب المسجّل</div>'
  const spouse = f.spouse
  const spouses = f.unions?.filter((s) => s.person !== spouse) ?? []
  const details =
    (f.hp
      ? 'العمر • ' + ageLabel(f.id)
      : (f.male ? 'توفّي ' : 'توفّيت ') + (f.death?.cause ?? '') + ' بعمر ' + ageLabel(f.id)) +
    (f.born ? ' • الميلاد يوم ' + day(f.born) : ' • من الجيل المؤسس')
  const thrones = book.reigns
    .filter((r) => r.king === id)
    .map(
      (r) =>
        'حكم ' +
        w.towns[r.seat].name +
        ' من يوم ' +
        day(r.since) +
        (r.until !== undefined ? ' إلى يوم ' + day(r.until) : ' حتى الآن'),
    )
  const seat = w.towns.find((v) => v.throne?.king === id) ?? w.towns[lord(w.towns[f.home])]
  const rest = kin.filter(
    (q) => ![id, ...parents, ...kids.map((k) => k.id), ...siblings.map((s) => s.id)].includes(q.id),
  )
  show(
    'شجرة النسب',
    '<div class="genealogy"><div class="archiveHead">' +
      pic('pedigree') +
      picker +
      '<b>' +
      rulers.length +
      ' على العرش • ' +
      kin.length +
      ' فردًا</b></div>' +
      '<div class="grove">' +
      relations +
      '<div class="mainKin">' +
      node(f.id, f.male ? 'صاحب الفرع' : 'صاحبة الفرع') +
      (spouse !== undefined
        ? '<div class="spouse">' + pic('rings') + node(spouse, f.male ? 'الزوجة' : 'الزوج') + '</div>'
        : '') +
      '</div>' +
      (kids.length
        ? '<div class="offspring">' +
          cards(
            kids.map((k) => k.id),
            (i) => {
              const p = book.people[i],
                title = role(i)
              return title === w.towns[p.home].name || title === 'أمير' || title === 'أميرة'
                ? p.male
                  ? 'ابن'
                  : 'ابنة'
                : title
            },
            'kids',
          ) +
          '</div>'
        : '<small class="roots">لا أبناء مسجّلين</small>') +
      '</div>' +
      '<div class="life">' +
      details +
      thrones.map((s) => '<br>' + s).join('') +
      '</div>' +
      (siblings.length
        ? '<div class="kinLine"><strong>الإخوة والأخوات</strong>' +
          siblings.map((p) => chip(p.id)).join('') +
          '</div>'
        : '') +
      (spouse !== undefined && kids.some((k) => k.mother !== spouse && k.father !== spouse)
        ? '<p>يعرض الفرع كل الأبناء، بمن فيهم من وُلدوا قبل الزواج الحالي. افتح فرع كل ابن لمعرفة والديه المسجّلين.</p>'
        : '') +
      (spouse !== undefined
        ? '<div class="kinLine">' +
          pic('rings') +
          'زواج مع ' +
          house(spouse) +
          ' منذ يوم ' +
          day(f.unions!.at(-1)!.since) +
          '</div>'
        : '') +
      spouses
        .map((s) => '<div class="kinLine">زواج سابق • يوم ' + day(s.since) + chip(s.person) + '</div>')
        .join('') +
      (crown.length
        ? '<details><summary>سجل حكم العائلة • ' +
          crown.length +
          '</summary>' +
          crown
            .map(
              (r) =>
                '<div class="kinLine">' +
                chip(r.king) +
                '<span>' +
                w.towns[r.seat].name +
                ' • من يوم ' +
                day(r.since) +
                (r.until === undefined ? ' حتى الآن' : ' إلى يوم ' + day(r.until)) +
                '</span></div>',
            )
            .join('') +
          '</details>'
        : '') +
      (rest.length
        ? '<details><summary>باقي أفراد البيت • ' +
          rest.length +
          '</summary><div class="kinLine">' +
          rest.map((p) => chip(p.id)).join('') +
          '</div></details>'
        : '') +
      '<p>اضغط صورة أحد الأقارب لعرض فرعه. الصور الرمادية للمتوفّين.</p></div>' +
      '<div class="group">' +
      (f.hp ? button('person:' + f.id, 'تتبّع على الخريطة') : '') +
      (seat.throne ? button('court:' + seat.id, 'بلاط ' + seat.name) : '') +
      button('atlas', 'سجل الممالك') +
      '</div>',
  )
  el('dynasties').onchange = () => treePanel(+val('dynasties'))
}
const decisionName = {
  assassinate: 'اغتيال',
  incite: 'تحريض الأقاليم',
  sponsor: 'دعم خارجي',
  protect: 'إحباط المؤامرة',
}
function actionRow(i: number) {
  const o = book.choices[i],
    p = book.people[o.target],
    can = w.towns[o.at].money >= o.cost
  const label =
    o.decision === 'incite'
      ? 'تحريض أقاليم ' + w.towns[o.to].name
      : o.decision === 'protect'
        ? 'إحباط المؤامرة'
        : (o.decision === 'assassinate' ? 'اغتيال ' : 'دعم ') + p.name
  const note =
    o.decision === 'incite'
      ? 'رفع السخط 30 نقطة'
      : o.decision === 'protect'
        ? 'كشف المدبّر فورًا'
        : role(p.id) + ' • ' + ageLabel(p.id)
  const body =
    (o.decision === 'incite' ? pic('flag') : o.decision === 'protect' ? pic('shield') : face(p.id)) +
    '<span>' +
    label +
    '<small>' +
    note +
    '</small></span><strong>' +
    (o.chance < 100 ? o.chance + '٪ نجاح<br>' : '') +
    o.cost +
    ' ذهب</strong>' +
    svg(ArrowLeft)
  return can
    ? button('review:' + i, label, body, 'palaceChoice')
    : '<div class="palaceChoice shortGold">' + body + '<small>ينقصك ذهب</small></div>'
}
function patronSummary(id: number) {
  const c = w.towns[id].crisis
  return (c?.patrons ?? [])
    .map(
      (a) =>
        '<div class="aidLine">' +
        pic('banner') +
        w.towns[a.from].name +
        ' تدعم ' +
        royals[a.prince].name +
        ' • 12 نقطة قوة' +
        (a.units ? [' • تمويل فقط', ' • حارس واحد', ' • حارسان'][a.units.length] : '') +
        '</div>',
    )
    .join('')
}
function patronPanel(id: number) {
  const v = w.towns[id],
    c = v.crisis
  if (!c) return atlas()
  const available = book.choices.filter((o) => o.decision === 'sponsor' && o.to === id)
  const screens = [...new Set(available.map((o) => o.at))]
    .map((at) => {
      const t = w.towns[at],
        king = t.throne!.king
      return (
        '<section class="donor"><div class="cabinetTitle">' +
        face(king) +
        '<span>' +
        stateName(w, t) +
        '<small>' +
        book.people[king].name +
        '</small></span><b>' +
        t.money +
        ' ذهب</b></div>' +
        available
          .filter((o) => o.at === at)
          .map((o) => actionRow(book.choices.indexOf(o)))
          .join('') +
        '</section>'
      )
    })
    .join('')
  show(
    'الدعم الخارجي • ' + v.name,
    '<p>اختَر ملكًا وأميرًا يدعمه. يمنح التمويل 12 نقطة قوة، ويرسل الحليف حتى حارسين عند القتال إن توفّر طريق ومؤونة.</p>' +
      patronSummary(id) +
      (screens || '<p>لا يوجد حاكم آخر متاح للتدخل الآن.</p>') +
      '<div class="group">' +
      button('court:' + id, 'مشاهدة النزاع') +
      button('atlas', 'سجل الممالك') +
      '</div>',
  )
}
function deskPanel(at: number, notice = '') {
  const seats = w.towns.filter((v) => v.throne)
  const v = seats.find((s) => s.id === at) ?? seats[0]
  if (!v)
    return show(
      'مجلس الدسائس',
      '<p>يبدأ التنافس بين الملوك عند قيام مملكتين. انتظر نشأتهما أو جرّب إحدى المحطات.</p>' +
        button('new', 'عالم جديد'),
    )
  const king = v.throne!.king
  const picker =
    '<select id="deskSelector" aria-label="اختيار البلاط">' +
    seats
      .map(
        (b) =>
          '<option value="' +
          b.id +
          '" ' +
          (b === v ? 'selected' : '') +
          '>' +
          stateName(w, b) +
          '</option>',
      )
      .join('') +
    '</select>'
  const mine = book.choices.filter((o) => o.at === v.id)
  const pending = (w.schemes ?? [])
    .filter((s) => s.to === v.id || s.from === v.id)
    .map((s) => {
      const incoming = s.to === v.id
      const guard = mine.find((o) => o.decision === 'protect' && o.target === s.target)
      return (
        '<section class="schemeBox ' +
        (incoming ? 'incoming' : '') +
        '"><h3>' +
        pic('mask') +
        (incoming ? 'خطر في البلاط' : 'مؤامرة جارية') +
        '<small>الحسم يوم ' +
        day(s.due) +
        '</small></h3><p>يدبّر ' +
        book.people[s.king].name +
        ' ' +
        (s.kind === 'incite'
          ? 'تحريض أقاليم ' + w.towns[s.to].name
          : 'اغتيال ' + book.people[s.target].name) +
        ' • فرصة النجاح ' +
        s.chance +
        '٪</p>' +
        (guard ? actionRow(book.choices.indexOf(guard)) : '') +
        '</section>'
      )
    })
    .join('')
  const plans = seats
    .map((b) => {
      const list = mine.filter((o) => o.to === b.id && o.decision !== 'protect')
      const aid = list.filter((o) => o.decision === 'sponsor')
      const schemes = list.filter((o) => o.decision !== 'sponsor')
      return list.length
        ? '<section class="donor"><h3>' +
            pic('crown') +
            stateName(w, b) +
            '<small>الثقة ' +
            w.links.find((l) => [l.a, l.b].includes(b.id) && [l.a, l.b].includes(v.id))?.trust +
            '٪</small></h3>' +
            (aid.length
              ? '<strong>دعم أحد الأخوين</strong>' +
                aid.map((o) => actionRow(book.choices.indexOf(o))).join('')
              : '') +
            schemes.map((o) => actionRow(book.choices.indexOf(o))).join('') +
            '</section>'
        : ''
    })
    .join('')
  const reason = v.crisis
    ? 'يلزم حسم صراع العرش قبل التدخل في دولة أخرى.'
    : book.people[king].age < 16
      ? 'الملك تحت الوصاية حتى سنّ 16 عامًا.'
      : (v.nextScheme ?? 0) > w.t
        ? 'يمكن تدبير مؤامرة جديدة يوم ' + day(v.nextScheme!) + '.'
        : 'يلزم طريق مفتوح وبيت ملكي مختلف لا تجمعه بك مصاهرة. لا يقبل البلاط المستهدف مؤامرتين في الوقت نفسه.'
  const recent = (w.chronicle ?? [])
    .filter((e) => ['banner', 'mask', 'skull', 'shield'].includes(e.icon))
    .slice(0, 6)
  show(
    'مجلس الدسائس',
    '<div class="cabinetTitle">' +
      face(king) +
      '<span>' +
      picker +
      '<small>' +
      book.people[king].name +
      ' • ' +
      ageLabel(king) +
      '</small></span><b>' +
      v.money +
      ' ذهب</b></div>' +
      (notice ? '<div class="aidLine">' + notice + '</div>' : '') +
      pending +
      w.towns
        .filter((t) => t.crisis?.patrons?.some((p) => p.from === v.id))
        .map((t) =>
          button(
            'court:' + t.id,
            'متابعة النزاع',
            pic('banner') + 'متابعة النزاع في ' + t.name + svg(ArrowLeft),
            'item patrons',
          ),
        )
        .join('') +
      (v.crisis
        ? button('patrons:' + v.id, 'الدعم الخارجي', pic('banner') + 'الدعم الخارجي', 'item')
        : '') +
      (plans ||
        (!pending && !v.crisis && !w.towns.some((t) => t.crisis?.patrons?.some((p) => p.from === v.id))
          ? '<p>' + reason + '</p>'
          : '')) +
      '<div class="group">' +
      button('court:' + v.id, 'البلاط الملكي') +
      button('lineage:' + v.id, 'شجرة النسب') +
      button('day', 'تقدّم يومًا') +
      '</div>' +
      (recent.length
        ? '<h3>آخر أخبار البلاطات</h3>' +
          recent
            .map(
              (e) =>
                '<div class="intel">' +
                pic(e.icon) +
                '<span>' +
                e.text +
                '</span><small>يوم ' +
                day(e.tick) +
                '</small></div>',
            )
            .join('')
        : ''),
  )
  el('deskSelector').onchange = () => deskPanel(+val('deskSelector'))
}
function reviewOrder(i: number) {
  const a = book.choices[i],
    king = w.towns[a.at].throne!.king,
    person = book.people[a.target]
  const sponsor = a.decision === 'sponsor',
    guard = a.decision === 'protect',
    incite = a.decision === 'incite'
  const title = decisionName[a.decision]
  const message = guard
    ? 'يتدخل حرس البلاط فورًا. تفشل المؤامرة وتنكشف هوية مدبّرها.'
    : sponsor
      ? 'تحوّل الخزينة 80 ذهبًا إلى مقرّ الأمير. يكتسب 12 نقطة قوة ويتلقى نجدة الحرس عند القتال. ' +
        (w.towns[a.to].crisis!.phase === 'council'
          ? w.towns[a.to].crisis!.heir === a.target
            ? 'سينخفض التوتّر 8 نقاط. '
            : 'سيرتفع التوتّر 15 نقطة. '
          : '') +
        'لا يستطيع الداعم تبديل موقفه في النزاع نفسه. قد يكسب حليفًا عند الفوز أو يخسر ثقة المنتصر.'
      : (incite
          ? 'يزيد السخط 30 نقطة في الأقاليم، ويرتفع توتّر مجلس الخلافة 25 نقطة.'
          : 'قد يموت ' + person.name + ' ويتغيّر ترتيب الخلافة.') +
        ' تُحسم المحاولة بعد 3 أيام. يستطيع الحرس إحباطها. تنكشف المؤامرة عند الفشل أو باحتمال 35٪ عند النجاح. يمنع انكشافها التحالف العادي 15 يومًا.'
  const side = (id: number, label: string) =>
    '<div>' + face(id) + '<b>' + book.people[id].name + '</b><small>' + label + '</small></div>'
  show(
    'تأكيد القرار • ' + title,
    '<div class="pairPlan">' +
      side(king, w.towns[a.at].name) +
      pic(sponsor ? 'banner' : guard ? 'shield' : 'mask') +
      side(a.target, role(a.target)) +
      '</div><p>' +
      message +
      '</p>' +
      item('التكلفة', a.cost + ' ذهب') +
      (a.chance < 100 ? item('فرصة النجاح قبل تدخّل الحرس', a.chance + '٪') : '') +
      '<div class="group">' +
      button('authorize:' + i, 'تأكيد القرار', 'تأكيد القرار', sponsor || guard ? 'primary' : 'danger') +
      button('showDesk:' + a.at, 'تراجع') +
      '</div>',
  )
}

function bureau(id: number) {
  const n = w.agents?.filter((a) => a.state === 'exposed' && (id < 0 || a.to === id)).length
  return button(
    'intel:' + id,
    'ديوان الجواسيس',
    pic('spy') + 'ديوان الجواسيس' + (n ? ' • مكشوفون ' + n : ''),
    'agency',
  )
}
function intelPanel(id: number) {
  const seats = w.towns.filter((v) => v.throne),
    v = seats.find((v) => v.id === id) ?? seats[0]
  if (!v) return show('ديوان الجواسيس', 'يبدأ عمل الديوان عند قيام أول مملكة.')
  const agents = w.agents ?? [],
    order = (n: number, d: string, t: string) => button('spy:' + v.id + ':' + n + ':' + d, t)
  const states = {
    idle: 'جاهز',
    travel: 'في الطريق',
    inside: 'متسلل',
    exposed: 'انكشف أمره',
    prison: 'أسير',
  }
  const incoming = agents.filter((a) => a.to === v.id && (a.state === 'exposed' || a.state === 'prison'))
  show(
    pic('spy') + 'ديوان الجواسيس',
    '<select aria-label="المملكة" id="seat7">' +
      seats
        .map(
          (q) =>
            '<option value="' +
            q.id +
            '" ' +
            (q === v ? 'selected' : '') +
            '>' +
            stateName(w, q) +
            '</option>',
        )
        .join('') +
      '</select>' +
      incoming
        .map(
          (a) =>
            '<div class="agent7"><strong>' +
            a.name +
            ' • ' +
            w.towns[a.home].name +
            '</strong> ' +
            (a.state === 'exposed'
              ? 'أمر بالقبض يوم ' + day(a.until) + order(a.id, 'arrest', 'القبض الآن')
              : 'أسير حتى يوم ' + day(a.until) + order(a.id, 'release', 'إطلاق سراح')) +
            '</div>',
        )
        .join('') +
      '<h3>شبكة البلاط</h3><p>يختار الملك الوجهة تلقائيًا لو ما أرسلتش الجاسوس بنفسك. استدعِه قبل القبض عليه لو انكشف.</p>' +
      agents
        .filter((a) => a.home === v.id)
        .map(
          (a) =>
            '<div class="agent7"><strong>' +
            a.name +
            ' • ' +
            states[a.state] +
            (a.to != null ? ' في ' + w.towns[a.to].name : '') +
            '</strong>' +
            button('goto:' + a.at, 'تتبّع') +
            (a.state === 'idle'
              ? seats
                  .filter((q) => q !== v)
                  .map((q) => order(a.id, 'send:' + q.id, 'تسلّل إلى ' + q.name))
                  .join('')
              : a.state === 'prison'
                ? ''
                : order(a.id, 'recall', 'استدعاء')) +
            '</div>',
        )
        .join('') +
      '<h3>تقارير الميدان</h3>' +
      button('desk:' + v.id, 'مؤامرات القصر') +
      ((w.reports ?? [])
        .filter((r) => r.seat === v.id)
        .slice(0, 10)
        .map((r) => button('goto:' + r.at, 'يوم ' + day(r.tick) + ' • ' + r.text, undefined, 'report7'))
        .join('') || '<p>في انتظار أول تقرير.</p>'),
  )
  el('seat7').onchange = () => intelPanel(+val('seat7'))
}

function bio({ p, links, names }: ReturnType<typeof profile>) {
  const l = p.life!
  const link = (id: number | undefined, title = '') =>
    id === undefined ? '' : button('bio:' + id, title + names[id], undefined, 'relative8')
  const group = (label: string, ids: number[]) =>
    ids.length
      ? '<div class="ties8"><b>' + label + '</b>' + ids.map((i) => link(i)).join('') + '</div>'
      : ''
  const status = w.towns.some((v) => v.throne?.king === p.id)
    ? 'على العرش'
    : l.captain
      ? 'قائد حملة'
      : l.reputation >= 75
        ? 'من وجهاء البلدة'
        : l.assets >= 100
          ? 'ميسور الحال'
          : p.age < 16
            ? 'ناشئ'
            : 'من الأهالي'
  const traits = Object.entries(labels)
    .map(([k, title]) => {
      const n = l.traits[k as keyof typeof labels]
      return (
        '<div>' + title + '<b>' + n + '</b><meter min="0" max="100" value="' + n + '"></meter></div>'
      )
    })
    .join('')
  show(
    pic('people') + p.name,
    '<div class="story8"><div class="lead8"><b>' +
      jobs[p.job] +
      ' • ' +
      p.age +
      ' سنة • ' +
      w.towns[p.home].name +
      '</b><p>' +
      (p.hp
        ? (l.sick ? 'مريض • ' + l.sick + ' أيام متبقية' : 'الصحة ' + p.hp + '٪') + ' • ' + status
        : 'توفي ' + p.death?.cause) +
      ' · ' +
      (p.male ? 'ذكر' : 'أنثى') +
      '</p>' +
      (p.hp ? button('person:' + p.id, 'تتبّع على الخريطة') : '') +
      button('tree:' + p.id, 'شجرة النسب') +
      '</div>' +
      (l.grudge !== undefined
        ? '<p class="grudge8">ذكرى الثأر • جيش ' +
          w.towns[l.grudge].name +
          ' قتل أحد والديّ أمامي. تؤثر الذكرى في اختياري للحرس والقتال.</p>'
        : '') +
      '<div class="facts8">' +
      item('الممتلكات', l.assets) +
      (w.civic ? account(p) : '') +
      item('السمعة', l.reputation + '/100') +
      item('التعليم', l.study + '٪') +
      item('الخبرة', l.experience) +
      item('المهارة', p.skill + '/10') +
      item('الأبناء', links.length) +
      '</div>' +
      (p.hp ? '<p class="intent8">' + p.goal + ' • ' + p.reason + '</p>' : '') +
      '<h3>العائلة والعلاقات</h3>' +
      link(p.father, 'الأب • ') +
      link(p.mother, 'الأم • ') +
      link(p.spouse, p.male ? 'الزوجة • ' : 'الزوج • ') +
      (l.love !== p.spouse ? link(l.love, 'الحب • ') : '') +
      group('الأبناء', links) +
      group('الأصدقاء', l.friends) +
      group('الخصوم', l.foes) +
      '<details open><summary>الصفات الشخصية</summary><div class="traits8">' +
      traits +
      '</div></details>' +
      '<h3>ذكرياتي</h3>' +
      l.diary
        .map(
          (d) =>
            '<div class="note8"><small>يوم ' +
            d.date +
            '</small><span>' +
            d.text +
            '</span>' +
            link(d.who) +
            '</div>',
        )
        .join('') +
      '</div>',
  )
}

function account(p: Person) {
  const f = p.wallet,
    v = w.towns[p.home]
  return (
    item('الرصيد المحلي', ((p.life!.assets * fx(w, v)) / 100).toFixed(1) + ' ' + currency(w, v)) +
    item('الدخل الإجمالي', f?.earned ?? 0) +
    item('ضريبة الدخل', f?.tax ?? 0) +
    item('مشتريات الطعام', f?.spent ?? 0) +
    item('الدين', f?.owe ? f.owe + ' • يوم ' + day(f.due) : 0) +
    item('مرات الإفلاس', f?.defaults ?? 0) +
    (f?.unit !== undefined ? item('الفصيل', units[f.unit]) : '') +
    (f?.jail !== undefined ? item('أسير في', w.towns[f.jail].name) : '') +
    (p.hp &&
    p.age >= 18 &&
    f?.jail === undefined &&
    (v.city?.bank ?? 0) >= 20 &&
    !f?.owe &&
    (f?.defaults ?? 0) < 2
      ? button(
          'policy:' + p.home + ':credit:' + p.id,
          'اقتراض 20 • ردّ ' + (has(v, 7) ? 21 : 23) + ' بعد 10 أيام',
        )
      : '') +
    button('city:' + v.id, 'سوق ' + v.name)
  )
}
function cityPanel(id: number, tab: number) {
  const v = w.towns[id],
    c = v?.city
  if (!c) return show('دار المجلس', 'يبدأ النشاط بعد تأسيس القرية.')
  const order = (action: string, n: number, label: string, active = false) =>
    button('policy:' + id + ':' + action + ':' + n, label, label, active ? 'primary' : 'sub')
  const person = (i: number, text: string) => button('bio:' + i, text)
  const chips = (key: string, n: number, opts: number[]) =>
    '<div class="options11">' + opts.map((i) => order(key, i, i + '٪', i === n)).join('') + '</div>'
  const stats = (pairs: [string, string | number][]) =>
    '<div class="stats11">' +
    pairs.map(([k, x]) => '<div><small>' + k + '</small><strong>' + x + '</strong></div>').join('') +
    '</div>'
  const project = c.project
  const attacks = w.links.flatMap((l) => (l.pact?.war ? [l.pact.war] : []))
  const tabs = ['السوق', 'العمران', 'الجيش']
  const prefix =
    '<section class="desk11"><select aria-label="اختر المدينة" id="place11">' +
    w.towns
      .map(
        (t) =>
          '<option value="' +
          t.id +
          '" ' +
          (v === t ? 'selected' : '') +
          '>' +
          t.name +
          ' • ' +
          levels[t.city?.level ?? 0] +
          '</option>',
      )
      .join('') +
    '</select><nav>' +
    tabs.map((s, i) => button('city:' + id + ':' + i, s, s, i === tab ? 'primary' : 'sub')).join('') +
    '</nav>'
  let body = ''
  if (!tab) {
    body =
      stats([
        ['الخزينة بالذهب', v.money],
        ['تغيّر السلة اليومي', c.inflation + '٪'],
        ['صفقات الموارد', c.trades],
      ]) +
      '<p>كل 100 ذهب = ' +
      fx(w, v) +
      ' ' +
      currency(w, v) +
      ' • ' +
      (c.bankrupt ? 'الخزينة مفلسة' : 'أجور متأخرة ' + c.arrears + ' دفعات') +
      '</p>' +
      '<div class="market11"><b>المورد</b><b>المخزون</b><b>السعر المحلي</b>' +
      goods
        .map(
          (g, i) =>
            '<span>' +
            g +
            (c.cartel === i ? ' • احتكار' : '') +
            '<small>' +
            uses[i] +
            '</small></span><span>' +
            qty(v, i) +
            '</span><strong>' +
            ((c.prices[i] * fx(w, v)) / 100).toFixed(1) +
            '</strong>',
        )
        .join('') +
      '</div>' +
      '<h3>ضرائب الأجور • المحصّل ' +
      c.income +
      '</h3>' +
      chips('tax', c.tax, [0, 15, 35]) +
      '<h3>الجمارك • المحصّل ' +
      c.customs +
      '</h3>' +
      chips('tariff', c.tariff, [0, 10, 40]) +
      '<p>رفع الرسوم قد يدفع التجار للتهريب. صفقات السوق السوداء ' +
      c.shadow +
      '</p>' +
      '<h3>المصرف والأسر</h3>' +
      stats([
        ['الاحتياطي', c.bank],
        ['قروض مستحقة', c.loans],
        ['ديون مشطوبة', c.bad],
        ['أقل من 20', c.poor],
        ['متوسط الثروة', c.average],
        ['100 فأكثر', c.rich],
      ]) +
      '<p>الأجور كل 3 أيام. افتح قصة أي شخص بالغ لطلب قرض لمدة 10 أيام. تُسدد الديون قبل توزيع الميراث.</p>' +
      button('residents:' + id, 'حسابات السكان') +
      button('council', 'مجلس القرى') +
      '<h3>العقوبات التجارية</h3><div class="options11">' +
      w.towns
        .filter((b) => b !== v)
        .map((b) =>
          order(
            'ban',
            b.id,
            (c.bans.includes(b.id) ? 'رفع الحظر عن ' : 'حظر ') + b.name,
            c.bans.includes(b.id),
          ),
        )
        .join('') +
      '</div>' +
      '<h3>قوافل الموارد</h3>' +
      (c.routes.map((r) => button('goto:' + r.at, r.name + ' ← ' + w.towns[r.to].name)).join('') ||
        '<p>لا توجد شحنات عند آخر جرد.</p>') +
      '<h3>أسواق العالم • مقابل 100 ذهب</h3>' +
      w.towns
        .map((t) =>
          button(
            'city:' + t.id,
            t.name +
              ' • ' +
              fx(w, t) +
              ' ' +
              currency(w, t) +
              ' • قمح ' +
              (((t.city?.prices[8] ?? t.price) * fx(w, t)) / 100).toFixed(1) +
              ' • ' +
              (t.city?.trades ?? 0) +
              ' صفقة',
            undefined,
            'report7',
          ),
        )
        .join('')
  } else if (tab === 1) {
    body =
      stats([
        ['المرحلة', levels[c.level]],
        ['البناؤون', c.workers],
        ['المشروعات', c.sites.length + '/' + buildings.length],
      ]) +
      '<p>منازل ' +
      v.houses.length +
      ' • خشب ' +
      v.wood +
      ' • حجر ' +
      v.stone +
      ' • حديد ' +
      c.stock[0] +
      ' • طاقة ' +
      c.energy +
      '</p>' +
      (project
        ? '<div class="work11"><b>' +
          buildings[project.kind] +
          ' • ' +
          project.done +
          ' / ' +
          project.need +
          '</b><progress value="' +
          project.done +
          '" max="' +
          project.need +
          '"></progress>' +
          button('goto:' + project.at, 'موقع البناء') +
          '</div>'
        : '<p>' +
          (c.sites.length === buildings.length ? 'اكتملت المشروعات' : 'بانتظار العمال والمواد') +
          '</p>') +
      '<h3>المشروع التالي • ' +
      (c.priority === undefined ? 'اختيار السكان' : buildings[c.priority]) +
      '</h3><p>اختر الأولوية بعد المشروع الحالي. يحتاج كل مشروع وحدة حديد والخشب والحجر الموضحين بالترتيب.</p><div class="works11">' +
      buildings
        .map((s, i) => {
          const site = c.sites.find((q) => q.kind === i)
          return site
            ? button('goto:' + site.at, '✓ ' + s, undefined, 'finished11')
            : project?.kind === i
              ? button('goto:' + project.at, s + ' • قيد البناء')
              : order(
                  'build',
                  i,
                  s + ' • ' + (2 + Math.floor(i / 6)) + ' / ' + (3 + (i % 5)),
                  c.priority === i,
                )
        })
        .join('') +
      '</div>'
  } else {
    body =
      stats([
        ['الأسوار', v.colony?.fort ?? 0],
        ['السفن', c.ships],
        ['الأسرى', c.prisoners],
      ]) +
      (c.governor === undefined ? '' : person(c.governor, 'الحاكم المعيّن')) +
      (c.resistance ? '<p>مقاومة محلية • ' + c.resistance + ' أيام</p>' : '') +
      '<h3>خطة الهجوم</h3><div class="options11">' +
      plans.map((s, i) => order('plan', i, s, i === c.plan)).join('') +
      '</div><p>الالتفاف يحتاج مجموعة، والكمين يستفيد من الأشجار. يزداد ضغط الحصار مع الجولات، والاقتحام أسرع وأعلى كلفة للمعنويات.</p>' +
      (c.prisoners ? order('release', 0, 'إطلاق جميع الأسرى') : '') +
      '<h3>الجبهات النشطة</h3>' +
      (attacks
        .map((a) => {
          const f = a.front
          return (
            '<div class="work11"><b>' +
            w.towns[a.from].name +
            ' تهاجم ' +
            w.towns[a.to].name +
            '</b>' +
            (f
              ? stats([
                  ['المعنويات', f.morale + '٪'],
                  ['الإمداد', f.line ? 'متصل' : 'مقطوع'],
                  ['الجولة', a.round],
                ]) +
                person(f.leader, 'قائد الحملة') +
                button('goto:' + w.towns[a.to].at, 'موقع المعركة') +
                (a.from === id
                  ? order('deal', a.to, f.offer ? 'العرض قيد النظر' : 'عرض استسلام آمن')
                  : '') +
                '<p>' +
                plans[f.plan] +
                ' • ' +
                (f.regroup ? 'إعادة تجمّع' : 'تقدّم') +
                ' • خسائر ' +
                a.losses.join(' / ') +
                '</p>'
              : '<p>حشد القوات</p>') +
            (f?.roster ?? [])
              .map((q, j) =>
                person(
                  q.id,
                  'كتيبة ' + (1 + Math.floor(j / 3)) + ' • ' + q.name + ' • ' + units[q.unit],
                ),
              )
              .join('') +
            '</div>'
          )
        })
        .join('') || '<p>لا توجد معارك حاليًا.</p>') +
      button('council', 'مجلس الحرب والسلام') +
      '<p>التشكيلات المتاحة حسب الموارد • ' +
      units.join('، ') +
      '</p>'
  }
  show(
    pic(tab === 0 ? 'coin' : tab === 1 ? 'house' : 'swords') + 'مجلس ' + v.name,
    prefix +
      body +
      '<h3>سجل المدينة</h3>' +
      c.news.map((s) => '<p class="record11">' + s + '</p>').join('') +
      '</section>',
  )
  el('place11').onchange = () => cityPanel(+val('place11'), tab)
}
