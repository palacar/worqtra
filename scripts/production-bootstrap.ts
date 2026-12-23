import "dotenv/config";
import { prisma } from "../src/lib/db";
import { runProductionBootstrap } from "../src/server/production-bootstrap";

runProductionBootstrap()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
