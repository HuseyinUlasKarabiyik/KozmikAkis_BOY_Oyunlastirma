import { useState, useEffect, useCallback } from 'react';
import { FolderOpen, Upload, Download, Trash2, FileText, ClipboardList, Send } from 'lucide-react';
import { apiFetch, getApiBaseUrl, getToken } from '../api';
import type { MaterialItem, Topic, User } from '../types';

interface Props {
  channelId: number;
  user: User;
  topics: Topic[];
  notify: (title: string, message: string, variant?: 'info' | 'success' | 'gold' | 'error') => void;
}

function formatSize(bytes: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ClassroomMaterials({ channelId, user, topics, notify }: Props) {
  const isTeacher = user.role === 'dokkaebi';
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [filterType, setFilterType] = useState<'all' | 'material' | 'assignment' | 'submission'>('all');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [topicId, setTopicId] = useState('');
  const [materialType, setMaterialType] = useState<'material' | 'assignment'>('material');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadMaterials = useCallback(async () => {
    try {
      const res = await apiFetch<{ materials: MaterialItem[] }>(`/api/channels/${channelId}/materials`);
      setMaterials(res.materials);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Materyaller alınamadı.', 'error');
    }
  }, [channelId, notify]);

  useEffect(() => {
    loadMaterials();
  }, [loadMaterials]);

  async function handleShare(e: React.FormEvent) {
    e.preventDefault();
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('description', description);
      if (topicId) fd.append('topic_id', topicId);
      fd.append('material_type', isTeacher ? materialType : 'submission');
      if (file) fd.append('file', file);

      await apiFetch(`/api/channels/${channelId}/materials`, {
        method: 'POST',
        body: fd,
      });

      setTitle('');
      setDescription('');
      setFile(null);
      notify(
        isTeacher ? 'Sınıf Paylaşımı Yayınlandı' : 'Çalışma Teslim Edildi',
        isTeacher ? 'Materyal kanal akışına eklendi.' : 'Dosyanız Akış Muhafızına iletildi.',
        'success'
      );
      loadMaterials();
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Paylaşım gönderilemedi.', 'error');
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(item: MaterialItem) {
    try {
      const base = getApiBaseUrl();
      const token = getToken();
      const res = await fetch(`${base}/api/channels/${channelId}/materials/${item.id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Dosya indirilemedi.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.file_name || 'materyal';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      notify('İndirme Hatası', err instanceof Error ? err.message : 'Dosya indirilemedi.', 'error');
    }
  }

  async function handleDelete(itemId: number) {
    try {
      await apiFetch(`/api/channels/${channelId}/materials/${itemId}`, { method: 'DELETE' });
      notify('Silindi', 'Paylaşım kanaldan kaldırıldı.', 'info');
      loadMaterials();
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Silinemedi.', 'error');
    }
  }

  const filtered = materials.filter((m) => (filterType === 'all' ? true : m.material_type === filterType));

  return (
    <div className="grid lg:grid-cols-3 gap-5 items-start">
      {/* Sol: Paylaşım Akışı (Classroom Akışı) */}
      <div className="lg:col-span-2 space-y-4">
        <div className="orv-window rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-sky-400" />
            <div>
              <div className="sys-header-bar">[ SINIF MATERYAL & DOSYA AKIŞI ]</div>
              <p className="text-[11px] text-slate-300">
                Ders notları, sunumlar, görevler ve öğrenci çalışma teslimleri (PDF, DOCX, PPTX, ZIP, PNG, TXT).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Materyal filtresi">
            {[
              { id: 'all', label: 'Tümü' },
              { id: 'material', label: 'Materyaller' },
              { id: 'assignment', label: 'Görevler' },
              { id: 'submission', label: 'Teslimler' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filterType === f.id}
                onClick={() => setFilterType(f.id as typeof filterType)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                  filterType === f.id
                    ? 'bg-sky-500/30 text-sky-100 border border-sky-400/50'
                    : 'bg-slate-900/80 text-slate-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="orv-window rounded-2xl p-8 text-center text-slate-400 text-sm">
            Bu filtrede henüz paylaşılmış bir materyal veya dosya bulunmuyor.
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((m) => (
              <div
                key={m.id}
                className={`rounded-2xl p-5 space-y-2.5 ${
                  m.material_type === 'assignment' ? 'orv-window-gold' : 'orv-window'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[10px]">
                      <span
                        className={`px-2 py-0.5 rounded font-bold uppercase ${
                          m.material_type === 'assignment'
                            ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                            : m.material_type === 'submission'
                            ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/40'
                            : 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                        }`}
                      >
                        {m.material_type === 'assignment'
                          ? 'Görev / Ödev'
                          : m.material_type === 'submission'
                          ? 'Öğrenci Teslimi'
                          : 'Ders Materyali'}
                      </span>
                      {m.topic_title && (
                        <span className="px-2 py-0.5 rounded bg-slate-900/90 text-slate-300 border border-slate-700">
                          {m.topic_title}
                        </span>
                      )}
                      <span className="text-slate-400">
                        {m.uploader_name} · {m.created_at.slice(0, 16)}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      {m.material_type === 'assignment' ? (
                        <ClipboardList className="w-4 h-4 text-amber-300 shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-sky-400 shrink-0" />
                      )}
                      {m.title}
                    </h3>
                  </div>

                  {(isTeacher || m.uploader_id === user.id) && (
                    <button
                      type="button"
                      onClick={() => handleDelete(m.id)}
                      className="p-1.5 rounded-lg bg-slate-900/80 hover:bg-rose-900/60 text-slate-400 hover:text-rose-200 cursor-pointer"
                      aria-label={`${m.title} paylaşımını sil`}
                      title="Sil"
                    >
                      <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {m.description && (
                  <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {m.description}
                  </p>
                )}

                {m.file_name && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => handleDownload(m)}
                      aria-label={`${m.file_name} dosyasını indir`}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-950/85 hover:bg-sky-950/80 border border-sky-400/40 text-xs text-sky-200 font-medium cursor-pointer"
                    >
                      <Download aria-hidden="true" className="w-3.5 h-3.5 text-sky-400" />
                      <span>{m.file_name}</span>
                      {m.file_size > 0 && (
                        <span className="text-[10px] text-slate-400">({formatSize(m.file_size)})</span>
                      )}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Sağ: Yeni Dosya / Materyal / Ödev Teslim Formu */}
      <div className="orv-window rounded-2xl p-5 space-y-3">
        <div className="sys-header-bar flex items-center gap-1.5">
          <Upload className="w-4 h-4 text-sky-400" />
          <span>{isTeacher ? '[ YENİ MATERYAL / GÖREV PAYLAŞ ]' : '[ ÖDEV / ÇALIŞMA DOSYASI TESLİM ET ]'}</span>
        </div>
        <p className="text-xs text-slate-300">
          {isTeacher
            ? 'Sınıf kanalına ders notu, slayt, PDF veya ödev duyurusu paylaşın.'
            : 'Hazırladığınız ödev veya proje dosyasını Akış Muhafızına (öğretmene) doğrudan teslim edin.'}
        </p>

        <form onSubmit={handleShare} className="space-y-3">
          {isTeacher && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMaterialType('material')}
                className={`py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                  materialType === 'material'
                    ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                Ders Materyali
              </button>
              <button
                type="button"
                onClick={() => setMaterialType('assignment')}
                className={`py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                  materialType === 'assignment'
                    ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                Görev / Ödev
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs text-sky-200 mb-1">Başlık</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isTeacher ? 'Örn. Hafta 4 Sunumu (PDF)' : 'Örn. Görev #1 — PRIMM Planım'}
              className="w-full bg-slate-950/90 border border-sky-500/35 rounded-xl px-3 py-2 text-xs text-white outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-sky-200 mb-1">İlgili Senaryo / Konu</label>
            <select
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              className="w-full bg-slate-950/90 border border-sky-500/35 rounded-xl px-3 py-2 text-xs text-white"
            >
              <option value="">Genel Kanal Paylaşımı</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-sky-200 mb-1">Açıklama / Duyuru</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="İçerik açıklaması veya teslim notunuz..."
              className="w-full bg-slate-950/90 border border-sky-500/35 rounded-xl px-3 py-2 text-xs text-white outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-sky-200 mb-1">Dosya Eki (Maks. 15 MB)</label>
            <label className="flex items-center justify-center gap-2 w-full py-3 px-3 rounded-xl border border-dashed border-sky-400/50 bg-slate-950/70 hover:bg-sky-950/40 text-xs text-sky-200 cursor-pointer">
              <Upload className="w-4 h-4 text-sky-400 shrink-0" />
              <span className="truncate">{file ? `${file.name} (${formatSize(file.size)})` : 'Dosya Seç (PDF, DOCX, ZIP, PNG...)'}</span>
              <input
                type="file"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          <button
            disabled={uploading}
            type="submit"
            className={`w-full py-2.5 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
              isTeacher && materialType === 'assignment' ? 'orv-btn-gold' : 'orv-btn-primary'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>{uploading ? 'Yükleniyor...' : isTeacher ? 'Kanala Yayınla' : 'Çalışmayı Teslim Et'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
