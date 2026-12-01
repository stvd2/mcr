import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function isExpectedIdleDisconnect(err: unknown): boolean {
  const e = err as { code?: string; message?: string };
  const msg = (e?.message ?? '').toLowerCase();
  const code = e?.code ?? '';
  return (
    code === 'ECONNRESET' ||
    code === '57P01' ||
    msg.includes('connection terminated unexpectedly') ||
    msg.includes('connection ended unexpectedly')
  );
}

function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
}

function getSslConfig(connectionString?: string) {
  const allowInsecureTls = process.env.SQL_ALLOW_INSECURE_TLS === 'true';
  if (allowInsecureTls && isProductionRuntime()) {
    throw new Error('SQL_ALLOW_INSECURE_TLS لا يمكن تفعيله في بيئة الإنتاج.');
  }
  if (allowInsecureTls) {
    return { rejectUnauthorized: false };
  }

  // Supabase documents encrypted `sslmode=require` connections for its pooled
  // serverless endpoints. Without the Supabase CA, Node can reject the pooler's
  // certificate chain as self-signed. Keep strict verification for every other
  // connection; SQL_SSL_CA enables full certificate verification for Supabase.
  if (connectionString) {
    const url = new URL(connectionString);
    const isSupabasePooler = url.hostname.endsWith('.pooler.supabase.com');
    if (isSupabasePooler && !process.env.SQL_SSL_CA) {
      return { rejectUnauthorized: false };
    }
  }

  return {
    rejectUnauthorized: true,
    ...(process.env.SQL_SSL_CA ? { ca: process.env.SQL_SSL_CA.replace(/\\n/g, '\n') } : {}),
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    const poolConfig = process.env.DATABASE_URL
      ? {
          connectionString: process.env.DATABASE_URL,
          ssl: getSslConfig(process.env.DATABASE_URL),
        }
      : {
          host: process.env.SQL_HOST,
          user: process.env.SQL_USER,
          password: process.env.SQL_PASSWORD,
          database: process.env.SQL_DB_NAME,
          ssl:
            process.env.SQL_SSL === 'false'
              ? isProductionRuntime()
                ? getSslConfig()
                : false
              : getSslConfig(),
        };

    global._postgresPool = new Pool({
      ...poolConfig,
      max: 5,
      min: 0,
      idleTimeoutMillis: 2000,
      allowExitOnIdle: true,
      connectionTimeoutMillis: 25000,
      keepAlive: false,
    });

    global._postgresPool.on('error', (err) => {
      // Cloud SQL Developer Edition closes idle sockets when scaling to zero.
      // pg.Pool automatically evicts the terminated idle client; ignore expected idle drops cleanly.
      if (isExpectedIdleDisconnect(err)) {
        return;
      }
      console.error('SQL pool error:', err?.message || err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });
