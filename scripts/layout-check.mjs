// Responsive layout check in a real browser (headless Chromium via Playwright).
// Plays through every screen and checks, at 390 / 768 / 1366 / 1920 px:
//   - no horizontal overflow (document scrollWidth <= window.innerWidth)
//   - on the phone width: visible buttons are at least 44 px high (touch targets)
//   - game dashboard: all team cards have the same height
//   - text contrast (WCAG AA): 4.5:1, large text (>= 24 px, or >= 18.66 px
//     bold) 3:1, measured against the composited background of its ancestors
//     (at 390 and 1366 px; disabled controls are exempt, as in WCAG)
//   - start page: hook tip just in front of the fish's mouth, fishing line from
//     the page top (390 / 768 / 1024 / 1366 / 1920 / 2560 px, animations paused)
// Starts server.js (dev mode, DEV_TOOLS=1 for the fast-forward to the end
// screen) and the Vite dev server. Not part of `npm test` (needs a browser).
//
// usage:  node scripts/layout-check.mjs [--shots <dir>] [--mode full|hidden|all] [--only <screen,...>]
// needs:  npm i --no-save playwright && npx playwright install chromium
/* global window, document, getComputedStyle, DOMPoint -- page.evaluate() callbacks run in the browser */
import path from 'node:path'
import { mkdirSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const argVal = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null }
const SHOTS = argVal('--shots')
const ONLY = argVal('--only')?.split(',') ?? null   // e.g. --only start,join
const MODES = (argVal('--mode') || 'all') === 'all' ? ['full', 'hidden'] : [argVal('--mode')]
const WIDTHS = [390, 768, 1366, 1920]
const HEIGHTS = { 390: 844, 768: 1024, 1366: 768, 1920: 1080 }
const PHONE = 390
const MIN_TOUCH = 44
const CONTRAST_WIDTHS = [390, 1366]

// Backend (server.js, dev mode so DEV_TOOLS works) + Vite dev server pointing at it
function spawnUntil(args, env, readyText) {
  const proc = spawn(process.execPath, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(`start timeout: ${args.join(' ')}`)), 20000)
    proc.stdout.on('data', d => { if (String(d).includes(readyText)) { clearTimeout(t); res(proc) } })
    proc.on('exit', c => rej(new Error(`exited ${c}: ${args.join(' ')}`)))
  })
}
async function startApp() {
  const port = 44000 + Math.floor(Math.random() * 500)
  const vitePort = port + 500
  const backend = await spawnUntil(['server.js'], { PORT: String(port), NODE_ENV: 'development', DEV_TOOLS: '1', CORS_ORIGIN: `http://localhost:${vitePort}` }, 'running on port')
  let vite
  try {
    vite = await spawnUntil(['node_modules/vite/bin/vite.js', '--port', String(vitePort), '--strictPort', '--bypass-lock'], { VITE_BACKEND_URL: `http://localhost:${port}` }, 'Local')
  } catch (e) { backend.kill(); throw e }
  return { url: `http://localhost:${vitePort}`, stop: () => { vite.kill(); backend.kill() } }
}

let chromium
try {
  ({ chromium } = await import('playwright'))
} catch {
  console.error('Playwright is not installed: npm i --no-save playwright && npx playwright install chromium')
  process.exit(2)
}

const failures = []
let checks = 0
function fail(screen, width, msg) { failures.push(`${screen} @${width}px: ${msg}`) }

// Running CSS transitions (e.g. a button growing to its 44 px phone size
// after the resize) must end before measuring: under load the fixed wait
// above was sometimes too short (header buttons measured 39-41 px). Endless
// CSS animations are not waited for (only CSSTransition has
// transitionProperty); at most 2 s.
async function transitionsDone(page) {
  await page.evaluate(() => Promise.race([
    Promise.all(document.getAnimations().filter(a => 'transitionProperty' in a).map(a => a.finished.catch(() => {}))),
    new Promise(resolve => setTimeout(resolve, 2000)),
  ]))
}

