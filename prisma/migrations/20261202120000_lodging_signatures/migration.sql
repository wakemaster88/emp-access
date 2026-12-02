-- Übernachtung: Mietvertrag per Link unterschreiben. Neue Tabelle
-- LodgingSignature und eine neue, leere Spalte für die Unterschrift des
-- Vermieters. Nichts wird geändert oder gelöscht.
-- AlterTable
ALTER TABLE "LodgingSettings" ADD COLUMN     "landlordSignature" TEXT;

-- CreateTable
CREATE TABLE "LodgingSignature" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "stayId" INTEGER NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "snapshot" JSONB NOT NULL,
    "contentHash" TEXT NOT NULL,
    "createdBy" TEXT,
    "revokedAt" TIMESTAMP(3),
    "viewedAt" TIMESTAMP(3),
    "signedAt" TIMESTAMP(3),
    "signedName" TEXT,
    "signatureImage" TEXT,
    "signerIp" TEXT,
    "signerUserAgent" TEXT,
    "pdf" BYTEA,
    "pdfBlob" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LodgingSignature_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LodgingSignature_token_key" ON "LodgingSignature"("token");

-- CreateIndex
CREATE INDEX "LodgingSignature_accountId_idx" ON "LodgingSignature"("accountId");

-- CreateIndex
CREATE INDEX "LodgingSignature_stayId_idx" ON "LodgingSignature"("stayId");

-- AddForeignKey
ALTER TABLE "LodgingSignature" ADD CONSTRAINT "LodgingSignature_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LodgingSignature" ADD CONSTRAINT "LodgingSignature_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "LodgingStay"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

