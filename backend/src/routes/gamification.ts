import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database';
import { requireAuth, type AuthRequest } from '../middleware/auth';
import {
  awardUserProgress,
  evaluateAndUnlockStories,
  getActiveBonuses,
} from '../services/gamificationService';
import { wsHub } from '../services/wsHub';
import { getAllConstellations, getUserConstellations } from '../services/constellationNlp';

const router = Router();
router.use(requireAuth);

// --- STORIES (HİKAYELER / BONUSLU ROZETLER) ---
router.get('/stories', (req: AuthRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT s.*,
             CASE WHEN us.user_id IS NOT NULL THEN 1 ELSE 0 END AS unlocked,
             COALESCE(us.equipped, 0) AS equipped,
             us.unlocked_at
      FROM stories s
      LEFT JOIN user_stories us ON us.story_id = s.id AND us.user_id = ?
      ORDER BY unlocked DESC, s.id ASC
      `
    )
    .all(req.user!.id);

  const bonuses = getActiveBonuses(db, req.user!.id);
  res.json({ stories: rows, active_bonuses: bonuses, max_equipped: 3 });
});

router.post('/stories/:storyId/toggle-equip', (req: AuthRequest, res) => {
  const storyId = Number(req.params.storyId);
  const db = getDb();

  const owned = db
    .prepare('SELECT equipped FROM user_stories WHERE user_id = ? AND story_id = ?')
    .get(req.user!.id, storyId) as { equipped: number } | undefined;

  if (!owned) {
    res.status(403).json({ error: 'Bu Hikaye henüz kazanılmadı.' });
    return;
  }

  if (owned.equipped === 1) {
    db.prepare('UPDATE user_stories SET equipped = 0 WHERE user_id = ? AND story_id = ?').run(
      req.user!.id,
      storyId
    );
  } else {
    const equippedCount = db
      .prepare('SELECT COUNT(*) AS cnt FROM user_stories WHERE user_id = ? AND equipped = 1')
      .get(req.user!.id) as { cnt: number };
    if (equippedCount.cnt >= 3) {
      res.status(400).json({ error: 'En fazla 3 Hikaye aynı anda kuşanılabilir. Önce birini çıkarın.' });
      return;
    }
    db.prepare('UPDATE user_stories SET equipped = 1 WHERE user_id = ? AND story_id = ?').run(
      req.user!.id,
      storyId
    );
  }

  const bonuses = getActiveBonuses(db, req.user!.id);
  res.json({ message: 'Hikaye kuşanma durumu güncellendi.', active_bonuses: bonuses });
});

// --- CONSTELLATIONS (NLP TABANLI TAKIMYILDIZLARI) ---
router.get('/constellations', (req: AuthRequest, res) => {
  const db = getDb();
  const channelId = req.query.channelId ? Number(req.query.channelId) : undefined;
  const constellations = getUserConstellations(db, req.user!.id, channelId);
  res.json({
    algorithm: 'Türkçe Kök Bulma + TF-IDF + Kosinüs Benzerliği + Davranışsal Sinyal',
    constellations,
  });
});

router.post('/constellations/:code/sponsor', (req: AuthRequest, res) => {
  const code = String(req.params.code);
  const db = getDb();

  const aff = db
    .prepare('SELECT affinity_score FROM constellation_affinities WHERE user_id = ? AND constellation_code = ?')
    .get(req.user!.id, code) as { affinity_score: number } | undefined;

  if (!aff || aff.affinity_score < 15) {
    res.status(400).json({
      error: 'Bu Takımyıldızını Ana Sponsor seçmek için en az 15 Yakınlık (Affinity) puanına ulaşmalısınız.',
    });
    return;
  }

  db.prepare('UPDATE constellation_affinities SET is_primary_sponsor = 0 WHERE user_id = ?').run(req.user!.id);
  db.prepare(
    'UPDATE constellation_affinities SET is_primary_sponsor = 1 WHERE user_id = ? AND constellation_code = ?'
  ).run(req.user!.id, code);

  const constellations = getUserConstellations(db, req.user!.id);
  res.json({
    message: 'Ana Sponsor Takımyıldızınız güncellendi!',
    constellations,
  });
});

// --- SENARYO ARASI SPONSOR SEÇİMİ & YILDIZ MÜHRÜ (ASTRAL SEAL) SÖZLEŞMELERİ ---
router.get('/channels/:channelId/sponsor-ceremony', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  const db = getDb();

  const activeEvent = db
    .prepare(
      `SELECT se.*, t.title AS after_topic_title
       FROM sponsor_events se
       LEFT JOIN topics t ON t.id = se.after_topic_id
       WHERE se.channel_id = ? AND se.is_active = 1
       ORDER BY se.id DESC LIMIT 1`
    )
    .get(channelId) as
    | {
        id: number;
        title: string;
        description: string;
        min_attempts_required: number;
        after_topic_title: string | null;
      }
    | undefined;

  const attemptCountRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM attempts WHERE user_id = ? AND channel_id = ?')
    .get(req.user!.id, channelId) as { cnt: number };

  const contracts = db
    .prepare('SELECT * FROM sponsor_contracts WHERE user_id = ? AND channel_id = ? ORDER BY id DESC')
    .all(req.user!.id, channelId) as Array<Record<string, unknown>>;

  const constellations = getUserConstellations(db, req.user!.id, channelId);
  const eligible = Boolean(
    activeEvent && attemptCountRow.cnt >= activeEvent.min_attempts_required
  );

  res.json({
    active_event: activeEvent || null,
    student_attempts: attemptCountRow.cnt,
    eligible,
    contracts: contracts.map((c) => ({
      ...c,
      mission_keywords: JSON.parse(String(c.mission_keywords_json || '[]')),
    })),
    constellation_offers: constellations,
  });
});

router.post('/channels/:channelId/sponsor-contracts', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  const constellationCode = String(req.body?.constellation_code || '').trim();
  const db = getDb();

  const activeEvent = db
    .prepare(
      `SELECT * FROM sponsor_events WHERE channel_id = ? AND is_active = 1 ORDER BY id DESC LIMIT 1`
    )
    .get(channelId) as { id: number; min_attempts_required: number } | undefined;

  if (!activeEvent) {
    res.status(400).json({
      error: 'Bu kanalda şu an aktif bir Sponsor Seçimi Senaryosu bulunmuyor. Akış Muhafızının açmasını bekleyin.',
    });
    return;
  }

  const attemptCountRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM attempts WHERE user_id = ? AND channel_id = ?')
    .get(req.user!.id, channelId) as { cnt: number };

  if (attemptCountRow.cnt < activeEvent.min_attempts_required) {
    res.status(400).json({
      error: `Sponsor seçimi için bu kanalda en az ${activeEvent.min_attempts_required} alıştırma çözmelisiniz (mevcut: ${attemptCountRow.cnt}).`,
    });
    return;
  }

  const profile = getAllConstellations(db, channelId).find((c) => c.code === constellationCode);
  if (!profile) {
    res.status(404).json({ error: 'Seçilen Takımyıldızı bulunamadı.' });
    return;
  }

  // Öğrencinin NLP eşleşen anahtar kelimelerini çekip kişiselleştirilmiş ek görev açıklaması oluştur
  const affRow = db
    .prepare('SELECT matched_keywords_json FROM constellation_affinities WHERE user_id = ? AND constellation_code = ?')
    .get(req.user!.id, profile.code) as { matched_keywords_json: string } | undefined;
  const matched = affRow ? (JSON.parse(affRow.matched_keywords_json) as string[]) : [];
  const focusKeywords = matched.length > 0 ? matched.slice(0, 3) : profile.seal.domain_keywords.slice(0, 3);

  const personalizedDesc = `${profile.seal.mission_template} (NLP Odak Kavramları: ${focusKeywords.map((k) => `#${k}`).join(', ')})`;

  const existing = db
    .prepare('SELECT id, status FROM sponsor_contracts WHERE user_id = ? AND channel_id = ? AND constellation_code = ?')
    .get(req.user!.id, channelId, profile.code) as { id: number; status: string } | undefined;

  if (existing) {
    res.status(409).json({ error: 'Bu Takımyıldızı ile sözleşmeniz zaten mevcut.' });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO sponsor_contracts (
        user_id, channel_id, event_id, constellation_code,
        seal_code, seal_name, seal_effect_type, seal_effect_value, seal_description,
        mission_title, mission_description, mission_keywords_json,
        target_count, current_progress, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'active_mission')`
    )
    .run(
      req.user!.id,
      channelId,
      activeEvent.id,
      profile.code,
      profile.seal.seal_code,
      profile.seal.seal_name,
      profile.seal.seal_effect_type,
      profile.seal.seal_effect_value,
      profile.seal.seal_description,
      profile.seal.mission_title,
      personalizedDesc,
      JSON.stringify(focusKeywords),
      profile.seal.target_count
    );

  // Ana sponsor olarak da işaretle
  db.prepare(
    `INSERT INTO constellation_affinities (user_id, constellation_code, affinity_score, coins_sponsored, is_primary_sponsor, last_message)
     VALUES (?, ?, 15, 0, 1, ?)
     ON CONFLICT(user_id, constellation_code) DO UPDATE SET is_primary_sponsor = 1`
  ).run(req.user!.id, profile.code, `[${profile.name}] ile Sponsorluk Sözleşmesi imzalandı!`);

  db.prepare(
    'UPDATE constellation_affinities SET is_primary_sponsor = 0 WHERE user_id = ? AND constellation_code != ?'
  ).run(req.user!.id, profile.code);

  const contract = db.prepare('SELECT * FROM sponsor_contracts WHERE id = ?').get(Number(info.lastInsertRowid));
  wsHub.broadcast({
    type: 'SYSTEM_NOTICE',
    channelId,
    title: 'Sponsorluk Sözleşmesi İmzalandı!',
    message: `${req.user!.display_name}, [${profile.name}] ile sözleşme imzaladı ve [${profile.seal.seal_name}] için Ek Görev aldı!`,
  });

  res.status(201).json({
    message: `[${profile.name}] ile sözleşme imzalandı! Ek görevi tamamladığında [${profile.seal.seal_name}] açılacak.`,
    contract,
  });
});

