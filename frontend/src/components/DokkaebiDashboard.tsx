import { useState, useEffect, useCallback } from 'react';
import {
  BookOpen,
  Sparkles,
  CheckCircle2,
  XCircle,
  Edit3,
  BarChart3,
  Plus,
  Upload,
  FileText,
  AlertTriangle,
  Copy,
  Layers,
  FolderOpen,
  Star,
  Download,
  KeyRound,
  Trash2,
} from 'lucide-react';
import { apiFetch, getApiBaseUrl, getToken } from '../api';
import type {
  AnswerFormat,
  Channel,
  QuestionItem,
  QuestionSubmissionItem,
  SourceItem,
  SponsorEventItem,
  Topic,
  User,
} from '../types';
import { ClassroomMaterials } from './ClassroomMaterials';
import { WebGamesHub } from './WebGamesHub';

interface Props {
  user: User;
  notify: (title: string, message: string, variant?: 'info' | 'success' | 'gold' | 'error') => void;
}

interface ReportData {
  summary: {
    student_count: number;
    question_counts: { approved: number; draft: number; rejected: number };
    struggling_outcome_count: number;
  };
  outcome_stats: Array<{
    outcome_id: number;
    code: string;
    description: string;
    topic_title: string;
    total_attempts: number;
    correct_attempts: number;
    wrong_attempts: number;
    active_students: number;
    accuracy: number | null;
    is_struggling: boolean;
  }>;
  student_reports: Array<{
    id: number;
    username: string;
    display_name: string;
    level: number;
    xp: number;
    coins: number;
    total_attempts: number;
    accuracy: number | null;
    mastered_outcomes: number;
    total_outcomes: number;
    struggling_outcomes: Array<{ code: string; topic_title: string; accuracy: number }>;
  }>;
}

