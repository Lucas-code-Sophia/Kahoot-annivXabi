import { useEffect, useState, useRef, type CSSProperties } from "react";
import { config } from "./config";
const chunk = 2 * 1024 * 1024;
const headers = { "X-Quiz": "1" };
const limit = 80 * 1024 * 1024;
async function fromLink(raw: string) {
  const url = new URL(raw);
  if (url.protocol !== "https:") throw Error("Utilise une adresse HTTPS.");
  const res = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(90000),
  }).catch(() => null);
  const mime = res?.headers.get("Content-Type") ?? "";
  if (!res?.ok || !res.body || !/^(image|video)\//.test(mime))
    throw Error(
      "Ce lien ne permet pas un accès direct. Ajoute le fichier depuis ton appareil.",
    );
  const reader = res.body.getReader(),
    parts: BlobPart[] = [];
  let size = 0;
  while (true) {
    const x = await reader.read();
    if (x.done) break;
    size += x.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw Error("80 Mo maximum.");
    }
    parts.push(x.value);
  }
  return new Blob(parts, { type: mime });
}
async function upload(blob: Blob, progress: (s: string) => void) {
  if (!blob.size || blob.size > limit)
    throw Error("Fichier vide ou supérieur à 80 Mo.");
  const video = blob.type.startsWith("video/");
  const key = crypto.randomUUID();
  for (let i = 0; i < blob.size; i += chunk) {
    const last = i + chunk >= blob.size;
    progress(
      last
        ? "Optimisation…"
        : "Envoi · " + Math.round((i / blob.size) * 100) + " %",
    );
    const res = await fetch(
      "/api/media/" +
        key +
        "?start=" +
        i +
        "&end=" +
        Number(last) +
        "&video=" +
        Number(video),
      {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/octet-stream" },
        body: blob.slice(i, i + chunk),
        signal: AbortSignal.timeout(115000),
      },
    );
    const data = await res.json();
    if (!res.ok) throw Error(data.error || "Échec de l’envoi.");
    if (last && data.id) return String(data.id);
  }
  throw Error("Envoi incomplet.");
}
async function loadMedia(id: string, signal: AbortSignal) {
  const parts: Blob[] = [];
  let size = 1;
  for (let i = 0; i < size; i += chunk) {
    const res = await fetch("/api/media/" + id + "?start=" + i, {
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      cache: "no-store",
    });
    size = Number(res.headers.get("X-Size"));
    if (!res.ok || !size || size > 32 * 1024 * 1024) throw Error();
    const piece = await res.blob();
    if (piece.size !== Math.min(size - i, chunk)) throw Error();
    parts.push(piece);
  }
  return URL.createObjectURL(
    new Blob(parts, { type: id.endsWith(".mp4") ? "video/mp4" : "image/jpeg" }),
  );
}
export function useProofs(ids?: string[]) {
  const key = ids?.join(",") ?? "";
  const [files, set] = useState<Record<string, string>>({});
  const [revision, retry] = useState(0);
  useEffect(() => {
    const urls: string[] = [];
    const ac = new AbortController();
    set({});
    async function preload() {
      for (const id of key.split(",").filter(Boolean)) {
        if (ac.signal.aborted) return;
        const url = await loadMedia(id, ac.signal).catch(() => "");
        if (ac.signal.aborted) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        if (url) urls.push(url);
        set((old) => ({ ...old, [id]: url }));
      }
    }
    void preload();
    return () => {
      ac.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [key, revision]);
  return { files, retry: () => retry((n) => n + 1) };
}
export function EvidenceEditor({
  ids,
  change,
  busy,
}: {
  ids: string[];
  change: (next: string[]) => void;
  busy: (v: boolean) => void;
}) {
  const [status, S] = useState(""),
    [link, L] = useState(""),
    [pending, P] = useState(false);
  const { files, retry } = useProofs(ids);
  const staged = useRef(new Set<string>());
  async function add(input: File[] | string) {
    if (!input.length || pending) return;
    S("Chargement…");
    busy(true);
    P(true);
    const next = [...ids];
    try {
      const blobs = typeof input === "string" ? [await fromLink(input)] : input;
      if (ids.length + blobs.length > 8)
        throw Error("Huit preuves maximum par question.");
      for (const f of blobs) {
        const id = await upload(f, S);
        staged.current.add(id);
        next.push(id);
      }
      S("Ajout terminé. Enregistre la question pour confirmer.");
      L("");
    } catch (e) {
      S((e as Error).message);
    } finally {
      if (next.length > ids.length) change(next);
      busy(false);
      P(false);
    }
  }
  return (
    <div className="evidence">
      <h3>Les preuves · {ids.length}/8</h3>
      <p>
        Photos JPEG, PNG, WebP ou vidéos MP4, MOV, WebM. 80 Mo par fichier · 2
        min par vidéo. Projection privée.
      </p>
      <input
        aria-label="Ajouter des preuves"
        type="file"
        accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
        disabled={pending || ids.length >= 8}
        multiple
        onChange={(e) => {
          void add(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <div className="row">
        <input
          type="url"
          placeholder="Lien direct HTTPS vers une photo ou vidéo"
          value={link}
          onChange={(e) => L(e.target.value)}
        />
        <button
          className="ghost"
          disabled={!link || pending || ids.length >= 8}
          onClick={() => void add(link.trim())}
        >
          Importer le lien
        </button>
      </div>
      <p role="status">{status}</p>
      <div className="evidenceGrid">
        {ids.map((id, i) => (
          <div key={id}>
            {files[id] ? (
              id.endsWith(".mp4") ? (
                <video controls playsInline src={files[id]} />
              ) : (
                <img src={files[id]} alt={"Preuve " + (i + 1)} />
              )
            ) : files[id] === "" ? (
              <button onClick={retry}>Réessayer</button>
            ) : (
              "Chargement…"
            )}
            <div className="row">
              {i + 1}
              <button
                disabled={!i || pending}
                className="ghost"
                onClick={() => {
                  const next = [...ids];
                  next.splice(i, 1);
                  next.splice(i - 1, 0, id);
                  change(next);
                }}
              >
                ← Avancer
              </button>
              <button
                className="ghost"
                disabled={pending}
                onClick={() => {
                  if (staged.current.delete(id))
                    void fetch("/api/media/" + id, {
                      method: "DELETE",
                      headers,
                    }).catch(() => {});
                  change(ids.filter((x) => x !== id));
                  S("Enregistre la question pour confirmer le retrait.");
                }}
              >
                Retirer
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
export function Alert({ elapsed }: { elapsed: number }) {
  const offset = useRef(Math.max(0, elapsed));
  return (
    <div
      className="redAlert"
      role="status"
      style={{ "--sync": -offset.current + "ms" } as CSSProperties}
    >
      <div className="beacon" aria-hidden>
        <i />
        <b />
      </div>
      <strong>Attention</strong>
      <h1>On a les preuves !</h1>
      <div className="alertTape" aria-hidden />
    </div>
  );
}
export function Exhibit({
  ids,
  cache,
  muted,
  level,
}: {
  ids: string[];
  cache: ReturnType<typeof useProofs>;
  muted: boolean;
  level: number;
}) {
  const [i, I] = useState(0),
    [failed, F] = useState(false);
  const id = ids[i],
    url = cache.files[id];
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (video.current) video.current.volume = level ?? config.volume;
  }, [url, level]);
  function go(n: number) {
    F(false);
    I(n);
  }
  return (
    <div className="exhibit">
      <div className="frame" key={id}>
        {failed || url === "" ? (
          <button
            onClick={() => {
              F(false);
              cache.retry();
            }}
          >
            Média indisponible · Réessayer
          </button>
        ) : !url ? (
          <p>Chargement de la preuve…</p>
        ) : id.endsWith(".mp4") ? (
          <video
            ref={video}
            src={url}
            muted={muted}
            autoPlay
            playsInline
            controls
            onError={() => F(true)}
          />
        ) : (
          <img src={url} alt={"Preuve " + (i + 1)} onError={() => F(true)} />
        )}
      </div>
      <div className="row">
        {ids.length > 1 && (
          <button className="ghost" disabled={!i} onClick={() => go(i - 1)}>
            ← Précédente
          </button>
        )}
        <b>
          PREUVE　{i + 1} / {ids.length}
        </b>
        {id.endsWith(".mp4") && url && (
          <button
            className="ghost"
            onClick={() => {
              const el = video.current;
              if (el) {
                el.currentTime = 0;
                void el.play().catch(() => {});
              }
            }}
          >
            Revoir
          </button>
        )}
        {ids.length > 1 && (
          <button disabled={i === ids.length - 1} onClick={() => go(i + 1)}>
            Suivante →
          </button>
        )}
      </div>
    </div>
  );
}