// --- TEAMS (EKİP / NEBULA) ---
const CreateTeamSchema = z.object({
  name: z.string().min(2).max(50),
  motto: z.string().max(140).optional().default('Yıldız Akışında Birlikte İlerleriz'),
});

router.get('/channels/:channelId/teams', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  const db = getDb();

  const teams = db
    .prepare(
      `
      SELECT t.*, u.display_name AS leader_name
      FROM teams t
      JOIN users u ON u.id = t.leader_id
      WHERE t.channel_id = ?
      ORDER BY t.team_xp DESC, t.id ASC
      `
    )
    .all(channelId) as Array<{ id: number; team_xp: number }>;

  const memberStmt = db.prepare(
    `
    SELECT u.id, u.username, u.display_name, u.level, u.xp
    FROM team_members tm
    JOIN users u ON u.id = tm.user_id
    WHERE tm.team_id = ?
    `
  );

  const enriched = teams.map((t) => {
    const members = memberStmt.all(t.id) as Array<{ id: number }>;
    return {
      ...t,
      members,
      is_member: members.some((m) => m.id === req.user!.id),
      cooperative_goal: {
        target_xp: 300,
        current_xp: t.team_xp,
        progress_percent: Math.min(100, Math.round((t.team_xp / 300) * 100)),
        description: 'Ortak Nebula Hedefi: Kanal senaryolarında birlikte 300 Ekip XP toplayın!',
      },
    };
  });

  res.json({ teams: enriched });
});

