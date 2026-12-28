import { randomBytes, scryptSync, timingSafeEqual } from "crypto";

/** Entries have no accounts. A code chosen with the first one protects it from others. */
export const MIN_CODE_LENGTH = 4;

export function hashCode(code: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}.${scryptSync(code, salt, 32).toString("hex")}`;
}

export function codeMatches(code: string, stored: string): boolean {
  const [salt, hash] = stored.split(".").map((part) => Buffer.from(part, "hex"));
  return timingSafeEqual(scryptSync(code, salt, 32), hash);
}
