import { media } from "./media.ts";
import express from "express";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { randomInt, randomUUID } from "node:crypto";
import { seed } from "./seed.ts";
import { config as c } from "./config.ts";
import {
  advance,
  ranks,
  awards,
  phase,
  ceremony,
  answer,
  catchUp,
  check,
  project,
  norm,
  valid,
  validate,
  type Room,
  type Bank,
} from "./model.ts";
import { adminAuth } from "./password.ts";
const env = process.env,
  auth = adminAuth(env.HOST_PASSWORD);
process.umask(0o077);
const db = new DatabaseSync(env.DB || "party.sqlite");
db.exec(readFileSync("001.sql", "utf8"));
db.prepare("insert or ignore into state(id,bank) values(1,?)").run(
  JSON.stringify(seed),
);
const app = express(),
  listeners = new Set<express.Response>(),
  fails = new Map<string, number[]>();
let scheduled: NodeJS.Timeout | undefined;
function schedule(r: Room | null) {
  clearTimeout(scheduled);
  if (!r?.end) return;
  scheduled = setTimeout(
    () => {
      db.exec("begin immediate");
      try {
        const current: Room | null = JSON.parse(
          String(db.prepare("select room from state").get()?.room),
        );
        if (!current || current.expires <= Date.now()) {
          db.exec("rollback");
          return;
        }
        const previous = current.v;
        catchUp(current, Date.now());
        if (previous !== current.v)
          db.prepare("update state set room=?").run(JSON.stringify(current));
        db.exec("commit");
        if (previous !== current.v) notify(current);
        else schedule(current);
      } catch {
        if (db.isTransaction) db.exec("rollback");
      }
    },
    Math.max(1, r.end - Date.now()),
  );
}
schedule(JSON.parse(String(db.prepare("select room from state").get()?.room)));
function notify(r: Room | null) {
  schedule(r);
  const signal =
    r?.phase === "OPEN"
      ? JSON.stringify({
          at: r.at,
          end: r.end,
          i: r.i,
          game: r.game,
          choices: Object.keys(r.rounds[r.i].answers).length
            ? undefined
            : project(r).choices,
          received: Object.keys(r.rounds[r.i].answers).length,
          v: r.v,
        })
      : "refresh";
  for (const res of listeners) res.write("data: " + signal + "\n\n");
}
function purge() {
  db.prepare("delete from hosts where expires<=?").run(Date.now());
  if (
    db
      .prepare(
        "update state set room=null where json_extract(room,'$.expires')<=?",
      )
      .run(Date.now()).changes
  )
    for (const res of listeners) res.end();
}
setInterval(() => {
  purge();
  for (const res of listeners) res.write(": pulse\n\n");
}, 15000).unref();
app.disable("x-powered-by");
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
media(app, db, auth.session);
app.get("/api/live", (req, res) => {
  const cookies = Object.fromEntries(
    (req.headers.cookie || "").split("; ").map((x) => x.split("=")),
  );
  const active: Room | null = JSON.parse(
    String(db.prepare("select room from state").get()?.room),
  );
  if (
    !db
      .prepare("select 1 from hosts where token=? and expires>?")
      .get(auth.session(cookies.host || ""), Date.now()) &&
    !active?.seats.some((x) => x.token === cookies.player)
  ) {
    res.sendStatus(403);
    return;
  }
  res.set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
  res.flushHeaders();
  listeners.add(res);
  res.on("close", () => listeners.delete(res));
});
app.post("/api", express.json({ limit: "2mb" }), async (req, res) => {
  const t = Date.now(),
    a = req.body;
  try {
    check(req.get("X-Quiz") === "1" && a, "Accès refusé");
    if (a.action === "clock") {
      res.json({ t });
      return;
    }
    const cookies = Object.fromEntries(
      (req.headers.cookie || "").split("; ").map((x) => x.split("=")),
    );
    function cookie(key: string, value: string) {
      res.cookie(key, value, {
        httpOnly: true,
        sameSite: "strict",
        secure: env.SECURE_COOKIE === "1",
        maxAge: c.ttlHours * 3600000,
      });
    }
    function limit() {
      const ip = req.ip || "",
        recent = (fails.get(ip) || []).filter((n) => t - n < 60000);
      check(recent.length < 30, "Réessayer dans une minute");
      fails.set(ip, [...recent, t]);
    }
    const host = !!db
      .prepare("select 1 from hosts where token=? and expires>?")
      .get(auth.session(cookies.host || ""), t);
    if (a.action === "login") {
      limit();
      check(await auth.matches(a.password), "Mot de passe incorrect");
      const token = randomUUID();
      db.prepare("insert into hosts values(?,?)").run(
        auth.session(token),
        t + c.ttlHours * 3600000,
      );
      cookie("host", token);
      res.json({});
      return;
    }
    if (a.action === "logout") {
      db.prepare("delete from hosts where token=?").run(
        auth.session(cookies.host || ""),
      );
      res.clearCookie("host");
      res.json({});
      return;
    }
    if (
      a.host ||
      !["state", "join", "find", "vote", "recover", "avatar"].includes(a.action)
    )
      check(host, "Connexion requise");
    db.exec("begin immediate");
    const row = db.prepare("select * from state").get()!,
      b: Bank = JSON.parse(String(row.bank));
    let r: Room | null = JSON.parse(String(row.room)),
      extra: Record<string, unknown> = {};
    if (r && r.expires <= t) r = null;
    if (r) catchUp(r, t);
    if (a.action === "history" || a.action === "deleteResult") {
      check(host && a.host, "Connexion requise");
      if (a.action === "deleteResult") {
        check(
          a.confirm === true && valid(a.game, 80),
          "Confirmer la suppression",
        );
        db.prepare("DELETE FROM results WHERE game=?").run(a.game);
      }
      extra.history = db
        .prepare(
          "SELECT game,finished,summary FROM results ORDER BY finished DESC,rowid DESC",
        )
        .all()
        .map(({ game, finished, summary }) => ({
          game,
          finished,
          ...JSON.parse(String(summary)),
        }));
    }
    if (a.action === "save") {
      check(a.revision === row.revision, "Banque modifiée, rechargez la page");
      validate(a.bank);
      for (const q of (a.bank as Bank).questions) {
        for (const id of q.media ?? [])
          check(
            db.prepare("SELECT 1 FROM media WHERE id=?").get(id),
            "Preuve absente. Réimporte le fichier.",
          );
        const old = b.questions.find((x) => x.id === q.id);
        q.revision = (old?.revision || 0) + 1;
      }
      db.prepare("update state set bank=?,revision=revision+1").run(
        JSON.stringify(a.bank),
      );
    }
    if (a.action === "admin") extra = { bank: b, revision: row.revision };
    if (a.action === "create") {
      check(!r, "Un salon existe déjà");
      r = {
        code: String(randomInt(1000000)).padStart(6, "0"),
        expires: t + c.ttlHours * 3600000,
        limit: a.solo ? 1 : c.capacity,
        speed: a.speed !== false,
        seats: [],
        rounds: [],
        i: 0,
        game: "",
        phase: "LOBBY",
        v: 1,
        at: t,
        end: 0,
        ops: [],
      };
    }
    if (a.action === "close") {
      check(
        r && r.code === a.code && a.confirm === true,
        "Confirmer la fermeture",
      );
      r = null;
    }
    if (!a.host && a.action !== "save" && (!r || a.code !== r.code)) {
      if (a.action === "find") limit();
      throw Error("Salon fermé ou code incorrect");
    }
    if (r) {
      let seat = a.host
        ? undefined
        : r.seats.find((x) => x.token === cookies.player);
      if (a.action === "issue") {
        const x = r.seats.find((s) => s.id === a.id);
        check(x, "Siège absent");
        extra.recovery = x.recovery = randomUUID().slice(0, 8);
      }
      if (a.action === "recover") {
        limit();
        seat = r.seats.find((s) => s.recovery && s.recovery === a.key);
        check(seat, "Code de reprise invalide");
        delete seat.recovery;
        cookie("player", (seat.token = randomUUID()));
        r.v++;
      }
      if (a.action === "join" && !seat) {
        check(r.phase === "LOBBY", "Partie commencée. Reviens à la prochaine.");
        check(r.seats.length < r.limit, "Salon complet");
        const name = String(a.name ?? "").trim();
        check(valid(name, 18), "Pseudo de 1 à 18 caractères");
        check(
          !r.seats.some((x) => norm(x.name) === norm(name)),
          "Pseudo pris, essaie " + name.slice(0, 15) + " 2",
        );
        seat = { id: randomUUID(), token: randomUUID(), name, avatar: 0 };
        cookie("player", seat.token);
        r.seats.push(seat);
      }
      if (["join", "avatar"].includes(a.action)) {
        check(
          seat &&
            r.phase === "LOBBY" &&
            Number.isInteger(a.avatar) &&
            a.avatar >= 0 &&
            a.avatar < c.avatars,
          "Personnage indisponible",
        );
        seat.avatar = a.avatar;
        r.v++;
      }
      if (a.action === "ceremony" && !r.ops.includes(a.op)) {
        check(
          a.game === r.game &&
            a.code === r.code &&
            a.v === r.v &&
            valid(a.op, 80),
          "Écran déjà mis à jour",
        );
        ceremony(r, a.index, t);
        r.ops.push(a.op);
      }
      if (
        (a.action === "next" || a.action === "proof") &&
        !r.ops.includes(a.op)
      ) {
        check(
          valid(a.op, 80) &&
            a.code === r.code &&
            a.game === r.game &&
            a.i === r.i &&
            a.phase === r.phase,
          "Écran déjà mis à jour",
        );
        if (a.action === "proof") {
          check(
            r.phase === "REVEAL" && r.rounds[r.i]?.media?.length,
            "Aucune preuve disponible",
          );
          phase(r, "ALERT", t, 3200);
        } else {
          advance(r, b, t);
          if (r.phase === "PODIUM") {
            const scores = ranks(r, 12).map(
              ({ name, avatar, rank, hits, total }) => ({
                name,
                avatar,
                rank,
                hits,
                total,
              }),
            );
            const prizes = awards(r).map((x) => ({
              title: x.title,
              names: x.winners.map((y) => y.name),
            }));
            db.prepare("INSERT OR IGNORE INTO results VALUES(?,?,?)").run(
              r.game,
              t,
              JSON.stringify({ scores, prizes, solo: r.limit === 1 }),
            );
          }
        }
        r.ops.push(a.op);
      }
      if (a.action === "vote") {
        check(
          seat && a.game === r.game && a.i === r.i && r.rounds[r.i],
          "Manche invalide",
        );
        answer(r, seat.id, a.choice, a.op, t);
      }
      if (a.host || seat) extra.view = project(r, seat);
      else {
        check(a.action === "find", "Session perdue");
        extra.info = {
          phase: r.phase,
          full: r.seats.length >= r.limit,
          used: r.seats.map((s) => s.avatar),
        };
      }
    }
    const saved = r ? JSON.stringify(r) : null;
    if (saved !== row.room) db.prepare("update state set room=?").run(saved);
    db.exec("commit");
    res.json({ ...extra, t });
    if (saved !== row.room) {
      notify(r);
      if (!r || a.action === "recover")
        for (const listener of listeners) listener.end();
    }
  } catch (e) {
    if (db.isTransaction) db.exec("rollback");
    res.status(400).json({ error: e instanceof Error ? e.message : "Erreur" });
  }
});
app.use(express.static("dist"));
app.get(/^(\/|\/host|\/admin|\/play|\/join\/\d{6})$/, (req, res) =>
  res.sendFile(process.cwd() + "/dist/index.html"),
);
app.listen(Number(env.PORT || 3000));