router.post('/channels/:channelId/teams', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  const parsed = CreateTeamSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Ekip adı en az 2 karakter olmalıdır.' });
    return;
  }

  const db = getDb();
  const alreadyInTeam = db
    .prepare(
      `SELECT tm.team_id FROM team_members tm JOIN teams t ON t.id = tm.team_id WHERE tm.user_id = ? AND t.channel_id = ?`
    )
    .get(req.user!.id, channelId);
  if (alreadyInTeam) {
    res.status(400).json({ error: 'Bu kanalda zaten bir ekibe üyesiniz. Yeni ekip kurmak için önce ayrılın.' });
    return;
  }

  try {
    const result = db
      .prepare('INSERT INTO teams (channel_id, name, motto, leader_id) VALUES (?, ?, ?, ?)')
      .run(channelId, parsed.data.name.trim(), parsed.data.motto.trim(), req.user!.id);
    const teamId = Number(result.lastInsertRowid);
    db.prepare('INSERT INTO team_members (team_id, user_id) VALUES (?, ?)').run(teamId, req.user!.id);

    const unlocked = evaluateAndUnlockStories(db, req.user!.id, channelId);
    wsHub.broadcast({
      type: 'TEAM_UPDATE',
      channelId,
      title: `Yeni Nebula Kuruldu: ${parsed.data.name}`,
      message: `${req.user!.display_name} yeni bir ekip kurdu.`,
    });

    const team = db.prepare('SELECT * FROM teams WHERE id = ?').get(teamId);
    res.status(201).json({ team, newly_unlocked_stories: unlocked });
  } catch {
    res.status(409).json({ error: 'Bu kanalda aynı isimde bir ekip zaten mevcut.' });
  }
});

