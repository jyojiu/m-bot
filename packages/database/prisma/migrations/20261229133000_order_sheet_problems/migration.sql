ALTER TABLE "SheetProblem" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;
-- Existing custom sheets had no stored order. Backfill a stable order without deleting progress.
WITH positions AS (
 SELECT "id", ROW_NUMBER() OVER (PARTITION BY "sheetId" ORDER BY "id")::INTEGER AS pos FROM "SheetProblem"
)
UPDATE "SheetProblem" p SET "position"=positions.pos FROM positions WHERE p."id"=positions."id";
