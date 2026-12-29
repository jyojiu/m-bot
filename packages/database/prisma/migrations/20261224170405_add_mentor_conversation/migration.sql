-- CreateTable
CREATE TABLE "MentorConversation" (
    "userId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "pendingRequestId" TEXT,
    "pendingUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MentorConversation_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "MentorConversationTurn" (
    "id" BIGSERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MentorConversationTurn_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MentorConversationTurn_requestId_key" ON "MentorConversationTurn"("requestId");

-- CreateIndex
CREATE INDEX "MentorConversationTurn_userId_id_idx" ON "MentorConversationTurn"("userId", "id");

-- AddForeignKey
ALTER TABLE "MentorConversation" ADD CONSTRAINT "MentorConversation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MentorConversationTurn" ADD CONSTRAINT "MentorConversationTurn_userId_fkey" FOREIGN KEY ("userId") REFERENCES "MentorConversation"("userId") ON DELETE CASCADE ON UPDATE CASCADE;
