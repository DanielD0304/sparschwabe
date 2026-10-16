"use client";

import { LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ROLLE_LABEL } from "@/data/admin";
import { cn } from "@/lib/utils";
import { useAdminNutzer } from "./AdminNutzer";

const LINKS = [
  { href: "/admin", label: "Übersicht" },
  { href: "/admin/anfragen", label: "Anfragen" },
  { href: "/admin/einkauf", label: "Einkauf" },
  { href: "/admin/abrechnung", label: "Offene Beträge" },
  { href: "/admin/kennzahlen", label: "Kennzahlen" },
  { href: "/admin/kampagnen", label: "Kampagnenweg" },
  { href: "/admin/empfehlungen", label: "Empfehlungen" },
  { href: "/admin/team", label: "Team" },
  { href: "/admin/protokoll", label: "Protokoll" },
  { href: "/admin/betrieb", label: "Betrieb" },
];

export function AdminNav() {
  const pfad = usePathname();
  const router = useRouter();
  const nutzer = useAdminNutzer();
  const abmelden = async () => {
    await fetch("/api/admin/logout", { method: "POST" }).catch(() => {});
    router.replace("/admin/login");
    router.refresh();
  };
  return (
    <div className="flex flex-wrap items-center gap-1 sm:gap-2">
      <nav aria-label="Interner Bereich">
        <ul className="flex flex-wrap gap-1">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={pfad === l.href ? "page" : undefined}
                className={cn("rounded-full px-3 py-1.5 text-sm font-semibold text-white/75 hover:text-white", pfad === l.href && "bg-white/15 text-white")}
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <span className="ml-1 hidden text-sm text-white/75 md:inline">
        {nutzer.name} <span className="text-white/50">· {ROLLE_LABEL[nutzer.rolle]}</span>
      </span>
      <button type="button" onClick={abmelden} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-white/75 hover:bg-white/10 hover:text-white">
        <LogOut className="size-4" aria-hidden /> <span className="hidden sm:inline">Abmelden</span>
        <span className="sr-only sm:hidden">Abmelden</span>
      </button>
    </div>
  );
}
