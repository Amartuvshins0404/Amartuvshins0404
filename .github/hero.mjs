// One dot per day of the last 53 weeks. The dots spell the name, become a planet, then the real calendar.
import { writeFileSync } from 'node:fs'

const LOGIN = 'Amartuvshins0404'
// 7 rows by 52 columns, so the name fits inside the contribution calendar.
const GLYPHS = {
  A: '0110 1001 1001 1111 1001 1001 1001',
  M: '10001 11011 10101 10101 10001 10001 10001',
  R: '1110 1001 1001 1110 1010 1001 1001',
  T: '111 010 010 010 010 010 010',
  U: '1001 1001 1001 1001 1001 1001 0110',
  V: '10001 10001 10001 10001 01010 01010 00100',
  S: '0111 1000 1000 0110 0001 0001 1110',
  H: '1001 1001 1001 1111 1001 1001 1001',
  I: '1 1 1 1 1 1 1',
  N: '1001 1101 1101 1011 1011 1001 1001',
}
const NAME = [0, 1, 2, 3, 4, 5, 6].map((row) => [...'AMARTUVSHIN'].map((c) => GLYPHS[c].split(' ')[row]).join('0'))

// The public calendar is exactly what visitors see on the profile.
const html = await (await fetch(`https://github.com/users/${LOGIN}/contributions`)).text()
const total = html.match(/([\d,]+)\s+contributions\s+in the last year/)[1]
const cells = [...html.matchAll(/data-date="([\d-]+)"[^>]*data-level="(\d)"/g)]
  .map(([, date, level]) => ({ time: Date.parse(date), level: [0.07, 0.32, 0.52, 0.76, 1][level] }))
  .sort((a, b) => a.time - b.time)
if (cells.length < 365) throw new Error(`Expected a year of days, got ${cells.length}`)

const DAY = 864e5
const lastSunday = cells.at(-1).time - new Date(cells.at(-1).time).getUTCDay() * DAY
const days = cells
  .map(({ time, level }) => {
    const row = new Date(time).getUTCDay()
    const col = 52 + Math.floor((time - lastSunday) / (7 * DAY))
    return { col, row, level, weekend: row % 6 === 0, lit: NAME[row][col] === '1' ? 1 : 0.07 }
  })
  .filter((d) => d.col >= 0)
const today = days.at(-1)
today.lit = today.level = 1

const [CX, CY, PITCH, R] = [600, 185, 22, 148]
const LOOP = 18
const [LIFT, ORBIT, FALL, LAND, SPELL, DONE] = [4, 5.9, 11.4, 13.2, 16.2, 17] // seconds
const SPIN = 0.5 // radians per second
const golden = Math.PI * (3 - Math.sqrt(5))

const weekdays = days.filter((d) => !d.weekend && d !== today)
const weekends = days.filter((d) => d.weekend && d !== today)
weekdays.forEach((d, i) => {
  const y = 1 - (2 * i + 1) / weekdays.length
  Object.assign(d, { y: y * R, r: Math.sqrt(1 - y * y) * R, a: i * golden, spin: SPIN })
})
weekends.forEach((d, i) => {
  const r = R * [1.5, 1.68, 1.86][i % 3]
  Object.assign(d, { y: 0, r, a: (i / weekends.length) * 2 * Math.PI, spin: SPIN * 0.7 })
})
Object.assign(today, { y: 0, r: R * 2.25, a: 2.4, spin: SPIN * 0.8 })

const onPlanet = (d, t) => {
  const a = d.a + d.spin * t
  const [x, z] = [d.r * Math.cos(a), d.r * Math.sin(a)]
  const [tilt, roll] = [0.32, -0.3]
  const y2 = d.y * Math.cos(tilt) + z * Math.sin(tilt)
  const depth = z * Math.cos(tilt) - d.y * Math.sin(tilt)
  const px = x * Math.cos(roll) - y2 * Math.sin(roll)
  const py = x * Math.sin(roll) + y2 * Math.cos(roll)
  const surface = weekdays.includes(d)
  const hidden = depth < 0 && (surface || Math.hypot(px, py) < R)
  const light = surface ? Math.max(0, (-0.55 * px - 0.6 * py + 0.58 * depth) / R) : 0.7
  return { x: px, y: py, o: hidden ? 0.03 : d === today ? 1 : 0.2 + 0.8 * light }
}

