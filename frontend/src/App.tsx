import { useState, useEffect, useCallback } from 'react';
import { Sparkles, LogOut, Coins, Zap, Shield, User as UserIcon } from 'lucide-react';
import { apiFetch, getToken, getWsUrl, setToken } from './api';
import type { ToastMessage, User } from './types';
import { SystemToasts } from './components/SystemToasts';
import { AuthScreen } from './components/AuthScreen';
import { DokkaebiDashboard } from './components/DokkaebiDashboard';
import { IncarnationDashboard } from './components/IncarnationDashboard';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback(
    (title: string, message: string, variant: ToastMessage['variant'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, message, variant }]);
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
        <SystemToasts toasts={toasts} onDismiss={dismissToast} />
        <AuthScreen onAuthenticated={setUser} notify={notify} />
      </>
    );
  }

  const isDokkaebi = user.role === 'dokkaebi';

  return (
    <div className="min-h-screen flex flex-col">
      <SystemToasts toasts={toasts} onDismiss={dismissToast} />

      {/* Üst ORV Sistem Barı */}
      <header className="sticky top-0 z-30 border-b border-sky-500/25 bg-[#040814]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                isDokkaebi
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                  : 'bg-sky-500/20 border-sky-400/50 text-sky-300'
              }`}
            >
              {isDokkaebi ? <Shield className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
            </div>
            <div>
              <div className="text-sm font-bold text-white leading-tight">
                Kozmik Akış — {isDokkaebi ? 'Akış Muhafızı Paneli' : 'Yıldız Yolcusu Paneli'}
              </div>
              <div className="text-[11px] text-sky-300/80">
                {user.display_name} · {user.title}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {!isDokkaebi && (
              <>
                <div className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-xs font-semibold text-amber-200 flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5" /> {user.coins} Jeton
                </div>
                <div className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/35 text-xs font-semibold text-sky-200 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5" /> Lv.{user.level} ({user.xp} XP)
                </div>
              </>
            )}
            {isDokkaebi && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-xs font-semibold text-amber-200 flex items-center gap-1.5">
                <UserIcon className="w-3.5 h-3.5" /> Öğretmen Modu
              </span>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Çıkış
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 py-6 flex-1">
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
