import { BrandIdentity } from "@/components/brand-identity";
import { BRAND, brandTitle } from "@/lib/brand";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { checkSchoolOnboarding } from "@/lib/school-onboarding.functions";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: brandTitle("Sign in") },
      { name: "description", content: `Sign in or create your ${BRAND.product} account.` },
      { property: "og:title", content: brandTitle("Sign in") },
      { property: "og:description", content: "Access your school's CBC management dashboard." },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        // Defer until after the Supabase auth callback/session lock is released.
        void checkSchoolOnboarding().catch((error) => console.error("School onboarding check failed:", error));
        navigate({ to: "/dashboard", replace: true });
      }
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      if (s) {
        // Avoid calling Supabase again while inside onAuthStateChange.
        setTimeout(() => {
          void checkSchoolOnboarding().catch((error) => console.error("School onboarding check failed:", error));
        }, 0);
        navigate({ to: "/dashboard", replace: true });
      }
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + "/dashboard", data: { full_name: name } },
        });
        if (error) throw error;
        toast.success("Check your email to confirm your account.");
        setMode("signin");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        toast.success("Password reset link sent to your email.");
        setMode("signin");
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin + "/auth",
      });
      if (result.redirected) return;
      if (result.error) throw result.error;
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Google sign-in failed."
      );
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div className="bg-hero hidden flex-col justify-between p-10 text-primary-foreground md:flex">
        <Link to="/" aria-label={BRAND.product}><BrandIdentity provider /></Link>
        <div className="flex min-h-0 flex-1 items-center justify-center py-8">
          <img
            src="/file_0000000016809211be8bde086545e1b4.png"
            alt="Worshipper Edu school management platform promotional poster"
            className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
          />
        </div>
        <p className="font-display text-3xl leading-snug">{BRAND.tagline}</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <Link to="/" className="inline-flex text-primary md:hidden"><BrandIdentity provider /></Link>
          <p className="text-sm text-muted-foreground md:hidden">{BRAND.tagline}</p>
          <h1 className="text-3xl font-bold">
            {mode === "signin" ? "Welcome back" : mode === "signup" ? "Create account" : "Reset password"}
          </h1>
          {mode === "signup" && (
            <div className="space-y-1.5">
              <Label htmlFor="name">Full name</Label>
              <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {mode !== "forgot" && (
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
          </Button>
          {mode !== "forgot" && (
            <Button type="button" variant="outline" className="w-full" onClick={google}>
              Continue with Google
            </Button>
          )}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
            <Button variant="link" type="button" className="h-auto px-0 text-primary" onClick={() => setMode(mode === "signup" ? "signin" : "signup")}>
              {mode === "signup" ? "Have an account? Sign in" : "New here? Create account"}
            </Button>
            {mode === "signin" && (
              <Button variant="link" type="button" className="h-auto px-0 text-muted-foreground" onClick={() => setMode("forgot")}>
                Forgot password?
              </Button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
