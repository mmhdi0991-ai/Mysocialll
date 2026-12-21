import React, { useState, useEffect } from 'react';
import { LockKeyhole } from 'lucide-react';
import { PrivacySettings } from './PrivacySettings';
import { supabase } from './supabaseClient';
import { disableDevicePush, enableDevicePush, getDevicePushState } from './pushNotifications';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  User, Shield, Palette, Bell, 
  Check, Save, Moon, Sun, Monitor, 
  Key, AtSign, AlignLeft, Smartphone
} from 'lucide-react';

interface SettingsData {
  username: string;
  bio: string;
  email: string;
  twoFactorAuth: boolean;
  theme: 'dark' | 'light' | 'system';
  accentColor: string;
  pushNotifications: boolean;
  notifyLikes: boolean;
  notifyComments: boolean;
  notifyMessages: boolean;
}

const DEFAULT_SETTINGS: SettingsData = {
  username: '',
  bio: '',
  email: '',
  twoFactorAuth: false,
  theme: 'light',
  accentColor: 'gold',
  pushNotifications: true,
  notifyLikes: true,
  notifyComments: true,
  notifyMessages: true,
};

const ACCENT_COLORS = [
  { id: 'gold', name: 'Champagne Gold', bg: 'bg-[#d4b98c]', shadow: 'shadow-none', ring: 'ring-[#d4b98c]', glow: 'shadow-[0_0_0_1px_rgba(212,185,140,0.4)]' },
  { id: 'violet', name: 'Neon Violet', bg: 'bg-violet-600', shadow: 'shadow-violet-600/40', ring: 'ring-violet-600', glow: 'shadow-[0_0_15px_rgba(124,58,237,0.5)]' },
  { id: 'cyan', name: 'Cyan', bg: 'bg-cyan-500', shadow: 'shadow-cyan-500/40', ring: 'ring-cyan-500', glow: 'shadow-[0_0_15px_rgba(6,182,212,0.5)]' },
  { id: 'emerald', name: 'Emerald', bg: 'bg-emerald-500', shadow: 'shadow-emerald-500/40', ring: 'ring-emerald-500', glow: 'shadow-[0_0_15px_rgba(16,185,129,0.5)]' },
  { id: 'pink', name: 'Sunrise Pink', bg: 'bg-rose-500', shadow: 'shadow-rose-500/40', ring: 'ring-rose-500', glow: 'shadow-[0_0_15px_rgba(244,63,94,0.5)]' },
];

