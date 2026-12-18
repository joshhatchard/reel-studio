// Browser pass for the Ideas section against a real serve.py on a spare port with a temp db.
// Usage: node scripts/ideas-e2e.mjs [outDir]   (needs `npm run build` and `npx playwright install chromium`)
//
// The Mac host is set to an unresolvable name, so "Generate with AI" hits the real 503 path.
// The success path of Generate is checked with a routed (mocked) response for the UI only.
import { spawn } from "node:child_process"
import { mkdirSync, mkdtempSync } from "node:fs"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { chromium } from "playwright"

const out = process.argv[2] ?? "screenshots/ideas"
mkdirSync(out, { recursive: true })

const port = await new Promise((res) => {
  const s = createServer().listen(0, "127.0.0.1", () => {
    const p = s.address().port
    s.close(() => res(p))
  })
})
const dbDir = mkdtempSync(join(tmpdir(), "reel-engine-"))
const server = spawn("python3", ["serve.py"], {
  env: { ...process.env, PORT: String(port), ENGINE_DB: join(dbDir, "engine.db"), ENGINE_MAC_HOST: "nonexistent.invalid" },
  stdio: ["ignore", "pipe", "pipe"],
})
server.stderr.on("data", () => {})
const base = `http://127.0.0.1:${port}`
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(base + "/api/health")).ok) break
  } catch {}
  await new Promise((r) => setTimeout(r, 100))
}

const log = []
const fail = (m) => {
  log.push("FAIL " + m)
  console.log("FAIL", m)
}
const ok = (m) => {
  log.push("ok   " + m)
  console.log("ok  ", m)
}
const check = (cond, m) => (cond ? ok(m) : fail(m))
const api = async (path, init) => (await fetch(base + "/api" + path, init)).json()

const browser = await chromium.launch()
const errors = []

