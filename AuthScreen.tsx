import React, { useState } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, AtSign, ShieldCheck, Users, Compass, MessageCircle } from "lucide-react";
import { supabase } from "./supabaseClient";

const REDIRECT_URL = "https://mmhdi0991-ai.github.io/Mysocialll/";

export const AuthScreen: React.FC = () => {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmationPending, setConfirmationPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (mode === "signup") {
        const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_.]/g, "");
        if (cleanUsername.length < 3) throw new Error("نام کاربری باید حداقل ۳ کاراکتر داشته باشد.");
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { username: cleanUsername, display_name: username.trim() },
            emailRedirectTo: REDIRECT_URL,
          },
        });
        if (authError) throw authError;
        if (data.session) {
          setNotice("حساب شما ساخته شد؛ در حال ورود به My Social هستید.");
          setConfirmationPending(false);
        } else {
          setConfirmationPending(true);
          setNotice("حساب ساخته شد. برای فعال‌سازی، ایمیل تأیید Supabase را باز کن و روی لینک تأیید بزن؛ بعد به همین صفحه برمی‌گردی و می‌توانی وارد شوی.");
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) {
          if (/email not confirmed/i.test(authError.message)) {
            setConfirmationPending(true);
            throw new Error("ایمیل هنوز تأیید نشده است. صندوق ورودی یا پوشه Spam را بررسی کن و لینک تأیید را بزن.");
          }
          if (/invalid login credentials/i.test(authError.message)) {
            throw new Error("ایمیل یا رمز عبور اشتباه است. اگر هنوز حساب نساخته‌ای، گزینه ساخت حساب را انتخاب کن.");
          }
          throw authError;
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "ورود انجام نشد. دوباره تلاش کن.");
    } finally {
      setBusy(false);
    }
  };

  const resendConfirmation = async () => {
    setError("");
    setNotice("");
    if (!email.trim()) {
      setError("ابتدا ایمیلت را وارد کن.");
      return;
    }
    setResendBusy(true);
    const { error: resendError } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: REDIRECT_URL },
    });
    setResendBusy(false);
    if (resendError) setError(resendError.message);
    else setNotice("اگر حساب تأییدنشده‌ای با این ایمیل وجود داشته باشد، لینک تازه‌ای ارسال می‌شود. پوشه Spam را هم بررسی کن.");
  };

  const resetPassword = async () => {
    setError("");
    setNotice("");
    if (!email.trim()) {
      setError("ابتدا ایمیلت را وارد کن.");
      return;
    }
    setResetBusy(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: REDIRECT_URL });
    setResetBusy(false);
    if (resetError) setError(resetError.message);
    else setNotice("اگر حسابی با این ایمیل وجود داشته باشد، لینک بازیابی رمز ارسال می‌شود.");
  };

  const switchMode = (next: "signin" | "signup") => {
    setMode(next);
    setError("");
    setNotice("");
    setConfirmationPending(false);
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#090a09] px-4 py-8 text-white">
      <div className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-[#c5a678]/[0.09] blur-[110px]" />
      <div className="pointer-events-none absolute -bottom-48 -right-32 h-96 w-96 rounded-full bg-[#c5a678]/[0.07] blur-[110px]" />

      <div className="relative grid w-full max-w-[980px] overflow-hidden rounded-[26px] border border-white/[0.09] bg-[#111310] shadow-[0_30px_100px_rgba(0,0,0,.5)] lg:grid-cols-[1fr_420px]">
        <section className="flex flex-col justify-between p-7 sm:p-10 lg:p-12">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#d4b98c]/30 bg-[#d4b98c]/10 text-lg font-bold text-[#e2c89f]">M.</div>
            <div><p className="text-sm font-bold tracking-[.2em]">MY SOCIAL</p><p className="mt-1 text-[9px] tracking-[.16em] text-zinc-500">ONE WORLD. EVERY CONNECTION.</p></div>
          </div>

          <div className="py-9 lg:py-16">
            <p className="mb-4 text-[10px] font-semibold uppercase tracking-[.24em] text-[#cbb38e]">YOUR SOCIAL UNIVERSE</p>
            <h1 className="max-w-[520px] text-4xl font-semibold leading-[1.08] tracking-[-.05em] sm:text-5xl">Everything social.<br /><span className="text-[#d4b98c]">All in one place.</span></h1>
            <p className="mt-5 max-w-[440px] text-sm leading-7 text-zinc-400">Share moments, discover what inspires you and keep every conversation close. Your people and your interests, together.</p>
            <div className="mt-8 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.035] px-3 py-2 text-xs text-zinc-300"><Users className="h-3.5 w-3.5 text-[#d4b98c]" /> Community</span>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.035] px-3 py-2 text-xs text-zinc-300"><Compass className="h-3.5 w-3.5 text-[#d4b98c]" /> Discover</span>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.035] px-3 py-2 text-xs text-zinc-300"><MessageCircle className="h-3.5 w-3.5 text-[#d4b98c]" /> Connect</span>
            </div>
          </div>

          <div className="hidden items-center gap-2 text-[10px] text-zinc-600 sm:flex"><ShieldCheck className="h-3.5 w-3.5 text-[#bda47d]" /> A single home for your social life</div>
        </section>

        <section className="border-t border-white/[0.08] bg-[#0d0f0d] p-6 sm:p-9 lg:border-l lg:border-t-0 lg:p-10">
          <div className="mb-8">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[.2em] text-[#bda47d]">{mode === "signin" ? "WELCOME BACK" : "GET STARTED"}</p>
            <h2 className="text-2xl font-semibold tracking-tight">{mode === "signin" ? "Sign in to your world" : "Create your account"}</h2>
            <p className="mt-2 text-xs leading-5 text-zinc-500">{mode === "signin" ? "Enter your details to continue." : "A few details and you're in."}</p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === "signup" && (
              <label className="block">
                <span className="mb-2 block text-[10px] font-medium text-zinc-400">USERNAME</span>
                <span className="flex h-12 items-center gap-3 rounded-xl border border-white/[0.09] bg-black/25 px-3.5 focus-within:border-[#d4b98c]/50">
                  <AtSign className="h-4 w-4 text-zinc-500" />
                  <input required minLength={3} maxLength={24} value={username} onChange={e => setUsername(e.target.value)} placeholder="your_username" autoComplete="username" className="h-full w-full bg-transparent text-sm outline-none placeholder:text-zinc-700" />
                </span>
              </label>
            )}
            <label className="block">
              <span className="mb-2 block text-[10px] font-medium text-zinc-400">EMAIL</span>
              <span className="flex h-12 items-center gap-3 rounded-xl border border-white/[0.09] bg-black/25 px-3.5 focus-within:border-[#d4b98c]/50">
                <Mail className="h-4 w-4 text-zinc-500" />
                <input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className="h-full w-full bg-transparent text-sm outline-none placeholder:text-zinc-700" />
              </span>
            </label>
            <label className="block">
              <span className="mb-2 block text-[10px] font-medium text-zinc-400">PASSWORD</span>
              <span className="flex h-12 items-center gap-3 rounded-xl border border-white/[0.09] bg-black/25 px-3.5 focus-within:border-[#d4b98c]/50">
                <LockKeyhole className="h-4 w-4 shrink-0 text-zinc-500" />
                <input required minLength={6} type={showPassword ? "text" : "password"} autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" className="h-full w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-zinc-700" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label="Toggle password visibility" className="p-1 text-zinc-500 hover:text-[#d4b98c]">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
              </span>
            </label>

            {mode === "signin" && <div className="-mt-1 text-right"><button type="button" onClick={resetPassword} disabled={resetBusy} className="text-[11px] text-[#cbb38e] hover:text-[#ead7b7]">{resetBusy ? "Sending..." : "Forgot password?"}</button></div>}
            {error && <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/[0.08] px-3 py-2.5 text-xs leading-5 text-red-300">{error}</p>}
            {notice && <p role="status" className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.08] px-3 py-2.5 text-xs leading-5 text-emerald-300">{notice}</p>}
            {confirmationPending && <button type="button" onClick={resendConfirmation} disabled={resendBusy} className="w-full rounded-xl border border-white/[0.10] px-3 py-2.5 text-xs text-zinc-300 hover:bg-white/[0.04]">{resendBusy ? "Sending confirmation..." : "Resend confirmation email"}</button>}

            <button type="submit" disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#d4b98c] text-sm font-semibold text-[#17130d] transition hover:bg-[#e1c69b] disabled:cursor-wait disabled:opacity-60">
              {busy ? "Please wait..." : mode === "signin" ? "Sign in" : "Create account"}
              {!busy && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <p className="mt-7 text-center text-xs text-zinc-500">
            {mode === "signin" ? "New to My Social?" : "Already have an account?"}{" "}
            <button type="button" onClick={() => switchMode(mode === "signin" ? "signup" : "signin")} className="font-semibold text-[#d4b98c] hover:text-[#ead7b7]">{mode === "signin" ? "Create account" : "Sign in"}</button>
          </p>
          <div className="mt-7 flex items-center justify-center gap-2 text-[9px] text-zinc-600"><ShieldCheck className="h-3.5 w-3.5" /> Secure account access</div>
        </section>
      </div>
    </main>
  );
};
