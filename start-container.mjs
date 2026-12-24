import { chownSync } from "node:fs";

// Railway monte le volume après la construction de l’image.
if (process.getuid() === 0) {
  chownSync("/data", 1000, 1000);
  process.setgroups([]);
  process.setgid(1000);
  process.setuid(1000);
}
await import("./server.ts");
