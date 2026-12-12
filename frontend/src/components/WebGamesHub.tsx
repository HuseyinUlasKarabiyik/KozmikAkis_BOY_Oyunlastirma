import { useState, useEffect, useCallback } from 'react';
import { Gamepad2, Sparkles, Upload, Code2, Play, Trash2, CheckCircle2, X } from 'lucide-react';
import { apiFetch, getApiBaseUrl } from '../api';
import type { Topic, User } from '../types';

interface ChannelGame {
  id: number;
  channel_id: number;
  topic_id: number | null;
  topic_title?: string | null;
  title: string;
  description: string;
  source_mode: 'ai_html' | 'zip' | 'html_file' | 'json_game';
  json_config: string;
  entry_file: string;
  reward_xp: number;
  reward_coins: number;
  creator_name: string;
  my_best_score: number | null;
  my_play_count: number;
  total_players: number;
  created_at: string;
}

interface Props {
  channelId: number;
  user: User;
  topics: Topic[];
  onUserUpdate?: (patch: Partial<User>) => void;
  notify: (title: string, message: string, variant?: 'info' | 'success' | 'gold' | 'error') => void;
}

const SAMPLE_JSON_GAME = JSON.stringify(
  {
    gameType: 'matching',
    instructions: 'Soldaki kavramı seçip sağdaki doğru açıklamayla eşleştirin.',
    pairs: [
      { left: 'Sunuş Yoluyla Öğretim', right: 'Ön organize edicilerle anlamlı kavramsal çerçeve sunma' },
      { left: 'Buluş Yoluyla Öğretim', right: 'Örneklerden hareketle ilkeye öğrencinin ulaşması' },
      { left: 'PRIMM Modeli', right: 'Predict - Run - Investigate - Modify - Make aşamaları' },
      { left: 'Biçimlendirici Değerlendirme', right: 'Süreç içinde açıklayıcı geri bildirimle eksikleri giderme' },
    ],
  },
  null,
  2
);

