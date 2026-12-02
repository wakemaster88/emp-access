import { redirect } from "next/navigation";
import { Header } from "@/components/layout/header";
import { LodgingSettingsForm } from "@/components/uebernachtung/lodging-settings-form";
import { UebernachtungTabs } from "@/components/uebernachtung/uebernachtung-tabs";
import { isTenantAdminRole } from "@/lib/api-auth";
import { safeAuth } from "@/lib/auth";
import { tenantClient } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Einstellungen der Übernachtung: Vermieter, Vertragstexte, Hausordnung (nur Verwaltung). */
export default async function UebernachtungEinstellungenPage() {
  const session = await safeAuth();
  if (!session?.user) redirect("/login");
  if (!session.user.accountId) redirect("/");
  if (!isTenantAdminRole(session.user.role)) redirect("/uebernachtung");
  const accountId = session.user.accountId;
  const db = tenantClient(accountId);

  const [settings, account] = await Promise.all([
    db.lodgingSettings.findFirst({ where: { accountId } }),
    db.account.findFirst({ where: { id: accountId }, select: { name: true } }),
  ]);

  return (
    <>
      <Header title="Übernachtung" accountName={session.user.accountName} />
      <div className="page-content space-y-4 sm:space-y-5">
        <UebernachtungTabs value="einstellungen" isAdmin />
        <LodgingSettingsForm
          accountName={account?.name ?? "Vermieter"}
          initial={{
            landlordName: settings?.landlordName ?? null,
            landlordAddress: settings?.landlordAddress ?? null,
            landlordRepresentative: settings?.landlordRepresentative ?? null,
            landlordContact: settings?.landlordContact ?? null,
            bankAccount: settings?.bankAccount ?? null,
            checkInTime: settings?.checkInTime ?? null,
            checkOutTime: settings?.checkOutTime ?? null,
            shortContractText: settings?.shortContractText ?? null,
            longContractText: settings?.longContractText ?? null,
            houseRules: settings?.houseRules ?? null,
            landlordSignature: settings?.landlordSignature ?? null,
          }}
        />
      </div>
    </>
  );
}
