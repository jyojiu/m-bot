import dotenv from "dotenv";
import { defineConfig, env } from "prisma/config";

dotenv.config({ path: "../../.env" });

const connection = new URL(env("DATABASE_URL"));
const caFile = process.env.DATABASE_CA_FILE;
if (caFile) {
  // Prisma Migrate's schema engine uses sslcert for the trusted CA, unlike pg.
  connection.searchParams.set("sslmode", "require");
  connection.searchParams.set("sslcert", caFile);
  connection.searchParams.set("sslaccept", "strict");
  connection.searchParams.delete("sslrootcert");
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts"
  },
  datasource: {
    url: connection.toString(),
  },
});
