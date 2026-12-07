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
    <main className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-[#f6f5f1] px-4 py-8 text-[#24221e]">
      <div className="pointer-events-none absolute -right-32 -top-36 h-80 w-80 rounded-full bg-[#d7c09a]/25 blur-[90px]" />
      <div className="pointer-events-none absolute -bottom-40 -left-32 h-80 w-80 rounded-full bg-[#d7c09a]/20 blur-[90px]" />
      <div className="relative w-full max-w-[420px]">
        <div className="mb-7 flex items-center justify-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#24221e] text-base font-bold text-[#e1c89e] shadow-lg">M.</div>
          <div>
            <p className="text-sm font-bold tracking-[.2em] text-[#24221e]">MY SOCIAL</p>
            <p className="mt-0.5 text-[9px] tracking-[.18em] text-[#928a7c]">A PLACE TO CONNECT</p>
          </div>
        </div>

        <section className="rounded-[28px] border border-[#e9e4da] bg-white/95 p-6 shadow-[0_24px_70px_rgba(54,44,28,.10)] backdrop-blur-xl sm:p-8">
          <div className="mb-7 text-center">
            <p className="mb-2 text-[10px] font-semibold tracking-[.22em] text-[#a88b5e]">{verificationMode ? "EMAIL VERIFICATION" : mode === "signin" ? "WELCOME BACK" : "JOIN THE COMMUNITY"}</p>
            <h1 className="text-[27px] font-semibold tracking-tight text-[#24221e]">{verificationMode ? "تأیید ایمیل" : mode === "signin" ? "خوش برگشتی" : "ساخت حساب کاربری"}</h1>
            <p className="mx-auto mt-2 max-w-[290px] text-xs leading-6 text-[#898276]">{verificationMode ? "کد شش‌رقمی ارسال‌شده به ایمیلت را وارد کن." : mode === "signin" ? "برای ورود به حساب خود اطلاعاتت را وارد کن." : "فقط چند قدم تا ساخت حساب My Social فاصله داری."}</p>
          </div>

          {!verificationMode && (
            <div className="mb-6 grid grid-cols-2 rounded-xl bg-[#f3f1ec] p-1">
              <button type="button" onClick={() => switchMode("signin")} className={`h-10 rounded-lg text-xs font-semibold transition ${mode === "signin" ? "bg-white text-[#28251f] shadow-sm" : "text-[#898276] hover:text-[#28251f]"}`}>ورود</button>
              <button type="button" onClick={() => switchMode("signup")} className={`h-10 rounded-lg text-xs font-semibold transition ${mode === "signup" ? "bg-white text-[#28251f] shadow-sm" : "text-[#898276] hover:text-[#28251f]"}`}>ساخت حساب</button>
            </div>
          )}

          {verificationMode ? (
            <form onSubmit={verifyEmailCode} className="space-y-4">
              <div className="rounded-xl border border-[#eee5d6] bg-[#faf8f3] p-3.5">
                <div className="mb-1 flex items-center gap-2 text-[#a88b5e]"><Mail className="h-4 w-4" /><span className="text-[11px] font-semibold">کد ارسال‌شده به</span></div>
                <p className="break-all text-sm text-[#4c473e]">{email}</p>
              </div>
              <label className="block">
                <span className="mb-2 block text-[11px] font-medium text-[#746d61]">کد شش‌رقمی</span>
                <input required inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={verificationCode} onChange={e => setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="------" className="h-14 w-full rounded-xl border border-[#e8e2d7] bg-[#fbfaf7] text-center text-2xl font-semibold tracking-[.55em] text-[#28251f] outline-none transition placeholder:text-[#c7c0b4] focus:border-[#c5a678] focus:ring-4 focus:ring-[#c5a678]/10" />
              </label>
              {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-5 text-rose-700">{friendlyError(error, "کد تأیید معتبر نیست.")}</p>}
              {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs leading-5 text-emerald-700">{notice}</p>}
              <button type="submit" disabled={busy || verificationCode.length !== 6} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#c7aa7b] text-sm font-semibold text-[#211b12] shadow-[0_8px_20px_rgba(199,170,123,.22)] transition hover:bg-[#d5b98b] disabled:cursor-not-allowed disabled:opacity-50">{busy ? "در حال بررسی…" : "تأیید و ادامه"}{!busy && <ArrowRight className="h-4 w-4" />}</button>
              <button type="button" onClick={resendCode} disabled={resendBusy} className="w-full py-2 text-xs font-medium text-[#8b7654] transition hover:text-[#5d4b30] disabled:opacity-50">{resendBusy ? "در حال ارسال…" : "ارسال دوباره کد"}</button>
              <button type="button" onClick={() => { setVerificationMode(false); setError(""); setNotice(""); }} className="flex w-full items-center justify-center gap-2 py-1 text-xs text-[#9a9387] hover:text-[#4c473e]"><ArrowLeft className="h-3.5 w-3.5" /> بازگشت</button>
            </form>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              {mode === "signup" && <label className="block"><span className="mb-1.5 block text-[11px] font-medium text-[#746d61]">نام کاربری</span><span className="flex h-12 items-center gap-3 rounded-xl border border-[#e8e2d7] bg-[#fbfaf7] px-3.5 transition focus-within:border-[#c5a678] focus-within:ring-4 focus-within:ring-[#c5a678]/10"><AtSign className="h-4 w-4 text-[#a69d8f]" /><input required minLength={3} maxLength={24} value={username} onChange={e => setUsername(e.target.value)} placeholder="your_username" autoComplete="username" className="h-full w-full bg-transparent text-sm text-[#28251f] outline-none placeholder:text-[#b6afa3]" /></span></label>}
              <label className="block"><span className="mb-1.5 block text-[11px] font-medium text-[#746d61]">آدرس ایمیل</span><span className="flex h-12 items-center gap-3 rounded-xl border border-[#e8e2d7] bg-[#fbfaf7] px-3.5 transition focus-within:border-[#c5a678] focus-within:ring-4 focus-within:ring-[#c5a678]/10"><Mail className="h-4 w-4 text-[#a69d8f]" /><input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@gmail.com" className="h-full w-full bg-transparent text-sm text-[#28251f] outline-none placeholder:text-[#b6afa3]" /></span></label>
              <label className="block"><span className="mb-1.5 block text-[11px] font-medium text-[#746d61]">رمز عبور</span><span className="flex h-12 items-center gap-3 rounded-xl border border-[#e8e2d7] bg-[#fbfaf7] px-3.5 transition focus-within:border-[#c5a678] focus-within:ring-4 focus-within:ring-[#c5a678]/10"><LockKeyhole className="h-4 w-4 shrink-0 text-[#a69d8f]" /><input required minLength={6} type={showPassword ? "text" : "password"} autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="حداقل ۶ کاراکتر" className="h-full w-full min-w-0 bg-transparent text-sm text-[#28251f] outline-none placeholder:text-[#b6afa3]" /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label="نمایش یا مخفی‌کردن رمز عبور" className="p-1 text-[#938a7c] hover:text-[#6f5939]">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></span></label>
              {mode === "signin" && <div className="-mt-1 text-left"><button type="button" onClick={resetPassword} disabled={resetBusy} className="text-[11px] font-medium text-[#92774e] hover:text-[#5d4b30]">{resetBusy ? "در حال ارسال…" : "رمز عبور را فراموش کرده‌ام"}</button></div>}
              {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-5 text-rose-700">{friendlyError(error, "عملیات انجام نشد. دوباره تلاش کن.")}</p>}
              {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs leading-5 text-emerald-700">{notice}</p>}
              <button type="submit" disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#c7aa7b] text-sm font-semibold text-[#211b12] shadow-[0_8px_20px_rgba(199,170,123,.22)] transition hover:bg-[#d5b98b] disabled:cursor-wait disabled:opacity-50">{busy ? "لطفاً صبر کن…" : mode === "signin" ? "ورود به حساب" : "ساخت حساب کاربری"}{!busy && <ArrowRight className="h-4 w-4" />}</button>
            </form>
          )}

          <div className="mt-6 border-t border-[#eeeae2] pt-5 text-center">
            <p className="text-[11px] text-[#969083]"><ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-[#b39a70]" /> ورود امن به My Social</p>
          </div>
        </section>
        <p className="mt-5 text-center text-[10px] text-[#a49d91]">© My Social · ارتباط ساده‌تر، نزدیک‌تر</p>
      </div>
    </main>
  );
};
