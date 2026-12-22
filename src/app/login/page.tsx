import { Suspense } from "react";
import { LoginForm } from "./LoginForm";
import { LogoMark } from "@/components/layout/LogoMark";
import { TextReveal } from "@/components/arc/text-reveal/text-reveal";
import { AuthProvider } from "@/lib/auth/AuthContext";

export const metadata = {
  title: "Sign in · SalesMetrics",
};

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/50 px-4 py-12">
      <div className="w-full max-w-sm space-y-6 rounded-(--radius-panel) border bg-card p-6 shadow-(--shadow-resting)">
        <div className="space-y-1">
          <LogoMark className="mb-4 size-12" />
          <TextReveal as="h1" text="SalesMetrics" className="text-2xl font-medium tracking-tight" />
          <p className="text-sm text-muted-foreground">Daily sales, stock and payments in one place.</p>
        </div>
        <AuthProvider>
          <Suspense fallback={null}>
            <LoginForm />
          </Suspense>
        </AuthProvider>
      </div>
    </main>
  );
}
