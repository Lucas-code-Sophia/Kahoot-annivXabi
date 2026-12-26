import { useRef, useState } from "react";
import { api } from "./api";
import { Avatar } from "./art";
import { norm } from "./model";
type Score = {
  name: string;
  avatar: number;
  rank: number;
  hits: number;
  total: number;
};
export type Result = {
  game: string;
  finished: number;
  scores: Score[];
  prizes: { title: string; names: string[] }[];
  solo: boolean;
};
const medal = (r: number) => ["", "🥇", "🥈", "🥉"][r] || r + ".";
const date = (t: number) =>
  new Date(t).toLocaleString("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Paris",
  });
export function History({ admin = false }: { admin?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [games, set] = useState<Result[]>([]),
    [general, G] = useState(false),
    [status, S] = useState("");
  async function load(game?: string) {
    if (
      game &&
      !confirm(
        "Supprimer définitivement cette partie et ses points du classement général ?",
      )
    )
      return;
    S("Chargement…");
    try {
      const x = await api(game ? "deleteResult" : "history", {
        game,
        confirm: !!game,
      });
      set(x.history);
      S("");
    } catch {
      S("Impossible de charger les résultats. Ferme et réessaie.");
    }
  }
  const totals = new Map<
    string,
    {
      name: string;
      avatar: number;
      points: number;
      games: number;
      wins: number;
      tops: number;
    }
  >();
  for (const g of games)
    if (!g.solo)
      for (const x of g.scores) {
        const key = norm(x.name),
          p = totals.get(key) ?? {
            name: x.name,
            avatar: x.avatar,
            points: 0,
            games: 0,
            wins: 0,
            tops: 0,
          };
        p.points += x.total;
        p.games++;
        if (x.rank === 1) p.wins++;
        if (x.rank <= 3) p.tops++;
        totals.set(key, p);
      }
  const sorted = [...totals.values()].sort((a, b) => b.points - a.points);
  function row(x: Score) {
    return (
      <div className="resultLine" key={x.name}>
        <b>{medal(x.rank)}</b>
        <Avatar id={x.avatar} size="34px" />
        <strong>{x.name}</strong>
        <span>{x.hits}/12</span>
        <b>{x.total} pts</b>
      </div>
    );
  }
  return (
    <>
      <button
        className="ghost"
        onClick={() => {
          ref.current?.showModal();
          G(false);
          void load();
        }}
      >
        🏆 Historique
      </button>
      <dialog
        className="results"
        ref={ref}
        aria-label="Historique des parties"
        onClose={() => set([])}
      >
        <div className="row">
          <h2>Palmarès</h2>
          <button className="ghost" onClick={() => ref.current?.close()}>
            Fermer
          </button>
        </div>
        <div className="row">
          <button className={general ? "ghost" : ""} onClick={() => G(false)}>
            Parties ({games.length})
          </button>
          <button className={general ? "" : "ghost"} onClick={() => G(true)}>
            Classement général
          </button>
        </div>
        {status ? (
          <p>{status}</p>
        ) : general ? (
          <>
            <p>
              Points cumulés par pseudo, hors répétitions solo. Garde le même
              pseudo pour chaque partie.
            </p>
            {!sorted.length && <p>Aucun résultat pour le moment.</p>}
            {sorted.map((x) => (
              <div key={x.name} className="resultLine">
                <b>
                  {medal(1 + sorted.findIndex((y) => y.points === x.points))}
                </b>
                <Avatar id={x.avatar} size="34px" />
                <strong>
                  {x.name}
                  <small>
                    Parties {x.games} · Victoires {x.wins} · Podiums {x.tops}
                  </small>
                </strong>
                <b>{x.points} pts</b>
              </div>
            ))}
          </>
        ) : games.length ? (
          games.map((g, i) => (
            <div className="gameCard" key={g.game}>
              <h3>
                Partie {games.length - i} · {date(g.finished)} ·{" "}
                {g.solo ? "Solo" : g.scores.length + " joueur(s)"}
              </h3>
              {g.scores.filter((x) => x.rank <= 3).map(row)}
              <details>
                <summary>Classement complet et distinctions</summary>
                {g.scores.map(row)}
                {g.prizes.map((x) => (
                  <p key={x.title}>
                    <b>{x.title}</b> · {x.names.join(", ") || "Non attribué"}
                  </p>
                ))}
                {admin && (
                  <button className="ghost" onClick={() => void load(g.game)}>
                    Supprimer cette partie
                  </button>
                )}
              </details>
            </div>
          ))
        ) : (
          <p>Les résultats apparaîtront ici dès le premier podium.</p>
        )}
      </dialog>
    </>
  );
}
