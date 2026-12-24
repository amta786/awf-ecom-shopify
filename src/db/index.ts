const stripQuotes = (val?: string): string => {
  if (!val) return '';
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
};

// First, preserve the platform-injected environment variables before we load .env overrides
const systemSqlHost = stripQuotes(process.env.SQL_HOST);
const systemSqlUser = stripQuotes(process.env.SQL_USER);
const systemSqlPassword = stripQuotes(process.env.SQL_PASSWORD);
const systemSqlDbName = stripQuotes(process.env.SQL_DB_NAME);
const systemSqlPort = stripQuotes(process.env.SQL_PORT);

const cleanDatabaseUrlInput = (val?: string): string => {
  let s = stripQuotes(val);
  if (!s) return '';
  if (/^psql\s+/i.test(s)) {
    s = stripQuotes(s.replace(/^psql\s+/i, ''));
  }
  return s;
};

import dotenv from 'dotenv';
import dns from 'dns/promises';

const isServerlessEnv = (): boolean =>
  Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.VERCEL_URL ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      (globalThis as any).__APEX_SERVERLESS__
  );

if (!isServerlessEnv()) {
  dotenv.config({ override: true, quiet: true });
}

import { drizzle } from 'drizzle-orm/node-postgres';
import pkg from 'pg';
import * as schema from './schema';

const { Pool } = pkg;

let activePool: any = null;
let primaryPool: any = null;
let backupPool: any = null;
let isPrimaryFailed = false;
let lastPrimaryError: string | null = null;
let initialized = false;
let primaryProbePromise: Promise<void> | null = null;

let activeDbMeta = {
  primaryHost: '' as string,
  primaryDatabase: '' as string,
  primaryPort: 5432,
  primarySsl: false,
  isPrimaryConfigured: false,
};

const safeDecodeURIComponent = (str: string): string => {
  try {
    return decodeURIComponent(str);
  } catch {
    return str;
  }
};

export interface ParsedDatabaseUrl {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  sslMode: string | null;
}

/**
 * Safely parse postgres:// or postgresql:// URLs even when passwords contain
 * unencoded '@' or ':' characters or surrounding quotes.
 */
export const parseDatabaseUrl = (rawUrl: string): ParsedDatabaseUrl | null => {
  const cleaned = stripQuotes(rawUrl);
  if (!cleaned) return null;

  const schemeMatch = cleaned.match(/^postgres(?:ql)?:\/\/(.*)$/i);
  if (!schemeMatch) {
    try {
      const parsed = new URL(cleaned);
      const sslMode = parsed.searchParams.get('sslmode');
      return {
        host: parsed.hostname,
        port: parsed.port ? parseInt(parsed.port, 10) : 5432,
        user: parsed.username ? safeDecodeURIComponent(parsed.username) : 'postgres',
        password: parsed.password ? safeDecodeURIComponent(parsed.password) : '',
        database: parsed.pathname && parsed.pathname.length > 1 ? safeDecodeURIComponent(parsed.pathname.slice(1)) : 'postgres',
        sslMode,
      };
    } catch {
      return null;
    }
  }

  let rest = schemeMatch[1];
  let sslMode: string | null = null;

  const queryIdx = rest.indexOf('?');
  if (queryIdx !== -1) {
    const queryStr = rest.slice(queryIdx + 1);
    rest = rest.slice(0, queryIdx);
    const params = new URLSearchParams(queryStr);
    sslMode = params.get('sslmode');
  }

  const slashIdx = rest.indexOf('/');
  const authority = slashIdx !== -1 ? rest.slice(0, slashIdx) : rest;
  const dbPart = slashIdx !== -1 ? rest.slice(slashIdx + 1) : '';
  const database = dbPart ? safeDecodeURIComponent(dbPart.split('/')[0]) : 'postgres';

  let user = 'postgres';
  let password = '';
  let hostPort = authority;

  const atIdx = authority.lastIndexOf('@');
  if (atIdx !== -1) {
    const userInfo = authority.slice(0, atIdx);
    hostPort = authority.slice(atIdx + 1);
    const colonIdx = userInfo.indexOf(':');
    if (colonIdx !== -1) {
      user = safeDecodeURIComponent(userInfo.slice(0, colonIdx));
      password = safeDecodeURIComponent(userInfo.slice(colonIdx + 1));
    } else {
      user = safeDecodeURIComponent(userInfo);
    }
  }

  let host = hostPort;
  let port = 5432;
  if (hostPort.startsWith('[')) {
    const closeBracket = hostPort.indexOf(']');
    if (closeBracket !== -1) {
      host = hostPort.slice(1, closeBracket);
      const afterBracket = hostPort.slice(closeBracket + 1);
      if (afterBracket.startsWith(':')) {
        const parsedPort = parseInt(afterBracket.slice(1), 10);
        if (!Number.isNaN(parsedPort)) port = parsedPort;
      }
    }
  } else {
    const lastColon = hostPort.lastIndexOf(':');
    if (lastColon !== -1) {
      host = hostPort.slice(0, lastColon);
      const parsedPort = parseInt(hostPort.slice(lastColon + 1), 10);
      if (!Number.isNaN(parsedPort)) port = parsedPort;
    }
  }

  if (!host.trim()) return null;
  return { host: host.trim(), port, user, password, database, sslMode };
};

