"use client";

import { useEffect } from "react";
import { BRAND } from "./brand";

// Für Client-Seiten, deren Titel erst nach dem Laden aus dem Store feststeht.
export function useSeitentitel(titel: string | undefined) {
  useEffect(() => {
    if (titel) document.title = `${titel} · ${BRAND}`;
  }, [titel]);
}
