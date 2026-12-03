import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, Sparkles, AtSign, ShieldCheck, Compass, MessageCircle, Clapperboard, Users, ImagePlus, Radio, Heart, Bell, Globe2, Play, Search, Send, Plus } from "lucide-react";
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

  const features = [
    { icon: ImagePlus, label: "Share moments" },
    { icon: Clapperboard, label: "Watch & explore" },
    { icon: MessageCircle, label: "Chat together" },
    { icon: Users, label: "Find your people" },
    { icon: Radio, label: "Go live" },
    { icon: Compass, label: "Discover more" },
  ];

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#080908] text-white selection:bg-[#d4b98c]/30">
      <div className="pointer-events-none absolute -left-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-[#b99a69]/[0.10] blur-[110px]" />
      <div className="pointer-events-none absolute -bottom-48 -right-36 h-[30rem] w-[30rem] rounded-full bg-[#8c7048]/[0.09] blur-[120px]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.12]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px)", backgroundSize: "54px 54px", maskImage: "linear-gradient(to bottom, black, transparent 85%)" }} />

      <div className="relative mx-auto min-h-screen w-full max-w-[1240px] px-4 py-5 sm:px-7 sm:py-8 lg:flex lg:items-center lg:px-10 lg:py-10">
        <header className="mx-auto mb-7 flex w-full max-w-[1120px] items-center justify-between lg:absolute lg:left-10 lg:right-10 lg:top-8 lg:mb-0 lg:w-auto">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[14px] border border-[#d4b98c]/30 bg-[#d4b98c]/10 text-base font-semibold text-[#e2c89f] shadow-[0_0_30px_rgba(212,185,140,.08)]">M.</div>
            <div><p className="text-[12px] font-bold tracking-[.22em]">MY SOCIAL</p><p className="mt-0.5 text-[9px] tracking-[.16em] text-zinc-600">YOUR WORLD, CONNECTED</p></div>
          </div>
          <div className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.025] px-3 py-2 text-[10px] tracking-wide text-zinc-500 sm:flex"><Globe2 className="h-3.5 w-3.5 text-[#cbb38e]" /> ONE SPACE. MANY POSSIBILITIES.</div>
        </header>

        <div className="mx-auto grid w-full max-w-[1120px] items-center gap-8 lg:grid-cols-[1.08fr_.82fr] lg:gap-16 lg:pt-14">
          <section className="relative min-w-0">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#d4b98c]/20 bg-[#d4b98c]/[0.07] px-3 py-1.5 text-[9px] font-medium uppercase tracking-[.2em] text-[#d9c19b]">
              <Sparkles className="h-3.5 w-3.5" /> More than a social network
            </div>
            <h1 className="max-w-[650px] text-[2.45rem] font-semibold leading-[1.04] tracking-[-.055em] sm:text-5xl lg:text-[4.1rem]">Your entire social<br className="hidden sm:block" /> world, <span className="bg-gradient-to-r from-[#f0dfc2] via-[#d4b98c] to-[#a98758] bg-clip-text text-transparent">in one place.</span></h1>
            <p className="mt-4 max-w-[560px] text-[13px] leading-6 text-zinc-400 sm:text-sm sm:leading-7">Share your moments, discover fresh content, message your circle and find communities that feel like yours. Welcome to a more connected social experience.</p>

            <div className="mt-6 grid grid-cols-3 gap-2 sm:grid-cols-3 sm:gap-3">
              {features.map(({ icon: Icon, label }, index) => (
                <motion.div key={label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.06 }} className="flex min-h-[58px] items-center gap-2 rounded-2xl border border-white/[0.075] bg-white/[0.035] px-2.5 py-3 sm:gap-3 sm:px-3.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#d4b98c]/[0.10] text-[#d4b98c]"><Icon className="h-4 w-4" /></span>
                  <span className="text-[10px] leading-4 text-zinc-300 sm:text-xs">{label}</span>
                </motion.div>
              ))}
            </div>

            <div className="relative mt-6 hidden h-[205px] overflow-hidden rounded-[26px] border border-white/[0.09] bg-[linear-gradient(120deg,rgba(212,185,140,.10),rgba(255,255,255,.025)_45%,rgba(212,185,140,.06))] p-4 sm:block lg:mt-8 lg:h-[225px]">
              <div className="absolute -right-8 -top-20 h-56 w-56 rounded-full border border-[#d4b98c]/10" />
              <div className="absolute -right-1 -top-12 h-40 w-40 rounded-full border border-[#d4b98c]/10" />
              <div className="relative flex h-full items-start gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#d4b98c]/30 bg-[#d4b98c]/15 text-[#e2c89f]"><Users className="h-4 w-4" /></div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-white">One app. Every connection.</p>
                  <p className="mt-1 text-[10px] text-zinc-500">A glimpse of what brings your social world together.</p>
                  <div className="mt-5 grid grid-cols-3 gap-2">
                    <div className="rounded-xl border border-white/[0.08] bg-black/25 p-3"><div className="mb-3 flex h-7 w-7 items-center justify-center rounded-lg bg-[#d4b98c]/15 text-[#d4b98c]"><Heart className="h-3.5 w-3.5" /></div><p className="text-[10px] font-medium">Moments</p><p className="mt-1 text-[9px] text-zinc-600">Share your day</p></div>
                    <div className="rounded-xl border border-white/[0.08] bg-black/25 p-3"><div className="mb-3 flex h-7 w-7 items-center justify-center rounded-lg bg-[#d4b98c]/15 text-[#d4b98c]"><Send className="h-3.5 w-3.5" /></div><p className="text-[10px] font-medium">Messages</p><p className="mt-1 text-[9px] text-zinc-600">Stay in touch</p></div>
                    <div className="rounded-xl border border-white/[0.08] bg-black/25 p-3"><div className="mb-3 flex h-7 w-7 items-center justify-center rounded-lg bg-[#d4b98c]/15 text-[#d4b98c]"><Compass className="h-3.5 w-3.5" /></div><p className="text-[10px] font-medium">Explore</p><p className="mt-1 text-[9px] text-zinc-600">Find something new</p></div>
                  </div>
                </div>
                <div className="hidden rounded-full border border-[#d4b98c]/20 bg-[#d4b98c]/[0.07] px-2.5 py-1 text-[9px] text-[#d9c19b] md:block">ALL IN ONE</div>
              </div>
            </div>
            <div className="mt-5 hidden items-center gap-5 text-[10px] text-zinc-600 lg:flex"><span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-[#bda47d]" /> Your account, your space</span><span className="h-1 w-1 rounded-full bg-zinc-700" /><span>Connect · Create · Discover</span></div>
          </section>

          <motion.section initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5, ease: "easeOut" }} className="relative mx-auto w-full max-w-[440px] rounded-[28px] border border-white/[0.10] bg-[#11120f]/95 p-5 shadow-[0_30px_100px_rgba(0,0,0,.5)] backdrop-blur-xl sm:p-8 lg:p-9">
            <div className="mb-7">
              <p className="mb-2 text-[9px] font-semibold uppercase tracking-[.24em] text-[#bda47d]">{mode === "signin" ? "WELCOME BACK TO YOUR WORLD" : "YOUR SOCIAL WORLD STARTS HERE"}</p>
              <h2 className="text-[1.8rem] font-semibold tracking-[-.045em] text-white">{mode === "signin" ? "Good to see you." : "Join My Social."}</h2>
              <p className="mt-2 text-xs leading-5 text-zinc-500">{mode === "signin" ? "Sign in and reconnect with everything happening around you." : "Create your account and bring your world together."}</p>
            </div>

            <form onSubmit={submit} className="space-y-4">
              {mode === "signup" && (
                <label className="block">
                  <span className="mb-2 block text-[10px] font-medium tracking-wide text-zinc-400">USERNAME</span>
                  <span className="group flex h-[52px] items-center gap-3 rounded-xl border border-white/[0.09] bg-black/25 px-4 transition focus-within:border-[#d4b98c]/50 focus-within:bg-white/[0.035]">
                    <AtSign className="h-4 w-4 text-zinc-500 group-focus-within:text-[#d4b98c]" />
                    <input required minLength={3} maxLength={24} value={username} onChange={e => setUsername(e.target.value)} placeholder="your_username" autoComplete="username" className="h-full w-full bg-transparent text-sm text-white outline-none placeholder:text-zinc-700" />
                  </span>
                </label>
              )}
              <label className="block">
                <span className="mb-2 block text-[10px] font-medium tracking-wide text-zinc-400">EMAIL ADDRESS</span>
                <span className="group flex h-[52px] items-center gap-3 rounded-xl border border-white/[0.09] bg-black/25 px-4 transition focus-within:border-[#d4b98c]/50 focus-within:bg-white/[0.035]">
                  <Mail className="h-4 w-4 text-zinc-500 group-focus-within:text-[#d4b98c]" />
                  <input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className="h-full w-full bg-transparent text-sm text-white outline-none placeholder:text-zinc-700" />
                </span>
              </label>
              <label className="block">
                <span className="mb-2 block text-[10px] font-medium tracking-wide text-zinc-400">PASSWORD</span>
                <span className="group flex h-[52px] items-center gap-3 rounded-xl border border-white/[0.09] bg-black/25 px-4 transition focus-within:border-[#d4b98c]/50 focus-within:bg-white/[0.035]">
                  <LockKeyhole className="h-4 w-4 shrink-0 text-zinc-500 group-focus-within:text-[#d4b98c]" />
                  <input required minLength={6} type={showPassword ? "text" : "password"} autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" className="h-full w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-zinc-700" />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"} className="rounded-lg p-1 text-zinc-500 transition hover:text-[#d4b98c]">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                </span>
              </label>
              {mode === "signin" && <div className="-mt-1 flex justify-end"><button type="button" onClick={resetPassword} disabled={resetBusy} className="text-[11px] text-[#cbb38e] transition hover:text-[#ead7b7] disabled:opacity-50">{resetBusy ? "Sending link..." : "Forgot password?"}</button></div>}
              {error && <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/[0.08] px-3.5 py-3 text-xs leading-5 text-red-300">{error}</p>}
              {notice && <p role="status" className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.08] px-3.5 py-3 text-xs leading-5 text-emerald-300">{notice}</p>}
              <button disabled={busy} className="group flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#d8bd94] via-[#c8aa7b] to-[#b99462] text-sm font-semibold text-[#17130d] shadow-[0_8px_28px_rgba(190,157,107,.16)] transition duration-200 hover:brightness-110 disabled:cursor-wait disabled:opacity-60">
                {busy ? "Please wait..." : mode === "signin" ? "Enter My Social" : "Create my account"}
                {!busy && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />}
              </button>
            </form>

            <div className="my-6 flex items-center gap-3"><div className="h-px flex-1 bg-white/[0.08]" /><span className="text-[9px] uppercase tracking-[.18em] text-zinc-600">MY SOCIAL</span><div className="h-px flex-1 bg-white/[0.08]" /></div>
            <p className="text-center text-xs text-zinc-500">{mode === "signin" ? "New to the community?" : "Already have an account?"}{" "}<button type="button" onClick={switchMode} className="font-semibold text-[#d4b98c] transition hover:text-[#ead7b7]">{mode === "signin" ? "Create an account" : "Sign in"}</button></p>
            <div className="mt-7 flex items-center justify-center gap-2 text-[9px] tracking-wide text-zinc-600"><ShieldCheck className="h-3.5 w-3.5" /> Secure account access</div>
          </motion.section>
        </div>

        <footer className="mx-auto mt-7 flex w-full max-w-[1120px] items-center justify-between text-[9px] tracking-wide text-zinc-700 lg:absolute lg:bottom-5 lg:left-10 lg:right-10 lg:mt-0 lg:w-auto"><span>© MY SOCIAL</span><span>CONNECT · CREATE · BELONG</span></footer>
      </div>
    </main>
  );
};