export const SettingsDashboard: React.FC<{ onSignOut?: () => void; currentEmail?: string }> = ({ onSignOut, currentEmail }) => {
  const [activeCategory, setActiveCategory] = useState<'account' | 'security' | 'appearance' | 'notifications' | 'privacy'>('account');
  const [settings, setSettings] = useState<SettingsData>(DEFAULT_SETTINGS);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState('');
  const [devicePushState, setDevicePushState] = useState<'checking' | 'unsupported' | 'denied' | 'enabled' | 'not-enabled' | 'not-configured'>('checking');
  const [devicePushBusy, setDevicePushBusy] = useState(false);
  const [devicePushError, setDevicePushError] = useState('');

  useEffect(() => {
    let active = true;
    void getDevicePushState().then(state => { if (active) setDevicePushState(state); }).catch(() => { if (active) setDevicePushState('unsupported'); });
    return () => { active = false; };
  }, []);

  const handleDevicePushToggle = async () => {
    if (devicePushBusy) return;
    setDevicePushBusy(true);
    setDevicePushError('');
    try {
      if (devicePushState === 'enabled') {
        await disableDevicePush();
        setDevicePushState('not-enabled');
      } else {
        await enableDevicePush();
        setDevicePushState('enabled');
      }
    } catch (error) {
      setDevicePushError(error instanceof Error ? error.message : 'Could not update notification settings.');
      const state = await getDevicePushState().catch(() => 'unsupported' as const);
      setDevicePushState(state);
    } finally {
      setDevicePushBusy(false);
    }
  };

  const settingsKey = `mysocial_settings_${currentEmail || 'guest'}`;

  // Load saved preferences for this account.
  useEffect(() => {
    const saved = localStorage.getItem(settingsKey);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setSettings(prev => ({ ...prev, ...parsed }));
      } catch (e) {
        console.error("Failed to parse settings", e);
      }
    }
  }, [settingsKey]);

  // Save to local storage on settings change (toggles)
  const updateSetting = <K extends keyof SettingsData>(key: K, value: SettingsData[K]) => {
    setSettings(prev => {
      const newSettings = { ...prev, [key]: value };
      localStorage.setItem(settingsKey, JSON.stringify(newSettings));
      return newSettings;
    });
  };

  const handleManualSave = async () => {
    setIsSaving(true); setSaveSuccess(false);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Please sign in again.");
      const { data: existing } = await supabase.from('profiles').select('display_name,website,avatar_url').eq('id', user.id).maybeSingle();
      const { error } = await supabase.from('profiles').upsert({
        id: user.id,
        username: settings.username.trim().replace(/^@/, '').toLowerCase(),
        display_name: existing?.display_name || settings.username.trim(),
        bio: settings.bio,
        website: existing?.website || '',
        avatar_url: existing?.avatar_url || '',
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      localStorage.setItem(settingsKey, JSON.stringify(settings));
      setSaveSuccess(true); window.setTimeout(() => setSaveSuccess(false), 2500);
    } catch (error) {
      console.error("Settings save failed", error);
      window.alert(error instanceof Error ? error.message : "Could not save settings.");
    } finally { setIsSaving(false); }
  };

  const handlePasswordUpdate = async () => {
    setPasswordStatus('');
    if (newPassword.length < 8) { setPasswordStatus('Password must be at least 8 characters.'); return; }
    if (newPassword !== confirmPassword) { setPasswordStatus('Passwords do not match.'); return; }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) { setPasswordStatus(error.message); return; }
    setNewPassword(''); setConfirmPassword(''); setPasswordStatus('Password updated successfully.');
  };

  const categories = [
    { id: 'account', label: 'Account', description: 'Profile and personal details', icon: User },
    { id: 'security', label: 'Security', description: 'Password and sign-in protection', icon: Shield },
    { id: 'privacy', label: 'Privacy', description: 'Account visibility and interactions', icon: LockKeyhole },
    { id: 'appearance', label: 'Appearance', description: 'Theme and accent colors', icon: Palette },
    { id: 'notifications', label: 'Notifications', description: 'Alerts and activity updates', icon: Bell },
  ] as const;

  const currentAccent = ACCENT_COLORS.find(c => c.id === settings.accentColor) || ACCENT_COLORS[0];

  useEffect(() => {
    const root = document.documentElement;
    const preferred = settings.theme === 'system' ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : settings.theme;
    root.dataset.msTheme = preferred;
    const accent = ({ gold: '#d4b98c', violet: '#7c3aed', cyan: '#06b6d4', emerald: '#10b981', pink: '#f43f5e' } as Record<string, string>)[settings.accentColor] || '#d4b98c';
    root.style.setProperty('--ms-accent', accent);
    let style = document.getElementById('mysocial-appearance-overrides') as HTMLStyleElement | null;
    if (!style) { style = document.createElement('style'); style.id = 'mysocial-appearance-overrides'; document.head.appendChild(style); }
    style.textContent = `:root { color-scheme: ${preferred}; }
      .bg-gold, .bg-primary { background-color: var(--ms-accent) !important; }
      .text-gold, .text-primary { color: var(--ms-accent) !important; }
      .border-gold, .border-primary { border-color: var(--ms-accent) !important; }
      html[data-ms-theme="light"] body { background: #f4f2ee !important; color: #181818 !important; }
      html[data-ms-theme="light"] .bg-background, html[data-ms-theme="light"] .bg-black { background-color: #f4f2ee !important; }
      html[data-ms-theme="light"] .text-white { color: #191919 !important; }
      html[data-ms-theme="light"] .text-gray-400, html[data-ms-theme="light"] .text-zinc-400 { color: #686868 !important; }
      html[data-ms-theme="light"] .explore-header { background: rgba(250,249,246,.94) !important; border-bottom-color: #e8e4dc !important; box-shadow: 0 8px 24px rgba(30,25,15,.045); }
      html[data-ms-theme="light"] .explore-header h2 { color: #171717 !important; }
      html[data-ms-theme="light"] .explore-header .text-zinc-500 { color: #858078 !important; }
      html[data-ms-theme="light"] .explore-header input[type="search"] { background: #fff !important; color: #242424 !important; border-color: #e4e0d8 !important; box-shadow: 0 2px 8px rgba(25,20,10,.035); }
      html[data-ms-theme="light"] .explore-header input[type="search"]::placeholder { color: #99938a !important; }
      html[data-ms-theme="light"] .explore-header input[type="search"]:focus { border-color: var(--ms-accent) !important; background: #fff !important; }
      html[data-ms-theme="light"] .explore-category:not(.bg-gold) { background: #fff !important; color: #625e57 !important; border-color: #e5e1d9 !important; box-shadow: 0 1px 3px rgba(30,25,15,.035); }
      html[data-ms-theme="light"] .explore-category:not(.bg-gold):hover { background: #f1eee8 !important; color: #222 !important; border-color: #d5cfc4 !important; }
      html[data-ms-theme="light"] .explore-header button[aria-label="Refresh Explore order"] { background: #fff !important; color: #625e57 !important; border-color: #e5e1d9 !important; }
      html[data-ms-theme="light"] .explore-header button[aria-label="Refresh Explore order"]:hover { color: #222 !important; border-color: var(--ms-accent) !important; }
      .chat-shell { background: #090909; color: #f7f5f0; }
      .chat-header { background: rgba(13,13,13,.92); border-bottom: 1px solid rgba(255,255,255,.07); box-shadow: 0 8px 30px rgba(0,0,0,.12); backdrop-filter: blur(22px); }
      .chat-icon-btn { display:flex; align-items:center; justify-content:center; border:1px solid rgba(255,255,255,.1); border-radius:15px; background:rgba(255,255,255,.055); color:#e7d2ad; }
      .chat-avatar-status { border-color:#111; }
      .chat-muted { color:#92908b; }
      .chat-primary { color:#f7f5f0; }
      .chat-secure-tag { color:#cbb38e; background:rgba(212,185,140,.09); border:1px solid rgba(212,185,140,.16); }
      .chat-message-area { background: radial-gradient(ellipse at 50% 0%, rgba(212,185,140,.055), transparent 48%), #101010; }
      .chat-date-pill { color:#99948a; background:rgba(255,255,255,.035); border-color:rgba(255,255,255,.07); }
      .chat-bubble { border:1px solid rgba(255,255,255,.055); border-radius:19px; }
      .chat-bubble-outgoing { color:#17130d; background:linear-gradient(145deg,#ead8b8,#c9aa7b); border-color:rgba(255,255,255,.16); border-bottom-right-radius:6px; }
      .chat-bubble-incoming { color:#f0eee9; background:#242424; border-bottom-left-radius:6px; }
      .chat-outgoing-meta { color:rgba(35,27,17,.62); }
      .chat-composer-wrap { background:rgba(12,12,12,.96); border-top:1px solid rgba(255,255,255,.07); backdrop-filter:blur(22px); }
      .chat-composer { border:1px solid rgba(212,185,140,.2); background:rgba(255,255,255,.055); box-shadow:0 12px 38px rgba(0,0,0,.24); }
      .chat-tool-btn { display:flex; align-items:center; justify-content:center; border:1px solid rgba(212,185,140,.22); border-radius:50%; background:rgba(212,185,140,.09); color:#d4b98c; }
      .chat-message-input { color:#f7f5f0; }
      .chat-message-input::placeholder { color:#77736d; }
      .chat-send-btn { background:linear-gradient(145deg,#ead8b8,#bd9965); color:#17130d; box-shadow:0 4px 14px rgba(189,153,101,.2); }
      html[data-ms-theme="light"] .chat-shell { background:#f7f6f2; color:#24221e; }
      html[data-ms-theme="light"] .chat-header { background:rgba(250,249,246,.96); border-bottom-color:#e8e3da; box-shadow:0 8px 28px rgba(40,32,20,.045); }
      html[data-ms-theme="light"] .chat-icon-btn { color:#66563e; border-color:#e6e0d6; background:#fff; }
      html[data-ms-theme="light"] .chat-avatar-status { border-color:#faf9f6; }
      html[data-ms-theme="light"] .chat-muted { color:#858078; }
      html[data-ms-theme="light"] .chat-primary { color:#24221e; }
      html[data-ms-theme="light"] .chat-secure-tag { color:#8d7048; background:#f4eee3; border-color:#e9dfcf; }
      html[data-ms-theme="light"] .chat-message-area { background:radial-gradient(ellipse at 50% 0%,rgba(212,185,140,.13),transparent 48%),#f5f3ee; }
      html[data-ms-theme="light"] .chat-date-pill { color:#8d877d; background:rgba(255,255,255,.72); border-color:#e8e2d8; }
      html[data-ms-theme="light"] .chat-bubble { border-color:rgba(55,45,30,.07); box-shadow:0 3px 12px rgba(40,32,20,.045); }
      html[data-ms-theme="light"] .chat-bubble-incoming { color:#35312b; background:#fff; }
      html[data-ms-theme="light"] .chat-bubble-outgoing { color:#211a10; background:linear-gradient(145deg,#ead8b8,#d6b98d); }
      html[data-ms-theme="light"] .chat-outgoing-meta { color:rgba(35,27,17,.62); }
      html[data-ms-theme="light"] .chat-composer-wrap { background:rgba(250,249,246,.97); border-top-color:#e8e2d8; }
      html[data-ms-theme="light"] .chat-composer { background:#fff; border-color:#e6ddce; box-shadow:0 8px 28px rgba(40,32,20,.07); }
      html[data-ms-theme="light"] .chat-tool-btn { color:#92764e; border-color:#eadfce; background:#f8f4ec; }
      html[data-ms-theme="light"] .chat-message-input { color:#29251f; }
      html[data-ms-theme="light"] .chat-message-input::placeholder { color:#a09a90; }
      html[data-ms-theme="light"] .chat-send-btn { background:linear-gradient(145deg,#e7d2ad,#c5a16d); color:#211a10; }
      /* Refined luxury controls for settings and notification preferences */
      .settings-premium { background:radial-gradient(ellipse at 50% -12%,rgba(212,185,140,.10),transparent 38%),#f7f5f0; }
      .settings-premium .settings-eyebrow { letter-spacing:.24em; }
      .settings-premium .settings-account-strip { border-radius:20px; }
      .settings-premium .settings-nav, .settings-premium .settings-panel { border-radius:24px; }
      .settings-premium .settings-nav button { min-height:64px; }
      .settings-premium .settings-nav button[aria-current="page"] { box-shadow:inset 3px 0 0 #c5a575,0 5px 16px rgba(119,91,49,.07); }
      .settings-premium .settings-panel { box-shadow:0 22px 65px rgba(57,44,24,.075),inset 0 1px 0 rgba(255,255,255,.8); }
      .settings-premium .settings-panel .space-y-4 > .bg-white\/5,
      .settings-premium .settings-panel .space-y-3 > .bg-white\/5 { border-radius:18px; box-shadow:0 6px 20px rgba(50,40,24,.035); }
      .settings-premium .settings-panel button:focus-visible,
      .settings-premium .settings-nav button:focus-visible { outline:2px solid #c5a575; outline-offset:3px; }
      .settings-premium .settings-panel .text-\\[\\#cbb58e\\] { color:#96794e !important; }
      html[data-ms-theme="dark"] .settings-premium { background:radial-gradient(ellipse at 50% -12%,rgba(212,185,140,.08),transparent 38%),#0b0b0a; }
      html[data-ms-theme="dark"] .settings-premium .settings-panel { box-shadow:0 22px 65px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.025); }
      html[data-ms-theme="dark"] .settings-premium .settings-nav button[aria-current="page"] { background:linear-gradient(110deg,rgba(212,185,140,.15),rgba(255,255,255,.035)); border-color:rgba(212,185,140,.22); color:#f5f0e6; box-shadow:inset 3px 0 0 #c5a575; }
      html[data-ms-theme="dark"] .settings-premium .settings-panel .text-\\[\\#cbb58e\\] { color:#d4b98c !important; }
      /* Champagne Luxury settings system */
      .settings-premium { background:#fff; color:#24211c; }
      .settings-premium .settings-eyebrow { color:#9a8058; letter-spacing:.2em; }
      .settings-premium .settings-title { color:#211f1a !important; letter-spacing:-.045em; }
      .settings-premium .settings-subtitle { color:#888174 !important; }
      .settings-premium .settings-account-strip { background:linear-gradient(115deg,#fff 0%,#fff 100%); border:1px solid #e9e2d5; box-shadow:0 8px 26px rgba(58,45,24,.045); }
      .settings-premium .settings-nav { background:rgba(255,255,255,.86); border:1px solid #e9e4da; box-shadow:0 8px 28px rgba(58,45,24,.04); }
      .settings-premium .settings-nav button { color:#777166; }
      .settings-premium .settings-nav button[aria-current="page"] { background:linear-gradient(110deg,#f3eee4,#fff); color:#28231b; border-color:#e4d8c4; box-shadow:0 5px 16px rgba(119,91,49,.07); }
      .settings-premium .settings-nav button[aria-current="page"] span:first-child { background:#eee5d6; color:#94764a; }
      .settings-premium .settings-panel { background:rgba(255,255,255,.94); border:1px solid #e9e3d8; box-shadow:0 18px 55px rgba(57,44,24,.065); }
      .settings-premium .settings-panel:before { content:""; position:absolute; inset:0 0 auto; height:3px; background:linear-gradient(90deg,transparent,#d4b98c 22%,#b99b6d 50%,#d4b98c 78%,transparent); opacity:.8; }
      .settings-premium .settings-panel h3, .settings-premium .settings-panel h4 { color:#25221d !important; }
      .settings-premium .settings-panel p, .settings-premium .settings-panel label { color:#716b60; }
      .settings-premium .settings-panel input, .settings-premium .settings-panel textarea { background:#fff !important; color:#26231e !important; border-color:#e8e1d5 !important; }
      .settings-premium .settings-panel input::placeholder, .settings-premium .settings-panel textarea::placeholder { color:#aaa397 !important; }
      .settings-premium .settings-panel input:focus, .settings-premium .settings-panel textarea:focus { border-color:#c8ad80 !important; box-shadow:0 0 0 3px rgba(200,173,128,.13); }
      .settings-premium .settings-panel .rounded-2xl.border { border-color:#e9e3d8; background:#fff; }
      .settings-premium .settings-panel .text-zinc-200, .settings-premium .settings-panel .text-white { color:#29251f !important; }
      .settings-premium .settings-panel .text-zinc-500, .settings-premium .settings-panel .text-gray-400 { color:#8c8579 !important; }
      .settings-premium .settings-panel .bg-black\/30, .settings-premium .settings-panel .bg-black\/20 { background:#fbfaf7 !important; }
      .settings-premium .settings-panel .border-white\/\[0\.08\], .settings-premium .settings-panel .border-white\/\[0\.09\] { border-color:#e9e3d8 !important; }
      .settings-premium .settings-panel .border-t { border-color:#ebe5da !important; }
      .settings-premium .settings-panel .bg-white\/5, .settings-premium .settings-panel .bg-white\/10 { background:#f8f6f1 !important; }
      .settings-premium .settings-panel .text-gray-500, .settings-premium .settings-panel .text-zinc-600 { color:#989184 !important; }
      .settings-premium .settings-panel .bg-gold { background:#d4b98c !important; }
      .settings-premium .settings-panel .text-\\[\#d4b98c\] { color:#a8895d !important; }
      .settings-premium .settings-panel .shadow-\\[0_18px_60px_rgba\(0,0,0,0\.28\)\] { box-shadow:0 18px 55px rgba(57,44,24,.065); }
      html[data-ms-theme="dark"] .settings-premium { background:#111; color:#f7f3eb; }
      html[data-ms-theme="dark"] .settings-premium .settings-panel { background:#171614; border-color:#383329; }
      html[data-ms-theme="dark"] .settings-premium .settings-nav { background:#171614; border-color:#383329; }
      html[data-ms-theme="dark"] .settings-premium .settings-account-strip { background:#171614; border-color:#383329; }
      html[data-ms-theme="dark"] .settings-premium .settings-title, html[data-ms-theme="dark"] .settings-premium .settings-panel h3, html[data-ms-theme="dark"] .settings-premium .settings-panel h4 { color:#f7f3eb !important; }
      html[data-ms-theme="dark"] .settings-premium .settings-panel input, html[data-ms-theme="dark"] .settings-premium .settings-panel textarea { background:#10100f !important; color:#f7f3eb !important; border-color:#383329 !important; }
      html[data-ms-theme="dark"] .settings-premium .settings-panel .rounded-2xl.border { background:#1d1b18; border-color:#383329; }

      /* MY SOCIAL / Atelier settings refinement */
      .settings-premium { position:relative; isolation:isolate; overflow:hidden; padding-top:clamp(28px,5vw,58px); }
      .settings-premium:before { content:""; position:absolute; z-index:-1; pointer-events:none; width:min(72vw,760px); height:420px; top:-210px; left:50%; transform:translateX(-50%); background:radial-gradient(ellipse,rgba(205,174,126,.13),transparent 68%); }
      .settings-premium > .max-w-5xl { position:relative; }
      .settings-premium .settings-eyebrow { display:flex; align-items:center; gap:12px; color:#a18458; font-size:9px; font-weight:700; letter-spacing:.28em; }
      .settings-premium .settings-eyebrow:after { content:""; display:block; width:42px; height:1px; background:linear-gradient(90deg,#c9aa7a,transparent); }
      .settings-premium .settings-title { font-size:clamp(34px,5vw,48px); line-height:1.06; font-weight:600; }
      .settings-premium .settings-account-strip { position:relative; overflow:hidden; padding:18px 20px; border-radius:18px; }
      .settings-premium .settings-account-strip:after { content:""; position:absolute; right:0; top:0; width:110px; height:100%; pointer-events:none; background:linear-gradient(90deg,transparent,rgba(207,177,130,.09)); }
      .settings-premium .settings-nav { gap:7px; padding:10px; border-radius:20px; backdrop-filter:blur(18px); }
      .settings-premium .settings-nav button { min-height:70px; border-radius:14px; padding:11px 12px; transition:transform .22s ease,background .22s ease,border-color .22s ease; }
      .settings-premium .settings-nav button:hover { transform:translateX(2px); }
      .settings-premium .settings-nav button[aria-current="page"] { position:relative; }
      .settings-premium .settings-nav button[aria-current="page"] span:first-child { box-shadow:inset 0 0 0 1px rgba(190,157,105,.22); }
      .settings-premium .settings-panel { border-radius:22px; padding:clamp(20px,3.5vw,36px); }
      .settings-premium .settings-panel > .space-y-6 > div:first-child { padding-bottom:18px; border-bottom:1px solid rgba(150,130,96,.16); }
      .settings-premium .settings-panel h3 { font-size:20px; letter-spacing:-.025em; }
      .settings-premium .settings-panel .rounded-2xl.border { transition:border-color .2s ease,box-shadow .2s ease,transform .2s ease; }
      .settings-premium .settings-panel .rounded-2xl.border:hover { border-color:rgba(190,157,105,.42); box-shadow:0 10px 26px rgba(60,45,24,.055); }
      .settings-premium .settings-panel button:not(:disabled) { transition:filter .2s ease,transform .2s ease,border-color .2s ease; }
      .settings-premium .settings-panel button:not(:disabled):active { transform:scale(.985); }
      .settings-premium .settings-panel button:disabled { cursor:wait; opacity:.65; }
      @media(max-width:767px) {
        .settings-premium { padding-top:24px; }
        .settings-premium .settings-account-strip { margin-bottom:20px; }
        .settings-premium .settings-nav { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px; }
        .settings-premium .settings-nav > p { grid-column:1/-1; }
        .settings-premium .settings-nav button { min-height:60px; padding:9px; gap:9px; }
        .settings-premium .settings-nav button > span:nth-child(2) > span:last-child { display:none; }
        .settings-premium .settings-nav button > span:first-child { width:34px; height:34px; }
        .settings-premium .settings-panel { min-height:0; }
      }
      @media(prefers-reduced-motion:reduce) {
        .settings-premium *, .settings-premium *:before, .settings-premium *:after { scroll-behavior:auto !important; transition-duration:.01ms !important; animation-duration:.01ms !important; }
      }
`;
    // Keep the selected appearance active when the settings panel closes.
  }, [settings.theme, settings.accentColor]);

  const renderContent = () => {
    switch (activeCategory) {
      case 'account':
        return (
          <motion.div
            key="account"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            <div>
              <h3 className="text-xl font-bold text-white mb-1">Account Settings</h3>
              <p className="text-gray-400 text-sm mb-6">Manage your public profile and private information.</p>
            </div>
            
            <div className="space-y-6">
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <label className="text-sm font-semibold text-zinc-200">Username</label>
                  <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">Public identity</span>
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-white/[0.09] bg-black/30 px-4 transition-colors focus-within:border-[#d4b98c]/50 focus-within:bg-black/40">
                  <AtSign className="h-[18px] w-[18px] shrink-0 text-[#d4b98c]/75" strokeWidth={1.7} />
                  <input
                    type="text"
                    value={settings.username}
                    onChange={(e) => setSettings({ ...settings, username: e.target.value })}
                    aria-label="Username"
                    className="min-w-0 w-full bg-transparent py-3.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <label className="text-sm font-semibold text-zinc-200">Email address</label>
                  <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">Private</span>
                </div>
                <input
                  type="email"
                  value={settings.email}
                  onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                  aria-label="Email address"
                  className="block w-full rounded-xl border border-white/[0.09] bg-black/30 px-4 py-3.5 text-sm text-white placeholder:text-zinc-600 transition-colors focus:border-[#d4b98c]/50 focus:bg-black/40 focus:outline-none"
                />
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <label htmlFor="account-bio" className="text-sm font-semibold text-zinc-200">Bio</label>
                    <p className="mt-1 text-xs text-zinc-500">A few words that tell people about you.</p>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] tabular-nums ${settings.bio.length >= 150 ? 'border-amber-400/20 bg-amber-400/[0.07] text-amber-200' : 'border-white/[0.08] bg-black/20 text-zinc-400'}`}>
                    {settings.bio.length}<span className="text-zinc-600"> / 160</span>
                  </span>
                </div>
                <textarea
                  id="account-bio"
                  value={settings.bio}
                  onChange={(e) => setSettings({ ...settings, bio: e.target.value.slice(0, 160) })}
                  rows={4}
                  maxLength={160}
                  placeholder="Write a short introduction..."
                  className="block min-h-[116px] w-full resize-y rounded-xl border border-white/[0.09] bg-black/30 px-4 py-3.5 text-sm leading-6 text-white placeholder:text-zinc-600 transition-colors focus:border-[#d4b98c]/50 focus:bg-black/40 focus:outline-none"
                />
                <div className="mt-3 flex items-center gap-2 text-[11px] text-zinc-500">
                  <AlignLeft className="h-3.5 w-3.5 text-[#d4b98c]/70" strokeWidth={1.8} />
                  <span>Your bio appears on your public profile.</span>
                </div>
              </div>
            </div>

            {onSignOut && (
              <div className="border-t border-white/[0.07] pt-5">
                <button type="button" onClick={onSignOut} className="w-full rounded-xl border border-red-400/20 bg-red-400/[0.06] px-4 py-3 text-sm font-medium text-red-300 transition hover:bg-red-400/[0.10]">
                  Sign out
                </button>
              </div>
            )}
            <div className="border-t border-white/[0.07] pt-5">
              <motion.button
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.99 }}
                onClick={handleManualSave}
                disabled={isSaving}
                className={`flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl px-6 py-3 text-sm font-semibold transition-all duration-300 sm:ml-auto sm:w-auto sm:min-w-[190px] ${
                  saveSuccess
                    ? 'border border-emerald-400/25 bg-emerald-400/[0.10] text-emerald-300'
                    : `${currentAccent.bg} text-[#17130d] shadow-[0_8px_24px_rgba(212,185,140,0.12)] hover:brightness-105`
                }`}
              >
                {isSaving ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current" />
                    <span>Saving changes</span>
                  </>
                ) : saveSuccess ? (
                  <>
                    <Check className="h-4 w-4" strokeWidth={2.2} />
                    <span>Changes saved</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" strokeWidth={1.8} />
                    <span>Save changes</span>
                  </>
                )}
              </motion.button>
            </div>
          </motion.div>
        );

      case 'privacy':
        return <motion.div key="privacy" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}><PrivacySettings /></motion.div>;

      case 'security':
        return (
          <motion.div
            key="security"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            <div>
              <h3 className="text-xl font-bold text-white mb-1">Security</h3>
              <p className="text-gray-400 text-sm mb-6">Enhance your account security and manage passwords.</p>
            </div>

            <div className="space-y-6">
              <div className="bg-white/5 backdrop-blur-md border border-white/10 hover:border-white/20 transition-all duration-300 rounded-2xl p-5 flex items-center justify-between group">
                <div className="flex flex-col">
                  <span className="text-white font-medium flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-gray-400 group-hover:text-white transition-colors" />
                    Two-Factor Authentication
                  </span>
                  <span className="text-gray-400 text-sm mt-1">Add an extra layer of security to your logins.</span>
                </div>
                <span className="rounded-full border border-amber-400/20 bg-amber-400/[0.07] px-3 py-1 text-xs text-amber-200">Not configured</span>
              </div>

              <div className="bg-white/5 backdrop-blur-md border border-white/10 hover:border-white/20 transition-all duration-300 rounded-2xl p-6">
                <h4 className="text-white font-medium flex items-center gap-2 mb-5">
                  <Key className="w-4 h-4 text-gray-400" />
                  Change Password
                </h4>
                <div className="space-y-4">
                  <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (at least 8 characters)" className="block w-full bg-black/40 border border-white/5 rounded-xl py-3 px-4 text-white focus:outline-none focus:ring-1 focus:ring-white/20" />
                  <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm new password" className="block w-full bg-black/40 border border-white/5 rounded-xl py-3 px-4 text-white focus:outline-none focus:ring-1 focus:ring-white/20" />
                  {passwordStatus && <p className="text-xs text-zinc-300">{passwordStatus}</p>}
                  <div className="flex justify-end pt-3">
                    <button type="button" onClick={handlePasswordUpdate} className="bg-white/10 hover:bg-white/20 text-white px-6 py-2.5 rounded-xl text-sm transition-all duration-300 font-medium">Update Password</button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        );

      case 'appearance':
        return (
          <motion.div
            key="appearance"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            <div>
              <h3 className="text-xl font-bold text-white mb-1">Appearance</h3>
              <p className="text-gray-400 text-sm mb-6">Customize the look and feel of your My Social experience.</p>
            </div>

            <div className="space-y-8">
                <div>
                    <h4 className="text-sm font-medium text-gray-300 mb-4">Theme Selection</h4>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 lg:gap-6">
                    <ThemeCard 
                        active={settings.theme === 'dark'} 
                        title="Dark Mode" 
                        icon={Moon} 
                        onClick={() => updateSetting('theme', 'dark')} 
                        accentGlow={currentAccent.glow}
                    />
                    <ThemeCard 
                        active={settings.theme === 'light'} 
                        title="Light Mode" 
                        icon={Sun} 
                        onClick={() => updateSetting('theme', 'light')} 
                        accentGlow={currentAccent.glow}
                    />
                    <ThemeCard 
                        active={settings.theme === 'system'} 
                        title="System Sync" 
                        icon={Monitor} 
                        onClick={() => updateSetting('theme', 'system')} 
                        accentGlow={currentAccent.glow}
                    />
                    </div>
                </div>

                <div>
                    <h4 className="text-sm font-medium text-gray-300 mb-4">Accent Color</h4>
                    <div className="flex items-center gap-5">
                        {ACCENT_COLORS.map(color => {
                            const isSelected = settings.accentColor === color.id;
                            return (
                                <button
                                    key={color.id}
                                    onClick={() => updateSetting('accentColor', color.id)}
                                    title={color.name}
                                    className={`relative w-12 h-12 rounded-full transition-all duration-300 ease-out flex items-center justify-center ${color.bg} ${isSelected ? `scale-110 shadow-lg ${color.shadow}` : 'hover:scale-105 opacity-80 hover:opacity-100'}`}
                                >
                                    {isSelected && (
                                        <motion.div
                                            layoutId="color-outline"
                                            className="absolute -inset-1.5 rounded-full border-2 border-white pointer-events-none"
                                            animate={{ opacity: 1, scale: 1 }}
                                            initial={{ opacity: 0, scale: 0.8 }}
                                        />
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
          </motion.div>
        );

      case 'notifications':
        return (
          <motion.div
            key="notifications"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            <div>
              <h3 className="text-xl font-bold text-white mb-1">Notifications</h3>
              <p className="text-gray-400 text-sm mb-6">Control how and when you are alerted.</p>
            </div>

            <div className="space-y-4">
              <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-5 mb-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <span className="text-white font-medium text-lg">Notifications on this device</span>
                    <p className="text-gray-400 text-sm mt-1">Receive My Social alerts on your phone screen when push delivery is configured.</p>
                    <p className="text-xs text-[#cbb58e] mt-3">
                      {devicePushState === 'checking' ? 'Checking device support…' :
                       devicePushState === 'enabled' ? 'This device is subscribed.' :
                       devicePushState === 'denied' ? 'Permission is blocked in browser or phone settings.' :
                       devicePushState === 'unsupported' ? 'This browser does not support Web Push.' :
                       devicePushState === 'not-configured' ? 'Push server setup is still required.' : 'Notifications are not enabled on this device.'}
                    </p>
                  </div>
                  <button type="button" onClick={handleDevicePushToggle} disabled={devicePushBusy || devicePushState === 'checking' || devicePushState === 'unsupported' || devicePushState === 'denied' || devicePushState === 'not-configured'} className="shrink-0 rounded-xl bg-[#d4b98c] px-4 py-2.5 text-xs font-semibold text-[#17130d] transition hover:bg-[#e3cfaa] disabled:cursor-not-allowed disabled:opacity-45">
                    {devicePushBusy ? 'Please wait…' : devicePushState === 'enabled' ? 'Turn off' : 'Enable'}
                  </button>
                </div>
                {devicePushError && <p role="alert" className="mt-3 rounded-xl border border-rose-400/20 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">{devicePushError}</p>}
              </div>
              <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-5 flex items-center justify-between mb-8 transition-colors duration-300 hover:bg-white/10">
                <div className="flex flex-col">
                  <span className="text-white font-medium text-lg">In-app notification preferences</span>
                  <span className="text-gray-400 text-sm mt-1">These local preferences do not yet filter server-delivered push alerts.</span>
                </div>
                <ToggleSwitch
                  isActive={settings.pushNotifications}
                  onToggle={() => updateSetting('pushNotifications', !settings.pushNotifications)}
                  accentBg={currentAccent.bg}
                />
              </div>

              <div className={`space-y-3 transition-opacity duration-300 ${!settings.pushNotifications ? 'opacity-40 pointer-events-none grayscale' : ''}`}>
                  <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider px-1 mb-2">Interactions</h4>
                  
                  <div className="bg-white/5 border border-white/5 rounded-2xl p-4 flex items-center justify-between hover:bg-white/10 transition-colors duration-300">
                    <div className="flex flex-col">
                      <span className="text-white font-medium">Likes</span>
                      <span className="text-gray-500 text-sm">When someone likes your posts or comments.</span>
                    </div>
                    <ToggleSwitch 
                      isActive={settings.notifyLikes} 
                      onToggle={() => updateSetting('notifyLikes', !settings.notifyLikes)} 
                      accentBg={currentAccent.bg}
                    />
                  </div>

                  <div className="bg-white/5 border border-white/5 rounded-2xl p-4 flex items-center justify-between hover:bg-white/10 transition-colors duration-300">
                    <div className="flex flex-col">
                      <span className="text-white font-medium">Comments</span>
                      <span className="text-gray-500 text-sm">When someone comments on your posts.</span>
                    </div>
                    <ToggleSwitch 
                      isActive={settings.notifyComments} 
                      onToggle={() => updateSetting('notifyComments', !settings.notifyComments)} 
                      accentBg={currentAccent.bg}
                    />
                  </div>

                  <div className="bg-white/5 border border-white/5 rounded-2xl p-4 flex items-center justify-between hover:bg-white/10 transition-colors duration-300">
                    <div className="flex flex-col">
                      <span className="text-white font-medium">Direct Messages</span>
                      <span className="text-gray-500 text-sm">When you receive a new direct message.</span>
                    </div>
                    <ToggleSwitch 
                      isActive={settings.notifyMessages} 
                      onToggle={() => updateSetting('notifyMessages', !settings.notifyMessages)} 
                      accentBg={currentAccent.bg}
                    />
                  </div>
              </div>
            </div>
          </motion.div>
        );
    }
  };

  return (
    <div className="settings-premium pb-32 pt-8 min-h-screen font-sans selection:bg-[#d4b98c]/30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <p className="settings-eyebrow mb-2 text-[10px] font-semibold uppercase">MY SOCIAL · PERSONAL SPACE</p>
            <h1 className="settings-title text-3xl sm:text-4xl font-semibold mb-4 tracking-tight">
                Settings
            </h1>
            <div className="settings-account-strip mb-7 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">Currently signed in</p>
                <p className="mt-1 truncate text-sm font-medium text-zinc-200">{currentEmail || "Account email unavailable"}</p>
              </div>
              {onSignOut && <button type="button" onClick={onSignOut} className="shrink-0 rounded-xl border border-red-400/20 px-3 py-2 text-xs font-medium text-red-300 transition hover:bg-red-400/[0.08]">Switch account / Sign out</button>}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[230px_minmax(0,1fr)] gap-5 lg:gap-8 items-start">
                {/* Vertical settings navigation */}
                <aside className="settings-nav w-full flex flex-col gap-2 rounded-2xl p-2">
                    <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-500">Preferences</p>
                    {categories.map((cat) => {
                        const isActive = activeCategory === cat.id;
                        return (
                            <button
                                key={cat.id}
                                type="button"
                                onClick={() => setActiveCategory(cat.id)}
                                aria-current={isActive ? 'page' : undefined}
                                className={`group relative flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                                    isActive
                                        ? 'border-white/[0.12] bg-white/[0.09] text-white shadow-sm'
                                        : 'border-transparent text-zinc-400 hover:border-white/[0.06] hover:bg-white/[0.045] hover:text-zinc-100'
                                }`}
                            >
                                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${isActive ? 'bg-white/10 text-white' : 'bg-white/[0.04] text-zinc-500 group-hover:text-zinc-300'}`}>
                                    <cat.icon className="h-[18px] w-[18px]" strokeWidth={1.7} />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-semibold leading-5">{cat.label}</span>
                                    <span className="mt-0.5 block text-[11px] leading-4 text-zinc-500">{cat.description}</span>
                                </span>
                                {isActive && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#d4b98c]" />}
                            </button>
                        );
                    })}
                </aside>

                {/* Main Content Area */}
                <div className="settings-panel min-w-0 backdrop-blur-2xl rounded-2xl lg:rounded-3xl p-5 sm:p-7 lg:p-9 relative overflow-hidden min-h-[600px]">
                    {/* Futuristic Glassmorphism Orbs */}
                    <div className="absolute top-[-18%] right-[-12%] h-72 w-72 rounded-full bg-[#d4b98c] opacity-[.08] blur-[110px] pointer-events-none" />
                    <div className="absolute bottom-[-15%] left-[-10%] h-72 w-72 rounded-full bg-[#c7b18d] blur-[120px] opacity-[.06] pointer-events-none" />
                    
                    <AnimatePresence mode="wait">
                        {renderContent()}
                    </AnimatePresence>
                </div>
            </div>
        </div>
    </div>
  );
};

