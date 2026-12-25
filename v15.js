/* ═══════════════════════════════════════════════════════════════════════════
   면접픽(PICK) v1.5 — 프론트엔드 모듈 (v15.js)
   · 이력서 업로드(PDF·DOCX·TXT 브라우저 파싱) → PII 마스킹 미리보기 → 이력서 코칭
   · 이력서 맞춤 역량면접 문항지 5~10개(로컬 규칙 생성 + LLM 연결 시 서버 생성)
   · 자연어 LLM 모드(초대코드 연결 시) / 규칙 엔진 자동 폴백(API 미연결·429·타임아웃·오프라인)
   · 연습/실전 모드 · 개인정보 고지·이용약관·점수 안내 · 기기 데이터 전체 삭제
   · GATE 01 FAIL-SAFE: 서버·키·네트워크 어느 것도 없어도 v1.4.18 규칙 엔진으로 100% 동작.
   · 이력서·답변 원문은 메모리에만 둔다(localStorage 저장 금지). 세션 토큰만 sessionStorage.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RUBRIC_VERSION = 'exec-guide-v1.0-20261219';
  const VERSION = '1.6.1';

  const S = {
    apiBase: '',
    mode: 'practice',            /* practice | real */
    aiChoice: 'auto',            /* auto | rule */
    token: null, sessionId: null, tier: null, confidential: false,
    serverMode: 'off', aiEnabled: false, aiReachable: false, sttEnabled: false,
    deviceId: '',
    resume: null,                /* { masked, analysis, profile, sourceName } — 메모리 전용 */
    paper: null, marksShown: 5, applied: {}, ignored: {}, paperOpen: false,
    turnSeq: 0, pendingTurn: '', lastFallback: '', _nlBusy: false, _fallbackToastAt: 0,
    lastMaskHits: [], lastParseKind: ''
  };

  function readMetaBase() {
    try { const m = document.querySelector('meta[name="pick-api-base"]'); return (m && m.content || '').trim().replace(/\/+$/, ''); } catch (e) { return ''; }
  }
  function newDeviceId() {
    try { const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a).map(b => b.toString(16).padStart(2, '0')).join(''); }
    catch (e) { return 'dev-' + Math.random().toString(36).slice(2) + Date.now().toString(36); }
  }
  function loadDeviceId() {
    try {
      let id = localStorage.getItem('mp_v15_device');
      if (!id || !/^[a-f0-9]{16,40}$/.test(id)) { id = newDeviceId(); localStorage.setItem('mp_v15_device', id); }
      return id;
    } catch (e) { return newDeviceId(); }
  }
  function loadSessionToken() {
    try {
      const t = sessionStorage.getItem('mp_v15_token'); const sid = sessionStorage.getItem('mp_v15_sid');
      if (t && sid) { S.token = t; S.sessionId = sid; }
    } catch (e) {}
  }

  /* ── API 호출: 실패해도 예외를 던지지 않고 {ok:false} 로 정규화 (폴백 트리거) ── */
  function api(path, opt) {
    opt = opt || {};
    const base = opt.base !== undefined ? opt.base : S.apiBase;
    if (!base) return Promise.resolve({ ok: false, status: 0, error: 'NO_API' });
    const ctrl = new AbortController();
    const to = setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, opt.timeoutMs || 15000);
    const headers = { 'Content-Type': 'application/json', 'X-Client': 'pick-web/1.5.1' };
    if (!opt.noAuth && S.token) headers['Authorization'] = 'Bearer ' + S.token;
    return fetch(base + path, { method: opt.method || 'GET', headers, body: opt.body !== undefined ? JSON.stringify(opt.body) : undefined, signal: ctrl.signal, cache: 'no-store' })
      .then(res => res.json().catch(() => null).then(data => ({ ok: res.ok && !!(data && data.ok), status: res.status, data })))
      .catch(err => ({ ok: false, status: 0, error: (err && err.name === 'AbortError') ? 'TIMEOUT' : 'NETWORK', data: null }))
      .finally(() => clearTimeout(to));
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ① PII 마스킹 (브라우저 · 무전송)
     ═══════════════════════════════════════════════════════════════════════ */
  function maskName(n) {
    const s = String(n || '');
    if (s.length <= 1) return s;
    if (s.length === 2) return s[0] + '*';
    return s[0] + '*'.repeat(s.length - 2) + s[s.length - 1];
  }
  function maskPII(text) {
    let t = String(text || '');
    const hits = [];
    const rep = (re, token, label) => { t = t.replace(re, () => { hits.push(label); return token; }); };
    /* 주민등록번호 */
    rep(/\b\d{6}\s?[-–]\s?\d{7}\b/g, '[주민번호]', '주민번호');
    /* 카드번호 (16자리) */
    rep(/\b(?:\d{4}[-\s]?){3}\d{4}\b/g, '[카드번호]', '카드번호');
    /* 이메일 */
    rep(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[이메일]', '이메일');
    /* URL */
    rep(/https?:\/\/[^\s)]+|www\.[^\s)]+/g, '[링크]', '링크');
    /* 휴대폰 */
    rep(/(?:\+?82[-.\s]?)?0?1[016789][-.\s]?\d{3,4}[-.\s]?\d{4}\b/g, '[전화번호]', '전화번호');
    /* 유선전화 */
    rep(/\b0\d{1,2}[-.\s]\d{3,4}[-.\s]\d{4}\b/g, '[전화번호]', '전화번호');
    /* 생년월일(라벨 있는 경우만 — 경력 기간 날짜는 가리지 않는다) */
    t = t.replace(/(생년월일|출생일|출생년월일|생일)\s*[:：]?\s*(?:19|20)\d{2}\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}일?/g, (m, k) => { hits.push('생년월일'); return k + ': [생년월일]'; });
    /* 이름(라벨)·성명 */
    t = t.replace(/(이름|성명|지원자명|성함)\s*[:：]?\s*([가-힣]{2,4})/g, (m, k, n) => { hits.push('이름'); return k + ': ' + maskName(n); });
    /* 주소(라벨) */
    t = t.replace(/(?:주소|거주지|현주소)\s*[:：]?\s*[^\n]{4,}/g, (m) => { hits.push('주소'); return m.split(/[:：]/)[0] + ': [주소]'; });
    /* 주소(행정구역 + 도로명/동) */
    rep(/(?:서울(?:특별시|시)?|부산(?:광역시|시)?|대구(?:광역시|시)?|인천(?:광역시|시)?|광주(?:광역시|시)?|대전(?:광역시|시)?|울산(?:광역시|시)?|세종(?:특별자치시|시)?|경기(?:도)?|강원(?:도|특별자치도)?|충청?북도|충청?남도|전라?북도|전라?남도|경상?북도|경상?남도|제주(?:특별자치도|도)?)\s*[^\n]{0,18}?(?:로|길)\s*\d+(?:-\d+)?|[가-힣]{1,6}(?:읍|면|동)\s*\d+(?:-\d+)?(?:\s*[가-힣0-9\-]+호)?/g, '[주소]', '주소');
    return { text: t, hits, count: hits.length };
  }
  /* exec(컨피덴셜) 모드 — 회사명 가명화 (A사·B사…) */
  function pseudonymizeCompanies(text) {
    const map = {}; const order = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    let n = 0;
    const repl = (name) => {
      const key = name.trim();
      if (!key || key.length < 2) return key;
      if (!map[key]) { map[key] = (order[n] || ('회사' + (n + 1))) + '사'; n++; }
      return map[key];
    };
    let t = String(text || '');
    t = t.replace(/\(\s*주\s*\)\s*([가-힣A-Za-z0-9]{2,14})/g, (m, c) => 'A사');
    /* 위 첫 치환은 대표 회사 1곳을 A사로 단순화 — 나머지 패턴은 순번 부여 */
    n = 1;
    t = t.replace(/([가-힣A-Za-z0-9]{2,14})\s*주식회사/g, (m, c) => repl(c));
    t = t.replace(/([가-힣A-Za-z0-9]{2,14})\s*\(주\)/g, (m, c) => repl(c));
    t = t.replace(/(회사명|회사|소속)\s*[:：]\s*([가-힣A-Za-z0-9]{2,16})/g, (m, k, c) => k + ': ' + repl(c));
    return { text: t, map };
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ② 파일 파싱 (브라우저 내 · 원본 파일 무전송)
     ═══════════════════════════════════════════════════════════════════════ */
  function normalizeResumeText(text) {
    return String(text || '').replace(/\r\n?/g, '\n').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/％/g, '%').replace(/～/g, '~').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }
  function loadScriptOnce(src, check) {
    return new Promise((resolve, reject) => {
      if (check && check()) return resolve(true);
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => resolve(true);
      s.onerror = () => reject(new Error('LIB_LOAD_FAILED'));
      document.head.appendChild(s);
    });
  }
  async function ensureMammoth() { try { await loadScriptOnce('vendor/mammoth.browser.min.js', () => !!window.mammoth); } catch (e) {} return !!window.mammoth; }
  async function ensurePdfJs() {
    if (!window.pdfjsLib) await loadScriptOnce('vendor/pdf.min.js', () => !!window.pdfjsLib);
    if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.js', location.href).href;
    }
    return !!window.pdfjsLib;
  }
  async function readTextSmart(file) {
    const buf = await file.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch (e) { try { return new TextDecoder('euc-kr').decode(buf); } catch (e2) { return new TextDecoder('utf-8').decode(buf); } }
  }
  function decodeXmlEntities(s) {
    return String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  }
  /* DOCX 내장 파서 — ZIP(중앙 디렉터리) + DecompressionStream('deflate-raw') + word/document.xml */
  async function parseDocxBuiltin(buf) {
    const u8 = new Uint8Array(buf); const dv = new DataView(buf);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) throw { code: 'DOCX_INVALID' };
    const count = dv.getUint16(eocd + 10, true); let off = dv.getUint32(eocd + 16, true);
    let xml = null;
    for (let e = 0; e < count; e++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      const method = dv.getUint16(off + 10, true);
      const compSize = dv.getUint32(off + 20, true);
      const nameLen = dv.getUint16(off + 28, true), extraLen = dv.getUint16(off + 30, true), comLen = dv.getUint16(off + 32, true);
      const localOff = dv.getUint32(off + 42, true);
      const name = new TextDecoder('utf-8').decode(u8.subarray(off + 46, off + 46 + nameLen));
      if (name === 'word/document.xml') {
        const lNameLen = dv.getUint16(localOff + 26, true), lExtraLen = dv.getUint16(localOff + 28, true);
        const dataStart = localOff + 30 + lNameLen + lExtraLen;
        const comp = u8.subarray(dataStart, dataStart + compSize);
        if (method === 0) xml = new TextDecoder('utf-8').decode(comp);
        else if (method === 8) {
          if (typeof DecompressionStream === 'undefined') throw { code: 'DOCX_UNSUPPORTED' };
          const stream = new Blob([comp]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
          xml = await new Response(stream).text();
        }
        break;
      }
      off += 46 + nameLen + extraLen + comLen;
    }
    if (!xml) throw { code: 'DOCX_EMPTY' };
    xml = xml.replace(/<w:tab\b[^>]*\/>/g, ' ').replace(/<w:br\b[^>]*\/>/g, '\n').replace(/<\/w:p>/g, '\n');
    xml = xml.replace(/<w:instrText[^>]*>[\s\S]*?<\/w:instrText>/g, '').replace(/<[^>]+>/g, '');
    return decodeXmlEntities(xml).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  async function parsePdfFile(file) {
    const ok = await ensurePdfJs();
    if (!ok || !window.pdfjsLib) throw { code: 'PDF_LIB' };
    const data = await file.arrayBuffer();
    const doc = await window.pdfjsLib.getDocument({ data }).promise;
    try {
      if (doc.numPages > 40) throw { code: 'TOO_MANY_PAGES' };
      const pages = [];
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const tc = await page.getTextContent();
        const rows = {};
        for (const it of (tc.items || [])) {
          if (!it || typeof it.str !== 'string' || !it.str.trim()) continue;
          const y = Math.round((it.transform && it.transform[5] || 0) / 3) * 3;
          (rows[y] = rows[y] || []).push({ x: (it.transform && it.transform[4]) || 0, s: it.str });
        }
        const ys = Object.keys(rows).map(Number).sort((a, b) => b - a);
        pages.push(ys.map(y => rows[y].sort((a, b) => a.x - b.x).map(o => o.s).join(' ').replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n'));
      }
      return { text: pages.join('\n\n'), kind: 'pdf', pages: doc.numPages };
    } finally { try { doc.destroy(); } catch (e) {} }
  }
  async function parseFile(file) {
    if (!file) throw { code: 'NO_FILE' };
    if (file.size > 5 * 1024 * 1024) throw { code: 'TOO_LARGE' };
    const name = String(file.name || '').toLowerCase();
    if (/\.(jpg|jpeg|png|webp|gif|heic)$/.test(name)) throw { code: 'IMAGE_UNSUPPORTED' };
    if (/\.doc$/.test(name)) throw { code: 'DOC_UNSUPPORTED' };
    if (/\.docx$/.test(name)) {
      const buf = await file.arrayBuffer();
      const hasMammoth = await ensureMammoth();
      if (hasMammoth && window.mammoth) {
        try { const r = await window.mammoth.extractRawText({ arrayBuffer: buf }); return { text: normalizeResumeText(r.value || ''), kind: 'docx' }; } catch (e) { /* 내장 ZIP 파서로 폴백 */ }
      }
      return { text: normalizeResumeText(await parseDocxBuiltin(buf)), kind: 'docx' };
    }
    if (/\.pdf$/.test(name)) { const r = await parsePdfFile(file); return { text: normalizeResumeText(r.text), kind: 'pdf', pages: r.pages }; }
    const t = await readTextSmart(file); return { text: normalizeResumeText(t), kind: 'txt' };
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ③ 로컬 규칙 엔진 — 이력서 첨삭 · 프로필 · 문항지 (API 없이 100% 동작)
     ═══════════════════════════════════════════════════════════════════════ */
  const METRIC_RE = /\d+(?:[.,]\d+)?\s*(?:%|퍼센트|배|억|만|천|원|명|개|건|시간|일|주|개월|년|pt|점|회|위|조|권|곳|개사|%p)/;
  const IMPROVE_RE = /(개선|향상|성장|증대|달성|절감|단축|확대|증가|최적화|효율화|강화|확보|유치|수주|절약|전환|구축|런칭|출시|리드|주도)/;
  const RESULT_RE = /(달성|개선|향상|성장|증가|감소|절감|단축|수상|선정|채택|출시|런칭|확보|유치|수주|매출|성과|전환|완료|1위|돌파)/;
  const ACTION_RE = /(참여|담당|수행|진행|지원|보조|맡아|이끌|리드|설계|구축|운영|분석|개발|기획|실행|개선|협업)/;
  const CLICHE_RE = /(열심히|최선을 다|책임감|성실|노력|열정|원활한 소통|다양한 경험|긍정적인? 마인드|꼼꼼|주어진 일|최고의 결과)/;
  const SUPERLATIVE_RE = /(국내 최초|세계 최초|업계 1위|최고|유일|최초)/;
  const TEAM_RE = /(팀|조직|리드|이끌|총괄|관리|책임자|팀장|본부장|실장|매니저|Head|Director)/i;
  const TYPO_RULES = [
    [/할수있/g, '할 수 있'], [/할수없/g, '할 수 없'], [/몇일/g, '며칠'], [/되있는/g, '되어 있는'], [/않되/g, '안 되'],
    [/필요없/g, '필요 없'], [/문제없/g, '문제 없'], [/이상없/g, '이상 없'], [/차질없/g, '차질 없'], [/수도있/g, '수도 있'],
    [/뿐만아니라/g, '뿐만 아니라'], [/책임감있게/g, '책임감 있게']
  ];
  const FUNC_MAP = [
    [/개발|engineer|developer|소프트웨어|백엔드|프론트|서버|앱|웹|java|python/i, '개발'],
    [/마케팅|브랜드|그로스|광고|캠페인|marketing|brand|growth/i, '마케팅'],
    [/영업|세일즈|sales|사업개발|bd|제휴/i, '영업·BD'],
    [/인사|채용|hr|피플|people|노무/i, '인사·HR'],
    [/회계|재무|세무|finance|accounting|tax/i, '회계·재무'],
    [/기획|pm|po|프로덕트|product|전략|strategy/i, '기획·PM'],
    [/디자인|ux|ui|design/i, '디자인'],
    [/데이터|분석|analytics|data|ai|인공지능/i, '데이터·AI'],
    [/생산|품질|제조|production|quality/i, '생산·품질'],
    [/구매|물류|유통|scm|logistics/i, '구매·물류'],
    [/연구|r&d|research|개발자/i, '연구·R&D'],
    [/법무|legal|변호사/i, '법무'],
    [/간호|의료|병원|clinical|nurse/i, '의료·간호'],
    [/교육|교사|강사|teacher/i, '교육'],
    [/영업|고객|cs|customer/i, '고객·영업']
  ];
  const ROLE_RE = /(CEO|CTO|CFO|CMO|COO|CISO|CPO|VP|EVP|SVP|본부장|사업부장|대표|임원|이사|상무|전무|부사장|팀장|실장|헤드|Head|Director|Manager|Lead|리드|매니저|PM|PO|엔지니어|developer|engineer|디자이너|마케터|컨설턴트|회계사|세무사|변호사|간호사|연구원)/i;

  function linesOf(text) { return String(text || '').split(/\n/).map(s => s.replace(/^[\s•·\-\*\u2022]+/, '').trim()).filter(Boolean); }
  function clipQuote(s, max) { const t = String(s || '').trim(); return t.length > (max || 36) ? t.slice(0, max || 36) : t; }
  function clampInt(v, lo, hi) { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo; }

  function estimateCareerYears(text) {
    const s = String(text || '');
    let months = 0;
    const rangeRe = /((?:19|20)\d{2})\s*[.\-/년]\s*(\d{1,2})?\s*(?:[.월]?)?\s*[~–\-]\s*(현재|재직\s*중|now|present|(?:19|20)\d{2})/g;
    let m; let found = 0; const now = new Date();
    while ((m = rangeRe.exec(s))) {
      const sy = parseInt(m[1], 10), smo = parseInt(m[2] || '1', 10) || 1;
      let ey, emo;
      if (/현재|재직|now|present/i.test(m[3])) { ey = now.getFullYear(); emo = now.getMonth() + 1; }
      else { ey = parseInt(m[3], 10); emo = 12; }
      if (ey >= sy && ey - sy < 45) { months += Math.max(0, (ey - sy) * 12 + (emo - smo)); found++; }
    }
    if (found && months >= 6) return Math.round((months / 12) * 10) / 10;
    const ym = s.match(/경력\s*(\d{1,2})\s*년/); if (ym) return Math.min(45, parseInt(ym[1], 10));
    const yrs = (s.match(/(?:19|20)\d{2}/g) || []).map(Number).filter(y => y >= 1980 && y <= now.getFullYear() + 1);
    if (yrs.length >= 2) { const d = Math.max.apply(null, yrs) - Math.min.apply(null, yrs); if (d >= 1 && d <= 30) return d; }
    return 0;
  }
  function detectBand(text, years) {
    const s = String(text || '');
    const execTitle = /(CEO|CTO|CFO|CMO|COO|CISO|CPO|VP|EVP|SVP|본부장|사업부장|대표이사|대표|부사장|전무|상무|임원|C-?level)/i.test(s);
    const leadTitle = /(팀장|실장|헤드|Head\s*of|Director|조직장|센터장|그룹장|파트장)/i.test(s) || /(?:팀|조직|그룹)\s*(?:을|를)?\s*(?:리드|이끌|이끈|Lead)/i.test(s);
    const teamSize = s.match(/(\d{1,3})\s*명\s*(?:조직|팀|인원|규모|관리|리드|멤버)/);
    if (years >= 15 || execTitle) return '임원';
    if (years >= 10 || (years >= 5 && (leadTitle || (teamSize && parseInt(teamSize[1], 10) >= 3)))) return '리더';
    return '경력직';
  }
  function detectCurrentRole(lines) {
    for (const l of lines) {
      if (l.length > 70 || /(지원|희망|목표|objective)/i.test(l)) continue;
      const parts = l.split(/[·|,/]/).map(x => x.trim()).filter(Boolean);
      for (const part of parts) {
        if (part.length <= 30 && ROLE_RE.test(part) && !/(19|20)\d{2}/.test(part)) return part;
      }
    }
    for (const l of lines) { if (l.length <= 48 && !/(19|20)\d{2}/.test(l)) return l.slice(0, 48); }
    return '지원자';
  }
  function detectFunctions(text) {
    const out = [];
    for (const [re, name] of FUNC_MAP) { if (re.test(text) && !out.includes(name)) out.push(name); }
    return out.slice(0, 5);
  }

  function analyzeResumeLocal(text, lang) {
    const src = normalizeResumeText(text);
    const lines = linesOf(src);
    const contactRe = /^(이름|성명|연락처|전화|휴대폰|이메일|주소|생년월일|출생|링크|github|blog|portfolio|\[전화번호\]|\[이메일\]|\[주소\])/i;
    const headerRe = /^(경력|학력|기술|자격증|프로젝트|요약|소개|자기소개|지원동기|성과|활동|교육|수상|언어|기타)\s*(사항)?$/;
    const contentLines = lines.filter(l => l.length >= 12 && !contactRe.test(l) && !headerRe.test(l));
    const bullets = contentLines.slice(0, 120);
    const marks = [];
    const seenQuote = new Set();
    const pushMark = (category, severity, quote, title, why, suggestion, question, guide_ref, needs_number) => {
      const q = clipQuote(quote, 42);
      if (!q || seenQuote.has(q)) return;
      seenQuote.add(q);
      marks.push({ id: 'm-' + String(marks.length + 1).padStart(2, '0'), category, severity, quote: q, title, why, suggestion: suggestion || null, question: question || null, guide_ref: guide_ref || '', needs_number: !!needs_number });
    };
    let typoCount = 0, metricGap = 0, starGap = 0, clicheCount = 0, strengthCount = 0, superCount = 0;
    for (const rawLine of bullets) {
      const line = rawLine.trim();
      if (line.length < 12) continue;
      /* 1) 오탈자·띄어쓰기 */
      let typoHit = null;
      for (const [re, repl] of TYPO_RULES) { re.lastIndex = 0; const mm = line.match(re); if (mm) { typoHit = { src: mm[0], sug: line.replace(re, repl) }; break; } }
      if (typoHit && typoCount < 8 && typoHit.sug.length <= 220) {
        typoCount++;
        pushMark('typo', 5, typoHit.src, '맞춤법·띄어쓰기', '면접관이 읽는 글에서 작은 오탈자도 인상에 영향을 줍니다.', typoHit.sug, null, 'CHK-9', false);
        continue;
      }
      const hasMetric = METRIC_RE.test(line);
      const hasImprove = IMPROVE_RE.test(line);
      const hasResult = RESULT_RE.test(line);
      const hasAction = ACTION_RE.test(line);
      const hasCliche = CLICHE_RE.test(line);
      const hasSuper = SUPERLATIVE_RE.test(line);
      const hasDelta = /[→]/.test(line);
      if (hasMetric && (hasResult || hasDelta)) {
        if (strengthCount < 3) { strengthCount++; pushMark('strength', 2, line, '숫자와 성과가 함께 있어요', '이 문장이 기준이에요. 다른 성과 문장도 이 형식으로 맞춰 보세요.', null, null, 'CORE-05', false); }
      } else if (hasImprove && !hasMetric) {
        if (metricGap < 8) { metricGap++; pushMark('metric', 4, line, "숫자 없이 '개선·향상'만 있어요", '면접관은 전후 수치·기간·본인 기여로 검증합니다(가이드 CORE-05).', null, '전환율·매출·기간 등 전후 수치를 알려주세요. 몇에서 몇으로, 얼마 동안 바뀌었나요?', 'CORE-05', true); }
      } else if (hasCliche) {
        if (clicheCount < 8) { clicheCount++; pushMark('sentence', 3, line, '상투적인 표현', '“열심히·최선”은 행동과 결과로 바꾸면 설득력이 올라갑니다.', null, '어떤 행동을 했고, 무엇이 바뀌었나요?', 'CORE-06', false); }
      } else if (hasAction && !hasResult && line.length >= 18) {
        if (starGap < 8) { starGap++; pushMark('star', 3, line, '행동 뒤에 결과가 없어요', '결과(무엇이 바뀌었는지)를 한 문장 붙이면 완성됩니다.', null, '그래서 결과가 어떻게 됐나요?', 'STAR', false); }
      } else if (hasSuper && !hasMetric) {
        if (superCount < 8) { superCount++; pushMark('fact', 3, line, '근거 없는 최상급 표현', '수치·수상·규모 등 확인 가능한 근거를 붙이면 신뢰가 올라갑니다.', null, '이 표현을 뒷받침하는 근거를 알려주세요.', 'CORE-06', false); }
      }
    }
    /* 개수 상한: 최대 24 · 카테고리별 8 · 강점 3 */
    const byCat = {}; marks.forEach(m => { (byCat[m.category] = byCat[m.category] || []).push(m); });
    const ordered = [];
    ['typo', 'fact', 'metric', 'star', 'sentence', 'strength'].forEach(c => { ordered.push(...(byCat[c] || []).slice(0, c === 'strength' ? 3 : 8)); });
    const limited = ordered.slice(0, 24).sort((a, b) => b.severity - a.severity);
    const reId = limited.map((m, i) => Object.assign({}, m, { id: 'm-' + String(i + 1).padStart(2, '0'), group: (m.category === 'typo' || m.category === 'fact') ? 'must' : (m.category === 'strength' ? 'strength' : 'improve') }));

    /* 증거카드 (최대 12) */
    const ev = [];
    bullets.forEach((line, i) => {
      const metric = (line.match(METRIC_RE) || [])[0] || null;
      const hasResult = RESULT_RE.test(line), hasAction = ACTION_RE.test(line);
      if (!metric && !hasResult && !hasAction) return;
      let weight = 1;
      if (metric) weight += 4; if (hasResult) weight += 2; if (TEAM_RE.test(line)) weight += 2;
      weight += Math.max(0, 3 - Math.floor(i / 5));
      ev.push({ ev_id: 'ev-tmp', where: '경력', claim: line.slice(0, 160), metric, gaps: metric ? [] : ['metric_missing'], weight });
    });
    ev.sort((a, b) => b.weight - a.weight);
    const evidence = ev.slice(0, 12).map((e, i) => Object.assign({}, e, { ev_id: 'ev-' + (i + 1) }));

    const years = estimateCareerYears(src);
    const band = detectBand(src, years);
    const funcs = detectFunctions(src);
    const current_role = detectCurrentRole(lines);
    const nBullets = Math.max(1, bullets.length);
    const nMetric = bullets.filter(l => METRIC_RE.test(l)).length;
    const nResult = bullets.filter(l => RESULT_RE.test(l)).length;
    const hasEdu = /(학력|대학교|대학|학사|석사|박사|University|B\.A|M\.S)/i.test(src);
    const hasSkill = /(기술|스킬|역량|skill|tool|자격증)/i.test(src);
    const impact = clampInt(30 + Math.round(62 * Math.min(1, nMetric / Math.max(1, Math.min(nBullets, 8)))), 20, 95);
    const structure = clampInt(58 + (nResult > 0 ? 14 : 0) - starGap * 4 - clicheCount * 2, 30, 95);
    const completeness = clampInt(42 + Math.min(24, Math.round(src.length / 420)) + (hasEdu ? 8 : 0) + (hasSkill ? 8 : 0), 30, 98);
    const fit = clampInt(64 + (band === '임원' ? 10 : band === '리더' ? 6 : 2) + (funcs.length ? 8 : 0), 45, 95);
    let summary;
    if (nMetric === 0) summary = '성과는 보이는데 숫자가 없어 아쉬워요. 문장마다 전후 수치와 기간을 붙이면 훨씬 설득력이 올라갑니다.';
    else if (metricGap >= 2) summary = '성과 문장이 좋아요. 숫자가 빠진 문장 몇 개만 전후 수치·기간으로 보강하면 완성도가 확 올라갑니다.';
    else if (clicheCount > 0) summary = '숫자와 성과가 잘 정리돼 있어요. 상투어는 빼고 본인이 한 일을 구체적으로 쓰면 더 좋습니다.';
    else summary = '숫자와 성과가 잘 정리돼 있어요. 면접에서는 본인 기여를 한 문장씩 더 구체화해 보세요.';
    const headline = [band, years ? '경력 ' + years + '년' : '', funcs[0] || ''].filter(Boolean).join(' · ');
    return {
      headline, summary,
      scores: { completeness, structure, impact, fit },
      marks: reId,
      mark_counts: { must: reId.filter(m => m.group === 'must').length, improve: reId.filter(m => m.group === 'improve').length, strength: reId.filter(m => m.group === 'strength').length },
      profile: { career_years: years, seniority_band: band, current_role, headline, functions: funcs, industries: [], evidence },
      source: 'local'
    };
  }

  /* ── 문항지 로컬 생성 (5~10문항 + 사전 생성 꼬리질문 분기) ── */
  function fuAlways(guide) { return { trigger: 'always', probe: '그 경험에서 본인이 직접 결정하고 실행한 부분을 한 가지 더 구체적으로 말씀해 주세요.', guide_ref: guide || 'STAR' }; }
  function fuMetric(guide) { return { trigger: 'metric_missing', probe: '그 성과를 숫자로 말씀해 주시겠어요? 전후 수치와 기간이 있으면 더 좋습니다.', guide_ref: guide || 'CORE-05' }; }
  function fuOwnership() { return { trigger: 'ownership_vague', probe: '그 성과 중 본인이 직접 결정하고 실행한 부분은 어디까지인가요?', guide_ref: 'CORE-05' }; }
  function fuResult() { return { trigger: 'result_missing', probe: '그래서 그 뒤에 어떤 결과나 변화가 이어졌나요?', guide_ref: 'STAR' }; }
  function rndHex(n) { let s = ''; try { const a = new Uint8Array(n); crypto.getRandomValues(a); for (let i = 0; i < n; i++) s += (a[i] % 16).toString(16); } catch (e) { s = Math.random().toString(16).slice(2, 2 + n); } return s; }
  function trimClaim(c) { return String(c || '').replace(/^[\s•·\-\*]+/, '').replace(/\s+/g, ' ').trim(); }

  function generatePaperLocal(profile, text, opts) {
    opts = opts || {};
    const prof = profile || { career_years: 0, seniority_band: '경력직', current_role: '지원자', functions: [], evidence: [] };
    const lang = opts.lang === 'en' ? 'en' : 'ko';
    const band = ['경력직', '리더', '임원'].includes(prof.seniority_band) ? prof.seniority_band : '경력직';
    const years = Number(prof.career_years) || 0;
    const role = prof.current_role || (lang === 'en' ? 'this role' : '지원 직무');
    const evs = Array.isArray(prof.evidence) ? prof.evidence.slice() : [];
    const srcText = String(opts.sourceText || text || '');
    const evWithMetric = evs.find(e => e.metric) || null;
    const evNoMetric = evs.find(e => !e.metric) || null;
    const evTeam = evs.find(e => TEAM_RE.test(e.claim)) || null;

    const mk = (kind, guide_ref, competency, question, intent, signals, redflags, refs, fus) => ({
      no: 0, qid: '', kind, guide_ref, rubric_version: RUBRIC_VERSION, competency, question, intent,
      must_have_signals: signals || [], red_flags: redflags || [], evidence_refs: refs || [],
      follow_ups: (fus && fus.length ? fus : [fuAlways(guide_ref)]),
      rubric: { understanding: 20, structure: 20, specificity: 20, fit: 20, evidence: 20 }
    });
    const claimOf = (e) => trimClaim(e && e.claim).slice(0, 34);

    const qCore1 = mk('core', 'CORE-01', '자기소개·포지셔닝',
      (years ? (band === '경력직' ? `이력서를 보니 ${role} 경력 ${years}년이시네요. 60~90초로 자기소개 부탁드립니다.` : `이력서를 보니 ${role} 분야에서 ${years}년 이상 일해 오셨네요. 60~90초로 자기소개 부탁드립니다.`)
        : `먼저 60~90초로 자기소개 부탁드립니다.`),
      '핵심 역량과 포지션 적합도를 짧은 시간에 파악',
      ['현재 전문 분야 1문장', '성과 1~2개(수치)', '지원 역할에서 만들 가치'], ['연대기식 이력 낭독', '근거 없는 자기평가'], [],
      [fuAlways('CORE-01'), fuOwnership()]);
    const qCore2 = mk('core', 'CORE-02', '지원 동기·이직 사유',
      lang === 'en' ? 'Why are you considering this move, and why this role now?' : '지금 이직(또는 지원)을 고려하시는 이유와, 왜 이 직무여야 하는지 말씀해 주세요.',
      '지원 동기의 진정성과 직무 이해', ['현재 상황 1문장', '원하는 변화 1문장', '직무와의 연결'],
      ['현재 회사 불만만 나열', '막연한 “성장하고 싶어서”'], [], [fuAlways('CORE-02'), { trigger: 'result_missing', probe: '이번엔 무엇을 다르게 만들고 싶으신가요?', guide_ref: 'CORE-02' }]);

    const resumeQs = [];
    if (evWithMetric) {
      const e = evWithMetric;
      resumeQs.push(mk('resume', 'CORE-05', '성과 검증·본인 기여',
        `이력서에 "${claimOf(e)}"라고 쓰셨는데, 기준 지표는 무엇이었고 전후 수치와 기간, 그중 본인이 직접 한 결정은 무엇이었나요?`,
        '성과의 진위·규모·본인 기여 범위 확인', ['전후 수치', '기간', '본인 기여 vs 팀 기여'], ['팀 성과를 개인처럼 말함', '검증 불가 수치'], [e.ev_id],
        [fuAlways('CORE-05'), fuOwnership(), fuResult()]));
    }
    if (evNoMetric || (evs[1] && evs[1] !== evWithMetric)) {
      const e = evNoMetric || evs[1];
      resumeQs.push(mk('resume', 'CORE-05', '수치·기여 확인',
        `이력서에 "${claimOf(e)}"라고 쓰셨습니다. 전후 수치는 어떻게 되고, 본인 기여 범위는 어디까지였나요?`,
        '성과의 구체성과 기여 범위 확인', ['전후 수치', '기간', '본인 역할'], ['숫자 없이 “개선”만 말함', '모호한 주어'], [e.ev_id],
        [fuAlways('CORE-06'), fuMetric('CORE-05'), fuOwnership()]));
    }
    if (!resumeQs.length) {
      resumeQs.push(mk('resume', 'CORE-05', '성과 검증',
        (years ? `${role} 경력 중 가장 의미 있는 성과를 하나 말씀해 주세요. 상황·행동·결과 순서로 부탁드립니다.` : '지금까지 해본 일 중 가장 의미 있는 성과를 하나 말씀해 주세요.'),
        '성과의 구체성과 STAR 구조 확인', ['전후 수치', '기간', '본인 기여'], ['근거 없는 최상급 표현'], [], [fuAlways('CORE-05'), fuMetric('CORE-05')]));
      resumeQs.push(mk('resume', 'STAR', '문제 해결',
        '이력서의 경험 중 가장 어려웠던 문제를 어떻게 풀었는지 말씀해 주세요.',
        '문제 정의와 해결 과정 확인', ['문제 상황', '본인이 한 행동', '결과'], ['원인을 남 탓으로 돌림'], [], [fuAlways('STAR'), fuResult()]));
    }
    if (evTeam || TEAM_RE.test(srcText)) {
      const t = trimClaim((evTeam && evTeam.claim) || '').slice(0, 30);
      resumeQs.push(mk('resume', 'DEEP-D1', '리더십·조직',
        t ? `"${t}" 경험에서 팀을 이끌거나 함께 일한 부분이 보입니다. 인재를 뽑고 키운 기준과 성과는 무엇이었나요?` : '팀을 이끌거나 함께 일한 경험에서, 인재를 뽑고 키운 기준과 성과는 무엇이었나요?',
        '조직을 움직인 방식과 사람에 대한 기준 확인', ['구체적 사례', '기준', '결과'], ['“소통을 잘했다”만 말함'], evTeam ? [evTeam.ev_id] : [],
        [fuAlways('DEEP-D1'), fuOwnership()]));
    }

    const qDeep1 = mk('deep', 'DEEP-C1', '실패·변화대응',
      '가장 어려웠던 프로젝트(또는 실패)는 무엇이었고, 그때의 판단을 지금 다시 한다면 무엇을 바꾸시겠습니까?',
      '실패를 대하는 태도와 학습 능력', ['상황', '원인', '다시 한다면 바꿀 점'], ['남 탓·운 탓', '교훈 없음'], [], [fuAlways('DEEP-C1'), fuResult()]);
    const qDeep2 = mk('deep', 'DEEP-D2', '협업·갈등 해결',
      '동료·상사와 의견이 크게 갈렸던 경험과, 그것을 어떻게 합의로 이끌었는지 말씀해 주세요.',
      '갈등 해결과 이해관계자 조율', ['갈등 상황', '본인이 한 조율', '합의 결과'], ['감정적 표현', '일방적 주장'], [], [fuAlways('DEEP-D2'), fuOwnership()]);

    const qB = (ref, name, q, intent) => mk('bspe', ref, name, q, intent, ['사업 관점의 판단', '구체적 수치·사례'], ['원칙론만 나열'], [], [fuAlways(ref), fuResult()]);
    const qBSPE = {
      B: qB('BSPE-B', 'Business · 사업 성과', '지금까지 만들어낸 사업 성과 중 가장 자랑스러운 것과, 그 성과를 숫자로 어떻게 설명하시겠습니까?', '사업 감각과 성과의 규모 확인'),
      S: qB('BSPE-S', 'Strategy · 전략적 판단', '중대한 투자·전환 결정에서 고려한 대안은 무엇이었고, 왜 그 선택을 하셨습니까?', '전략적 사고와 트레이드오프 판단'),
      P: qB('BSPE-P', 'People · 조직 리더십', '조직을 이끌며 인재를 뽑고 키운 기준은 무엇이었고, 그 결과 조직에 어떤 변화가 있었습니까?', '조직 리더십과 인재 육성'),
      E: qB('BSPE-E', 'Execution · 실행·책임', '전사 과제를 끝까지 실행으로 옮긴 사례와, 중간에 흔들렸을 때 어떻게 책임졌는지 말씀해 주세요.', '실행력과 책임감')
    };
    const qPlan90 = mk('plan90', 'PLAN90-3', '합류 후 90일 가설',
      '이 역할에 합류한다면 0~30일(진단·경청), 31~60일(우선순위 합의), 61~90일(실행·검증)에 각각 무엇을 하시겠습니까?',
      '합류 후 실행 계획의 구체성', ['0~30 진단', '31~60 합의', '61~90 실행·검증'], ['구호만 있고 순서 없음'], [], [fuAlways('PLAN90-3')]);
    const qReverse = mk('reverse', 'REVQ-1', '역질문',
      '마지막으로, 회사에 궁금한 점이 있으신가요? (성과 기준·역할과 권한·사업 우선순위 중 하나를 골라 질문해 보세요.)',
      '역질문의 질과 관심도', ['성과 기준', '역할·권한', '사업 우선순위'], ['“아무것도 없습니다”'], [], [{ trigger: 'always', probe: '그 질문을 하신 이유가 있습니까?', guide_ref: 'REVQ-1' }]);

    let list;
    if (band === '임원') list = [qCore1, resumeQs[0], resumeQs[1] || qDeep2, qDeep1, qBSPE.B, qBSPE.S, qBSPE.P, qBSPE.E, qPlan90, qReverse];
    else if (band === '리더') list = [qCore1, qCore2, resumeQs[0], resumeQs[1] || qDeep2, qDeep1, qDeep2, qBSPE.B, qBSPE.P, qPlan90, qReverse];
    else list = [qCore1, qCore2, resumeQs[0], resumeQs[1] || qDeep2, qDeep1, qDeep2, qReverse];

    const wantDefault = { '경력직': 7, '리더': 10, '임원': 10 }[band] || 7;
    let want = opts.count ? clampInt(opts.count, 5, 10) : wantDefault;
    if (list.length < 5) list = list.concat([qCore2, qDeep2, qReverse]).slice(0, 5);
    if (want < list.length) {
      const rev = list[list.length - 1];
      const head = list.slice(0, want - 1).filter(q => q !== rev);
      list = head.concat([rev]);
      while (list.length < want) list.splice(list.length - 1, 0, qDeep2);
    } else if (want > list.length) want = list.length;

    const finalQs = list.slice(0, want).filter((q, i, arr) => arr.indexOf(q) === i);
    /* 중복 질문 제거 후 5개 미만이면 채우기 */
    if (finalQs.length < 5) finalQs.push(qDeep1, qDeep2, qReverse);
    const qs = finalQs.slice(0, Math.max(5, Math.min(10, want))).map((q, i) => Object.assign({}, q, { no: i + 1, qid: 'q' + (i + 1) }));
    return {
      paper_id: 'qp_' + rndHex(6), track: band, lang, seniority_band: band, rubric_version: RUBRIC_VERSION,
      career_years: years, target_role: prof.current_role || '', estimated_minutes: Math.max(10, qs.length * 2),
      created_at: new Date().toISOString(),
      coverage: { core: qs.filter(q => q.kind === 'core').map(q => q.guide_ref), deep: qs.filter(q => q.kind === 'deep').map(q => q.guide_ref), bspe: qs.filter(q => q.kind === 'bspe').map(q => q.guide_ref), plan90: qs.some(q => q.kind === 'plan90') },
      questions: qs, source: 'local'
    };
  }

  /* 꼬리질문 선택 — 답변에서 evidence_flag 를 규칙으로 판정해 사전 생성 꼬리질문 중 1개 선택 (런타임 LLM 0) */
  function pickFollowUp(item, answer, usedCount) {
    if (!item || !Array.isArray(item.follow_ups) || !item.follow_ups.length) return null;
    if ((usedCount || 0) >= 2) return null;
    const ans = String(answer || '');
    const hasNum = /\d/.test(ans);
    const hasOwn = /(제가|직접|맡아|주도|결정|내가|했습|구현|설계)/.test(ans);
    const hasResult = /(결과|그래서|덕분|이후|달성|개선|향상|증가|감소|절감|단축|성공|출시|완료|돌파|줄었|늘었|올랐)/.test(ans);
    const hasTeam = /(저희|팀|함께|우리)/.test(ans);
    /* 답변이 충분히 구체적이면 꼬리질문 없이 다음으로 (빠른 완주) */
    const strong = hasNum && hasOwn && hasResult && ans.replace(/\s+/g, '').length >= 70;
    if (strong) return null;
    const flags = [];
    if (!hasNum) flags.push('metric_missing');
    if (hasTeam && !hasOwn) flags.push('ownership_vague');
    if (!hasResult) flags.push('result_missing');
    const fus = item.follow_ups;
    const used = (usedCount || 0) === 0 ? [] : fus.slice(0, usedCount || 0);
    for (const fle of flags) {
      const f = fus.find(x => x && x.trigger === fle && used.indexOf(x) === -1);
      if (f) return f;
    }
    if ((usedCount || 0) === 0) {
      const al = fus.find(x => x && x.trigger === 'always');
      if (al) return al;
    }
    return null;
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ④ UI — 업로드 시트 · 이력서 코칭 화면 · 문항지 · 마크 시트
     ═══════════════════════════════════════════════════════════════════════ */
  function openOv(id){ try { if (window.MO && MO.openOverlay) MO.openOverlay(id); else { const o = $('#' + id); if (o) o.hidden = false; } } catch (e) { const o = $('#' + id); if (o) o.hidden = false; } }
  function closeOv(id){ try { if (window.MO && MO.closeOverlay) MO.closeOverlay(id); else { const o = $('#' + id); if (o) o.hidden = true; } } catch (e) { const o = $('#' + id); if (o) o.hidden = true; } }
  function toast(msg) { try { if (window.MO && MO.toast) MO.toast(msg); else showLocalToast(msg); } catch (e) { } }
  function showLocalToast(msg) { const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2400); }
  function showResumeErr(msg) { const e = $('#v15ResumeErr'); if (e) { e.textContent = msg; e.hidden = !msg; } }

  function openResumeSheet() {
    showResumeErr('');
    const pw = $('#v15PreviewWrap'); if (pw) pw.hidden = true;
    const ua = $('#v15UploadActions'); if (ua) ua.hidden = false;
    const ptw = $('#v15PasteWrap'); if (ptw) ptw.hidden = true;
    openOv('ovResume')
  }

  function showMaskPreview(rawText, sourceName, kind, extraCount) {
    const masked = maskPII(rawText);
    S.lastMaskHits = masked.hits; S.lastParseKind = kind || '';
    const preview = $('#v15MaskPreview'); if (preview) preview.value = masked.text;
    const pw = $('#v15PreviewWrap'); if (pw) pw.hidden = false;
    const ua = $('#v15UploadActions'); if (ua) ua.hidden = true;
    const ptw = $('#v15PasteWrap'); if (ptw) ptw.hidden = true;
    const mc = $('#v15MaskCount'); if (mc) mc.textContent = masked.count ? `자동 마스킹 ${masked.count}건` : '자동 마스킹된 항목 없음';
    showResumeErr('');
    S._pendingName = sourceName || '직접 입력';
  }

  function fileErrorMsg(code) {
    return ({
      TOO_LARGE: '5MB 이하 파일만 올릴 수 있어요.',
      IMAGE_UNSUPPORTED: '사진(JPG·PNG)은 아직 읽지 못해요. 텍스트를 붙여넣어 주세요.',
      DOC_UNSUPPORTED: '구형 .doc 파일은 “다른 이름으로 저장 → DOCX/PDF” 후 올려 주세요.',
      TOO_MANY_PAGES: '40쪽 이하 문서만 올릴 수 있어요.',
      DOCX_INVALID: 'DOCX 파일을 읽지 못했어요. 텍스트를 붙여넣어 주세요.',
      DOCX_EMPTY: 'DOCX에서 글자를 찾지 못했어요. 텍스트를 붙여넣어 주세요.',
      DOCX_UNSUPPORTED: '이 브라우저에서는 DOCX를 읽기 어려워요. 텍스트를 붙여넣어 주세요.',
      PDF_LIB: 'PDF 읽기 도구를 불러오지 못했어요. 텍스트를 붙여넣어 주세요.',
      PDF_SCANNED: '사진으로 찍은(스캔) PDF는 글자를 읽을 수 없어요. 텍스트를 붙여넣어 주세요.'
    })[code] || '파일을 읽지 못했어요. 텍스트를 붙여넣어 주세요.';
  }

  async function onFileChosen(ev) {
    showResumeErr('');
    const file = ev && ev.target && ev.target.files && ev.target.files[0];
    if (!file) return;
    try {
      const r = await parseFile(file);
      let text = r.text;
      if (r.kind === 'pdf' && text.replace(/\s+/g, '').length < 20) throw { code: 'PDF_SCANNED' };
      if (!text || text.length < 20) throw { code: 'EMPTY' };
      if (text.length > 30000) text = text.slice(0, 30000);
      showMaskPreview(text, file.name, r.kind);
    } catch (e) {
      showResumeErr(fileErrorMsg(e && e.code));
    }
  }

  function onPasteParse() {
    const raw = $('#v15ResumePaste') ? $('#v15ResumePaste').value : '';
    if (String(raw || '').trim().length < 20) { showResumeErr('이력서 내용을 20자 이상 붙여넣어 주세요.'); return; }
    showMaskPreview(raw.slice(0, 30000), '붙여넣기', 'paste');
  }

  /* 이력서 코칭 시작 (미리보기 확인 1탭 → 자동 분석 · 중간 버튼 없음) */
  async function runAnalysisFromMasked() {
    const ta = $('#v15MaskPreview');
    const text = normalizeResumeText(ta ? ta.value : '');
    if (text.length < 30) { showResumeErr('이력서 내용이 너무 짧아요.'); return; }
    closeOv('ovResume')
    const lang = (window.MO && MO.ai && MO.ai.lang) || 'ko';
    const analysis = analyzeResumeLocal(text, lang);
    S.resume = { masked: text, analysis, profile: analysis.profile, sourceName: S._pendingName || '직접 입력', lang };
    S.applied = {}; S.ignored = {}; S.marksShown = 5; S.paperOpen = false;
    /* 문항지는 로컬에서 즉시 준비(대기 0) → LLM 연결 시 서버 생성으로 업그레이드 */
    S.paper = generatePaperLocal(S.resume.profile, text, { lang });
    renderResumeCoach();
    if (typeof window !== 'undefined' && MO && MO.showAIView) MO.showAIView('resumeCoach');
    fireEvent('resume_uploaded', { kind: S.lastParseKind });
    fireEvent('resume_analysis_done', { count: analysis.marks.length });
    if (canUseLLM()) {
      upgradeResumeWithLLM(text, lang);
    }
  }

  function upgradeResumeWithLLM(text, lang) {
    api('/v1/resume/analyze', { method: 'POST', body: { resume_text: text, lang, mode: S.confidential ? 'exec' : 'normal' }, timeoutMs: 16000 }).then(res => {
      if (!(res.ok && res.data && res.data.analysis)) { S.lastFallback = 'resume'; setPill(); return; }
      if (!S.resume) return;
      const a = res.data.analysis;
      if (!Array.isArray(a.marks)) return;
      a.marks = a.marks.map(m => Object.assign({}, m, { group: m.group || ((m.category === 'typo' || m.category === 'fact') ? 'must' : (m.category === 'strength' ? 'strength' : 'improve')) }));
      a.mark_counts = { must: a.marks.filter(m => m.group === 'must').length, improve: a.marks.filter(m => m.group === 'improve').length, strength: a.marks.filter(m => m.group === 'strength').length };
      S.resume.analysis = a; S.resume.profile = Object.assign({}, a.profile || S.resume.profile, { evidence: (a.profile && a.profile.evidence) || S.resume.profile.evidence });
      a.source = 'llm';
      renderResumeCoach();
      return api('/v1/questions/generate', { method: 'POST', body: { session_id: S.sessionId, lang, track: a.profile && a.profile.seniority_band, count: S.paper ? S.paper.questions.length : undefined }, timeoutMs: 16000 }).then(r2 => {
        if (r2.ok && r2.data && r2.data.paper && Array.isArray(r2.data.paper.questions) && r2.data.paper.questions.length >= 5) {
          const p = r2.data.paper; p.source = 'llm'; p.lang = lang;
          S.paper = p; renderPaper(); fireEvent('paper_generated', { count: p.questions.length, mode: 'llm' });
        } else S.lastFallback = 'questions';
      });
    });
  }

  function groupLabel(g) { return g === 'must' ? '필수 수정' : g === 'improve' ? '개선 제안' : '강점'; }
  function groupDot(g) { return g === 'must' ? '🔴' : g === 'improve' ? '🟠' : '🟢'; }
  function kindLabel(k, lang) {
    const ko = { core: '기본', resume: '내 이력서', deep: '심화', bspe: 'BSPE', plan90: '90일', reverse: '역질문' };
    const en = { core: 'Core', resume: 'My resume', deep: 'Deep', bspe: 'BSPE', plan90: '90-day', reverse: 'Questions' };
    return (lang === 'en' ? en : ko)[k] || k;
  }

  function activeMarks() {
    const a = S.resume ? S.resume.analysis : null;
    if (!a || !Array.isArray(a.marks)) return [];
    return a.marks.filter(m => !S.ignored[m.id]);
  }

  function renderResumeCoach() {
    if (!S.resume) return;
    const a = S.resume.analysis; const p = S.resume.profile || {};
    const badge = $('#v15ResumeBadge');
    if (badge) badge.textContent = '이력서 코칭 · ' + (p.career_years ? '경력 ' + p.career_years + '년 · ' : '') + (p.seniority_band || '경력직') + (p.functions && p.functions[0] ? ' · ' + p.functions[0] : '');
    const sum = $('#v15ResumeSummary'); if (sum) sum.textContent = a.summary || '이력서를 살펴봤어요.';
    const chips = $('#v15ResumeChips');
    const marks = activeMarks();
    const counts = { must: marks.filter(m => m.group === 'must').length, improve: marks.filter(m => m.group === 'improve').length, strength: marks.filter(m => m.group === 'strength').length };
    if (chips) {
      chips.innerHTML = `<span class="v15-chip v15-score-chip">완성도 <b>${a.scores.completeness}</b></span><span class="v15-chip v15-score-chip">구조 <b>${a.scores.structure}</b></span><span class="v15-chip v15-score-chip">성과 <b>${a.scores.impact}</b></span><span class="v15-chip v15-score-chip">직무 <b>${a.scores.fit}</b></span>` +
        `<button type="button" class="v15-chip v15-g-must" data-v15-group="must">🔴 필수 수정 <b>${counts.must}</b></button><button type="button" class="v15-chip v15-g-improve" data-v15-group="improve">🟠 개선 제안 <b>${counts.improve}</b></button><button type="button" class="v15-chip v15-g-strength" data-v15-group="strength">🟢 강점 <b>${counts.strength}</b></button>`;
    }
    const mn = $('#v15MaskNote');
    if (mn) mn.innerHTML = '🔒 ' + (S.lastMaskHits.length ? '민감정보 ' + S.lastMaskHits.length + '건을 가렸어요. ' : '') + '이력서 원문은 저장되지 않아요(브라우저 메모리 · 면접 끝나면 자동 삭제). AI 연결 시에만 Google Gemini API로 마스킹된 텍스트가 전송돼요.';
    renderResumeBody();
    renderPaper();
    const pill = $('#v15AiPill'); if (pill) pill.setAttribute('data-mode', canUseLLM() ? 'llm' : 'rule');
  }

  function renderResumeBody() {
    const body = $('#v15ResumeBody'); if (!body || !S.resume) return;
    const text = S.resume.masked;
    const lines = text.split(/\n/);
    const all = activeMarks();
    const sorted = all.slice().sort((x, y) => y.severity - x.severity);
    const shownSet = new Set(sorted.slice(0, S.marksShown).map(m => m.id));
    const vis = all.filter(m => shownSet.has(m.id));
    const placed = new Set();
    const parts = [];
    for (const rawLine of lines) {
      const line = rawLine;
      if (!line.trim()) { parts.push('<div class="v15-gap"></div>'); continue; }
      let pos = 0; const segs = [];
      while (pos < line.length) {
        let best = null;
        for (const m of vis) {
          if (placed.has(m.id) || !m.quote) continue;
          const idx = line.indexOf(m.quote, pos);
          if (idx < 0) continue;
          if (!best || idx < best.idx) best = { m, idx };
        }
        if (!best) break;
        segs.push(esc(line.slice(pos, best.idx)));
        placed.add(best.m.id);
        const g = best.m.group;
        segs.push('<mark class="v15-mark v15-' + g + '" data-mid="' + esc(best.m.id) + '" role="button" tabindex="0" title="눌러서 제안 보기">' + esc(best.m.quote) + '</mark><span class="v15-mbadge v15-' + g + '">' + (g === 'must' ? '필수' : g === 'improve' ? '제안' : '강점') + '</span>');
        pos = best.idx + best.m.quote.length;
      }
      segs.push(esc(line.slice(pos)));
      parts.push('<p class="v15-line">' + segs.join('') + '</p>');
    }
    const hidden = Math.max(0, all.length - shownSet.size);
    let more = '';
    if (hidden > 0) more = `<button type="button" class="link-btn v15-more" data-v15-more="1" id="v15MoreMarks">그 외 ${hidden}개 펼치기</button>`;
    else if (S.marksShown > 5 && all.length > 5) more = `<button type="button" class="link-btn v15-more" data-v15-more="0" id="v15MoreMarks">접기</button>`;
    body.innerHTML = parts.join('') + more;
  }

  function renderPaper() {
    const list = $('#v15PaperList'); if (!list) return;
    const p = S.paper;
    if (!p || !p.questions || !p.questions.length) { list.innerHTML = '<p class="fine">맞춤 문항을 준비하고 있어요…</p>'; return; }
    const langs = p.lang || 'ko';
    list.innerHTML = `<p class="v15-paper-meta">내 이력서로 만든 문항 ${p.questions.length}개 · 약 ${p.estimated_minutes || Math.max(10, p.questions.length * 2)}분 · ${esc(p.seniority_band || '경력직')} <span class="v15-src">${p.source === 'llm' ? 'AI 생성' : '규칙 생성'}</span></p>` +
      '<ol class="v15-paper-list">' + p.questions.map(q => `<li class="v15-q ${q.kind === 'resume' ? 'is-resume' : ''}"><span class="v15-qkind k-${esc(q.kind)}">${esc(kindLabel(q.kind, langs))}</span><span class="v15-qtext">${esc(q.question)}</span><button type="button" class="link-btn v15-qremove" data-v15-qremove="${esc(q.qid)}">빼기</button></li>`).join('') + '</ol>';
    const tg = $('#v15PaperToggle');
    if (tg) {
      tg.hidden = false; tg.setAttribute('aria-expanded', String(!!S.paperOpen));
      tg.textContent = (S.paperOpen ? '문항 접기 ▴' : '전체 문항 미리보기 ▾') + ' · ' + p.questions.length + '문항';
      list.hidden = !S.paperOpen;
    }
  }

  function togglePaper() {
    S.paperOpen = !S.paperOpen;
    renderPaper();
    if (S.paperOpen) { try { $('#v15PaperList').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {} }
  }
  function removeQuestion(qid) {
    if (!S.paper || !S.paper.questions) return;
    if (S.paper.questions.length <= 5) { toast('문항은 최소 5개까지 남겨 주세요.'); return; }
    S.paper.questions = S.paper.questions.filter(q => q.qid !== qid).map((q, i) => Object.assign({}, q, { no: i + 1 }));
    renderPaper();
    if (S.paperOpen) { const l = $('#v15PaperList'); if (l) l.hidden = false; }
  }

  function openMarkSheet(mid) {
    const m = activeMarks().find(x => x.id === mid); if (!m) return;
    const body = $('#markSheetBody'); const title = $('#markSheetTitle');
    if (title) title.textContent = groupDot(m.group) + ' ' + groupLabel(m.group) + ' · ' + (m.title || '');
    const sugBlock = m.suggestion
      ? `<div class="v15-sheet-row"><span>제안</span><b>${esc(m.suggestion)}</b></div>`
      : (m.needs_number ? `<div class="v15-sheet-row"><span>숫자로 답하기</span><input class="input" id="markNumberInput" type="text" maxlength="60" placeholder="예: 전환율 15% → 25%, 6개월"></div>` : '');
    const qBlock = m.question ? `<div class="v15-sheet-row"><span>물어볼 것</span><b>${esc(m.question)}</b></div>` : '';
    body.innerHTML = `<div class="v15-sheet-row"><span>원문</span><b>“${esc(m.quote)}”</b></div>${sugBlock}${qBlock}` +
      `<div class="v15-sheet-row"><span>왜?</span><b>${esc(m.why)}</b></div>` +
      `<div class="v15-sheet-row"><span>근거</span><b>가이드 ${esc(m.guide_ref || 'CORE-05')} · 세부 분류 ${esc(m.category)}</b></div>` +
      `<div class="v15-sheet-actions"><button type="button" class="btn btn-primary btn-sm" data-mark-apply="${esc(m.id)}" ${(m.suggestion || m.needs_number) ? '' : 'disabled'}>${m.suggestion ? '적용' : (m.needs_number ? '숫자로 반영' : '적용 불가')}</button><button type="button" class="btn btn-ghost btn-sm" data-mark-ignore="${esc(m.id)}">무시</button></div>` +
      `<p class="fine">적용하면 이 브라우저의 편집본에만 반영돼요(원본 파일은 그대로).</p>`;
    openOv('ovMark')
  }
  function applyMark(mid) {
    const m = activeMarks().find(x => x.id === mid); if (!m || !S.resume) return;
    let repl = m.suggestion;
    if (!repl && m.needs_number) {
      const inp = $('#markNumberInput'); const v = inp ? inp.value.trim() : '';
      if (v) repl = m.quote + ' (' + v + ')';
    }
    if (repl) {
      const before = S.resume.masked;
      S.resume.masked = before.replace(m.quote, repl);
      if (S.resume.masked !== before) {
        const re = analyzeResumeLocal(S.resume.masked, S.resume.lang || 'ko');
        re.profile = S.resume.profile; /* 프로필·증거카드는 유지 */
        S.resume.analysis = re;
        S.applied[m.id] = true; S.ignored = {};
      }
    } else { S.ignored[m.id] = true; }
    closeOv('ovMark');
    renderResumeCoach();
  }
  function ignoreMark(mid) { S.ignored[mid] = true; closeOv('ovMark'); renderResumeCoach(); }

  function startResumeInterview() {
    let paper = S.paper;
    if (!paper || !paper.questions || paper.questions.length < 5) {
      if (!S.resume) { toast('먼저 이력서를 올려 주세요.'); return; }
      paper = generatePaperLocal(S.resume.profile, S.resume.masked, { lang: S.resume.lang || 'ko' });
      S.paper = paper;
    }
    fireEvent('practice_started', { count: paper.questions.length });
    if (window.MO && MO.startResumeTrack) MO.startResumeTrack(paper);
  }

  function regeneratePaper(lang) {
    if (!S.resume) return null;
    const count = S.paper && S.paper.questions ? S.paper.questions.length : undefined;
    S.paper = generatePaperLocal(S.resume.profile, S.resume.masked, { lang, count });
    return S.paper;
  }

  function deleteResume() {
    if (S.token && S.sessionId) { api('/v1/session/' + encodeURIComponent(S.sessionId), { method: 'DELETE', timeoutMs: 4000 }).catch(() => {}); }
    S.resume = null; S.paper = null; S.applied = {}; S.ignored = {}; S.marksShown = 5; S.lastMaskHits = [];
    const b = $('#v15ResumeBody'); if (b) b.innerHTML = '';
    const p = $('#v15PaperList'); if (p) p.innerHTML = '';
    toast('이 기기와 서버의 세션 기록을 모두 지웠어요.');
    if (window.MO && MO.showAIView) MO.showAIView('home');
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ⑤ 연습/실전 모드 · AI 연결 · 폴백 · LLM 코칭
     ═══════════════════════════════════════════════════════════════════════ */
  function isRealMode() { return S.mode === 'real'; }
  function setMode(m) {
    S.mode = m === 'real' ? 'real' : 'practice';
    $$('#v15ModeSeg .v15-opt').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v15mode === S.mode)));
    const root = document.body; if (root) root.classList.toggle('v15-real-mode', S.mode === 'real');
    toast(S.mode === 'real' ? '⚡ 실전 모드 — 답변 후 코칭은 마지막 리포트에서 확인해요.' : '🧘 연습 모드 — 답변마다 바로 코칭을 받아요.');
  }
  function setAiChoice(v) {
    S.aiChoice = v === 'rule' ? 'rule' : 'auto';
    $$('#v15AiModeSeg .v15-opt').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v15ai === S.aiChoice)));
    setPill();
  }
  function canUseLLM() {
    return !!(S.apiBase && S.token && S.aiEnabled && S.aiReachable && S.serverMode !== 'off' && S.aiChoice === 'auto');
  }
  /* v1.5.1 — 서버 STT(Whisper) 사용 가능 여부: Worker /v1/health 의 stt_enabled && 세션 토큰 && AI 서버 도달 가능.
     켜지면 안드로이드·삼성 인터넷에서도 브라우저 SpeechRecognition 대신 녹음 → 서버 변환으로 동작한다. */
  function canUseSTTServer() {
    return !!(S.apiBase && S.token && S.sttEnabled && S.aiReachable && S.serverMode !== 'off' && S.aiChoice === 'auto');
  }
  /* v1.5.1 — 녹음(Blob) → Cloudflare Worker /v1/stt/transcribe (OpenAI Whisper 계열 모델) → { ok, data:{ text } } */
  function transcribeAudio(blob, durSec, lang) {
    const base = S.apiBase;
    if (!base || !blob || !blob.size) return Promise.resolve({ ok: false, status: 0, error: 'NO_AUDIO', data: null });
    if (!S.token) return Promise.resolve({ ok: false, status: 401, error: 'NO_SESSION', data: null });
    const fd = new FormData();
    const type = String(blob.type || '');
    const ext = type.indexOf('mp4') >= 0 ? 'm4a' : (type.indexOf('ogg') >= 0 ? 'ogg' : 'webm');
    fd.append('file', blob, 'answer.' + ext);
    fd.append('duration', String(Math.max(1, Math.round(Number(durSec) || 1))));
    fd.append('lang', lang === 'en' ? 'en' : 'ko');
    const ctrl = new AbortController();
    const to = setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, 30000);
    const headers = { 'X-Client': 'pick-web/1.5.1' };
    if (S.token) headers['Authorization'] = 'Bearer ' + S.token;
    return fetch(base + '/v1/stt/transcribe', { method: 'POST', headers, body: fd, signal: ctrl.signal, cache: 'no-store' })
      .then(res => res.json().catch(() => null).then(data => ({ ok: res.ok && !!(data && data.ok), status: res.status, data, error: (data && data.error && data.error.code) || '' })))
      .catch(err => ({ ok: false, status: 0, error: (err && err.name === 'AbortError') ? 'TIMEOUT' : 'NETWORK', data: null }))
      .finally(() => clearTimeout(to));
  }
  function setPill() {
    const pill = $('#v15AiPill'); if (!pill) return;
    const st = $('#v15InviteStatus');
    if (canUseLLM()) { pill.dataset.mode = 'llm'; pill.textContent = '✨ AI 코칭 연결됨 · 자연어 LLM'; if (st) st.textContent = '✅ AI 코칭이 연결됐어요(모드: ' + S.serverMode + '). 연결이 어려우면 규칙 엔진으로 자동 전환돼요.'; }
    else if (S.apiBase && S.aiEnabled && S.aiReachable && !S.token && S.aiChoice === 'auto') { pill.dataset.mode = 'invite'; pill.textContent = '🟢 규칙 엔진 모드 · 초대코드로 AI 연결'; if (st) st.textContent = 'AI 서버는 준비됐어요. 초대 코드를 입력하면 자연어 LLM 코칭이 켜져요.'; }
    else if (S.apiBase && S.aiChoice === 'auto' && S.aiEnabled && S.serverMode === 'off') { pill.dataset.mode = 'fallback'; pill.textContent = '🟢 규칙 엔진 모드 (예산 소진 자동 전환)'; if (st) st.textContent = 'AI 예산이 모두 사용되어 규칙 엔진으로 자동 전환됐어요.'; }
    else { pill.dataset.mode = 'rule'; pill.textContent = '🟢 규칙 엔진 모드'; if (st && S.aiChoice === 'rule') st.textContent = '규칙 엔진 고정 모드로 동작 중이에요.'; else if (st && !S.apiBase) st.textContent = '규칙 엔진 모드로 동작 중이에요. (AI 서버 미연결 — v1.4.18 규칙 엔진 100%)'; }
  }
  function refreshHealth() {
    if (!S.apiBase) { S.aiReachable = false; S.serverMode = 'off'; setPill(); return Promise.resolve(null); }
    return api('/v1/health', { noAuth: true, timeoutMs: 4000 }).then(res => {
      if (res.ok && res.data && res.data.ok) {
        S.aiEnabled = !!res.data.ai_enabled; S.serverMode = res.data.mode || 'off';
        S.aiReachable = S.aiEnabled && S.serverMode !== 'off'; S.sttEnabled = !!res.data.stt_enabled;
      } else { S.aiReachable = false; S.serverMode = 'off'; S.aiEnabled = false; }
      setPill();
      return res;
    }).catch(() => { S.aiReachable = false; S.serverMode = 'off'; setPill(); return null; });
  }
  function connectInvite(code) {
    const c = String(code || '').trim();
    if (!c) return Promise.resolve(false);
    return api('/v1/auth/session', { method: 'POST', noAuth: true, body: { invite_code: c, device_id: S.deviceId } }).then(res => {
      if (res.ok && res.data && res.data.ok) {
        S.token = res.data.token; S.sessionId = res.data.session_id; S.tier = res.data.tier || 'beta';
        S.confidential = !!(res.data.flags && res.data.flags.confidential);
        try { sessionStorage.setItem('mp_v15_token', S.token); sessionStorage.setItem('mp_v15_sid', S.sessionId); } catch (e) {}
        if (res.data.flags) { S.serverMode = res.data.flags.mode || S.serverMode; S.aiEnabled = !!res.data.flags.ai_enabled; }
        refreshHealth();
        const st = $('#v15InviteStatus'); if (st) st.textContent = '✅ 초대 코드가 확인됐어요. AI 코칭 연결을 확인하는 중…';
        toast('✨ AI 코칭 연결을 확인했어요.');
        return true;
      }
      const st = $('#v15InviteStatus');
      if (st) st.textContent = '초대 코드를 확인해 주세요. 연결되지 않아도 규칙 엔진으로 그대로 연습할 수 있어요.';
      return false;
    });
  }
  function fireEvent(type, payload) {
    if (!S.apiBase || !S.token) return;
    api('/v1/events', { method: 'POST', timeoutMs: 3000, body: { events: [{ type, payload: payload || {} }] } }).catch(() => {});
  }

  /* 자연어 LLM 모드 — unknown 발화를 서버 /v1/interview/interpret 로 해석해 즉시 맞춤 면접으로 */
  function nlStart(raw) {
    if (!canUseLLM() || !raw || S._nlBusy) return false;
    const text = String(raw || '').trim();
    if (!text || text.length > 200) return false;
    S._nlBusy = true;
    try { if (window.MO && MO.toast) MO.toast('💬 말씀하신 내용으로 맞춤 면접을 찾고 있어요…'); } catch (e) {}
    api('/v1/interview/interpret', { method: 'POST', timeoutMs: 6000, body: { text, lang: (window.MO && MO.ai && MO.ai.lang) || 'ko' } }).then(res => {
      S._nlBusy = false;
      const it = (res.ok && res.data && res.data.ok) ? res.data.interpretation : null;
      if (!it || it.intent === 'unknown') {
        S.lastFallback = 'interpret';
        if (window.MO && MO.robotReplyAndKeepListening) MO.robotReplyAndKeepListening(MO.robotUnknownReplyText(text));
        return;
      }
      const lang = it.lang === 'en' ? 'en' : 'ko';
      if (it.intent === 'special') { MO.executeRobotCommand({ intent: 'special', lang, execSet: 'core', raw: text, text }, 'voice'); return; }
      MO.executeRobotCommand({ intent: 'start', job: it.job, jobEn: it.job, company: it.company, count: it.count, lang, raw: text, text }, 'voice');
    }).catch(() => {
      S._nlBusy = false; S.lastFallback = 'interpret';
      if (window.MO && MO.robotReplyAndKeepListening) MO.robotReplyAndKeepListening(MO.robotUnknownReplyText(text));
    });
    return true;
  }

  function onAdvance() { S.turnSeq++; S.pendingTurn = ''; }

  /* 규칙 코칭 카드가 뜬 직후 — 점수 고지 · 실전 모드 동작 · LLM 코칭(턴당 1회 · 5초 타임아웃 · 실패 시 규칙 유지) */
  function onCoachRendered(rec, card, next) {
    if (!card) return;
    if (!card.querySelector('.v15-mini-notice')) {
      const n = document.createElement('p'); n.className = 'v15-score-note v15-mini-notice';
      n.textContent = 'ℹ️ 점수는 면접 준비도 지표 · 합격·불합격 기준 아님';
      card.appendChild(n);
    }
    const ai = window.MO && MO.ai;
    if (S.mode === 'real' && ai && !ai.preview) {
      card.classList.add('v15-real-card');
      if (!card.querySelector('.v15-real-note')) { const rn = document.createElement('p'); rn.className = 'v15-real-note'; rn.textContent = '⚡ 실전 모드 — 자세한 코칭은 마지막 리포트에서 확인해요.'; card.appendChild(rn); }
      setTimeout(() => { try { if (window.MO && MO.ai && MO.ai.phase === 'coaching' && MO.ai.pendingNext === next && S.mode === 'real' && next && !MO.ai.preview) MO.goNext(); } catch (e) {} }, 950);
    }
    if (!canUseLLM() || !rec) return;
    const seq = ++S.turnSeq; const turnId = 'tn_' + seq;
    S.pendingTurn = turnId;
    const qid = (rec.resumeItem && rec.resumeItem.qid) || (rec.kind === 'tail' ? 'tail' : 'q');
    api('/v1/interview/turn', { method: 'POST', timeoutMs: 5200, body: {
      session_id: S.sessionId, qid, question: rec.q || '', answer_text: rec.a || '', kind: rec.kind || 'main',
      follow_up_count: rec.kind === 'tail' ? 1 : 0, turn_id: turnId, lang: (ai && ai.lang) || 'ko'
    } }).then(res => {
      if (S.turnSeq !== seq || S.pendingTurn !== turnId) return; /* 늦게 도착한 이전 턴 응답은 버린다 (turn ID 검사) */
      if (!(res.ok && res.data && res.data.ok && res.data.result)) {
        S.lastFallback = (res.data && res.data.error && res.data.error.code) || res.error || 'TURN_FALLBACK';
        S.pendingTurn = '';
        setPill();
        if (Date.now() - S._fallbackToastAt > 8000) { S._fallbackToastAt = Date.now(); toast('규칙 코칭으로 이어가요 (AI 연결 잠시 어려움).'); }
        return;
      }
      const r = res.data.result;
      rec.llm = r;
      if (card.querySelector('.v15-llm')) return;
      const block = document.createElement('div'); block.className = 'v15-llm';
      block.innerHTML = `<div class="v15-llm-head"><span>✨ AI 코칭</span><b>준비도 ${esc(r.score)}점</b></div>` +
        `<p class="v15-llm-line">${esc(r.coach_line)}</p>` +
        `<p class="v15-llm-plus"><span>👍 ${esc(r.strength || '')}</span><span>🔧 ${esc(r.improve || '')}</span></p>` +
        (r.follow_up && r.follow_up.probe ? `<p class="v15-llm-fu">↪ 꼬리질문 제안: ${esc(r.follow_up.probe)}</p>` : '');
      card.appendChild(block);
      S.pendingTurn = '';
    }).catch(() => {
      if (S.turnSeq !== seq) return; S.lastFallback = 'NETWORK'; S.pendingTurn = ''; setPill();
    });
  }

  /* 기기 데이터 전체 삭제 (localStorage 면접픽 키 + 세션 토큰 + 서버 세션) */
  function wipeDevice() {
    const keys = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && (k.indexOf('myeonjeopon') === 0 || k.indexOf('mp_') === 0)) keys.push(k); } } catch (e) {}
    keys.forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
    try { sessionStorage.removeItem('mp_v15_token'); sessionStorage.removeItem('mp_v15_sid'); } catch (e) {}
    if (S.token && S.sessionId) { api('/v1/session/' + encodeURIComponent(S.sessionId), { method: 'DELETE', timeoutMs: 4000 }).catch(() => {}); }
    S.token = null; S.sessionId = null; S.resume = null; S.paper = null; S.applied = {}; S.ignored = {};
    S.deviceId = newDeviceId(); /* 새 가명 기기 id — 다음 연결 때 다시 저장(삭제 직후 아무것도 남기지 않는다) */
    const st = $('#v15WipeStatus'); if (st) st.textContent = '이 기기의 면접픽 데이터를 모두 지웠어요. (서버 세션도 즉시 삭제)';
    toast('이 기기의 면접픽 데이터를 모두 지웠어요.');
    setPill();
    return keys.length;
  }

  /* ═══════════════════════════════════════════════════════════════════════
     ⑥ 초기화 · 이벤트 바인딩
     ═══════════════════════════════════════════════════════════════════════ */
  function configure(opts) {
    opts = opts || {};
    if (opts.apiBase !== undefined) { S.apiBase = String(opts.apiBase || '').replace(/\/+$/, ''); refreshHealth(); }
    if (opts.mode) setMode(opts.mode);
    if (opts.aiChoice) setAiChoice(opts.aiChoice);
    return S;
  }

  function init() {
    S.apiBase = readMetaBase();
    S.deviceId = loadDeviceId();
    loadSessionToken();
    setMode('practice');
    setPill();
    refreshHealth();

    const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };
    on('#v15OpenResume', 'click', openResumeSheet);
    on('#v15ResumeCard .v15rc-btn', 'click', openResumeSheet);
    on('#v15PasteToggle', 'click', () => { const w = $('#v15PasteWrap'); if (w) { w.hidden = !w.hidden; if (!w.hidden && $('#v15ResumePaste')) $('#v15ResumePaste').focus(); } });
    on('#v15PasteParseBtn', 'click', onPasteParse);
    on('#v15ResumeFile', 'change', onFileChosen);
    on('#v15ResumeAnalyzeBtn', 'click', runAnalysisFromMasked);
    on('#v15ResumeBack', 'click', () => { try { if (window.MO && MO.showAIView) MO.showAIView('home'); } catch (e) {} });
    on('#v15ResumeStartBtn', 'click', startResumeInterview);
    on('#v15ResumeDeleteBtn', 'click', deleteResume);
    on('#v15PaperToggle', 'click', togglePaper);
    on('#v15OpenSettings', 'click', () => { openOv('ovSettings') });
    on('#v15AiPill', 'click', () => { openOv('ovSettings') });
    on('#v15InviteConnect', 'click', () => { const inp = $('#v15InviteCode'); connectInvite(inp ? inp.value : ''); });
    on('#v15WipeDevice', 'click', wipeDevice);

    const mseg = $('#v15ModeSeg');
    if (mseg) mseg.addEventListener('click', e => { const b = e.target.closest('[data-v15mode]'); if (b) setMode(b.dataset.v15mode); });
    const aseg = $('#v15AiModeSeg');
    if (aseg) aseg.addEventListener('click', e => { const b = e.target.closest('[data-v15ai]'); if (b) setAiChoice(b.dataset.v15ai); });

    const chips = $('#v15ResumeChips');
    if (chips) chips.addEventListener('click', e => {
      const b = e.target.closest('[data-v15-group]'); if (!b) return;
      S.marksShown = b.dataset.v15Group ? 24 : 5; renderResumeBody();
      const body = $('#v15ResumeBody'); if (body && body.scrollIntoView) { try { body.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (er) {} }
    });
    const body = $('#v15ResumeBody');
    if (body) {
      body.addEventListener('click', e => {
        const more = e.target.closest('[data-v15-more]'); if (more) { S.marksShown = more.dataset.v15More === '1' ? 24 : 5; renderResumeBody(); return; }
        const mk = e.target.closest('[data-mid]'); if (mk) openMarkSheet(mk.dataset.mid);
      });
      body.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-mid]')) { e.preventDefault(); openMarkSheet(e.target.closest('[data-mid]').dataset.mid); } });
    }
    const paperList = $('#v15PaperList');
    if (paperList) paperList.addEventListener('click', e => { const b = e.target.closest('[data-v15-qremove]'); if (b) removeQuestion(b.dataset.v15Qremove); });
    const markBody = $('#markSheetBody');
    if (markBody) markBody.addEventListener('click', e => {
      const ap = e.target.closest('[data-mark-apply]'); if (ap) { applyMark(ap.dataset.markApply); return; }
      const ig = e.target.closest('[data-mark-ignore]'); if (ig) ignoreMark(ig.dataset.markIgnore);
    });
  }

  /* ── 테스트·디버그 훅 ── */
  window.V15 = {
    version: VERSION, RUBRIC_VERSION, state: S,
    configure, maskPII, pseudonymizeCompanies, maskName,
    parseFile, parseDocxBuiltin, normalizeResumeText,
    analyzeResumeLocal, generatePaperLocal, pickFollowUp, estimateCareerYears, detectBand,
    api, refreshHealth, connectInvite, canUseLLM, canUseSTTServer, transcribeAudio, setMode, setAiChoice, setPill,
    runAnalysisFromMasked, showMaskPreview, renderResumeCoach, renderPaper, startResumeInterview, regeneratePaper, openResumeSheet,
    deleteResume, openMarkSheet, applyMark, ignoreMark, removeQuestion, togglePaper,
    onCoachRendered, onAdvance, nlStart, wipeDevice, fireEvent,
    getState() {
      return {
        apiBase: S.apiBase, mode: S.mode, aiChoice: S.aiChoice, token: !!S.token, sessionId: S.sessionId, tier: S.tier,
        serverMode: S.serverMode, aiEnabled: S.aiEnabled, aiReachable: S.aiReachable, sttEnabled: S.sttEnabled,
        canLLM: canUseLLM(), canSTTServer: canUseSTTServer(), hasResume: !!S.resume, paperCount: S.paper && S.paper.questions ? S.paper.questions.length : 0,
        paperSource: S.paper ? S.paper.source : '', marksShown: S.marksShown, paperOpen: S.paperOpen,
        lastFallback: S.lastFallback, turnSeq: S.turnSeq, pendingTurn: S.pendingTurn,
        maskHits: S.lastMaskHits.length, resumeLen: S.resume ? S.resume.masked.length : 0,
        resumeText: S.resume ? S.resume.masked : '', summary: S.resume ? S.resume.analysis.summary : '',
        marks: S.resume ? activeMarks().map(m => ({ id: m.id, category: m.category, group: m.group, quote: m.quote, suggestion: m.suggestion, question: m.question })) : [],
        profile: S.resume ? S.resume.profile : null, paper: S.paper || null
      };
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
