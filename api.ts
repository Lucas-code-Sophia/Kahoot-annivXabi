import type { Bank, View } from "./model";
export const host = ["/admin", "/host"].includes(location.pathname);
export type Info = { phase: string; full: boolean; used: number[] };
export async function api(
  action: string,
  data: object = {},
): Promise<{
  t: number;
  history: import("./history").Result[];
  view?: View;
  info?: Info;
  bank: Bank;
  revision: number;
  recovery: string;
}> {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Quiz": "1" },
    body: JSON.stringify({ host, action, ...data }),
    signal: AbortSignal.timeout(6000),
  });
  const body = await res.json();
  if (body.error) throw Error(body.error);
  return body;
}
export const op = () =>
  crypto.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
let anchor = Date.now() - performance.now();
export const now = () => performance.now() + anchor;
export async function sync() {
  let best = Infinity;
  for (let i = 0; i < 3; i++) {
    const start = performance.now(),
      { t } = await api("clock"),
      end = performance.now();
    if (end - start < best) {
      best = end - start;
      anchor = t - (start + end) / 2;
    }
  }
}
