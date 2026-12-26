import { config as c, readingSeconds } from "./config.ts";
export type Person = { id: string; firstName: string; archived?: boolean };
export type Q = {
  id: string;
  text: string;
  choices: string[];
  correctId: string;
  seconds: number;
  reading?: number;
  note?: string;
  media?: string[];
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
      q.media === undefined ||
        (Array.isArray(q.media) &&
          q.media.length <= 8 &&
          unique(q.media) &&
          q.media.every(
            (id) =>
              typeof id === "string" && /^[0-9a-f-]{36}\.(jpg|mp4)$/.test(id),
          )),
      line + "preuves invalides",
    );
    check(
      valid(q.text, c.maxText) &&
        !b.questions.slice(0, i).some((x) => norm(x.text) === norm(q.text)),
      line + "texte invalide ou en double",
    );
    check(
      typeof q.active === "boolean" &&
        c.durations.includes(q.seconds) &&
        (q.reading === undefined ||
          (Number.isInteger(q.reading) &&
            q.reading >= 3 &&
            q.reading <= c.maxRead)) &&
        typeof (q.note ?? "") === "string" &&
        (q.note || "").length <= c.maxText,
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
type Round = Q & {
  bonus?: "double" | "sprint";
  firstRight?: string;
  labels: string[];
  answers: Record<string, Answer>;
};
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
  ceremony?: number;
};
export function ranks(r: Room, count: number) {
  const list = r.seats.map(({ id, name, avatar }) => {
    let total = 0,
      hits = 0,
      time = 0,
      gain = 0;
    let streak = 0,
      bestMs = Infinity;
    for (const q of r.rounds.slice(0, count)) {
      const a = q.answers[id];
      gain = a?.points || 0;
      streak = gain ? streak + 1 : 0;
      total += gain;
      if (gain) {
        hits++;
        bestMs = Math.min(bestMs, a.ms);
        time += a.ms;
      }
    }
    return {
      id,
      name,
      avatar,
      total,
      hits,
      time,
      gain,
      streak,
      bestMs: Number.isFinite(bestMs) ? bestMs : null,
      rank: 0,
    };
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
    (r.rounds[r.i].reading ?? readingSeconds(r.rounds[r.i].text)) * 1000,
  );
}
export function catchUp(r: Room, t: number) {
  while (r.end && t >= r.end) {
    const e = r.end;
    switch (r.phase) {
      case "ALERT":
        phase(r, "PROOF", e);
        break;
      case "BONUS":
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
        bonus: undefined,
        firstRight: undefined,
        labels: q.choices.map(
          (id) => b.people.find((p) => p.id === id)!.firstName,
        ),
        answers: {},
      }));
      // Leave a warm-up, a normal round between bonuses and a regular final.
      const early = 2 + Math.floor(Math.random() * 4),
        late = 7 + Math.floor(Math.random() * 4);
      const [all, sprint] = Math.random() < 0.5 ? [early, late] : [late, early];
      r.rounds[all].bonus = "double";
      r.rounds[sprint].bonus = "sprint";
      r.game = crypto.randomUUID();
      phase(r, "STARTING", t, 3000);
      break;
    case "OPEN":
      phase(r, "LOCKED", t, 350);
      break;
    case "PROOF":
    case "REVEAL":
      if (r.i === 11)
        phase(r, "PODIUM", t, [0, 3700, 5200, 7200][podium(r).length]);
      else phase(r, "LEADERBOARD", t);
      break;
    case "LEADERBOARD":
      r.i++;
      if (r.rounds[r.i].bonus) phase(r, "BONUS", t, 5000);
      else read(r, t);
      break;
    case "PODIUM":
      phase(r, "FINISHED", t);
      break;
    case "FINISHED":
      delete r.ceremony;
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
  const right = q.correctId === choice;
  // Votes are serialized in the SQLite transaction, including millisecond ties.
  if (right && q.bonus === "sprint" && !q.firstRight) q.firstRight = id;
  const factor = q.bonus === "double" || q.firstRight === id ? 2 : 1;
  q.answers[id] = {
    choice,
    request,
    ms,
    points: right
      ? factor * Math.round(1000 - (r.speed ? (500 * ms) / (r.end - r.at) : 0))
      : 0,
  };
  r.v++;
  if (Object.keys(q.answers).length === r.seats.length)
    phase(r, "LOCKED", t, 350);
}
export function project(r: Room, s?: Seat) {
  const { phase: p, i, game, code, v, at, end, limit, speed } = r,
    q = r.rounds[i],
    show = [
      "ALERT",
      "PROOF",
      "REVEAL",
      "LEADERBOARD",
      "PODIUM",
      "FINISHED",
    ].includes(p);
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
    media: !s && q?.media?.length ? q.media : undefined,
    ceremony: r.ceremony ?? 0,
    awards: p === "FINISHED" ? awards(r) : [],
    events:
      p === "LEADERBOARD" || (i === 11 && p === "FINISHED") ? events(r) : [],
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
    bonus: q?.bonus,
    fastest:
      show && q?.firstRight
        ? list.find((x) => x.id === q.firstRight)?.name
        : undefined,
    doubled:
      show &&
      !!mine?.gain &&
      (q.bonus === "double" || q.firstRight === mine.id),
    text: p !== "STARTING" && p !== "BONUS" ? q?.text : undefined,
    choices:
      q && !["STARTING", "BONUS", "READING"].includes(p)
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

export function ceremony(r: Room, index: number, t: number) {
  check(
    r.phase === "FINISHED" &&
      Number.isInteger(index) &&
      index >= 0 &&
      index <= 3,
    "Distinction indisponible",
  );
  r.ceremony = index;
  phase(r, "FINISHED", t);
}

export function awards(r: Room) {
  const last = ranks(r, 12);
  const climb = new Map(r.seats.map((x) => [x.id, 0]));
  let past = ranks(r, 1);
  for (let i = 2; i <= 12; i++) {
    const current = ranks(r, i);
    for (const x of current)
      climb.set(
        x.id,
        Math.max(
          climb.get(x.id)!,
          past.find((y) => y.id === x.id)!.rank - x.rank,
        ),
      );
    past = current;
  }
  const hits = Math.max(...last.map((x) => x.hits)),
    rise = Math.max(...climb.values()),
    fast = Math.min(...last.map((x) => x.bestMs ?? Infinity));
  const people = (matches: (p: (typeof last)[number]) => boolean) =>
    last.filter(matches).map(({ id, name, avatar }) => ({ id, name, avatar }));
  return [
    {
      title: "L’Encyclopédie",
      quip: "Même les archives ont demandé une dédicace.",
      value: hits ? hits + " / 12" : "Les pages sont restées blanches !",
      winners: people((x) => hits > 0 && x.hits === hits),
    },
    {
      title: "La Remontada",
      quip: "On avait pourtant bien fermé les portes de l’ascenseur.",
      value: rise
        ? "+" + rise + (rise === 1 ? " place" : " places") + " en une manche"
        : "Personne n’a gagné de place.",
      winners: people((x) => rise > 0 && climb.get(x.id) === rise),
    },
    {
      title: "La Gâchette",
      quip: "Le chrono n’a même pas eu le temps de dire « top ».",
      value: Number.isFinite(fast)
        ? (fast / 1000).toFixed(3).replace(".", ",") + " s"
        : "Le chrono attend toujours une bonne réponse.",
      winners: people((x) => x.bestMs === fast),
    },
  ];
}

function events(r: Room) {
  const before = ranks(r, r.i),
    after = ranks(r, r.i + 1);
  const correct = after.filter((x) => x.gain);
  const notices: string[] = [];
  const leader = after.filter(
    (x) => r.i && x.rank === 1 && before.find((y) => y.id === x.id)!.rank > 1,
  );
  if (leader.length === 1)
    notices.push("♛ " + leader[0].name + " prend la tête !");
  else if (leader.length) notices.push("♛ Nouvelle égalité en tête !");
  const gained = after
    .map((x) => ({
      ...x,
      diff: before.find((y) => y.id === x.id)!.rank - x.rank,
    }))
    .sort((a, b) => b.diff - a.diff)[0];
  const run = correct.slice().sort((a, b) => b.streak - a.streak)[0];
  if (run?.streak >= 3)
    notices.push(
      run.name +
        " • " +
        run.streak +
        " bonnes réponses de suite ! " +
        (run.streak === 12
          ? "Sans faute !"
          : run.streak >= 8
            ? "Légendaire !"
            : run.streak >= 5
              ? "Inarrêtable !"
              : run.streak === 4
                ? "Quelle série !"
                : "En feu !"),
    );
  if (gained?.diff >= 3)
    notices.push("↗ " + gained.name + " gagne " + gained.diff + " places !");
  if (!correct.length)
    notices.push("Celle-là, personne ne l’avait vue venir !");
  else if (correct.length === after.length && after.length > 1)
    notices.push("Tout le monde a trouvé !");
  else if (correct.length === 1 && after.length > 1)
    notices.push(
      correct[0].name + " a trouvé la seule bonne réponse du groupe !",
    );
  const fastest = correct.sort(
    (a, b) => r.rounds[r.i].answers[a.id].ms - r.rounds[r.i].answers[b.id].ms,
  )[0];
  if (fastest && r.rounds[r.i].answers[fastest.id].ms < 2000)
    notices.push(fastest.name + " a vu juste en moins de 2 secondes !");
  return notices.slice(0, 2);
}