// Measures the current screen at every width
async function measure(page, screen, { touch = true, extra } = {}) {
  if (ONLY && !ONLY.some(o => screen.startsWith(o))) return
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: HEIGHTS[w] })
    await page.waitForTimeout(250) // charts (ResponsiveContainer) re-measure
    await transitionsDone(page)
    checks++
    const r = await page.evaluate(({ phone, minTouch }) => {
      const vw = window.innerWidth
      const doc = document.documentElement
      const out = { scrollWidth: doc.scrollWidth, vw, offenders: [], small: [] }
      // an escape written into JSX text shows up literally ("range \u2013 fix")
      out.escapes = (document.body.innerText.match(/\\u[0-9a-fA-F]{4}/g) || []).slice(0, 3)
      if (doc.scrollWidth > vw) {
        // the outermost elements that stick out on the right
        for (const el of document.querySelectorAll('body *')) {
          const b = el.getBoundingClientRect()
          if (b.width === 0 || b.right <= vw + 1) continue
          let p = el.parentElement, clipped = false
          while (p && p !== document.body) {
            const cs = getComputedStyle(p)
            if (cs.overflowX !== 'visible' || cs.position === 'fixed') { clipped = true; break }
            if (p.getBoundingClientRect().right > vw + 1) { clipped = true; break } // parent already counted
            p = p.parentElement
          }
          if (!clipped) out.offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)} right=${Math.round(b.right)}`)
          if (out.offenders.length >= 5) break
        }
      }
      // Content cut off: an element that sticks out of an ancestor with
      // overflow hidden/clip (or out of the viewport), outside of scroll
      // containers. Decoration (pointer-events: none) doesn't count.
      out.clipped = []
      for (const el of document.querySelectorAll('body *')) {
        if (out.clipped.length >= 6) break
        const cs = getComputedStyle(el)
        if (cs.pointerEvents === 'none' || cs.visibility === 'hidden' || cs.display === 'contents') continue
        if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue
        const b = el.getBoundingClientRect()
        if (b.width < 1 || b.height < 1) continue
        let reason = null, inScroll = false
        const fixed = cs.position === 'fixed'
        for (let p = fixed ? null : el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
          const ps = getComputedStyle(p)
          const pb = p.getBoundingClientRect()
          const ox = ps.overflowX, oy = ps.overflowY
          if (ox === 'auto' || ox === 'scroll') { inScroll = true; break } // scrolls horizontally: fine
          if (p.dataset.slot === 'carousel-content') { inScroll = true; break } // swipe carousel: the other slides wait off-screen
          if ((ox === 'hidden' || ox === 'clip') && (b.right > pb.right + 1 || b.left < pb.left - 1)) { reason = 'x'; break }
          if ((oy === 'hidden' || oy === 'clip') && (b.bottom > pb.bottom + 1 || b.top < pb.top - 1)) { reason = 'y'; break }
          if (oy === 'auto' || oy === 'scroll') { if (b.right > pb.right + 1) reason = 'x'; break }
          if (ps.position === 'fixed') break
        }
        if (!reason && !inScroll && (b.right > vw + 1 || b.left < -1)) reason = 'viewport'
        if (!reason) continue
        // report only the outermost clipped element
        const parentFlagged = out.clipped.some(c => c.el.contains(el))
        if (!parentFlagged) out.clipped.push({ el, txt: `${reason}: ${el.tagName.toLowerCase()} "${(el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40)}" .${String(el.className.baseVal ?? el.className).slice(0, 60)}` })
      }
      out.clipped = out.clipped.map(c => c.txt)
      if (vw === phone) {
        for (const el of document.querySelectorAll('button, input, select, [role="tab"]')) {
          const b = el.getBoundingClientRect()
          const cs = getComputedStyle(el)
          if (b.width === 0 || cs.visibility === 'hidden' || el.closest('[aria-hidden="true"]')) continue
          if (el.type === 'hidden') continue
          if (b.height < minTouch - 0.5 || b.width < minTouch - 0.5) {
            out.small.push(`${el.tagName.toLowerCase()} "${(el.innerText || el.placeholder || el.getAttribute('aria-label') || '').trim().slice(0, 30)}" ${Math.round(b.width)}×${Math.round(b.height)}`)
          }
        }
      }
      return out
    }, { phone: PHONE, minTouch: MIN_TOUCH })
    if (r.scrollWidth > r.vw) fail(screen, w, `horizontal overflow ${r.scrollWidth} > ${r.vw}\n      ${r.offenders.join('\n      ')}`)
    if (r.escapes.length) fail(screen, w, `literal escape sequence in the text: ${r.escapes.join(', ')}`)
    if (r.clipped.length) fail(screen, w, `content cut off:\n      ${r.clipped.join('\n      ')}`)
    if (touch && r.small.length) fail(screen, w, `touch targets < ${MIN_TOUCH}px:\n      ${r.small.join('\n      ')}`)
    if (CONTRAST_WIDTHS.includes(w)) {
      const low = await page.evaluate(contrastCheck)
      if (low.length) fail(screen, w, `contrast below AA:\n      ${low.join('\n      ')}`)
    }
    if (extra) {
      const msg = await extra(page, w)
      if (msg) fail(screen, w, msg)
    }
    if (w === 1366) {
      // zero is shown without a sign: no "+0 €", "−0 €", "-0", "+0.0 €"
      const zeros = await page.evaluate(() => (document.body.innerText.match(/(?<![\w.,])[+−-]0(?:[.,]0+)?(?![.,]?\d)/g) || []))
      if (zeros.length) fail(screen, w, `signed zero shown: ${[...new Set(zeros)].join(', ')}`)
      // chart axes: "nice" ticks (0 / 500 / 1,000 / 1,500): no "1.05k", at most two significant digits (or x25 / x75)
      const ticks = await page.$$eval('text.recharts-cartesian-axis-tick-value', els => els.map(e => e.textContent.trim()))
      const bad = ticks.filter(t => {
        if (/\dk\b/i.test(t)) return true
        const n = Math.abs(Number(t.replace(/[^\d.]/g, '')))
        if (!/\d/.test(t) || /[a-z]{2}/i.test(t) || !n) return false // team names, zero
        const digits = String(n / 10 ** Math.floor(Math.log10(n))).replace('.', '').replace(/0+$/, '')
        return digits.length > 2 && !/^\d[27]5$/.test(digits) // 12,500 / 17,500: steps of 2,500
      })
      if (bad.length) fail(screen, w, `axis ticks not nice: ${[...new Set(bad)].join(', ')}`)
    }
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${screen}-${w}.png`), fullPage: true })
  }
  console.log(`checked  ${screen}`)
}

