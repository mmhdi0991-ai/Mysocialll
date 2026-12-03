import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, LockKeyhole, Mail, UserRound } from "lucide-react";
import { supabase } from "./supabaseClient";

export const AuthScreen: React.FC = () => {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (mode === "signup") {
        const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_.]/g, "");
        if (cleanUsername.length < 3) throw new Error("Username must contain at least 3 letters or numbers.");
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { username: cleanUsername, display_name: username.trim() } },
        });
        if (authError) throw authError;
        if (!data.session) {
          setNotice("Account created. Check your email to confirm your address, then sign in.");
        } else {
          setNotice("Your account is ready.");
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#070707] text-white flex items-center justify-center px-5 py-10">
      <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
        <div className="text-center mb-9">
          <div className="mx-auto mb-5 h-14 w-14 rounded-2xl border border-[#d4b98c]/30 bg-[#d4b98c]/10 flex items-center justify-center">
            <span className="text-2xl font-semibold text-[#d4b98c]">M.</span>
          </div>
          <p className="text-[11px] uppercase tracking-[0.32em] text-[#d4b98c] mb-3">Your world. Your people.</p>
          <h1 className="text-3xl font-semibold tracking-tight">My Social</h1>
          <p className="text-sm text-zinc-500 mt-2">{mode === "signin" ? "Sign in to continue to your community." : "Create your account and join the community."}</p>
        </div>

        <form onSubmit={submit} className="rounded-3xl border border-white/10 bg-white/[0.035] p-6 sm:p-8 shadow-2xl space-y-4">
          {mode === "signup" && (
            <label className="block">
              <span className="text-xs text-zinc-400 mb-2 block">Username</span>
              <span className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/30 px-4">
                <UserRound className="w-4 h-4 text-[#d4b98c]" />
                <input required minLength={3} maxLength={24} value={username} onChange={e => setUsername(e.target.value)} placeholder="your_username" className="w-full bg-transparent py-3.5 text-sm outline-none placeholder:text-zinc-600" />
              </span>
            </label>
          )}
          <label className="block">
            <span className="text-xs text-zinc-400 mb-2 block">Email address</span>
            <span className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/30 px-4">
              <Mail className="w-4 h-4 text-[#d4b98c]" />
              <input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className="w-full bg-transparent py-3.5 text-sm outline-none placeholder:text-zinc-600" />
            </span>
          </label>
          <label className="block">
            <span className="text-xs text-zinc-400 mb-2 block">Password</span>
            <span className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/30 px-4">
              <LockKeyhole className="w-4 h-4 text-[#d4b98c]" />
              <input required minLength={6} type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" className="w-full bg-transparent py-3.5 text-sm outline-none placeholder:text-zinc-600" />
            </span>
          </label>

          {error && <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2.5 text-xs text-red-300">{error}</p>}
          {notice && <p role="status" className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-300">{notice}</p>}

          <button disabled={busy} className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#d4b98c] py-3.5 text-sm font-semibold text-[#17130d] disabled:opacity-60">
            {busy ? "Please wait..." : mode === "signin" ? "Sign in" : "Create account"}
            {!busy && <ArrowRight className="w-4 h-4" />}
          </button>

          <p className="text-center text-xs text-zinc-500 pt-2">
            {mode === "signin" ? "New to My Social?" : "Already have an account?"}{" "}
            <button type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); setNotice(""); }} className="font-semibold text-[#d4b98c]">
              {mode === "signin" ? "Create account" : "Sign in"}
            </button>
          </p>
        </form>
        <p className="text-center text-[10px] text-zinc-600 mt-6">Secure account access powered by Supabase</p>
      </motion.section>
    </main>
  );
};
