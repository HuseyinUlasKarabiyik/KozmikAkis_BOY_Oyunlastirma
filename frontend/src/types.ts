export type UserRole = 'dokkaebi' | 'incarnation';

export interface User {
  id: number;
  username: string;
  display_name: string;
  role: UserRole;
  title: string;
  coins: number;
  xp: number;
  level: number;
}

export interface Channel {
  id: number;
  name: string;
  description: string;
  join_code: string;
  dokkaebi_id: number;
  dokkaebi_name?: string;
  member_count?: number;
  topic_count?: number;
  approved_question_count?: number;
  draft_question_count?: number;
}

export interface LearningOutcome {
  id: number;
  topic_id: number;
  code: string;
  description: string;
  approved_count?: number;
}

export interface Topic {
  id: number;
  channel_id: number;
  title: string;
  description: string;
  scenario_type: 'main' | 'sub';
  order_index: number;
  approved_count?: number;
  draft_count?: number;
  outcomes: LearningOutcome[];
}

export interface SourceItem {
  id: number;
  channel_id: number;
  topic_id: number | null;
  topic_title?: string | null;
  title: string;
  content: string;
  file_name?: string | null;
  source_type: 'text' | 'file';
  created_at: string;
}

export type AnswerFormat = 'mcq' | 'true_false' | 'fill_blank' | 'open_ended' | 'file_upload';

export interface QuestionItem {
  id: number;
  channel_id: number;
  topic_id: number;
  topic_title?: string;
  outcome_id: number;
  outcome_code?: string;
  outcome_description?: string;
  question_text: string;
  answer_format?: AnswerFormat;
  options: string[];
  correct_index?: number;
  expected_answer?: string;
  accepted_keywords?: string[];
  explanation?: string;
  hint?: string;
  question_type: 'definition' | 'classification' | 'scenario';
  difficulty: 'easy' | 'medium' | 'hard';
  status?: 'draft' | 'approved' | 'rejected';
  ai_generated?: number;
  ai_provider?: string | null;
  rejection_reason?: string | null;
  has_hint?: boolean;
  previously_attempted?: boolean;
}

export interface OutcomeMastery {
  outcome_id: number;
  topic_id: number;
  topic_title: string;
  code: string;
  description: string;
  total_attempts: number;
  correct_attempts: number;
  distinct_questions_attempted: number;
  distinct_questions_correct: number;
  repeat_correct_attempts: number;
  accuracy: number;
  last_is_correct: boolean | null;
  status: 'not_started' | 'needs_remediation' | 'in_progress' | 'mastered';
  approved_question_count: number;
}

export interface StoryItem {
  id: number;
  code: string;
  name: string;
  grade: 'Tarihi' | 'Efsanevi' | 'Mitolojik';
  description: string;
  condition_description: string;
  bonus_type: 'coin_boost' | 'xp_boost' | 'hint_discount' | 'retry_shield' | 'team_boost';
  bonus_value: number;
  icon: string;
  pedagogical_need: string;
  unlocked: number;
  equipped: number;
  unlocked_at?: string | null;
}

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
  unlockedSeals?: Array<{
    seal_code: string;
    seal_name: string;
    constellation_code: string;
    seal_effect_type: string;
    seal_effect_value: number;
    seal_description: string;
  }>;
}

export interface TeamItem {
  id: number;
  channel_id: number;
  name: string;
  motto: string;
  leader_id: number;
  leader_name: string;
  team_xp: number;
  is_member: boolean;
  members: Array<{
    id: number;
    username: string;
    display_name: string;
    level: number;
    xp: number;
  }>;
  cooperative_goal: {
    target_xp: number;
    current_xp: number;
    progress_percent: number;
    description: string;
  };
}

export interface MatchItem {
  id: number;
  channel_id: number;
  match_type: '1v1' | 'team';
  topic_id: number | null;
  challenger_id: number;
  opponent_id: number;
  challenger_name: string;
  opponent_name: string;
  question_ids: number[];
  challenger_score: number;
  opponent_score: number;
  challenger_answers: number[];
  opponent_answers: number[];
  status: 'waiting' | 'active' | 'completed';
  winner_side: 'challenger' | 'opponent' | 'draw' | null;
  created_at: string;
}

export interface ConstellationReaction {
  code: string;
  name: string;
  modifier: string;
  grade: string;
  message: string;
  coins_sponsored: number;
  affinity_gain: number;
  nlp_similarity: number;
  matched_keywords: string[];
}

export interface AstralSealSpec {
  seal_code: string;
  seal_name: string;
  seal_effect_type: string;
  seal_effect_value: number;
  seal_description: string;
  mission_title: string;
  mission_template: string;
  target_count: number;
  domain_keywords: string[];
}

export interface ConstellationItem {
  code: string;
  name: string;
  modifier: string;
  grade: 'Tarihi' | 'Anlatı' | 'Efsanevi';
  domain: string;
  description: string;
  bonus_summary: string;
  seal?: AstralSealSpec;
  affinity_score: number;
  coins_sponsored: number;
  is_primary_sponsor: boolean;
  support_level: string;
  last_message: string | null;
  matched_keywords: string[];
  updated_at: string | null;
}

export interface SponsorEventItem {
  id: number;
  channel_id: number;
  after_topic_id: number | null;
  after_topic_title?: string | null;
  title: string;
  description: string;
  min_attempts_required: number;
  is_active: number;
  total_contracts?: number;
  unlocked_seals?: number;
  created_at: string;
}

export interface SponsorContractItem {
  id: number;
  constellation_code: string;
  seal_code: string;
  seal_name: string;
  seal_effect_type: string;
  seal_effect_value: number;
  seal_description: string;
  mission_title: string;
  mission_description: string;
  mission_keywords: string[];
  target_count: number;
  current_progress: number;
  status: 'active_mission' | 'seal_unlocked';
  unlocked_at?: string | null;
}

export interface MaterialItem {
  id: number;
  channel_id: number;
  topic_id: number | null;
  topic_title?: string | null;
  uploader_id: number;
  uploader_name: string;
  uploader_role: UserRole;
  material_type: 'material' | 'assignment' | 'submission';
  title: string;
  description: string;
  file_name?: string | null;
  mime_type?: string | null;
  file_size: number;
  created_at: string;
}

export interface QuestionSubmissionItem {
  id: number;
  channel_id: number;
  question_id: number;
  question_text: string;
  outcome_code: string;
  topic_title: string;
  user_id: number;
  student_name?: string;
  note: string;
  file_name: string;
  file_size: number;
  review_status: 'pending' | 'approved' | 'needs_revision';
  teacher_feedback: string;
  created_at: string;
  reviewed_at?: string | null;
}

export interface ToastMessage {
  id: string;
  title: string;
  message: string;
  variant?: 'info' | 'success' | 'gold' | 'error';
}
