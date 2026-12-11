import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.use({ viewport: { width: 1366, height: 900 } });

async function open(
  page: Page,
  text: string,
  fake: Record<string, unknown> = {},
) {
  const q = new URLSearchParams();
  q.set("fake", JSON.stringify({ downloadMs: 50, chunkDelayMs: 10, ...fake }));
  q.set("text", text);
  q.set("renderer", "poster"); // the field is not under test here
  await page.goto(`/_dev/tool/?${q}`);
  await expect(page.getByTestId("tool")).toBeVisible();
}

/** Record every distinct highlighted word (in order) inside the page, so no frame is missed. */
async function startRecording(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __words: string[]; __sentences: string[] };
    w.__words = [];
    w.__sentences = [];
    const root = document.querySelector(
      '[data-testid="overlay"]',
    )!.parentElement!;
    const read = () => {
      const word = root.querySelector('[data-testid="hl-word"]')?.textContent;
      const sent = root.querySelector(
        '[data-testid="hl-sentence"]',
      )?.textContent;
      if (word && w.__words[w.__words.length - 1] !== word)
        w.__words.push(word);
      if (sent && w.__sentences[w.__sentences.length - 1] !== sent)
        w.__sentences.push(sent);
    };
    new MutationObserver(read).observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    read();
  });
}
const recorded = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __words: string[]; __sentences: string[] };
    return { words: w.__words, sentences: w.__sentences };
  });

const text = "One two three four five six seven eight nine ten.";

test("the highlighted word advances in order and ends at the last word", async ({
  page,
}) => {
  await open(page, text);
  await startRecording(page);
  await page.getByTestId("speak").click();
  await expect(page.getByTestId("status")).toContainText("Generated", {
    timeout: 20_000,
  });
  const { words } = await recorded(page);
  expect(words.length).toBeGreaterThanOrEqual(8);
  const order = text.split(" ");
  let at = -1;
  for (const w of words) {
    const i = order.indexOf(w);
    expect(i).toBeGreaterThan(at); // never goes backwards
    at = i;
  }
  expect(words[words.length - 1]).toBe("ten.");
  expect(words[0]).toBe("One");
  // Once done, nothing stays highlighted.
  await expect(page.getByTestId("hl-word")).toHaveCount(0);
  await expect(page.getByTestId("hl-sentence")).toHaveCount(0);
});

test("engine-provided word timings drive the highlight too", async ({
  page,
}) => {
  await open(page, text, { words: true });
  await startRecording(page);
  await page.getByTestId("speak").click();
  await expect(page.getByTestId("status")).toContainText("Generated", {
    timeout: 20_000,
  });
  const { words } = await recorded(page);
  expect(words.slice(0, 3)).toEqual(["One", "two", "three"]);
  expect(words[words.length - 1]).toBe("ten.");
});

test("the sentence being spoken is highlighted and the highlight moves to the next sentence", async ({
  page,
}) => {
  const t =
    "The first sentence is quite long and takes a while to say. The second sentence follows it closely too.";
  await open(page, t, { chunkDelayMs: 30 });
  await startRecording(page);
  await page.getByTestId("speak").click();
  await expect(page.getByTestId("status")).toContainText("Generated", {
    timeout: 20_000,
  });
  const { sentences } = await recorded(page);
  expect(sentences).toHaveLength(2);
  expect(sentences[0]).toMatch(/^The first sentence/);
  expect(sentences[1]).toMatch(/^The second sentence/);
});

