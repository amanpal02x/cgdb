"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Lock, Mail, TrainFront } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { ROLE_HOME_PATH } from "@/lib/dashboard-adapter";

export function LoginForm() {
  const router = useRouter();
  const { user, loading, login } = useAuth();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    router.prefetch("/dashboard");
    router.prefetch("/divisional/dashboard");
    router.prefetch("/station/dashboard");
    router.prefetch("/stations");
  }, [router]);

  React.useEffect(() => {
    if (!loading && user) {
      router.replace(ROLE_HOME_PATH[user.role]);
    }
  }, [loading, router, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cg-fluid-ui min-h-dvh bg-gradient-to-b from-[#0A192F] via-[#081625] to-[#050E18] flex items-center justify-center p-5">
      <div className="w-full max-w-md rounded-2xl border border-slate-700/60 bg-white p-7 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="flex size-11 items-center justify-center rounded-xl bg-[#0A192F] text-[#FACC15]">
            <TrainFront className="size-6" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
              COACHGUIDE CENTRAL
            </h1>
            <p className="text-xs text-slate-500">
              Sign in with your administrator credentials
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email Address
            </label>
            <div className="relative">
              <Mail className="size-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@coachguide.in"
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A192F] focus:ring-2 focus:ring-[#0A192F]/15"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="size-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0A192F] focus:ring-2 focus:ring-[#0A192F]/15"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#0A192F] hover:bg-[#13294B] disabled:opacity-60 text-white font-semibold text-sm py-2.5 cursor-pointer transition"
          >
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}
