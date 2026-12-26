import { ready } from "./ready.ts";
import { chromium, type BrowserContext } from "playwright";
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import assert from "node:assert/strict";
import type { View } from "./model.ts";
const offset = mkdtempSync("/tmp/load-") + "/offset",
  password = crypto.randomUUID(),
  base = "http://localhost:3378";
let shift = 0;
function jump(n: number) {
  writeFileSync(offset, String((shift += n)));
}
jump(0);
const server = spawn(process.execPath, ["harness.ts"], {
  env: {
    ...process.env,
    PORT: "3378",
    HOST_PASSWORD: password,
    DB: ":memory:",
    OFFSET: offset,
  },
  stdio: "inherit",
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const h = await browser.newContext();
async function api(
  ctx: BrowserContext,
  action: string,
  data: object = {},
): Promise<View> {
  const r = await ctx.request.post(base + "/api", {
    data: { host: ctx === h, action, ...data },
    headers: { "X-Quiz": "1" },
  });
  const x = await r.json();
  assert(!x.error, x.error);
  return x.view;
}
try {
  await ready(base);
  await api(h, "login", { password });
  for (const n of [12, 20]) {
    let w = await api(h, "create");
    const code = w.code;
    const players = await Promise.all(
      Array.from({ length: n }, () => browser.newContext()),
    );
    await Promise.all(
      players.map((p, i) =>
        api(p, "join", { code, name: "Invité " + i, avatar: i }),
      ),
    );
    const mobile =
      process.env.DEVICE === "1" ? await players[0].newPage() : undefined;
    const local: number[] = [],
      confirmed: number[] = [];
    if (mobile) {
      await mobile.setViewportSize({ width: 390, height: 844 });
      await mobile.goto(base + "/join/" + code);
      await mobile.getByText("Tu es dans la partie").waitFor();
    }
    const next = async () =>
      (w = await api(h, "next", {
        code,
        game: w.game,
        phase: w.phase,
        i: w.i,
        op: crypto.randomUUID(),
      }));
    const state = async () => (w = await api(h, "state"));
    for (let game = 0; game < 3; game++) {
      const timings: number[] = [],
        totals = players.map(() => 0);
      for (let i = 0; i < 12; i++) {
        await next();
        jump((i ? 6100 : 9200) + (w.phase === "BONUS" ? 5000 : 0));
        await state();
        assert.equal(w.phase, "OPEN");
        assert.equal(w.correct, undefined);
        if (mobile) {
          await mobile.evaluate(() =>
            document.dispatchEvent(new Event("visibilitychange")),
          );
          await mobile
            .getByText("Question " + (i + 1) + " sur 12", { exact: true })
            .waitFor();
          await mobile.locator("button.c0:enabled").waitFor();
        }
        await Promise.all(
          players.map(async (p, k) => {
            const start = performance.now(),
              choice = w.choices[k % w.choices.length].id;
            if (mobile && k === 0) {
              const measurement = await mobile.evaluate(
                () =>
                  new Promise<number[]>((resolve, reject) => {
                    const timeout = setTimeout(
                      () => reject(Error("Confirmation absente")),
                      10000,
                    );
                    let localTime = 0;
                    const observer = new MutationObserver(() => {
                      if (
                        !localTime &&
                        document.body.textContent?.includes("Envoi…")
                      )
                        localTime = performance.now() - start;
                      if (document.querySelector(".chosen")) {
                        clearTimeout(timeout);
                        observer.disconnect();
                        resolve([localTime, performance.now() - start]);
                      }
                    });
                    observer.observe(document.body, {
                      childList: true,
                      subtree: true,
                      attributes: true,
                      characterData: true,
                    });
                    const start = performance.now();
                    document.querySelector("button.c0")!.dispatchEvent(
                      new PointerEvent("pointerdown", {
                        bubbles: true,
                        isPrimary: true,
                        button: 0,
                      }),
                    );
                  }),
              );
              assert(measurement[0] > 0);
              local.push(measurement[0]);
              confirmed.push(measurement[1]);
              const check = await api(p, "state", { code });
              assert.equal(check.receipt, choice);
              timings.push(measurement[1]);
              return;
            }
            const x = await api(p, "vote", {
              code,
              game: w.game,
              i,
              op: crypto.randomUUID(),
              choice,
            });
            timings.push(performance.now() - start);
            assert.equal(x.receipt, choice);
            assert.equal(x.correct, undefined);
          }),
        );
        jump(400);
        await state();
        assert.equal(w.received, n);
        assert.equal(w.phase, "REVEAL");
        await Promise.all(
          players.map(async (p, k) => {
            const x = await api(p, "state", { code });
            totals[k] += x.gain!;
            assert.equal(x.total, totals[k]);
            assert.equal(x.correct, w.correct);
          }),
        );
        await next();
      }
      assert.equal(w.phase, "PODIUM");
      jump(7300);
      await state();
      assert.equal(w.phase, "FINISHED");
      await next();
      assert.equal(w.seats.length, n);
      console.log({
        n,
        game,
        answers: timings.length,
        p95: timings.sort((a, b) => a - b)[
          Math.ceil(timings.length * 0.95) - 1
        ],
      });
    }
    if (mobile)
      console.log({
        n,
        rendered: local.length,
        maxLocal: Math.max(...local),
        p95Confirmed: confirmed.sort((a, b) => a - b)[
          Math.ceil(confirmed.length * 0.95) - 1
        ],
      });
    await api(h, "close", { confirm: true, code });
    const history = async (
      ctx: BrowserContext,
      action = "history",
      game = "",
    ) =>
      (
        await ctx.request.post(base + "/api", {
          headers: { "X-Quiz": "1" },
          data: { host: true, action, game, confirm: true },
        })
      ).json();
    assert((await history(players[0])).error);
    const saved = (await history(h)).history;
    assert.equal(saved.length, 3);
    assert(
      saved.every(
        (x: any) =>
          x.scores.length === n &&
          x.prizes.length === 3 &&
          x.scores[0].rank === 1,
      ),
    );
    const page = await h.newPage();
    await page.goto(base + "/host");
    await page.getByText("🏆 Historique").click();
    await page.locator(".gameCard").last().waitFor({ timeout: 6000 });
    await page.getByText("Classement général").click();
    assert.equal(await page.locator(".resultLine").count(), n);
    await page.close();
    for (const x of saved) await history(h, "deleteResult", x.game);
    assert.equal((await history(h)).history.length, 0);
    await Promise.all(players.map((x) => x.close()));
  }
} finally {
  await browser.close();
  server.kill();
}