// Runs in the browser. Every visible element with its own text: text colour
// (incl. opacity of the ancestors) against the background colours of its
// ancestors, composited from <html> down. A gradient counts with its worst
// colour stop. Colours are resolved through a canvas, so oklch() works.
function contrastCheck() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1
  const cx = cv.getContext('2d', { willReadFrequently: true })
  const cache = new Map()
  function rgba(css) {
    if (cache.has(css)) return cache.get(css)
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = css; cx.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = cx.getImageData(0, 0, 1, 1).data
    // getImageData premultiplies nothing for opaque; for alpha < 1 undo the blend over transparent
    const v = a === 0 ? [0, 0, 0, 0] : [r, g, b, a / 255]
    cache.set(css, v); return v
  }
  const over = (top, under) => {
    const a = top[3]
    return [top[0] * a + under[0] * (1 - a), top[1] * a + under[1] * (1 - a), top[2] * a + under[2] * (1 - a), 1]
  }
  const lum = c => {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
  }
  const ratio = (a, b) => { const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x); return (l1 + 0.05) / (l2 + 0.05) }
  const colorsIn = str => str.match(/(rgba?|oklch|oklab|lab|lch|hsla?|color)\([^()]*\)/g) || []
  // candidate backgrounds behind an element (several when gradients are involved)
  function backgrounds(el) {
    const chain = []
    for (let p = el; p; p = p.parentElement) chain.unshift(p)
    let bgs = [[255, 255, 255, 1]]
    for (const p of chain) {
      const cs = getComputedStyle(p)
      const grad = colorsIn(cs.backgroundImage)
      if (grad.length) bgs = grad.flatMap(g => bgs.map(b => over(rgba(g), b)))
      const c = rgba(cs.backgroundColor)
      if (c[3] > 0) bgs = bgs.map(b => over(c, b))
      if (bgs.length > 8) bgs = bgs.slice(0, 8)
    }
    return bgs
  }
  const out = []
  const seen = new Set()
  for (const el of document.querySelectorAll('body *')) {
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())
    if (!own) continue
    const tag = el.tagName.toLowerCase()
    if (tag === 'script' || tag === 'style' || tag === 'option') continue
    const b = el.getBoundingClientRect()
    if (b.width < 1 || b.height < 1) continue
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden') continue
    if (el.closest('[aria-hidden="true"], :disabled, [aria-disabled="true"]')) continue
    let opacity = 1
    for (let p = el; p; p = p.parentElement) opacity *= parseFloat(getComputedStyle(p).opacity)
    if (opacity < 0.05) continue
    if (cs.backgroundClip === 'text' || cs.webkitBackgroundClip === 'text') continue // gradient text (decorative headline)
    const inSvg = el.closest('svg') != null
    const fg0 = rgba(inSvg && cs.fill && cs.fill !== 'none' ? cs.fill : cs.color)
    const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight) >= 700
    const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5
    let worst = Infinity, worstBg = null
    for (const bg of backgrounds(el)) {
      const fg = over([fg0[0], fg0[1], fg0[2], fg0[3] * opacity], bg)
      const r = ratio(fg, bg)
      if (r < worst) { worst = r; worstBg = bg }
    }
    if (worst + 0.005 >= need) continue
    const txt = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)
    const cls = String(el.className.baseVal ?? el.className).match(/(text|fill)-[a-z]+-\d+(\/\d+)?|text-white\/\d+/g)?.join(' ') || cs.color
    const key = `${txt}|${cls}`
    if (seen.has(key)) continue
    seen.add(key)
    const hex = '#' + worstBg.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('')
    out.push(`${worst.toFixed(2)} < ${need}: ${tag} "${txt}" ${cls} on ${hex}`)
    if (out.length >= 80) break
  }
  return out
}

