import { useRef, type CSSProperties } from "react";
import type { View } from "./model";

export function BonusIntro({ w, elapsed }: { w: View; elapsed: number }) {
  const offset = useRef(Math.max(0, elapsed));
  const sprint = w.bonus === "sprint";
  return (
    <section
      className={"special " + w.bonus}
      style={
        {
          "--offset": -offset.current + "ms",
          "--duration": w.end - w.at + "ms",
        } as CSSProperties
      }
      role="status"
    >
      <div className="burst" aria-hidden="true">
        {Array.from({ length: 16 }, (_, i) => (
          <i
            key={i}
            style={
              {
                "--angle": i * 22.5 + "deg",
                "--lag": (i % 4) * 110 + "ms",
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="alertBand">Attention · Question {w.i + 1}</div>
      <div className="multiplier">
        <svg viewBox="0 0 240 240" aria-hidden="true">
          <circle
            cx="120"
            cy="120"
            r="110"
            fill="#121638"
            stroke="currentColor"
            strokeWidth="3"
          />
          <circle
            className="ticks"
            cx="120"
            cy="120"
            r="98"
            stroke="currentColor"
            strokeWidth="10"
            strokeDasharray="2 8.263"
            fill="none"
          />
          <circle
            className="dial"
            cx="120"
            cy="120"
            r="116"
            pathLength="100"
            stroke="#fffbea"
            strokeWidth="5"
            fill="none"
            transform="rotate(-90 120 120)"
          />
          <path
            d={
              sprint
                ? "M130 5L67 76H110L100 102L175 39H129Z"
                : "M120 3L132 28L160 32L140 52L145 80L120 67L95 80L100 52L80 32L108 28Z"
            }
            stroke="#121638"
            strokeWidth="6"
            fill="currentColor"
            strokeLinejoin="round"
          />
        </svg>
        <b>×2</b>
      </div>
      <h1>{sprint ? "Réflexe éclair !" : "Question double !"}</h1>
      <p>
        {sprint
          ? "Seule la première bonne réponse rapporte le double."
          : "Chaque bonne réponse rapporte le double de points."}
      </p>
    </section>
  );
}
