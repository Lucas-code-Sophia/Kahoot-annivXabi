import { Avatar } from "./art";
import type { View } from "./model";

export function Stories({ w }: { w: View }) {
  return (
    <aside className="stories" aria-live="polite">
      {w.events.map((event, i) => (
        <strong key={i}>{event}</strong>
      ))}
    </aside>
  );
}
function Medal({ n }: { n: number }) {
  return (
    <svg className="medal" viewBox="0 0 160 160" aria-hidden>
      <path
        d="M43 85L19 151L49 138L60 158L84 92L101 158L115 138L144 151L117 85"
        fill="#fc795a"
        stroke="#111530"
        strokeWidth="6"
      />
      <circle
        cx="80"
        cy="68"
        r="63"
        fill="currentColor"
        stroke="#101530"
        strokeWidth="6"
      />
      <circle
        cx="80"
        cy="68"
        r="50"
        fill="#101530"
        stroke="#fff8ec"
        strokeWidth="3"
      />
      <path
        d={
          [
            "M80 49Q66 39 46 46V89Q64 83 80 94Q96 83 114 89V46Q94 39 80 49V94",
            "M44 85L70 59L84 73L114 43M92 43H114V65M51 99L70 80L84 94L110 68",
            "M82 36V29M71 28H93M59 47L52 39M100 47L108 39M81 72L97 55M110 72A29 29 0 1 1 52 72A29 29 0 1 1 110 72",
          ][n]
        }
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="6"
      />
      <path
        d="M128 4L132 18L147 22L132 26L128 40L124 26L109 22L124 18Z"
        fill="#fff8ec"
      />
    </svg>
  );
}
export function Prize({ w }: { w: View }) {
  const i = w.ceremony - 1,
    x = w.awards[i];
  if (!x) return null;
  return (
    <section
      className={"prize prize" + i + (x.winners.length > 5 ? " packed" : "")}
      key={i}
    >
      <div className="prizeTop">
        <Medal n={i} />
        <div>
          <small>LES DISTINCTIONS　/　0{i + 1} SUR 03</small>
          <h2>{x.title}</h2>
        </div>
      </div>
      <div className="recipients">
        {x.winners.map((s) => (
          <div key={s.id} className={w.me === s.id ? "you" : ""}>
            <Avatar id={s.avatar} />
            {s.name}
          </div>
        ))}
      </div>
      <strong>{x.value}</strong>
      {x.winners.length > 0 && (
        <p>
          {x.winners.some((y) => y.id === w.me) ? "C’est pour toi ! " : ""}
          {x.quip}
        </p>
      )}
    </section>
  );
}
