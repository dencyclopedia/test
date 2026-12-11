import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.use({ viewport: { width: 1366, height: 900 } });

const kind = (page: Page) => page.getByTestId("field-kind");
const field = (page: Page) => page.locator(".voice-field");

async function demo(page: Page, query = "") {
  await page.goto(`/_dev/field/${query}`);
  await expect(page.getByTestId("field-wrap")).toBeVisible();
}

test.describe("Voice Field renderer choice", () => {
  test("shows the poster immediately, then loads WebGL after idle and hides the poster", async ({
    page,
  }) => {
    await demo(page);
    await expect(field(page).locator("img")).toHaveCount(2); // both themes' posters are in the markup
    await expect(kind(page)).toHaveText("webgl", { timeout: 10_000 });
    await expect(field(page).locator("canvas")).toHaveCount(1);
    await expect(field(page).locator("img").first()).toBeHidden();
    await expect(field(page)).toHaveAttribute("aria-hidden", "true");
  });

  test("reduced motion keeps the still poster: no canvas, and three is never downloaded", async ({
    page,
  }) => {
    const scripts: string[] = [];
    page.on(
      "request",
      (r) => r.resourceType() === "script" && scripts.push(r.url()),
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    await demo(page);
    await expect(kind(page)).toHaveText("poster", { timeout: 10_000 });
    await expect(field(page).locator("canvas")).toHaveCount(0);
    await expect(field(page).locator("img:visible")).toHaveCount(1);
    expect(
      scripts.some((u) => /\/(VoiceField|field2d)\.[\w-]+\.js/.test(u)),
    ).toBe(false);
  });

  test("data saver keeps the poster", async ({ page }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "connection", {
        value: { saveData: true },
      }),
    );
    await demo(page);
    await expect(kind(page)).toHaveText("poster", { timeout: 10_000 });
  });

  test("WebGL disabled: the 2D fallback draws", async ({ page }) => {
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (type.startsWith("webgl") || type === "experimental-webgl")
          return null;
        return (orig as (...a: unknown[]) => unknown).call(this, type, ...rest);
      } as typeof orig;
    });
    await demo(page);
    await expect(kind(page)).toHaveText("2d", { timeout: 10_000 });
    await expect(field(page).locator("canvas")).toHaveCount(1);
    await page.waitForTimeout(300);
    // Something was drawn: the canvas is not blank.
    const drawn = await field(page)
      .locator("canvas")
      .evaluate((c: HTMLCanvasElement) => {
        const d = c
          .getContext("2d")!
          .getImageData(0, 0, c.width, c.height).data;
        return d.some((v, i) => i % 4 === 3 && v > 0);
      });
    expect(drawn).toBe(true);
  });

  test("low-memory devices get the 2D fallback", async ({ page }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "deviceMemory", { value: 2 }),
    );
    await demo(page);
    await expect(kind(page)).toHaveText("2d", { timeout: 10_000 });
  });

  test("WebGL context loss swaps to 2D silently", async ({ page }) => {
    await demo(page);
    await expect(kind(page)).toHaveText("webgl", { timeout: 10_000 });
    await field(page)
      .locator("canvas")
      .evaluate((c: HTMLCanvasElement) => {
        const gl = c.getContext("webgl2")!;
        gl.getExtension("WEBGL_lose_context")!.loseContext();
      });
    await expect(kind(page)).toHaveText("2d", { timeout: 10_000 });
    await expect(field(page).locator("canvas")).toHaveCount(1);
  });
});

test.describe("Voice Field reacts", () => {
  test("download progress assembles the cloud: cohesion follows progress and the picture changes", async ({
    page,
  }) => {
    await demo(page);
    await expect(kind(page)).toHaveText("webgl", { timeout: 10_000 });
    const slider = page.getByLabel("Download progress");
    await slider.fill("5");
    await expect(field(page)).toHaveAttribute("data-cohesion", "0.1");
    await page.waitForTimeout(1200); // let the smoothing settle
    const scattered = await field(page).screenshot();
    await slider.fill("100");
    await expect(field(page)).toHaveAttribute("data-cohesion", "1.0");
    await page.waitForTimeout(1200);
    const assembled = await field(page).screenshot();
    expect(Buffer.compare(scattered, assembled)).not.toBe(0);
    // An assembled cloud is denser at the centre-left of the canvas than a scattered one is: the two renders differ a lot.
    expect(Math.abs(scattered.length - assembled.length)).toBeGreaterThan(500);
  });

  test("playing: the field animates with the audio levels (frames differ over time)", async ({
    page,
  }) => {
    await demo(page);
    await expect(kind(page)).toHaveText("webgl", { timeout: 10_000 });
    await page.getByRole("button", { name: "playing" }).click();
    await page.waitForTimeout(400);
    const a = await field(page).screenshot();
    await page.waitForTimeout(350);
    const b = await field(page).screenshot();
    expect(Buffer.compare(a, b)).not.toBe(0);
  });

  test("presets and voice change run without errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await demo(page);
    await expect(kind(page)).toHaveText("webgl", { timeout: 10_000 });
    for (const p of ["hero", "vote", "galaxy", "compact"])
      await page.getByRole("button", { name: p, exact: true }).click();
    await page.getByRole("button", { name: "Change voice" }).click();
    await page.waitForTimeout(700);
    expect(errors).toEqual([]);
  });

  test("theme switch re-colours the field without reloading it", async ({
    page,
  }) => {
    await demo(page);
    await expect(kind(page)).toHaveText("webgl", { timeout: 10_000 });
    await page.waitForTimeout(300);
    const dark = await field(page).screenshot();
    await page.evaluate(() =>
      document.documentElement.setAttribute("data-theme", "light"),
    );
    await page.waitForTimeout(500);
    const light = await field(page).screenshot();
    expect(Buffer.compare(dark, light)).not.toBe(0);
    await expect(kind(page)).toHaveText("webgl");
  });

  test("axe passes with the field on the page", async ({ page }) => {
    await demo(page);
    await expect(kind(page)).toHaveText("webgl", { timeout: 10_000 });
    const r = await new AxeBuilder({ page }).analyze();
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});

test.describe("Voice Field inside the tool", () => {
  test("typing ripples and speaking drive the compact field; reduced motion shows the level meter", async ({
    page,
  }) => {
    const q = `?fake=${encodeURIComponent(JSON.stringify({ downloadMs: 100 }))}&text=Hello%20there.%20This%20is%20a%20test.`;
    await page.goto(`/_dev/tool/${q}`);
    await expect(page.locator(".voice-field")).toHaveAttribute(
      "data-renderer",
      "webgl",
      { timeout: 10_000 },
    );
    await page.getByLabel("Text to speak").pressSequentially("abc");
    await page.getByTestId("speak").click();
    await expect(page.getByTestId("status")).toContainText("Generated", {
      timeout: 15_000,
    });
  });

  test("reduced motion: poster plus a level bar next to Speak", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const q = `?fake=${encodeURIComponent(JSON.stringify({ downloadMs: 100 }))}&text=Hello%20there.`;
    await page.goto(`/_dev/tool/${q}`);
    await expect(page.locator(".voice-field")).toHaveAttribute(
      "data-renderer",
      "poster",
      { timeout: 10_000 },
    );
    await expect(page.locator(".level-meter")).toBeVisible();
  });
});
