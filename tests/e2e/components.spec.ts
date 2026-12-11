import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/_dev/");
  await page.waitForLoadState("networkidle");
});

test.describe("Tabs", () => {
  test("arrow keys, Home and End move between tabs; all panels are in the DOM", async ({
    page,
  }) => {
    const tabs = page.getByRole("tab");
    await expect(page.locator('[role="tabpanel"]')).toHaveCount(3);
    await tabs.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel", { name: "Speed" })).toBeVisible();
    await page.keyboard.press("End");
    await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowRight");
    await expect(tabs.nth(0)).toBeFocused();
    await page.keyboard.press("Home");
    await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("The speed panel.")).toBeHidden();
  });
});

test.describe("Slider", () => {
  test("keyboard changes the value and the readout", async ({ page }) => {
    const slider = page.getByTestId("demo-slider");
    const input = slider.getByRole("slider", { name: "Speed" });
    await input.focus();
    await page.keyboard.press("ArrowRight");
    await expect(slider.locator("output")).toHaveText("1.1×");
    await page.keyboard.press("Home");
    await expect(slider.locator("output")).toHaveText("0.5×");
    await page.keyboard.press("End");
    await expect(slider.locator("output")).toHaveText("2.0×");
  });
});

test.describe("Knob", () => {
  test("arrows, PageUp/PageDown, Home and End", async ({ page }) => {
    const knob = page.getByRole("slider", { name: "Pitch" });
    await knob.focus();
    await expect(knob).toHaveAttribute("aria-valuenow", "0");
    await page.keyboard.press("ArrowUp");
    await expect(knob).toHaveAttribute("aria-valuetext", "+1 st");
    await page.keyboard.press("PageDown");
    await expect(knob).toHaveAttribute("aria-valuenow", "-9");
    await page.keyboard.press("Home");
    await expect(knob).toHaveAttribute("aria-valuenow", "-12");
    await page.keyboard.press("ArrowDown");
    await expect(knob).toHaveAttribute("aria-valuenow", "-12");
    await page.keyboard.press("End");
    await expect(knob).toHaveAttribute("aria-valuenow", "12");
  });

  test("dragging up raises the value", async ({ page }) => {
    const knob = page.getByRole("slider", { name: "Pitch" });
    await knob.scrollIntoViewIfNeeded();
    const box = (await knob.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 60, {
      steps: 5,
    });
    await page.mouse.up();
    expect(Number(await knob.getAttribute("aria-valuenow"))).toBeGreaterThan(5);
  });
});

test.describe("Popover", () => {
  test("opens with Enter, Esc closes and returns focus, outside click closes", async ({
    page,
  }) => {
    const trigger = page.getByRole("button", { name: "More settings" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    const panel = page.getByRole("dialog", { name: "More settings" });
    await expect(panel).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(panel.getByRole("button", { name: "Apply" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(panel).toBeVisible();
    await page.mouse.click(5, 400);
    await expect(panel).toBeHidden();
  });
});

test.describe("Sheet", () => {
  test("is modal, traps focus, closes with Esc and restores focus", async ({
    page,
  }) => {
    const trigger = page.getByRole("button", { name: "Open sheet" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const sheet = page.getByRole("dialog", { name: "Choose a voice" });
    await expect(sheet).toBeVisible();
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press("Tab");
      // Focus must never reach the page behind the modal (it may go to the browser UI).
      expect(
        await page.evaluate(() => {
          const a = document.activeElement;
          return !a || a === document.body || !!a.closest("dialog");
        }),
      ).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("the close button closes it", async ({ page }) => {
    await page.getByRole("button", { name: "Open sheet" }).click();
    await page.getByRole("button", { name: "Close" }).click();
    await expect(
      page.getByRole("dialog", { name: "Choose a voice" }),
    ).toBeHidden();
  });
});

test.describe("Tooltip, toast, copy", () => {
  test("tooltip shows on focus and hides on Escape", async ({ page }) => {
    const btn = page.getByRole("button", { name: "Hover or focus me" });
    await btn.focus();
    await expect(page.getByRole("tooltip")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("tooltip")).toBeHidden();
  });

  test("toast appears in the live region and can be dismissed", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Show toast" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Voice downloaded" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Dismiss" }).click();
    await expect(page.getByText("Voice downloaded")).toBeHidden();
  });

  test("copy button reports success", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByRole("button", { name: "Copy link" }).click();
    await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  });
});

test.describe("Header", () => {
  test("dropdown opens with a click, Esc closes and returns focus", async ({
    page,
  }) => {
    const models = page.getByRole("button", { name: "Models" });
    await models.click();
    await expect(models).toHaveAttribute("aria-expanded", "true");
    await expect(
      page.getByRole("link", { name: "Kokoro" }).first(),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(models).toHaveAttribute("aria-expanded", "false");
    await expect(models).toBeFocused();
  });

  test("mobile menu button toggles the navigation", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const menu = page.getByRole("button", { name: "Menu" });
    await expect(page.locator('#site-nav a[href="/voices/"]')).toBeHidden();
    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await expect(
      page
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "Voices" }),
    ).toBeVisible();
  });
});

test.describe("DataTable and AudioPlayer", () => {
  test("sorts numerically and filters rows", async ({ page }) => {
    const first = () =>
      page.locator(".datatable tbody tr").first().locator("th");
    await expect(first()).toHaveText("af_heart");
    await page.getByRole("button", { name: "First audio (ms)" }).click();
    await expect(first()).toHaveText("alba");
    await page.getByRole("button", { name: "First audio (ms)" }).click();
    await expect(first()).toHaveText("af_heart");
    await page.getByLabel("Filter voices").fill("super");
    await expect(page.locator(".datatable tbody tr:visible")).toHaveCount(1);
    await page.getByLabel("Filter voices").fill("zzz");
    await expect(page.getByText("No rows match.")).toBeVisible();
  });

  test("player toggles its label between Play and Pause", async ({ page }) => {
    const btn = page.getByRole("button", { name: /Play Sample tone/ });
    await btn.click();
    await expect(
      page.getByRole("button", { name: /Pause Sample tone/ }),
    ).toBeVisible();
  });
});

test.describe("Layout", () => {
  test("rail ad zone is present and sticky from 1280 px, absent below", async ({
    page,
  }) => {
    const rail = page.locator('[data-zone="rail"]');
    await expect(rail).toBeVisible();
    expect(await rail.evaluate((el) => getComputedStyle(el).position)).toBe(
      "sticky",
    );
    expect(
      (await rail.locator(".adslot__box").boundingBox())!.height,
    ).toBeGreaterThanOrEqual(600);
    await page.setViewportSize({ width: 1100, height: 900 });
    await expect(rail).toBeHidden();
  });

  test("with ads off there is no ad script, label or ad target", async ({
    page,
  }) => {
    await expect(page.locator("[data-ad-target], .adslot__label")).toHaveCount(
      0,
    );
    await expect(page.locator('[data-zone="anchor"]')).toHaveCount(0);
  });
});
