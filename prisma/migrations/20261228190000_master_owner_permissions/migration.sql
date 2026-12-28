-- AlterTable
ALTER TABLE "User" ADD COLUMN "isMasterOwner" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "masterPermissions" JSONB;

-- Mark the earliest Master Admin as the Owner until startup bootstrap can prefer MASTER_ADMIN_EMAIL.
UPDATE "User"
SET "isMasterOwner" = true
WHERE id = (
  SELECT id FROM "User" WHERE role = 'MASTER' ORDER BY "createdAt" ASC LIMIT 1
);
