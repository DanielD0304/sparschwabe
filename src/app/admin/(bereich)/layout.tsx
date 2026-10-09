import { redirect } from "next/navigation";
import { Logo } from "@/components/SiteChrome";
import { aktuellerAdmin } from "@/server/http";
import { AdminFooter } from "./AdminFooter";
import { AdminNav } from "./AdminNav";
import { AdminNutzerProvider } from "./AdminNutzer";

export const dynamic = "force-dynamic";

// Zugriff nur mit gültiger Sitzung eines aktiven Kontos – siehe src/middleware.ts; hier zusätzlich geprüft,
// damit die Seiten Namen und Rolle kennen.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const nutzer = await aktuellerAdmin();
  if (!nutzer) redirect("/admin/login");
  return (
    <AdminNutzerProvider nutzer={nutzer}>
      <header className="border-b border-line bg-ink text-white print:hidden">
        <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-3 [&_a]:text-white">
            <Logo className="text-lg" hell />
            <span className="hidden rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold sm:inline">Intern</span>
          </div>
          <AdminNav />
        </div>
      </header>
      <main id="inhalt" className="flex-1">{children}</main>
      <AdminFooter />
    </AdminNutzerProvider>
  );
}
