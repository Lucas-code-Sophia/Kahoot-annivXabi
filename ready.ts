import { setTimeout as wait } from "node:timers/promises";
export async function ready(base: string) {
  for (let i = 0; i < 100; i++) {
    try {
      const response = await fetch(base);
      if (response.ok) return;
    } catch {
      /* Le serveur de test démarre encore. */
    }
    await wait(100);
  }
  throw Error("Serveur temporaire indisponible");
}
