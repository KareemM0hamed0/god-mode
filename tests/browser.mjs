import { chromium } from 'playwright'
import { preview } from 'vite'
import { existsSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const server = await preview({ preview: { host: '127.0.0.1', port: 4193 } })
const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
})
const bench = process.argv.includes('--bench')
try {
  for (const [width, height] of bench
    ? [[1440, 900]]
    : [
        [1440, 900],
        [390, 844],
      ]) {
    const p = await browser.newPage({ viewport: { width, height }, hasTouch: width < 600 })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(5000)
    await p.goto(server.resolvedUrls.local[0])
    const click = async (s) =>
      p
        .locator('[data-do="' + s + '"]:visible')
        .last()
        .click()
    const body = async (s) => p.locator(s).innerText()
    await p.waitForSelector('.town')
    if (bench) {
      await click('settings')
      await p.check('#debug')
      await click('close')
      const results = []
      for (const speed of [1, 20]) {
        await click('new')
        await p.fill('#seed', 'thousand-1')
        await click('generate')
        await p.waitForSelector('#town3')
        await click('speed:' + speed)
        await p.waitForTimeout(10000)
        const sample = await p.evaluate(async () => {
          const start = performance.now(),
            ss = [],
            frame = [],
            t0 = document.querySelector('#date').innerText
          let last = start
          return await new Promise((resolve) => {
            const timer = setInterval(() => {
              ss.push(document.querySelector('#perf').textContent)
            }, 1000)
            function loop(now) {
              frame.push(now - last)
              last = now
              if (now - start >= 60000) {
                clearInterval(timer)
                resolve({
                  fps: (frame.length * 1000) / (now - start),
                  metrics: ss,
                  t0,
                  t1: document.querySelector('#date').innerText,
                })
                return
              }
              requestAnimationFrame(loop)
            }
            requestAnimationFrame(loop)
          })
        })
        await click('play')
        const rates = sample.metrics.map((s) => parseFloat(s.split('\n')[1]))
        const p95 = sample.metrics.map((s) => parseFloat(s.split('p95 ')[1]))
        const out = {
          speed,
          fps: sample.fps,
          rate: rates.reduce((a, b) => a + b, 0) / rates.length,
          highestRollingP95: Math.max(...p95),
          from: sample.t0,
          to: sample.t1,
        }
        console.log(out)
        results.push(out)
        writeFileSync(
          'benchmark.json',
          JSON.stringify({ chromium: browser.version(), results, errors }, null, 2),
        )
      }
    } else {
      await click('town:0')
      assert.match(await body('#info'), /استكشاف/)
      await click('dismiss')
      await click('speed:20')
      await p.waitForFunction(
        () => document.querySelector('#date strong').textContent.match(/اليوم (1[0-9])/),
        undefined,
        { timeout: 12000 },
      )
      await click('play')
      await click('council')
      assert.match(await body('#modal'), /4\/4/)
      await click('pact:2:1')
      await click('decree:2:1:alliance')
      await p.waitForFunction(() => document.querySelector('#rows').textContent.includes('ميثاق'))
      await click('council')
      await click('pact:0:0')
      await click('decree:0:0:raid')
      await click('decree:0:0:confirm')
      await p.waitForFunction(() => document.querySelector('#council').classList.contains('war'))
      await click('council')
      await click('pact:0:0')
      assert.match(await body('#modal'), /نجدة الحلفاء/)
      await click('decree:0:0:peace')
      await p.waitForFunction(() => document.querySelector('#rows').textContent.includes('هدنة'))
      const scenario = async (key, selector) => {
        await click('new')
        await click(key)
        await p.waitForSelector(selector, { timeout: 30000 })
        assert.equal(
          await p.locator('#modal').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          true,
        )
      }
      await scenario('tree6', '.genealogy')
      assert.match(await body('.focusKin'), /يامن النجار/)
      assert.equal(await p.locator('.kids .relative').count(), 4)
      await p.locator('.parents button').first().click()
      assert.match(await body('.life'), /لنقص الغذاء/)
      await p.selectOption('#dynasties', '42')
      assert.match(await body('.focusKin'), /تميم الحداد/)
      await click('close')
      await scenario('plot6', '#deskSelector')
      await p.locator('.palaceChoice').first().click()
      await p.locator('[data-do^="authorize:"]').click()
      await p.waitForSelector('.schemeBox')
      await p.selectOption('#deskSelector', '1')
      await p.locator('.incoming .palaceChoice').click()
      await p.locator('[data-do^="authorize:"]').click()
      await p.waitForFunction(
        () =>
          !document.querySelector('.schemeBox') &&
          document.querySelector('.aidLine')?.textContent.includes('انكشفت'),
      )
      await click('close')
      await scenario('war6', '.donor')
      await p.locator('.donor .palaceChoice').last().click()
      await p.locator('[data-do^="authorize:"]').click()
      await p.waitForSelector('.aidLine')
      await p.locator('#modal .patrons').first().click()
      assert.match(await body('.claimants'), /تدعم حاتم العطار/)
      await click('close')
      await scenario('patrons6', '.claimants')
      assert.equal(await p.locator('.claimants .aidLine').count(), 2)
      await click('close')
      const palace = async (preset, day) => {
        await click('new')
        await click(preset)
        await p.waitForFunction(
          (d) => document.querySelector('#date strong')?.textContent === 'اليوم ' + d,
          day,
          { timeout: 20000 },
        )
        await p.locator('#brand').click()
        await p.locator('#modal [data-do="court:0"]').first().click()
        assert.equal(
          await p.locator('#modal').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          true,
        )
      }
      await palace('contest', 47)
      assert.match(await body('.duel'), /رائد النجار/)
      await click('house:0:mediate')
      await p.waitForSelector('.royalPair')
      assert.equal(await p.locator('.duel').count(), 0)
      await click('close')
      await palace('civil', 51)
      assert.equal(await p.locator('.town.princeSide').count(), 2)
      assert.equal(await p.locator('.town.royalSide').count(), 2)
      await click('house:0:challenger')
      await p.waitForSelector('.duel strong')
      await click('close')
      await palace('divide', 55)
      assert.equal(await p.locator('.town.capital').count(), 2)
      await click('close')
      await palace('proposal', 129)
      await click('propose:0:137')
      assert.match(await body('.wedding'), /ريم الحداد/)
      await click('house:0:wedding:137')
      await p.waitForSelector('.accord')
      assert.match(await body('.accord'), /مملكة عين النهر/)
      await click('court:1')
      assert.match(await body('.accord'), /مملكة دار الشمس/)
      await click('close')
      await click('council')
      await click('pact:0:0')
      assert.match(await body('#modal'), /حلف المصاهرة/)
      assert.equal(await p.locator('[data-do="decree:0:0:leave"]').count(), 0)
      await click('close')
      await palace('wed', 132)
      assert.match(await body('.accord'), /ريم الحداد/)
      await click('close')
      await click('new')
      await click('inherit')
      await p.waitForFunction(
        () => document.querySelector('#date strong').textContent === 'اليوم 43',
        undefined,
        { timeout: 15000 },
      )
      await p.locator('#brand').click()
      await click('court:0')
      assert.match(await body('#modal'), /سامي النجار/)
      await click('edict:1:exempt')
      await p.waitForSelector('[data-do="edict:1:exempt"].active')
      await click('edict:0:succession')
      await click('edict:0:succession:confirm')
      await p.waitForFunction(() => document.querySelector('.portrait b')?.textContent === 'سامي النجار')
      assert.match(await body('#modal'), /وصاية المجلس/)
      await click('close')
      await click('new')
      await click('uprising')
      await p.waitForFunction(
        () => document.querySelector('#date strong').textContent === 'اليوم 61',
        undefined,
        { timeout: 15000 },
      )
      await p.locator('#brand').click()
      await click('court:0')
      assert.match(await body('.conflict'), /قوة الثوّار/)
      await p.check('#crownAlarm')
      await click('close')
      await click('speed:5')
      await p.waitForFunction(
        () =>
          document.querySelectorAll('.town.capital').length === 2 &&
          document.querySelector('#play').title === 'تشغيل',
        {},
        { timeout: 15000 },
      )
      await p.locator('#brand').click()
      await click('court:1')
      assert.match(await body('#modal'), /مملكة عين النهر/)
      await p.uncheck('#crownAlarm')
      await click('close')
      await click('new')
      await click('empire')
      await p.waitForFunction(
        () => document.querySelector('#date strong').textContent === 'اليوم 56',
        undefined,
        { timeout: 15000 },
      )
      await p.waitForSelector('#town7', { timeout: 15000 })
      assert.match(await body('#town0'), /عاصمة إمبراطورية/)
      await click('borders')
      assert.equal(await p.locator('#borders').getAttribute('aria-pressed'), 'false')
      await click('borders')
      await p.locator('#brand').click()
      assert.match(await body('#modal'), /إمبراطورية دار الشمس/)
      await click('town:1')
      assert.match(await body('#info'), /ذهب أُرسل للعاصمة/)
      await click('dismiss')
      await click('council')
      await p.selectOption('#pairFilter', '4')
      await click('pact:6:0')
      assert.match(await body('#modal'), /مرج الزيتون/)
      await click('close')
      await click('time')
      await p.locator('.moments button').filter({ hasText: 'لتأسيس مرج الزيتون' }).click()
      await p.waitForSelector('#town4', { state: 'detached' })
      await click('step')
      await p.waitForSelector('#town4')
      assert.match(await body('#town4'), /ارتحال/)
      await click('time')
      await click('branch:0')
      await p.waitForSelector('#town7')
      await click('new')
      await click('restart')
      await p.waitForSelector('#town3', { state: 'detached' })
      await click('town:0')
      assert.match(await body('#info'), /الحبوب/)
      await click('dismiss')
      await click('in')
      await click('home')
      await click('step')
      await click('speed:5')
      await p.waitForTimeout(450)
      await click('play')
      assert.match(await body('#date'), /اليوم/)
      await click('new')
      await click('restart')
      await click('tool:bridge')
      const rect = await p.locator('#map').boundingBox()
      await p.mouse.click(width / 2, rect.y + rect.height / 2)
      await p.waitForSelector('#preview:visible')
      assert.match(await body('#preview'), /هدم/)
      await click('apply')
      await p.waitForFunction(() => document.querySelector('#rows').textContent.includes('توقفت'))
      await click('settings')
      await click('save')
      await p.waitForFunction(() => document.querySelector('#note').textContent.includes('تم حفظ'))
      await click('time')
      await click('day')
      await p.waitForFunction(() => document.querySelector('#date').textContent.includes('اليوم 2'))
      await click('settings')
      await click('restore')
      await p.waitForFunction(() => document.querySelector('#date').textContent.includes('اليوم 1'))
      await click('time')
      await click('demo')
      await p.waitForSelector('.chart')
      assert.match(await body('#modal'), /الشحنات/)
      await click('branch:0')
      await click('time')
      await p.locator('#seek').fill('0')
      await click('rewind')
      await p.waitForFunction(() => document.querySelector('#date').textContent.includes('اليوم 1'))
      await click('settings')
      const dl = p.waitForEvent('download')
      await click('download')
      const file = await (await dl).path()
      await p.setInputFiles('#file', file)
      await p.waitForSelector('#modal', { state: 'hidden' })
      await click('settings')
      await p.setInputFiles('#file', {
        name: 'bad.json',
        mimeType: 'application/json',
        buffer: Buffer.from('{"version":99}'),
      })
      await p.waitForFunction(() => document.querySelector('#note').textContent.includes('غير صالح'))
      await click('settings')
      await click('help')
      await click('person:0')
      await p.waitForSelector('#info:visible')
      assert.match(await body('#info'), /سليم/)
      console.log('Passed', width, height)
    }
    assert.deepEqual(errors, [])
    await p.close()
  }
} finally {
  await browser.close()
  await server.close()
}
