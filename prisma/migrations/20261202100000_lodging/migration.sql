-- Übernachtung (Angebot › Übernachtung): Zimmer, Einzel- und Dauerübernachtungen,
-- Vermieterangaben und Vertragstexte. Nur neue Tabellen.
-- CreateTable
CREATE TABLE "LodgingRoom" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "equipment" TEXT,
    "beds" INTEGER NOT NULL DEFAULT 1,
    "shared" BOOLEAN NOT NULL DEFAULT false,
    "sizeSqm" DOUBLE PRECISION,
    "nightlyPriceCents" INTEGER,
    "monthlyRentCents" INTEGER,
    "utilitiesCents" INTEGER,
    "depositCents" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

CONSTRAINT "LodgingRoom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LodgingStay" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "roomId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CONFIRMED',
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "birthDate" DATE,
    "street" TEXT,
    "zip" TEXT,
    "city" TEXT,
    "country" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "persons" INTEGER NOT NULL DEFAULT 1,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "nightlyPriceCents" INTEGER,
    "cleaningFeeCents" INTEGER,
    "monthlyRentCents" INTEGER,
    "utilitiesCents" INTEGER,
    "depositCents" INTEGER,
    "terms" TEXT,
    "notes" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

CONSTRAINT "LodgingStay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LodgingSettings" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "landlordName" TEXT,
    "landlordAddress" TEXT,
    "landlordRepresentative" TEXT,
    "landlordContact" TEXT,
    "bankAccount" TEXT,
    "checkInTime" TEXT,
    "checkOutTime" TEXT,
    "shortContractText" TEXT,
    "longContractText" TEXT,
    "houseRules" TEXT,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

CONSTRAINT "LodgingSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LodgingRoom_accountId_name_key" ON "LodgingRoom"("accountId", "name");

-- CreateIndex
CREATE INDEX "LodgingStay_accountId_startDate_idx" ON "LodgingStay"("accountId", "startDate");

-- CreateIndex
CREATE INDEX "LodgingStay_roomId_startDate_idx" ON "LodgingStay"("roomId", "startDate");

-- CreateIndex
CREATE UNIQUE INDEX "LodgingSettings_accountId_key" ON "LodgingSettings"("accountId");

-- AddForeignKey
ALTER TABLE "LodgingRoom" ADD CONSTRAINT "LodgingRoom_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LodgingStay" ADD CONSTRAINT "LodgingStay_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LodgingStay" ADD CONSTRAINT "LodgingStay_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "LodgingRoom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LodgingSettings" ADD CONSTRAINT "LodgingSettings_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
