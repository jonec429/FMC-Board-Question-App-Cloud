'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { withTimeout } from '@/lib/utils';
import { X, Loader2, CheckCircle, Lock, MailIcon, Sparkles, Eye, EyeOff, Smartphone, MessageSquare, LogOut } from './AppIcons';
import { RotateCcw, Sliders } from 'lucide-react';
import { SUPER_ADMIN_EMAILS } from '@/lib/roles';
import { useTheme, THEME_OPTIONS, DEFAULT_THEME_FILTERS, ColorIntensity, WarmthFilter, ReadingContrast } from '@/context/ThemeContext';

// Public VAPID key
const publicVapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';

interface ProfileSettingsProps {
  user: any;
  profile: any;
  onClose: () => void;
  onProfileUpdate: (updatedProfile: any) => void;
  onOpenInstallApp?: () => void;
  onLogout?: () => void;
}

export default function ProfileSettings({ user, profile, onClose, onProfileUpdate, onOpenInstallApp, onLogout }: ProfileSettingsProps) {
  const { theme, setTheme, filters, updateFilters, resetFilters } = useTheme();
  const hasCustomFilters =
    filters.calmMode !== DEFAULT_THEME_FILTERS.calmMode ||
    filters.colorIntensity !== DEFAULT_THEME_FILTERS.colorIntensity ||
    filters.warmth !== DEFAULT_THEME_FILTERS.warmth ||
    filters.readingContrast !== DEFAULT_THEME_FILTERS.readingContrast;
  const [firstName, setFirstName] = useState(profile?.first_name || profile?.full_name?.split(' ')[0] || '');
  const [lastName, setLastName] = useState(profile?.last_name || profile?.full_name?.split(' ').slice(1).join(' ') || '');
  const [designation, setDesignation] = useState(profile?.pgy || '');

  // Password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // UI state
  const [saving, setSaving] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [nameSuccess, setNameSuccess] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [error, setError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Push notification states
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushPermission, setPushPermission] = useState<string>('default');

  const [notificationPreferences, setNotificationPreferences] = useState({
    qotd: profile?.notification_preferences?.qotd ?? true,
    qotd_reminder: profile?.notification_preferences?.qotd_reminder ?? true,
    block_reminders: profile?.notification_preferences?.block_reminders ?? true,
    faculty_digest: profile?.notification_preferences?.faculty_digest ?? true,
  });

  // Handle Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleTogglePreference = async (key: keyof typeof notificationPreferences) => {
    const prevPrefs = notificationPreferences;
    const newPrefs = { ...notificationPreferences, [key]: !notificationPreferences[key] };
    setNotificationPreferences(newPrefs);
    
    try {
      const { error: prefErr } = await supabase
        .from('profiles')
        .update({ notification_preferences: newPrefs })
        .eq('id', user.id);

      if (prefErr) throw prefErr;
        
      onProfileUpdate({ ...profile, notification_preferences: newPrefs });
    } catch (err) {
      console.error('Failed to save preference:', err);
      // Revert on failure
      setNotificationPreferences(prevPrefs);
    }
  };

  React.useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPushPermission(Notification.permission);
    } else if (typeof window !== 'undefined') {
      setPushPermission('unsupported');
    }

    // Check if push is enabled locally AND still registered in Supabase
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window) {
      navigator.serviceWorker.register('/sw.js').then(async (reg) => {
        try {
          const sub = await reg.pushManager.getSubscription();
          if (!sub) {
            setPushEnabled(false);
            return;
          }
          const { data, error: checkErr } = await supabase
            .from('web_push_subscriptions')
            .select('id')
            .eq('endpoint', sub.endpoint)
            .maybeSingle();
          if (checkErr) {
            console.warn('Failed to verify push subscription in DB:', checkErr);
            setPushEnabled(false);
            return;
          }
          setPushEnabled(Boolean(sub && data));
        } catch (err) {
          console.warn('Failed to inspect push subscription:', err);
        }
      });
    }
  }, []);

  const handleTogglePush = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      alert('Push notifications are not supported in your browser.');
      return;
    }

    setPushLoading(true);
    try {
      const registration = await navigator.serviceWorker.ready;

      if (pushEnabled) {
        // Unsubscribe
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          await subscription.unsubscribe();
          // Remove from backend
          await supabase.from('web_push_subscriptions').delete().eq('endpoint', subscription.endpoint);
        }
        setPushEnabled(false);
      } else {
        if ('Notification' in window) {
          const permission = await Notification.requestPermission();
          setPushPermission(permission);
          if (permission !== 'granted') {
            alert('Notification permission was not granted. Please enable notifications in your browser or phone settings.');
            return;
          }
        }
        if (!publicVapidKey) {
          alert('VAPID public key is missing.');
          return;
        }

        // Unsubscribe any stale/orphaned browser subscription so a fresh token is minted
        const existingSub = await registration.pushManager.getSubscription();
        if (existingSub) {
          await supabase.from('web_push_subscriptions').delete().eq('endpoint', existingSub.endpoint);
          await existingSub.unsubscribe();
        }

        // Subscribe
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicVapidKey)
        });

        // Prefer standard base64url keys from toJSON(), with ArrayBuffer fallback
        const subJson = subscription.toJSON();
        let p256dhValue = subJson.keys?.p256dh || null;
        let authValue = subJson.keys?.auth || null;

        if (!p256dhValue) {
          const p256dh = subscription.getKey('p256dh');
          if (p256dh) {
            const arr = new Uint8Array(p256dh);
            let binary = '';
            for (let i = 0; i < arr.byteLength; i++) {
              binary += String.fromCharCode(arr[i]);
            }
            p256dhValue = btoa(binary);
          }
        }

        if (!authValue) {
          const auth = subscription.getKey('auth');
          if (auth) {
            const arr = new Uint8Array(auth);
            let binary = '';
            for (let i = 0; i < arr.byteLength; i++) {
              binary += String.fromCharCode(arr[i]);
            }
            authValue = btoa(binary);
          }
        }

        // Save to backend
        const { error: subError } = await supabase.from('web_push_subscriptions').upsert({
          user_id: user.id,
          endpoint: subscription.endpoint,
          p256dh: p256dhValue,
          auth: authValue
        }, { onConflict: 'endpoint' });

        if (subError) throw subError;
        setPushEnabled(true);
      }
    } catch (err) {
      console.error('Push error:', err);
      alert('Failed to update push subscription. Please check notification permissions.');
    } finally {
      setPushLoading(false);
    }
  };

  // Helper function to convert VAPID key
  function urlBase64ToUint8Array(base64String: string) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
      .replace(/\-/g, '+')
      .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNameSuccess(false);

    const fullName = `${firstName.trim()} ${lastName.trim()}`;

    const runStep = async <T,>(label: string, op: Promise<T> | PromiseLike<T>, timeoutMs = 10000): Promise<T> => {
      try {
        return await withTimeout(op, timeoutMs);
      } catch (err: any) {
        throw new Error(`[${label}] ${err?.message || 'unknown error'}`);
      }
    };

    try {
      const { error: profileError } = (await runStep(
        'profiles row',
        supabase
          .from('profiles')
          .upsert({
            id: user.id,
            email: user.email,
            full_name: fullName,
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            pgy: designation.trim() || null,
          }),
        30000
      )) as any;
      if (profileError) throw new Error(`[profiles row] ${profileError.message}`);

      try {
        const { error: rosterError } = (await runStep(
          'Step 3 / authorized_roster',
          supabase
            .from('authorized_roster')
            .update({ name: fullName })
            .eq('email', user.email)
        )) as any;
        if (rosterError) console.warn('Roster name sync failed (non-fatal):', rosterError);
      } catch (rosterErr) {
        console.warn('Roster name sync failed (non-fatal):', rosterErr);
      }

      onProfileUpdate({
        ...profile,
        full_name: fullName,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        pgy: designation.trim() || null,
      });

      setNameSuccess(true);
      setTimeout(() => setNameSuccess(false), 3000);
    } catch (err: any) {
      console.error('Profile update error:', err);
      setError(err.message || 'Failed to update name. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    setPasswordError('');
    setPasswordSuccess(false);

    if (newPassword.length < 6) {
      setPasswordError('Password must be at least 6 characters.');
      setSavingPassword(false);
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      setSavingPassword(false);
      return;
    }

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (error) throw error;

      setPasswordSuccess(true);
      setNewPassword('');
      setConfirmPassword('');
      setCurrentPassword('');
      setTimeout(() => setPasswordSuccess(false), 3000);
    } catch (err: any) {
      console.error('Password change error:', err);
      setPasswordError(err.message || 'Failed to change password.');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 dark:border dark:border-slate-800 rounded-[40px] shadow-2xl max-w-lg w-full max-h-[90vh] overflow-hidden flex flex-col transition-colors"
      >
        {/* Header */}
        <div className="p-6 md:p-8 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
          <div>
            <h2 className="text-xl font-black text-slate-800 dark:text-slate-100">Profile & Settings</h2>
            <p className="text-xs font-bold text-slate-400 dark:text-slate-500 mt-0.5">{user.email}</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all">
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-7 custom-scrollbar">
          
          {/* Appearance & Theme Section */}
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                Appearance &amp; Theme
              </h3>
              <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                {THEME_OPTIONS.find((t) => t.id === theme)?.label}
              </span>
            </div>

            {/* Unified Theme Selector */}
            <div className="grid grid-cols-2 gap-2">
              {THEME_OPTIONS.map((opt, index) => {
                const isActive = theme === opt.id;
                const isLastOdd = THEME_OPTIONS.length % 2 === 1 && index === THEME_OPTIONS.length - 1;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setTheme(opt.id)}
                    className={`p-2.5 rounded-2xl border flex items-center gap-2.5 text-left transition-all ${
                      isLastOdd ? 'col-span-2' : ''
                    } ${
                      isActive
                        ? 'border-blue-600 dark:border-blue-400 bg-blue-50/70 dark:bg-slate-800 ring-2 ring-blue-500/20'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <span
                      className="w-9 h-9 rounded-xl shrink-0 border flex items-end justify-end p-1 shadow-inner"
                      style={{ backgroundColor: opt.swatches.bg, borderColor: opt.swatches.border }}
                      aria-hidden="true"
                    >
                      <span
                        className="w-4 h-4 rounded-md border"
                        style={{ backgroundColor: opt.swatches.card, borderColor: opt.swatches.border }}
                      />
                      <span
                        className="w-2.5 h-2.5 rounded-full -ml-1.5"
                        style={{ backgroundColor: opt.swatches.accent }}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-xs text-slate-800 dark:text-slate-100 truncate">
                          {opt.label}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {opt.description}
                      </div>
                    </div>
                    {isActive && <CheckCircle className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
                  </button>
                );
              })}
            </div>

            {/* Display & Theming Filters */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest">
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Theming Filters</span>
                </div>
                {hasCustomFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                )}
              </div>

              {/* Clean / Less Busy Mode */}
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100">Clean / Less Busy</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Flatten heavy shadows &amp; hide decorative glows
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={filters.calmMode}
                  onClick={() => updateFilters({ calmMode: !filters.calmMode })}
                  className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                    filters.calmMode ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      filters.calmMode ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Color Intensity Filter */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100">Color Filter</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'standard', label: 'Standard' },
                      { id: 'muted', label: 'Muted' },
                      { id: 'mono', label: 'Mono' },
                    ] as { id: ColorIntensity; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={filters.colorIntensity === item.id}
                      onClick={() => updateFilters({ colorIntensity: item.id })}
                      className={`py-1.5 px-2 rounded-xl text-xs font-bold border transition-all ${
                        filters.colorIntensity === item.id
                          ? 'bg-white dark:bg-slate-900 border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-300 shadow-sm'
                          : 'bg-transparent border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Screen Warmth Filter */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100">Reading Warmth</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'neutral', label: 'Neutral' },
                      { id: 'warm', label: 'Warm' },
                      { id: 'amber', label: 'Amber' },
                    ] as { id: WarmthFilter; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={filters.warmth === item.id}
                      onClick={() => updateFilters({ warmth: item.id })}
                      className={`py-1.5 px-2 rounded-xl text-xs font-bold border transition-all ${
                        filters.warmth === item.id
                          ? 'bg-white dark:bg-slate-900 border-amber-500 text-amber-700 dark:text-amber-300 shadow-sm'
                          : 'bg-transparent border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Contrast Filter */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100">Border &amp; Text Contrast</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'normal', label: 'Standard' },
                      { id: 'high', label: 'Higher Contrast' },
                    ] as { id: ReadingContrast; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={filters.readingContrast === item.id}
                      onClick={() => updateFilters({ readingContrast: item.id })}
                      className={`py-1.5 px-2 rounded-xl text-xs font-bold border transition-all ${
                        filters.readingContrast === item.id
                          ? 'bg-white dark:bg-slate-900 border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-300 shadow-sm'
                          : 'bg-transparent border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Divider */}
          <div className="border-t border-slate-100 dark:border-slate-800" />

          {/* Name Section */}
          <form onSubmit={handleSaveName} className="space-y-4">
            <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Personal Information</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 ml-1 mb-1 block">First Name</label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 dark:text-slate-100 rounded-xl border border-slate-100 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-600 transition-all font-bold text-slate-800"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 ml-1 mb-1 block">Last Name</label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 dark:text-slate-100 rounded-xl border border-slate-100 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-600 transition-all font-bold text-slate-800"
                  required
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400 ml-1 mb-1 block">Designation (PGY, Faculty, Fellow, etc.)</label>
              <input
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="e.g. Faculty, Fellow, PGY-1, Class of 2026"
                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 dark:text-slate-100 rounded-xl border border-slate-100 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-600 transition-all font-bold text-slate-800 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400 ml-1 mb-1 block">Email</label>
              <div className="relative">
                <MailIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 dark:text-slate-600" />
                <input
                  type="email"
                  value={user.email}
                  disabled
                  className="w-full pl-10 pr-4 py-3 bg-slate-100 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-700 text-slate-400 dark:text-slate-500 font-bold cursor-not-allowed"
                />
              </div>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 ml-1 italic">Email changes require admin assistance.</p>
            </div>

            {error && (
              <div className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-300 p-3 rounded-xl text-sm font-bold flex items-center gap-2 border border-red-100 dark:border-red-900/40">
                <div className="w-2 h-2 bg-red-600 rounded-full" />
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-all flex items-center justify-center gap-2 shadow-sm"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : nameSuccess ? <><CheckCircle className="w-4 h-4" /> Saved!</> : 'Save Changes'}
            </button>
          </form>

          {/* Divider */}
          <div className="border-t border-slate-100 dark:border-slate-800" />

          {/* View As Section (Super Admin Only) */}
          {((user?.email && SUPER_ADMIN_EMAILS.map(e => e.toLowerCase()).includes(user.email.toLowerCase())) || profile?.role === 'admin') && (
            <div className="space-y-4">
              <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-2">
                <Sparkles className="w-3 h-3 text-purple-500" />
                Admin Tools: View As
              </h3>
              <div className="bg-purple-50 dark:bg-purple-950/30 border border-purple-100 dark:border-purple-900/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">Role Impersonation</p>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">See the app exactly as a resident or faculty member would. Resets on refresh.</p>
                </div>
                <select
                  value={profile?.view_as || 'admin'}
                  onChange={(e) => {
                    const newRole = e.target.value;
                    onProfileUpdate({ ...profile, view_as: newRole === 'admin' ? null : newRole });
                  }}
                  className="px-3 py-2 bg-white dark:bg-slate-800 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 font-bold text-sm rounded-xl outline-none focus:ring-2 focus:ring-purple-500 shrink-0"
                >
                  <option value="admin">Admin (Default)</option>
                  <option value="faculty">Faculty</option>
                  <option value="resident">Resident</option>
                </select>
              </div>
            </div>
          )}

          {/* Divider */}
          {((user?.email && SUPER_ADMIN_EMAILS.map(e => e.toLowerCase()).includes(user.email.toLowerCase())) || profile?.role === 'admin') && (
            <div className="border-t border-slate-100 dark:border-slate-800" />
          )}

          {/* Notifications Section */}
          <div className="space-y-4">
            <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Notifications</h3>
            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 rounded-2xl p-4 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">Push Notifications</p>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">Enable push notifications on this device</p>
                </div>
                <button
                  onClick={handleTogglePush}
                  disabled={pushLoading}
                  className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors disabled:opacity-50 ${pushEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'}`}
                >
                  <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${pushEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>

              {pushPermission === 'denied' && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
                  Notifications are blocked in your browser or phone settings. Allow notifications for this app in OS/browser Settings, then toggle Push Notifications back on.
                </div>
              )}

              {pushEnabled && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-200">Question of the Day</p>
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Morning alert when the new question opens</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTogglePreference('qotd')}
                      className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors ${notificationPreferences.qotd ? 'bg-blue-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${notificationPreferences.qotd ? 'translate-x-5' : 'translate-x-1'}`} />
                    </button>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-200">QOTD Reminder</p>
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Midday reminder if you haven't answered</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTogglePreference('qotd_reminder')}
                      className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors ${notificationPreferences.qotd_reminder ? 'bg-blue-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${notificationPreferences.qotd_reminder ? 'translate-x-5' : 'translate-x-1'}`} />
                    </button>
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-200">Block Reminders</p>
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Alerts for upcoming block deadlines</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTogglePreference('block_reminders')}
                      className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors ${notificationPreferences.block_reminders ? 'bg-blue-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${notificationPreferences.block_reminders ? 'translate-x-5' : 'translate-x-1'}`} />
                    </button>
                  </div>

                  {(profile?.role === 'faculty' || profile?.role === 'admin') && (
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-200">Faculty Digest</p>
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Weekly summary of resident performance</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleTogglePreference('faculty_digest')}
                        className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors ${notificationPreferences.faculty_digest ? 'bg-blue-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                      >
                        <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${notificationPreferences.faculty_digest ? 'translate-x-5' : 'translate-x-1'}`} />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Divider */}
          <div className="border-t border-slate-100 dark:border-slate-800" />

          {/* Password Section */}
          <form onSubmit={handleChangePassword} className="space-y-4">
            <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Change Password</h3>

            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 dark:text-slate-600 pointer-events-none" />
              <input
                type={showPassword ? "text" : "password"}
                placeholder="New Password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full pl-10 pr-12 py-3 bg-slate-50 dark:bg-slate-800 dark:text-slate-100 rounded-xl border border-slate-100 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-600 transition-all font-bold text-slate-800 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-300 dark:text-slate-600 hover:text-slate-500 focus:outline-none"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>

            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 dark:text-slate-600 pointer-events-none" />
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Confirm New Password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full pl-10 pr-12 py-3 bg-slate-50 dark:bg-slate-800 dark:text-slate-100 rounded-xl border border-slate-100 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-600 transition-all font-bold text-slate-800 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-300 dark:text-slate-600 hover:text-slate-500 focus:outline-none"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>

            {passwordError && (
              <div className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-300 p-3 rounded-xl text-sm font-bold flex items-center gap-2 border border-red-100 dark:border-red-900/40">
                <div className="w-2 h-2 bg-red-600 rounded-full" />
                {passwordError}
              </div>
            )}

            <button
              type="submit"
              disabled={savingPassword || newPassword.length < 6}
              className="w-full py-3 bg-slate-900 dark:bg-blue-600 text-white font-bold rounded-xl hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50 transition-all flex items-center justify-center gap-2 shadow-sm"
            >
              {savingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : passwordSuccess ? <><CheckCircle className="w-4 h-4" /> Updated!</> : 'Update Password'}
            </button>
          </form>
          {/* Divider */}
          <div className="border-t border-slate-100 dark:border-slate-800" />

          {/* Quick Actions & Help */}
          <div className="space-y-3">
            <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">App &amp; Support</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {onOpenInstallApp && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenInstallApp();
                  }}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-left flex items-center gap-3 transition-colors cursor-pointer group"
                >
                  <div className="p-2 bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 rounded-lg group-hover:scale-105 transition-transform">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-800 dark:text-slate-200">Install to Phone</div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500">Add to mobile home screen</div>
                  </div>
                </button>
              )}

              <a
                href={`https://mail.google.com/mail/?view=cm&fs=1&to=jonathan.carbungco@ascension.org&su=Feedback:%20FMC%20Board%20Question%20App${user.email ? `&authuser=${encodeURIComponent(user.email)}` : ''}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-left flex items-center gap-3 transition-colors group"
              >
                <div className="p-2 bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 rounded-lg group-hover:scale-105 transition-transform">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-xs text-slate-800 dark:text-slate-200">Send Feedback</div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500">Contact Dr. Carbungco</div>
                </div>
              </a>
            </div>

            {onLogout && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogout();
                }}
                className="w-full mt-2 p-3 rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50/50 dark:bg-red-950/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/40 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out of Account</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
