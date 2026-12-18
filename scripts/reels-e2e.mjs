// Browser pass for Reels (file browser, workspace, Script stage) against scripts/e2e_server.py
// (serve.py with a fake Claude runner) on a spare port and a temp db.
// Usage: node scripts/reels-e2e.mjs [outDir]   (needs `npm run build` and `npx playwright install chromium`)
import { spawn } from "node:child_process"
import { mkdirSync, mkdtempSync } from "node:fs"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { chromium } from "playwright"

const out = process.argv[2] ?? "screenshots/reels"
mkdirSync(out, { recursive: true })

const port = await new Promise((res) => {
  const s = createServer().listen(0, "127.0.0.1", () => {
    const p = s.address().port
    s.close(() => res(p))
  })
})
const dbDir = mkdtempSync(join(tmpdir(), "reel-engine-"))
const server = spawn("python3", ["scripts/e2e_server.py", String(port), join(dbDir, "engine.db")], {
  env: { ...process.env, FAKE_DELAY: "2.5" },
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

let failures = 0
const ok = (m) => console.log("ok  ", m)
const fail = (m) => {
  failures++
  console.log("FAIL", m)
}
const check = (cond, m) => (cond ? ok(m) : fail(m))
const api = async (path, method = "GET", body) =>
  (
    await fetch(base + "/api" + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  ).json()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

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
const shot = (page, name, opts = {}) => page.screenshot({ path: `${out}/${name}.png`, ...opts })
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const editorText = (page) => page.getByTestId("script-editor").inputValue()

const D = { width: 1440, height: 900, mobile: false }
const M = { width: 390, height: 844, mobile: true }

try {
  // ------------------------------------------------------------- empty file browser
  let page = await newPage(D)
  await page.goto(base + "/reels", { waitUntil: "networkidle" })
  await page.getByText("No reels yet").waitFor()
  await shot(page, "01-browser-empty-1440")
  ok("empty file browser")

  // old stage urls redirect to the browser
  await page.goto(base + "/reels/script", { waitUntil: "networkidle" })
  check(new URL(page.url()).pathname === "/reels", "/reels/script redirects to /reels")

  // ------------------------------------------------------------- send an idea to script
  const idea = await api("/ideas", "POST", {
    title: "When your flatmate asks what your startup does",
    note: "He keeps calling it a group chat, then pitches it better than you.",
  })
  await page.goto(base + "/ideas", { waitUntil: "networkidle" })
  const card = page.locator(`[data-idea-id="${idea.id}"]`)
  await card.hover()
  await card.getByTestId("send-to-script").click()
  await page.waitForURL(/\/reels\/\d+\/script$/)
  const reelId = Number(new URL(page.url()).pathname.split("/")[2])
  ok(`send to script opened /reels/${reelId}/script`)
  await page.getByText("Writing the script from the brief").waitFor({ timeout: 3000 })
  ok("generating state shows")
  check(await page.getByRole("button", { name: /Generate|Regenerate/ }).isDisabled(), "Generate is disabled while generating")
  await shot(page, "02-generating-1440")
  check(await page.getByText("Sent to Reels").isVisible(), 'toast "Sent to Reels" shows')
  await page.getByText("Writing the script from the brief").waitFor({ state: "hidden", timeout: 10000 })
  const generated = await editorText(page)
  check(generated.startsWith("Your flatmate asks"), "generated script lands in the editor")
  const ideaAfter = await api(`/ideas/${idea.id}`)
  check(ideaAfter.status === "scripted" && ideaAfter.reel_id === reelId, "idea is scripted and linked")

  // ------------------------------------------------------------- edit + autosave + reload
  const editor = page.getByTestId("script-editor")
  await editor.click()
  await editor.evaluate((el) => el.setSelectionRange(el.value.length, el.value.length))
  await page.keyboard.type("\nYou start a new group chat about it.")
  await sleep(400)
  check((await page.getByTestId("save-indicator").innerText()).includes("Saved"), "no save while typing")
  await page.getByTestId("save-indicator").getByText("Saving").waitFor({ timeout: 3000 }).catch(() => {})
  await page.getByTestId("save-indicator").getByText("Saved").waitFor({ timeout: 4000 })
  await sleep(300)
  let server_text = (await api(`/reels/${reelId}/script`)).text
  check(server_text.endsWith("You start a new group chat about it."), "autosave stored the edit")
  if (!server_text.endsWith("about it.")) console.log(JSON.stringify(server_text))
  await page.reload({ waitUntil: "networkidle" })
  await page.getByTestId("script-editor").waitFor()
  check((await editorText(page)).endsWith("You start a new group chat about it."), "edit persists after reload")
  await shot(page, "03-editor-1440")

  // ------------------------------------------------------------- Ask AI + undo
  const before = await editorText(page)
  await page.getByTestId("ask-ai").fill("make line 3 funnier")
  await page.getByTestId("ask-ai").press("ControlOrMeta+Enter")
  await page.getByTestId("revision-note").waitFor({ timeout: 10000 })
  await sleep(200)
  await shot(page, "04-ask-ai-highlight-1440")
  const revised = await editorText(page)
  check(revised.includes("and he means it") && revised.endsWith("Somehow this is your fault."), "Ask AI revised the script")
  check((await page.getByTestId("revision-note").innerText()).includes("2 lines changed"), "revision note counts 2 changed lines")
  await page.getByTestId("revision-note").getByRole("button", { name: "Undo" }).click()
  await page.getByTestId("revision-note").waitFor({ state: "hidden" })
  await sleep(300)
  check((await editorText(page)) === before, "Undo restores the previous text")

  // ------------------------------------------------------------- version history restore
  await page.getByRole("button", { name: "History" }).click()
  const list = page.getByTestId("version-list")
  await list.waitFor()
  const items = list.locator("li")
  check((await items.count()) >= 4, `history lists ${await items.count()} versions`)
  await items.filter({ hasText: "AI edit" }).first().locator("button").first().click()
  await sleep(150)
  await shot(page, "05-history-1440")
  await items.filter({ hasText: "AI edit" }).first().getByRole("button", { name: "Restore" }).click()
  await page.getByTestId("version-list").waitFor({ state: "hidden" })
  await sleep(300)
  check((await editorText(page)).includes("and he means it"), "restoring the AI edit version works")

  // ------------------------------------------------------------- inline title rename
  const title = page.getByRole("textbox", { name: "Reel title" })
  await title.fill("Flatmate pitch")
  await title.press("Enter")
  await sleep(500)
  check((await api(`/reels/${reelId}`)).title === "Flatmate pitch", "inline title autosaves")

  // Mark done
  await page.getByRole("button", { name: "Mark done" }).click()
  await sleep(400)
  check((await api(`/reels/${reelId}`)).stages.script === "done", "Mark done sets the script stage")

  // A coming soon stage inside the reel
  await page.getByRole("tab", { name: /Voice/ }).click()
  await page.waitForURL(`**/reels/${reelId}/voice`)
  await page.getByText("Voice stage").waitFor()
  await shot(page, "06-voice-stage-1440")
  ok("other stages show coming soon inside the reel")

  // Esc goes back to files
  await page.locator("body").click({ position: { x: 5, y: 600 } })
  await page.keyboard.press("Escape")
  await page.waitForURL(`${base}/reels`)
  ok("Esc goes back to the file browser")

  // ------------------------------------------------------------- more reels
  const scripts = [
    ["Group project partner pitches your idea", "Your group project partner presents your startup idea.\nAs his own.\nIn front of the investor you introduced him to.\nYou clap. You don't know why you clap.\nHe gets the meeting."],
    ["Rent is due and the MVP is not", "Rent is due Friday.\nThe MVP was due in March.\nYou have four users and one is your mum.\nShe asks for a refund."],
    ["Career fair as a founder", ""],
  ]
  for (const [t, s] of scripts) {
    const r = await api("/reels", "POST", { title: t, brief: t })
    if (s) await api(`/reels/${r.id}/script`, "PUT", { text: s })
  }
  const offline = await api("/reels", "POST", { title: "Mac asleep test", brief: "OFFLINE brief" })
  await api(`/reels/${offline.id}/script/generate`, "POST")

  // "n" makes a new reel and opens it
  await page.goto(base + "/reels", { waitUntil: "networkidle" })
  await page.keyboard.press("n")
  await page.waitForURL(/\/reels\/\d+\/script$/)
  ok('"n" creates a reel and opens it')
  await page.getByText("No versions yet").waitFor()
  await shot(page, "07-new-empty-reel-1440")
  await page.goBack()
  await page.waitForURL(`${base}/reels`)

  await sleep(3000) // let the offline generation fail
  await page.reload({ waitUntil: "networkidle" })
  await page.getByTestId("reel-card").first().waitFor()
  const cards = await page.getByTestId("reel-card").count()
  check(cards >= 6, `file browser shows ${cards} reels`)
  await shot(page, "08-browser-grid-1440")
  check((await overflow(page)) <= 0, "no horizontal overflow at 1440")

  // offline reel workspace
  await page.goto(base + `/reels/${offline.id}/script`, { waitUntil: "networkidle" })
  await page.getByRole("alert").getByText("Mac is offline").waitFor()
  check(await page.getByRole("button", { name: "Retry" }).isVisible(), "offline reel shows Retry")
  await shot(page, "09-offline-1440")
  await page.goto(base + "/reels", { waitUntil: "networkidle" })

  // three-dots menu: rename
  const target = page.locator(`[data-testid=reel-card]`).filter({ hasText: "Rent is due" })
  await target.hover()
  await target.getByRole("button", { name: /Actions for/ }).click()
  await shot(page, "10-card-menu-1440")
  await page.getByRole("menuitem", { name: "Rename" }).click()
  await page.getByRole("textbox", { name: "Reel title" }).fill("Rent day")
  await page.getByRole("button", { name: "Rename" }).click()
  await page.locator("[data-testid=reel-card]").filter({ hasText: "Rent day" }).waitFor()
  check((await api("/reels")).reels.some((r) => r.title === "Rent day"), "rename via menu saved")

  // right click: duplicate
  await page.locator("[data-testid=reel-card]").filter({ hasText: "Rent day" }).click({ button: "right" })
  await page.getByRole("menuitem", { name: "Duplicate" }).click()
  await page.locator("[data-testid=reel-card]").filter({ hasText: "Rent day copy" }).waitFor()
  ok("duplicate via right-click menu")

  // delete with confirm
  const copyCard = page.locator("[data-testid=reel-card]").filter({ hasText: "Rent day copy" })
  await copyCard.hover()
  await copyCard.getByRole("button", { name: /Actions for/ }).click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  await page.getByRole("alertdialog").waitFor()
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click()
  await copyCard.waitFor({ state: "detached" })
  check(!(await api("/reels")).reels.some((r) => r.title === "Rent day copy"), "delete with confirm")

  // search + sort + list view
  await page.getByRole("textbox", { name: "Search reels" }).fill("rent")
  check((await page.getByTestId("reel-card").count()) === 1, "search filters cards")
  await page.getByRole("textbox", { name: "Search reels" }).fill("")
  await page.getByRole("radio", { name: "List view" }).click()
  await page.getByTestId("reel-row").first().waitFor()
  await shot(page, "11-browser-list-1440")
  await page.getByRole("radio", { name: "Grid view" }).click()

  // light theme
  const light = await newPage(D, "light")
  await light.goto(base + "/reels", { waitUntil: "networkidle" })
  await light.getByTestId("reel-card").first().waitFor()
  await shot(light, "12-browser-light-1440")
  await light.goto(base + `/reels/${reelId}/script`, { waitUntil: "networkidle" })
  await light.getByTestId("script-editor").waitFor()
  await shot(light, "13-editor-light-1440")

  // ------------------------------------------------------------- 390
  const m = await newPage(M)
  await m.goto(base + "/reels", { waitUntil: "networkidle" })
  await m.getByTestId("reel-card").first().waitFor()
  await shot(m, "14-browser-390")
  await shot(m, "14b-browser-390-full", { fullPage: true })
  check((await overflow(m)) <= 0, "no horizontal overflow at 390 (browser)")
  const cols = await m.evaluate(() => {
    const els = [...document.querySelectorAll("[data-testid=reel-card]")].slice(0, 2)
    return els.length === 2 && els[0].getBoundingClientRect().top === els[1].getBoundingClientRect().top
  })
  check(cols, "two columns of cards at 390")
  // touch: the three-dots menu is visible without hover
  const dots = m.getByTestId("reel-card").first().getByRole("button", { name: /Actions for/ })
  check((await dots.evaluate((el) => getComputedStyle(el).opacity)) === "1", "card menu visible on touch")
  await m.goto(base + `/reels/${reelId}/script`, { waitUntil: "networkidle" })
  await m.getByTestId("script-editor").waitFor()
  await shot(m, "15-workspace-390")
  await shot(m, "16-editor-390-full", { fullPage: true })
  check((await overflow(m)) <= 0, "no horizontal overflow at 390 (workspace)")
  await m.getByTestId("script-editor").evaluate((el) => el.scrollIntoView({ block: "end" }))
  await shot(m, "17-editor-390-bottom")
} catch (e) {
  fail(`crashed: ${e.stack}`)
} finally {
  const real = errors.filter((e) => !/Failed to load resource.*(503|409)/.test(e))
  check(real.length === 0, `console errors: ${real.length ? real.join(" | ") : "none"}`)
  await browser.close()
  server.kill()
  console.log(failures ? `${failures} failed` : "all passed")
  process.exit(failures ? 1 : 0)
}