async function newPage(vp, theme = "dark") {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 2,
    isMobile: vp.mobile,
    hasTouch: vp.mobile,
  })
  await ctx.addInitScript((t) => localStorage.setItem("reel-engine-theme", t), theme)
  const page = await ctx.newPage()
  page.on("console", (m) => m.type() === "error" && errors.push(`${vp.width}: ${m.text()}`))
  page.on("pageerror", (e) => errors.push(`${vp.width}: ${e}`))
  return page
}
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` })
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

try {
  // ---------------------------------------------------------------- desktop 1440
  const D = { width: 1440, height: 900, mobile: false }
  let page = await newPage(D)
  await page.goto(base + "/ideas", { waitUntil: "networkidle" })
  await page.getByText("No ideas yet").waitFor()
  await shot(page, "01-empty-1440")
  ok("empty state shows")

  // quick capture: "n" focuses, Enter adds, focus stays
  await page.keyboard.press("n")
  const capture = page.getByRole("textbox", { name: /Quick capture/ })
  check(await capture.evaluate((el) => el === document.activeElement), '"n" focuses quick capture')
  const titles = [
    "When your group project partner pitches your startup back to you",
    "Explaining equity to your flatmate who owes rent",
    "Investor call from the library silent zone",
    "Your cofounder discovers the free trial ended",
  ]
  for (const t of titles) {
    await page.keyboard.type(t)
    await page.keyboard.press("Enter")
  }
  await page.waitForTimeout(400)
  check((await page.getByTestId("idea-card").count()) === 4, "quick capture added 4 ideas in a row")
  check(await capture.evaluate((el) => el === document.activeElement && el.value === ""), "focus kept and input cleared")
  check((await api("/ideas")).ideas.length === 4, "4 ideas persisted on the server")

  // Cmd+Enter opens details
  await page.keyboard.type("Pitch deck made in Canva at 3am")
  await page.keyboard.press("ControlOrMeta+Enter")
  const sheet = page.getByRole("dialog")
  await sheet.waitFor()
  check(await sheet.getByLabel("Title").inputValue() === "Pitch deck made in Canva at 3am", "Cmd+Enter adds and opens the editor")

  // edit title, note, tags, status, pin with autosave
  await sheet.getByLabel("Note").fill("Slides with 14 fonts. The investor asks about the font.")
  await sheet.getByLabel("Title").fill("Pitch deck made in Canva at 3am, 14 fonts")
  await sheet.getByText("Saved").waitFor({ timeout: 3000 })
  const tagInput = sheet.getByLabel("Tags")
  for (const t of ["startup", "design", "late night"]) {
    await tagInput.fill(t)
    await tagInput.press("Enter")
  }
  await sheet.getByLabel("Status").click()
  await page.getByRole("option", { name: "Shortlisted" }).click()
  await sheet.getByRole("switch").click()
  await page.waitForTimeout(800)
  await sheet.getByRole("button", { name: "Send to script" }).hover({ force: true }).catch(() => {})
  await sheet.locator("span[tabindex='0']").hover()
  await page.getByRole("tooltip").filter({ hasText: "Script is not built yet" }).first().waitFor({ timeout: 2000 }).then(
    () => ok("Send to script is disabled with tooltip"),
    () => fail("Send to script tooltip")
  )
  await shot(page, "02-editor-1440")
  await page.mouse.move(600, 10)
  await page.waitForTimeout(300)
  await page.keyboard.press("Escape")
  await sheet.waitFor({ state: "hidden", timeout: 3000 }).then(
    () => ok("Esc closes the editor"),
    async () => {
      await shot(page, "debug-esc")
      fail("Esc closes the editor: " + (await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 200))))
      await page.keyboard.press("Escape")
    }
  )
  let edited = (await api("/ideas")).ideas.find((i) => i.title.startsWith("Pitch deck"))
  check(
    edited?.title === "Pitch deck made in Canva at 3am, 14 fonts" &&
      edited.note.startsWith("Slides with 14 fonts") &&
      JSON.stringify(edited.tags) === '["startup","design","late night"]' &&
      edited.status === "shortlisted" &&
      edited.pinned === true,
    "editor autosaved title, note, tags, status and pin"
  )

  // tag a second idea from the editor
  await page.getByTestId("idea-card").filter({ hasText: "flatmate" }).click()
  await page.getByRole("dialog").getByLabel("Tags").fill("money")
  await page.getByRole("dialog").getByLabel("Tags").press("Enter")
  await page.getByRole("dialog").getByText("Saved").waitFor()
  await page.keyboard.press("Escape")
  await page.getByRole("dialog").waitFor({ state: "hidden" })

  // filters: tag chip, status tab, search with "/"
  await page.getByRole("group", { name: "Filter by tag" }).getByRole("button", { name: "money" }).click()
  check((await page.getByTestId("idea-card").count()) === 1, "tag chip filters to 1 idea")
  await page.getByRole("button", { name: "Clear filters" }).first().click()
  await page.getByRole("tab", { name: /Shortlisted/ }).click()
  check((await page.getByTestId("idea-card").count()) === 1, "Shortlisted tab shows 1 idea")
  await page.getByRole("tab", { name: /All/ }).click()
  await page.locator("body").click({ position: { x: 5, y: 300 } })
  await page.keyboard.press("/")
  const search = page.getByRole("textbox", { name: "Search ideas" })
  check(await search.evaluate((el) => el === document.activeElement), '"/" focuses search')
  await page.keyboard.type("library")
  check((await page.getByTestId("idea-card").count()) === 1, "search filters to 1 idea")
  await shot(page, "03-list-filtered-1440")
  await page.keyboard.press("Escape")
  check((await page.getByTestId("idea-card").count()) === 5, "Esc clears search")
  check((await page.getByTestId("idea-card").first().textContent()).includes("Pitch deck"), "pinned idea sorts first")

  // generate: real offline path
  await page.getByRole("button", { name: "Generate with AI" }).first().click()
  const gen = page.getByRole("dialog")
  await gen.getByLabel(/Tell it what kind/).fill("group project chaos")
  await shot(page, "04-generate-dialog-1440")
  await gen.getByRole("button", { name: "Generate" }).click()
  await page.getByText("Mac is offline").first().waitFor({ timeout: 20000 })
  ok("generate with Mac offline shows toast")
  await shot(page, "05-mac-offline-1440")

  // generate: success path with a mocked response, then Undo deletes the batch
  await page.route("**/api/ideas/generate", async (route) => {
    const batch = "ai-test"
    const made = []
    for (const t of ["Group chat goes silent the night before the deadline", "The one member who only joins to present"]) {
      made.push(await api("/ideas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: t, tags: ["group project"] }) }))
    }
    await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ batch, ideas: made.map((i) => ({ ...i, source: "ai", batch })) }) })
  })
  await gen.getByRole("button", { name: "Generate" }).click()
  await page.getByText("Added 2 AI ideas").waitFor()
  check((await page.getByTestId("idea-card").filter({ hasText: "AI" }).count()) >= 2, "generated ideas show the AI badge")
  await shot(page, "06-generated-1440")
  await page.getByRole("button", { name: "Undo" }).click()
  await page.getByText("Removed that batch").waitFor()
  check((await api("/ideas")).ideas.length === 5, "Undo deleted the generated batch on the server")
  await page.unroute("**/api/ideas/generate")

  // board + drag and drop
  await page.getByRole("radio", { name: "Board view" }).click()
  await page.getByTestId("idea-board").waitFor()
  const card = page.getByTestId("column-new").getByTestId("idea-card").filter({ hasText: "library" })
  await card.dragTo(page.getByTestId("column-scripted"))
  await page.waitForTimeout(500)
  check((await page.getByTestId("column-scripted").getByTestId("idea-card").count()) === 1, "drag moved card to Scripted")
  const lib = (await api("/ideas")).ideas.find((i) => i.title.includes("library"))
  check(lib.status === "scripted", "drag status persisted")
  const c2 = page.getByTestId("column-new").getByTestId("idea-card").filter({ hasText: "free trial" })
  await c2.dragTo(page.getByTestId("column-dropped"))
  await page.waitForTimeout(400)
  await page.mouse.move(10, 10)
  await shot(page, "07-board-1440")

  // delete from editor with confirm
  await page.getByTestId("idea-card").filter({ hasText: "equity" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click()
  await page.getByText("Idea deleted").waitFor()
  check((await api("/ideas")).ideas.length === 4, "delete with confirm removed the idea")

  // reload: persistence and board view remembered
  await page.reload({ waitUntil: "networkidle" })
  await page.getByTestId("idea-board").waitFor()
  check((await page.getByTestId("idea-card").count()) === 4, "after reload 4 ideas are shown")
  check((await page.getByTestId("column-scripted").getByTestId("idea-card").count()) === 1, "after reload Scripted column kept its card")
  check(await page.getByTestId("idea-card").filter({ hasText: "14 fonts" }).isVisible(), "after reload edited title is shown")
  check((await overflow(page)) <= 0, "no horizontal overflow at 1440")

  // light theme
  const light = await newPage(D, "light")
  await light.goto(base + "/ideas", { waitUntil: "networkidle" })
  await light.getByTestId("idea-card").first().waitFor()
  await shot(light, "08-board-light-1440")
  await light.getByRole("radio", { name: "List view" }).click()
  await shot(light, "09-list-light-1440")
  await light.getByTestId("idea-card").first().click()
  await light.getByRole("dialog").waitFor()
  await light.waitForTimeout(300)
  await shot(light, "10-editor-light-1440")

  // home stat
  await page.goto(base + "/", { waitUntil: "networkidle" })
  const newCount = (await api("/ideas")).ideas.filter((i) => i.status === "new").length
  check((await page.getByTestId("inbox-count").textContent()).trim() === String(newCount), `Home shows ${newCount} ideas in inbox`)
  await shot(page, "11-home-1440")

  // ---------------------------------------------------------------- mobile 390
  const M = { width: 390, height: 844, mobile: true }
  const m = await newPage(M)
  await m.goto(base + "/ideas", { waitUntil: "networkidle" })
  await m.getByTestId("idea-card").first().waitFor()
  check(await m.getByTestId("idea-list").isVisible(), "390: board becomes list")
  check((await overflow(m)) <= 0, "390: no horizontal overflow")
  await shot(m, "12-list-390")
  await m.getByRole("textbox", { name: /Quick capture/ }).fill("Mobile capture test")
  await m.getByRole("textbox", { name: /Quick capture/ }).press("Enter")
  await m.getByText("Mobile capture test").waitFor()
  await m.getByTestId("idea-card").filter({ hasText: "Mobile capture test" }).click()
  const ms = m.getByRole("dialog")
  await ms.waitFor()
  await m.waitForTimeout(400)
  const box = await ms.boundingBox()
  check(box && box.y > 40 && Math.round(box.y + box.height) >= 843, "390: editor is a bottom sheet")
  await shot(m, "13-editor-390")
  await m.keyboard.press("Escape")
  await m.getByRole("button", { name: "Generate with AI" }).click()
  await m.waitForTimeout(300)
  await shot(m, "14-generate-390")
  await m.keyboard.press("Escape")

  const ml = await newPage(M, "light")
  await ml.goto(base + "/ideas", { waitUntil: "networkidle" })
  await ml.getByTestId("idea-card").first().waitFor()
  await shot(ml, "15-list-light-390")

  // loading skeleton and error state (routed)
  const sk = await newPage(D)
  await sk.route("**/api/ideas", (r) => setTimeout(() => r.continue(), 3000))
  await sk.goto(base + "/ideas")
  await sk.waitForTimeout(600)
  await shot(sk, "16-loading-1440")
  const er = await newPage(D)
  await er.route("**/api/ideas", (r) => r.fulfill({ status: 500, contentType: "application/json", body: '{"error":"internal server error"}' }))
  await er.goto(base + "/ideas", { waitUntil: "networkidle" })
  await er.getByText("Could not load ideas").waitFor()
  await shot(er, "17-error-1440")
  ok("error state shows with retry")
} catch (e) {
  fail("exception: " + (e?.message ?? e).split("\n")[0])
} finally {
  await browser.close()
  server.kill()
}
const unexpected = errors.filter((e) => !/503|500|Failed to load resource/.test(e))
for (const e of unexpected) fail("console: " + e)
const failed = log.filter((l) => l.startsWith("FAIL")).length
console.log(failed ? `\n${failed} failed` : "\nAll checks passed")
process.exit(failed ? 1 : 0)
