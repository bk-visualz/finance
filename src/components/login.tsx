"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { Logo } from "./shell";

export function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(undefined);
    const { error } = await supabase().auth.signInWithPassword({ email, password });
    if (error) setErr(error.message);
    setBusy(false);
  }

  return (
    <div className="grid min-h-screen place-items-center bg-navy p-6">
      <div className="grid w-full max-w-[880px] overflow-hidden rounded-[28px] bg-white p-2 md:grid-cols-2">
        <div className="card-dark relative flex min-h-[320px] flex-col justify-between overflow-hidden">
          <div className="absolute -bottom-20 -left-10 h-64 w-64 rounded-full bg-income/30 blur-3xl" />
          <div className="absolute -bottom-10 right-0 h-56 w-56 rounded-full bg-debt/30 blur-3xl" />
          <h1 className="relative text-[30px] font-light leading-tight">Know where every dollar goes.</h1>
          <p className="relative text-sm text-white/60">Budgets, actuals and net worth in one place.</p>
        </div>
        <form onSubmit={submit} className="flex flex-col justify-center gap-4 px-8 py-10">
          <Logo dark />
          <div>
            <h2 className="text-[30px] font-light">Welcome back</h2>
            <p className="text-sm text-muted">Log in to your account</p>
          </div>
          <label className="text-xs text-muted">
            Email
            <input className="mt-1 w-full rounded-xl bg-soft px-3 py-2.5 text-sm text-ink outline-none" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="text-xs text-muted">
            Password
            <input className="mt-1 w-full rounded-xl bg-soft px-3 py-2.5 text-sm text-ink outline-none" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {err && <p className="text-xs text-expense">{err}</p>}
          <button disabled={busy} className="mt-2 rounded-full bg-ink py-3 text-sm font-medium text-white disabled:opacity-60">
            {busy ? "Signing in…" : "Login"}
          </button>
        </form>
      </div>
    </div>
  );
}
