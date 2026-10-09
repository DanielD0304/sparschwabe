"use client";

import { createContext, useContext } from "react";
import { type AdminNutzer, type Berechtigung, darf } from "@/data/admin";

// Angemeldetes Konto für die Seiten des internen Bereichs (vom Server-Layout gesetzt).
// Nur für die Anzeige: Was erlaubt ist, entscheiden die API-Routen.
const Kontext = createContext<AdminNutzer | null>(null);

export function AdminNutzerProvider({ nutzer, children }: { nutzer: AdminNutzer; children: React.ReactNode }) {
  return <Kontext.Provider value={nutzer}>{children}</Kontext.Provider>;
}

export function useAdminNutzer(): AdminNutzer {
  const n = useContext(Kontext);
  if (!n) throw new Error("useAdminNutzer außerhalb des internen Bereichs");
  return n;
}

export const useDarf = (b: Berechtigung) => darf(useAdminNutzer().rolle, b);
