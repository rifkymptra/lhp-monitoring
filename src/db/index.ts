import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  postgresClient?: ReturnType<typeof postgres>;
};

function getClient() {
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
      max: 10,
    });
  }
  return globalForDb.postgresClient;
}

export const db = new Proxy({} as ReturnType<typeof drizzle<typeof schema>>, {
  get(_target, prop) {
    const instance = drizzle(getClient(), { schema });
    return (instance as unknown as Record<PropertyKey, unknown>)[prop];
  },
});
