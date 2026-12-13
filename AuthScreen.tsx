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
  const [verificationCode, setVerificationCode] = useState("");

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
          options: { data: { username: cleanUsername, display_name: username.trim() } },
        });
        if (authError) throw authError;
        // Supabase intentionally returns an empty identities array for an email
        // that already belongs to an account. Do not imply that a new signup
        // confirmation email was sent in that case.
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setVerificationMode(true);
          setVerificationCode("");
          setNotice("این ایمیل قبلاً در My Social ثبت شده است. اگر حساب هنوز تأیید نشده، «ارسال دوباره کد» را بزن؛ در غیر این صورت به بخش ورود برگرد.");
          return;
        }
        if (data.session?.user) {
          await ensureSignupProfile(data.session.user);
          setNotice("حساب شما ساخته شد؛ در حال ورود به My Social هستید.");
          setVerificationMode(false);
        } else {
          setVerificationMode(true);
          setVerificationCode("");
          setNotice("پیام تأیید برای ایمیلت ارسال شد. اگر کد شش‌رقمی دریافت کردی، آن را اینجا وارد کن.");
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (authError) {
          if (/email not confirmed/i.test(authError.message)) {
            setVerificationMode(true);
            setVerificationCode("");
            setNotice("ایمیل این حساب هنوز تأیید نشده است. برای دریافت کد تازه، دکمه ارسال دوباره کد را بزن.");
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

  const verifyEmailCode = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const token = verificationCode.replace(/\D/g, "").slice(0, 6);
    if (token.length !== 6) {
      setError("کد تأیید باید ۶ رقم باشد.");
      return;
    }
    setBusy(true);
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: normalizeEmail(email),
        token,
        type: "signup",
      });
      if (verifyError) throw verifyError;
      const { data: currentUser, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!currentUser.user) throw new Error("ایمیل تأیید شد، اما نشست ورود ساخته نشد. دوباره وارد حساب شو.");
      await ensureSignupProfile(currentUser.user);
      setNotice("ایمیل با موفقیت تأیید شد. در حال ورود به My Social...");
      setVerificationMode(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "کد تأیید معتبر نیست یا منقضی شده است.");
    } finally {
      setBusy(false);
    }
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
      const { error: resendError } = await supabase.auth.resend({ type: "signup", email: cleanEmail });
      if (resendError) throw resendError;
      setNotice("در صورت وجود حساب تأییدنشده، کد تازه‌ای برایت ارسال شد. پوشه Spam را هم بررسی کن.");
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
    setVerificationCode("");
  };

  const friendlyError = (value: unknown, fallback: string) => {
    const raw = value instanceof Error ? value.message : String(value || "");
    if (/email address not authorized|failed to send.*email|error sending confirmation email/i.test(raw)) return "ارسال ایمیل توسط سرویس فعلی Supabase انجام نشد. برای ارسال کد به همه کاربران باید SMTP اختصاصی و قالب ایمیل حاوی متغیر {{ .Token }} تنظیم شود.";
    if (/over_email_send_rate_limit|rate limit|too many requests/i.test(raw)) return "تعداد درخواست‌های ارسال کد زیاد شده است. کمی صبر کن و دوباره تلاش کن.";
    if (/invalid.*otp|otp.*expired|token has expired/i.test(raw)) return "کد واردشده معتبر نیست یا زمان آن تمام شده است. کد تازه بگیر.";
    return raw || fallback;
  };

  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-[#050505] px-4 py-8 text-white selection:bg-[#d7ad58]/30">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-44 h-[440px] w-[440px] rounded-full border border-[#d6a64b]/10 shadow-[0_0_90px_rgba(214,166,75,.08)]" />
        <div className="absolute -right-48 top-[24%] h-[520px] w-[520px] rounded-full border border-[#d6a64b]/10 shadow-[0_0_100px_rgba(214,166,75,.08)]" />
        <div className="absolute -bottom-48 -left-32 h-[440px] w-[440px] rounded-full border border-[#d6a64b]/10" />
        <div className="absolute left-1/2 top-[18%] h-56 w-56 -translate-x-1/2 rounded-full bg-[#b9852e]/10 blur-[100px]" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#d8ad5b]/70 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#d8ad5b]/60 to-transparent" />
      </div>
      <div className="relative z-10 mx-auto w-full max-w-[440px]">
        <header className="mb-7 flex flex-col items-center text-center">
          <div className="relative mb-4 flex h-[104px] w-[104px] items-center justify-center rounded-[30px] border border-[#d9b66f]/45 bg-gradient-to-br from-[#242017] via-[#0d0d0d] to-black shadow-[0_0_0_5px_rgba(211,166,82,.05),0_0_48px_rgba(211,166,82,.22),inset_0_1px_0_rgba(255,255,255,.12)]">
            <svg viewBox="0 0 512 512" className="h-[82px] w-[82px]" role="img" aria-label="My Social logo">
              <defs><linearGradient id="ms-auth-mark" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f2d9ad" /><stop offset="1" stopColor="#bd9360" /></linearGradient></defs>
              <path d="M116 214c0-59 48-107 107-107h66c59 0 107 48 107 107v28c0 59-48 107-107 107h-42l-72 54v-67c-36-18-59-55-59-94z" fill="url(#ms-auth-mark)" />
              <path d="M183 226c0-13 10-23 23-23s23 10 23 23-10 23-23 23-23-10-23-23zm66 0c0-13 10-23 23-23s23 10 23 23-10 23-23 23-23-10-23-23zm66 0c0-13 10-23 23-23s23 10 23 23-10 23-23 23-23-10-23-23z" fill="#17131b" />
              <path d="M174 295c24 25 52 38 82 38s58-13 82-38" fill="none" stroke="#17131b" strokeWidth="15" strokeLinecap="round" />
              <circle cx="382" cy="134" r="27" fill="#f3dfbf" /><path d="M382 119v30m-15-15h30" stroke="#5b4631" strokeWidth="7" strokeLinecap="round" />
            </svg>
            <span className="absolute -inset-2 -z-10 rounded-[36px] border border-[#d6a64b]/20" />
          </div>
          <p className="text-[30px] font-semibold tracking-[-.04em] text-white">My <span className="bg-gradient-to-r from-[#f7dfaa] via-[#d7aa55] to-[#a9782c] bg-clip-text text-transparent">Social</span></p>
          <p className="mt-1.5 text-[10px] font-medium tracking-[.34em] text-white/55">CONNECT <span className="text-[#d6aa59]">•</span> SHARE <span className="text-[#d6aa59]">•</span> EXPLORE</p>
        </header>
        <section className="relative overflow-hidden rounded-[30px] border border-[#d4aa60]/45 bg-[linear-gradient(145deg,rgba(30,27,22,.94),rgba(9,9,9,.97)_45%,rgba(19,16,12,.96))] p-5 shadow-[0_24px_90px_rgba(0,0,0,.62),0_0_36px_rgba(194,145,55,.10),inset_0_1px_0_rgba(255,255,255,.10)] sm:p-7">
          <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-[#c8953e]/10 blur-[70px]" />
          <div className="pointer-events-none absolute -bottom-20 -left-16 h-48 w-48 rounded-full bg-[#c8953e]/10 blur-[70px]" />
          <div className="relative mb-6 text-center">
            <p className="mb-2 text-[10px] font-semibold tracking-[.25em] text-[#d9b56f]">{verificationMode ? "SECURE VERIFICATION" : mode === "signin" ? "WELCOME BACK" : "YOUR SOCIAL SPACE"}</p>
            <h1 className="text-[25px] font-semibold tracking-tight text-white">{verificationMode ? "تأیید ایمیل" : mode === "signin" ? "خوش برگشتی" : "به My Social بپیوند"}</h1>
            <p className="mx-auto mt-2 max-w-[300px] text-[12px] leading-6 text-white/55">{verificationMode ? "کد شش‌رقمی ارسال‌شده به ایمیلت را وارد کن." : mode === "signin" ? "برای ادامه، وارد حساب کاربری خودت شو." : "حساب خودت را بساز و ارتباطاتت را گسترش بده."}</p>
          </div>
          {!verificationMode && (
            <div className="relative mb-5 grid grid-cols-2 rounded-full border border-white/10 bg-black/45 p-1">
              <button type="button" onClick={() => switchMode("signin")} className={mode === "signin" ? "h-11 rounded-full border border-[#f1d28d]/80 bg-gradient-to-b from-[#f8dfa7] to-[#c18b35] text-[13px] font-semibold text-[#17120a] shadow-[0_0_22px_rgba(220,172,78,.22)]" : "h-11 rounded-full text-[13px] font-semibold text-white/55 hover:text-white"}>ورود</button>
              <button type="button" onClick={() => switchMode("signup")} className={mode === "signup" ? "h-11 rounded-full border border-[#f1d28d]/80 bg-gradient-to-b from-[#f8dfa7] to-[#c18b35] text-[13px] font-semibold text-[#17120a] shadow-[0_0_22px_rgba(220,172,78,.22)]" : "h-11 rounded-full text-[13px] font-semibold text-white/55 hover:text-white"}>ساخت حساب</button>
            </div>
          )}
          {verificationMode ? (
            <form onSubmit={verifyEmailCode} className="relative space-y-4">
              <div className="rounded-2xl border border-[#d5ae69]/25 bg-black/35 p-4">
                <div className="mb-1 flex items-center gap-2 text-[#e2bd78]"><Mail className="h-4 w-4" /><span className="text-[11px] font-semibold">کد ارسال‌شده به</span></div>
                <p className="break-all text-sm text-white/80">{email}</p>
              </div>
              <label className="block"><span className="mb-2 block text-[11px] font-medium text-white/65">کد شش‌رقمی</span><input required inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={verificationCode} onChange={e => setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="------" className="h-14 w-full rounded-2xl border border-white/15 bg-black/45 text-center text-2xl font-semibold tracking-[.55em] text-white outline-none transition placeholder:text-white/20 focus:border-[#d8ad5b] focus:ring-4 focus:ring-[#d8ad5b]/10" /></label>
              {error && <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2.5 text-xs leading-5 text-rose-200">{friendlyError(error, "کد تأیید معتبر نیست.")}</p>}
              {notice && <p role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2.5 text-xs leading-5 text-emerald-200">{notice}</p>}
              <button type="submit" disabled={busy || verificationCode.length !== 6} className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#ffe5ad] to-[#b98231] px-5 py-3.5 text-sm font-bold text-[#1b1409] shadow-[0_8px_28px_rgba(218,169,80,.28)] disabled:cursor-not-allowed disabled:opacity-50">{busy ? "در حال بررسی…" : "تأیید و ادامه"}{!busy && <ArrowRight className="h-4 w-4" />}</button>
              <button type="button" onClick={resendCode} disabled={resendBusy} className="w-full py-2 text-xs font-medium text-[#e2bd78] hover:text-[#ffe4ad] disabled:opacity-50">{resendBusy ? "در حال ارسال…" : "ارسال دوباره کد"}</button>
              <button type="button" onClick={() => { setVerificationMode(false); setError(""); setNotice(""); }} className="flex w-full items-center justify-center gap-2 py-1 text-xs text-white/45 hover:text-white/80"><ArrowLeft className="h-3.5 w-3.5" /> بازگشت</button>
            </form>
          ) : (
            <form onSubmit={submit} className="relative space-y-4">
              {mode === "signup" && <label className="block"><span className="mb-2 block text-[11px] font-medium text-white/65">نام کاربری</span><span className="flex h-[54px] items-center gap-3 rounded-2xl border border-white/15 bg-black/40 px-4 transition focus-within:border-[#d8ad5b] focus-within:ring-4 focus-within:ring-[#d8ad5b]/10"><AtSign className="h-[18px] w-[18px] text-[#d6ad66]" /><input required minLength={3} maxLength={24} value={username} onChange={e => setUsername(e.target.value)} placeholder="your_username" autoComplete="username" className="h-full w-full bg-transparent text-sm text-white outline-none placeholder:text-white/30" /></span></label>}
              <label className="block"><span className="mb-2 block text-[11px] font-medium text-white/65">آدرس ایمیل</span><span className="flex h-[54px] items-center gap-3 rounded-2xl border border-white/15 bg-black/40 px-4 transition focus-within:border-[#d8ad5b] focus-within:ring-4 focus-within:ring-[#d8ad5b]/10"><Mail className="h-[18px] w-[18px] text-[#d6ad66]" /><input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className="h-full w-full bg-transparent text-sm text-white outline-none placeholder:text-white/30" /></span></label>
              <label className="block"><span className="mb-2 block text-[11px] font-medium text-white/65">رمز عبور</span><span className="flex h-[54px] items-center gap-3 rounded-2xl border border-white/15 bg-black/40 px-4 transition focus-within:border-[#d8ad5b] focus-within:ring-4 focus-within:ring-[#d8ad5b]/10"><LockKeyhole className="h-[18px] w-[18px] shrink-0 text-[#d6ad66]" /><input required minLength={6} type={showPassword ? "text" : "password"} autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="حداقل ۶ کاراکتر" className="h-full w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-white/30" /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label="نمایش یا مخفی‌کردن رمز عبور" className="p-1 text-white/45 hover:text-[#e8c77f]">{showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}</button></span></label>
              {mode === "signin" && <div className="-mt-1 text-left"><button type="button" onClick={resetPassword} disabled={resetBusy} className="text-[11px] font-medium text-[#e1ba70] hover:text-[#ffe4ad]">{resetBusy ? "در حال ارسال…" : "رمز عبور را فراموش کرده‌ام"}</button></div>}
              {error && <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2.5 text-xs leading-5 text-rose-200">{friendlyError(error, "عملیات انجام نشد. دوباره تلاش کن.")}</p>}
              {notice && <p role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2.5 text-xs leading-5 text-emerald-200">{notice}</p>}
              <button type="submit" disabled={busy} className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full border border-[#f4d99e] bg-gradient-to-b from-[#ffe7b0] via-[#e7c071] to-[#b98231] px-5 text-sm font-bold text-[#1a1409] shadow-[0_8px_30px_rgba(218,169,80,.28)] transition hover:brightness-110 active:scale-[.99] disabled:cursor-wait disabled:opacity-50">{busy ? "لطفاً صبر کن…" : mode === "signin" ? "ورود به حساب" : "ساخت حساب کاربری"}{!busy && <ArrowRight className="h-4 w-4" />}</button>
            </form>
          )}
          <div className="relative mt-6 border-t border-white/10 pt-5 text-center"><p className="text-[11px] text-white/50"><ShieldCheck className="mr-1 inline h-4 w-4 text-[#d8b36c]" /> اطلاعات حساب تو با اتصال امن محافظت می‌شود.</p></div>
        </section>
        <footer className="mt-5 text-center"><p className="text-[10px] tracking-wide text-white/35">© My Social · ارتباط ساده‌تر، نزدیک‌تر</p></footer>
      </div>
    </main>
  );
};
