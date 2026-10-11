// Umgebung (Paket 16): UMGEBUNG = lokal | staging | produktion. Ohne Angabe „lokal“.
// Staging zeigt ein deutliches Band, ist nie indexierbar und schickt Mails nur an STAGING_MAIL_AN (src/server/mail.ts).
// Nur auf dem Server zuverlässig: UMGEBUNG hat kein NEXT_PUBLIC_-Präfix und ist im Browser leer.
import paket from "../../package.json";

export const UMGEBUNGEN = ["lokal", "staging", "produktion"] as const;
export type Umgebung = (typeof UMGEBUNGEN)[number];

export function umgebung(wert = process.env.UMGEBUNG): Umgebung {
  const w = (wert ?? "").trim().toLowerCase();
  return (UMGEBUNGEN as readonly string[]).includes(w) ? (w as Umgebung) : "lokal";
}

export const istStaging = () => umgebung() === "staging";

// Version aus package.json, dazu der Commit, den der Hoster mitgibt (Vercel bzw. Coolify), sonst GIT_COMMIT.
export function version(env: Record<string, string | undefined> = process.env): { version: string; commit: string | null } {
  const commit = env.VERCEL_GIT_COMMIT_SHA || env.SOURCE_COMMIT || env.GIT_COMMIT || "";
  return { version: paket.version, commit: commit ? commit.slice(0, 12) : null };
}

export const versionText = () => {
  const v = version();
  return v.commit ? `${v.version}+${v.commit}` : v.version;
};
