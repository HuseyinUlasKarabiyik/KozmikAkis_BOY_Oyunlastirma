import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const testDbPath = path.join(os.tmpdir(), `star_stream_test_${Date.now()}.db`);
process.env.DB_PATH = testDbPath;
process.env.AI_PROVIDER = 'demo';

import { createApp } from '../index';
import { seedDatabase } from '../db/seed';
import { closeDb } from '../db/database';

async function reqJson<T = any>(
  baseUrl: string,
  urlPath: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data };
}

async function runTests() {
  seedDatabase();
  const app = createApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server failed to bind');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    console.log('1) Health check...');
    const health = await reqJson(baseUrl, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');

    console.log('2) Login as Muhafız (Teacher) & Yıldız Yolcuları (Students)...');
    const dokkaebiLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'muhafiz_ayaz', password: 'demo123' },
    });
    assert.equal(dokkaebiLogin.status, 200);
    const dokkaebiToken = dokkaebiLogin.data.token as string;

    const dokjaLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'yolcu_deniz', password: 'demo123' },
    });
    assert.equal(dokjaLogin.status, 200);
    const dokjaToken = dokjaLogin.data.token as string;

    const joongLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'yolcu_kerem', password: 'demo123' },
    });
    assert.equal(joongLogin.status, 200);
    const joongToken = joongLogin.data.token as string;
    const joongId = joongLogin.data.user.id as number;

    console.log('3) Verify seeded BOY-2026 channel has >= 3 topics & >= 15 approved questions...');
    const myChannels = await reqJson(baseUrl, '/api/channels', { token: dokkaebiToken });
    const boyChannel = myChannels.data.channels.find((c: any) => c.join_code === 'BOY-2026');
    assert.ok(boyChannel, 'Seeded BOY-2026 channel must exist');
    assert.ok(boyChannel.topic_count >= 3, 'Must have at least 3 topics');
    assert.ok(boyChannel.approved_question_count >= 15, 'Must have at least 15 approved questions');

    console.log('4) Dokkaebi creates new channel, topic, outcome, source & generates AI drafts...');
    const newCh = await reqJson(baseUrl, '/api/channels', {
      method: 'POST',
      token: dokkaebiToken,
      body: { name: 'Test Kanalı', description: 'E2E test sınıfı' },
    });
    assert.equal(newCh.status, 201);
    const chId = newCh.data.channel.id as number;
    const joinCode = newCh.data.channel.join_code as string;

    const joinRes = await reqJson(baseUrl, '/api/channels/join', {
      method: 'POST',
      token: dokjaToken,
      body: { join_code: joinCode },
    });
    assert.equal(joinRes.status, 200);

    const topicRes = await reqJson(baseUrl, `/api/dokkaebi/channels/${chId}/topics`, {
      method: 'POST',
      token: dokkaebiToken,
      body: { title: 'Test Konusu', description: 'Adaptif test konusu' },
    });
    const topicId = topicRes.data.topic.id as number;

    const outcomeRes = await reqJson(baseUrl, `/api/dokkaebi/topics/${topicId}/outcomes`, {
      method: 'POST',
      token: dokkaebiToken,
      body: { code: 'TEST-1.1', description: 'Öğrenci adaptif geri bildirim ilkelerini uygular.' },
    });
    const outcomeId = outcomeRes.data.outcome.id as number;

    const sourceRes = await reqJson(baseUrl, `/api/dokkaebi/channels/${chId}/sources`, {
      method: 'POST',
      token: dokkaebiToken,
      body: {
        topic_id: topicId,
        title: 'Test Kaynağı',
        content: 'Biçimlendirici değerlendirmede açıklayıcı geri bildirim öğrencinin kavram yanılgısını fark etmesini sağlar. Aynı sorunun tekrarından farklı olarak yeni sorudaki başarı kalıcı öğrenmeyi gösterir.',
      },
    });
    const sourceId = sourceRes.data.source.id as number;

    const genRes = await reqJson(baseUrl, `/api/dokkaebi/channels/${chId}/generate-questions`, {
      method: 'POST',
      token: dokkaebiToken,
      body: {
        topic_id: topicId,
        outcome_id: outcomeId,
        source_id: sourceId,
        count: 3,
        answer_format: 'mcq',
        question_type: 'mixed',
        difficulty: 'medium',
      },
    });
    assert.equal(genRes.status, 201);
    assert.equal(genRes.data.questions.length, 3);
    assert.equal(genRes.data.questions[0].status, 'draft');

    console.log('5) CRITICAL: Unapproved draft questions MUST NOT appear to students...');
    const nextBeforeApprove = await reqJson(baseUrl, `/api/practice/channels/${chId}/next`, {
      token: dokjaToken,
    });
    assert.equal(nextBeforeApprove.status, 200);
    assert.equal(nextBeforeApprove.data.question, null, 'Draft questions must never be served to students');

    const submitDraft = await reqJson(
      baseUrl,
      `/api/practice/questions/${genRes.data.questions[0].id}/submit`,
      { method: 'POST', token: dokjaToken, body: { selected_index: 0 } }
    );
    assert.equal(submitDraft.status, 404, 'Submitting an unapproved draft question must fail with 404');

    console.log('6) Dokkaebi rejects 1 draft, approves 2 drafts...');
    const [qDraft0, qDraft1, qDraft2] = genRes.data.questions;
    const rejRes = await reqJson(baseUrl, `/api/dokkaebi/questions/${qDraft0.id}/reject`, {
      method: 'POST',
      token: dokkaebiToken,
      body: { reason: 'Test reddi: kapsam kontrolü' },
    });
    assert.equal(rejRes.status, 200);

    await reqJson(baseUrl, `/api/dokkaebi/questions/${qDraft1.id}/approve`, {
      method: 'POST',
      token: dokkaebiToken,
    });
    await reqJson(baseUrl, `/api/dokkaebi/questions/${qDraft2.id}/approve`, {
      method: 'POST',
      token: dokkaebiToken,
    });

    console.log('7) Adaptive remediation: wrong answer -> explanation + DIFFERENT question next + mastery requires >1 distinct correct...');
    const firstNext = await reqJson(baseUrl, `/api/practice/channels/${chId}/next`, {
      token: dokjaToken,
    });
    assert.ok(firstNext.data.question, 'Approved question must now be served');
    const q1Id = firstNext.data.question.id as number;
    const q1Correct = q1Id === qDraft1.id ? qDraft1.correct_index : qDraft2.correct_index;
    const wrongIdx = (q1Correct + 1) % 4;

    const wrongSubmit = await reqJson(baseUrl, `/api/practice/questions/${q1Id}/submit`, {
      method: 'POST',
      token: dokjaToken,
      body: { selected_index: wrongIdx, response_time_ms: 4000 },
    });
    assert.equal(wrongSubmit.data.is_correct, false);
    assert.ok(wrongSubmit.data.explanation.length > 15, 'Wrong answer must provide conceptual explanation');
    assert.equal(wrongSubmit.data.outcome_mastery.status, 'needs_remediation');

    // Next question MUST be a DIFFERENT question in the same outcome!
    const secondNext = await reqJson(baseUrl, `/api/practice/channels/${chId}/next`, {
      token: dokjaToken,
    });
    const q2Id = secondNext.data.question.id as number;
    assert.notEqual(q2Id, q1Id, 'After wrong answer, adaptive engine must suggest a DIFFERENT question');

    const q2Correct = q2Id === qDraft1.id ? qDraft1.correct_index : qDraft2.correct_index;
    const rightSubmit1 = await reqJson(baseUrl, `/api/practice/questions/${q2Id}/submit`, {
      method: 'POST',
      token: dokjaToken,
      body: { selected_index: q2Correct, response_time_ms: 4500 },
    });
    assert.equal(rightSubmit1.data.is_correct, true);
    assert.notEqual(
      rightSubmit1.data.outcome_mastery.status,
      'mastered',
      'Single correct answer must NOT grant mastery'
    );

    // Repeat the same question -> must be flagged as is_repeat_question: true
    const repeatSubmit = await reqJson(baseUrl, `/api/practice/questions/${q2Id}/submit`, {
      method: 'POST',
      token: dokjaToken,
      body: { selected_index: q2Correct, response_time_ms: 3000 },
    });
    assert.equal(repeatSubmit.data.is_repeat_question, true, 'Repeat question must be distinguished from new question');

    console.log('8) Persistence check after fresh login...');
    const dokjaRelogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'yolcu_deniz', password: 'demo123' },
    });
    const prog = await reqJson(baseUrl, `/api/practice/channels/${chId}/progress`, {
      token: dokjaRelogin.data.token,
    });
    assert.equal(prog.data.stats.total_attempts, 3, 'All attempts must persist across re-login');

    console.log('9) Gamification: Stories unlock + 1v1 Kapışma (Duel) on BOY-2026...');
    const storiesRes = await reqJson(baseUrl, '/api/gamification/stories', { token: dokjaToken });
    const unlockedStories = storiesRes.data.stories.filter((s: any) => s.unlocked === 1);
    assert.ok(unlockedStories.length >= 2, 'Resilient recovery & First Spark stories should unlock');

    const matchCreate = await reqJson(
      baseUrl,
      `/api/gamification/channels/${boyChannel.id}/matches`,
      {
        method: 'POST',
        token: dokjaToken,
        body: { match_type: '1v1', opponent_id: joongId, question_count: 3 },
      }
    );
    assert.equal(matchCreate.status, 201);
    const matchId = matchCreate.data.match.id as number;

    const mSub1 = await reqJson(baseUrl, `/api/gamification/matches/${matchId}/submit`, {
      method: 'POST',
      token: dokjaToken,
      body: { answers: [0, 1, 0] },
    });
    assert.equal(mSub1.status, 200);
    assert.equal(mSub1.data.feedback.length, 3);

    const mSub2 = await reqJson(baseUrl, `/api/gamification/matches/${matchId}/submit`, {
      method: 'POST',
      token: joongToken,
      body: { answers: [0, 0, 1] },
    });
    assert.equal(mSub2.status, 200);
    assert.equal(mSub2.data.match_status, 'completed');

    console.log('10) Dokkaebi Analytics Report...');
    const report = await reqJson(baseUrl, `/api/dokkaebi/channels/${chId}/report`, {
      token: dokkaebiToken,
    });
    assert.equal(report.status, 200);
    assert.equal(report.data.student_reports.length, 1);
    assert.equal(report.data.outcome_stats.length, 1);

    console.log('11) NLP Constellation Support Engine (TF-IDF + Cosine Similarity + Sponsor)...');
    const boyNext = await reqJson(baseUrl, `/api/practice/channels/${boyChannel.id}/next`, {
      token: dokjaToken,
    });
    assert.ok(boyNext.data.question, 'BOY-2026 must serve an approved question');
    const boySub = await reqJson(
      baseUrl,
      `/api/practice/questions/${boyNext.data.question.id}/submit`,
      {
        method: 'POST',
        token: dokjaToken,
        body: {
          selected_index: 0,
          response_time_ms: 5000,
          reflection_note: 'Bilişimsel düşünme ayrıştırma soyutlama algoritma ve PRIMM modeli ile öğrenme',
        },
      }
    );
    assert.equal(boySub.status, 200);
    assert.ok(
      Array.isArray(boySub.data.constellation_reactions) && boySub.data.constellation_reactions.length >= 1,
      'Constellations must react to student answer via NLP'
    );

    const constRes = await reqJson(baseUrl, '/api/gamification/constellations', {
      token: dokjaToken,
    });
    assert.equal(constRes.status, 200);
    const activeConst = constRes.data.constellations.find((c: any) => c.affinity_score >= 15);
    assert.ok(activeConst, 'At least one Constellation should reach >= 15 affinity');

    const sponsorRes = await reqJson(
      baseUrl,
      `/api/gamification/constellations/${activeConst.code}/sponsor`,
      { method: 'POST', token: dokjaToken }
    );
    assert.equal(sponsorRes.status, 200);
    assert.ok(
      sponsorRes.data.constellations.some((c: any) => c.code === activeConst.code && c.is_primary_sponsor),
      'Selected Constellation must become primary sponsor'
    );

    console.log('12) Multi-format Questions (fill_blank & open_ended NLP evaluation)...');
    const allBoyQs = await reqJson(baseUrl, `/api/dokkaebi/channels/${boyChannel.id}/questions?status=approved`, {
      token: dokkaebiToken,
    });
    const fillBlankQ = allBoyQs.data.questions.find((q: any) => q.answer_format === 'fill_blank');
    const openEndedQ = allBoyQs.data.questions.find(
      (q: any) => q.answer_format === 'open_ended' && q.question_text.includes('PRIMM')
    );
    assert.ok(fillBlankQ && openEndedQ, 'Seed must include fill_blank and open_ended approved questions');

    const fbSub = await reqJson(baseUrl, `/api/practice/questions/${fillBlankQ.id}/submit`, {
      method: 'POST',
      token: dokjaToken,
      body: { text_answer: 'Ayrıştırma', response_time_ms: 4000 },
    });
    assert.equal(fbSub.status, 200);
    assert.equal(fbSub.data.is_correct, true);

    const oeSub = await reqJson(baseUrl, `/api/practice/questions/${openEndedQ.id}/submit`, {
      method: 'POST',
      token: dokjaToken,
      body: {
        text_answer: 'Öğrencilere hazır kod verip çıktıyı tahmin (predict) ettirir, çalıştırıp (run) incelemelerini ve değiştirmelerini sağlarım.',
        response_time_ms: 6000,
      },
    });
    assert.equal(oeSub.status, 200);
    assert.equal(oeSub.data.is_correct, true);
    assert.ok(oeSub.data.text_evaluation.score_percent >= 55);

    console.log('13) Classroom File Sharing & Download...');
    const fd = new FormData();
    fd.append('title', 'Test Ders Notu');
    fd.append('description', 'PDF yerine test txt eki');
    fd.append('material_type', 'material');
    fd.append('file', new Blob(['BOY dersi örnek kaynak içeriği'], { type: 'text/plain' }), 'not.txt');

    const uploadRes = await fetch(`${baseUrl}/api/channels/${boyChannel.id}/materials`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${dokkaebiToken}` },
      body: fd,
    });
    assert.equal(uploadRes.status, 201);
    const uploaded = (await uploadRes.json()) as any;
    const matId = uploaded.material.id as number;

    const dlRes = await fetch(`${baseUrl}/api/channels/${boyChannel.id}/materials/${matId}/download`, {
      headers: { Authorization: `Bearer ${dokjaToken}` },
    });
    assert.equal(dlRes.status, 200);
    const dlText = await dlRes.text();
    assert.ok(dlText.includes('BOY dersi'));

    console.log('14) Sponsor Selection Scenario -> NLP Ek Görev -> Unlock Yıldız Mührü (Seal)...');
    const spEvRes = await reqJson(
      baseUrl,
      `/api/dokkaebi/channels/${boyChannel.id}/sponsor-events`,
      {
        method: 'POST',
        token: dokkaebiToken,
        body: {
          title: 'Test Sponsor Seçimi Töreni',
          description: 'Ek görev ile Yıldız Mührü kazanın',
          min_attempts_required: 0,
        },
      }
    );
    assert.equal(spEvRes.status, 201);

    const signRes = await reqJson(
      baseUrl,
      `/api/gamification/channels/${boyChannel.id}/sponsor-contracts`,
      {
        method: 'POST',
        token: dokjaToken,
        body: { constellation_code: 'LOGIC_WATCHER' },
      }
    );
    assert.equal(signRes.status, 201);
    assert.equal(signRes.data.contract.status, 'active_mission');

    // Complete 2 correct answers to finish the NLP Ek Görev and unlock [Algoritma Gözü Mührü]
    const sub1 = await reqJson(baseUrl, `/api/practice/questions/${fillBlankQ.id}/submit`, {
      method: 'POST',
      token: dokjaToken,
      body: { text_answer: 'Ayrıştırma', response_time_ms: 4000 },
    });
    assert.equal(sub1.data.is_correct, true);

    const sub2 = await reqJson(baseUrl, `/api/practice/questions/${fillBlankQ.id}/submit`, {
      method: 'POST',
      token: dokjaToken,
      body: { text_answer: 'Ayrıştırma', response_time_ms: 4000 },
    });
    assert.equal(sub2.data.is_correct, true);
    assert.ok(
      Array.isArray(sub2.data.newly_unlocked_seals) && sub2.data.newly_unlocked_seals.length === 1,
      'Completing the sponsor extra mission must unlock the Astral Seal'
    );
    assert.equal(sub2.data.newly_unlocked_seals[0].seal_code, 'SEAL_ALGO_EYE');

    console.log('15) Manual file_upload Question -> Student Document Upload -> Teacher Review...');
    const manualFileQ = await reqJson(
      baseUrl,
      `/api/dokkaebi/channels/${chId}/questions`,
      {
        method: 'POST',
        token: dokkaebiToken,
        body: {
          topic_id: topicId,
          outcome_id: outcomeId,
          question_text: 'Kendi algoritma akış şemanızı belge olarak yükleyiniz.',
          answer_format: 'file_upload',
          options: [],
          correct_index: -1,
          explanation: 'Akış şeması başlangıç, karar ve bitiş adımlarını içermelidir.',
          status: 'approved',
        },
      }
    );
    assert.equal(manualFileQ.status, 201);
    const fileQId = manualFileQ.data.question.id as number;

    const sfd = new FormData();
    sfd.append('note', 'Hazırladığım akış şeması belgesi');
    sfd.append('file', new Blob(['Akis semasi ornek belgesi'], { type: 'text/plain' }), 'sema.txt');
    const fileSubRes = await fetch(`${baseUrl}/api/practice/questions/${fileQId}/submit-file`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${dokjaToken}` },
      body: sfd,
    });
    assert.equal(fileSubRes.status, 201);
    const fileSubData = (await fileSubRes.json()) as any;

    const revRes = await reqJson(
      baseUrl,
      `/api/dokkaebi/submissions/${fileSubData.submission_id}/review`,
      {
        method: 'POST',
        token: dokkaebiToken,
        body: {
          review_status: 'approved',
          teacher_feedback: 'Harika belge, tüm adımlar doğru!',
        },
      }
    );
    assert.equal(revRes.status, 200);

    console.log('16) Teacher Email Verification Gate (pending -> 403 -> approve -> 200)...');
    const regTeacher = await reqJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        username: 'yeni_ogretmen',
        display_name: 'Yeni Öğretmen',
        email: 'yeni@okul.edu.tr',
        password: 'sifre123',
        role: 'dokkaebi',
      },
    });
    assert.equal(regTeacher.status, 202);
    assert.equal(regTeacher.data.pending_approval, true);

    const blockedLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'yeni_ogretmen', password: 'sifre123' },
    });
    assert.equal(blockedLogin.status, 403, 'Unverified teacher must be blocked from login');

    const { getDb } = await import('../db/database');
    const tokRow = getDb()
      .prepare('SELECT verification_token FROM users WHERE username = ?')
      .get('yeni_ogretmen') as { verification_token: string };
    assert.ok(tokRow?.verification_token);

    const verifyRes = await fetch(
      `${baseUrl}/api/auth/verify-teacher?token=${tokRow.verification_token}&action=approve`
    );
    assert.equal(verifyRes.status, 200);

    const allowedLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'yeni_ogretmen', password: 'sifre123' },
    });
    assert.equal(allowedLogin.status, 200, 'Approved teacher must be able to login');

    console.log('17) AI Event & AI/Manual Custom Constellation Creation + NLP Visibility...');
    const aiEvRes = await reqJson(
      baseUrl,
      `/api/dokkaebi/channels/${boyChannel.id}/generate-event`,
      {
        method: 'POST',
        token: dokkaebiToken,
        body: { prompt: 'Veritabanı haftası işbirlikçi sponsor etkinliği' },
      }
    );
    assert.equal(aiEvRes.status, 200);
    assert.ok(aiEvRes.data.event.title.length > 5);

    const aiCoRes = await reqJson(
      baseUrl,
      `/api/dokkaebi/channels/${boyChannel.id}/generate-constellation`,
      {
        method: 'POST',
        token: dokkaebiToken,
        body: { prompt: 'Veritabanı ve SQL sorgularında ustalaşanlar' },
      }
    );
    assert.equal(aiCoRes.status, 200);
    assert.ok(aiCoRes.data.constellation.name.length > 3);

    const saveCoRes = await reqJson(
      baseUrl,
      `/api/dokkaebi/channels/${boyChannel.id}/constellations`,
      {
        method: 'POST',
        token: dokkaebiToken,
        body: { ...aiCoRes.data.constellation, ai_generated: true },
      }
    );
    assert.equal(saveCoRes.status, 201);
    const createdCode = saveCoRes.data.constellation.code as string;

    const studentConstRes = await reqJson(
      baseUrl,
      `/api/gamification/constellations?channelId=${boyChannel.id}`,
      { token: dokjaToken }
    );
    assert.equal(studentConstRes.status, 200);
    assert.ok(
      studentConstRes.data.constellations.some((c: any) => c.code === createdCode),
      'Custom teacher constellation must appear in student NLP constellation list'
    );

    console.log('18) Interactive Web Games (AI HTML5 + ZIP Upload + JSON Game + Play & Reward)...');
    const aiGameGen = await reqJson(
      baseUrl,
      `/api/games/channels/${boyChannel.id}/generate-ai`,
      {
        method: 'POST',
        token: dokkaebiToken,
        body: { prompt: 'Algoritma adımları eşleştirme oyunu' },
      }
    );
    assert.equal(aiGameGen.status, 200);
    assert.ok(aiGameGen.data.game.html_content.includes('<html'));

    const createdHtmlGame = await reqJson(
      baseUrl,
      `/api/games/channels/${boyChannel.id}/create-html`,
      {
        method: 'POST',
        token: dokkaebiToken,
        body: {
          title: aiGameGen.data.game.title,
          description: aiGameGen.data.game.description,
          html_content: aiGameGen.data.game.html_content,
        },
      }
    );
    assert.equal(createdHtmlGame.status, 201);
    const gId = createdHtmlGame.data.game.id as number;

    const playHtml = await fetch(`${baseUrl}/api/games/${gId}/play`);
    assert.equal(playHtml.status, 200);
    assert.ok((await playHtml.text()).includes('KOZMIK_GAME_COMPLETE'));

    // ZIP upload test (create a real in-memory ZIP with index.html!)
    const AdmZip = (await import('adm-zip')).default;
    const z = new AdmZip();
    z.addFile('index.html', Buffer.from('<!doctype html><html><body><h1>ZIP Oyun</h1></body></html>'));
    const zfd = new FormData();
    zfd.append('title', 'Test ZIP Oyunu');
    zfd.append('file', new Blob([new Uint8Array(z.toBuffer())], { type: 'application/zip' }), 'oyun.zip');
    const zipUp = await fetch(`${baseUrl}/api/games/channels/${boyChannel.id}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${dokkaebiToken}` },
      body: zfd,
    });
    assert.equal(zipUp.status, 201);
    const zipGame = (await zipUp.json()) as any;
    const zipPlay = await fetch(`${baseUrl}/api/games/${zipGame.game.id}/files/${zipGame.game.entry_file}`);
    assert.equal(zipPlay.status, 200);
    assert.ok((await zipPlay.text()).includes('ZIP Oyun'));

    const completeGame = await reqJson(baseUrl, `/api/games/${gId}/complete`, {
      method: 'POST',
      token: dokjaToken,
      body: { score: 90, max_score: 100 },
    });
    assert.equal(completeGame.status, 200);
    assert.ok(completeGame.data.rewards.xp_earned >= 20);

    console.log('\n✅ TÜM E2E TESTLER BAŞARIYLA GEÇTİ! (18/18)');
  } finally {
    server.close();
    closeDb();
    fs.rmSync(testDbPath, { force: true });
    fs.rmSync(`${testDbPath}-wal`, { force: true });
    fs.rmSync(`${testDbPath}-shm`, { force: true });
  }
}

runTests().catch((err) => {
  console.error('❌ E2E TEST HATASI:', err);
  process.exit(1);
});
