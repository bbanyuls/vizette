import { expect, test } from '@playwright/test'

// Each table is drawn as every type at the widths readers see, in a real browser, because only that knows how wide words are.
const seq = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('\n')
const TABLES: Record<string, string> = {
  spanish: 'Provincia\tPoblación\tRenta media (€)\tVariación anual\nMadrid\t6.751.251\t18.142,50 €\t1,2 %\nBarcelona\t5.714.730\t16.750,10 €\t-0,4 %\nValencia\t2.589.312\t13.120,00 €\t0,8 %\nSevilla\t1.948.393\t11.870,30 €\ts/d',
  election: 'Party\tVotes\tShare\tSeats\tChange\nPartido Popular\t8160837\t33.1%\t137\t+48\nPSOE\t7821718\t31.7%\t121\t+1\nVox\t3057000\t12.4%\t33\t-19\nSumar\t3044996\t12.3%\t31\t-7',
  negs: 'Item\tA\tB\nAlpha\t-5\t3\nBeta\t-8\t-2\nGamma\t-1\t-9\nDelta\t-4\t6', allneg: 'Item\tLoss\nAlpha\t-5\nBeta\t-8\nGamma\t-1',
  tiny: 'x\ty\na\t0.00012\nb\t0.00034\nc\t0.00009', huge: 'x\tMoney\na\t1234567890123\nb\t987654321098\nc\t12', one: 'City\tRent\nMadrid\t1200', zeros: 'a\tb\nx\t0\ny\t0\nz\t0',
  gaps: 'Year\tA\tB\tC\n2018\t5\t\t3\n2019\t\t4\t3\n2020\t7\t5\t\n2021\t8\t\t4\n2022\t9\t6\t5', months: 'Month\tVisits\n' + seq(48, (i) => `${2020 + (i / 12 | 0)}-${String(i % 12 + 1).padStart(2, '0')}\t${100 + Math.round(40 * Math.sin(i / 2))}`),
  long: 'Reason\tPeople\tLast year\nI could not find an affordable place close to my work\t45\t40\nThe landlord asked for documents that I do not have\t32\t38\nBureaucracy\t12\t9\nDonaudampfschifffahrtsgesellschaftskapitän\t8\t3',
  many: 'Year\t' + Array.from({ length: 16 }, (_, i) => 'Country number ' + (i + 1)).join('\t') + '\n' + seq(12, (y) => 2010 + y + '\t' + Array.from({ length: 16 }, (_, i) => Math.round(30 + 20 * Math.sin(i + y / 4))).join('\t')),
  rows: 'Town\tScore\tCost\n' + seq(120, (i) => `Town ${i + 1}\t${(i * 37) % 100}\t${(i * 53) % 71 - 10}`), survey: 'Group\tStrongly agree\tAgree\tNeither\tDisagree\tStrongly disagree\n18–29\t12%\t33%\t25%\t20%\t10%\n30–49\t15%\t30%\t22%\t21%\t12%\n50–64\t20%\t28%\t18%\t19%\t15%\n65 and older\t25%\t26%\t15%\t18%\t16%',
  days: 'Date\tClose\tVolume\n' + seq(60, (i) => `${new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10)}\t${100 + (i * 7) % 13}\t${2000000 + (i * 90001) % 999999}`), dup: 'City\tValue\nValencia\t5\nValencia\t7\nMadrid\t4', arabic: 'المدينة\tالسكان\nالقاهرة\t9500000\nالرياض\t7600000\nبغداد\t6700000',
  answers: 'Statement;Strongly agree;Agree;Neutral;Disagree;Strongly disagree\nI can find affordable housing near my work;4;11;17;32;36\nPublic transport where I live is reliable;12;28;22;21;17',
  countries: 'Country\tRate\tPopulation\nSpain\t11.8\t48000000\nFrance\t7.3\t68000000\nGermany\t3.0\t84000000\nItaly\t7.6\t59000000\nUnited Kingdom\t4.0\t67000000', big1: 'x\ty\na\t1\nb\t2\nc\t1000000', money: 'Quarter\tRevenue\tCosts\nQ1 2023\t€1.2m\t€0.9m\nQ2 2023\t€1.4m\t€1.1m\nQ3 2023\t€1.1m\t€1.3m\nQ4 2023\t€1.9m\t€1.2m', budget: 'Step\tChange\nStart\t100\nGrants\t+30\nRepairs\t-45\nHeating\t-120\nTickets\t15',
}

