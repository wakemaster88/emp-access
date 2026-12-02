-- Newsletter: Öffnungen und Klicks anonym zählen. Nur neue Tabellen und Spalten.
-- Zählen ist für neue Aussendungen an (NewsletterConfig.trackEngagement), schon
-- verschickte bleiben ohne Zahlen (NewsletterCampaign.tracked = false).

-- AlterTable
ALTER TABLE "NewsletterConfig" ADD COLUMN     "trackEngagement" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "NewsletterCampaign" ADD COLUMN     "tracked" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "NewsletterOpen" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "campaignId" INTEGER NOT NULL,
    "mailKey" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3),
    "proxyOpenedAt" TIMESTAMP(3),
    "clickedAt" TIMESTAMP(3),
    "opens" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NewsletterOpen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsletterClick" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "campaignId" INTEGER NOT NULL,
    "mailKey" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "urlHash" TEXT NOT NULL,
    "clicks" INTEGER NOT NULL DEFAULT 1,
    "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NewsletterClick_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NewsletterOpen_accountId_idx" ON "NewsletterOpen"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "NewsletterOpen_campaignId_mailKey_key" ON "NewsletterOpen"("campaignId", "mailKey");

-- CreateIndex
CREATE INDEX "NewsletterClick_accountId_idx" ON "NewsletterClick"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "NewsletterClick_campaignId_mailKey_urlHash_key" ON "NewsletterClick"("campaignId", "mailKey", "urlHash");

-- AddForeignKey
ALTER TABLE "NewsletterOpen" ADD CONSTRAINT "NewsletterOpen_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsletterOpen" ADD CONSTRAINT "NewsletterOpen_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "NewsletterCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsletterClick" ADD CONSTRAINT "NewsletterClick_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsletterClick" ADD CONSTRAINT "NewsletterClick_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "NewsletterCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
