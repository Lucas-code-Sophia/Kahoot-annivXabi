import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { ready } from "./ready.ts";
import assert from "node:assert/strict";
import { once } from "node:events";
const dir = mkdtempSync("/tmp/proof-test-"),
  password = crypto.randomUUID(),
  base = "http://localhost:3382";
function start() {
  return spawn(process.execPath, ["server.ts"], {
    env: {
      ...process.env,
      PORT: "3382",
      HOST_PASSWORD: password,
      DB: dir + "/test.sqlite",
    },
    stdio: "inherit",
  });
}
let server = start();
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox", "--disable-background-timer-throttling"],
});
try {
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=480x720:rate=24",
    "-t",
    "8",
    "-c:v",
    "libx264",
    "-crf",
    "7",
    dir + "/test.mp4",
  ]);
  await ready(base);
  const h = await b.newPage({ viewport: { width: 1280, height: 720 } }),
    g = await b.newPage({ viewport: { width: 320, height: 568 } });
  h.setDefaultTimeout(48000);
  g.setDefaultTimeout(16000);
  for (const page of [h, g])
    page.on("pageerror", (e) => console.error(e.message));
  h.on("response", (r) => {
    if (r.status() >= 400 && r.url().includes("media"))
      console.error("media", r.status());
  });
  const api = async (action: string, data: object = {}) =>
    (
      await h.request.post(base + "/api", {
        headers: { "X-Quiz": "1" },
        data: { host: true, action, ...data },
      })
    ).json();
  await api("login", { password });
  await h.goto(base + "/admin");
  await h.locator("#questions .line button").first().click();
  await h
    .getByLabel("Ajouter des preuves")
    .setInputFiles(["public/512.png", dir + "/test.mp4"]);
  await h.getByText(/Ajout terminé/).waitFor();
  await h.waitForFunction(
    () => document.querySelector("video")?.readyState! >= 1,
  );
  await h.route("https://test.invalid/image.png", (route) =>
    route.fulfill({
      path: "public/192.png",
      contentType: "image/png",
      headers: { "Access-Control-Allow-Origin": "*" },
    }),
  );
  await h
    .getByPlaceholder("Lien direct HTTPS", { exact: false })
    .fill("https://test.invalid/image.png");
  await h.getByRole("button", { name: "Importer le lien" }).click();
  await h.getByText("Les preuves · 3/8").waitFor();
  await h.getByRole("button", { name: "Retirer" }).last().click();
  await h.getByText("Les preuves · 2/8").waitFor();
  await h.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await h
    .getByText(/preuve\(s\)/)
    .first()
    .waitFor();
  const { bank, revision } = await api("admin");
  const ids = bank.questions[0].media;
  assert.equal(ids.length, 2);
  for (const q of bank.questions) q.media = ids;
  assert(!(await api("save", { bank, revision })).error);
  server.kill();
  await once(server, "exit");
  server = start();
  await ready(base);
  const { view } = await api("create");
  const code = view.code;
  await h.goto(base + "/host");
  await g.goto(base + "/join/" + code);
  await g.getByPlaceholder("Ton pseudo").fill("Test");
  await g.getByRole("button", { name: "Entrer dans le salon" }).click();
  await h.getByText("Test", { exact: true }).first().waitFor();
  const read = () =>
    g.request.post(base + "/api", {
      headers: { "X-Quiz": "1" },
      data: { action: "state", code },
    });
  const deny = await g.request.get(base + "/api/media/" + ids[0], {
    headers: { "X-Quiz": "1" },
  });
  assert.equal(deny.status(), 403);
  await h.getByRole("button", { name: /Démarrer/ }).click();
  await g.locator(".choices button").first().click();
  await h.getByRole("button", { name: "Dévoiler la preuve" }).waitFor();
  const viewBefore = (await (await read()).json()).view;
  assert.equal(viewBefore.media, undefined);
  const denied = await g.request.post(base + "/api", {
    headers: { "X-Quiz": "1" },
    data: {
      action: "proof",
      code,
      op: crypto.randomUUID(),
      game: viewBefore.game,
      i: 0,
      phase: "REVEAL",
    },
  });
  assert(!denied.ok());
  await h.getByRole("button", { name: "Dévoiler la preuve" }).click();
  await g.locator(".redAlert").waitFor();
  await h.waitForTimeout(1300);
  await h.screenshot({ path: dir + "/alerte.png" });
  await g.locator(".watchProof").waitFor();
  assert(!(await (await read()).text()).includes(ids[0]));
  await h.waitForFunction(
    () => document.querySelector<HTMLImageElement>(".frame img")?.naturalWidth,
  );
  await h
    .locator(".exhibit")
    .getByText(/Suivante/)
    .click();
  await h.waitForFunction(
    () =>
      document.querySelector<HTMLVideoElement>(".frame video")?.currentTime! >
      0,
  );
  await h.waitForTimeout(900);
  await h.screenshot({ path: dir + "/video.png" });
  await h.getByText("Revoir", { exact: true }).click();
  await h.reload();
  await h.locator(".frame img").waitFor();
  await h.getByRole("button", { name: "Voir les scores" }).click();
  await h.locator(".board").waitFor();
  console.log(
    "Médias, persistance, droits, projection et retour au classement OK",
    dir,
  );
} finally {
  server.kill();
  await b.close();
}