// Start page, desktop (>= 1024 px): the "Start Game" card spans from the top
// of the title to the bottom of the stats table (±4 px); on short desktop
// screens (1366×768, 1440×900) the page fits without vertical scrolling and
// no content reaches into the bottom wave.
const ALIGN_SIZES = [[1024, 768], [1366, 768], [1920, 1080], [2560, 1440]]
const FIT_SIZES = [[1366, 768], [1440, 900]]
async function startAlignCheck(page) {
  if (ONLY && !ONLY.some(o => 'start'.startsWith(o))) return
  const rect = sel => page.locator(sel).first().evaluate(e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom } })
  for (const [w, h] of ALIGN_SIZES) {
    await page.setViewportSize({ width: w, height: h })
    await page.waitForTimeout(150)
    checks++
    const [box, title, stats] = await Promise.all(['[data-start-box]', '[data-start-title]', '[data-start-stats]'].map(rect))
    if (Math.abs(box.top - title.top) > 4) fail('start-align', w, `card top ${Math.round(box.top)} vs title top ${Math.round(title.top)}`)
    if (Math.abs(box.bottom - stats.bottom) > 4) fail('start-align', w, `card bottom ${Math.round(box.bottom)} vs stats bottom ${Math.round(stats.bottom)}`)
  }
  for (const [w, h] of FIT_SIZES) {
    await page.setViewportSize({ width: w, height: h })
    await page.waitForTimeout(150)
    checks++
    const r = await page.evaluate(() => {
      const waveTop = document.querySelector('[data-start-wave]').getBoundingClientRect().top
      const content = [...document.querySelectorAll('[data-start-box], [data-start-stats], [data-start-title]')]
      return {
        scroll: document.documentElement.scrollHeight, vh: window.innerHeight, waveTop,
        lowest: Math.max(...content.map(e => e.getBoundingClientRect().bottom)),
      }
    })
    if (r.scroll > r.vh) fail('start-fit', w, `${w}×${h}: page is ${r.scroll} px tall (scrolls)`)
    if (r.lowest > r.waveTop) fail('start-fit', w, `${w}×${h}: content down to ${Math.round(r.lowest)} px, the wave starts at ${Math.round(r.waveTop)} px`)
  }
}

// Start page: fish + hook. Animations paused; the mouth is at (144, 52) of
// the fish's 160×100 viewBox. The hook tip must be 5–15 % of the fish width in
// front of the mouth and level with it (±10 % of the fish height), the hook
// must not touch the fish or the title, and the fishing line must reach from
// the page's top edge (+2 px) down to the hook's eye.
const HOOK_WIDTHS = [390, 768, 1024, 1366, 1920, 2560]
const HOOK_HEIGHTS = { 390: 844, 768: 1024, 1024: 768, 1366: 768, 1920: 1080, 2560: 1440 }
async function fishHookCheck(page) {
  if (ONLY && !ONLY.some(o => 'start'.startsWith(o))) return
  const pause = await page.addStyleTag({ content: '*, *::before, *::after { animation-play-state: paused !important; }' })
  for (const w of HOOK_WIDTHS) {
    await page.setViewportSize({ width: w, height: HOOK_HEIGHTS[w] })
    await page.waitForTimeout(150)
    checks++
    const r = await page.evaluate(() => {
      const fish = document.querySelector('.float-fish')
      const tipEl = document.querySelector('[data-hook-tip]')
      const line = document.querySelector('[data-fishing-line]')
      if (!fish || !tipEl || !line) return { missing: true }
      const f = fish.getBoundingClientRect()
      const tip = new DOMPoint(tipEl.x2.baseVal.value, tipEl.y2.baseVal.value).matrixTransform(tipEl.getScreenCTM())
      const hook = tipEl.closest('svg').getBoundingClientRect()
      const eye = tipEl.closest('svg').querySelector('circle').getBoundingClientRect()
      const title = document.querySelector('h1').getBoundingClientRect()
      const l = line.getBoundingClientRect()
      const page = fish.closest('.min-h-dvh').getBoundingClientRect() // the page section (overflow hidden)
      return {
        mouth: { x: f.left + f.width * 144 / 160, y: f.top + f.height * 52 / 100 }, fw: f.width, fh: f.height,
        tip: { x: tip.x, y: tip.y }, hook: { left: hook.left, right: hook.right, top: hook.top, bottom: hook.bottom },
        title: { left: title.left, right: title.right, top: title.top, bottom: title.bottom },
        lineTop: Math.max(l.top, page.top), lineBottom: l.bottom, eyeTop: eye.top, pageTop: page.top,
      }
    })
    if (r.missing) { fail('start-hook', w, 'fish, hook tip or fishing line not found'); continue }
    const dx = (r.tip.x - r.mouth.x) / r.fw, dy = (r.tip.y - r.mouth.y) / r.fh
    const where = `tip ${(dx * 100).toFixed(1)} % W right, ${(dy * 100).toFixed(1)} % H below the mouth`
    if (dx < 0.05 || dx > 0.15 || Math.abs(dy) > 0.10) fail('start-hook', w, `hook tip outside the bite box: ${where}`)
    if (r.hook.left < r.mouth.x) fail('start-hook', w, `hook overlaps the fish (${where})`)
    const t = r.title, h = r.hook
    if (h.left < t.right && h.right > t.left && h.top < t.bottom && h.bottom > t.top) fail('start-hook', w, 'hook overlaps the title')
    if (r.lineTop > r.pageTop + 2) fail('start-hook', w, `fishing line starts ${Math.round(r.lineTop - r.pageTop)} px below the page top`)
    if (r.lineBottom < r.eyeTop - 0.5) fail('start-hook', w, 'fishing line does not reach the hook eye')
  }
  await pause.evaluate(el => el.remove())
  console.log('checked  start-hook')
}

