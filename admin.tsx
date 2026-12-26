import { History } from "./history";
import { EvidenceEditor } from "./proof";
import { useEffect, useState } from "react";
import { type View, type Bank, type Q, validate, norm } from "./model";
import { api, op } from "./api";
import { parse, preview, fields } from "./import";
import { config as c, readingSeconds, suggestedSeconds } from "./config";
import { testSound } from "./sound";
import { QRCodeSVG } from "qrcode.react";
import { Avatar, gallery } from "./art";
export function Admin({ room }: { room?: View }) {
  const [uploading, setUploading] = useState(false);
  const [b, B] = useState<Bank>(),
    [rev, R] = useState(0),
    [filter, F] = useState(""),
    [search, S] = useState(""),
    [draft, D] = useState<Q>(),
    [csv, C] = useState(""),
    [map, M] = useState(fields),
    [speed, H] = useState(true),
    [size, Z] = useState(40),
    [width, W] = useState(320);
  async function load() {
    const x = await api("admin");
    B(x.bank);
    R(x.revision);
  }
  useEffect(() => {
    void load();
  }, []);
  async function save(bank: Bank) {
    try {
      validate(bank);
      await api("save", { bank, revision: rev });
      await load();
      D(undefined);
      C("");
    } catch (e) {
      alert(e);
    }
  }
  if (!b) return <>Chargement…</>;
  const bank = b,
    people = b.people,
    questions = b.questions,
    ready = questions.filter((q) => q.active).length;
  const person = (id: string) => people.find((p) => p.id === id)?.firstName;
  function write(q: Q) {
    void save({
      ...bank,
      questions: questions.some((x) => x.id === q.id)
        ? questions.map((x) => (x.id === q.id ? q : x))
        : [...questions, q],
    });
  }
  async function open(solo: boolean) {
    try {
      if (!room) await api("create", { solo, speed });
      location.href = "/host";
    } catch (e) {
      alert(e);
    }
  }
  const report = csv ? preview(b, csv, map) : null;
  const q = draft;
  return (
    <main className="admin">
      <h1>{c.title}</h1>
      <nav className="row">
        <History admin />
        <a href="#people">Personnes</a>
        <a href="#questions">Questions</a>
        <a href="#prep">Préparer la soirée</a>
        <button
          className="ghost"
          onClick={async () => {
            await api("logout");
            location.reload();
          }}
        >
          Déconnexion
        </button>
      </nav>
      <section id="people">
        <h2>Personnes</h2>
        <button
          onClick={() => {
            const firstName = prompt("Prénom distinct");
            if (firstName)
              save({ ...b, people: [...people, { firstName, id: op() }] });
          }}
        >
          Ajouter un prénom
        </button>
        {people.map((x) => {
          const n = questions.filter((y) => y.choices.includes(x.id)).length;
          return (
            <div className="row line" key={x.id}>
              {x.firstName} · {n} questions{" "}
              <button
                className="ghost"
                onClick={() => {
                  const firstName = prompt("Prénom", x.firstName);
                  if (firstName)
                    save({
                      ...b,
                      people: people.map((y) =>
                        y === x ? { ...x, firstName } : y,
                      ),
                    });
                }}
              >
                Renommer
              </button>
              <button
                className="ghost"
                disabled={!!n}
                onClick={() =>
                  save({
                    ...b,
                    people: people.map((y) =>
                      y === x ? { ...x, archived: !x.archived } : y,
                    ),
                  })
                }
              >
                {x.archived ? "Restaurer" : "Archiver"}
              </button>
            </div>
          );
        })}
      </section>
      <section id="questions">
        <h2>Questions</h2>
        <div className="row">
          <input placeholder="Rechercher" onChange={(e) => S(e.target.value)} />
          <select onChange={(e) => F(e.target.value)}>
            <option value="">Tous les prénoms</option>
            {people.map((x) => (
              <option key={x.id} value={x.id}>
                {x.firstName}
              </option>
            ))}
          </select>
          <button
            onClick={() =>
              D({
                id: op(),
                choices: ["", ""],
                text: "",
                correctId: "",
                active: true,
                seconds: c.seconds,
              })
            }
          >
            Créer
          </button>
        </div>
        {q && (
          <section>
            <textarea
              placeholder="Question"
              maxLength={c.maxText}
              rows={5}
              value={q.text}
              onChange={(e) =>
                D({
                  ...q,
                  text: e.target.value,
                  seconds:
                    q.seconds === suggestedSeconds(q.text)
                      ? suggestedSeconds(e.target.value)
                      : q.seconds,
                })
              }
            />
            <div>
              {q.text.length} / {c.maxText} caractères · Lecture avant les choix{" "}
              <select
                value={q.reading ?? 0}
                onChange={(e) =>
                  D({ ...q, reading: +e.target.value || undefined })
                }
              >
                <option value={0}>Auto · {readingSeconds(q.text)} s</option>
                {Array.from({ length: 58 }, (_, j) => (
                  <option key={j} value={j + 3}>
                    {j + 3} s
                  </option>
                ))}
              </select>
            </div>
            <div className="row">
              <select
                value={q.choices.length}
                onChange={(e) => {
                  const choices = [...q.choices, "", "", "", ""].slice(
                    0,
                    +e.target.value,
                  );
                  D({
                    ...q,
                    choices,
                    correctId: choices.includes(q.correctId) ? q.correctId : "",
                  });
                }}
              >
                {!q.choices.length && <option value="0">Choisir</option>}
                <option value="2">2 choix</option>
                <option value="4">4 choix</option>
              </select>
              <select
                aria-label="Temps de réponse"
                value={q.seconds}
                onChange={(e) => D({ ...q, seconds: +e.target.value })}
              >
                {c.durations.map((s) => (
                  <option key={s} value={s}>
                    Réponse · {s} s
                  </option>
                ))}
              </select>
            </div>
            Cochez la bonne réponse
            {q.choices.map((id, j) => (
              <div key={j} className="row">
                <input
                  type="radio"
                  name="solution"
                  disabled={!id}
                  checked={!!id && id === q.correctId}
                  onChange={() => D({ ...q, correctId: id })}
                />
                <select
                  value={id}
                  onChange={(e) =>
                    D({
                      ...q,
                      choices: q.choices.map((x, k) =>
                        k === j ? e.target.value : x,
                      ),
                      correctId: id === q.correctId ? "" : q.correctId,
                    })
                  }
                >
                  <option value="">Prénom</option>
                  {people
                    .filter((x) => !x.archived)
                    .map((x) => (
                      <option
                        key={x.id}
                        disabled={x.id !== id && q.choices.includes(x.id)}
                        value={x.id}
                      >
                        {x.firstName}
                      </option>
                    ))}
                </select>
              </div>
            ))}
            <textarea
              placeholder="Anecdote"
              maxLength={c.maxText}
              value={q.note || ""}
              onChange={(e) => D({ ...q, note: e.target.value })}
            />
            <EvidenceEditor
              key={q.id}
              ids={q.media ?? []}
              busy={setUploading}
              change={(media) =>
                D((current) =>
                  current?.id === q.id ? { ...current, media } : current,
                )
              }
            />
            <label>
              <input
                type="checkbox"
                checked={q.active}
                onChange={(e) => D({ ...q, active: e.target.checked })}
              />
              Publiée
            </label>
            <button
              className="ghost"
              onClick={() => W(width === 320 ? 900 : 320)}
            >
              Aperçu {width === 320 ? "mobile" : "TV"} · basculer
            </button>
            <div style={{ maxWidth: width }}>
              {q.text}
              <div className="preview">
                {q.choices.map((id, j) => (
                  <b key={j} className={"c" + j}>
                    {person(id)}
                  </b>
                ))}
              </div>
            </div>
            {(q.text.length > 95 ||
              q.choices.some((id) => (person(id)?.length || 0) > 12)) &&
              "Texte long, vérifier le retour à la ligne"}
            <button
              disabled={uploading}
              onClick={() => write({ ...q, demo: false })}
            >
              Enregistrer
            </button>
            <button className="ghost" onClick={() => D(undefined)}>
              Annuler
            </button>
          </section>
        )}
        {questions.map(
          (x, i) =>
            norm(x.text).includes(norm(search)) &&
            (!filter || x.choices.includes(filter)) && (
              <div className="row line" key={x.id}>
                {i + 1}.{" "}
                {x.media?.length ? "[" + x.media.length + " preuve(s)] " : ""}
                {x.text} · {x.active ? person(x.correctId) : "Brouillon"}
                <button
                  className="ghost"
                  onClick={() => {
                    D(x);
                    location.hash = "";
                    location.hash = "questions";
                  }}
                >
                  Modifier
                </button>
                <button
                  className="ghost"
                  onClick={() => write({ ...x, active: !x.active })}
                >
                  {x.active ? "Dépublier" : "Publier"}
                </button>
              </div>
            ),
        )}
      </section>
      <section id="prep">
        <h2>Préparer la soirée</h2>
        {ready} prêtes • 12 tirées par partie{" "}
        {ready < 12 &&
          "Il manque " +
            (12 - ready) +
            " question" +
            (12 - ready === 1 ? "" : "s") +
            " pour jouer"}
        {questions.some((x) => x.demo && x.active) && (
          <button
            onClick={() =>
              save({
                ...b,
                questions: questions.map((x) =>
                  x.demo ? { ...x, active: false } : x,
                ),
              })
            }
          >
            Exemples fictifs actifs · tout dépublier
          </button>
        )}
        <div className="row">
          <a href="/modele.csv" download>
            Modèle CSV
          </a>
          <a
            download="banque.json"
            href={
              "data:application/json;charset=utf-8," +
              encodeURIComponent(JSON.stringify(b, null, 2))
            }
          >
            Sauvegarde JSON
          </a>
        </div>
        Importer un CSV ou restaurer une sauvegarde JSON
        <input
          type="file"
          accept=".csv,.json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const t = await f.text();
            try {
              if (f.name.endsWith(".json")) {
                const data = JSON.parse(t);
                validate(data);
                if (
                  confirm(
                    "Remplacer toute la banque par cette sauvegarde de " +
                      data.questions.length +
                      " questions ?",
                  )
                )
                  await save(data);
              } else {
                C(t);
                M(fields.map((x) => (parse(t).data[0]?.includes(x) ? x : "")));
              }
            } catch (error) {
              alert(error);
            }
          }}
        />
        {report && (
          <>
            <div className="row">
              {fields.map((h, j) => (
                <label key={h}>
                  {h}{" "}
                  <select
                    value={map[j]}
                    onChange={(e) =>
                      M(map.map((x, k) => (k === j ? e.target.value : x)))
                    }
                  >
                    <option value="">Ignorer</option>
                    {parse(csv).data[0]?.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <pre>{report.log.join("\n")}</pre>
            <button
              disabled={!!report.errors}
              onClick={() => save(report.result)}
            >
              Valider tout le lot et les nouveaux prénoms
            </button>
          </>
        )}
        <QRCodeSVG
          value={location.origin + "/play"}
          size={192}
          marginSize={4}
        />
        {location.origin}/play
        <button onClick={testSound}>Tester le son</button>
        {!room && (
          <label>
            <input type="checkbox" checked={speed} onChange={() => H(!speed)} />
            Points de base selon la rapidité
          </label>
        )}
        <div className="row">
          {!room && <button onClick={() => open(true)}>Répétition solo</button>}
          <button onClick={() => open(false)}>
            {room ? "Retour au salon" : "Ouvrir le salon"}
          </button>
        </div>
        {room?.seats.map((s) => (
          <button
            key={s.id}
            className="ghost"
            onClick={async () =>
              alert(
                "Code privé à usage unique " +
                  (await api("issue", { id: s.id })).recovery,
              )
            }
          >
            Reprise pour {s.name}
          </button>
        ))}
        <details>
          <summary>Galerie</summary>
          {[40, 80, 160].map((n) => (
            <button key={n} onClick={() => Z(n)}>
              {n} px
            </button>
          ))}
          <div>
            {gallery.map((x) => (
              <Avatar key={x.id} id={x.id} size={size} />
            ))}
          </div>
        </details>
      </section>
    </main>
  );
}
