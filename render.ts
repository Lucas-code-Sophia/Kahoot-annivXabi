import {ready} from "./ready.ts";
import { chromium, type Page } from "playwright";
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import assert from "node:assert/strict";
const offset = mkdtempSync("/tmp/render-") + "/offset",
  password = crypto.randomUUID(),
  base = "http://localhost:3379";
writeFileSync(offset, "0");
const server = spawn(process.execPath, ["harness.ts"], {
  env: {
    ...process.env,
    PORT: "3379",
    HOST_PASSWORD: password,
    DB: ":memory:",
    OFFSET: offset,
  },
  stdio: "inherit",
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: [
    "--disable-gpu",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
  ],
});
const host = await browser.newPage({
  reducedMotion: "reduce",
  viewport: { width: 1280, height: 720 },
});
async function api(p: Page, action: string, data: object = {}) {
  const x = await (
    await p.request.post(base + "/api", {
      data: { host: p === host, action, ...data },
      headers: { "X-Quiz": "1" },
    })
  ).json();
  assert(!x.error, x.error);
  return x.view;
}
async function watch(p: Page) {
  await p.evaluate(() => {
    const values: Record<string, number> = {};
    Object.assign(window, { measures: values });
    new MutationObserver(() => {
      if (document.querySelector(".choices") && !values.opened)
        values.opened = Date.now();
      if (document.body.textContent.includes("Envoi…") && !values.local)
        values.local = performance.now();
      if (document.querySelector(".chosen") && !values.ack)
        values.ack = performance.now();
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
  });
}
try {
  await ready(base);
  await api(host, "login", { password });
  for (const n of [12, 20]) {
    const { code } = await api(host, "create");
    await host.goto(base + "/host");
    const pages: Page[] = [];
    console.log("Préparation", n);
    for (let j = 0; j < n; j += 4) {
      pages.push(
        ...(await Promise.all(
          Array.from({ length: 4 }, async (_, k) => {
            const p = await browser.newPage({
              viewport: { width: 390, height: 844 },
              reducedMotion: "reduce",
            });
            await api(p, "join", {
              code,
              name: "Invité " + (j + k),
              avatar: j + k,
            });
            await p.goto(base + "/join/" + code);
            await p.getByText("Tu es dans la partie").waitFor();
            await watch(p);
            return p;
          }),
        )),
      );
    }
    await host
      .locator(".players>div")
      .nth(n - 1)
      .waitFor();
    await host.keyboard.press("m");
    await host.screenshot({ path: "preuves/salon-" + n + ".png" });
    await host.getByText(/Démarrer avec/).click();
    await host.locator(".choices").waitFor();
    await host.waitForTimeout(2000);
    const starts = await Promise.all(
      pages.map((p) =>
        p.evaluate(
          () =>
            (window as unknown as Window & { measures: Record<string, number> })
              .measures.opened,
        ),
      ),
    );
    await Promise.all(
      pages.map((p) =>
        p.evaluate(() => {
          (
            window as unknown as Window & { measures: Record<string, number> }
          ).measures.gesture = performance.now();
          document.querySelector("button.c0")!.dispatchEvent(
            new PointerEvent("pointerdown", {
              bubbles: true,
              isPrimary: true,
              button: 0,
            }),
          );
        }),
      ),
    );
    await host.locator(".bars").waitFor();
    const stats = await Promise.all(
      pages.map((p) =>
        p.evaluate(() => {
          const v = (
            window as unknown as Window & { measures: Record<string, number> }
          ).measures;
          return [v.local - v.gesture, v.ack - v.gesture];
        }),
      ),
    );
    const w = await api(host, "state");
    assert.equal(w.received, n);
    assert(starts.every(Number.isFinite));
    console.log({
      n,
      spread: Math.max(...starts) - Math.min(...starts),
      maxLocal: Math.max(...stats.map((x) => x[0])),
      ack: stats
        .map((x) => x[1])
        .filter(Number.isFinite)
        .sort((a, b) => a - b),
    });
    await host.reload();
    await host.locator(".bars").waitFor();
    await pages[0].context().setOffline(true);
    await host.getByText(/Voir les scores/).click();
    await host.waitForTimeout(5000);
    await pages[0].context().setOffline(false);
    await pages[0].getByText(/pts de la place|En tête/).waitFor();
    console.log("reprise OK");
    await Promise.all(pages.map((p) => p.context().close()));
    await api(host, "close", { confirm: true, code });
  }
} finally {
  await browser.close();
  server.kill();
}
