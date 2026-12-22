"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Alert } from "@/components/arc/alert/alert";
import { TextMorph } from "@/components/arc/text-morph/text-morph";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth/AuthContext";

const removedRedirects = ["/members", "/api/members"];

function getSafeRedirect(value: string | null) {
  if (!value?.startsWith("/") || value.startsWith("//")) {
    return "/";
  }

  if (removedRedirects.some((path) => value === path || value.startsWith(`${path}/`))) {
    return "/";
  }

  return value;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    const result = await signIn(email, password);
    setIsSubmitting(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    const redirectTo = getSafeRedirect(searchParams.get("redirectTo"));
    router.replace(redirectTo);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-[13px] text-muted-foreground">
          Email
        </label>
        <Input
          id="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="text-[13px] text-muted-foreground">
          Password
        </label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>

      <Alert open={Boolean(error)} tone="danger" title="Couldn't sign in">
        {error ?? ""}
      </Alert>

      <Button type="submit" disabled={isSubmitting} className="w-full">
        <TextMorph>{isSubmitting ? "Signing in…" : "Sign in"}</TextMorph>
      </Button>
    </form>
  );
}
