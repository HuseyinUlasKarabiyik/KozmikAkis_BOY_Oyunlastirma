import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Compass,
  BookOpen,
  Users,
  Swords,
  TrendingUp,
  Lightbulb,
  CheckCircle2,
  XCircle,
  Sparkles,
  Shield,
  Crown,
  Plus,
  LogIn,
  Coins,
  Zap,
  Star,
  FolderOpen,
  Volume2,
  Gamepad2,
} from 'lucide-react';
import { apiFetch } from '../api';
import { speakTurkish } from '../a11y';
import { ClassroomMaterials } from './ClassroomMaterials';
import { WebGamesHub } from './WebGamesHub';
import type {
  ActiveBonuses,
  Channel,
  ConstellationItem,
  ConstellationReaction,
  MatchItem,
  OutcomeMastery,
  QuestionItem,
  SponsorContractItem,
  SponsorEventItem,
  StoryItem,
  TeamItem,
  Topic,
  User,
} from '../types';

interface Props {
  user: User;
  onUserUpdate: (patch: Partial<User>) => void;
  notify: (title: string, message: string, variant?: 'info' | 'success' | 'gold' | 'error') => void;
}

interface SubmitResponse {
  is_correct: boolean;
  answer_format?: 'mcq' | 'true_false' | 'fill_blank' | 'open_ended' | 'file_upload';
  correct_index: number;
  expected_answer?: string;
  text_evaluation?: {
    is_correct: boolean;
    score_percent: number;
    matched_keywords: string[];
    missing_keywords: string[];
    feedback_summary: string;
  } | null;
  explanation: string;
  hint: string;
  is_repeat_question: boolean;
  pedagogical_note: string;
  rewards: {
    coins_earned: number;
    constellation_coins?: number;
    xp_earned: number;
    team_xp_added: number;
    rushed_penalty_applied: boolean;
  };
  constellation_reactions?: ConstellationReaction[];
  user_progress: { coins: number; xp: number; level: number };
  outcome_mastery?: OutcomeMastery;
  newly_unlocked_stories: Array<{ name: string; grade: string; description: string }>;
  newly_unlocked_seals?: Array<{ seal_name: string; seal_description: string }>;
}

interface ChannelMember {
  id: number;
  username: string;
  display_name: string;
  level: number;
  xp: number;
}

function formatBonusLabel(type: string, val: number): string {
  switch (type) {
    case 'coin_boost':
      return `+%${Math.round(val * 100)} Jeton`;
    case 'xp_boost':
      return `+%${Math.round(val * 100)} XP`;
    case 'hint_discount':
      return `%${Math.round(val * 100)} İpucu İndirimi`;
    case 'retry_shield':
      return `Hata Sonrası Toparlanma +${Math.round(val)} XP`;
    case 'team_boost':
      return `+%${Math.round(val * 100)} Ekip XP Katkısı`;
    default:
      return `${type}: ${val}`;
  }
}

