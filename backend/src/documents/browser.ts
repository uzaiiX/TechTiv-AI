import { chromium, type Browser } from "playwright";

let browserPromise: Promise<Browser> | null = null;
let renderChain: Promise<unknown> = Promise.resolve();

const LAUNCH_ARGS = ["--disable-dev-shm-usage", "--no-sandbox"] as const;

export async function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = chromium
      .launch({
        headless: true,
        args: [...LAUNCH_ARGS],
      })
      .catch((error) => {
        browserPromise = null;
        throw error;
      });
  }
  return browserPromise;
}

/**
 * One-shot Chromium probe for Render diagnostics.
 * Does not keep the browser open — use getBrowser() for real renders.
 */
export async function probeChromium(): Promise<{
  ok: boolean;
  executablePath: string | null;
  error?: string;
}> {
  let executablePath: string | null = null;
  try {
    executablePath = chromium.executablePath();
  } catch {
    executablePath = null;
  }

  let browser: Browser | null = null;
  try {
    browser = await chromium.launch({
      headless: true,
      args: [...LAUNCH_ARGS],
    });
    const page = await browser.newPage();
    await page.setContent("<html><body>ok</body></html>", {
      waitUntil: "domcontentloaded",
      timeout: 15_000,
    });
    await page.close();
    return { ok: true, executablePath };
  } catch (error) {
    return {
      ok: false,
      executablePath,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => undefined);
    }
  }
}

/** Run one PDF render at a time so Chromium memory stays bounded. */
export function withRenderLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = renderChain.then(fn, fn);
  renderChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function closeBrowser(): Promise<void> {
  if (!browserPromise) return;
  const browser = await browserPromise.catch(() => null);
  browserPromise = null;
  if (browser) await browser.close();
}