// Initialize both pools (primary/custom and backup/platform)
export const initPools = () => {
  if (initialized) return;
  initialized = true;

  // 1. Create the backup pool (the platform-injected Cloud SQL database, or remote SQL_HOST if overridden in Secrets)
  if (systemSqlHost) {
    const isUnixSocket = systemSqlHost.startsWith('/');
    const isLocalSystemHost =
      isUnixSocket ||
      systemSqlHost === 'localhost' ||
      systemSqlHost === '127.0.0.1';
    const backupSsl =
      !isLocalSystemHost && stripQuotes(process.env.SQL_SSL).toLowerCase() !== 'false';
    const port = isUnixSocket
      ? 5432
      : (systemSqlPort ? parseInt(systemSqlPort, 10) : 5432);

    const serverless = isServerlessEnv();
    const connTimeout = serverless ? 10000 : 15000;
    backupPool = new Pool({
      host: systemSqlHost,
      user: systemSqlUser,
      password: systemSqlPassword,
      database: systemSqlDbName,
      port,
      ssl: backupSsl ? { rejectUnauthorized: false } : false,
      connectionTimeoutMillis: connTimeout,
      idleTimeoutMillis: serverless ? 5000 : 20000,
      max: serverless ? 3 : 10,
      ...(serverless ? { allowExitOnIdle: true } : {}),
    });

    backupPool.on('error', (err: any) => {
      console.info('[PostgreSQL] Backup Pool idle client notice (recovering):', err?.message || err);
    });
  }

  // 2. Create the primary pool if DATABASE_URL (or Vercel/Neon POSTGRES_URL aliases), explicit custom SQL_HOST, or SUPABASE_URL is provided
  const rawSqlHost = stripQuotes(process.env.SQL_HOST);
  const splitPgHost =
    stripQuotes(process.env.POSTGRES_HOST) ||
    stripQuotes(process.env.PGHOST) ||
    stripQuotes(process.env.PGHOST_UNPOOLED);
  const hasExplicitCustomSqlHost = Boolean(rawSqlHost && rawSqlHost !== systemSqlHost);
  let customHost = hasExplicitCustomSqlHost ? rawSqlHost : (splitPgHost && splitPgHost !== systemSqlHost ? splitPgHost : '');

  const rawDatabaseUrl =
    cleanDatabaseUrlInput(process.env.DATABASE_URL) ||
    cleanDatabaseUrlInput(process.env.DATABASE_URL_UNPOOLED) ||
    cleanDatabaseUrlInput(process.env.POSTGRES_URL) ||
    cleanDatabaseUrlInput(process.env.NEON_DATABASE_URL) ||
    cleanDatabaseUrlInput(process.env.NEON_URL) ||
    cleanDatabaseUrlInput(process.env.POSTGRES_URL_NON_POOLING) ||
    cleanDatabaseUrlInput(process.env.POSTGRES_URL_NO_SSL) ||
    cleanDatabaseUrlInput(process.env.POSTGRES_PRISMA_URL);
  const rawSupabaseUrl = stripQuotes(process.env.SUPABASE_URL);
  const databaseUrl = rawDatabaseUrl.includes('wyvqkawspjbswrznikoe') ? '' : rawDatabaseUrl;
  const supabaseUrl = rawSupabaseUrl.includes('wyvqkawspjbswrznikoe') ? '' : rawSupabaseUrl;

  const explicitSqlUser = stripQuotes(process.env.SQL_USER);
  const explicitSqlPassword = stripQuotes(process.env.SQL_PASSWORD);
  const explicitSqlDbName = stripQuotes(process.env.SQL_DB_NAME);
  const explicitSqlPort = stripQuotes(process.env.SQL_PORT);

  let dbUser =
    stripQuotes(process.env.SUPABASE_DB_USER) ||
    stripQuotes(process.env.POSTGRES_USER) ||
    stripQuotes(process.env.PGUSER) ||
    (explicitSqlUser && explicitSqlUser !== systemSqlUser ? explicitSqlUser : '') ||
    stripQuotes(process.env.SQL_ADMIN_USER) ||
    'postgres';
  let dbPassword =
    stripQuotes(process.env.SUPABASE_DB_PASSWORD) ||
    stripQuotes(process.env.POSTGRES_PASSWORD) ||
    stripQuotes(process.env.PGPASSWORD) ||
    (explicitSqlPassword && explicitSqlPassword !== systemSqlPassword ? explicitSqlPassword : '') ||
    stripQuotes(process.env.SQL_ADMIN_PASSWORD) ||
    '';
  let dbName =
    stripQuotes(process.env.SUPABASE_DB_NAME) ||
    stripQuotes(process.env.POSTGRES_DATABASE) ||
    stripQuotes(process.env.PGDATABASE) ||
    (explicitSqlDbName && explicitSqlDbName !== systemSqlDbName ? explicitSqlDbName : '') ||
    'postgres';
  let dbPort = process.env.SUPABASE_DB_PORT
    ? parseInt(stripQuotes(process.env.SUPABASE_DB_PORT), 10)
    : process.env.PGPORT
      ? parseInt(stripQuotes(process.env.PGPORT), 10)
      : explicitSqlPort && explicitSqlPort !== systemSqlPort
        ? parseInt(explicitSqlPort, 10)
        : 5432;
  let urlSslMode: string | null = null;

  if (databaseUrl !== '') {
    const parsed = parseDatabaseUrl(databaseUrl);
    if (parsed) {
      customHost = parsed.host;
      dbPort = parsed.port || dbPort;
      if (parsed.user) dbUser = parsed.user;
      if (parsed.password) dbPassword = parsed.password;
      if (parsed.database) dbName = parsed.database;
      urlSslMode = parsed.sslMode;
    } else {
      console.error('[PostgreSQL] Error parsing DATABASE_URL');
    }
  } else if (!customHost && supabaseUrl) {
    const cleanedUrl = supabaseUrl.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (cleanedUrl.includes('supabase')) {
      const projectRef = cleanedUrl.replace(/\.supabase\.co$/, '').replace(/^(api\.|app\.|db\.)?/, '');
      customHost = `db.${projectRef}.supabase.co`;
    } else {
      customHost = cleanedUrl;
    }
  }

  const isInvalidHost = !customHost || !customHost.trim();
  const isSupabase = Boolean(
    !isInvalidHost &&
      (customHost.includes('supabase') || databaseUrl.includes('supabase') || (databaseUrl === '' && Boolean(supabaseUrl)))
  );
  const hasSupabasePassword = Boolean(dbPassword && dbPassword.trim() !== '');

  const isLocalHost =
    customHost.startsWith('/') ||
    customHost === 'localhost' ||
    customHost === '127.0.0.1';

  const explicitSslDisable =
    urlSslMode === 'disable' ||
    stripQuotes(process.env.SQL_SSL).toLowerCase() === 'false';

  const useSsl =
    !explicitSslDisable &&
    (isSupabase ||
      ['require', 'prefer', 'verify-ca', 'verify-full', 'no-verify'].includes(urlSslMode || '') ||
      stripQuotes(process.env.SQL_SSL).toLowerCase() === 'true' ||
      (!isLocalHost && Boolean(customHost)));

  const hasPrimary = Boolean(
    !isInvalidHost &&
      (databaseUrl !== '' ||
        !backupPool ||
        customHost !== systemSqlHost ||
        (dbName !== systemSqlDbName && Boolean(dbName)))
  );

  const isPlaceholderPassword =
    !dbPassword ||
    /^\[?YOUR[-_ ]?(DATABASE[-_ ]?)?PASSWORD\]?$/i.test(dbPassword.trim()) ||
    /^(PLACEHOLDER|REPLACE_ME)$/i.test(dbPassword.trim());

  if (hasPrimary) {
    if (isSupabase && (!hasSupabasePassword || isPlaceholderPassword)) {
      lastPrimaryError = isPlaceholderPassword
        ? 'Replace [YOUR-DATABASE-PASSWORD] in DATABASE_URL with your actual Supabase database password.'
        : 'Supabase database password is not set in runtime environment variables';
      console.warn(`[Supabase Setup] ${lastPrimaryError}. Falling back to platform-provided Google Cloud SQL database.`);
      activePool = backupPool;
      return;
    }

    activeDbMeta = {
      primaryHost: customHost,
      primaryDatabase: dbName,
      primaryPort: dbPort,
      primarySsl: useSsl,
      isPrimaryConfigured: true,
    };

    const serverless = isServerlessEnv();
    const isNeonHost = customHost.includes('neon.tech');
    const primaryConnTimeout = isNeonHost ? 20000 : (serverless ? 12000 : 15000);
    primaryPool = new Pool({
      host: customHost,
      user: dbUser,
      password: dbPassword,
      database: dbName,
      port: dbPort,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
      connectionTimeoutMillis: primaryConnTimeout,
      idleTimeoutMillis: serverless ? 5000 : 20000,
      max: serverless ? 3 : 10,
      ...(serverless ? { allowExitOnIdle: true } : {}),
    });

    primaryPool.on('error', (err: any) => {
      const msg = err?.message || String(err);
      if (isTransientConnectionReset(err)) {
        console.info(`[PostgreSQL] Primary idle client reset (${activeDbMeta.primaryHost}), next query will reconnect:`, msg);
        return;
      }
      lastPrimaryError = formatPrimaryError(err);
      if (!isNeonHost && isPrimaryConnectionFailure(err) && !isPrimaryFailed && backupPool) {
        isPrimaryFailed = true;
        activePool = backupPool;
        console.info(`[PostgreSQL] Primary pool unavailable (${activeDbMeta.primaryHost}): ${lastPrimaryError}; using built-in Cloud SQL database.`);
      }
    });

    activePool = primaryPool;
  } else {
    activePool = backupPool;
  }
};

