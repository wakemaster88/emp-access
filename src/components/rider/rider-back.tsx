import Link from "next/link";

/**
 * Zurück-Link der Unterseiten: überall gleich, benannt nach dem Ziel
 * („‹ Start“, „‹ Gutscheine“), mit 44 px Tippfläche.
 */
export function RiderBack({ href, label, className }: { href: string; label: string; className?: string }) {
  return (
    <Link href={href} className={`rd-back${className ? ` ${className}` : ""}`}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 5l-7 7 7 7" />
      </svg>
      {label}
    </Link>
  );
}