async function equalTeamCards(page) {
  // visible cards only (phones show just the own team's card)
  const hs = await page.$$eval('[data-team-card]', els => els.map(e => Math.round(e.getBoundingClientRect().height)).filter(h => h > 0))
  if (hs.length === 0) return 'no team cards found'
  return new Set(hs).size > 1 ? `team cards differ in height: ${hs.join(', ')}` : null
}

const clickText = (page, text) => page.getByRole('button', { name: text, exact: false }).first().click()

async function allocateAndConfirm(page, zone = 'Harbor') {
  // every ship to one zone, then confirm
  const plus = page.getByRole('button', { name: `More ships to ${zone}` })
  while (await plus.isEnabled()) await plus.click()
  await page.getByRole('button', { name: /^Confirm Round/ }).click()
}

// Fishing agreement (two human teams in one room): the host proposes, the
// guest sees the proposal. Fresh contexts, so both close "How to play" first.
async function openGame(mode) {
  const hctx = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  const host = await hctx.newPage()
  host.on('pageerror', e => fail('agreement', 0, `JS error (host): ${e.message}`))
  await host.goto(server.url)
  await host.getByText('Server online').waitFor()
  await clickText(host, 'Create Game')
  await host.getByRole('button', { name: 'Create Room' }).click()
  await host.getByText('Game Settings').first().waitFor()
  if (mode === 'hidden') await host.getByRole('radio', { name: 'Original (hidden stock)' }).click()
  await host.getByRole('radio', { name: '6', exact: true }).click()
  await host.waitForTimeout(200)
  const code = (await host.locator('.font-mono').first().innerText()).trim()
  const gctx = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  const guest = await gctx.newPage()
  guest.on('pageerror', e => fail('agreement', 0, `JS error (guest): ${e.message}`))
  await guest.goto(server.url)
  await guest.getByText('Server online').waitFor()
  await clickText(guest, 'Join Game')
  await guest.getByLabel('Room Code').fill(code)
  await guest.getByRole('button', { name: 'Join Room' }).click()
  await guest.getByText('Waiting for host to start…').waitFor()
  await host.getByRole('button', { name: 'Start Game' }).click()
  for (const p of [host, guest]) {
    const howTo = p.getByRole('dialog', { name: 'How to play' })
    await howTo.waitFor()
    await p.keyboard.press('Escape')
    await howTo.waitFor({ state: 'hidden' })
    await p.getByRole('button', { name: /^Allocate all|^Confirm Round/ }).waitFor()
  }
  return { host, guest, close: async () => { await hctx.close(); await gctx.close() } }
}

// Sonner stacks older toasts behind the front one at reduced opacity, which
// the contrast check would count; wait until the agreement notices are gone
async function toastsGone(page) {
  for (let i = 0; i < 60 && await page.locator('[data-sonner-toast]').count(); i++) await page.waitForTimeout(250)
}

// Harbor, coastal, deep sea as the allocation form shows them ("1,0,2")
async function expectAllocation(page, name, expected) {
  const vals = []
  for (const zone of ['Harbor', 'Coastal', 'Deep Sea']) vals.push((await page.getByRole('group', { name: `${zone} ships` }).locator('span[aria-live]').innerText()).trim())
  if (vals.join() !== expected) fail(name, 1366, `pre-filled allocation ${vals.join()} (expected ${expected})`)
  else checks++
}