function formatPrimaryError(err: any): string {
  const code = err?.code || err?.cause?.code || '';
  const msg = String(err?.message || err || 'Unknown PostgreSQL connection error');
  const host = activeDbMeta.primaryHost || '';
  if (
    host.includes('.supabase.co') &&
    host.startsWith('db.') &&
    (code === 'ENETUNREACH' || code === 'ENOTFOUND' || code === 'EAI_AGAIN' || msg.includes('ENETUNREACH'))
  ) {
    return `${msg} — Note: Direct Supabase host (${host}) is IPv6-only. From IPv4 hosts like Vercel, use the Supabase Session Pooler connection string (aws-0-<region>.pooler.supabase.com:5432) in DATABASE_URL.`;
  }
  return msg;
}

function isTransientConnectionReset(err: any): boolean {
  const code = String(err?.code || err?.cause?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  if (['ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'EAI_AGAIN', '57P01', '57P02', '57P03'].includes(code)) {
    return true;
  }
  return (
    msg.includes('connection terminated unexpectedly') ||
    msg.includes('connection ended unexpectedly') ||
    msg.includes('connection terminated') ||
    msg.includes('timeout expired') ||
    msg.includes('connection timeout') ||
    msg.includes('client has encountered a connection error') ||
    msg.includes('server closed the connection unexpectedly')
  );
}

function isPrimaryConnectionFailure(err: any): boolean {
  const code = String(err?.code || err?.cause?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  // Deterministic/permanent network or auth failures
  if (['ENOTFOUND', 'ENETUNREACH', 'ECONNREFUSED', '28P01', '28000', '3D000'].includes(code)) {
    return true;
  }
  if (
    msg.includes('password authentication failed') ||
    msg.includes('getaddrinfo') ||
    msg.includes('enetunreach') ||
    msg.includes('econnrefused') ||
    msg.includes('no pg_hba.conf')
  ) {
    return true;
  }
  return false;
}

const probePrimaryHostIfNeeded = async (): Promise<void> => {
  initPools();
  if (!primaryPool || isPrimaryFailed || !backupPool) return;
  if (!primaryProbePromise) {
    primaryProbePromise = (async () => {
      const host = activeDbMeta.primaryHost;
      if (!host || host.startsWith('/') || host.includes('neon.tech')) return;
      try {
        await dns.lookup(host);
      } catch (lookupErr: any) {
        if (lookupErr?.code === 'EAI_AGAIN') {
          await new Promise(resolve => setTimeout(resolve, 350));
          try {
            await dns.lookup(host);
            return;
          } catch {}
        }
        lastPrimaryError = `Host ${host} could not be resolved`;
        isPrimaryFailed = true;
        activePool = backupPool;
        console.info(`[PostgreSQL] Configured primary host (${host}) could not be resolved; using built-in Cloud SQL database.`);
        try {
          await primaryPool.end();
        } catch {}
      }
    })();
  }
  await primaryProbePromise;
};

export const getActiveDatabaseInfo = () => {
  initPools();
  const usingPrimary = Boolean(primaryPool && activePool === primaryPool && !isPrimaryFailed);
  return {
    activeTarget: usingPrimary ? 'primary' : backupPool ? 'backup' : 'none',
    isPrimaryConfigured: activeDbMeta.isPrimaryConfigured,
    isPrimaryFailed,
    lastPrimaryError,
    host: usingPrimary
      ? activeDbMeta.primaryHost
      : systemSqlHost
        ? (systemSqlHost.startsWith('/') ? 'Google Cloud SQL (Unix Socket)' : systemSqlHost)
        : 'none',
    database: usingPrimary ? activeDbMeta.primaryDatabase : (systemSqlDbName || 'unknown'),
    port: usingPrimary ? activeDbMeta.primaryPort : (systemSqlPort ? parseInt(systemSqlPort, 10) : 5432),
    sslEnabled: usingPrimary
      ? activeDbMeta.primarySsl
      : Boolean(
          systemSqlHost &&
            !systemSqlHost.startsWith('/') &&
            systemSqlHost !== 'localhost' &&
            systemSqlHost !== '127.0.0.1' &&
            stripQuotes(process.env.SQL_SSL).toLowerCase() !== 'false'
        ),
  };
};

export const isDatabaseConfigured = (): boolean => {
  initPools();
  return Boolean(activePool || backupPool);
};

// Create a Proxy that transparently delegates all calls to the active pool.
export const poolProxy = new Proxy(Object.create(Pool.prototype) as Record<string | symbol, any>, {
  get(target, prop, receiver) {
    if (prop === 'constructor') {
      return Pool;
    }

    initPools();
    const currentPool = activePool || backupPool;

    if (prop === 'query') {
      return async (...args: any[]) => {
        await probePrimaryHostIfNeeded();
        const pool = activePool || backupPool;
        if (!pool) {
          throw new Error('PostgreSQL database is not configured');
        }
        if (pool === primaryPool && !isPrimaryFailed) {
          try {
            return await pool.query(...args);
          } catch (err: any) {
            if (isTransientConnectionReset(err)) {
              try {
                await new Promise(resolve => setTimeout(resolve, 250));
                return await pool.query(...args);
              } catch (retryErr: any) {
                err = retryErr;
              }
            }
            const isNeonPrimary = activeDbMeta.primaryHost.includes('neon.tech');
            if (!isPrimaryConnectionFailure(err) || isNeonPrimary) {
              lastPrimaryError = formatPrimaryError(err);
              throw err;
            }
            lastPrimaryError = formatPrimaryError(err);
            if (!backupPool) {
              throw new Error(lastPrimaryError);
            }
            isPrimaryFailed = true;
            activePool = backupPool;
            console.info(`[PostgreSQL] Primary host unreachable (${activeDbMeta.primaryHost}): ${lastPrimaryError}; switched to built-in Cloud SQL database.`);
            return await backupPool.query(...args);
          }
        }
        try {
          return await pool.query(...args);
        } catch (queryErr: any) {
          if (backupPool && (queryErr?.code === 'EPIPE' || queryErr?.message?.includes('EPIPE') || queryErr?.message?.includes('closed'))) {
            console.info('[PostgreSQL] Reconnecting query via built-in Cloud SQL database.');
            isPrimaryFailed = true;
            activePool = backupPool;
            return await backupPool.query(...args);
          }
          if ((queryErr?.code === 'ENOENT' || queryErr?.code === 'ECONNREFUSED') && systemSqlHost.startsWith('/') && !process.env.VERCEL) {
            await new Promise(resolve => setTimeout(resolve, 400));
            return await pool.query(...args);
          }
          throw queryErr;
        }
      };
    }

    if (prop === 'connect') {
      return async (...args: any[]) => {
        await probePrimaryHostIfNeeded();
        const pool = activePool || backupPool;
        if (!pool) {
          throw new Error('PostgreSQL database is not configured');
        }
        if (pool === primaryPool && !isPrimaryFailed) {
          try {
            const client = await pool.connect(...args);
            client.on('error', (e: any) => {
              console.info('[PostgreSQL] Primary client notice:', e.message || e);
            });
            return client;
          } catch (err: any) {
            if (isTransientConnectionReset(err)) {
              try {
                await new Promise(resolve => setTimeout(resolve, 250));
                const retryClient = await pool.connect(...args);
                retryClient.on('error', (e: any) => {
                  console.info('[PostgreSQL] Primary client notice:', e.message || e);
                });
                return retryClient;
              } catch (retryErr: any) {
                err = retryErr;
              }
            }
            const isNeonPrimary = activeDbMeta.primaryHost.includes('neon.tech');
            if (!isPrimaryConnectionFailure(err) || isNeonPrimary) {
              lastPrimaryError = formatPrimaryError(err);
              throw err;
            }
            lastPrimaryError = formatPrimaryError(err);
            if (!backupPool) {
              throw new Error(lastPrimaryError);
            }
            isPrimaryFailed = true;
            activePool = backupPool;
            console.info(`[PostgreSQL] Primary host unreachable (${activeDbMeta.primaryHost}): ${lastPrimaryError}; switched to built-in Cloud SQL database.`);
            const bClient = await backupPool.connect(...args);
            bClient.on('error', (e: any) => {
              console.info('[PostgreSQL] Cloud SQL client notice:', e.message || e);
            });
            return bClient;
          }
        }
        try {
          const client = await pool.connect(...args);
          client.on('error', (e: any) => {
            console.info('[PostgreSQL] Pool client notice:', e.message || e);
          });
          return client;
        } catch (connErr: any) {
          if (backupPool && pool !== backupPool) {
            isPrimaryFailed = true;
            activePool = backupPool;
            const bClient = await backupPool.connect(...args);
            bClient.on('error', (e: any) => {
              console.info('[PostgreSQL] Cloud SQL client notice:', e.message || e);
            });
            return bClient;
          }
          if ((connErr?.code === 'ENOENT' || connErr?.code === 'ECONNREFUSED') && systemSqlHost.startsWith('/') && !process.env.VERCEL) {
            await new Promise(resolve => setTimeout(resolve, 400));
            const retryClient = await pool.connect(...args);
            retryClient.on('error', (e: any) => {
              console.info('[PostgreSQL] Pool client notice:', e.message || e);
            });
            return retryClient;
          }
          throw connErr;
        }
      };
    }

    if (!currentPool) {
      return Reflect.get(target, prop, receiver);
    }

    const value = Reflect.get(currentPool, prop, receiver);
    if (typeof value === 'function') {
      return value.bind(currentPool);
    }
    return value;
  },
  getPrototypeOf() {
    initPools();
    const currentPool = activePool || backupPool;
    return currentPool ? Object.getPrototypeOf(currentPool) : Pool.prototype;
  },
});

// Backward compatibility: export a createPool function that returns our proxy pool
export const createPool = () => poolProxy;

// Initialize Drizzle with the proxy pool and schema
export const db = drizzle({ client: poolProxy as any, schema });

let schemaEnsurePromise: Promise<boolean> | null = null;
let schemaEnsuredOk = false;
let lastSchemaFailureAt = 0;
const SCHEMA_FAILURE_COOLDOWN_MS = 3000;

// Auto-initialize schema for primary database / Supabase / Backup Pool
export const ensureDatabaseSchema = async (force: boolean = false): Promise<boolean> => {
  if (!force && schemaEnsuredOk) return true;
  if (!force && lastSchemaFailureAt && Date.now() - lastSchemaFailureAt < SCHEMA_FAILURE_COOLDOWN_MS) {
    return false;
  }
  if (schemaEnsurePromise) return schemaEnsurePromise;

  schemaEnsurePromise = (async (): Promise<boolean> => {
    let ddlPool = poolProxy as any;
    let isTempAdminPool = false;
    try {
      initPools();
      if (!activePool && !backupPool) {
        return false;
      }
      await probePrimaryHostIfNeeded();

      // Attempt with admin credentials only when operating on the platform backup database
      const usingPrimary = Boolean(primaryPool && activePool === primaryPool && !isPrimaryFailed);
      if (!usingPrimary && systemSqlHost && process.env.SQL_ADMIN_USER && process.env.SQL_ADMIN_PASSWORD) {
        try {
          const isUnixSocket = systemSqlHost.startsWith('/');
          ddlPool = new Pool({
            host: systemSqlHost,
            user: process.env.SQL_ADMIN_USER,
            password: process.env.SQL_ADMIN_PASSWORD,
            database: systemSqlDbName,
            port: isUnixSocket ? 5432 : (systemSqlPort ? parseInt(systemSqlPort, 10) : 5432),
            connectionTimeoutMillis: process.env.VERCEL ? 9000 : 12000,
          });
          isTempAdminPool = true;
        } catch {
          ddlPool = poolProxy as any;
        }
      }

      const existingTables = new Set<string>();
      const existingColumns = new Map<string, Set<string>>();
      try {
        const res = await ddlPool.query(
          "SELECT t.table_name, c.column_name FROM information_schema.tables t LEFT JOIN information_schema.columns c ON t.table_schema = c.table_schema AND t.table_name = c.table_name WHERE t.table_schema = 'public'"
        );
        for (const r of res.rows || []) {
          if (r.table_name) {
            existingTables.add(r.table_name);
            if (!existingColumns.has(r.table_name)) {
              existingColumns.set(r.table_name, new Set<string>());
            }
            if (r.column_name) {
              existingColumns.get(r.table_name)!.add(r.column_name);
            }
          }
        }
      } catch (e: any) {
        lastSchemaFailureAt = Date.now();
        console.info('[PostgreSQL] Schema probe skipped (database unreachable or auth pending):', e?.message || e);
        return false;
      }

      const createStatements: Record<string, string> = {
        users: `CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password TEXT DEFAULT 'customer123',
          role TEXT NOT NULL DEFAULT 'customer',
          avatar TEXT,
          phone TEXT,
          addresses TEXT,
          total_spent DOUBLE PRECISION NOT NULL DEFAULT 0,
          total_earned DOUBLE PRECISION NOT NULL DEFAULT 0,
          loyalty_tier TEXT NOT NULL DEFAULT 'Bronze',
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );`,
        products: `CREATE TABLE IF NOT EXISTS products (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL,
          images TEXT NOT NULL,
          price DOUBLE PRECISION NOT NULL,
          discount DOUBLE PRECISION NOT NULL DEFAULT 0,
          category TEXT NOT NULL,
          brand TEXT NOT NULL,
          sku TEXT NOT NULL,
          stock INTEGER NOT NULL,
          rating DOUBLE PRECISION NOT NULL DEFAULT 0,
          reviews_count INTEGER NOT NULL DEFAULT 0,
          tags TEXT,
          specifications TEXT,
          variants TEXT,
          shipping_info TEXT,
          seller_id TEXT,
          video_url TEXT,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );`,
        product_media: `CREATE TABLE IF NOT EXISTS product_media (
          id TEXT PRIMARY KEY,
          product_id TEXT NOT NULL,
          media_type TEXT NOT NULL,
          file_name TEXT NOT NULL,
          media_url TEXT NOT NULL,
          thumbnail_url TEXT,
          display_order INTEGER NOT NULL DEFAULT 0,
          is_primary BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );`,
        orders: `CREATE TABLE IF NOT EXISTS orders (
          id TEXT PRIMARY KEY,
          user_id TEXT,
          guest_email TEXT,
          currency TEXT NOT NULL DEFAULT 'USD',
          items TEXT NOT NULL,
          shipping_address TEXT NOT NULL,
          billing_address TEXT NOT NULL,
          payment_method TEXT NOT NULL,
          payment_status TEXT NOT NULL,
          order_status TEXT NOT NULL,
          coupon_applied TEXT,
          discount_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
          tax_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
          shipping_cost DOUBLE PRECISION NOT NULL DEFAULT 0,
          total_amount DOUBLE PRECISION NOT NULL,
          stock_deducted BOOLEAN NOT NULL DEFAULT TRUE,
          gateway_order_id TEXT,
          payment_mode TEXT DEFAULT 'sandbox',
          transaction_id TEXT,
          shipping_carrier TEXT,
          shipping_service TEXT,
          shipping_label_url TEXT,
          shipping_track_url TEXT,
          envia_shipment_id TEXT,
          tracking_number TEXT,
          tracking_carrier TEXT,
          tracking_history TEXT,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );`,
        payments: `CREATE TABLE IF NOT EXISTS payments (
          id TEXT PRIMARY KEY,
          order_id TEXT NOT NULL,
          buyer_id TEXT,
          seller_id TEXT,
          amount DOUBLE PRECISION NOT NULL,
          commission_rate DOUBLE PRECISION NOT NULL DEFAULT 10,
          buyer_cashback DOUBLE PRECISION NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'pending',
          gateway TEXT,
          payment_method TEXT,
          gateway_order_id TEXT,
          transaction_id TEXT,
          currency TEXT NOT NULL DEFAULT 'USD',
          payment_mode TEXT DEFAULT 'sandbox',
          failure_reason TEXT,
          created_at TIMESTAMP NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        );`
      };

      let createdAny = false;
      for (const [tbl, stmt] of Object.entries(createStatements)) {
        if (!existingTables.has(tbl)) {
          try {
            await ddlPool.query(stmt);
            existingTables.add(tbl);
            createdAny = true;
          } catch {
            // Normal if schema is pre-managed or permission is restricted
          }
        }
      }

      // Only run ALTER TABLE statements for columns actually missing on existing tables
      const alterChecks: Array<{ table: string; column: string; sql: string }> = [
        { table: 'users', column: 'password', sql: "ALTER TABLE users ADD COLUMN IF NOT EXISTS password TEXT DEFAULT 'customer123';" },
        { table: 'orders', column: 'currency', sql: "ALTER TABLE orders ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'USD';" },
        { table: 'orders', column: 'stock_deducted', sql: 'ALTER TABLE orders ADD COLUMN IF NOT EXISTS stock_deducted BOOLEAN NOT NULL DEFAULT TRUE;' },
        { table: 'orders', column: 'gateway_order_id', sql: 'ALTER TABLE orders ADD COLUMN IF NOT EXISTS gateway_order_id TEXT;' },
        { table: 'orders', column: 'payment_mode', sql: "ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_mode TEXT DEFAULT 'sandbox';" },
        { table: 'orders', column: 'transaction_id', sql: 'ALTER TABLE orders ADD COLUMN IF NOT EXISTS transaction_id TEXT;' },
        { table: 'orders', column: 'shipping_carrier', sql: 'ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_carrier TEXT;' },
        { table: 'orders', column: 'shipping_service', sql: 'ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_service TEXT;' },
        { table: 'orders', column: 'shipping_label_url', sql: 'ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_label_url TEXT;' },
        { table: 'orders', column: 'shipping_track_url', sql: 'ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_track_url TEXT;' },
        { table: 'orders', column: 'envia_shipment_id', sql: 'ALTER TABLE orders ADD COLUMN IF NOT EXISTS envia_shipment_id TEXT;' },
        { table: 'payments', column: 'gateway', sql: 'ALTER TABLE payments ADD COLUMN IF NOT EXISTS gateway TEXT;' },
        { table: 'payments', column: 'payment_method', sql: 'ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_method TEXT;' },
        { table: 'payments', column: 'gateway_order_id', sql: 'ALTER TABLE payments ADD COLUMN IF NOT EXISTS gateway_order_id TEXT;' },
        { table: 'payments', column: 'transaction_id', sql: 'ALTER TABLE payments ADD COLUMN IF NOT EXISTS transaction_id TEXT;' },
        { table: 'payments', column: 'currency', sql: "ALTER TABLE payments ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'USD';" },
        { table: 'payments', column: 'payment_mode', sql: "ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_mode TEXT DEFAULT 'sandbox';" },
        { table: 'payments', column: 'failure_reason', sql: 'ALTER TABLE payments ADD COLUMN IF NOT EXISTS failure_reason TEXT;' },
        { table: 'payments', column: 'updated_at', sql: 'ALTER TABLE payments ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();' },
      ];

      for (const check of alterChecks) {
        const cols = existingColumns.get(check.table);
        if (cols && !cols.has(check.column)) {
          try {
            await ddlPool.query(check.sql);
          } catch {
            // Ignored if column already exists or lacks DDL permission
          }
        }
      }

      if (isTempAdminPool && createdAny) {
        try {
          await ddlPool.query('GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO ai_studio_app_user;');
        } catch {}
      }

      schemaEnsuredOk = true;
      lastSchemaFailureAt = 0;
      return true;
    } catch (err: any) {
      lastSchemaFailureAt = Date.now();
      console.info('[PostgreSQL] Database schema initialization notice:', err?.message || err);
      return false;
    } finally {
      if (isTempAdminPool && ddlPool && typeof ddlPool.end === 'function') {
        try {
          await ddlPool.end();
        } catch {}
      }
      schemaEnsurePromise = null;
    }
  })();

  return schemaEnsurePromise;
};

