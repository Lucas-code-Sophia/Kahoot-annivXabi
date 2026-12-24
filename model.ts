import { config as c } from "./config.ts";
export type Person = { id: string; firstName: string; archived?: boolean };
export type Q = {
  id: string;
  text: string;
  choices: string[];
  correctId: string;
  seconds: number;
  note?: string;
  active: boolean;
  demo?: boolean;
  revision?: number;
};
export type Bank = { schemaVersion: number; people: Person[]; questions: Q[] };
export function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
export const norm = (s: string) =>
  s.normalize("NFKC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("fr");
export const unique = (a: string[]) => new Set(a).size === a.length;
export function valid(s: string, n: number) {
  return (
    typeof s === "string" &&
    norm(s).replace(/[\p{C}\s]/gu, "") !== "" &&
    [...s].length <= n
  );
}
export function validate(b: Bank) {
  check(
    b.schemaVersion === 1 &&
      Array.isArray(b.people) &&
      Array.isArray(b.questions),
    "Format JSON incompatible",
  );
  for (const rows of [b.people, b.questions])
    check(
      unique(rows.map((x) => x.id)) && rows.every((x) => valid(x.id, 80)),
      "Identifiants invalides ou dupliqués",
    );
  b.people.forEach((p, i) =>
    check(
      valid(p.firstName, 24) &&
        !b.people
          .slice(0, i)
          .some((x) => norm(x.firstName) === norm(p.firstName)),
      "Personne " + (i + 1) + " : prénom invalide ou déjà utilisé",
    ),
  );
  b.questions.forEach((q, i) => {
    const line = "Question " + (i + 1) + " : ";
    check(
      valid(q.text, 140) &&
        !b.questions.slice(0, i).some((x) => norm(x.text) === norm(q.text)),
      line + "texte invalide ou en double",
    );
    check(
      typeof q.active === "boolean" &&
        c.durations.includes(q.seconds) &&
        typeof (q.note ?? "") === "string" &&
        (q.note || "").length <= 280,
      line + "durée ou note invalide",
    );
    check(
      Array.isArray(q.choices) &&
        unique(q.choices) &&
        q.choices.every((id) =>
          b.people.some((p) => p.id === id && !p.archived),
        ) &&
        (!q.active ||
          ([2, 4].includes(q.choices.length) &&
            q.choices.includes(q.correctId))),
      line + "vérifier les personnes et la solution",
    );
  });
}
export function draw12<T extends { id: string }>(rows: T[], rng = Math.random) {
  const a = rows.slice();
  check(unique(a.map((x) => x.id)), "Identifiants dupliqués");
  check(
    a.length >= 12,
    "Il manque " + (12 - a.length) + " question(s) pour jouer",
  );
  for (let i = 0; i < 12; i++) {
    const j = i + Math.floor(rng() * (a.length - i));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, 12);
}
export type Seat = {
  id: string;
  name: string;
  avatar: number;
  token: string;
  recovery?: string;
};
type Answer = { request: string; choice: string; ms: number; points: number };
type Round = Q & { labels: string[]; answers: Record<string, Answer> };
export type Room = {
  code: string;
  expires: number;
  limit: number;
  speed: boolean;
  seats: Seat[];
  rounds: Round[];
  game: string;
  i: number;
  phase: string;
  at: number;
  end: number;
  v: number;
  ops: string[];
};
export function ranks(r: Room, count: number) {
  const list = r.seats.map(({ id, name, avatar }) => {
    let total = 0,
      hits = 0,
      time = 0,
      gain = 0;
    for (const q of r.rounds.slice(0, count)) {
      const a = q.answers[id];
      gain = a?.points || 0;
      total += gain;
      if (gain) {
        hits++;
        time += a.ms;
      }
    }
    return { id, name, avatar, total, hits, time, gain, rank: 0 };
  });
  const cmp = (a: (typeof list)[number], b: typeof a) =>
    b.total - a.total || b.hits - a.hits || a.time - b.time;
  list
    .sort(cmp)
    .forEach(
      (p, i) => (p.rank = i && !cmp(p, list[i - 1]) ? list[i - 1].rank : i + 1),
    );
  return list;
}
export function phase(r: Room, p: string, t: number, d = 0) {
  r.phase = p;
  r.v++;
  r.at = t;
  r.end = d ? t + d : 0;
}
function read(r: Room, t: number) {
  phase(
    r,
    "READING",
    t,
    Math.min(
      c.maxRead,
      c.read + Math.max(0, r.rounds[r.i].text.length - 65) * 40,
    ),
  );
}
export function catchUp(r: Room, t: number) {
  while (r.end && t >= r.end) {
    const e = r.end;
    switch (r.phase) {
      case "STARTING":
        read(r, e);
        break;
      case "READING":
        phase(r, "OPEN", e, r.rounds[r.i].seconds * 1000);
        break;
      case "OPEN":
        phase(r, "LOCKED", e, 350);
        break;
      case "LOCKED":
        phase(r, "REVEAL", e);
        break;
      case "PODIUM":
        phase(r, "FINISHED", e);
        break;
      default:
        throw Error("État inconnu");
    }
  }
}
export function podium(r: Room) {
  return [
    ...new Set(
      ranks(r, 12)
        .filter((p) => p.rank <= 3)
        .map((p) => p.rank),
    ),
  ].reverse();
}
export function advance(r: Room, b: Bank, t: number) {
  switch (r.phase) {
    case "LOBBY":
      check(r.seats.length, "En attente de joueurs");
      r.rounds = draw12(b.questions.filter((q) => q.active)).map((q) => ({
        ...structuredClone(q),
        labels: q.choices.map(
          (id) => b.people.find((p) => p.id === id)!.firstName,
        ),
        answers: {},
      }));
      r.game = crypto.randomUUID();
      phase(r, "STARTING", t, 3000);
      break;
    case "OPEN":
      phase(r, "LOCKED", t, 350);
      break;
    case "REVEAL":
      if (r.i === 11)
        phase(r, "PODIUM", t, [0, 3700, 5200, 7200][podium(r).length]);
      else phase(r, "LEADERBOARD", t);
      break;
    case "LEADERBOARD":
      r.i++;
      read(r, t);
      break;
    case "PODIUM":
      phase(r, "FINISHED", t);
      break;
    case "FINISHED":
      r.i = 0;
      r.rounds = [];
      r.game = "";
      phase(r, "LOBBY", t);
      break;
    default:
      throw Error("Transition impossible");
  }
}
export function answer(
  r: Room,
  id: string,
  choice: string,
  request: string,
  t: number,
) {
  const q = r.rounds[r.i],
    old = q.answers[id];
  if (old) {
    check(old.request === request && old.choice === choice, "Déjà enregistré");
    return;
  }
  check(
    r.phase === "OPEN" &&
      t >= r.at &&
      t < r.end &&
      q.choices.includes(choice) &&
      valid(request, 80),
    "Réponse fermée ou invalide",
  );
  const ms = t - r.at;
  q.answers[id] = {
    choice,
    request,
    ms,
    points:
      q.correctId === choice
        ? Math.round(1000 - (r.speed ? (500 * ms) / (r.end - r.at) : 0))
        : 0,
  };
  r.v++;
  if (Object.keys(q.answers).length === r.seats.length)
    phase(r, "LOCKED", t, 350);
}
export function project(r: Room, s?: Seat) {
  const { phase: p, i, game, code, v, at, end, limit, speed } = r,
    q = r.rounds[i],
    show = ["REVEAL", "LEADERBOARD", "PODIUM", "FINISHED"].includes(p);
  const prev = ranks(r, i),
    list = show
      ? ranks(r, i + 1).map((x, j, a) => ({
          ...x,
          old: prev.find((y) => y.id === x.id)!.rank,
          gap:
            (a.findLast((y) => y.total > x.total)?.total ?? x.total) - x.total,
        }))
      : [];
  const mine = list.find((x) => x.id === s?.id);
  return {
    phase: p,
    i,
    game,
    code,
    v,
    at,
    end,
    limit,
    speed,
    me: s?.id,
    seats: r.seats.map(({ id, name, avatar }) => ({ id, name, avatar })),
    text: p !== "STARTING" ? q?.text : undefined,
    choices:
      q && !["STARTING", "READING"].includes(p)
        ? q.choices.map((id, k) => ({
            id,
            label: q.labels[k],
            count: show
              ? Object.values(q.answers).filter((a) => a.choice === id).length
              : undefined,
          }))
        : [],
    received: q ? Object.keys(q.answers).length : 0,
    receipt: s ? q?.answers[s.id]?.choice : undefined,
    correct: show ? q.correctId : undefined,
    note: show ? q.note : undefined,
    scores:
      !s && ["LEADERBOARD", "PODIUM", "FINISHED"].includes(p)
        ? list.filter((x) => x.rank <= (p === "LEADERBOARD" ? c.top : 3))
        : [],
    personal: p === "FINISHED" || p === "LEADERBOARD" ? mine : undefined,
    gain: mine?.gain,
    total: mine?.total,
  };
}
export type View = ReturnType<typeof project>;
