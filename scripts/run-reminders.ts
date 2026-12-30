import "dotenv/config";
import { prisma } from "../src/lib/db";
import { processDueNotices } from "../src/server/appointment-notices";

processDueNotices()
  .then((result) => {
    console.log(`Reminder run: processed ${result.processed}, sent ${result.sent}.`);
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
