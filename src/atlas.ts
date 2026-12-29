import {
  chapters,
  regimes,
  parties,
  eras,
  discoveries,
  sciences,
  disasters,
  missions,
  languages,
  faiths,
  treaties,
  gifts,
} from './ages'
import { day, jobs, relation, type World, type Person, type Reign } from './model'
import { has } from './civic'
export type Reader = {
  id: number
  tab: number
  target?: number
  people: Pick<Person, 'id' | 'name' | 'age' | 'hp' | 'job' | 'home' | 'eternal'>[]
  reigns?: Reign[]
}
export function atlasBody(
  w: World,
  r: Reader,
  button: (key: string, title: string, body?: string, cls?: string) => string,
) {
  const { id, tab, people } = r,
    v = w.towns[id],
    s = w.saga!,
    n = v.nation!,
    c = v.city!
  const locals = people.filter((p) => p.home === id)
  const others = w.towns.filter((t) => t.id !== id && t.pop && t.colony?.phase === 9)
  const who = locals.find((p) => p.id === r.target) ?? locals.find((p) => p.hp) ?? locals[0]
  const b = others.find((t) => t.id === r.target) ?? others[0]
  const action = (op: string, k: number, title: string, target = 0, on = false) =>
    button(['do20', id, tab, op, k, target].join(':'), title, title, on ? 'primary' : 'sub')
  const list = (a: string[]) => '<div class="opts20">' + a.join('') + '</div>'
  const select = (key: string, label: string, values: [number, string][], selected: number) =>
    '<select id="' +
    key +
    '" aria-label="' +
    label +
    '">' +
    values
      .map(
        ([i, t]) =>
          '<option value="' + i + '" ' + (i === selected ? 'selected' : '') + '>' + t + '</option>',
      )
      .join('') +
    '</select>'
  const meter = (t: string, x: number, max = 100) =>
    '<div class="bar20"><span>' +
    t +
    '</span><meter min="0" max="' +
    max +
    '" value="' +
    x +
    '"></meter><b>' +
    x +
    '</b></div>'
  const stats = (data: [string, string | number][]) =>
    '<div class="stats11">' +
    data.map(([k, x]) => '<div><small>' + k + '</small><strong>' + x + '</strong></div>').join('') +
    '</div>'
  const bio = (i: number | undefined, label: string) =>
    i === undefined ? '' : button('bio:' + i, label + ' • ' + people[i].name)
  const nav = chapters.map((t, i) =>
    button(
      'world:' + id + ':' + i,
      t,
      '<small>' + (12 + i) + '</small>' + t,
      i === tab ? 'primary' : 'sub',
    ),
  )
  const head =
    '<section class="atlas20 desk11"><div class="mast20"><b>سجل الحضارات</b><span>اليوم ' +
    day(w.t) +
    '</span><span>' +
    v.money +
    ' ذهب</span></div>' +
    select(
      'home20',
      'المدينة',
      w.towns.map((t) => [t.id, t.name + ' • ' + t.pop + ' نسمة']),
      id,
    ) +
    '<div class="tabs20">' +
    nav.join('') +
    '</div>'
  let body = ''
  if (tab === 0 || tab === 1) {
    if (b) {
      const l = relation(w, id, b.id),
        p = l.pact!
      body =
        '<h3>الوجهة</h3>' +
        select(
          'target20',
          'الدولة الأخرى',
          others.map((t) => [t.id, t.name]),
          b.id,
        ) +
        stats([
          ['العلاقة', l.status],
          ['الثقة', l.trust],
          ['المؤتمرات', s.conference],
        ])
      if (tab === 0)
        body +=
          '<p>ارفع الثقة بالسفارة قبل التحالف. شراء الأرض ينقل إقليمًا تابعًا فقط. المؤتمر يدعو لوقف الحروب في العالم.</p>' +
          list(
            treaties.map((t, k) =>
              action(
                'treaty',
                k,
                t,
                b.id,
                !![
                  p.embassy,
                  (p.safe ?? 0) > w.t,
                  p.open,
                  l.status === 'تحالف',
                  p.attack,
                  false,
                  p.federal,
                ][k],
              ),
            ),
          ) +
          '<h3>سياسة الدولة</h3>' +
          list(
            ['التوسع', 'التجارة', 'الحياد'].map((t, k) => action('strategy', k, t, 0, n.strategy === k)),
          ) +
          button('council', 'الحرب والسلام')
      else
        body +=
          bio(n.chief, 'رئيس الجهاز') +
          stats([
            ['العملاء', n.spies],
            ['رتبة الجهاز', n.xp >= 60 ? 'خبير' : n.xp >= 24 ? 'متمرس' : 'مبتدئ'],
            ['الحماية', n.security],
          ]) +
          list([
            action('train', 0, 'تجنيد وتدريب • 15'),
            action('counter', 0, 'مكافحة التجسس • 15'),
            button('intel:' + id, 'جواسيس البلاط'),
          ]) +
          '<p>خبرة الجهاز ' +
          n.xp +
          ' • ' +
          (n.double === undefined ? 'لا يوجد عميل مزدوج' : 'عميل في ' + w.towns[n.double].name) +
          '</p><h3>مهمة سرية • 12 ذهب</h3><p>فشل المهمة يفقدك عميلاً ويخفض الثقة. التدريب يطيل التخفي في البلاط ويقلل احتمال الانكشاف.</p>' +
          list(missions.map((t, k) => action('spy', k, t, b.id)))
    } else
      body =
        '<p>تبدأ العلاقات عند قيام مدينتين. شغّل الزمن أو افتح سيناريو السفارات.</p>' +
        button('diplomacy12', 'السفارات')
  } else if (tab === 2) {
    body =
      stats([
        ['النظام', regimes[n.rule]],
        ['الانتخابات المقبلة', day(n.term)],
        ['الإضراب', n.strike > w.t ? 'قائم' : 'لا يوجد'],
      ]) +
      list([
        bio(n.leader, 'رئيس المجلس'),
        bio(n.minister, 'الوزير'),
        action('vote', 0, 'انتخابات الآن'),
        n.corrupt >= 10 && n.minister !== undefined ? action('justice', 0, 'محاكمة الوزير') : '',
      ]) +
      meter('الرضا', n.approval) +
      meter('الفساد', n.corrupt) +
      '<h3>المجلس</h3>' +
      parties.map((t, i) => meter(t, n.votes[i], Math.max(v.pop, 1))).join('') +
      '<h3>الدستور</h3>' +
      list(regimes.map((t, k) => action('rule', k, t, 0, k === n.rule))) +
      '<h3>التشريع</h3>' +
      list(
        ['الإنتاج', 'محاربة الفساد', 'دعم الفقراء'].map((t, k) => action('law', k, t, 0, k === n.law)),
      ) +
      '<p>تُعقد الانتخابات كل 24 يومًا. الأغلبية تغيّر ضريبة الدخل في الأنظمة النيابية. يوقف الإضراب العمل والبحث.</p>'
  } else if (tab === 3) {
    body =
      stats([
        ['العصر', eras[n.era]],
        ['الاختراعات', n.patents.length],
        ['البعثة الفضائية', n.orbit ? 'انطلقت' : 'قيد الإعداد'],
      ]) +
      list(sciences.map((t, k) => action('focus', k, t, 0, n.focus === k))) +
      sciences.map((t, i) => meter(t, n.science[i], Math.max(...n.science, 100))).join('') +
      '<p>الهندسة تمدّ الصناعة بالطاقة، والطب يسرّع الشفاء، والملاحة تختصر الرحلات.</p>' +
      list([
        action('fund', 0, 'منحة بحثية • 30'),
        n.era === 10 && !n.orbit ? action('space', 0, 'إطلاق بعثة • 80') : '',
      ]) +
      '<h3>مسار الاكتشاف</h3>' +
      eras
        .map((t, i) => {
          const inv = n.patents.find((a) => a.name === discoveries[i])
          return (
            '<div class="record11 ' +
            (i <= n.era ? 'past20' : '') +
            '">' +
            (i <= n.era ? '✓ ' : '') +
            t +
            ' • ' +
            discoveries[i] +
            (inv ? bio(inv.by, 'يوم ' + day(inv.tick)) : '') +
            '</div>'
          )
        })
        .join('')
  } else if (tab === 4) {
    const voyage = s.voyages.find((a) => a.from === id)
    body =
      stats([
        ['السفن', c.ships],
        ['الميناء', has(v, 10) ? 'جاهز' : 'مطلوب'],
        ['المكتشف', s.islands.filter((i) => i.known.includes(id)).length + '/12'],
      ]) +
      '<div class="ocean20">' +
      s.islands
        .map(
          (i, k) =>
            '<button class="' +
            (i.known.includes(id) ? 'seen20' : '') +
            '" data-do="world:' +
            id +
            ':4:' +
            k +
            '" style="left:' +
            i.x +
            '%;top:' +
            i.y +
            '%" aria-label="قطاع ' +
            (k + 1) +
            '">' +
            (i.known.includes(id) ? i.name : '؟ ' + (k + 1)) +
            '</button>',
        )
        .join('') +
      (voyage
        ? '<b style="left:' +
          ((w.t - voyage.start) / (voyage.arrival - voyage.start)) * s.islands[voyage.dest].x +
          '%;top:' +
          s.islands[voyage.dest].y +
          '%">⛵</b>'
        : '') +
      '</div>'
    const k = r.target !== undefined && s.islands[r.target] ? r.target : 0,
      i = s.islands[k],
      known = i.known.includes(id)
    body +=
      '<h3>' +
      (known ? i.name : 'قطاع مجهول ' + (k + 1)) +
      '</h3>' +
      (known
        ? '<p>السكان ' +
          i.people +
          ' • القراصنة ' +
          i.pirates +
          ' • ' +
          (i.free
            ? 'مستقلة'
            : i.owner === undefined
              ? 'بلا حاكم خارجي'
              : 'تابعة لـ' + w.towns[i.owner].name) +
          ' • اللغة ' +
          languages[i.culture] +
          '</p>'
        : '') +
      (voyage
        ? '<p>الرحلة في البحر حتى اليوم ' + day(voyage.arrival) + '</p>'
        : has(v, 10) && c.ships
          ? list([
              action('voyage', k, 'رحلة • 8'),
              c.ships > 1 ? action('voyage', k, 'رحلة بحراسة • 18', 1) : '',
            ])
          : button('city:' + id + ':1', 'بناء الميناء والحوض')) +
      (known && !i.people && !i.free
        ? action('colony', k, 'مستعمرة • 50 ذهب و20 قمح')
        : i.owner === id
          ? meter('الاستقلال', i.freedom) + action('liberty', k, 'منح الاستقلال')
          : '') +
      '<p>اختر قطاعًا على الخريطة. أعد زيارة الأرض المكتشفة للتجارة أو احشد سفينتين لحماية الرحلة من القراصنة.</p>'
  } else if (tab === 5) {
    body =
      stats([
        ['المرضى', n.sick],
        ['الدواء', n.remedy ? 'مكتشف' : 'قيد البحث'],
        ['المناخ', n.climate.toFixed(1) + '°'],
      ]) +
      meter('التلوث', n.pollution) +
      list([
        action('isolate', 0, n.isolate ? 'رفع الحجر' : 'حجر صحي'),
        action('cure', 0, 'علاج • 20'),
        action('clean', 0, 'تنظيف • 10'),
      ]) +
      '<h3>إعادة توطين الحيوانات</h3>' +
      list(['غزلان', 'أغنام', 'ذئاب'].map((x, k) => action('beasts', k, x + ' • ' + n.wild[k]))) +
      '<h3>استدعاء كارثة</h3>' +
      list(disasters.map((t, k) => action('weather', k, t))) +
      '<p>الحجر يوقف التجارة. يخفّض الشتاء الطويل خصوبة الحقول، وقد يخلّف الدمار أطلالًا قابلة للتنقيب.</p>'
  } else if (tab === 6) {
    body =
      stats([
        ['اللغة', languages[n.lang]],
        ['المعتقد', faiths[n.faith]],
        ['النفوذ', n.influence],
      ]) +
      (n.fusion === undefined ? '' : '<p>لهجة مشتركة مع ' + languages[n.fusion] + '</p>') +
      list([
        action('festival', 0, 'مهرجان • 18'),
        n.temple ? 'معبد قائم' : action('temple', 0, 'بناء معبد • 35'),
      ]) +
      '<h3>تقاليد الاعتقاد</h3>' +
      list(faiths.map((x, i) => action('faith', i, x, 0, n.faith === i))) +
      '<h3>الفنون والآداب</h3>' +
      (n.art.map((t) => '<p class="record11">' + t + '</p>').join('') ||
        '<p>يصدر عمل جديد كل 30 يومًا.</p>')
  } else if (tab === 7) {
    body =
      '<h3>تغيير المصير</h3>' +
      (who
        ? select(
            'target20',
            'الشخص',
            locals.map((q) => [q.id, q.name + ' • ' + (q.hp ? jobs[q.job] + ' • ' + q.age : 'متوفى')]),
            who.id,
          ) +
          list(
            gifts.map((g, k) =>
              (k === 3) === !who.hp
                ? action('gift', k, k === 5 ? 'تغيير المهنة' : g, who.id, k === 0 && !!who.eternal)
                : '',
            ),
          ) +
          (who.hp
            ? list([
                button('walk20:' + id + ':' + who.id, 'قيادة الحركة'),
                action('lightning', 0, 'صاعقة', who.id),
              ])
            : '') +
          bio(who.id, 'قصة حياتي')
        : '') +
      '<h3>المدينة</h3>' +
      list([
        action('wealth', 0, 'ألف ذهب'),
        action('advance', 0, 'قفزة تقنية'),
        action('spawn', 0, 'خلق مواطن'),
        action('oracle', 0, 'نبوءة السلام'),
        button('world:' + id + ':5', 'الكوارث والحيوانات'),
      ]) +
      '<h3>رسم العالم</h3><p>اختر الأداة ثم المس مكانًا على الخريطة. تبقى الطرق والمباني والسكان محميين.</p>' +
      list(['يابسة', 'نهر', 'جبال', 'بحيرة'].map((t, k) => button('paint20:' + id + ':' + k, t))) +
      '<h3>الزمن</h3>' +
      list([
        button('time', 'الرجوع وإنشاء مسار موازٍ'),
        button('turbo20:100', '100×'),
        button('turbo20:1000', '1000×'),
      ]) +
      '<p>السرعة المطلوبة تعتمد على أداء الجهاز.</p>'
  } else {
    const i = r.target !== undefined && s.maps[r.target] ? r.target : s.maps.length - 1,
      m = s.maps[i]
    body =
      stats([
        ['السجلات', s.news.length],
        ['الأساطير', s.heroes.length],
        ['الأطلال', s.ruins.length],
      ]) +
      '<h3>الخريطة السياسية • يوم ' +
      day(m.t) +
      '</h3>' +
      select(
        'target20',
        'التاريخ',
        s.maps.map((q, k) => [k, 'اليوم ' + day(q.t)]),
        i,
      ) +
      '<div class="ocean20 history20"><canvas id="history20" width="' +
      w.w +
      '" height="' +
      w.h +
      '"></canvas>' +
      m.towns
        .map(
          ([at, owner, pop, era], j) =>
            '<button data-do="goto:' +
            at +
            '" style="left:' +
            (6 + (88 * (at % w.w)) / w.w) +
            '%;top:' +
            (8 + (84 * Math.floor(at / w.w)) / w.h) +
            '%;background:hsl(' +
            owner * 83 +
            ' 42% 29%)" title="' +
            eras[era] +
            '">' +
            w.towns[j].name +
            ' • ' +
            pop +
            '</button>',
        )
        .join('') +
      '</div><p>لون واحد لكل راية. اضغط اسمًا للانتقال إلى موقعه الحالي.</p>' +
      '<h3>صحيفة العالم</h3>' +
      s.news
        .slice(0, 8)
        .map((q) =>
          button('world:' + q.v + ':' + q.tab, 'يوم ' + day(q.t) + ' • ' + q.s, undefined, 'report7'),
        )
        .join('') +
      '<h3>الأطلال والكنوز</h3>' +
      list(
        s.ruins.flatMap((u, k) => [
          action('dig', k, 'تنقيب • ' + u.name + ' • ' + u.loot + ' ذهب'),
          !w.towns[u.v].pop ? action('restore', k, 'إحياء ' + u.name) : '',
        ]),
      ) +
      '<h3>أعلام التاريخ</h3>' +
      s.heroes
        .map(
          (h, k) =>
            '<p>' +
            bio(h.id, h.title) +
            (h.monument
              ? h.v === id
                ? action('rename', k, 'تسمية المدينة')
                : ' • تمثال قائم'
              : action('statue', k, 'تمثال • 20')) +
            '</p>',
        )
        .join('') +
      '<h3>حكام ' +
      v.name +
      '</h3>' +
      list(
        (r.reigns ?? [])
          .filter((x) => x.seat === id)
          .map((x) => bio(x.king, 'يوم ' + day(x.since) + ' – ' + (x.until ? day(x.until) : 'الآن'))),
      ) +
      '<h3>أرشيف الأحداث</h3>' +
      s.news
        .slice(8)
        .map((q) => '<p class="record11">يوم ' + day(q.t) + ' • ' + q.s + '</p>')
        .join('')
  }
  const rows = s.news.filter((q) => q.tab === tab && q.v === id).slice(0, 5)
  return (
    head +
    body +
    (rows.length && tab !== 8
      ? '<h3>آخر التطورات</h3>' +
        rows.map((q) => '<div class="record11">يوم ' + day(q.t) + ' • ' + q.s + '</div>').join('')
      : '') +
    '</section>'
  )
}
