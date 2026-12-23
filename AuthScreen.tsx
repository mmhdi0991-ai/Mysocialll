import React, { useState } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, AtSign, ShieldCheck, Users, Compass, MessageCircle, KeyRound, ArrowLeft } from "lucide-react";
import { supabase } from "./supabaseClient";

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
  const [verificationMode, setVerificationMode] = useState(false);

  const normalizeEmail = (value: string) => value.trim().toLowerCase();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanEmail = normalizeEmail(email);
    setEmail(cleanEmail);
    setError("");
    setNotice("");
    if (!cleanEmail) {
      setError("آدرس ایمیل را وارد کن.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "signup") {
        const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_.]/g, "");
        if (cleanUsername.length < 3) throw new Error("نام کاربری باید حداقل ۳ کاراکتر داشته باشد.");
        const { data, error: authError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { data: { username: cleanUsername, display_name: username.trim() }, emailRedirectTo: `${window.location.origin}${window.location.pathname}` },
        });
        if (authError) throw authError;
        // Supabase intentionally returns an empty identities array for an email
        // that already belongs to an account. Do not imply that a new signup
        // confirmation email was sent in that case.
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setVerificationMode(true);
          setNotice("این ایمیل قبلاً ثبت شده است. اگر حساب هنوز تأیید نشده، لینک تأیید را دوباره درخواست کن؛ در غیر این صورت وارد حساب شو.");
          return;
        }
        if (data.session?.user) {
          await ensureSignupProfile(data.session.user);
          setNotice("حساب شما ساخته شد؛ در حال ورود به My Social هستید.");
          setVerificationMode(false);
        } else {
          setVerificationMode(true);
          setNotice("درخواست ساخت حساب ثبت شد. ایمیلت را باز کن و روی لینک تأیید My Social بزن؛ سپس به برنامه برگرد.");
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (authError) {
          if (/email not confirmed/i.test(authError.message)) {
            setVerificationMode(true);
            setNotice("ایمیل این حساب هنوز تأیید نشده است. لینک تأیید را دوباره درخواست کن.");
            return;
          }
          if (/invalid login credentials/i.test(authError.message)) {
            throw new Error("ایمیل یا رمز عبور اشتباه است. اگر هنوز حساب نساخته‌ای، گزینه ساخت حساب را انتخاب کن.");
          }
          throw authError;
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "عملیات انجام نشد. دوباره تلاش کن.");
    } finally {
      setBusy(false);
    }
  };

  const ensureSignupProfile = async (user: { id: string; email?: string; user_metadata?: Record<string, unknown> }) => {
    const { data: existingProfile, error: lookupError } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (existingProfile) return;

    const metadata = user.user_metadata || {};
    const emailName = (user.email || "").split("@")[0];
    const rawUsername = String(metadata.username || username || emailName || `member_${user.id.slice(0, 8)}`);
    let cleanUsername = rawUsername.trim().toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 24);
    if (cleanUsername.length < 3) cleanUsername = `member_${user.id.slice(0, 8)}`;

    const { data: usernameOwner, error: usernameLookupError } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", cleanUsername)
      .maybeSingle();
    if (usernameLookupError) throw usernameLookupError;
    if (usernameOwner && usernameOwner.id !== user.id) {
      cleanUsername = `${cleanUsername.slice(0, 16)}_${user.id.slice(0, 6)}`;
    }

    const displayName = String(metadata.display_name || username.trim() || emailName || cleanUsername).slice(0, 60);
    const { error: profileError } = await supabase.from("profiles").upsert({
      id: user.id,
      username: cleanUsername,
      display_name: displayName,
      bio: "",
      website: "",
      avatar_url: "",
      updated_at: new Date().toISOString(),
    }, { onConflict: "id" });
    if (profileError) throw profileError;
  };

  const resendCode = async () => {
    setError("");
    setNotice("");
    if (!email.trim()) {
      setError("ابتدا ایمیلت را وارد کن.");
      return;
    }
    setResendBusy(true);
    try {
      const cleanEmail = normalizeEmail(email);
      setEmail(cleanEmail);
      const { error: resendError } = await supabase.auth.resend({ type: "signup", email: cleanEmail, options: { emailRedirectTo: `${window.location.origin}${window.location.pathname}` } });
      if (resendError) throw resendError;
      setNotice("اگر حساب تأییدنشده‌ای با این ایمیل وجود داشته باشد، لینک تأیید تازه ارسال می‌شود. پوشه Spam را هم بررسی کن.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "ارسال مجدد کد انجام نشد.");
    } finally {
      setResendBusy(false);
    }
  };

  const resetPassword = async () => {
    setError("");
    setNotice("");
    if (!email.trim()) {
      setError("ابتدا ایمیلت را وارد کن.");
      return;
    }
    setResetBusy(true);
    try {
      const cleanEmail = normalizeEmail(email);
      setEmail(cleanEmail);
      const redirectTo = `${window.location.origin}${window.location.pathname}`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
      if (resetError) throw resetError;
      setNotice("اگر حسابی با این ایمیل وجود داشته باشد، لینک بازیابی رمز ارسال می‌شود.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "ارسال لینک بازیابی انجام نشد. دوباره تلاش کن.");
    } finally {
      setResetBusy(false);
    }
  };

  const switchMode = (next: "signin" | "signup") => {
    setMode(next);
    setError("");
    setNotice("");
    setVerificationMode(false);
  };

  const friendlyError = (value: unknown, fallback: string) => {
    const raw = value instanceof Error ? value.message : String(value || "");
    if (/email address not authorized|failed to send.*email|error sending confirmation email/i.test(raw)) return "ارسال ایمیل توسط سرویس فعلی Supabase انجام نشد. برای ارسال لینک به همه کاربران باید SMTP اختصاصی و قالب تأیید ایمیل دارای لینک تأیید تنظیم شود.";
    if (/over_email_send_rate_limit|rate limit|too many requests/i.test(raw)) return "تعداد درخواست‌های ارسال کد زیاد شده است. کمی صبر کن و دوباره تلاش کن.";
    if (/invalid.*otp|otp.*expired|token has expired/i.test(raw)) return "کد واردشده معتبر نیست یا زمان آن تمام شده است. کد تازه بگیر.";
    return raw || fallback;
  };

  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-[#050505] px-4 pb-8 pt-24 text-white selection:bg-[#d7ad58]/30 sm:px-6 sm:pb-10 lg:px-10 lg:pb-12 lg:pt-28">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[420px] w-[420px] rounded-full bg-[#b9852e]/[.07] blur-[120px]" />
        <div className="absolute -right-48 bottom-[-8rem] h-[480px] w-[480px] rounded-full bg-[#b9852e]/[.05] blur-[140px]" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
      </div>
      <nav aria-label="My Social" className="absolute left-4 right-4 top-5 z-20 mx-auto flex max-w-[1280px] items-center justify-between sm:left-6 sm:right-6 lg:left-10 lg:right-10"><div className="flex items-center gap-3"><img src="./icon.svg" alt="" className="h-9 w-9 object-contain" /><span className="text-lg font-semibold tracking-tight">My <span className="text-[#d8ad5b]">Social</span></span><span className="hidden h-6 w-px bg-white/10 sm:block" /><span className="hidden text-[10px] tracking-[.22em] text-white/35 sm:block">YOUR SOCIAL WORLD</span></div><div className="hidden items-center gap-6 text-xs text-white/45 md:flex"><span>A PLACE TO CONNECT</span><span className="h-1 w-1 rounded-full bg-[#d8ad5b]/70" /><span>MADE FOR MOMENTS</span></div><span className="rounded-full border border-white/10 bg-white/[.035] px-3 py-2 text-[10px] tracking-[.14em] text-white/45">SECURE ACCESS</span></nav>
      <div className="relative z-10 mx-auto grid w-full max-w-[1180px] grid-cols-1 gap-7 lg:grid-cols-[1.08fr_.92fr] lg:items-center lg:gap-16">
        <header className="mb-1 flex flex-col items-center text-center lg:mb-0 lg:items-start lg:text-left">
          <div className="relative mb-4 flex h-20 w-20 items-center justify-center rounded-[24px] border border-[#d9b66f]/30 bg-[#111] shadow-[0_12px_36px_rgba(0,0,0,.4),inset_0_1px_0_rgba(255,255,255,.08)]">
            <img src="./icon.svg" alt="My Social" className="h-16 w-16 object-contain" />
            <span className="absolute -inset-1.5 -z-10 rounded-[27px] border border-[#d6a64b]/10" />
          </div>
          <p className="text-3xl font-semibold tracking-[-.045em] text-white sm:text-[34px]">My <span className="bg-gradient-to-r from-[#f7dfaa] via-[#d7aa55] to-[#a9782c] bg-clip-text text-transparent">Social</span></p>
          <p className="mt-2 text-[9px] font-medium tracking-[.28em] text-white/45">CONNECT <span className="text-[#d6aa59]">•</span> SHARE <span className="text-[#d6aa59]">•</span> EXPLORE</p>
          <p className="mt-5 max-w-[430px] text-sm leading-8 text-white/55 sm:text-base">فضای شخصی تو برای ارتباط، اشتراک‌گذاری و کشف لحظه‌های تازه؛ همه‌چیز در یک تجربه ساده، امن و یکپارچه.</p>
          <div className="mt-8 grid w-full max-w-[470px] grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-center gap-3 rounded-2xl border border-white/[.08] bg-white/[.025] p-3.5"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#d7ad58]/20 bg-[#d7ad58]/[.08]"><Users className="h-5 w-5 text-[#dfb96f]" /></span><span><b className="block text-xs font-semibold text-white/85">ارتباط با دیگران</b><small className="mt-1 block text-[10px] text-white/40">دوستان و دنبال‌کننده‌ها</small></span></div>
            <div className="flex items-center gap-3 rounded-2xl border border-white/[.08] bg-white/[.025] p-3.5"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#d7ad58]/20 bg-[#d7ad58]/[.08]"><Compass className="h-5 w-5 text-[#dfb96f]" /></span><span><b className="block text-xs font-semibold text-white/85">کشف محتوای تازه</b><small className="mt-1 block text-[10px] text-white/40">پست‌ها، استوری‌ها و ریلز</small></span></div>
            <div className="flex items-center gap-3 rounded-2xl border border-white/[.08] bg-white/[.025] p-3.5"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#d7ad58]/20 bg-[#d7ad58]/[.08]"><MessageCircle className="h-5 w-5 text-[#dfb96f]" /></span><span><b className="block text-xs font-semibold text-white/85">گفت‌وگوی مستقیم</b><small className="mt-1 block text-[10px] text-white/40">پیام‌رسانی در یک فضا</small></span></div>
            <div className="flex items-center gap-3 rounded-2xl border border-white/[.08] bg-white/[.025] p-3.5"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#d7ad58]/20 bg-[#d7ad58]/[.08]"><ShieldCheck className="h-5 w-5 text-[#dfb96f]" /></span><span><b className="block text-xs font-semibold text-white/85">حریم خصوصی</b><small className="mt-1 block text-[10px] text-white/40">کنترل‌های حساب کاربری</small></span></div>
          </div>
          <div className="relative mt-7 hidden h-[145px] w-full max-w-[470px] overflow-hidden rounded-[24px] border border-[#d7ad58]/15 bg-gradient-to-br from-[#19150f] via-[#0e0e0e] to-[#080808] p-5 sm:block">
            <div className="absolute -right-8 -top-20 h-56 w-56 rounded-full border border-[#d7ad58]/15" /><div className="absolute -right-1 -top-14 h-44 w-44 rounded-full border border-[#d7ad58]/10" /><div className="absolute bottom-0 right-12 h-24 w-24 rounded-full bg-[#c18b35]/10 blur-3xl" />
            <div className="relative flex h-full items-center justify-between"><div><p className="text-[9px] tracking-[.24em] text-[#d9b56f]">A MORE PERSONAL SPACE</p><p className="mt-2 text-lg font-medium text-white/90">لحظه‌های تو، <span className="text-[#d9b56f]">ارتباط‌های تو</span></p><p className="mt-1 text-[10px] text-white/40">همه‌چیز از ورود تو شروع می‌شود.</p></div><div className="relative mr-5 h-[118px] w-[67px] rotate-[8deg] rounded-[18px] border border-white/25 bg-[#030303] p-1.5 shadow-[0_12px_35px_rgba(0,0,0,.6)]"><div className="flex h-full flex-col overflow-hidden rounded-[13px] border border-white/10 bg-gradient-to-b from-[#28221a] via-[#111] to-[#080808] p-1.5"><div className="mx-auto mt-0.5 h-1 w-6 rounded-full bg-white/20" /><div className="mt-3 flex gap-1"><i className="h-4 w-4 rounded-full border border-[#d7ad58] bg-[#776047]" /><i className="h-4 w-4 rounded-full border border-[#d7ad58] bg-[#4b5554]" /><i className="h-4 w-4 rounded-full border border-[#d7ad58] bg-[#8b7255]" /></div><div className="mt-2 h-10 rounded-md bg-gradient-to-br from-[#9b7040]/70 via-[#33302a] to-[#111]" /><div className="mt-2 h-1 w-8 rounded bg-white/30" /><div className="mt-1 h-1 w-12 rounded bg-white/10" /></div></div></div>
          </div>
        </header>
        <section className="relative min-w-0 overflow-hidden rounded-[26px] border border-white/10 bg-[#101010]/95 p-5 shadow-[0_24px_80px_rgba(0,0,0,.48),inset_0_1px_0_rgba(255,255,255,.04)] sm:p-7 lg:p-8">
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-[#c8953e]/[.06] blur-[80px]" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -left-16 h-48 w-48 rounded-full bg-[#c8953e]/[.04] blur-[80px]" />
          <div className="relative mb-6 text-center">
            <p className="mb-2 text-[10px] font-semibold tracking-[.25em] text-[#d9b56f]">{verificationMode ? "SECURE VERIFICATION" : mode === "signin" ? "WELCOME BACK" : "YOUR SOCIAL SPACE"}</p>
            <h1 className="text-[25px] font-semibold tracking-tight text-white">{verificationMode ? "تأیید ایمیل" : mode === "signin" ? "خوش برگشتی" : "به My Social بپیوند"}</h1>
            <p className="mx-auto mt-2 max-w-[300px] text-[12px] leading-6 text-white/55">{verificationMode ? "لینک امن داخل ایمیلت را باز کن تا حسابت فعال شود." : mode === "signin" ? "برای ادامه، وارد حساب کاربری خودت شو." : "حساب خودت را بساز و ارتباطاتت را گسترش بده."}</p>
          </div>
          {!verificationMode && (
            <div className="relative mb-5 grid grid-cols-2 rounded-full border border-white/10 bg-black/45 p-1">
              <button type="button" onClick={() => switchMode("signin")} className={mode === "signin" ? "h-11 rounded-full border border-[#f1d28d]/80 bg-gradient-to-b from-[#f8dfa7] to-[#c18b35] text-[13px] font-semibold text-[#17120a] shadow-[0_0_22px_rgba(220,172,78,.22)]" : "h-11 rounded-full text-[13px] font-semibold text-white/55 hover:text-white"}>ورود</button>
              <button type="button" onClick={() => switchMode("signup")} className={mode === "signup" ? "h-11 rounded-full border border-[#f1d28d]/80 bg-gradient-to-b from-[#f8dfa7] to-[#c18b35] text-[13px] font-semibold text-[#17120a] shadow-[0_0_22px_rgba(220,172,78,.22)]" : "h-11 rounded-full text-[13px] font-semibold text-white/55 hover:text-white"}>ساخت حساب</button>
            </div>
          )}
          {verificationMode ? (
            <div className="relative space-y-4">
              <div className="rounded-2xl border border-[#d5ae69]/25 bg-black/35 p-4">
                <div className="mb-1 flex items-center gap-2 text-[#e2bd78]"><Mail className="h-4 w-4" /><span className="text-[11px] font-semibold">لینک تأیید برای این ایمیل</span></div>
                <p className="break-all text-sm text-white/80">{email}</p>
              </div>
              {error && <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2.5 text-xs leading-5 text-rose-200">{friendlyError(error, "ارسال لینک تأیید انجام نشد.")}</p>}
              {notice && <p role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2.5 text-xs leading-5 text-emerald-200">{notice}</p>}
              <p className="rounded-xl border border-white/10 bg-white/[.04] px-3 py-3 text-xs leading-6 text-white/65">برای فعال‌سازی حساب، ایمیلت را باز کن و روی لینک تأیید بزن. بعد از بازگشت به My Social، حسابت به‌صورت خودکار وارد می‌شود. اگر ایمیل را نمی‌بینی، پوشه Spam را بررسی کن.</p>
              <button type="button" onClick={resendCode} disabled={resendBusy} className="w-full rounded-full bg-gradient-to-b from-[#ffe5ad] to-[#b98231] px-5 py-3.5 text-sm font-bold text-[#1b1409] disabled:opacity-50">{resendBusy ? "در حال ارسال…" : "ارسال دوباره لینک تأیید"}</button>
              <button type="button" onClick={() => { setVerificationMode(false); setError(""); setNotice(""); }} className="flex w-full items-center justify-center gap-2 py-1 text-xs text-white/45 hover:text-white/80"><ArrowLeft className="h-3.5 w-3.5" /> بازگشت به ورود</button>
            </div>
          ) : (
            <form onSubmit={submit} className="relative space-y-4">
              {mode === "signup" && <label className="block"><span className="mb-2 block text-[11px] font-medium text-white/65">نام کاربری</span><span className="flex h-[54px] items-center gap-3 rounded-xl border border-white/10 bg-white/[.035] px-4 transition-colors focus-within:border-[#d8ad5b]/70 focus-within:bg-white/[.055] focus-within:ring-4 focus-within:ring-[#d8ad5b]/10"><AtSign className="h-[18px] w-[18px] text-[#d6ad66]" /><input required minLength={3} maxLength={24} value={username} onChange={e => setUsername(e.target.value)} placeholder="your_username" autoComplete="username" className="h-full w-full bg-transparent text-sm text-white outline-none placeholder:text-white/30" /></span></label>}
              <label className="block"><span className="mb-2 block text-[11px] font-medium text-white/65">آدرس ایمیل</span><span className="flex h-[54px] items-center gap-3 rounded-xl border border-white/10 bg-white/[.035] px-4 transition-colors focus-within:border-[#d8ad5b]/70 focus-within:bg-white/[.055] focus-within:ring-4 focus-within:ring-[#d8ad5b]/10"><Mail className="h-[18px] w-[18px] text-[#d6ad66]" /><input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className="h-full w-full bg-transparent text-sm text-white outline-none placeholder:text-white/30" /></span></label>
              <label className="block"><span className="mb-2 block text-[11px] font-medium text-white/65">رمز عبور</span><span className="flex h-[54px] items-center gap-3 rounded-xl border border-white/10 bg-white/[.035] px-4 transition-colors focus-within:border-[#d8ad5b]/70 focus-within:bg-white/[.055] focus-within:ring-4 focus-within:ring-[#d8ad5b]/10"><LockKeyhole className="h-[18px] w-[18px] shrink-0 text-[#d6ad66]" /><input required minLength={6} type={showPassword ? "text" : "password"} autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="حداقل ۶ کاراکتر" className="h-full w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-white/30" /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label="نمایش یا مخفی‌کردن رمز عبور" className="p-1 text-white/45 hover:text-[#e8c77f]">{showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}</button></span></label>
              {mode === "signin" && <div className="-mt-1 text-left"><button type="button" onClick={resetPassword} disabled={resetBusy} className="text-[11px] font-medium text-[#e1ba70] hover:text-[#ffe4ad]">{resetBusy ? "در حال ارسال…" : "رمز عبور را فراموش کرده‌ام"}</button></div>}
              {error && <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2.5 text-xs leading-5 text-rose-200">{friendlyError(error, "عملیات انجام نشد. دوباره تلاش کن.")}</p>}
              {notice && <p role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2.5 text-xs leading-5 text-emerald-200">{notice}</p>}
              <button type="submit" disabled={busy} className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full border border-[#f4d99e] bg-gradient-to-b from-[#ffe7b0] via-[#e7c071] to-[#b98231] px-5 text-sm font-bold text-[#1a1409] shadow-[0_8px_30px_rgba(218,169,80,.28)] transition hover:brightness-110 active:scale-[.99] disabled:cursor-wait disabled:opacity-50">{busy ? "لطفاً صبر کن…" : mode === "signin" ? "ورود به حساب" : "ساخت حساب کاربری"}{!busy && <ArrowRight className="h-4 w-4" />}</button>
            </form>
          )}
          <div className="relative mt-6 border-t border-white/10 pt-5 text-center"><p className="text-[11px] text-white/50"><ShieldCheck className="mr-1 inline h-4 w-4 text-[#d8b36c]" /> اطلاعات حساب تو با اتصال امن محافظت می‌شود.</p></div>
        </section>
        <footer className="mt-1 text-center lg:col-span-2"><p className="text-[10px] tracking-wide text-white/35">© My Social · ارتباط ساده‌تر، نزدیک‌تر</p></footer>
      </div>
    </main>
  );
};