async function agreementFlow(mode) {
  const sfx = mode === 'hidden' ? '-hidden' : ''
  const { host, guest, close } = await openGame(mode)
  try {
    if (mode === 'full') await measure(host, 'agreement-none')
    await host.getByRole('button', { name: 'Propose agreement' }).click()
    await guest.locator('[data-agreement-state="proposed"]').waitFor()
    const text = await guest.locator('[data-agreement-panel]').innerText()
    if (!/proposes:\s+max 2 ships per team in the deep sea/.test(text)) fail(`agreement-proposed${sfx}`, 1366, `proposal text missing: "${text}"`)
    await measure(guest, `agreement-proposed${sfx}`)
    // the guest accepts: active from round 2, both see the rule and the parties
    await guest.getByRole('button', { name: 'Accept', exact: true }).click()
    for (const p of [host, guest]) await p.locator('[data-agreement-banner]').waitFor()
    const banner = await host.locator('[data-agreement-banner]').innerText()
    if (!/applies from round 2/.test(banner) || !/Parties:/.test(banner)) fail(`agreement-active${sfx}`, 1366, `banner: "${banner}"`)
    const toast = host.getByText(/Agreement accepted by/)
    try { await toast.first().waitFor({ timeout: 3000 }); checks++ } catch { fail(`agreement-active${sfx}`, 1366, 'no toast for the accepted agreement on the host') }
    await measure(host, `agreement-active${sfx}`)
    // round 1: not bound yet, no warning; the untouched pre-filled allocation
    // of both parties is fitted to the limit as soon as the agreement is active
    if (await host.locator('[data-agreement-warning]').count()) fail(`agreement-active${sfx}`, 1366, 'warning before the agreement applies')
    for (const p of [host, guest]) await expectAllocation(p, `agreement-active${sfx}`, '1,0,2')
    for (const p of [host, guest]) await p.getByRole('button', { name: /^Confirm Round 1/ }).click()
    for (const p of [host, guest]) await clickText(p, 'Continue to Round 2')
    // round 2: the pre-filled allocation keeps the limit (no warning) ...
    await host.getByRole('button', { name: /^Confirm Round 2/ }).waitFor()
    for (const p of [host, guest]) await expectAllocation(p, `agreement-prefill${sfx}`, '1,0,2')
    if (await host.locator('[data-agreement-warning]').count()) fail(`agreement-prefill${sfx}`, 1366, 'warning although the pre-filled allocation keeps the limit')
    // ... the host raises the deep sea to 3 (limit 2) → warning, can still confirm
    await host.getByRole('button', { name: 'Fewer ships to Harbor' }).click()
    await host.getByRole('button', { name: 'More ships to Deep Sea' }).click()
    const warn = (await host.locator('[data-agreement-warning]').allInnerTexts()).join()
    if (!/You agreed to max 2 ships in the deep sea/.test(warn)) fail(`agreement-warning${sfx}`, 1366, `no warning before Confirm: "${warn}"`)
    await toastsGone(host)
    await measure(host, `agreement-warning${sfx}`)
    await host.getByRole('button', { name: /^Confirm Round 2/ }).click()
    // the guest keeps it with the pre-filled allocation: 2 in the deep sea, 1 in the harbor
    await guest.getByRole('button', { name: /^Confirm Round 2/ }).click()
    await host.getByRole('button', { name: /Continue to Round 3/ }).waitFor()
    const summary = await host.locator('[data-agreement-summary]').innerText()
    const states = await host.locator('[data-agreement-kept]').evaluateAll(els => els.map(e => e.dataset.agreementKept))
    if (states.join() !== 'broken,kept') fail(`agreement-summary${sfx}`, 1366, `kept/broken per party: ${states.join()} (expected broken,kept)`)
    const numbers = /\d+ ships? in the deep sea/.test(summary)
    if (mode === 'hidden' ? numbers : !/3 ships in the deep sea/.test(summary) || !/2 ships in the deep sea/.test(summary)) fail(`agreement-summary${sfx}`, 1366, `deep-sea numbers ${mode === 'hidden' ? 'shown in the hidden mode' : 'missing'}: "${summary}"`)
    await measure(host, `agreement-summary${sfx}`)
    for (const p of [host, guest]) await clickText(p, 'Continue to Round 3')
    // the guest withdraws: the agreement ends, everyone sees who withdrew and when
    await guest.getByRole('button', { name: 'Withdraw from the agreement' }).click()
    await host.locator('[data-agreement-state="none"] [data-agreement-withdrawals]').waitFor()
    const ended = await host.locator('[data-agreement-panel]').innerText()
    if (!/withdrew in round \d/.test(ended) || !/ended in round/.test(ended)) fail(`agreement-ended${sfx}`, 1366, `ended panel: "${ended}"`)
    await toastsGone(host)
    await measure(host, `agreement-ended${sfx}`)
    // Reports: the own team's "Agreement Kept" column (also in the CSV)
    await host.getByRole('tab', { name: 'Reports', exact: true }).click()
    const header = host.getByRole('columnheader', { name: /Agreement Kept/ })
    try { await header.first().waitFor({ timeout: 5000 }); checks++ } catch { fail(`agreement-reports${sfx}`, 1366, 'no "Agreement Kept" column in Fishery Data') }
    await measure(host, `agreement-reports${sfx}`)
    await host.getByRole('tab', { name: 'Dashboard', exact: true }).click()
    // end screen: key moment (first break) and the Cooperation reflection card
    await clickText(host, 'DEV: fast-forward')
    await host.getByRole('button', { name: 'Play Again' }).waitFor({ timeout: 20000 })
    const moment = (await host.locator('[data-key-moment="agreement"]').allInnerTexts()).join()
    if (!/Agreement broken by\s+Player 1 in round 2/.test(moment)) fail(`agreement-end${sfx}`, 1366, `key moment: "${moment}"`)
    const coop = (await host.locator('[data-reflection="3"]').allInnerTexts()).join()
    if (!/Agreement broken/.test(coop) || !/broke it first in round 2/.test(coop)) fail(`agreement-end${sfx}`, 1366, `cooperation card: "${coop}"`)
    await measure(host, `agreement-end${sfx}`)
  } finally { await close() }
}