// Firefox reports taller boxes for the same letters, so only one browser can judge what overlaps.
test.skip(({ browserName }) => browserName !== 'chromium', 'Text is measured in Chrome')

for (const [name, text] of Object.entries(TABLES)) test(`a table of ${name} can be read as every chart, on a phone too`, async ({ page }) => {
  await page.goto('/app/')
  await page.locator('.paper svg').waitFor()
  const wrong = await page.evaluate(async ([name, text]) => {
    // Loaded by address from the development server, so nothing extra ends up in the app.
    const load = (m: string) => import(/* @vite-ignore */ `/src/chart/${m}.ts`)
    const [{ draft }, { drawn, render }, { readPaste }, { facing }, { TYPES, isMap }, { mapReady }, { heightAt }] = await Promise.all(['draft', 'render', 'data', 'long', 'types', 'maps', 'page'].map(load))
    const out: string[] = [], host = document.body.appendChild(document.createElement('div'))
    host.style.cssText = 'position:fixed;left:0;top:0;z-index:99'
    for (const { id: type } of TYPES) for (const width of [300, 360, 720, 1080]) for (const panels of [false, true]) {
      if (isMap(type) && name !== 'countries') continue
      const say = (what: string) => out.push(`${what}: ${type}, ${width} wide${panels ? ', in panels' : ''}`)
      const made = { ...draft(facing(readPaste(text).full).table, type), title: 'What the chart shows' }, s = panels ? { ...made, panels: true, free: true } : made
      if (isMap(type)) await mapReady(s)
      const height = width > 720 ? 1080 : heightAt(s, width), svg: string = render(s, { width, height, tips: true })
      if (/(width|height|\br)="-\d|NaN|Infinity|undefined/.test(svg)) say('A size that is not one')
      if (type === 'table') continue
      host.innerHTML = svg
      const words = [...host.querySelectorAll('text')].filter((t) => t.textContent!.trim()).map((t) => ({ r: t.getBoundingClientRect(), t: t.textContent!.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '') }))
      const off = words.find(({ r }) => r.left < -1.5 || r.right > width + 1.5 || r.top < -2 || r.bottom > height + 2)
      if (off) say(`“${off.t}” runs off the sheet`)
      // Bars without a name say nothing, also when a phone shows them in panels.
      const bars = drawn(s).cats
      if (type === 'bar' && !s.marks.group && bars.length <= 6 && height > 400 && bars.length > 1 && [bars[0], bars.at(-1)].some((c: string) => !words.some((q) => c.startsWith(q.t.replace(/…$/, '').split(' ')[0])))) say('A bar without a name')
      const pair = words.flatMap((a, i) => words.slice(i + 1).filter((b) => Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 2 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > Math.min(a.r.height, b.r.height) * 0.4).map((b) => `“${a.t}” over “${b.t}”`))[0]
      if (pair) say(pair)
      // Bars start at zero: to the right or up is more, to the left or down is less.
      if (['bar', 'column'].includes(type)) for (const [, x0, y0, way, x1, , , y1, tip] of svg.matchAll(/<path d="M([\d.-]+),([\d.-]+)([HV])[\d.-]+Q([\d.-]+),([\d.-]+) ([\d.-]+),([\d.-]+)[^>]*data-tip="([^"]*)"/g)) {
        const long = way === 'H' ? +x1 - +x0 : +y0 - +y1
        if (Math.abs(long) > 0.5 && long < 0 !== /[−-]/.test(tip.split('\n')[1]?.split(': ').at(-1) ?? '')) say(`${tip} points the wrong way`)
      }
    }
    return out
  }, [name, text])
  expect(wrong).toEqual([])
})