const ease = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2)
const between = (d, t, e, flatOpacity) => {
  const p = onPlanet(d, t)
  const [gx, gy] = [(d.col - 26) * PITCH, (d.row - 3) * PITCH]
  const [x, y] = [gx + (p.x - gx) * e, gy + (p.y - gy) * e]
  const swirl = Math.sin(Math.PI * e)
  const [c, s, k] = [Math.cos(swirl * 0.55), Math.sin(swirl * 0.55), 1 + swirl * 0.1]
  return { x: (x * c - y * s) * k, y: (x * s + y * c) * k * (1 - swirl * 0.4), o: flatOpacity + (p.o - flatOpacity) * e }
}

// Every stop: time in seconds, share of the planet (0 is the flat grid), and the grid opacity it blends with.
const range = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n)
const stops = [
  ...range(LIFT, ORBIT, 7).map((t) => [t, ease((t - LIFT) / (ORBIT - LIFT)), 'lit']),
  ...range(ORBIT, FALL, 11).slice(1, -1).map((t) => [t, 1, 'lit']),
  ...range(FALL, LAND, 7).map((t) => [t, ease((LAND - t) / (LAND - FALL)), 'level']),
]
const pct = (t) => `${+((t / LOOP) * 100).toFixed(2)}%`
const num = (n, digits) => String(+n.toFixed(digits)).replace(/^(-?)0\./, '$1.')

const keyframes = [
  `0%,${pct(DONE)},to{transform:translate(var(--n));opacity:var(--l)}`,
  ...stops.map(([t, e], i) => `${pct(t)}{transform:translate(var(--p${i})) scale(calc(1 - var(--s)*${num(e, 2)}));opacity:var(--o${i})}`),
  `${pct(SPELL)}{transform:translate(var(--n));opacity:var(--o${stops.length - 1})}`,
].join('')

const dots = days.map((d) => {
  const delay = d.col * 0.012
  const at = (x, y) => `${num(CX + x, 0)}px,${num(CY + y, 0)}px`
  const vars = stops.map(([t, e, flat], i) => {
    const p = between(d, t + delay, e, d[flat])
    return `--p${i}:${at(p.x, p.y)};--o${i}:${num(p.o, 2)}`
  })
  const home = `--n:${at((d.col - 26) * PITCH, (d.row - 3) * PITCH)};--l:${d.lit}`
  return `<circle r="7.5"${d === today ? ' class="t"' : d.weekend ? ' class="w"' : ''} style="--d:${num(delay, 2)}s;${home};${vars.join(';')}"/>`
})

const captions = [
  ['Every dot is one day. Weekends are the ring.', ORBIT, FALL],
  [`${total} contributions in the last year`, LAND, SPELL],
]
const fade = (from, to) => `0%,${pct(from - 0.5)},${pct(to + 0.5)},to{opacity:0}${pct(from)},${pct(to)}{opacity:.65}`

for (const [theme, ink] of [['dark', '#f0f6fc'], ['light', '#1f2328']]) {
  writeFileSync(`hero-${theme}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 420" role="img"><title>Amartuvshin Surenjav</title><style>
svg{fill:${ink}}
circle{--s:.3;transform:translate(var(--n));opacity:var(--l);animation:k ${LOOP}s linear var(--d) infinite}
.w{--s:.62}
.t{--s:0;fill:#ff5c28;animation:k ${LOOP}s linear var(--d) infinite,b 1.2s steps(1) infinite}
text{font:20px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;text-anchor:middle;opacity:0}
${captions.map((_, i) => `.c${i}{animation:c${i} ${LOOP}s linear infinite}`).join('')}
@keyframes k{${keyframes}}
@keyframes b{50%{fill-opacity:.25}}
${captions.map(([, from, to], i) => `@keyframes c${i}{${fade(from, to)}}`).join('\n')}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}
</style>${dots.join('')}${captions.map(([text], i) => `<text class="c${i}" x="${CX}" y="402">${text}</text>`).join('')}</svg>
`)
}
