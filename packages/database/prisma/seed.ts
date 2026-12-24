import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

import { getPrisma } from "../src/client.js";
import { SKILLS } from "../src/data/skills.data.js";

dotenv.config({
  path: fileURLToPath(
    new URL("../../../.env", import.meta.url)
  )
});

async function main(): Promise<void> {

  const prisma = getPrisma();

  try {

    console.log("Seeding technical skill catalog...");

    await prisma.$transaction(
      SKILLS.map(skill =>
        prisma.skill.upsert({
          where: {
            name: skill.name
          },
          update: {
            category: skill.category
          },
          create: {
            name: skill.name,
            category: skill.category,
            description: skill.description
          }
        })
      )
    );

    console.log(
      `Successfully seeded ${SKILLS.length} technical skills.`
    );

  } finally {

    await prisma.$disconnect();

  }
}

main().catch(error => {
  console.error("Skill seeding failed:", error);
  process.exitCode = 1;
});