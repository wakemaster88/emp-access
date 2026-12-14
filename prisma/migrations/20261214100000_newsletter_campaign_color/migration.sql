-- Newsletter: eigene Hauptfarbe je Aussendung (z. B. Weihnachtsrot). Nur eine
-- neue Spalte, leer heißt wie bisher Farbe aus den Newsletter-Einstellungen.

-- AlterTable
ALTER TABLE "NewsletterCampaign" ADD COLUMN     "brandColor" TEXT;
