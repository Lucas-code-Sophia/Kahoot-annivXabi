import { config } from "./config";
let ctx: AudioContext,
  bus: GainNode,
  master: GainNode,
  last = 0,
  beat = -1,
  key = "";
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
export function unlock() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
    volume();
    reset();
  }
  return ctx.resume();
}
function reset() {
  if (bus) {
    bus.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.12);
    const old = bus;
    setTimeout(() => old.disconnect(), 160);
  }
  bus = ctx.createGain();
  bus.connect(master);
  beat = -1;
}
function note(n: number, d = 0.45, delay = 0, power = 0.2) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  for (const h of [1, 3]) {
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.frequency.value = 440 * 2 ** ((n - 69) / 12) * h;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(power / (h * h), t + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d / h);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + d);
  }
}
export const testSound = () => {
  unlock();
  [60, 64, 67, 72].forEach((n, j) => note(n, 0.52, j * 0.12));
};
export function arrival() {
  if (Date.now() - last > 400) {
    note(79);
    last = Date.now();
  }
}
export function music(p: string, at: number, elapsed: number, left: number) {
  if (!ctx) return;
  if (key !== p + at) {
    reset();
    key = p + at;
  }
  if (document.hidden) return;
  const b = Math.floor(elapsed / 125);
  if (b === beat || b < 0) return;
  beat = b;
  if (p === "STARTING" && b < 24 && b % 8 === 0) note([60, 64, 67][b / 8]);
  if (p === "LOBBY" || p === "OPEN") {
    const game = p === "OPEN",
      root = [48, 45, 41, 43, 48, 41, 45, 43][Math.floor(b / 32) % 8],
      step = game ? 2 : 4;
    if (b % (step * 4) === 0) note(root - 12, 0.68, 0, 0.32);
    if (b % step === 0) {
      const j = (b / step) % 16;
      if (game || [0, 2, 3, 6, 9, 10, 14].includes(j))
        note(
          [60, 64, 67, 72, 69, 67, 64, 62, 60, 67, 69, 76, 72, 71, 67, 64][j],
          0.38,
          0,
          0.105,
        );
    }
    if (game && left < 5000 && b % 2 === 1) note(88, 0.07, 0, 0.11);
  }
  if (p === "REVEAL" && b === 0)
    [60, 64, 67, 74].forEach((n, i) => note(n, 0.58, i * 0.06));
  if (p === "LEADERBOARD" && b < 5) note([55, 60, 64, 67, 76][b]);
  if (p === "PODIUM") {
    const j = Math.floor((2900 - left) / 125);
    if (j >= 0 && j < 16 && j % 2 === 0) {
      note([60, 64, 67, 72, 76, 74, 79, 84][j / 2], 0.85);
      note(j < 8 ? 48 : 55);
    }
  }
}
