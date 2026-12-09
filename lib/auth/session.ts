import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import type { Profile, UserRole } from "@/types";
import { getLocalDatabase, getLocalDbPath } from "@/lib/db";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const SESSION_COOKIE_NAME = "eventhub_session";
const DEFAULT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const PLACEHOLDER_SESSION_SECRET =
  "replace-with-a-long-random-secret-for-local-mode";

export interface SessionPayload {
  userId: string;
  role: UserRole;
  email: string;
  exp: number;
}

export interface AuthContext {
  user: Profile | null;
  mode: "supabase" | "local-sqlite";
}

export class AuthError extends Error {
  statusCode: 401 | 403;

  constructor(message: string, statusCode: 401 | 403) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
  }
}

const globalForSession = globalThis as typeof globalThis & {
  __eventhubLocalSessionSecret?: string;
};

function getSessionSecret(): string {
  const envSecret = process.env.EVENTHUB_SESSION_SECRET?.trim();
  if (
    envSecret &&
    envSecret !== PLACEHOLDER_SESSION_SECRET &&
    envSecret.length >= 16
  ) {
    return envSecret;
  }

  if (globalForSession.__eventhubLocalSessionSecret) {
    return globalForSession.__eventhubLocalSessionSecret;
  }

  const dbPath = getLocalDbPath();
  const secretDir =
    dbPath === ":memory:"
      ? path.join(process.cwd(), ".eventhub-local")
      : path.dirname(dbPath);
  const secretFile = path.join(secretDir, ".session-secret");

  try {
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, "utf8").trim();
      if (existing.length >= 32) {
        globalForSession.__eventhubLocalSessionSecret = existing;
        return existing;
      }
    }

    fs.mkdirSync(secretDir, { recursive: true });
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(secretFile, generated, { mode: 0o600 });
    globalForSession.__eventhubLocalSessionSecret = generated;
    return generated;
  } catch {
    const ephemeral = crypto.randomBytes(32).toString("hex");
    globalForSession.__eventhubLocalSessionSecret = ephemeral;
    return ephemeral;
  }
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(encodedPayload)
    .digest("base64url");
}

/**
 * Creates an HMAC-SHA256 signed session token for local SQLite authentication.
 */
export function createSessionToken(
  payload: Omit<SessionPayload, "exp">,
  ttlSeconds = DEFAULT_SESSION_TTL_SECONDS
): string {
  const fullPayload: SessionPayload = {
    userId: payload.userId,
    role: payload.role,
    email: payload.email,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };

  const encodedPayload = Buffer.from(JSON.stringify(fullPayload), "utf8").toString(
    "base64url"
  );
  const signature = signPayload(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

/**
 * Verifies an HMAC-SHA256 signed session token and returns its payload if valid and unexpired.
 */
export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== "string") {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) {
    return null;
  }

  const expectedSignature = signPayload(encodedPayload);
  const providedBuf = Buffer.from(providedSignature, "utf8");
  const expectedBuf = Buffer.from(expectedSignature, "utf8");

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as Partial<SessionPayload>;

    if (
      !decoded.userId ||
      !decoded.email ||
      !decoded.role ||
      !["attendee", "organizer", "admin"].includes(decoded.role) ||
      typeof decoded.exp !== "number"
    ) {
      return null;
    }

    if (decoded.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }

    return decoded as SessionPayload;
  } catch {
    return null;
  }
}

/**
 * Sets the signed HTTP-only session cookie using Next.js 15 async cookies().
 */
export async function setSessionCookie(
  payload: Omit<SessionPayload, "exp">,
  ttlSeconds = DEFAULT_SESSION_TTL_SECONDS
): Promise<void> {
  const token = createSessionToken(payload, ttlSeconds);
  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: ttlSeconds,
  });
}

/**
 * Clears the local session cookie.
 */
export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

/**
 * Resolves the authenticated user profile and active auth mode ("supabase" or "local-sqlite").
 */
export async function getAuthContext(): Promise<AuthContext> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      const {
        data: { user: authUser },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !authUser) {
        return { user: null, mode: "supabase" };
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", authUser.id)
        .maybeSingle<Profile>();

      if (profileError || !profile) {
        return { user: null, mode: "supabase" };
      }

      return { user: profile, mode: "supabase" };
    } catch {
      return { user: null, mode: "supabase" };
    }
  }

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) {
      return { user: null, mode: "local-sqlite" };
    }

    const session = verifySessionToken(token);
    if (!session) {
      return { user: null, mode: "local-sqlite" };
    }

    const db = getLocalDatabase();
    const profile = db
      .prepare(
        `SELECT id, email, full_name, avatar_url, role, bio, organization_name, created_at, updated_at
         FROM profiles
         WHERE id = ?`
      )
      .get<Profile>(session.userId);

    return { user: profile ?? null, mode: "local-sqlite" };
  } catch {
    return { user: null, mode: "local-sqlite" };
  }
}

/**
 * Returns the currently authenticated user's Profile, or null if unauthenticated.
 */
export async function getCurrentUser(): Promise<Profile | null> {
  const ctx = await getAuthContext();
  return ctx.user;
}

/**
 * Enforces server-side authentication and optional role-based authorization.
 * Throws AuthError(401) if unauthenticated or AuthError(403) if role is disallowed.
 */
export async function requireAuth(
  allowedRoles?: UserRole[]
): Promise<{ user: Profile; mode: "supabase" | "local-sqlite" }> {
  const ctx = await getAuthContext();
  if (!ctx.user) {
    throw new AuthError("Authentication required", 401);
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(ctx.user.role)) {
    throw new AuthError("Insufficient permissions", 403);
  }

  return { user: ctx.user, mode: ctx.mode };
}
