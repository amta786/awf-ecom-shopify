import { defineConfig } from "drizzle-kit";
import * as dotenv from "dotenv";

// 1. Save platform-injected system environment variables first
const systemSqlHost = process.env.SQL_HOST;
const systemSqlDbName = process.env.SQL_DB_NAME;
const systemSqlUser = process.env.SQL_USER;
const systemSqlPassword = process.env.SQL_PASSWORD;
const systemSqlPort = process.env.SQL_PORT;
const systemSqlAdminUser = process.env.SQL_ADMIN_USER;
const systemSqlAdminPassword = process.env.SQL_ADMIN_PASSWORD;

// 2. Load .env file
dotenv.config({ override: !process.env.VERCEL });

// 3. Determine if we should use DATABASE_URL, Supabase, or fall back to system Cloud SQL
const splitPgHost =
  process.env.POSTGRES_HOST ||
  process.env.PGHOST ||
  process.env.PGHOST_UNPOOLED;
let sqlHost =
  (process.env.SQL_HOST && process.env.SQL_HOST !== systemSqlHost ? process.env.SQL_HOST : undefined) ||
  (splitPgHost && splitPgHost !== systemSqlHost ? splitPgHost : undefined);
const rawUrlCandidate =
  process.env.DATABASE_URL ||
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.POSTGRES_URL ||
  process.env.NEON_DATABASE_URL ||
  process.env.NEON_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  process.env.POSTGRES_URL_NO_SSL ||
  process.env.POSTGRES_PRISMA_URL ||
  '';
const databaseUrl = rawUrlCandidate.trim().replace(/^psql\s+/i, '').replace(/^['"]|['"]$/g, '').trim();
const supabaseUrl = process.env.SUPABASE_URL;

let sqlDbName =
  process.env.SUPABASE_DB_NAME ||
  process.env.POSTGRES_DATABASE ||
  process.env.PGDATABASE ||
  (process.env.SQL_DB_NAME && process.env.SQL_DB_NAME !== systemSqlDbName ? process.env.SQL_DB_NAME : undefined) ||
  "postgres";
let user =
  process.env.SUPABASE_DB_USER ||
  process.env.POSTGRES_USER ||
  process.env.PGUSER ||
  (process.env.SQL_USER && process.env.SQL_USER !== systemSqlUser ? process.env.SQL_USER : undefined) ||
  "postgres";
let password =
  process.env.SUPABASE_DB_PASSWORD ||
  process.env.POSTGRES_PASSWORD ||
  process.env.PGPASSWORD ||
  (process.env.SQL_PASSWORD && process.env.SQL_PASSWORD !== systemSqlPassword ? process.env.SQL_PASSWORD : undefined) ||
  process.env.SQL_ADMIN_PASSWORD;
let port = process.env.SUPABASE_DB_PORT
  ? parseInt(process.env.SUPABASE_DB_PORT, 10)
  : process.env.PGPORT
    ? parseInt(process.env.PGPORT, 10)
    : process.env.SQL_PORT && process.env.SQL_PORT !== systemSqlPort
      ? parseInt(process.env.SQL_PORT, 10)
      : 5432;

if (databaseUrl !== '') {
  try {
    const parsed = new URL(databaseUrl);
    sqlHost = parsed.hostname;
    if (parsed.port) port = parseInt(parsed.port, 10);
    if (parsed.username) user = decodeURIComponent(parsed.username);
    if (parsed.password) password = decodeURIComponent(parsed.password);
    if (parsed.pathname && parsed.pathname.length > 1) sqlDbName = parsed.pathname.substring(1);
  } catch (e) {
    console.error('Error parsing DATABASE_URL in drizzle.config.ts:', e);
  }
} else if (!sqlHost && supabaseUrl) {
  const cleanedUrl = supabaseUrl.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (cleanedUrl.includes('supabase')) {
    const projectRef = cleanedUrl.replace(/\.supabase\.co$/, '').replace(/^(api\.|app\.|db\.)?/, '');
    sqlHost = `db.${projectRef}.supabase.co`;
  } else {
    sqlHost = cleanedUrl;
  }
} else if (!sqlHost) {
  sqlHost = systemSqlHost;
  sqlDbName = systemSqlDbName || sqlDbName;
  user = systemSqlAdminUser || systemSqlUser || user;
  password = systemSqlAdminPassword || systemSqlPassword || password;
  port = systemSqlPort ? parseInt(systemSqlPort, 10) : port;
}

const isSupabase = Boolean(
  (sqlHost && sqlHost.includes("supabase")) || 
  (databaseUrl && databaseUrl.includes("supabase")) || 
  (!databaseUrl && supabaseUrl)
);
const hasSupabasePassword = Boolean(password && password.trim() !== "");

if (isSupabase && !hasSupabasePassword) {
  console.warn("\n[Supabase Warning] SUPABASE_DB_PASSWORD is not set or empty in .env. Falling back to Google Cloud SQL.\n");
  sqlHost = systemSqlHost;
  sqlDbName = systemSqlDbName;
  user = systemSqlAdminUser || systemSqlUser;
  password = systemSqlAdminPassword || systemSqlPassword;
  port = systemSqlPort ? parseInt(systemSqlPort, 10) : 5432;
}

if (!sqlHost) {
  throw new Error("SQL_HOST must be set in environment variables.");
}
if (!sqlDbName) {
  throw new Error("SQL_DB_NAME must be set in environment variables.");
}
if (!user) {
  throw new Error("SQL_ADMIN_USER must be set in environment variables.");
}
if (!password) {
  throw new Error("SQL_ADMIN_PASSWORD must be set in environment variables.");
}

const isLocalDbHost = !sqlHost || sqlHost.startsWith('/') || sqlHost === 'localhost' || sqlHost === '127.0.0.1';
const useExternalSsl = (isSupabase && hasSupabasePassword) || (!isLocalDbHost && (Boolean(databaseUrl) || sqlHost.includes('neon.tech') || sqlHost.includes('layerbase') || process.env.SQL_SSL === 'true'));

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle", // Output directory for migrations.
  dialect: "postgresql",
  schemaFilter: ["public"],
  dbCredentials: {
    host: sqlHost,
    user: user,
    password: password,
    database: sqlDbName,
    port,
    ssl: useExternalSsl ? { rejectUnauthorized: false } : false,
  },
  verbose: true,
});
