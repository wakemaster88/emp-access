-- Lieferdienst am Tor: Marken, für die das Tor öffnet (null = alle), und
-- „Erst beim Klingeln öffnen“ (ab Werk an). Nur additiv.
ALTER TABLE "Camera" ADD COLUMN "deliveryBrands" TEXT;
ALTER TABLE "Camera" ADD COLUMN "deliveryBell" BOOLEAN NOT NULL DEFAULT true;
