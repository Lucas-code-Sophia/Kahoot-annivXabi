import { config } from "./config";
import type { View } from "./model";
let ctx: AudioContext,
  master: GainNode,
  bus: GainNode,
  last = 0,
  key = "";
let buffers: AudioBuffer[] = [];
let loading: Promise<void> | undefined;
export function volume() {
  if (master)
    master.gain.setTargetAtTime(
      localStorage.mute === "1"
        ? 0
        : Number(localStorage.volume ?? config.volume),
      ctx.currentTime,
      0.035,
    );
}
function reset() {
  if (bus) {
    const old = bus;
    old.gain.setValueAtTime(old.gain.value, ctx.currentTime);
    old.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.12);
    setTimeout(() => old.disconnect(), 160);
  }
  bus = ctx.createGain();
  bus.connect(master);
}
export function unlock() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
    volume();
    reset();
    document.addEventListener("visibilitychange", () => {
      stopMusic();
    });
  }
  const resumed = ctx.resume();
  loading ??= Promise.all(
    ["/toit-v1.mp3", "/fete-v1.mp3", "/alerte-v1.mp3"].map(async (path) => {
      const res = await fetch(path);
      if (!res.ok) throw Error("Son indisponible");
      return ctx.decodeAudioData(await res.arrayBuffer());
    }),
  )
    .then((b) => {
      buffers = b;
    })
    .catch((e) => {
      loading = undefined;
      throw e;
    });
  return Promise.all([resumed, loading]);
}
// Playback of two local recordings. Each cue uses offsets in the original take.
function cue(
  track: number,
  start: number,
  length: number,
  level: number,
  position = 0,
  loop = false,
) {
  if (!buffers.length || document.hidden || (!loop && position >= length))
    return;
  const src = ctx.createBufferSource(),
    gain = ctx.createGain();
  src.buffer = buffers[track];
  src.connect(gain).connect(bus);
  src.loop = loop;
  src.loopStart = start;
  src.loopEnd = start + length;
  const at = ctx.currentTime + Math.max(0, -position),
    skip = Math.max(0, position) % length;
  gain.gain.setValueAtTime(level, at);
  if (loop) src.start(at, start + skip);
  else {
    gain.gain.setValueAtTime(level, at + Math.max(0, length - skip - 0.08));
    gain.gain.linearRampToValueAtTime(0, at + length - skip);
    src.start(at, start + skip, length - skip);
  }
  return src;
}
let loopSource: AudioBufferSourceNode | undefined;
export async function testSound() {
  try {
    await unlock();
    cue(0, 0, 3, 0.68);
  } catch {
    alert("Son indisponible. Réessayez après chargement.");
  }
}
export function arrival() {
  if (Date.now() - last > 400) {
    cue(1, 0, 0.55, 0.7);
    last = Date.now();
  }
}
export function music(w: View, elapsed: number, left: number) {
  if (!buffers.length || document.hidden) return;
  const id = [w.game, w.phase, w.i, w.at].join("/");
  if (key === id) return;
  key = id;
  loopSource?.stop(ctx.currentTime + 0.12);
  loopSource = undefined;
  reset();
  const s = elapsed / 1000;
  switch (w.phase) {
    case "LOBBY":
      loopSource = cue(0, 0, 32, 0.55, s, true);
      break;
    case "STARTING":
      for (let j = 0; j < 3; j++) cue(1, 2 + j, 0.49, 0.94, s - j);
      break;
    case "BONUS":
      cue(0, w.bonus === "sprint" ? 64 : 72, 5, 0.65, s);
      cue(1, 8, 1.45, 0.9, s);
      cue(1, 6, 0.92, 0.75, s - 0.55);
      break;
    case "READING":
      loopSource = cue(0, 36, 8, 0.2, s, true);
      break;
    case "OPEN":
      loopSource = cue(0, w.i % 2 ? 48 : 32, 16, 0.68, s, true);
      cue(0, 64, 5, 0.22, 5 - left / 1000);
      break;
    case "ALERT":
      cue(2, 0, 3.2, 0.78, s);
      break;
    case "REVEAL":
      cue(1, 6, 0.92, 0.82, s);
      if (w.bonus && w.choices.some((x) => x.id === w.correct && x.count))
        cue(1, 10, 2.92, 0.65, s - 0.4);
      break;
    case "LEADERBOARD":
      cue(0, 64, 7.9, 0.58, s);
      if (w.i && w.scores.some((x) => x.old > x.rank))
        cue(1, 8, 1.45, 0.84, s - 0.12);
      break;
    case "PODIUM":
      cue(0, 72, 7.95, 0.73, s);
      cue(1, 10, 2.92, 0.76, 2.9 - left / 1000);
      break;
    case "FINISHED":
      if (w.ceremony) cue(1, 10, 2.92, 0.8, s);
      break;
  }
}
export function stopMusic() {
  if (!ctx) return;
  loopSource?.stop(ctx.currentTime + 0.12);
  loopSource = undefined;
  reset();
  key = "";
}
