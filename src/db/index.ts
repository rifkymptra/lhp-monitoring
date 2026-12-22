import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type DrizzleDb = ReturnType<typeof drizzle<typeof schema>>;

const globalForDb = globalThis as unknown as {
  postgresClient?: ReturnType<typeof postgres>;
  drizzleDb?: DrizzleDb;
};

function getDbInstance(): DrizzleDb {
  if (!globalForDb.drizzleDb) {
    if (!globalForDb.postgresClient) {
      const connectionString = process.env.DATABASE_URL;
      if (!connectionString) {
        throw new Error(
          "DATABASE_URL belum diatur. Silakan isi di file .env.local"
        );
      }
      // prepare: false wajib untuk Supabase Transaction Pooler (port 6543)
      globalForDb.postgresClient = postgres(connectionString, {
        prepare: false,
        max: 5,
        idle_timeout: 20,
        connect_timeout: 10,
      });
    }
    globalForDb.drizzleDb = drizzle(globalForDb.postgresClient, { schema });
  }
  return globalForDb.drizzleDb;
}

export const db = new Proxy({} as DrizzleDb, {
  get(_target, prop) {
    const instance = getDbInstance();
    return (instance as unknown as Record<PropertyKey, unknown>)[prop];
  },
});