test("the overlay uses the textarea's exact text metrics so words line up", async ({
  page,
}) => {
  await open(page, text, { chunkDelayMs: 200 });
  await page.getByTestId("speak").click();
  await expect(page.getByTestId("hl-word")).toBeVisible({ timeout: 10_000 });
  const m = await page.evaluate(() => {
    const ta = document.querySelector("textarea")!;
    const ov = document.querySelector('[data-testid="overlay"]')!;
    const pick = (el: Element) => {
      const c = getComputedStyle(el);
      return [
        c.fontFamily,
        c.fontSize,
        c.lineHeight,
        c.paddingLeft,
        c.paddingTop,
        c.whiteSpace,
        c.overflowWrap,
        c.letterSpacing,
      ].join("|");
    };
    const a = ta.getBoundingClientRect();
    const b = ov.getBoundingClientRect();
    return {
      same: pick(ta) === pick(ov),
      box: [a.left, a.top, a.width, a.height].every(
        (v, i) => Math.abs(v - [b.left, b.top, b.width, b.height][i]!) < 1.5,
      ),
    };
  });
  expect(m).toEqual({ same: true, box: true });
});

test("a click on a sentence replays from there", async ({ page }) => {
  const t =
    "Sentence one is quite long enough to stand alone here. Sentence two is also long enough to stand alone here. Sentence three is the last one in this little text.";
  await open(page, t);
  await page.getByTestId("speak").click();
  await expect(page.getByTestId("status")).toContainText("Generated", {
    timeout: 20_000,
  });
  await startRecording(page);
  const at = t.indexOf("Sentence two") + 4;
  await page
    .locator("textarea")
    .evaluate((ta: HTMLTextAreaElement, n: number) => {
      ta.focus();
      ta.setSelectionRange(n, n);
      ta.click();
    }, at);
  await expect(page.getByTestId("status")).toContainText("Generated", {
    timeout: 20_000,
  });
  const { sentences, words } = await recorded(page);
  expect(sentences[0]).toMatch(/^Sentence two/);
  expect(sentences).toHaveLength(2);
  expect(sentences.some((s) => s.startsWith("Sentence one"))).toBe(false);
  expect(words[0]).toBe("Sentence");
});

test("editing the text while it plays hides the highlight instead of showing it in the wrong place", async ({
  page,
}) => {
  await open(page, text, { chunkDelayMs: 300 });
  await page.getByTestId("speak").click();
  await expect(page.getByTestId("hl-word")).toBeVisible({ timeout: 10_000 });
  await page.locator("textarea").pressSequentially("!");
  await expect(page.getByTestId("hl-word")).toHaveCount(0);
  await expect(page.getByTestId("hl-sentence")).toHaveCount(0);
});

test("a long text scrolls the textarea to keep the spoken word in view", async ({
  page,
}) => {
  // One short paragraph per line: each is its own chunk, and the lines run past the textarea's height.
  const long = Array.from(
    { length: 30 },
    (_, i) => `Line number ${i + 1} is here today.`,
  ).join("\n");
  await open(page, long, { chunkDelayMs: 5 });
  await page.getByTestId("speak").click();
  await expect(page.getByTestId("hl-word")).toBeVisible({ timeout: 10_000 });
  await expect
    .poll(
      () =>
        page
          .locator("textarea")
          .evaluate((t: HTMLTextAreaElement) => t.scrollTop),
      { timeout: 20_000 },
    )
    .toBeGreaterThan(50);
  await page.getByTestId("stop").click();
});

test("highlight state passes axe, and reduced motion keeps it without transitions", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, text, { chunkDelayMs: 300 });
  await page.getByTestId("speak").click();
  await expect(page.getByTestId("hl-word")).toBeVisible({ timeout: 10_000 });
  const r = await new AxeBuilder({ page })
    .include("[data-testid=tool]")
    .analyze();
  expect(
    r.violations.flatMap((v) =>
      v.nodes.map(
        (n) =>
          `${v.id}: ${n.html.slice(0, 120)} ${JSON.stringify(n.any[0]?.data)}`,
      ),
    ),
  ).toEqual([]);
  const t = await page
    .getByTestId("hl-word")
    .evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(parseFloat(t)).toBeLessThan(0.001);
  const deco = await page
    .getByTestId("hl-word")
    .evaluate((el) => getComputedStyle(el).textDecorationLine);
  expect(deco).toBe("underline"); // not colour alone
});
