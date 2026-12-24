import test from "node:test";
import assert from "node:assert/strict";
import {
  advance,
  ceremony,
  answer,
  catchUp,
  draw12,
  project,
  ranks,
  validate,
  type Room,
} from "./model.ts";
import { seed } from "./seed.ts";
import { preview, fields } from "./import.ts";
function room(n = 2): Room {
  return {
    code: "000001",
    expires: 1e9,
    limit: 20,
    speed: true,
    seats: Array.from({ length: n }, (_, i) => ({
      id: String(i),
      name: "J" + i,
      avatar: i,
      token: "secret" + i,
    })),
    rounds: [],
    i: 0,
    game: "",
    phase: "LOBBY",
    v: 0,
    at: 0,
    end: 0,
    ops: [],
  };
}
function start(n = 2) {
  const r = room(n);
  advance(r, seed, 0);
  catchUp(r, 6000);
  return r;
}
test("tirage indépendant", () => {
  validate(seed);
  const q = seed.questions;
  assert.throws(() => draw12(q.slice(0, 11)), /manque 1/);
  assert.throws(() => draw12([...q, q[0]]));
  for (const a of [q.slice(0, 12), q]) {
    const draw = () => draw12(a, () => 0.93);
    assert.equal(new Set(draw()).size, 12);
    assert.deepEqual(draw(), draw());
  }
});
test("libellés versionnés, confidentialité", () => {
  const r = room(),
    b = structuredClone(seed);
  b.people.forEach((p) => (p.firstName += " B"));
  advance(r, b, 0);
  b.people.forEach((p) => (p.firstName = "Autre"));
  catchUp(r, 3000);
  assert.deepEqual(project(r).choices, []);
  catchUp(r, 6000);
  const v = project(r);
  assert(v.choices.every((x) => x.label.endsWith(" B")));
  assert(!/correct|note|secret|points|gain/.test(JSON.stringify(v)));
});
test("bornes et doublons", () => {
  for (const [ms, pts] of [
    [0, 1000],
    [3000, 900],
    [7500, 750],
    [12000, 600],
    [14990, 500],
  ]) {
    const r = start(),
      q = r.rounds[0];
    const submit = (t: number, id = "request") =>
      answer(r, "0", q.correctId, id, t);
    assert.throws(() => submit(5999));
    assert.throws(() => submit(21000));
    submit(6000 + ms);
    catchUp(r, 25000);
    submit(30000);
    assert.throws(() => submit(30000, "different"));
    assert.equal(project(r, r.seats[0]).total, pts);
    assert.equal(project(r).received, 1);
  }
});
test("zéro réponse, réveil sans animateur", () => {
  const r = start();
  catchUp(r, 9e7);
  assert.equal(r.phase, "REVEAL");
  assert.equal(project(r).received, 0);
  assert(project(r).choices.every((x) => x.count === 0));
});
test("dernier vote, ex æquo et entrée au classement", () => {
  const r = start(7),
    q = r.rounds[0];
  r.seats.forEach((s, i) =>
    answer(
      r,
      s.id,
      i < 5 ? q.correctId : q.choices.find((x) => x !== q.correctId)!,
      "a",
      20999,
    ),
  );
  assert.equal(r.phase, "LOCKED");
  catchUp(r, 21349);
  advance(r, seed, 21349);
  assert.deepEqual(
    ranks(r, 1).map((x) => x.rank),
    [1, 1, 1, 1, 1, 6, 6],
  );
  advance(r, seed, 21400);
  catchUp(r, 24400);
  answer(r, "6", r.rounds[1].correctId, "b", 24400);
  catchUp(r, 45000);
  advance(r, seed, 45000);
  const first = project(r).scores[0];
  assert.deepEqual([first.avatar, first.old, first.rank], [6, 6, 1]);
  assert.equal(project(r).scores.length, 6);
});
test("solo et duo, douze tours et revanche", () => {
  for (const n of [1, 2]) {
    const r = room(n);
    let t = 0;
    for (let i = 0; i < 12; i++) {
      advance(r, seed, t);
      t += (i ? 3000 : 6000) + (r.phase === "BONUS" ? 5000 : 0);
      catchUp(r, t);
      for (const s of r.seats)
        answer(r, s.id, r.rounds[i].correctId, "r" + i, t);
      catchUp(r, (t += 350));
      advance(r, seed, t);
    }
    assert.equal(r.phase, "PODIUM");
    assert.equal(r.i, 11);
    assert.equal(project(r, r.seats[0]).personal, undefined);
    catchUp(r, t + 8000);
    assert.deepEqual(
      project(r).scores.map((x) => x.total),
      n === 1 ? [14000] : [14000, 13000],
    );
    advance(r, seed, t + 9000);
    assert.equal(r.rounds.length, 0);
    assert.equal(r.seats.length, n);
  }
});
test("CSV UTF-8, brouillons et rejet par ligne", () => {
  const x = preview(
    seed,
    fields.slice(0, 9).join(";") +
      '\nx;"Où ; était\nLéa ?";INÈS;Noé;;;B;15;"Oui, là"\ny;Erreur;Sam;Sam;;;A;15;',
    fields,
  );
  assert.equal(x.errors, 1);
  assert.match(x.log[1], /Ligne 3/);
  assert.equal(x.result.questions.at(-1)?.correctId, "p1");
  assert.equal(
    preview(seed, "question\nQui nage ?", fields).result.questions.at(-1)
      ?.active,
    false,
  );
});