function JsonMatchingPlayer({
  configRaw,
  onComplete,
}: {
  configRaw: string;
  onComplete: (score: number, maxScore: number) => void;
}) {
  const parsed = (() => {
    try {
      return JSON.parse(configRaw) as {
        instructions?: string;
        pairs?: Array<{ left: string; right: string }>;
      };
    } catch {
      return null;
    }
  })();

  const pairs = parsed?.pairs || [];
  const [shuffledRight] = useState(() =>
    pairs.map((p, i) => ({ idx: i, text: p.right })).sort(() => Math.random() - 0.5)
  );
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [matchedIds, setMatchedIds] = useState<number[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [statusMsg, setStatusMsg] = useState(
    parsed?.instructions || 'Soldaki kavramı seçip sağdaki doğru eşleşmeye tıklayın.'
  );

  if (!parsed || pairs.length === 0) {
    return (
      <div className="p-4 rounded-xl bg-slate-950 border border-sky-500/30 text-xs text-slate-300 space-y-2">
        <p>Özel JSON Etkinlik Verisi:</p>
        <pre className="p-3 rounded bg-slate-900 overflow-x-auto text-[11px]">{configRaw}</pre>
        <button
          type="button"
          onClick={() => onComplete(100, 100)}
          className="px-4 py-2 rounded-xl orv-btn-primary text-xs font-semibold text-white cursor-pointer"
        >
          Etkinliği Tamamla
        </button>
      </div>
    );
  }

  function handleRightClick(rightIdx: number) {
    if (selectedLeft === null || matchedIds.includes(rightIdx)) return;
    if (selectedLeft === rightIdx) {
      const nextMatched = [...matchedIds, rightIdx];
      setMatchedIds(nextMatched);
      setSelectedLeft(null);
      setStatusMsg(`Doğru eşleşme! (${nextMatched.length}/${pairs.length})`);
      if (nextMatched.length === pairs.length) {
        const finalScore = Math.max(40, 100 - mistakes * 10);
        onComplete(finalScore, 100);
      }
    } else {
      setMistakes((m) => m + 1);
      setStatusMsg('Eşleşme uymadı, tekrar deneyin!');
    }
  }

  return (
    <div className="space-y-3">
      <p role="status" aria-live="polite" className="text-xs text-amber-200 font-semibold">
        {statusMsg}
      </p>
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="space-y-2">
          {pairs.map((p, idx) => {
            const done = matchedIds.includes(idx);
            const active = selectedLeft === idx;
            return (
              <button
                key={idx}
                type="button"
                disabled={done}
                aria-pressed={active}
                onClick={() => {
                  setSelectedLeft(idx);
                  setStatusMsg(`"${p.left}" seçildi — sağdan karşılığını seçin.`);
                }}
                className={`w-full text-left p-3 rounded-xl border text-xs font-medium transition cursor-pointer ${
                  done
                    ? 'bg-emerald-950/60 border-emerald-400 text-emerald-200'
                    : active
                    ? 'bg-sky-500/25 border-amber-300 text-white'
                    : 'bg-slate-950/80 border-sky-500/30 text-slate-100 hover:border-sky-400'
                }`}
              >
                {p.left}
              </button>
            );
          })}
        </div>
        <div className="space-y-2">
          {shuffledRight.map((item) => {
            const done = matchedIds.includes(item.idx);
            return (
              <button
                key={item.idx}
                type="button"
                disabled={done}
                onClick={() => handleRightClick(item.idx)}
                className={`w-full text-left p-3 rounded-xl border text-xs transition cursor-pointer ${
                  done
                    ? 'bg-emerald-950/60 border-emerald-400 text-emerald-200'
                    : 'bg-slate-950/80 border-indigo-500/35 text-slate-200 hover:border-sky-400'
                }`}
              >
                {item.text}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function WebGamesHub({ channelId, user, topics, onUserUpdate, notify }: Props) {
  const isTeacher = user.role === 'dokkaebi';
  const [games, setGames] = useState<ChannelGame[]>([]);
  const [playingGame, setPlayingGame] = useState<ChannelGame | null>(null);
  const [completedBanner, setCompletedBanner] = useState<string | null>(null);

  // Öğretmen oluşturma modları
  const [createMode, setCreateMode] = useState<'ai' | 'zip' | 'json'>('ai');
  const [topicId, setTopicId] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [gameTitle, setGameTitle] = useState('');
  const [gameDesc, setGameDesc] = useState('');
  const [htmlCode, setHtmlCode] = useState('');
  const [jsonCode, setJsonCode] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const loadGames = useCallback(async () => {
    try {
      const res = await apiFetch<{ games: ChannelGame[] }>(`/api/games/channels/${channelId}`);
      setGames(res.games);
    } catch {
      /* ignore */
    }
  }, [channelId]);

  useEffect(() => {
    loadGames();
  }, [loadGames]);

  const handleCompleteGame = useCallback(
    async (game: ChannelGame, score: number, maxScore: number) => {
      try {
        const res = await apiFetch<{
          message: string;
          user_progress: { coins: number; xp: number; level: number };
        }>(`/api/games/${game.id}/complete`, {
          method: 'POST',
          body: JSON.stringify({ score, max_score: maxScore }),
        });
        setCompletedBanner(res.message);
        onUserUpdate?.(res.user_progress);
        notify('Etkinlik Oyunu Tamamlandı!', res.message, 'gold');
        loadGames();
      } catch (err) {
        notify('Hata', err instanceof Error ? err.message : 'Skor kaydedilemedi.', 'error');
      }
    },
    [loadGames, notify, onUserUpdate]
  );

  // iframe içindeki HTML5 / ZIP oyunundan gelen KOZMIK_GAME_COMPLETE mesajını yakala
  useEffect(() => {
    if (!playingGame) return;
    function onMsg(ev: MessageEvent) {
      const d = ev.data as { type?: string; score?: number; maxScore?: number } | null;
      if (d && d.type === 'KOZMIK_GAME_COMPLETE' && playingGame) {
        handleCompleteGame(playingGame, Number(d.score ?? 100), Number(d.maxScore ?? 100));
      }
    }
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [playingGame, handleCompleteGame]);

  async function handleGenerateAiGame() {
    if (aiPrompt.trim().length < 3) {
      notify('Eksik Bilgi', 'Oyun için kısa bir konu/fikir yazın.', 'error');
      return;
    }
    setAiGenerating(true);
    try {
      const res = await apiFetch<{
        provider: string;
        game: { title: string; description: string; html_content: string };
      }>(`/api/games/channels/${channelId}/generate-ai`, {
        method: 'POST',
        body: JSON.stringify({
          prompt: aiPrompt,
          topic_id: topicId ? Number(topicId) : null,
        }),
      });
      setGameTitle(res.game.title);
      setGameDesc(res.game.description);
      setHtmlCode(res.game.html_content);
      notify('YZ Web Oyunu Üretti!', `[${res.provider}] oynanabilir HTML5 oyunu hazırladı. Önizleyip yayınlayabilirsiniz!`, 'gold');
    } catch (err) {
      notify('YZ Hatası', err instanceof Error ? err.message : 'Oyun üretilemedi.', 'error');
    } finally {
      setAiGenerating(false);
    }
  }

  async function handlePublishAiHtml(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/api/games/channels/${channelId}/create-html`, {
        method: 'POST',
        body: JSON.stringify({
          title: gameTitle,
          description: gameDesc,
          topic_id: topicId ? Number(topicId) : null,
          html_content: htmlCode,
          source_mode: 'ai_html',
        }),
      });
      setGameTitle('');
      setGameDesc('');
      setHtmlCode('');
      setAiPrompt('');
      notify('Etkinlik Oyunu Yayınlandı', 'Öğrenciler Oyunlar sekmesinden hemen oynayabilir!', 'success');
      loadGames();
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Kaydedilemedi.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleUploadZipOrHtml(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadFile) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('file', uploadFile);
      if (gameTitle.trim()) fd.append('title', gameTitle.trim());
      if (gameDesc.trim()) fd.append('description', gameDesc.trim());
      if (topicId) fd.append('topic_id', topicId);
      await apiFetch(`/api/games/channels/${channelId}/upload`, {
        method: 'POST',
        body: fd,
      });
      setGameTitle('');
      setGameDesc('');
      setUploadFile(null);
      notify('Oyun Paketi Yüklendi', 'ZIP/HTML/JSON paketiniz başarıyla yayınlandı!', 'success');
      loadGames();
    } catch (err) {
      notify('Yükleme Hatası', err instanceof Error ? err.message : 'Paket yüklenemedi.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handlePublishJsonGame(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/api/games/channels/${channelId}/create-json`, {
        method: 'POST',
        body: JSON.stringify({
          title: gameTitle,
          description: gameDesc,
          topic_id: topicId ? Number(topicId) : null,
          json_config: jsonCode,
        }),
      });
      setGameTitle('');
      setGameDesc('');
      setJsonCode('');
      notify('JSON Etkinlik Oyunu Yayınlandı', 'Öğrenciler hemen oynayabilir!', 'success');
      loadGames();
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'JSON kaydedilemedi.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteGame(gameId: number) {
    try {
      await apiFetch(`/api/games/${gameId}`, { method: 'DELETE' });
      if (playingGame?.id === gameId) setPlayingGame(null);
      notify('Silindi', 'Etkinlik oyunu kanaldan kaldırıldı.', 'info');
      loadGames();
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Silinemedi.', 'error');
    }
  }

  const base = getApiBaseUrl();

  return (
    <div className="space-y-5">
      {/* AKTİF OYUN OYNATICI (SANDBOX IFRAME VEYA JSON OYUN MOTORU) */}
      {playingGame && (
        <div className="orv-window-gold rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="sys-header-bar text-amber-300">[ AKTİF WEB ETKİNLİK OYUNU ]</div>
              <h3 className="text-base font-bold text-white">{playingGame.title}</h3>
            </div>
            <div className="flex items-center gap-2">
              {playingGame.source_mode !== 'json_game' && (
                <button
                  type="button"
                  onClick={() => handleCompleteGame(playingGame, 100, 100)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/85 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                >
                  <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5" />
                  <span>Etkinliği Tamamladım (+{playingGame.reward_xp} XP)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setPlayingGame(null);
                  setCompletedBanner(null);
                }}
                aria-label="Oyunu kapat"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
              >
                <X aria-hidden="true" className="w-3.5 h-3.5" /> Kapat
              </button>
            </div>
          </div>

          {completedBanner && (
            <div role="status" aria-live="polite" className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-400/50 text-xs text-emerald-200 font-semibold">
              {completedBanner}
            </div>
          )}

          {playingGame.source_mode === 'json_game' ? (
            <JsonMatchingPlayer
              configRaw={playingGame.json_config}
              onComplete={(score, max) => handleCompleteGame(playingGame, score, max)}
            />
          ) : (
            <iframe
              title={playingGame.title}
              src={`${base}/api/games/${playingGame.id}/play`}
              sandbox="allow-scripts allow-forms"
              className="w-full h-[520px] rounded-xl border border-sky-400/40 bg-[#040a18]"
            />
          )}
        </div>
      )}

      {/* ÖĞRETMEN: WEB ETKİNLİK OYUNU OLUŞTURMA PANELİ (YZ / ZIP / JSON) */}
      {isTeacher && (
        <div className="orv-window rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="sys-header-bar flex items-center gap-1.5">
                <Gamepad2 aria-hidden="true" className="w-4 h-4 text-sky-400" />
                <span>[ ETKİLEŞİMLİ WEB ETKİNLİK OYUNU EKLE (YZ / ZIP / JSON) ]</span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Yapay zekâ ile doğrudan oynanabilir HTML5 mini oyun üretin, dışarıda hazırladığınız <strong>.zip / .html</strong> oyun paketini yükleyin veya <strong>JSON</strong> eşleştirme oyunu ekleyin.
              </p>
            </div>

            <div className="flex gap-1.5" role="tablist" aria-label="Oyun ekleme yöntemi">
              {[
                { id: 'ai', label: 'YZ ile HTML5 Oyun', icon: Sparkles },
                { id: 'zip', label: 'ZIP / HTML Yükle', icon: Upload },
                { id: 'json', label: 'JSON Oyun Kodu', icon: Code2 },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={createMode === m.id}
                    onClick={() => setCreateMode(m.id as typeof createMode)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      createMode === m.id
                        ? 'bg-sky-500/30 border border-sky-400 text-sky-100'
                        : 'bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Icon aria-hidden="true" className="w-3.5 h-3.5" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {createMode === 'ai' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <input
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Örn. Python döngüleri kavram eşleştirme veya algoritma sıralama mini oyunu..."
                  className="flex-1 min-w-[240px] bg-slate-950 border border-sky-400/35 rounded-xl px-3 py-2 text-xs text-white"
                />
                <select
                  value={topicId}
                  onChange={(e) => setTopicId(e.target.value)}
                  className="bg-slate-950 border border-sky-400/35 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="">Genel Kanal</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>{t.title}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={aiGenerating}
                  onClick={handleGenerateAiGame}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl orv-btn-gold text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  <Sparkles aria-hidden="true" className="w-3.5 h-3.5" />
                  <span>{aiGenerating ? 'Oyun Kodu Üretiliyor...' : 'YZ ile Oyun Üret'}</span>
                </button>
              </div>

              {htmlCode && (
                <form onSubmit={handlePublishAiHtml} className="space-y-3 pt-2 border-t border-sky-500/20">
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    <input
                      required
                      value={gameTitle}
                      onChange={(e) => setGameTitle(e.target.value)}
                      placeholder="Oyun Başlığı"
                      className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                    />
                    <input
                      value={gameDesc}
                      onChange={(e) => setGameDesc(e.target.value)}
                      placeholder="Kısa Açıklama"
                      className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="grid lg:grid-cols-2 gap-3">
                    <div>
                      <div className="text-[11px] text-sky-300 mb-1">Üretilen HTML5/JS Kodu (Düzenlenebilir)</div>
                      <textarea
                        rows={10}
                        value={htmlCode}
                        onChange={(e) => setHtmlCode(e.target.value)}
                        className="w-full font-mono bg-slate-950 border border-sky-500/30 rounded-xl p-2.5 text-[11px] text-sky-100"
                      />
                    </div>
                    <div>
                      <div className="text-[11px] text-amber-300 mb-1">Canlı Önizleme</div>
                      <iframe
                        title="Oyun Önizleme"
                        srcDoc={htmlCode}
                        sandbox="allow-scripts allow-forms"
                        className="w-full h-[220px] rounded-xl border border-amber-400/40 bg-[#040a18]"
                      />
                    </div>
                  </div>
                  <button
                    disabled={saving}
                    type="submit"
                    className="px-5 py-2.5 rounded-xl orv-btn-primary text-xs font-semibold text-white cursor-pointer"
                  >
                    {saving ? 'Yayınlanıyor...' : 'HTML5 Etkinlik Oyununu Kanala Yayınla'}
                  </button>
                </form>
              )}
            </div>
          )}

          {createMode === 'zip' && (
            <form onSubmit={handleUploadZipOrHtml} className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-2.5">
                <input
                  value={gameTitle}
                  onChange={(e) => setGameTitle(e.target.value)}
                  placeholder="Oyun Başlığı (boş bırakılırsa dosya adı kullanılır)"
                  className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                />
                <input
                  value={gameDesc}
                  onChange={(e) => setGameDesc(e.target.value)}
                  placeholder="Öğrenciler için kısa oynanış notu..."
                  className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <label className="flex items-center justify-center gap-2 w-full py-5 px-4 rounded-xl border border-dashed border-sky-400/50 bg-slate-950/75 hover:bg-sky-950/35 text-xs text-sky-200 cursor-pointer">
                <Upload aria-hidden="true" className="w-4 h-4 text-sky-400" />
                <span>
                  {uploadFile
                    ? `Seçilen Paket: ${uploadFile.name}`
                    : 'Web Oyunu Paketi Seçin (.zip [index.html içeren], .html veya .json — maks. 20 MB)'}
                </span>
                <input
                  type="file"
                  accept=".zip,.html,.htm,.json"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
              <button
                disabled={!uploadFile || saving}
                type="submit"
                className="px-5 py-2.5 rounded-xl orv-btn-primary text-xs font-semibold text-white cursor-pointer disabled:opacity-40"
              >
                {saving ? 'Paket Çıkarılıyor...' : 'Oyun Paketini Yükle ve Yayınla'}
              </button>
            </form>
          )}

          {createMode === 'json' && (
            <form onSubmit={handlePublishJsonGame} className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-2.5">
                <input
                  required
                  value={gameTitle}
                  onChange={(e) => setGameTitle(e.target.value)}
                  placeholder="JSON Oyun Başlığı (örn. Kavram Eşleştirme #1)"
                  className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    setGameTitle((t) => t || 'BOY Kavram Eşleştirme Oyunu');
                    setGameDesc((d) => d || 'Soldaki kavramları sağdaki açıklamalarıyla eşleştirin.');
                    setJsonCode(SAMPLE_JSON_GAME);
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-400/35 text-xs text-amber-200 font-semibold cursor-pointer"
                >
                  Örnek Eşleştirme JSON Doldur
                </button>
              </div>
              <textarea
                required
                rows={8}
                value={jsonCode}
                onChange={(e) => setJsonCode(e.target.value)}
                placeholder='{ "gameType": "matching", "pairs": [ { "left": "...", "right": "..." } ] }'
                className="w-full font-mono bg-slate-950 border border-sky-500/30 rounded-xl p-3 text-xs text-sky-100"
              />
              <button
                disabled={saving}
                type="submit"
                className="px-5 py-2.5 rounded-xl orv-btn-primary text-xs font-semibold text-white cursor-pointer"
              >
                {saving ? 'Kaydediliyor...' : 'JSON Etkinlik Oyununu Yayınla'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* KANALDAKİ WEB ETKİNLİK OYUNLARI LİSTESİ */}
      <div className="orv-window rounded-2xl p-5 space-y-3">
        <div className="sys-header-bar flex items-center gap-1.5">
          <Gamepad2 aria-hidden="true" className="w-4 h-4 text-sky-400" />
          <span>[ KANAL WEB ETKİNLİK OYUNLARI ({games.length}) ]</span>
        </div>

        {games.length === 0 ? (
          <p className="text-xs text-slate-400">
            Bu kanalda henüz eklenmiş bir etkileşimli web etkinlik oyunu bulunmuyor.
          </p>
        ) : (
          <div className="grid md:grid-cols-2 gap-3.5">
            {games.map((g) => (
              <div
                key={g.id}
                className="p-4 rounded-xl bg-slate-950/75 border border-sky-400/30 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/25 text-indigo-200 border border-indigo-400/35 font-bold uppercase">
                      {g.source_mode === 'zip'
                        ? 'ZIP Web Paketi'
                        : g.source_mode === 'json_game'
                        ? 'JSON Mini Oyun'
                        : g.source_mode === 'html_file'
                        ? 'HTML5 Dosyası'
                        : 'YZ HTML5 Oyunu'}
                    </span>
                    <span className="text-[11px] text-amber-300 font-semibold">
                      +{g.reward_coins} Jeton · +{g.reward_xp} XP
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-white">{g.title}</h4>
                  {g.description && <p className="text-xs text-slate-300">{g.description}</p>}
                  <div className="text-[11px] text-slate-400 flex flex-wrap gap-3">
                    <span>Oynayan: <strong>{g.total_players}</strong></span>
                    {g.my_best_score !== null && (
                      <span className="text-emerald-300 font-semibold">
                        En İyi Skorun: {g.my_best_score}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCompletedBanner(null);
                      setPlayingGame(g);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl orv-btn-primary text-xs font-semibold text-white cursor-pointer"
                  >
                    <Play aria-hidden="true" className="w-3.5 h-3.5" />
                    <span>{isTeacher ? 'Önizle / Oyna' : 'Oyunu Başlat'}</span>
                  </button>
                  {isTeacher && (
                    <button
                      type="button"
                      onClick={() => handleDeleteGame(g.id)}
                      aria-label={`${g.title} oyununu sil`}
                      className="p-2 rounded-xl bg-slate-900 hover:bg-rose-900/60 text-slate-400 hover:text-rose-200 cursor-pointer"
                    >
                      <Trash2 aria-hidden="true" className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
