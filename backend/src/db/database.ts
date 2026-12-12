import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';

let dbInstance: DatabaseSync | null = null;

export function getDbPath(): string {
  const configured = process.env.DB_PATH || './data/star_stream.db';
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
}

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    const dbPath = getDbPath();
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    dbInstance = new DatabaseSync(dbPath);
    dbInstance.exec('PRAGMA journal_mode = WAL;');
    dbInstance.exec('PRAGMA busy_timeout = 5000;');
    dbInstance.exec('PRAGMA synchronous = NORMAL;');
    dbInstance.exec('PRAGMA foreign_keys = ON;');
    initSchema(dbInstance);
  }
  return dbInstance;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('dokkaebi', 'incarnation')),
      title TEXT NOT NULL DEFAULT 'Yeni Yıldız Yolcusu',
      is_verified INTEGER NOT NULL DEFAULT 1 CHECK (is_verified IN (0, 1)),
      verification_token TEXT,
      coins INTEGER NOT NULL DEFAULT 100,
      xp INTEGER NOT NULL DEFAULT 0,
      level INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      join_code TEXT UNIQUE NOT NULL,
      dokkaebi_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS channel_members (
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (channel_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS topics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      scenario_type TEXT NOT NULL DEFAULT 'main' CHECK (scenario_type IN ('main', 'sub')),
      order_index INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS learning_outcomes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      file_name TEXT,
      source_type TEXT NOT NULL DEFAULT 'text' CHECK (source_type IN ('text', 'file')),
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      outcome_id INTEGER NOT NULL REFERENCES learning_outcomes(id) ON DELETE CASCADE,
      question_text TEXT NOT NULL,
      answer_format TEXT NOT NULL DEFAULT 'mcq' CHECK (answer_format IN ('mcq', 'true_false', 'fill_blank', 'open_ended', 'file_upload')),
      options_json TEXT NOT NULL DEFAULT '[]',
      correct_index INTEGER NOT NULL DEFAULT 0 CHECK (correct_index BETWEEN -1 AND 3),
      expected_answer TEXT NOT NULL DEFAULT '',
      accepted_keywords_json TEXT NOT NULL DEFAULT '[]',
      explanation TEXT NOT NULL,
      hint TEXT NOT NULL DEFAULT '',
      question_type TEXT NOT NULL DEFAULT 'scenario' CHECK (question_type IN ('definition', 'classification', 'scenario')),
      difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'rejected')),
      ai_generated INTEGER NOT NULL DEFAULT 0,
      ai_provider TEXT,
      rejection_reason TEXT,
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      outcome_id INTEGER NOT NULL REFERENCES learning_outcomes(id) ON DELETE CASCADE,
      question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      selected_index INTEGER NOT NULL DEFAULT -1,
      text_answer TEXT NOT NULL DEFAULT '',
      nlp_score INTEGER NOT NULL DEFAULT 0,
      is_correct INTEGER NOT NULL CHECK (is_correct IN (0, 1)),
      is_repeat_question INTEGER NOT NULL DEFAULT 0 CHECK (is_repeat_question IN (0, 1)),
      used_hint INTEGER NOT NULL DEFAULT 0 CHECK (used_hint IN (0, 1)),
      response_time_ms INTEGER NOT NULL DEFAULT 0,
      coins_earned INTEGER NOT NULL DEFAULT 0,
      xp_earned INTEGER NOT NULL DEFAULT 0,
      source_context TEXT NOT NULL DEFAULT 'practice' CHECK (source_context IN ('practice', 'duel')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      grade TEXT NOT NULL CHECK (grade IN ('Tarihi', 'Efsanevi', 'Mitolojik')),
      description TEXT NOT NULL,
      condition_description TEXT NOT NULL,
      bonus_type TEXT NOT NULL CHECK (bonus_type IN ('coin_boost', 'xp_boost', 'hint_discount', 'retry_shield', 'team_boost')),
      bonus_value REAL NOT NULL,
      icon TEXT NOT NULL DEFAULT 'sparkles',
      pedagogical_need TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_stories (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      story_id INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
      equipped INTEGER NOT NULL DEFAULT 0 CHECK (equipped IN (0, 1)),
      unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, story_id)
    );

    CREATE TABLE IF NOT EXISTS teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      motto TEXT NOT NULL DEFAULT 'Yıldız Akışında Birlikte İlerleriz',
      leader_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      team_xp INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (channel_id, name)
    );

    CREATE TABLE IF NOT EXISTS team_members (
      team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (team_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      match_type TEXT NOT NULL CHECK (match_type IN ('1v1', 'team')),
      topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
      challenger_id INTEGER NOT NULL,
      opponent_id INTEGER NOT NULL,
      challenger_name TEXT NOT NULL,
      opponent_name TEXT NOT NULL,
      question_ids_json TEXT NOT NULL,
      challenger_score INTEGER NOT NULL DEFAULT 0,
      opponent_score INTEGER NOT NULL DEFAULT 0,
      challenger_answers_json TEXT NOT NULL DEFAULT '[]',
      opponent_answers_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'active', 'completed')),
      winner_side TEXT CHECK (winner_side IN ('challenger', 'opponent', 'draw')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS constellation_affinities (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      constellation_code TEXT NOT NULL,
      affinity_score INTEGER NOT NULL DEFAULT 0,
      coins_sponsored INTEGER NOT NULL DEFAULT 0,
      is_primary_sponsor INTEGER NOT NULL DEFAULT 0 CHECK (is_primary_sponsor IN (0, 1)),
      last_message TEXT NOT NULL DEFAULT '',
      matched_keywords_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, constellation_code)
    );

    CREATE TABLE IF NOT EXISTS channel_materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
      uploader_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      material_type TEXT NOT NULL DEFAULT 'material' CHECK (material_type IN ('material', 'assignment', 'submission')),
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      file_name TEXT,
      stored_name TEXT,
      mime_type TEXT,
      file_size INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sponsor_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      after_topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      min_attempts_required INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sponsor_contracts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      event_id INTEGER REFERENCES sponsor_events(id) ON DELETE SET NULL,
      constellation_code TEXT NOT NULL,
      seal_code TEXT NOT NULL,
      seal_name TEXT NOT NULL,
      seal_effect_type TEXT NOT NULL,
      seal_effect_value REAL NOT NULL,
      seal_description TEXT NOT NULL,
      mission_title TEXT NOT NULL,
      mission_description TEXT NOT NULL,
      mission_keywords_json TEXT NOT NULL DEFAULT '[]',
      target_count INTEGER NOT NULL DEFAULT 2,
      current_progress INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active_mission' CHECK (status IN ('active_mission', 'seal_unlocked')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      unlocked_at TEXT,
      UNIQUE (user_id, channel_id, constellation_code)
    );

    CREATE TABLE IF NOT EXISTS question_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      outcome_id INTEGER NOT NULL REFERENCES learning_outcomes(id) ON DELETE CASCADE,
      question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      note TEXT NOT NULL DEFAULT '',
      file_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      mime_type TEXT,
      file_size INTEGER NOT NULL DEFAULT 0,
      review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'approved', 'needs_revision')),
      teacher_feedback TEXT NOT NULL DEFAULT '',
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS teacher_ai_settings (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      ai_provider TEXT NOT NULL DEFAULT 'gemini' CHECK (ai_provider IN ('gemini', 'openai', 'demo')),
      gemini_key_enc TEXT NOT NULL DEFAULT '',
      gemini_model TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
      openai_key_enc TEXT NOT NULL DEFAULT '',
      openai_base_url TEXT NOT NULL DEFAULT 'https://api.openai.com/v1',
      openai_model TEXT NOT NULL DEFAULT 'gpt-4o-mini',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS custom_constellations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      modifier TEXT NOT NULL DEFAULT 'Özel Kanal Takımyıldızı',
      grade TEXT NOT NULL DEFAULT 'Anlatı' CHECK (grade IN ('Tarihi', 'Anlatı', 'Efsanevi')),
      domain TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      corpus_text TEXT NOT NULL DEFAULT '',
      seal_name TEXT NOT NULL DEFAULT 'Yıldız Mührü',
      seal_effect_type TEXT NOT NULL DEFAULT 'xp_boost' CHECK (seal_effect_type IN ('coin_boost', 'xp_boost', 'hint_discount', 'retry_shield', 'team_boost')),
      seal_effect_value REAL NOT NULL DEFAULT 0.15,
      seal_description TEXT NOT NULL DEFAULT '',
      mission_title TEXT NOT NULL DEFAULT 'Özel Sponsor Ek Görevi',
      mission_template TEXT NOT NULL DEFAULT 'Kanaldaki 2 onaylı soruyu doğru yanıtla.',
      target_count INTEGER NOT NULL DEFAULT 2,
      ai_generated INTEGER NOT NULL DEFAULT 0,
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS channel_games (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      source_mode TEXT NOT NULL CHECK (source_mode IN ('ai_html', 'zip', 'html_file', 'json_game')),
      html_content TEXT NOT NULL DEFAULT '',
      json_config TEXT NOT NULL DEFAULT '',
      extract_dir TEXT NOT NULL DEFAULT '',
      entry_file TEXT NOT NULL DEFAULT 'index.html',
      reward_xp INTEGER NOT NULL DEFAULT 25,
      reward_coins INTEGER NOT NULL DEFAULT 20,
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS game_plays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id INTEGER NOT NULL REFERENCES channel_games(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      score INTEGER NOT NULL DEFAULT 0,
      max_score INTEGER NOT NULL DEFAULT 100,
      completed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_questions_channel_status ON questions(channel_id, status);
    CREATE INDEX IF NOT EXISTS idx_channel_games_channel ON channel_games(channel_id);
    CREATE INDEX IF NOT EXISTS idx_materials_channel ON channel_materials(channel_id);
    CREATE INDEX IF NOT EXISTS idx_sponsor_contracts_user ON sponsor_contracts(user_id, channel_id);
    CREATE INDEX IF NOT EXISTS idx_q_submissions_channel ON question_submissions(channel_id, review_status);
    CREATE INDEX IF NOT EXISTS idx_questions_outcome_status ON questions(outcome_id, status);
    CREATE INDEX IF NOT EXISTS idx_attempts_user_outcome ON attempts(user_id, outcome_id);
    CREATE INDEX IF NOT EXISTS idx_attempts_user_question ON attempts(user_id, question_id);
  `);

  // Varsayılan 7 Hikaye (Bonuslu Rozet) her temiz veritabanında hazır olsun (test kullanıcısı oluşturmaz)
  db.exec(`
    INSERT OR IGNORE INTO stories (code, name, grade, description, condition_description, bonus_type, bonus_value, icon, pedagogical_need) VALUES
      ('FIRST_SPARK', 'İlk Kıvılcım', 'Tarihi', 'Kozmik Akışta ilk onaylı soruyu doğru yanıtlayarak yolculuğuna başladın.', 'En az 1 farklı onaylı soruyu doğru yanıtla.', 'coin_boost', 0.1, 'sparkles', 'Başlangıç motivasyonu ve ilk başarı deneyimi'),
      ('RESILIENT_INCARNATION', 'Yılmaz Yıldız Yolcusu', 'Efsanevi', 'Hata yaptıktan sonra pes etmeyip aynı kazanımda farklı bir soruyu doğru çözdün.', 'Yanlış yanıt verdiğin bir kazanımda, farklı bir onaylı soruyu doğru çöz.', 'retry_shield', 10, 'shield', 'Hata sonrası toparlanma ve yeniden deneme direnci'),
      ('SCENARIO_ARCHITECT', 'Senaryo Çözümleyici', 'Efsanevi', 'Yalnızca ezber değil; sınıf içi uygulama senaryolarını başarıyla yorumladın.', 'En az 3 farklı senaryo yorumlama sorusunu doğru yanıtla.', 'hint_discount', 0.5, 'compass', 'Üst düzey bilişsel transfer ve uygulama becerisi'),
      ('OUTCOME_SOVEREIGN', 'Kazanım Hâkimi', 'Efsanevi', 'Tek bir doğruyla yetinmedin; farklı sorularla bir kazanımda tam ustalığa ulaştın.', 'En az 1 kazanımda Ustalık (Mastered) seviyesine ulaş.', 'xp_boost', 0.2, 'crown', 'Derin öğrenme ve ustalık standardı'),
      ('NEBULA_BOND', 'Küme Bağı', 'Tarihi', 'Yalnız yürümek yerine bir Ekip ile güçlerini birleştirdin.', 'Bir ekip kur veya mevcut bir ekibe katıl.', 'team_boost', 0.25, 'users', 'İşbirlikçi öğrenme ve topluluk aidiyeti'),
      ('STAR_STREAM_DUELIST', 'Kozmik Düellocu', 'Tarihi', 'İsteğe bağlı bir bilgi kapışmasını tamamlayarak bilgini sınadın.', 'En az 1 bireysel (1v1) kapışma tamamla.', 'coin_boost', 0.15, 'swords', 'Sağlıklı ve isteğe bağlı meydan okuma'),
      ('OMNISCIENT_SCHOLAR', 'Kozmik Bilge', 'Mitolojik', 'Birden fazla kazanımda tam ustalık göstererek efsaneleştin.', 'En az 3 farklı kazanımda Ustalık (Mastered) seviyesine ulaş.', 'xp_boost', 0.3, 'book-open', 'Uzun vadeli sürdürülebilir ustalık');
  `);
}
