import { Pool, QueryResult, QueryResultRow } from "pg";

declare global {
  var _postgresPool: Pool | undefined;
}

let poolInstance: Pool | undefined;

function getPool(): Pool {
  if (globalThis._postgresPool) {
    return globalThis._postgresPool;
  }
  if (poolInstance) {
    return poolInstance;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set in environment variables");
  }

  poolInstance = new Pool({
    connectionString,
  });

  if (process.env.NODE_ENV !== "production") {
    globalThis._postgresPool = poolInstance;
  }

  return poolInstance;
}

export const pool: Pool = new Proxy({} as Pool, {
  get(_target, prop) {
    const instance = getPool();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}