export function DokkaebiDashboard({ user, notify }: Props) {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<number | null>(null);
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [sources, setSources] = useState<SourceItem[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [submissions, setSubmissions] = useState<QuestionSubmissionItem[]>([]);
  const [sponsorEvents, setSponsorEvents] = useState<SponsorEventItem[]>([]);
  const [customConstellations, setCustomConstellations] = useState<
    Array<{
      id: number;
      code: string;
      name: string;
      modifier: string;
      grade: string;
      domain: string;
      description: string;
      corpus_text: string;
      seal_name: string;
      seal_effect_type: string;
      seal_effect_value: number;
      seal_description: string;
      mission_title: string;
      mission_template: string;
      target_count: number;
      ai_generated: number;
    }>
  >([]);
  const [report, setReport] = useState<ReportData | null>(null);
  const [tab, setTab] = useState<'review' | 'ai' | 'materials' | 'sponsor' | 'scope' | 'report'>('review');

  // Manuel Soru / Belge İstenen Soru Formu
  const [showManualForm, setShowManualForm] = useState(false);
  const [mTopicId, setMTopicId] = useState<number>(0);
  const [mOutcomeId, setMOutcomeId] = useState<number>(0);
  const [mFormat, setMFormat] = useState<AnswerFormat>('file_upload');
  const [mText, setMText] = useState('');
  const [mOptions, setMOptions] = useState(['', '', '', '']);
  const [mCorrectIdx, setMCorrectIdx] = useState(0);
  const [mExpected, setMExpected] = useState('');
  const [mKeywords, setMKeywords] = useState('');
  const [mExplanation, setMExplanation] = useState('');
  const [mHint, setMHint] = useState('');

  // Sponsor / Etkinlik YZ & Manuel Formu
  const [spAiPrompt, setSpAiPrompt] = useState('');
  const [spAiLoading, setSpAiLoading] = useState(false);
  const [spTitle, setSpTitle] = useState('');
  const [spDesc, setSpDesc] = useState('');
  const [spTopicId, setSpTopicId] = useState('');
  const [spMinAttempts, setSpMinAttempts] = useState(0);

  // Takımyıldızı YZ & Manuel Formu
  const [coAiPrompt, setCoAiPrompt] = useState('');
  const [coAiLoading, setCoAiLoading] = useState(false);
  const [coName, setCoName] = useState('');
  const [coModifier, setCoModifier] = useState('');
  const [coGrade, setCoGrade] = useState<'Tarihi' | 'Anlatı' | 'Efsanevi'>('Anlatı');
  const [coDomain, setCoDomain] = useState('');
  const [coDesc, setCoDesc] = useState('');
  const [coKeywords, setCoKeywords] = useState('');
  const [coSealName, setCoSealName] = useState('');
  const [coSealType, setCoSealType] = useState<'coin_boost' | 'xp_boost' | 'hint_discount' | 'retry_shield' | 'team_boost'>('xp_boost');
  const [coSealValue, setCoSealValue] = useState(0.2);
  const [coSealDesc, setCoSealDesc] = useState('');
  const [coMissionTitle, setCoMissionTitle] = useState('Özel Sponsor Ek Görevi');
  const [coMissionTemplate, setCoMissionTemplate] = useState('Kanaldaki 2 onaylı soruyu doğru yanıtla.');
  const [coTargetCount, setCoTargetCount] = useState(2);
  const [coWasAi, setCoWasAi] = useState(false);

  // Create Channel
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelDesc, setNewChannelDesc] = useState('');

  // Create Topic / Outcome / Source
  const [topicTitle, setTopicTitle] = useState('');
  const [topicDesc, setTopicDesc] = useState('');
  const [outcomeTopicId, setOutcomeTopicId] = useState<number>(0);
  const [outcomeCode, setOutcomeCode] = useState('');
  const [outcomeDesc, setOutcomeDesc] = useState('');

  const [sourceTitle, setSourceTitle] = useState('');
  const [sourceTopicId, setSourceTopicId] = useState<string>('');
  const [sourceContent, setSourceContent] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);

  // AI Generation
  const [aiTopicId, setAiTopicId] = useState<number>(0);
  const [aiOutcomeId, setAiOutcomeId] = useState<number>(0);
  const [aiSourceId, setAiSourceId] = useState<string>('');
  const [aiCount, setAiCount] = useState<number>(3);
  const [aiFormat, setAiFormat] = useState<'mixed' | 'mcq' | 'true_false' | 'fill_blank' | 'open_ended'>('mixed');
  const [aiType, setAiType] = useState<'mixed' | 'definition' | 'classification' | 'scenario'>('mixed');
  const [aiDifficulty, setAiDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [generating, setGenerating] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  // YZ API Ayarları (Öğretmen Panelinden Güvenli Giriş)
  const [showAiConfig, setShowAiConfig] = useState(false);
  const [aiProvider, setAiProvider] = useState<'gemini' | 'openai' | 'demo'>('gemini');
  const [aiActiveMode, setAiActiveMode] = useState('local-demo');
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [geminiKeyMasked, setGeminiKeyMasked] = useState('');
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-flash');
  const [openaiKeyInput, setOpenaiKeyInput] = useState('');
  const [openaiKeyMasked, setOpenaiKeyMasked] = useState('');
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState('https://api.openai.com/v1');
  const [openaiModel, setOpenaiModel] = useState('gpt-4o-mini');
  const [savingAiConfig, setSavingAiConfig] = useState(false);

  // Review Queue & Editing
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'approved' | 'rejected'>('draft');
  const [editingQ, setEditingQ] = useState<QuestionItem | null>(null);

  const loadChannels = useCallback(async () => {
    try {
      const res = await apiFetch<{ channels: Channel[] }>('/api/channels');
      setChannels(res.channels);
      if (res.channels.length > 0 && !selectedChannelId) {
        setSelectedChannelId(res.channels[0].id);
      }
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Kanallar yüklenemedi.', 'error');
    }
  }, [notify, selectedChannelId]);

  const loadChannelData = useCallback(async (cid: number) => {
    try {
      const [detail, srcRes, qRes, repRes, spRes, subRes, custCoRes] = await Promise.all([
        apiFetch<{ channel: Channel; topics: Topic[] }>(`/api/channels/${cid}`),
        apiFetch<{ sources: SourceItem[] }>(`/api/dokkaebi/channels/${cid}/sources`),
        apiFetch<{ questions: QuestionItem[] }>(`/api/dokkaebi/channels/${cid}/questions`),
        apiFetch<ReportData>(`/api/dokkaebi/channels/${cid}/report`),
        apiFetch<{ events: SponsorEventItem[] }>(`/api/dokkaebi/channels/${cid}/sponsor-events`),
        apiFetch<{ submissions: QuestionSubmissionItem[] }>(`/api/dokkaebi/channels/${cid}/submissions`),
        apiFetch<{ constellations: typeof customConstellations }>(`/api/dokkaebi/channels/${cid}/constellations`),
      ]);
      setActiveChannel(detail.channel);
      setTopics(detail.topics);
      setSources(srcRes.sources);
      setQuestions(qRes.questions);
      setReport(repRes);
      setSponsorEvents(spRes.events);
      setSubmissions(subRes.submissions);
      setCustomConstellations(custCoRes.constellations);

      if (detail.topics.length > 0) {
        setOutcomeTopicId((prev) => prev || detail.topics[0].id);
        setMTopicId((prev) => prev || detail.topics[0].id);
        if (detail.topics[0].outcomes.length > 0) {
          setMOutcomeId((prev) => prev || detail.topics[0].outcomes[0].id);
        }
        setAiTopicId((prev) => {
          const exists = detail.topics.some((t) => t.id === prev);
          return exists ? prev : detail.topics[0].id;
        });
      }
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Kanal verileri alınamadı.', 'error');
    }
  }, [notify]);

  const loadAiSettings = useCallback(async () => {
    try {
      const s = await apiFetch<{
        ai_provider: 'gemini' | 'openai' | 'demo';
        active_mode: string;
        gemini_key_masked: string;
        gemini_model: string;
        openai_key_masked: string;
        openai_base_url: string;
        openai_model: string;
      }>('/api/dokkaebi/ai-settings');
      setAiProvider(s.ai_provider);
      setAiActiveMode(s.active_mode);
      setGeminiKeyMasked(s.gemini_key_masked);
      setGeminiModel(s.gemini_model);
      setOpenaiKeyMasked(s.openai_key_masked);
      setOpenaiBaseUrl(s.openai_base_url);
      setOpenaiModel(s.openai_model);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    loadChannels();
    loadAiSettings();
  }, [loadChannels, loadAiSettings]);

  useEffect(() => {
    if (selectedChannelId) {
      loadChannelData(selectedChannelId);
    }
  }, [selectedChannelId, loadChannelData]);

  useEffect(() => {
    const t = topics.find((x) => x.id === aiTopicId);
    if (t && t.outcomes.length > 0) {
      if (!t.outcomes.some((o) => o.id === aiOutcomeId)) {
        setAiOutcomeId(t.outcomes[0].id);
      }
    } else {
      setAiOutcomeId(0);
    }
  }, [aiTopicId, topics, aiOutcomeId]);

  async function handleCreateManualQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedChannelId || !mTopicId || !mOutcomeId) return;
    try {
      const options =
        mFormat === 'mcq'
          ? mOptions
          : mFormat === 'true_false'
          ? ['Doğru', 'Yanlış']
          : [];
      const acceptedKeywords = mKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);

      await apiFetch(`/api/dokkaebi/channels/${selectedChannelId}/questions`, {
        method: 'POST',
        body: JSON.stringify({
          topic_id: mTopicId,
          outcome_id: mOutcomeId,
          question_text: mText,
          answer_format: mFormat,
          options,
          correct_index: mFormat === 'mcq' || mFormat === 'true_false' ? mCorrectIdx : -1,
          expected_answer: mExpected,
          accepted_keywords: acceptedKeywords,
          explanation: mExplanation,
          hint: mHint,
          question_type: 'scenario',
          difficulty: 'medium',
          status: 'approved',
        }),
      });
      setMText('');
      setMExplanation('');
      setMHint('');
      setMExpected('');
      setMKeywords('');
      setShowManualForm(false);
      notify('Manuel Soru Eklendi', 'Sorunuz onaylı havuza eklendi ve öğrencilere açıldı.', 'success');
      loadChannelData(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Soru eklenemedi.', 'error');
    }
  }

  async function handleDownloadSubmission(sub: QuestionSubmissionItem) {
    try {
      const base = getApiBaseUrl();
      const token = getToken();
      const res = await fetch(`${base}/api/dokkaebi/submissions/${sub.id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Belge indirilemedi.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = sub.file_name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'İndirilemedi.', 'error');
    }
  }

  async function handleReviewSubmission(subId: number, status: 'approved' | 'needs_revision') {
    if (!selectedChannelId) return;
    const feedback = window.prompt(
      status === 'approved' ? 'Öğrenciye tebrik/geri bildirim notunuz:' : 'Öğrenciye geliştirme geri bildiriminiz:',
      status === 'approved' ? 'Harika çalışma, kazanımı eksiksiz karşılıyor!' : 'Lütfen ilgili kavramları ekleyerek tekrar yükleyin.'
    );
    if (!feedback) return;
    try {
      const res = await apiFetch<{ message: string }>(`/api/dokkaebi/submissions/${subId}/review`, {
        method: 'POST',
        body: JSON.stringify({ review_status: status, teacher_feedback: feedback }),
      });
      notify('Belge İncelendi', res.message, status === 'approved' ? 'success' : 'info');
      loadChannelData(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'İnceleme kaydedilemedi.', 'error');
    }
  }

  async function handleAiGenerateEvent() {
    if (!selectedChannelId || spAiPrompt.trim().length < 3) {
      notify('Eksik Bilgi', 'Etkinlik için kısa bir tema/amaç yazın.', 'error');
      return;
    }
    setSpAiLoading(true);
    try {
      const res = await apiFetch<{
        provider: string;
        event: { title: string; description: string; min_attempts_required: number };
      }>(`/api/dokkaebi/channels/${selectedChannelId}/generate-event`, {
        method: 'POST',
        body: JSON.stringify({
          prompt: spAiPrompt,
          topic_id: spTopicId ? Number(spTopicId) : null,
        }),
      });
      setSpTitle(res.event.title);
      setSpDesc(res.event.description);
      setSpMinAttempts(res.event.min_attempts_required);
      notify('YZ Etkinlik Taslağı Hazır', `[${res.provider}] alanları doldurdu; inceleyip yayınlayabilirsiniz.`, 'gold');
    } catch (err) {
      notify('YZ Hatası', err instanceof Error ? err.message : 'Etkinlik üretilemedi.', 'error');
    } finally {
      setSpAiLoading(false);
    }
  }

  async function handlePublishAsClassActivity() {
    if (!selectedChannelId || spTitle.trim().length < 2) {
      notify('Eksik Bilgi', 'Önce etkinlik başlığı ve açıklaması girin.', 'error');
      return;
    }
    try {
      const fd = new FormData();
      fd.append('title', spTitle);
      fd.append('description', spDesc);
      if (spTopicId) fd.append('topic_id', spTopicId);
      fd.append('material_type', 'assignment');
      await apiFetch(`/api/channels/${selectedChannelId}/materials`, { method: 'POST', body: fd });
      setSpTitle('');
      setSpDesc('');
      notify('Sınıf Etkinliği Yayınlandı', 'Etkinlik, Sınıf Dosyaları (Classroom) akışına görev olarak eklendi.', 'success');
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Yayınlanamadı.', 'error');
    }
  }

  async function handleAiGenerateConstellation() {
    if (!selectedChannelId || coAiPrompt.trim().length < 3) {
      notify('Eksik Bilgi', 'Takımyıldızı için kısa bir tema/ders alanı yazın.', 'error');
      return;
    }
    setCoAiLoading(true);
    try {
      const res = await apiFetch<{
        provider: string;
        constellation: {
          name: string;
          modifier: string;
          grade: 'Tarihi' | 'Anlatı' | 'Efsanevi';
          domain: string;
          description: string;
          corpus_text: string;
          seal_name: string;
          seal_effect_type: 'coin_boost' | 'xp_boost' | 'hint_discount' | 'retry_shield' | 'team_boost';
          seal_effect_value: number;
          seal_description: string;
          mission_title: string;
          mission_template: string;
          target_count: number;
        };
      }>(`/api/dokkaebi/channels/${selectedChannelId}/generate-constellation`, {
        method: 'POST',
        body: JSON.stringify({
          prompt: coAiPrompt,
          topic_id: spTopicId ? Number(spTopicId) : null,
        }),
      });
      const c = res.constellation;
      setCoName(c.name);
      setCoModifier(c.modifier);
      setCoGrade(c.grade);
      setCoDomain(c.domain);
      setCoDesc(c.description);
      setCoKeywords(c.corpus_text);
      setCoSealName(c.seal_name);
      setCoSealType(c.seal_effect_type);
      setCoSealValue(c.seal_effect_value);
      setCoSealDesc(c.seal_description);
      setCoMissionTitle(c.mission_title);
      setCoMissionTemplate(c.mission_template);
      setCoTargetCount(c.target_count);
      setCoWasAi(true);
      notify('YZ Takımyıldızı Tasarladı', `[${res.provider}] tüm alanları doldurdu; dilerseniz düzenleyip kaydedin.`, 'gold');
    } catch (err) {
      notify('YZ Hatası', err instanceof Error ? err.message : 'Takımyıldızı üretilemedi.', 'error');
    } finally {
      setCoAiLoading(false);
    }
  }

  async function handleSaveConstellation(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedChannelId) return;
    try {
      await apiFetch(`/api/dokkaebi/channels/${selectedChannelId}/constellations`, {
        method: 'POST',
        body: JSON.stringify({
          name: coName,
          modifier: coModifier || 'Özel Kanal Takımyıldızı',
          grade: coGrade,
          domain: coDomain || 'Genel',
          description: coDesc,
          corpus_text: coKeywords,
          seal_name: coSealName,
          seal_effect_type: coSealType,
          seal_effect_value: coSealValue,
          seal_description: coSealDesc,
          mission_title: coMissionTitle,
          mission_template: coMissionTemplate,
          target_count: coTargetCount,
          ai_generated: coWasAi,
        }),
      });
      setCoName('');
      setCoModifier('');
      setCoDomain('');
      setCoDesc('');
      setCoKeywords('');
      setCoSealName('');
      setCoSealDesc('');
      setCoAiPrompt('');
      setCoWasAi(false);
      notify('Takımyıldızı Eklendi!', 'Yeni Takımyıldızı NLP motorunda ve Sponsor Töreninde hemen aktif oldu.', 'success');
      loadChannelData(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Takımyıldızı kaydedilemedi.', 'error');
    }
  }

  async function handleDeleteConstellation(id: number) {
    if (!selectedChannelId) return;
    try {
      await apiFetch(`/api/dokkaebi/constellations/${id}`, { method: 'DELETE' });
      notify('Silindi', 'Özel Takımyıldızı kanaldan kaldırıldı.', 'info');
      loadChannelData(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Silinemedi.', 'error');
    }
  }

  async function handleCreateSponsorEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedChannelId) return;
    try {
      await apiFetch(`/api/dokkaebi/channels/${selectedChannelId}/sponsor-events`, {
        method: 'POST',
        body: JSON.stringify({
          title: spTitle,
          description: spDesc,
          after_topic_id: spTopicId ? Number(spTopicId) : null,
          min_attempts_required: spMinAttempts,
        }),
      });
      setSpTitle('');
      setSpDesc('');
      notify('Sponsor Seçimi Başlatıldı!', 'Yıldız Yolcuları artık sözleşme imzalayıp Yıldız Mührü için Ek Görev alabilir.', 'gold');
      loadChannelData(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Etkinlik oluşturulamadı.', 'error');
    }
  }

  async function handleToggleSponsorEvent(eventId: number) {
    if (!selectedChannelId) return;
    try {
      const res = await apiFetch<{ message: string }>(`/api/dokkaebi/sponsor-events/${eventId}/toggle`, {
        method: 'POST',
      });
      notify('Sponsor Seçimi Güncellendi', res.message, 'info');
      loadChannelData(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Güncellenemedi.', 'error');
    }
  }

  async function handleCreateChannel(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ channel: Channel }>('/api/channels', {
        method: 'POST',
        body: JSON.stringify({ name: newChannelName, description: newChannelDesc }),
      });
      setNewChannelName('');
      setNewChannelDesc('');
      notify('Kanal Açıldı', `"${res.channel.name}" kanalı oluşturuldu. Kod: ${res.channel.join_code}`, 'gold');
      await loadChannels();
      setSelectedChannelId(res.channel.id);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Kanal oluşturulamadı.', 'error');
    }
  }

  async function handleAddTopic(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedChannelId) return;
    try {
      await apiFetch(`/api/dokkaebi/channels/${selectedChannelId}/topics`, {
        method: 'POST',
        body: JSON.stringify({ title: topicTitle, description: topicDesc, scenario_type: 'main' }),
      });
      setTopicTitle('');
      setTopicDesc('');
      notify('Senaryo Eklendi', 'Yeni konu başarıyla kanala eklendi.', 'success');
      loadChannelData(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Konu eklenemedi.', 'error');
    }
  }

  async function handleAddOutcome(e: React.FormEvent) {
    e.preventDefault();
    if (!outcomeTopicId || !selectedChannelId) return;
    try {
      await apiFetch(`/api/dokkaebi/topics/${outcomeTopicId}/outcomes`, {
        method: 'POST',
        body: JSON.stringify({ code: outcomeCode, description: outcomeDesc }),
      });
      setOutcomeCode('');
      setOutcomeDesc('');
      notify('Kazanım Eklendi', 'Yeni öğrenme kazanımı tanımlandı.', 'success');
      loadChannelData(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Kazanım eklenemedi.', 'error');
    }
  }

  async function handleAddSourceText(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedChannelId) return;
    try {
      await apiFetch(`/api/dokkaebi/channels/${selectedChannelId}/sources`, {
        method: 'POST',
        body: JSON.stringify({
          title: sourceTitle,
          topic_id: sourceTopicId ? Number(sourceTopicId) : null,
          content: sourceContent,
        }),
      });
      setSourceTitle('');
      setSourceContent('');
      notify('Kaynak Kaydedildi', 'Kaynak metin YZ soru üretimi için hazır.', 'success');
      loadChannelData(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Kaynak eklenemedi.', 'error');
    }
  }

  async function handleUploadSourceFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !selectedChannelId) return;
    setUploadingFile(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('title', file.name);
      if (sourceTopicId) fd.append('topic_id', sourceTopicId);
      await apiFetch(`/api/dokkaebi/channels/${selectedChannelId}/sources/upload`, {
        method: 'POST',
        body: fd,
      });
      notify('Dosya Yüklendi', `${file.name} kaynak olarak eklendi.`, 'success');
      loadChannelData(selectedChannelId);
    } catch (err) {
      notify('Yükleme Hatası', err instanceof Error ? err.message : 'Dosya yüklenemedi.', 'error');
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  }

  async function handleSaveAiSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingAiConfig(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/dokkaebi/ai-settings', {
        method: 'POST',
        body: JSON.stringify({
          ai_provider: aiProvider,
          gemini_api_key: geminiKeyInput || undefined,
          gemini_model: geminiModel,
          openai_api_key: openaiKeyInput || undefined,
          openai_base_url: openaiBaseUrl,
          openai_model: openaiModel,
        }),
      });
      setGeminiKeyInput('');
      setOpenaiKeyInput('');
      await loadAiSettings();
      notify('YZ API Güncellendi', res.message, 'gold');
      setShowAiConfig(false);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'YZ ayarları kaydedilemedi.', 'error');
    } finally {
      setSavingAiConfig(false);
    }
  }

  async function handleGenerateAi(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedChannelId || !aiTopicId || !aiOutcomeId) {
      notify('Eksik Seçim', 'Lütfen bir konu ve kazanım seçin.', 'error');
      return;
    }
    setGenerating(true);
    setAiNotice(null);
    try {
      const res = await apiFetch<{
        provider: string;
        mode: string;
        notice: string;
        questions: QuestionItem[];
      }>(`/api/dokkaebi/channels/${selectedChannelId}/generate-questions`, {
        method: 'POST',
        body: JSON.stringify({
          topic_id: aiTopicId,
          outcome_id: aiOutcomeId,
          source_id: aiSourceId ? Number(aiSourceId) : undefined,
          count: aiCount,
          answer_format: aiFormat,
          question_type: aiType,
          difficulty: aiDifficulty,
        }),
      });
      setAiNotice(`[${res.provider}] ${res.notice}`);
      notify(
        'YZ Taslak Sorular Üretildi',
        `${res.questions.length} adet taslak soru Onay Kuyruğuna eklendi. Onaylamadan öğrencilere açılmaz.`,
        'gold'
      );
      await loadChannelData(selectedChannelId);
      setStatusFilter('draft');
      setTab('review');
    } catch (err) {
      notify('YZ Hatası', err instanceof Error ? err.message : 'Soru üretilemedi.', 'error');
    } finally {
      setGenerating(false);
    }
  }

  async function handleApprove(qId: number) {
    if (!selectedChannelId) return;
    try {
      await apiFetch(`/api/dokkaebi/questions/${qId}/approve`, { method: 'POST' });
      notify('Soru Onaylandı', 'Soru artık Cisimleşenlerin alıştırma havuzunda aktif.', 'success');
      loadChannelData(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Onaylanamadı.', 'error');
    }
  }

  async function handleReject(qId: number) {
    if (!selectedChannelId) return;
    const reason = window.prompt('Reddetme gerekçesi (ör. kapsam dışı / kavramsal hata):', 'Kapsam dışı veya belirsiz ifade');
    if (reason === null) return;
    try {
      await apiFetch(`/api/dokkaebi/questions/${qId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      notify('Soru Reddedildi', 'Soru engellendi; öğrencilerin karşısına çıkmayacak.', 'info');
      loadChannelData(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Reddedilemedi.', 'error');
    }
  }

  async function handleSaveEditedQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!editingQ || !selectedChannelId) return;
    try {
      await apiFetch(`/api/dokkaebi/questions/${editingQ.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          question_text: editingQ.question_text,
          options: editingQ.options,
          correct_index: editingQ.correct_index,
          explanation: editingQ.explanation,
          hint: editingQ.hint,
          question_type: editingQ.question_type,
          difficulty: editingQ.difficulty,
          status: 'approved',
        }),
      });
      setEditingQ(null);
      notify('Düzenlendi ve Onaylandı', 'Soru güncellenerek onaylı havuza alındı.', 'success');
      loadChannelData(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Soru güncellenemedi.', 'error');
    }
  }

  const filteredQuestions = questions.filter((q) =>
    statusFilter === 'all' ? true : q.status === statusFilter
  );
  const draftCount = questions.filter((q) => q.status === 'draft').length;
  const approvedCount = questions.filter((q) => q.status === 'approved').length;

  return (
    <div className="space-y-5">
      {/* Kanal Seçici & Yeni Kanal */}
      <div className="orv-window-gold rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="orv-badge px-2.5 py-1 rounded-md bg-amber-500/20 text-amber-300 border border-amber-400/40">
            [ MUHAFIZ KANALI ]
          </span>
          <select
            value={selectedChannelId ?? ''}
            onChange={(e) => setSelectedChannelId(Number(e.target.value))}
            className="bg-slate-950/80 border border-amber-400/35 rounded-xl px-3 py-2 text-sm text-amber-100 outline-none"
          >
            {channels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.join_code})
              </option>
            ))}
          </select>
          {activeChannel && (
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(activeChannel.join_code);
                notify('Kod Kopyalandı', `Kanal davet kodu: ${activeChannel.join_code}`, 'gold');
              }}
              className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-slate-900/90 border border-amber-400/30 text-amber-200 hover:bg-amber-500/20 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Davet Kodu: {activeChannel.join_code}</span>
            </button>
          )}
        </div>

        <form onSubmit={handleCreateChannel} className="flex flex-wrap items-center gap-2">
          <input
            required
            value={newChannelName}
            onChange={(e) => setNewChannelName(e.target.value)}
            placeholder="Yeni Kanal (Sınıf) Adı..."
            className="bg-slate-950/80 border border-amber-400/30 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl orv-btn-gold text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Kanal Aç
          </button>
        </form>
      </div>

      {/* Sekme Çubuğu */}
      <div
        role="tablist"
        aria-label="Akış Muhafızı Paneli Sekmeleri"
        className="grid grid-cols-2 sm:grid-cols-6 gap-2"
      >
        {[
          { id: 'review', label: `Soru Onayı (${draftCount})`, icon: CheckCircle2 },
          { id: 'ai', label: 'YZ Soru Üretici', icon: Sparkles },
          { id: 'materials', label: 'Sınıf Dosyaları', icon: FolderOpen },
          { id: 'sponsor', label: 'Etkinlik & Yıldız', icon: Star },
          { id: 'scope', label: 'Kapsam & Kaynak', icon: Layers },
          { id: 'report', label: 'Muhafız Raporu', icon: BarChart3 },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id as typeof tab)}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-medium transition cursor-pointer ${
                active
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-100 shadow-lg'
                  : 'orv-window text-slate-300 hover:text-white'
              }`}
            >
              <Icon aria-hidden="true" className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* SEKME 1: SORU ONAY KUYRUĞU, MANUEL SORU VE BELGE İNCELEME */}
      {tab === 'review' && (
        <div className="space-y-4">
          <div className="orv-window rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-sky-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong>Zorunlu Pedagojik Kural:</strong> Onaysız hiçbir soru öğrencilere çıkmaz.
                Aktif onaylı havuz: <strong>{approvedCount}</strong> soru.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowManualForm((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg orv-btn-gold text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Manuel / Belge İstenen Soru Ekle
              </button>
              <div className="flex gap-1.5">
                {(['draft', 'approved', 'rejected', 'all'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                      statusFilter === st
                        ? 'bg-sky-500/30 text-sky-100 border border-sky-400/50'
                        : 'bg-slate-900/70 text-slate-400 hover:text-white'
                    }`}
                  >
                    {st === 'draft'
                      ? 'Taslaklar'
                      : st === 'approved'
                      ? 'Onaylılar'
                      : st === 'rejected'
                      ? 'Reddedilenler'
                      : 'Tümü'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {showManualForm && (
            <form onSubmit={handleCreateManualQuestion} className="orv-window-gold rounded-2xl p-5 space-y-3">
              <div className="sys-header-bar text-amber-300">[ MANUEL SORU / BELGE TESLİMLİ SORU OLUŞTUR ]</div>
              <div className="grid sm:grid-cols-3 gap-3">
                <select
                  value={mTopicId}
                  onChange={(e) => {
                    const tid = Number(e.target.value);
                    setMTopicId(tid);
                    const t = topics.find((x) => x.id === tid);
                    if (t && t.outcomes[0]) setMOutcomeId(t.outcomes[0].id);
                  }}
                  className="bg-slate-950 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                >
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>{t.title}</option>
                  ))}
                </select>
                <select
                  value={mOutcomeId}
                  onChange={(e) => setMOutcomeId(Number(e.target.value))}
                  className="bg-slate-950 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                >
                  {(topics.find((t) => t.id === mTopicId)?.outcomes || []).map((o) => (
                    <option key={o.id} value={o.id}>{o.code} — {o.description.slice(0, 40)}...</option>
                  ))}
                </select>
                <select
                  value={mFormat}
                  onChange={(e) => setMFormat(e.target.value as AnswerFormat)}
                  className="bg-slate-950 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="file_upload">Belge / Dosya Teslimli Soru</option>
                  <option value="open_ended">Açık Uçlu (NLP Değerlendirme)</option>
                  <option value="fill_blank">Boşluk Doldurma</option>
                  <option value="true_false">Doğru / Yanlış</option>
                  <option value="mcq">Çoktan Seçmeli (4 Şık)</option>
                </select>
              </div>
              <textarea
                required
                rows={2}
                value={mText}
                onChange={(e) => setMText(e.target.value)}
                placeholder="Soru metni (ör. PRIMM ders planınızı PDF/DOCX belgesi olarak yükleyiniz)..."
                className="w-full bg-slate-950 border border-amber-400/35 rounded-xl p-2.5 text-xs text-white"
              />
              {mFormat === 'mcq' && (
                <div className="grid sm:grid-cols-2 gap-2">
                  {mOptions.map((opt, idx) => (
                    <input
                      key={idx}
                      required
                      value={opt}
                      onChange={(e) => {
                        const next = [...mOptions];
                        next[idx] = e.target.value;
                        setMOptions(next);
                      }}
                      placeholder={`Şık ${String.fromCharCode(65 + idx)}`}
                      className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  ))}
                  <select
                    value={mCorrectIdx}
                    onChange={(e) => setMCorrectIdx(Number(e.target.value))}
                    className="bg-slate-950 border border-emerald-400/40 rounded-xl px-3 py-2 text-xs text-emerald-200"
                  >
                    {[0, 1, 2, 3].map((i) => (
                      <option key={i} value={i}>Doğru Şık: {String.fromCharCode(65 + i)}</option>
                    ))}
                  </select>
                </div>
              )}
              {mFormat === 'true_false' && (
                <select
                  value={mCorrectIdx}
                  onChange={(e) => setMCorrectIdx(Number(e.target.value))}
                  className="bg-slate-950 border border-emerald-400/40 rounded-xl px-3 py-2 text-xs text-emerald-200"
                >
                  <option value={0}>Doğru Yanıt: Doğru</option>
                  <option value={1}>Doğru Yanıt: Yanlış</option>
                </select>
              )}
              {(mFormat === 'fill_blank' || mFormat === 'open_ended') && (
                <div className="grid sm:grid-cols-2 gap-2">
                  <input
                    required
                    value={mExpected}
                    onChange={(e) => setMExpected(e.target.value)}
                    placeholder="Beklenen örnek yanıt..."
                    className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={mKeywords}
                    onChange={(e) => setMKeywords(e.target.value)}
                    placeholder="Anahtar kelimeler (virgülle ayırın: primm, tahmin, kod)"
                    className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              )}
              <textarea
                required
                rows={2}
                value={mExplanation}
                onChange={(e) => setMExplanation(e.target.value)}
                placeholder="Açıklayıcı geri bildirim / değerlendirme ölçütü..."
                className="w-full bg-slate-950 border border-amber-400/35 rounded-xl p-2.5 text-xs text-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowManualForm(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg orv-btn-gold text-xs font-semibold text-white cursor-pointer"
                >
                  Soruyu Onaylı Olarak Ekle
                </button>
              </div>
            </form>
          )}

          {/* Belge Teslimli Soru İnceleme Kuyruğu */}
          {submissions.length > 0 && (
            <div className="orv-window rounded-2xl p-5 space-y-3">
              <div className="sys-header-bar text-amber-300">
                [ ÖĞRENCİ BELGE TESLİMLERİ İNCELEME KUYRUĞU ({submissions.filter((s) => s.review_status === 'pending').length} BEKLİYOR) ]
              </div>
              <div className="space-y-2.5">
                {submissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="p-4 rounded-xl bg-slate-950/75 border border-sky-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-white">{sub.student_name}</span>
                        <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-200">{sub.outcome_code}</span>
                        <span
                          className={`px-2 py-0.5 rounded font-semibold ${
                            sub.review_status === 'approved'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : sub.review_status === 'needs_revision'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {sub.review_status === 'approved'
                            ? 'Onaylandı'
                            : sub.review_status === 'needs_revision'
                            ? 'Geliştirme Gerekli'
                            : 'İnceleme Bekliyor'}
                        </span>
                      </div>
                      <p className="text-slate-300 line-clamp-2">{sub.question_text}</p>
                      {sub.note && <p className="text-sky-200/80 italic">Öğrenci Notu: &quot;{sub.note}&quot;</p>}
                      {sub.teacher_feedback && (
                        <p className="text-emerald-200/90">Geri Bildiriminiz: {sub.teacher_feedback}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDownloadSubmission(sub)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-sky-900/70 border border-sky-400/35 text-xs text-sky-200 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> {sub.file_name}
                      </button>
                      {sub.review_status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleReviewSubmission(sub.id, 'approved')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600/80 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                          >
                            Onayla (+Ödül)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewSubmission(sub.id, 'needs_revision')}
                            className="px-3 py-1.5 rounded-lg bg-rose-600/75 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
                          >
                            Geliştirme İste
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {filteredQuestions.length === 0 ? (
            <div className="orv-window rounded-2xl p-8 text-center text-slate-400 text-sm">
              Bu filtrede soru bulunmuyor. &quot;YZ Soru Üretici&quot; sekmesinden yeni taslak sorular üretebilirsiniz.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredQuestions.map((q) => (
                <div key={q.id} className="orv-window rounded-2xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span
                        className={`px-2 py-0.5 rounded-md font-semibold uppercase ${
                          q.status === 'approved'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                            : q.status === 'draft'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-400/30'
                        }`}
                      >
                        {q.status === 'approved' ? 'Onaylı' : q.status === 'draft' ? 'Onay Bekliyor' : 'Reddedildi'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-300 border border-sky-400/25">
                        {q.outcome_code} — {q.topic_title}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300">
                        {q.question_type === 'scenario'
                          ? 'Senaryo Yorumlama'
                          : q.question_type === 'classification'
                          ? 'Örnek Sınıflandırma'
                          : 'Kavramsal Tanım'}
                      </span>
                      {q.ai_generated === 1 && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                          YZ Üretimi
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {q.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => handleApprove(q.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600/80 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Onayla
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingQ({ ...q, options: [...q.options] })}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600/70 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Düzenle
                      </button>
                      {q.status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => handleReject(q.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600/75 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reddet
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-sm font-medium text-white leading-relaxed">{q.question_text}</p>

                  <div className="grid sm:grid-cols-2 gap-2 text-xs">
                    {q.options.map((opt, idx) => (
                      <div
                        key={idx}
                        className={`p-2.5 rounded-xl border ${
                          idx === q.correct_index
                            ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                            : 'bg-slate-950/60 border-slate-800 text-slate-300'
                        }`}
                      >
                        <strong className="mr-1.5">{String.fromCharCode(65 + idx)})</strong>
                        {opt}
                      </div>
                    ))}
                  </div>

                  <div className="p-3 rounded-xl bg-sky-950/50 border border-sky-500/20 text-xs text-sky-100/90 space-y-1">
                    <div>
                      <strong className="text-sky-300">Açıklayıcı Geri Bildirim:</strong> {q.explanation}
                    </div>
                    {q.hint && (
                      <div>
                        <strong className="text-amber-300">İpucu:</strong> {q.hint}
                      </div>
                    )}
                    {q.rejection_reason && (
                      <div className="text-rose-300">
                        <strong>Red Gerekçesi:</strong> {q.rejection_reason}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SEKME 2: YZ SORU ÜRETİCİ & GÜVENLİ API AYARLARI */}
      {tab === 'ai' && (
        <div className="space-y-4 max-w-3xl">
          {/* Güvenli YZ API Ayarları Kutusu */}
          <div className="orv-window-gold rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <KeyRound className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="font-bold text-amber-200">
                  Aktif YZ Motoru:{' '}
                  {aiActiveMode === 'live-gemini'
                    ? `Canlı Google Gemini (${geminiModel})`
                    : aiActiveMode === 'live-openai'
                    ? `Canlı OpenAI (${openaiModel})`
                    : 'Yerel Demo Üretici (Henüz API Anahtarı Girilmedi)'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowAiConfig((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-slate-900/90 hover:bg-amber-500/20 border border-amber-400/40 text-xs font-semibold text-amber-200 cursor-pointer"
              >
                {showAiConfig ? 'Ayarları Gizle' : 'API Anahtarı Gir / Değiştir'}
              </button>
            </div>

            {showAiConfig && (
              <form onSubmit={handleSaveAiSettings} className="pt-3 border-t border-amber-400/20 space-y-3">
                <p className="text-[11px] text-amber-100/80">
                  Güvenlik: Girdiğiniz API anahtarı yalnızca <strong>sizin öğretmen hesabınıza özel</strong> olarak
                  sunucuda AES-256-GCM ile şifrelenerek saklanır; diğer öğretmenlere veya öğrencilere asla açılmaz.
                </p>
                <div>
                  <label className="block text-xs text-amber-200 mb-1">YZ Sağlayıcısı</label>
                  <select
                    value={aiProvider}
                    onChange={(e) => setAiProvider(e.target.value as 'gemini' | 'openai' | 'demo')}
                    className="w-full bg-slate-950 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="gemini">Google Gemini API (Önerilen — Ücretsiz Kota)</option>
                    <option value="openai">OpenAI / Uyumlu API</option>
                    <option value="demo">Yerel Demo Üretici (API Anahtarsız)</option>
                  </select>
                </div>

                {aiProvider === 'gemini' && (
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-amber-200 mb-1">
                        Gemini API Anahtarı {geminiKeyMasked && <span className="text-emerald-300">(Kayıtlı: {geminiKeyMasked})</span>}
                      </label>
                      <input
                        type="password"
                        value={geminiKeyInput}
                        onChange={(e) => setGeminiKeyInput(e.target.value)}
                        placeholder="AIzaSy... (Yeni anahtar girin)"
                        className="w-full bg-slate-950 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-amber-200 mb-1">Gemini Modeli</label>
                      <input
                        value={geminiModel}
                        onChange={(e) => setGeminiModel(e.target.value)}
                        placeholder="gemini-2.5-flash"
                        className="w-full bg-slate-950 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                      />
                    </div>
                  </div>
                )}

                {aiProvider === 'openai' && (
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-amber-200 mb-1">
                        OpenAI API Anahtarı {openaiKeyMasked && <span className="text-emerald-300">({openaiKeyMasked})</span>}
                      </label>
                      <input
                        type="password"
                        value={openaiKeyInput}
                        onChange={(e) => setOpenaiKeyInput(e.target.value)}
                        placeholder="sk-..."
                        className="w-full bg-slate-950 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-amber-200 mb-1">Base URL</label>
                      <input
                        value={openaiBaseUrl}
                        onChange={(e) => setOpenaiBaseUrl(e.target.value)}
                        className="w-full bg-slate-950 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-amber-200 mb-1">Model</label>
                      <input
                        value={openaiModel}
                        onChange={(e) => setOpenaiModel(e.target.value)}
                        className="w-full bg-slate-950 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                      />
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingAiConfig}
                    className="px-4 py-2 rounded-xl orv-btn-gold text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                  >
                    {savingAiConfig ? 'Kaydediliyor...' : 'Kaydet ve Anında Etkinleştir'}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="orv-window rounded-2xl p-6">
          <div className="flex items-center gap-2 mb-1">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-bold text-white">YZ Destekli Soru Üretici</h2>
          </div>
          <p className="text-xs text-slate-300 mb-5">
            Seçtiğiniz konu, kazanım ve öğretmen kaynak metnine sadık kalarak taslak çoktan seçmeli sorular üretir.
            Üretilen sorular doğrudan <strong>Taslak</strong> olarak Onay Kuyruğuna düşer.
          </p>

          {aiNotice && (
            <div className="mb-4 p-3 rounded-xl bg-sky-500/15 border border-sky-400/40 text-xs text-sky-200">
              {aiNotice}
            </div>
          )}

          <form onSubmit={handleGenerateAi} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-sky-200 mb-1">Konu (Senaryo)</label>
                <select
                  value={aiTopicId}
                  onChange={(e) => setAiTopicId(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-sm text-white"
                >
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-sky-200 mb-1">Hedef Kazanım</label>
                <select
                  value={aiOutcomeId}
                  onChange={(e) => setAiOutcomeId(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-sm text-white"
                >
                  {(topics.find((t) => t.id === aiTopicId)?.outcomes || []).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.code} — {o.description.slice(0, 60)}...
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-sky-200 mb-1">Dayanak Kaynak Metni</label>
              <select
                value={aiSourceId}
                onChange={(e) => setAiSourceId(e.target.value)}
                className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-sm text-white"
              >
                <option value="">Konu ve kazanım açıklamasını kullan</option>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.source_type === 'file' ? 'Dosya' : 'Metin'})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-sky-200 mb-1">Soru Formatı</label>
                <select
                  value={aiFormat}
                  onChange={(e) => setAiFormat(e.target.value as typeof aiFormat)}
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="mixed">Karma (Tümü)</option>
                  <option value="mcq">Çoktan Seçmeli</option>
                  <option value="true_false">Doğru / Yanlış</option>
                  <option value="fill_blank">Boşluk Doldurma</option>
                  <option value="open_ended">Açık Uçlu</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-sky-200 mb-1">Soru Adedi</label>
                <select
                  value={aiCount}
                  onChange={(e) => setAiCount(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-sm text-white"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} Soru
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-sky-200 mb-1">Soru Türü</label>
                <select
                  value={aiType}
                  onChange={(e) => setAiType(e.target.value as typeof aiType)}
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-sm text-white"
                >
                  <option value="mixed">Karışık (Önerilen)</option>
                  <option value="scenario">Senaryo Yorumlama</option>
                  <option value="classification">Örnek Sınıflandırma</option>
                  <option value="definition">Kavramsal Tanım</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-sky-200 mb-1">Zorluk</label>
                <select
                  value={aiDifficulty}
                  onChange={(e) => setAiDifficulty(e.target.value as typeof aiDifficulty)}
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-sm text-white"
                >
                  <option value="easy">Kolay</option>
                  <option value="medium">Orta</option>
                  <option value="hard">Zor</option>
                </select>
              </div>
            </div>

            <button
              disabled={generating}
              type="submit"
              className="w-full py-3 rounded-xl orv-btn-gold text-sm font-semibold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {generating ? 'YZ Taslak Sorular Üretiliyor...' : 'YZ ile Taslak Soru Üret'}
            </button>
          </form>
          </div>
        </div>
      )}

      {/* SEKME: ETKİNLİK, SPONSOR TÖRENİ & ÖZEL TAKIMYILDIZI OLUŞTURUCU */}
      {tab === 'sponsor' && selectedChannelId && (
        <div className="space-y-6">
          {/* BÖLÜM 0: ETKİLEŞİMLİ WEB ETKİNLİK OYUNLARI (YZ / ZIP / JSON) */}
          <WebGamesHub
            channelId={selectedChannelId}
            user={user}
            topics={topics}
            notify={notify}
          />

          {/* BÖLÜM 1: YZ & MANUEL ETKİNLİK / SPONSOR TÖRENİ */}
          <div className="grid lg:grid-cols-2 gap-5 items-start">
            <div className="orv-window-gold rounded-2xl p-5 space-y-3.5">
              <div className="sys-header-bar text-amber-300 flex items-center gap-1.5">
                <Star aria-hidden="true" className="w-4 h-4 fill-amber-400 text-amber-400" />
                <span>[ YZ &amp; MANUEL ETKİNLİK / SPONSOR TÖRENİ ]</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/75 border border-amber-400/30 space-y-2">
                <label htmlFor="ai-event-prompt" className="block text-[11px] font-semibold text-amber-200">
                  Yapay Zekâ ile Etkinlik Fikri Üret
                </label>
                <div className="flex gap-2">
                  <input
                    id="ai-event-prompt"
                    value={spAiPrompt}
                    onChange={(e) => setSpAiPrompt(e.target.value)}
                    placeholder="Örn. Algoritma haftası sonu işbirlikçi sponsor etkinliği..."
                    className="flex-1 bg-slate-900 border border-amber-400/30 rounded-lg px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={spAiLoading}
                    onClick={handleAiGenerateEvent}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg orv-btn-gold text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles aria-hidden="true" className="w-3.5 h-3.5" />
                    <span>{spAiLoading ? 'Üretiliyor...' : 'YZ ile Üret'}</span>
                  </button>
                </div>
              </div>

              <form onSubmit={handleCreateSponsorEvent} className="space-y-3">
                <div>
                  <label htmlFor="sp-title" className="block text-xs text-amber-200 mb-1">Etkinlik / Tören Başlığı</label>
                  <input
                    id="sp-title"
                    required
                    value={spTitle}
                    onChange={(e) => setSpTitle(e.target.value)}
                    placeholder="Örn. Senaryo #2 → #3 Arası: Yıldız Sponsoru Seçimi"
                    className="w-full bg-slate-950/90 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="sp-topic" className="block text-xs text-amber-200 mb-1">İlgili Senaryo</label>
                    <select
                      id="sp-topic"
                      value={spTopicId}
                      onChange={(e) => setSpTopicId(e.target.value)}
                      className="w-full bg-slate-950/90 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                    >
                      <option value="">Genel Kanal</option>
                      {topics.map((t) => (
                        <option key={t.id} value={t.id}>{t.title}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="sp-min" className="block text-xs text-amber-200 mb-1">Min. Çözülen Soru</label>
                    <input
                      id="sp-min"
                      type="number"
                      min={0}
                      max={50}
                      value={spMinAttempts}
                      onChange={(e) => setSpMinAttempts(Number(e.target.value))}
                      className="w-full bg-slate-950/90 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="sp-desc" className="block text-xs text-amber-200 mb-1">Etkinlik Açıklaması &amp; Yönergesi</label>
                  <textarea
                    id="sp-desc"
                    rows={3}
                    value={spDesc}
                    onChange={(e) => setSpDesc(e.target.value)}
                    placeholder="Takımyıldızlarından birini seçip ek görevi tamamlayarak Yıldız Mührünü uyandırın!"
                    className="w-full bg-slate-950/90 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                  <button
                    type="submit"
                    className="py-2.5 px-3 rounded-xl orv-btn-gold text-xs font-semibold text-white cursor-pointer"
                  >
                    Sponsor Töreni Olarak Başlat
                  </button>
                  <button
                    type="button"
                    onClick={handlePublishAsClassActivity}
                    className="py-2.5 px-3 rounded-xl orv-btn-primary text-xs font-semibold text-white cursor-pointer"
                  >
                    Sınıf Etkinliği (Görev) Yayınla
                  </button>
                </div>
              </form>
            </div>

            <div className="orv-window rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">Aktif &amp; Geçmiş Sponsor Törenleri</h3>
              {sponsorEvents.length === 0 ? (
                <p className="text-xs text-slate-400">Henüz bir sponsor seçimi senaryosu oluşturulmadı.</p>
              ) : (
                <div className="space-y-3">
                  {sponsorEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className={`p-4 rounded-xl border space-y-2 ${
                        ev.is_active === 1
                          ? 'bg-amber-950/35 border-amber-400/50'
                          : 'bg-slate-950/70 border-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                              ev.is_active === 1
                                ? 'bg-emerald-500/25 text-emerald-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {ev.is_active === 1 ? 'AKTİF TÖREN' : 'KAPALI'}
                          </span>
                          <h4 className="text-xs font-bold text-white mt-1">{ev.title}</h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleSponsorEvent(ev.id)}
                          className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-sky-200 cursor-pointer"
                        >
                          {ev.is_active === 1 ? 'Kapat' : 'Aktif Et'}
                        </button>
                      </div>
                      {ev.description && <p className="text-[11px] text-slate-300 whitespace-pre-wrap">{ev.description}</p>}
                      <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
                        <span>Min. Soru: <strong>{ev.min_attempts_required}</strong></span>
                        <span>Sözleşme: <strong className="text-sky-300">{ev.total_contracts ?? 0}</strong></span>
                        <span>Mühür: <strong className="text-amber-300">{ev.unlocked_seals ?? 0}</strong></span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* BÖLÜM 2: ÖZEL TAKIMYILDIZI OLUŞTURUCU (YZ + MANUEL) */}
          <div className="grid lg:grid-cols-2 gap-5 items-start">
            <div className="orv-window rounded-2xl p-5 space-y-3.5">
              <div className="sys-header-bar flex items-center gap-1.5">
                <Sparkles aria-hidden="true" className="w-4 h-4 text-sky-400" />
                <span>[ ÖZEL TAKIMYILDIZI OLUŞTUR (YZ İLE VEYA MANUEL) ]</span>
              </div>

              <div className="p-3 rounded-xl bg-sky-950/45 border border-sky-400/35 space-y-2">
                <label htmlFor="ai-const-prompt" className="block text-[11px] font-semibold text-sky-200">
                  Yapay Zekâ ile Takımyıldızı + Yıldız Mührü Tasarla
                </label>
                <div className="flex gap-2">
                  <input
                    id="ai-const-prompt"
                    value={coAiPrompt}
                    onChange={(e) => setCoAiPrompt(e.target.value)}
                    placeholder="Örn. SQL ve veritabanı tasarımı öğrenenleri destekleyen bilge..."
                    className="flex-1 bg-slate-950 border border-sky-400/30 rounded-lg px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={coAiLoading}
                    onClick={handleAiGenerateConstellation}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg orv-btn-primary text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles aria-hidden="true" className="w-3.5 h-3.5" />
                    <span>{coAiLoading ? 'Tasarlanıyor...' : 'YZ Tasarla'}</span>
                  </button>
                </div>
              </div>

              <form onSubmit={handleSaveConstellation} className="space-y-2.5">
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <input
                    required
                    aria-label="Takımyıldızı Adı"
                    value={coName}
                    onChange={(e) => setCoName(e.target.value)}
                    placeholder="Takımyıldızı Adı (örn. Veri Mimarisi Gözcüsü)"
                    className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <input
                    aria-label="Takımyıldızı Unvanı"
                    value={coModifier}
                    onChange={(e) => setCoModifier(e.target.value)}
                    placeholder="Unvan (örn. Tabloların Koruyucusu)"
                    className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <select
                    aria-label="Takımyıldızı Derecesi"
                    value={coGrade}
                    onChange={(e) => setCoGrade(e.target.value as 'Tarihi' | 'Anlatı' | 'Efsanevi')}
                    className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="Tarihi">Derece: Tarihi</option>
                    <option value="Anlatı">Derece: Anlatı</option>
                    <option value="Efsanevi">Derece: Efsanevi</option>
                  </select>
                  <input
                    aria-label="Uzmanlık Alanı"
                    value={coDomain}
                    onChange={(e) => setCoDomain(e.target.value)}
                    placeholder="Uzmanlık Alanı (örn. Veritabanı ve SQL)"
                    className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <textarea
                  required
                  rows={2}
                  aria-label="Takımyıldızı Açıklaması"
                  value={coDesc}
                  onChange={(e) => setCoDesc(e.target.value)}
                  placeholder="Bu Takımyıldızı hangi öğrencileri destekler?"
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl p-2.5 text-xs text-white"
                />
                <input
                  required
                  aria-label="NLP Anahtar Kelimeleri"
                  value={coKeywords}
                  onChange={(e) => setCoKeywords(e.target.value)}
                  placeholder="NLP Anahtar Kelimeleri (boşlukla ayırın: sql tablo sorgu normalizasyon)"
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                />
                <div className="grid sm:grid-cols-3 gap-2">
                  <input
                    required
                    aria-label="Yıldız Mührü Adı"
                    value={coSealName}
                    onChange={(e) => setCoSealName(e.target.value)}
                    placeholder="Yıldız Mührü Adı"
                    className="bg-slate-950 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <select
                    aria-label="Mühür Bonus Türü"
                    value={coSealType}
                    onChange={(e) => setCoSealType(e.target.value as typeof coSealType)}
                    className="bg-slate-950 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="xp_boost">XP Bonusu (örn. 0.2 = +%20)</option>
                    <option value="coin_boost">Jeton Bonusu (örn. 0.2 = +%20)</option>
                    <option value="hint_discount">İpucu İndirimi (örn. 0.4 = %40)</option>
                    <option value="retry_shield">Toparlanma XP (örn. 15)</option>
                    <option value="team_boost">Ekip XP (örn. 0.3 = +%30)</option>
                  </select>
                  <input
                    type="number"
                    step="0.05"
                    min="0.05"
                    max="30"
                    aria-label="Bonus Değeri"
                    value={coSealValue}
                    onChange={(e) => setCoSealValue(Number(e.target.value))}
                    className="bg-slate-950 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <input
                  required
                  aria-label="Yıldız Mührü Açıklaması"
                  value={coSealDesc}
                  onChange={(e) => setCoSealDesc(e.target.value)}
                  placeholder="Yıldız Mührü açıklaması (örn. Alıştırmalarda +%20 XP kazandırır)"
                  className="w-full bg-slate-950 border border-amber-400/35 rounded-xl px-3 py-2 text-xs text-white"
                />
                <div className="grid sm:grid-cols-3 gap-2">
                  <input
                    value={coMissionTitle}
                    onChange={(e) => setCoMissionTitle(e.target.value)}
                    placeholder="Ek Görev Başlığı"
                    className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={coMissionTemplate}
                    onChange={(e) => setCoMissionTemplate(e.target.value)}
                    placeholder="Ek Görev Açıklaması"
                    className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    max={10}
                    aria-label="Hedef Soru Sayısı"
                    value={coTargetCount}
                    onChange={(e) => setCoTargetCount(Number(e.target.value))}
                    className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl orv-btn-primary text-xs font-semibold text-white cursor-pointer"
                >
                  Takımyıldızını Kanala Kaydet (NLP &amp; Sponsor Aktif)
                </button>
              </form>
            </div>

            <div className="orv-window rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">
                Kanalın Özel Takımyıldızları ({customConstellations.length})
              </h3>
              <p className="text-[11px] text-slate-400">
                Buraya eklediğiniz Takımyıldızları sistemdeki 6 varsayılan Takımyıldızına ek olarak doğrudan
                NLP eşleştirmesinde ve Sponsor Seçimi Töreninde öğrencilere görünür.
              </p>
              {customConstellations.length === 0 ? (
                <p className="text-xs text-slate-400">Henüz bu kanala özel bir Takımyıldızı eklenmedi.</p>
              ) : (
                <div className="space-y-3">
                  {customConstellations.map((cc) => (
                    <div key={cc.id} className="p-4 rounded-xl bg-slate-950/75 border border-sky-400/30 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 text-[10px]">
                            <span className="px-2 py-0.5 rounded bg-indigo-500/25 text-indigo-200 font-bold uppercase">
                              {cc.grade}
                            </span>
                            {cc.ai_generated === 1 && (
                              <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 font-semibold">
                                YZ Tasarımı
                              </span>
                            )}
                          </div>
                          <h4 className="text-xs font-bold text-white mt-1">
                            [{cc.name}] — <span className="text-sky-300 font-normal">{cc.modifier}</span>
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteConstellation(cc.id)}
                          aria-label={`${cc.name} takımyıldızını sil`}
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-900/60 text-slate-400 hover:text-rose-200 cursor-pointer"
                        >
                          <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-300">{cc.description}</p>
                      <div className="text-[11px] text-amber-300 font-semibold">
                        Yıldız Mührü: [{cc.seal_name}] — {cc.seal_description}
                      </div>
                      <div className="text-[10px] text-sky-300/80">NLP Anahtar Kelimeler: {cc.corpus_text}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SEKME: SINIF DOSYALARI (CLASSROOM) */}
      {tab === 'materials' && selectedChannelId && (
        <ClassroomMaterials
          channelId={selectedChannelId}
          user={user}
          topics={topics}
          notify={notify}
        />
      )}

      {/* SEKME 3: KAPSAM VE KAYNAKLAR */}
      {tab === 'scope' && (
        <div className="grid lg:grid-cols-2 gap-5">
          {/* Sol: Konular ve Kazanımlar */}
          <div className="space-y-4">
            <div className="orv-window rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" /> Yeni Konu (Senaryo) Ekle
              </h3>
              <form onSubmit={handleAddTopic} className="space-y-2.5">
                <input
                  required
                  value={topicTitle}
                  onChange={(e) => setTopicTitle(e.target.value)}
                  placeholder="Konu başlığı..."
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                />
                <textarea
                  value={topicDesc}
                  onChange={(e) => setTopicDesc(e.target.value)}
                  placeholder="Kısa konu kapsamı..."
                  rows={2}
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl orv-btn-primary text-xs font-semibold text-white cursor-pointer"
                >
                  Konu Ekle
                </button>
              </form>
            </div>

            <div className="orv-window rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-sky-300">Yeni Kazanım Ekle</h3>
              <form onSubmit={handleAddOutcome} className="space-y-2.5">
                <select
                  value={outcomeTopicId}
                  onChange={(e) => setOutcomeTopicId(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                >
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={outcomeCode}
                  onChange={(e) => setOutcomeCode(e.target.value)}
                  placeholder="Kazanım Kodu (örn. KZN-4.1)"
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                />
                <textarea
                  required
                  value={outcomeDesc}
                  onChange={(e) => setOutcomeDesc(e.target.value)}
                  placeholder="Kazanım açıklaması..."
                  rows={2}
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl orv-btn-primary text-xs font-semibold text-white cursor-pointer"
                >
                  Kazanım Ekle
                </button>
              </form>
            </div>

            <div className="orv-window rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">Mevcut Konular ve Kazanımlar</h3>
              {topics.map((t) => (
                <div key={t.id} className="p-3 rounded-xl bg-slate-950/70 border border-sky-500/20 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-sky-200">{t.title}</span>
                    <span className="text-[11px] text-emerald-300">{t.approved_count ?? 0} onaylı soru</span>
                  </div>
                  <ul className="space-y-1 pl-2 border-l border-sky-500/30">
                    {t.outcomes.map((o) => (
                      <li key={o.id} className="text-[11px] text-slate-300">
                        <strong className="text-sky-300">{o.code}:</strong> {o.description}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* Sağ: Kaynak Metin ve Dosya Ekleme */}
          <div className="space-y-4">
            <div className="orv-window rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
                <FileText className="w-4 h-4" /> Kaynak Metni veya Dosyası Ekle
              </h3>
              <form onSubmit={handleAddSourceText} className="space-y-2.5">
                <input
                  required
                  value={sourceTitle}
                  onChange={(e) => setSourceTitle(e.target.value)}
                  placeholder="Kaynak başlığı (örn. Hafta 4 Ders Notu)"
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                />
                <select
                  value={sourceTopicId}
                  onChange={(e) => setSourceTopicId(e.target.value)}
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="">Genel Kanal Kaynağı</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
                <textarea
                  required
                  value={sourceContent}
                  onChange={(e) => setSourceContent(e.target.value)}
                  placeholder="Ders notu veya kaynak metnini buraya yapıştırın (en az 20 karakter)..."
                  rows={5}
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                />
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl orv-btn-primary text-xs font-semibold text-white cursor-pointer"
                  >
                    Metni Kaynak Olarak Ekle
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-500/30 text-xs text-sky-200 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingFile ? 'Yükleniyor...' : 'Dosya Yükle (.txt / .md)'}</span>
                    <input
                      type="file"
                      accept=".txt,.md,.csv"
                      onChange={handleUploadSourceFile}
                      className="hidden"
                    />
                  </label>
                </div>
              </form>
            </div>

            <div className="orv-window rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">Yüklü Kaynaklar ({sources.length})</h3>
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {sources.map((s) => (
                  <div key={s.id} className="p-3 rounded-xl bg-slate-950/70 border border-sky-500/20">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold text-sky-200">{s.title}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        {s.source_type === 'file' ? 'Dosya' : 'Metin'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-3">{s.content}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SEKME 4: DOKKAEBİ RAPORU (SINIF VE ÖĞRENCİ ZORLANMA ANALİZİ) */}
      {tab === 'report' && report && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="orv-window rounded-2xl p-4">
              <div className="text-xs text-slate-400">Cisimleşen (Öğrenci)</div>
              <div className="text-2xl font-bold text-white mt-1">{report.summary.student_count}</div>
            </div>
            <div className="orv-window rounded-2xl p-4">
              <div className="text-xs text-slate-400">Onaylı Soru Havuzu</div>
              <div className="text-2xl font-bold text-emerald-300 mt-1">
                {report.summary.question_counts?.approved ?? 0}
              </div>
            </div>
            <div className="orv-window rounded-2xl p-4">
              <div className="text-xs text-slate-400">Onay Bekleyen Taslak</div>
              <div className="text-2xl font-bold text-amber-300 mt-1">
                {report.summary.question_counts?.draft ?? 0}
              </div>
            </div>
            <div className="orv-window rounded-2xl p-4">
              <div className="text-xs text-slate-400">Zorlanılan Kazanım</div>
              <div className="text-2xl font-bold text-rose-400 mt-1">
                {report.summary.struggling_outcome_count}
              </div>
            </div>
          </div>

          <div className="orv-window rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Sınıfın Kazanım Bazlı Performansı (Zorlanılanlar Üstte)</h3>
            <div className="space-y-2.5">
              {report.outcome_stats.map((o) => (
                <div
                  key={o.outcome_id}
                  className={`p-3.5 rounded-xl border ${
                    o.is_struggling
                      ? 'bg-rose-950/35 border-rose-500/40'
                      : 'bg-slate-950/60 border-sky-500/20'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <div>
                      <span className="text-xs font-bold text-sky-300 mr-2">{o.code}</span>
                      <span className="text-xs text-slate-200">{o.description}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      {o.is_struggling && (
                        <span className="px-2 py-0.5 rounded bg-rose-500/25 text-rose-200 font-semibold">
                          Zorlanılıyor
                        </span>
                      )}
                      <span className="text-slate-300">
                        {o.total_attempts} deneme ·{' '}
                        <strong>{o.accuracy !== null ? `%${o.accuracy}` : 'Henüz veri yok'}</strong>
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        o.accuracy === null
                          ? 'bg-slate-600'
                          : o.accuracy < 65
                          ? 'bg-rose-500'
                          : 'bg-emerald-400'
                      }`}
                      style={{ width: `${o.accuracy ?? 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="orv-window rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Öğrenci (Cisimleşen) Gelişim Tablosu</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-sky-300 border-b border-sky-500/20">
                  <tr>
                    <th className="py-2 pr-3">Öğrenci</th>
                    <th className="py-2 pr-3">Seviye / XP</th>
                    <th className="py-2 pr-3">Deneme</th>
                    <th className="py-2 pr-3">Doğruluk</th>
                    <th className="py-2 pr-3">Ustalık</th>
                    <th className="py-2">Zorlandığı Kazanımlar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {report.student_reports.map((st) => (
                    <tr key={st.id} className="text-slate-200">
                      <td className="py-2.5 pr-3 font-medium">{st.display_name}</td>
                      <td className="py-2.5 pr-3">
                        Lv.{st.level} ({st.xp} XP)
                      </td>
                      <td className="py-2.5 pr-3">{st.total_attempts}</td>
                      <td className="py-2.5 pr-3">
                        {st.accuracy !== null ? `%${st.accuracy}` : '—'}
                      </td>
                      <td className="py-2.5 pr-3">
                        {st.mastered_outcomes} / {st.total_outcomes}
                      </td>
                      <td className="py-2.5">
                        {st.struggling_outcomes.length === 0 ? (
                          <span className="text-emerald-400">Kritik eksiklik yok</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {st.struggling_outcomes.map((so) => (
                              <span
                                key={so.code}
                                className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 border border-rose-400/30"
                              >
                                {so.code} (%{so.accuracy})
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SORU DÜZENLEME MODALI */}
      {editingQ && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-q-modal-title"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditingQ(null);
          }}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveEditedQuestion}
            className="orv-window rounded-2xl p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto space-y-3.5"
          >
            <h3 id="edit-q-modal-title" className="text-base font-bold text-amber-300">
              Soruyu Düzenle ve Onayla
            </h3>
            <div>
              <label className="block text-xs text-sky-200 mb-1">Soru Metni</label>
              <textarea
                required
                rows={3}
                value={editingQ.question_text}
                onChange={(e) => setEditingQ({ ...editingQ, question_text: e.target.value })}
                className="w-full bg-slate-950 border border-sky-500/30 rounded-xl p-2.5 text-xs text-white"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {editingQ.options.map((opt, idx) => (
                <div key={idx}>
                  <label className="block text-[11px] text-slate-300 mb-1">
                    Şık {String.fromCharCode(65 + idx)}{' '}
                    {editingQ.correct_index === idx && <span className="text-emerald-400">(Doğru)</span>}
                  </label>
                  <input
                    required
                    value={opt}
                    onChange={(e) => {
                      const next = [...editingQ.options];
                      next[idx] = e.target.value;
                      setEditingQ({ ...editingQ, options: next });
                    }}
                    className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-2.5 py-2 text-xs text-white"
                  />
                </div>
              ))}
            </div>
            <div>
              <label className="block text-xs text-sky-200 mb-1">Doğru Şık</label>
              <select
                value={editingQ.correct_index ?? 0}
                onChange={(e) => setEditingQ({ ...editingQ, correct_index: Number(e.target.value) })}
                className="bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-1.5 text-xs text-white"
              >
                {[0, 1, 2, 3].map((i) => (
                  <option key={i} value={i}>
                    Şık {String.fromCharCode(65 + i)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-sky-200 mb-1">Açıklayıcı Geri Bildirim</label>
              <textarea
                required
                rows={2}
                value={editingQ.explanation || ''}
                onChange={(e) => setEditingQ({ ...editingQ, explanation: e.target.value })}
                className="w-full bg-slate-950 border border-sky-500/30 rounded-xl p-2.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-sky-200 mb-1">İpucu</label>
              <input
                value={editingQ.hint || ''}
                onChange={(e) => setEditingQ({ ...editingQ, hint: e.target.value })}
                className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-2.5 py-2 text-xs text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingQ(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-xs text-slate-300 cursor-pointer"
              >
                İptal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl orv-btn-gold text-xs font-semibold text-white cursor-pointer"
              >
                Kaydet ve Onayla
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