router.post('/teams/:teamId/join', (req: AuthRequest, res) => {
  const teamId = Number(req.params.teamId);
  const db = getDb();
  const team = db.prepare('SELECT * FROM teams WHERE id = ?').get(teamId) as
    | { id: number; channel_id: number; name: string }
    | undefined;
  if (!team) {
    res.status(404).json({ error: 'Ekip bulunamadı.' });
    return;
  }

  const existing = db
    .prepare(
      `SELECT tm.team_id FROM team_members tm JOIN teams t ON t.id = tm.team_id WHERE tm.user_id = ? AND t.channel_id = ?`
    )
    .get(req.user!.id, team.channel_id);
  if (existing) {
    res.status(400).json({ error: 'Bu kanalda zaten bir ekiptesiniz.' });
    return;
  }

  db.prepare('INSERT OR IGNORE INTO team_members (team_id, user_id) VALUES (?, ?)').run(
    teamId,
    req.user!.id
  );
  const unlocked = evaluateAndUnlockStories(db, req.user!.id, team.channel_id);
  res.json({ message: `"${team.name}" ekibine katıldınız.`, newly_unlocked_stories: unlocked });
});

router.post('/teams/:teamId/leave', (req: AuthRequest, res) => {
  const teamId = Number(req.params.teamId);
  const db = getDb();
  db.prepare('DELETE FROM team_members WHERE team_id = ? AND user_id = ?').run(teamId, req.user!.id);
  res.json({ message: 'Ekipten ayrıldınız.' });
});

// --- MATCHES / DUELS (KAPIŞMA - 1v1 & EKİP VS EKİP) ---
const CreateMatchSchema = z.object({
  match_type: z.enum(['1v1', 'team']),
  opponent_id: z.number().int().positive(),
  topic_id: z.number().int().positive().nullable().optional(),
  question_count: z.number().int().min(3).max(5).default(3),
});

router.get('/channels/:channelId/matches', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  const db = getDb();

  const matches = db
    .prepare('SELECT * FROM matches WHERE channel_id = ? ORDER BY id DESC LIMIT 20')
    .all(channelId) as Array<Record<string, unknown>>;

  const formatted = matches.map((m) => ({
    ...m,
    question_ids: JSON.parse(String(m.question_ids_json)),
    challenger_answers: JSON.parse(String(m.challenger_answers_json)),
    opponent_answers: JSON.parse(String(m.opponent_answers_json)),
  }));

  res.json({ matches: formatted });
});

router.post('/channels/:channelId/matches', (req: AuthRequest, res) => {
  const channelId = Number(req.params.channelId);
  const parsed = CreateMatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz kapışma parametreleri.' });
    return;
  }

  const db = getDb();
  // Yalnızca ONAYLI şıklı/doğru-yanlış sorular kapışmaya girebilir!
  const pool = db
    .prepare(
      `SELECT id FROM questions WHERE channel_id = ? AND status = 'approved' AND answer_format IN ('mcq', 'true_false') ${
        parsed.data.topic_id ? 'AND topic_id = ?' : ''
      } ORDER BY RANDOM() LIMIT ?`
    )
    .all(
      ...(parsed.data.topic_id
        ? [channelId, parsed.data.topic_id, parsed.data.question_count]
        : [channelId, parsed.data.question_count])
    ) as Array<{ id: number }>;

  if (pool.length < 3) {
    res.status(400).json({ error: 'Kapışma başlatmak için bu kapsamda en az 3 onaylı soru gereklidir.' });
    return;
  }

  let challengerId = req.user!.id;
  let challengerName = req.user!.display_name;
  let opponentId = parsed.data.opponent_id;
  let opponentName = '';

  if (parsed.data.match_type === '1v1') {
    if (opponentId === req.user!.id) {
      res.status(400).json({ error: 'Kendinizle kapışma başlatamazsınız.' });
      return;
    }
    const opp = db.prepare('SELECT id, display_name FROM users WHERE id = ?').get(opponentId) as
      | { id: number; display_name: string }
      | undefined;
    if (!opp) {
      res.status(404).json({ error: 'Rakip cisimleşen bulunamadı.' });
      return;
    }
    opponentName = opp.display_name;
  } else {
    const myTeam = db
      .prepare(
        `SELECT t.id, t.name FROM teams t JOIN team_members tm ON tm.team_id = t.id WHERE tm.user_id = ? AND t.channel_id = ?`
      )
      .get(req.user!.id, channelId) as { id: number; name: string } | undefined;
    if (!myTeam) {
      res.status(400).json({ error: 'Ekip kapışması için önce bir ekibe katılmalısınız.' });
      return;
    }
    if (myTeam.id === opponentId) {
      res.status(400).json({ error: 'Kendi ekibinize meydan okuyamazsınız.' });
      return;
    }
    const oppTeam = db.prepare('SELECT id, name FROM teams WHERE id = ? AND channel_id = ?').get(opponentId, channelId) as
      | { id: number; name: string }
      | undefined;
    if (!oppTeam) {
      res.status(404).json({ error: 'Rakip ekip bulunamadı.' });
      return;
    }
    challengerId = myTeam.id;
    challengerName = myTeam.name;
    opponentName = oppTeam.name;
  }

  const questionIds = pool.map((p) => p.id);
  const result = db
    .prepare(
      `INSERT INTO matches (
        channel_id, match_type, topic_id, challenger_id, opponent_id,
        challenger_name, opponent_name, question_ids_json, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`
    )
    .run(
      channelId,
      parsed.data.match_type,
      parsed.data.topic_id ?? null,
      challengerId,
      opponentId,
      challengerName,
      opponentName,
      JSON.stringify(questionIds)
    );

  const matchId = Number(result.lastInsertRowid);
  wsHub.broadcast({
    type: 'MATCH_UPDATE',
    channelId,
    title: `Yeni Kapışma Başladı!`,
    message: `${challengerName} vs ${opponentName} (${parsed.data.match_type === 'team' ? 'Ekip Savaşı' : '1v1 Düello'})`,
  });

  const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
  res.status(201).json({ match });
});

