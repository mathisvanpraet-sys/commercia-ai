import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import { mediaLimitsForPlan, quotaSlice } from "@/lib/billing/plan-access";
import { getPlan, type PlanId } from "@/lib/catalog";

export type Mode = "demo" | "live";

export type User = {
  id: string;
  name: string;
  email: string;
  shopName: string;
  passwordHash: string;
  passwordSalt: string;
  plan: PlanId;
  usageMonth: string;
  usageCount: number;
  /** Local-only image quota tracking (Supabase uses usage_media_months). */
  imageUsageMonth?: string;
  imageUsageCount?: number;
  mode: Mode;
  createdAt: string;
  emailVerified?: boolean;
  verificationTokenHash?: string;
  verificationExpires?: string;
  resetTokenHash?: string;
  resetExpires?: string;
};

export type StoredCreation = {
  id: string;
  userId: string;
  tool: string;
  title: string;
  content: string;
  demo: boolean;
  createdAt: string;
};

type Database = {
  users: User[];
  creations: StoredCreation[];
  messages: { id: string; name: string; email: string; message: string; createdAt: string }[];
};

const directory = path.join(process.cwd(), "data");
const databasePath = path.join(directory, "store.json");
const secretPath = path.join(directory, "session-secret");

function ensureDirectory() {
  if (!existsSync(directory)) mkdirSync(directory, { recursive: true });
}

function sessionSecret() {
  ensureDirectory();
  if (!existsSync(secretPath)) {
    writeFileSync(secretPath, randomBytes(32).toString("hex"), { mode: 0o600 });
  }
  return readFileSync(secretPath, "utf8").trim();
}

function emptyDatabase(): Database {
  return { users: [], creations: [], messages: [] };
}

function readDatabase(): Database {
  ensureDirectory();
  if (!existsSync(databasePath)) return emptyDatabase();
  try {
    const parsed = JSON.parse(readFileSync(databasePath, "utf8")) as Database;
    return {
      users: parsed.users ?? [],
      creations: parsed.creations ?? [],
      messages: parsed.messages ?? [],
    };
  } catch {
    return emptyDatabase();
  }
}

function writeDatabase(database: Database) {
  ensureDirectory();
  writeFileSync(databasePath, JSON.stringify(database, null, 2), { mode: 0o600 });
}

function currentMonth() {
  return new Date().toISOString().slice(0, 7);
}

function hashPassword(password: string, salt: string) {
  return scryptSync(password, salt, 32).toString("hex");
}

export function signSession(userId: string) {
  const signature = createHmac("sha256", sessionSecret()).update(userId).digest("hex");
  return `${userId}.${signature}`;
}

export function verifySession(token: string) {
  const [userId, signature] = token.split(".");
  if (!userId || !signature) return null;
  const expected = createHmac("sha256", sessionSecret()).update(userId).digest("hex");
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  return userId;
}

export function localImageUsed(user: User) {
  return user.imageUsageMonth === currentMonth() ? (user.imageUsageCount ?? 0) : 0;
}

export function publicUser(user: User) {
  const limit = getPlan(user.plan).generations;
  const used = user.usageMonth === currentMonth() ? user.usageCount : 0;
  const limits = mediaLimitsForPlan(user.plan);
  const imageUsed = localImageUsed(user);
  return {
    name: user.name,
    email: user.email,
    shopName: user.shopName,
    plan: user.plan,
    mode: user.mode,
    used,
    limit,
    remaining: Math.max(0, limit - used),
    emailVerified: user.emailVerified === true,
    isAdmin: false,
    quotas: {
      text: quotaSlice(used, limit),
      images: quotaSlice(imageUsed, limits.images),
      videos: quotaSlice(0, limits.videos),
    },
  };
}

export function createUser(input: { name: string; email: string; password: string }) {
  const database = readDatabase();
  const email = input.email.trim().toLowerCase();
  if (database.users.some((user) => user.email === email)) {
    return { error: "Un compte existe déjà avec cet e-mail." as const };
  }
  const salt = randomBytes(16).toString("hex");
  const user: User = {
    id: randomUUID(),
    name: input.name.trim(),
    email,
    shopName: "",
    passwordHash: hashPassword(input.password, salt),
    passwordSalt: salt,
    plan: "free",
    usageMonth: currentMonth(),
    usageCount: 0,
    mode: "demo",
    createdAt: new Date().toISOString(),
    emailVerified: false,
  };
  database.users.push(user);
  writeDatabase(database);
  return { user };
}

export function authenticate(email: string, password: string) {
  const database = readDatabase();
  const user = database.users.find((item) => item.email === email.trim().toLowerCase());
  if (!user) return null;
  const hash = hashPassword(password, user.passwordSalt);
  const left = Buffer.from(hash);
  const right = Buffer.from(user.passwordHash);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  return user;
}

export function findUser(id: string) {
  return readDatabase().users.find((user) => user.id === id) ?? null;
}

