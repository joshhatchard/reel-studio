// Visual check: screenshots at 1440 and 390, plus console errors and horizontal overflow.
// Usage: node scripts/screenshots.mjs [baseUrl] [outDir]
// Set PROXY_STUDIO=http://host:8765 to route the Reel Studio iframe to a live instance.
import { mkdirSync } from "node:fs"
import { chromium } from "playwright"

const base = process.argv[2] ?? "http://127.0.0.1:8766"
const out = process.argv[3] ?? "screenshots"
const proxy = process.env.PROXY_STUDIO ?? process.argv[4]
mkdirSync(out, { recursive: true })

const shots = [
  { name: "home", path: "/" },
  { name: "ideas", path: "/ideas" },
  { name: "reels-script", path: "/reels/script" },
  { name: "collapsed", path: "/", collapsed: true, desktopOnly: true },
  { name: "collapsed-reels", path: "/reels/render", collapsed: true, desktopOnly: true },
  { name: "drawer", path: "/ideas", drawer: true, mobileOnly: true },
  { name: "command", path: "/", command: true },
  { name: "home-light", path: "/", light: true },
  { name: "library", path: "/library" },
  { name: "jobs", path: "/jobs" },
  { name: "settings", path: "/settings" },
]
const viewports = [
  { tag: "1440", width: 1440, height: 900, mobile: false },
  { tag: "390", width: 390, height: 844, mobile: true },
]

const browser = await chromium.launch()
const problems = []
for (const vp of viewports) {
  for (const s of shots) {
    if ((s.desktopOnly && vp.mobile) || (s.mobileOnly && !vp.mobile)) continue
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 2,
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
    })
    if (s.collapsed) await ctx.addCookies([{ name: "sidebar_state", value: "false", url: base }])
    if (s.light) await ctx.addInitScript(() => localStorage.setItem("reel-engine-theme", "light"))
    const page = await ctx.newPage()
    if (proxy) {
      await page.route(/:8765\//, async (route) => {
        const u = new URL(route.request().url())
        const res = await route.fetch({ url: proxy + u.pathname + u.search })
        await route.fulfill({ response: res })
      })
    }
    const errors = []
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()))
    page.on("pageerror", (e) => errors.push(String(e)))
    await page.goto(base + s.path, { waitUntil: "networkidle" })
    if (s.drawer) {
      await page.getByRole("button", { name: "Toggle Sidebar" }).click()
      await page.waitForTimeout(400)
    }
    if (s.command) {
      await page.keyboard.press("ControlOrMeta+k")
      await page.waitForTimeout(300)
    }
    await page.waitForTimeout(500)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    if (overflow > 0) problems.push(`${s.name}@${vp.tag}: horizontal overflow ${overflow}px`)
    for (const e of errors) problems.push(`${s.name}@${vp.tag}: console: ${e}`)
    await page.screenshot({ path: `${out}/${s.name}-${vp.tag}.png` })
    await ctx.close()
  }
}
await browser.close()
console.log(problems.length ? problems.join("\n") : "No console errors, no horizontal overflow.")
