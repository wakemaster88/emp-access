import { ContractSignClient } from "@/components/uebernachtung/contract-sign-client";

interface PageProps {
  params: Promise<{ token: string }>;
}

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Mietvertrag unterschreiben",
  robots: { index: false, follow: false },
};

/** Öffentliche Seite für Gäste: Mietvertrag lesen und per Finger unterschreiben. */
export default async function ContractSignPage({ params }: PageProps) {
  const { token } = await params;
  return <ContractSignClient token={token} />;
}
