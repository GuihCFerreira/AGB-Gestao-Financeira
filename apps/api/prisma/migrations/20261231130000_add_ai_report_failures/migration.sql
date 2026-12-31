-- CreateTable
CREATE TABLE "AiReportFailure" (
    "userId" TEXT NOT NULL,
    "firstFailedAt" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL,
    "retryAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiReportFailure_pkey" PRIMARY KEY ("userId")
);
