import { readFileSync } from "node:fs";
const real = Date.now;
Date.now = () => real() + Number(readFileSync(process.env.OFFSET!, "utf8"));
await import("./server.ts");
