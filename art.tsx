import { config } from "./config";
const colors = [
  "#ff795e",
  "#bcf677",
  "#ff9bd0",
  "#ffda54",
  "#bd9afe",
  "#93edff",
  "#fbdf59",
  "#fff5dc",
];
const shapes = [
  <>
    <path
      d="M25 67L8 78M24 59L5 64M75 67L92 78M76 59L95 64M24 50Q10 51 12 35M76 50Q90 51 88 35"
      fill="none"
    />
    {[0, 1].map((i) => (
      <path
        key={i}
        transform={i ? "translate(100) scale(-1 1)" : ""}
        d="M18 42Q-3 40 6 15L15 25L22 12Q33 32 18 42Z"
      />
    ))}
    <rect x="17" y="28" width="66" height="53" rx="26" />
    <path fill="#9874f9" d="M50 78L35 70V88L50 81L65 88V70Z" />
  </>,
  <>
    <circle cx="50" cy="52" r="44" fill="#80cefb" />
    <path d="M45 31Q39 9 66 8Q69 23 48 23" fill="#68de94" />
    <path d="M31 38C33 18 67 18 69 38C74 53 89 56 79 74C68 93 23 90 19 70Q16 57 31 38Z" />
    <path stroke="white" d="M14 48Q15 36 23 30" />
  </>,
  <>
    <circle cx="50" cy="52" r="42" />
    <path
      stroke="#fff4dd"
      strokeWidth="17"
      d="M24 25L36 38M76 25L64 38M24 79L36 66M76 79L64 66"
    />
    <rect x="15" y="36" width="70" height="26" rx="13" fill="#6996fa" />
  </>,
  <path d="M48 6H89L67 36H89L32 96L40 66H10Z" />,
  <>
    <ellipse
      cx="50"
      cy="56"
      rx="48"
      ry="15"
      transform="rotate(-23 50 56)"
      fill="#ffcf4f"
    />
    <path d="M16 48L19 10L40 27Q50 23 60 27L81 10L84 48Q95 86 50 86T16 48Z" />
    <path d="M9 71L28 63M91 71L72 63" />
  </>,
  <>
    <circle cx="50" cy="53" r="40" />
    <path
      d="M50 13V93M50 13C20 22 20 84 50 93C80 84 80 22 50 13M16 33Q50 42 84 33M16 73Q50 82 84 73M10 53H90"
      fill="none"
      stroke="#408dbb"
      strokeWidth="2"
    />
    <path fill="white" d="M76 3L81 19L96 24L81 29L76 45L71 29L56 24L71 19Z" />
  </>,
  <>
    <path d="M14 65C14 26 52 14 74 21L88 14L86 32C91 62 68 84 28 79L12 87Z" />
    <path fill="#64db93" d="M72 21Q42 22 44 5Q68 3 72 21Z" />
    {[30, 50, 70].map((x) => (
      <circle key={x} cx={x} cy="86" r="7" fill="#fa92be" />
    ))}
  </>,
  <>
    <path d="M24 80C-2 80 0 42 21 42C22 14 70 9 76 41C104 41 102 80 76 80Z" />
    <path d="M30 31L24 9L40 17L50 3L60 17L76 9L70 31Z" fill="#ffc440" />
  </>,
];
export const gallery = Array.from({ length: config.avatars }, (_, id) => ({
  id,
  accent: colors[id % 8],
  name:
    ["Crabe", "Poire", "Bouée", "Éclair", "Chat", "Disco", "Citron", "Nuage"][
      id % 8
    ] +
    " • " +
    ["Joie", "Défi", "Surprise"][Math.floor(id / 8)],
}));
export function Avatar({ id, size }: { id: number; size?: number | string }) {
  const k = id % 8,
    v = Math.floor(id / 8);
  return (
    <svg
      className="avatar"
      width={size}
      viewBox="-4 -4 108 108"
      role="img"
      aria-label={gallery[id].name}
    >
      <g
        fill={colors[k]}
        stroke="#14132e"
        strokeLinejoin="round"
        strokeLinecap="round"
        strokeWidth="4"
      >
        {shapes[k]}
        {[36, 64].map((x) => (
          <g key={x}>
            <ellipse
              cx={x}
              cy="50"
              rx={v === 2 ? 7 : 4}
              ry="7"
              fill="#14132e"
              strokeWidth="1"
            />
            <circle cx={x - 1} cy="47" r="1.7" fill="white" stroke="none" />
            {v === 1 && <path d={x === 36 ? "M30 38L41 42" : "M59 42L70 38"} />}
            <ellipse
              cx={x + (x - 50) * 0.35}
              cy="60"
              rx="5"
              ry="3"
              stroke="none"
              fill="#ff6181"
            />
          </g>
        ))}
        {v === 2 ? (
          <circle cx="50" cy="62" r="5" fill="#392340" />
        ) : (
          <path
            d={v ? "M45 61L55 60" : "M43 59Q50 71 57 59Z"}
            fill="#ff7381"
            strokeWidth="3"
          />
        )}
      </g>
    </svg>
  );
}
export function Sky() {
  return (
    <div className="sky" aria-hidden>
      <i />
      <i />
      <svg width="100%" height="100%">
        {Array.from({ length: 95 }, (_, i) => (
          <text
            key={i}
            x={((i * 37) % 101) + "%"}
            y={((i * i * 23 + i * 17) % 101) + "%"}
            fill={i % 3 ? "#a1c8ff" : "#ffe396"}
            opacity={i % 4 ? 0.44 : 0.95}
            fontSize={i % 5 ? 10 : 21}
          >
            {i % 5 ? "•" : "✦"}
          </text>
        ))}
      </svg>
      <svg className="city" viewBox="0 0 1440 240" preserveAspectRatio="none">
        {[0, 1].map((l) => (
          <g key={l} fill={l ? "#090d25" : "#243368"}>
            {Array.from({ length: 38 }, (_, i) => {
              const y =
                55 +
                ((i * 71 + l * 33) % 90) +
                l * 57 +
                Math.sin((i / 38) * Math.PI) * 46;
              return (
                <g key={i} transform={"translate(" + i * 39 + " " + y + ")"}>
                  <path d="M0 250V0H12V-9H29V0H46V250" />
                  {i % 4 === 0 && (
                    <>
                      <path
                        d="M19 0V-44"
                        stroke={l ? "#090d25" : "#243368"}
                        strokeWidth="3"
                      />
                      <circle cx="19" cy="-44" r="3" fill="#ff7c84" />
                    </>
                  )}
                  {Array.from({ length: 15 }, (_, j) => (
                    <rect
                      key={j}
                      x={6 + (j % 3) * 11}
                      y={7 + Math.floor(j / 3) * 14}
                      width="6"
                      height="7"
                      fill={(i + j * j) % 7 === 0 ? "#ffc68d" : "#637adb"}
                      opacity={((i * 7 + j) % 5) * 0.18}
                    />
                  ))}
                </g>
              );
            })}
          </g>
        ))}
      </svg>
    </div>
  );
}
export function Logo() {
  return (
    <div className="logo">
      <span>Plein</span> Phare<b>✦</b>
    </div>
  );
}
