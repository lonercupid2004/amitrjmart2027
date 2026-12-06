import { pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";

export const CUSTOMER_PRIVACY_VERSION = "customer-account-2026-12";

export function normalizeLoginMobile(value: unknown): string {
  if (typeof value !== "string" || value.length > 32) return "";
  return /^(?:\+?91)?([6-9]\d{9})$/.exec(value.replace(/[ ()-]/g, ""))?.[1] || "";
}

export function hashCustomerPin(pin: string, salt = randomBytes(16).toString("hex")) {
  return { salt, hash: pbkdf2Sync(pin, Buffer.from(salt, "hex"), 210000, 32, "sha256").toString("hex") };
}

export function matchesCredentialHash(expected: string, actual: string): boolean {
  return /^[a-f\d]{64}$/i.test(expected) && /^[a-f\d]{64}$/i.test(actual) &&
    timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(actual, "hex"));
}
