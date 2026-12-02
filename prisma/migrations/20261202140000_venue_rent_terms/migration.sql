-- Veranstaltungen: Raummiete je Person, Inklusivleistungen und Bedingungen
-- je Raum, Zusatzleistungen "Preis nach Absprache", Raummiete-Schnappschuss
-- je Termin. Nur additiv (alter Code liest das neue Schema weiter).
ALTER TABLE "AccessArea" ADD COLUMN "eventPricePerPersonCents" INTEGER;
ALTER TABLE "AccessArea" ADD COLUMN "eventIncluded" TEXT;
ALTER TABLE "AccessArea" ADD COLUMN "eventTerms" TEXT;
ALTER TABLE "VenueExtra" ADD COLUMN "priceOnRequest" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "VenueEventExtra" ADD COLUMN "priceOnRequest" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "VenueEvent" ADD COLUMN "rentPerPersonCents" INTEGER;
