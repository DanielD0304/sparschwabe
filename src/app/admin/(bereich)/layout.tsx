import { Logo } from "@/components/SiteChrome";
import { AdminFooter } from "./AdminFooter";
import { AdminNav } from "./AdminNav";

// Zugriff nur mit gültiger Sitzung – siehe src/middleware.ts.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-line bg-ink text-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3 [&_a]:text-white">
            <Logo className="text-lg" hell />
            <span className="hidden rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold sm:inline">Intern</span>
          </div>
          <AdminNav />
        </div>
      </header>
      <main id="inhalt" className="flex-1">{children}</main>
      <AdminFooter />
    </>
  );
}