export function updateUser(
  id: string,
  patch: Partial<Pick<User, "name" | "shopName" | "mode" | "plan">>
) {
  const database = readDatabase();
  const user = database.users.find((item) => item.id === id);
  if (!user) return null;
  if (patch.name) user.name = patch.name.trim();
  if (typeof patch.shopName === "string") user.shopName = patch.shopName.trim();
  if (patch.mode === "demo" || patch.mode === "live") user.mode = patch.mode;
  if (patch.plan === "free" || patch.plan === "premium" || patch.plan === "pro" || patch.plan === "business") {
    user.plan = patch.plan;
  }
  writeDatabase(database);
  return user;
}

export function resetUsage(id: string) {
  const database = readDatabase();
  const user = database.users.find((item) => item.id === id);
  if (!user) return null;
  user.usageMonth = currentMonth();
  user.usageCount = 0;
  writeDatabase(database);
  return user;
}

export function assertQuota(id: string) {
  const database = readDatabase();
  const user = database.users.find((item) => item.id === id);
  if (!user) return { error: "Compte introuvable." as const };
  const used = user.usageMonth === currentMonth() ? user.usageCount : 0;
  const limit = getPlan(user.plan).generations;
  if (used >= limit) {
    return {
      error: `Vous avez utilisé vos ${limit} générations de l'offre ${getPlan(user.plan).name} ce mois-ci.` as const,
    };
  }
  return { user };
}

export function incrementUsage(id: string) {
  const database = readDatabase();
  const user = database.users.find((item) => item.id === id);
  if (!user) return null;
  if (user.usageMonth !== currentMonth()) {
    user.usageMonth = currentMonth();
    user.usageCount = 0;
  }
  user.usageCount += 1;
  writeDatabase(database);
  return user;
}

export function assertImageQuota(id: string) {
  const database = readDatabase();
  const user = database.users.find((item) => item.id === id);
  if (!user) return { error: "Compte introuvable." as const };
  const limits = mediaLimitsForPlan(user.plan);
  const used = localImageUsed(user);
  if (limits.images <= 0) {
    return { error: "Les images ne sont pas incluses dans votre offre actuelle." as const };
  }
  if (used >= limits.images) {
    return {
      error: `Vous avez utilisé vos ${limits.images} images de l'offre ${getPlan(user.plan).name} ce mois-ci.` as const,
    };
  }
  return { user, used, limit: limits.images };
}

export function incrementImageUsage(id: string) {
  const database = readDatabase();
  const user = database.users.find((item) => item.id === id);
  if (!user) return null;
  if (user.imageUsageMonth !== currentMonth()) {
    user.imageUsageMonth = currentMonth();
    user.imageUsageCount = 0;
  }
  user.imageUsageCount = (user.imageUsageCount ?? 0) + 1;
  writeDatabase(database);
  return user;
}

export function addCreation(input: Omit<StoredCreation, "id" | "createdAt">) {
  const database = readDatabase();
  const creation: StoredCreation = {
    ...input,
    id: randomUUID(),
    createdAt: new Date().toISOString(),
  };
  database.creations.unshift(creation);
  database.creations = database.creations.slice(0, 200);
  writeDatabase(database);
  return creation;
}

export function listCreations(userId: string, tool?: string) {
  return readDatabase()
    .creations.filter((creation) => creation.userId === userId && (!tool || creation.tool === tool))
    .slice(0, 40)
    .map(({ userId: _userId, ...creation }) => creation);
}

export function deleteCreation(userId: string, id: string) {
  const database = readDatabase();
  const before = database.creations.length;
  database.creations = database.creations.filter(
    (creation) => !(creation.id === id && creation.userId === userId)
  );
  writeDatabase(database);
  return database.creations.length !== before;
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function issueToken(user: User) {
  const token = randomBytes(32).toString("hex");
  user.verificationTokenHash = hashToken(token);
  user.verificationExpires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  return token;
}

export function prepareVerification(email: string) {
  const database = readDatabase();
  const user = database.users.find((item) => item.email === email.trim().toLowerCase());
  if (!user || user.emailVerified) return null;
  const token = issueToken(user);
  writeDatabase(database);
  return token;
}

export function confirmEmail(token: string) {
  const database = readDatabase();
  const user = database.users.find((item) => item.verificationTokenHash === hashToken(token));
  if (!user || !user.verificationExpires || user.verificationExpires < new Date().toISOString()) return false;
  user.emailVerified = true;
  delete user.verificationTokenHash;
  delete user.verificationExpires;
  writeDatabase(database);
  return true;
}

export function addMessage(input: { name: string; email: string; message: string }) {
  const database = readDatabase();
  database.messages.unshift({
    id: randomUUID(),
    name: input.name.trim(),
    email: input.email.trim(),
    message: input.message.trim(),
    createdAt: new Date().toISOString(),
  });
  database.messages = database.messages.slice(0, 100);
  writeDatabase(database);
}
