import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { deflateSync, inflateSync } from "zlib";
import { createServer as createViteServer } from "vite";
import { XMLParser } from "fast-xml-parser";
import { readLocalState, writeLocalState } from "./localStateFile";
import { defaultStoreControls, goniAllowedByStoreControls, validateStoreControls, type StoreControls } from "./shared/storeControls";
import { mergeProductPlacement } from "./shared/productPlacement";
import { findExistingTallyProduct } from "./tallyProductIdentity";
import { CUSTOMER_PRIVACY_VERSION, hashCustomerPin, matchesCredentialHash, normalizeLoginMobile } from "./customerLogin";

function loadLocalEnvFile() {
  const envPath = path.join(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;

    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();

    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadLocalEnvFile();

function requireRuntimeSecret(name: string, minLength = 16): string {
  const value = String(process.env[name] || "").trim();

  if (!value || value.length < minLength || /^(change|replace|your_|put_|example|password)/i.test(value)) {
    throw new Error(
      `Security setup missing ${name}. Create a local .env file and set ${name} to a private value with at least ${minLength} characters.`
    );
  }

  return value;
}

function protectSecretFile(filePath: string) {
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Windows may ignore POSIX permissions. Keep running without printing secret material.
  }
}

// ==========================================
// 1. SYSTEM SECURITY & ENCRYPTION DEFAULTS
// ==========================================
const DB_FILE = path.join(process.cwd(), "secure_db.json");
const MASTER_KEY_FILE = path.join(process.cwd(), "master.key");

// Generate or retrieve persistent Master Encryption Key for AES-256-GCM
let MASTER_KEY: Buffer;
if (fs.existsSync(MASTER_KEY_FILE)) {
  MASTER_KEY = fs.readFileSync(MASTER_KEY_FILE);
} else {
  MASTER_KEY = crypto.randomBytes(32);
  fs.writeFileSync(MASTER_KEY_FILE, MASTER_KEY, { mode: 0o600 });
}
protectSecretFile(MASTER_KEY_FILE);

// AES-256-GCM Encrypt Function (End-to-End Encryption at Rest for sensitive fields)
function encryptField(text: string): { ciphertext: string; iv: string; tag: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", MASTER_KEY, iv);
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  const tag = cipher.getAuthTag().toString("hex");
  return {
    ciphertext: encrypted,
    iv: iv.toString("hex"),
    tag: tag,
  };
}

// AES-256-GCM Decrypt Function
function decryptField(ciphertext: string, ivHex: string, tagHex: string): string {
  try {
    const iv = Buffer.from(ivHex, "hex");
    const tag = Buffer.from(tagHex, "hex");
    const decipher = crypto.createDecipheriv("aes-256-gcm", MASTER_KEY, iv);
    decipher.setAuthTag(tag);
    let decrypted = decipher.update(ciphertext, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
  } catch (err) {
    return "[DECRYPTION_ERROR_KEY_TAMPERED]";
  }
}

// Cryptographically secure password hashing using PBKDF2
function hashPassword(password: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex ? Buffer.from(saltHex, "hex") : crypto.randomBytes(16);
  // 10,000 iterations of SHA-256 PBKDF2
  const hash = crypto.pbkdf2Sync(password, salt, 10000, 32, "sha256").toString("hex");
  return { hash, salt: salt.toString("hex") };
}

const PRIVILEGED_ACCOUNTS = [
  {
    id: "admin-amit-user",
    name: process.env.AMIT_ADMIN_NAME || "Amit Admin",
    email: process.env.AMIT_ADMIN_EMAIL || "amitadmin2004@gmail.com",
    password: requireRuntimeSecret("AMIT_ADMIN_PASSWORD", 14),
    role: "admin" as const,
  },
  {
    id: "supreme-amit-user",
    name: process.env.AMIT_SUPREME_NAME || "Supreme Amit",
    email: process.env.AMIT_SUPREME_EMAIL || "supremeamit2004@gmail.com",
    password: requireRuntimeSecret("AMIT_SUPREME_PASSWORD", 14),
    role: "supreme" as const,
  },
];

function deterministicSalt(email: string): string {
  return crypto.createHash("sha256").update("amitrjmart-secure-login-" + email.toLowerCase()).digest("hex").slice(0, 32);
}

function ensureSystemSecurity(db: DatabaseSchema): DatabaseSchema {
  db.users = Array.isArray(db.users) ? db.users : [];
  db.products = Array.isArray(db.products) ? db.products : [];
  db.orders = Array.isArray(db.orders) ? db.orders : [];
  db.tallySyncLogs = Array.isArray(db.tallySyncLogs) ? db.tallySyncLogs : [];
  db.changeLogs = Array.isArray(db.changeLogs) ? db.changeLogs : [];
  db.notifications = db.notifications || [];
  db.homeAds = db.homeAds || [];
  db.supportChats = db.supportChats || [];
  db.invoiceSettings = normalizeInvoiceSettings(db.invoiceSettings);
  db.checkoutPolicySettings = normalizeCheckoutPolicySettings(db.checkoutPolicySettings);

  const allowedAutoSyncMinutes = [5, 10, 30, 60];
  const storedAutoSyncMinutes = Number((db as any).tallyAutoSyncMinutes || 60);
  (db as any).tallyAutoSyncMinutes = allowedAutoSyncMinutes.includes(storedAutoSyncMinutes)
    ? storedAutoSyncMinutes
    : 60;
  (db as any).websiteMaintenance = (db as any).websiteMaintenance === true;
  (db as any).websiteMaintenanceUpdatedAt =
    String((db as any).websiteMaintenanceUpdatedAt || "");
  (db as any).websiteMaintenanceUpdatedBy =
    String((db as any).websiteMaintenanceUpdatedBy || "");

  migrateOrderOperations(db);

  const legacyCategoryMap =
    (db as any).tallyCodeCategories && typeof (db as any).tallyCodeCategories === "object"
      ? { ...(db as any).tallyCodeCategories }
      : {};

  const websiteRootGroup = normalizeTallyRootGroup(
    (db as any).tallyWebsiteRootGroup || DEFAULT_WEBSITE_TALLY_ROOT_GROUP
  );

  const websiteSubgroups = normalizeTallyGroupNames(
    (db as any).tallyWebsiteSubgroups?.length
      ? (db as any).tallyWebsiteSubgroups
      : Object.values(legacyCategoryMap).length
        ? Object.values(legacyCategoryMap)
        : DEFAULT_WEBSITE_TALLY_SUBGROUPS
  );

  const selectedSubgroups = websiteSubgroups.length
    ? websiteSubgroups
    : [...DEFAULT_WEBSITE_TALLY_SUBGROUPS];

  (db as any).tallyWebsiteRootGroup = websiteRootGroup;
  (db as any).tallyWebsiteSubgroups = selectedSubgroups;

  const groupKeys = selectedSubgroups.map(websiteGroupKey);
  const nextCategoryMap = buildWebsiteGroupCategoryMap(selectedSubgroups);

  (db as any).tallyCodeButtonImages = remapCategoryKeyedConfig(
    (db as any).tallyCodeButtonImages,
    legacyCategoryMap,
    selectedSubgroups
  );
  (db as any).tallyCodePackOptions = remapCategoryKeyedConfig(
    (db as any).tallyCodePackOptions,
    legacyCategoryMap,
    selectedSubgroups
  );

  // Keep the old database field names for compatibility with existing frontend routes.
  // Values are now private group IDs, not user-entered ## tags.
  db.tallyProductCodes = groupKeys;
  db.tallyCodeCategories = nextCategoryMap;

  // Disable old visible/default admin if it exists from earlier builds.
  for (const user of db.users) {
    if (user.email.toLowerCase() === "admin@amitrjmart.com") {
      user.role = "customer";
    }
  }

  for (const account of PRIVILEGED_ACCOUNTS) {
    const salt = deterministicSalt(account.email);
    const passData = hashPassword(account.password, salt);
    const existing = db.users.find(user => user.email.toLowerCase() === account.email.toLowerCase());

    if (existing) {
      existing.id = account.id;
      existing.name = account.name;
      existing.passwordHash = passData.hash;
      existing.passwordSalt = passData.salt;
      existing.role = account.role;
    } else {
      db.users.push({
        id: account.id,
        name: account.name,
        email: account.email,
        passwordHash: passData.hash,
        passwordSalt: passData.salt,
        role: account.role,
        createdAt: new Date().toISOString(),
      });
    }
  }

  return db;
}

// ReDoS hardening: cap untrusted text before regex-heavy parsing.
// The current regexes are simple, but these limits prevent large-payload CPU abuse.
const MAX_REGEX_TEXT_CHARS = Number(process.env.MAX_REGEX_TEXT_CHARS || 50000);
const MAX_IMPORT_TEXT_CHARS = Number(process.env.MAX_IMPORT_TEXT_CHARS || 1000000);
const MAX_IMPORT_ROWS = Number(process.env.MAX_IMPORT_ROWS || 2500);
const MAX_IMPORT_CELL_CHARS = Number(process.env.MAX_IMPORT_CELL_CHARS || 2000);

// LPDoS hardening: cap request body, URL, JSON arrays, and route-specific text payloads.
const MAX_DEFAULT_JSON_BODY_BYTES = Number(process.env.MAX_DEFAULT_JSON_BODY_BYTES || 200000); // 200 KB
const MAX_IMPORT_JSON_BODY_BYTES = Number(process.env.MAX_IMPORT_JSON_BODY_BYTES || 1000000); // 1 MB for customer Excel/CSV import text
const MAX_TALLY_XML_BODY_BYTES = Number(process.env.MAX_TALLY_XML_BODY_BYTES || 500000); // 500 KB
const MAX_URL_CHARS = Number(process.env.MAX_URL_CHARS || 4096);
const MAX_CART_ITEMS = Number(process.env.MAX_CART_ITEMS || 100);
const MAX_CART_QTY_PER_LINE = Number(process.env.MAX_CART_QTY_PER_LINE || 100);
const MAX_TEXT_FIELD_CHARS = Number(process.env.MAX_TEXT_FIELD_CHARS || 5000);
const MAX_SUPPORT_MESSAGE_CHARS = Number(process.env.MAX_SUPPORT_MESSAGE_CHARS || 2000);
const MAX_NOTIFICATION_MESSAGE_CHARS = Number(process.env.MAX_NOTIFICATION_MESSAGE_CHARS || 1000);

function lpdosLimitForPath(pathValue: string): number {
  const pathText = String(pathValue || "");
  if (pathText.includes("/api/supreme/customer-events/import")) return MAX_IMPORT_JSON_BODY_BYTES;
  if (pathText.includes("/api/tally-gateway")) return MAX_TALLY_XML_BODY_BYTES;
  return MAX_DEFAULT_JSON_BODY_BYTES;
}

function lpdosLimitLabel(bytes: number): string {
  if (bytes >= 1000000) return `${Math.floor(bytes / 1000000)}mb`;
  return `${Math.max(1, Math.floor(bytes / 1000))}kb`;
}

function safePayloadText(value: any, max = MAX_TEXT_FIELD_CHARS): string {
  return safeRegexText(value, max).trim();
}

function safeBoundedArray(value: any, maxItems: number): any[] {
  return Array.isArray(value) ? value.slice(0, maxItems) : [];
}

function bodyApproxBytes(value: any): number {
  try {
    return Buffer.byteLength(JSON.stringify(value || {}), "utf8");
  } catch {
    return 0;
  }
}

function safeRegexText(value: any, max = MAX_REGEX_TEXT_CHARS): string {
  const text = String(value ?? "");
  return text.length > max ? text.slice(0, max) : text;
}

function safeImportCell(value: any): string {
  return safeRegexText(value, MAX_IMPORT_CELL_CHARS).trim();
}

// SQL/NoSQL injection hardening.
// The app uses a JSON file store, not SQL/Mongo, but these guards block common
// operator-injection and prototype-pollution payload shapes before route logic.
const BLOCKED_JSON_KEYS = new Set(["__proto__", "prototype", "constructor"]);

function hasInjectionLikeJsonShape(value: any, depth = 0): boolean {
  if (depth > 12) return true;
  if (value === null || value === undefined) return false;

  if (Array.isArray(value)) {
    if (value.length > 1000) return true;
    return value.some(item => hasInjectionLikeJsonShape(item, depth + 1));
  }

  if (typeof value === "object") {
    for (const rawKey of Object.keys(value)) {
      const key = String(rawKey || "");
      const lowerKey = key.toLowerCase();

      if (
        key.startsWith("$") ||             // Mongo-style operators: $ne, $gt, $where
        key.includes(".") ||               // dotted selector keys: user.password
        BLOCKED_JSON_KEYS.has(lowerKey)    // prototype pollution keys
      ) {
        return true;
      }

      if (hasInjectionLikeJsonShape(value[rawKey], depth + 1)) return true;
    }
  }

  return false;
}

function safeLookupText(value: any, max = 200): string {
  if (typeof value === "object" && value !== null) return "";
  return safePayloadText(value, max);
}

function safeIdentifierText(value: any, max = 120): string {
  return safeLookupText(value, max).replace(/[^a-zA-Z0-9@._:+#\-\s]/g, "").trim();
}

function safeProductIdText(value: any): string {
  return safeLookupText(value, 120).replace(/[^a-zA-Z0-9:_#\-]/g, "");
}

const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const REPLAY_NONCE_TTL_MS = Number(process.env.REPLAY_NONCE_TTL_MS || 15 * 60 * 1000);
const CHECKOUT_IDEMPOTENCY_TTL_MS = Number(process.env.CHECKOUT_IDEMPOTENCY_TTL_MS || 24 * 60 * 60 * 1000);

function replayHash(value: any): string {
  return crypto.createHash("sha256").update(String(value || "")).digest("hex");
}

function safeReplayKey(value: any, fallback = ""): string {
  const clean = safeLookupText(value || fallback, 160).replace(/[^a-zA-Z0-9:_#@.\-]/g, "");
  return clean.slice(0, 160);
}

function cookieSecureFlag() {
  return process.env.NODE_ENV === "production" ? "; Secure" : "";
}

function setSecureSessionCookie(res: any, token: string) {
  res.setHeader(
    "Set-Cookie",
    `secure_session=${token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=86400${cookieSecureFlag()}`
  );
}

function clearSecureSessionCookie(res: any) {
  res.setHeader("Set-Cookie", `secure_session=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${cookieSecureFlag()}`);
}

function cleanupReplaySecurityStores(db: any) {
  const now = Date.now();

  db.activeSessions = (Array.isArray(db.activeSessions) ? db.activeSessions : [])
    .filter((session: any) => Number(session.expiresAtMs || 0) > now)
    .slice(0, 5000);

  db.usedReplayNonces = (Array.isArray(db.usedReplayNonces) ? db.usedReplayNonces : [])
    .filter((nonce: any) => Number(nonce.expiresAtMs || 0) > now)
    .slice(0, 5000);

  db.checkoutReplayKeys = (Array.isArray(db.checkoutReplayKeys) ? db.checkoutReplayKeys : [])
    .filter((entry: any) => Number(entry.expiresAtMs || 0) > now)
    .slice(0, 3000);

  db.tallyGatewayReplayKeys = (Array.isArray(db.tallyGatewayReplayKeys) ? db.tallyGatewayReplayKeys : [])
    .filter((entry: any) => Number(entry.expiresAtMs || 0) > now)
    .slice(0, 3000);
}

function registerServerSession(db: any, tokenId: string, userId: string, role: string) {
  cleanupReplaySecurityStores(db);
  if (role === "admin" || role === "supreme") {
    db.activeSessions = db.activeSessions.filter((session: { userId: string }) => session.userId !== userId);
  }
  db.activeSessions.unshift({
    tokenId,
    userId,
    role,
    createdAt: new Date().toISOString(),
    expiresAtMs: Date.now() + SESSION_MAX_AGE_MS,
  });
  db.activeSessions = db.activeSessions.slice(0, 5000);
}

function revokeServerSession(db: any, tokenId: string) {
  if (!tokenId) return;
  db.activeSessions = (Array.isArray(db.activeSessions) ? db.activeSessions : [])
    .filter((session: any) => String(session.tokenId || "") !== String(tokenId));
}

function isServerSessionActive(db: any, tokenId: string, userId: string) {
  cleanupReplaySecurityStores(db);
  return (db.activeSessions || []).some((session: any) =>
    String(session.tokenId || "") === String(tokenId) &&
    String(session.userId || "") === String(userId) &&
    Number(session.expiresAtMs || 0) > Date.now()
  );
}

function createCheckoutIdempotencyKey(req: any, userId: string) {
  const provided =
    req.headers["x-idempotency-key"] ||
    req.headers["idempotency-key"] ||
    req.body?.idempotencyKey ||
    req.body?.checkoutRequestId ||
    "";

  const safeProvided = safeReplayKey(provided);
  if (safeProvided) return `${userId}:${safeProvided}`;

  return `${userId}:body:${replayHash(JSON.stringify({
    items: req.body?.items || [],
    paymentMethod: req.body?.paymentMethod || "",
    sessionId: req.body?.sessionId || "",
    deliveryAddress: req.body?.deliveryAddress || "",
  }))}`;
}

function getReplayHeaderNonce(req: any) {
  return safeReplayKey(
    req.headers["x-request-nonce"] ||
    req.headers["x-replay-nonce"] ||
    req.body?.requestNonce ||
    "",
    ""
  );
}

function registerReplayNonce(db: any, scope: string, nonce: string, userId = "") {
  if (!nonce) return { ok: true };
  cleanupReplaySecurityStores(db);

  const nonceHash = replayHash(`${scope}:${userId}:${nonce}`);
  db.usedReplayNonces = Array.isArray(db.usedReplayNonces) ? db.usedReplayNonces : [];

  if (db.usedReplayNonces.some((entry: any) => entry.hash === nonceHash)) {
    return { ok: false, error: "Replay request blocked. This nonce was already used." };
  }

  db.usedReplayNonces.unshift({
    hash: nonceHash,
    scope,
    userId,
    createdAt: new Date().toISOString(),
    expiresAtMs: Date.now() + REPLAY_NONCE_TTL_MS,
  });
  db.usedReplayNonces = db.usedReplayNonces.slice(0, 5000);
  return { ok: true };
}

function findCheckoutReplay(db: any, key: string) {
  cleanupReplaySecurityStores(db);
  return (db.checkoutReplayKeys || []).find((entry: any) =>
    entry.key === key &&
    Number(entry.expiresAtMs || 0) > Date.now()
  );
}

function saveCheckoutReplay(db: any, key: string, response: any) {
  cleanupReplaySecurityStores(db);
  db.checkoutReplayKeys = Array.isArray(db.checkoutReplayKeys) ? db.checkoutReplayKeys : [];
  db.checkoutReplayKeys.unshift({
    key,
    response,
    createdAt: new Date().toISOString(),
    expiresAtMs: Date.now() + CHECKOUT_IDEMPOTENCY_TTL_MS,
  });
  db.checkoutReplayKeys = db.checkoutReplayKeys.slice(0, 3000);
}

function checkTallyGatewayReplay(db: any, rawXml: string, reference = "") {
  cleanupReplaySecurityStores(db);
  const key = replayHash(`${reference || ""}:${rawXml}`);
  db.tallyGatewayReplayKeys = Array.isArray(db.tallyGatewayReplayKeys) ? db.tallyGatewayReplayKeys : [];

  if (db.tallyGatewayReplayKeys.some((entry: any) => entry.key === key && Number(entry.expiresAtMs || 0) > Date.now())) {
    return { ok: false, key };
  }

  db.tallyGatewayReplayKeys.unshift({
    key,
    reference,
    createdAt: new Date().toISOString(),
    expiresAtMs: Date.now() + REPLAY_NONCE_TTL_MS,
  });
  db.tallyGatewayReplayKeys = db.tallyGatewayReplayKeys.slice(0, 3000);
  return { ok: true, key };
}

// Crytographically signed session token (simulating full JWT but with zero-dependency HMAC-SHA256)
const COOKIE_SECRET = requireRuntimeSecret("COOKIE_SECRET", 32);
function createSessionToken(userId: string, role: string, tokenId = crypto.randomUUID()): string {
  const payload = JSON.stringify({
    userId,
    role,
    tokenId,
    iat: Date.now(),
    exp: Date.now() + SESSION_MAX_AGE_MS,
  });
  const iv = crypto.randomBytes(12).toString("hex");
  // Encrypt the payload so client cannot read details in state (End-to-End Cryptography)
  const encBytes = encryptField(payload);
  const hmac = crypto.createHmac("sha256", COOKIE_SECRET);
  hmac.update(`${encBytes.ciphertext}.${encBytes.iv}.${encBytes.tag}`);
  const signature = hmac.digest("hex");
  return `${encBytes.ciphertext}.${encBytes.iv}.${encBytes.tag}.${signature}`;
}

function verifySessionToken(token: string): { userId: string; role: string; tokenId: string } | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 4) return null;
    const [ciphertext, iv, tag, signature] = parts;

    // Verify Signature
    const hmac = crypto.createHmac("sha256", COOKIE_SECRET);
    hmac.update(`${ciphertext}.${iv}.${tag}`);
    const expectedSignature = hmac.digest("hex");
    if (signature !== expectedSignature) return null;

    // Decrypt Payload
    const decrypted = decryptField(ciphertext, iv, tag);
    const parsed = JSON.parse(decrypted);

    if (Date.now() > parsed.exp) return null; // Expired
    if (!parsed.tokenId) return null;
    return { userId: parsed.userId, role: parsed.role, tokenId: parsed.tokenId };
  } catch (e) {
    return null;
  }
}

// ==========================================
// 2. SECURE PORTABLE DATA ENGINE
// ==========================================
interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  mobile?: string;
  address?: string;
  area?: string;
  passwordHash: string;
  passwordSalt: string;
  customerPinHash?: string;
  customerPinSalt?: string;
  role: "admin" | "supreme" | "customer";
  createdAt: string;
}

const authAttempts = new Map<string, { count: number; expiresAt: number }>();
const AUTH_LIMIT_WINDOW = 15 * 60 * 1000;

function allowAuthAttempt(key: string, maximum: number): boolean {
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (entry && entry.expiresAt > now) {
    if (entry.count >= maximum) return false;
    entry.count++;
    return true;
  }
  if (authAttempts.size >= 10000) {
    for (const [subject, value] of authAttempts) {
      if (value.expiresAt <= now) authAttempts.delete(subject);
    }
    if (!entry && authAttempts.size >= 10000) return false;
  }
  authAttempts.set(key, { count: 1, expiresAt: now + AUTH_LIMIT_WINDOW });
  return true;
}

function customerSessionUser(user: User) {
  return {
    id: user.id, name: user.name, email: user.email,
    phone: user.phone || user.mobile || "", address: user.address || "", area: user.area || "", role: user.role,
  };
}

interface Product {
  id: string;
  tallyItemCode: string;
  name: string;              // display name shown on website
  clientName?: string;       // admin/Supreme custom name override
  tallyGivenName?: string;   // original name coming from Tally
  imageUrl?: string;         // old direct image URL/path support
  hdImageUrl?: string;       // old high-quality direct image URL/path support
  imagePublicId?: string;    // ImageKit public ID, e.g. products/oil/dalda-1l
  imageAlt?: string;         // accessible image alt text
  image?: string | { publicId?: string; alt?: string; url?: string }; // backward-compatible image field
  websiteCodes?: string[];   // matched Tally website tags like ##1, ##2, ##3
  packOptionsGrams?: number[]; // customer selectable package weights in grams
  packMrp?: Record<string, number>;       // MRP per pack, calculated from Stock Item Alteration MRP
  packDiscounts?: Record<string, number>; // Discount % per pack from Tally Alt+R/group price list when available
  packPrices?: Record<string, number>;    // Final customer price per pack
  baseMrp?: number;                       // 1kg/base MRP from Stock Item Alteration
  sellingPrice?: number;                  // final selling price saved by selling price engine
  packSellingPrices?: Record<string, number>; // same as packPrices, explicit SellingPrice field by weight
  fallbackC?: number | null;              // fallback selling price from Description C value
  fallbackUPI?: number | null;            // fallback selling price from Description UPI value
  baseRateSource?: string;                // where base rate came from: MRP_Rate exact field
  baseRateValid?: boolean;                // true only when MRP_Rate is numeric and > 0
  pricingValidation?: string[];           // debug notes for wrong/missing base rate
  descriptionDiscountPercent?: number | null; // C/UPI percent from Description, used when table row is missing
  goniEnabled?: boolean;
  goniVisibility?: "show" | "hide" | "default";
  goniSizeKg?: number;
  goniDiscountPercent?: number | null;
  goniMrp?: number;
  goniPrice?: number;
  costPrice?: number;            // seller purchase/cost price for margin-safe Smart Saving
  purchasePrice?: number;        // alternate cost field
  minOfferPrice?: number;        // absolute minimum selling price allowed in Smart Saving
  minSmartSavingProfit?: number; // minimum profit required after Smart Saving discount
  maxSmartSavingDiscountPercent?: number; // maximum discount allowed on suggested product
  smartSavingEnabled?: boolean;  // allow/disallow product in Smart Saving suggestions
  smartSavingFinalPrice?: number; // exact final selling price of the suggested add-on
  smartSavingCartDiscount?: number; // total discount distributed across existing cart lines
  smartSavingDiscountPerLine?: number; // preferred discount per eligible cart line
  smartSavingMaxDiscountLines?: number; // maximum existing cart lines receiving discount
  smartSavingPlacement?: "cart" | "checkout" | "both";
  smartSavingMinCartLines?: number;
  smartSavingMinCartTotal?: number;
  smartSavingPriority?: number;
  smartSavingTriggerMatch?: "any" | "all";
  smartSavingStartAt?: string;
  smartSavingEndAt?: string;
  relatedKeywords?: string;      // manual pairing terms: bread,milk,tea,rice
  relatedProductIds?: string[] | string; // manual pairing product ids
  expiryDate?: string;           // optional expiry date for risk filtering
  popularityScore?: number;     // calculated from order history
  soldQuantity?: number;        // exact sold quantity from order history
  orderCount?: number;          // exact number of order lines
  category: string;
  price: number;
  stock: number;
  stockSource?: "tally" | "admin" | "local";
  unit: string;
  description: string;
  lastSyncedFromTally?: string;
  syncStatus: "synced" | "pending" | "error";
}

type InvoiceLayoutStyle = "classic" | "modern" | "minimal";

interface InvoiceSettings {
  businessName: string;
  invoiceTitle: string;
  invoicePrefix: string;
  logoUrl: string;
  gstin: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  terms: string;
  returnPolicy: string;
  footerNote: string;
  signatureLabel: string;
  layout: InvoiceLayoutStyle;
  accentColor: string;
  showGstBreakup: boolean;
  defaultGstPercent: number;
}

interface CheckoutPolicySettings {
  title: string;
  checkboxLabel: string;
  policyText: string;
  updatedAt: string;
  updatedBy: string;
}

type OrderOperationalStatus = "placed" | "taken" | "shipped" | "received";

interface OrderStatusHistoryEntry {
  id: string;
  status: OrderOperationalStatus;
  timestamp: string;
  changedById: string;
  changedByName: string;
  changedByRole: "customer" | "admin" | "supreme" | "system";
  note?: string;
}

interface OrderActivityEntry {
  id: string;
  type: "created" | "seen" | "snoozed" | "status_changed" | "reminder";
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: "customer" | "admin" | "supreme" | "system";
  details?: string;
}

interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  deliveryAddress?: string;
  deliveryArea?: string;
  customerPhone?: string;
  expectedDelivery?: string;
  deliveryWithinFiveKmConfirmed?: boolean;
  policyAcceptedAt?: string;
  policyVersion?: string;
  policySnapshot?: CheckoutPolicySettings;
  whatsappConfirmationStatus?: string;
  whatsappConfirmationUpdatedAt?: string;
  items: { productId: string; name: string; quantity: number; price: number; total: number }[];
  totalAmount: number;
  paymentMethod: string;
  createdAt: string;
  orderStatus: OrderOperationalStatus;
  statusUpdatedAt: string;
  statusHistory: OrderStatusHistoryEntry[];
  activityLog: OrderActivityEntry[];
  takenAt?: string;
  shippedAt?: string;
  receivedAt?: string;
  adminSeenAt?: string;
  adminSeenBy?: string;
  notificationSnoozedUntil?: string;
  notificationSnoozedBy?: string;
  notificationSnoozeCount?: number;
  invoiceNumber?: string;
  invoiceIssuedAt?: string;
  invoiceSettingsSnapshot?: InvoiceSettings;
  tallyStatus: "synced" | "pending" | "error";
  tallyVoucherId?: string;
  // Encrypted billing card details (at rest)
  encryptedPayment: {
    ciphertext: string;
    iv: string;
    tag: string;
  } | null;
}

interface TallySyncLog {
  id: string;
  timestamp: string;
  syncType: string;
  status: "success" | "failed";
  recordsCount: number;
  message: string;
}

interface WebsiteNotification {
  id: string;
  timestamp: string;
  title: string;
  message: string;
  channel: "website" | "whatsapp" | "sms";
  audience: "all" | "customers" | "admins" | "single";
  targetEmail?: string;
  sentBy: string;
  status: "drafted" | "queued" | "sent";
}

interface HomeAd {
  id: string;
  title: string;
  subtitle: string;
  imageUrl?: string;
  link?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface SupportMessage {
  id: string;
  senderRole: "customer" | "admin" | "supreme" | "system";
  senderName: string;
  message: string;
  timestamp: string;
}

interface SupportChat {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  subject: string;
  status: "open" | "pending" | "resolved";
  createdAt: string;
  updatedAt: string;
  messages: SupportMessage[];
}

interface ChangeLog {
  id: string;
  timestamp: string;
  action: string;
  details: string;
  user: string;
}

interface DatabaseSchema {
  users: User[];
  products: Product[];
  storeControls?: StoreControls;
  storefrontProductOrder?: string[];
  orders: Order[];
  tallySyncLogs: TallySyncLog[];
  changeLogs: ChangeLog[];
  notifications?: WebsiteNotification[];
  homeAds?: HomeAd[];
  supportChats?: SupportChat[];
  tallyProductCodes?: string[];
  tallyCodeCategories?: Record<string, string>;
  tallyWebsiteRootGroup?: string;
  tallyWebsiteSubgroups?: string[];
  tallyCodeButtonImages?: Record<string, { imageUrl?: string; imagePublicId?: string; alt?: string }>;
  tallyCodePackOptions?: Record<string, number[]>;
  lastAutoTallySyncAt?: string;
  tallyAutoSyncMinutes?: 5 | 10 | 30 | 60;
  websiteMaintenance?: boolean;
  websiteMaintenanceUpdatedAt?: string;
  websiteMaintenanceUpdatedBy?: string;
  invoiceSettings?: InvoiceSettings;
  checkoutPolicySettings?: CheckoutPolicySettings;
  supremeRateListConfig?: any;
  orderSequence?: {
    dateKey: string;
    count: number;
  };
  tallyConnectivity: {
    status: "online" | "offline";
    ipAddress: string;
    port: number;
    companyName: string;
  };
}


const DEFAULT_INVOICE_SETTINGS: InvoiceSettings = {
  businessName: "Amit RJ Mart",
  invoiceTitle: "Tax Invoice",
  invoicePrefix: "INV",
  logoUrl: "",
  gstin: "",
  address: "",
  phone: "",
  email: "",
  website: "amitrjmart.com",
  terms: "Please verify the items and quantities at the time of delivery.",
  returnPolicy: "Report missing, damaged, expired, or incorrect items through Help Chat.",
  footerNote: "Thank you for shopping with Amit RJ Mart.",
  signatureLabel: "Authorized Signatory",
  layout: "modern",
  accentColor: "#145C35",
  showGstBreakup: false,
  defaultGstPercent: 0,
};

const DEFAULT_CHECKOUT_POLICY_SETTINGS: CheckoutPolicySettings = {
  title: "Order and delivery policy",
  checkboxLabel: "I have read and agree to the order, delivery, cancellation and return policy.",
  policyText: [
    "Expected delivery is 24–48 hours.",
    "An order may be cancelled or delayed because of weather, vehicle maintenance, road blockage, stock or another unavoidable operational issue.",
    "Customers should check delivered items while the delivery person is present. After the delivery person leaves, the store is not responsible for unreported visible shortages or damage.",
    "Expired or eligible returnable items must be brought to the store within 3 days of delivery. Returns are accepted only for registered customers after verification.",
    "Delivery is available only within 5 km of the store.",
    "The store may decline or cancel an order when any operational, safety, stock or service condition prevents fulfilment."
  ].join("\n"),
  updatedAt: "",
  updatedBy: "System",
};

function normalizeCheckoutPolicySettings(value: any): CheckoutPolicySettings {
  const source = value && typeof value === "object" ? value : {};
  return {
    title: safePayloadText(source.title || DEFAULT_CHECKOUT_POLICY_SETTINGS.title, 120).trim() || DEFAULT_CHECKOUT_POLICY_SETTINGS.title,
    checkboxLabel: safePayloadText(source.checkboxLabel || DEFAULT_CHECKOUT_POLICY_SETTINGS.checkboxLabel, 300).trim() || DEFAULT_CHECKOUT_POLICY_SETTINGS.checkboxLabel,
    policyText: safePayloadText(source.policyText || DEFAULT_CHECKOUT_POLICY_SETTINGS.policyText, 6000).trim() || DEFAULT_CHECKOUT_POLICY_SETTINGS.policyText,
    updatedAt: safePayloadText(source.updatedAt || "", 80),
    updatedBy: safePayloadText(source.updatedBy || "System", 160),
  };
}

function checkoutPolicyVersion(settings: CheckoutPolicySettings): string {
  return crypto
    .createHash("sha256")
    .update(`${settings.title}\n${settings.checkboxLabel}\n${settings.policyText}`)
    .digest("hex")
    .slice(0, 24);
}

function orderInvoiceShareSignature(order: Order, expiresAtMs: number): string {
  return crypto
    .createHmac("sha256", COOKIE_SECRET)
    .update(`${order.id}|${order.userId}|${order.invoiceNumber || ""}|${expiresAtMs}`)
    .digest("hex");
}

function safePublicBaseUrl(req: any): string {
  const configured = String(process.env.PUBLIC_BASE_URL || "").trim().replace(/\/+$/, "");
  if (configured) return configured;
  const protocol = String(req.protocol || "http");
  const host = String(req.get?.("host") || "localhost:3000");
  return `${protocol}://${host}`;
}

function buildOrderInvoiceShareUrl(req: any, order: Order): string {
  const expiresAtMs = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const token = orderInvoiceShareSignature(order, expiresAtMs);
  return `${safePublicBaseUrl(req)}/api/public/orders/${encodeURIComponent(order.id)}/confirmation.pdf?expires=${expiresAtMs}&token=${token}`;
}

function resolveStoreWhatsAppNumber(db: DatabaseSchema): string {
  return normalizeWhatsAppNumber(
    process.env.STORE_WHATSAPP_NUMBER ||
    db.invoiceSettings?.phone ||
    ""
  );
}


function normalizeInvoiceHexColor(value: any): string {
  const clean = String(value || "").trim().toUpperCase();
  return /^#[0-9A-F]{6}$/.test(clean) ? clean : DEFAULT_INVOICE_SETTINGS.accentColor;
}


function resolveRateListProductName(product: any): string {
  const candidates = [
    product?.clientName,
    product?.name,
    product?.itemName,
    product?.tallyGivenName,
  ];

  for (const candidate of candidates) {
    const value = safePayloadText(candidate || "", 200).trim();
    if (value && value !== "[object Object]") return value;
  }

  return "Product";
}

function resolveRateListProductPrice(product: any): number {
  const candidates = [
    product?.totalPrice,
    product?.sellingPrice,
    product?.price,
    product?.rate,
  ];

  for (const candidate of candidates) {
    const numeric = Number(candidate);
    if (Number.isFinite(numeric) && numeric > 0) {
      return Math.round(numeric * 100) / 100;
    }
  }

  return 0;
}

function normalizeSupremeRateListConfig(value: any, products: any[], invoiceSettings?: any) {
  const source = value && typeof value === "object" ? value : {};
  const productIds = new Set(
    [
      ...(Array.isArray(products) ? products : [])
        .map((product: any) => String(product?.id || "").trim()),
      ...(Array.isArray(source.selectedItems) ? source.selectedItems : [])
        .map((item: any) => String(item?.id || "").trim()),
      ...(Array.isArray(source.fixedPhotoItems) ? source.fixedPhotoItems : [])
        .map((item: any) => String(item?.id || "").trim()),
    ].filter(Boolean)
  );

  const selectedProductIds = Array.from(
    new Set(
      (Array.isArray(source.selectedProductIds) ? source.selectedProductIds : [])
        .map((id: any) => String(id || "").trim())
        .filter((id: string) => Boolean(id) && productIds.has(id))
    )
  );

  const fixedPhotoProductIds = Array.from(
    new Set(
      (Array.isArray(source.fixedPhotoProductIds) ? source.fixedPhotoProductIds : [])
        .map((id: any) => String(id || "").trim())
        .filter((id: string) => Boolean(id) && productIds.has(id))
    )
  );

  const fallbackTitle = safePayloadText(
    (invoiceSettings && invoiceSettings.businessName) || "Amit RJ Mart",
    120
  ) || "Amit RJ Mart";

  return {
    title:
      safePayloadText(source.title || `${fallbackTitle} Rate List`, 120).trim() ||
      `${fallbackTitle} Rate List`,
    selectedProductIds,
    fixedPhotoProductIds,
    updatedAt: safePayloadText(source.updatedAt || "", 60),
    updatedBy: safePayloadText(source.updatedBy || "", 160),
  };
}

function csvCell(value: any): string {
  const text = String(value ?? "");
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function slugifyFilePart(value: any): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "rate-list";
}

function rateListXmlEscape(value: any): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function rateListColumnName(index: number): string {
  let value = index + 1;
  let output = "";

  while (value > 0) {
    const remainder = (value - 1) % 26;
    output = String.fromCharCode(65 + remainder) + output;
    value = Math.floor((value - 1) / 26);
  }

  return output;
}

function rateListCrc32(buffer: Buffer): number {
  let crc = 0xffffffff;

  for (const byte of buffer) {
    crc ^= byte;

    for (let bit = 0; bit < 8; bit += 1) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }

  return (crc ^ 0xffffffff) >>> 0;
}

function rateListDosDateTime(date = new Date()): { time: number; date: number } {
  const year = Math.max(1980, date.getFullYear());

  return {
    time:
      (date.getHours() << 11) |
      (date.getMinutes() << 5) |
      Math.floor(date.getSeconds() / 2),
    date:
      ((year - 1980) << 9) |
      ((date.getMonth() + 1) << 5) |
      date.getDate(),
  };
}

function buildStoredZip(entries: Array<{ name: string; data: string | Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  const timestamp = rateListDosDateTime();

  for (const entry of entries) {
    const nameBuffer = Buffer.from(entry.name.replace(/\\/g, "/"), "utf8");
    const dataBuffer = Buffer.isBuffer(entry.data)
      ? entry.data
      : Buffer.from(entry.data, "utf8");
    const crc = rateListCrc32(dataBuffer);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(timestamp.time, 10);
    localHeader.writeUInt16LE(timestamp.date, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuffer.length, 18);
    localHeader.writeUInt32LE(dataBuffer.length, 22);
    localHeader.writeUInt16LE(nameBuffer.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuffer, dataBuffer);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(timestamp.time, 12);
    centralHeader.writeUInt16LE(timestamp.date, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuffer.length, 20);
    centralHeader.writeUInt32LE(dataBuffer.length, 24);
    centralHeader.writeUInt16LE(nameBuffer.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuffer);
    offset += localHeader.length + nameBuffer.length + dataBuffer.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(centralDirectory.length, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirectory, endRecord]);
}

function buildRateListXlsx(
  title: string,
  items: Array<{ name: string; price: number }>
): Buffer {
  const rows = [
    ["Name", "Price"],
    ...items.map(item => [item.name, item.price]),
  ];

  const sheetRows = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, columnIndex) => {
          const reference = `${rateListColumnName(columnIndex)}${rowIndex + 1}`;

          if (columnIndex === 1 && rowIndex > 0) {
            const numeric = Number(value || 0);
            return `<c r="${reference}" s="2"><v>${Number.isFinite(numeric) ? numeric : 0}</v></c>`;
          }

          const style = rowIndex === 0 ? 1 : 0;
          return `<c r="${reference}" t="inlineStr" s="${style}"><is><t>${rateListXmlEscape(value)}</t></is></c>`;
        })
        .join("");

      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join("");

  const worksheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
    <col min="1" max="1" width="48" customWidth="1"/>
    <col min="2" max="2" width="16" customWidth="1"/>
  </cols>
  <sheetData>${sheetRows}</sheetData>
  <autoFilter ref="A1:B${rows.length}"/>
  <pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
</worksheet>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Rate List" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="₹#,##0.00"/>
  </numFmts>
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/><family val="2"/></font>
    <font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/><family val="2"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF145C35"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD9E7DE"/></left>
      <right style="thin"><color rgb="FFD9E7DE"/></right>
      <top style="thin"><color rgb="FFD9E7DE"/></top>
      <bottom style="thin"><color rgb="FFD9E7DE"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center"/>
    </xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelationships = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookRelationships = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  return buildStoredZip([
    { name: "[Content_Types].xml", data: contentTypes },
    { name: "_rels/.rels", data: rootRelationships },
    { name: "xl/workbook.xml", data: workbook },
    { name: "xl/_rels/workbook.xml.rels", data: workbookRelationships },
    { name: "xl/worksheets/sheet1.xml", data: worksheet },
    { name: "xl/styles.xml", data: styles },
  ]);
}

function normalizeInvoiceSettings(value: any): InvoiceSettings {
  const source = value && typeof value === "object" ? value : {};
  const layout = ["classic", "modern", "minimal"].includes(String(source.layout || ""))
    ? String(source.layout) as InvoiceLayoutStyle
    : DEFAULT_INVOICE_SETTINGS.layout;
  const gstPercent = Math.max(0, Math.min(100, Number(source.defaultGstPercent || 0)));

  return {
    businessName: safePayloadText(source.businessName || DEFAULT_INVOICE_SETTINGS.businessName, 120),
    invoiceTitle: safePayloadText(source.invoiceTitle || DEFAULT_INVOICE_SETTINGS.invoiceTitle, 80),
    invoicePrefix: safePayloadText(source.invoicePrefix || DEFAULT_INVOICE_SETTINGS.invoicePrefix, 12)
      .replace(/[^A-Za-z0-9_-]/g, "")
      .slice(0, 12) || "INV",
    logoUrl: safePayloadText(source.logoUrl || "", 50000),
    gstin: safePayloadText(source.gstin || "", 40).toUpperCase(),
    address: safePayloadText(source.address || "", 600),
    phone: safePayloadText(source.phone || "", 80),
    email: safePayloadText(source.email || "", 160),
    website: safePayloadText(source.website || "", 160),
    terms: safePayloadText(source.terms || DEFAULT_INVOICE_SETTINGS.terms, 1200),
    returnPolicy: safePayloadText(source.returnPolicy || DEFAULT_INVOICE_SETTINGS.returnPolicy, 1200),
    footerNote: safePayloadText(source.footerNote || DEFAULT_INVOICE_SETTINGS.footerNote, 500),
    signatureLabel: safePayloadText(source.signatureLabel || DEFAULT_INVOICE_SETTINGS.signatureLabel, 100),
    layout,
    accentColor: normalizeInvoiceHexColor(source.accentColor),
    showGstBreakup: source.showGstBreakup === true,
    defaultGstPercent: Number.isFinite(gstPercent) ? Math.round(gstPercent * 100) / 100 : 0,
  };
}

function invoiceNumberForOrder(order: Pick<Order, "orderNumber" | "id">, settings: InvoiceSettings): string {
  const cleanOrder = String(order.orderNumber || "")
    .replace(/^AJM[-_]?/i, "")
    .replace(/[^A-Za-z0-9_-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  const fallback = String(order.id || crypto.randomUUID()).replace(/[^A-Za-z0-9]/g, "").slice(-12);
  return `${settings.invoicePrefix}-${cleanOrder || fallback}`;
}

function ensureOrderInvoice(db: DatabaseSchema, order: Order): boolean {
  let changed = false;
  const currentSettings = normalizeInvoiceSettings(db.invoiceSettings);

  if (!order.invoiceNumber) {
    order.invoiceNumber = invoiceNumberForOrder(order, currentSettings);
    changed = true;
  }
  if (!order.invoiceIssuedAt) {
    order.invoiceIssuedAt = String(order.createdAt || new Date().toISOString());
    changed = true;
  }
  if (!order.invoiceSettingsSnapshot) {
    order.invoiceSettingsSnapshot = currentSettings;
    changed = true;
  } else {
    order.invoiceSettingsSnapshot = normalizeInvoiceSettings(order.invoiceSettingsSnapshot);
  }

  return changed;
}

function sanitizePdfText(value: any): string {
  return String(value ?? "")
    .replace(/₹/g, "Rs. ")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/•/g, "-")
    .replace(/→/g, "->")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?")
    .replace(/\s+/g, " ")
    .trim();
}

function pdfEscape(value: any): string {
  return sanitizePdfText(value)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function invoiceRgb(hex: string): [number, number, number] {
  const clean = normalizeInvoiceHexColor(hex).slice(1);
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function pdfNumber(value: number): string {
  return Number(value.toFixed(3)).toString();
}

function approximatePdfTextWidth(text: string, size: number, bold = false): number {
  return sanitizePdfText(text).length * size * (bold ? 0.56 : 0.50);
}

function wrapPdfText(value: any, maxWidth: number, size: number, bold = false): string[] {
  const clean = sanitizePdfText(value);
  if (!clean) return [];
  const words = clean.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || approximatePdfTextWidth(candidate, size, bold) <= maxWidth) {
      current = candidate;
      continue;
    }
    lines.push(current);
    current = word;
  }
  if (current) lines.push(current);
  return lines;
}

interface InvoicePdfImage {
  width: number;
  height: number;
  colorSpace: "DeviceRGB" | "DeviceGray";
  filter: "DCTDecode" | "FlateDecode";
  data: Buffer;
}

function jpegDimensions(data: Buffer): { width: number; height: number } | null {
  if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) return null;
  let offset = 2;
  const sofMarkers = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

  while (offset + 8 < data.length) {
    if (data[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < data.length && data[offset] === 0xff) offset += 1;
    const marker = data[offset++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (offset + 2 > data.length) break;
    const length = data.readUInt16BE(offset);
    if (length < 2 || offset + length > data.length) break;
    if (sofMarkers.has(marker) && length >= 7) {
      return {
        height: data.readUInt16BE(offset + 3),
        width: data.readUInt16BE(offset + 5),
      };
    }
    offset += length;
  }
  return null;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePngForPdf(data: Buffer): InvoicePdfImage | null {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (data.length < 33 || !data.subarray(0, 8).equals(signature)) return null;

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlace = 0;
  const idat: Buffer[] = [];

  while (offset + 12 <= data.length) {
    const length = data.readUInt32BE(offset);
    const type = data.toString("ascii", offset + 4, offset + 8);
    const chunkStart = offset + 8;
    const chunkEnd = chunkStart + length;
    if (chunkEnd + 4 > data.length) return null;

    if (type === "IHDR") {
      width = data.readUInt32BE(chunkStart);
      height = data.readUInt32BE(chunkStart + 4);
      bitDepth = data[chunkStart + 8];
      colorType = data[chunkStart + 9];
      interlace = data[chunkStart + 12];
    } else if (type === "IDAT") {
      idat.push(data.subarray(chunkStart, chunkEnd));
    } else if (type === "IEND") {
      break;
    }
    offset = chunkEnd + 4;
  }

  if (!width || !height || bitDepth !== 8 || interlace !== 0 || !idat.length) return null;
  const sourceChannels = colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 6 ? 4 : 0;
  if (!sourceChannels) return null;

  const stride = width * sourceChannels;
  const expected = (stride + 1) * height;
  if (!Number.isSafeInteger(expected) || expected > 32 * 1024 * 1024) return null;
  let inflated: Buffer;
  try {
    inflated = inflateSync(Buffer.concat(idat), { maxOutputLength: expected });
  } catch {
    return null;
  }
  if (inflated.length !== expected) return null;

  const reconstructed = Buffer.alloc(stride * height);
  let inputOffset = 0;
  for (let row = 0; row < height; row += 1) {
    const filter = inflated[inputOffset++];
    const rowOffset = row * stride;
    const previousOffset = (row - 1) * stride;

    for (let x = 0; x < stride; x += 1) {
      const raw = inflated[inputOffset++];
      const left = x >= sourceChannels ? reconstructed[rowOffset + x - sourceChannels] : 0;
      const up = row > 0 ? reconstructed[previousOffset + x] : 0;
      const upLeft = row > 0 && x >= sourceChannels
        ? reconstructed[previousOffset + x - sourceChannels]
        : 0;

      let value = raw;
      if (filter === 1) value = (raw + left) & 255;
      else if (filter === 2) value = (raw + up) & 255;
      else if (filter === 3) value = (raw + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) value = (raw + paethPredictor(left, up, upLeft)) & 255;
      else if (filter !== 0) return null;
      reconstructed[rowOffset + x] = value;
    }
  }

  if (colorType === 0) {
    return {
      width,
      height,
      colorSpace: "DeviceGray",
      filter: "FlateDecode",
      data: deflateSync(reconstructed),
    };
  }

  const rgb = Buffer.alloc(width * height * 3);
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const sourceOffset = pixel * sourceChannels;
    const targetOffset = pixel * 3;
    const alpha = sourceChannels === 4 ? reconstructed[sourceOffset + 3] : 255;
    for (let channel = 0; channel < 3; channel += 1) {
      const source = reconstructed[sourceOffset + channel];
      rgb[targetOffset + channel] = Math.round((source * alpha + 255 * (255 - alpha)) / 255);
    }
  }

  return {
    width,
    height,
    colorSpace: "DeviceRGB",
    filter: "FlateDecode",
    data: deflateSync(rgb),
  };
}

async function loadInvoiceLogo(sourceValue: string): Promise<InvoicePdfImage | null> {
  const source = String(sourceValue || "").trim();
  if (!source) return null;

  const maxBytes = 1_500_000;
  let data: Buffer | null = null;
  try {
    const dataUrl = source.match(/^data:image\/(png|jpe?g);base64,([A-Za-z0-9+/=\s]+)$/i);
    if (dataUrl) {
      const encoded = dataUrl[2].replace(/\s+/g, "");
      if (encoded.length > Math.ceil(maxBytes / 3) * 4) return null;
      data = Buffer.from(encoded, "base64");
    } else if (source.startsWith("/")) {
      const relative = source.replace(/^\/+/, "");
      const publicRoot = path.resolve(process.cwd(), "public");
      const localPath = path.resolve(publicRoot, relative);
      if (!localPath.startsWith(publicRoot + path.sep)) return null;
      const resolved = fs.realpathSync(localPath);
      if (!resolved.startsWith(fs.realpathSync(publicRoot) + path.sep)) return null;
      const info = fs.statSync(resolved);
      if (!info.isFile() || info.size > maxBytes) return null;
      data = fs.readFileSync(resolved);
    } else if (/^https?:\/\//i.test(source)) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      try {
        const response = await fetch(source, { signal: controller.signal });
        if (!response.ok || !response.body || Number(response.headers.get("content-length")) > maxBytes) {
          controller.abort();
          return null;
        }
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let size = 0;
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > maxBytes) {
            controller.abort();
            return null;
          }
          chunks.push(value);
        }
        data = Buffer.concat(chunks, size);
      } finally {
        clearTimeout(timeout);
      }
    }
  } catch {
    return null;
  }

  if (!data || data.length === 0 || data.length > maxBytes) return null;
  const jpg = jpegDimensions(data);
  if (jpg) {
    return {
      width: jpg.width,
      height: jpg.height,
      colorSpace: "DeviceRGB",
      filter: "DCTDecode",
      data,
    };
  }
  return decodePngForPdf(data);
}

class InvoicePdfCanvas {
  commands: string[] = [];
  readonly width = 595.28;
  readonly height = 841.89;

  private topToPdfY(top: number, objectHeight = 0): number {
    return this.height - top - objectHeight;
  }

  text(value: any, x: number, top: number, size = 10, bold = false, color: [number, number, number] = [0.13, 0.15, 0.14]) {
    const clean = pdfEscape(value);
    if (!clean) return;
    const y = this.height - top - size;
    this.commands.push(
      `BT /${bold ? "F2" : "F1"} ${pdfNumber(size)} Tf ${color.map(pdfNumber).join(" ")} rg 1 0 0 1 ${pdfNumber(x)} ${pdfNumber(y)} Tm (${clean}) Tj ET`
    );
  }

  wrappedText(value: any, x: number, top: number, width: number, size = 10, bold = false, lineHeight = size * 1.35, color: [number, number, number] = [0.13, 0.15, 0.14]): number {
    const lines = wrapPdfText(value, width, size, bold);
    lines.forEach((line, index) => this.text(line, x, top + index * lineHeight, size, bold, color));
    return lines.length * lineHeight;
  }

  rect(x: number, top: number, width: number, height: number, fill: [number, number, number], radius = 0) {
    const y = this.topToPdfY(top, height);
    // PDF core has no rounded rectangle operator. Radius is accepted for API symmetry.
    void radius;
    this.commands.push(`q ${fill.map(pdfNumber).join(" ")} rg ${pdfNumber(x)} ${pdfNumber(y)} ${pdfNumber(width)} ${pdfNumber(height)} re f Q`);
  }

  strokeRect(x: number, top: number, width: number, height: number, stroke: [number, number, number], lineWidth = 0.7) {
    const y = this.topToPdfY(top, height);
    this.commands.push(`q ${stroke.map(pdfNumber).join(" ")} RG ${pdfNumber(lineWidth)} w ${pdfNumber(x)} ${pdfNumber(y)} ${pdfNumber(width)} ${pdfNumber(height)} re S Q`);
  }

  line(x1: number, top1: number, x2: number, top2: number, stroke: [number, number, number], lineWidth = 0.7) {
    const y1 = this.height - top1;
    const y2 = this.height - top2;
    this.commands.push(`q ${stroke.map(pdfNumber).join(" ")} RG ${pdfNumber(lineWidth)} w ${pdfNumber(x1)} ${pdfNumber(y1)} m ${pdfNumber(x2)} ${pdfNumber(y2)} l S Q`);
  }

  image(x: number, top: number, width: number, height: number) {
    const y = this.topToPdfY(top, height);
    this.commands.push(`q ${pdfNumber(width)} 0 0 ${pdfNumber(height)} ${pdfNumber(x)} ${pdfNumber(y)} cm /Im1 Do Q`);
  }
}

function pdfObjectStream(dictionary: string, data: Buffer): Buffer {
  return Buffer.concat([
    Buffer.from(`<< ${dictionary} /Length ${data.length} >>\nstream\n`, "latin1"),
    data,
    Buffer.from("\nendstream", "latin1"),
  ]);
}

function assembleInvoicePdf(pages: InvoicePdfCanvas[], logo: InvoicePdfImage | null): Buffer {
  const objects: Array<Buffer | null> = [null];
  const addObject = (body: Buffer | string): number => {
    const number = objects.length;
    objects.push(Buffer.isBuffer(body) ? body : Buffer.from(body, "latin1"));
    return number;
  };

  const catalogObject = addObject("");
  const pagesObject = addObject("");
  const regularFontObject = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const boldFontObject = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

  let imageObject = 0;
  if (logo) {
    const imageDictionary = `/Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /${logo.colorSpace} /BitsPerComponent 8 /Filter /${logo.filter}`;
    imageObject = addObject(pdfObjectStream(imageDictionary, logo.data));
  }

  const pageObjects: number[] = [];
  for (const page of pages) {
    const content = Buffer.from(page.commands.join("\n"), "latin1");
    const contentObject = addObject(pdfObjectStream("", content));
    const xObject = imageObject ? ` /XObject << /Im1 ${imageObject} 0 R >>` : "";
    const pageObject = addObject(
      `<< /Type /Page /Parent ${pagesObject} 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 ${regularFontObject} 0 R /F2 ${boldFontObject} 0 R >>${xObject} >> /Contents ${contentObject} 0 R >>`
    );
    pageObjects.push(pageObject);
  }

  objects[catalogObject] = Buffer.from(`<< /Type /Catalog /Pages ${pagesObject} 0 R >>`, "latin1");
  objects[pagesObject] = Buffer.from(
    `<< /Type /Pages /Count ${pageObjects.length} /Kids [${pageObjects.map(number => `${number} 0 R`).join(" ")}] >>`,
    "latin1"
  );

  const chunks: Buffer[] = [Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])];
  const offsets: number[] = [0];
  let currentOffset = chunks[0].length;

  for (let number = 1; number < objects.length; number += 1) {
    offsets[number] = currentOffset;
    const body = objects[number] || Buffer.from("", "latin1");
    const objectBuffer = Buffer.concat([
      Buffer.from(`${number} 0 obj\n`, "latin1"),
      body,
      Buffer.from("\nendobj\n", "latin1"),
    ]);
    chunks.push(objectBuffer);
    currentOffset += objectBuffer.length;
  }

  const xrefOffset = currentOffset;
  const xrefLines = [
    "xref",
    `0 ${objects.length}`,
    "0000000000 65535 f ",
    ...offsets.slice(1).map(offset => `${String(offset).padStart(10, "0")} 00000 n `),
    "trailer",
    `<< /Size ${objects.length} /Root ${catalogObject} 0 R >>`,
    "startxref",
    String(xrefOffset),
    "%%EOF",
  ];
  chunks.push(Buffer.from(xrefLines.join("\n") + "\n", "latin1"));
  return Buffer.concat(chunks);
}

function invoiceDateText(value: any): string {
  const date = new Date(String(value || ""));
  return Number.isFinite(date.getTime())
    ? date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })
    : "-";
}

function invoiceMoney(value: any): string {
  const amount = Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
  return `Rs. ${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

async function buildInvoicePdf(
  order: Order,
  settingsInput: InvoiceSettings,
  customer: { email?: string; phone?: string } = {}
): Promise<Buffer> {
  const settings = normalizeInvoiceSettings(settingsInput);
  const logo = await loadInvoiceLogo(settings.logoUrl);
  const accent = invoiceRgb(settings.accentColor);
  const dark: [number, number, number] = [0.10, 0.13, 0.12];
  const muted: [number, number, number] = [0.37, 0.42, 0.39];
  const pale: [number, number, number] = [0.94, 0.97, 0.95];
  const border: [number, number, number] = [0.82, 0.86, 0.83];
  const white: [number, number, number] = [1, 1, 1];
  const pages: InvoicePdfCanvas[] = [];

  const drawBrandHeader = (page: InvoicePdfCanvas, continuation = false): number => {
    if (settings.layout === "classic") {
      page.rect(0, 0, page.width, continuation ? 66 : 112, accent);
    } else if (settings.layout === "modern") {
      page.rect(0, 0, 12, continuation ? 70 : 126, accent);
      page.rect(28, continuation ? 64 : 116, 539, 2, accent);
    } else {
      page.line(36, continuation ? 63 : 112, 559, continuation ? 63 : 112, accent, 1.5);
    }

    const textColor = settings.layout === "classic" ? white : dark;
    const mutedHeader = settings.layout === "classic" ? [0.90, 0.96, 0.92] as [number, number, number] : muted;

    if (logo && !continuation) {
      const maxWidth = 58;
      const maxHeight = 58;
      const scale = Math.min(maxWidth / logo.width, maxHeight / logo.height);
      const drawWidth = Math.max(22, logo.width * scale);
      const drawHeight = Math.max(22, logo.height * scale);
      page.image(36, 25, drawWidth, drawHeight);
    } else if (!continuation) {
      page.rect(36, 25, 54, 54, settings.layout === "classic" ? [1, 1, 1] : accent);
      page.text((settings.businessName || "A").slice(0, 1).toUpperCase(), 55, 36, 24, true, settings.layout === "classic" ? accent : white);
    }

    const brandX = continuation ? 36 : 105;
    page.text(settings.businessName, brandX, continuation ? 19 : 25, continuation ? 16 : 21, true, textColor);
    if (!continuation) {
      let contactTop = 53;
      if (settings.address) {
        contactTop += page.wrappedText(settings.address, brandX, contactTop, 285, 8.5, false, 11, mutedHeader);
      }
      const contact = [settings.phone, settings.email, settings.website].filter(Boolean).join("  |  ");
      if (contact) page.text(contact, brandX, contactTop + 2, 8.5, false, mutedHeader);
    }

    page.text(settings.invoiceTitle, continuation ? 420 : 418, continuation ? 16 : 25, continuation ? 14 : 19, true, textColor);
    page.text(order.invoiceNumber || "Invoice", continuation ? 420 : 418, continuation ? 38 : 53, 9.5, false, mutedHeader);

    return continuation ? 82 : 138;
  };

  const drawInvoiceInfo = (page: InvoicePdfCanvas, top: number): number => {
    page.rect(36, top, 523, 86, pale);
    page.strokeRect(36, top, 523, 86, border);

    page.text("BILL TO", 50, top + 13, 8, true, accent);
    page.text(order.customerName || "Customer", 50, top + 28, 12, true, dark);
    let leftTop = top + 47;
    leftTop += page.wrappedText(order.deliveryAddress || "Address not supplied", 50, leftTop, 270, 8.5, false, 11, muted);
    const customerContact = [customer.phone, customer.email].filter(Boolean).join("  |  ");
    if (customerContact) page.text(customerContact, 50, Math.min(top + 73, leftTop + 1), 8, false, muted);

    const rightX = 365;
    const details: Array<[string, string]> = [
      ["Invoice date", invoiceDateText(order.invoiceIssuedAt || order.createdAt)],
      ["Order ID", order.orderNumber],
      ["Payment", order.paymentMethod || "-"],
      ["Status", ORDER_STATUS_LABELS[normalizeOrderOperationalStatus(order.orderStatus)]],
    ];
    details.forEach(([label, value], index) => {
      const rowTop = top + 12 + index * 17;
      page.text(label, rightX, rowTop, 8, false, muted);
      page.text(value, rightX + 66, rowTop, 8.5, true, dark);
    });
    return top + 102;
  };

  const tableColumns = {
    item: 42,
    qty: 360,
    rate: 415,
    amount: 497,
  };

  const drawTableHeader = (page: InvoicePdfCanvas, top: number): number => {
    page.rect(36, top, 523, 26, accent);
    page.text("ITEM", tableColumns.item, top + 8, 8.5, true, white);
    page.text("QTY", tableColumns.qty, top + 8, 8.5, true, white);
    page.text("RATE", tableColumns.rate, top + 8, 8.5, true, white);
    page.text("AMOUNT", tableColumns.amount, top + 8, 8.5, true, white);
    return top + 26;
  };

  let page = new InvoicePdfCanvas();
  pages.push(page);
  let cursor = drawTableHeader(page, drawInvoiceInfo(page, drawBrandHeader(page, false)));

  const orderItems = Array.isArray(order.items) ? order.items : [];
  orderItems.forEach((item, index) => {
    const itemLines = wrapPdfText(item.name || "Item", 300, 9, false);
    const rowHeight = Math.max(28, 12 + Math.max(1, itemLines.length) * 11);
    if (cursor + rowHeight > 720) {
      page = new InvoicePdfCanvas();
      pages.push(page);
      cursor = drawTableHeader(page, drawBrandHeader(page, true));
    }

    if (index % 2 === 1) page.rect(36, cursor, 523, rowHeight, [0.975, 0.985, 0.978]);
    page.line(36, cursor + rowHeight, 559, cursor + rowHeight, border, 0.45);
    itemLines.slice(0, 4).forEach((line, lineIndex) => page.text(line, tableColumns.item, cursor + 8 + lineIndex * 11, 9, false, dark));
    page.text(String(item.quantity || 0), tableColumns.qty, cursor + 8, 9, false, dark);
    page.text(invoiceMoney(item.price), tableColumns.rate, cursor + 8, 9, false, dark);
    page.text(invoiceMoney(item.total), tableColumns.amount, cursor + 8, 9, true, dark);
    cursor += rowHeight;
  });

  const gstRate = settings.showGstBreakup ? Math.max(0, Number(settings.defaultGstPercent || 0)) : 0;
  const grandTotal = Math.max(0, Number(order.totalAmount || 0));
  const taxableValue = gstRate > 0 ? grandTotal / (1 + gstRate / 100) : grandTotal;
  const gstAmount = Math.max(0, grandTotal - taxableValue);
  const summaryRows: Array<[string, string, boolean]> = gstRate > 0
    ? [
        ["Taxable value", invoiceMoney(taxableValue), false],
        [`CGST (${gstRate / 2}%)`, invoiceMoney(gstAmount / 2), false],
        [`SGST (${gstRate / 2}%)`, invoiceMoney(gstAmount / 2), false],
        ["Grand total", invoiceMoney(grandTotal), true],
      ]
    : [
        ["Subtotal", invoiceMoney(grandTotal), false],
        ["Grand total", invoiceMoney(grandTotal), true],
      ];

  const termsLines = [
    ...wrapPdfText(settings.terms, 310, 8.2, false),
    ...wrapPdfText(settings.returnPolicy, 310, 8.2, false),
  ];
  const bottomHeight = Math.max(130, 54 + termsLines.length * 11);
  if (cursor + bottomHeight > 735) {
    page = new InvoicePdfCanvas();
    pages.push(page);
    cursor = drawBrandHeader(page, true);
  }

  cursor += 16;
  if (settings.gstin) {
    page.text("GSTIN", 42, cursor, 8, true, accent);
    page.text(settings.gstin, 82, cursor, 9, true, dark);
  }
  page.text("Terms & policy", 42, cursor + 21, 9, true, dark);
  let termsTop = cursor + 38;
  if (settings.terms) {
    termsTop += page.wrappedText(settings.terms, 42, termsTop, 310, 8.2, false, 11, muted);
  }
  if (settings.returnPolicy) {
    termsTop += 4;
    termsTop += page.wrappedText(settings.returnPolicy, 42, termsTop, 310, 8.2, false, 11, muted);
  }

  const summaryX = 370;
  let summaryTop = cursor;
  summaryRows.forEach(([label, value, strong], index) => {
    if (strong) {
      page.rect(summaryX - 8, summaryTop - 5, 197, 27, accent);
      page.text(label, summaryX, summaryTop + 3, 10, true, white);
      page.text(value, 482, summaryTop + 3, 10, true, white);
      summaryTop += 33;
    } else {
      page.text(label, summaryX, summaryTop, 9, false, muted);
      page.text(value, 482, summaryTop, 9, true, dark);
      summaryTop += 20;
    }
  });

  page.line(396, Math.max(summaryTop + 26, cursor + 96), 548, Math.max(summaryTop + 26, cursor + 96), border, 0.8);
  page.text(settings.signatureLabel, 421, Math.max(summaryTop + 31, cursor + 101), 8.5, true, muted);

  pages.forEach((invoicePage, index) => {
    invoicePage.line(36, 793, 559, 793, border, 0.6);
    invoicePage.text(settings.footerNote, 36, 803, 8, false, muted);
    invoicePage.text(`Page ${index + 1} of ${pages.length}`, 500, 803, 8, false, muted);
  });

  return assembleInvoicePdf(pages, logo);
}

const ORDER_STATUS_SEQUENCE: OrderOperationalStatus[] = [
  "placed",
  "taken",
  "shipped",
  "received",
];

const ORDER_STATUS_LABELS: Record<OrderOperationalStatus, string> = {
  placed: "Order placed",
  taken: "Order taken",
  shipped: "Order shipped",
  received: "Order received",
};

function normalizeOrderOperationalStatus(value: any): OrderOperationalStatus {
  const clean = String(value || "").trim().toLowerCase();
  return ORDER_STATUS_SEQUENCE.includes(clean as OrderOperationalStatus)
    ? clean as OrderOperationalStatus
    : "placed";
}

function orderStatusIndex(value: any): number {
  return ORDER_STATUS_SEQUENCE.indexOf(normalizeOrderOperationalStatus(value));
}

function indiaDateKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values = Object.fromEntries(
    parts
      .filter(part => part.type !== "literal")
      .map(part => [part.type, part.value])
  );

  return `${values.year}${values.month}${values.day}`;
}

function generateNextOrderNumber(db: DatabaseSchema): string {
  const dateKey = indiaDateKey();
  const currentSequence =
    db.orderSequence &&
    db.orderSequence.dateKey === dateKey &&
    Number.isFinite(Number(db.orderSequence.count))
      ? Math.max(0, Math.floor(Number(db.orderSequence.count)))
      : 0;

  let nextCount = currentSequence + 1;
  let orderNumber = `AJM-${dateKey}-${String(nextCount).padStart(4, "0")}`;

  const existing = new Set(db.orders.map(order => String(order.orderNumber || "")));
  while (existing.has(orderNumber)) {
    nextCount += 1;
    orderNumber = `AJM-${dateKey}-${String(nextCount).padStart(4, "0")}`;
  }

  db.orderSequence = {
    dateKey,
    count: nextCount,
  };

  return orderNumber;
}

function migrateOrderOperations(db: DatabaseSchema) {
  db.orders = Array.isArray(db.orders) ? db.orders : [];
  const nowMs = Date.now();

  for (const order of db.orders as any[]) {
    const createdAt = String(order.createdAt || new Date().toISOString());
    const createdMs = Number.isFinite(new Date(createdAt).getTime())
      ? new Date(createdAt).getTime()
      : nowMs;

    // Historical orders are migrated as completed so installing this feature
    // does not ring the admin for every old order. Recent orders remain active.
    const inferredStatus: OrderOperationalStatus =
      order.orderStatus
        ? normalizeOrderOperationalStatus(order.orderStatus)
        : nowMs - createdMs > 24 * 60 * 60 * 1000
          ? "received"
          : "placed";

    order.orderStatus = inferredStatus;
    order.statusUpdatedAt = String(order.statusUpdatedAt || createdAt);

    if (!Array.isArray(order.statusHistory) || !order.statusHistory.length) {
      order.statusHistory = [
        {
          id: "osh-" + crypto.randomUUID(),
          status: inferredStatus,
          timestamp: order.statusUpdatedAt,
          changedById: inferredStatus === "placed" ? String(order.userId || "") : "system",
          changedByName: inferredStatus === "placed" ? String(order.customerName || "Customer") : "System migration",
          changedByRole: inferredStatus === "placed" ? "customer" : "system",
          note: inferredStatus === "received"
            ? "Legacy order migrated as completed."
            : "Order placed.",
        },
      ];
    }

    if (!Array.isArray(order.activityLog)) {
      order.activityLog = [
        {
          id: "oact-" + crypto.randomUUID(),
          type: "created",
          timestamp: createdAt,
          actorId: String(order.userId || ""),
          actorName: String(order.customerName || "Customer"),
          actorRole: "customer",
          details: "Order created and stored in the order database.",
        },
      ];
    }

    order.notificationSnoozeCount = Math.max(
      0,
      Math.floor(Number(order.notificationSnoozeCount || 0))
    );

    if (!order.invoiceNumber) {
      order.invoiceNumber = invoiceNumberForOrder(order, normalizeInvoiceSettings(db.invoiceSettings));
    }
    if (!order.invoiceIssuedAt) {
      order.invoiceIssuedAt = createdAt;
    }

    if (inferredStatus === "taken" && !order.takenAt) {
      order.takenAt = order.statusUpdatedAt;
    }
    if (inferredStatus === "shipped") {
      order.takenAt = order.takenAt || order.statusUpdatedAt;
      order.shippedAt = order.shippedAt || order.statusUpdatedAt;
    }
    if (inferredStatus === "received") {
      order.takenAt = order.takenAt || order.statusUpdatedAt;
      order.shippedAt = order.shippedAt || order.statusUpdatedAt;
      order.receivedAt = order.receivedAt || order.statusUpdatedAt;
    }
  }

  if (!db.orderSequence || typeof db.orderSequence !== "object") {
    db.orderSequence = { dateKey: "", count: 0 };
  }
}

function addOrderActivity(
  order: Order,
  entry: Omit<OrderActivityEntry, "id" | "timestamp"> & { timestamp?: string }
) {
  order.activityLog = Array.isArray(order.activityLog) ? order.activityLog : [];
  order.activityLog.push({
    id: "oact-" + crypto.randomUUID(),
    timestamp: entry.timestamp || new Date().toISOString(),
    type: entry.type,
    actorId: entry.actorId,
    actorName: entry.actorName,
    actorRole: entry.actorRole,
    details: entry.details,
  });
  order.activityLog = order.activityLog.slice(-200);
}

function updateOrderOperationalStatus(
  order: Order,
  nextStatus: OrderOperationalStatus,
  actor: { id: string; name: string; role: "admin" | "supreme" }
) {
  const currentStatus = normalizeOrderOperationalStatus(order.orderStatus);
  const currentIndex = orderStatusIndex(currentStatus);
  const nextIndex = orderStatusIndex(nextStatus);

  if (nextIndex < currentIndex) {
    throw new Error("Order status cannot move backwards.");
  }

  if (nextIndex > currentIndex + 1) {
    throw new Error(
      `Complete "${ORDER_STATUS_LABELS[ORDER_STATUS_SEQUENCE[currentIndex + 1]]}" before moving to "${ORDER_STATUS_LABELS[nextStatus]}".`
    );
  }

  if (nextIndex === currentIndex) {
    return false;
  }

  const timestamp = new Date().toISOString();
  order.orderStatus = nextStatus;
  order.statusUpdatedAt = timestamp;
  order.adminSeenAt = order.adminSeenAt || timestamp;
  order.adminSeenBy = order.adminSeenBy || actor.name;
  order.notificationSnoozedUntil = "";
  order.notificationSnoozedBy = "";

  if (nextStatus === "taken") order.takenAt = timestamp;
  if (nextStatus === "shipped") order.shippedAt = timestamp;
  if (nextStatus === "received") order.receivedAt = timestamp;

  order.statusHistory = Array.isArray(order.statusHistory) ? order.statusHistory : [];
  order.statusHistory.push({
    id: "osh-" + crypto.randomUUID(),
    status: nextStatus,
    timestamp,
    changedById: actor.id,
    changedByName: actor.name,
    changedByRole: actor.role,
    note: ORDER_STATUS_LABELS[nextStatus],
  });
  order.statusHistory = order.statusHistory.slice(-100);

  addOrderActivity(order, {
    type: "status_changed",
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    details: `${ORDER_STATUS_LABELS[currentStatus]} → ${ORDER_STATUS_LABELS[nextStatus]}`,
  });

  return true;
}

function minutesBetween(startValue: any, endValue: any): number | null {
  const start = new Date(String(startValue || "")).getTime();
  const end = new Date(String(endValue || "")).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return Math.round(((end - start) / 60000) * 10) / 10;
}

function averageNumbers(values: Array<number | null>): number {
  const valid = values.filter((value): value is number => Number.isFinite(value as number));
  if (!valid.length) return 0;
  return Math.round((valid.reduce((sum, value) => sum + value, 0) / valid.length) * 10) / 10;
}

function buildOrderOperationsReport(orders: Order[]) {
  const now = Date.now();
  const counts: Record<OrderOperationalStatus, number> = {
    placed: 0,
    taken: 0,
    shipped: 0,
    received: 0,
  };

  for (const order of orders) {
    counts[normalizeOrderOperationalStatus(order.orderStatus)] += 1;
  }

  return {
    totalOrders: orders.length,
    totalRevenue: roundMoney(
      orders.reduce((sum, order) => sum + Number(order.totalAmount || 0), 0)
    ),
    statusCounts: counts,
    attentionRequired: orders.filter(order =>
      normalizeOrderOperationalStatus(order.orderStatus) === "placed" &&
      (!order.notificationSnoozedUntil ||
        new Date(order.notificationSnoozedUntil).getTime() <= now)
    ).length,
    snoozed: orders.filter(order =>
      normalizeOrderOperationalStatus(order.orderStatus) === "placed" &&
      Boolean(order.notificationSnoozedUntil) &&
      new Date(String(order.notificationSnoozedUntil)).getTime() > now
    ).length,
    unseen: orders.filter(order =>
      normalizeOrderOperationalStatus(order.orderStatus) === "placed" &&
      !order.adminSeenAt
    ).length,
    averageTakeMinutes: averageNumbers(
      orders.map(order => minutesBetween(order.createdAt, order.takenAt))
    ),
    averageShipMinutes: averageNumbers(
      orders.map(order => minutesBetween(order.takenAt, order.shippedAt))
    ),
    averageDeliveryMinutes: averageNumbers(
      orders.map(order => minutesBetween(order.createdAt, order.receivedAt))
    ),
    generatedAt: new Date().toISOString(),
  };
}

// Initialize database with seed items
const defaultProducts: Product[] = [
  { id: "p1", tallyItemCode: "AMJ-GR-101", name: "Premium Basmati Rice", category: "Staples", price: 450, stock: 85, unit: "Bag", description: "Fragrant, aged extra-long grain royal Basmati rice (5kg).", syncStatus: "synced", lastSyncedFromTally: new Date().toISOString() },
  { id: "p2", tallyItemCode: "AMJ-GR-102", name: "Organic Farm Fresh Eggs", category: "Dairy & Eggs", price: 95, stock: 150, unit: "Tray", description: "Nutritious, high-protein brown eggs (12 Pcs).", syncStatus: "synced", lastSyncedFromTally: new Date().toISOString() },
  { id: "p3", tallyItemCode: "AMJ-GR-103", name: "Fresh Alphonso Mangoes", category: "Fruits & Veg", price: 699, stock: 40, unit: "Box", description: "Naturally ripened sweet, juicy handpicked Alphonso mangoes (1 Dozen).", syncStatus: "synced", lastSyncedFromTally: new Date().toISOString() },
  { id: "p4", tallyItemCode: "AMJ-GR-104", name: "Cold-Pressed Mustard Oil", category: "Oil & Spices", price: 185, stock: 120, unit: "Bottle", description: "Pure authentic mustard oil extracted through traditional cold press (1 Litre).", syncStatus: "synced", lastSyncedFromTally: new Date().toISOString() },
  { id: "p5", tallyItemCode: "AMJ-GR-105", name: "Fresh Full Cream Milk", category: "Dairy & Eggs", price: 66, stock: 200, unit: "Packet", description: "Fresh, pasteurized rich cream milk (1 Litre).", syncStatus: "synced", lastSyncedFromTally: new Date().toISOString() },
  { id: "p6", tallyItemCode: "AMJ-GR-106", name: "Premium Assam Tea Leaves", category: "Beverages", price: 280, stock: 110, unit: "Packet", description: "Strong and rich whole-leaf black tea blend from Assam (500g).", syncStatus: "synced", lastSyncedFromTally: new Date().toISOString() },
  { id: "p7", tallyItemCode: "AMJ-GR-107", name: "Hand-Sorted Split Cashew Nuts", category: "Dry Fruits & Snacks", price: 340, stock: 160, unit: "Packet", description: "Perfect, crunchy whole un-salted cashews (250g).", syncStatus: "synced", lastSyncedFromTally: new Date().toISOString() },
  { id: "p8", tallyItemCode: "AMJ-GR-108", name: "Organic Ground Turmeric Powder", category: "Oil & Spices", price: 85, stock: 300, unit: "Packet", description: "Pure high-curcumin ground golden turmeric spices (200g).", syncStatus: "synced", lastSyncedFromTally: new Date().toISOString() },
];

function isLegacyTestProduct(product: Product): boolean {
  return (product as Product & { isTestProduct?: boolean }).isTestProduct === true ||
    String(product.id || "").trim().toLowerCase().startsWith("test-") ||
    String(product.tallyItemCode || "").trim().toUpperCase().startsWith("TEST-") ||
    String(product.category || "").trim().toLowerCase() === "test products";
}

function initDB(): DatabaseSchema {
  // Add an initial admin account: admin@amitrjmart.com / Password123!
  const adminSalt = crypto.randomBytes(16);
  const adminPwdHash = hashPassword("Password123!", adminSalt.toString("hex"));

  const customerSalt = crypto.randomBytes(16);
  const customerPwdHash = hashPassword("Customer123!", customerSalt.toString("hex"));

  const initialDB: DatabaseSchema = {
    users: [
      {
        id: "admin-user",
        name: "Supreme Administrator",
        email: "admin@amitrjmart.com",
        passwordHash: adminPwdHash.hash,
        passwordSalt: adminPwdHash.salt,
        role: "admin",
        createdAt: new Date().toISOString()
      },
      {
        id: "cust-user",
        name: "Standard Client",
        email: "client@test.com",
        passwordHash: customerPwdHash.hash,
        passwordSalt: customerPwdHash.salt,
        role: "customer",
        createdAt: new Date().toISOString()
      }
    ],
    products: defaultProducts,
    orders: [],
    notifications: [],
    homeAds: [],
    supportChats: [],
    tallyProductCodes: DEFAULT_WEBSITE_TALLY_ITEM_CODES,
    tallyCodeCategories: WEBSITE_CODE_CATEGORY_MAP,
    tallyWebsiteRootGroup: DEFAULT_WEBSITE_TALLY_ROOT_GROUP,
    tallyWebsiteSubgroups: DEFAULT_WEBSITE_TALLY_SUBGROUPS,
    tallyCodeButtonImages: {},
    tallyCodePackOptions: {},
    lastAutoTallySyncAt: "",
    tallyAutoSyncMinutes: 60,
    websiteMaintenance: false,
    websiteMaintenanceUpdatedAt: "",
    websiteMaintenanceUpdatedBy: "",
    invoiceSettings: normalizeInvoiceSettings(DEFAULT_INVOICE_SETTINGS),
    checkoutPolicySettings: normalizeCheckoutPolicySettings(DEFAULT_CHECKOUT_POLICY_SETTINGS),
    supremeRateListConfig: {
      title: "Amit RJ Mart Rate List",
      selectedProductIds: [],
      selectedItems: [],
      fixedPhotoProductIds: [],
      fixedPhotoItems: [],
      updatedAt: "",
      updatedBy: "",
    },
    orderSequence: {
      dateKey: "",
      count: 0,
    },
    tallySyncLogs: [
      {
        id: "log-1",
        timestamp: new Date().toISOString(),
        syncType: "Stock Master Sync",
        status: "success",
        recordsCount: defaultProducts.length,
        message: "Initialized local catalog with regular products."
      }
    ],
    changeLogs: [
      {
        id: "ch-1",
        timestamp: new Date().toISOString(),
        action: "DB_INIT",
        details: "Amitrjmart Grocery Store database initial seeding completed.",
        user: "System Daemon"
      }
    ],
    tallyConnectivity: {
      status: "online",
      ipAddress: "127.0.0.1",
      port: 9000,
      companyName: "AMIT RJ MART [2026-27]"
    }
  };

  const securedDB = ensureSystemSecurity(initialDB);
  saveDB(securedDB);
  return securedDB;
}

function getDB(): DatabaseSchema {
  const data = readLocalState(DB_FILE);
  if (data === undefined) return initDB();

  const parsed = data as DatabaseSchema | null;
  if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.products) || !Array.isArray(parsed.orders)) {
    throw new Error("The local database has an invalid record structure. Restore it from a verified backup.");
  }
  const before = JSON.stringify(parsed);
  const secured = ensureSystemSecurity(parsed);
  if (before !== JSON.stringify(secured)) saveDB(secured);
  return secured;
}

function saveDB(db: DatabaseSchema) {
  writeLocalState(DB_FILE, db);
}

function logChange(action: string, details: string, user: string) {
  const db = getDB();
  db.changeLogs.unshift({
    id: "ch-" + crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    action,
    details,
    user
  });
  saveDB(db);
}

function excelEscape(value: any): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function stripHtmlToText(value: string): string {
  return safeRegexText(value, MAX_IMPORT_CELL_CHARS)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const output: string[] = [];
  let current = "";
  let insideQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];

    if (char === '"' && line[i + 1] === '"') {
      current += '"';
      i += 1;
      continue;
    }

    if (char === '"') {
      insideQuotes = !insideQuotes;
      continue;
    }

    if (char === delimiter && !insideQuotes) {
      output.push(current.trim());
      current = "";
      continue;
    }

    current += char;
  }

  output.push(current.trim());
  return output.map(item => safeImportCell(item).replace(/^"|"$/g, "").trim());
}

function parseCustomerImportRows(text: string): any[] {
  const incoming = String(text || "");
  if (incoming.length > MAX_IMPORT_TEXT_CHARS) {
    throw new Error(`Import file is too large. Maximum allowed text size is ${MAX_IMPORT_TEXT_CHARS} characters.`);
  }

  const raw = incoming.slice(0, MAX_IMPORT_TEXT_CHARS);
  let rows: string[][] = [];

  if (/<tr[\s>]/i.test(raw)) {
    rows = Array.from(raw.matchAll(/<tr[^>]*>(.*?)<\/tr>/gis))
      .slice(0, MAX_IMPORT_ROWS)
      .map(rowMatch =>
        Array.from(String(rowMatch[1] || "").matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gis))
          .slice(0, 50)
          .map(cellMatch => safeImportCell(stripHtmlToText(cellMatch[1])))
      )
      .filter(row => row.length > 0);
  } else {
    const lines = raw.split(/\r?\n/).slice(0, MAX_IMPORT_ROWS).map(line => line.trim()).filter(Boolean);
    if (!lines.length) return [];
    const delimiter = lines[0].includes("\t") ? "\t" : ",";
    rows = lines.map(line => parseDelimitedLine(line.slice(0, MAX_REGEX_TEXT_CHARS), delimiter));
  }

  if (!rows.length) return [];

  const headers = rows[0].map(header => String(header || "").toLowerCase().replace(/[^a-z0-9]/g, ""));
  const getIndex = (...names: string[]) => {
    for (const name of names) {
      const clean = name.toLowerCase().replace(/[^a-z0-9]/g, "");
      const idx = headers.findIndex(header => header === clean || header.includes(clean));
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const nameIdx = getIndex("name", "customer", "customername");
  const emailIdx = getIndex("email", "mail");
  const phoneIdx = getIndex("phone", "mobile", "number", "contact", "loginnumber");
  const addressIdx = getIndex("address", "deliveryaddress", "area");
  const areaIdx = getIndex("area", "city", "deliveryarea");
  const noteIdx = getIndex("note", "notes", "remark");

  return rows.slice(1).map(row => ({
    name: nameIdx >= 0 ? row[nameIdx] || "" : "",
    email: emailIdx >= 0 ? row[emailIdx] || "" : "",
    phone: phoneIdx >= 0 ? row[phoneIdx] || "" : "",
    address: addressIdx >= 0 ? row[addressIdx] || "" : "",
    area: areaIdx >= 0 ? row[areaIdx] || "" : "",
    note: noteIdx >= 0 ? row[noteIdx] || "" : "",
  })).filter(row => row.name || row.email || row.phone || row.address);
}

function customerLoginNumberFromUser(user: any): string {
  return String(
    user?.phone ||
    user?.mobile ||
    user?.number ||
    user?.contact ||
    user?.email ||
    user?.id ||
    "guest"
  ).trim();
}

function normalizeCustomerPhone(value: any): string {
  return String(value || "")
    .trim()
    .replace(/[^\d+]/g, "");
}

function appendCustomerEvent(db: any, event: any) {
  const user = event.userId ? (db.users || []).find((item: any) => item.id === event.userId) : null;
  const loginNumber = String(event.loginNumber || customerLoginNumberFromUser(user) || event.sessionId || "guest");
  const events = Array.isArray(db.customerEvents) ? db.customerEvents : [];

  events.unshift({
    id: event.id || "cust-event-" + crypto.randomUUID(),
    timestamp: event.timestamp || new Date().toISOString(),
    eventType: String(event.eventType || "EVENT"),
    loginNumber,
    sessionId: String(event.sessionId || ""),
    userId: String(event.userId || user?.id || ""),
    customerName: String(event.customerName || user?.name || "Guest"),
    email: String(event.email || user?.email || ""),
    phone: String(event.phone || user?.phone || user?.mobile || ""),
    address: String(event.address || user?.address || user?.deliveryAddress || ""),
    page: String(event.page || ""),
    item: String(event.item || ""),
    details: event.details || {},
  });

  db.customerEvents = events.slice(0, 5000);
}

function buildCustomerEventDashboard(db: any) {
  const users = db.users || [];
  const orders = db.orders || [];
  const importedCustomers = Array.isArray(db.importedCustomers) ? db.importedCustomers : [];

  const customerMap: Record<string, any> = {};
  const ensureCustomer = (source: any = {}) => {
    const loginNumber = String(source.loginNumber || customerLoginNumberFromUser(source) || source.sessionId || "guest").trim();
    const key = String(source.userId || source.email || loginNumber || source.id || "guest").toLowerCase();

    if (!customerMap[key]) {
      customerMap[key] = {
        key,
        userId: String(source.userId || source.id || ""),
        loginNumber,
        name: String(source.customerName || source.name || "Guest"),
        email: String(source.email || ""),
        phone: String(source.phone || source.mobile || source.number || ""),
        address: String(source.address || source.deliveryAddress || ""),
        area: String(source.area || source.city || ""),
        orderCount: 0,
        totalSpent: 0,
        lastOrder: "",
        eventCount: 0,
        lastEvent: "",
        events: [],
      };
    } else {
      const row = customerMap[key];
      row.loginNumber = row.loginNumber || loginNumber;
      row.name = row.name === "Guest" ? String(source.customerName || source.name || row.name) : row.name;
      row.email = row.email || String(source.email || "");
      row.phone = row.phone || String(source.phone || source.mobile || source.number || "");
      row.address = row.address || String(source.address || source.deliveryAddress || "");
      row.area = row.area || String(source.area || source.city || "");
    }

    return customerMap[key];
  };

  for (const user of users) {
    if (user.role === "customer") ensureCustomer(user);
  }

  for (const customer of importedCustomers) {
    ensureCustomer(customer);
  }

  const addEventToCustomer = (source: any, eventType: string, details: any = {}) => {
    const row = ensureCustomer(source);
    const event = {
      timestamp: source.timestamp || source.createdAt || new Date().toISOString(),
      eventType,
      page: source.page || details.page || "",
      item: source.item || details.item || "",
      details,
    };

    row.eventCount += 1;
    row.lastEvent = !row.lastEvent || new Date(event.timestamp) > new Date(row.lastEvent) ? event.timestamp : row.lastEvent;
    row.events.unshift(event);
    row.events = row.events.slice(0, 50);
  };

  for (const order of orders) {
    const user = users.find((item: any) => item.id === order.userId) || {};
    const row = ensureCustomer({
      ...user,
      userId: order.userId,
      customerName: order.customerName,
      email: user.email,
      phone: user.phone || user.mobile,
      address: order.deliveryAddress || user.address,
      area: order.deliveryArea || user.area,
    });

    row.orderCount += 1;
    row.totalSpent += Number(order.totalAmount || 0);
    row.lastOrder = !row.lastOrder || new Date(order.createdAt) > new Date(row.lastOrder) ? order.createdAt : row.lastOrder;

    addEventToCustomer({
      ...user,
      userId: order.userId,
      customerName: order.customerName,
      timestamp: order.createdAt,
      email: user.email,
      phone: user.phone || user.mobile,
      address: order.deliveryAddress || user.address,
    }, "ORDER_PLACED", {
      orderNumber: order.orderNumber,
      totalAmount: order.totalAmount,
      paymentMethod: order.paymentMethod,
      items: (order.items || []).map((item: any) => item.name).join(", "),
    });
  }

  for (const event of Array.isArray(db.customerEvents) ? db.customerEvents : []) {
    const user = users.find((item: any) => item.id === event.userId) || {};
    addEventToCustomer({
      ...user,
      ...event,
      customerName: event.customerName || user.name,
      email: event.email || user.email,
      phone: event.phone || user.phone || user.mobile,
      address: event.address || user.address,
    }, event.eventType || "EVENT", event.details || {});
  }

  for (const event of Array.isArray(db.customerSearchEvents) ? db.customerSearchEvents : []) {
    const user = users.find((item: any) => item.id === event.userId) || {};
    addEventToCustomer({
      ...user,
      ...event,
      customerName: event.customerName || user.name,
      email: user.email,
      phone: user.phone || user.mobile,
      address: user.address,
    }, "SEARCH", {
      query: event.query,
      resultCount: event.resultCount,
      matchedProducts: (event.matchedProductNames || []).join(", "),
    });
  }

  for (const event of Array.isArray(db.cartAbandonEvents) ? db.cartAbandonEvents : []) {
    const user = users.find((item: any) => item.id === event.userId) || {};
    addEventToCustomer({
      ...user,
      ...event,
      customerName: event.customerName || user.name,
      email: user.email,
      phone: user.phone || user.mobile,
      address: user.address,
    }, "CART_ABANDONED", {
      totalAmount: event.totalAmount,
      items: (event.items || []).map((item: any) => item.name).join(", "),
    });
  }

  const customers = Object.values(customerMap)
    .map((row: any) => ({
      ...row,
      events: (row.events || []).sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).slice(0, 25),
    }))
    .sort((a: any, b: any) => Number(b.totalSpent || 0) - Number(a.totalSpent || 0) || Number(b.eventCount || 0) - Number(a.eventCount || 0));

  return {
    generatedAt: new Date().toISOString(),
    totalCustomers: customers.length,
    totalEvents: customers.reduce((sum: number, customer: any) => sum + Number(customer.eventCount || 0), 0),
    customers,
  };
}

function customerDashboardToExcelHtml(dashboard: any) {
  const customerRows = (dashboard.customers || []).map((customer: any) => `
    <tr>
      <td>${excelEscape(customer.name)}</td>
      <td>${excelEscape(customer.loginNumber)}</td>
      <td>${excelEscape(customer.phone)}</td>
      <td>${excelEscape(customer.email)}</td>
      <td>${excelEscape(customer.address)}</td>
      <td>${excelEscape(customer.area)}</td>
      <td>${excelEscape(customer.orderCount)}</td>
      <td>${excelEscape(customer.totalSpent)}</td>
      <td>${excelEscape(customer.eventCount)}</td>
      <td>${excelEscape(customer.lastOrder)}</td>
    </tr>
  `).join("");

  const eventRows = (dashboard.customers || []).flatMap((customer: any) =>
    (customer.events || []).map((event: any) => `
      <tr>
        <td>${excelEscape(customer.name)}</td>
        <td>${excelEscape(customer.loginNumber)}</td>
        <td>${excelEscape(customer.phone)}</td>
        <td>${excelEscape(customer.email)}</td>
        <td>${excelEscape(event.timestamp)}</td>
        <td>${excelEscape(event.eventType)}</td>
        <td>${excelEscape(event.item || event.details?.item || "")}</td>
        <td>${excelEscape(JSON.stringify(event.details || {}))}</td>
      </tr>
    `)
  ).join("");

  return `<!doctype html>
<html>
<head><meta charset="utf-8" /></head>
<body>
  <table border="1">
    <caption>Customers</caption>
    <tr>
      <th>Name</th><th>Login Number</th><th>Phone</th><th>Email</th><th>Address</th><th>Area</th><th>Orders</th><th>Total Spent</th><th>Events</th><th>Last Order</th>
    </tr>
    ${customerRows}
  </table>
  <br />
  <table border="1">
    <caption>Customer Events</caption>
    <tr>
      <th>Name</th><th>Login Number</th><th>Phone</th><th>Email</th><th>Time</th><th>Event</th><th>Item</th><th>Details</th>
    </tr>
    ${eventRows}
  </table>
</body>
</html>`;
}

function normalizeWhatsAppNumber(value: any): string {
  let digits = String(value || "").replace(/[^\d]/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
  if (digits.length === 10) digits = "91" + digits;
  return digits.length >= 11 && digits.length <= 15 ? digits : "";
}

function collectWhatsAppRecipients(db: any, audience: string, target: string) {
  const recipients: { name: string; phone: string; email: string; source: string }[] = [];
  const seen = new Set<string>();
  const normalizedTarget = String(target || "").trim().toLowerCase();
  const targetPhone = normalizeWhatsAppNumber(normalizedTarget);

  const pushRecipient = (entry: any, source: string) => {
    const phone = normalizeWhatsAppNumber(entry.phone || entry.mobile || entry.number || entry.loginNumber || "");
    if (!phone || seen.has(phone)) return;

    if (audience === "single") {
      const entryEmail = String(entry.email || "").toLowerCase();
      const entryPhone = normalizeWhatsAppNumber(entry.phone || entry.mobile || entry.number || entry.loginNumber || "");
      if (normalizedTarget && entryEmail !== normalizedTarget && entryPhone !== targetPhone) return;
    }

    recipients.push({
      name: String(entry.name || entry.customerName || "Customer"),
      phone,
      email: String(entry.email || ""),
      source,
    });
    seen.add(phone);
  };

  for (const user of db.users || []) {
    if (audience === "admins" && !["admin", "supreme"].includes(String(user.role))) continue;
    if (audience !== "admins" && String(user.role) !== "customer") continue;
    pushRecipient(user, "registered-account");
  }

  for (const imported of (db as any).importedCustomers || []) {
    if (audience === "admins") continue;
    pushRecipient(imported, "imported-customer");
  }

  if (audience === "single" && targetPhone && !seen.has(targetPhone)) {
    recipients.push({ name: "Single receiver", phone: targetPhone, email: "", source: "manual-target" });
  }

  return recipients;
}

async function sendWhatsAppDocumentMessage(
  phone: string,
  documentUrl: string,
  filename: string,
  caption: string
) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN || "";
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || "";
  const version = process.env.WHATSAPP_GRAPH_VERSION || "v19.0";

  if (!token || !phoneNumberId) {
    return { status: "queued", error: "WhatsApp API credentials are not configured." };
  }

  const response = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: phone,
      type: "document",
      document: {
        link: documentUrl,
        filename,
        caption,
      },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { status: "failed", error: data?.error?.message || `WhatsApp document API failed with ${response.status}` };
  }

  return { status: "sent", providerResponse: data };
}

async function sendWhatsAppTextMessage(phone: string, message: string) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN || "";
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || "";
  const version = process.env.WHATSAPP_GRAPH_VERSION || "v19.0";

  if (!token || !phoneNumberId) {
    return { status: "queued", error: "WhatsApp API credentials are not configured." };
  }

  const response = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: phone,
      type: "text",
      text: {
        preview_url: false,
        body: message,
      },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { status: "failed", error: data?.error?.message || `WhatsApp API failed with ${response.status}` };
  }

  return { status: "sent", providerResponse: data };
}

// Parse Tally XML Request safely (Anti-XXE Protection - treats payload as string and parses with strong regex without entity loading)
interface TallyParsedVoucher {
  partyName: string;
  reference: string;
  date: string;
  amount: number;
  narration: string;
  items: { name: string; qty: number; rate: number; amt: number }[];
}

function parseTallyXML(xml: string): TallyParsedVoucher | null {
  try {
    // Basic reliable regex-based XML extraction to prevent XML entity injection and external loading
    const getTagValue = (src: string, tag: string) => {
      const match = src.match(new RegExp(`<${tag}>(.*?)</${tag}>`, "s"));
      return match ? match[1].trim() : "";
    };

    // Confirm envelope
    if (!xml.includes("<ENVELOPE>")) return null;

    const voucherXml = getTagValue(xml, "SALESORDER");
    if (!voucherXml) return null;

    const partyName = getTagValue(voucherXml, "PARTYNAME");
    const reference = getTagValue(voucherXml, "REFERENCE");
    const date = getTagValue(voucherXml, "DATE");
    const amountVal = getTagValue(voucherXml, "AMOUNT");
    const narration = getTagValue(voucherXml, "NARRATION");

    const itemBlocks: { name: string; qty: number; rate: number; amt: number }[] = [];
    const itemMatches = voucherXml.matchAll(/<ALLOCATIONITEM>(.*?)<\/ALLOCATIONITEM>/gs);
    for (const match of itemMatches) {
      const block = match[1];
      const itemName = getTagValue(block, "ITEMNAME");
      const qtyStr = getTagValue(block, "QUANTITY");
      const rateStr = getTagValue(block, "RATE");
      const amtStr = getTagValue(block, "AMOUNT");

      if (itemName) {
        itemBlocks.push({
          name: itemName,
          qty: parseInt(qtyStr) || 1,
          rate: parseFloat(rateStr) || 0,
          amt: parseFloat(amtStr) || 0,
        });
      }
    }

    return {
      partyName,
      reference,
      date,
      amount: parseFloat(amountVal) || 0,
      narration,
      items: itemBlocks
    };
  } catch (err) {
    return null;
  }
}

// Generate secure Tally Prime XML Response
function generateTallyResponseXML(success: boolean, voucherId: string, errorMsg?: string) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <STATUS>${success ? "SUCCESS" : "ERROR"}</STATUS>
  </HEADER>
  <BODY>
    <RESPONSE>
      <VOUCHERID>${voucherId}</VOUCHERID>
      <CREATED>${success ? "1" : "0"}</CREATED>
      ${errorMsg ? `<ERROR>${errorMsg}</ERROR>` : ""}
      <INFO>Synchronized to Tally Prime Gold listener engine successfully.</INFO>
    </RESPONSE>
  </BODY>
</ENVELOPE>`;
}





// ==========================================
// 2B. LIVE TALLY STOCK ITEM PRODUCT SYNC
// ==========================================
const TALLY_URL = process.env.TALLY_URL || "http://localhost:9000";
const TALLY_COMPANY = process.env.TALLY_COMPANY || "AMIT RJ MART [2026-27]";
const TALLY_PRICE_LEVEL = String(
  process.env.TALLY_PRICE_LEVEL || "1 CASH / UPI"
).trim();
const TALLY_FETCH_TIMEOUT_MS = Math.max(
  15000,
  Number(process.env.TALLY_FETCH_TIMEOUT_MS || 60000)
);
const TALLY_GROUP_FETCH_TIMEOUT_MS = Math.max(
  10000,
  Number(process.env.TALLY_GROUP_FETCH_TIMEOUT_MS || 20000)
);

// Website storefront is now driven by Tally Stock Group hierarchy:
//
// Website Items
//   ├─ Khatol Group
//   ├─ Oil Group
//   ├─ Rice Group
//   └─ ...
//
// Supreme selects the root group and its direct subgroups. Product names no longer
// need ##1 / ##2 / ##3 tags. Internal group keys are private stable identifiers.
const DEFAULT_WEBSITE_TALLY_ROOT_GROUP =
  normalizeTallyRootGroup(process.env.WEBSITE_TALLY_ROOT_GROUP || "Website Items");

const DEFAULT_WEBSITE_TALLY_SUBGROUPS = normalizeTallyGroupNames(
  process.env.WEBSITE_TALLY_SUBGROUPS ||
  "Khatol Group,Dal Group,Oil Group,Rice Group,Aata Group"
);

function normalizeTallyRootGroup(value: any): string {
  const name = parseTallyTextValue(value, "Website Items")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);

  return name || "Website Items";
}

function normalizeTallyGroupNames(value: any): string[] {
  const rawItems = Array.isArray(value)
    ? value
    : String(value || "")
        .split(/[\n,|]+/)
        .map(item => item.trim());

  const output: string[] = [];
  const seen = new Set<string>();

  for (const raw of rawItems) {
    const name = parseTallyTextValue(raw, "")
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 100);

    if (!name) continue;
    const key = name.toLocaleLowerCase("en-IN");
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(name);
  }

  return output.slice(0, 100);
}

function websiteGroupKey(groupName: string): string {
  const normalized = normalizeTallyGroupNames([groupName])[0] || "Other";
  return "WG::" + crypto
    .createHash("sha1")
    .update(normalized.toLocaleLowerCase("en-IN"))
    .digest("hex")
    .slice(0, 16)
    .toUpperCase();
}

function normalizeStorefrontCategoryKeys(value: any): string[] {
  const rawItems = Array.isArray(value)
    ? value
    : String(value || "")
        .split(/[,\s|]+/)
        .map(item => item.trim());

  const output: string[] = [];

  for (const raw of rawItems) {
    const key = String(raw || "").trim().toUpperCase();
    if (!/^WG::[A-F0-9]{16}$/.test(key) && !/^##[A-Z0-9_-]+$/.test(key)) continue;
    if (!output.includes(key)) output.push(key);
  }

  return output.slice(0, 100);
}

function buildWebsiteGroupCategoryMap(subgroups: string[]): Record<string, string> {
  const output: Record<string, string> = {};
  for (const subgroup of normalizeTallyGroupNames(subgroups)) {
    output[websiteGroupKey(subgroup)] = subgroup;
  }
  return output;
}

function remapCategoryKeyedConfig(
  value: any,
  previousCategoryMap: Record<string, any>,
  selectedSubgroups: string[]
): Record<string, any> {
  const output: Record<string, any> = {};
  if (!value || typeof value !== "object") return output;

  const selectedLookup = new Map(
    normalizeTallyGroupNames(selectedSubgroups).map(name => [
      name.toLocaleLowerCase("en-IN"),
      name,
    ])
  );

  for (const [rawKey, config] of Object.entries(value)) {
    const currentKey = normalizeStorefrontCategoryKeys([rawKey])[0];

    if (currentKey?.startsWith("WG::")) {
      output[currentKey] = config;
      continue;
    }

    const oldCategory = parseTallyTextValue(previousCategoryMap?.[rawKey], "");
    const selectedName = selectedLookup.get(oldCategory.toLocaleLowerCase("en-IN"));
    if (selectedName) output[websiteGroupKey(selectedName)] = config;
  }

  return output;
}

const DEFAULT_WEBSITE_TALLY_ITEM_CODES =
  DEFAULT_WEBSITE_TALLY_SUBGROUPS.map(websiteGroupKey);

const WEBSITE_CODE_CATEGORY_MAP =
  buildWebsiteGroupCategoryMap(DEFAULT_WEBSITE_TALLY_SUBGROUPS);

function getActiveWebsiteRootGroup(): string {
  try {
    const db = getDB();
    return normalizeTallyRootGroup(
      (db as any).tallyWebsiteRootGroup || DEFAULT_WEBSITE_TALLY_ROOT_GROUP
    );
  } catch {
    return DEFAULT_WEBSITE_TALLY_ROOT_GROUP;
  }
}

function getActiveWebsiteSubgroups(): string[] {
  try {
    const db = getDB();
    const groups = normalizeTallyGroupNames((db as any).tallyWebsiteSubgroups);
    return groups.length ? groups : [...DEFAULT_WEBSITE_TALLY_SUBGROUPS];
  } catch {
    return [...DEFAULT_WEBSITE_TALLY_SUBGROUPS];
  }
}

function normalizeTallyCodeCategories(value: any): Record<string, string> {
  const selected = getActiveWebsiteSubgroups();
  const output = buildWebsiteGroupCategoryMap(selected);

  if (value && typeof value === "object") {
    for (const [rawKey, rawName] of Object.entries(value)) {
      const key = normalizeStorefrontCategoryKeys([rawKey])[0];
      const name = parseTallyTextValue(rawName, "").trim();
      if (key && name) output[key] = name.slice(0, 100);
    }
  }

  return output;
}

function getActiveTallyCodeCategoryMap(): Record<string, string> {
  return buildWebsiteGroupCategoryMap(getActiveWebsiteSubgroups());
}

function normalizeTallyCodeButtonImages(value: any): Record<string, { imageUrl?: string; imagePublicId?: string; alt?: string }> {
  const output: Record<string, { imageUrl?: string; imagePublicId?: string; alt?: string }> = {};

  if (value && typeof value === "object") {
    for (const [rawCode, rawConfig] of Object.entries(value)) {
      const code = normalizeStorefrontCategoryKeys([rawCode])[0];
      if (!code) continue;

      if (rawConfig && typeof rawConfig === "object") {
        const config = rawConfig as Record<string, unknown>;
        const imageUrl = parseTallyTextValue(config.imageUrl, "").trim();
        const imagePublicId = parseTallyTextValue(config.imagePublicId, "").trim();
        const alt = parseTallyTextValue(config.alt, "").trim();

        if (imageUrl || imagePublicId || alt) {
          output[code] = {
            ...(imageUrl ? { imageUrl } : {}),
            ...(imagePublicId ? { imagePublicId } : {}),
            ...(alt ? { alt } : {}),
          };
        }
      }
    }
  }

  return output;
}

function getActiveTallyCodeButtonImages(): Record<string, { imageUrl?: string; imagePublicId?: string; alt?: string }> {
  try {
    const db = getDB();
    return normalizeTallyCodeButtonImages((db as any).tallyCodeButtonImages);
  } catch {
    return {};
  }
}

function normalizeTallyCodePackOptions(value: any): Record<string, number[]> {
  const output: Record<string, number[]> = {};

  if (value && typeof value === "object") {
    for (const [rawCode, rawOptions] of Object.entries(value)) {
      const code = normalizeStorefrontCategoryKeys([rawCode])[0];
      if (!code) continue;

      const options = normalizePackOptions(rawOptions, "");
      if (options.length) output[code] = options;
    }
  }

  return output;
}

function getActiveTallyCodePackOptions(): Record<string, number[]> {
  try {
    const db = getDB();
    return normalizeTallyCodePackOptions((db as any).tallyCodePackOptions);
  } catch {
    return {};
  }
}

function getPackOptionsForWebsiteCodes(codes: string[], category = ""): number[] {
  const packMap = getActiveTallyCodePackOptions();

  for (const code of normalizeStorefrontCategoryKeys(codes)) {
    const options = packMap[code];
    if (Array.isArray(options) && options.length) return options;
  }

  return defaultPackOptionsForCategory(category);
}

function normalizeTallyCodes(value: any): string[] {
  const rawItems = Array.isArray(value)
    ? value
    : String(value || "")
        .split(/[ ,|\n\t]+/)
        .map(item => item.trim());

  const output: string[] = [];

  for (const raw of rawItems) {
    let code = String(raw || "").trim().toUpperCase();
    if (!code) continue;

    // Accept ##3, #3, 3 and turn all into ##3.
    const numberOnly = code.replace(/#/g, "");
    if (/^\d+$/.test(numberOnly)) {
      code = "##" + numberOnly;
    }

    if (!code.startsWith("##")) continue;
    if (!/^##[A-Z0-9_-]+$/.test(code)) continue;
    if (!output.includes(code)) output.push(code);
  }

  return output.slice(0, 50);
}

let activeTallyCodesCache: { codes: string[]; expiresAt: number } | null = null;

function clearActiveTallyCodesCache() {
  activeTallyCodesCache = null;
}

function getActiveWebsiteTallyItemCodes(): string[] {
  if (activeTallyCodesCache && Date.now() < activeTallyCodesCache.expiresAt) {
    return activeTallyCodesCache.codes;
  }

  const codes = getActiveWebsiteSubgroups().map(websiteGroupKey);
  activeTallyCodesCache = { codes, expiresAt: Date.now() + 5000 };
  return codes;
}

function getActiveWebsiteTallyItemCodeText(): string {
  return getActiveWebsiteSubgroups().join(", ");
}

function getWebsiteCategoryFromCodes(codes: string[], fallbackCategory = "Tally Stock"): string {
  const matchedCode = getActiveWebsiteTallyItemCodes().find(code => codes.includes(code));
  const categoryMap = getActiveTallyCodeCategoryMap();
  return categoryMap[matchedCode] || fallbackCategory || "Tally Stock";
}

// Default behavior:
// - Hide Tally items that are manually disabled with X / XX / XXX / XXXX prefix.
// - Only trust MRP and C% discount from item Description/Notes/Alias text.
// - Skip items without a reliable MRP, so the website does not show wrong prices.
const HIDE_ZERO_STOCK_ITEMS = process.env.HIDE_ZERO_STOCK_ITEMS === "1";
const SKIP_UNPRICED_TALLY_ITEMS = process.env.SKIP_UNPRICED_TALLY_ITEMS !== "0";

interface WebsiteTallyProduct {
  itemName: string;
  rate: number;       // MRP / Rate including tax
  discount: number;   // C discount percentage
  totalPrice: number; // ceil(MRP - C%)
  stock: number;
  unit: string;
  category: string;
  tallyName: string;
  websiteCodes: string[];
  pricingText: string;
  discountSource: "C" | "UPI" | "FU" | "NONE" | "GROUP" | "ITEM_PRICE_LIST";
  packMrp?: Record<string, number>;
  packDiscounts?: Record<string, number>;
  packPrices?: Record<string, number>;
  packOptionsGrams?: number[];
  baseMrp?: number;
  sellingPrice: number;
  packSellingPrices?: Record<string, number>;
  fallbackC?: number | null;
  fallbackUPI?: number | null;
  baseRateSource?: string;
  baseRateValid?: boolean;
  pricingValidation?: string[];
  descriptionDiscountPercent?: number | null;
  goniEnabled?: boolean;
  goniSizeKg?: number;
  goniDiscountPercent?: number | null;
  goniMrp?: number;
  goniPrice?: number;
}

function escapeXmlValue(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toArray<T>(value: T | T[] | null | undefined): T[] {
  if (value === null || value === undefined || (value as any) === "") return [];
  return Array.isArray(value) ? value : [value];
}


function textHasWebsiteCode(text: string): boolean {
  return /##[A-Z0-9_-]+/i.test(String(text || ""));
}

function getMatchedWebsiteCodes(texts: string[]): string[] {
  // Legacy helper retained for old imported records only.
  const activeLegacyCodes = normalizeTallyCodes(
    texts.flatMap(text => String(text || "").match(/##[A-Z0-9_-]+/gi) || [])
  );
  return activeLegacyCodes;
}

function parseNumber(value: any): number {
  if (value === null || value === undefined) return 0;

  // Tally quantity fields can come as plain text OR as an XML object:
  // "12 Pcs"
  // { "#text": "12 Pcs", TYPE: "Quantity" }
  // { "VALUE": "12 Pcs" }
  if (typeof value === "object") {
    if (value["#text"] !== undefined) return parseNumber(value["#text"]);
    if (value.VALUE !== undefined) return parseNumber(value.VALUE);
    if (value.QUANTITY !== undefined) return parseNumber(value.QUANTITY);
    if (value.AMOUNT !== undefined) return parseNumber(value.AMOUNT);

    const joinedText = collectAllStrings(value).join(" ");
    return parseNumber(joinedText);
  }

  const match = String(value).replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

function parseStockQuantity(value: any): number {
  const stock = parseNumber(value);
  return Number.isFinite(stock) ? stock : 0;
}

function stockRequiredForCartLine(unit: string, packGrams: number, quantity: number): number {
  if (packGrams <= 0) return quantity;

  const normalizedUnit = unit.toLowerCase().trim();
  const letters = normalizedUnit.replace(/[^a-z]/g, "");
  if (/^(?:kg|kgs|kilogram|kilograms)$/.test(letters) ||
      /\b(?:kg|kgs|kilogram|kilograms)\b|किलो|किलोग्राम|किग्रा|કિલો|કિગ્રા/.test(normalizedUnit)) {
    return (packGrams * quantity) / 1000;
  }
  if (/^(?:g|gm|gms|gram|grams)$/.test(letters) ||
      /\b(?:g|gm|gms|gram|grams)\b|ग्राम|ग्रा|ગ્રામ/.test(normalizedUnit)) {
    return packGrams * quantity;
  }
  return quantity;
}

function roundMoney(value: number): number {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

function roundUpRupee(value: number): number {
  return Math.ceil(Number(value || 0));
}

function collectAllStrings(value: any, output: string[] = []): string[] {
  if (value === null || value === undefined) return output;

  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    output.push(String(value));
    return output;
  }

  if (Array.isArray(value)) {
    for (const item of value) collectAllStrings(item, output);
    return output;
  }

  if (typeof value === "object") {
    for (const item of Object.values(value)) {
      collectAllStrings(item, output);
    }
  }

  return output;
}

function parseTallyTextValue(value: any, fallback = ""): string {
  if (value === null || value === undefined || value === "") return fallback;

  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value).trim() || fallback;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const parsed = parseTallyTextValue(item, "");
      if (parsed) return parsed;
    }
    return fallback;
  }

  if (typeof value === "object") {
    // fast-xml-parser can export Tally text fields as objects:
    // { "#text": "Pcs", TYPE: "String" }
    // { NAME: "Pcs" }
    // { VALUE: "Pcs" }
    const priorityKeys = ["#text", "NAME", "VALUE", "BASEUNITS", "UNIT", "SYMBOL", "ORIGINALNAME"];
    for (const key of priorityKeys) {
      if (value[key] !== undefined) {
        const parsed = parseTallyTextValue(value[key], "");
        if (parsed) return parsed;
      }
    }

    const firstUsefulText = collectAllStrings(value)
      .map(text => String(text || "").trim())
      .find(text => text && text !== "[object Object]");

    return firstUsefulText || fallback;
  }

  return fallback;
}

function isDisabledStockItem(rawName: string, parent?: string): boolean {
  const name = String(rawName || "").trim();
  const group = String(parent || "").trim().toLowerCase();

  // In this Tally company, leading X / XX / XXX / XXXX means disabled or stockout item.
  if (/^x+/i.test(name)) return true;

  // Also hide items placed in DELETE group.
  if (group.includes("delete")) return true;

  return false;
}

function removeTallyCodesFromName(rawName: string): string {
  const activeCodePattern = getActiveWebsiteTallyItemCodes()
    .map(code => code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");

  let name = safeRegexText(rawName)
    .replace(/\u0004/g, "")
    .replace(activeCodePattern ? new RegExp(activeCodePattern, "g") : /$a/, " ")
    .replace(/##\d+/g, " ")
    .replace(/\[[^\]]*\]/g, " ")                      // remove [8/2], [146/9], etc.
    .replace(/\b\d{1,2}\.\d{1,2}\.\d{2,4}\b/g, " ")   // remove dates like 5.9.25
    .replace(/\s*\d+(?:\.\d+)?\s*\/-?\s*$/g, " ")    // remove ending price like 285/-
    .replace(/\s+/g, " ")
    .trim();

  // Remove one-letter internal item code at start, e.g. "Z Sunrich 15L" => "Sunrich 15L".
  name = name.replace(/^[A-Za-z]\s+(?=[A-Za-z])/, "");

  // Remove leading numeric code fragments left after removing ##3.
  name = name.replace(/^(?:\d+(?:\.\d+)?\s+){1,5}/, "");

  return name.replace(/\s+/g, " ").trim();
}

function getAllTallyNames(item: any): string[] {
  const names: string[] = [];

  // STOCKITEM NAME="..." becomes item.NAME because attributeNamePrefix is empty.
  if (typeof item?.NAME === "string") names.push(item.NAME);

  const languageLists = toArray(item?.["LANGUAGENAME.LIST"]);
  for (const languageList of languageLists) {
    const nameLists = toArray((languageList as any)?.["NAME.LIST"]);
    for (const nameList of nameLists) {
      const nameValues = toArray((nameList as any)?.NAME);
      for (const value of nameValues) {
        if (typeof value === "string") {
          names.push(value);
        } else if ((value as any)?.["#text"]) {
          names.push(String((value as any)["#text"]));
        }
      }
    }
  }

  return [...new Set(names.map(n => String(n || "").trim()).filter(Boolean))];
}

function getPriorityPricingTexts(item: any, allNames: string[]): string[] {
  const texts: string[] = [];

  // Highest priority: Description and Notes from Stock Item Alteration.
  const priorityKeys = [
    "DESCRIPTION",
    "NOTES",
    "NARRATION",
    "BASICUSERDESCRIPTION",
    "BASICUSERDESCRIPTION.LIST",
    "WEBSITEDESCRIPTION",
    "WEBSITENOTES",
  ];

  for (const key of priorityKeys) {
    const value = item?.[key];
    if (value !== undefined && value !== null) {
      texts.push(...collectAllStrings(value));
    }
  }

  // Then use all item names/aliases. Some companies keep MRP/C in alias lines.
  texts.push(...allNames);

  // Last fallback: every text in the object, in case Tally exports description under another tag.
  texts.push(...collectAllStrings(item));

  return [...new Set(texts.map(t => String(t || "").trim()).filter(Boolean))];
}

interface ParsedPricing {
  mrp: number;
  discountPercent: number;
  discountSource: "C" | "UPI" | "FU" | "NONE" | "GROUP";
  pricingText: string;
  cValue?: number | null;
  upiValue?: number | null;
}

function parsePricingFromText(text: string): ParsedPricing | null {
  const value = safeRegexText(text).replace(/\s+/g, " ").trim();
  if (!value) return null;

  // MRP examples:
  // "Mrp- 2711.76"
  // "MRP 999"
  // "MRP / Marginal: 1,029.41/Pcs"
  const mrpMatches = [
    ...value.matchAll(/\bM\s*R\s*P\b\s*(?:\/\s*Marginal)?\s*[:=-]?\s*(\d+(?:,\d{3})*(?:\.\d+)?)/gi),
  ];

  if (!mrpMatches.length) return null;

  const mrp = Number(mrpMatches[mrpMatches.length - 1][1].replace(/,/g, ""));
  if (!mrp || mrp <= 0) return null;

  // Priority 1: C discount if present.
  // Example: "{{C-15% 186 }}"
  const cMatches = [
    ...value.matchAll(/\bC\s*[-:>]?\s*(\d+(?:\.\d+)?)\s*%/gi),
  ];

  // Priority 2: UPI discount if C is not present.
  // IMPORTANT: This catches UPI even inside brackets:
  // "{{Upi-15% 2305>2278 }}"
  // "UPI-15%", "UPI 15%", "UPI>15%"
  const upiMatches = [
    ...value.matchAll(/\bUPI\s*[-:>]?\s*(\d+(?:\.\d+)?)\s*%/gi),
  ];

  // Priority 3: U discount if C and UPI are not present.
  // Examples: "U-1%", "U1%", "U> 1%"
  const uMatches = [
    ...value.matchAll(/(?:^|[\s|{])U\s*[-:>]?\s*(\d+(?:\.\d+)?)\s*%/gi),
  ];

  // Priority 4: FU discount only if C, UPI and U are not present.
  // Example: "FU> 11%"
  const fuMatches = [
    ...value.matchAll(/(?:^|[\s|{])FU\s*[-:>]?\s*(\d+(?:\.\d+)?)\s*%/gi),
  ];

  let discountPercent = 0;
  let discountSource: "C" | "UPI" | "FU" | "NONE" | "GROUP" = "NONE";

  if (cMatches.length) {
    discountPercent = Number(cMatches[cMatches.length - 1][1]);
    discountSource = "C";
  } else if (upiMatches.length) {
    discountPercent = Number(upiMatches[upiMatches.length - 1][1]);
    discountSource = "UPI";
  } else if (uMatches.length) {
    discountPercent = Number(uMatches[uMatches.length - 1][1]);
    discountSource = "UPI";
  } else if (fuMatches.length) {
    discountPercent = Number(fuMatches[fuMatches.length - 1][1]);
    discountSource = "FU";
  }

  const fallbackValues = extractFallbackPriceValuesFromTexts([value]);

  return {
    mrp: roundMoney(mrp),
    discountPercent: roundMoney(discountPercent),
    discountSource,
    pricingText: value,
    cValue: fallbackValues.cValue,
    upiValue: fallbackValues.upiValue,
  };
}

function pickPricingFromDescription(item: any, pricingTexts: string[]): ParsedPricing | null {
  // Best case: one text contains both MRP and C%.
  const withMrpAndDiscount = pricingTexts
    .map(parsePricingFromText)
    .filter((p): p is ParsedPricing => Boolean(p && p.mrp > 0 && p.discountPercent >= 0))
    .filter(p => /\bC\s*-?\s*\d+(?:\.\d+)?\s*%/i.test(p.pricingText));

  if (withMrpAndDiscount.length) {
    return withMrpAndDiscount[0];
  }

  // Fallback: MRP found, C not found => discount 0.
  const withMrpOnly = pricingTexts
    .map(parsePricingFromText)
    .filter((p): p is ParsedPricing => Boolean(p && p.mrp > 0));

  if (withMrpOnly.length) {
    return withMrpOnly[0];
  }

  return null;
}

function calculateWebsitePrice(mrp: number, discountPercent: number): number {
  // Required formula:
  // total = MRP - selected discount %
  // Then conditional roundup:
  // - If decimal part is less than 0.40, do not round up.
  // - If decimal part is 0.40 or more, round up.
  //
  // Examples:
  // 218.82 - 15% = 185.997 => decimal .997 => 186
  // 100.30 => decimal .30 => 100
  // 100.40 => decimal .40 => 101
  const discounted = Number(mrp || 0) - ((Number(mrp || 0) * Number(discountPercent || 0)) / 100);
  const safeDiscounted = Math.max(discounted, 0);
  const floorValue = Math.floor(safeDiscounted);
  const decimalPart = safeDiscounted - floorValue;

  if (decimalPart >= 0.5) {
    return Math.ceil(safeDiscounted);
  }

  return floorValue;
}

const STANDARD_PRICE_WEIGHTS = [100, 250, 500, 1000, 2000, 5000, 10000];

function isStandardSellingWeight(grams: number): boolean {
  return STANDARD_PRICE_WEIGHTS.includes(Math.round(Number(grams || 0)));
}

function roundSellingPrice(value: number): number {
  const safe = Math.max(Number(value || 0), 0);
  const floorValue = Math.floor(safe);
  const decimalPart = safe - floorValue;

  // Required rule: 99.60 -> 10, 9.50 -> 10, 9.04 -> 9. Decimal .50 and above rounds up.
  return decimalPart >= 0.5 ? Math.ceil(safe) : floorValue;
}

function calculateSellingPriceFromDiscount(mrpRate: number, discountPercent: number): number {
  const mrp = Number(mrpRate || 0);
  const discount = Math.min(100, Math.max(0, Number(discountPercent || 0)));
  return roundSellingPrice(mrp - ((mrp * discount) / 100));
}

function roundQuantitySellingPrice(value: number): number {
  const safe = Math.max(0, Number(value || 0));

  // Normalize floating-point noise before applying the requested rule:
  // 82.50 -> 83
  // 82.40 -> 82
  const normalized = Math.round((safe + Number.EPSILON) * 1_000_000) / 1_000_000;
  const floorValue = Math.floor(normalized);
  const decimalPart = normalized - floorValue;

  return decimalPart >= 0.5 ? floorValue + 1 : floorValue;
}

function calculateQuantityMrpFromOneKg(
  oneKgMrp: number,
  grams: number
): number {
  const mrp = Math.max(0, Number(oneKgMrp || 0));
  const requestedGrams = Math.round(Number(grams || 0));

  if (mrp <= 0 || requestedGrams <= 0) return 0;

  // Exact quantity formula requested by the store:
  // 1kg   = MRP
  // 500gm = MRP / 2
  // 250gm = MRP / 4
  // 100gm = MRP / 10
  // Larger packs continue from the same trusted 1kg MRP.
  const divisorByWeight: Record<number, number> = {
    100: 10,
    250: 4,
    500: 2,
    1000: 1,
  };

  const divisor = divisorByWeight[requestedGrams];

  if (divisor) {
    return roundMoney(mrp / divisor);
  }

  return roundMoney(mrp * (requestedGrams / 1000));
}

function calculateQuantitySellingPrice(
  oneKgMrp: number,
  grams: number,
  discountPercent: number | null | undefined
): number {
  const quantityMrp = calculateQuantityMrpFromOneKg(oneKgMrp, grams);
  const discount = Math.min(
    100,
    Math.max(0, Number(discountPercent || 0))
  );

  const discounted =
    quantityMrp - ((quantityMrp * discount) / 100);

  return roundQuantitySellingPrice(discounted);
}

function normalizeTallyKey(value: string): string {
  return String(value || "").replace(/[^a-z0-9]/gi, "").toUpperCase();
}

function findNumericTallyField(value: any, wantedKeys: string[]): number {
  const wanted = new Set(wantedKeys.map(normalizeTallyKey));

  function walk(node: any): number {
    if (node === null || node === undefined) return 0;

    if (typeof node !== "object") return 0;

    if (Array.isArray(node)) {
      for (const item of node) {
        const found = walk(item);
        if (found > 0) return found;
      }
      return 0;
    }

    for (const [key, child] of Object.entries(node)) {
      if (wanted.has(normalizeTallyKey(key))) {
        const numeric = parseNumber(child);
        if (Number.isFinite(numeric) && numeric > 0) return numeric;
      }

      const found = walk(child);
      if (found > 0) return found;
    }

    return 0;
  }

  return walk(value);
}

function findNumericTallyFieldWithSource(value: any, wantedKeys: string[]): { value: number; source: string } {
  const wanted = new Set(wantedKeys.map(normalizeTallyKey));

  function walk(node: any, path: string[] = []): { value: number; source: string } {
    if (node === null || node === undefined) return { value: 0, source: "" };

    if (typeof node !== "object") return { value: 0, source: "" };

    if (Array.isArray(node)) {
      for (let index = 0; index < node.length; index += 1) {
        const found = walk(node[index], [...path, String(index)]);
        if (found.value > 0) return found;
      }
      return { value: 0, source: "" };
    }

    for (const [key, child] of Object.entries(node)) {
      const normalizedKey = normalizeTallyKey(key);

      // STRICT: only accept exact MRP_Rate-style field names.
      // Do NOT accept generic RATE, STANDARD RATE, group price-list rate, or description MRP.
      if (wanted.has(normalizedKey)) {
        const numeric = parseNumber(child);
        if (Number.isFinite(numeric) && numeric > 0) {
          return { value: roundMoney(numeric), source: [...path, key].join(".") };
        }
      }

      const found = walk(child, [...path, key]);
      if (found.value > 0) return found;
    }

    return { value: 0, source: "" };
  }

  return walk(value);
}

function extractMrpRateFromTextStrings(texts: string[]): { value: number; source: string } {
  for (const raw of texts) {
    const text = safeRegexText(raw).replace(/\s+/g, " ").trim();
    if (!text) continue;

    // Set/Alter MRP details export often appears as:
    // "From 11-Apr-26 as 92.50/kgs"
    // or a combined text that includes "... as 92.50/kgs".
    const alterMrpMatch = text.match(/\bas\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*\/?\s*(kgs?|kg|gms?|gm|grams?|pcs?|pc|nos?)\b/i);
    if (alterMrpMatch) {
      const value = Number(alterMrpMatch[1].replace(/,/g, ""));
      if (Number.isFinite(value) && value > 0) {
        return { value: roundMoney(value), source: `Set/Alter MRP details text: ${text.slice(0, 120)}` };
      }
    }
  }

  for (const raw of texts) {
    const text = safeRegexText(raw).replace(/\s+/g, " ").trim();
    if (!text) continue;

    // Description fallback when Tally exports the screen's MRP line as text:
    // "Mrp- 92.50" / "MRP: 92.50/kgs".
    const descMrpMatch = text.match(/\bM\s*R\s*P\b\s*(?:\/\s*Marginal)?\s*[:=-]?\s*(\d+(?:,\d{3})*(?:\.\d+)?)/i);
    if (descMrpMatch) {
      const value = Number(descMrpMatch[1].replace(/,/g, ""));
      if (Number.isFinite(value) && value > 0) {
        return { value: roundMoney(value), source: `Description/MRP text: ${text.slice(0, 120)}` };
      }
    }
  }

  return { value: 0, source: "" };
}

interface MrpDetailCandidate {
  value: number;
  effectiveAt: number | null;
  source: string;
  order: number;
}

function parseTallyEffectiveDate(value: any): number | null {
  const text = parseTallyTextValue(value, "").trim();
  if (!text) return null;

  const compact = text.match(/\b(20\d{2})(\d{2})(\d{2})\b/);
  if (compact) {
    const timestamp = Date.UTC(
      Number(compact[1]),
      Number(compact[2]) - 1,
      Number(compact[3])
    );
    return Number.isFinite(timestamp) ? timestamp : null;
  }

  const named = text.match(
    /\b(\d{1,2})[-/\s](Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[-/\s](\d{2,4})\b/i
  );
  if (named) {
    const monthMap: Record<string, number> = {
      jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
      jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
    };
    const rawYear = Number(named[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    const timestamp = Date.UTC(
      year,
      monthMap[named[2].toLowerCase()],
      Number(named[1])
    );
    return Number.isFinite(timestamp) ? timestamp : null;
  }

  const numeric = text.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})\b/);
  if (numeric) {
    const rawYear = Number(numeric[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    const timestamp = Date.UTC(year, Number(numeric[2]) - 1, Number(numeric[1]));
    return Number.isFinite(timestamp) ? timestamp : null;
  }

  return null;
}

function parseMrpRateValue(value: any): number {
  const text = parseTallyTextValue(value, "").replace(/,/g, " ").trim();
  if (!text) return 0;

  // Tally MRP details normally exports the rate as "92.50/Kgs" or "92.50 Kgs".
  const rateWithUnit = text.match(
    /(-?\d+(?:\.\d+)?)\s*\/?\s*(kgs?|kg|kilograms?|gms?|gm|grams?|pcs?|pc|nos?)\b/i
  );
  const numeric = rateWithUnit ? Number(rateWithUnit[1]) : parseNumber(text);
  return Number.isFinite(numeric) && numeric > 0 ? roundMoney(numeric) : 0;
}

function collectMrpDetailCandidates(
  value: any,
  path: string[] = [],
  candidates: MrpDetailCandidate[] = [],
  orderRef: { value: number } = { value: 0 }
): MrpDetailCandidate[] {
  if (value === null || value === undefined) return candidates;

  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      collectMrpDetailCandidates(item, [...path, String(index)], candidates, orderRef)
    );
    return candidates;
  }

  if (typeof value !== "object") {
    const text = safeRegexText(String(value)).replace(/\s+/g, " ").trim();
    const textMatch = text.match(
      /\bfrom\s+(.{4,20}?)\s+as\s+(\d+(?:,\d{3})*(?:\.\d+)?)\s*\/?\s*(kgs?|kg|kilograms?|gms?|gm|grams?|pcs?|pc|nos?)\b/i
    );
    if (textMatch) {
      const parsedValue = Number(textMatch[2].replace(/,/g, ""));
      if (Number.isFinite(parsedValue) && parsedValue > 0) {
        candidates.push({
          value: roundMoney(parsedValue),
          effectiveAt: parseTallyEffectiveDate(textMatch[1]),
          source: `${path.join(".") || "MRPDETAILS"}: ${text.slice(0, 160)}`,
          order: orderRef.value++,
        });
      }
    }
    return candidates;
  }

  const directEntries = Object.entries(value);
  let directRate = 0;
  let directRateKey = "";
  let directDate: number | null = null;
  let directDateKey = "";

  for (const [key, child] of directEntries) {
    const normalized = normalizeTallyKey(key);

    if (
      ["MRPRATE", "MRP", "MRPAMOUNT", "MRPPRICE", "RATE"].includes(normalized)
    ) {
      const parsedRate = parseMrpRateValue(child);
      if (parsedRate > 0) {
        directRate = parsedRate;
        directRateKey = key;
      }
    }

    if (
      ["FROMDATE", "DATE", "APPLICABLEFROM", "EFFECTIVEFROM", "STARTINGFROM"].includes(normalized)
    ) {
      const parsedDate = parseTallyEffectiveDate(child);
      if (parsedDate !== null) {
        directDate = parsedDate;
        directDateKey = key;
      }
    }
  }

  if (directRate > 0) {
    candidates.push({
      value: directRate,
      effectiveAt: directDate,
      source: `${[...path, directRateKey].join(".")}${
        directDateKey ? ` effective from ${parseTallyTextValue((value as any)[directDateKey], "")}` : ""
      }`,
      order: orderRef.value++,
    });
  }

  // Some Tally exports flatten "From <date> as <MRP>/<unit>" into one text field.
  for (const [key, child] of directEntries) {
    if (typeof child === "object") continue;
    collectMrpDetailCandidates(child, [...path, key], candidates, orderRef);
  }

  for (const [key, child] of directEntries) {
    if (typeof child !== "object" || child === null) continue;
    collectMrpDetailCandidates(child, [...path, key], candidates, orderRef);
  }

  return candidates;
}

function collectMrpDetailsBranches(
  value: any,
  path: string[] = [],
  branches: { value: any; path: string[] }[] = []
): { value: any; path: string[] }[] {
  if (value === null || value === undefined) return branches;

  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      collectMrpDetailsBranches(item, [...path, String(index)], branches)
    );
    return branches;
  }

  if (typeof value !== "object") return branches;

  for (const [key, child] of Object.entries(value)) {
    const normalized = normalizeTallyKey(key);
    if (normalized.includes("MRPDETAIL")) {
      branches.push({ value: child, path: [...path, key] });
      continue;
    }
    collectMrpDetailsBranches(child, [...path, key], branches);
  }

  return branches;
}

function chooseCurrentMrpCandidate(
  candidates: MrpDetailCandidate[]
): MrpDetailCandidate | null {
  const valid = candidates.filter(candidate =>
    Number.isFinite(candidate.value) && candidate.value > 0
  );
  if (!valid.length) return null;

  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  const now = endOfToday.getTime();

  const activeDated = valid
    .filter(candidate => candidate.effectiveAt !== null && candidate.effectiveAt <= now)
    .sort((left, right) =>
      Number(right.effectiveAt || 0) - Number(left.effectiveAt || 0) ||
      right.order - left.order
    );

  if (activeDated.length) return activeDated[0];

  const undated = valid
    .filter(candidate => candidate.effectiveAt === null)
    .sort((left, right) => right.order - left.order);

  if (undated.length) return undated[0];

  // If only future rows exist, choose the nearest future row instead of reading
  // Description MRP. This keeps the source within Set/Alter MRP details.
  return valid
    .filter(candidate => candidate.effectiveAt !== null)
    .sort((left, right) =>
      Number(left.effectiveAt || Number.MAX_SAFE_INTEGER) -
      Number(right.effectiveAt || Number.MAX_SAFE_INTEGER)
    )[0] || null;
}

function extractMrpRateFromStockItem(item: any): { value: number; source: string; valid: boolean } {
  // Source of truth requested by the store:
  // Stock Item Alteration (Secondary) -> Set/Alter MRP Details ->
  // latest active "From date as MRP" row.
  const branches = collectMrpDetailsBranches(item);
  const candidates = branches.flatMap(branch =>
    collectMrpDetailCandidates(branch.value, branch.path)
  );
  const selected = chooseCurrentMrpCandidate(candidates);

  if (selected) {
    return {
      value: selected.value,
      source: `Set/Alter MRP details: ${selected.source}`,
      valid: true,
    };
  }

  // Fallback only when Tally did not export MRPDETAILS.LIST.
  const allText = collectAllStrings(item);
  const textMrp = extractMrpRateFromTextStrings(allText);
  if (textMrp.value > 0) {
    return {
      value: textMrp.value,
      source: `${textMrp.source} (fallback because MRP details were not exported)`,
      valid: true,
    };
  }

  const found = findNumericTallyFieldWithSource(item, [
    "MRP_Rate",
    "MRP Rate",
    "MRP_RATE",
    "UDF_MRP_RATE",
    "MRP_Rate_FIELD",
  ]);

  if (found.value > 0) {
    return {
      value: found.value,
      source: `${found.source || "MRP_Rate"} (fallback)`,
      valid: true,
    };
  }

  return {
    value: 0,
    source:
      "MRP not found in Stock Item Alteration -> Set/Alter MRP Details. Expected a From-date MRP row.",
    valid: false,
  };
}

function numberAfterCode(value: string, code: "C" | "UPI"): number | null {
  const text = String(value || "").replace(/\s+/g, " ");
  const codeRegex = code === "C" ? "C" : "UPI";

  const sectionMatch = text.match(new RegExp(`\\b${codeRegex}\\b\\s*[-:=/>]*\\s*([^{}|,;]*)`, "i"));
  if (!sectionMatch) return null;

  const section = sectionMatch[1] || "";

  // If code is like C-15% 186 or C-15%) 79, the selling price is the number after percent.
  const afterPercent = section.match(/%[^\d]{0,16}(\d+(?:,\d{3})*(?:\.\d+)?)/);
  if (afterPercent) {
    const numeric = Number(afterPercent[1].replace(/,/g, ""));
    return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
  }

  // If the code section contains only a percentage like "C-15%" and no price after it,
  // that is a discount marker, not the fallback selling price.
  if (/%/.test(section)) return null;

  // UPI can be "UPI-15% 2305>2278"; use first price after percent, handled above.
  // If plain "UPI 2305" or "C: 99", use that number.
  const plainNumber = section.match(/(\d+(?:,\d{3})*(?:\.\d+)?)/);
  if (plainNumber) {
    const numeric = Number(plainNumber[1].replace(/,/g, ""));
    return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
  }

  return null;
}

function extractFallbackPriceValuesFromTexts(texts: string[]): { cValue: number | null; upiValue: number | null } {
  let cValue: number | null = null;
  let upiValue: number | null = null;

  for (const text of texts) {
    if (cValue === null) cValue = numberAfterCode(text, "C");
    if (upiValue === null) upiValue = numberAfterCode(text, "UPI");
  }

  return { cValue, upiValue };
}

function extractDescriptionDiscountPercentFromTexts(texts: string[]): { discountPercent: number | null; source: string } {
  for (const raw of texts) {
    const text = String(raw || "").replace(/\s+/g, " ");
    const cMatch = text.match(/\bC\s*[-:>]?\s*(\d+(?:\.\d+)?)\s*%/i);
    if (cMatch) {
      const discount = Number(cMatch[1]);
      if (Number.isFinite(discount) && discount >= 0 && discount <= 100) {
        return { discountPercent: roundMoney(discount), source: `Description C-${discount}%` };
      }
    }
  }

  for (const raw of texts) {
    const text = String(raw || "").replace(/\s+/g, " ");
    const upiMatch = text.match(/\bUPI\s*[-:>]?\s*(\d+(?:\.\d+)?)\s*%/i);
    if (upiMatch) {
      const discount = Number(upiMatch[1]);
      if (Number.isFinite(discount) && discount >= 0 && discount <= 100) {
        return { discountPercent: roundMoney(discount), source: `Description UPI-${discount}%` };
      }
    }
  }

  return { discountPercent: null, source: "No C/UPI discount percent found in Description" };
}

function extractGoniDiscountPercentFromTexts(
  texts: string[]
): { discountPercent: number | null; source: string } {
  for (const raw of texts) {
    const text = String(raw || "").replace(/\s+/g, " ");
    const match = text.match(/(?:^|[\s,;{|])G\s*[-:=>]?\s*(\d+(?:\.\d+)?)\s*%/i);
    if (!match) continue;

    const discount = Number(match[1]);
    if (Number.isFinite(discount) && discount >= 0 && discount <= 100) {
      return {
        discountPercent: roundMoney(discount),
        source: `Description G-${discount}%`,
      };
    }
  }

  return {
    discountPercent: null,
    source: "No G discount percent found in Description",
  };
}

function normalizeGoniSizeKg(value: any, fallback = 30): number {
  const numeric = Number(value);
  const safeFallback = Math.max(1, Math.min(50, Number(fallback || 30)));
  if (!Number.isFinite(numeric) || numeric <= 0) return safeFallback;
  return Math.max(1, Math.min(50, Math.round(numeric * 100) / 100));
}

function hasSmallPackOption(packOptions: any): boolean {
  const normalized = normalizePackOptions(packOptions, "");
  return normalized.some(grams => [100, 250, 500].includes(Math.round(grams)));
}

function calculateGoniPricing(
  mrpPerKg: number,
  sizeKg: number,
  discountPercent: number | null | undefined
): { goniMrp: number; goniPrice: number } {
  const mrp = Math.max(0, Number(mrpPerKg || 0));
  const size = normalizeGoniSizeKg(sizeKg);
  const hasDiscount =
    discountPercent !== null &&
    discountPercent !== undefined &&
    String(discountPercent).trim() !== "";
  const discount = hasDiscount ? Number(discountPercent) : NaN;
  const goniMrp = roundMoney(mrp * size);

  if (goniMrp <= 0 || !Number.isFinite(discount) || discount < 0 || discount > 100) {
    return { goniMrp, goniPrice: 0 };
  }

  return {
    goniMrp,
    goniPrice: calculateSellingPriceFromDiscount(goniMrp, discount),
  };
}

function isGoniPack(product: Product, grams?: number | null): boolean {
  const requestedGrams = Math.round(Number(grams || 0));
  const sizeKg = normalizeGoniSizeKg((product as any).goniSizeKg || 30);
  const expectedGrams = Math.round(sizeKg * 1000);
  const rawDiscount = (product as any).goniDiscountPercent;
  const discount =
    rawDiscount !== null && rawDiscount !== undefined && String(rawDiscount).trim() !== ""
      ? Number(rawDiscount)
      : NaN;

  return (
    (product as any).goniEnabled === true &&
    requestedGrams === expectedGrams &&
    hasSmallPackOption((product as any).packOptionsGrams) &&
    Number.isFinite(discount) &&
    discount >= 0 &&
    discount <= 100
  );
}

function calculateSellingPriceForWeight(
  grams: number,
  mrpForWeight: number,
  discountPercent: number | null | undefined,
  fallbackC: number | null | undefined,
  fallbackUPI: number | null | undefined
): number {
  const numericDiscount = Number(discountPercent);

  if (isStandardSellingWeight(grams) && Number.isFinite(numericDiscount) && numericDiscount >= 0 && numericDiscount <= 100) {
    return calculateSellingPriceFromDiscount(mrpForWeight, numericDiscount);
  }

  if (fallbackC !== null && fallbackC !== undefined && Number(fallbackC) > 0) {
    return roundSellingPrice(Number(fallbackC) * (Math.max(1, Number(grams || 1000)) / 1000));
  }

  if (fallbackUPI !== null && fallbackUPI !== undefined && Number(fallbackUPI) > 0) {
    return roundSellingPrice(Number(fallbackUPI) * (Math.max(1, Number(grams || 1000)) / 1000));
  }

  // Safety fallback: never return 0 if MRP exists.
  return roundSellingPrice(mrpForWeight);
}

interface PackDiscountRow {
  fromGrams: number | null;
  toGrams: number | null;
  exactGrams: number | null;
  discountPercent: number;
  source: "GROUP" | "ITEM_PRICE_LIST";
  priceLevel: string;
  sourcePath: string;
  order: number;
  effectiveAt?: number | null;
  effectiveDateText?: string;
}

function packKey(grams: number): string {
  return String(Math.round(Number(grams || 0)));
}

function parsePackQuantityToGrams(text: string): number | null {
  const value = safeRegexText(text).toLowerCase();

  // Quantity examples from Tally Stock Group Price List:
  // "0.100 Kgs", "0.250 Kgs", "0.500 Kgs", "1.000 Kgs", "250 Gm".
  const match = value.match(
    /(-?\d+(?:\.\d+)?)\s*(kilograms?|kgs?|kg|grams?|gms?|gm|g)\b/i
  );
  if (!match) return null;

  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount < 0) return null;

  const unit = match[2].toLowerCase();
  const grams =
    unit.startsWith("kg") || unit.startsWith("kilogram")
      ? amount * 1000
      : amount;

  const rounded = Math.round(grams);
  return rounded >= 0 && rounded <= 50000 ? rounded : null;
}

function parseDiscountPercentFromText(text: string): number | null {
  const value = safeRegexText(text);
  const matches = [...value.matchAll(/(-?\d+(?:\.\d+)?)\s*%/g)];
  if (!matches.length) return null;

  const percent = Number(matches[matches.length - 1][1]);
  return Number.isFinite(percent) && percent >= 0 && percent <= 100
    ? roundMoney(percent)
    : null;
}

function directStringValues(value: any): string[] {
  if (value === null || value === undefined) return [];

  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return [String(value)];
  }

  if (Array.isArray(value)) {
    return value.flatMap(item => directStringValues(item));
  }

  if (typeof value === "object") {
    return Object.values(value).flatMap((item: any) => {
      if (item === null || item === undefined) return [];
      if (
        typeof item === "string" ||
        typeof item === "number" ||
        typeof item === "boolean"
      ) {
        return [String(item)];
      }
      if (
        typeof item === "object" &&
        !Array.isArray(item) &&
        item["#text"] !== undefined
      ) {
        return [String(item["#text"])];
      }
      return [];
    });
  }

  return [];
}

function isDiscPriceLevelName(value: any): boolean {
  const text = parseTallyTextValue(value, "")
    .replace(/\s+/g, "")
    .toLowerCase();

  return (
    text === "disc%" ||
    text === "disc" ||
    text === "discount%" ||
    text === "discount" ||
    text.startsWith("disc%")
  );
}

function getDirectPriceLevelName(value: Record<string, any>): string {
  for (const [key, child] of Object.entries(value)) {
    const normalized = normalizeTallyKey(key);
    if (
      normalized === "PRICELEVEL" ||
      normalized === "PRICELEVELNAME" ||
      normalized === "PRICELISTNAME" ||
      normalized === "PRICELEVELLED"
    ) {
      return parseTallyTextValue(child, "");
    }
  }

  return "";
}

function getDirectQuantityByKey(
  value: Record<string, any>,
  keyMatcher: (normalizedKey: string) => boolean
): { grams: number | null; key: string; text: string } {
  for (const [key, child] of Object.entries(value)) {
    const normalized = normalizeTallyKey(key);
    if (!keyMatcher(normalized)) continue;

    const text = directStringValues(child).join(" ") || parseTallyTextValue(child, "");
    const grams = parsePackQuantityToGrams(text);
    if (grams !== null) return { grams, key, text };
  }

  return { grams: null, key: "", text: "" };
}

function parseDirectDiscountPercent(value: Record<string, any>): number | null {
  for (const [key, child] of Object.entries(value)) {
    const normalized = normalizeTallyKey(key);
    if (!/(DISCOUNT|DISCPERCENT|DISCOUNT PERCENT|PERCENTAGE|PERCENT|DISC)/i.test(normalized)) {
      continue;
    }

    const text = directStringValues(child).join(" ") || parseTallyTextValue(child, "");
    const withPercent = parseDiscountPercentFromText(text);
    if (withPercent !== null) return withPercent;

    const numeric = parseNumber(child);
    if (Number.isFinite(numeric) && numeric >= 0 && numeric <= 100) {
      return roundMoney(numeric);
    }
  }

  return null;
}

function parseQuantityRangeFromText(text: string): {
  fromGrams: number | null;
  toGrams: number | null;
  exactGrams: number | null;
} {
  const normalized = safeRegexText(text).replace(/\s+/g, " ").trim();
  if (!normalized) {
    return { fromGrams: null, toGrams: null, exactGrams: null };
  }

  const quantities = [...normalized.matchAll(
    /(-?\d+(?:\.\d+)?)\s*(kilograms?|kgs?|kg|grams?|gms?|gm|g)\b/gi
  )]
    .map(match => parsePackQuantityToGrams(`${match[1]} ${match[2]}`))
    .filter((grams): grams is number => grams !== null);

  if (!quantities.length) {
    return { fromGrams: null, toGrams: null, exactGrams: null };
  }

  if (/\b(less\s+than|below|under|up\s*to|upto|ending\s+at|to)\b/i.test(normalized) &&
      !/\bfrom\b/i.test(normalized)) {
    return { fromGrams: null, toGrams: quantities[0], exactGrams: null };
  }

  if (/\bfrom\b/i.test(normalized) && quantities.length >= 2) {
    return {
      fromGrams: quantities[0],
      toGrams: quantities[1],
      exactGrams: null,
    };
  }

  if (/\bfrom\b/i.test(normalized) || /\b(above|more\s+than|starting\s+from)\b/i.test(normalized)) {
    return { fromGrams: quantities[0], toGrams: null, exactGrams: null };
  }

  if (quantities.length >= 2) {
    return {
      fromGrams: quantities[0],
      toGrams: quantities[1],
      exactGrams: null,
    };
  }

  return {
    fromGrams: quantities[0],
    toGrams: null,
    exactGrams: null,
  };
}

function containsAnyPriceLevel(value: any): boolean {
  if (value === null || value === undefined) return false;

  if (Array.isArray(value)) return value.some(containsAnyPriceLevel);
  if (typeof value !== "object") return false;

  for (const [key, child] of Object.entries(value)) {
    const normalized = normalizeTallyKey(key);
    if (
      normalized === "PRICELEVEL" ||
      normalized === "PRICELEVELNAME" ||
      normalized === "PRICELISTNAME"
    ) {
      return true;
    }
    if (containsAnyPriceLevel(child)) return true;
  }

  return false;
}

function extractPackDiscountRowsFromValue(
  value: any,
  source: "GROUP" | "ITEM" = "GROUP",
  rows: PackDiscountRow[] = []
): PackDiscountRow[] {
  // Quantity selling discounts must come only from the Stock Group's "Disc%"
  // price list. Item/description discounts are intentionally ignored here.
  if (source !== "GROUP" || value === null || value === undefined) return rows;

  const requireDiscContext = containsAnyPriceLevel(value);
  let order = rows.length;

  function walk(node: any, path: string[], inheritedPriceLevel: string) {
    if (node === null || node === undefined) return;

    if (Array.isArray(node)) {
      node.forEach((item, index) =>
        walk(item, [...path, String(index)], inheritedPriceLevel)
      );
      return;
    }

    if (typeof node !== "object") return;

    const directPriceLevel = getDirectPriceLevelName(node);
    const currentPriceLevel = directPriceLevel || inheritedPriceLevel;
    const isDiscContext =
      isDiscPriceLevelName(currentPriceLevel) ||
      (!requireDiscContext && !currentPriceLevel);

    if (isDiscContext) {
      const discount = parseDirectDiscountPercent(node);
      const directText = directStringValues(node).join(" ");

      if (discount !== null) {
        const start = getDirectQuantityByKey(
          node,
          key =>
            /(STARTINGFROM|FROMQTY|FROMQUANTITY|MINQTY|MINQUANTITY)/.test(key) &&
            !/(DATE)/.test(key)
        );
        const end = getDirectQuantityByKey(
          node,
          key =>
            /(ENDINGAT|TOQTY|TOQUANTITY|MAXQTY|MAXQUANTITY|LESSTHAN|UPTO)/.test(key)
        );
        const exact = getDirectQuantityByKey(
          node,
          key =>
            /^(QTY|QUANTITY|APPLICABLEQTY|APPLICABLEQUANTITY)$/.test(key)
        );

        let fromGrams = start.grams;
        let toGrams = end.grams;
        let exactGrams = exact.grams;

        if (fromGrams === null && toGrams === null && exactGrams === null) {
          const textRange = parseQuantityRangeFromText(directText);
          fromGrams = textRange.fromGrams;
          toGrams = textRange.toGrams;
          exactGrams = textRange.exactGrams;
        }

        // Tally commonly represents the first slab as:
        // StartingFrom = 0 Kgs, EndingAt = 0.250 Kgs.
        if (fromGrams === 0) fromGrams = null;
        if (toGrams === 0) toGrams = null;
        if (exactGrams === 0) exactGrams = null;

        if (
          fromGrams !== null ||
          toGrams !== null ||
          exactGrams !== null
        ) {
          rows.push({
            fromGrams,
            toGrams,
            exactGrams,
            discountPercent: discount,
            source: "GROUP",
            priceLevel: currentPriceLevel || "Disc%",
            sourcePath: path.join("."),
            order: order++,
          });
        }
      }
    }

    for (const [key, child] of Object.entries(node)) {
      if (child === null || typeof child !== "object") continue;
      walk(child, [...path, key], currentPriceLevel);
    }
  }

  walk(value, [], "");
  return rows;
}


interface ItemPriceListDiscountResult {
  rawRows: PackDiscountRow[];
  activeRows: PackDiscountRow[];
  selectedPriceLevel: string;
  configuredPriceLevel: string;
  availablePriceLevels: string[];
  sourceLabel: string;
  rawBranches: Array<{ path: string; value: any }>;
}

function isNotApplicablePriceLevel(value: any): boolean {
  const normalized = parseTallyTextValue(value, "")
    .replace(/[^a-z0-9]/gi, "")
    .toLowerCase();

  return (
    normalized === "" ||
    normalized === "notapplicable" ||
    normalized === "na" ||
    normalized === "none"
  );
}

function normalizeTallyPriceLevel(value: any): string {
  return parseTallyTextValue(value, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("en-IN");
}

function isConfiguredTallyPriceLevel(value: any): boolean {
  return (
    normalizeTallyPriceLevel(value) ===
    normalizeTallyPriceLevel(TALLY_PRICE_LEVEL)
  );
}

function parseStrictItemPriceListDiscount(
  value: Record<string, any>
): number | null {
  for (const [key, child] of Object.entries(value)) {
    const normalized = normalizeTallyKey(key);

    // Important: do not read generic PERCENTAGE fields here.
    // Tally's Alt+R "Decrease by percentage 0" revision header may also be
    // exported as a percentage. Only the item row's Disc/Discount field is valid.
    const isDiscountField =
      normalized === "DISCOUNT" ||
      normalized === "DISC" ||
      normalized === "DISCPERCENT" ||
      normalized === "DISCOUNTPERCENT" ||
      normalized === "DISCOUNTPCT" ||
      normalized === "DISCPCT";

    if (!isDiscountField) continue;

    const text =
      directStringValues(child).join(" ") ||
      parseTallyTextValue(child, "");

    const withPercent = parseDiscountPercentFromText(text);
    if (withPercent !== null) return withPercent;

    const numeric = parseNumber(child);
    if (Number.isFinite(numeric) && numeric >= 0 && numeric <= 100) {
      return roundMoney(numeric);
    }
  }

  return null;
}

function getDirectPriceListDate(
  value: Record<string, any>
): { timestamp: number | null; text: string } {
  for (const [key, child] of Object.entries(value)) {
    const normalized = normalizeTallyKey(key);

    if (
      normalized !== "DATE" &&
      normalized !== "APPLICABLEFROM" &&
      normalized !== "EFFECTIVEFROM" &&
      normalized !== "FROMDATE"
    ) {
      continue;
    }

    const text = parseTallyTextValue(child, "");
    return {
      timestamp: parseTallyEffectiveDate(child),
      text,
    };
  }

  return { timestamp: null, text: "" };
}

function collectItemPriceListBranches(
  value: any,
  path: string[] = [],
  output: Array<{ path: string; value: any }> = []
): Array<{ path: string; value: any }> {
  if (value === null || value === undefined) return output;

  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      collectItemPriceListBranches(item, [...path, String(index)], output)
    );
    return output;
  }

  if (typeof value !== "object") return output;

  for (const [key, child] of Object.entries(value)) {
    const normalized = normalizeTallyKey(key);

    if (
      normalized.includes("FULLPRICELIST") ||
      normalized.includes("PRICELEVELLIST") ||
      normalized.includes("STANDARDPRICELIST")
    ) {
      output.push({
        path: [...path, key].join("."),
        value: child,
      });
    }

    if (child !== null && typeof child === "object") {
      collectItemPriceListBranches(child, [...path, key], output);
    }
  }

  return output;
}

function extractItemPriceListDiscountRows(
  item: any
): ItemPriceListDiscountResult {
  const rawRows: PackDiscountRow[] = [];
  const rawBranches = collectItemPriceListBranches(item);
  let order = 0;

  function walk(
    node: any,
    path: string[],
    inheritedPriceLevel: string,
    inheritedDate: number | null,
    inheritedDateText: string,
    insidePriceList: boolean
  ) {
    if (node === null || node === undefined) return;

    if (Array.isArray(node)) {
      node.forEach((child, index) =>
        walk(
          child,
          [...path, String(index)],
          inheritedPriceLevel,
          inheritedDate,
          inheritedDateText,
          insidePriceList
        )
      );
      return;
    }

    if (typeof node !== "object") return;

    const normalizedPath = path
      .map(part => normalizeTallyKey(part))
      .join(".");

    const currentInsidePriceList =
      insidePriceList ||
      normalizedPath.includes("FULLPRICELIST") ||
      normalizedPath.includes("PRICELEVELLIST") ||
      normalizedPath.includes("STANDARDPRICELIST");

    const directPriceLevel = getDirectPriceLevelName(node);
    const currentPriceLevel = directPriceLevel || inheritedPriceLevel;

    const directDate = getDirectPriceListDate(node);
    const currentDate =
      directDate.timestamp !== null
        ? directDate.timestamp
        : inheritedDate;
    const currentDateText =
      directDate.text || inheritedDateText;

    if (currentInsidePriceList) {
      const discount = parseStrictItemPriceListDiscount(node);

      if (discount !== null) {
        const start = getDirectQuantityByKey(
          node,
          key =>
            /(STARTINGFROM|FROMQTY|FROMQUANTITY|MINQTY|MINQUANTITY)/.test(key) &&
            !/(DATE)/.test(key)
        );
        const end = getDirectQuantityByKey(
          node,
          key =>
            /(ENDINGAT|TOQTY|TOQUANTITY|MAXQTY|MAXQUANTITY|LESSTHAN|UPTO)/.test(key)
        );
        const exact = getDirectQuantityByKey(
          node,
          key =>
            /^(QTY|QUANTITY|APPLICABLEQTY|APPLICABLEQUANTITY)$/.test(key)
        );

        let fromGrams = start.grams;
        let toGrams = end.grams;
        let exactGrams = exact.grams;

        if (
          fromGrams === null &&
          toGrams === null &&
          exactGrams === null
        ) {
          const directText = directStringValues(node).join(" ");
          const textRange = parseQuantityRangeFromText(directText);
          fromGrams = textRange.fromGrams;
          toGrams = textRange.toGrams;
          exactGrams = textRange.exactGrams;
        }

        if (fromGrams === 0) fromGrams = null;
        if (toGrams === 0) toGrams = null;
        if (exactGrams === 0) exactGrams = null;

        rawRows.push({
          fromGrams,
          toGrams,
          exactGrams,
          discountPercent: discount,
          source: "ITEM_PRICE_LIST",
          priceLevel: currentPriceLevel || "Not Applicable",
          sourcePath: path.join("."),
          order: order++,
          effectiveAt: currentDate,
          effectiveDateText: currentDateText,
        });
      }
    }

    for (const [key, child] of Object.entries(node)) {
      if (child === null || typeof child !== "object") continue;

      const normalizedKey = normalizeTallyKey(key);
      const childInsidePriceList =
        currentInsidePriceList ||
        normalizedKey.includes("FULLPRICELIST") ||
        normalizedKey.includes("PRICELEVELLIST") ||
        normalizedKey.includes("STANDARDPRICELIST");

      walk(
        child,
        [...path, key],
        currentPriceLevel,
        currentDate,
        currentDateText,
        childInsidePriceList
      );
    }
  }

  walk(item, [], "", null, "", false);

  const today = Date.now();
  const applicableRows = rawRows.filter(
    row =>
      row.effectiveAt === null ||
      row.effectiveAt === undefined ||
      row.effectiveAt <= today
  );

  const configuredPriceLevelRows = applicableRows.filter(row =>
    isConfiguredTallyPriceLevel(row.priceLevel)
  );

  const notApplicableRows = applicableRows.filter(row =>
    isNotApplicablePriceLevel(row.priceLevel)
  );

  const availableNamedLevels = [
    ...new Set(
      applicableRows
        .map(row => parseTallyTextValue(row.priceLevel, "").trim())
        .filter(Boolean)
    ),
  ];

  // The screenshot/configured Price Level is "1 CASH / UPI".
  // Prefer that exact price level. Only fall back when Tally exports no
  // matching named rows at all.
  const selectedRows = configuredPriceLevelRows.length
    ? configuredPriceLevelRows
    : notApplicableRows.length
      ? notApplicableRows
      : availableNamedLevels.length === 1
        ? applicableRows.filter(
            row =>
              normalizeTallyPriceLevel(row.priceLevel) ===
              normalizeTallyPriceLevel(availableNamedLevels[0])
          )
        : applicableRows.filter(
            row => !parseTallyTextValue(row.priceLevel, "")
          );

  const byRange = new Map<string, PackDiscountRow>();

  for (const row of selectedRows) {
    const rangeKey = [
      row.fromGrams ?? "",
      row.toGrams ?? "",
      row.exactGrams ?? "",
    ].join("|");

    const previous = byRange.get(rangeKey);
    const rowDate = row.effectiveAt ?? -1;
    const previousDate = previous?.effectiveAt ?? -1;

    if (
      !previous ||
      rowDate > previousDate ||
      (rowDate === previousDate && row.order > previous.order)
    ) {
      byRange.set(rangeKey, row);
    }
  }

  const activeRows = [...byRange.values()].sort(
    (left, right) => left.order - right.order
  );

  const selectedPriceLevel =
    activeRows[0]?.priceLevel ||
    TALLY_PRICE_LEVEL;

  return {
    rawRows,
    activeRows,
    selectedPriceLevel,
    configuredPriceLevel: TALLY_PRICE_LEVEL,
    availablePriceLevels: availableNamedLevels,
    sourceLabel: `Stock Item Price List — ${selectedPriceLevel}`,
    rawBranches,
  };
}

function uniquePackDiscountRows(rows: PackDiscountRow[]): PackDiscountRow[] {
  const byRange = new Map<string, PackDiscountRow>();

  for (const row of rows) {
    if (
      !Number.isFinite(row.discountPercent) ||
      row.discountPercent < 0 ||
      row.discountPercent > 100
    ) {
      continue;
    }

    const key = [
      row.fromGrams ?? "",
      row.toGrams ?? "",
      row.exactGrams ?? "",
      row.priceLevel.toLowerCase(),
    ].join("|");

    // Revised Tally rows are generally exported after older rows.
    byRange.set(key, row);
  }

  return [...byRange.values()].sort((left, right) => left.order - right.order);
}

function formatPackDiscountRow(row: PackDiscountRow): string {
  const dateSuffix = row.effectiveDateText
    ? ` from ${row.effectiveDateText}`
    : "";
  const discount = `${row.discountPercent}%${dateSuffix}`;

  if (row.exactGrams !== null) {
    return `${row.exactGrams}gm=${discount}`;
  }

  if (row.fromGrams !== null && row.toGrams !== null) {
    return `${row.fromGrams}gm-${row.toGrams}gm=${discount}`;
  }

  if (row.fromGrams !== null) {
    return `from ${row.fromGrams}gm=${discount}`;
  }

  if (row.toGrams !== null) {
    return `below ${row.toGrams}gm=${discount}`;
  }

  return discount;
}

function selectDiscountForPackFromRows(
  grams: number,
  rawRows: PackDiscountRow[]
): number {
  const requested = Math.round(Number(grams || 0));
  const validRows = uniquePackDiscountRows(rawRows);

  if (!requested || !validRows.length) return 0;

  const exact = validRows
    .filter(row => row.exactGrams !== null && Math.round(row.exactGrams) === requested)
    .sort((left, right) => right.order - left.order)[0];

  if (exact) return exact.discountPercent;

  const ranges = validRows
    .filter(row => {
      if (row.exactGrams !== null) return false;

      const lowerMatches =
        row.fromGrams === null || requested >= Math.round(row.fromGrams);
      // Upper boundary is exclusive so 250gm uses the "From 250gm" row,
      // not the "Below 250gm" row.
      const upperMatches =
        row.toGrams === null || requested < Math.round(row.toGrams);

      return lowerMatches && upperMatches;
    })
    .sort((left, right) => {
      const leftHasBoth = left.fromGrams !== null && left.toGrams !== null ? 1 : 0;
      const rightHasBoth = right.fromGrams !== null && right.toGrams !== null ? 1 : 0;
      if (rightHasBoth !== leftHasBoth) return rightHasBoth - leftHasBoth;

      const leftFrom = left.fromGrams ?? -1;
      const rightFrom = right.fromGrams ?? -1;
      if (rightFrom !== leftFrom) return rightFrom - leftFrom;

      const leftTo = left.toGrams ?? Number.MAX_SAFE_INTEGER;
      const rightTo = right.toGrams ?? Number.MAX_SAFE_INTEGER;
      if (leftTo !== rightTo) return leftTo - rightTo;

      return right.order - left.order;
    });

  if (ranges.length) return ranges[0].discountPercent;

  // Fallback for exports that only contain StartingFrom thresholds.
  const lowerThreshold = validRows
    .filter(row =>
      row.fromGrams !== null &&
      row.toGrams === null &&
      row.exactGrams === null &&
      requested >= Math.round(row.fromGrams)
    )
    .sort((left, right) =>
      Number(right.fromGrams || 0) - Number(left.fromGrams || 0) ||
      right.order - left.order
    )[0];

  if (lowerThreshold) return lowerThreshold.discountPercent;

  // Fallback for exports that only contain EndingAt thresholds.
  const upperThreshold = validRows
    .filter(row =>
      row.toGrams !== null &&
      row.fromGrams === null &&
      row.exactGrams === null &&
      requested < Math.round(row.toGrams)
    )
    .sort((left, right) =>
      Number(left.toGrams || Number.MAX_SAFE_INTEGER) -
      Number(right.toGrams || Number.MAX_SAFE_INTEGER) ||
      right.order - left.order
    )[0];

  return upperThreshold?.discountPercent ?? 0;
}

function buildPackPricingFromTallyItem(
  _item: any,
  category: string,
  mrpPerKg: number,
  fallbackC: number | null,
  fallbackUPI: number | null,
  itemPriceListRows: PackDiscountRow[] = [],
  _descriptionDiscountPercent: number | null = null,
  packOptionsOverride: number[] = []
): {
  packMrp: Record<string, number>;
  packDiscounts: Record<string, number>;
  packPrices: Record<string, number>;
  rows: PackDiscountRow[];
} {
  const configuredPackOptions = normalizePackOptions(packOptionsOverride, category);
  const rows = uniquePackDiscountRows(itemPriceListRows);
  const packMrp: Record<string, number> = {};
  const packDiscounts: Record<string, number> = {};
  const packPrices: Record<string, number> = {};

  if (!isWeightedPackCategory(category)) {
    return { packMrp, packDiscounts, packPrices, rows };
  }

  // Always calculate the 1kg/base selling price. Every configured size uses the
  // matching item-specific Disc% row from Stock Item.FullPriceList.PriceLevelList.
  const pricingWeights = [...new Set([...configuredPackOptions, 1000])]
    .filter(grams => isStandardSellingWeight(grams))
    .sort((left, right) => left - right);

  for (const grams of pricingWeights) {
    const key = packKey(grams);
    const discountForPack = selectDiscountForPackFromRows(grams, rows);
    const mrpForPack = calculateQuantityMrpFromOneKg(mrpPerKg, grams);

    if (mrpForPack > 0) {
      packMrp[key] = mrpForPack;
      packDiscounts[key] = roundMoney(discountForPack);
      packPrices[key] = calculateQuantitySellingPrice(
        mrpPerKg,
        grams,
        discountForPack
      );
      continue;
    }

    // Emergency fallback only when the MRP-details rate was not exported.
    packPrices[key] = calculateSellingPriceForWeight(
      grams,
      0,
      null,
      fallbackC,
      fallbackUPI
    );
  }

  return { packMrp, packDiscounts, packPrices, rows };
}

function calculateProductPackPrice(product: Product, grams?: number | null): number {
  const requestedGrams = Math.round(Number(grams || 0));
  if (!requestedGrams || !isWeightedPackCategory(String(product.category || ""))) {
    return Number(product.price || 0);
  }

  if (isGoniPack(product, requestedGrams)) {
    const pricing = calculateGoniPricing(
      Number((product as any).baseMrp || product.price || 0),
      normalizeGoniSizeKg((product as any).goniSizeKg || requestedGrams / 1000),
      (product as any).goniDiscountPercent
    );
    if (pricing.goniPrice > 0) return pricing.goniPrice;
  }

  const packPrices = (product as any).packPrices || {};
  const directPackPrice = Number(packPrices[packKey(requestedGrams)] || 0);
  if (Number.isFinite(directPackPrice) && directPackPrice > 0) return directPackPrice;

  const baseMrp = Number((product as any).baseMrp || product.price || 0);
  const packDiscounts = (product as any).packDiscounts || {};
  const discount = Number(packDiscounts[packKey(requestedGrams)] || 0);

  return calculateQuantitySellingPrice(
    baseMrp,
    requestedGrams,
    discount
  );
}

function normalizeSmartSavingRelatedProductIds(value: any): string[] {
  if (Array.isArray(value)) {
    return value.map(item => String(item || "").trim()).filter(Boolean);
  }

  return safeRegexText(value)
    .split(/[,\n|]+/)
    .map(item => item.trim())
    .filter(Boolean);
}

function smartSavingNumber(value: any, fallback = 0): number {
  const parsed = Number(safeRegexText(value, 200).replace(/[^\d.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function smartSavingProductCost(product: any, grams?: number | null): number {
  const requestedGrams = Math.round(Number(grams || 0));
  const costPerKg = smartSavingNumber(product.costPricePerKg || product.purchasePricePerKg || product.buyingRatePerKg || 0, 0);
  if (requestedGrams && costPerKg > 0) {
    return roundMoney((costPerKg * requestedGrams) / 1000);
  }

  const directCost = smartSavingNumber(
    product.costPrice ??
    product.purchasePrice ??
    product.buyingRate ??
    product.landedCost ??
    product.standardCost ??
    0,
    0
  );

  return directCost > 0 ? directCost : 0;
}

function smartSavingCategoryBucket(value: any): string {
  const text = String(value || "").toLowerCase();
  if (text.includes("bread") || text.includes("toast") || text.includes("bakery")) return "breakfast";
  if (text.includes("milk") || text.includes("sugar") || text.includes("tea") || text.includes("coffee")) return "breakfast";
  if (text.includes("rice") || text.includes("dal") || text.includes("oil") || text.includes("masala")) return "meal";
  if (text.includes("aata") || text.includes("atta") || text.includes("flour")) return "meal";
  if (text.includes("biscuit") || text.includes("snack") || text.includes("chips")) return "snack";
  return "";
}

function smartSavingComplementScore(candidate: any, cartProducts: any[], cartText: string): number {
  const candidateText = `${candidate.name || ""} ${candidate.category || ""} ${candidate.relatedKeywords || ""}`.toLowerCase();
  let score = 0;

  const relatedIds = normalizeSmartSavingRelatedProductIds(candidate.relatedProductIds);
  if (relatedIds.some(id => cartProducts.some(product => String(product.id) === id || String(product.tallyItemCode) === id))) score += 35;

  const manualKeywords = String(candidate.relatedKeywords || "")
    .split(/[,\n|]+/)
    .map(item => item.trim().toLowerCase())
    .filter(Boolean);
  if (manualKeywords.some(keyword => cartText.includes(keyword))) score += 30;

  const rules: { cart: string[]; suggest: string[]; reason: string }[] = [
    { cart: ["bread", "toast", "bun"], suggest: ["butter", "jam", "cheese"], reason: "Complete your breakfast cart" },
    { cart: ["milk"], suggest: ["cornflakes", "bournvita", "coffee", "tea", "sugar", "bread"], reason: "Useful with milk" },
    { cart: ["sugar"], suggest: ["tea", "coffee", "milk", "biscuit"], reason: "Useful with sugar" },
    { cart: ["rice"], suggest: ["dal", "oil", "masala", "papad"], reason: "Complete your meal cart" },
    { cart: ["dal"], suggest: ["rice", "oil", "masala", "ghee"], reason: "Complete your meal cart" },
    { cart: ["oil"], suggest: ["masala", "aata", "rice", "dal"], reason: "Useful kitchen pairing" },
    { cart: ["tea", "coffee"], suggest: ["sugar", "milk", "biscuit", "rusk"], reason: "Complete your tea-time cart" },
    { cart: ["chips", "snack"], suggest: ["dip", "sauce", "cold drink"], reason: "Complete your snack cart" },
  ];

  for (const rule of rules) {
    if (rule.cart.some(keyword => cartText.includes(keyword)) && rule.suggest.some(keyword => candidateText.includes(keyword))) {
      score += 40;
    }
  }

  const cartBuckets = new Set(cartProducts.map(product => smartSavingCategoryBucket(`${product.name} ${product.category}`)).filter(Boolean));
  const candidateBucket = smartSavingCategoryBucket(candidateText);
  if (candidateBucket && cartBuckets.has(candidateBucket)) score += 15;

  return score;
}

function smartSavingCustomerInterestScore(candidate: any, db: any, userId = "", sessionId = ""): number {
  const candidateName = String(candidate.name || "").toLowerCase();
  const candidateId = String(candidate.id || "");
  let score = 0;

  const events = Array.isArray(db.customerEvents) ? db.customerEvents : [];
  for (const event of events.slice(0, 800)) {
    const sameUser = userId && String(event.userId || "") === userId;
    const sameSession = sessionId && String(event.sessionId || "") === sessionId;
    if (!sameUser && !sameSession) continue;

    const haystack = `${event.item || ""} ${JSON.stringify(event.details || {})}`.toLowerCase();
    if (haystack.includes(candidateName) || (candidateId && haystack.includes(candidateId))) {
      if (String(event.eventType || "").includes("ADD_TO_CART")) score += 18;
      else if (String(event.eventType || "").includes("PRODUCT_VIEW")) score += 12;
      else if (String(event.eventType || "").includes("SEARCH")) score += 8;
      else score += 5;
    }
  }

  return Math.min(score, 50);
}

function smartSavingCartLineKey(productId: any, packGrams: any) {
  return `${String(productId || "")}::${Math.max(0, Math.round(Number(packGrams || 0)))}`;
}

function buildManualCartDiscountLines(
  cartItems: any[],
  db: any,
  requestedDiscount: number,
  preferredPerLine: number,
  maxLines: number
) {
  const cartLines = cartItems
    .map((item: any) => {
      const product = (db.products || []).find((candidate: any) => String(candidate.id) === String(item.productId));
      if (!product) return null;

      const quantity = Math.max(1, Math.min(MAX_CART_QTY_PER_LINE, Math.round(Number(item.quantity || 1))));
      const packGrams = Math.max(0, Math.min(50000, Math.round(Number(item.packGrams || 0))));
      const unitPrice = calculateProductPackPrice(product, packGrams || null);
      const originalLineTotal = roundMoney(unitPrice * quantity);

      return {
        productId: product.id,
        productName: product.name,
        packGrams,
        quantity,
        originalUnitPrice: roundMoney(unitPrice),
        originalLineTotal,
      };
    })
    .filter((line: any) => line && line.originalLineTotal > 1)
    .slice(0, Math.max(1, Math.min(20, Math.round(maxLines || 3))));

  if (!cartLines.length) return [];

  const maximumPossible = cartLines.reduce((sum: number, line: any) => sum + Math.max(0, line.originalLineTotal - 1), 0);
  let remaining = Math.max(0, Math.min(Math.floor(requestedDiscount), Math.floor(maximumPossible)));
  if (remaining <= 0) return [];

  const allocations = cartLines.map((line: any) => ({ ...line, discountAmount: 0 }));

  if (preferredPerLine > 0) {
    const perLine = Math.max(1, Math.floor(preferredPerLine));
    for (const line of allocations) {
      if (remaining <= 0) break;
      const allowed = Math.max(0, Math.floor(line.originalLineTotal - 1));
      const amount = Math.min(perLine, allowed, remaining);
      line.discountAmount = amount;
      remaining -= amount;
    }
  } else {
    for (let index = 0; index < allocations.length; index += 1) {
      if (remaining <= 0) break;
      const linesLeft = allocations.length - index;
      const fairShare = Math.max(1, Math.ceil(remaining / linesLeft));
      const allowed = Math.max(0, Math.floor(allocations[index].originalLineTotal - 1));
      const amount = Math.min(fairShare, allowed, remaining);
      allocations[index].discountAmount = amount;
      remaining -= amount;
    }
  }

  // If a small remainder is left because one line was capped, distribute it safely.
  if (remaining > 0) {
    for (const line of allocations) {
      if (remaining <= 0) break;
      const extraCapacity = Math.max(0, Math.floor(line.originalLineTotal - 1 - line.discountAmount));
      const extra = Math.min(extraCapacity, remaining);
      line.discountAmount += extra;
      remaining -= extra;
    }
  }

  return allocations
    .filter((line: any) => line.discountAmount > 0)
    .map((line: any) => ({
      ...line,
      discountedLineTotal: roundMoney(line.originalLineTotal - line.discountAmount),
      discountedUnitPrice: roundMoney((line.originalLineTotal - line.discountAmount) / Math.max(1, line.quantity)),
    }));
}

function buildSmartSavingSuggestion(db: any, payload: any, user: any) {
  const cartItems = Array.isArray(payload.items) ? payload.items : [];
  if (!cartItems.length) return null;

  const requestedPlacement = String(payload.placement || "cart") === "checkout" ? "checkout" : "cart";
  const declined = new Set((Array.isArray(payload.declinedOfferIds) ? payload.declinedOfferIds : []).map((id: any) => String(id)));
  const availableProducts = new Map(storefrontCatalog(db).map(product => [product.id, product]));
  const cartProducts = cartItems
    .map((item: any) => availableProducts.get(String(item.productId)))
    .filter(Boolean);

  if (!cartProducts.length) return null;

  const cartIds = new Set(cartProducts.map((product: any) => String(product.id)));
  const cartText = cartProducts
    .map((product: any) => `${product.name} ${product.category} ${product.description} ${product.tallyItemCode}`)
    .join(" ")
    .toLowerCase();

  const cartTotal = cartItems.reduce((sum: number, item: any) => {
    const product = availableProducts.get(String(item.productId));
    if (!product) return sum;
    const quantity = Math.max(1, Math.round(Number(item.quantity || 1)));
    const packGrams = Math.max(0, Math.round(Number(item.packGrams || 0)));
    return sum + calculateProductPackPrice(product, packGrams || null) * quantity;
  }, 0);

  const sessionId = String(payload.sessionId || "");
  const userId = String(user?.id || payload.userId || "");
  const nowMs = Date.now();
  const candidates: any[] = [];

  for (const rawProduct of availableProducts.values()) {
    const product = sanitizeProductForClient(rawProduct as Product) as any;
    if (cartIds.has(String(product.id))) continue;
    if (declined.has(String(product.id))) continue;
    if (product.smartSavingEnabled === false) continue;
    if (Number(product.stock || 0) <= 0) continue;

    const placement = String(product.smartSavingPlacement || "both");
    if (placement !== "both" && placement !== requestedPlacement) continue;

    const minCartLines = Math.max(1, Number(product.smartSavingMinCartLines || 1));
    const minCartTotal = Math.max(0, Number(product.smartSavingMinCartTotal || 0));
    if (cartItems.length < minCartLines || cartTotal < minCartTotal) continue;

    const startAt = String(product.smartSavingStartAt || "").trim();
    const endAt = String(product.smartSavingEndAt || "").trim();
    if (startAt) {
      const startMs = new Date(startAt).getTime();
      if (Number.isFinite(startMs) && nowMs < startMs) continue;
    }
    if (endAt) {
      const endMs = new Date(endAt).getTime();
      if (Number.isFinite(endMs) && nowMs > endMs) continue;
    }

    const relatedIds = normalizeSmartSavingRelatedProductIds(product.relatedProductIds);
    const relatedKeywords = String(product.relatedKeywords || "")
      .split(/[,\n|]+/)
      .map((value: string) => value.trim().toLowerCase())
      .filter(Boolean);

    const triggerMatchMode = String(product.smartSavingTriggerMatch || "any") === "all" ? "all" : "any";
    const idMatches = relatedIds.map((id: string) => cartIds.has(String(id)));
    const keywordMatches = relatedKeywords.map((keyword: string) => cartText.includes(keyword));
    const allTriggerChecks = [...idMatches, ...keywordMatches];
    const hasManualTrigger = allTriggerChecks.length > 0;
    const triggerMatched = !hasManualTrigger
      ? true
      : triggerMatchMode === "all"
        ? allTriggerChecks.every(Boolean)
        : allTriggerChecks.some(Boolean);
    if (!triggerMatched) continue;

    const options = Array.isArray(product.packOptionsGrams) ? product.packOptionsGrams : [];
    const grams = options.length ? Number(options[0]) : 0;
    const regularPrice = calculateProductPackPrice(product as Product, grams || null);
    const finalSellingPrice = Math.max(0, Number(product.smartSavingFinalPrice || regularPrice));
    const requestedCartDiscount = Math.max(0, Math.floor(Number(product.smartSavingCartDiscount || 0)));
    if (!(finalSellingPrice > 0) || requestedCartDiscount <= 0) continue;

    const discountLines = buildManualCartDiscountLines(
      cartItems,
      db,
      requestedCartDiscount,
      Math.max(0, Number(product.smartSavingDiscountPerLine || 0)),
      Math.max(1, Number(product.smartSavingMaxDiscountLines || 3))
    );
    const totalCartDiscount = discountLines.reduce((sum: number, line: any) => sum + Number(line.discountAmount || 0), 0);
    if (totalCartDiscount <= 0) continue;

    const cost = smartSavingProductCost(product, grams || null);
    if (!(cost > 0)) continue;

    const minProfit = Math.max(0, smartSavingNumber(product.minSmartSavingProfit, 10));
    const handlingBuffer = Math.max(0, smartSavingNumber(process.env.SMART_SAVING_HANDLING_BUFFER || 2, 2));
    const absoluteFloor = Math.max(0, Number(product.minOfferPrice || 0));

    // The suggested product stays at the manually entered final price.
    // Its margin funds the discount distributed to existing cart lines.
    const sellerProfitAfterDistributedDiscount = roundMoney(
      finalSellingPrice - cost - handlingBuffer - totalCartDiscount
    );

    if (finalSellingPrice < absoluteFloor) continue;
    if (sellerProfitAfterDistributedDiscount < minProfit) continue;

    const equalDiscount = discountLines.every((line: any) =>
      Number(line.discountAmount || 0) === Number(discountLines[0]?.discountAmount || 0)
    );

    candidates.push({
      product,
      grams: grams || undefined,
      packLabel: grams ? formatServerPackLabel(grams) : "",
      regularPrice: Math.round(regularPrice),
      finalSellingPrice: Math.round(finalSellingPrice),
      totalCartDiscount: Math.round(totalCartDiscount),
      perCartItemDiscount: equalDiscount ? Math.round(discountLines[0]?.discountAmount || 0) : 0,
      discountLineCount: discountLines.length,
      discountLines,
      cartOriginalTotal: Math.round(cartTotal),
      combinedOriginalTotal: Math.round(cartTotal + finalSellingPrice),
      combinedFinalTotal: Math.round(cartTotal + finalSellingPrice - totalCartDiscount),
      sellerProfit: Math.round(sellerProfitAfterDistributedDiscount),
      reason: hasManualTrigger ? "Matches the cart rule set by the store" : "Store-controlled checkout suggestion",
      priority: Number(product.smartSavingPriority || 0),
      placement,
    });
  }

  const best = candidates.sort((a, b) =>
    b.priority - a.priority ||
    b.totalCartDiscount - a.totalCartDiscount ||
    b.sellerProfit - a.sellerProfit
  )[0];

  if (!best) return null;

  const now = new Date();
  const offer = {
    id: "smart-offer-" + crypto.randomUUID(),
    timestamp: now.toISOString(),
    expiresAt: new Date(now.getTime() + 20 * 60 * 1000).toISOString(),
    userId,
    sessionId,
    placement: requestedPlacement,
    productId: best.product.id,
    productName: best.product.name,
    grams: best.grams || 0,
    packLabel: best.packLabel || "",
    normalPrice: best.regularPrice,
    regularPrice: best.regularPrice,
    offerPrice: best.finalSellingPrice,
    finalSellingPrice: best.finalSellingPrice,
    saving: best.totalCartDiscount,
    totalCartDiscount: best.totalCartDiscount,
    perCartItemDiscount: best.perCartItemDiscount,
    discountLineCount: best.discountLineCount,
    discountLines: best.discountLines,
    cartOriginalTotal: best.cartOriginalTotal,
    combinedOriginalTotal: best.combinedOriginalTotal,
    combinedFinalTotal: best.combinedFinalTotal,
    sellerProfit: best.sellerProfit,
    reason: best.reason,
    priority: best.priority,
    maxQuantity: 1,
    status: "shown",
    behaviorMode: "collect_only",
  };

  db.smartSavingOffers = Array.isArray(db.smartSavingOffers) ? db.smartSavingOffers : [];
  db.smartSavingOffers.unshift(offer);
  db.smartSavingOffers = db.smartSavingOffers
    .filter((item: any) => new Date(item.expiresAt || 0) > new Date(Date.now() - 60 * 60 * 1000))
    .slice(0, 1000);

  appendCustomerEvent(db as any, {
    sessionId,
    userId,
    customerName: user?.name || payload.customerName || "Guest",
    email: user?.email || "",
    phone: user?.phone || "",
    eventType: "SMART_SAVING_SHOWN",
    page: requestedPlacement,
    item: best.product.name,
    details: {
      offerId: offer.id,
      placement: requestedPlacement,
      finalSellingPrice: offer.finalSellingPrice,
      totalCartDiscount: offer.totalCartDiscount,
      perCartItemDiscount: offer.perCartItemDiscount,
      discountLineCount: offer.discountLineCount,
      cartOriginalTotal: offer.cartOriginalTotal,
      combinedOriginalTotal: offer.combinedOriginalTotal,
      combinedFinalTotal: offer.combinedFinalTotal,
      behaviorMode: "collect_only",
      triggerMatchMode: String(best.product.smartSavingTriggerMatch || "any"),
      cartProductIds: cartItems.map((item: any) => String(item.productId || "")),
    },
  });

  const lineText = offer.perCartItemDiscount > 0
    ? `₹${offer.perCartItemDiscount} off on ${offer.discountLineCount} cart products`
    : `₹${offer.totalCartDiscount} distributed across ${offer.discountLineCount} cart products`;

  return {
    ...offer,
    product: best.product,
    message: `Add ${best.product.name} for ₹${offer.finalSellingPrice} and get ${lineText}`,
  };
}

function verifySmartSavingOffer(db: any, offerId: any, user: any, sessionId = "") {
  if (!offerId) return null;

  const offers = Array.isArray(db.smartSavingOffers) ? db.smartSavingOffers : [];
  const offer = offers.find((item: any) =>
    String(item.id) === String(offerId) &&
    ["shown", "accepted"].includes(String(item.status || ""))
  );

  if (!offer) return null;
  if (new Date(offer.expiresAt || 0) < new Date()) return null;

  const sameUser = offer.userId && user?.id && String(offer.userId) === String(user.id);
  const sameSession = offer.sessionId && sessionId && String(offer.sessionId) === String(sessionId);

  if (offer.userId && user?.id && !sameUser) return null;
  if (!sameUser && offer.sessionId && sessionId && !sameSession) return null;

  return offer;
}

function formatServerPackLabel(grams?: number | null): string {
  const value = Math.round(Number(grams || 0));
  if (!value) return "";
  if (value >= 1000) {
    const kg = value / 1000;
    return Number.isInteger(kg)
      ? `${kg}kg`
      : `${kg.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}kg`;
  }
  return `${value}gm`;
}

function formatServerProductPackLabel(product: Product, grams?: number | null): string {
  if (isGoniPack(product, grams)) {
    return `Goni ${normalizeGoniSizeKg(
      (product as any).goniSizeKg || Number(grams || 0) / 1000
    )}kg`;
  }
  return formatServerPackLabel(grams);
}

function chooseWebsiteName(item: any, allNames: string[]): string {
  const rawName = typeof item?.NAME === "string" ? item.NAME : "";

  // Prefer real stock item name after confirming another name/alias/description contains ##1-##5.
  const normalName = allNames.find(name => !textHasWebsiteCode(name));
  const codedName = allNames.find(name => textHasWebsiteCode(name));

  return removeTallyCodesFromName(rawName || normalName || codedName || "");
}

function buildTallyStockItemsXml(stockGroupName = ""): string {
  const cleanGroup = parseTallyTextValue(stockGroupName, "").trim();
  const collectionName = cleanGroup
    ? `Website Stock Items ${crypto
        .createHash("sha1")
        .update(cleanGroup.toLocaleLowerCase("en-IN"))
        .digest("hex")
        .slice(0, 10)}`
    : "Website Stock Items";

  const groupFilter = cleanGroup
    ? `
            <CHILDOF>${escapeXmlValue(`"${cleanGroup}"`)}</CHILDOF>
            <BELONGSTO>Yes</BELONGSTO>`
    : "";

  return `
<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Export</TALLYREQUEST>
    <TYPE>Collection</TYPE>
    <ID>${escapeXmlValue(collectionName)}</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVCURRENTCOMPANY>${escapeXmlValue(TALLY_COMPANY)}</SVCURRENTCOMPANY>
        <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
      </STATICVARIABLES>
      <TDL>
        <TDLMESSAGE>
          <COLLECTION NAME="${escapeXmlValue(collectionName)}" ISINITIALIZE="Yes">
            <TYPE>Stock Item</TYPE>${groupFilter}
            <FETCH>Name,Parent,BaseUnits,ClosingBalance,LanguageName.*,Description,Notes,Narration,BasicUserDescription.*,MRP_Rate,MRPRate,MRP,MRPDetails.*,FullPriceList.*,StandardPriceList.*,PriceLevelList.*,RateDetails.*,Date,PriceLevel,StartingFrom,EndingAt,Discount,Rate</FETCH>
            <NATIVEMETHOD>Name</NATIVEMETHOD>
            <NATIVEMETHOD>Parent</NATIVEMETHOD>
            <NATIVEMETHOD>BaseUnits</NATIVEMETHOD>
            <NATIVEMETHOD>ClosingBalance</NATIVEMETHOD>
            <NATIVEMETHOD>Description</NATIVEMETHOD>
            <NATIVEMETHOD>Notes</NATIVEMETHOD>
            <NATIVEMETHOD>Narration</NATIVEMETHOD>
            <NATIVEMETHOD>LanguageName</NATIVEMETHOD>
            <NATIVEMETHOD>StandardPriceList</NATIVEMETHOD>
            <NATIVEMETHOD>PriceLevelList</NATIVEMETHOD>
            <NATIVEMETHOD>RateDetails</NATIVEMETHOD>
            <NATIVEMETHOD>MRP_Rate</NATIVEMETHOD>
            <NATIVEMETHOD>MRPRate</NATIVEMETHOD>
            <NATIVEMETHOD>MRP</NATIVEMETHOD>
            <NATIVEMETHOD>MRPDetails</NATIVEMETHOD>
            <NATIVEMETHOD>FullPriceList</NATIVEMETHOD>
            <NATIVEMETHOD>Date</NATIVEMETHOD>
            <NATIVEMETHOD>PriceLevel</NATIVEMETHOD>
            <NATIVEMETHOD>StartingFrom</NATIVEMETHOD>
            <NATIVEMETHOD>EndingAt</NATIVEMETHOD>
            <NATIVEMETHOD>Discount</NATIVEMETHOD>
            <NATIVEMETHOD>Rate</NATIVEMETHOD>
          </COLLECTION>
        </TDLMESSAGE>
      </TDL>
    </DESC>
  </BODY>
</ENVELOPE>`;
}

function buildTallyStockGroupsXml(): string {
  return `
<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Export</TALLYREQUEST>
    <TYPE>Collection</TYPE>
    <ID>Website Stock Groups</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVCURRENTCOMPANY>${escapeXmlValue(TALLY_COMPANY)}</SVCURRENTCOMPANY>
        <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
      </STATICVARIABLES>
      <TDL>
        <TDLMESSAGE>
          <COLLECTION NAME="Website Stock Groups" ISINITIALIZE="Yes">
            <TYPE>Stock Group</TYPE>
            <FETCH>Name,Parent,StandardPriceList.*,PriceLevelList.*,RateDetails.*,StartingFrom,EndingAt,Discount,Rate</FETCH>
            <NATIVEMETHOD>Name</NATIVEMETHOD>
            <NATIVEMETHOD>Parent</NATIVEMETHOD>
            <NATIVEMETHOD>StandardPriceList</NATIVEMETHOD>
            <NATIVEMETHOD>PriceLevelList</NATIVEMETHOD>
            <NATIVEMETHOD>RateDetails</NATIVEMETHOD>
            <NATIVEMETHOD>StartingFrom</NATIVEMETHOD>
            <NATIVEMETHOD>EndingAt</NATIVEMETHOD>
            <NATIVEMETHOD>Discount</NATIVEMETHOD>
          </COLLECTION>
        </TDLMESSAGE>
      </TDL>
    </DESC>
  </BODY>
</ENVELOPE>`;
}

interface TallyStockGroupSnapshot {
  parentByName: Record<string, string>;
  discountMap: Record<string, PackDiscountRow[]>;
  allGroups: string[];
  rawByName: Record<string, any>;
}

async function fetchTallyStockGroupSnapshot(): Promise<TallyStockGroupSnapshot> {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    TALLY_GROUP_FETCH_TIMEOUT_MS
  );

  let response: Response;
  try {
    response = await fetch(TALLY_URL, {
      method: "POST",
      headers: { "Content-Type": "text/xml" },
      body: buildTallyStockGroupsXml(),
      signal: controller.signal,
    });
  } catch (error: any) {
    if (error?.name === "AbortError") {
      throw new Error(
        `Tally group fetch timeout after ${TALLY_GROUP_FETCH_TIMEOUT_MS}ms.`
      );
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }

  const xml = await response.text();
  if (!response.ok) {
    throw new Error(`Tally stock-group HTTP error ${response.status}: ${xml.slice(0, 250)}`);
  }

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "",
    textNodeName: "#text",
    trimValues: true,
  });

  const parsed = parser.parse(xml);
  const groups = toArray(
    parsed?.ENVELOPE?.BODY?.DATA?.COLLECTION?.STOCKGROUP ||
    parsed?.ENVELOPE?.STOCKGROUP ||
    []
  );

  const parentByName: Record<string, string> = {};
  const discountMap: Record<string, PackDiscountRow[]> = {};
  const allGroups: string[] = [];
  const rawByName: Record<string, any> = {};

  for (const group of groups) {
    const name = parseTallyTextValue((group as any)?.NAME, "");
    if (!name) continue;

    const parent = parseTallyTextValue((group as any)?.PARENT, "");
    parentByName[name] = parent;
    rawByName[name] = group;
    allGroups.push(name);

    const rows = extractPackDiscountRowsFromValue(group, "GROUP");
    if (rows.length) discountMap[name] = rows;
  }

  return {
    parentByName,
    discountMap,
    allGroups: normalizeTallyGroupNames(allGroups),
    rawByName,
  };
}

function resolveWebsiteTopLevelSubgroup(
  itemParent: string,
  rootGroup: string,
  parentByName: Record<string, string>
): string {
  const rootKey = normalizeTallyRootGroup(rootGroup).toLocaleLowerCase("en-IN");
  let current = parseTallyTextValue(itemParent, "");
  let topLevel = "";
  const visited = new Set<string>();

  while (current) {
    const currentKey = current.toLocaleLowerCase("en-IN");
    if (visited.has(currentKey)) return "";
    visited.add(currentKey);

    if (currentKey === rootKey) {
      return topLevel;
    }

    topLevel = current;
    current = parseTallyTextValue(parentByName[current], "");
  }

  return "";
}

function getDirectWebsiteSubgroups(
  rootGroup: string,
  snapshot: TallyStockGroupSnapshot
): string[] {
  const rootKey = normalizeTallyRootGroup(rootGroup).toLocaleLowerCase("en-IN");

  return normalizeTallyGroupNames(
    snapshot.allGroups.filter(group => {
      const parent = parseTallyTextValue(snapshot.parentByName[group], "");
      return parent.toLocaleLowerCase("en-IN") === rootKey;
    })
  ).sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
}

async function fetchStockGroupDiscountMapFromTally(): Promise<Record<string, PackDiscountRow[]>> {
  return (await fetchTallyStockGroupSnapshot()).discountMap;
}


function stringifyTallyDebugValue(value: any, maxChars = 120000): string {
  let text = "";

  try {
    text = JSON.stringify(value, null, 2);
  } catch {
    text = String(value ?? "");
  }

  if (text.length <= maxChars) return text;

  return (
    text.slice(0, maxChars) +
    `\n\n[TRUNCATED: ${text.length - maxChars} additional characters were omitted]`
  );
}

function buildTallyGroupChain(
  itemParent: string,
  snapshot: TallyStockGroupSnapshot
): string[] {
  const output: string[] = [];
  const visited = new Set<string>();
  let current = parseTallyTextValue(itemParent, "");

  while (current) {
    const key = current.toLocaleLowerCase("en-IN");
    if (visited.has(key)) break;
    visited.add(key);
    output.push(current);
    current = parseTallyTextValue(snapshot.parentByName[current], "");
  }

  return output;
}

function parseTallyStockItemsXml(xml: string): any[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "",
    textNodeName: "#text",
    trimValues: true,
  });

  const parsed = parser.parse(xml);

  return toArray(
    parsed?.ENVELOPE?.BODY?.DATA?.COLLECTION?.STOCKITEM ||
    parsed?.ENVELOPE?.STOCKITEM ||
    []
  );
}

async function fetchTallyStockItemsForGroup(
  stockGroupName: string
): Promise<any[]> {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    TALLY_FETCH_TIMEOUT_MS
  );

  const startedAt = Date.now();

  try {
    const response = await fetch(TALLY_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/xml",
        "Connection": "close",
      },
      body: buildTallyStockItemsXml(stockGroupName),
      signal: controller.signal,
    });

    const xml = await response.text();

    if (!response.ok) {
      throw new Error(
        `Tally HTTP ${response.status} for group "${stockGroupName}": ${xml.slice(0, 250)}`
      );
    }

    const items = parseTallyStockItemsXml(xml);

    console.log(
      `[TALLY PRICE LIST] Group "${stockGroupName || "ALL"}" returned ` +
      `${items.length} stock items in ${Date.now() - startedAt}ms; ` +
      `${Buffer.byteLength(xml, "utf8")} XML bytes.`
    );

    return items;
  } catch (error: any) {
    if (error?.name === "AbortError") {
      throw new Error(
        `Tally fetch timeout for group "${stockGroupName || "ALL"}". ` +
        `No XML response was received within ${TALLY_FETCH_TIMEOUT_MS}ms.`
      );
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchTallyStockItemsForConfiguredGroups(): Promise<any[]> {
  const groups = getActiveWebsiteSubgroups();
  const requestedGroups = groups.length ? groups : [""];

  const merged: any[] = [];
  const seen = new Set<string>();

  // Tally's HTTP listener is handled sequentially. Do not send concurrent
  // stock-item and price-list requests to port 9000.
  for (const group of requestedGroups) {
    const items = await fetchTallyStockItemsForGroup(group);

    for (const item of items) {
      const name = parseTallyTextValue((item as any)?.NAME, "");
      const parent = parseTallyTextValue((item as any)?.PARENT, "");
      const key = `${name.toLocaleLowerCase("en-IN")}|${parent.toLocaleLowerCase("en-IN")}`;

      if (!name || seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }

  // Compatibility fallback for a company where the selected names are not
  // actual Tally Stock Groups. This runs only when every filtered request
  // returned zero objects.
  if (!merged.length && requestedGroups.some(Boolean)) {
    const items = await fetchTallyStockItemsForGroup("");

    for (const item of items) {
      const name = parseTallyTextValue((item as any)?.NAME, "");
      const parent = parseTallyTextValue((item as any)?.PARENT, "");
      const key = `${name.toLocaleLowerCase("en-IN")}|${parent.toLocaleLowerCase("en-IN")}`;

      if (!name || seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }

  return merged;
}

async function fetchRawTallyStockItemsForInspector(): Promise<any[]> {
  return fetchTallyStockItemsForConfiguredGroups();
}

function tallyInspectorSearchText(item: any): string {
  return [
    parseTallyTextValue(item?.NAME, ""),
    parseTallyTextValue(item?.PARENT, ""),
    ...getAllTallyNames(item),
    ...getPriorityPricingTexts(item, getAllTallyNames(item)),
  ]
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("en-IN");
}

function scoreTallyInspectorMatch(item: any, query: string): number {
  const normalizedQuery = query.toLocaleLowerCase("en-IN");
  const rawName = parseTallyTextValue(item?.NAME, "").toLocaleLowerCase("en-IN");
  const websiteName = chooseWebsiteName(item, getAllTallyNames(item))
    .toLocaleLowerCase("en-IN");
  const searchText = tallyInspectorSearchText(item);

  if (rawName === normalizedQuery || websiteName === normalizedQuery) return 1000;
  if (rawName.startsWith(normalizedQuery) || websiteName.startsWith(normalizedQuery)) return 800;
  if (rawName.includes(normalizedQuery) || websiteName.includes(normalizedQuery)) return 600;
  if (searchText.includes(normalizedQuery)) return 300;
  return 0;
}

function buildTallyPriceInspection(
  item: any,
  snapshot: TallyStockGroupSnapshot
) {
  const allNames = getAllTallyNames(item);
  const pricingTexts = getPriorityPricingTexts(item, allNames);
  const rawName = parseTallyTextValue(item?.NAME, "");
  const websiteName = chooseWebsiteName(item, allNames);
  const parent = parseTallyTextValue(item?.PARENT, "");
  const rootGroup = getActiveWebsiteRootGroup();
  const category = resolveWebsiteTopLevelSubgroup(
    parent,
    rootGroup,
    snapshot.parentByName
  );

  const mrpBranches = collectMrpDetailsBranches(item);
  const mrpCandidates = mrpBranches.flatMap(branch =>
    collectMrpDetailCandidates(branch.value, branch.path)
  );
  const selectedMrpCandidate = chooseCurrentMrpCandidate(mrpCandidates);
  const mrpResult = extractMrpRateFromStockItem(item);

  const itemPriceListDiscount = extractItemPriceListDiscountRows(item);
  const rawDiscountRows = itemPriceListDiscount.rawRows;
  const normalizedRows = itemPriceListDiscount.activeRows;
  const groupChain = buildTallyGroupChain(parent, snapshot);
  const categoryPackOptions = getPackOptionsForWebsiteCodes(
    category ? [websiteGroupKey(category)] : [],
    category
  );
  const inspectedWeights = [...new Set([
    100,
    250,
    500,
    1000,
    5000,
    10000,
    ...categoryPackOptions,
  ])]
    .filter(grams => isStandardSellingWeight(grams))
    .sort((left, right) => left - right);

  const calculations = inspectedWeights.map(grams => {
    const quantityMrp = calculateQuantityMrpFromOneKg(
      mrpResult.value,
      grams
    );
    const discountPercent = selectDiscountForPackFromRows(
      grams,
      normalizedRows
    );
    const discountAmount = roundMoney(
      quantityMrp * discountPercent / 100
    );
    const beforeRound = roundMoney(quantityMrp - discountAmount);
    const finalSellingPrice = calculateQuantitySellingPrice(
      mrpResult.value,
      grams,
      discountPercent
    );

    return {
      grams,
      packLabel:
        grams >= 1000 && grams % 1000 === 0
          ? `${grams / 1000}kg`
          : `${grams}gm`,
      quantityMrp,
      discountPercent,
      discountAmount,
      beforeRound,
      finalSellingPrice,
    };
  });

  return {
    identity: {
      rawTallyName: rawName,
      websiteName,
      parentGroup: parent,
      websiteCategory: category,
      rootGroup,
      groupChain,
      stock: parseStockQuantity(item?.CLOSINGBALANCE),
      unit: parseTallyTextValue(item?.BASEUNITS, "Pcs"),
    },
    exactTallyValues: {
      directName: item?.NAME ?? null,
      directParent: item?.PARENT ?? null,
      directClosingBalance: item?.CLOSINGBALANCE ?? null,
      directBaseUnits: item?.BASEUNITS ?? null,
      pricingTexts,
    },
    mrp: {
      selectedValue: mrpResult.value,
      selectedSource: mrpResult.source,
      valid: mrpResult.valid,
      selectedCandidate: selectedMrpCandidate
        ? {
            value: selectedMrpCandidate.value,
            effectiveAt:
              selectedMrpCandidate.effectiveAt !== null
                ? new Date(selectedMrpCandidate.effectiveAt).toISOString()
                : null,
            source: selectedMrpCandidate.source,
            order: selectedMrpCandidate.order,
          }
        : null,
      candidates: mrpCandidates.map(candidate => ({
        value: candidate.value,
        effectiveAt:
          candidate.effectiveAt !== null
            ? new Date(candidate.effectiveAt).toISOString()
            : null,
        source: candidate.source,
        order: candidate.order,
      })),
      rawMrpBranches: mrpBranches.map(branch => ({
        path: branch.path.join("."),
        value: branch.value,
      })),
    },
    discounts: {
      sourceGroup: itemPriceListDiscount.sourceLabel,
      selectedPriceLevel: itemPriceListDiscount.selectedPriceLevel,
      configuredPriceLevel: itemPriceListDiscount.configuredPriceLevel,
      availablePriceLevels: itemPriceListDiscount.availablePriceLevels,
      rawRows: rawDiscountRows,
      normalizedRows,
    },
    calculations,
    rawItemJson: stringifyTallyDebugValue(item),
    rawMrpBranchesJson: stringifyTallyDebugValue(
      mrpBranches.map(branch => ({
        path: branch.path.join("."),
        value: branch.value,
      }))
    ),
    rawDiscountGroupJson: stringifyTallyDebugValue(
      itemPriceListDiscount.rawBranches
    ),
  };
}

function resolveStockGroupDiscountRows(
  itemParent: string,
  category: string,
  snapshot: TallyStockGroupSnapshot
): { rows: PackDiscountRow[]; groupName: string } {
  let current = parseTallyTextValue(itemParent, "");
  const visited = new Set<string>();

  while (current) {
    const lookupKey = current.toLocaleLowerCase("en-IN");
    if (visited.has(lookupKey)) break;
    visited.add(lookupKey);

    const rows = snapshot.discountMap[current] || [];
    if (rows.length) return { rows, groupName: current };

    current = parseTallyTextValue(snapshot.parentByName[current], "");
  }

  const categoryRows = snapshot.discountMap[category] || [];
  if (categoryRows.length) {
    return { rows: categoryRows, groupName: category };
  }

  return { rows: [], groupName: parseTallyTextValue(itemParent, category) };
}


async function fetchWebsiteProductsFromTally(): Promise<WebsiteTallyProduct[]> {
  // Read group hierarchy first, then request each selected subgroup sequentially.
  // This avoids exporting every stock item and every FullPriceList row in one
  // oversized Tally response.
  const stockGroupSnapshot = await fetchTallyStockGroupSnapshot();
  const stockItems = await fetchTallyStockItemsForConfiguredGroups();

  const websiteRootGroup = getActiveWebsiteRootGroup();
  const configuredSubgroups = getActiveWebsiteSubgroups();
  const selectedSubgroupKeys = new Set(
    configuredSubgroups.map(name => name.toLocaleLowerCase("en-IN"))
  );

  const products: WebsiteTallyProduct[] = [];

  for (const item of stockItems) {
    const allNames = getAllTallyNames(item);
    const pricingTexts = getPriorityPricingTexts(item, allNames);

    const rawName = parseTallyTextValue(item?.NAME, "");
    const parent = parseTallyTextValue(item?.PARENT, "");
    if (isDisabledStockItem(rawName, parent)) continue;

    const category = resolveWebsiteTopLevelSubgroup(
      parent,
      websiteRootGroup,
      stockGroupSnapshot.parentByName
    );

    if (!category) continue;
    if (
      selectedSubgroupKeys.size > 0 &&
      !selectedSubgroupKeys.has(category.toLocaleLowerCase("en-IN"))
    ) {
      continue;
    }

    const matchedWebsiteCodes = [websiteGroupKey(category)];

    const stock = parseStockQuantity(item?.CLOSINGBALANCE);
    if (HIDE_ZERO_STOCK_ITEMS && stock <= 0) continue;

    const itemName = chooseWebsiteName(item, allNames);
    if (!itemName || /^[_\d\s]+$/.test(itemName)) continue;

    const fallbackValues = extractFallbackPriceValuesFromTexts(pricingTexts);
    const pricing = pickPricingFromDescription(item, pricingTexts);
    const fallbackC = pricing?.cValue ?? fallbackValues.cValue;
    const fallbackUPI = pricing?.upiValue ?? fallbackValues.upiValue;
    const mrpRateResult = extractMrpRateFromStockItem(item);
    const mrp = mrpRateResult.value;
    const descriptionDiscount = extractDescriptionDiscountPercentFromTexts(pricingTexts);
    const goniDiscount = extractGoniDiscountPercentFromTexts(pricingTexts);

    if (!mrpRateResult.valid && !fallbackC && !fallbackUPI && SKIP_UNPRICED_TALLY_ITEMS) continue;

    const itemPriceListDiscount = extractItemPriceListDiscountRows(item);
    const categoryPackOptions = getPackOptionsForWebsiteCodes(matchedWebsiteCodes, category);
    const packPricing = buildPackPricingFromTallyItem(
      item,
      category,
      mrp,
      fallbackC,
      fallbackUPI,
      itemPriceListDiscount.activeRows,
      descriptionDiscount.discountPercent,
      categoryPackOptions
    );
    const defaultGoniSizeKg = 30;
    const goniPricing = calculateGoniPricing(
      mrp,
      defaultGoniSizeKg,
      goniDiscount.discountPercent
    );
    const goniEnabled =
      hasSmallPackOption(categoryPackOptions) &&
      goniDiscount.discountPercent !== null &&
      goniPricing.goniPrice > 0;
    const oneKgPackPrice = Number(packPricing.packPrices["1000"] || 0);
    const oneKgPackDiscount = Number(packPricing.packDiscounts["1000"] ?? 0);
    const discount = oneKgPackDiscount;
    const totalPrice = oneKgPackPrice || calculateSellingPriceForWeight(1000, mrp, Number.isFinite(oneKgPackDiscount) ? oneKgPackDiscount : null, fallbackC, fallbackUPI);
    const pricingValidation = [
      mrpRateResult.valid
        ? `MRP OK: ${mrp} from ${mrpRateResult.source}`
        : "MRP missing/invalid. Expected Stock Item Alteration (Secondary) -> Set/Alter MRP Details -> From date as MRP.",
      fallbackC ? `C fallback: ${fallbackC}` : "C fallback: not found",
      fallbackUPI ? `UPI fallback: ${fallbackUPI}` : "UPI fallback: not found",
      `Quantity formula: 1kg=MRP, 500gm=MRP/2, 250gm=MRP/4, 100gm=MRP/10. The matching Disc% comes from this stock item's FullPriceList -> PriceLevelList row. Configured Price Level: "${itemPriceListDiscount.configuredPriceLevel}". Selected Price Level: "${itemPriceListDiscount.selectedPriceLevel}". The Alt+R revision header percentage is ignored.`,
      goniDiscount.discountPercent !== null
        ? `${goniDiscount.source}; default Goni ${defaultGoniSizeKg}kg = ${goniPricing.goniPrice}`
        : goniDiscount.source,
      packPricing.rows.length
        ? `Item Price List Disc% rows found: ${packPricing.rows.map(formatPackDiscountRow).join(", ")}`
        : `No item-specific Disc% row found in Stock Item FullPriceList for Price Level "${itemPriceListDiscount.selectedPriceLevel}". Pack discount defaults to 0%.`,
    ];

    products.push({
      itemName,
      rate: mrp,
      discount,
      totalPrice,
      stock,
      unit: parseTallyTextValue(item?.BASEUNITS, "Pcs"),
      category,
      tallyName: rawName,
      websiteCodes: matchedWebsiteCodes,
      pricingText: pricing?.pricingText || "",
      discountSource: packPricing.rows.length ? "ITEM_PRICE_LIST" : "NONE",
      packMrp: packPricing.packMrp,
      packDiscounts: packPricing.packDiscounts,
      packPrices: packPricing.packPrices,
      packOptionsGrams: categoryPackOptions,
      baseMrp: mrp,
      sellingPrice: totalPrice,
      packSellingPrices: packPricing.packPrices,
      fallbackC,
      fallbackUPI,
      baseRateSource: mrpRateResult.source,
      baseRateValid: mrpRateResult.valid,
      pricingValidation,
      descriptionDiscountPercent: descriptionDiscount.discountPercent,
      goniEnabled,
      goniSizeKg: defaultGoniSizeKg,
      goniDiscountPercent: goniDiscount.discountPercent,
      goniMrp: goniPricing.goniMrp,
      goniPrice: goniPricing.goniPrice,
    });
  }

  products.sort((a, b) => a.itemName.localeCompare(b.itemName));
  return products;
}


function getTallyProductId(product: WebsiteTallyProduct): string {
  return "tally-" + crypto.createHash("sha1").update(product.tallyName || product.itemName).digest("hex").slice(0, 12);
}

function getLegacyTallyProductId(product: WebsiteTallyProduct): string {
  return "tally-" + crypto.createHash("sha1").update(product.itemName).digest("hex").slice(0, 12);
}

function getTallyProductCode(product: WebsiteTallyProduct): string {
  return "TALLY-" + crypto.createHash("sha1").update(product.tallyName || product.itemName).digest("hex").slice(0, 10).toUpperCase();
}

function getClientName(value: any): string {
  return String(value || "").trim();
}

function displayNameFrom(clientName: string, tallyGivenName: string): string {
  return clientName.trim() || tallyGivenName.trim();
}

function syncTallyProductsIntoLocalDB(tallyProducts: WebsiteTallyProduct[]): Product[] {
  const db = getDB();
  const now = new Date().toISOString();
  const outputProducts: Product[] = [];

  for (const tallyProduct of tallyProducts) {
    const id = getTallyProductId(tallyProduct);
    const legacyId = getLegacyTallyProductId(tallyProduct);

    const existing = findExistingTallyProduct(db.products, id, legacyId, tallyProduct.itemName);

    const clientName = getClientName(parseTallyTextValue(existing?.clientName, ""));
    const imageUrl = parseTallyTextValue(existing?.imageUrl, "");
    const hdImageUrl = parseTallyTextValue(existing?.hdImageUrl, "");
    const imagePublicId = parseTallyTextValue((existing as any)?.imagePublicId || (existing as any)?.image?.publicId, "");
    const imageAlt = parseTallyTextValue((existing as any)?.imageAlt || (existing as any)?.image?.alt, tallyProduct.itemName);
    const stockSource: "tally" | "admin" | "local" =
      existing?.stockSource === "admin" ? "admin" : "tally";

    const mergedCategory = parseTallyTextValue(tallyProduct.category || existing?.category, "Tally Stock");
    const packOptionsGrams = isWeightedPackCategory(mergedCategory)
      ? normalizePackOptions((tallyProduct as any).packOptionsGrams || (existing as any)?.packOptionsGrams, mergedCategory)
      : [];

    // Default stock comes from Tally. If Supreme/Admin edited stock, keep that admin override.
    const stock = stockSource === "admin"
      ? Math.max(0, parseStockQuantity(existing?.stock))
      : Math.max(0, parseStockQuantity(tallyProduct.stock));

    const goniSizeKg = normalizeGoniSizeKg(
      (existing as any)?.goniSizeKg || (tallyProduct as any).goniSizeKg || 30
    );
    const goniDiscountPercent =
      (tallyProduct as any).goniDiscountPercent ??
      (existing as any)?.goniDiscountPercent ??
      null;
    const goniPricing = calculateGoniPricing(
      Number((tallyProduct as any).baseMrp || tallyProduct.rate || 0),
      goniSizeKg,
      goniDiscountPercent
    );
    const goniEligible =
      hasSmallPackOption(packOptionsGrams) &&
      goniDiscountPercent !== null &&
      goniPricing.goniPrice > 0;
    const goniEnabled =
      goniEligible && (existing as any)?.goniEnabled !== false;

    const merged: Product = {
      id: existing?.id || id,
      tallyItemCode: existing?.tallyItemCode || getTallyProductCode(tallyProduct),
      name: displayNameFrom(clientName, tallyProduct.itemName),
      clientName,
      tallyGivenName: tallyProduct.itemName,
      imageUrl,
      hdImageUrl,
      imagePublicId,
      imageAlt,
      image: imagePublicId ? { publicId: imagePublicId, alt: imageAlt } : imageUrl,
      websiteCodes: tallyProduct.websiteCodes,
      category: mergedCategory,
      packOptionsGrams,
      packMrp: (tallyProduct as any).packMrp || (existing as any)?.packMrp || {},
      packDiscounts: (tallyProduct as any).packDiscounts || (existing as any)?.packDiscounts || {},
      packPrices: (tallyProduct as any).packPrices || (existing as any)?.packPrices || {},
      baseMrp: Number((tallyProduct as any).baseMrp || (existing as any)?.baseMrp || tallyProduct.rate || 0),
      sellingPrice: Number((tallyProduct as any).sellingPrice || ((tallyProduct as any).packPrices || {})["1000"] || tallyProduct.totalPrice || 0),
      packSellingPrices: (tallyProduct as any).packSellingPrices || (tallyProduct as any).packPrices || (existing as any)?.packSellingPrices || {},
      fallbackC: (tallyProduct as any).fallbackC ?? (existing as any)?.fallbackC ?? null,
      fallbackUPI: (tallyProduct as any).fallbackUPI ?? (existing as any)?.fallbackUPI ?? null,
      baseRateSource: (tallyProduct as any).baseRateSource || (existing as any)?.baseRateSource || "",
      baseRateValid: Boolean((tallyProduct as any).baseRateValid),
      pricingValidation: (tallyProduct as any).pricingValidation || (existing as any)?.pricingValidation || [],
      descriptionDiscountPercent: (tallyProduct as any).descriptionDiscountPercent ?? (existing as any)?.descriptionDiscountPercent ?? null,
      goniEnabled,
      goniSizeKg,
      goniDiscountPercent,
      goniMrp: goniPricing.goniMrp,
      goniPrice: goniPricing.goniPrice,
      price: Number((tallyProduct as any).sellingPrice || ((tallyProduct as any).packPrices || {})["1000"] || tallyProduct.totalPrice || 0),
      stock,
      stockSource,
      unit: parseTallyTextValue(tallyProduct.unit || existing?.unit, "Pcs"),
      description: `Live from Tally. Group: ${tallyProduct.category}. Tally name: ${tallyProduct.itemName}. MRP: ${tallyProduct.rate}. Discount: ${tallyProduct.discount}% (${tallyProduct.discountSource}). Pack discounts from Stock Group Disc%: ${Object.entries((tallyProduct as any).packDiscounts || {}).map(([grams, disc]) => `${grams}gm=${disc}%`).join(", ") || "not available"}. Goni: ${goniEnabled ? `${goniSizeKg}kg at G-${goniDiscountPercent}% = ${goniPricing.goniPrice}` : "not available"}.`,
      syncStatus: "synced",
      lastSyncedFromTally: now,
    };

    if (existing) {
      Object.assign(existing, merged);
    } else {
      db.products.push(merged);
    }

    outputProducts.push(merged);
  }

  const activeCodes = getActiveWebsiteTallyItemCodes();
  saveDB(db);
  return outputProducts
    .filter(product => {
      const productCodes = normalizeStorefrontCategoryKeys((product as any).websiteCodes || []);
      return !productCodes.length || productCodes.some(code => activeCodes.includes(code));
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}


function defaultPackOptionsForCategory(category = ""): number[] {
  const text = String(category || "").toLowerCase();

  if (text.includes("dal") || text.includes("દાળ") || text.includes("दाल")) {
    return [250, 500, 1000, 2000, 5000, 10000];
  }

  if (text.includes("dry") || text.includes("fruit") || text.includes("મેવ") || text.includes("मेवा")) {
    return [100, 250, 500, 1000, 5000];
  }

  if (text.includes("rice") || text.includes("ચોખા") || text.includes("चावल")) {
    return [250, 500, 1000, 5000, 10000];
  }

  if (text.includes("khatol") || text.includes("ખટોળ") || text.includes("खटोल")) {
    return [100, 250, 500, 1000, 5000, 10000];
  }

  return [];
}

function isWeightedPackCategory(category = ""): boolean {
  const text = String(category || "").toLowerCase();
  return (
    text.includes("dal") ||
    text.includes("rice") ||
    text.includes("khatol") ||
    text.includes("dry") ||
    text.includes("fruit") ||
    text.includes("દાળ") ||
    text.includes("ચોખા") ||
    text.includes("ખટોળ") ||
    text.includes("दाल") ||
    text.includes("चावल") ||
    text.includes("खटोल")
  );
}

function normalizePackOptions(value: any, category = ""): number[] {
  let parsed: number[] = [];

  if (Array.isArray(value)) {
    parsed = value
      .map(item => Number(String(item).replace(/[^\d.]/g, "")))
      .filter(num => Number.isFinite(num) && num > 0);
  } else if (typeof value === "string") {
    parsed = value
      .split(/[,\s|]+/)
      .map(item => Number(String(item).replace(/[^\d.]/g, "")))
      .filter(num => Number.isFinite(num) && num > 0);
  }

  const cleaned = [...new Set(parsed.map(num => Math.round(num)))]
    .filter(num => num >= 10 && num <= 50000)
    .sort((a, b) => a - b);

  return cleaned.length ? cleaned : defaultPackOptionsForCategory(category);
}

function sanitizeProductForClient(product: Product): Product {
  const tallyGivenName = parseTallyTextValue((product as any).tallyGivenName, parseTallyTextValue((product as any).name, "Unnamed product"));
  const clientName = parseTallyTextValue((product as any).clientName, "");
  const displayName = displayNameFrom(clientName, tallyGivenName);

  return {
    ...product,
    id: parseTallyTextValue((product as any).id, "prod-" + crypto.randomUUID()),
    tallyItemCode: parseTallyTextValue((product as any).tallyItemCode, ""),
    name: displayName,
    clientName,
    tallyGivenName,
    imageUrl: parseTallyTextValue((product as any).imageUrl || (typeof (product as any).image === "string" ? (product as any).image : ""), ""),
    hdImageUrl: parseTallyTextValue((product as any).hdImageUrl, ""),
    imagePublicId: parseTallyTextValue((product as any).imagePublicId || (product as any).image?.publicId, ""),
    imageAlt: parseTallyTextValue((product as any).imageAlt || (product as any).image?.alt, displayName),
    image: parseTallyTextValue((product as any).imagePublicId || (product as any).image?.publicId, "")
      ? {
          publicId: parseTallyTextValue((product as any).imagePublicId || (product as any).image?.publicId, ""),
          alt: parseTallyTextValue((product as any).imageAlt || (product as any).image?.alt, displayName),
        }
      : parseTallyTextValue((product as any).imageUrl || (typeof (product as any).image === "string" ? (product as any).image : ""), ""),
    category: parseTallyTextValue((product as any).category, "Other"),
    packOptionsGrams: isWeightedPackCategory(parseTallyTextValue((product as any).category, "Other"))
      ? normalizePackOptions((product as any).packOptionsGrams, parseTallyTextValue((product as any).category, "Other"))
      : [],
    packMrp: (product as any).packMrp || {},
    packDiscounts: (product as any).packDiscounts || {},
    packPrices: (product as any).packPrices || {},
    baseMrp: Number((product as any).baseMrp || 0),
    sellingPrice: Number((product as any).sellingPrice || (product as any).price || 0),
    packSellingPrices: (product as any).packSellingPrices || (product as any).packPrices || {},
    fallbackC: (product as any).fallbackC ?? null,
    fallbackUPI: (product as any).fallbackUPI ?? null,
    baseRateSource: (product as any).baseRateSource || "",
    baseRateValid: Boolean((product as any).baseRateValid),
    pricingValidation: (product as any).pricingValidation || [],
    descriptionDiscountPercent: (product as any).descriptionDiscountPercent ?? null,
    goniEnabled: (product as any).goniEnabled === true,
    goniSizeKg: normalizeGoniSizeKg((product as any).goniSizeKg || 30),
    goniDiscountPercent: (product as any).goniDiscountPercent ?? null,
    goniMrp: Number((product as any).goniMrp || 0),
    goniPrice: Number((product as any).goniPrice || 0),
    costPrice: Number((product as any).costPrice || (product as any).purchasePrice || 0),
    purchasePrice: Number((product as any).purchasePrice || (product as any).costPrice || 0),
    minOfferPrice: Number((product as any).minOfferPrice || 0),
    minSmartSavingProfit: Number((product as any).minSmartSavingProfit || 10),
    maxSmartSavingDiscountPercent: Number((product as any).maxSmartSavingDiscountPercent || 8),
    smartSavingEnabled: (product as any).smartSavingEnabled !== false,
    smartSavingFinalPrice: Number((product as any).smartSavingFinalPrice || 0),
    smartSavingCartDiscount: Number((product as any).smartSavingCartDiscount || 0),
    smartSavingDiscountPerLine: Number((product as any).smartSavingDiscountPerLine || 0),
    smartSavingMaxDiscountLines: Math.max(1, Number((product as any).smartSavingMaxDiscountLines || 3)),
    smartSavingPlacement: ["cart", "checkout", "both"].includes(String((product as any).smartSavingPlacement || "both"))
      ? String((product as any).smartSavingPlacement || "both") as any
      : "both",
    smartSavingMinCartLines: Math.max(1, Number((product as any).smartSavingMinCartLines || 1)),
    smartSavingMinCartTotal: Math.max(0, Number((product as any).smartSavingMinCartTotal || 0)),
    smartSavingPriority: Number((product as any).smartSavingPriority || 0),
    smartSavingTriggerMatch: String((product as any).smartSavingTriggerMatch || "any") === "all" ? "all" : "any",
    smartSavingStartAt: parseTallyTextValue((product as any).smartSavingStartAt, ""),
    smartSavingEndAt: parseTallyTextValue((product as any).smartSavingEndAt, ""),
    relatedKeywords: parseTallyTextValue((product as any).relatedKeywords, ""),
    relatedProductIds: normalizeSmartSavingRelatedProductIds((product as any).relatedProductIds),
    expiryDate: parseTallyTextValue((product as any).expiryDate, ""),
    price: Number((product as any).price || (product as any).sellingPrice || 0),
    stock: parseStockQuantity((product as any).stock),
    unit: parseTallyTextValue((product as any).unit, "Pcs"),
    description: parseTallyTextValue((product as any).description, ""),
    syncStatus: (product as any).syncStatus || "synced",
  };
}

function isTallySyncedProduct(product: Product): boolean {
  const productKeys = normalizeStorefrontCategoryKeys((product as any).websiteCodes || []);
  return (
    productKeys.length > 0 ||
    String((product as any).tallyItemCode || "").toUpperCase().startsWith("TALLY-") ||
    String((product as any).description || "").includes("Tally name:")
  );
}

function productMatchesAnyTallyCode(product: Product, codes: string[]): boolean {
  const productKeys = normalizeStorefrontCategoryKeys((product as any).websiteCodes || []);
  return productKeys.some(code => codes.includes(code));
}

function storefrontCatalog(
  db: DatabaseSchema,
  activeCodes = db.tallyProductCodes || [],
  categoryMap = db.tallyCodeCategories || {}
): Product[] {
  const active = new Set(normalizeStorefrontCategoryKeys(activeCodes));
  const activeCategories = new Set(
    [...active].map(code => parseTallyTextValue(categoryMap[code], "").toLocaleLowerCase("en-IN"))
      .filter(Boolean)
  );

  return db.products.filter(product => {
    if (isLegacyTestProduct(product)) return false;
    if (!isTallySyncedProduct(product)) return true;

    const productKeys = normalizeStorefrontCategoryKeys((product as any).websiteCodes || []);
    if (productKeys.length > 0) {
      return productKeys.some(key => active.has(key));
    }

    const category = parseTallyTextValue((product as any).category, "")
      .toLocaleLowerCase("en-IN");

    return activeCategories.has(category);
  });
}


const ALLOWED_TALLY_AUTO_SYNC_MINUTES = [5, 10, 30, 60] as const;
type TallyAutoSyncMinutes = typeof ALLOWED_TALLY_AUTO_SYNC_MINUTES[number];

function normalizeTallyAutoSyncMinutes(value: any): TallyAutoSyncMinutes {
  const numeric = Number(value);
  return ALLOWED_TALLY_AUTO_SYNC_MINUTES.includes(numeric as TallyAutoSyncMinutes)
    ? numeric as TallyAutoSyncMinutes
    : 60;
}

function getConfiguredTallyAutoSyncMinutes(): TallyAutoSyncMinutes {
  try {
    const db = getDB();
    return normalizeTallyAutoSyncMinutes((db as any).tallyAutoSyncMinutes);
  } catch {
    return 60;
  }
}

let autoTallySyncRunning = false;
let autoTallySyncTimer: ReturnType<typeof setInterval> | null = null;
let nextAutoTallySyncAt = "";

async function runAutomaticTallySync(reason = "Automatic Tally Sync") {
  if (autoTallySyncRunning) return;
  autoTallySyncRunning = true;

  const timestamp = new Date().toISOString();
  try {
    const db = getDB();

    if (db.tallyConnectivity.status !== "online") {
      db.tallySyncLogs.unshift({
        id: "log-" + crypto.randomUUID(),
        timestamp,
        syncType: reason,
        status: "failed",
        recordsCount: 0,
        message: "Auto sync skipped because Tally connection is marked offline.",
      });
      db.changeLogs.unshift({
        id: "ch-" + crypto.randomUUID(),
        timestamp,
        action: "TALLY_AUTO_SYNC_SKIPPED",
        details: "Automatic Tally sync skipped because connection is offline.",
        user: "System Auto Sync",
      });
      db.lastAutoTallySyncAt = timestamp;
      saveDB(db);
      return;
    }

    const rootGroup = getActiveWebsiteRootGroup();
    const subgroups = getActiveWebsiteSubgroups();
    const tallyProducts = await fetchWebsiteProductsFromTally();
    const products = syncTallyProductsIntoLocalDB(tallyProducts);

    const latestDB = getDB();
    latestDB.tallySyncLogs.unshift({
      id: "log-" + crypto.randomUUID(),
      timestamp,
      syncType: reason,
      status: "success",
      recordsCount: products.length,
      message: `Auto synced ${products.length} products from Tally group "${rootGroup}" using subgroups: ${subgroups.join(", ")}`,
    });
    latestDB.changeLogs.unshift({
      id: "ch-" + crypto.randomUUID(),
      timestamp,
      action: "TALLY_AUTO_SYNC_SUCCESS",
      details: `Automatic Tally sync completed from "${rootGroup}". Subgroups: ${subgroups.join(", ")}. Updated products: ${products.length}.`,
      user: "System Auto Sync",
    });
    latestDB.lastAutoTallySyncAt = timestamp;
    saveDB(latestDB);
  } catch (error: any) {
    const latestDB = getDB();
    latestDB.tallySyncLogs.unshift({
      id: "log-" + crypto.randomUUID(),
      timestamp,
      syncType: reason,
      status: "failed",
      recordsCount: 0,
      message: error?.message || "Automatic Tally sync failed.",
    });
    latestDB.changeLogs.unshift({
      id: "ch-" + crypto.randomUUID(),
      timestamp,
      action: "TALLY_AUTO_SYNC_FAILED",
      details: error?.message || "Automatic Tally sync failed.",
      user: "System Auto Sync",
    });
    latestDB.lastAutoTallySyncAt = timestamp;
    saveDB(latestDB);
  } finally {
    autoTallySyncRunning = false;
  }
}

function startTallyAutoSyncScheduler() {
  if (autoTallySyncTimer) {
    clearInterval(autoTallySyncTimer);
    autoTallySyncTimer = null;
  }

  const minutes = getConfiguredTallyAutoSyncMinutes();
  const intervalMs = minutes * 60 * 1000;
  nextAutoTallySyncAt = new Date(Date.now() + intervalMs).toISOString();

  autoTallySyncTimer = setInterval(() => {
    nextAutoTallySyncAt = new Date(Date.now() + intervalMs).toISOString();

    runAutomaticTallySync(`${minutes}-Minute Auto Sync`).catch(error => {
      console.error("Tally auto sync failed:", error?.message || error);
    });
  }, intervalMs);

  console.log(
    `[TALLY AUTO SYNC] Enabled. Runs every ${minutes} minutes using the Supreme Website Items group selection.`
  );
}


// ==========================================
// 3. EXPRESS CORE ROUTING & AUTHS
// ==========================================
async function startServer() {
  const app = express();
  const PORT = Number(process.env.AMIT_PORT ?? 3000);
  const bindHost = process.env.AMIT_BIND_HOST || "0.0.0.0";

  // Use simple query parsing so query strings cannot create nested selector objects.
  app.set("query parser", "simple");

  // LPDoS guard: reject oversized URLs and oversized request bodies before parsing.
  app.use((req: any, res: any, next: any) => {
    if (String(req.originalUrl || req.url || "").length > MAX_URL_CHARS) {
      return res.status(414).json({ error: "Request URL is too large." });
    }

    const maxBytes = lpdosLimitForPath(req.path || req.url || "");
    const contentLength = Number(req.headers["content-length"] || 0);
    if (contentLength && contentLength > maxBytes) {
      return res.status(413).json({ error: `Payload too large. Limit is ${lpdosLimitLabel(maxBytes)}.` });
    }

    req.setTimeout?.(10000);
    res.setTimeout?.(15000);
    next();
  });

  // Parse JSON with route-specific limits instead of the Express default.
  app.use((req: any, res: any, next: any) => {
    const method = String(req.method || "").toUpperCase();
    const type = String(req.headers["content-type"] || "").toLowerCase();
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(method)) return next();

    if (type.includes("application/json")) {
      return express.json({ limit: lpdosLimitLabel(lpdosLimitForPath(req.path || req.url || "")) })(req, res, next);
    }

    if (type.includes("application/x-www-form-urlencoded")) {
      return express.urlencoded({ extended: false, limit: "64kb" })(req, res, next);
    }

    return next();
  });

  app.use((err: any, req: any, res: any, next: any) => {
    if (err?.type === "entity.too.large") {
      return res.status(413).json({ error: "Payload too large. Request blocked to prevent large-payload DoS." });
    }

    if (err instanceof SyntaxError && "body" in err) {
      return res.status(400).json({ error: "Invalid JSON body." });
    }

    next(err);
  });

  // SQL/NoSQL injection shape guard. Blocks Mongo operators, dotted selectors,
  // and prototype-pollution keys in body/query/params.
  app.use((req: any, res: any, next: any) => {
    if (
      hasInjectionLikeJsonShape(req.body) ||
      hasInjectionLikeJsonShape(req.query) ||
      hasInjectionLikeJsonShape(req.params)
    ) {
      return res.status(400).json({ error: "Invalid request shape." });
    }

    next();
  });

  // Fast static assets for product media.
  // Put optimized WebP/AVIF/JPG images in public/product-images.
  // Put small compressed videos in public/product-videos.
  const publicDir = path.join(process.cwd(), "public");
  const mediaCacheOptions = {
    maxAge: "30d",
    immutable: true,
    etag: true,
    setHeaders: (res: any) => {
      res.setHeader("Cache-Control", "public, max-age=2592000, immutable");
    },
  };

  app.use("/product-images", express.static(path.join(publicDir, "product-images"), mediaCacheOptions));
  app.use("/product-videos", express.static(path.join(publicDir, "product-videos"), mediaCacheOptions));

  // Safe Parameter Sanitizer Guard
  app.use((req, res, next) => {
    // Protect against HTTP Parameter Pollution, Path Traversal attempts
    const filterSuspiciousParams = (val: any): any => {
      if (typeof val === "string") {
        // Prevent path traversal
        if (val.includes("../") || val.includes("..\\")) {
          return val.replace(/\.\.+/g, "");
        }
      } else if (Array.isArray(val)) {
        return val.map(filterSuspiciousParams);
      } else if (typeof val === "object" && val !== null) {
        const cleaned: any = {};
        for (const k of Object.keys(val)) {
          cleaned[k] = filterSuspiciousParams(val[k]);
        }
        return cleaned;
      }
      return val;
    };
    req.query = filterSuspiciousParams(req.query);
    req.params = filterSuspiciousParams(req.params);
    next();
  });

  // Middleware - Authenticated State Loader
  const loadUser = (req: any, res: any, next: any) => {
    const authHeader = req.headers.authorization;
    let token = "";
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
    } else {
      // Look in cookie
      const cookies = req.headers.cookie;
      if (cookies) {
        const match = cookies.match(/secure_session=([^;]+)/);
        if (match) token = match[1];
      }
    }

    if (!token) {
      req.user = null;
      return next();
    }

    const verified = verifySessionToken(token);
    if (!verified) {
      req.user = null;
      return next();
    }

    const db = getDB();
    if (!isServerSessionActive(db as any, verified.tokenId, verified.userId)) {
      req.user = null;
      return next();
    }

    const user = db.users.find(u => u.id === verified.userId);
    if (!user) {
      revokeServerSession(db as any, verified.tokenId);
      saveDB(db);
      req.user = null;
      return next();
    }

    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: (user as any).phone || (user as any).mobile || "",
      address: (user as any).address || "",
      area: (user as any).area || "",
      role: user.role,
      tokenId: verified.tokenId,
    };
    next();
  };

  app.use(loadUser);

  // Authenticated route guard
  const requireAuth = (req: any, res: any, next: any) => {
    if (!req.user) {
      return res.status(401).json({ error: "Access Denied. Cryptographic Session Invalid or Expired." });
    }
    next();
  };

  // Administrator route guard (Robust multi-role verification preventing simple path tampering)
  const requireAdmin = (req: any, res: any, next: any) => {
    if (!req.user || req.user.role !== "admin") {
      return res.status(403).json({ error: "Admin-only operation. Login with amitadmin2004@gmail.com." });
    }
    next();
  };

  const requireSupreme = (req: any, res: any, next: any) => {
    if (!req.user || req.user.role !== "supreme") {
      return res.status(403).json({ error: "Supreme-only operation. Login with supremeamit2004@gmail.com." });
    }
    next();
  };

  const requireAdminOrSupreme = (req: any, res: any, next: any) => {
    if (!req.user || !["admin", "supreme"].includes(req.user.role)) {
      return res.status(403).json({ error: "Management login required." });
    }
    next();
  };

  const requireTallyGatewaySecretIfConfigured = (req: any, res: any, next: any) => {
    const configuredSecret = process.env.TALLY_GATEWAY_SECRET;

    if (!configuredSecret) {
      if (process.env.NODE_ENV === "production") {
        return res.status(503).type("xml").send(generateTallyResponseXML(false, "AUTH_UNAVAILABLE", "Tally gateway authentication is not configured."));
      }
      return next();
    }

    const providedSecret = req.headers["x-tally-secret"] || req.headers["x-bridge-secret"];
    if (providedSecret !== configuredSecret) {
      return res.status(401).send(generateTallyResponseXML(false, "AUTH_FAIL", "Tally gateway secret is invalid or missing."));
    }

    next();
  };

  // ==========================================
  // 4. API ENDPOINTS
  // ==========================================

  // AUTHENTICATION APIs
  app.post("/api/auth/register", (req, res) => {
    try {
      const { name, email, password, phone, number, loginNumber, address, area } = req.body || {};

      if (bodyApproxBytes(req.body) > MAX_DEFAULT_JSON_BODY_BYTES) {
        return res.status(413).json({ error: "Registration payload too large." });
      }
      const safeName = safeLookupText(name, 120);
      const safeEmail = safeLookupText(email, 180).toLowerCase();
      const safePassword = safeLookupText(password, 200);
      const safePhoneInput = safeLookupText(phone || number || loginNumber, 80);
      const phoneNumber = normalizeLoginMobile(safePhoneInput) || normalizeCustomerPhone(safePhoneInput);

      if (!safeName || !phoneNumber || !safeEmail || !safePassword) {
        return res.status(400).json({ error: "Registration needs name, number, email and password." });
      }

      if (phoneNumber.length < 10) {
        return res.status(400).json({ error: "Enter a valid customer mobile number." });
      }

      if (safePassword.length < 8) {
        return res.status(400).json({ error: "Weak credentials. Password must contain at least 8 characters." });
      }

      const db = getDB();
      const existingEmail = db.users.find(u => u.email.toLowerCase() === safeEmail);
      if (existingEmail) {
        return res.status(400).json({ error: "Email is already registered." });
      }

      const existingPhone = db.users.find(user => {
        const stored = user.phone || user.mobile;
        return (normalizeLoginMobile(stored) || normalizeCustomerPhone(stored)) === phoneNumber;
      });
      if (existingPhone) {
        return res.status(400).json({ error: "This login number is already registered." });
      }

      const salt = crypto.randomBytes(16);
      const passData = hashPassword(safePassword, salt.toString("hex"));

      const newUser: User = {
        id: "usr-" + crypto.randomUUID(),
        name: safeName,
        email: safeEmail,
        phone: phoneNumber,
        address: safeLookupText(address, 300),
        area: safeLookupText(area, 120),
        passwordHash: passData.hash,
        passwordSalt: passData.salt,
        role: "customer",
        createdAt: new Date().toISOString()
      };

      db.users.push(newUser);
      appendCustomerEvent(db as any, {
        userId: newUser.id,
        customerName: newUser.name,
        email: newUser.email,
        phone: newUser.phone,
        address: (newUser as any).address || "",
        loginNumber: newUser.phone,
        eventType: "REGISTER",
        page: "auth",
        details: {
          name: newUser.name,
          number: newUser.phone,
          email: newUser.email,
          address: (newUser as any).address || "",
        },
      });
      saveDB(db);

      logChange("USER_REGISTRATION", `New customer registered: ${newUser.email} / ${newUser.phone}`, "Authentication Gateway");

      const tokenId = crypto.randomUUID();
      const token = createSessionToken(newUser.id, newUser.role, tokenId);
      registerServerSession(db as any, tokenId, newUser.id, newUser.role);
      saveDB(db);
      setSecureSessionCookie(res, token);
      res.json({
        success: true,
        user: {
          id: newUser.id,
          name: newUser.name,
          email: newUser.email,
          phone: newUser.phone,
          address: (newUser as any).address || "",
          area: (newUser as any).area || "",
          role: newUser.role,
        }
      });
    } catch (e: any) {
      res.status(500).json({ error: "Fail-safe shutdown triggered: " + e.message });
    }
  });

  app.get("/api/privacy/notice", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      version: CUSTOMER_PRIVACY_VERSION,
      summary: "Your name and mobile number support account access, orders, delivery and customer support.",
      authentication: "A private PIN protects customer login. The stored PIN is a salted hash.",
      rights: "Contact the store through Help for questions about your account data and privacy requests.",
    });
  });

  app.post("/api/auth/customer/pin", (req, res) => {
    const { name, phone, pin, legacyPassword, privacyAccepted, noticeVersion } = req.body || {};
    const mobile = normalizeLoginMobile(phone);
    const customerName = typeof name === "string" ? safePayloadText(name, 120).trim() : "";
    if (!mobile || !customerName || typeof pin !== "string" || !/^\d{4}$/.test(pin)) {
      return res.status(400).json({ error: "Enter your name, a valid Indian mobile number and a 4-digit PIN." });
    }
    if (privacyAccepted !== true || noticeVersion !== CUSTOMER_PRIVACY_VERSION) {
      return res.status(400).json({ error: "Please review and accept the current Privacy Policy." });
    }
    const accountKey = `pin:${mobile}`;
    if (!allowAuthAttempt(`pin-ip:${req.ip}`, 40) || !allowAuthAttempt(accountKey, 5)) {
      return res.status(429).json({ error: "Too many sign-in attempts. Try again in 15 minutes." });
    }

    const db = getDB();
    const matches = db.users.filter(user => user.role === "customer" && normalizeLoginMobile(user.phone || user.mobile) === mobile);
    if (matches.length > 1) {
      return res.status(409).json({ error: "This number needs account assistance. Please contact the store." });
    }
    let user = matches[0];
    const created = !user;
    if (user?.customerPinHash && user.customerPinSalt) {
      if (!matchesCredentialHash(user.customerPinHash, hashCustomerPin(pin, user.customerPinSalt).hash)) {
        return res.status(401).json({ error: "The mobile number or PIN is incorrect." });
      }
    } else {
      if (user) {
        if (typeof legacyPassword !== "string" || !legacyPassword) {
          return res.status(409).json({ error: "Use your existing account password once to set your PIN.", code: "CUSTOMER_PASSWORD_REQUIRED" });
        }
        if (!user.passwordSalt || !matchesCredentialHash(user.passwordHash, hashPassword(safeLookupText(legacyPassword, 200), user.passwordSalt).hash)) {
          return res.status(401).json({ error: "The mobile number or existing password is incorrect." });
        }
      } else {
        if (legacyPassword) return res.status(401).json({ error: "The mobile number or existing password is incorrect." });
        // New accounts can use PIN login only. Leave their email empty until supplied by the customer.
        const password = hashPassword(crypto.randomBytes(32).toString("hex"));
        user = {
          id: "usr-" + crypto.randomUUID(), name: customerName, email: "", phone: mobile,
          passwordHash: password.hash, passwordSalt: password.salt, role: "customer", createdAt: new Date().toISOString(),
        };
        db.users.push(user);
      }
      const credential = hashCustomerPin(pin);
      user.customerPinHash = credential.hash;
      user.customerPinSalt = credential.salt;
    }

    const state = db as DatabaseSchema & { privacyConsentRecords?: Array<{ userId: string; purpose: string; granted: boolean; noticeVersion: string; timestamp: string }> };
    state.privacyConsentRecords ||= [];
    if (!state.privacyConsentRecords.some(record => record.userId === user.id &&
        record.purpose === "shopping_service" && record.granted && record.noticeVersion === noticeVersion)) {
      state.privacyConsentRecords.push({ userId: user.id, purpose: "shopping_service", granted: true, noticeVersion, timestamp: new Date().toISOString() });
    }
    const tokenId = crypto.randomUUID();
    registerServerSession(db, tokenId, user.id, user.role);
    saveDB(db);
    authAttempts.delete(accountKey);
    setSecureSessionCookie(res, createSessionToken(user.id, user.role, tokenId));
    res.json({ success: true, status: created ? "created" : "authenticated", user: customerSessionUser(user) });
  });

  app.post(["/api/auth/whatsapp/start", "/api/auth/whatsapp/verify"], (_req, res) => {
    res.status(410).json({ error: "Sign in with your mobile number and customer PIN." });
  });

  app.put("/api/supreme/customers/:customerId/pin", requireAuth, requireSupreme, (req, res) => {
    const pin = req.body?.pin;
    if (typeof pin !== "string" || !/^\d{4}$/.test(pin)) {
      return res.status(400).json({ error: "Enter exactly four digits for the customer PIN." });
    }
    const db = getDB();
    const user = db.users.find(user => user.id === req.params.customerId && user.role === "customer");
    if (!user) return res.status(404).json({ error: "Customer account not found." });
    const credential = hashCustomerPin(pin);
    user.customerPinHash = credential.hash;
    user.customerPinSalt = credential.salt;
    const sessions = db as DatabaseSchema & { activeSessions?: Array<{ userId: string }> };
    sessions.activeSessions = (sessions.activeSessions || []).filter(session => session.userId !== user.id);
    saveDB(db);
    authAttempts.delete(`pin:${normalizeLoginMobile(user.phone || user.mobile)}`);
    res.json({ success: true, customerId: user.id, pinConfigured: true });
  });

  app.post("/api/auth/login", (req, res) => {
    try {
      const { loginNumber, number, phone, email, password, managementOnly } = req.body || {};
      const identifier = safeIdentifierText(loginNumber || number || phone || email || "", 200);
      const safePassword = safeLookupText(password, 200);
      const normalizedIdentifier = normalizeCustomerPhone(identifier);

      if (!identifier || !safePassword) {
        return res.status(400).json({ error: "Login number and password are required." });
      }

      const db = getDB();
      const identifierLower = identifier.toLowerCase();
      const accountKey = `password:${identifierLower}`;
      if (!allowAuthAttempt(`password-ip:${req.ip}`, 40) || !allowAuthAttempt(accountKey, 8)) {
        return res.status(429).json({ error: "Too many sign-in attempts. Try again in 15 minutes." });
      }

      const user = db.users.find(u => {
        if (managementOnly === true && u.role === "customer") return false;
        const userEmail = String(u.email || "").toLowerCase();
        const userName = String(u.name || "").toLowerCase();
        const userId = String(u.id || "").toLowerCase();
        const rawPhone = String((u as any).phone || (u as any).mobile || (u as any).number || "").trim();
        const userPhone = normalizeCustomerPhone(rawPhone);

        const aliases = [
          userEmail,
          userName,
          userId,
          rawPhone.toLowerCase(),
          userPhone,
        ];

        if (u.role === "supreme") {
          aliases.push(
            "supreme",
            "supreme amit",
            "supremeamit",
            "supremeamit2004",
            "supremeamit2004@gmail.com"
          );
        }

        if (u.role === "admin") {
          aliases.push(
            "admin",
            "amit",
            "amit admin",
            "amitadmin",
            "amitadmin2004",
            "amitadmin2004@gmail.com"
          );
        }

        return aliases.some(alias => {
          const cleanAlias = String(alias || "").trim().toLowerCase();
          if (!cleanAlias) return false;
          return cleanAlias === identifierLower || (!!normalizedIdentifier && cleanAlias === normalizedIdentifier);
        });
      });

      if (!user?.passwordSalt || !matchesCredentialHash(user.passwordHash, hashPassword(safePassword, user.passwordSalt).hash)) {
        return res.status(401).json({ error: "The login details are incorrect." });
      }

      appendCustomerEvent(db as any, {
        userId: user.id,
        customerName: user.name,
        email: user.email,
        phone: (user as any).phone || (user as any).mobile || "",
        address: (user as any).address || "",
        loginNumber: (user as any).phone || (user as any).mobile || user.email,
        eventType: "LOGIN",
        page: "auth",
        details: {
          loginNumber: (user as any).phone || (user as any).mobile || user.email,
          email: user.email,
        },
      });
      const tokenId = crypto.randomUUID();
      const token = createSessionToken(user.id, user.role, tokenId);
      registerServerSession(db as any, tokenId, user.id, user.role);
      saveDB(db);
      authAttempts.delete(accountKey);
      setSecureSessionCookie(res, token);
      res.json({
        success: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: (user as any).phone || "",
          address: (user as any).address || "",
          area: (user as any).area || "",
          role: user.role,
        }
      });
    } catch (e: any) {
      res.status(500).json({ error: "The store could not complete this sign-in. Please try again." });
    }
  });

  app.post("/api/auth/logout", (req: any, res) => {
    try {
      const authHeader = req.headers.authorization;
      let token = "";
      if (authHeader && authHeader.startsWith("Bearer ")) {
        token = authHeader.substring(7);
      } else {
        const cookies = req.headers.cookie;
        if (cookies) {
          const match = cookies.match(/secure_session=([^;]+)/);
          if (match) token = match[1];
        }
      }

      const verified = token ? verifySessionToken(token) : null;
      if (verified?.tokenId) {
        const db = getDB();
        revokeServerSession(db as any, verified.tokenId);
        saveDB(db);
      }
    } catch {
      // Always clear cookie even if token parsing fails.
    }

    clearSecureSessionCookie(res);
    res.json({ success: true });
  });

  app.get("/api/auth/me", (req: any, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    if (!req.user) {
      return res.json({ user: null });
    }
    res.json({ user: customerSessionUser(req.user) });
  });

  app.get("/api/system/status", (req: any, res) => {
    const db = getDB();
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({
      maintenance: (db as any).websiteMaintenance === true,
      message: "Amit RJ Mart is temporarily under maintenance. Please check again shortly.",
      updatedAt: String((db as any).websiteMaintenanceUpdatedAt || ""),
      supremeAccess: req.user?.role === "supreme",
    });
  });

  // Enforce maintenance mode at API level. Supreme remains exempt so the
  // maintenance switch can always be turned off from the existing Supreme login.
  app.use("/api", (req: any, res: any, next: any) => {
    const db = getDB();
    const maintenanceActive = (db as any).websiteMaintenance === true;

    if (!maintenanceActive || req.user?.role === "supreme") {
      return next();
    }

    return res.status(503).json({
      maintenance: true,
      error: "Website is under maintenance.",
      message: "Amit RJ Mart is temporarily under maintenance. Please check again shortly.",
      updatedAt: String((db as any).websiteMaintenanceUpdatedAt || ""),
    });
  });

  app.get("/api/checkout-policy", (req: any, res) => {
    const db = getDB();
    const settings = normalizeCheckoutPolicySettings(db.checkoutPolicySettings);
    res.setHeader("Cache-Control", "no-store, max-age=0");
    return res.json({
      success: true,
      ...settings,
      version: checkoutPolicyVersion(settings),
    });
  });

  // PRODUCTS SECTION APIS
  // Public website product feed. It first tries Tally live stock items that contain ##3.
  // If Tally is closed/offline, it safely falls back to secure_db.json seed products.
  app.get("/api/products", (req: express.Request & {user?: User}, res) => {
    const db = getDB();
    const placement = new Map((db.storefrontProductOrder || []).map((id, index) => [id, index]));
    const controls = db.storeControls || defaultStoreControls();
    const staff = req.user?.role === "admin" || req.user?.role === "supreme";
    const safeProducts = storefrontCatalog(db).map((product, index) => {
      const result = {
        ...sanitizeProductForClient(product),
        storefrontSequence: placement.get(product.id) ?? placement.size + index,
        customerGoniEnabled: product.goniEnabled === true && goniAllowedByStoreControls(product, controls),
      };
      if (staff) return result;
      const {
        costPrice, purchasePrice, costPricePerKg, purchasePricePerKg, buyingRatePerKg,
        buyingRate, landedCost, standardCost,
        minOfferPrice, minSmartSavingProfit, maxSmartSavingDiscountPercent,
        ...publicProduct
      } = result as typeof result & Record<string, unknown>;
      return publicProduct;
    });

    res.setHeader("Cache-Control", "private, no-store");
    return res.json({
      source: "local",
      company: TALLY_COMPANY,
      code: (db.tallyWebsiteSubgroups || []).join(", "),
      rootGroup: db.tallyWebsiteRootGroup,
      products: attachPopularityToProducts(safeProducts, db),
    });
  });

  app.get("/api/admin/products/:id", requireAuth, requireAdminOrSupreme, (req, res) => {
    const product = storefrontCatalog(getDB()).find(item => item.id === req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found." });
    res.setHeader("Cache-Control", "private, no-store");
    return res.json({ product: sanitizeProductForClient(product) });
  });

  app.get("/api/store-controls", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(getDB().storeControls || defaultStoreControls());
  });

  const saveStoreControls = (section: "goniCategories" | "featured") => (req: express.Request, res: express.Response) => {
    const db = getDB();
    const current = db.storeControls || defaultStoreControls();
    if (req.body?.revision !== current.revision) {
      return res.status(409).json({ error: "Settings changed. Reload saved settings before trying again." });
    }
    let updated: StoreControls;
    try {
      updated = validateStoreControls({
        ...current,
        revision: current.revision + 1,
        [section]: req.body[section],
      });
    } catch (error) {
      return res.status(400).json({ error: (error as Error).message });
    }
    if (section === "featured" && updated.featured.entries.some(entry => !db.products.some(product => product.id === entry.productId))) {
      return res.status(400).json({ error: "A selected product no longer exists." });
    }
    db.storeControls = updated;
    saveDB(db);
    return res.json(updated);
  };

  app.put("/api/store-controls/categories", requireAuth, requireAdminOrSupreme, saveStoreControls("goniCategories"));
  app.put("/api/store-controls/featured", requireAuth, requireSupreme, saveStoreControls("featured"));

  app.put("/api/admin/product-placement", requireAuth, requireAdmin, (req, res) => {
    const requested = req.body?.productOrder;
    if (!Array.isArray(requested) || !requested.every(id => typeof id === "string" && id.length > 0)) {
      return res.status(400).json({ error: "Product order must be an array of product IDs." });
    }
    const db = getDB();
    db.storefrontProductOrder = mergeProductPlacement(requested, db.storefrontProductOrder || [], storefrontCatalog(db).map(product => product.id));
    saveDB(db);
    return res.json({ success: true, productOrder: db.storefrontProductOrder });
  });


function attachPopularityToProducts(products: Product[], db: DatabaseSchema): Product[] {
  const popularityMap: Record<string, { soldQuantity: number; orderCount: number; totalSales: number }> = {};

  for (const order of db.orders || []) {
    for (const item of order.items || []) {
      const productId = parseTallyTextValue((item as any).productId, "");
      if (!productId) continue;

      popularityMap[productId] = popularityMap[productId] || {
        soldQuantity: 0,
        orderCount: 0,
        totalSales: 0,
      };

      popularityMap[productId].soldQuantity += Number((item as any).quantity || 0);
      popularityMap[productId].orderCount += 1;
      popularityMap[productId].totalSales += Number((item as any).total || 0);
    }
  }

  return products.map(product => {
    const stats = popularityMap[product.id] || { soldQuantity: 0, orderCount: 0, totalSales: 0 };
    return {
      ...product,
      soldQuantity: stats.soldQuantity,
      orderCount: stats.orderCount,
      popularityScore: stats.soldQuantity * 1000 + stats.orderCount,
    };
  });
}



  // WEBSITE ITEMS GROUP CONFIGURATION
  app.get("/api/storefront-category-buttons", (req, res) => {
    try {
      const db = getDB();
      const codes = getActiveWebsiteTallyItemCodes();
      const categoryMap = getActiveTallyCodeCategoryMap();
      const imageMap = normalizeTallyCodeButtonImages((db as any).tallyCodeButtonImages);
      const packOptionMap = normalizeTallyCodePackOptions((db as any).tallyCodePackOptions);

      return res.json({
        success: true,
        rootGroup: getActiveWebsiteRootGroup(),
        subgroups: getActiveWebsiteSubgroups(),
        codes,
        codeText: getActiveWebsiteSubgroups().join(", "),
        categoryMap,
        imageMap,
        packOptionMap,
      });
    } catch (error: any) {
      return res.status(500).json({
        error: error?.message || "Failed to load Website Items category buttons.",
      });
    }
  });

  app.get("/api/tally/codes", requireAuth, requireSupreme, (req: any, res) => {
    const db = getDB();
    const subgroups = getActiveWebsiteSubgroups();
    const codes = subgroups.map(websiteGroupKey);

    res.json({
      success: true,
      rootGroup: getActiveWebsiteRootGroup(),
      subgroups,
      availableSubgroups: subgroups,
      codes,
      codeText: subgroups.join(", "),
      categoryMap: buildWebsiteGroupCategoryMap(subgroups),
      imageMap: normalizeTallyCodeButtonImages((db as any).tallyCodeButtonImages),
      packOptionMap: normalizeTallyCodePackOptions((db as any).tallyCodePackOptions),
    });
  });

  app.get("/api/tally/website-groups", requireAuth, requireSupreme, async (req: any, res) => {
    try {
      const rootGroup = normalizeTallyRootGroup(
        req.query?.rootGroup || getActiveWebsiteRootGroup()
      );
      const snapshot = await fetchTallyStockGroupSnapshot();
      const subgroups = getDirectWebsiteSubgroups(rootGroup, snapshot);

      return res.json({
        success: true,
        rootGroup,
        subgroups,
        rootFound:
          snapshot.allGroups.some(
            group => group.toLocaleLowerCase("en-IN") === rootGroup.toLocaleLowerCase("en-IN")
          ),
      });
    } catch (error: any) {
      return res.status(500).json({
        error: error?.message || "Failed to read Website Items groups from Tally.",
      });
    }
  });

  app.put("/api/tally/codes", requireAuth, requireSupreme, async (req: any, res) => {
    try {
      const rootGroup = normalizeTallyRootGroup(
        req.body?.rootGroup || req.body?.websiteRootGroup || "Website Items"
      );
      const nextSubgroups = normalizeTallyGroupNames(
        req.body?.subgroups || req.body?.websiteSubgroups || []
      );

      if (!nextSubgroups.length) {
        return res.status(400).json({
          error: "Select at least one subgroup inside Website Items.",
        });
      }

      const db = getDB();
      const previousSubgroups = normalizeTallyGroupNames(
        (db as any).tallyWebsiteSubgroups
      );
      const previousCategoryMap = buildWebsiteGroupCategoryMap(previousSubgroups);
      const previousImageMap = normalizeTallyCodeButtonImages(
        (db as any).tallyCodeButtonImages
      );
      const previousPackMap = normalizeTallyCodePackOptions(
        (db as any).tallyCodePackOptions
      );

      (db as any).tallyWebsiteRootGroup = rootGroup;
      (db as any).tallyWebsiteSubgroups = nextSubgroups;

      const nextCodes = nextSubgroups.map(websiteGroupKey);
      const nextCategoryMap = buildWebsiteGroupCategoryMap(nextSubgroups);
      const nextImageMap = { ...previousImageMap };
      const nextPackMap = { ...previousPackMap };

      for (const subgroup of nextSubgroups) {
        const nextKey = websiteGroupKey(subgroup);
        const previousKey = Object.keys(previousCategoryMap).find(
          key =>
            previousCategoryMap[key].toLocaleLowerCase("en-IN") ===
            subgroup.toLocaleLowerCase("en-IN")
        );

        if (previousKey && previousImageMap[previousKey]) {
          nextImageMap[nextKey] = previousImageMap[previousKey];
        }
        if (previousKey && previousPackMap[previousKey]) {
          nextPackMap[nextKey] = previousPackMap[previousKey];
        }
      }

      const previousVisible = new Set(storefrontCatalog(db).map(product => product.id));
      db.tallyProductCodes = nextCodes;
      db.tallyCodeCategories = nextCategoryMap;
      (db as any).tallyCodeButtonImages = nextImageMap;
      (db as any).tallyCodePackOptions = nextPackMap;

      clearActiveTallyCodesCache();

      for (const product of storefrontCatalog(db, nextCodes, nextCategoryMap)) previousVisible.delete(product.id);
      const removedProductsCount = previousVisible.size;

      const timestamp = new Date().toISOString();
      db.changeLogs.unshift({
        id: "ch-" + crypto.randomUUID(),
        timestamp,
        action: "WEBSITE_ITEMS_GROUPS_UPDATED",
        details:
          `Supreme selected Tally root group "${rootGroup}". ` +
          `Website subgroups: ${nextSubgroups.join(", ")}. ` +
          `Products removed from homepage: ${removedProductsCount}.`,
        user: req.user.email,
      });

      saveDB(db);

      return res.json({
        success: true,
        rootGroup,
        subgroups: nextSubgroups,
        availableSubgroups: nextSubgroups,
        codes: nextCodes,
        codeText: nextSubgroups.join(", "),
        categoryMap: nextCategoryMap,
        imageMap: nextImageMap,
        packOptionMap: nextPackMap,
        removedProductsCount,
      });
    } catch (error: any) {
      return res.status(500).json({
        error: error?.message || "Failed to save Website Items groups.",
      });
    }
  });


  // Supreme-only diagnostic endpoint. It shows the exact fields received
  // from Tally before the values are stored or displayed on the website.
  app.get("/api/tally/price-inspector", requireAuth, requireSupreme, async (req: any, res) => {
    try {
      const query = parseTallyTextValue(req.query?.query, "")
        .replace(/[\u0000-\u001F\u007F]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120);

      if (query.length < 2) {
        return res.status(400).json({
          error: "Enter at least 2 characters from the Tally stock-item name.",
        });
      }

      // Tally's local HTTP listener can stall when two expensive XML exports
      // are started together. Read them sequentially.
      const snapshot = await fetchTallyStockGroupSnapshot();
      const stockItems = await fetchRawTallyStockItemsForInspector();

      const matches = stockItems
        .map((item, index) => ({
          item,
          index,
          score: scoreTallyInspectorMatch(item, query),
        }))
        .filter(match => match.score > 0)
        .sort((left, right) =>
          right.score - left.score ||
          left.index - right.index
        )
        .slice(0, 12);

      if (!matches.length) {
        return res.status(404).json({
          error: `No Tally stock item matched "${query}".`,
          query,
          totalStockItemsRead: stockItems.length,
        });
      }

      const selected = matches[0].item;
      const inspection = buildTallyPriceInspection(selected, snapshot);

      return res.json({
        success: true,
        company: TALLY_COMPANY,
        inspectedAt: new Date().toISOString(),
        query,
        totalStockItemsRead: stockItems.length,
        configuredPriceLevel: TALLY_PRICE_LEVEL,
        fetchTimeoutMs: TALLY_FETCH_TIMEOUT_MS,
        matches: matches.map(match => ({
          rawTallyName: parseTallyTextValue(match.item?.NAME, ""),
          websiteName: chooseWebsiteName(
            match.item,
            getAllTallyNames(match.item)
          ),
          parentGroup: parseTallyTextValue(match.item?.PARENT, ""),
          score: match.score,
        })),
        inspection,
      });
    } catch (error: any) {
      console.error("Tally price inspector error:", error);
      return res.status(500).json({
        error: error?.message || "Failed to inspect Tally pricing values.",
      });
    }
  });

  // Clean Tally-only API: only item name, rate, discount, and total price for stock items containing ##3.
  app.get("/api/tally/products", requireAuth, requireSupreme, async (req, res) => {
    try {
      const products = await fetchWebsiteProductsFromTally();

      return res.json({
        success: true,
        company: TALLY_COMPANY,
        code: getActiveWebsiteTallyItemCodeText(),
        rootGroup: getActiveWebsiteRootGroup(),
        count: products.length,
        products: products.map(product => ({
          id: getTallyProductId(product),
          tallyGivenName: product.itemName,
          itemName: product.itemName,
          websiteCodes: product.websiteCodes,
          rate: product.rate,
          discount: product.discount,
          totalPrice: product.totalPrice,
          stock: product.stock,
          unit: parseTallyTextValue(product.unit, "Pcs"),
          category: product.category,
          pricingText: product.pricingText,
          discountSource: product.discountSource,
          baseMrp: (product as any).baseMrp,
          packMrp: (product as any).packMrp || {},
          packDiscounts: (product as any).packDiscounts || {},
          packPrices: (product as any).packPrices || {},
          packOptionsGrams: (product as any).packOptionsGrams || [],
          sellingPrice: (product as any).sellingPrice,
          packSellingPrices: (product as any).packSellingPrices || (product as any).packPrices || {},
          fallbackC: (product as any).fallbackC ?? null,
          fallbackUPI: (product as any).fallbackUPI ?? null,
          baseRateSource: (product as any).baseRateSource || "",
          baseRateValid: Boolean((product as any).baseRateValid),
          pricingValidation: (product as any).pricingValidation || [],
          descriptionDiscountPercent: (product as any).descriptionDiscountPercent ?? null,
        })),
      });
    } catch (error: any) {
      console.error("Tally products API error:", error);
      return res.status(500).json({
        success: false,
        company: TALLY_COMPANY,
        code: getActiveWebsiteTallyItemCodeText(),
        error: error?.message || "Failed to fetch products from Tally",
      });
    }
  });



  app.get("/api/admin/category-pack-options", requireAuth, requireAdmin, (req: any, res) => {
    try {
      const db = getDB();
      const codes = getActiveWebsiteTallyItemCodes();
      const categoryMap = normalizeTallyCodeCategories((db as any).tallyCodeCategories);
      const packOptionMap = normalizeTallyCodePackOptions((db as any).tallyCodePackOptions);

      return res.json({
        success: true,
        codes,
        categoryMap,
        packOptionMap,
      });
    } catch (error: any) {
      return res.status(500).json({ error: error?.message || "Failed to load category pack sizes." });
    }
  });

  app.put("/api/admin/category-pack-options", requireAuth, requireAdmin, (req: any, res) => {
    try {
      const db = getDB();
      const activeCodes = getActiveWebsiteTallyItemCodes();
      const incoming = normalizeTallyCodePackOptions(req.body?.packOptionMap || {});
      const saved = normalizeTallyCodePackOptions(db.tallyCodePackOptions);
      const nextMap = Object.fromEntries(Object.entries(saved).filter(([code]) => !activeCodes.includes(code)));

      for (const code of activeCodes) {
        const options = incoming[code];
        if (Array.isArray(options) && options.length) {
          nextMap[code] = options;
        }
      }

      (db as any).tallyCodePackOptions = nextMap;

      const categoryMap = normalizeTallyCodeCategories((db as any).tallyCodeCategories);
      let updatedProductsCount = 0;

      for (const product of storefrontCatalog(db)) {
        for (const code of activeCodes) {
          const options = nextMap[code];
          if (!Array.isArray(options) || !options.length) continue;

          const productCodes = normalizeStorefrontCategoryKeys((product as any).websiteCodes || []);
          const categoryName = categoryMap[code] || "";
          const productCategory = parseTallyTextValue((product as any).category, "");

          const matchesCode = productCodes.includes(code);
          const matchesCategory = categoryName && productCategory === categoryName;

          if (matchesCode || matchesCategory) {
            (product as any).packOptionsGrams = normalizePackOptions(options, productCategory);
            updatedProductsCount += 1;
            break;
          }
        }
      }

      saveDB(db);

      logChange(
        "CATEGORY_PACK_OPTIONS_UPDATED",
        `Admin updated pack sizes for ${Object.keys(nextMap).length} category codes. Applied to ${updatedProductsCount} products.`,
        req.user.email
      );

      return res.json({
        success: true,
        codes: activeCodes,
        categoryMap,
        packOptionMap: nextMap,
        updatedProductsCount,
      });
    } catch (error: any) {
      return res.status(500).json({ error: error?.message || "Failed to save category pack sizes." });
    }
  });

  app.put("/api/admin/category-button-images", requireAuth, requireAdmin, (req: any, res) => {
    try {
      const db = getDB();
      const activeCodes = getActiveWebsiteTallyItemCodes();
      const incoming = normalizeTallyCodeButtonImages(req.body?.imageMap || {});
      const saved = normalizeTallyCodeButtonImages(db.tallyCodeButtonImages);
      const nextMap = Object.fromEntries(Object.entries(saved).filter(([code]) => !activeCodes.includes(code)));

      for (const code of activeCodes) {
        const config = incoming[code];
        if (!config) continue;

        const imageUrl = parseTallyTextValue(config.imageUrl, "").trim();
        const imagePublicId = parseTallyTextValue(config.imagePublicId, "").trim();
        const alt = parseTallyTextValue(config.alt, "").trim();
        if (imageUrl || imagePublicId || alt) {
          nextMap[code] = {
            ...(imageUrl ? { imageUrl } : {}),
            ...(imagePublicId ? { imagePublicId } : {}),
            ...(alt ? { alt } : {}),
          };
        }
      }

      (db as any).tallyCodeButtonImages = nextMap;
      saveDB(db);

      logChange("CATEGORY_BUTTON_IMAGES_UPDATED", `Admin updated ${Object.keys(nextMap).length} category button images.`, req.user.email);

      return res.json({
        success: true,
        imageMap: nextMap,
        codes: activeCodes,
        categoryMap: normalizeTallyCodeCategories((db as any).tallyCodeCategories),
      });
    } catch (error: any) {
      return res.status(500).json({ error: error?.message || "Failed to save category button images." });
    }
  });

  app.post("/api/products", requireAuth, requireAdmin, (req: any, res) => {
    try {
      const { name, clientName, imageUrl, hdImageUrl, imagePublicId, imageAlt, image, packOptionsGrams, packMrp, packDiscounts, packPrices, baseMrp, goniEnabled, goniSizeKg, goniDiscountPercent, tallyItemCode, price, stock, category, description, unit, costPrice, purchasePrice, minOfferPrice, minSmartSavingProfit, maxSmartSavingDiscountPercent, smartSavingEnabled, smartSavingFinalPrice, smartSavingCartDiscount, smartSavingDiscountPerLine, smartSavingMaxDiscountLines, smartSavingPlacement, smartSavingMinCartLines, smartSavingMinCartTotal, smartSavingPriority, smartSavingTriggerMatch, smartSavingStartAt, smartSavingEndAt, relatedKeywords, relatedProductIds, expiryDate } = req.body || {};

      if (!name || !tallyItemCode || price === undefined || stock === undefined || !category) {
        return res.status(400).json({ error: "Product payload criteria not met. Please fill all inputs." });
      }

      const db = getDB();
      // Ensure unique code
      if (db.products.some(p => p.tallyItemCode.toUpperCase() === tallyItemCode.toUpperCase())) {
        return res.status(400).json({ error: `Tally Code violation. "${tallyItemCode}" is already mapped.` });
      }

      const newProduct: Product = {
        id: "prod-" + crypto.randomUUID(),
        tallyItemCode: String(tallyItemCode).trim().toUpperCase(),
        name: String(clientName || name).trim(),
        clientName: String(clientName || "").trim(),
        tallyGivenName: String(name).trim(),
        imageUrl: String(imageUrl || "").trim(),
        hdImageUrl: String(hdImageUrl || "").trim(),
        imagePublicId: parseTallyTextValue(imagePublicId || image?.publicId, ""),
        imageAlt: parseTallyTextValue(imageAlt || image?.alt, String(clientName || name).trim()),
        image: parseTallyTextValue(imagePublicId || image?.publicId, "")
          ? { publicId: parseTallyTextValue(imagePublicId || image?.publicId, ""), alt: parseTallyTextValue(imageAlt || image?.alt, String(clientName || name).trim()) }
          : String(imageUrl || "").trim(),
        websiteCodes: [],
        packOptionsGrams: normalizePackOptions(packOptionsGrams, String(category || "")),
        packMrp: packMrp || {},
        packDiscounts: packDiscounts || {},
        packPrices: packPrices || {},
        baseMrp: Number(baseMrp || price || 0),
        goniEnabled: Boolean(goniEnabled),
        goniSizeKg: normalizeGoniSizeKg(goniSizeKg || 30),
        goniDiscountPercent:
          goniDiscountPercent === null || goniDiscountPercent === undefined
            ? extractGoniDiscountPercentFromTexts([String(description || "")]).discountPercent
            : Math.max(0, Math.min(100, Number(goniDiscountPercent))),
        goniMrp: calculateGoniPricing(
          Number(baseMrp || price || 0),
          normalizeGoniSizeKg(goniSizeKg || 30),
          goniDiscountPercent === null || goniDiscountPercent === undefined
            ? extractGoniDiscountPercentFromTexts([String(description || "")]).discountPercent
            : Number(goniDiscountPercent)
        ).goniMrp,
        goniPrice: calculateGoniPricing(
          Number(baseMrp || price || 0),
          normalizeGoniSizeKg(goniSizeKg || 30),
          goniDiscountPercent === null || goniDiscountPercent === undefined
            ? extractGoniDiscountPercentFromTexts([String(description || "")]).discountPercent
            : Number(goniDiscountPercent)
        ).goniPrice,
        costPrice: Number(costPrice || purchasePrice || 0),
        purchasePrice: Number(purchasePrice || costPrice || 0),
        minOfferPrice: Number(minOfferPrice || 0),
        minSmartSavingProfit: Number(minSmartSavingProfit || 10),
        maxSmartSavingDiscountPercent: Number(maxSmartSavingDiscountPercent || 8),
        smartSavingEnabled: smartSavingEnabled !== false,
        smartSavingFinalPrice: Math.max(0, Number(smartSavingFinalPrice || 0)),
        smartSavingCartDiscount: Math.max(0, Number(smartSavingCartDiscount || 0)),
        smartSavingDiscountPerLine: Math.max(0, Number(smartSavingDiscountPerLine || 0)),
        smartSavingMaxDiscountLines: Math.max(1, Math.min(20, Number(smartSavingMaxDiscountLines || 3))),
        smartSavingPlacement: ["cart", "checkout", "both"].includes(String(smartSavingPlacement || "both")) ? String(smartSavingPlacement || "both") as any : "both",
        smartSavingMinCartLines: Math.max(1, Math.min(100, Number(smartSavingMinCartLines || 1))),
        smartSavingMinCartTotal: Math.max(0, Number(smartSavingMinCartTotal || 0)),
        smartSavingPriority: Number(smartSavingPriority || 0),
        smartSavingTriggerMatch: String(smartSavingTriggerMatch || "any") === "all" ? "all" : "any",
        smartSavingStartAt: String(smartSavingStartAt || "").trim(),
        smartSavingEndAt: String(smartSavingEndAt || "").trim(),
        relatedKeywords: String(relatedKeywords || "").trim(),
        relatedProductIds: normalizeSmartSavingRelatedProductIds(relatedProductIds),
        expiryDate: String(expiryDate || "").trim(),
        category: String(category).trim(),
        price: Number(price),
        stock: Number(stock),
        stockSource: "admin",
        unit: String(unit || "Pcs").trim(),
        description: String(description || "").trim(),
        syncStatus: "synced",
        lastSyncedFromTally: new Date().toISOString()
      };

      db.products.push(newProduct);
      saveDB(db);

      logChange("PRODUCT_CREATION", `Created product "${newProduct.name}" Code: ${newProduct.tallyItemCode}`, req.user.email);
      res.json({ success: true, product: sanitizeProductForClient(newProduct) });
    } catch (e: any) {
      res.status(500).json({ error: "CRUD Service Halt: " + e.message });
    }
  });

  app.put("/api/products/:id", requireAuth, requireAdmin, (req: any, res) => {
    try {
      const { id: rawId } = req.params;
      const id = safeProductIdText(rawId);
      const { name, clientName, imageUrl, hdImageUrl, imagePublicId, imageAlt, image, packOptionsGrams, packMrp, packDiscounts, packPrices, baseMrp, goniEnabled, goniSizeKg, goniDiscountPercent, price, stock, category, description, unit, tallyItemCode, costPrice, purchasePrice, minOfferPrice, minSmartSavingProfit, maxSmartSavingDiscountPercent, smartSavingEnabled, smartSavingFinalPrice, smartSavingCartDiscount, smartSavingDiscountPerLine, smartSavingMaxDiscountLines, smartSavingPlacement, smartSavingMinCartLines, smartSavingMinCartTotal, smartSavingPriority, smartSavingTriggerMatch, smartSavingStartAt, smartSavingEndAt, relatedKeywords, relatedProductIds, expiryDate } = req.body || {};

      const db = getDB();
      const prod = db.products.find(p => p.id === id);
      if (!prod) {
        return res.status(404).json({ error: "Product not found." });
      }

      if (tallyItemCode && tallyItemCode.toUpperCase() !== prod.tallyItemCode.toUpperCase()) {
        if (db.products.some(p => p.id !== id && p.tallyItemCode.toUpperCase() === tallyItemCode.toUpperCase())) {
          return res.status(400).json({ error: `Tally code violation. Code "${tallyItemCode}" belongs to another product.` });
        }
        prod.tallyItemCode = tallyItemCode.trim().toUpperCase();
      }

      if (name) {
        prod.tallyGivenName = prod.tallyGivenName || String(name).trim();
      }

      if (clientName !== undefined) {
        prod.clientName = String(clientName || "").trim();
      }

      prod.name = displayNameFrom(prod.clientName || "", prod.tallyGivenName || prod.name);

      if (imageUrl !== undefined) prod.imageUrl = String(imageUrl || "").trim();
      if (hdImageUrl !== undefined) prod.hdImageUrl = String(hdImageUrl || "").trim();
      if (imagePublicId !== undefined || image?.publicId !== undefined) (prod as any).imagePublicId = parseTallyTextValue(imagePublicId || image?.publicId, "");
      if (imageAlt !== undefined || image?.alt !== undefined) (prod as any).imageAlt = parseTallyTextValue(imageAlt || image?.alt, prod.name);
      if ((prod as any).imagePublicId) (prod as any).image = { publicId: (prod as any).imagePublicId, alt: (prod as any).imageAlt || prod.name };
      else if (prod.imageUrl) (prod as any).image = prod.imageUrl;
      if (category) prod.category = String(category).trim();
      if (packOptionsGrams !== undefined) {
        (prod as any).packOptionsGrams = normalizePackOptions(packOptionsGrams, String(prod.category || category || ""));
      }
      if (packMrp !== undefined) (prod as any).packMrp = packMrp || {};
      if (packDiscounts !== undefined) (prod as any).packDiscounts = packDiscounts || {};
      if (packPrices !== undefined) (prod as any).packPrices = packPrices || {};
      if (baseMrp !== undefined) (prod as any).baseMrp = Number(baseMrp || 0);
      if (price !== undefined) prod.price = Number(price);
      if (goniEnabled !== undefined) (prod as any).goniEnabled = Boolean(goniEnabled);
      if (goniSizeKg !== undefined) (prod as any).goniSizeKg = normalizeGoniSizeKg(goniSizeKg || 30);
      if (goniDiscountPercent !== undefined) {
        (prod as any).goniDiscountPercent =
          goniDiscountPercent === null
            ? null
            : Math.max(0, Math.min(100, Number(goniDiscountPercent)));
      }
      if (description !== undefined && goniDiscountPercent === undefined) {
        const parsedGoni = extractGoniDiscountPercentFromTexts([String(description || "")]);
        if (parsedGoni.discountPercent !== null) {
          (prod as any).goniDiscountPercent = parsedGoni.discountPercent;
        }
      }
      const recalculatedGoni = calculateGoniPricing(
        Number((prod as any).baseMrp || prod.price || 0),
        normalizeGoniSizeKg((prod as any).goniSizeKg || 30),
        (prod as any).goniDiscountPercent
      );
      (prod as any).goniMrp = recalculatedGoni.goniMrp;
      (prod as any).goniPrice = recalculatedGoni.goniPrice;
      if (stock !== undefined) {
        prod.stock = Math.max(0, Number(stock));
        prod.stockSource = "admin";
      }
      if (unit) prod.unit = String(unit).trim();
      if (description !== undefined) prod.description = String(description).trim();
      if (costPrice !== undefined) (prod as any).costPrice = Number(costPrice || 0);
      if (purchasePrice !== undefined) (prod as any).purchasePrice = Number(purchasePrice || costPrice || 0);
      if (minOfferPrice !== undefined) (prod as any).minOfferPrice = Number(minOfferPrice || 0);
      if (minSmartSavingProfit !== undefined) (prod as any).minSmartSavingProfit = Number(minSmartSavingProfit || 10);
      if (maxSmartSavingDiscountPercent !== undefined) (prod as any).maxSmartSavingDiscountPercent = Number(maxSmartSavingDiscountPercent || 8);
      if (smartSavingEnabled !== undefined) (prod as any).smartSavingEnabled = Boolean(smartSavingEnabled);
      if (smartSavingFinalPrice !== undefined) (prod as any).smartSavingFinalPrice = Math.max(0, Number(smartSavingFinalPrice || 0));
      if (smartSavingCartDiscount !== undefined) (prod as any).smartSavingCartDiscount = Math.max(0, Number(smartSavingCartDiscount || 0));
      if (smartSavingDiscountPerLine !== undefined) (prod as any).smartSavingDiscountPerLine = Math.max(0, Number(smartSavingDiscountPerLine || 0));
      if (smartSavingMaxDiscountLines !== undefined) (prod as any).smartSavingMaxDiscountLines = Math.max(1, Math.min(20, Number(smartSavingMaxDiscountLines || 3)));
      if (smartSavingPlacement !== undefined) (prod as any).smartSavingPlacement = ["cart", "checkout", "both"].includes(String(smartSavingPlacement)) ? String(smartSavingPlacement) : "both";
      if (smartSavingMinCartLines !== undefined) (prod as any).smartSavingMinCartLines = Math.max(1, Math.min(100, Number(smartSavingMinCartLines || 1)));
      if (smartSavingMinCartTotal !== undefined) (prod as any).smartSavingMinCartTotal = Math.max(0, Number(smartSavingMinCartTotal || 0));
      if (smartSavingPriority !== undefined) (prod as any).smartSavingPriority = Number(smartSavingPriority || 0);
      if (smartSavingTriggerMatch !== undefined) (prod as any).smartSavingTriggerMatch = String(smartSavingTriggerMatch) === "all" ? "all" : "any";
      if (smartSavingStartAt !== undefined) (prod as any).smartSavingStartAt = String(smartSavingStartAt || "").trim();
      if (smartSavingEndAt !== undefined) (prod as any).smartSavingEndAt = String(smartSavingEndAt || "").trim();
      if (relatedKeywords !== undefined) (prod as any).relatedKeywords = String(relatedKeywords || "").trim();
      if (relatedProductIds !== undefined) (prod as any).relatedProductIds = normalizeSmartSavingRelatedProductIds(relatedProductIds);
      if (expiryDate !== undefined) (prod as any).expiryDate = String(expiryDate || "").trim();

      prod.syncStatus = "pending"; // admin override stored locally until next sync

      saveDB(db);

      logChange("PRODUCT_UPDATE", `Updated product details for ${prod.tallyItemCode}`, req.user.email);
      res.json({ success: true, product: sanitizeProductForClient(prod) });
    } catch (e: any) {
      res.status(500).json({ error: "CRUD service fail: " + e.message });
    }
  });

  app.delete("/api/products/:id", requireAuth, requireAdmin, (req: any, res) => {
    try {
      const { id: rawId } = req.params;
      const id = safeProductIdText(rawId);
      const db = getDB();
      const idx = db.products.findIndex(p => p.id === id);
      if (idx === -1) {
        return res.status(404).json({ error: "Record not matched." });
      }

      const prod = db.products[idx];
      db.products.splice(idx, 1);
      saveDB(db);

      logChange("PRODUCT_DELETION", `Deleted item: Name: ${prod.name}, Code: ${prod.tallyItemCode}`, req.user.email);
      res.json({ success: true, id });
    } catch (e: any) {
      res.status(500).json({ error: "CRUD Service Error: " + e.message });
    }
  });


  // SMART SAVING: MARGIN-SAFE CHECKOUT SUGGESTION ENGINE
  app.post("/api/smart-saving/suggestion", (req: any, res) => {
    try {
      const db = getDB();
      const payload = {
        ...(req.body || {}),
        items: safeBoundedArray(req.body?.items, MAX_CART_ITEMS),
        declinedOfferIds: safeBoundedArray(req.body?.declinedOfferIds, 200),
      };
      const suggestion = buildSmartSavingSuggestion(db as any, payload, req.user || null);
      saveDB(db);

      if (!suggestion) {
        return res.json({
          success: true,
          offer: null,
          reason: "No store-controlled suggestion matched this cart, placement, schedule, final price and margin rule.",
        });
      }

      res.json({ success: true, offer: suggestion });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || "Smart Saving suggestion failed." });
    }
  });

  app.post("/api/smart-saving/event", (req: any, res) => {
    try {
      const db = getDB();
      const { offerId, eventType, sessionId } = req.body || {};
      const offers = Array.isArray((db as any).smartSavingOffers) ? (db as any).smartSavingOffers : [];
      const offer = offers.find((item: any) => String(item.id) === String(offerId));

      if (offer) {
        offer.status = String(eventType || "").toUpperCase().includes("ACCEPT") ? "accepted" : "declined";
        offer.updatedAt = new Date().toISOString();
      }

      appendCustomerEvent(db as any, {
        sessionId: String(sessionId || ""),
        userId: req.user?.id || "",
        customerName: req.user?.name || "Guest",
        email: req.user?.email || "",
        phone: req.user?.phone || "",
        eventType: String(eventType || "SMART_SAVING_EVENT").toUpperCase(),
        page: "cart",
        item: offer?.productName || "",
        details: offer ? {
          offerId: offer.id,
          productId: offer.productId,
          normalPrice: offer.normalPrice,
          finalSellingPrice: offer.finalSellingPrice,
          totalCartDiscount: offer.totalCartDiscount,
          perCartItemDiscount: offer.perCartItemDiscount,
          discountLineCount: offer.discountLineCount,
          combinedOriginalTotal: offer.combinedOriginalTotal,
          combinedFinalTotal: offer.combinedFinalTotal,
          placement: offer.placement,
          sellerProfit: offer.sellerProfit,
          behaviorMode: "collect_only",
        } : { offerId },
      });

      saveDB(db);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || "Smart Saving event failed." });
    }
  });

  // ORDER INGESTION AND AES-256 CHECKOUT
  app.post("/api/checkout", requireAuth, async (req: any, res) => {
    try {
      const {
        items,
        paymentMethod,
        sessionId,
        deliveryAddress,
        deliveryArea,
        customerPhone,
        policyAccepted,
        policyVersion,
        deliveryWithinFiveKmConfirmed,
      } = req.body || {};
      if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: "Cart payload cannot be empty." });
      }
      if (items.length > MAX_CART_ITEMS) {
        return res.status(413).json({ error: `Cart has too many items. Maximum allowed is ${MAX_CART_ITEMS}.` });
      }
      if (items.some((item: any) =>
        !item || typeof item !== "object" || Array.isArray(item) ||
        !Number.isFinite(Number(item.quantity ?? 1)) ||
        !Number.isFinite(Number(item.packGrams ?? 0))
      )) {
        return res.status(400).json({ error: "Cart contains an invalid quantity or pack size." });
      }

      const safeDeliveryAddress = safePayloadText(deliveryAddress || req.user.address || "", 500);
      const safeDeliveryArea =
        safePayloadText(deliveryArea || req.user.area || "Silvassa", 120).trim() ||
        "Silvassa";
      const safeCustomerPhone = normalizeCustomerPhone(customerPhone || req.user.phone || req.user.mobile || "");

      if (!safeDeliveryAddress || safeDeliveryAddress.length < 8) {
        return res.status(400).json({ error: "Delivery address is required. Add house number, area and landmark." });
      }
      if (!/silvassa/i.test(safeDeliveryArea)) {
        return res.status(400).json({
          error: "Delivery is available only in Silvassa and within 5 km of the store.",
        });
      }
      if (deliveryWithinFiveKmConfirmed !== true) {
        return res.status(400).json({
          error: "Confirm that the delivery address is within 5 km of the store.",
        });
      }
      if (safeCustomerPhone.length < 10 || safeCustomerPhone.length > 15) {
        return res.status(400).json({ error: "Enter a valid WhatsApp number with at least 10 digits." });
      }

      const safePaymentMethod = String(paymentMethod || "UPI").trim();
      if (!["UPI", "Cash"].includes(safePaymentMethod)) {
        return res.status(400).json({ error: "Card payment has been removed. Please select UPI or Cash." });
      }

      const db = getDB();
      const currentCheckoutPolicy = normalizeCheckoutPolicySettings(db.checkoutPolicySettings);
      const currentPolicyVersion = checkoutPolicyVersion(currentCheckoutPolicy);
      if (policyAccepted !== true) {
        return res.status(400).json({ error: "You must agree to the order and delivery policy before placing the order." });
      }
      if (String(policyVersion || "") !== currentPolicyVersion) {
        return res.status(409).json({ error: "The checkout policy was updated. Review it again before placing the order." });
      }

      const nonceResult = registerReplayNonce(db as any, "checkout", getReplayHeaderNonce(req), req.user.id);
      if (!nonceResult.ok) {
        saveDB(db);
        return res.status(409).json({ error: nonceResult.error });
      }

      const checkoutReplayKey = createCheckoutIdempotencyKey(req, req.user.id);
      const existingReplay = findCheckoutReplay(db as any, checkoutReplayKey);
      if (existingReplay?.response) {
        saveDB(db);
        return res.json({ ...existingReplay.response, replayed: true });
      }

      let calculatedTotal = 0;
      const orderItems = [];
      const checkoutOffers = new Map<string, any>();
      const offerIds = [...new Set(items.map((item: any) => String(item.smartSavingOfferId || "")).filter(Boolean))];

      for (const offerId of offerIds) {
        const offer = verifySmartSavingOffer(db as any, offerId, req.user, String(sessionId || ""));
        if (!offer) continue;

        const suggestedProductPresent = items.some((item: any) =>
          safeProductIdText(item.productId) === safeProductIdText(offer.productId) &&
          Math.round(Number(item.packGrams || 0)) === Number(offer.grams || 0) &&
          String(item.smartSavingOfferId || "") === String(offer.id)
        );
        if (!suggestedProductPresent) continue;

        checkoutOffers.set(String(offer.id), offer);
      }

      const redeemedOfferIds = new Set<string>();
      const availableProducts = new Map(storefrontCatalog(db).map(product => [product.id, product]));
      const cartLines = new Set<string>();

      for (const item of items) {
        item.productId = safePayloadText(item.productId, 120);
        item.smartSavingOfferId = safePayloadText((item as any).smartSavingOfferId || "", 160);
        item.quantity = Math.max(1, Math.min(MAX_CART_QTY_PER_LINE, Math.round(Number(item.quantity || 1))));
        (item as any).packGrams = Math.max(0, Math.min(50000, Math.round(Number((item as any).packGrams || 0))));

        const requestedProductId = safeProductIdText(item.productId);
        const prod = availableProducts.get(requestedProductId);
        if (!prod) {
          return res.status(400).json({ error: `Safety failure. Product ID: ${safeProductIdText(item.productId)} was not matched inside inventory.` });
        }
        const packGrams = Math.round(Number((item as any).packGrams || 0));
        const cartLine = JSON.stringify([requestedProductId, packGrams]);
        if (cartLines.has(cartLine)) {
          return res.status(400).json({ error: "Cart contains the same product pack more than once. Refresh the cart and try again." });
        }
        cartLines.add(cartLine);
        if (isGoniPack(prod, packGrams) && !goniAllowedByStoreControls(prod, db.storeControls || defaultStoreControls())) {
          return res.status(409).json({ error: `Goni is no longer available for ${prod.name}. Choose an available pack.` });
        }
        const stockRequired = stockRequiredForCartLine(String(prod.unit || ""), packGrams, item.quantity);
        if (prod.stock + 0.000001 < stockRequired) {
          return res.status(400).json({ error: `Inventory shortage for ${prod.name}. Only ${prod.stock} ${prod.unit || "units"} left.` });
        }

        const normalUnitPrice = calculateProductPackPrice(prod, packGrams);
        if (!Number.isFinite(normalUnitPrice) || normalUnitPrice <= 0) {
          return res.status(409).json({ error: `A valid price is unavailable for ${prod.name}. Refresh the catalog before ordering.` });
        }
        const normalLineTotal = roundMoney(normalUnitPrice * item.quantity);
        const smartOffer = checkoutOffers.get(String((item as any).smartSavingOfferId || ""));
        if (item.smartSavingOfferId && !smartOffer) {
          return res.status(409).json({ error: "A Smart Saving offer changed or expired. Refresh the cart before ordering." });
        }
        let lineDiscount = 0;
        let cost = normalLineTotal;
        let appliedUnitPrice = normalUnitPrice;
        let smartSavingRole = "";

        if (smartOffer) {
          if (String(prod.id) === String(smartOffer.productId) && packGrams === Number(smartOffer.grams || 0)) {
            const offerQty = Math.min(Number(item.quantity || 1), Number(smartOffer.maxQuantity || 1));
            const normalQty = Math.max(0, Number(item.quantity || 1) - offerQty);
            const finalSellingPrice = Math.max(0, Number(smartOffer.finalSellingPrice || smartOffer.offerPrice || normalUnitPrice));
            cost = roundMoney((finalSellingPrice * offerQty) + (normalUnitPrice * normalQty));
            appliedUnitPrice = roundMoney(cost / Math.max(1, Number(item.quantity || 1)));
            smartSavingRole = "suggested_product";
            redeemedOfferIds.add(String(smartOffer.id));
          } else {
            const lineRule = (Array.isArray(smartOffer.discountLines) ? smartOffer.discountLines : []).find((line: any) =>
              String(line.productId) === String(prod.id) &&
              Number(line.packGrams || 0) === Number(packGrams || 0) &&
              Number(line.quantity || 0) === Number(item.quantity || 0)
            );

            if (lineRule) {
              lineDiscount = Math.max(0, Math.min(
                Math.floor(Number(lineRule.discountAmount || 0)),
                Math.max(0, Math.floor(normalLineTotal - 1))
              ));
              cost = roundMoney(normalLineTotal - lineDiscount);
              appliedUnitPrice = roundMoney(cost / Math.max(1, Number(item.quantity || 1)));
              smartSavingRole = "discounted_cart_line";
              redeemedOfferIds.add(String(smartOffer.id));
            }
          }
        }

        calculatedTotal += cost;
        if (!Number.isFinite(calculatedTotal) || cost < 0) {
          return res.status(409).json({ error: "A valid order total is unavailable. Refresh the cart before ordering." });
        }
        prod.stock = Math.max(0, Math.round((prod.stock - stockRequired) * 1000) / 1000);

        const packLabel = formatServerProductPackLabel(prod, packGrams);
        orderItems.push({
          productId: prod.id,
          name: packLabel ? `${prod.name} (${packLabel})` : prod.name,
          quantity: item.quantity,
          price: appliedUnitPrice,
          total: cost,
          originalUnitPrice: normalUnitPrice,
          originalLineTotal: normalLineTotal,
          smartSavingLineDiscount: lineDiscount || undefined,
          smartSavingRole: smartSavingRole || undefined,
          packGrams: packGrams || undefined,
          packLabel: packLabel || undefined,
          smartSavingOfferId: smartOffer?.id || undefined,
          smartSavingNormalPrice: smartOffer?.normalPrice || undefined,
          smartSavingOfferPrice: smartOffer?.finalSellingPrice || smartOffer?.offerPrice || undefined,
          smartSavingSaved: lineDiscount || (smartSavingRole === "suggested_product" ? smartOffer?.totalCartDiscount : undefined),
        });
      }

      for (const offerId of redeemedOfferIds) {
        const offer = checkoutOffers.get(offerId);
        if (offer) {
          offer.status = "redeemed";
          offer.redeemedAt = new Date().toISOString();
        }
      }

      // Card payment has been removed. Do not accept or store card details.
      const encryptedPayment = null;

      const userRecord = db.users.find(user => user.id === req.user.id);
      if (userRecord) {
        (userRecord as any).address = safeDeliveryAddress;
        (userRecord as any).phone = safeCustomerPhone;
        if (safeDeliveryArea) (userRecord as any).area = safeDeliveryArea;
      }

      const createdAt = new Date().toISOString();
      const orderNumber = generateNextOrderNumber(db);

      const newOrder: Order = {
        id: "ord-" + crypto.randomUUID(),
        orderNumber,
        userId: req.user.id,
        customerName: req.user.name,
        deliveryAddress: safeDeliveryAddress,
        deliveryArea: safeDeliveryArea,
        customerPhone: safeCustomerPhone,
        expectedDelivery: "24–48 hours",
        deliveryWithinFiveKmConfirmed: true,
        policyAcceptedAt: createdAt,
        policyVersion: currentPolicyVersion,
        policySnapshot: currentCheckoutPolicy,
        whatsappConfirmationStatus: "queued",
        whatsappConfirmationUpdatedAt: createdAt,
        items: orderItems,
        totalAmount: calculatedTotal,
        paymentMethod: safePaymentMethod,
        createdAt,
        orderStatus: "placed",
        statusUpdatedAt: createdAt,
        statusHistory: [
          {
            id: "osh-" + crypto.randomUUID(),
            status: "placed",
            timestamp: createdAt,
            changedById: req.user.id,
            changedByName: req.user.name,
            changedByRole: "customer",
            note: "Order placed and waiting for store confirmation.",
          },
        ],
        activityLog: [
          {
            id: "oact-" + crypto.randomUUID(),
            type: "created",
            timestamp: createdAt,
            actorId: req.user.id,
            actorName: req.user.name,
            actorRole: "customer",
            details: "Order created and stored in the order database.",
          },
        ],
        notificationSnoozeCount: 0,
        invoiceNumber: invoiceNumberForOrder(
          { orderNumber, id: "ord-pending" } as Pick<Order, "orderNumber" | "id">,
          normalizeInvoiceSettings(db.invoiceSettings)
        ),
        invoiceIssuedAt: createdAt,
        invoiceSettingsSnapshot: normalizeInvoiceSettings(db.invoiceSettings),
        tallyStatus: "pending",
        encryptedPayment: encryptedPayment
      };

      db.orders.push(newOrder);
      appendCustomerEvent(db as any, {
        userId: req.user.id,
        customerName: req.user.name,
        email: req.user.email,
        phone: safeCustomerPhone,
        address: safeDeliveryAddress,
        eventType: "ORDER_PLACED",
        page: "checkout",
        details: {
          orderNumber: newOrder.orderNumber,
          totalAmount: newOrder.totalAmount,
          paymentMethod: newOrder.paymentMethod,
          deliveryAddress: safeDeliveryAddress,
          deliveryArea: safeDeliveryArea,
          items: orderItems.map((item: any) => item.name).join(", "),
        },
      });

      db.changeLogs.unshift({
        id: "ch-" + crypto.randomUUID(),
        timestamp: createdAt,
        action: "TALLY_ORDER_PENDING",
        details: `Order ${orderNumber} is awaiting a confirmed Tally voucher.`,
        user: req.user.email,
      });

      const invoiceUrl = buildOrderInvoiceShareUrl(req, newOrder);
      const storeWhatsAppNumber = resolveStoreWhatsAppNumber(db);
      const confirmationMessage = [
        `YES, I confirm my order ${newOrder.orderNumber}.`,
        `Order total: ₹${Number(newOrder.totalAmount || 0).toFixed(2)}`,
        `Customer WhatsApp: ${safeCustomerPhone}`,
        `Expected delivery: 24–48 hours`,
        `Order PDF: ${invoiceUrl}`,
      ].join("\n");
      const redirectUrl = storeWhatsAppNumber
        ? `https://wa.me/${storeWhatsAppNumber}?text=${encodeURIComponent(confirmationMessage)}`
        : `https://wa.me/?text=${encodeURIComponent(confirmationMessage)}`;

      const checkoutResponse = {
        success: true,
        orderId: newOrder.id,
        orderNumber: newOrder.orderNumber,
        orderStatus: newOrder.orderStatus,
        totalAmount: newOrder.totalAmount,
        deliveryAddress: newOrder.deliveryAddress,
        customerPhone: safeCustomerPhone,
        expectedDelivery: "24–48 hours",
        tallyStatus: newOrder.tallyStatus,
        vouchId: newOrder.tallyVoucherId,
        whatsappConfirmation: {
          redirectUrl,
          message: confirmationMessage,
          invoiceUrl,
          customerPhone: safeCustomerPhone,
          deliveryStatus: "queued",
        },
      };

      saveCheckoutReplay(db as any, checkoutReplayKey, checkoutResponse);
      saveDB(db);

      res.json(checkoutResponse);

      void (async () => {
        try {
          const textResult = await sendWhatsAppTextMessage(
            safeCustomerPhone,
            `Your Amit RJ Mart order ${newOrder.orderNumber} is placed. Expected delivery: 24–48 hours. Please reply YES in the confirmation chat. Order PDF: ${invoiceUrl}`
          );
          const documentResult = await sendWhatsAppDocumentMessage(
            safeCustomerPhone,
            invoiceUrl,
            `${String(newOrder.invoiceNumber || newOrder.orderNumber).replace(/[^A-Za-z0-9_-]/g, "-")}.pdf`,
            `Order ${newOrder.orderNumber} • Expected delivery 24–48 hours`
          );

          const latestDB = getDB();
          const latestOrder = latestDB.orders.find((item) => item.id === newOrder.id);
          if (latestOrder) {
            const sent = textResult.status === "sent" || documentResult.status === "sent";
            latestOrder.whatsappConfirmationStatus = sent ? "sent" : "queued";
            latestOrder.whatsappConfirmationUpdatedAt = new Date().toISOString();
            latestDB.changeLogs.unshift({
              id: "ch-" + crypto.randomUUID(),
              timestamp: new Date().toISOString(),
              action: sent ? "ORDER_WHATSAPP_SENT" : "ORDER_WHATSAPP_QUEUED",
              details: `WhatsApp confirmation for ${newOrder.orderNumber}: text ${textResult.status}, PDF ${documentResult.status}.`,
              user: req.user.email,
            });
            saveDB(latestDB);
          }
        } catch (error: any) {
          const latestDB = getDB();
          const latestOrder = latestDB.orders.find((item) => item.id === newOrder.id);
          if (latestOrder) {
            latestOrder.whatsappConfirmationStatus = "queued";
            latestOrder.whatsappConfirmationUpdatedAt = new Date().toISOString();
            saveDB(latestDB);
          }
          console.error("Order WhatsApp confirmation failed:", error?.message || error);
        }
      })();
    } catch (e: any) {
      res.status(500).json({ error: "Checkout engine halted cleanly: " + e.message });
    }
  });

  // Compulsory management alert feed.
  // Only orders still waiting for "Order taken" are returned. Snoozed orders
  // remain stored in the database and return automatically after snooze expiry.
  app.get("/api/admin/order-alert-status", requireAuth, requireAdminOrSupreme, (req: any, res) => {
    const db = getDB();
    const requestedLimit = Number(req.query?.limit || 25);
    const limit = Math.max(
      1,
      Math.min(50, Math.round(Number.isFinite(requestedLimit) ? requestedLimit : 25))
    );
    const now = Date.now();

    const waitingOrders = [...db.orders]
      .filter(order => {
        if (normalizeOrderOperationalStatus(order.orderStatus) !== "placed") return false;
        if (!order.notificationSnoozedUntil) return true;
        return new Date(order.notificationSnoozedUntil).getTime() <= now;
      })
      .sort((left, right) =>
        new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime()
      )
      .slice(0, limit)
      .map(order => ({
        id: order.id,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        totalAmount: order.totalAmount,
        paymentMethod: order.paymentMethod,
        deliveryArea: order.deliveryArea || "",
        createdAt: order.createdAt,
        orderStatus: normalizeOrderOperationalStatus(order.orderStatus),
        adminSeenAt: order.adminSeenAt || "",
        notificationSnoozedUntil: order.notificationSnoozedUntil || "",
        isUnseen: !order.adminSeenAt,
        waitingMinutes: Math.max(
          0,
          Math.floor((now - new Date(order.createdAt).getTime()) / 60000)
        ),
        itemCount: Array.isArray(order.items)
          ? order.items.reduce(
              (sum, item) => sum + Math.max(0, Number(item.quantity || 0)),
              0
            )
          : 0,
      }));

    const report = buildOrderOperationsReport(db.orders);

    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({
      orders: waitingOrders,
      attentionCount: report.attentionRequired,
      snoozedCount: report.snoozed,
      unseenCount: report.unseen,
      compulsory: true,
      serverTime: new Date().toISOString(),
    });
  });

  app.post("/api/admin/orders/:id/seen", requireAuth, requireAdminOrSupreme, (req: any, res) => {
    const db = getDB();
    const orderId = safeIdentifierText(req.params.id, 160);
    const order = db.orders.find(item => item.id === orderId);

    if (!order) {
      return res.status(404).json({ error: "Order not found." });
    }

    if (!order.adminSeenAt) {
      const timestamp = new Date().toISOString();
      order.adminSeenAt = timestamp;
      order.adminSeenBy = req.user.name;

      addOrderActivity(order, {
        type: "seen",
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: req.user.role,
        details: "Order opened by management.",
      });

      db.changeLogs.unshift({
        id: "ch-" + crypto.randomUUID(),
        timestamp,
        action: "ORDER_SEEN_BY_ADMIN",
        details: `${order.orderNumber} opened by ${req.user.email}.`,
        user: req.user.email,
      });

      saveDB(db);
    }

    res.json({ success: true, order });
  });

  app.post("/api/admin/orders/:id/snooze", requireAuth, requireAdminOrSupreme, (req: any, res) => {
    const db = getDB();
    const orderId = safeIdentifierText(req.params.id, 160);
    const order = db.orders.find(item => item.id === orderId);

    if (!order) {
      return res.status(404).json({ error: "Order not found." });
    }

    if (normalizeOrderOperationalStatus(order.orderStatus) !== "placed") {
      return res.status(409).json({
        error: "Only an order waiting to be taken can be snoozed.",
      });
    }

    const minutes = Math.max(
      1,
      Math.min(60, Math.round(Number(req.body?.minutes || 5)))
    );
    const timestamp = new Date().toISOString();
    const snoozedUntil = new Date(Date.now() + minutes * 60 * 1000).toISOString();

    order.adminSeenAt = order.adminSeenAt || timestamp;
    order.adminSeenBy = order.adminSeenBy || req.user.name;
    order.notificationSnoozedUntil = snoozedUntil;
    order.notificationSnoozedBy = req.user.name;
    order.notificationSnoozeCount =
      Math.max(0, Math.floor(Number(order.notificationSnoozeCount || 0))) + 1;

    addOrderActivity(order, {
      type: "snoozed",
      actorId: req.user.id,
      actorName: req.user.name,
      actorRole: req.user.role,
      details: `Order reminder snoozed for ${minutes} minutes.`,
    });

    db.changeLogs.unshift({
      id: "ch-" + crypto.randomUUID(),
      timestamp,
      action: "ORDER_REMINDER_SNOOZED",
      details: `${order.orderNumber} snoozed for ${minutes} minutes by ${req.user.email}.`,
      user: req.user.email,
    });

    saveDB(db);

    res.json({
      success: true,
      order,
      snoozedUntil,
      minutes,
    });
  });

  app.put("/api/admin/orders/:id/status", requireAuth, requireAdminOrSupreme, (req: any, res) => {
    try {
      const db = getDB();
      const orderId = safeIdentifierText(req.params.id, 160);
      const order = db.orders.find(item => item.id === orderId);

      if (!order) {
        return res.status(404).json({ error: "Order not found." });
      }

      const nextStatus = normalizeOrderOperationalStatus(req.body?.status);
      if (!["taken", "shipped", "received"].includes(nextStatus)) {
        return res.status(400).json({
          error: "Status must be taken, shipped, or received.",
        });
      }

      const changed = updateOrderOperationalStatus(order, nextStatus, {
        id: req.user.id,
        name: req.user.name,
        role: req.user.role,
      });

      if (changed) {
        appendCustomerEvent(db as any, {
          userId: order.userId,
          customerName: order.customerName,
          eventType: "ORDER_STATUS_UPDATED",
          page: "orders",
          item: order.orderNumber,
          details: {
            orderNumber: order.orderNumber,
            status: nextStatus,
            updatedBy: req.user.email,
            timestamp: order.statusUpdatedAt,
          },
        });

        db.changeLogs.unshift({
          id: "ch-" + crypto.randomUUID(),
          timestamp: order.statusUpdatedAt,
          action: "ORDER_STATUS_UPDATED",
          details: `${order.orderNumber} changed to ${ORDER_STATUS_LABELS[nextStatus]} by ${req.user.email}.`,
          user: req.user.email,
        });

        saveDB(db);
      }

      return res.json({
        success: true,
        changed,
        order,
        report: buildOrderOperationsReport(db.orders),
      });
    } catch (error: any) {
      return res.status(409).json({
        error: error?.message || "Order status could not be updated.",
      });
    }
  });

  app.get("/api/admin/orders/report", requireAuth, requireAdminOrSupreme, (req: any, res) => {
    const db = getDB();
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({
      success: true,
      report: buildOrderOperationsReport(db.orders),
    });
  });


  app.get("/api/public/orders/:id/confirmation.pdf", async (req: any, res) => {
    try {
      const db = getDB();
      const orderId = safeIdentifierText(req.params.id, 160);
      const order = db.orders.find((item) => item.id === orderId);
      if (!order) return res.status(404).json({ error: "Order not found." });

      const expiresAtMs = Number(req.query?.expires || 0);
      const suppliedToken = String(req.query?.token || "");
      if (!Number.isFinite(expiresAtMs) || expiresAtMs < Date.now()) {
        return res.status(410).json({ error: "This order PDF link has expired." });
      }

      const expectedToken = orderInvoiceShareSignature(order, expiresAtMs);
      const validToken = suppliedToken.length === expectedToken.length && crypto.timingSafeEqual(
        Buffer.from(suppliedToken),
        Buffer.from(expectedToken)
      );
      if (!validToken) return res.status(403).json({ error: "Invalid order PDF link." });

      const settings = normalizeInvoiceSettings(order.invoiceSettingsSnapshot || db.invoiceSettings);
      const customerRecord = db.users.find((user) => user.id === order.userId);
      const pdf = await buildInvoicePdf(order, settings, {
        email: customerRecord?.email || "",
        phone: String(order.customerPhone || (customerRecord as any)?.phone || ""),
      });

      const filename = `${String(order.invoiceNumber || "order").replace(/[^A-Za-z0-9_-]/g, "-")}.pdf`;
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
      res.setHeader("Content-Length", String(pdf.length));
      res.setHeader("Cache-Control", "private, no-store, max-age=0");
      return res.send(pdf);
    } catch (error: any) {
      return res.status(500).json({ error: error?.message || "Order PDF generation failed." });
    }
  });

  // DOWNLOAD ORDER INVOICE PDF - available to the owning customer and management.
  app.get("/api/orders/:id/invoice.pdf", requireAuth, async (req: any, res) => {
    try {
      const db = getDB();
      const orderId = safeIdentifierText(req.params.id, 160);
      const order = db.orders.find(item => item.id === orderId);

      if (!order) return res.status(404).json({ error: "Order not found." });
      const isManagement = ["admin", "supreme"].includes(req.user.role);
      if (!isManagement && order.userId !== req.user.id) {
        return res.status(403).json({ error: "You cannot download this invoice." });
      }

      const changed = ensureOrderInvoice(db, order);
      const customerRecord = db.users.find(user => user.id === order.userId);
      const settings = normalizeInvoiceSettings(order.invoiceSettingsSnapshot || db.invoiceSettings);
      const pdf = await buildInvoicePdf(order, settings, {
        email: customerRecord?.email || "",
        phone: String((customerRecord as any)?.phone || ""),
      });

      if (changed) saveDB(db);
      const filename = `${String(order.invoiceNumber || "invoice").replace(/[^A-Za-z0-9_-]/g, "-")}.pdf`;
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.setHeader("Content-Length", String(pdf.length));
      res.setHeader("Cache-Control", "private, no-store, max-age=0");
      return res.send(pdf);
    } catch (error: any) {
      return res.status(500).json({ error: error?.message || "Invoice PDF generation failed." });
    }
  });

  // RETRIEVE USER ORDERS
  app.get("/api/orders", requireAuth, (req: any, res) => {
    const db = getDB();
    if (["admin", "supreme"].includes(req.user.role)) {
      // In Admin dashboard, we can return the decrypted card details if authorized
      const returnOrders = db.orders.map(ord => {
        let paymentDataDecrypted = null;
        if (ord.encryptedPayment) {
          const raw = decryptField(ord.encryptedPayment.ciphertext, ord.encryptedPayment.iv, ord.encryptedPayment.tag);
          try {
            paymentDataDecrypted = JSON.parse(raw);
          } catch (e) {
            paymentDataDecrypted = "[ENCRYPTION_METADATA_UNREADABLE]";
          }
        }
        return {
          ...ord,
          decryptedPayment: paymentDataDecrypted
        };
      });
      return res.json({ orders: returnOrders });
    }

    // For normal customer, hide payments
    const custOrders = db.orders.filter(o => o.userId === req.user.id).map(o => ({
      ...o,
      encryptedPayment: undefined // strictly filter out from client return payloads
    }));

    res.json({ orders: custOrders });
  });



  // CUSTOMER HELP CHAT / COMPLAINTS
  app.get("/api/support/chats", requireAuth, (req: any, res) => {
    const db = getDB();
    const chats = db.supportChats || [];

    if (["admin", "supreme"].includes(req.user.role)) {
      return res.json({
        chats: [...chats].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
      });
    }

    const customerChats = chats
      .filter(chat => chat.userId === req.user.id)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    res.json({ chats: customerChats });
  });

  app.post("/api/support/chats", requireAuth, (req: any, res) => {
    const { message, subject, chatId } = req.body;
    const safeMessage = safePayloadText(message, MAX_SUPPORT_MESSAGE_CHARS);
    const safeSubject = safePayloadText(subject || "Customer complaint", 160);

    if (!safeMessage) {
      return res.status(400).json({ error: "Complaint message is required." });
    }

    const db = getDB();
    db.supportChats = db.supportChats || [];

    const now = new Date().toISOString();

    if (chatId) {
      const existing = db.supportChats.find(chat => chat.id === chatId);
      if (!existing) return res.status(404).json({ error: "Chat not found." });

      const canReply =
        existing.userId === req.user.id ||
        ["admin", "supreme"].includes(req.user.role);

      if (!canReply) {
        return res.status(403).json({ error: "You cannot reply to this chat." });
      }

      existing.messages.push({
        id: "msg-" + crypto.randomUUID(),
        senderRole: req.user.role,
        senderName: req.user.name,
        message: safeMessage,
        timestamp: now,
      });

      existing.messages = existing.messages.slice(-100);
      existing.status = req.user.role === "customer" ? "open" : "pending";
      existing.updatedAt = now;
      saveDB(db);

      return res.json({ success: true, chat: existing });
    }

    const chat: SupportChat = {
      id: "chat-" + crypto.randomUUID(),
      userId: req.user.id,
      customerName: req.user.name,
      customerEmail: req.user.email,
      subject: safeSubject,
      status: "open",
      createdAt: now,
      updatedAt: now,
      messages: [
        {
          id: "msg-" + crypto.randomUUID(),
          senderRole: req.user.role,
          senderName: req.user.name,
          message: safeMessage,
          timestamp: now,
        },
      ],
    };

    db.supportChats.unshift(chat);
    db.supportChats = db.supportChats.slice(0, 500);
    db.changeLogs.unshift({
      id: "ch-" + crypto.randomUUID(),
      timestamp: now,
      action: "CUSTOMER_COMPLAINT_CREATED",
      details: `Complaint chat created by ${req.user.email}: ${chat.subject}`,
      user: req.user.email,
    });

    saveDB(db);
    res.json({ success: true, chat });
  });

  app.put("/api/support/chats/:id/status", requireAuth, requireAdminOrSupreme, (req: any, res) => {
    const { status } = req.body;
    const safeStatus = ["open", "pending", "resolved"].includes(String(status)) ? String(status) : "open";

    const db = getDB();
    const chat = (db.supportChats || []).find(item => item.id === req.params.id);
    if (!chat) return res.status(404).json({ error: "Chat not found." });

    chat.status = safeStatus as any;
    chat.updatedAt = new Date().toISOString();
    saveDB(db);

    res.json({ success: true, chat });
  });


  // PUBLIC HOME ADS
  app.get("/api/ads", (req, res) => {
    const db = getDB();
    const ads = (db.homeAds || []).filter(ad => ad.isActive);
    res.json({ ads });
  });

  // SUPREME: SALES ANALYTICS
  app.get("/api/supreme/analytics", requireAuth, requireSupreme, (req: any, res) => {
    const period = String(req.query.period || "daily").toLowerCase();
    const now = new Date();

    const startDate = new Date(now);
    if (period === "weekly") {
      startDate.setDate(now.getDate() - 7);
    } else if (period === "yearly") {
      startDate.setFullYear(now.getFullYear() - 1);
    } else {
      startDate.setHours(0, 0, 0, 0);
    }

    const db = getDB();
    const orders = db.orders.filter(order => new Date(order.createdAt) >= startDate);

    const itemMap: Record<string, { item: string; quantity: number; sales: number; orders: number }> = {};
    const hourlyMap: Record<string, { hour: string; sales: number; orders: number }> = {};
    const regionMap: Record<string, { region: string; sales: number; orders: number }> = {};

    for (let hour = 0; hour < 24; hour++) {
      const key = String(hour).padStart(2, "0") + ":00";
      hourlyMap[key] = { hour: key, sales: 0, orders: 0 };
    }

    for (const order of orders) {
      const orderTime = new Date(order.createdAt);
      const hourKey = String(orderTime.getHours()).padStart(2, "0") + ":00";
      hourlyMap[hourKey].sales += order.totalAmount || 0;
      hourlyMap[hourKey].orders += 1;

      // Current order schema has no address/region field, so use Silvassa as default store region.
      const region = "Silvassa / Unknown customer area";
      regionMap[region] = regionMap[region] || { region, sales: 0, orders: 0 };
      regionMap[region].sales += order.totalAmount || 0;
      regionMap[region].orders += 1;

      for (const item of order.items || []) {
        const name = item.name || "Unknown item";
        itemMap[name] = itemMap[name] || { item: name, quantity: 0, sales: 0, orders: 0 };
        itemMap[name].quantity += Number(item.quantity || 0);
        itemMap[name].sales += Number(item.total || 0);
        itemMap[name].orders += 1;
      }
    }

    const items = Object.values(itemMap);
    const topItems = [...items].sort((a, b) => b.sales - a.sales || b.quantity - a.quantity).slice(0, 10);
    const lowItems = [...items].sort((a, b) => a.quantity - b.quantity || a.sales - b.sales).slice(0, 10);

    res.json({
      period,
      from: startDate.toISOString(),
      to: now.toISOString(),
      totalSales: orders.reduce((sum, order) => sum + Number(order.totalAmount || 0), 0),
      totalOrders: orders.length,
      averageOrderValue: orders.length
        ? Math.round(orders.reduce((sum, order) => sum + Number(order.totalAmount || 0), 0) / orders.length)
        : 0,
      topItems,
      lowItems,
      hourlySales: Object.values(hourlyMap),
      regionSales: Object.values(regionMap).sort((a, b) => b.sales - a.sales),
    });
  });



  // CUSTOMER DATA: ALL CUSTOMER EVENTS BY LOGIN NUMBER / PHONE / EMAIL
  app.post("/api/customer-data/event", (req: any, res) => {
    try {
      const db = getDB();
      const body = req.body || {};
      if (bodyApproxBytes(body) > MAX_DEFAULT_JSON_BODY_BYTES) {
        return res.status(413).json({ error: "Customer event payload too large." });
      }
      const user = req.user?.id ? db.users.find(item => item.id === req.user.id) : null;

      appendCustomerEvent(db as any, {
        sessionId: safePayloadText(body.sessionId || "", 120),
        userId: req.user?.id || safePayloadText(body.userId || "", 120),
        customerName: req.user?.name || safePayloadText(body.customerName || "Guest", 160),
        email: req.user?.email || safePayloadText(body.email || "", 200),
        phone: (user as any)?.phone || (user as any)?.mobile || safePayloadText(body.phone || "", 40),
        address: (user as any)?.address || safePayloadText(body.address || "", 500),
        loginNumber: (user as any)?.phone || (user as any)?.mobile || req.user?.email || safePayloadText(body.loginNumber || body.sessionId || "guest", 160),
        eventType: safePayloadText(body.eventType || "EVENT", 80),
        page: safePayloadText(body.page || "", 80),
        item: safePayloadText(body.item || "", 300),
        details: bodyApproxBytes(body.details || {}) > 10000 ? { truncated: true } : (body.details || {}),
      });

      saveDB(db);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || "Customer event failed." });
    }
  });

  app.get("/api/supreme/customer-events", requireAuth, requireSupreme, (req: any, res) => {
    try {
      const db = getDB();
      res.json(buildCustomerEventDashboard(db as any));
    } catch (error: any) {
      res.status(500).json({ error: error?.message || "Customer events failed." });
    }
  });

  app.get("/api/supreme/customer-events/export", requireAuth, requireSupreme, (req: any, res) => {
    try {
      const db = getDB();
      const dashboard = buildCustomerEventDashboard(db as any);
      const html = customerDashboardToExcelHtml(dashboard);
      res.setHeader("Content-Type", "application/vnd.ms-excel; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="amitrjmart-customers-${Date.now()}.xls"`);
      res.send(html);
    } catch (error: any) {
      res.status(500).json({ error: error?.message || "Customer export failed." });
    }
  });

  app.post("/api/supreme/customer-events/import", requireAuth, requireSupreme, (req: any, res) => {
    try {
      const importText = String(req.body?.text || "");
      if (Buffer.byteLength(importText, "utf8") > MAX_IMPORT_TEXT_CHARS) {
        return res.status(413).json({ error: `Import file is too large. Maximum allowed text is ${MAX_IMPORT_TEXT_CHARS} characters.` });
      }

      const rows = parseCustomerImportRows(importText);
      if (!rows.length) return res.status(400).json({ error: "No customer rows found. Import CSV/TSV or the exported .xls file." });

      const db = getDB();
      const imported = Array.isArray((db as any).importedCustomers) ? (db as any).importedCustomers : [];
      let updated = 0;
      let created = 0;

      for (const row of rows) {
        const email = String(row.email || "").trim().toLowerCase();
        const phone = String(row.phone || "").trim();
        const key = (email || phone || String(row.name || "").trim()).toLowerCase();
        if (!key) continue;

        const existingUser = email ? db.users.find(user => user.email.toLowerCase() === email) : null;
        if (existingUser) {
          (existingUser as any).phone = phone || (existingUser as any).phone || "";
          (existingUser as any).address = String(row.address || "").trim() || (existingUser as any).address || "";
          (existingUser as any).area = String(row.area || "").trim() || (existingUser as any).area || "";
          updated += 1;
          continue;
        }

        const existingImported = imported.find((item: any) =>
          String(item.email || "").toLowerCase() === email ||
          (phone && String(item.phone || "") === phone)
        );

        if (existingImported) {
          existingImported.name = row.name || existingImported.name;
          existingImported.email = email || existingImported.email;
          existingImported.phone = phone || existingImported.phone;
          existingImported.address = row.address || existingImported.address;
          existingImported.area = row.area || existingImported.area;
          existingImported.note = row.note || existingImported.note;
          updated += 1;
        } else {
          imported.push({
            id: "imported-customer-" + crypto.randomUUID(),
            name: row.name || "Imported customer",
            email,
            phone,
            address: row.address || "",
            area: row.area || "",
            note: row.note || "",
            role: "customer",
            createdAt: new Date().toISOString(),
          });
          created += 1;
        }
      }

      (db as any).importedCustomers = imported;
      appendCustomerEvent(db as any, {
        userId: req.user.id,
        customerName: req.user.name,
        email: req.user.email,
        eventType: "CUSTOMER_EXCEL_IMPORT",
        page: "supreme",
        details: { rows: rows.length, created, updated },
      });
      saveDB(db);

      res.json({ success: true, rows: rows.length, created, updated, dashboard: buildCustomerEventDashboard(db as any) });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || "Customer import failed." });
    }
  });

  // CUSTOMER DATA COLLECTION: SEARCH AND CART ABANDON SNAPSHOTS
  app.post("/api/customer-data/search", (req: any, res) => {
    try {
      const query = String(req.body?.query || "").trim();
      if (query.length < 2) return res.json({ success: true, skipped: true });

      const db = getDB();
      const events = Array.isArray((db as any).customerSearchEvents) ? (db as any).customerSearchEvents : [];
      const matchedProducts = Array.isArray(req.body?.matchedProducts) ? req.body.matchedProducts : [];

      events.unshift({
        id: "search-" + crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        sessionId: String(req.body?.sessionId || "guest"),
        userId: String(req.body?.userId || ""),
        customerName: String(req.body?.customerName || "Guest"),
        query,
        resultCount: Number(req.body?.resultCount || matchedProducts.length || 0),
        matchedProductIds: matchedProducts.map((item: any) => String(item.id || "")).filter(Boolean),
        matchedProductNames: matchedProducts.map((item: any) => String(item.name || "")).filter(Boolean).slice(0, 20),
      });

      (db as any).customerSearchEvents = events.slice(0, 1500);
      appendCustomerEvent(db as any, {
        sessionId: String(req.body?.sessionId || "guest"),
        userId: req.user?.id || req.body?.userId || "",
        customerName: req.user?.name || req.body?.customerName || "Guest",
        email: req.user?.email || "",
        eventType: "SEARCH",
        page: "store",
        item: query,
        details: { query, resultCount: Number(req.body?.resultCount || matchedProducts.length || 0) },
      });
      saveDB(db);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || "Search analytics failed." });
    }
  });

  app.post("/api/customer-data/cart-abandon", (req: any, res) => {
    try {
      const items = Array.isArray(req.body?.items) ? req.body.items : [];
      if (!items.length) return res.json({ success: true, skipped: true });

      const db = getDB();
      const events = Array.isArray((db as any).cartAbandonEvents) ? (db as any).cartAbandonEvents : [];
      const sessionId = String(req.body?.sessionId || "guest");
      const now = new Date();
      const twoHoursAgo = now.getTime() - (2 * 60 * 60 * 1000);

      const normalizedItems = items.slice(0, 50).map((item: any) => ({
        productId: String(item.productId || ""),
        name: String(item.name || "Unknown item"),
        quantity: Math.max(1, Number(item.quantity || 1)),
        unitPrice: Number(item.unitPrice || 0),
        total: Number(item.total || 0),
        packLabel: String(item.packLabel || ""),
      }));

      const payload = {
        id: "cart-abandon-" + crypto.randomUUID(),
        timestamp: now.toISOString(),
        sessionId,
        userId: String(req.body?.userId || ""),
        customerName: String(req.body?.customerName || "Guest"),
        totalAmount: Number(req.body?.totalAmount || 0),
        items: normalizedItems,
      };

      const existingIndex = events.findIndex((event: any) =>
        String(event.sessionId || "") === sessionId &&
        new Date(event.timestamp || 0).getTime() >= twoHoursAgo
      );

      if (existingIndex >= 0) {
        events[existingIndex] = { ...events[existingIndex], ...payload, id: events[existingIndex].id || payload.id };
      } else {
        events.unshift(payload);
      }

      (db as any).cartAbandonEvents = events.slice(0, 1000);
      appendCustomerEvent(db as any, {
        sessionId,
        userId: req.user?.id || req.body?.userId || "",
        customerName: req.user?.name || req.body?.customerName || "Guest",
        email: req.user?.email || "",
        eventType: "CART_ABANDONED",
        page: "cart",
        details: { totalAmount: Number(req.body?.totalAmount || 0), items: normalizedItems.map((item: any) => item.name).join(", ") },
      });
      saveDB(db);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || "Cart abandon analytics failed." });
    }
  });

  // SUPREME: CUSTOMER DATA PAGE
  app.get("/api/supreme/customer-data", requireAuth, requireSupreme, (req: any, res) => {
    try {
      const period = String(req.query.period || "daily").toLowerCase();
      const now = new Date();
      const periodStart = new Date(now);

      if (period === "weekly") {
        periodStart.setDate(now.getDate() - 7);
      } else if (period === "yearly") {
        periodStart.setFullYear(now.getFullYear() - 1);
      } else {
        periodStart.setHours(0, 0, 0, 0);
      }

      const db = getDB();
      const products = (db.products || []).map((product: any) => sanitizeProductForClient(product as Product) as any);
      const allOrders = db.orders || [];
      const orders = allOrders.filter(order => new Date(order.createdAt || 0) >= periodStart);
      const searchEvents = Array.isArray((db as any).customerSearchEvents) ? (db as any).customerSearchEvents : [];
      const cartEvents = Array.isArray((db as any).cartAbandonEvents) ? (db as any).cartAbandonEvents : [];

      const cleanName = (value: any) => String(value || "").trim();
      const amount = (value: any) => Number(value || 0);
      const startOfToday = new Date(now);
      startOfToday.setHours(0, 0, 0, 0);
      const sinceDays = (days: number) => {
        const date = new Date(now);
        date.setDate(now.getDate() - days);
        return date;
      };

      const categoryFromText = (product: any, itemName = "") => {
        const text = `${cleanName(product?.category)} ${cleanName(product?.name)} ${itemName}`.toLowerCase();
        if (text.includes("rice") || text.includes("chawal") || text.includes("ચોખા") || text.includes("चावल")) return "Rice";
        if (text.includes("dal") || text.includes("dhal") || text.includes("pulse") || text.includes("દાળ") || text.includes("दाल")) return "Dal";
        if (text.includes("oil") || text.includes("તેલ") || text.includes("तेल")) return "Oil";
        if (text.includes("masala") || text.includes("spice") || text.includes("મસાલા") || text.includes("मसाला")) return "Masala";
        if (text.includes("aata") || text.includes("atta") || text.includes("flour")) return "Aata";
        if (text.includes("khatol") || text.includes("કઠોળ") || text.includes("खटोल")) return "Khatol";
        return cleanName(product?.category) || "Other";
      };

      const productById = new Map<string, any>();
      const productByName = new Map<string, any>();
      products.forEach((product: any) => {
        productById.set(String(product.id), product);
        productByName.set(cleanName(product.name).toLowerCase(), product);
      });

      const emptyItemRow = (product: any, itemName = "") => ({
        productId: String(product?.id || ""),
        name: cleanName(product?.name || itemName || "Unknown item"),
        category: categoryFromText(product, itemName),
        stock: amount(product?.stock),
        unit: cleanName(product?.unit || ""),
        soldQty: 0,
        revenue: 0,
        estimatedProfit: 0,
        orderLines: 0,
        movementScore: 0,
        profitEstimated: false,
      });

      const itemStats = new Map<string, any>();
      products.forEach((product: any) => {
        itemStats.set(String(product.id), emptyItemRow(product));
      });

      const categoryMap: Record<string, { category: string; revenue: number; quantity: number; orders: number; profit: number }> = {};
      const discountMap: Record<string, { discount: string; revenue: number; quantity: number; orders: number }> = {};
      const customerMap: Record<string, { customer: string; userId: string; orders: number; revenue: number; lastOrder: string }> = {};
      const hourlyMap: Record<string, { hour: string; orders: number; revenue: number }> = {};
      const areaMap: Record<string, { area: string; orders: number; revenue: number }> = {};

      for (let hour = 0; hour < 24; hour++) {
        const key = String(hour).padStart(2, "0") + ":00";
        hourlyMap[key] = { hour: key, orders: 0, revenue: 0 };
      }

      const getOrderArea = (order: any) => {
        return cleanName(order.deliveryArea || order.area || order.city || order.pincode || order.address?.area || order.address?.city || order.address?.pincode) || "Silvassa / Unknown customer area";
      };

      for (const order of orders) {
        const orderDate = new Date(order.createdAt || 0);
        const hourKey = String(orderDate.getHours()).padStart(2, "0") + ":00";
        hourlyMap[hourKey].orders += 1;
        hourlyMap[hourKey].revenue += amount(order.totalAmount);

        const area = getOrderArea(order);
        areaMap[area] = areaMap[area] || { area, orders: 0, revenue: 0 };
        areaMap[area].orders += 1;
        areaMap[area].revenue += amount(order.totalAmount);

        const customerKey = String(order.userId || order.customerName || "guest").toLowerCase();
        customerMap[customerKey] = customerMap[customerKey] || {
          customer: cleanName(order.customerName || "Guest customer"),
          userId: String(order.userId || ""),
          orders: 0,
          revenue: 0,
          lastOrder: order.createdAt,
        };
        customerMap[customerKey].orders += 1;
        customerMap[customerKey].revenue += amount(order.totalAmount);
        if (new Date(order.createdAt || 0) > new Date(customerMap[customerKey].lastOrder || 0)) {
          customerMap[customerKey].lastOrder = order.createdAt;
        }

        for (const item of (order.items || []) as any[]) {
          const product = productById.get(String(item.productId || "")) || productByName.get(cleanName(item.name).toLowerCase());
          const key = product ? String(product.id) : cleanName(item.name).toLowerCase();
          const row = itemStats.get(key) || emptyItemRow(product, cleanName(item.name));
          const qty = amount(item.quantity);
          const revenue = amount(item.total || (amount(item.price) * qty));
          const unitPrice = amount(item.price || (qty ? revenue / qty : 0));
          const cost = amount(product?.costPrice || product?.purchasePrice || product?.buyingRate || product?.landedCost || product?.standardCost);
          const estimatedProfit = cost > 0 ? Math.max(0, (unitPrice - cost) * qty) : Math.max(0, revenue * 0.12);

          row.soldQty += qty;
          row.revenue += revenue;
          row.estimatedProfit += estimatedProfit;
          row.orderLines += 1;
          row.profitEstimated = row.profitEstimated || !(cost > 0);
          row.movementScore = row.stock > 0 ? row.soldQty / Math.max(1, row.stock) : row.soldQty;

          itemStats.set(key, row);

          const category = row.category || categoryFromText(product, cleanName(item.name));
          categoryMap[category] = categoryMap[category] || { category, revenue: 0, quantity: 0, orders: 0, profit: 0 };
          categoryMap[category].revenue += revenue;
          categoryMap[category].quantity += qty;
          categoryMap[category].orders += 1;
          categoryMap[category].profit += estimatedProfit;

          const packGrams = String((item as any).packGrams || "");
          const discountValue =
            product && isGoniPack(product as Product, Number(packGrams || 0))
              ? product?.goniDiscountPercent ?? 0
              : product?.packDiscounts && packGrams && product.packDiscounts[packGrams] !== undefined
                ? product.packDiscounts[packGrams]
                : product?.descriptionDiscountPercent ?? product?.discountPercent ?? 0;
          const discountKey = `${Number(discountValue || 0)}%`;
          discountMap[discountKey] = discountMap[discountKey] || { discount: discountKey, revenue: 0, quantity: 0, orders: 0 };
          discountMap[discountKey].revenue += revenue;
          discountMap[discountKey].quantity += qty;
          discountMap[discountKey].orders += 1;
        }
      }

      const revenueSince = (start: Date) =>
        allOrders
          .filter(order => new Date(order.createdAt || 0) >= start)
          .reduce((sum, order) => sum + amount(order.totalAmount), 0);

      const allItemRows = Array.from(itemStats.values());
      const soldRows = allItemRows.filter(row => row.soldQty > 0);
      const totalRevenue = orders.reduce((sum, order) => sum + amount(order.totalAmount), 0);
      const totalEstimatedProfit = soldRows.reduce((sum, item) => sum + amount(item.estimatedProfit), 0);
      const uniqueCustomers = new Set(allOrders.map(order => String(order.userId || order.customerName || "")).filter(Boolean));

      const searchMap: Record<string, { query: string; searches: number; resultCount: number; matchedProducts: string[] }> = {};
      const purchasedNames = new Set(soldRows.map(row => cleanName(row.name).toLowerCase()));
      for (const event of searchEvents.slice(0, 1000)) {
        const query = cleanName(event.query).toLowerCase();
        if (!query) continue;
        searchMap[query] = searchMap[query] || { query: cleanName(event.query), searches: 0, resultCount: 0, matchedProducts: [] };
        searchMap[query].searches += 1;
        searchMap[query].resultCount = Math.max(searchMap[query].resultCount, amount(event.resultCount));
        const names = Array.isArray(event.matchedProductNames) ? event.matchedProductNames : [];
        for (const name of names) {
          if (!searchMap[query].matchedProducts.includes(name)) searchMap[query].matchedProducts.push(name);
        }
      }

      const searchedNotPurchased = Object.values(searchMap)
        .map(row => {
          const matchedNotBought = row.matchedProducts.filter(name => !purchasedNames.has(cleanName(name).toLowerCase()));
          return { ...row, matchedNotBought: matchedNotBought.slice(0, 5) };
        })
        .filter(row => row.searches > 0 && (row.matchedNotBought.length > 0 || row.resultCount === 0))
        .sort((a, b) => b.searches - a.searches)
        .slice(0, 10);

      const abandonedMap: Record<string, { product: string; quantity: number; value: number; carts: number }> = {};
      for (const event of cartEvents.slice(0, 500)) {
        for (const item of event.items || []) {
          const name = cleanName(item.name || "Unknown item");
          abandonedMap[name] = abandonedMap[name] || { product: name, quantity: 0, value: 0, carts: 0 };
          abandonedMap[name].quantity += amount(item.quantity);
          abandonedMap[name].value += amount(item.total || (amount(item.unitPrice) * amount(item.quantity)));
          abandonedMap[name].carts += 1;
        }
      }

      const expiryRisk = allItemRows
        .map(row => {
          const product = productById.get(row.productId) || {};
          const expiryRaw = cleanName(product.expiryDate || product.expiry || product.bestBefore || "");
          const expiryDate = expiryRaw ? new Date(expiryRaw) : null;
          const daysLeft = expiryDate && Number.isFinite(expiryDate.getTime())
            ? Math.ceil((expiryDate.getTime() - now.getTime()) / (24 * 60 * 60 * 1000))
            : null;
          const riskReason = daysLeft !== null && daysLeft <= 45
            ? `Expiry in ${daysLeft} days`
            : row.stock > 0 && row.soldQty === 0
              ? "No sale yet, check expiry manually"
              : row.stock > 50 && row.movementScore < 0.05
                ? "High stock, slow movement"
                : "";
          return { ...row, expiryDate: expiryRaw, daysLeft, riskReason };
        })
        .filter(row => row.riskReason)
        .sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999) || b.stock - a.stock)
        .slice(0, 10);

      const response = {
        period,
        generatedAt: now.toISOString(),
        summary: {
          dailyRevenue: revenueSince(startOfToday),
          weeklyRevenue: revenueSince(sinceDays(7)),
          monthlyRevenue: revenueSince(sinceDays(30)),
          totalRevenue,
          totalOrders: orders.length,
          estimatedProfit: Math.round(totalEstimatedProfit),
          profitPerOrder: orders.length ? Math.round(totalEstimatedProfit / orders.length) : 0,
          customerLifetimeValue: uniqueCustomers.size ? Math.round(allOrders.reduce((sum, order) => sum + amount(order.totalAmount), 0) / uniqueCustomers.size) : 0,
          bestCategory: Object.values(categoryMap).sort((a, b) => b.revenue - a.revenue)[0] || null,
          peakOrderTime: Object.values(hourlyMap).sort((a, b) => b.orders - a.orders || b.revenue - a.revenue)[0] || null,
        },
        topSellingProducts: [...soldRows].sort((a, b) => b.soldQty - a.soldQty || b.revenue - a.revenue).slice(0, 10),
        mostProfitableProducts: [...soldRows].sort((a, b) => b.estimatedProfit - a.estimatedProfit || b.revenue - a.revenue).slice(0, 10),
        fastMovingStock: [...allItemRows].filter(row => row.soldQty > 0).sort((a, b) => b.movementScore - a.movementScore || b.soldQty - a.soldQty).slice(0, 10),
        slowMovingStock: [...allItemRows].filter(row => row.stock > 0 && row.soldQty <= 2).sort((a, b) => a.soldQty - b.soldQty || b.stock - a.stock).slice(0, 10),
        searchedNotPurchased,
        cartAbandonedProducts: Object.values(abandonedMap).sort((a, b) => b.value - a.value || b.quantity - a.quantity).slice(0, 10),
        repeatCustomers: Object.values(customerMap).filter(row => row.orders > 1).sort((a, b) => b.revenue - a.revenue).slice(0, 10),
        bestDeliveryAreas: Object.values(areaMap).sort((a, b) => b.revenue - a.revenue || b.orders - a.orders).slice(0, 10),
        categoryPerformance: Object.values(categoryMap).sort((a, b) => b.revenue - a.revenue).slice(0, 12),
        discountPerformance: Object.values(discountMap).sort((a, b) => b.revenue - a.revenue || b.quantity - a.quantity).slice(0, 12),
        deadStock: allItemRows.filter(row => row.stock > 0 && row.soldQty === 0).sort((a, b) => b.stock - a.stock).slice(0, 12),
        expiryRiskProducts: expiryRisk,
        notes: {
          profit: "Profit uses product costPrice/purchasePrice if available. If cost is not stored, it uses a 12% estimated gross margin.",
          search: "Search-not-purchased data starts collecting after this patch is installed.",
          cart: "Cart abandoned data starts collecting when a customer leaves with items in cart after this patch is installed.",
          area: "Delivery area uses order area/city/pincode if saved. Current checkout does not collect area, so older orders show Silvassa / Unknown customer area.",
        },
      };

      res.json(response);
    } catch (error: any) {
      res.status(500).json({ error: error?.message || "Customer data report failed." });
    }
  });

  // SUPREME: HOME ADS MANAGEMENT
  app.get("/api/supreme/ads", requireAuth, requireSupreme, (req, res) => {
    const db = getDB();
    res.json({ ads: db.homeAds || [] });
  });

  app.post("/api/supreme/ads", requireAuth, requireSupreme, (req: any, res) => {
    const { title, subtitle, imageUrl, link, isActive } = req.body;
    if (!title) return res.status(400).json({ error: "Ad title is required." });

    const db = getDB();
    const now = new Date().toISOString();
    const ad: HomeAd = {
      id: "ad-" + crypto.randomUUID(),
      title: String(title).trim(),
      subtitle: String(subtitle || "").trim(),
      imageUrl: String(imageUrl || "").trim(),
      link: String(link || "").trim(),
      isActive: isActive !== false,
      createdAt: now,
      updatedAt: now,
    };

    db.homeAds = db.homeAds || [];
    db.homeAds.unshift(ad);
    saveDB(db);

    logChange("HOME_AD_CREATE", `Created home page ad: ${ad.title}`, req.user.email);
    res.json({ success: true, ad });
  });

  app.put("/api/supreme/ads/:id", requireAuth, requireSupreme, (req: any, res) => {
    const db = getDB();
    const ad = (db.homeAds || []).find(item => item.id === req.params.id);
    if (!ad) return res.status(404).json({ error: "Ad not found." });

    const { title, subtitle, imageUrl, link, isActive } = req.body;
    if (title !== undefined) ad.title = String(title).trim();
    if (subtitle !== undefined) ad.subtitle = String(subtitle || "").trim();
    if (imageUrl !== undefined) ad.imageUrl = String(imageUrl || "").trim();
    if (link !== undefined) ad.link = String(link || "").trim();
    if (isActive !== undefined) ad.isActive = Boolean(isActive);
    ad.updatedAt = new Date().toISOString();

    saveDB(db);
    logChange("HOME_AD_UPDATE", `Updated home page ad: ${ad.title}`, req.user.email);
    res.json({ success: true, ad });
  });

  app.delete("/api/supreme/ads/:id", requireAuth, requireSupreme, (req: any, res) => {
    const db = getDB();
    const ads = db.homeAds || [];
    const index = ads.findIndex(item => item.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: "Ad not found." });

    const [deletedAd] = ads.splice(index, 1);
    db.homeAds = ads;
    saveDB(db);

    logChange("HOME_AD_DELETE", `Deleted home page ad: ${deletedAd?.title || req.params.id}`, req.user.email);
    res.json({ success: true, id: req.params.id });
  });

  // SUPREME: WEBSITE MARQUEE / DEVICE NOTIFICATION / WHATSAPP MESSAGE
  app.post("/api/supreme/notifications", requireAuth, requireSupreme, async (req: any, res) => {
    const { title, message, channel, audience, targetEmail } = req.body || {};
    const safeMessage = safePayloadText(message, MAX_NOTIFICATION_MESSAGE_CHARS);
    const safeTitle = safePayloadText(title || "Amit RJ Mart", 120);
    if (!safeMessage) return res.status(400).json({ error: "Message is required." });

    let db = getDB();
    const safeChannel = ["website", "whatsapp", "sms"].includes(String(channel)) ? String(channel) : "website";
    const safeAudience = ["all", "customers", "admins", "single"].includes(String(audience)) ? String(audience) : "all";
    const fullMessage = `${safeTitle}: ${safeMessage}`;

    const notification: WebsiteNotification = {
      id: "ntf-" + crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      title: safeTitle,
      message: safeMessage,
      channel: safeChannel as any,
      audience: safeAudience as any,
      targetEmail: safePayloadText(targetEmail || "", 200),
      sentBy: req.user.email,
      status: safeChannel === "website" ? "sent" : "queued",
    };

    if (safeChannel === "whatsapp") {
      const recipients = collectWhatsAppRecipients(db as any, safeAudience, String(targetEmail || ""));
      const delivery: any[] = [];
      let sent = 0;
      let queued = 0;
      let failed = 0;

      for (const recipient of recipients) {
        try {
          const result = await sendWhatsAppTextMessage(recipient.phone, fullMessage);
          if (result.status === "sent") sent += 1;
          else if (result.status === "queued") queued += 1;
          else failed += 1;

          delivery.push({
            phone: recipient.phone,
            name: recipient.name,
            email: recipient.email,
            status: result.status,
            error: (result as any).error || "",
          });
        } catch (error: any) {
          failed += 1;
          delivery.push({
            phone: recipient.phone,
            name: recipient.name,
            email: recipient.email,
            status: "failed",
            error: error?.message || "WhatsApp send failed",
          });
        }
      }

      (notification as any).delivery = {
        total: recipients.length,
        sent,
        queued,
        failed,
        recipients: delivery.slice(0, 250),
      };
      notification.status = sent > 0 && failed === 0 && queued === 0 ? "sent" as any : "queued" as any;

      db = getDB();
      appendCustomerEvent(db as any, {
        userId: req.user.id,
        customerName: req.user.name,
        email: req.user.email,
        eventType: "SUPREME_WHATSAPP_BROADCAST",
        page: "supreme",
        details: { total: recipients.length, sent, queued, failed, message: fullMessage },
      });
    }

    if (safeChannel === "website") {
      appendCustomerEvent(db as any, {
        userId: req.user.id,
        customerName: req.user.name,
        email: req.user.email,
        eventType: "SUPREME_WEBSITE_NOTIFICATION",
        page: "supreme",
        details: { audience: safeAudience, notificationId: notification.id },
      });
    }

    db.notifications = db.notifications || [];
    if (safeChannel === "website") {
      db.notifications = db.notifications.filter(existing => existing.channel !== "website");
    }
    db.notifications.unshift(notification);
    db.notifications = db.notifications.slice(0, 500);
    saveDB(db);

    const delivery = (notification as any).delivery;
    res.json({
      success: true,
      notification,
      note: safeChannel === "website"
        ? "Website notification saved. It will show in the homepage marquee and device notification panel."
        : safeChannel === "whatsapp"
          ? `WhatsApp processed. Total: ${delivery?.total || 0}, Sent: ${delivery?.sent || 0}, Queued: ${delivery?.queued || 0}, Failed: ${delivery?.failed || 0}.`
          : "Message queued.",
    });
  });


  app.get("/api/public-notifications", (req, res) => {
    const db = getDB();
    const notice = (db.notifications || []).find(notification =>
      notification.channel === "website" &&
      notification.status === "sent"
    );
    res.setHeader("Cache-Control", "no-store");
    const notifications = notice?.audience === "all"
      ? [{ id: notice.id, channel: notice.channel, title: notice.title, message: notice.message, timestamp: notice.timestamp }]
      : [];
    res.json({ notifications });
  });

  app.get("/api/notifications", requireAuth, (req: any, res) => {
    const db = getDB();
    const email = String(req.user.email || "").toLowerCase();
    const role = String(req.user.role || "");

    const latestNotice = (db.notifications || []).find(notification => notification.channel === "website" && notification.status === "sent");
    const notifications = (db.notifications || []).filter(notification => {
      if (notification.channel === "website" && notification.id !== latestNotice?.id) return false;
      if (notification.audience === "all") return true;
      if (notification.audience === "customers") return role === "customer";
      if (notification.audience === "admins") return ["admin", "supreme"].includes(role);
      if (notification.audience === "single") return String(notification.targetEmail || "").toLowerCase() === email;
      return false;
    });

    res.setHeader("Cache-Control", "private, no-store");
    res.json({ notifications: notifications.slice(0, 20) });
  });


  // SUPREME CHECKOUT POLICY EDITOR
  app.get("/api/supreme/checkout-policy", requireAuth, requireSupreme, (req: any, res) => {
    const db = getDB();
    const settings = normalizeCheckoutPolicySettings(db.checkoutPolicySettings);
    res.setHeader("Cache-Control", "no-store, max-age=0");
    return res.json({
      success: true,
      ...settings,
      version: checkoutPolicyVersion(settings),
    });
  });

  app.put("/api/supreme/checkout-policy", requireAuth, requireSupreme, (req: any, res) => {
    try {
      const db = getDB();
      const now = new Date().toISOString();
      const settings = normalizeCheckoutPolicySettings({
        title: req.body?.title,
        checkboxLabel: req.body?.checkboxLabel,
        policyText: req.body?.policyText,
        updatedAt: now,
        updatedBy: req.user.email,
      });
      db.checkoutPolicySettings = settings;
      db.changeLogs.unshift({
        id: "ch-" + crypto.randomUUID(),
        timestamp: now,
        action: "CHECKOUT_POLICY_UPDATED",
        details: "Supreme updated the mandatory customer checkout policy.",
        user: req.user.email,
      });
      saveDB(db);
      return res.json({
        success: true,
        ...settings,
        version: checkoutPolicyVersion(settings),
      });
    } catch (error: any) {
      return res.status(400).json({ error: error?.message || "Checkout policy could not be saved." });
    }
  });

  // SUPREME INVOICE LAYOUT AND SELLER DETAILS
  app.get("/api/supreme/invoice-settings", requireAuth, requireSupreme, (req: any, res) => {
    const db = getDB();
    res.setHeader("Cache-Control", "no-store, max-age=0");
    return res.json({ success: true, settings: normalizeInvoiceSettings(db.invoiceSettings) });
  });

  app.put("/api/supreme/invoice-settings", requireAuth, requireSupreme, (req: any, res) => {
    try {
      const db = getDB();
      const settings = normalizeInvoiceSettings(req.body || {});
      db.invoiceSettings = settings;
      db.changeLogs.unshift({
        id: "ch-" + crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        action: "INVOICE_LAYOUT_UPDATED",
        details: `Invoice layout saved as ${settings.layout}. Future orders will use invoice prefix ${settings.invoicePrefix}.`,
        user: req.user.email,
      });
      saveDB(db);
      return res.json({ success: true, settings });
    } catch (error: any) {
      return res.status(500).json({ error: error?.message || "Invoice settings could not be saved." });
    }
  });

  app.get("/api/supreme/invoice-preview.pdf", requireAuth, requireSupreme, async (req: any, res) => {
    try {
      const db = getDB();
      const settings = normalizeInvoiceSettings(db.invoiceSettings);
      const now = new Date().toISOString();
      const previewOrder: Order = {
        id: "preview-invoice",
        orderNumber: "AJM-PREVIEW-0001",
        userId: req.user.id,
        customerName: "Sample Customer",
        deliveryAddress: "House 12, Example Society, Silvassa",
        deliveryArea: "Silvassa",
        items: [
          { productId: "preview-1", name: "Premium Rice (5kg)", quantity: 1, price: 620, total: 620 },
          { productId: "preview-2", name: "Chana Dal (1kg)", quantity: 2, price: 118, total: 236 },
        ],
        totalAmount: 856,
        paymentMethod: "UPI",
        createdAt: now,
        orderStatus: "taken",
        statusUpdatedAt: now,
        statusHistory: [],
        activityLog: [],
        invoiceNumber: `${settings.invoicePrefix}-PREVIEW-0001`,
        invoiceIssuedAt: now,
        invoiceSettingsSnapshot: settings,
        tallyStatus: "pending",
        encryptedPayment: null,
      };
      const pdf = await buildInvoicePdf(previewOrder, settings, {
        email: "customer@example.com",
        phone: "+91 90000 00000",
      });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", 'attachment; filename="invoice-layout-preview.pdf"');
      res.setHeader("Content-Length", String(pdf.length));
      res.setHeader("Cache-Control", "private, no-store, max-age=0");
      return res.send(pdf);
    } catch (error: any) {
      return res.status(500).json({ error: error?.message || "Invoice preview generation failed." });
    }
  });


  app.get("/api/supreme/rate-list", requireAuth, requireSupreme, (req: any, res) => {
    const db = getDB();
    const config = normalizeSupremeRateListConfig(
      (db as any).supremeRateListConfig,
      db.products || [],
      db.invoiceSettings
    );

    const storedItems = Array.isArray((db as any).supremeRateListConfig?.selectedItems)
      ? (db as any).supremeRateListConfig.selectedItems
      : [];
    const storedFixedPhotoItems = Array.isArray((db as any).supremeRateListConfig?.fixedPhotoItems)
      ? (db as any).supremeRateListConfig.fixedPhotoItems
      : [];

    const productMap = new Map(
      (db.products || []).map((product: any) => [String(product.id), product])
    );

    const items = config.selectedProductIds
      .map((id: string) => {
        const stored = storedItems.find(
          (item: any) => String(item?.id || "") === id
        );

        if (stored) {
          return {
            id,
            name: safePayloadText(stored.name || "Product", 200),
            price: Math.max(0, Number(stored.price || 0)),
          };
        }

        const product = productMap.get(id);
        if (!product) return null;

        return {
          id,
          name: resolveRateListProductName(product),
          price: resolveRateListProductPrice(product),
        };
      })
      .filter(Boolean);

    res.setHeader("Cache-Control", "no-store, max-age=0");
    return res.json({
      success: true,
      title: config.title,
      selectedProductIds: config.selectedProductIds,
      updatedAt: config.updatedAt,
      updatedBy: config.updatedBy,
      items,
      fixedPhotoProductIds: config.fixedPhotoProductIds,
      fixedPhotoItems: config.fixedPhotoProductIds
        .map((id: string) => {
          const stored = storedFixedPhotoItems.find((item: any) => String(item?.id || "") === id);
          if (stored) {
            return {
              id,
              name: safePayloadText(stored.name || "Product", 200),
              price: Math.max(0, Number(stored.price || 0)),
            };
          }
          const product = productMap.get(id);
          return product ? {
            id,
            name: resolveRateListProductName(product),
            price: resolveRateListProductPrice(product),
          } : null;
        })
        .filter(Boolean),
    });
  });

  app.put("/api/supreme/rate-list", requireAuth, requireSupreme, (req: any, res) => {
    try {
      const db = getDB();
      const requestedItems = Array.isArray(req.body?.selectedItems)
        ? req.body.selectedItems
        : [];

      const selectedItems = requestedItems
        .map((item: any) => ({
          id: safePayloadText(item?.id || "", 160),
          name: safePayloadText(item?.name || "Product", 200),
          price: Math.max(0, Math.round(Number(item?.price || 0) * 100) / 100),
        }))
        .filter((item: any) => item.id && item.name)
        .slice(0, 5000);

      const selectedProductIds = Array.from(
        new Set(
          selectedItems.map((item: any) => item.id)
        )
      );

      const requestedFixedPhotoItems = Array.isArray(req.body?.fixedPhotoItems)
        ? req.body.fixedPhotoItems
        : [];
      const fixedPhotoItems = requestedFixedPhotoItems
        .map((item: any) => ({
          id: safePayloadText(item?.id || "", 160),
          name: safePayloadText(item?.name || "Product", 200),
          price: Math.max(0, Math.round(Number(item?.price || 0) * 100) / 100),
        }))
        .filter((item: any) => item.id && item.name)
        .slice(0, 5000);
      const fixedPhotoProductIds = Array.from(new Set(fixedPhotoItems.map((item: any) => item.id)));

      const now = new Date().toISOString();
      const title =
        safePayloadText(req.body?.title || "Amit RJ Mart Rate List", 120).trim() ||
        "Amit RJ Mart Rate List";

      const nextConfig = {
        title,
        selectedProductIds,
        selectedItems,
        fixedPhotoProductIds,
        fixedPhotoItems,
        updatedAt: now,
        updatedBy: req.user?.email || req.user?.name || "supreme",
      };

      (db as any).supremeRateListConfig = nextConfig;

      db.changeLogs.unshift({
        id: "ch-" + crypto.randomUUID(),
        timestamp: now,
        action: "SUPREME_RATE_LIST_UPDATED",
        details: `Supreme saved ${selectedProductIds.length} Excel item(s) and fixed ${fixedPhotoProductIds.length} photo item(s).`,
        user: req.user?.email || "supreme",
      });

      saveDB(db);

      return res.json({
        success: true,
        ...nextConfig,
        items: selectedItems,
      });
    } catch (error: any) {
      return res.status(400).json({
        success: false,
        error: error?.message || "Failed to save the Excel rate list.",
      });
    }
  });

  app.get("/api/supreme/rate-list/export.xlsx", requireAuth, requireSupreme, (req: any, res) => {
    try {
      const db = getDB();
      const config = normalizeSupremeRateListConfig(
        (db as any).supremeRateListConfig,
        db.products || [],
        db.invoiceSettings
      );

      const storedItems = Array.isArray((db as any).supremeRateListConfig?.selectedItems)
        ? (db as any).supremeRateListConfig.selectedItems
        : [];

      const items = storedItems
        .map((item: any) => ({
          name: safePayloadText(item?.name || "Product", 200),
          price: Math.max(0, Math.round(Number(item?.price || 0) * 100) / 100),
        }))
        .filter((item: any) => item.name);

      if (!items.length) {
        return res.status(400).json({
          error: "No products are selected in the Supreme rate list.",
        });
      }

      const workbook = buildRateListXlsx(config.title, items);
      const fileName = `${slugifyFilePart(config.title)}.xlsx`;

      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${fileName}"`
      );
      res.setHeader("Content-Length", String(workbook.length));
      res.setHeader("Cache-Control", "private, no-store, max-age=0");
      return res.send(workbook);
    } catch (error: any) {
      return res.status(500).json({
        error: error?.message || "Excel rate list could not be generated.",
      });
    }
  });

  // SUPREME SYSTEM CONTROLS
  app.get("/api/supreme/system-controls", requireAuth, requireSupreme, (req: any, res) => {
    const db = getDB();
    const autoSyncMinutes = normalizeTallyAutoSyncMinutes(
      (db as any).tallyAutoSyncMinutes
    );

    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({
      success: true,
      autoSyncMinutes,
      allowedAutoSyncMinutes: [...ALLOWED_TALLY_AUTO_SYNC_MINUTES],
      nextAutoTallySyncAt,
      lastAutoTallySyncAt: String((db as any).lastAutoTallySyncAt || ""),
      maintenance: (db as any).websiteMaintenance === true,
      maintenanceUpdatedAt: String((db as any).websiteMaintenanceUpdatedAt || ""),
      maintenanceUpdatedBy: String((db as any).websiteMaintenanceUpdatedBy || ""),
    });
  });

  app.put("/api/supreme/system-controls", requireAuth, requireSupreme, (req: any, res) => {
    try {
      const db = getDB();
      const now = new Date().toISOString();
      let schedulerChanged = false;
      let maintenanceChanged = false;

      if (req.body?.autoSyncMinutes !== undefined) {
        const requestedMinutes = Number(req.body.autoSyncMinutes);
        if (!ALLOWED_TALLY_AUTO_SYNC_MINUTES.includes(requestedMinutes as TallyAutoSyncMinutes)) {
          return res.status(400).json({
            error: "Auto sync time must be 5, 10, 30, or 60 minutes.",
          });
        }

        const previousMinutes = normalizeTallyAutoSyncMinutes(
          (db as any).tallyAutoSyncMinutes
        );
        const nextMinutes = normalizeTallyAutoSyncMinutes(requestedMinutes);

        if (previousMinutes !== nextMinutes) {
          (db as any).tallyAutoSyncMinutes = nextMinutes;
          schedulerChanged = true;

          db.changeLogs.unshift({
            id: "ch-" + crypto.randomUUID(),
            timestamp: now,
            action: "TALLY_AUTO_SYNC_INTERVAL_UPDATED",
            details: `Automatic Tally sync changed from ${previousMinutes} minutes to ${nextMinutes} minutes.`,
            user: req.user.email,
          });
        }
      }

      if (req.body?.maintenance !== undefined) {
        const nextMaintenance = req.body.maintenance === true;
        const previousMaintenance = (db as any).websiteMaintenance === true;

        if (previousMaintenance !== nextMaintenance) {
          (db as any).websiteMaintenance = nextMaintenance;
          (db as any).websiteMaintenanceUpdatedAt = now;
          (db as any).websiteMaintenanceUpdatedBy = req.user.email;
          maintenanceChanged = true;

          db.changeLogs.unshift({
            id: "ch-" + crypto.randomUUID(),
            timestamp: now,
            action: nextMaintenance
              ? "WEBSITE_MAINTENANCE_ENABLED"
              : "WEBSITE_MAINTENANCE_DISABLED",
            details: nextMaintenance
              ? "Supreme stopped the customer and admin website for maintenance."
              : "Supreme reopened the website after maintenance.",
            user: req.user.email,
          });
        }
      }

      saveDB(db);

      if (schedulerChanged) {
        startTallyAutoSyncScheduler();
      }

      const latestDB = getDB();
      return res.json({
        success: true,
        changed: schedulerChanged || maintenanceChanged,
        autoSyncMinutes: normalizeTallyAutoSyncMinutes(
          (latestDB as any).tallyAutoSyncMinutes
        ),
        allowedAutoSyncMinutes: [...ALLOWED_TALLY_AUTO_SYNC_MINUTES],
        nextAutoTallySyncAt,
        lastAutoTallySyncAt: String((latestDB as any).lastAutoTallySyncAt || ""),
        maintenance: (latestDB as any).websiteMaintenance === true,
        maintenanceUpdatedAt: String((latestDB as any).websiteMaintenanceUpdatedAt || ""),
        maintenanceUpdatedBy: String((latestDB as any).websiteMaintenanceUpdatedBy || ""),
      });
    } catch (error: any) {
      return res.status(500).json({
        error: error?.message || "Failed to update Supreme system controls.",
      });
    }
  });

  // TALLY PRIME GOLD MONITOR AND CONTROL SERVICES
  app.get("/api/tally/status", requireAuth, requireSupreme, (req, res) => {
    const db = getDB();

    // Calculate changes and details specifically for today (2026-06-12)
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayChanges = db.changeLogs.filter(log => log.timestamp.startsWith(todayStr));
    const todaySyncs = db.tallySyncLogs.filter(log => log.timestamp.startsWith(todayStr));

    const totalSuccessfulSyncs = todaySyncs.filter(s => s.status === "success").length;
    const totalFailedSyncs = todaySyncs.filter(s => s.status === "failed").length;

    res.json({
      connectivity: db.tallyConnectivity,
      tallyWebsiteRootGroup: getActiveWebsiteRootGroup(),
      tallyWebsiteSubgroups: getActiveWebsiteSubgroups(),
      tallyProductCodes: getActiveWebsiteTallyItemCodes(),
      tallyCodeCategories: getActiveTallyCodeCategoryMap(),
      lastAutoTallySyncAt: (db as any).lastAutoTallySyncAt || "",
      autoSyncMinutes: normalizeTallyAutoSyncMinutes((db as any).tallyAutoSyncMinutes),
      nextAutoTallySyncAt,
      websiteMaintenance: (db as any).websiteMaintenance === true,
      todayChangesCount: todayChanges.length,
      todayChangesList: todayChanges,
      syncStatsToday: {
        total: todaySyncs.length,
        success: totalSuccessfulSyncs,
        failed: totalFailedSyncs,
        logs: todaySyncs
      }
    });
  });

  // TALLY MANAGE: FORCE ON-DEMAND MASTER SYNC
  app.post("/api/tally/sync-now", requireAuth, requireSupreme, async (req: any, res) => {
    try {
      const db = getDB();
      const requestedRootGroup = normalizeTallyRootGroup(
        req.body?.rootGroup || req.body?.websiteRootGroup || getActiveWebsiteRootGroup()
      );
      const requestedSubgroups = normalizeTallyGroupNames(
        req.body?.subgroups || req.body?.websiteSubgroups || []
      );

      if (requestedSubgroups.length) {
        (db as any).tallyWebsiteRootGroup = requestedRootGroup;
        (db as any).tallyWebsiteSubgroups = requestedSubgroups;
        db.tallyProductCodes = requestedSubgroups.map(websiteGroupKey);
        db.tallyCodeCategories = buildWebsiteGroupCategoryMap(requestedSubgroups);
        clearActiveTallyCodesCache();
        saveDB(db);
      }

      const isOnline = db.tallyConnectivity.status === "online";
      const timestamp = new Date().toISOString();

      if (!isOnline) {
        db.tallySyncLogs.unshift({
          id: "log-" + crypto.randomUUID(),
          timestamp,
          syncType: "Manual On-Demand Sync",
          status: "failed",
          recordsCount: 0,
          message: "Action failed. Target XML Server (" + db.tallyConnectivity.ipAddress + ":" + db.tallyConnectivity.port + ") did not respond."
        });
        db.changeLogs.unshift({
          id: "ch-" + crypto.randomUUID(),
          timestamp,
          action: "TALLY_SYNC_TRIGGERED",
          details: "Admin triggered manual sync. Attempt failed because connection state is offline.",
          user: req.user.email
        });
        saveDB(db);
        return res.status(400).json({ error: "Synchronisation failed. Tally port is currently marked as unreachable." });
      }

      const tallyProducts = await fetchWebsiteProductsFromTally();
      const products = syncTallyProductsIntoLocalDB(tallyProducts);

      const latestDB = getDB();
      latestDB.tallySyncLogs.unshift({
        id: "log-" + crypto.randomUUID(),
        timestamp,
        syncType: "Manual Tally Product Sync",
        status: "success",
        recordsCount: products.length,
        message: `Inventory database aligned with live Tally stock. Validated ${products.length} stock items.`
      });

      latestDB.changeLogs.unshift({
        id: "ch-" + crypto.randomUUID(),
        timestamp,
        action: "TALLY_SYNC_TRIGGERED",
        details: `Admin synced ${products.length} Tally stock profiles. Client names and admin stock overrides were preserved.`,
        user: req.user.email
      });

      saveDB(latestDB);
      res.json({
        success: true,
        count: products.length,
        updatedCount: products.length,
        rootGroup: getActiveWebsiteRootGroup(),
        subgroups: getActiveWebsiteSubgroups(),
        codes: getActiveWebsiteTallyItemCodes(),
      });
    } catch (e: any) {
      res.status(500).json({ error: "Reconstruction error: " + e.message });
    }
  });

  // TALLY MANAGE: TOGGLE MOCK CONNECTION STATUS (ONLINE/OFFLINE CONTROL)
  app.post("/api/tally/toggle-connection", requireAuth, requireSupreme, (req: any, res) => {
    try {
      const db = getDB();
      const current = db.tallyConnectivity.status;
      const nextStatus = current === "online" ? "offline" : "online";
      db.tallyConnectivity.status = nextStatus;

      db.changeLogs.unshift({
        id: "ch-" + crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        action: "TALLY_CONNECTION_CHANGED",
        details: `User toggled simulation port 9000 connector to ${nextStatus.toUpperCase()}`,
        user: req.user.email
      });

      saveDB(db);
      res.json({ success: true, status: nextStatus });
    } catch (e: any) {
      res.status(500).json({ error: "System command failed: " + e.message });
    }
  });

  // TALLY OFFICIAL GATEWAY: DIY XML API LISTENER
  // Accepts native XML documents, updates orders/products, and outputs clean XML envelopes
  app.post("/api/tally-gateway", requireTallyGatewaySecretIfConfigured, express.text({ type: "*/xml", limit: lpdosLimitLabel(MAX_TALLY_XML_BODY_BYTES) }), (req, res) => {
    const rawXml = req.body;
    res.setHeader("Content-Type", "text/xml");

    if (!rawXml) {
      return res.status(400).send(generateTallyResponseXML(false, "NULL", "XML body payload is empty. Ensure Content-Type is text/xml."));
    }

    const parsed = parseTallyXML(rawXml);
    if (!parsed) {
      return res.status(400).send(generateTallyResponseXML(false, "PARSE_FAIL", "Invalid XML layout. Failed to extract SALESORDER envelope schemas."));
    }

    const { reference, items, partyName, amount, narration } = parsed;
    const db = getDB();

    const nonceResult = registerReplayNonce(db as any, "tally-gateway", getReplayHeaderNonce(req), "tally");
    if (!nonceResult.ok) {
      saveDB(db);
      return res.status(409).send(generateTallyResponseXML(false, "REPLAY_BLOCKED", "Replay XML request blocked. Nonce was already used."));
    }

    const replayCheck = checkTallyGatewayReplay(db as any, rawXml, reference);
    if (!replayCheck.ok) {
      saveDB(db);
      return res.status(409).send(generateTallyResponseXML(false, "REPLAY_BLOCKED", "Duplicate XML payload blocked to prevent replay import."));
    }

    // Validate connection state first
    if (db.tallyConnectivity.status === "offline") {
      return res.status(503).send(generateTallyResponseXML(false, "HOST_OFFLINE", "Connection turned off in dashboard. Sync service unavailable."));
    }

    // Process XML Request
    const timestamp = new Date().toISOString();
    const vouchId = "VOUCH-IN-XML-" + crypto.randomBytes(4).toString("hex").toUpperCase();

    // Save Tally Log
    db.tallySyncLogs.unshift({
      id: "log-" + crypto.randomUUID(),
      timestamp,
      syncType: "XML Inbound Import",
      status: "success",
      recordsCount: 1,
      message: `XML API Ingestion: Sales Order Reference ${reference || "N/A"} created via raw POST.`
    });

    db.changeLogs.unshift({
      id: "ch-" + crypto.randomUUID(),
      timestamp,
      action: "TALLY_XML_POST_RECEIVED",
      details: `Raw XML stream parsed. Party: "${partyName}", Value: ₹${amount}, Narration: "${narration}". Imported successfully as Voucher ID: ${vouchId}`,
      user: "Inbound Tally XML Connector API"
    });

    saveDB(db);

    res.send(generateTallyResponseXML(true, vouchId));
  });

  // ==========================================
  // 5. DEV & PRODUCTION ASSETS ROUTING
  // ==========================================
  app.use("/api", (_req, res) => res.status(404).json({ error: "API route not found." }));
  app.use("/api", (_error: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(_error);
    return res.status(500).json({ error: "The store could not complete this request." });
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        watch: {
          // Prevent full browser refresh when backend updates local database/key/backup files.
          ignored: [
            "**/secure_db.json",
            "**/master.key",
            "**/*.backup.ts",
            "**/*.old.ts",
            "**/*.before-*.ts",
            "**/server.before-*.ts",
            "**/App.before-*.tsx",
            "**/index.before-*.css",
          ],
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const httpServer = app.listen(PORT, bindHost, () => {
    console.log(`[SECURE SERVER] Booted successfully on http://localhost:${PORT}`);
    startTallyAutoSyncScheduler();
  });

  // Defend against slow/large-payload DoS by bounding header/body time.
  httpServer.requestTimeout = 15000;
  httpServer.headersTimeout = 10000;
  httpServer.timeout = 20000;
  httpServer.maxHeadersCount = 100;
}

startServer();
