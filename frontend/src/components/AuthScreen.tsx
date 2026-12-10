import { useState, useEffect } from 'react';
import { Sparkles, Shield, UserCheck, Server, KeyRound } from 'lucide-react';
import { apiFetch, getApiBaseUrl, setApiBaseUrl, setToken } from '../api';
import type { User, UserRole } from '../types';

interface Props {
  onAuthenticated: (user: User) => void;
  notify: (title: string, message: string, variant?: 'info' | 'success' | 'gold' | 'error') => void;
}

interface TestAccount {
  username: string;
  password: string;
  role: UserRole;
  label: string;
}

export function AuthScreen({ onAuthenticated, notify }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('incarnation');
  const [loading, setLoading] = useState(false);
  const [testAccounts, setTestAccounts] = useState<TestAccount[]>([]);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrl, setServerUrl] = useState(getApiBaseUrl());

  useEffect(() => {
    apiFetch<{ accounts: TestAccount[] }>('/api/auth/test-accounts')
      .then((res) => setTestAccounts(res.accounts || []))
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { username, password }
          : { username, display_name: displayName, password, role };

      const res = await apiFetch<{ token: string; user: User }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setToken(res.token);
      notify(
        'Yıldız Akışı Bağlantısı',
        `Hoş geldin, ${res.user.display_name}!`,
        res.user.role === 'dokkaebi' ? 'gold' : 'info'
      );
      onAuthenticated(res.user);
    } catch (err) {
      notify(
        'Bağlantı Hatası',
        err instanceof Error ? err.message : 'Giriş yapılamadı.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }

  async function quickLogin(acc: TestAccount) {
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: acc.username, password: acc.password }),
      });
      setToken(res.token);
      notify(
        'Test Hesabı Aktif',
        `${res.user.display_name} olarak Yıldız Akışına bağlanıldı.`,
        res.user.role === 'dokkaebi' ? 'gold' : 'success'
      );
      onAuthenticated(res.user);
    } catch (err) {
      notify(
        'Giriş Hatası',
        err instanceof Error ? err.message : 'Test hesabıyla giriş yapılamadı.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }

  function saveServer() {
    setApiBaseUrl(serverUrl);
    notify('Sunucu Güncellendi', serverUrl ? `API Adresi: ${serverUrl}` : 'Varsayılan sunucu kullanılıyor.', 'info');
    setShowServerConfig(false);
    apiFetch<{ accounts: TestAccount[] }>('/api/auth/test-accounts')
      .then((res) => setTestAccounts(res.accounts || []))
      .catch(() => {});
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4">
      <div className="max-w-4xl w-full grid md:grid-cols-5 gap-6 items-stretch">
        {/* Sol Holografik Sistem Penceresi */}
        <div className="md:col-span-2 orv-window sys-glow-pulse rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/40 text-sky-300 orv-badge mb-4">
              <Sparkles className="w-3.5 h-3.5" />
              <span>[ KOZMİK AKIŞ // SİSTEM ARAYÜZÜ ]</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white mb-2">
              Kozmik Akış Alıştırma Sistemi
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed mb-5">
              Bilgisayar Eğitiminde Öğretim Yöntemleri (BOY) dersi için geliştirilen,
              yapay zekâ destekli, <span className="text-sky-300 font-medium">holografik sistem penceresi</span> temalı
              adaptif öğrenme ve sınıf paylaşım platformu.
            </p>

            <div className="space-y-3 text-xs text-slate-300">
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30">
                <div className="font-semibold text-amber-300 mb-0.5 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" /> Akış Muhafızı Paneli (Öğretmen)
                </div>
                <p className="text-slate-300/90">
                  Kanal aç, ders dosyaları paylaş, YZ ile 4 farklı türde soru üret, onayla ve sınıf analizlerini izle.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-400/30">
                <div className="font-semibold text-sky-300 mb-0.5 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" /> Yıldız Yolcusu Paneli (Öğrenci)
                </div>
                <p className="text-slate-300/90">
                  Çoktan seçmeli, doğru/yanlış, boşluk doldurma ve açık uçlu senaryolar çöz; Takımyıldızı desteği ve bonuslu Hikayeler kazan.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-sky-500/20">
            <button
              type="button"
              onClick={() => setShowServerConfig((v) => !v)}
              className="text-xs text-sky-300/80 hover:text-sky-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Server className="w-3.5 h-3.5" />
              <span>Sunucu Adresi Ayarı (Mobil / Masaüstü)</span>
            </button>
            {showServerConfig && (
              <div className="mt-2.5 flex gap-2">
                <input
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder="http://localhost:4000"
                  className="flex-1 bg-slate-950/80 border border-sky-500/30 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
                />
                <button
                  type="button"
                  onClick={saveServer}
                  className="px-3 py-1.5 rounded-lg orv-btn-primary text-xs font-medium text-white cursor-pointer"
                >
                  Kaydet
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Sağ Giriş / Kayıt & Test Hesapları */}
        <div className="md:col-span-3 orv-window rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex gap-2 mb-5 p-1 rounded-xl bg-slate-950/70 border border-sky-500/20">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`flex-1 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                  mode === 'login'
                    ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Giriş Yap
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`flex-1 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                  mode === 'register'
                    ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Yeni Hesap Oluştur
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs text-sky-200/80 mb-1">Kullanıcı Adı</label>
                <input
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="örn. yolcu_deniz"
                  className="w-full bg-slate-950/75 border border-sky-500/30 focus:border-sky-400 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>

              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs text-sky-200/80 mb-1">Görünen Ad</label>
                    <input
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="örn. Test Öğrenci"
                      className="w-full bg-slate-950/75 border border-sky-500/30 focus:border-sky-400 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-sky-200/80 mb-1">Rol Seçimi</label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setRole('incarnation')}
                        className={`p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                          role === 'incarnation'
                            ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                            : 'bg-slate-950/60 border-slate-700 text-slate-400'
                        }`}
                      >
                        <div className="font-semibold">Yıldız Yolcusu</div>
                        <div className="opacity-75">Öğrenci Paneli</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRole('dokkaebi')}
                        className={`p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                          role === 'dokkaebi'
                            ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                            : 'bg-slate-950/60 border-slate-700 text-slate-400'
                        }`}
                      >
                        <div className="font-semibold">Akış Muhafızı</div>
                        <div className="opacity-75">Öğretmen Paneli</div>
                      </button>
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs text-sky-200/80 mb-1">Şifre</label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full bg-slate-950/75 border border-sky-500/30 focus:border-sky-400 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>

              <button
                disabled={loading}
                type="submit"
                className="w-full py-2.5 rounded-xl orv-btn-primary text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {loading
                  ? 'Sistem Doğrulanıyor...'
                  : mode === 'login'
                  ? 'Kozmik Akışa Bağlan'
                  : 'Kayıt Ol ve Başla'}
              </button>
            </form>
          </div>

          {testAccounts.length > 0 && (
            <div className="mt-6 pt-4 border-t border-sky-500/20">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300 mb-2.5">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Tek Tıkla Test Hesapları (Şifre: demo123)</span>
              </div>
              <div className="grid sm:grid-cols-2 gap-2">
                {testAccounts.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    disabled={loading}
                    onClick={() => quickLogin(acc)}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      acc.role === 'dokkaebi'
                        ? 'bg-amber-500/10 border-amber-400/35 hover:bg-amber-500/20 text-amber-100'
                        : 'bg-sky-500/10 border-sky-400/30 hover:bg-sky-500/20 text-sky-100'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{acc.label}</div>
                    <div className="text-[11px] opacity-75">@{acc.username}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
