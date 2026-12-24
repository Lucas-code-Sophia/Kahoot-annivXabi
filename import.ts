import Papa from "papaparse";
import { type Bank, type Q, validate, norm, check, unique } from "./model.ts";
import { suggestedSeconds } from "./config.ts";
export const fields =
  "id;question;A;B;C;D;bonne_reponse;secondes;anecdote;lecture".split(";");
export function parse(text: string) {
  return Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), {
    skipEmptyLines: "greedy",
    delimitersToGuess: [";", ","],
  });
}
export function preview(bank: Bank, text: string, map: string[]) {
  let result = structuredClone(bank);
  const log: string[] = [],
    seen = new Set<string>();
  let errors = 0;
  const csv = parse(text),
    [headers, ...rows] = csv.data;
  for (const e of csv.errors)
    if (e.code !== "UndetectableDelimiter") {
      errors++;
      log.push("Ligne " + ((e.row ?? 0) + 1) + " : " + e.message);
    }
  rows.forEach((row, i) => {
    const line = "Ligne " + (i + 2) + " · ",
      copy = structuredClone(result);
    try {
      check(
        row.length === headers.length && unique(headers),
        "Colonnes incohérentes",
      );
      const [key, question, ...rest] = map.map(
        (h) => row[headers.indexOf(h)]?.trim() || "",
      );
      const [a, b, c, d, letter, seconds, note, reading] = rest,
        id =
          key ||
          (crypto.randomUUID?.() ??
            crypto.getRandomValues(new Uint32Array(4)).join("-"));
      check(!seen.has(id), "Identifiant dupliqué");
      seen.add(id);
      const draft = ![a, b, c, d, letter].some(Boolean);
      check(
        draft || (a && b && !!c === !!d && /^[ABCD]$/i.test(letter)),
        "Choix ou lettre invalides",
      );
      const added: string[] = [];
      const choices = [a, b, c, d].filter(Boolean).map((firstName) => {
        const match = copy.people.find(
          (p) => norm(p.firstName) === norm(firstName),
        );
        if (match) return match.id;
        const pid =
          crypto.randomUUID?.() ??
          crypto.getRandomValues(new Uint32Array(4)).join("-");
        copy.people.push({ id: pid, firstName });
        added.push(firstName);
        return pid;
      });
      const q: Q = {
        id,
        text: question,
        choices,
        seconds: Number(seconds || suggestedSeconds(question)),
        reading: reading ? Number(reading) : undefined,
        note,
        active: !draft,
        correctId: choices["ABCD".indexOf(letter.toUpperCase())] || "",
      };
      const k = copy.questions.findIndex((x) => x.id === id);
      if (k < 0) copy.questions.push(q);
      else copy.questions[k] = { ...q, media: copy.questions[k].media };
      validate(copy);
      result = copy;
      log.push(
        line +
          (draft ? "Brouillon" : k < 0 ? "Création" : "Modification") +
          " · " +
          question +
          " · " +
          [a, b, c, d].join(" ") +
          " ✓ " +
          letter +
          " " +
          (added.length ? "Créer " + added.join(", ") : ""),
      );
    } catch (e) {
      errors++;
      log.push(line + (e as Error).message);
    }
  });
  return { result, log, errors };
}
