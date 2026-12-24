import express from "express";
import type { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import {
  mkdtempSync,
  statfsSync,
  appendFileSync,
  readFileSync,
  unlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { check, type Bank, type Room } from "./model.ts";
const run = promisify(execFile);
const MiB = 1024 * 1024;
export function media(
  app: express.Express,
  db: DatabaseSync,
  session: (s: string) => string,
) {
  const temp = mkdtempSync(tmpdir() + "/proof-");
  const active = new Map<string, { size: number; time: number }>();
  let encoding = false;
  function remove(path: string) {
    try {
      unlinkSync(path);
    } catch {}
  }
  function clean() {
    const row = db.prepare("SELECT bank,room FROM state WHERE id=1").get()!;
    const b: Bank = JSON.parse(String(row.bank)),
      r: Room | null = JSON.parse(String(row.room));
    const used = new Set(
      [...b.questions, ...(r?.rounds ?? [])].flatMap((q) => q.media ?? []),
    );
    for (const { id } of db
      .prepare("SELECT id FROM media WHERE created<?")
      .all(Date.now() - 86400000)) {
      if (!used.has(String(id)))
        db.prepare("DELETE FROM media WHERE id=?").run(id);
    }
    for (const [id, x] of active)
      if (Date.now() - x.time > 900000) {
        remove(temp + "/" + id);
        active.delete(id);
      }
  }
  clean();
  setInterval(clean, 600000).unref();
  app.use("/api/media", (req, res, next) => {
    const host = req.headers.cookie
      ?.split(/;\s*/)
      .find((c) => c.startsWith("host="))
      ?.slice(5);
    if (
      !host ||
      req.get("X-Quiz") !== "1" ||
      !db
        .prepare("SELECT 1 FROM hosts WHERE token=? AND expires>?")
        .get(session(host), Date.now())
    ) {
      res.sendStatus(403);
      return;
    }
    res.set("X-Content-Type-Options", "nosniff");
    next();
  });
  app.delete("/api/media/:id", (req, res) => {
    const row = db.prepare("SELECT bank,room FROM state WHERE id=1").get()!;
    const b: Bank = JSON.parse(String(row.bank)),
      r: Room | null = JSON.parse(String(row.room));
    if (
      [...b.questions, ...(r?.rounds ?? [])].some((q) =>
        q.media?.includes(req.params.id),
      )
    ) {
      res.sendStatus(409);
      return;
    }
    db.prepare("DELETE FROM media WHERE id=?").run(req.params.id);
    res.sendStatus(204);
  });
  app.get("/api/media/:id", (req, res) => {
    const start = Number(req.query.start ?? 0);
    if (!Number.isSafeInteger(start) || start < 0 || start > 32 * MiB) {
      res.sendStatus(400);
      return;
    }
    const x = db
      .prepare(
        "SELECT length(data) AS size,substr(data,?,?) AS chunk FROM media WHERE id=?",
      )
      .get(start + 1, 2 * MiB, req.params.id);
    if (!x || !x.chunk) {
      res.sendStatus(404);
      return;
    }
    res
      .set("X-Size", String(x.size))
      .type("application/octet-stream")
      .send(Buffer.from(x.chunk as Uint8Array));
  });
  app.post(
    "/api/media/:id",
    express.raw({ type: "application/octet-stream", limit: "2mb" }),
    async (req, res) => {
      const id = req.params.id;
      let message = "Envoi interrompu. Réessaie depuis le début.";
      try {
        check(
          /^[a-f0-9-]{36}$/.test(id) &&
            Buffer.isBuffer(req.body) &&
            req.body.length > 0,
          message,
        );
        const start = Number(req.query.start);
        const src = temp + "/" + id;
        if (start === 0) {
          check(active.size < 4 && !active.has(id), "Trop d’envois simultanés");
          active.set(id, { size: 0, time: Date.now() });
        }
        const upload = active.get(id);
        check(
          upload &&
            upload.size === start &&
            start + req.body.length <= 80 * MiB,
          message,
        );
        appendFileSync(src, req.body, { flag: start === 0 ? "wx" : "a" });
        upload.size += req.body.length;
        upload.time = Date.now();
        if (req.query.end !== "1") {
          res.json({ ok: true });
          return;
        }
        active.delete(id);
        if (encoding) {
          remove(src);
          res.status(409).json({ error: "Une conversion est déjà en cours." });
          return;
        }
        encoding = true;
        const video = req.query.video === "1",
          name = randomUUID() + (video ? ".mp4" : ".jpg"),
          out = temp + "/" + name;
        try {
          message = "Format non reconnu ou conversion impossible.";
          const flags = [
            "-v",
            "error",
            "-protocol_whitelist",
            "file",
            "-format_whitelist",
            video
              ? "mov,matroska,webm,avi"
              : "jpeg_pipe,png_pipe,webp_pipe,bmp_pipe",
          ];
          const { stdout } = await run(
            "ffprobe",
            [
              ...flags,
              "-show_entries",
              "format=duration:stream=codec_type,width,height",
              "-of",
              "json",
              src,
            ],
            { timeout: 10000 },
          );
          const meta = JSON.parse(stdout);
          const stream = meta.streams.find(
            (x: { codec_type: string }) => x.codec_type === "video",
          );
          check(stream && stream.width * stream.height <= 50000000, message);
          if (
            video &&
            !(
              Number(meta.format.duration) > 0 &&
              Number(meta.format.duration) <= 120
            )
          ) {
            message = "Vidéo limitée à 2 minutes.";
            throw Error();
          }
          const max = video ? 1280 : 2048;
          await run(
            "ffmpeg",
            [
              "-nostdin",
              ...flags,
              "-threads",
              "2",
              "-i",
              src,
              "-map",
              "0:v:0",
              "-map_metadata",
              "-1",
              "-map_chapters",
              "-1",
              "-filter_threads",
              "1",
              "-vf",
              `scale=w='min(iw,${max})':h='min(ih,${max})':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1`,
              ...(video
                ? [
                    "-map",
                    "0:a:0?",
                    "-t",
                    "120",
                    "-r",
                    "30",
                    "-pix_fmt",
                    "yuv420p",
                    "-c:v",
                    "libx264",
                    "-preset",
                    "veryfast",
                    "-crf",
                    "24",
                    "-maxrate",
                    "1800k",
                    "-bufsize",
                    "3600k",
                    "-threads",
                    "2",
                    "-c:a",
                    "aac",
                    "-ac",
                    "2",
                    "-b:a",
                    "128k",
                    "-movflags",
                    "+faststart",
                  ]
                : ["-frames:v", "1", "-q:v", "3"]),
              out,
            ],
            { timeout: 100000, killSignal: "SIGKILL" },
          );
          const data = readFileSync(out);
          message = "Fichier optimisé trop volumineux ou espace insuffisant.";
          const fs = statfsSync(
            process.env.DB && process.env.DB !== ":memory:"
              ? process.env.DB
              : temp,
          );
          check(
            data.length > 0 &&
              data.length <= 32 * MiB &&
              fs.bavail * fs.bsize > data.length * 2 + 48 * MiB,
            message,
          );
          db.prepare("INSERT INTO media VALUES(?,?,?)").run(
            name,
            data,
            Date.now(),
          );
          res.json({ id: name });
        } finally {
          encoding = false;
          remove(src);
          remove(out);
        }
      } catch {
        res.status(400).json({ error: message });
      }
    },
  );
}
