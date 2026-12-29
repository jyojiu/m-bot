import { PrismaClient } from "./generated/prisma/client.js";
import { PrismaPg } from "@prisma/adapter-pg";

let prisma: PrismaClient | undefined;

export function getPrisma(): PrismaClient {
  if (!prisma) {
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured.");
    }

    // pg interprets sslrootcert as a trusted root CA. Use an absolute path so
    // the panel, seed script and bot all verify the same certificate.
    const caFile = process.env.DATABASE_CA_FILE;
    const url = new URL(connectionString);
    if (caFile) {
      url.searchParams.set("sslmode", "verify-full");
      url.searchParams.set("sslrootcert", caFile);
      url.searchParams.delete("sslcert");
      url.searchParams.delete("uselibpqcompat");
    }
    const adapter = new PrismaPg({
      connectionString: url.toString(),
      // Leave capacity for migrations and maintenance on Aiven's 20-connection tier.
      max: 5,
      connectionTimeoutMillis: 15_000,
      idleTimeoutMillis: 10_000
    });

    prisma = new PrismaClient({ adapter });
  }

  return prisma;
}
