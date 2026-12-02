import { NextRequest } from "next/server";
import { resolveBinary } from "@/lib/blob-store";
import { lodgingContractFileName } from "@/lib/lodging-contract";
import { jsonError, lodgingSession, parseId } from "@/lib/lodging-server";
import { readSnapshot } from "@/lib/lodging-signature-server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/uebernachtung/signatures/[id]/pdf – unterschriebener Mietvertrag aus der Ablage. */
export async function GET(request: NextRequest, { params }: Ctx) {
  const s = await lodgingSession();
  if ("error" in s) return s.error;
  const id = parseId((await params).id);
  if (!id) return jsonError("Vertrag nicht gefunden", 404);
  const sig = await s.db.lodgingSignature.findFirst({
    where: { id, accountId: s.accountId },
    select: { signedAt: true, pdf: true, pdfBlob: true, snapshot: true },
  });
  if (!sig) return jsonError("Vertrag nicht gefunden", 404);
  if (!sig.signedAt) return jsonError("Noch nicht unterschrieben", 409);
  const bytes = await resolveBinary({ blob: sig.pdfBlob, bytes: sig.pdf });
  if (!bytes) return jsonError("Der Vertrag ist gerade nicht abrufbar. Bitte später erneut versuchen.", 503);
  const snapshot = readSnapshot(sig.snapshot);
  const fileName = snapshot
    ? lodgingContractFileName(snapshot.stay).replace(/\.pdf$/, "-unterschrieben.pdf")
    : `mietvertrag-${id}-unterschrieben.pdf`;
  const disposition = request.nextUrl.searchParams.get("download") === "1" ? "attachment" : "inline";
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
