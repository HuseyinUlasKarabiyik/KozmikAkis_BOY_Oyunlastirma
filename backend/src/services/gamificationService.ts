import { DatabaseSync } from 'node:sqlite';
import { computeOutcomeMastery } from './adaptiveEngine';

export interface ActiveBonuses {
  coinMultiplier: number;
  xpMultiplier: number;
  hintDiscountRatio: number;
  retryShieldXp: number;
  teamXpMultiplier: number;
  equippedStories: Array<{
    id: number;
    code: string;
    name: string;
    grade: string;
    bonus_type: string;
    bonus_value: number;
  }>;
  unlockedSeals: Array<{
    seal_code: string;
    seal_name: string;
    constellation_code: string;
    seal_effect_type: string;
    seal_effect_value: number;
    seal_description: string;
  }>;
}

export interface UnlockedStoryInfo {
  id: number;
  code: string;
  name: string;
  grade: string;
  description: string;
  bonus_type: string;
  bonus_value: number;
}

export function getActiveBonuses(db: DatabaseSync, userId: number): ActiveBonuses {
  const equipped = db
    .prepare(
      `
      SELECT s.id, s.code, s.name, s.grade, s.bonus_type, s.bonus_value
      FROM user_stories us
      JOIN stories s ON s.id = us.story_id
      WHERE us.user_id = ? AND us.equipped = 1
      `
    )
    .all(userId) as Array<{
      id: number;
      code: string;
      name: string;
      grade: string;
      bonus_type: string;
      bonus_value: number;
    }>;

  let coinMultiplier = 1;
  let xpMultiplier = 1;
  let hintDiscountRatio = 0;
  let retryShieldXp = 0;
  let teamXpMultiplier = 1;

  for (const s of equipped) {
    if (s.bonus_type === 'coin_boost') coinMultiplier += s.bonus_value;
    if (s.bonus_type === 'xp_boost') xpMultiplier += s.bonus_value;
    if (s.bonus_type === 'hint_discount') hintDiscountRatio = Math.min(0.8, hintDiscountRatio + s.bonus_value);
    if (s.bonus_type === 'retry_shield') retryShieldXp += Math.round(s.bonus_value);
    if (s.bonus_type === 'team_boost') teamXpMultiplier += s.bonus_value;
  }

  // Kazanılmış Yıldız Mühürlerinin (Astral Seals) etkilerini de ekle
  const unlockedSeals = db
    .prepare(
      `SELECT seal_code, seal_name, constellation_code, seal_effect_type, seal_effect_value, seal_description
       FROM sponsor_contracts
       WHERE user_id = ? AND status = 'seal_unlocked'`
    )
    .all(userId) as Array<{
      seal_code: string;
      seal_name: string;
      constellation_code: string;
      seal_effect_type: string;
      seal_effect_value: number;
      seal_description: string;
    }>;

  for (const seal of unlockedSeals) {
    if (seal.seal_effect_type === 'coin_boost') coinMultiplier += seal.seal_effect_value;
    if (seal.seal_effect_type === 'xp_boost') xpMultiplier += seal.seal_effect_value;
    if (seal.seal_effect_type === 'hint_discount')
      hintDiscountRatio = Math.min(0.85, hintDiscountRatio + seal.seal_effect_value);
    if (seal.seal_effect_type === 'retry_shield') retryShieldXp += Math.round(seal.seal_effect_value);
    if (seal.seal_effect_type === 'team_boost') teamXpMultiplier += seal.seal_effect_value;
  }

  return {
    coinMultiplier,
    xpMultiplier,
    hintDiscountRatio,
    retryShieldXp,
    teamXpMultiplier,
    equippedStories: equipped,
    unlockedSeals,
  };
}

export interface UnlockedSealNotice {
  constellation_code: string;
  seal_code: string;
  seal_name: string;
  seal_description: string;
}

export function advanceSponsorMissions(
  db: DatabaseSync,
  userId: number,
  channelId: number,
  isCorrect: boolean
): UnlockedSealNotice[] {
  const activeContracts = db
    .prepare(
      `SELECT * FROM sponsor_contracts
       WHERE user_id = ? AND channel_id = ? AND status = 'active_mission'`
    )
    .all(userId, channelId) as Array<{
      id: number;
      constellation_code: string;
      seal_code: string;
      seal_name: string;
      seal_description: string;
      target_count: number;
      current_progress: number;
    }>;

  const newlyUnlocked: UnlockedSealNotice[] = [];

  for (const c of activeContracts) {
    // Yılmazlık Kalkanı yanlış denemede bile ilerler; diğerleri doğru yanıtta ilerler
    const shouldAdvance = isCorrect || c.constellation_code === 'RESILIENT_SHIELD';
    if (!shouldAdvance) continue;

    const nextProgress = Math.min(c.target_count, c.current_progress + 1);
    const completed = nextProgress >= c.target_count;

    if (completed) {
      db.prepare(
        `UPDATE sponsor_contracts
         SET current_progress = ?, status = 'seal_unlocked', unlocked_at = datetime('now')
         WHERE id = ?`
      ).run(nextProgress, c.id);

      newlyUnlocked.push({
        constellation_code: c.constellation_code,
        seal_code: c.seal_code,
        seal_name: c.seal_name,
        seal_description: c.seal_description,
      });
    } else {
      db.prepare('UPDATE sponsor_contracts SET current_progress = ? WHERE id = ?').run(
        nextProgress,
        c.id
      );
    }
  }

  return newlyUnlocked;
}

export function calculateLevel(xp: number): number {
  return Math.max(1, Math.floor(xp / 100) + 1);
}

