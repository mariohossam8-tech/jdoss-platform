-- CreateEnum
CREATE TYPE "VideoProjectStatus" AS ENUM ('QUEUED', 'ANALYZING', 'CURATING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "VideoProject" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "library" "Library" NOT NULL DEFAULT 'WEDDING',
    "status" "VideoProjectStatus" NOT NULL DEFAULT 'QUEUED',
    "videoKey" TEXT NOT NULL,
    "posterKey" TEXT,
    "originalName" TEXT,
    "sizeBytes" BIGINT NOT NULL DEFAULT 0,
    "width" INTEGER,
    "height" INTEGER,
    "fps" DOUBLE PRECISION,
    "durationSec" DOUBLE PRECISION,
    "settings" JSONB NOT NULL,
    "stats" JSONB,
    "jobId" TEXT,
    "error" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VideoProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExtractedFrame" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "timeSec" DOUBLE PRECISION NOT NULL,
    "shotIndex" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "variants" JSONB NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "blurData" TEXT,
    "palette" TEXT[],
    "sharpness" DOUBLE PRECISION NOT NULL,
    "exposure" DOUBLE PRECISION NOT NULL,
    "techScore" DOUBLE PRECISION NOT NULL,
    "aiScore" DOUBLE PRECISION,
    "score" DOUBLE PRECISION NOT NULL,
    "area" TEXT,
    "shotType" TEXT,
    "caption" TEXT,
    "tags" TEXT[],
    "aiNote" TEXT,
    "picked" BOOLEAN NOT NULL DEFAULT false,
    "starred" BOOLEAN NOT NULL DEFAULT false,
    "rejected" BOOLEAN NOT NULL DEFAULT false,
    "enhancedKey" TEXT,
    "enhancedVariants" JSONB,
    "enhancedWidth" INTEGER,
    "enhancedHeight" INTEGER,
    "enhanceMethod" TEXT,
    "enhanceJobId" TEXT,
    "savedDesignId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExtractedFrame_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VideoProject_createdAt_idx" ON "VideoProject"("createdAt");

-- CreateIndex
CREATE INDEX "ExtractedFrame_projectId_score_idx" ON "ExtractedFrame"("projectId", "score");

-- CreateIndex
CREATE INDEX "ExtractedFrame_projectId_timeSec_idx" ON "ExtractedFrame"("projectId", "timeSec");

-- AddForeignKey
ALTER TABLE "VideoProject" ADD CONSTRAINT "VideoProject_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtractedFrame" ADD CONSTRAINT "ExtractedFrame_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "VideoProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;
