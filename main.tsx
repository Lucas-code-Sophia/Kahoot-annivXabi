import { Alert, Exhibit, useProofs } from "./proof";
import { BonusIntro } from "./bonus";
import React, { useEffect, useState, useRef } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { QRCodeSVG } from "qrcode.react";
import "@fontsource-variable/inter";
import "@fontsource-variable/fredoka";
import "./style.css";
import { Avatar, Logo, Sky, gallery } from "./art";
import { config as c } from "./config";
import { api, host, op, now, sync, type Info } from "./api";
import type { View } from "./model";
import { stopMusic, music, testSound, unlock, volume, arrival } from "./sound";
import { Prize, Stories } from "./prizes";
import { Admin } from "./admin";
function Reading({ w, elapsed }: { w: View; elapsed: number }) {
  const offset = useRef(elapsed);
  return (
    <div className="reading">
      <span>Temps de lecture · {Math.round((w.end - w.at) / 1000)} s</span>
      <i
        style={{
          animationDuration: w.end - w.at + "ms",
          animationDelay: -offset.current + "ms",
        }}
      />
    </div>
  );
}
const previous = new Map<string, DOMRect>();
function Board({ w, elapsed }: { w: View; elapsed: number }) {
  const offset = useRef(elapsed);
  const ref = useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const rows = Array.from(ref.current!.children) as HTMLElement[];
    const positions = rows.map((node) => node.getBoundingClientRect());
    const old = new Map(previous);
    previous.clear();
    rows.forEach((node, i) => {
      const id = w.game + w.scores[i].id,
        rect = positions[i],
        from = old.get(id);
      previous.set(id, rect);
      if (!w.i || elapsed >= 1350 || document.body.classList.contains("still"))
        return;
      const dx = from ? from.left - rect.left : 0,
        dy = from
          ? from.top - rect.top
          : ref.current!.getBoundingClientRect().bottom - rect.top;
      const x = w.scores[i];
      if (x.rank === 1 && x.old > 1) {
        const crown = node.querySelector(".crown");
        const start = w.scores.findIndex((y) => y.old === 1);
        const previousLeader = start < 0 ? null : positions[start];
        const dyCrown = previousLeader ? previousLeader.top - rect.top : 50;
        const dxCrown = previousLeader ? previousLeader.left - rect.left : 0;
        crown?.animate(
          [
            { transform: "translate(" + dxCrown + "px," + dyCrown + "px)" },
            { transform: "translate(30px,-18px) scale(1.5) rotate(-15deg)" },
            { transform: "none" },
          ],
          {
            duration: 750,
            delay: 900 - elapsed,
            fill: "backwards",
            easing: "ease-out",
          },
        );
      }
      node.animate(
        [
          { transform: "translate(" + dx + "px," + dy + "px)" },
          { transform: "none" },
        ],
        { duration: 1350, delay: -elapsed, easing: "cubic-bezier(.2,.8,.2,1)" },
      );
    });
  }, [w.game, w.i]);
  return (
    <div
      ref={ref}
      className={"board " + (w.scores.length > 5 ? "extended" : "")}
    >
      {w.scores.map((x) => (
        <div
          key={x.id}
          className={
            (x.rank === 1 ? "winner " : "") +
            (w.i && x.old > x.rank ? "climbing" : "")
          }
          style={{ animationDelay: -Math.max(0, offset.current) + "ms" }}
        >
          <b>
            {x.rank === 1 ? (
              <span className="crown" aria-label="Premier">
                ♛
              </span>
            ) : (
              x.rank
            )}
          </b>
          <Avatar id={x.avatar} />
          <span>
            {x.name}
            {x.streak >= 3 && (
              <sup className="streak" title="Bonnes réponses de suite">
                🔥 {x.streak}
              </sup>
            )}
          </span>
          <small>{w.i > 0 && delta(x.old - x.rank)}</small>
          <em>+{x.gain}</em>
          <b>
            {Math.round(x.total - x.gain * Math.max(0, 1 - elapsed / 1450))}
          </b>
        </div>
      ))}
    </div>
  );
}
const Background = React.memo(Sky);
const admin = location.pathname === "/admin";
const labels: Record<string, string> = {
  LOBBY: "Salon",
  STARTING: "Départ",
  BONUS: "Question spéciale",
  READING: "Lecture",
  OPEN: "À vous de jouer",
  LOCKED: "Réponses closes",
  REVEAL: "Solution",
  ALERT: "Attention, on a les preuves !",
  PROOF: "Les preuves",
  LEADERBOARD: "Classement",
  PODIUM: "Podium",
  FINISHED: "Finale",
};
function SymbolIcon({ j }: { j: number }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width="1.25em"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      aria-hidden
    >
      {
        [
          <>
            <circle cx="16" cy="16" r="7" />
            {Array.from({ length: 8 }, (_, k) => (
              <path
                key={k}
                d="M16 2V5"
                transform={"rotate(" + 45 * k + " 16 16)"}
              />
            ))}
          </>,
          <path d="M18 3A13 13 0 1 0 29 20A13 13 0 0 1 18 3Z" />,
          <>
            <circle cx="11" cy="21" r="8" />
            <path d="M6 15L18 3M17 25L29 13M18 14L27 5" />
          </>,
          <>
            <circle cx="16" cy="16" r="10" />
            <ellipse
              cx="16"
              cy="16"
              rx="16"
              ry="5"
              transform="rotate(-27 16 16)"
            />
          </>,
        ][j]
      }
    </svg>
  );
}
const link = (code: string) => location.origin + "/join/" + code;
function setMotion(value: boolean) {
  document.body.classList.toggle("still", value);
  localStorage.still = String(+value);
}
setMotion(
  localStorage.still === "1" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches,
);
function App() {
  const [code, C] = useState(
      location.pathname.split("/")[2] || (host ? "" : localStorage.room) || "",
    ),
    [info, I] = useState<Info>(),
    [v, V] = useState<View>(),
    [login, L] = useState(false),
    [ready, R] = useState(false),
    [err, E] = useState(""),
    [offline, O] = useState(!navigator.onLine),
    [name, N] = useState(""),
    [avatar, A] = useState(0),
    [all, G] = useState(false),
    [edit, D] = useState(false),
    [busy, B] = useState(false),
    [muted, M] = useState(localStorage.mute === "1"),
    [enabled, U] = useState(false),
    [speed, S] = useState(true),
    [time, T] = useState(now),
    [pending, P] = useState(false);
  const cache = useProofs(host && !admin ? v?.media : undefined);
  const [level, setLevel] = useState(Number(localStorage.volume ?? c.volume));
  const ref = useRef<View | undefined>(undefined),
    lock = useRef(false),
    retry = useRef<{
      game: string;
      i: number;
      choice: string;
      op: string;
    } | null>(null);
  function accept(w?: View) {
    const old = ref.current;
    if (old && w && old.code === w.code && old.v > w.v) return;
    if (
      host &&
      old?.phase === "LOBBY" &&
      w &&
      w.seats.length > old.seats.length
    )
      arrival();
    if (host && old && !w) stopMusic();
    ref.current = w;
    V(w);
    R(true);
    O(false);
    T(now());
    if (w && !host) {
      localStorage.room = w.code;
      const me = w.seats.find((x) => x.id === w.me);
      if (me && !old) A(me.avatar);
    }
    if (w?.phase !== "LOBBY") D(false);
    if (w?.receipt || w?.phase !== "OPEN") {
      retry.current = null;
      P(false);
    }
    if (!w || w.phase === "LOBBY")
      navigator.serviceWorker
        ?.getRegistration()
        .then((r) => r?.waiting?.postMessage("activate"));
  }
  async function run(action: string, data: object = {}) {
    if (lock.current) return;
    lock.current = true;
    B(true);
    E("");
    try {
      const x = await api(action, { code, ...data });
      if (action === "create") {
        sound();
      }
      if (action === "login") {
        location.reload();
        return;
      }
      if (x.info) {
        I(x.info);
        A(gallery.find((g) => !x.info!.used.includes(g.id))?.id ?? 0);
      }
      if (action === "avatar") D(false);
      accept(x.view);
    } catch (e) {
      if (e instanceof TypeError || e instanceof DOMException) O(true);
      else {
        E((e as Error).message);
        retry.current = null;
        P(false);
      }
    } finally {
      lock.current = false;
      B(false);
    }
  }
  useEffect(() => {
    let dead = false,
      reading = false,
      dirty = false,
      delay = 300,
      until = 0,
      timer = 0;
    async function refresh() {
      if (dead || (!host && !ref.current && (!code || ready))) return;
      if (reading) {
        dirty = true;
        return;
      }
      reading = true;
      try {
        const x = await api(host || ref.current ? "state" : "find", {
          code: ref.current?.code || code,
        });
        if (dead) return;
        if (x.info) {
          I(x.info);
          A(gallery.find((g) => !x.info!.used.includes(g.id))?.id ?? 0);
        }
        accept(x.view);
        delay = 300;
        until = 0;
        const a = retry.current,
          w = x.view;
        if (
          a &&
          w &&
          w.phase === "OPEN" &&
          !w.receipt &&
          a.i === w.i &&
          a.game === w.game &&
          !lock.current
        )
          void run("vote", { ...a, code: w.code });
      } catch (e) {
        const msg = (e as Error).message;
        if (msg === "Connexion requise") L(true);
        else if (msg.startsWith("Salon fermé") || msg === "Session perdue") {
          E(msg);
          delete localStorage.room;
          accept();
          I(undefined);
          C("");
        } else {
          O(true);
          until = now() + Math.min(5000, delay * (1 + Math.random()));
          delay = Math.min(5000, delay * 2);
        }
      } finally {
        reading = false;
        if (dirty) {
          dirty = false;
          void refresh();
        }
      }
    }
    function wake() {
      if (navigator.onLine) O(false);
      void sync().catch(() => O(true));
      void refresh();
    }
    wake();
    if (!host && !code) R(true);
    if (!host && !ref.current && (!code || ready)) {
      const online = () => O(false),
        lost = () => O(true);
      window.addEventListener("online", online);
      window.addEventListener("offline", lost);
      return () => {
        dead = true;
        window.removeEventListener("online", online);
        window.removeEventListener("offline", lost);
      };
    }
    const live = new EventSource("/api/live");
    live.onmessage = (e) => {
      if (e.data !== "refresh" && ref.current) {
        const x = JSON.parse(e.data),
          old = ref.current;
        if (
          old.phase === "READING" &&
          old.game === x.game &&
          old.i === x.i &&
          x.choices &&
          old.end === x.at
        ) {
          accept({
            ...old,
            phase: "OPEN",
            at: x.at,
            end: x.end,
            choices: x.choices,
            received: 0,
            v: x.v,
          });
          return;
        }
        if (old.phase === "OPEN" && x.at === old.at) {
          if (host && x.v > old.v)
            accept({ ...old, v: x.v, received: x.received });
          return;
        }
      }
      if (host || ref.current) {
        clearTimeout(timer);
        timer = window.setTimeout(refresh, 18);
      }
    };
    live.onopen = () => {
      if (ref.current) void refresh();
    };
    let last = now();
    const tick = setInterval(() => {
      const t = now(),
        w = ref.current;
      if (w && (w.phase === "OPEN" || w.phase === "STARTING"))
        T((old) =>
          Math.ceil((w.end - old) / 1000) === Math.ceil((w.end - t) / 1000)
            ? old
            : t,
        );
      else if (
        w &&
        ((host && w.phase === "PODIUM") ||
          (w.phase === "LEADERBOARD" && t - w.at < 1600))
      )
        T(t);
      if (host && !admin && w) music(w, t - w.at, w.end - t);
      if (
        t >= until &&
        (t - last > 4500 ||
          until ||
          (w?.end &&
            t >= w.end + (live.readyState === 1 ? 70 : 0) &&
            t - last > 120))
      ) {
        last = t;
        void refresh();
      }
    }, 40);
    const lost = () => O(true);
    window.addEventListener("offline", lost);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      dead = true;
      window.removeEventListener("offline", lost);
      clearInterval(tick);
      live.close();
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, [!!v, ready]);
  const p = v?.phase || "",
    left = Math.max(0, (v?.end || 0) - time),
    elapsed = time - (v?.at || 0),
    sec = Math.ceil(left / 1000);
  function sound() {
    unlock()
      .then(() => U(true))
      .catch(() => U(false));
  }
  function mute() {
    localStorage.mute = muted ? "0" : "1";
    M(!muted);
    volume();
    sound();
  }
  function full() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  }
  const primary = v
    ? (
        {
          LOBBY:
            "Démarrer avec " +
            v.seats.length +
            " joueur" +
            (v.seats.length > 1 ? "s" : ""),
          OPEN: "Clôturer",
          PROOF: v.i === 11 ? "Ouvrir le podium" : "Voir les scores",
          REVEAL: v.i === 11 ? "Ouvrir le podium" : "Voir les scores",
          LEADERBOARD: "Question suivante",
          PODIUM: "Passer l’animation",
          FINISHED: "Rejouer",
        } as Record<string, string>
      )[p]
    : "Ouvrir le salon";
  function next() {
    if (!host || busy || !primary) return;
    sound();
    if (!v) return void run("create", { speed });
    if (p === "FINISHED" && v.ceremony) {
      void run("ceremony", {
        code: v.code,
        v: v.v,
        game: v.game,
        index: (v.ceremony + 1) % 4,
        op: op(),
      });
      return;
    }
    if (p === "OPEN" && !confirm("Clôturer les réponses maintenant ?")) return;
    void run("next", {
      phase: p,
      game: v.game,
      i: v.i,
      op: op(),
      code: v.code,
    });
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        !host ||
        admin ||
        login ||
        !ready ||
        e.repeat ||
        e.target instanceof HTMLVideoElement ||
        e.target instanceof HTMLInputElement ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey
      )
        return;
      if (
        ["Space", "ArrowRight"].includes(e.code) &&
        ["LOBBY", "REVEAL", "LEADERBOARD", "FINISHED"].includes(p)
      ) {
        e.preventDefault();
        next();
      }
      if (e.code === "KeyM") mute();
      if (e.code === "KeyF") full();
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  function vote(choice: string) {
    if (
      host ||
      !v ||
      p !== "OPEN" ||
      now() >= v.end ||
      retry.current ||
      v.receipt ||
      offline
    )
      return;
    const a = { choice, i: v.i, game: v.game, op: op() };
    retry.current = a;
    flushSync(() => P(true));
    if (navigator.maxTouchPoints) navigator.vibrate?.(20);
    void run("vote", a);
  }
  function entry() {
    if (login)
      return (
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            void run("login", {
              password: new FormData(e.currentTarget).get("password"),
            });
          }}
        >
          <h2>Accès organisateur</h2>
          <input
            name="password"
            type="password"
            placeholder="Mot de passe"
            required
          />
          <button>Connexion</button>
        </form>
      );
    if (!ready) return <h2>Connexion…</h2>;
    if (host)
      return (
        <div className="card">
          <h2>Tout est prêt ?</h2>
          <label>
            <input type="checkbox" checked={speed} onChange={() => S(!speed)} />{" "}
            Points de base selon la rapidité
          </label>
          <button
            className="ghost"
            onClick={() => {
              sound();
              testSound();
            }}
          >
            ♫ Tester le son
          </button>
          <button disabled={busy} onClick={next}>
            {primary} →
          </button>
          <a href="/admin">Préparer la soirée</a>
        </div>
      );
    if (!info && !v)
      return (
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            void run("find");
          }}
        >
          <label htmlFor="pin">Code du salon</label>
          <input
            id="pin"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            placeholder="000000"
            value={code}
            onChange={(e) => C(e.target.value.replace(/\D/g, ""))}
          />
          <button disabled={busy}>
            Rejoindre <span>→</span>
          </button>
        </form>
      );
    const blocked = !v && (info?.full || info?.phase !== "LOBBY");
    return (
      <form
        className="card wide"
        onSubmit={(e) => {
          e.preventDefault();
          void run(v ? "avatar" : "join", { name, avatar });
        }}
      >
        <strong>Salon {code}</strong>
        {blocked ? (
          <p>
            {info?.full
              ? "Salon complet"
              : "Partie commencée. Reviens à la prochaine."}
          </p>
        ) : (
          <>
            {!v && (
              <input
                aria-label="Pseudo"
                placeholder="Ton pseudo"
                required
                maxLength={18}
                value={name}
                onChange={(e) => N(e.target.value)}
              />
            )}
            <div className="row">
              Ton personnage{" "}
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  G(true);
                  A(Math.floor(Math.random() * 24));
                }}
              >
                ⚄ Hasard
              </button>
            </div>
            <div className="gallery">
              {gallery.slice(0, all ? 24 : Math.max(6, avatar + 1)).map((x) => (
                <button
                  type="button"
                  key={x.id}
                  aria-pressed={avatar === x.id}
                  onClick={() => A(x.id)}
                >
                  <Avatar id={x.id} />
                </button>
              ))}
            </div>
            <button type="button" className="ghost" onClick={() => G(!all)}>
              {all ? "Réduire" : "Voir les 24 personnages"}
            </button>
            <button disabled={busy}>
              {v ? "Valider" : "Entrer dans le salon"}
            </button>
          </>
        )}
        {!v && (
          <>
            <button
              type="button"
              className="ghost"
              onClick={() =>
                run("recover", { key: prompt("Code privé fourni par l’hôte") })
              }
            >
              Reprendre ma place
            </button>
            <button type="button" className="link" onClick={() => I(undefined)}>
              Changer de salon
            </button>
          </>
        )}
      </form>
    );
  }
  function stage(w: View) {
    const me = w.seats.find((s) => s.id === w.me),
      mine = w.personal,
      solution = w.choices.find((x) => x.id === w.correct)?.label,
      chosen = w.choices.find((x) => x.id === w.receipt)?.label;
    if (p === "ALERT") return <Alert elapsed={elapsed} />;
    if (p === "PROOF")
      return host && w.media ? (
        <Exhibit ids={w.media} cache={cache} muted={muted} level={level} />
      ) : (
        <div className="watchProof">
          <div aria-hidden>👀</div>
          <h1>Regarde le grand écran !</h1>
          <p>Les preuves sont de sortie…</p>
        </div>
      );
    if (p === "BONUS") return <BonusIntro w={w} elapsed={elapsed} />;
    const badge = (
      <div className="badge">
        Question {w.i + 1} sur 12
        {w.bonus && (
          <span className={"bonusTag " + w.bonus}>
            {w.bonus === "double" ? "Tous ×2" : "Éclair ×2"}
          </span>
        )}
      </div>
    );
    if (p === "FINISHED" && w.ceremony) return <Prize w={w} />;
    if (p === "LOBBY")
      return host ? (
        <div className="lobby">
          <section>
            <h2>À vous de jouer !</h2>
            <QRCodeSVG value={link(w.code)} marginSize={4} size={350} />
            <p>{location.host}/play</p>
            <div className="pin">{w.code}</div>
          </section>
          <section>
            <h2>
              {w.seats.length} / {w.limit} joueurs
            </h2>
            <div className={"players " + (w.seats.length <= 5 ? "few" : "")}>
              {w.seats.map((s, i) => (
                <div key={s.id}>
                  <div
                    style={{
                      filter:
                        "drop-shadow(0 2px 0 hsl(" + i * 137 + " 95% 73%))",
                    }}
                  >
                    <Avatar id={s.avatar} />
                  </div>
                  {s.name}
                </div>
              ))}
            </div>
            {!w.seats.length && (
              <>
                <Avatar id={7} size="22%" />
                <p>En attendant les invités…</p>
              </>
            )}
          </section>
        </div>
      ) : (
        <>
          <Avatar id={me!.avatar} size="min(48vw,220px)" />
          <h1>{me!.name}</h1>
          <h2>Tu es dans la partie</h2>
          <p>
            {w.seats.length} au salon • {w.code}
          </p>
          <button className="ghost" onClick={() => D(true)}>
            Changer de personnage
          </button>
        </>
      );
    if (p === "STARTING")
      return (
        <div className="ring">
          {host &&
            w.seats.map((s, i) => (
              <div
                key={s.id}
                style={{
                  transform:
                    "rotate(" +
                    (360 * i) / w.seats.length +
                    "deg) translateY(-30vh) rotate(" +
                    (-360 * i) / w.seats.length +
                    "deg)",
                }}
              >
                <Avatar id={s.avatar} />
              </div>
            ))}
          <h1 key={sec}>{sec || 1}</h1>
        </div>
      );
    if (p === "READING" || p === "OPEN")
      return (
        <>
          {badge}
          <h1
            className={
              "question " +
              (w.text!.length > 360
                ? "epic"
                : w.text!.length > 140
                  ? "story"
                  : w.text!.length > 80
                    ? "long"
                    : "")
            }
            tabIndex={w.text!.length > 140 ? 0 : undefined}
          >
            {w.text}
          </h1>
          {p === "OPEN" ? (
            <>
              <div className="row stats">
                <strong className={"timer " + (sec <= 5 ? "urgent" : "")}>
                  {sec}
                </strong>
                {host
                  ? w.received + " sur " + w.seats.length + " ont répondu"
                  : pending
                    ? "Envoi…"
                    : chosen
                      ? "✓ Réponse enregistrée • " + chosen
                      : "Choisis un prénom"}
              </div>
              <div className={"choices n" + w.choices.length}>
                {w.choices.map((x, j) => (
                  <button
                    key={x.id}
                    style={{
                      fontSize: x.label.length > 12 ? "0.72em" : undefined,
                    }}
                    disabled={host || !!chosen || pending || !left || offline}
                    className={"c" + j + (chosen === x.label ? " chosen" : "")}
                    onPointerDown={(e) => {
                      if (e.isPrimary && e.button === 0) vote(x.id);
                    }}
                    onClick={(e) => {
                      if (!e.detail) vote(x.id);
                    }}
                  >
                    <small>
                      {"ABCD"[j]} <SymbolIcon j={j} />
                    </small>
                    {x.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <Reading w={w} elapsed={elapsed} />
          )}
        </>
      );
    if (p === "LOCKED")
      return (
        <>
          <h2>Réponses closes</h2>
          {!host && w.receipt && (
            <p className="chosen">✓ Réponse enregistrée • {chosen}</p>
          )}
        </>
      );
    if (p === "REVEAL")
      return (
        <>
          {w.bonus ? (
            <div className={"bonusResult " + w.bonus} role="status">
              <b>×2</b>
              <span>
                {w.doubled
                  ? "Bravo ! " + w.gain! / 2 + " × 2 = " + w.gain + " points"
                  : w.bonus === "sprint"
                    ? w.fastest
                      ? w.fastest + " décroche le double !"
                      : "Personne ne décroche le double !"
                    : w.choices.some((c) => c.id === w.correct && c.count)
                      ? "Points doublés pour chaque bonne réponse !"
                      : "Aucune bonne réponse cette fois !"}
              </span>
            </div>
          ) : (
            badge
          )}
          {host ? (
            <>
              <h2 className="solution">
                <span>✓</span> {solution} • Bonne réponse
              </h2>
              <div className="bars">
                {w.choices.map((x, j) => (
                  <div
                    key={x.id}
                    className={x.id === w.correct ? "ok" : "other"}
                  >
                    <span>{x.label}</span>
                    <div>
                      <i
                        className={"c" + j}
                        style={{
                          transform:
                            "scaleX(" +
                            (x.count || 0) / (w.received || 1) +
                            ")",
                          animationDelay: 740 + 50 * j - elapsed + "ms",
                        }}
                      />
                    </div>
                    {x.count}
                  </div>
                ))}
              </div>
              <strong>
                {!w.received ? "Personne n’a répondu • " : ""}Hors délai ·{" "}
                {w.seats.length - w.received}
              </strong>
            </>
          ) : (
            <>
              <h1>
                {w.gain
                  ? "Bien vu ! +" + w.gain
                  : chosen
                    ? "C’était " + solution
                    : "Temps écoulé"}
              </h1>
              <p>Ton choix · {chosen || "—"}</p>
              <h2>✓ {solution}</h2>
              <p className="total">{w.total} points</p>
            </>
          )}
          {w.note && <p className="note">{w.note}</p>}
        </>
      );
    if (!host)
      return mine ? (
        <>
          {p === "FINISHED" ? (
            <h2>{mine.hits} bonnes réponses sur 12</h2>
          ) : (
            badge
          )}
          <Avatar id={mine.avatar} size="140px" />
          {mine.streak >= 3 && (
            <strong className="streak">
              🔥 {mine.streak} bonnes réponses de suite !
            </strong>
          )}
          {p === "FINISHED" &&
            w.awards
              .filter((x) => x.winners.some((y) => y.id === mine.id))
              .map((x) => (
                <span className="ownAward" key={x.title}>
                  {x.title}
                </span>
              ))}
          <h1>
            {mine.rank === 1 ? "1er" : mine.rank + "e"} sur {w.seats.length}
          </h1>
          <h2>
            {mine.total} points {w.i > 0 && delta(mine.old - mine.rank)}
          </h2>
          <p>
            {p === "FINISHED"
              ? "En attente de la revanche…"
              : mine.rank > 1
                ? mine.gap + " pts de la place supérieure"
                : "En tête !"}
          </p>
        </>
      ) : (
        <h2>Regarde le grand écran !</h2>
      );
    if (p === "LEADERBOARD")
      return (
        <>
          {badge}
          <h2>Classement</h2>
          <Board w={w} elapsed={elapsed} />
          <Stories w={w} />
        </>
      );
    const steps = [...new Set(w.scores.map((x) => x.rank))].reverse();
    return (
      <>
        <h2 className="podium-title">Le podium</h2>
        <div className={"podium " + (w.scores.length > 5 ? "many" : "")}>
          {steps.map((rank, j) => (
            <section
              key={rank}
              data-rank={rank}
              data-lit={p === "FINISHED" || elapsed >= [800, 2300, 4300][j]}
              style={{
                order: rank === 1 ? 2 : rank === 2 ? 1 : 3,
                visibility:
                  p === "FINISHED" || elapsed >= [800, 2300, 4300][j]
                    ? "visible"
                    : "hidden",
                opacity:
                  p === "FINISHED" || elapsed >= [800, 2300, 4300][j] ? 1 : 0,
              }}
            >
              <h2>
                {rank === 1 ? "♛ " : ""}
                {rank}
              </h2>
              {w.scores
                .filter((x) => x.rank === rank)
                .map((x) => (
                  <div key={x.id}>
                    <Avatar id={x.avatar} />
                    <strong>{x.name}</strong> · {x.total}
                  </div>
                ))}
            </section>
          ))}
        </div>
        {p === "FINISHED" && <Stories w={w} />}
        {p === "PODIUM" && left <= 2600 && left > 100 && (
          <div className="rain">
            {Array.from({ length: 80 }, (_, i) => (
              <i
                key={i}
                className={"c" + (i % 4)}
                style={{
                  left: ((i * 37) % 100) + "%",
                  animationDelay: (i % 11) * 0.06 + "s",
                }}
              />
            ))}
          </div>
        )}
      </>
    );
  }
  return (
    <>
      <Background />
      <div role="status" className="sr">
        {labels[p]} {v?.receipt ? "Réponse enregistrée" : ""}
      </div>
      {(offline || err) && (
        <button className="error" onClick={() => E("")}>
          {offline ? "Reconnexion…" : err}
        </button>
      )}
      {admin && !login && ready ? (
        <Admin room={v} />
      ) : !v || edit || login ? (
        <main className="start">
          {!edit && !info && (
            <div className="hero">
              <div className="tag">★　QUIZ EN DIRECT　★</div>
              <Logo />
              <div className="left">
                <Avatar id={0} />
              </div>
              <div className="right">
                <Avatar id={7} />
              </div>
            </div>
          )}
          {entry()}
          {!host && !info && !edit && <a href="/host">Animer une partie →</a>}
        </main>
      ) : (
        <main className={host ? "tv" : "mobile"}>
          <header>
            <Logo />
            {host ? (
              <>
                <button
                  className="ghost"
                  onClick={() => (enabled ? mute() : sound())}
                >
                  {!enabled ? "Activer le son" : muted ? "Muet" : "♫ Son"}
                </button>
                <input
                  aria-label="Volume"
                  type="range"
                  min="0"
                  max="1"
                  step=".01"
                  defaultValue={localStorage.volume ?? c.volume}
                  onChange={(e) => {
                    setLevel(+e.target.value);
                    localStorage.volume = e.target.value;
                    volume();
                  }}
                />
                <button className="ghost" onClick={full}>
                  ⛶ Plein écran
                </button>
              </>
            ) : null}
            <button
              className="ghost"
              onClick={() =>
                setMotion(!document.body.classList.contains("still"))
              }
            >
              Mouvement
            </button>
          </header>
          <article key={v.game + (p === "FINISHED" ? "PODIUM" : p) + v.i}>
            {stage(v)}
          </article>
          {host && (
            <footer>
              <span>● En direct</span>
              {p === "REVEAL" && !!v.media?.length && (
                <button
                  className="showProof"
                  disabled={busy}
                  onClick={() => {
                    sound();
                    void run("proof", {
                      phase: p,
                      code: v.code,
                      game: v.game,
                      i: v.i,
                      op: op(),
                    });
                  }}
                >
                  Dévoiler la preuve
                </button>
              )}
              {p === "FINISHED" && (
                <button
                  className="prizeButton"
                  disabled={busy}
                  onClick={() => {
                    sound();
                    void run("ceremony", {
                      code: v.code,
                      v: v.v,
                      game: v.game,
                      index: (v.ceremony + 1) % 4,
                      op: op(),
                    });
                  }}
                >
                  {
                    [
                      "Les distinctions",
                      "Prix suivant",
                      "Dernier prix",
                      "Retour au podium",
                    ][v.ceremony]
                  }{" "}
                  →
                </button>
              )}
              {primary && (
                <button
                  className={p === "FINISHED" ? "ghost" : ""}
                  disabled={busy || (p === "LOBBY" && !v.seats.length)}
                  onClick={() => {
                    if (p === "FINISHED" && v.ceremony)
                      void run("next", {
                        phase: p,
                        game: v.game,
                        i: v.i,
                        op: op(),
                        code: v.code,
                      });
                    else next();
                  }}
                >
                  {primary} →
                </button>
              )}
              <button
                className="ghost"
                onClick={() =>
                  confirm("Fermer et effacer le salon ?") &&
                  run("close", { code: v.code, confirm: true })
                }
              >
                Fermer
              </button>
            </footer>
          )}
        </main>
      )}
    </>
  );
}
function delta(n: number) {
  return n ? (n > 0 ? "▲ " : "▼ ") + Math.abs(n) : "–";
}
createRoot(document.getElementById("root")!).render(<App />);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");

// Retirer les effets de fond coûteux si le navigateur peine à dessiner.
let frameStart = 0,
  frames = 0;
function sampleFrames(t: number) {
  if (!frameStart || document.hidden) {
    frameStart = t;
    frames = 0;
  }
  frames++;
  if (t - frameStart < 1800) requestAnimationFrame(sampleFrames);
  else if (frames < 48) document.body.classList.add("light");
}
if (!document.body.classList.contains("still"))
  requestAnimationFrame(sampleFrames);