test("600 caractères, lecture automatique et délai CSV séparé", () => {
  const text = "Ce soir, on danse ! ".repeat(30);
  assert.equal(text.length, 600);
  const b: import("./model.ts").Bank = structuredClone(seed);
  b.questions.forEach((q, i) => {
    q.text = String(i).padStart(2, "0") + text.slice(2);
    q.note = text;
  });
  validate(b);
  const r = room();
  advance(r, b, 0);
  catchUp(r, 3000);
  assert.equal(r.end - r.at, 58_000);
  assert.deepEqual(project(r).choices, []);
  catchUp(r, r.end);
  assert.equal(r.phase, "OPEN");
  const imported = preview(
    seed,
    fields.join(";") + "\nx;" + text + ";Inès;Noé;;;B;;;27",
    fields,
  ).result.questions.at(-1)!;
  assert.equal(imported.reading, 27);
  assert.equal(imported.seconds, 30);
  b.questions.forEach((q) => (q.reading = 27));
  const m = room();
  advance(m, b, 0);
  catchUp(m, 3000);
  assert.equal(m.end - m.at, 27000);
  b.questions[0].reading = 61;
  assert.throws(() => validate(b));
  delete b.questions[0].reading;
  b.questions[0].text += "!";
  assert.throws(() => validate(b));
});
test("séries sans prime, changements de tête, prix, égalités et revanche", () => {
  const r = start(4);
  assert.throws(() => ceremony(r, 1, 0));
  for (const [i, q] of r.rounds.entries()) {
    const hit = (id: string, ms: number, points: number) =>
      (q.answers[id] = { request: "r", choice: q.correctId, ms, points });
    if (!i) {
      hit("1", 3000, 800);
      hit("2", 3000, 800);
      hit("3", 3000, 800);
    } else if (i <= 4) hit("0", 1000, 950);
  }
  r.phase = "LEADERBOARD";
  r.i = 1;
  assert.match(project(r).events.join(), /prend la tête.*3 places/);
  r.i = 4;
  const v = project(r);
  assert.equal(v.scores[0].total, 3800);
  assert.match(v.events.join(), /4 bonnes réponses/);
  assert.deepEqual(v.awards, []);
  assert.equal(ranks(r, 6)[0].streak, 0);
  r.i = 11;
  r.phase = "FINISHED";
  assert.deepEqual(
    project(r).awards.map((a) => a.winners.map((p) => p.id)),
    [["0"], ["0"], ["0"]],
  );
  assert.throws(() => ceremony(r, 4, 100));
  ceremony(r, 2, 100);
  assert.equal(project(r, r.seats[1]).ceremony, 2);
  for (const q of r.rounds) delete q.answers["0"];
  assert.deepEqual(
    project(r).awards.map((a) => a.winners.length),
    [3, 0, 3],
  );
  advance(r, seed, 200);
  assert.equal(project(r).ceremony, 0);
});
test("deux annonces distinctes, horloge et confidentialité après reconnexion", () => {
  for (let k = 0; k < 50; k++) {
    const r = start(3);
    assert.deepEqual(
      r.rounds.flatMap((q) => (q.bonus ? [q.bonus] : [])).sort(),
      ["double", "sprint"],
    );
    for (const [i, q] of r.rounds.entries()) {
      if (!q.bonus) continue;
      r.i = i - 1;
      r.phase = "LEADERBOARD";
      advance(r, seed, 10000);
      assert.equal(r.phase, "BONUS");
      assert.equal(r.end, 15000);
      const copy: Room = JSON.parse(JSON.stringify(r));
      const v = project(copy);
      assert.equal(v.text, undefined);
      assert.equal(v.correct, undefined);
      assert.deepEqual(v.choices, []);
      assert.throws(() => answer(r, "0", q.correctId, "x", 12000));
      catchUp(copy, 15000);
      assert.equal(copy.phase, "READING");
      catchUp(copy, 18000);
      assert.equal(copy.phase, "OPEN");
      assert.equal(copy.end, 18000 + 1000 * q.seconds);
    }
  }
});
test("double après arrondi, priorité à la première réponse juste, aucun cumul", () => {
  for (const speed of [true, false])
    for (const bonus of ["double", "sprint"] as const) {
      const r = start(3),
        q = r.rounds[0];
      r.speed = speed;
      q.bonus = bonus;
      answer(
        r,
        "0",
        q.choices.find((x) => x !== q.correctId)!,
        "a",
        6001,
      );
      answer(r, "2", q.correctId, "b", 7010);
      answer(r, "2", q.correctId, "b", 7010);
      assert.equal(project(r).fastest, undefined);
      assert.equal(project(r, r.seats[2]).doubled, false);
      const saved: Room = JSON.parse(JSON.stringify(r));
      answer(saved, "1", q.correctId, "c", 7010);
      catchUp(saved, saved.end);
      const base = speed ? 966 : 1000;
      assert.deepEqual(
        saved.seats.map((s) => project(saved, s).gain),
        [0, bonus === "double" ? 2 * base : base, 2 * base],
      );
      assert.equal(
        project(saved).fastest,
        bonus === "sprint" ? "J2" : undefined,
      );
      assert.equal(project(saved, saved.seats[2]).doubled, true);
    }
});
test("preuves limitées à la projection, passage au podium après la dernière", () => {
  const r = start();
  const id = crypto.randomUUID() + ".jpg";
  r.i = 11;
  r.rounds[11].media = [id];
  r.phase = "ALERT";
  r.end = 9200;
  assert.equal(project(r).media?.[0], id);
  assert(!JSON.stringify(project(r, r.seats[0])).includes(id));
  catchUp(r, 9200);
  assert.equal(r.phase, "PROOF");
  assert.throws(() => answer(r, "0", r.rounds[11].correctId, "v", 9300));
  advance(r, seed, 9400);
  assert.equal(r.phase, "PODIUM");
  const b: import("./model.ts").Bank = structuredClone(seed);
  b.questions[0].media = ["https://example.com/file.mp4"];
  assert.throws(() => validate(b));
});
