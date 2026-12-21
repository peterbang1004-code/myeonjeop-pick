/* ═══════════════════════════════════════════════════════════════════════════
   면접픽 관리자 · CEO 대시보드 (admin.js) — 고객 화면(index.html/app.js)과 완전 분리
   · 토큰 없으면 게이트만 표시(데이터 요청 0) · 세션 토큰은 sessionStorage 에만(15분 유효)
   · 10분 무입력 자동 잠금 · 화면이 보일 때만 5초 폴링(숨김 시 중지)
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Number(n || 0).toLocaleString('ko-KR');
  const KEY = 'mp_v15_admin_token';
  const IDLE_LOCK_MS = 10 * 60 * 1000;
  const POLL_MS = 5000;

  const A = {
    apiBase: '', token: null, locked: true, lastActivity: Date.now(), pollTimer: null, idleTimer: null,
    overview: null, feed: [], lastError: '', lastUpdated: 0
  };
  function readMetaBase() { try { const m = document.querySelector('meta[name="pick-api-base"]'); return (m && m.content || '').trim().replace(/\/+$/, ''); } catch (e) { return ''; } }

  function api(path, opt) {
    opt = opt || {};
    if (!A.apiBase) return Promise.resolve({ ok: false, status: 0, error: 'NO_API' });
    const ctrl = new AbortController();
    const to = setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, opt.timeoutMs || 8000);
    const headers = { 'Content-Type': 'application/json', 'X-Client': 'pick-admin/1.5' };
    if (A.token && !opt.noAuth) headers['Authorization'] = 'Bearer ' + A.token;
    return fetch(A.apiBase + path, { method: opt.method || 'GET', headers, body: opt.body !== undefined ? JSON.stringify(opt.body) : undefined, signal: ctrl.signal, cache: 'no-store' })
      .then(res => res.json().catch(() => null).then(data => ({ ok: res.ok && !!(data && data.ok), status: res.status, data })))
      .catch(err => ({ ok: false, status: 0, error: (err && err.name === 'AbortError') ? 'TIMEOUT' : 'NETWORK', data: null }))
      .finally(() => clearTimeout(to));
  }

  function setGateError(msg) { const e = $('#gateErr'); if (e) e.textContent = msg || ''; }
  function showGate() {
    const g = $('#gate'), d = $('#dash'); if (g) g.classList.remove('hidden'); if (d) d.classList.add('hidden');
    const b = $('#liveBadge'); if (b) { b.classList.add('off'); }
    const lt = $('#liveText'); if (lt) lt.textContent = '잠금';
    stopPolling();
  }
  function showDash() {
    const g = $('#gate'), d = $('#dash'); if (g) g.classList.add('hidden'); if (d) d.classList.remove('hidden');
    const b = $('#liveBadge'); if (b) b.classList.remove('off');
    const lt = $('#liveText'); if (lt) lt.textContent = 'LIVE 5초';
  }
  function setToken(t, remember) {
    A.token = t || null;
    A.locked = !A.token;
    try { if (A.token) sessionStorage.setItem(KEY, A.token); else sessionStorage.removeItem(KEY); } catch (e) {}
    if (A.token) { A.lastActivity = Date.now(); showDash(); startPolling(); loadAll(); }
    else showGate();
  }
  function lock(reason) {
    A.token = null; A.locked = true;
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    showGate();
    if (reason) setGateError(reason);
  }
  function touch() { A.lastActivity = Date.now(); }
  function checkIdle() { if (A.token && Date.now() - A.lastActivity > IDLE_LOCK_MS) lock('10분 무입력으로 자동 잠금됐어요. 다시 로그인해 주세요.'); }

  function startPolling() {
    stopPolling();
    A.pollTimer = setInterval(() => {
      if (!A.token || A.locked) return;
      if (document.visibilityState !== 'visible') return; /* 숨김·비활성 시 폴링 중지 */
      loadAll();
    }, POLL_MS);
  }
  function stopPolling() { if (A.pollTimer) { clearInterval(A.pollTimer); A.pollTimer = null; } }

  /* ── 로그인 ── */
  function otpRequest(email) {
    return api('/v1/admin/otp/request', { method: 'POST', noAuth: true, body: { email: String(email || '').trim() } }).then(res => {
      const st = $('#otpStatus');
      if (st) st.textContent = res.ok ? '요청됐어요. 메일함에서 6자리 코드를 확인해 주세요.' : '요청을 보내지 못했어요.';
      return res;
    });
  }
  function login(email, otp) {
    return api('/v1/admin/session', { method: 'POST', noAuth: true, body: { email: String(email || '').trim(), otp: String(otp || '').trim() } }).then(res => {
      if (res.ok && res.data && res.data.ok && res.data.token) { setGateError(''); setToken(res.data.token); return true; }
      setGateError('관리자 인증에 실패했어요. 코드를 확인해 주세요.');
      return false;
    });
  }
  function loginBootstrap(token) {
    return api('/v1/admin/session', { method: 'POST', noAuth: true, body: { bootstrap_token: String(token || '').trim() } }).then(res => {
      if (res.ok && res.data && res.data.ok && res.data.token) { setGateError(''); setToken(res.data.token); return true; }
      setGateError('부트스트랩 토큰이 올바르지 않거나 설정되지 않았어요.');
      return false;
    });
  }

  /* ── 데이터 로드 ── */
  function loadAll() {
    if (!A.token) return Promise.resolve(false);
    touch();
    return Promise.all([loadOverview(), loadFeed(), loadInvites()]).then(arr => arr[0]);
  }
  function loadOverview() {
    return api('/v1/admin/overview?range=7').then(res => {
      if (res.status === 401) { lock('세션이 만료됐어요. 다시 로그인해 주세요.'); return false; }
      if (!(res.ok && res.data && res.data.overview)) { A.lastError = (res.data && res.data.error && res.data.error.code) || res.error || 'ERROR'; return false; }
      A.overview = res.data.overview; A.lastUpdated = Date.now(); A.lastError = '';
      renderOverview(A.overview);
      return true;
    });
  }
  function loadFeed() {
    return api('/v1/admin/feed?since=' + (Date.now() - 3600000)).then(res => {
      if (res.ok && res.data && Array.isArray(res.data.events)) { A.feed = res.data.events; renderFeed(A.feed); }
      return !!res.ok;
    });
  }
  function loadInvites() {
    return api('/v1/admin/invites').then(res => { if (res.ok && res.data && Array.isArray(res.data.invites)) renderInvites(res.data.invites); return !!res.ok; });
  }
  function issueInvite(item) {
    return api('/v1/admin/invites', { method: 'POST', body: item }).then(res => {
      if (res.ok && res.data && res.data.invite) {
        const el = $('#inviteNew'); if (el) el.textContent = '새 초대코드(지금 1회만 표시): ' + res.data.invite.code + ' · ' + res.data.invite.label + ' (' + res.data.invite.tier + ')';
        loadInvites(); return res.data.invite;
      }
      const el = $('#inviteNew'); if (el) el.textContent = '초대코드 발급 실패: ' + ((res.data && res.data.error && res.data.error.code) || res.error || 'ERROR');
      return null;
    });
  }
  function revokeInvite(id) {
    return api('/v1/admin/invites', { method: 'POST', body: { revoke_id: id } }).then(res => { loadInvites(); return !!res.ok; });
  }

  /* ── 렌더 ── */
  function fmtMs(ms) { if (ms == null) return '–'; return (ms / 1000).toFixed(2) + 's'; }
  function renderOverview(o) {
    const ns = $('#nsCount'); if (ns) ns.innerHTML = esc(fmt(o.north_star.weekly_valid_completers)) + '<small>명</small>';
    const nd = $('#nsDef'); if (nd) nd.textContent = o.north_star.definition + ' · 재연습 개선 비율: ' + (o.north_star.retry_improvement_pct == null ? '데이터 수집 중' : o.north_star.retry_improvement_pct + '%');
    const set = (id, v) => { const el = $('#' + id); if (el) el.textContent = v; };
    set('kActive', fmt(o.active.active_sessions_60s));
    set('kActiveD', '최근 60초 heartbeat');
    set('kCompleted', fmt(o.active.completed_total));
    set('kCompletedD', '완주율 ' + Math.round((o.active.completion_rate || 0) * 100) + '%');
    set('kResume', fmt(o.active.resume_analysis_done));
    set('kFb', o.feedback.count ? o.feedback.avg + ' ★' : '–');
    set('kFbD', o.feedback.count ? o.feedback.count + '건 응답' : '응답 없음');
    const b = o.budget;
    set('budgetValue', '₩' + fmt(Math.round(b.spent_krw)) + ' / ₩' + fmt(b.cap_krw) + ' (' + (b.ratio * 100).toFixed(1) + '%)');
    const bar = $('#budgetBar'); if (bar) { const pct = Math.max(0, Math.min(100, b.ratio * 100)); bar.style.width = pct + '%'; bar.className = b.ratio >= 0.9 ? 'bad' : (b.ratio >= 0.7 ? 'warn' : ''); }
    set('budgetDetail', '모드 ' + b.mode + ' · 남은 예산 ₩' + fmt(b.remaining_krw) + ' · 세션당 평균 ₩' + fmt(Math.round(b.cost_per_completion || 0)) + (b.est_sessions_left != null ? ' · 예상 잔여 세션 ' + fmt(b.est_sessions_left) : '') + ' · 예약 중 ₩' + fmt(Math.round(b.reserved_krw || 0)));
    set('modeBadge', '모드: ' + b.mode + (o.ai_enabled ? ' · AI ON' : ' · AI OFF'));
    const q = o.quality;
    set('ttftV', (q.ttft_p50_ms == null && q.ttft_p95_ms == null) ? '–' : fmtMs(q.ttft_p50_ms) + ' / ' + fmtMs(q.ttft_p95_ms));
    set('latV', fmtMs(q.latency_p50_ms) + ' / ' + fmtMs(q.latency_p95_ms));
    set('fbRate', q.turn_count ? Math.round(q.fallback_rate * 100) + '%' : '–');
    set('fbRateD', '턴 평가 ' + fmt(q.turn_count) + '건 · 실패/폴백 ' + Math.round(q.fallback_rate * 100) + '% · 스키마 무효 ' + fmt(q.schema_invalid));
    const al = $('#alerts');
    if (al) al.innerHTML = (o.alerts || []).map(a => '<div class="alert ' + (a.level === 'danger' ? 'danger' : '') + '">' + esc(a.text) + '</div>').join('');
    const series = $('#series');
    if (series) {
      const arr = o.series || []; const max = Math.max(1, ...arr.map(d => Math.max(d.sessions, d.completed)));
      series.innerHTML = arr.map(d => '<div class="col"><div class="sv">' + esc(String(d.sessions)) + '</div><div class="sb" style="height:' + Math.max(3, Math.round((d.sessions / max) * 78)) + '%"></div><div class="sd">' + esc(String(d.date).slice(5)) + '</div></div>').join('');
    }
    renderPilots(o.pilots || []);
    const u = $('#updatedAt'); if (u) u.textContent = '마지막 갱신 ' + new Date(o.generated_at).toLocaleTimeString('ko-KR') + ' · ' + Math.round((Date.now() - o.generated_at) / 1000) + '초 전';
  }
  function renderInvites(list) {
    const tb = $('#inviteRows'); if (!tb) return;
    if (!list.length) { tb.innerHTML = '<tr><td colspan="6" class="muted">발급된 초대코드가 없습니다.</td></tr>'; return; }
    const now = Date.now();
    tb.innerHTML = list.map(i => {
      const dead = !i.active || (i.expires_at != null && i.expires_at < now) || i.used >= i.max_uses;
      return '<tr><td><b>' + esc(i.label || '-') + '</b></td><td><span class="pill ' + esc(i.tier) + '">' + esc(i.tier) + '</span></td><td>' + esc(i.used) + ' / ' + esc(i.max_uses) + '</td><td>' + (i.expires_at ? new Date(i.expires_at).toLocaleDateString('ko-KR') : '–') + '</td><td><span class="pill ' + (dead ? 'dead' : '') + '">' + (dead ? '종료' : '활성') + '</span></td><td>' + (i.active ? '<button type="button" class="btn ghost sm" data-revoke="' + esc(i.id) + '">철회</button>' : '') + '</td></tr>';
    }).join('');
  }
  function renderPilots(list) {
    const tb = $('#pilotRows'); if (!tb) return;
    if (!list.length) { tb.innerHTML = '<tr><td colspan="5" class="muted">아직 세션이 없습니다.</td></tr>'; return; }
    tb.innerHTML = list.map(p => '<tr><td>' + esc(p.code) + '</td><td><span class="pill ' + esc(p.tier) + '">' + esc(p.tier) + '</span></td><td>' + esc(p.status) + '</td><td>' + esc(p.answered) + '</td><td>' + esc(Math.round(p.score_avg || 0)) + '</td></tr>').join('');
  }
  function renderFeed(evs) {
    const el = $('#feedList'); if (!el) return;
    if (!evs.length) { el.innerHTML = '<div class="muted">최근 이벤트가 없습니다.</div>'; return; }
    el.innerHTML = evs.map(e => '<div><span>' + esc(e.type) + ' · ' + esc(e.sid || '') + '</span><span class="muted">' + new Date(e.ts).toLocaleTimeString('ko-KR') + '</span></div>').join('');
    const at = $('#feedAt'); if (at) at.textContent = '최근 1시간 · 15건';
  }

  function init() {
    A.apiBase = readMetaBase();
    try { const t = sessionStorage.getItem(KEY); if (t) { A.token = t; A.locked = false; } } catch (e) {}
    ['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, touch, { passive: true }));
    A.idleTimer = setInterval(checkIdle, 30000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && A.token) loadAll(); });
    const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };
    on('#btnOtpRequest', 'click', () => otpRequest($('#admEmail') ? $('#admEmail').value : ''));
    on('#btnAdminLogin', 'click', () => login($('#admEmail') ? $('#admEmail').value : '', $('#admOtp') ? $('#admOtp').value : ''));
    on('#btnBootstrapToggle', 'click', () => { const w = $('#bootstrapWrap'); if (w) w.classList.toggle('hidden'); });
    on('#btnBootstrapLogin', 'click', () => loginBootstrap($('#admBootstrap') ? $('#admBootstrap').value : ''));
    on('#btnLock', 'click', () => lock('잠금됐어요.'));
    on('#btnInviteCreate', 'click', () => {
      const item = { label: $('#invLabel') ? $('#invLabel').value.trim() : '', tier: $('#invTier') ? $('#invTier').value : 'beta', max_uses: $('#invUses') ? Number($('#invUses').value) : 20, expires_in_hours: $('#invHours') ? Number($('#invHours').value) : 168 };
      issueInvite(item).then(() => { const l = $('#invLabel'); if (l) l.value = ''; });
    });
    const tbody = $('#inviteRows');
    if (tbody) tbody.addEventListener('click', e => { const b = e.target.closest('[data-revoke]'); if (b) revokeInvite(b.dataset.revoke); });
    if (A.token) { setToken(A.token); } else showGate();
  }

  window.ADMIN = {
    state: A, api, init, setToken, lock, touch, checkIdle, showGate, showDash,
    otpRequest, login, loginBootstrap, loadAll, loadOverview, loadFeed, loadInvites, issueInvite, revokeInvite, renderOverview,
    setApiBase(base) { A.apiBase = String(base || '').replace(/\/+$/, ''); if (A.token) loadAll(); },
    getState() { return { apiBase: A.apiBase, token: !!A.token, locked: A.locked, hasOverview: !!A.overview, feedCount: A.feed.length, pollOn: !!A.pollTimer, gateVisible: !$('#gate').classList.contains('hidden'), dashVisible: !$('#dash').classList.contains('hidden'), lastError: A.lastError }; }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