export function awardUserProgress(
  db: DatabaseSync,
  userId: number,
  coinsDelta: number,
  xpDelta: number
): { coins: number; xp: number; level: number } {
  const current = db
    .prepare('SELECT coins, xp FROM users WHERE id = ?')
    .get(userId) as { coins: number; xp: number };

  const newCoins = Math.max(0, current.coins + coinsDelta);
  const newXp = Math.max(0, current.xp + xpDelta);
  const newLevel = calculateLevel(newXp);

  db.prepare('UPDATE users SET coins = ?, xp = ?, level = ? WHERE id = ?').run(
    newCoins,
    newXp,
    newLevel,
    userId
  );

  return { coins: newCoins, xp: newXp, level: newLevel };
}

/**
 * Kullanıcının yeni Hikayeler (bonuslu rozetler) kazanıp kazanmadığını kontrol eder.
 * Pedagojik tasarım:
 * - Sadece ezber veya hız değil; hatadan sonra toparlanma, farklı sorularda ustalaşma,
 *   senaryo yorumlama ve ekip işbirliği gibi sağlıklı öğrenme davranışlarını ödüllendirir.
 */
export function evaluateAndUnlockStories(
  db: DatabaseSync,
  userId: number,
  channelId: number
): UnlockedStoryInfo[] {
  const existingRows = db
    .prepare('SELECT story_id FROM user_stories WHERE user_id = ?')
    .all(userId) as Array<{ story_id: number }>;
  const ownedIds = new Set(existingRows.map((r) => r.story_id));

  const allStories = db.prepare('SELECT * FROM stories').all() as Array<{
    id: number;
    code: string;
    name: string;
    grade: string;
    description: string;
    bonus_type: string;
    bonus_value: number;
  }>;

  const attempts = db
    .prepare(
      `
      SELECT a.*, q.question_type
      FROM attempts a
      JOIN questions q ON q.id = a.question_id
      WHERE a.user_id = ?
      ORDER BY a.id ASC
      `
    )
    .all(userId) as Array<{
      id: number;
      outcome_id: number;
      question_id: number;
      is_correct: number;
      is_repeat_question: number;
      question_type: string;
    }>;

  const mastery = computeOutcomeMastery(db, userId, channelId);
  const masteredCount = mastery.filter((m) => m.status === 'mastered').length;

  const teamCountRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM team_members WHERE user_id = ?')
    .get(userId) as { cnt: number };

  const duelCountRow = db
    .prepare(
      `
      SELECT COUNT(*) AS cnt FROM matches
      WHERE status = 'completed'
        AND match_type = '1v1'
        AND (challenger_id = ? OR opponent_id = ?)
      `
    )
    .get(userId, userId) as { cnt: number };

  // Check resilience: had a wrong attempt on an outcome, then later answered a DIFFERENT question in that same outcome correctly
  let hasResilientRecovery = false;
  const wrongByOutcome = new Map<number, Set<number>>();
  for (const a of attempts) {
    if (a.is_correct === 0) {
      if (!wrongByOutcome.has(a.outcome_id)) wrongByOutcome.set(a.outcome_id, new Set());
      wrongByOutcome.get(a.outcome_id)!.add(a.question_id);
    } else if (a.is_correct === 1 && wrongByOutcome.has(a.outcome_id)) {
      const wrongQs = wrongByOutcome.get(a.outcome_id)!;
      if (!wrongQs.has(a.question_id)) {
        hasResilientRecovery = true;
      }
    }
  }

  const scenarioCorrectDistinct = new Set(
    attempts
      .filter((a) => a.is_correct === 1 && a.question_type === 'scenario')
      .map((a) => a.question_id)
  ).size;

  const totalDistinctCorrect = new Set(
    attempts.filter((a) => a.is_correct === 1).map((a) => a.question_id)
  ).size;

  const newlyUnlocked: UnlockedStoryInfo[] = [];
  const equippedCountRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM user_stories WHERE user_id = ? AND equipped = 1')
    .get(userId) as { cnt: number };
  let equippedCount = equippedCountRow.cnt;

  for (const story of allStories) {
    if (ownedIds.has(story.id)) continue;

    let unlocked = false;
    switch (story.code) {
      case 'FIRST_SPARK':
        unlocked = totalDistinctCorrect >= 1;
        break;
      case 'RESILIENT_INCARNATION':
        unlocked = hasResilientRecovery;
        break;
      case 'SCENARIO_ARCHITECT':
        unlocked = scenarioCorrectDistinct >= 3;
        break;
      case 'OUTCOME_SOVEREIGN':
        unlocked = masteredCount >= 1;
        break;
      case 'NEBULA_BOND':
        unlocked = teamCountRow.cnt >= 1;
        break;
      case 'STAR_STREAM_DUELIST':
        unlocked = duelCountRow.cnt >= 1;
        break;
      case 'OMNISCIENT_SCHOLAR':
        unlocked = masteredCount >= 3;
        break;
      default:
        break;
    }

    if (unlocked) {
      const autoEquip = equippedCount < 3 ? 1 : 0;
      if (autoEquip === 1) equippedCount++;
      db.prepare('INSERT OR IGNORE INTO user_stories (user_id, story_id, equipped) VALUES (?, ?, ?)').run(
        userId,
        story.id,
        autoEquip
      );
      newlyUnlocked.push({
        id: story.id,
        code: story.code,
        name: story.name,
        grade: story.grade,
        description: story.description,
        bonus_type: story.bonus_type,
        bonus_value: story.bonus_value,
      });
    }
  }

  return newlyUnlocked;
}
