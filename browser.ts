import { ready } from "./ready.ts";
import { chromium, type Page } from "playwright";
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const dir = mkdtempSync("/tmp/quiz-"),
  offset = dir + "/offset",
  password = crypto.randomUUID(),
  base = "http://localhost:3377";
let shift = 0;
function jump(n: number) {
  writeFileSync(offset, String((shift += n)));
}
jump(0);
const server = spawn(process.execPath, ["harness.ts"], {
  env: {
    ...process.env,
    PORT: "3377",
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
    "--no-sandbox",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
  ],
});
const sleep = (n: number) => new Promise((r) => setTimeout(r, n));
const size = (width: number, height: number) => ({ width, height });
async function page(path: string, width = 390, height = 844) {
  const p = await browser.newPage({ viewport: size(width, height) });
  p.on("pageerror", (e) => console.log("JS", e.message));
  p.setDefaultTimeout(12000);
  await p.goto(base + path);
  return p;
}
async function request(p: Page, action: string, data: object = {}) {
  return p.evaluate(
    async (body) =>
      (
        await fetch("/api", {
          method: "POST",
          headers: { "X-Quiz": "1", "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
      ).json(),
    { action, ...data },
  );
}
const shot = (p: Page, n: string) =>
  p.screenshot({ path: "preuves/" + n + ".png" });
const button = (p: Page, name: string) =>
  p.getByRole("button", { name }).first().click();
try {
  await ready(base);
  const h = await page("/host", 1280, 720);
  await h.locator("input").fill(password);
  await button(h, "Connexion");
  await button(h, "Ouvrir le salon");
  const code = await h.locator(".pin").innerText();
  console.log("salon", code);
  const g = await page("/play");
  await shot(g, "accueil");
  await g.locator("#pin").fill(code);
  await button(g, "Rejoindre");
  await g.getByPlaceholder("Ton pseudo").fill("Yuna");
  await button(g, "Entrer dans le salon");
  await g.getByText("Tu es dans la partie").waitFor();
  const a = await page("/join/" + code);
  await a.getByPlaceholder("Ton pseudo").fill("Sacha");
  await button(a, "Entrer dans le salon");
  await h.getByText("Sacha").waitFor();
  assert((await request(g, "next", { code })).error);
  await shot(h, "salon");
  await shot(g, "salon-mobile");
  for (const page of [a, g, h])
    await page.evaluate(() => {
      const record: Record<string, number> = {};
      Object.assign(window, { record });
      new MutationObserver(() => {
        if (document.querySelector(".choices") && !record.opened)
          record.opened = Date.now();
        if (document.body.textContent?.includes("Envoi…") && !record.local)
          record.local = performance.now();
        if (document.querySelector(".chosen") && !record.confirmed)
          record.confirmed = performance.now();
      }).observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
      });
      document.addEventListener(
        "pointerdown",
        () => {
          if (document.querySelector(".choices"))
            record.started = performance.now();
        },
        { capture: true },
      );
    });
  await button(h, "Démarrer");
  await h.locator(".badge").waitFor();
  const frames = dir + "/frames";
  mkdirSync(frames);
  let stop = false;
  const film = (async () => {
    let i = 0;
    while (!stop && i < 160) {
      await h.screenshot({ path: frames + "/" + i++ + ".jpg", quality: 72 });
      await sleep(45);
    }
  })();
  await g.locator(".choices").waitFor();
  await sleep(350);
  await shot(h, "jeu");
  await shot(g, "jeu-mobile");
  await g.locator(".choices button").first().click();
  await g
    .getByText(/Réponse enregistrée/)
    .last()
    .waitFor({ state: "attached" });
  const [x, y, z] = await Promise.all(
    [g, h, a].map((p) =>
      p.evaluate(
        () => (window as unknown as { record: Record<string, number> }).record,
      ),
    ),
  );
  console.log("Mesures TV + deux joueurs", {
    spread:
      Math.max(x.opened, y.opened, z.opened) -
      Math.min(x.opened, y.opened, z.opened),
    local: x.local - x.started,
    ack: x.confirmed - x.started,
  });
  await shot(g, "attente");
  await g.reload();
  await g.locator(".chosen").waitFor();
  await a.locator(".choices button").first().click();
  await h.locator(".bars").waitFor();
  await sleep(1450);
  stop = true;
  await film;
  console.log("film", frames);
  await shot(h, "solution");
  await shot(g, "solution-mobile");
  await button(h, "Voir les scores");
  await sleep(1760);
  await shot(h, "scores");
  await shot(g, "scores-mobile");
  const specials: string[] = [];
  for (let i = 1; i < 12; i++) {
    await button(h, "Question suivante");
    await h.locator(".special,.reading").waitFor();
    const special = await h.locator(".special").count();
    if (special) {
      const kind = await h.locator(".special").evaluate((e) => e.classList[1]);
      specials.push(kind);
      for (const page of [a, g, h]) {
        await page.locator(".special." + kind).waitFor();
        assert.equal(await page.locator(".choices,.question").count(), 0);
      }
      await sleep(1150);
      await shot(h, "bonus-" + kind);
      await shot(g, "bonus-mobile-" + kind);
    }
    await h.locator(".reading").waitFor({ state: "attached" });
    jump(6100);
    await Promise.all(
      [g, a, h].map((p) =>
        p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))),
      ),
    );
    await g.locator(".choices").waitFor();
    await h.locator(".choices").waitFor();
    const count = await g.locator(".choices button").count();
    assert.deepEqual(
      await h.locator(".choices button").allTextContents(),
      await g.locator(".choices button").allTextContents(),
    );
    if (i < 5) {
      await g.setViewportSize(
        [size(390, 844), size(320, 568), size(844, 390), size(390, 844)][i - 1],
      );
      await h.setViewportSize(size(1920, 1080));
      await shot(h, "jeu-" + count);
      await shot(g, "mobile-" + i + "-" + count);
    }
    await Promise.all(
      [a, g].map((p) =>
        p
          .locator(".choices button")
          .nth(i % 2)
          .click(),
      ),
    );
    await h.locator(".bars").waitFor();
    if (special) {
      await Promise.all(
        [g, a, h].map((p) => p.locator(".bonusResult").waitFor()),
      );
      await sleep(900);
      await shot(h, "result-" + specials.at(-1));
    }
    await button(h, i === 11 ? "Ouvrir le podium" : "Voir les scores");
  }
  assert.deepEqual(specials.sort(), ["double", "sprint"]);
  await h.getByText("Rejouer", { exact: false }).first().waitFor();
  await shot(h, "podium");
  await shot(g, "fin-mobile");
  for (const [idx, title] of [
    "L’Encyclopédie",
    "La Remontada",
    "La Gâchette",
  ].entries()) {
    await button(h, ["Les distinctions", "Prix suivant", "Dernier prix"][idx]);
    await Promise.all(
      [g, a, h].map((p) =>
        p.getByText(title, { exact: true }).first().waitFor(),
      ),
    );
    await sleep(950);
    await shot(h, "prix-" + idx);
    if (!idx) await shot(g, "prix-mobile");
  }
  await button(h, "Retour au podium");
  await h.locator(".podium").waitFor();
  await button(h, "Rejouer");
  await h.locator(".pin").waitFor();
  assert.equal(await h.locator(".pin").innerText(), code);
  console.log("12 manches OK");
  await h.goto(base + "/admin");
  await h.getByText("Ajouter un prénom").waitFor();
  await h.getByRole("button", { name: "Créer", exact: true }).click();
  await h
    .getByPlaceholder("Question", { exact: true })
    .fill(
      "Qui est arrivé en premier ? " + "Une très longue histoire. ".repeat(21),
    );
  await h.locator("#questions section select").nth(3).selectOption("p0");
  await h.locator("#questions section select").nth(4).selectOption("p1");
  await h.locator("input[type=radio]").first().check();
  await h.getByText("Enregistrer", { exact: true }).click();
  await h.getByText(/31 prêtes/).waitFor();
  console.log("Édition OK");
} catch (e) {
  for (const c of browser.contexts().slice(0, 3))
    console.log((await c.pages()[0]?.locator("body").innerText()).slice(-350));
  throw e;
} finally {
  await browser.close();
  server.kill();
}
