import { NextRequest, NextResponse } from "next/server";
import { resolveBinary } from "@/lib/blob-store";
import { isPlausibleSignatureToken } from "@/lib/keying";
import { lodgingContractFileName } from "@/lib/lodging-contract";
import { guestPdfAvailable, signState } from "@/lib/lodging-signature";
import { readSnapshot, signedContractPdf } from "@/lib/lodging-signature-server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ token: string }> };

/**
 * GET /api/mietvertrag/<token>/pdf – für den Gast: vor dem Unterschreiben der
 * Vertrag zum Lesen (eingefrorener Stand), danach das unterschriebene PDF,
 * solange es über den Link abrufbar sein soll (lodging-signature.ts).
 */
export async function GET(request: NextRequest, { params }: Ctx) {
  const { token } = await params;
  if (!isPlausibleSignatureToken(token)) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  const sig = await prisma.lodgingSignature.findUnique({
    where: { token },
    select: { snapshot: true, expiresAt: true, revokedAt: true, signedAt: true, pdf: true, pdfBlob: true },
  });
  const snapshot = sig ? readSnapshot(sig.snapshot) : null;
  if (!sig || !snapshot) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });

  const now = new Date();
  const state = signState(sig, now);
  let bytes: Uint8Array;
  let suffix = "";
  if (state === "OPEN") {
    bytes = new Uint8Array(signedContractPdf(snapshot));
  } else if (state === "SIGNED" && guestPdfAvailable(sig, now)) {
    const stored = await resolveBinary({ blob: sig.pdfBlob, bytes: sig.pdf });
    if (!stored) return NextResponse.json({ error: "Der Vertrag ist gerade nicht abrufbar." }, { status: 503 });
    bytes = new Uint8Array(stored);
    suffix = "-unterschrieben";
  } else {
    return NextResponse.json({ error: "Nicht mehr abrufbar" }, { status: 410 });
  }
  const fileName = lodgingContractFileName(snapshot.stay).replace(/\.pdf$/, `${suffix}.pdf`);
  const disposition = request.nextUrl.searchParams.get("download") === "1" ? "attachment" : "inline";
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
