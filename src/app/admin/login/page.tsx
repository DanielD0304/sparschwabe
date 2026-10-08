import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginFormular } from "./LoginFormular";

export const metadata: Metadata = { title: "Anmelden" };

export default function LoginPage() {
  return (
    <main id="inhalt" className="flex flex-1 items-center justify-center bg-sand/60 px-4 py-16">
      <Suspense>
        <LoginFormular />
      </Suspense>
    </main>
  );
}
