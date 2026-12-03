import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound, Sparkles, AtSign, ShieldCheck } from "lucide-react";
import { supabase } from "./supabaseClient";

export const AuthScreen: React.FC = () => {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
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
        setNotice(!data.session
          ? "Your account has been created. Check your email to confirm your address, then sign in."
          : "Your account is ready. Welcome to My Social.");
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

  const resetPassword = async () => {
    setError("");
    setNotice("");
    if (!email.trim()) {
      setError("Enter your email address first, then choose Forgot password.");
      return;
    }
    setResetBusy(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + window.location.pathname,
    });
    setResetBusy(false);
    if (resetError) setError(resetError.message);
    else setNotice("If an account exists for this email, a password reset link has been sent.");
  };

  const switchMode = () => {
    setMode(mode === "signin" ? "signup" : "signin");
    setError("");
    setNotice("");
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#080908] text-white selection:bg-[#d4b98c]/30">
      <div className="pointer-events-none absolute -left-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-[#b99a69]/[0.09] blur-[110px]" />
      <div className="pointer-events-none absolute -bottom-48 -right-36 h-[30rem] w-[30rem] rounded-full bg-[#8c7048]/[0.08] blur-[120px]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.13]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px)", backgroundSize: "54px 54px", maskImage: "linear-gradient(to bottom, black, transparent 85%)" }} />

      <div className="relative mx-auto flex min-h-screen w-full max-w-[1180px] items-center justify-center px-5 py-8 sm:px-8 lg:py-12">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, ease: "easeOut" }} className="grid w-full overflow-hidden rounded-[30px] border border-white/[0.09] bg-[#10110f]/90 shadow-[0_35px_120px_rgba(0,0,0,.55)] backdrop-blur-xl lg:min-h-[650px] lg:grid-cols-[1.02fr_.98fr]">
          <section className="relative hidden flex-col justify-between overflow-hidden border-r border-white/[0.07] bg-[radial-gradient(ellipse_at_18%_18%,rgba(212,185,140,.17),transparent_42%),linear-gradient(145deg,#191a16,#0d0e0c_65%)] p-12 lg:flex xl:p-16">
            <div className="absolute -right-24 top-28 h-80 w-80 rounded-full border border-[#d4b98c]/10" />
            <div className="absolute -right-12 top-40 h-56 w-56 rounded-full border border-[#d4b98c]/10" />
            <div className="relative flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#d4b98c]/30 bg-[#d4b98c]/10 text-lg font-semibold text-[#e2c89f]">M.</div>
              <span className="text-sm font-semibold tracking-[.22em] text-white">MY SOCIAL</span>
            </div>
            <div className="relative max-w-md">
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#d4b98c]/20 bg-[#d4b98c]/[0.07] px-3 py-1.5 text-[10px] uppercase tracking-[.2em] text-[#d9c19b]">
                <Sparkles className="h-3.5 w-3.5" /> A place to be you
              </div>
              <h2 className="text-5xl font-light leading-[1.12] tracking-[-.045em] xl:text-[3.6rem]">Your people.<br /><span className="font-semibold text-[#d4b98c]">Your moments.</span><br />Your world.</h2>
              <p className="mt-7 max-w-sm text-sm leading-7 text-zinc-400">A more personal space to share what matters, discover new perspectives and stay close to your community.</p>
            </div>
            <div className="relative flex items-center justify-between text-[10px] uppercase tracking-[.18em] text-zinc-600">
              <span>Connect · Create · Belong</span><span>EST. MY SOCIAL</span>
            </div>
          </section>

          <section className="flex items-center justify-center px-5 py-10 sm:px-10 lg:px-12 xl:px-16">
            <div className="w-full max-w-[390px]">
              <div className="mb-9 lg:hidden">
                <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#d4b98c]/30 bg-[#d4b98c]/10 text-xl font-semibold text-[#e2c89f]">M.</div>
                <p className="text-[10px] uppercase tracking-[.25em] text-[#d4b98c]">Your world. Your people.</p>
              </div>
              <div className="mb-8">
                <p className="mb-3 text-[10px] font-medium uppercase tracking-[.24em] text-[#bda47d]">{mode === "signin" ? "WELCOME BACK" : "JOIN THE COMMUNITY"}</p>
                <h1 className="text-[2rem] font-semibold tracking-[-.04em] text-white">{mode === "signin" ? "Sign in" : "Create your account"}</h1>
                <p className="mt-2 text-sm text-zinc-500">{mode === "signin" ? "Pick up right where you left off." : "Your space is just a few details away."}</p>
              </div>

              <form onSubmit={submit} className="space-y-5">
                {mode === "signup" && (
                  <label className="block">
                    <span className="mb-2 block text-[11px] font-medium tracking-wide text-zinc-400">USERNAME</span>
                    <span className="group flex h-[54px] items-center gap-3 rounded-2xl border border-white/[0.09] bg-white/[0.025] px-4 transition focus-within:border-[#d4b98c]/50 focus-within:bg-white/[0.045]">
                      <AtSign className="h-[17px] w-[17px] text-zinc-500 transition group-focus-within:text-[#d4b98c]" />
                      <input required minLength={3} maxLength={24} value={username} onChange={e => setUsername(e.target.value)} placeholder="your_username" autoComplete="username" className="h-full w-full bg-transparent text-sm text-white outline-none placeholder:text-zinc-700" />
                    </span>
                  </label>
                )}
                <label className="block">
                  <span className="mb-2 block text-[11px] font-medium tracking-wide text-zinc-400">EMAIL ADDRESS</span>
                  <span className="group flex h-[54px] items-center gap-3 rounded-2xl border border-white/[0.09] bg-white/[0.025] px-4 transition focus-within:border-[#d4b98c]/50 focus-within:bg-white/[0.045]">
                    <Mail className="h-[17px] w-[17px] text-zinc-500 transition group-focus-within:text-[#d4b98c]" />
                    <input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className="h-full w-full bg-transparent text-sm text-white outline-none placeholder:text-zinc-700" />
                  </span>
                </label>
                <label className="block">
                  <span className="mb-2 block text-[11px] font-medium tracking-wide text-zinc-400">PASSWORD</span>
                  <span className="group flex h-[54px] items-center gap-3 rounded-2xl border border-white/[0.09] bg-white/[0.025] px-4 transition focus-within:border-[#d4b98c]/50 focus-within:bg-white/[0.045]">
                    <LockKeyhole className="h-[17px] w-[17px] text-zinc-500 transition group-focus-within:text-[#d4b98c]" />
                    <input required minLength={6} type={showPassword ? "text" : "password"} autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" className="h-full w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-zinc-700" />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"} className="rounded-lg p-1 text-zinc-500 transition hover:text-[#d4b98c]">
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </span>
                </label>

                {mode === "signin" && <div className="-mt-2 flex justify-end"><button type="button" onClick={resetPassword} disabled={resetBusy} className="text-xs text-[#cbb38e] transition hover:text-[#ead7b7] disabled:opacity-50">{resetBusy ? "Sending link..." : "Forgot password?"}</button></div>}
                {error && <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/[0.08] px-3.5 py-3 text-xs leading-5 text-red-300">{error}</p>}
                {notice && <p role="status" className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.08] px-3.5 py-3 text-xs leading-5 text-emerald-300">{notice}</p>}

                <button disabled={busy} className="group flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#d8bd94] via-[#c8aa7b] to-[#b99462] text-sm font-semibold text-[#17130d] shadow-[0_8px_28px_rgba(190,157,107,.16)] transition duration-200 hover:brightness-110 disabled:cursor-wait disabled:opacity-60">
                  {busy ? "Please wait..." : mode === "signin" ? "Continue to My Social" : "Create account"}
                  {!busy && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />}
                </button>
              </form>

              <div className="my-7 flex items-center gap-4"><div className="h-px flex-1 bg-white/[0.08]" /><span className="text-[10px] uppercase tracking-[.18em] text-zinc-600">MY SOCIAL</span><div className="h-px flex-1 bg-white/[0.08]" /></div>
              <p className="text-center text-sm text-zinc-500">
                {mode === "signin" ? "New around here?" : "Already have an account?"}{" "}
                <button type="button" onClick={switchMode} className="font-semibold text-[#d4b98c] transition hover:text-[#ead7b7]">{mode === "signin" ? "Create an account" : "Sign in"}</button>
              </p>
              <div className="mt-9 flex items-center justify-center gap-2 text-[10px] tracking-wide text-zinc-600"><ShieldCheck className="h-3.5 w-3.5" /> Secure sign-in powered by Supabase</div>
            </div>
          </section>
        </motion.div>
      </div>
    </main>
  );
};