router.get('/matches/:matchId', (req: AuthRequest, res) => {
  const matchId = Number(req.params.matchId);
  const db = getDb();
  const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId) as
    | Record<string, unknown>
    | undefined;
  if (!match) {
    res.status(404).json({ error: 'Kapışma bulunamadı.' });
    return;
  }

  const questionIds = JSON.parse(String(match.question_ids_json)) as number[];
  const qStmt = db.prepare(
    `SELECT id, question_text, options_json, question_type, difficulty, correct_index, explanation FROM questions WHERE id = ?`
  );
  const isCompleted = match.status === 'completed';

  const questions = questionIds.map((qid) => {
    const q = qStmt.get(qid) as Record<string, unknown>;
    return {
      id: q.id,
      question_text: q.question_text,
      options: JSON.parse(String(q.options_json)),
      question_type: q.question_type,
      difficulty: q.difficulty,
      ...(isCompleted ? { correct_index: q.correct_index, explanation: q.explanation } : {}),
    };
  });

  res.json({
    match: {
      ...match,
      question_ids: questionIds,
      challenger_answers: JSON.parse(String(match.challenger_answers_json)),
      opponent_answers: JSON.parse(String(match.opponent_answers_json)),
    },
    questions,
  });
});

const MatchSubmitSchema = z.object({
  answers: z.array(z.number().int().min(0).max(3)).min(1),
});

