/* ═══════════════════════════════════════════════════════════════════════════
   면접픽(PICK) v1.5.3 — live.js
   ① 시그니처 히어로 '내 이력서를 직접 입력하고 연습하세요' (이력서 밀착 면접)
      · PII 자동 마스킹(브라우저) → PICK AI Router /api/resume-questions (Gemini 3.5 Flash Lite)
      · Worker 미연결·실패 시 로컬 규칙 엔진(V15.generatePaperLocal)으로 즉시 폴백
      · 면접 끝나면 즉시 자동 삭제(기본값 · 저장 안 함) / 계정 저장은 회원 오픈 시(비활성)
   ② '외롭지 않은' 1:1 옆자리 AI 코치 (Live Companion)
      · "이 답변 괜찮아?" / "어떻게 말하면 좋을까?" / "다시 말해볼게!" 원탭 쌍방 티키타카
      · PICK AI Router /api/live-coach → ① 판정 ② 개선 포인트 ③ Before→After ④ 다시 말해보기
      · Worker 미연결·429·403·타임아웃 시 로컬 규칙 코치로 안전하게 폴백
   · 어떤 내용도 localStorage·서버에 저장하지 않는다(메모리 전용 · 면접 종료 시 초기화).
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const VERSION = '1.5.3';

  const S = {
    routerBase: '',
    routerOnline: false,
    routerChecked: false,
    routerModel: '',
    resumeHits: 0,
    resumeMasked: '',
    resumeQuestions: [],
    resumeSource: '',
    resumeLatency: null,
    lcBusy: false,
    lcSeq: 0,
    lcHistory: [],
    lastCoach: null,
    retention: 'auto',
    resumeFile: null
  };

  function toast(msg) { try { if (window.MO && MO.toast) MO.toast(msg); else showLocalToast(msg); } catch (e) {} }
  function showLocalToast(msg) { const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2400); }
  function openOv(id) { try { if (window.MO && MO.openOverlay) MO.openOverlay(id); else { const o = $('#' + id); if (o) o.hidden = false; } } catch (e) {} }
  function closeOv(id) { try { if (window.MO && MO.closeOverlay) MO.closeOverlay(id); else { const o = $('#' + id); if (o) o.hidden = true; } } catch (e) {} }

  function readMetaRouterBase() {
    try { const m = document.querySelector('meta[name="pick-ai-router-base"]'); return (m && m.content || '').trim().replace(/\/+$/, ''); } catch (e) { return ''; }
  }
  function maskResume(text) {
    try {
      if (window.V15 && typeof V15.maskPII === 'function') return V15.maskPII(String(text || ''));
    } catch (e) {}
    let t = String(text || '');
    const hits = [];
    const rep = (re, token, label) => { t = t.replace(re, () => { hits.push(label); return token; }); };
    rep(/\b\d{6}\s?[-–]\s?\d{7}\b/g, '[주민번호]', '주민번호');
    rep(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[이메일]', '이메일');
    rep(/(?:\+?82[-.\s]?)?0?1[016789][-.\s]?\d{3,4}[-.\s]?\d{4}\b/g, '[전화번호]', '전화번호');
    return { text: t, hits, count: hits.length };
  }

  /* ── PICK AI Router 호출 (실패해도 예외 없이 {ok:false}로 정규화 → 로컬 폴백) ── */
  function routerApi(path, body, timeoutMs) {
    const base = S.routerBase;
    if (!base) return Promise.resolve({ ok: false, status: 0, error: 'NO_ROUTER', data: null });
    const ctrl = new AbortController();
    const to = setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, timeoutMs || 5000);
    return fetch(base + path, {
      method: body !== undefined ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', 'x-client': 'pick-web/' + VERSION },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
      cache: 'no-store'
    }).then(res => res.json().catch(() => null).then(data => ({
      ok: res.ok && !!(data && data.ok), status: res.status, data,
      error: (data && data.error && data.error.code) || ''
    }))).catch(err => ({
      ok: false, status: 0, data: null,
      error: (err && err.name === 'AbortError') ? 'TIMEOUT' : 'NETWORK'
    })).finally(() => clearTimeout(to));
  }

  function updateModeBadge() {
    const badge = $('#lcModeBadge');
    if (badge) {
      if (S.routerOnline) {
        badge.dataset.mode = 'ai';
        badge.textContent = '✨ AI 연결 · Gemini 3.5 Flash Lite';
      } else {
        badge.dataset.mode = 'local';
        badge.textContent = S.routerBase && S.routerChecked ? '🟢 로컬 규칙 코치 (AI 연결 대기)' : '🟢 로컬 규칙 코치';
      }
    }
  }

  function refreshRouterHealth() {
    if (!S.routerBase) { S.routerOnline = false; S.routerChecked = true; updateModeBadge(); return Promise.resolve(null); }
    return routerApi('/api/health', undefined, 3500).then(res => {
      S.routerChecked = true;
      if (res.ok && res.data && res.data.ok && res.data.provider && res.data.provider.main_enabled) {
        S.routerOnline = true;
        S.routerModel = res.data.provider.model || 'gemini-3.5-flash-lite';
      } else { S.routerOnline = false; }
      updateModeBadge();
      return res;
    });
  }

  /* ═══════════════════════════════════════════════════════════════════════
     v1.5.3 이력서 파일 첨부 — PDF(pdf.js) · Word .docx(mammoth) · TXT · MD
     · 기기 안(브라우저)에서만 텍스트를 읽는다 — 원본 파일은 서버로 전송하지 않는다.
     · 추출 텍스트는 기존 PII 자동 마스킹(V15.maskPII)을 거쳐 입력칸에 채운다.
     ═══════════════════════════════════════════════════════════════════════ */
  const RH_MAX_FILE = 5 * 1024 * 1024;
  const RH_ACCEPT_RE = /\.(pdf|docx|txt|md)$/i;
  const RH_SCANNED_MSG = '스캔 이미지 PDF는 글자를 읽을 수 없어요. 텍스트 PDF·Word(.docx)를 올리거나 내용을 복사해 붙여넣어 주세요.';
  const RH_DOC_MSG = '구형 .doc 파일은 Word에서 .docx 또는 PDF로 저장해 올려주세요.';

  function rhUploadStatus(msg, isErr){
    const st = $('#rhUploadStatus');
    if (st){ st.textContent = msg || ''; st.hidden = !msg; st.classList.toggle('is-err', !!isErr); }
  }
  function rhFileKindLabel(file, parsed){
    const n = String(file && file.name || '').toLowerCase();
    if (/\.md$/.test(n)) return 'MD';
    if (/\.txt$/.test(n)) return 'TXT';
    if (parsed && parsed.kind === 'pdf') return 'PDF';
    if (parsed && parsed.kind === 'docx') return 'DOCX';
    return 'TXT';
  }
  function renderRhFileBadge(){
    const badge = $('#rhFileBadge');
    const f = S.resumeFile;
    if (!badge) return;
    if (!f){ badge.hidden = true; return; }
    const nameEl = $('#rhFileName'), metaEl = $('#rhFileMeta');
    if (nameEl) nameEl.textContent = f.name;
    const bits = [f.kind];
    if (f.pages) bits.push(f.pages + '쪽');
    bits.push(f.chars.toLocaleString('ko-KR') + '자');
    if (f.truncated) bits.push('6,000자까지 반영');
    if (f.hits) bits.push('자동 마스킹 ' + f.hits + '건');
    if (metaEl) metaEl.textContent = bits.join(' · ');
    badge.hidden = false;
  }
  function resetRhUpload(clearText){
    const inp = $('#rhResumeFile'); if (inp) { try { inp.value = ''; } catch (e) {} }
    S.resumeFile = null;
    renderRhFileBadge();
    rhUploadStatus('', false);
    const dz = $('#rhDropZone'); if (dz) dz.classList.remove('is-drag');
    if (clearText){
      const ta = $('#rhResumeText'); if (ta) ta.value = '';
      S.resumeMasked = ''; S.resumeQuestions = []; S.resumeSource = ''; S.resumeLatency = null; S.resumeHits = 0;
      const q = $('#rhQuestions'); if (q) { q.hidden = true; q.innerHTML = ''; }
      rhSetStatus('', false);
    }
  }
  async function handleResumeFile(file){
    if (!file) return { ok: false, error: 'NO_FILE' };
    const name = String(file.name || '');
    const lower = name.toLowerCase();
    if (/\.doc$/.test(lower)){
      resetRhUpload(false);
      rhUploadStatus(RH_DOC_MSG, true); toast(RH_DOC_MSG);
      return { ok: false, error: 'DOC_UNSUPPORTED', message: RH_DOC_MSG };
    }
    if (!RH_ACCEPT_RE.test(lower)){
      resetRhUpload(false);
      const m = 'PDF · Word(.docx) · TXT · MD 파일만 올릴 수 있어요.';
      rhUploadStatus(m, true); toast(m);
      return { ok: false, error: 'UNSUPPORTED', message: m };
    }
    if (file.size > RH_MAX_FILE){
      resetRhUpload(false);
      const m = '파일은 5MB 이하만 올릴 수 있어요.';
      rhUploadStatus(m, true); toast(m);
      return { ok: false, error: 'TOO_LARGE', message: m };
    }
    rhUploadStatus('📎 파일을 기기 안에서 읽고 있어요…', false);
    let parsed = null;
    try {
      if (!window.V15 || typeof V15.parseFile !== 'function') throw { code: 'NO_PARSER' };
      parsed = await V15.parseFile(file);
    } catch (e) {
      const code = (e && e.code) || '';
      let m = '파일을 읽지 못했어요. 텍스트 PDF·Word(.docx)를 올리거나 내용을 복사해 붙여넣어 주세요.';
      if (code === 'TOO_LARGE') m = '파일은 5MB 이하만 올릴 수 있어요.';
      else if (code === 'TOO_MANY_PAGES') m = '40쪽 이하 문서만 올릴 수 있어요.';
      else if (code === 'PDF_LIB') m = 'PDF 읽기 도구를 불러오지 못했어요. 텍스트를 붙여넣어 주세요.';
      else if (code === 'DOCX_INVALID' || code === 'DOCX_EMPTY' || code === 'DOCX_UNSUPPORTED') m = 'Word(.docx)에서 글자를 읽지 못했어요. 텍스트를 복사해 붙여넣어 주세요.';
      resetRhUpload(false);
      rhUploadStatus(m, true); toast(m);
      return { ok: false, error: code || 'PARSE_FAIL', message: m };
    }
    const kind = rhFileKindLabel(file, parsed);
    const text0 = String((parsed && parsed.text) || '');
    const compact = text0.replace(/\s+/g, '');
    if (parsed && parsed.kind === 'pdf' && compact.length < 20){
      resetRhUpload(false);
      rhUploadStatus(RH_SCANNED_MSG, true); toast(RH_SCANNED_MSG);
      return { ok: false, error: 'PDF_SCANNED', message: RH_SCANNED_MSG };
    }
    if (compact.length < 20){
      resetRhUpload(false);
      const m = '파일에서 글자를 충분히 읽지 못했어요. 다른 파일을 올리거나 내용을 복사해 붙여넣어 주세요.';
      rhUploadStatus(m, true); toast(m);
      return { ok: false, error: 'EMPTY', message: m };
    }
    const masked = maskResume(text0);
    const text = String(masked.text || '').trim();
    const ta = $('#rhResumeText');
    if (ta) ta.value = text.slice(0, 6000);
    const chars = Math.min(text.length, 6000);
    S.resumeFile = { name: name, kind: kind, pages: (parsed && parsed.pages) ? parsed.pages : 0, chars: chars, totalChars: text.length, hits: masked.count || 0, truncated: text.length > 6000 };
    S.resumeHits = masked.count || 0;
    S.resumeMasked = text.slice(0, 6000);
    S.resumeQuestions = []; S.resumeSource = ''; S.resumeLatency = null;
    const q = $('#rhQuestions'); if (q) { q.hidden = true; q.innerHTML = ''; }
    rhSetStatus('', false);
    renderRhFileBadge();
    const note = '📎 ' + name + '에서 ' + chars.toLocaleString('ko-KR') + '자를 읽어 입력칸에 채웠어요.' + (S.resumeFile.truncated ? ' (6,000자까지 반영)' : '') + ((masked.count ? ' 민감정보 ' + masked.count + '건은 자동으로 가렸어요.' : '')) + ' 내용을 확인한 뒤 질문 받기를 눌러 주세요.';
    rhUploadStatus(note, false);
    const inp = $('#rhResumeFile'); if (inp) { try { inp.value = ''; } catch (e) {} }
    return { ok: true, file: S.resumeFile };
  }
  function removeResumeFile(){
    resetRhUpload(true);
    toast('첨부한 파일을 뺐어요. 입력칸도 비웠어요.');
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ① 시그니처 히어로 — 내 이력서를 직접 입력하고 연습하세요
     ═══════════════════════════════════════════════════════════════════════ */
  function rhSetStatus(msg, isErr) {
    const st = $('#rhStatus');
    if (st) { st.textContent = msg || ''; st.hidden = !msg; st.classList.toggle('is-err', !!isErr); }
    const er = $('#rhErr');
    if (er && isErr !== undefined) { er.textContent = isErr ? (msg || '') : ''; er.hidden = !isErr; }
  }

  function localResumeQuestions(text, lang) {
    const out = [];
    try {
      const V = window.V15;
      if (V && typeof V.analyzeResumeLocal === 'function' && typeof V.generatePaperLocal === 'function') {
        const a = V.analyzeResumeLocal(text, lang);
        const paper = V.generatePaperLocal(a.profile, text, { lang: lang, count: 4 });
        const qs = (paper && paper.questions) || [];
        for (const q of qs) {
          if (out.length >= 5) break;
          if (!q || !q.question) continue;
          out.push({
            question: String(q.question).slice(0, 160),
            intent: String(q.intent || '이력서에 적은 경험의 실제 역량을 확인').slice(0, 90),
            focus: q.kind === 'resume' ? '경험·수치·본인 기여' : '역량 검증',
            follow_ups: Array.isArray(q.follow_ups) ? q.follow_ups : []
          });
        }
      }
    } catch (e) {}
    if (out.length >= 3) return out.slice(0, 5);
    const ko = [
      { question: '이력서에 적은 가장 대표적인 성과를 하나 골라, 전·후 수치와 본인이 직접 한 일을 말씀해 주세요.', intent: '성과의 진위와 본인 기여 확인', focus: '전후 수치·본인 기여' },
      { question: '그 성과를 만들 때 가장 어려웠던 문제는 무엇이었고, 어떻게 풀었는지 말씀해 주세요.', intent: '문제 해결 과정 확인', focus: '상황→행동→결과' },
      { question: '이력서에 적은 경험 중 팀의 도움과 본인의 기여를 나눠서 말씀해 주세요.', intent: '협업 속 본인 역할 확인', focus: '본인 기여 구분' },
      { question: '지금 지원하는 직무와 가장 연결되는 경험은 무엇이고, 그 이유를 한 가지 사례로 말씀해 주세요.', intent: '직무 적합성 확인', focus: '직무 연결 사례' }
    ];
    const en = [
      { question: 'Pick one key achievement on your resume and walk me through the before/after numbers and what you personally did.', intent: 'Verify the claim and your ownership', focus: 'Numbers and ownership' },
      { question: 'What was the hardest problem in that work, and how did you solve it?', intent: 'Check problem solving', focus: 'Situation - Action - Result' },
      { question: 'In that project, how did you split the team contribution from your own?', intent: 'Clarify your role in the team', focus: 'Personal ownership' },
      { question: 'Which experience connects most to this role, and why? Give one concrete example.', intent: 'Check role fit', focus: 'Concrete example' }
    ];
    return (lang === 'en' ? en : ko);
  }

  function normalizeQuestions(raw, lang) {
    const arr = Array.isArray(raw) ? raw : null;
    if (!arr || arr.length < 3) return null;
    return arr.slice(0, 5).map((q, i) => ({
      question: String(q.question || '').slice(0, 160),
      intent: String(q.intent || '').slice(0, 90),
      focus: String(q.focus || '').slice(0, 50),
      follow_ups: Array.isArray(q.follow_ups) ? q.follow_ups : []
    })).filter(q => q.question.length >= 8);
  }

  function renderResumeQuestions() {
    const wrap = $('#rhQuestions');
    if (!wrap) return;
    const qs = S.resumeQuestions;
    if (!qs.length) { wrap.hidden = true; wrap.innerHTML = ''; return; }
    const srcLabel = S.resumeSource === 'ai' ? '✨ AI 생성 (Gemini 3.5 Flash Lite)' : '🟢 규칙 생성 (로컬)';
    const ms = S.resumeLatency != null ? ' · ' + S.resumeLatency + 'ms' : '';
    wrap.hidden = false;
    wrap.innerHTML =
      `<div class="rh-q-head"><b>내 이력서로 만든 역량 면접 질문 ${qs.length}개</b><span>${srcLabel}${ms} · 저장 안 함</span></div>` +
      '<ol class="rh-q-list">' + qs.map((q, i) =>
        `<li class="rh-q"><div class="rh-q-top"><span class="rh-q-no">Q${i + 1}</span><span class="rh-q-text">${esc(q.question)}</span></div>` +
        (q.intent ? `<div class="rh-q-intent">🎯 ${esc(q.intent)}${q.focus ? ' · <b>' + esc(q.focus) + '</b>' : ''}</div>` : '') +
        `<button type="button" class="btn btn-ghost btn-sm rh-q-go" data-rh-ask="${i}">▶ 이 질문으로 답해보기</button></li>`).join('') + '</ol>' +
      `<div class="rh-q-actions"><button type="button" class="btn btn-primary btn-block" data-rh-start="1">🎤 이 질문들로 이력서 밀착 면접 시작</button></div>` +
      '<p class="rh-q-note">🔒 면접이 끝나면 질문·이력서 텍스트는 즉시 자동 삭제돼요(저장 안 함).</p>';
  }

  function paperFromHero(questions, rotateTo) {
    const lang = (window.MO && MO.ai && MO.ai.lang) || 'ko';
    const ordered = rotateTo > 0 ? questions.slice(rotateTo).concat(questions.slice(0, rotateTo)) : questions;
    const jobVal = ($('#aiJob') && $('#aiJob').value.trim()) || '';
    return {
      paper_id: 'rh_' + Date.now().toString(36),
      track: 'resume', lang: lang, seniority_band: '경력직',
      target_role: jobVal || (lang === 'en' ? 'Resume-tailored interview' : '이력서 맞춤 면접'),
      estimated_minutes: Math.max(8, ordered.length * 2),
      created_at: new Date().toISOString(),
      questions: ordered.map((q, i) => ({
        no: i + 1, qid: 'rhq' + (i + 1), kind: 'resume', guide_ref: 'RESUME',
        question: q.question, intent: q.intent || '', focus: q.focus || '',
        follow_ups: (Array.isArray(q.follow_ups) && q.follow_ups.length) ? q.follow_ups : [
          { trigger: 'always', probe: (lang === 'en' ? 'Can you add the numbers and what you personally did?' : '그 경험에서 본인이 직접 한 부분과 수치를 한 가지만 더 구체적으로 말씀해 주세요.'), guide_ref: 'RESUME' },
          { trigger: 'metric_missing', probe: (lang === 'en' ? 'What were the numbers before and after?' : '그 성과를 숫자로 말씀해 주시겠어요? 전후 수치와 기간이 있으면 더 좋습니다.'), guide_ref: 'CORE-05' }
        ]
      })),
      source: S.resumeSource === 'ai' ? 'ai' : 'local'
    };
  }

  function startHeroInterview(rotateTo) {
    if (!S.resumeQuestions.length) return;
    if (!(window.MO && typeof MO.startResumeTrack === 'function')) return;
    const paper = paperFromHero(S.resumeQuestions, rotateTo || 0);
    const ok = MO.startResumeTrack(paper);
    if (ok) toast('🎤 이력서 밀착 면접을 시작해요 — 면접이 끝나면 입력한 이력서는 자동 삭제돼요.');
  }

  async function onHeroGenerate() {
    const ta = $('#rhResumeText');
    const raw = ta ? ta.value : '';
    const masked = maskResume(raw);
    S.resumeHits = masked.count;
    const text = String(masked.text || '').trim();
    if (text.length < 30) {
      rhSetStatus('이력서·경력·프로젝트 내용을 30자 이상 붙여넣어 주세요.', true);
      if (ta) ta.focus();
      return;
    }
    if (ta && masked.count > 0) ta.value = String(masked.text).slice(0, 6000);
    S.resumeMasked = text.slice(0, 6000);
    const lang = (window.MO && MO.ai && MO.ai.lang === 'en') ? 'en' : 'ko';
    const btn = $('#rhGenerateBtn');
    const oldLabel = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '🎯 이력서에 맞는 질문을 만들고 있어요…'; }
    rhSetStatus((S.resumeHits ? '🔒 민감정보 ' + S.resumeHits + '건을 가렸어요. ' : '') + '맞춤 질문을 준비하고 있어요…', false);
    const t0 = performance.now();
    let qs = null; let source = 'local'; let ms = null; let fallbackReason = '';
    if (S.routerBase) {
      const res = await routerApi('/api/resume-questions', {
        resume_text: S.resumeMasked, lang: lang, count: 4,
        target_role: ($('#aiJob') && $('#aiJob').value.trim()) || ''
      }, 9500);
      if (res.ok && res.data && res.data.data && res.data.data.questions) {
        qs = normalizeQuestions(res.data.data.questions, lang);
        if (qs && qs.length >= 3) { source = 'ai'; ms = (res.data && res.data.latency_ms) || Math.round(performance.now() - t0); S.routerOnline = true; }
      } else {
        fallbackReason = res.error || 'FALLBACK';
        if (res.status === 0) S.routerOnline = false;
      }
    }
    if (!qs || qs.length < 3) {
      qs = localResumeQuestions(S.resumeMasked, lang);
      source = 'local';
      ms = Math.round(performance.now() - t0);
    }
    S.resumeQuestions = qs;
    S.resumeSource = source;
    S.resumeLatency = ms;
    if (btn) { btn.disabled = false; btn.textContent = oldLabel || '🎯 이력서 맞춤 질문 받기 →'; }
    renderResumeQuestions();
    updateModeBadge();
    const note = source === 'ai'
      ? '✨ AI가 이력서에 맞는 질문 ' + qs.length + '개를 만들었어요 (' + ms + 'ms). 질문을 누르면 바로 연습돼요.'
      : '🟢 로컬 규칙 엔진이 질문 ' + qs.length + '개를 만들었어요.' + (fallbackReason ? ' (AI 연결 대기 — 고급 코칭은 연결 후)' : '');
    rhSetStatus(note, false);
    try { if (window.MO && MO.toast) toast('이력서 맞춤 질문 ' + qs.length + '개가 준비됐어요!'); } catch (e) {}
    try { const q = $('#rhQuestions'); if (q && q.scrollIntoView) q.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
  }

  function wipeHeroResume(reason) {
    const ta = $('#rhResumeText'); if (ta) ta.value = '';
    try { resetRhUpload(false); } catch (e) {}
    S.resumeMasked = ''; S.resumeQuestions = []; S.resumeSource = ''; S.resumeLatency = null; S.resumeHits = 0;
    const q = $('#rhQuestions'); if (q) { q.hidden = true; q.innerHTML = ''; }
    rhSetStatus('', false);
    const radios = $$('input[name="rhRetention"]');
    radios.forEach(r => { r.checked = (r.value === 'auto'); });
    S.retention = 'auto';
    if (reason && reason !== 'silent') { /* auto-deleted silently by design */ }
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ② '외롭지 않은' 1:1 옆자리 AI 코치 — 로컬 규칙 코치 + Router 연결
     ═══════════════════════════════════════════════════════════════════════ */
  function currentContext() {
    const ai = (window.MO && MO.ai) || {};
    const answers = Array.isArray(ai.answers) ? ai.answers : [];
    const lastAns = answers.length ? answers[answers.length - 1] : null;
    const inputEl = $('#ansInput');
    const inputVal = (inputEl && inputEl.value || '').trim();
    const phase = ai.phase || 'answering';
    let question = '';
    if (ai.inTail && ai.pendingTail) question = ai.pendingTail.text || '';
    else if (ai.currentMain) question = ai.currentMain || '';
    if (!question && lastAns) question = lastAns.q || '';
    let answer = '';
    if (phase === 'coaching' && lastAns) answer = lastAns.a || '';
    if (inputVal.length >= 5) answer = inputVal;
    else if (!answer && lastAns) answer = lastAns.a || '';
    if (!answer && inputVal) answer = inputVal;
    const inRoom = !!(document.getElementById('aiRoom') && !document.getElementById('aiRoom').hidden);
    return { question, answer, job: ai.job || '', lang: ai.lang || 'ko', phase, lastAns, inRoom, mode: ai.mode || 'standard' };
  }

  function sentenceSplit(s) { return String(s || '').split(/(?<=[.!?。？！])\s+|\n+/).map(x => x.trim()).filter(Boolean); }
  function firstSentence(s, max) {
    const parts = sentenceSplit(s);
    const t = (parts[0] || String(s || '').trim());
    const lim = max || 85;
    return t.length > lim ? t.slice(0, lim) + '…' : t;
  }
  function fillerCount(s) { return (String(s || '').match(/(?:^|\s)(?:어+|음+|그+|저기+|뭐+)(?=[\s,.!?]|$)/g) || []).length; }

  const LC_TEXT = {
    ko: {
      noAnswer: '아직 답변이 없어요. 아래 입력칸에 답변을 적거나 🎤로 말해 본 뒤 다시 “이 답변 괜찮아?”를 눌러 주세요.',
      howNoAnswer: '좋아요, 구조부터 잡아볼게요. 첫 문장에 결론(핵심 성과)을 두고 → “상황 한 줄 → 제가 직접 한 행동 → 결과(숫자)” 순서로 말해 보세요. 60~90초(250~350자)면 충분해요.',
      retryLine: '자, 이렇게 한 번 더 말해볼까요? 🔁 “다시 말해볼게!”를 눌러도 좋아요.',
      greeting: '옆에 앉아 있을게요! 답변 중에 막히거나 궁금하면 언제든 멈추고 물어보세요. "이 답변 괜찮아?", "어떻게 말하면 좋을까?" 나도 좋아요.'
    },
    en: {
      noAnswer: 'No answer yet. Type or say your answer first, then tap "Is this answer okay?" again.',
      howNoAnswer: 'Let\'s set the structure first: lead with the conclusion, then situation in one line, what you personally did, and the result with numbers. 60-90 seconds is enough.',
      retryLine: 'Now say it once more — lead with the conclusion. Tap "Try again!" whenever you are ready.',
      greeting: 'I\'m right here beside you. Pause any time and ask me — "Is this answer okay?" or "How should I say it?"'
    }
  };

  function localAfter(answer, x, lang) {
    const en = lang === 'en';
    const core = firstSentence(answer, 70).replace(/[.?!。？！]+$/, '').trim();
    if (!core) return '';
    const hasNum = !!(x && x.digits > 0);
    const hasOwn = !!(x && x.own > 0);
    if (en) {
      if (hasNum && hasOwn) return `"${core}." Put this first as your headline, then add one sentence: "As a result, X improved by Y%."`;
      if (hasNum) return `"I personally ${core.replace(/^I\s+/i, '').replace(/^my\s+/i, 'led my ')}." Add "I personally" so your ownership is clear.`;
      return `Start with "${core}" and finish with a result: "I personally did X, and Y improved by Z%."`;
    }
    if (hasNum && hasOwn) return `“${core}.”를 첫 문장(결론)으로 두고, 바로 뒤에 “그래서 ○○가 □□% 좋아졌어요.”로 결과를 한 번 더 강조해 보세요.`;
    if (hasNum) return `“제가 직접 ${core.replace(/^저는\s*|^나는\s*|^제가\s*/, '')}.”처럼 ‘제가 직접’을 붙여 본인 기여를 분명히 하고, 결과 문장을 이어 말해 보세요.`;
    return `“${core}”를 결론으로 두고, 이어서 “제가 직접 [핵심 행동]해서 [전·후 수치]가 [몇 %] 좋아졌어요.”를 붙여 한 문장으로 마무리해 보세요.`;
  }

  /* v1.5.3 — 면접 답변 칸에 들어온 '코칭 질문'(이렇게 말하면 될까? 어디를 강조할까? 등)에 대한
     로컬 코치 답변. 점수를 매기지 않고 ① 질문의 핵심 ② 방향 조언·강조 포인트 ③ 추천 문장 예시를 준다. */
  function coachAskCore(question){
    const q = String(question || '');
    if (/자기소개|1분\s*소개/.test(q)) return '질문의 핵심은 1분 안에 핵심 경험 1~2개와 직무 적합성을 결론부터 보여 주는 거예요.';
    if (/지원\s*동기|지원한\s*이유|왜\s/.test(q)) return '질문의 핵심은 “왜 이 회사·이 직무인지”를 내 경험 한 가지와 연결해 첫 문장에 결론으로 말하는 거예요.';
    if (/강점|장점/.test(q)) return '질문의 핵심은 강점 하나를 실제 사례와 수치로 증명하는 거예요. 강점을 나열하지 말고 사례 하나로 보여 주세요.';
    if (/약점|단점|실패|어려|극복/.test(q)) return '질문의 핵심은 약점·실패를 솔직히 말하고, 어떻게 보완·극복했는지 행동으로 보여 주는 거예요.';
    if (/갈등|협업|팀|리더십|조율/.test(q)) return '질문의 핵심은 갈등·협업 상황에서 내가 직접 한 행동과 그 결과를 구체적으로 보여 주는 거예요.';
    if (/STAR|사례|성과|경험/.test(q)) return '질문의 핵심은 상황→과제→행동→결과(STAR) 구조예요. 특히 “제가 직접 한 행동”과 숫자로 된 결과가 가장 중요해요.';
    if (/입사|포부|5년|계획|앞으로/.test(q)) return '질문의 핵심은 입사 후 6개월~1년에 무엇을 어떻게 해낼지 구체적인 행동으로 보여 주는 거예요.';
    return '질문의 핵심은 결론을 첫 문장에 두고, 상황→행동→결과(숫자·본인 기여) 순서로 말하는 거예요.';
  }
  function buildCoachAsk(ctx, userText){
    const en = ctx.lang === 'en';
    const question = String(ctx.question || '').trim();
    const ask = String(userText || '').trim();
    const core = coachAskCore(question);
    const emphasize = /강조|어디를|포인트/.test(ask)
      ? '강조 포인트는 첫 문장의 결론과 마지막의 숫자 성과예요. 그 두 군데를 한 박자 쉬며 또박또박 말해 보세요.'
      : /소개|1분|도입/.test(ask)
        ? '소개는 “한 줄 정체성 → 핵심 경험 1~2개 → 이 직무와의 연결” 순서로 짧게 하세요. 첫 10초에 나를 한 문장으로 정의하면 돼요.'
        : '지금 말하려는 방향은 좋아요. 길게 늘리기보다 “제가 직접 ○○해서 ○○가 개선됐어요” 한 문장으로 압축하고, 결과 숫자를 뒤에 붙여 보세요.';
    const example = en
      ? 'Lead with "I personally [key action] and as a result [metric] improved from [before] to [after]." Then add: "The hardest part was [problem], and I solved it by [action]."'
      : '“제가 직접 [핵심 행동]을 [구체적 방법]으로 바꿔 [지표]가 [전]→[후]로 개선됐습니다.” 이어서 “그중 [어려웠던 점]은 [이렇게] 해결한 게 가장 큰 성과였습니다.”';
    return {
      tone: 'tip',
      verdict: en ? 'Coach mode — I will not score this. Your question is unchanged.' : '🎧 코칭 모드예요 — 점수를 매기지 않았어요. 지금 질문과 진행 단계는 그대로 유지돼요.',
      points: [core, emphasize],
      before: '',
      after: example,
      retry_line: en ? 'When ready, answer the same question again — I will score it then.' : '준비되면 같은 질문에 답을 다시 적거나 말해 주세요. 그때 점수로 매겨 드릴게요.'
    };
  }

  /* 로컬 규칙 코치 — Worker 미연결·실패 시에도 4단 구조(판정·포인트·Before→After·다시 말해보기)를 그대로 제공 */
  function buildLocalCoach(ctx, kind, userText) {
    const en = ctx.lang === 'en';
    const T = en ? LC_TEXT.en : LC_TEXT.ko;
    const answer = String(ctx.answer || '').trim();
    const question = String(ctx.question || '').trim();
    const shortAnswer = answer.replace(/\s+/g, '').length < 8;
    const x = (!shortAnswer && window.MO && typeof MO.analyzeText === 'function') ? MO.analyzeText(answer, ctx.job || '', ctx.lang) : null;

    if (shortAnswer && (kind === 'how' || kind === 'structure' || !ctx.inRoom)) {
      const after = en
        ? 'Example: "My biggest win was cutting response time by 30% — I personally redesigned the intake flow and tracked the change for six weeks."'
        : '예: “제가 직접 문의 접수 흐름을 바꿔서 응답 시간이 30% 줄었어요. 6주 동안 전후 수치로 확인했어요.”';
      return {
        tone: 'tip',
        verdict: en ? 'Let\'s set the structure first — one sentence per step.' : '좋아요, 구조부터 잡아볼게요!',
        points: [
          en ? 'Lead with the conclusion (your key result) in the first sentence.' : '첫 문장에 결론(핵심 성과)부터 — “제가 ~해서 ○○가 좋아졌어요.”',
          en ? 'Then situation → what you personally did → result with numbers.' : '이어서 상황 한 줄 → 제가 직접 한 행동 → 결과(숫자) 순서로.'
        ],
        before: '',
        after: after,
        retry_line: en ? 'Now try one answer, 60-90 seconds. Then tap "Is this answer okay?"' : '자, 60~90초 분량으로 한 번 말해 보세요. 끝나면 “이 답변 괜찮아?”를 눌러 주세요.'
      };
    }

    if (shortAnswer) {
      return { tone: 'ok', verdict: en ? 'Almost there — add a bit more.' : '괜찮아요, 시작은 좋아요! 조금만 더 채워 볼까요?', points: [T.noAnswer], before: answer ? firstSentence(answer, 60) : '', after: '', retry_line: T.retryLine };
    }

    const len = x ? x.len : answer.replace(/\s+/g, '').length;
    const digits = x ? x.digits : (answer.match(/\d+/g) || []).length;
    const own = x ? x.own : (answer.match(/제가|직접|저는|본인|주도|맡아|해냈|이끌|설계/g) || []).length;
    const star = x ? x.star : /상황|과제|행동|결과/.test(answer);
    const outcome = x ? x.outcome : /성과|개선|달성|절감|증가|단축|올렸|높였|만족|매출|성장/.test(answer);
    const sentences = sentenceSplit(answer);
    const avgSentLen = Math.round(answer.replace(/\s+/g, '').length / Math.max(1, sentences.length));
    const fillers = fillerCount(answer);

    let tone = 'ok';
    let verdict = en ? 'Okay! The core is there.' : '괜찮아요! 핵심은 잘 잡혔어요.';
    if (digits > 0 && (outcome || own > 0) && len >= 80 && len <= 420) { tone = 'good'; verdict = en ? 'This part is good — numbers and your role stand out!' : '이 부분은 좋아요! 숫자와 본인 기여가 잘 드러나요.'; }
    if (len < 70) { tone = 'tip'; verdict = en ? 'It\'s a good start — add a bit more detail.' : '괜찮아요! 방향은 맞아요. 조금만 더 길게 말해 볼까요?'; }
    if (len > 420) { tone = 'tip'; verdict = en ? 'Good substance — let\'s tighten it.' : '좋아요! 다만 조금 길어요. 결론부터 짧게 다듬어 볼게요.'; }
    if (kind === 'harder') { tone = 'tip'; verdict = en ? 'Good — now let\'s make it sharper and result-first.' : '좋아요! 이제 결과 중심으로 더 세게 말해 볼게요.'; }

    const pts = [];
    if (len < 70) pts.push(en ? `A bit longer: you are at ${len} characters. Aim for 60-90 seconds (about 110-170 words) with situation → action → result.` : `조금만 더 길게 — 지금 ${len}자예요. 60~90초(250~350자)로 상황→행동→결과를 채워 보세요.`);
    if (len > 420) pts.push(en ? `A bit shorter: lead with the conclusion in the first two sentences and keep one example.` : `조금만 더 짧게 — 결론을 첫 두 문장에 두고 사례는 하나만 남겨 보세요.`);
    if (digits === 0) pts.push(en ? 'Add one number — instead of "improved", say "cut handling time by 25%".' : '성과를 숫자 하나로 — “개선했다” 대신 “처리 시간 25% 단축”처럼 전·후 수치를 붙여 보세요.');
    if (own === 0) pts.push(en ? 'Add one sentence starting with "I personally…" to separate your contribution from the team\'s.' : '“제가 직접 ~했어요”처럼 본인 기여를 한 문장 넣어 보세요.');
    if (!star) pts.push(en ? 'Lead with the conclusion, then situation → action → result.' : '첫 문장에 결론부터! 상황→행동→결과 순서로 말하면 구조가 잡혀요.');
    if (fillers >= 2) pts.push(en ? `You used filler words ${fillers} times. Pause briefly instead of saying "um".` : `추임새(“어·음·그”)가 ${fillers}번 들려요. 잠깐 멈추고 다음 문장을 이어가면 더 또박또박 들려요.`);
    if (avgSentLen > 60) pts.push(en ? 'Your sentences are long. Break them around 15-20 words so the emphasis lands.' : '한 문장이 길어요. 20~30자 안팎으로 끊어 말하면 강조가 살아나요.');
    if (kind === 'harder' && !(digits > 0 && outcome)) pts.push(en ? 'Put the result first: "As a result, X improved by Y%." Then explain how.' : '결과를 맨 앞으로 — “그 결과 ○○가 □○% 좋아졌어요.”를 먼저 말하고 방법을 설명하세요.');
    if (!pts.length) pts.push(en ? 'Slow down one beat on the result sentence so it stands out.' : '결과 문장에는 한 박자 쉬며 강조해 보세요. 말 속도는 지금이 딱 좋아요.');
    if (kind === 'structure' || kind === 'how') pts.unshift(en ? 'Structure: conclusion → situation → what I did → result with numbers.' : '구조: 결론 → 상황 → 제가 한 행동 → 결과(숫자) 순서로 정리해요.');

    return {
      tone: tone,
      verdict: verdict,
      points: pts.slice(0, 2),
      before: firstSentence(answer, 70),
      after: localAfter(answer, x, ctx.lang),
      retry_line: T.retryLine
    };
  }

  function lcBubble(role, html, cls) {
    const log = $('#lcLog');
    if (!log) return null;
    const el = document.createElement('div');
    el.className = 'lc-msg ' + (role === 'user' ? 'lc-user' : 'lc-coach') + (cls ? ' ' + cls : '');
    el.innerHTML = (role === 'user' ? '<span class="lc-who">나</span>' : '<span class="lc-who">🎧 코치</span>') + '<div class="lc-bubble">' + html + '</div>';
    log.appendChild(el);
    try { el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    return el;
  }

  function coachBubbleHTML(data, meta) {
    const tone = data.tone || 'ok';
    const pts = Array.isArray(data.points) ? data.points : [];
    const srcLabel = meta.source === 'ai' ? '✨ Google Gemini 3.5 Flash Lite' : '🟢 로컬 규칙 코치';
    const ms = meta.ms != null ? ' · ' + meta.ms + 'ms' : '';
    return (
      '<div class="lc-verdict tone-' + esc(tone) + '">' + esc(data.verdict || '') + '</div>' +
      (pts.length ? '<ul class="lc-points">' + pts.map(p => '<li>' + esc(p) + '</li>').join('') + '</ul>' : '') +
      ((data.before || data.after) ?
        '<div class="lc-ba">' +
          (data.before ? '<div class="lc-before"><span>Before</span>' + esc(data.before) + '</div>' : '') +
          (data.after ? '<div class="lc-after"><span>After</span>' + esc(data.after) + '</div>' : '') +
        '</div>' : '') +
      (data.retry_line ? '<div class="lc-retry-line">' + esc(data.retry_line) + '</div>' : '') +
      '<div class="lc-foot">' + srcLabel + ms + ' · 저장 안 함</div>'
    );
  }

  function lcLogGreeting() {
    const log = $('#lcLog');
    if (!log) return;
    if (log.children.length) return;
    const T = LC_TEXT[(window.MO && MO.ai && MO.ai.lang === 'en') ? 'en' : 'ko'];
    lcBubble('coach', '<div class="lc-greet">' + esc(T.greeting) + '</div>');
  }

  function lcKindToText(kind) {
    const en = (window.MO && MO.ai && MO.ai.lang === 'en');
    const map = {
      check: en ? 'Is this answer okay?' : '이 답변 괜찮아?',
      how: en ? 'How should I say it?' : '어떻게 말하면 좋을까?',
      harder: en ? 'Make it stronger — result first.' : '더 세게 말해줘 (결과 중심으로)',
      structure: en ? 'Help me structure it first.' : '구조부터 잡아줘'
    };
    return map[kind] || '';
  }

  async function askLiveCoach(kind, freeText) {
    if (S.lcBusy) return;
    const isAsk = kind === 'ask';
    const ctx = currentContext();
    const en = ctx.lang === 'en';
    const userText = String(freeText || lcKindToText(kind) || '').trim();
    if (!userText) return;
    openOv('ovLiveCoach');
    lcLogGreeting();
    lcBubble('user', esc(userText));
    S.lcHistory.push({ role: 'user', text: userText });
    S.lcSeq += 1;
    const turnId = 'lc_' + S.lcSeq + '_' + Date.now().toString(36);
    const waitEl = lcBubble('coach', '<div class="lc-typing"><i></i><i></i><i></i> 코치가 답하고 있어요…</div>', 'is-wait');
    S.lcBusy = true;
    const t0 = performance.now();
    let data = null; let source = 'local'; let ms = null; let fbReason = '';

    const hasAnswer = String(ctx.answer || '').trim().length >= 8;
    const offlineNoAnswer = !ctx.inRoom && !freeText && kind === 'check';

    if (S.routerBase && !offlineNoAnswer) {
      const askBody = {
        question: ctx.question || '', answer: isAsk ? '' : (ctx.answer || ''), user_message: userText.slice(0, 300),
        job: ctx.job || '', lang: ctx.lang, turn_id: turnId,
        history: S.lcHistory.slice(-4).map(h => ({ role: h.role, text: String(h.text || '').slice(0, 200) }))
      };
      if (isAsk) askBody.mode = 'ask';
      const res = await routerApi('/api/live-coach', askBody, 4800);
      if (res.ok && res.data && res.data.data) {
        data = res.data.data; source = 'ai';
        ms = (res.data.latency_ms != null) ? res.data.latency_ms : Math.round(performance.now() - t0);
        S.routerOnline = true;
      } else {
        fbReason = res.error || 'FALLBACK';
        if (res.status === 0 || res.error === 'TIMEOUT' || res.error === 'NETWORK') S.routerOnline = false;
      }
    }
    if (!data) {
      data = isAsk ? buildCoachAsk(ctx, userText) : buildLocalCoach(ctx, kind, userText);
      source = 'local';
      ms = Math.round(performance.now() - t0);
    }
    S.lcBusy = false;
    if (waitEl && waitEl.parentNode) waitEl.parentNode.removeChild(waitEl);
    S.lastCoach = Object.assign({ source: source, ms: ms, kind: kind, fallback: fbReason }, data);
    lcBubble('coach', coachBubbleHTML(data, { source: source, ms: ms }) + (hasAnswer ? '<button type="button" class="lc-chip lc-inline-retry" data-lc-retry="1">🔁 다시 말해볼게!</button>' : ''));
    S.lcHistory.push({ role: 'coach', text: [data.verdict].concat(data.points || []).join(' ').slice(0, 240) });
    if (S.lcHistory.length > 8) S.lcHistory = S.lcHistory.slice(-8);
    updateModeBadge();
  }

  /* "다시 말해볼게!" — 같은 질문으로 답변을 다시 한다(코칭 카드 접기·입력칸 복원) */
  function retryAnswer() {
    closeOv('ovLiveCoach');
    const ai = (window.MO && MO.ai) || null;
    const room = document.getElementById('aiRoom');
    const inRoom = !!(room && !room.hidden);
    if (!ai || !inRoom) {
      const rh = $('#rhResumeText');
      if (rh) { try { rh.focus({ preventScroll: false }); rh.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} }
      toast('이력서를 붙여넣거나 면접방에서 답해 본 뒤 “다시 말해볼게!”를 눌러 주세요.');
      return false;
    }
    if (ai.phase === 'coaching') {
      const cards = $$('#chatLog .coach');
      const last = cards[cards.length - 1];
      if (last && window.MO && typeof MO.editLastAnswer === 'function') {
        try { MO.editLastAnswer(last); } catch (e) {}
        toast('좋아요! 같은 질문으로 다시 말해볼게요 — 코치의 After 문장을 참고해 보세요.');
        const ta = $('#ansInput');
        if (ta) setTimeout(() => { try { ta.focus({ preventScroll: true }); ta.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} }, 80);
        return true;
      }
    }
    if (ai.phase === 'answering') {
      const ta = $('#ansInput');
      if (ta) { try { ta.focus({ preventScroll: true }); ta.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {} }
      const after = S.lastCoach && S.lastCoach.after;
      toast(after ? '좋아요, 다시 말해볼게요! 코치가 다듬은 문장을 참고해 말해 보세요.' : '좋아요, 같은 질문으로 다시 말해볼게요! 🎤 버튼을 누르거나 입력칸에 적어 보세요.');
      return true;
    }
    return false;
  }

  /* ═══════════════════════════════════════════════════════════════════════
     이벤트 바인딩
     ═══════════════════════════════════════════════════════════════════════ */
  function bindHero() {
    const gen = $('#rhGenerateBtn');
    if (gen) gen.addEventListener('click', onHeroGenerate);
    const qwrap = $('#rhQuestions');
    if (qwrap) qwrap.addEventListener('click', e => {
      const ask = e.target.closest('[data-rh-ask]');
      if (ask) { startHeroInterview(Number(ask.dataset.rhAsk) || 0); return; }
      const st = e.target.closest('[data-rh-start]');
      if (st) { startHeroInterview(0); return; }
    });
    const ta = $('#rhResumeText');
    if (ta) ta.addEventListener('input', () => { if ($('#rhErr') && !$('#rhErr').hidden) rhSetStatus('', false); });
    const radios = $$('input[name="rhRetention"]');
    radios.forEach(r => r.addEventListener('change', () => {
      if (r.disabled) return;
      S.retention = r.value === 'account' ? 'account' : 'auto';
      toast(S.retention === 'auto' ? '🔒 면접이 끝나면 즉시 자동 삭제돼요(저장 안 함).' : '내 계정에 저장해 두고 계속 연습해요.');
    }));
    /* 비활성 ② 라디오를 눌렀을 때 안내 */
    $$('.rh-radio.is-disabled').forEach(lb => lb.addEventListener('click', e => {
      e.preventDefault();
      toast('회원 로그인 기능 오픈 시 저장 가능해요. 지금은 면접이 끝나면 자동 삭제돼요.');
    }));
    /* v1.5.3 이력서 파일 첨부 — 파일 선택 · 드래그 앤 드롭 · 파일 빼기 */
    const fileInp = $('#rhResumeFile');
    if (fileInp) fileInp.addEventListener('change', () => {
      const f = fileInp.files && fileInp.files[0];
      if (f) handleResumeFile(f);
    });
    const dz = $('#rhDropZone');
    if (dz) {
      const stopEv = e => { try { e.preventDefault(); e.stopPropagation(); } catch (er) {} };
      ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { stopEv(e); dz.classList.add('is-drag'); }));
      ['dragleave', 'dragend'].forEach(ev => dz.addEventListener(ev, e => { stopEv(e); dz.classList.remove('is-drag'); }));
      dz.addEventListener('drop', e => {
        stopEv(e); dz.classList.remove('is-drag');
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) handleResumeFile(f);
      });
      dz.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); if (fileInp) fileInp.click(); } });
    }
    const fileRm = $('#rhFileRemove');
    if (fileRm) fileRm.addEventListener('click', removeResumeFile);
    const coachBtn = $('#rhCoachBtn');
    if (coachBtn) coachBtn.addEventListener('click', () => {
      openOv('ovLiveCoach'); lcLogGreeting();
      if (S.resumeMasked && !String($('#rhResumeText') && $('#rhResumeText').value || '').trim()) {
        // already wiped
      }
    });
  }

  function bindLiveCoach() {
    const quick = $('#lcQuick');
    if (quick) quick.addEventListener('click', e => {
      const b = e.target.closest('[data-lc-quick]');
      if (!b) return;
      const k = b.dataset.lcQuick;
      if (k === 'retry') { retryAnswer(); return; }
      if (k === 'open') { openOv('ovLiveCoach'); lcLogGreeting(); return; }
      askLiveCoach(k);
    });
    const sheet = $('#ovLiveCoach');
    if (sheet) sheet.addEventListener('click', e => {
      const ask = e.target.closest('[data-lc-ask]');
      if (ask) { askLiveCoach(ask.dataset.lcAsk); return; }
      const rt = e.target.closest('[data-lc-retry]');
      if (rt) { retryAnswer(); return; }
    });
    const form = $('#lcForm');
    if (form) form.addEventListener('submit', e => {
      e.preventDefault();
      const inp = $('#lcInput');
      const v = inp ? inp.value.trim() : '';
      if (!v) { if (inp) inp.focus(); return; }
      if (inp) inp.value = '';
      askLiveCoach('free', v);
    });
  }

  /* 면접 종료 시 이력서·질문 즉시 삭제(기본값 자동 삭제) */
  function onInterviewEnd(reason) {
    S.lcHistory = []; S.lastCoach = null; S.lcBusy = false;
    const log = $('#lcLog'); if (log) log.innerHTML = '';
    wipeHeroResume(reason || 'silent');
  }

  function configure(opts) {
    opts = opts || {};
    if (opts.routerBase !== undefined) { S.routerBase = String(opts.routerBase || '').trim().replace(/\/+$/, ''); refreshRouterHealth(); }
    return S;
  }

  function init() {
    S.routerBase = readMetaRouterBase();
    S.routerOnline = false;
    updateModeBadge();
    bindHero();
    bindLiveCoach();
    refreshRouterHealth();
    try { window.addEventListener('pagehide', () => { wipeHeroResume('silent'); }); } catch (e) {}
  }

  /* 테스트·디버그 훅 */
  window.PICK_LIVE = {
    version: VERSION,
    state: S,
    configure,
    refreshRouterHealth,
    routerApi,
    maskResume,
    handleResumeFile,
    removeResumeFile,
    renderRhFileBadge,
    onHeroGenerate,
    renderResumeQuestions,
    localResumeQuestions,
    normalizeQuestions,
    startHeroInterview,
    wipeHeroResume,
    askLiveCoach,
    askCoachQuestion(text) { return askLiveCoach('ask', String(text || '')); },
    buildCoachAsk,
    buildLocalCoach,
    retryAnswer,
    onInterviewEnd,
    currentContext,
    paperFromHero,
    openCoach() { openOv('ovLiveCoach'); lcLogGreeting(); },
    getState() {
      return {
        routerBase: S.routerBase, routerOnline: S.routerOnline, routerChecked: S.routerChecked, routerModel: S.routerModel,
        retention: S.retention, resumeHits: S.resumeHits, resumeLen: S.resumeMasked.length,
        resumeFile: S.resumeFile ? Object.assign({}, S.resumeFile) : null,
        resumeCount: S.resumeQuestions.length, resumeSource: S.resumeSource, resumeLatency: S.resumeLatency,
        lcBusy: S.lcBusy, lcHistory: S.lcHistory.length, lastCoach: S.lastCoach
      };
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
