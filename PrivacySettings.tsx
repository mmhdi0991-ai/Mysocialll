import React, { useCallback, useEffect, useState } from "react";
import { Check, Lock, MessageCircle, Search, UserPlus, Loader2 } from "lucide-react";
import { supabase } from "./supabaseClient";

type Person = { id: string; username: string | null; display_name: string | null; avatar_url?: string | null };

export const PrivacySettings: React.FC = () => {
  const [userId, setUserId] = useState("");
  const [isPrivate, setIsPrivate] = useState(true);
  const [messageFrom, setMessageFrom] = useState("everyone");
  const [requests, setRequests] = useState<Person[]>([]);
  const [closeFriends, setCloseFriends] = useState<Person[]>([]);
  const [blocked, setBlocked] = useState<Person[]>([]);
  const [hidden, setHidden] = useState<Person[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Person[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    const { data: auth } = await supabase.auth.getUser();
    const id = auth.user?.id;
    if (!id) { setError("برای مدیریت حریم خصوصی ابتدا وارد حساب شوید."); setLoading(false); return; }
    setUserId(id);
    const [p, f, c, b, h] = await Promise.all([
      supabase.from("profiles").select("is_private,allow_message_from").eq("id", id).maybeSingle(),
      supabase.from("follows").select("follower_id").eq("following_id", id).eq("status", "pending"),
      supabase.from("close_friends").select("friend_id").eq("owner_id", id),
      supabase.from("blocked_users").select("blocked_id").eq("blocker_id", id),
      supabase.from("hidden_stories").select("hidden_user_id").eq("owner_id", id)
    ]);
    const failure = p.error || f.error || c.error || b.error || h.error;
    if (failure) { setError("جداول حریم خصوصی هنوز در Supabase فعال نیستند. فایل migration را اجرا کنید."); setLoading(false); return; }
    setIsPrivate(p.data?.is_private ?? true);
    setMessageFrom(p.data?.allow_message_from ?? "everyone");
    const requestIds = (f.data || []).map(x => x.follower_id);
    const closeIds = (c.data || []).map(x => x.friend_id);
    const blockIds = (b.data || []).map(x => x.blocked_id);
    const hiddenIds = (h.data || []).map(x => x.hidden_user_id);
    const ids = [...new Set([...requestIds, ...closeIds, ...blockIds, ...hiddenIds])];
    const people = ids.length ? await supabase.from("profiles").select("id,username,display_name,avatar_url").in("id", ids) : {data:[],error:null};
    if (people.error) setError(people.error.message);
    const rows = (people.data || []) as Person[];
    const get = (key: string) => rows.find(x => x.id === key);
    setRequests(requestIds.map(get).filter(Boolean) as Person[]);
    setCloseFriends(closeIds.map(get).filter(Boolean) as Person[]);
    setBlocked(blockIds.map(get).filter(Boolean) as Person[]);
    setHidden(hiddenIds.map(get).filter(Boolean) as Person[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const updatePreference = async (field: "is_private" | "allow_message_from", value: boolean | string) => {
    setBusy(true); setError(""); setNotice("");
    const { error: e } = await supabase.from("profiles").update({[field]:value}).eq("id",userId);
    if (e) setError(e.message);
    else { if(field==="is_private") setIsPrivate(Boolean(value)); else setMessageFrom(String(value)); setNotice("تنظیمات ذخیره شد."); }
    setBusy(false);
  };

  const search = async (value: string) => {
    setQuery(value);
    const term = value.trim().replace(/^@+/, "");
    setError("");
    if (term.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const pattern = `%${term.replace(/[\\%_]/g, "\\$&")}%`;
    const [byUsername, byName] = await Promise.all([
      supabase.from("profiles").select("id,username,display_name,avatar_url").neq("id", userId).ilike("username", pattern).limit(10),
      supabase.from("profiles").select("id,username,display_name,avatar_url").neq("id", userId).ilike("display_name", pattern).limit(10),
    ]);
    const failure = byUsername.error || byName.error;
    if (failure) {
      setError(`خطا در جست‌وجو: ${failure.message}`);
      setResults([]);
    } else {
      const unique = new Map<string, Person>();
      [...(byUsername.data || []), ...(byName.data || [])].forEach(person => unique.set(person.id, person as Person));
      setResults(Array.from(unique.values()).slice(0, 10));
    }
    setSearching(false);
  };

  const relation = async (table:"close_friends"|"blocked_users"|"hidden_stories", person:Person, enabled:boolean) => {
    setBusy(true); setError(""); setNotice("");
    const owner=table==="blocked_users"?"blocker_id":"owner_id";
    const target=table==="close_friends"?"friend_id":table==="blocked_users"?"blocked_id":"hidden_user_id";
    const result=enabled
      ? await supabase.from(table).upsert({[owner]:userId,[target]:person.id},{onConflict:`${owner},${target}`})
      : await supabase.from(table).delete().eq(owner,userId).eq(target,person.id);
    if(result.error) setError(result.error.message); else {setNotice("فهرست به‌روزرسانی شد.");await load();}
    setBusy(false);
  };

  const respond = async (person:Person, accept:boolean) => {
    setBusy(true); setError("");
    const {error:e}=await supabase.rpc("respond_follow_request",{requester:person.id,accept_request:accept});
    if(e) setError(e.message); else {setNotice(accept?"درخواست فالو پذیرفته شد.":"درخواست فالو رد شد.");await load();}
    setBusy(false);
  };

  const name = (p:Person) => p.display_name || p.username || "کاربر";
  const row = (p:Person, action:React.ReactNode) => <div key={p.id} className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-black/20 px-3 py-3"><div className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-white/10">{p.avatar_url?<img src={p.avatar_url} alt="" className="h-full w-full object-cover"/>:<span className="flex h-full items-center justify-center text-sm text-zinc-400">{name(p).slice(0,1)}</span>}</div><div className="min-w-0 flex-1"><p className="truncate text-sm text-white">{name(p)}</p><p className="truncate text-xs text-zinc-500">@{p.username||"user"}</p></div>{action}</div>;

  if(loading) return <div className="flex items-center gap-2 py-10 text-sm text-zinc-400"><Loader2 className="h-4 w-4 animate-spin"/>در حال دریافت تنظیمات…</div>;

  return <div className="space-y-6">
    <div><h3 className="text-xl font-bold text-white">حریم خصوصی و ارتباطات</h3><p className="mt-1 text-sm text-zinc-400">کنترل کن چه کسانی محتوایت را ببینند و بتوانند با تو ارتباط بگیرند.</p></div>
    {error&&<div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-sm text-rose-200">{error}</div>}
    {notice&&<div className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-sm text-emerald-200">{notice}</div>}
    <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 sm:p-5"><div className="flex items-center gap-3"><Lock className="h-5 w-5 text-[#d4b98c]"/><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-white">حساب خصوصی</p><p className="mt-1 text-xs leading-5 text-zinc-400">فقط دنبال‌کنندگان تأییدشده محتوای مخصوص دنبال‌کنندگان را می‌بینند.</p></div><button disabled={busy} onClick={()=>void updatePreference("is_private",!isPrivate)} className={`relative h-6 w-11 rounded-full ${isPrivate?"bg-[#d4b98c]":"bg-white/15"}`} aria-label="تغییر خصوصی بودن حساب"><span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${isPrivate?"left-1":"left-6"}`}/></button></div><p className="mt-3 text-xs text-zinc-500">وضعیت فعلی: {isPrivate?"خصوصی":"عمومی"}</p></section>
    <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 sm:p-5"><div className="mb-3 flex items-center gap-2"><MessageCircle className="h-5 w-5 text-[#d4b98c]"/><h4 className="text-sm font-semibold text-white">چه کسانی بتوانند پیام بدهند؟</h4></div><div className="space-y-2">{[{value:"everyone",label:"همه کاربران"},{value:"following",label:"افرادی که من دنبال می‌کنم"},{value:"mutual",label:"دنبال‌کنندگان دوطرفه"}].map(o=><label key={o.value} className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/[0.06] p-3"><input type="radio" name="messagePrivacy" checked={messageFrom===o.value} disabled={busy} onChange={()=>void updatePreference("allow_message_from",o.value)} className="accent-[#d4b98c]"/><span className="text-sm text-zinc-200">{o.label}</span></label>)}</div></section>
    <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 sm:p-5"><div className="mb-3 flex items-center gap-2"><Search className="h-4 w-4 text-[#d4b98c]"/><h4 className="text-sm font-semibold text-white">مدیریت افراد</h4></div><input value={query} onChange={e=>void search(e.target.value)} placeholder="جست‌وجو با نام کاربری یا نام نمایشی…" className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-[#d4b98c]/50"/>{searching&&<p className="mt-3 text-xs text-zinc-400">در حال جست‌وجو…</p>}{!searching&&query.trim().replace(/^@+/,"").length>=2&&results.length===0&&!error&&<p className="mt-3 rounded-xl border border-white/[0.06] p-3 text-xs text-zinc-500">کاربری با این نام پیدا نشد. نام کاربری را بدون اشتباه وارد کن.</p>}{results.length>0&&<div className="mt-3 space-y-2">{results.map(p=>row(p,<div className="flex flex-wrap gap-1"><button disabled={busy} onClick={()=>void relation("close_friends",p,!closeFriends.some(x=>x.id===p.id))} className="rounded-lg border border-white/10 px-2 py-1.5 text-[11px] text-zinc-200">{closeFriends.some(x=>x.id===p.id)?"حذف نزدیکان":"نزدیکان +"}</button><button disabled={busy} onClick={()=>void relation("blocked_users",p,!blocked.some(x=>x.id===p.id))} className="rounded-lg border border-rose-400/20 px-2 py-1.5 text-[11px] text-rose-200">{blocked.some(x=>x.id===p.id)?"رفع مسدودی":"مسدودسازی"}</button><button disabled={busy} onClick={()=>void relation("hidden_stories",p,!hidden.some(x=>x.id===p.id))} className="rounded-lg border border-white/10 px-2 py-1.5 text-[11px] text-zinc-300">{hidden.some(x=>x.id===p.id)?"نمایش استوری":"مخفی‌کردن استوری"}</button></div>))}</div>}</section>
    <section className="space-y-3"><div className="flex items-center gap-2"><UserPlus className="h-4 w-4 text-[#d4b98c]"/><h4 className="text-sm font-semibold text-white">درخواست‌های فالو ({requests.length})</h4></div>{requests.length===0?<p className="rounded-xl border border-white/[0.06] p-4 text-xs text-zinc-500">درخواست جدیدی نداری.</p>:requests.map(p=>row(p,<div className="flex gap-2"><button disabled={busy} onClick={()=>void respond(p,true)} className="rounded-lg bg-[#d4b98c] px-3 py-2 text-xs font-semibold text-black"><Check className="inline h-3 w-3"/> تأیید</button><button disabled={busy} onClick={()=>void respond(p,false)} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-300">رد</button></div>))}</section>
    {[{title:"دوستان نزدیک",items:closeFriends,table:"close_friends" as const},{title:"حساب‌های مسدودشده",items:blocked,table:"blocked_users" as const},{title:"استوری مخفی‌شده از",items:hidden,table:"hidden_stories" as const}].map(g=><section key={g.table} className="rounded-2xl border border-white/[0.07] p-3"><p className="mb-2 text-xs font-medium text-zinc-400">{g.title} · {g.items.length}</p>{g.items.length===0?<p className="text-xs text-zinc-600">موردی ثبت نشده است.</p>:<div className="space-y-2">{g.items.map(p=>row(p,<button disabled={busy} onClick={()=>void relation(g.table,p,false)} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-zinc-300">حذف</button>))}</div>}</section>)}
  </div>;
};
