import { mkdir } from "node:fs/promises"
import { resolve } from "node:path"
import { test, testUser, registerUser } from "./fixtures"

const ENABLED = process.env.E2E_SCREENSHOTS === "1"
const OUT_DIR = resolve(process.cwd(), "screenshots/p19")

test.skip(!ENABLED, "set E2E_SCREENSHOTS=1 to capture screenshots")

test("captures P19 dashboard screens (dark + light)", async ({ page }) => {
  test.setTimeout(300_000)
  await mkdir(OUT_DIR, { recursive: true })

  // Set locale to English without forcing theme
  await page.addInitScript(() => {
    window.localStorage.setItem("amanak.locale", "en")
  })

  await registerUser(page, testUser())

  for (const [label, themeVal] of [["A", "dark"], ["B", "light"]] as const) {
    await page.evaluate((t) => window.localStorage.setItem("amanak.theme", t), themeVal)
    await page.reload()
    await page.waitForLoadState("networkidle")
    await page.waitForTimeout(500)

    for (const route of ["/dashboard", "/scanner", "/ai"]) {
      await page.goto(route)
      await page.waitForLoadState("networkidle")
      await page.waitForTimeout(1000)
      const name = route.replace("/", "")
      await page.screenshot({ path: resolve(OUT_DIR, `${label}-${name}.png`), fullPage: true })
      console.log("✓", `${label}-${name}.png`)
    }
  }

  console.log("P19 screenshots captured")
})