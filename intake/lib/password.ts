// Account passwords: scrypt from node:crypto with a random per-user salt; only the hash and salt are stored.
// Server only (it is imported by the account routes alone).

import { randomBytes, scrypt as scryptCallback, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./passwordRules";

export { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH };

const KEY_LENGTH = 64;
const OPTIONS: ScryptOptions = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function scrypt(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password.normalize("NFKC"), salt, KEY_LENGTH, OPTIONS, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export function isAcceptablePassword(password: unknown): password is string {
  return (
    typeof password === "string" &&
    Array.from(password).length >= MIN_PASSWORD_LENGTH &&
    password.length <= MAX_PASSWORD_LENGTH
  );
}

/** A new salt and the hash of the password with it (both hex). */
export async function hashPassword(password: string): Promise<{ hash: string; salt: string }> {
  const salt = randomBytes(16).toString("hex");
  const key = await scrypt(password, salt);
  return { hash: key.toString("hex"), salt };
}

/** Whether the password matches the stored hash (constant-time compare). */
export async function verifyPassword(password: string, hash: string, salt: string): Promise<boolean> {
  const expected = Buffer.from(hash, "hex");
  if (expected.length !== KEY_LENGTH) return false;
  const key = await scrypt(password, salt);
  return timingSafeEqual(key, expected);
}
