import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
export async function encodePassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = (await derive(password, salt, 32)) as Buffer;
  return "scrypt:" + salt + ":" + key.toString("hex");
}

export function adminAuth(setting: string | undefined) {
  if (!setting || setting.length < 12)
    throw Error(
      "Configurer HOST_PASSWORD (12 caractères minimum ou empreinte scrypt)",
    );
  const encoded = /^scrypt:([0-9a-f]{32}):([0-9a-f]{64})$/.exec(setting);
  if (setting.startsWith("scrypt:") && !encoded)
    throw Error("Empreinte scrypt invalide");
  return {
    session: (token: string) =>
      createHmac("sha256", setting).update(token).digest("hex"),
    async matches(input: unknown) {
      if (typeof input !== "string" || input.length > 1024) return false;
      if (!encoded) return input === setting;
      const key = (await derive(input, encoded[1], 32)) as Buffer;
      return timingSafeEqual(key, Buffer.from(encoded[2], "hex"));
    },
  };
}
