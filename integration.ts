import { encodePassword } from "./password.ts";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
const dir = mkdtempSync("/tmp/phare-"),
  offset = dir + "/clock",
  password = crypto.randomUUID().slice(0, 10),
  setting = await encodePassword(password),
  base = "http://127.0.0.1:3380";
writeFileSync(offset, "0");
function start() {
  return spawn(process.execPath, ["harness.ts"], {
    env: {
      ...process.env,
      PORT: "3380",
      HOST_PASSWORD: setting,
      DB: dir + "/data.sqlite",
      OFFSET: offset,
    },
    stdio: "inherit",
  });
}
async function ready() {
  for (let i = 0; i < 80; i++) {
    try {
      await fetch(base);
      return;
    } catch {
      await wait(100);
    }
  }
  throw Error("Démarrage impossible");
}
function session() {
  let cookie = "";
  return async (action: string, data: object = {}, fail = false) => {
    const res = await fetch(base + "/api", {
      method: "POST",
      headers: { "X-Quiz": "1", "Content-Type": "application/json", cookie },
      body: JSON.stringify({ action, ...data }),
    });
    cookie = res.headers.get("set-cookie")?.split(";")[0] || cookie;
    const result = await res.json();
    assert.equal(!res.ok, fail, action + " " + result.error);
    return result;
  };
}
let server = start();
try {
  await ready();
  const h = session(),
    g = session(),
    other = session();
  await g("admin", {}, true);
  await h("login", { password });
  const { bank, revision } = await h("admin", { host: true });
  assert.equal(bank.questions.length, 30);
  await h("save", { host: true, bank, revision });
  await h("save", { host: true, bank, revision }, true);
  const { code } = (await h("create", { host: true })).view;
  const { me } = (await g("join", { code, name: " Maya ", avatar: 4 })).view;
  await other("join", { code, name: "maya", avatar: 1 }, true);
  const command = {
    host: true,
    phase: "LOBBY",
    game: "",
    i: 0,
    code,
    op: crypto.randomUUID(),
  };
  await g("next", command, true);
  await h("save", {
    host: true,
    bank: { ...bank, questions: bank.questions.slice(0, 11) },
    revision: revision + 1,
  });
  await h("next", command, true);
  await h("save", { host: true, bank, revision: revision + 2 });
  const x = (await h("next", command)).view;
  assert.equal((await h("next", command)).view.game, x.game);
  await h("next", { ...command, op: crypto.randomUUID() }, true);
  const { recovery } = await h("issue", { host: true, id: me });
  await other("recover", { code, key: recovery });
  await g("recover", { code, key: recovery }, true);
  await g("state", { code }, true);
  writeFileSync(offset, "8000");
  const open = (await other("state", { code })).view;
  assert.equal(open.phase, "OPEN");
  assert.equal(open.game, x.game);
  const vote = {
    code,
    i: 0,
    game: x.game,
    choice: open.choices[0].id,
    op: crypto.randomUUID(),
  };
  await Promise.all([other("vote", vote), other("vote", vote)]);
  await other("vote", { ...vote, op: crypto.randomUUID() }, true);
  server.kill();
  await once(server, "exit");
  writeFileSync(offset, "50000");
  server = start();
  await ready();
  const after = (await h("state", { host: true })).view;
  assert.equal(after.phase, "REVEAL");
  assert.equal(after.game, x.game);
  assert.equal(after.received, 1);
  assert.equal((await other("state", { code })).view.receipt, vote.choice);
  await h("close", { code, confirm: true, host: true });
  await other("find", { code }, true);
  assert.equal((await h("admin", { host: true })).bank.questions.length, 30);
  console.log(
    "Droits, versions, double commande, reprise, redémarrage SQLite, fermeture OK",
  );
} finally {
  server.kill();
}
