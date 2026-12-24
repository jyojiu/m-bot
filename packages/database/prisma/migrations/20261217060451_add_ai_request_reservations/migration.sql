-- CreateEnum
CREATE TYPE "AIRequestReservationStatus" AS ENUM ('RESERVED', 'RELEASED', 'EXPIRED');

-- CreateTable
CREATE TABLE "AIRequestReservation" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "feature" "AIFeature" NOT NULL,
    "status" "AIRequestReservationStatus" NOT NULL DEFAULT 'RESERVED',
    "reservedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "releasedAt" TIMESTAMP(3),

    CONSTRAINT "AIRequestReservation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AIRequestReservation_requestId_key" ON "AIRequestReservation"("requestId");

-- CreateIndex
CREATE INDEX "AIRequestReservation_userId_reservedAt_idx" ON "AIRequestReservation"("userId", "reservedAt");

-- CreateIndex
CREATE INDEX "AIRequestReservation_userId_status_expiresAt_idx" ON "AIRequestReservation"("userId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "AIRequestReservation_status_expiresAt_idx" ON "AIRequestReservation"("status", "expiresAt");

-- AddForeignKey
ALTER TABLE "AIRequestReservation" ADD CONSTRAINT "AIRequestReservation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
