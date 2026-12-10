import { useState, useEffect, useCallback } from 'react';
import { Sparkles, LogOut, Coins, Zap, Shield, User as UserIcon, Volume2, VolumeX, Contrast } from 'lucide-react';
import { apiFetch, getToken, getWsUrl, setToken } from './api';
import {
  getHighContrastEnabled,
  getTtsEnabled,
  setHighContrastEnabled,
  setTtsEnabled,
  speakTurkish,
} from './a11y';
import type { ToastMessage, User } from './types';
import { SystemToasts } from './components/SystemToasts';
import { AuthScreen } from './components/AuthScreen';
import { DokkaebiDashboard } from './components/DokkaebiDashboard';
import { IncarnationDashboard } from './components/IncarnationDashboard';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [ttsOn, setTtsOn] = useState(() => getTtsEnabled());
  const [highContrast, setHighContrast] = useState(() => getHighContrastEnabled());

  useEffect(() => {
    document.documentElement.classList.toggle('high-contrast', highContrast);
  }, [highContrast]);

  // Alt+S kısayolu ile Sesli Okuma (TTS) aç/kapat
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.altKey && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        setTtsOn((prev) => {
          const next = !prev;
          setTtsEnabled(next);
          if (next) speakTurkish('Sesli okuma modu açıldı.');
          return next;
        });
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function toggleTts() {
    const next = !ttsOn;
    setTtsOn(next);
    setTtsEnabled(next);
    setLiveAnnouncement(next ? 'Sesli okuma modu açıldı.' : 'Sesli okuma modu kapatıldı.');
    if (next) speakTurkish('Sesli okuma modu açıldı.');
  }

  function toggleContrast() {
    const next = !highContrast;
    setHighContrast(next);
    setHighContrastEnabled(next);
    setLiveAnnouncement(next ? 'Yüksek kontrast ve büyük yazı modu açıldı.' : 'Standart görünüm açıldı.');
  }

  const notify = useCallback(
    (title: string, message: string, variant: ToastMessage['variant'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, message, variant }]);
      setLiveAnnouncement(`${title}. ${message}`);
      speakTurkish(`${title}. ${message}`, false);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setChecking(false);
      return;
    }
    apiFetch<{ user: User }>('/api/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setToken(null))
      .finally(() => setChecking(false));
  }, []);

  // Canlı Yıldız Akışı WebSocket Bildirimleri
  useEffect(() => {
    if (!user) return;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(getWsUrl());
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data) as {
            type?: string;
            title?: string;
            message?: string;
          };
          if (data.title && data.message && data.type !== 'SYSTEM_NOTICE') {
            notify(
              data.title,
              data.message,
              data.type === 'STORY_UNLOCKED' ? 'gold' : 'info'
            );
          }
        } catch {
          /* ignore */
        }
      };
    } catch {
      /* ignore */
    }
    return () => {
      ws?.close();
    };
  }, [user, notify]);

  function handleLogout() {
    setToken(null);
    setUser(null);
    notify('Oturum Kapatıldı', 'İlerlemeniz güvenle kaydedildi. Yeniden girişte kaldığınız yerden devam edebilirsiniz.', 'info');
  }

  function handleUserUpdate(patch: Partial<User>) {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sky-300 text-sm">
        <div className="orv-window rounded-2xl px-6 py-4 flex items-center gap-3">
          <Sparkles className="w-5 h-5 animate-pulse" />
          <span>Kozmik Akış Senkronize Ediliyor...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <a href="#main-content" className="skip-link">
          Ana içeriğe atla
        </a>
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </div>
        <div className="fixed top-3 left-3 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTts}
            aria-pressed={ttsOn}
            aria-label={ttsOn ? 'Sesli okumayı kapat' : 'Sesli okumayı aç (Alt+S)'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-sky-400/40 text-xs text-sky-200 cursor-pointer"
          >
            {ttsOn ? <Volume2 aria-hidden="true" className="w-3.5 h-3.5" /> : <VolumeX aria-hidden="true" className="w-3.5 h-3.5" />}
            <span>{ttsOn ? 'Sesli Okuma: Açık' : 'Sesli Okuma'}</span>
          </button>
          <button
            type="button"
            onClick={toggleContrast}
            aria-pressed={highContrast}
            aria-label={highContrast ? 'Standart görünüme dön' : 'Yüksek kontrast ve büyük yazı modunu aç'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-amber-400/40 text-xs text-amber-200 cursor-pointer"
          >
            <Contrast aria-hidden="true" className="w-3.5 h-3.5" />
            <span>{highContrast ? 'Yüksek Kontrast: Açık' : 'Yüksek Kontrast'}</span>
          </button>
        </div>
        <SystemToasts toasts={toasts} onDismiss={dismissToast} />
        <main id="main-content" tabIndex={-1}>
          <AuthScreen onAuthenticated={setUser} notify={notify} />
        </main>
      </>
    );
  }

  const isDokkaebi = user.role === 'dokkaebi';

  return (
    <div className="min-h-screen flex flex-col">
      <a href="#main-content" className="skip-link">
        Ana içeriğe atla
      </a>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>
      <SystemToasts toasts={toasts} onDismiss={dismissToast} />

      {/* Üst Sistem Barı */}
      <header className="sticky top-0 z-30 border-b border-sky-500/25 bg-[#040814]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              aria-hidden="true"
              className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                isDokkaebi
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                  : 'bg-sky-500/20 border-sky-400/50 text-sky-300'
              }`}
            >
              {isDokkaebi ? <Shield className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
            </div>
            <div>
              <h1 className="text-sm font-bold text-white leading-tight">
                Kozmik Akış — {isDokkaebi ? 'Akış Muhafızı Paneli' : 'Yıldız Yolcusu Paneli'}
              </h1>
              <div className="text-[11px] text-sky-300/80">
                {user.display_name} · {user.title}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleTts}
              aria-pressed={ttsOn}
              aria-label={ttsOn ? 'Sesli okumayı kapat' : 'Sesli okumayı aç (Alt+S)'}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                ttsOn
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-slate-900 border-slate-700 text-slate-300'
              }`}
            >
              {ttsOn ? <Volume2 aria-hidden="true" className="w-3.5 h-3.5" /> : <VolumeX aria-hidden="true" className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{ttsOn ? 'Sesli: Açık' : 'Sesli'}</span>
            </button>
            <button
              type="button"
              onClick={toggleContrast}
              aria-pressed={highContrast}
              aria-label={highContrast ? 'Standart görünüme dön' : 'Yüksek kontrast ve büyük yazı modunu aç'}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                highContrast
                  ? 'bg-amber-400 text-black border-white font-bold'
                  : 'bg-slate-900 border-slate-700 text-slate-300'
              }`}
            >
              <Contrast aria-hidden="true" className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Kontrast</span>
            </button>
            {!isDokkaebi && (
              <>
                <div
                  aria-label={`Toplam Jeton: ${user.coins}`}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-xs font-semibold text-amber-200 flex items-center gap-1.5"
                >
                  <Coins aria-hidden="true" className="w-3.5 h-3.5" /> {user.coins} Jeton
                </div>
                <div
                  aria-label={`Seviye ${user.level}, ${user.xp} deneyim puanı`}
                  className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/35 text-xs font-semibold text-sky-200 flex items-center gap-1.5"
                >
                  <Zap aria-hidden="true" className="w-3.5 h-3.5" /> Lv.{user.level} ({user.xp} XP)
                </div>
              </>
            )}
            {isDokkaebi && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-xs font-semibold text-amber-200 flex items-center gap-1.5">
                <UserIcon aria-hidden="true" className="w-3.5 h-3.5" /> Öğretmen Modu
              </span>
            )}
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Oturumu kapat"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 cursor-pointer"
            >
              <LogOut aria-hidden="true" className="w-3.5 h-3.5" /> Çıkış
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="max-w-6xl w-full mx-auto px-4 py-6 flex-1 outline-none">
        {isDokkaebi ? (
          <DokkaebiDashboard user={user} notify={notify} />
        ) : (
          <IncarnationDashboard
            user={user}
            onUserUpdate={handleUserUpdate}
            notify={notify}
          />
        )}
      </main>
    </div>
  );
}