router.post('/matches/:matchId/submit', (req: AuthRequest, res) => {
  const matchId = Number(req.params.matchId);
  const parsed = MatchSubmitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz kapışma yanıtları.' });
    return;
  }

  const db = getDb();
  const match = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId) as
    | {
        id: number;
        channel_id: number;
        match_type: '1v1' | 'team';
        challenger_id: number;
        opponent_id: number;
        challenger_score: number;
        opponent_score: number;
        challenger_answers_json: string;
        opponent_answers_json: string;
        question_ids_json: string;
        status: string;
      }
    | undefined;

  if (!match) {
    res.status(404).json({ error: 'Kapışma bulunamadı.' });
    return;
  }
  if (match.status === 'completed') {
    res.status(400).json({ error: 'Bu kapışma zaten tamamlandı.' });
    return;
  }

  let side: 'challenger' | 'opponent' | null = null;
  if (match.match_type === '1v1') {
    if (req.user!.id === match.challenger_id) side = 'challenger';
    else if (req.user!.id === match.opponent_id) side = 'opponent';
  } else {
    const myTeams = db
      .prepare('SELECT team_id FROM team_members WHERE user_id = ?')
      .all(req.user!.id) as Array<{ team_id: number }>;
    const ids = new Set(myTeams.map((t) => t.team_id));
    if (ids.has(match.challenger_id)) side = 'challenger';
    else if (ids.has(match.opponent_id)) side = 'opponent';
  }

  if (!side) {
    res.status(403).json({ error: 'Bu kapışmanın katılımcısı değilsiniz.' });
    return;
  }

  const questionIds = JSON.parse(match.question_ids_json) as number[];
  const qStmt = db.prepare('SELECT * FROM questions WHERE id = ?');
  let score = 0;
  const feedback: Array<{
    question_id: number;
    selected_index: number;
    correct_index: number;
    is_correct: boolean;
    explanation: string;
  }> = [];

  questionIds.forEach((qid, idx) => {
    const q = qStmt.get(qid) as {
      id: number;
      topic_id: number;
      outcome_id: number;
      correct_index: number;
      explanation: string;
    };
    const sel = parsed.data.answers[idx] ?? -1;
    const isCorrect = sel === q.correct_index;
    if (isCorrect) score++;

    feedback.push({
      question_id: q.id,
      selected_index: sel,
      correct_index: q.correct_index,
      is_correct: isCorrect,
      explanation: q.explanation,
    });

    // Kapışma yanıtlarını da öğrenme kaydına işle (duel context)
    if (sel >= 0) {
      db.prepare(
        `INSERT INTO attempts (
          user_id, channel_id, topic_id, outcome_id, question_id,
          selected_index, is_correct, is_repeat_question, used_hint,
          response_time_ms, coins_earned, xp_earned, source_context
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 4000, ?, ?, 'duel')`
      ).run(
        req.user!.id,
        match.channel_id,
        q.topic_id,
        q.outcome_id,
        q.id,
        sel,
        isCorrect ? 1 : 0,
        isCorrect ? 10 : 0,
        isCorrect ? 12 : 3
      );
    }
  });

  const cAnswers = side === 'challenger' ? parsed.data.answers : JSON.parse(match.challenger_answers_json);
  const oAnswers = side === 'opponent' ? parsed.data.answers : JSON.parse(match.opponent_answers_json);
  const cScore = side === 'challenger' ? score : match.challenger_score;
  const oScore = side === 'opponent' ? score : match.opponent_score;

  const bothSubmitted = cAnswers.length > 0 && oAnswers.length > 0;
  let newStatus = match.status;
  let winnerSide: 'challenger' | 'opponent' | 'draw' | null = null;

  if (bothSubmitted) {
    newStatus = 'completed';
    if (cScore > oScore) winnerSide = 'challenger';
    else if (oScore > cScore) winnerSide = 'opponent';
    else winnerSide = 'draw';
  }

  db.prepare(
    `UPDATE matches SET
      challenger_score = ?, opponent_score = ?,
      challenger_answers_json = ?, opponent_answers_json = ?,
      status = ?, winner_side = ?,
      completed_at = CASE WHEN ? = 'completed' THEN datetime('now') ELSE completed_at END
     WHERE id = ?`
  ).run(
    cScore,
    oScore,
    JSON.stringify(cAnswers),
    JSON.stringify(oAnswers),
    newStatus,
    winnerSide,
    newStatus,
    matchId
  );

  // Pedagojik denge: Kaybeden de katılım ve öğrenme XP'si alır, ceza yok!
  const bonuses = getActiveBonuses(db, req.user!.id);
  const coinsEarned = Math.round((score * 10 + 10) * bonuses.coinMultiplier);
  const xpEarned = Math.round((score * 12 + 15) * bonuses.xpMultiplier);
  awardUserProgress(db, req.user!.id, coinsEarned, xpEarned);

  if (match.match_type === 'team') {
    const teamId = side === 'challenger' ? match.challenger_id : match.opponent_id;
    db.prepare('UPDATE teams SET team_xp = team_xp + ? WHERE id = ?').run(
      Math.round(xpEarned * bonuses.teamXpMultiplier),
      teamId
    );
  }

  const newlyUnlockedStories = evaluateAndUnlockStories(db, req.user!.id, match.channel_id);

  if (bothSubmitted) {
    wsHub.broadcast({
      type: 'MATCH_UPDATE',
      channelId: match.channel_id,
      title: 'Kapışma Tamamlandı!',
      message: `Skor: ${cScore} - ${oScore}`,
    });
  }

  res.json({
    side,
    score,
    total_questions: questionIds.length,
    match_status: newStatus,
    winner_side: winnerSide,
    feedback,
    rewards: { coins_earned: coinsEarned, xp_earned: xpEarned },
    newly_unlocked_stories: newlyUnlockedStories,
  });
});

export default router;