// --- Custom Components ---

const ToggleSwitch: React.FC<{ isActive: boolean; onToggle: () => void; accentBg: string }> = ({ isActive, onToggle, accentBg }) => (
    <label className="relative inline-flex items-center cursor-pointer">
        <input 
            type="checkbox" 
            className="sr-only peer" 
            checked={isActive} 
            onChange={onToggle}
        />
        <div className={`w-11 h-6 rounded-full transition-all duration-300 ease-in-out border border-transparent peer-focus:outline-none ${isActive ? accentBg : 'bg-white/10 hover:bg-white/20 border-white/5'}`}></div>
        <div className={`absolute top-[2px] left-[2px] w-5 h-5 bg-white rounded-full transition-all duration-300 shadow-md transform ${isActive ? 'translate-x-full border-white' : 'translate-x-0'}`}></div>
    </label>
);

const ThemeCard: React.FC<{ active: boolean; title: string; icon: React.ElementType; onClick: () => void; accentGlow: string }> = ({ active, title, icon: Icon, onClick, accentGlow }) => (
    <div 
        onClick={onClick}
        className={`cursor-pointer rounded-2xl p-6 flex flex-col items-center justify-center space-y-4 border transition-all duration-300 group ${
            active 
                ? `bg-white/10 border-white/40 ${accentGlow}` 
                : 'bg-black/20 border-white/5 hover:border-white/20 hover:bg-white/5'
        }`}
    >
        <div className={`p-4 rounded-full transition-all duration-300 ${active ? 'bg-white text-black shadow-lg scale-110' : 'bg-white/5 text-gray-400 group-hover:text-gray-200 group-hover:bg-white/10'}`}>
            <Icon className="w-6 h-6" />
        </div>
        <span className={`font-medium tracking-wide transition-colors duration-300 mt-2 ${active ? 'text-white' : 'text-gray-400 group-hover:text-gray-200'}`}>{title}</span>
    </div>
);