const server = await startApp()
let browser
try {
  browser = await chromium.launch()
  if (SHOTS) mkdirSync(SHOTS, { recursive: true })
  for (const mode of MODES) {
    const sfx = mode === 'hidden' ? '-hidden' : ''
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } })
    const page = await ctx.newPage()
    page.on('pageerror', e => fail('page', 0, `JS error: ${e.message}`))
    await page.goto(server.url)
    await page.getByText('Server online').waitFor()

    if (mode === 'full') {
      await measure(page, 'start')
      await fishHookCheck(page)
      await startAlignCheck(page)
      await clickText(page, 'Join Game')
      await measure(page, 'join')
      await clickText(page, '← Back')
      await clickText(page, 'Instructor Settings')
      await page.getByText('Save & Return').waitFor()
      await measure(page, 'admin')
      // an invalid value: inline message with the allowed range, Save blocked
      const fishPrice = page.locator('#set-fishPrice')
      await fishPrice.fill('500')
      const msg = (await page.locator('[data-input-error]').allInnerTexts()).join()
      if (!/Allowed: 1\u2013200\u00a0€\/fish\./.test(msg)) fail('admin', 1366, `no inline message for an invalid value: "${msg}"`)
      if (await fishPrice.getAttribute('aria-invalid') !== 'true') fail('admin', 1366, 'invalid input not marked aria-invalid')
      if (await page.getByRole('button', { name: 'Save & Return' }).isEnabled()) fail('admin', 1366, 'Save not blocked while a value is invalid')
      await measure(page, 'admin-invalid')
      await fishPrice.fill('20')
      if (await page.locator('[data-input-error]').count()) fail('admin', 1366, 'message stays after fixing the value')
      await clickText(page, 'Save & Return')
    }
    await clickText(page, 'Create Game')
    if (mode === 'full') await measure(page, 'create')
    await page.getByRole('button', { name: 'Create Room' }).click()
    await page.getByText('Game Settings').first().waitFor()
    // the lobby settings are toggle groups (role "radio", same labels)
    if (mode === 'hidden') await page.getByRole('radio', { name: 'Original (hidden stock)' }).click()
    await page.getByRole('radio', { name: '6', exact: true }).click()
    await page.waitForTimeout(200)

    // a second player in the waiting room (guest view)
    const code = (await page.locator('.font-mono').first().innerText()).trim()
    const gctx = await browser.newContext({ viewport: { width: 1366, height: 768 } })
    const guest = await gctx.newPage()
    await guest.goto(server.url)
    await guest.getByText('Server online').waitFor()
    await clickText(guest, 'Join Game')
    await guest.getByLabel('Room Code').fill(code) // 4-box code input (input-otp)
    await guest.getByRole('button', { name: 'Join Room' }).click()
    await guest.getByText('Waiting for host to start…').waitFor()
    if (mode === 'full') {
      // join link of the lobby QR code: opens the join form with the code filled in
      const lctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
      const linkPage = await lctx.newPage()
      await linkPage.goto(`${server.url}/?code=${code.toLowerCase()}`)
      const filled = await linkPage.getByLabel('Room Code').inputValue()
      if (filled !== code) fail('join-link', 390, `room code not pre-filled: "${filled}" (expected ${code})`)
      if (new URL(linkPage.url()).search !== '') fail('join-link', 390, `?code= left in the address bar: ${linkPage.url()}`)
      if (!(await page.locator('figure svg').first().isVisible())) fail('lobby-host', 1366, 'join QR code not shown')
      await lctx.close()
    }
    await page.waitForTimeout(200)
    await measure(page, `lobby-host${sfx}`)
    if (mode === 'full') {
      await measure(guest, 'lobby-guest')
      await clickText(page, 'Instructor Settings')
      await page.getByText('Save & Return').waitFor()
      await measure(page, 'lobby-admin')
      await page.getByText('Save & Return').click()
    }
    await clickText(guest, '← Leave Room')
    await gctx.close()

    await page.getByRole('button', { name: 'Start Game' }).click()
    // first game start in this browser: the "How to play" dialog opens by itself
    const howTo = page.getByRole('dialog', { name: 'How to play' })
    await howTo.waitFor()
    if (mode === 'full') {
      await measure(page, 'how-to-play')
      for (let i = 0; i < 4; i++) { await howTo.getByRole('button', { name: 'Next' }).click(); await page.waitForTimeout(400) }
      await measure(page, 'how-to-play-last')
      await howTo.getByRole('button', { name: 'Start playing' }).click()
      await howTo.waitFor({ state: 'hidden' })
      if (await page.evaluate(() => window.localStorage.getItem('fishbanks.howToPlaySeen')) !== '1') fail('how-to-play', 0, 'not remembered as seen')
      // reopened with the "?" button in the header
      await page.getByRole('button', { name: 'How to play' }).click()
      await howTo.waitFor()
      if (!(await howTo.getByText('Step 1 of 5').isVisible())) fail('how-to-play', 0, 'reopened dialog does not start at step 1')
    }
    await page.keyboard.press('Escape')
    await howTo.waitFor({ state: 'hidden' })
    await page.getByRole('button', { name: /^Allocate all|^Confirm Round/ }).waitFor()
    await measure(page, `game-dashboard-r1${sfx}`, { extra: equalTeamCards })
    await allocateAndConfirm(page)
    await page.getByRole('button', { name: /Continue to Round 2/ }).waitFor()
    await measure(page, `round-summary${sfx}`)
    const others = page.getByRole('button', { name: /^Other teams/ }) // Collapsible trigger
    if (await others.count()) {
      await others.click()
      await measure(page, `round-summary-others${sfx}`)
    }
    await clickText(page, 'Continue to Round 2')
    // a few more rounds so the tables and charts have data (coastal: the own
    // catch per ship is the stock signal of the hidden mode)
    for (let r = 2; r <= 3; r++) {
      await page.getByRole('button', { name: /^Allocate all|^Confirm Round/ }).waitFor()
      if (r === 2) {
        // delays: an order shows on the own card at once ...
        await page.getByText('Order New Ships').locator('..').getByRole('button', { name: '1', exact: true }).click()
        const onOrder = (await page.locator('[data-ships-on-order]').allInnerTexts()).join()
        if (!/\+1\s+ship arriving next round/.test(onOrder)) fail(`game-dashboard${sfx}`, 1366, `order not shown on the own card: "${onOrder}"`)
      }
      if (r === 3) {
        // ... and as "in service" in the round after
        const delivered = (await page.locator('[data-ships-delivered]').allInnerTexts()).join()
        if (!/\+1\s+ship in service \(ordered Rnd 2\)/.test(delivered)) fail(`game-dashboard${sfx}`, 1366, `delivered ship not shown: "${delivered}"`)
      }
      await allocateAndConfirm(page, 'Coastal')
      await page.getByRole('button', { name: new RegExp(`Continue to Round ${r + 1}`) }).click()
    }
    await page.getByRole('button', { name: /^Allocate all|^Confirm Round/ }).waitFor()
    // fish stock panel: change since last round + sparkline (full), own catch per ship trend (hidden)
    const trendSel = mode === 'hidden' ? '[data-catch-trend]' : '[data-stock-delta]'
    const trend = (await page.locator(trendSel).allInnerTexts()).join()
    if (!(mode === 'hidden' ? /Your catch per ship: \d+\.\d/ : /since last round/).test(trend)) fail(`game-dashboard${sfx}`, 1366, `stock trend text missing (${trendSel}): "${trend}"`)
    if (!(await page.locator('[data-sparkline]').first().isVisible())) fail(`game-dashboard${sfx}`, 1366, 'no sparkline in the fish stock panel')
    await measure(page, `game-dashboard${sfx}`, { extra: equalTeamCards })
    const tips = await page.getByRole('button', { name: 'About: Net Worth' }).count()
    if (tips !== 1) fail(`game-dashboard${sfx}`, 1920, `${tips} Net Worth info tooltips (expected 1)`)
    // phones: other teams in a collapsible list, Leave / End game in the "⋯" menu
    await page.setViewportSize({ width: PHONE, height: HEIGHTS[PHONE] })
    if (await page.locator('[data-team-card]:visible').count() !== 1) fail(`game-dashboard${sfx}`, PHONE, 'phone shows more than the own team card')
    await page.getByRole('button', { name: /^Other teams/ }).click()
    await measure(page, `game-dashboard-others${sfx}`)
    await page.setViewportSize({ width: PHONE, height: HEIGHTS[PHONE] })
    for (const item of ['Leave game', 'End game']) {
      await page.getByRole('button', { name: 'Game menu' }).click()
      await page.getByRole('menuitem', { name: item }).click()
      const dlg = page.getByRole('alertdialog')
      await dlg.waitFor()
      await dlg.getByRole('button', { name: 'Cancel' }).click()
      await dlg.waitFor({ state: 'hidden' })
    }
    if (await page.evaluate(() => getComputedStyle(document.body).pointerEvents) === 'none') fail(`game-dashboard${sfx}`, PHONE, 'page locked (pointer-events: none) after the menu dialog')
    await page.getByRole('button', { name: /^Other teams/ }).click() // still clickable; closes the list again
    await page.getByRole('tab', { name: 'Reports', exact: true }).click()
    await measure(page, `reports${sfx}`)
    const allTeams = page.getByRole('radio', { name: 'All teams' }) // team chooser (not in the hidden-stock mode)
    if (await allTeams.count()) {
      await allTeams.click()
      await page.getByText('Net Profit per Year').waitFor()
      await measure(page, `reports-all${sfx}`)
    }
    await page.getByRole('tab', { name: 'Market', exact: true }).click()
    await measure(page, `market${sfx}`)
    await page.getByRole('tab', { name: 'Dashboard', exact: true }).click()
    await clickText(page, 'DEV: fast-forward')
    await page.getByRole('button', { name: 'Play Again' }).waitFor({ timeout: 20000 })
    await measure(page, `end${sfx}`)
    // Learning Reflection: the paper's four learning objectives, one sentence each
    const reflectCards = await page.locator('[data-reflection]').count()
    if (reflectCards !== 4) fail(`end${sfx}`, 1920, `${reflectCards} learning reflection cards (expected 4)`)
    // reload of the end screen: the results come back (server keeps ended rooms 30 min)
    await page.reload()
    try {
      await page.getByRole('button', { name: 'Play Again' }).waitFor({ timeout: 8000 })
      checks++
    } catch { fail(`end${sfx}`, 0, 'reload of the end screen did not show the results again') }
    await ctx.close()
  }
  for (const mode of MODES) await agreementFlow(mode)
} finally {
  await browser?.close()
  server.stop()
}

console.log(`\n${checks} screen/width combinations checked`)
if (failures.length) {
  console.log(`\n${failures.length} problem(s):\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log('no overflow, touch targets OK, team cards equal height, text contrast AA, fish + hook aligned')