export function IncarnationDashboard({ user, onUserUpdate, notify }: Props) {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<number | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [topics, setTopics] = useState<Topic[]>([]);
  const [members, setMembers] = useState<ChannelMember[]>([]);

  const [tab, setTab] = useState<'practice' | 'games' | 'materials' | 'constellations' | 'progress' | 'stories' | 'teams' | 'duels'>('practice');

  // Adaptive Practice State
  const [selectedTopicId, setSelectedTopicId] = useState<number | ''>('');
  const [currentQ, setCurrentQ] = useState<QuestionItem | null>(null);
  const [selectionReason, setSelectionReason] = useState('');
  const [hintCost, setHintCost] = useState(10);
  const [revealedHint, setRevealedHint] = useState<string | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [textAnswer, setTextAnswer] = useState('');
  const [answerFile, setAnswerFile] = useState<File | null>(null);
  const [reflectionNote, setReflectionNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<SubmitResponse | null>(null);
  const questionStartRef = useRef<number>(Date.now());
  const questionHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const feedbackRef = useRef<HTMLDivElement | null>(null);

  // Constellations & Sponsor Ceremony (NLP Takımyıldızları + Yıldız Mühürleri)
  const [constellations, setConstellations] = useState<ConstellationItem[]>([]);
  const [nlpAlgoLabel, setNlpAlgoLabel] = useState('');
  const [activeSponsorEvent, setActiveSponsorEvent] = useState<SponsorEventItem | null>(null);
  const [sponsorEligible, setSponsorEligible] = useState(false);
  const [sponsorContracts, setSponsorContracts] = useState<SponsorContractItem[]>([]);

  // Progress State
  const [mastery, setMastery] = useState<OutcomeMastery[]>([]);
  const [recentAttempts, setRecentAttempts] = useState<
    Array<{
      id: number;
      outcome_code: string;
      topic_title: string;
      is_correct: number;
      is_repeat_question: number;
      coins_earned: number;
      xp_earned: number;
      created_at: string;
    }>
  >([]);

  // Stories State
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [activeBonuses, setActiveBonuses] = useState<ActiveBonuses | null>(null);

  // Teams State
  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamMotto, setNewTeamMotto] = useState('');

  // Duels State
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [matchType, setMatchType] = useState<'1v1' | 'team'>('1v1');
  const [opponentId, setOpponentId] = useState<number>(0);
  const [activeMatchDetail, setActiveMatchDetail] = useState<{
    match: MatchItem;
    questions: QuestionItem[];
  } | null>(null);
  const [matchAnswers, setMatchAnswers] = useState<Record<number, number>>({});
  const [matchResult, setMatchResult] = useState<{
    score: number;
    total_questions: number;
    match_status: string;
    winner_side: string | null;
    feedback: Array<{
      question_id: number;
      selected_index: number;
      correct_index: number;
      is_correct: boolean;
      explanation: string;
    }>;
    rewards: { coins_earned: number; xp_earned: number };
  } | null>(null);

  const loadChannels = useCallback(async () => {
    try {
      const res = await apiFetch<{ channels: Channel[] }>('/api/channels');
      setChannels(res.channels);
      if (res.channels.length > 0 && !selectedChannelId) {
        setSelectedChannelId(res.channels[0].id);
      }
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Kanallar alınamadı.', 'error');
    }
  }, [notify, selectedChannelId]);

  const loadNextQuestion = useCallback(
    async (cid: number, tid?: number | '') => {
      try {
        const query = tid ? `?topicId=${tid}` : '';
        const res = await apiFetch<{
          question: QuestionItem | null;
          selection_reason: string;
          mastery_summary: OutcomeMastery[];
          hint_cost: number;
          active_bonuses: ActiveBonuses;
        }>(`/api/practice/channels/${cid}/next${query}`);
        setCurrentQ(res.question);
        setSelectionReason(res.selection_reason);
        setMastery(res.mastery_summary);
        setHintCost(res.hint_cost);
        setActiveBonuses(res.active_bonuses);
        setSelectedOption(null);
        setTextAnswer('');
        setAnswerFile(null);
        setReflectionNote('');
        setFeedback(null);
        setRevealedHint(null);
        questionStartRef.current = Date.now();
        if (res.question) {
          const optsSpeech = res.question.options
            .map((o, i) => `${String.fromCharCode(65 + i)} şıkkı: ${o}`)
            .join('. ');
          speakTurkish(`Yeni soru. ${res.question.question_text}. ${optsSpeech}`);
          window.setTimeout(() => questionHeadingRef.current?.focus(), 60);
        }
      } catch (err) {
        notify('Hata', err instanceof Error ? err.message : 'Soru alınamadı.', 'error');
      }
    },
    [notify]
  );

  const loadStories = useCallback(async () => {
    try {
      const chQuery = selectedChannelId ? `?channelId=${selectedChannelId}` : '';
      const [stRes, coRes] = await Promise.all([
        apiFetch<{ stories: StoryItem[]; active_bonuses: ActiveBonuses }>('/api/gamification/stories'),
        apiFetch<{ algorithm: string; constellations: ConstellationItem[] }>(
          `/api/gamification/constellations${chQuery}`
        ),
      ]);
      setStories(stRes.stories);
      setActiveBonuses(stRes.active_bonuses);
      setConstellations(coRes.constellations);
      setNlpAlgoLabel(coRes.algorithm);
    } catch {
      /* ignore */
    }
  }, [selectedChannelId]);

  const loadChannelExtras = useCallback(
    async (cid: number) => {
      try {
        const [detail, prog, teamRes, matchRes, ceremonyRes] = await Promise.all([
          apiFetch<{ topics: Topic[]; members: ChannelMember[] }>(`/api/channels/${cid}`),
          apiFetch<{ mastery: OutcomeMastery[]; recent_attempts: typeof recentAttempts }>(
            `/api/practice/channels/${cid}/progress`
          ),
          apiFetch<{ teams: TeamItem[] }>(`/api/gamification/channels/${cid}/teams`),
          apiFetch<{ matches: MatchItem[] }>(`/api/gamification/channels/${cid}/matches`),
          apiFetch<{
            active_event: SponsorEventItem | null;
            eligible: boolean;
            contracts: SponsorContractItem[];
            constellation_offers: ConstellationItem[];
          }>(`/api/gamification/channels/${cid}/sponsor-ceremony`),
        ]);
        setTopics(detail.topics);
        setMembers(detail.members);
        setMastery(prog.mastery);
        setRecentAttempts(prog.recent_attempts);
        setTeams(teamRes.teams);
        setMatches(matchRes.matches);
        setActiveSponsorEvent(ceremonyRes.active_event);
        setSponsorEligible(ceremonyRes.eligible);
        setSponsorContracts(ceremonyRes.contracts);
        if (ceremonyRes.constellation_offers?.length) {
          setConstellations(ceremonyRes.constellation_offers);
        }
      } catch (err) {
        notify('Hata', err instanceof Error ? err.message : 'Kanal verisi yüklenemedi.', 'error');
      }
    },
    [notify]
  );

  useEffect(() => {
    loadChannels();
    loadStories();
  }, [loadChannels, loadStories]);

  useEffect(() => {
    if (selectedChannelId) {
      loadChannelExtras(selectedChannelId);
      loadNextQuestion(selectedChannelId, selectedTopicId);
    }
  }, [selectedChannelId, selectedTopicId, loadChannelExtras, loadNextQuestion]);

  function readCurrentQuestionAloud() {
    if (!currentQ) return;
    const optsSpeech = currentQ.options
      .map((o, i) => `${String.fromCharCode(65 + i)} şıkkı: ${o}`)
      .join('. ');
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(
        `Soru. ${currentQ.question_text}. ${optsSpeech}`
      );
      u.lang = 'tr-TR';
      window.speechSynthesis.speak(u);
    }
  }

  // Görme engelli kullanıcılar için pratik klavye kısayolları (1-4 şık, H ipucu, R oku, N sonraki)
  useEffect(() => {
    if (tab !== 'practice' || !currentQ) return;
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;

      const key = e.key.toLowerCase();
      if (!feedback && (key === '1' || key === '2' || key === '3' || key === '4')) {
        const idx = Number(key) - 1;
        if (currentQ && idx < currentQ.options.length) {
          e.preventDefault();
          setSelectedOption(idx);
          speakTurkish(`${String.fromCharCode(65 + idx)} şıkkı seçildi: ${currentQ.options[idx]}`);
        }
      } else if (key === 'r') {
        e.preventDefault();
        readCurrentQuestionAloud();
      } else if (key === 'h' && !feedback && currentQ?.has_hint && !revealedHint) {
        e.preventDefault();
        handleRequestHint();
      } else if (key === 'n' && feedback && selectedChannelId) {
        e.preventDefault();
        loadNextQuestion(selectedChannelId, selectedTopicId);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, currentQ, feedback, revealedHint, selectedChannelId, selectedTopicId]);

  useEffect(() => {
    if (feedback) {
      const prefix = feedback.is_correct ? 'Doğru yanıt.' : 'Yanlış yanıt, açıklamayı dinleyin.';
      speakTurkish(`${prefix} ${feedback.explanation}`);
      window.setTimeout(() => feedbackRef.current?.focus(), 60);
    }
  }, [feedback]);

  async function handleJoinChannel(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string; channel: Channel }>('/api/channels/join', {
        method: 'POST',
        body: JSON.stringify({ join_code: joinCode }),
      });
      setJoinCode('');
      notify('Kanala Katılındı', res.message, 'success');
      await loadChannels();
      setSelectedChannelId(res.channel.id);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Kanala katılınamadı.', 'error');
    }
  }

  async function handleRequestHint() {
    if (!currentQ) return;
    try {
      const res = await apiFetch<{ hint: string; coins_spent: number; free_support_applied: boolean }>(
        `/api/practice/questions/${currentQ.id}/hint`,
        { method: 'POST' }
      );
      setRevealedHint(res.hint);
      if (res.coins_spent > 0) {
        onUserUpdate({ coins: Math.max(0, user.coins - res.coins_spent) });
      }
      notify(
        'Sistem İpucu Açıldı',
        res.free_support_applied
          ? 'Jetonunuz yetersiz olduğu için pedagojik destek ücretsiz sağlandı.'
          : `${res.coins_spent} Jeton harcandı.`,
        'info'
      );
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'İpucu alınamadı.', 'error');
    }
  }

  async function handleSubmitAnswer() {
    if (!currentQ || !selectedChannelId) return;
    const fmt = currentQ.answer_format || 'mcq';

    if (fmt === 'file_upload') {
      if (!answerFile) return;
      setSubmitting(true);
      try {
        const fd = new FormData();
        fd.append('file', answerFile);
        if (reflectionNote.trim()) fd.append('note', reflectionNote.trim());
        const res = await apiFetch<{
          explanation: string;
          pedagogical_note: string;
          rewards: { coins_earned: number; xp_earned: number };
          user_progress: { coins: number; xp: number; level: number };
        }>(`/api/practice/questions/${currentQ.id}/submit-file`, {
          method: 'POST',
          body: fd,
        });
        setFeedback({
          is_correct: true,
          answer_format: 'file_upload',
          correct_index: -1,
          explanation: res.explanation,
          hint: '',
          is_repeat_question: false,
          pedagogical_note: res.pedagogical_note,
          rewards: {
            coins_earned: res.rewards.coins_earned,
            xp_earned: res.rewards.xp_earned,
            team_xp_added: 0,
            rushed_penalty_applied: false,
          },
          user_progress: res.user_progress,
          newly_unlocked_stories: [],
        });
        onUserUpdate(res.user_progress);
        notify('Belge Teslim Edildi', 'Yanıt belgeniz Akış Muhafızının inceleme kuyruğuna gönderildi.', 'success');
      } catch (err) {
        notify('Hata', err instanceof Error ? err.message : 'Belge gönderilemedi.', 'error');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const isTextMode = fmt === 'fill_blank' || fmt === 'open_ended';
    if (isTextMode && !textAnswer.trim()) return;
    if (!isTextMode && selectedOption === null) return;

    setSubmitting(true);
    try {
      const elapsed = Date.now() - questionStartRef.current;
      const res = await apiFetch<SubmitResponse>(`/api/practice/questions/${currentQ.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          selected_index: isTextMode ? -1 : selectedOption,
          text_answer: isTextMode ? textAnswer.trim() : '',
          used_hint: Boolean(revealedHint),
          response_time_ms: elapsed,
          reflection_note: reflectionNote.trim(),
        }),
      });
      setFeedback(res);
      onUserUpdate(res.user_progress);

      if (res.constellation_reactions && res.constellation_reactions.length > 0) {
        const top = res.constellation_reactions[0];
        notify(`Takımyıldızı Desteği`, top.message, top.coins_sponsored > 0 ? 'gold' : 'info');
      }

      if (res.newly_unlocked_stories.length > 0) {
        for (const st of res.newly_unlocked_stories) {
          notify(`Yeni Hikaye: [${st.name}]`, `${st.grade} derece hikaye kazanıldı ve kuşanıldı!`, 'gold');
        }
      }
      if (res.newly_unlocked_seals && res.newly_unlocked_seals.length > 0) {
        for (const seal of res.newly_unlocked_seals) {
          notify(`Yıldız Mührü Uyandı: [${seal.seal_name}]`, seal.seal_description, 'gold');
        }
      }
      loadStories();
      loadChannelExtras(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Yanıt gönderilemedi.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignSponsorContract(code: string) {
    if (!selectedChannelId) return;
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/gamification/channels/${selectedChannelId}/sponsor-contracts`,
        {
          method: 'POST',
          body: JSON.stringify({ constellation_code: code }),
        }
      );
      notify('Sponsorluk Sözleşmesi İmzalandı!', res.message, 'gold');
      loadStories();
      loadChannelExtras(selectedChannelId);
    } catch (err) {
      notify('Uyarı', err instanceof Error ? err.message : 'Sözleşme imzalanamadı.', 'error');
    }
  }

  async function handleSelectSponsor(code: string) {
    try {
      const res = await apiFetch<{ message: string; constellations: ConstellationItem[] }>(
        `/api/gamification/constellations/${code}/sponsor`,
        { method: 'POST' }
      );
      setConstellations(res.constellations);
      notify('Sponsorluk Sözleşmesi', res.message, 'gold');
    } catch (err) {
      notify('Uyarı', err instanceof Error ? err.message : 'Sponsor seçilemedi.', 'error');
    }
  }

  async function handleToggleEquip(storyId: number) {
    try {
      const res = await apiFetch<{ active_bonuses: ActiveBonuses }>(
        `/api/gamification/stories/${storyId}/toggle-equip`,
        { method: 'POST' }
      );
      setActiveBonuses(res.active_bonuses);
      await loadStories();
      notify('Hikaye Donanımı Güncellendi', 'Aktif bonuslarınız alıştırma ve kapışmalara yansıtıldı.', 'gold');
    } catch (err) {
      notify('Uyarı', err instanceof Error ? err.message : 'İşlem yapılamadı.', 'error');
    }
  }

  async function handleCreateTeam(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedChannelId) return;
    try {
      const res = await apiFetch<{ newly_unlocked_stories?: Array<{ name: string }> }>(
        `/api/gamification/channels/${selectedChannelId}/teams`,
        {
          method: 'POST',
          body: JSON.stringify({ name: newTeamName, motto: newTeamMotto }),
        }
      );
      setNewTeamName('');
      setNewTeamMotto('');
      notify('Nebula Kuruldu', 'Yeni ekibiniz Yıldız Akışında yerini aldı!', 'success');
      if (res.newly_unlocked_stories?.length) loadStories();
      loadChannelExtras(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Ekip kurulamadı.', 'error');
    }
  }

  async function handleJoinTeam(teamId: number) {
    if (!selectedChannelId) return;
    try {
      await apiFetch(`/api/gamification/teams/${teamId}/join`, { method: 'POST' });
      notify('Ekibe Katılındı', 'Artık alıştırmalarınız Nebula XP hedefine katkı sağlıyor!', 'success');
      loadStories();
      loadChannelExtras(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Katılınamadı.', 'error');
    }
  }

  async function handleLeaveTeam(teamId: number) {
    if (!selectedChannelId) return;
    try {
      await apiFetch(`/api/gamification/teams/${teamId}/leave`, { method: 'POST' });
      notify('Ekipten Ayrılındı', 'Başka bir ekibe katılabilir veya kendi ekibinizi kurabilirsiniz.', 'info');
      loadChannelExtras(selectedChannelId);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Ayrılınamadı.', 'error');
    }
  }

  async function handleCreateMatch(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedChannelId || !opponentId) {
      notify('Rakip Seçin', 'Kapışma başlatmak için bir rakip seçmelisiniz.', 'error');
      return;
    }
    try {
      const res = await apiFetch<{ match: MatchItem }>(
        `/api/gamification/channels/${selectedChannelId}/matches`,
        {
          method: 'POST',
          body: JSON.stringify({
            match_type: matchType,
            opponent_id: opponentId,
            question_count: 3,
          }),
        }
      );
      notify('Kapışma Başladı!', 'Onaylı soru havuzundan 3 soru seçildi. Başarılar!', 'gold');
      await loadChannelExtras(selectedChannelId);
      openMatch(res.match.id);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Kapışma başlatılamadı.', 'error');
    }
  }

  async function openMatch(matchId: number) {
    try {
      const detail = await apiFetch<{ match: MatchItem; questions: QuestionItem[] }>(
        `/api/gamification/matches/${matchId}`
      );
      setActiveMatchDetail(detail);
      setMatchAnswers({});
      setMatchResult(null);
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Kapışma açılamadı.', 'error');
    }
  }

  async function handleSubmitMatch() {
    if (!activeMatchDetail || !selectedChannelId) return;
    const answers = activeMatchDetail.questions.map((_, idx) => matchAnswers[idx] ?? 0);
    try {
      const res = await apiFetch<NonNullable<typeof matchResult>>(
        `/api/gamification/matches/${activeMatchDetail.match.id}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({ answers }),
        }
      );
      setMatchResult(res);
      notify(
        'Kapışma Yanıtları Gönderildi',
        `Skorunuz: ${res.score}/${res.total_questions} · +${res.rewards.coins_earned} Jeton, +${res.rewards.xp_earned} XP`,
        'success'
      );
      loadStories();
      loadChannelExtras(selectedChannelId);
      // refresh user stats
      apiFetch<{ user: User }>('/api/auth/me').then((u) => onUserUpdate(u.user)).catch(() => {});
    } catch (err) {
      notify('Hata', err instanceof Error ? err.message : 'Kapışma yanıtları gönderilemedi.', 'error');
    }
  }

  const masteredCount = mastery.filter((m) => m.status === 'mastered').length;
  const remediationCount = mastery.filter((m) => m.status === 'needs_remediation').length;
  const myTeam = teams.find((t) => t.is_member);

  return (
    <div className="space-y-5 pb-16 sm:pb-4">
      {/* Kanal Seçici & Kanala Katıl */}
      <div className="orv-window rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="orv-badge px-2.5 py-1 rounded-md bg-sky-500/20 text-sky-300 border border-sky-400/40">
            Aktif Kanal
          </span>
          {channels.length > 0 ? (
            <select
              value={selectedChannelId ?? ''}
              onChange={(e) => setSelectedChannelId(Number(e.target.value))}
              className="bg-slate-950/80 border border-sky-400/35 rounded-xl px-3 py-2 text-sm text-sky-100 outline-none"
            >
              {channels.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs text-slate-400">Henüz bir kanala katılmadınız (Örn. kod: BOY-2026)</span>
          )}
        </div>

        <form onSubmit={handleJoinChannel} className="flex items-center gap-2">
          <input
            required
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            placeholder="Kanal Kodu (örn. BOY-2026)"
            className="bg-slate-950/80 border border-sky-500/30 rounded-xl px-3 py-1.5 text-xs text-white outline-none w-48"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl orv-btn-primary text-xs font-semibold text-white cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" /> Katıl
          </button>
        </form>
      </div>

      {/* Aktif Sponsor Seçimi Senaryosu Bildirim Bandı */}
      {activeSponsorEvent && tab !== 'constellations' && (
        <div className="orv-window-gold sys-glow-pulse rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="sys-header-bar text-amber-300 flex items-center gap-1.5">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              <span>[ SPONSOR SEÇİMİ SENARYOSU AKTİF ]</span>
            </div>
            <div className="text-sm font-bold text-white">{activeSponsorEvent.title}</div>
            <p className="text-xs text-amber-100/85">{activeSponsorEvent.description}</p>
          </div>
          <button
            type="button"
            onClick={() => setTab('constellations')}
            className="px-4 py-2 rounded-xl orv-btn-gold text-xs font-bold text-white cursor-pointer"
          >
            Sponsor Seç &amp; Mühür Kazan
          </button>
        </div>
      )}

      {/* Sekme Navigasyonu */}
      <div
        role="tablist"
        aria-label="Yıldız Yolcusu Paneli Sekmeleri"
        className="grid grid-cols-4 sm:grid-cols-8 gap-2"
      >
        {[
          { id: 'practice', label: 'Senaryolar', icon: Compass },
          { id: 'games', label: 'Oyunlar', icon: Gamepad2 },
          { id: 'materials', label: 'Dosyalar', icon: FolderOpen },
          { id: 'constellations', label: 'Takımyıldızları', icon: Star },
          { id: 'progress', label: 'Gelişimim', icon: TrendingUp },
          { id: 'stories', label: 'Hikayeler', icon: BookOpen },
          { id: 'teams', label: 'Ekipler', icon: Users },
          { id: 'duels', label: 'Kapışma', icon: Swords },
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
              className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border text-[11px] sm:text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'bg-sky-500/25 border-sky-400/70 text-sky-100 shadow-lg'
                  : 'orv-window text-slate-300 hover:text-white'
              }`}
            >
              <Icon aria-hidden="true" className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* SEKME 1: ADAPTİF ALIŞTIRMA (SENARYOLAR) */}
      {tab === 'practice' && selectedChannelId && (
        <div className="grid lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2 space-y-4">
            {/* Konu Filtresi ve Adaptif Gerekçe */}
            <div className="orv-window rounded-2xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="orv-badge text-sky-300">[ Adaptif Senaryo Motoru ]</span>
                </div>
                <select
                  value={selectedTopicId}
                  onChange={(e) => setSelectedTopicId(e.target.value ? Number(e.target.value) : '')}
                  className="bg-slate-950 border border-sky-500/30 rounded-lg px-2.5 py-1 text-xs text-sky-100"
                >
                  <option value="">Tüm Kanal Senaryoları (Otomatik Öneri)</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-xs text-sky-200/90 bg-sky-500/10 border border-sky-400/25 rounded-xl px-3 py-2">
                {selectionReason}
              </p>
            </div>

            {/* Aktif Soru Penceresi */}
            {!currentQ ? (
              <div className="orv-window rounded-2xl p-8 text-center text-slate-300 text-sm">
                Bu kapsamda henüz onaylı soru bulunmuyor.
              </div>
            ) : (
              <div className="orv-window rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2.5 py-0.5 rounded-md bg-sky-500/20 text-sky-200 border border-sky-400/35 font-semibold">
                      {currentQ.outcome_code}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-cyan-500/20 text-cyan-200 border border-cyan-400/35 font-semibold">
                      {currentQ.answer_format === 'file_upload'
                        ? 'Belge Teslimli Soru'
                        : currentQ.answer_format === 'open_ended'
                        ? 'Açık Uçlu Analiz'
                        : currentQ.answer_format === 'fill_blank'
                        ? 'Boşluk Doldurma'
                        : currentQ.answer_format === 'true_false'
                        ? 'Doğru / Yanlış'
                        : 'Çoktan Seçmeli'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300">
                      {currentQ.question_type === 'scenario'
                        ? 'Senaryo Yorumlama'
                        : currentQ.question_type === 'classification'
                        ? 'Örnek Sınıflandırma'
                        : 'Kavramsal Tanım'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-200">
                      {currentQ.difficulty === 'hard'
                        ? 'Zor'
                        : currentQ.difficulty === 'medium'
                        ? 'Orta'
                        : 'Kolay'}
                    </span>
                    {currentQ.previously_attempted && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-200 border border-amber-400/30">
                        Tekrar Sorusu
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={readCurrentQuestionAloud}
                      aria-label="Soruyu ve şıkları sesli oku (Kısayol: R)"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-xs text-sky-200 cursor-pointer"
                    >
                      <Volume2 aria-hidden="true" className="w-3.5 h-3.5" />
                      <span>Sesli Oku (R)</span>
                    </button>
                    {currentQ.has_hint && !revealedHint && !feedback && (
                      <button
                        type="button"
                        onClick={handleRequestHint}
                        aria-label={`İpucu iste, maliyet ${hintCost} Jeton (Kısayol: H)`}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-xs text-amber-200 cursor-pointer"
                      >
                        <Lightbulb aria-hidden="true" className="w-3.5 h-3.5" />
                        <span>İpucu İste ({hintCost} Jeton)</span>
                      </button>
                    )}
                  </div>
                </div>

                <h2
                  id="active-question-heading"
                  ref={questionHeadingRef}
                  tabIndex={-1}
                  className="text-base font-semibold text-white leading-relaxed outline-none"
                >
                  {currentQ.question_text}
                </h2>
                <p className="sr-only">
                  Klavye kısayolları: 1 ile 4 arası tuşlarla şık seçebilir, R ile soruyu sesli dinleyebilir, H ile ipucu isteyebilir, yanıt sonrası N ile sonraki soruya geçebilirsiniz.
                </p>

                {revealedHint && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/35 text-xs text-amber-100 flex items-start gap-2"
                  >
                    <Lightbulb aria-hidden="true" className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-amber-300">Sistem İpucu:</strong> {revealedHint}
                    </div>
                  </div>
                )}

                {currentQ.answer_format === 'file_upload' ? (
                  <div className="space-y-2.5">
                    <label className="block text-xs text-amber-300 font-medium">
                      Bu soru için yanıt belgenizi yükleyin (PDF, DOCX, PNG, ZIP, PY, TXT — maks. 15 MB):
                    </label>
                    <label className="flex items-center justify-center gap-2 w-full py-5 px-4 rounded-xl border border-dashed border-amber-400/55 bg-slate-950/80 hover:bg-amber-950/25 text-xs text-amber-200 cursor-pointer">
                      <span>{answerFile ? `Seçilen Belge: ${answerFile.name}` : 'Yanıt Belgesi Seçmek İçin Tıklayın...'}</span>
                      <input
                        type="file"
                        disabled={Boolean(feedback)}
                        onChange={(e) => setAnswerFile(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                  </div>
                ) : currentQ.answer_format === 'fill_blank' ? (
                  <div className="space-y-2">
                    <label className="block text-xs text-sky-300 font-medium">
                      Boşluğa gelecek kavramı yazın:
                    </label>
                    <input
                      disabled={Boolean(feedback)}
                      value={textAnswer}
                      onChange={(e) => setTextAnswer(e.target.value)}
                      placeholder="Kavramı buraya yazın..."
                      className="w-full bg-slate-950/90 border border-sky-400/50 focus:border-sky-300 rounded-xl px-4 py-3 text-sm text-white outline-none"
                    />
                  </div>
                ) : currentQ.answer_format === 'open_ended' ? (
                  <div className="space-y-2">
                    <label className="block text-xs text-sky-300 font-medium">
                      Kendi cümlelerinizle açıklayın (Türkçe NLP rubrik motoru ile değerlendirilir):
                    </label>
                    <textarea
                      disabled={Boolean(feedback)}
                      rows={4}
                      value={textAnswer}
                      onChange={(e) => setTextAnswer(e.target.value)}
                      placeholder="Senaryo çözümünüzü ve pedagojik gerekçenizi yazın..."
                      className="w-full bg-slate-950/90 border border-sky-400/50 focus:border-sky-300 rounded-xl p-3.5 text-sm text-white outline-none"
                    />
                  </div>
                ) : (
                  <div
                    role="radiogroup"
                    aria-labelledby="active-question-heading"
                    className={currentQ.answer_format === 'true_false' ? 'grid grid-cols-2 gap-3' : 'space-y-2.5'}
                  >
                    {currentQ.options.map((opt, idx) => {
                      const isSelected = selectedOption === idx;
                      let cls =
                        'bg-slate-950/75 border-sky-500/30 hover:border-sky-400/70 text-slate-100';
                      if (feedback) {
                        if (idx === feedback.correct_index) {
                          cls = 'bg-emerald-500/20 border-emerald-400 text-emerald-100';
                        } else if (isSelected && !feedback.is_correct) {
                          cls = 'bg-rose-500/20 border-rose-400 text-rose-100';
                        } else {
                          cls = 'bg-slate-950/40 border-slate-800 text-slate-400';
                        }
                      } else if (isSelected) {
                        cls = 'bg-sky-500/25 border-sky-400 text-white shadow-md';
                      }

                      return (
                        <button
                          key={idx}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          disabled={Boolean(feedback)}
                          onClick={() => setSelectedOption(idx)}
                          className={`w-full text-left p-3.5 rounded-xl border text-sm transition flex items-start gap-3 cursor-pointer disabled:cursor-default ${cls}`}
                        >
                          <span aria-hidden="true" className="w-6 h-6 rounded-lg bg-slate-900/90 border border-sky-400/25 flex items-center justify-center text-xs font-bold shrink-0">
                            {currentQ.answer_format === 'true_false'
                              ? idx === 0
                                ? 'D'
                                : 'Y'
                              : String.fromCharCode(65 + idx)}
                          </span>
                          <span className="leading-snug">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {!feedback ? (
                  <div className="space-y-3">
                    {currentQ.answer_format !== 'open_ended' && currentQ.answer_format !== 'fill_blank' && (
                      <div>
                        <label className="block text-[11px] text-sky-300/80 mb-1">
                          Kısa Çözüm Gerekçen (İsteğe Bağlı — Takımyıldızları NLP ile analiz ederek ekstra destek verir)
                        </label>
                        <input
                          value={reflectionNote}
                          onChange={(e) => setReflectionNote(e.target.value)}
                          placeholder="Örn. Öğrencinin örneklerden ilkeye ulaşması buluş stratejisidir..."
                          maxLength={280}
                          className="w-full bg-slate-950/75 border border-sky-500/25 focus:border-sky-400 rounded-xl px-3 py-2 text-xs text-slate-100 outline-none"
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={
                        submitting ||
                        (currentQ.answer_format === 'file_upload'
                          ? !answerFile
                          : currentQ.answer_format === 'fill_blank' || currentQ.answer_format === 'open_ended'
                          ? !textAnswer.trim()
                          : selectedOption === null)
                      }
                      onClick={handleSubmitAnswer}
                      className="w-full py-3 rounded-xl orv-btn-primary text-sm font-semibold text-white cursor-pointer disabled:opacity-40"
                    >
                      {submitting ? 'Yanıt Değerlendiriliyor...' : 'Yanıtı Gönder'}
                    </button>
                  </div>
                ) : (
                  <div
                    ref={feedbackRef}
                    tabIndex={-1}
                    role="status"
                    aria-live="polite"
                    className={`p-4 rounded-2xl border space-y-3 outline-none ${
                      feedback.is_correct
                        ? 'bg-emerald-950/45 border-emerald-400/50'
                        : 'bg-sky-950/60 border-sky-400/50'
                    }`}
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 font-bold text-sm">
                        {feedback.is_correct ? (
                          <>
                            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                            <span className="text-emerald-200">Doğru Yanıt!</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-5 h-5 text-amber-400" />
                            <span className="text-amber-200">Öğrenme Fırsatı — Açıklamayı İncele</span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200">
                          +{feedback.rewards.coins_earned} Jeton
                        </span>
                        <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-200">
                          +{feedback.rewards.xp_earned} XP
                        </span>
                        {feedback.rewards.team_xp_added > 0 && (
                          <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-200">
                            +{feedback.rewards.team_xp_added} Ekip XP
                          </span>
                        )}
                      </div>
                    </div>

                    {feedback.text_evaluation && (
                      <div className="p-3 rounded-xl bg-slate-950/75 border border-sky-400/30 text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sky-300">NLP Rubrik Değerlendirmesi</span>
                          <span className="font-bold text-amber-300">%{feedback.text_evaluation.score_percent} Kapsam</span>
                        </div>
                        <p className="text-slate-200">{feedback.text_evaluation.feedback_summary}</p>
                        {feedback.expected_answer && (
                          <p className="text-emerald-200/90">
                            <strong>Örnek Beklenen Yanıt:</strong> {feedback.expected_answer}
                          </p>
                        )}
                      </div>
                    )}

                    <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                      <strong className="text-sky-300">Açıklayıcı Geri Bildirim:</strong>{' '}
                      {feedback.explanation}
                    </p>
                    <p className="text-xs text-sky-200/80 italic">{feedback.pedagogical_note}</p>

                    {feedback.constellation_reactions && feedback.constellation_reactions.length > 0 && (
                      <div className="space-y-2 pt-1">
                        {feedback.constellation_reactions.map((cr) => (
                          <div
                            key={cr.code}
                            className="p-3 rounded-xl bg-indigo-950/60 border border-sky-400/40 text-xs space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-amber-300 flex items-center gap-1.5">
                                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                {cr.message}
                              </span>
                              <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/20 text-sky-200">
                                +{cr.affinity_gain} Yakınlık · NLP Benzerlik: {(cr.nlp_similarity * 100).toFixed(0)}%
                              </span>
                            </div>
                            {cr.matched_keywords.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {cr.matched_keywords.map((kw) => (
                                  <span
                                    key={kw}
                                    className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900/90 text-sky-300 border border-sky-500/25"
                                  >
                                    #{kw}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => loadNextQuestion(selectedChannelId, selectedTopicId)}
                      className="w-full py-2.5 rounded-xl orv-btn-primary text-sm font-semibold text-white cursor-pointer"
                    >
                      Sıradaki Önerilen Soruya Geç
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sağ Bilgi Sütunu: Aktif Hikaye Bonusları + Kısa Durum */}
          <div className="space-y-4">
            <div className="orv-window rounded-2xl p-4 space-y-3">
              <div className="orv-badge text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Kuşanılan Hikaye Bonusları
              </div>
              {activeBonuses && activeBonuses.equippedStories.length > 0 ? (
                <div className="space-y-2">
                  {activeBonuses.equippedStories.map((st) => (
                    <div
                      key={st.id}
                      className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs"
                    >
                      <div className="font-semibold text-amber-200">{st.name}</div>
                      <div className="text-[11px] text-amber-100/80">
                        {formatBonusLabel(st.bonus_type, st.bonus_value)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  Henüz kuşanılmış Hikaye yok. Soruları çözdükçe bonuslu Hikayeler açılacak!
                </p>
              )}
            </div>

            <div className="orv-window rounded-2xl p-4 space-y-2.5">
              <div className="orv-badge text-sky-300 flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-amber-400" /> Destekleyen Takımyıldızları
              </div>
              {constellations.filter((c) => c.affinity_score > 0).length > 0 ? (
                <div className="space-y-2">
                  {constellations
                    .filter((c) => c.affinity_score > 0)
                    .slice(0, 3)
                    .map((c) => (
                      <div
                        key={c.code}
                        className="p-2.5 rounded-xl bg-indigo-950/40 border border-sky-400/25 text-xs"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-sky-100 truncate">{c.name}</span>
                          <span className="text-[10px] text-amber-300 font-bold">
                            {c.affinity_score} Puan
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400">{c.support_level}</div>
                      </div>
                    ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  Soruları yanıtladıkça NLP motoru yanıtlarını analiz ederek seni destekleyen Takımyıldızlarını çekecek.
                </p>
              )}
            </div>

            <div className="orv-window rounded-2xl p-4 space-y-2.5">
              <div className="orv-badge text-sky-300">Kazanım Özeti</div>
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/25">
                  <div className="text-lg font-bold text-emerald-300">
                    {masteredCount}/{mastery.length}
                  </div>
                  <div className="text-[11px] text-slate-300">Ustalık</div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/25">
                  <div className="text-lg font-bold text-amber-300">{remediationCount}</div>
                  <div className="text-[11px] text-slate-300">Pekiştirme</div>
                </div>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Kural: Tek bir doğru yanıt hâkimiyet sayılmaz. En az 2 farklı onaylı soruda başarı ve %65+ doğruluk ile Ustalık kazanılır.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SEKME: WEB ETKİNLİK OYUNLARI */}
      {tab === 'games' && selectedChannelId && (
        <WebGamesHub
          channelId={selectedChannelId}
          user={user}
          topics={topics}
          onUserUpdate={onUserUpdate}
          notify={notify}
        />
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

      {/* SEKME: TAKIMYILDIZLARI (NLP DESTEK & SPONSOR SEÇİMİ & YILDIZ MÜHÜRLERİ) */}
      {tab === 'constellations' && (
        <div className="space-y-4">
          {activeSponsorEvent && (
            <div className="orv-window-gold rounded-2xl p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="sys-header-bar text-amber-300 flex items-center gap-1.5">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <span>[ SENARYO ARASI SPONSOR SEÇİMİ TÖRENİ ]</span>
                </div>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 font-semibold">
                  {sponsorEligible ? 'Sözleşmeye Hazır ✓' : `En az ${activeSponsorEvent.min_attempts_required} alıştırma gerekir`}
                </span>
              </div>
              <h2 className="text-base font-bold text-white">{activeSponsorEvent.title}</h2>
              <p className="text-xs text-amber-100/90 leading-relaxed">{activeSponsorEvent.description}</p>
            </div>
          )}

          {/* Aktif Ek Görevler ve Kazanılan Yıldız Mühürleri */}
          {sponsorContracts.length > 0 && (
            <div className="orv-window rounded-2xl p-5 space-y-3">
              <div className="sys-header-bar">[ SPONSOR EK GÖREVLERİN &amp; YILDIZ MÜHÜRLERİN ]</div>
              <div className="grid md:grid-cols-2 gap-3">
                {sponsorContracts.map((sc) => {
                  const unlocked = sc.status === 'seal_unlocked';
                  const pct = Math.min(100, Math.round((sc.current_progress / Math.max(1, sc.target_count)) * 100));
                  return (
                    <div
                      key={sc.id}
                      className={`p-4 rounded-xl border space-y-2 ${
                        unlocked
                          ? 'bg-amber-950/35 border-amber-400/55'
                          : 'bg-slate-950/75 border-sky-400/35'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-amber-300">[{sc.seal_name}]</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                            unlocked
                              ? 'bg-emerald-500/25 text-emerald-300'
                              : 'bg-sky-500/20 text-sky-200'
                          }`}
                        >
                          {unlocked ? 'MÜHÜR AKTİF ✓' : `EK GÖREV: ${sc.current_progress}/${sc.target_count}`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-200">{sc.seal_description}</p>
                      {!unlocked && (
                        <>
                          <p className="text-[11px] text-sky-200/85">{sc.mission_description}</p>
                          <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-sky-400 to-amber-400"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="orv-window rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-sky-200 flex items-center gap-2">
                <Star className="w-5 h-5 fill-amber-400 text-amber-400" /> Takımyıldızları (NLP Sponsorluk &amp; Yıldız Mührü Sistemi)
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Yanıtlarınız ve çözüm gerekçeleriniz basit NLP algoritmasıyla
                (<strong>{nlpAlgoLabel || 'Türkçe Kök Bulma + TF-IDF + Kosinüs Benzerliği'}</strong>) analiz edilir.
                Sponsor Seçimi Töreni aktifken bir Takımyıldızı ile sözleşme imzalayıp Ek Görevi tamamladığınızda
                özel <strong>Yıldız Mührünü</strong> kalıcı olarak kazanırsınız.
              </p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {constellations.map((c) => {
              const progressPct = Math.min(100, Math.round((c.affinity_score / 60) * 100));
              const existingContract = sponsorContracts.find((sc) => sc.constellation_code === c.code);
              return (
                <div
                  key={c.code}
                  className={`rounded-2xl p-5 border flex flex-col justify-between gap-3 ${
                    c.is_primary_sponsor
                      ? 'orv-window-gold'
                      : c.affinity_score > 0
                      ? 'orv-window'
                      : 'bg-slate-950/60 border-slate-800 opacity-85'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/25 text-indigo-200 border border-indigo-400/35 font-bold uppercase">
                        {c.grade} Takımyıldızı
                      </span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                          c.is_primary_sponsor
                            ? 'bg-amber-500/30 text-amber-200 border border-amber-400/50'
                            : c.affinity_score >= 25
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {c.is_primary_sponsor ? 'ANA SPONSOR' : c.support_level}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-white">[{c.name}]</h3>
                      <div className="text-[11px] text-sky-300 italic">{c.modifier}</div>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">{c.description}</p>

                    {c.seal && (
                      <div className="p-2.5 rounded-xl bg-amber-950/35 border border-amber-400/30 text-[11px] space-y-1">
                        <div className="font-bold text-amber-300">
                          Yıldız Mührü: [{c.seal.seal_name}]
                        </div>
                        <div className="text-amber-100/85">{c.seal.seal_description}</div>
                      </div>
                    )}

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">Yakınlık (Affinity)</span>
                        <span className="text-amber-300 font-bold">
                          {c.affinity_score} Puan · {c.coins_sponsored} Jeton
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-sky-400 to-amber-400"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>

                    {c.matched_keywords.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {c.matched_keywords.map((kw) => (
                          <span
                            key={kw}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 text-sky-300 border border-sky-500/25"
                          >
                            #{kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    {activeSponsorEvent && !existingContract && (
                      <button
                        type="button"
                        disabled={!sponsorEligible}
                        onClick={() => handleSignSponsorContract(c.code)}
                        className="w-full py-2 rounded-xl orv-btn-gold text-xs font-semibold text-white cursor-pointer disabled:opacity-40"
                      >
                        Sözleşme İmzala &amp; Ek Görev Al
                      </button>
                    )}
                    {existingContract && (
                      <div
                        className={`w-full py-2 px-3 rounded-xl text-center text-xs font-semibold border ${
                          existingContract.status === 'seal_unlocked'
                            ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                            : 'bg-sky-500/15 border-sky-400/35 text-sky-200'
                        }`}
                      >
                        {existingContract.status === 'seal_unlocked'
                          ? `Mühür Kazanıldı ✓ (${existingContract.seal_name})`
                          : `Ek Görev Aktif (${existingContract.current_progress}/${existingContract.target_count})`}
                      </div>
                    )}
                    {!activeSponsorEvent && (
                      <button
                        type="button"
                        disabled={c.affinity_score < 15 || c.is_primary_sponsor}
                        onClick={() => handleSelectSponsor(c.code)}
                        className={`w-full py-2 rounded-xl text-xs font-semibold transition cursor-pointer disabled:cursor-not-allowed ${
                          c.is_primary_sponsor
                            ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                            : c.affinity_score >= 15
                            ? 'orv-btn-gold text-white'
                            : 'bg-slate-900 text-slate-500 border border-slate-800'
                        }`}
                      >
                        {c.is_primary_sponsor
                          ? 'Aktif Ana Sponsorunuz'
                          : c.affinity_score >= 15
                          ? 'Ana Sponsor Olarak Seç'
                          : 'Sponsorluk için 15 Yakınlık Gerekir'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SEKME 2: GELİŞİMİM (KAZANIM HARİTASI) */}
      {tab === 'progress' && (
        <div className="space-y-4">
          <div className="orv-window rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold text-white">Kazanım Bazlı Ustalık Haritası</h2>
            <p className="text-xs text-slate-300">
              İlerlemeniz veritabanında kalıcı olarak saklanır. Sistem aynı soruyu tekrar çözme (hatırlama) ile farklı sorulardaki başarıyı ayrı izler.
            </p>
            <div className="grid md:grid-cols-2 gap-3">
              {mastery.map((m) => (
                <div
                  key={m.outcome_id}
                  className="p-4 rounded-xl bg-slate-950/70 border border-sky-500/25 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-sky-300">{m.code}</span>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-md font-semibold ${
                        m.status === 'mastered'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : m.status === 'needs_remediation'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                          : m.status === 'in_progress'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {m.status === 'mastered'
                        ? 'Ustalık (Mastered)'
                        : m.status === 'needs_remediation'
                        ? 'Pekiştirme Gerekli'
                        : m.status === 'in_progress'
                        ? 'Gelişiyor'
                        : 'Başlanmadı'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200">{m.description}</p>
                  <div className="flex flex-wrap gap-3 text-[11px] text-slate-400 pt-1">
                    <span>Farklı Doğru: <strong className="text-emerald-300">{m.distinct_questions_correct}</strong></span>
                    <span>Tekrar Doğru: <strong className="text-amber-300">{m.repeat_correct_attempts}</strong></span>
                    <span>Toplam Deneme: <strong>{m.total_attempts}</strong></span>
                    <span>Doğruluk: <strong>%{m.accuracy}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {recentAttempts.length > 0 && (
            <div className="orv-window rounded-2xl p-5 space-y-2.5">
              <h3 className="text-sm font-bold text-white">Son Denemeler</h3>
              <div className="space-y-1.5">
                {recentAttempts.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs p-2.5 rounded-xl bg-slate-950/60 border border-slate-800"
                  >
                    <div className="flex items-center gap-2">
                      <span className={a.is_correct ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                        {a.is_correct ? '✓ Doğru' : '↺ Gelişim'}
                      </span>
                      <span className="text-sky-300 font-semibold">{a.outcome_code}</span>
                      {a.is_repeat_question === 1 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                          Tekrar
                        </span>
                      )}
                    </div>
                    <div className="text-slate-400">
                      +{a.coins_earned} Jeton · +{a.xp_earned} XP
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SEKME 3: HİKAYELER (BONUSLU ROZETLER) */}
      {tab === 'stories' && (
        <div className="space-y-4">
          <div className="orv-window rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-amber-300 flex items-center gap-2">
                <Crown className="w-5 h-5" /> Hikaye Koleksiyonu (Bonuslu Rozet Sistemi)
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Aynı anda en fazla <strong>3 Hikaye</strong> kuşanabilirsiniz. Kuşanılan hikayeler pasif/aktif öğrenme bonusları sağlar.
              </p>
            </div>
            {activeBonuses && (
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-200 flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5" /> Jeton x{activeBonuses.coinMultiplier.toFixed(2)}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/30 text-sky-200 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5" /> XP x{activeBonuses.xpMultiplier.toFixed(2)}
                </span>
              </div>
            )}
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {stories.map((st) => {
              const unlocked = st.unlocked === 1;
              const equipped = st.equipped === 1;
              return (
                <div
                  key={st.id}
                  className={`rounded-2xl p-5 border flex flex-col justify-between gap-3 ${
                    equipped
                      ? 'orv-window-gold'
                      : unlocked
                      ? 'orv-window'
                      : 'bg-slate-950/60 border-slate-800 opacity-75'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          st.grade === 'Mitolojik'
                            ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                            : st.grade === 'Efsanevi'
                            ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/40'
                            : 'bg-sky-500/20 text-sky-200 border border-sky-400/30'
                        }`}
                      >
                        {st.grade} Hikaye
                      </span>
                      {equipped && (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/25 text-emerald-200 font-bold">
                          KUŞANILDI
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-sky-400 shrink-0" /> [{st.name}]
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">{st.description}</p>
                    <div className="p-2.5 rounded-xl bg-slate-950/70 border border-sky-500/20 text-[11px] space-y-1">
                      <div className="text-amber-300 font-semibold">
                        Bonus: {formatBonusLabel(st.bonus_type, st.bonus_value)}
                      </div>
                      <div className="text-slate-400">Koşul: {st.condition_description}</div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() => handleToggleEquip(st.id)}
                    className={`w-full py-2 rounded-xl text-xs font-semibold transition cursor-pointer disabled:cursor-not-allowed ${
                      !unlocked
                        ? 'bg-slate-900 text-slate-500 border border-slate-800'
                        : equipped
                        ? 'bg-slate-800 hover:bg-slate-700 text-amber-200 border border-amber-400/40'
                        : 'orv-btn-primary text-white'
                    }`}
                  >
                    {!unlocked ? 'Henüz Kilitli' : equipped ? 'Kuşanmayı Kaldır' : 'Hikayeyi Kuşan'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SEKME 4: EKİPLER (NEBULA / PARTİ) */}
      {tab === 'teams' && selectedChannelId && (
        <div className="grid lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2 space-y-3">
            {teams.map((team) => (
              <div key={team.id} className="orv-window rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <Users className="w-4 h-4 text-indigo-400" /> {team.name}
                      {team.is_member && (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                          Ekibiniz
                        </span>
                      )}
                    </h3>
                    <p className="text-xs text-slate-400 italic mt-0.5">&quot;{team.motto}&quot;</p>
                  </div>

                  {team.is_member ? (
                    <button
                      type="button"
                      onClick={() => handleLeaveTeam(team.id)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-xs text-slate-300 cursor-pointer"
                    >
                      Ayrıl
                    </button>
                  ) : (
                    !myTeam && (
                      <button
                        type="button"
                        onClick={() => handleJoinTeam(team.id)}
                        className="px-3 py-1.5 rounded-lg orv-btn-primary text-xs font-semibold text-white cursor-pointer"
                      >
                        Ekibe Katıl
                      </button>
                    )
                  )}
                </div>

                {/* İşbirlikçi Nebula Hedefi */}
                <div className="p-3 rounded-xl bg-indigo-950/40 border border-indigo-400/30 space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-indigo-200 font-medium">{team.cooperative_goal.description}</span>
                    <span className="text-indigo-300 font-bold">
                      {team.cooperative_goal.current_xp} / {team.cooperative_goal.target_xp} XP
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-sky-400 to-indigo-400"
                      style={{ width: `${team.cooperative_goal.progress_percent}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {team.members.map((m) => (
                    <span
                      key={m.id}
                      className="text-xs px-2.5 py-1 rounded-lg bg-slate-950/80 border border-sky-500/25 text-sky-100"
                    >
                      {m.display_name} · Lv.{m.level}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="orv-window rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-sky-300 flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Yeni Nebula (Ekip) Kur
            </h3>
            <p className="text-xs text-slate-400">
              İşbirlikçi öğrenme için kendi ekibini kur; her alıştırma çözüşünde ekibinin ortak hedefine XP kazandır.
            </p>
            <form onSubmit={handleCreateTeam} className="space-y-2.5">
              <input
                required
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                placeholder="Ekip (Nebula) Adı..."
                className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
              />
              <input
                value={newTeamMotto}
                onChange={(e) => setNewTeamMotto(e.target.value)}
                placeholder="Ekip sloganı..."
                className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
              />
              <button
                type="submit"
                disabled={Boolean(myTeam)}
                className="w-full py-2.5 rounded-xl orv-btn-primary text-xs font-semibold text-white cursor-pointer disabled:opacity-40"
              >
                {myTeam ? 'Zaten Bir Ekiptesiniz' : 'Nebula Kur'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SEKME 5: KAPIŞMA (DÜELLO & EKİP SAVAŞI ARENASI) */}
      {tab === 'duels' && selectedChannelId && (
        <div className="grid lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2 space-y-4">
            {activeMatchDetail ? (
              <div className="orv-window rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <span className="orv-badge text-amber-300">
                      [ {activeMatchDetail.match.match_type === 'team' ? 'Ekip Kapışması' : '1v1 Düello'} ]
                    </span>
                    <h3 className="text-base font-bold text-white mt-0.5">
                      {activeMatchDetail.match.challenger_name} vs {activeMatchDetail.match.opponent_name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveMatchDetail(null)}
                    className="px-3 py-1 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer"
                  >
                    Listeye Dön
                  </button>
                </div>

                {!matchResult ? (
                  <div className="space-y-4">
                    {activeMatchDetail.questions.map((q, qIdx) => (
                      <div key={q.id} className="p-4 rounded-xl bg-slate-950/75 border border-sky-500/25 space-y-2.5">
                        <div className="text-xs font-semibold text-sky-300">
                          Soru {qIdx + 1} / {activeMatchDetail.questions.length}
                        </div>
                        <p className="text-sm text-white">{q.question_text}</p>
                        <div className="grid sm:grid-cols-2 gap-2">
                          {q.options.map((opt, oIdx) => (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => setMatchAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                              className={`p-2.5 rounded-xl border text-left text-xs cursor-pointer ${
                                matchAnswers[qIdx] === oIdx
                                  ? 'bg-sky-500/25 border-sky-400 text-white'
                                  : 'bg-slate-900/70 border-slate-800 text-slate-300'
                              }`}
                            >
                              <strong>{String.fromCharCode(65 + oIdx)})</strong> {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={handleSubmitMatch}
                      className="w-full py-3 rounded-xl orv-btn-gold text-sm font-semibold text-white cursor-pointer"
                    >
                      Kapışma Yanıtlarını Gönder
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-400/40 text-sm text-emerald-100">
                      <strong>Skorunuz: {matchResult.score} / {matchResult.total_questions}</strong> ·
                      Kazanılan: +{matchResult.rewards.coins_earned} Jeton, +{matchResult.rewards.xp_earned} XP
                      <div className="text-xs text-emerald-200/80 mt-1">
                        (Pedagojik ilke: Kaybetseniz bile katılım ve öğrenme XP&apos;si kazanırsınız; puan silinmez.)
                      </div>
                    </div>
                    {matchResult.feedback.map((fb, idx) => (
                      <div
                        key={fb.question_id}
                        className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                          fb.is_correct
                            ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-100'
                            : 'bg-sky-950/50 border-sky-400/40 text-sky-100'
                        }`}
                      >
                        <div className="font-bold">
                          Soru {idx + 1}: {fb.is_correct ? 'Doğru ✓' : `Doğru Şık ${String.fromCharCode(65 + fb.correct_index)}`}
                        </div>
                        <p className="opacity-90">{fb.explanation}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="orv-window rounded-2xl p-4 text-xs text-sky-200">
                  <strong>İsteğe Bağlı Kapışma Arenası:</strong> Kapışmalar yalnızca Dokkaebi tarafından onaylanmış soruları kullanır.
                  Ana öğrenme ilerlemesi rekabete bağlı değildir; kapışma sonunda tüm soruların açıklamaları gösterilir.
                </div>
                {matches.length === 0 ? (
                  <div className="orv-window rounded-2xl p-8 text-center text-slate-400 text-sm">
                    Bu kanalda henüz aktif bir kapışma yok. Sağ taraftan yeni bir kapışma başlatabilirsiniz!
                  </div>
                ) : (
                  matches.map((m) => (
                    <div
                      key={m.id}
                      className="orv-window rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-[11px] text-amber-300 font-semibold uppercase">
                          {m.match_type === 'team' ? 'Ekip Savaşı' : '1v1 Düello'} ·{' '}
                          {m.status === 'completed' ? 'Tamamlandı' : 'Aktif'}
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5">
                          {m.challenger_name} ({m.challenger_score}) vs {m.opponent_name} ({m.opponent_score})
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openMatch(m.id)}
                        className="px-3.5 py-1.5 rounded-xl orv-btn-primary text-xs font-semibold text-white cursor-pointer"
                      >
                        {m.status === 'completed' ? 'Sonucu Gör' : 'Kapışmaya Gir'}
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Sağ: Yeni Kapışma Başlat */}
          <div className="orv-window rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
              <Swords className="w-4 h-4" /> Yeni Kapışma Başlat
            </h3>
            <form onSubmit={handleCreateMatch} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMatchType('1v1');
                    setOpponentId(0);
                  }}
                  className={`py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                    matchType === '1v1'
                      ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  1v1 Düello
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMatchType('team');
                    setOpponentId(0);
                  }}
                  className={`py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                    matchType === 'team'
                      ? 'bg-indigo-500/25 border-indigo-400 text-indigo-100'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  Ekip vs Ekip
                </button>
              </div>

              <div>
                <label className="block text-xs text-sky-200 mb-1">
                  {matchType === '1v1' ? 'Rakip Cisimleşen' : 'Rakip Ekip (Nebula)'}
                </label>
                <select
                  value={opponentId}
                  onChange={(e) => setOpponentId(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-sky-500/30 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value={0}>Seçiniz...</option>
                  {matchType === '1v1'
                    ? members
                        .filter((m) => m.id !== user.id)
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.display_name} (Lv.{m.level})
                          </option>
                        ))
                    : teams
                        .filter((t) => !t.is_member)
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.team_xp} XP)
                          </option>
                        ))}
                </select>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl orv-btn-gold text-xs font-semibold text-white cursor-pointer"
              >
                Meydan Oku (3 Onaylı Soru)
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
