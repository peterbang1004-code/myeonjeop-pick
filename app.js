(function(){
'use strict';

/* ───────────── helpers ───────────── */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => Number(n || 0).toLocaleString('ko-KR');
const fmtWon = n => fmt(n) + '원';

const LS = {
  get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
  set(k, v){ try { localStorage.setItem(k, v); return true; } catch(e){ return false; } },
  del(k){ try { localStorage.removeItem(k); } catch(e){} },
  keys(prefix){
    const out = [];
    try {
      for (let i = 0; i < localStorage.length; i++){
        const k = localStorage.key(i);
        if (k && k.indexOf(prefix) === 0) out.push(k);
      }
    } catch(e){}
    return out;
  }
};
function readJSON(k){ try { const v = LS.get(k); return v ? JSON.parse(v) : null; } catch(e){ return null; } }
function pad2(n){ return String(n).padStart(2, '0'); }
function todayLabel(){ const d = new Date(); return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()); }

/* ───────────── toast ───────────── */
let toastTimer = null;
function toast(msg){
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

/* ───────────── overlays ───────────── */
function openOverlay(id){
  /* v1.6.2 — 어떤 오버레이가 열려도 파란 피키 인트로 모달·홍보 영상과 겹치지 않게 즉시 닫는다 */
  try { if (typeof Welcome !== 'undefined' && Welcome.isOpen()) Welcome.suppress(); } catch(e){}
  try { if (typeof stopPromoVideos === 'function') stopPromoVideos('modal'); } catch(e){}
  if (id === 'ovLiveCoach'){
    /* v1.6.2 — 옆자리 AI 코치 모달이 열리면 면접실 답변 마이크·흐름 타이머를 먼저 내려 단일 마이크를 비운다 */
    try { if (typeof Rec !== 'undefined' && Rec.active) Rec.cancel(); } catch(e){}
    try { if (typeof Flow !== 'undefined' && Flow._clear) Flow._clear(); } catch(e){}
    try { if (typeof Flow !== 'undefined' && Flow.state === 'listening') Flow.state = 'idle'; } catch(e){}
    try { if (typeof MicLock !== 'undefined' && MicLock.owner === 'room') MicLock.release('room'); } catch(e){}
  }
  $$('.overlay').forEach(o => { o.hidden = (o.id !== id); });
  const o = $('#' + id);
  if (o) o.hidden = false;
  document.body.classList.add('sheet-open');
}
function closeOverlay(id){
  const o = $('#' + id);
  if (o) o.hidden = true;
  if (!$$('.overlay').some(x => !x.hidden)) document.body.classList.remove('sheet-open');
  /* v1.6.2 — 옆자리 AI 코치 모달을 닫으면 코치 TTS·코치 마이크를 즉시 멈추고 단일 마이크를 면접실/상시 피키로 넘긴다 */
  if (id === 'ovLiveCoach'){
    try { if (window.PICK_LIVE && PICK_LIVE.stopCoachSpeech) PICK_LIVE.stopCoachSpeech(); } catch(e){}
    try { if (window.PICK_LIVE && PICK_LIVE.stopCoachMic) PICK_LIVE.stopCoachMic(true); } catch(e){}
    try { if (typeof MicLock !== 'undefined' && MicLock.owner === 'coach') MicLock.release('coach'); } catch(e){}
    try { if (typeof syncRobotListen === 'function') syncRobotListen(); } catch(e){}
    try { if (typeof setRobotMood === 'function' && !TTS.speaking && !Rec.active) setRobotMood('idle'); } catch(e){}
  }
  /* v1.4.1 — 면접방에서 “가이드” 음성 명령으로 연 경우, 닫으면 질문 흐름을 이어서 재개 */
  if (id === 'ovExec'){ try { if (typeof resumeRoomAfterGuide === 'function') resumeRoomAfterGuide(); } catch(e){} }
}
document.addEventListener('click', e => {
  const closer = e.target.closest('[data-close]');
  if (closer){ closeOverlay(closer.dataset.close); return; }
  if (e.target.classList && e.target.classList.contains('overlay')) closeOverlay(e.target.id);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape'){
    $$('.overlay').forEach(o => { if (!o.hidden) closeOverlay(o.id); });
  }
});
function armConfirm(btn, altLabel, cb){
  if (btn.dataset.armed === '1'){ cb(); return; }
  btn.dataset.armed = '1';
  if (!btn.dataset.orig) btn.dataset.orig = btn.textContent;
  btn.textContent = altLabel;
  setTimeout(() => {
    if (btn.isConnected && btn.dataset.armed === '1'){
      btn.dataset.armed = '';
      btn.textContent = btn.dataset.orig;
    }
  }, 2600);
}

/* ───────────── tabs (floors) ───────────── */
const TABS = { ai:{floor:'01', code:'AI'}, talk:{floor:'02', code:'톡'}, live:{floor:'03', code:'라이브'}, biz:{floor:'04', code:'비즈'} };
let currentTab = 'ai';
function switchTab(name, opt){
  if (!TABS[name]) name = 'ai';
  /* v1.6.2 — 탭을 옮기면 홍보 영상·파란 피키 인트로 모달을 즉시 멈추고 닫는다(뒤에서 소리·영상이 계속 돌지 않게) */
  try { if (typeof stopPromoVideos === 'function') stopPromoVideos('tab'); } catch(e){}
  try { if (typeof Welcome !== 'undefined' && Welcome.isOpen()) Welcome.suppress(); } catch(e){}
  currentTab = name;
  $$('.tab').forEach(sec => { sec.hidden = sec.dataset.tab !== name; });
  $$('.tabbtn').forEach(b => {
    if (b.dataset.tab === name) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  $('#dialFloor').textContent = TABS[name].floor;
  $('#dialName').textContent = TABS[name].code;
  const dial = $('#dial');
  dial.classList.remove('flip'); void dial.offsetWidth; dial.classList.add('flip');
  try { sessionStorage.setItem('myeonjeopon.tab', name); } catch(e){}
  if (!opt || !opt.keepScroll) window.scrollTo(0, 0);
}
$$('.tabbtn').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));

/* ═══════════════════════════════════════════════════════════
   ① 면접픽 AI — 모의면접 (1단계: 대학생·신입·주니어)
   ═══════════════════════════════════════════════════════════ */
const PERSONAS = {
  corp: {
    name:'대기업 신입 면접관', short:'대기업 신입',
    desc:'구조화된 자기소개·가치관·인성 질문으로 신입의 기본기를 봅니다.',
    quote:'“지원 동기를 1분으로 말씀해 주세요.”',
    prefix:'조금 더 구체적으로 여쭤볼게요. ',
    prefixEn:'Let me ask a little more specifically. '
  },
  bigtech: {
    name:'네카라쿠베 주니어 면접관', short:'네카라쿠베 주니어',
    desc:'프로젝트 경험과 문제 해결 방식을 편하게 파고듭니다.',
    quote:'“그 프로젝트에서 본인이 한 일은 무엇인가요?”',
    prefix:'실무 관점에서 하나만 더 여쭤볼게요. ',
    prefixEn:'One more question from a practical angle. '
  },
  ceo: {
    name:'스타트업 주니어 면접관', short:'스타트업 주니어',
    desc:'오너십·실행력·성장 가능성을 대화하듯 묻습니다.',
    quote:'“입사 후 6개월, 무엇을 해보고 싶나요?”',
    prefix:'좋습니다. 한 가지만 더 듣고 싶어요. ',
    prefixEn:'Great. I\'d like to hear one more thing. '
  }
};
const PERSONA_ORDER = ['corp', 'bigtech', 'ceo'];

const MAIN_Q = {
  corp: [
    j => `지금부터 1분 자기소개 부탁드립니다. ${j} 지원자로서 가장 먼저 강조하고 싶은 경험 하나와, 그 경험이 왜 이 직무와 맞는지까지 말씀해 주세요.`,
    j => `${j} 업무에서 학교·인턴·동아리·아르바이트 중 가장 성과를 냈던 사례를 STAR 구조로 말씀해 주세요. 상황·과제·행동·결과를 간결하게 정리해 주시면 좋겠습니다.`,
    j => `팀이나 동아리에서 갈등이 생겼을 때 본인은 어떻게 행동하나요? 실제로 겪었던 사례와 함께 말씀해 주세요.`
  ],
  bigtech: [
    j => `${j} 지원자시군요. 최근에 가장 공들여 해본 프로젝트 하나를 골라 1분 안에 소개해 주세요. 본인이 직접 만든 결과물이 드러나게 말씀해 주시면 좋겠습니다.`,
    j => `그 프로젝트를 하면서 가장 막혔던 문제는 무엇이었고, 어떻게 해결했나요? 다른 방법과 비교해서 왜 그 방법을 골랐는지도 궁금합니다.`,
    j => `${j} 역할에서 동료나 팀원과 의견이 부딪혔을 때 어떻게 합의를 만들어 냈는지 구체적인 사례가 있으면 좋겠습니다.`
  ],
  ceo: [
    j => `${j} 포지션에 지원하신 이유가 궁금합니다. 지금까지 해본 것 중 ‘이건 내가 직접 만들어봤다’고 말할 수 있는 것 하나와 연결해서 듣고 싶습니다.`,
    j => `${j}로 일하다 보면 리소스가 늘 부족합니다. 시간도 예산도 부족했는데 끝까지 해본 경험을 말씀해 주세요. 어떻게, 무엇을 포기하면서 해냈는지가 궁금합니다.`,
    j => `마지막으로, 우리 팀에 온다면 6개월 안에 어떤 변화를 만들어 보고 싶은지 말씀해 주세요. 왜 그 변화가 지금 중요하다고 생각하시는지도 함께요.`
  ]
};

const MAIN_SAMPLES = [
  j => `저는 ${j} 분야에서 ‘왜 그런지’를 끝까지 파고들어 결과로 증명해 온 지원자입니다. 학교 팀 프로젝트와 인턴 경험에서 반복되던 비효율을 찾아 프로세스를 바꿨고, 제가 직접 데이터를 정리하고 개선안을 실행해 핵심 지표를 30% 끌어올렸습니다. 그 경험이 ${j} 직무에서 바로 필요한 실행력이라고 생각해 지원했습니다.`,
  j => `상황은 인턴으로 참여한 프로젝트가 일정보다 일주일 늦어지고 문의가 급증하던 때였습니다. 과제는 원인을 찾아 재발을 막는 것이었고, 저는 먼저 문의 내용을 정리해 불만이 특정 단계에 몰려 있다는 점을 찾았습니다. 팀원과 역할을 나눠 개선안을 적용한 결과, 처리 시간을 25% 단축했고 같은 문제의 재발 건수를 0건으로 줄였습니다.`,
  j => `제가 가져올 수 있는 가장 큰 가치는 ‘문제를 사람의 언어로 정리해 끝까지 실행하는 힘’입니다. 동아리에서 의견이 부딪혔을 때는 감정이 아니라 목표와 데이터로 기준을 세우고, 상대의 의도를 먼저 확인한 뒤 대안을 함께 만들었습니다. 우선순위 갈등 때 두 안을 모두 작은 실험으로 검증해 3주 만에 합의했고, 그 결과 준비 기간을 40% 줄였습니다. ${j} 역할에서도 이 원칙으로 팀에 신뢰를 더하겠습니다.`
];

const TAIL_SAMPLES = [
  j => `방금 말씀드린 지표 개선은 제가 직접 설계한 측정 방식으로 4주간 비교한 결과였습니다. 개선 전에는 주간 단위로 수치를 기록해 기준을 세웠고, 실행 후 같은 조건에서 30% 변화를 확인했습니다. 팀원은 데이터 수집을, 저는 분석과 실행을 맡아 역할을 분명히 나눴습니다.`,
  j => `가장 어려웠던 의사결정은 원인으로 의심되던 단계를 잠시 멈추고 다른 가설을 검증한 일이었습니다. 일정이 급해 팀 모두가 빠른 조치를 원했지만, 제가 데이터를 다시 확인해 근본 원인을 봐야 한다고 설득했고, 결국 재발 건수를 0건으로 줄였습니다.`,
  j => `제가 중요하게 보는 판단 기준은 ‘고객과 사용자가 실제로 체감하는 변화인가’입니다. 내부 지표만 좋아지는 데 그치지 않도록 실제 사용자 피드백을 3개월간 추적했고, 그 결과 만족도 점수가 4.2에서 4.7로 올랐습니다. 앞으로도 숫자와 현장의 목소리를 함께 확인하겠습니다.`
];

/* 100점 모범답변 — 질문(면접관 유형 × 단계)마다 바로 보여 주는 예시 답변 */
const MAIN_MODELS = {
  corp: [
    (job) => `안녕하세요. ‘${job}’ 직무에 지원한 지원자입니다. 저는 ‘불편을 데이터로 찾아 끝까지 고치는 사람’입니다. 이전 프로젝트에서 반복되던 수작업을 자동화해, 매주 3시간 들던 확인 작업을 30분으로 줄였습니다. 먼저 사용자에게 어디서 가장 헷갈리는지 물어 시간이 많이 드는 단계를 찾았고, 그 결과를 근거로 개선안을 직접 만들었습니다. 이 경험이 ‘${job}’에서 필요한 실행력이라고 생각해 지원했습니다.`,
    (job) => `상황은 인턴으로 참여한 프로젝트가 일정보다 일주일 늦어지고 문의가 평소의 두 배로 늘어난 때였습니다. 과제는 원인을 찾아 같은 문제가 반복되지 않게 막는 것이었습니다. 저는 문의 200건을 항목별로 직접 분류해 ‘환불 절차’ 한 곳에 60%가 몰린 것을 찾았고, 팀원과 함께 안내 문구와 FAQ를 새로 정리했습니다. 그 결과 문의 처리 시간이 25% 줄었고, 같은 문의는 한 달 뒤 40% 감소했습니다. 이 과정에서 ‘고치기 전에 원인부터 데이터로 확인한다’는 제 일하는 방식을 확인했습니다.`,
    (job) => `팀 프로젝트에서 예산 배분을 두고 협업 부서와 의견이 부딪혔습니다. 저는 먼저 상대가 왜 그 안을 원하는지 따로 물어 의도를 확인했고, 우리의 공통 목표가 ‘행사 참가자 모집’이라는 점에 합의했습니다. 그다음 감정 대신 지난해 채널별 참가자 수를 비교해 보자고 제안했고, 두 팀이 한 주간 채널을 하나씩 작은 실험을 해보기로 했습니다. 결과적으로 참가자가 두 배 많이 모인 채널에 예산을 몰아 목표를 넘겼습니다. 갈등이 생기면 저는 ‘공통 목표’와 ‘데이터’로 대화를 돌리는 편입니다.`
  ],
  bigtech: [
    (job) => `최근에 가장 공들인 프로젝트는 ‘학교 공지 쏠림’ 문제를 푼 크롬 확장 프로그램입니다. 3명 팀에서 제가 기획과 프론트엔드를 맡아, 공지를 키워드별로 분류해 보여주는 기능을 직접 만들었습니다. 먼저 학우 50명에게 설문해 ‘공지를 한 번에 못 읽는다’는 불편을 확인했고, 2주 만에 핵심 기능만 담아 배포했습니다. 출시 한 달 만에 300명이 설치했고, 사용자 피드백을 반영해 세 번 업데이트했습니다. 제가 직접 끝까지 만든 결과물이라는 점이 ‘${job}’에서 요구하는 실행력과 맞다고 생각합니다.`,
    (job) => `가장 막혔던 문제는 알림이 중복 발송되는 버그였습니다. 처음에는 서버에서만 막으면 된다고 생각해 조건문을 추가했지만, 다시 10%가 중복으로 왔습니다. 그래서 어느 단계에서 겹치는지 로그를 직접 심어 추적했고, 클라이언트도 같은 요청을 보내는 구조가 원인임을 찾았습니다. 서버에서 강제로 막는 방법과 요청에 고유 ID를 붙이는 방법을 비교했는데, 서비스의 기본 원칙이 ‘중복은 요청 단계에서 거른다’였기 때문에 고유 ID 방식이 더 맞다고 판단했습니다. 그 결과 중복 발송이 0건이 됐습니다.`,
    (job) => `팀 프로젝트에서 API 설계 방식을 두고 백엔드 동료와 한 시간 넘게 의견이 부딪혔습니다. 저는 화면에 필요한 대로 한 번에 받는 방식을, 동료는 나눠서 받는 방식을 원했습니다. 먼저 서로 ‘왜’ 그렇게 생각하는지 한 문장씩 정리해 보았고, 둘 다 ‘출시 일정’을 걱정하고 있다는 걸 알게 됐습니다. 그래서 작은 데이터로 두 방법의 개발 속도를 한 시간씩 비교해 보기로 했고, 더 빠른 쪽으로 결정했습니다. 결정한 이유를 팀 문서에 남겨 두어 같은 논쟁이 반복되지 않았습니다.`
  ],
  ceo: [
    (job) => `‘${job}’에 지원한 이유는 ‘작은 팀에서 처음부터 끝까지 직접 해본 경험’이 이 포지션과 맞다고 느꼈기 때문입니다. 저는 친구와 중고 교재 거래 앱을 기획부터 직접 만들었습니다. 개발은 처음이라 노코드를 썼고, 학교 게시판에 직접 홍보해 첫 달에 가입자 80명을 모았습니다. 그런데 거래가 20건밖에 안 돼서 사용자 10명에게 직접 전화해 이유를 물었고, ‘택배비가 더 비싸다’는 답을 듣고 직접 전달 방식을 붙였습니다. 두 달 뒤 거래가 세 배로 늘었고, 이렇게 끝까지 실행해 본 경험으로 ‘${job}’에서 당장 기여하고 싶습니다.`,
    (job) => `교내 해커톤에서 3일 만에 발표 자료와 시연 영상을 만들어야 했는데, 팀원 두 명이 시험으로 빠져 인원이 절반이 됐습니다. 시간도 예산도 부족해 저는 ‘핵심 기능 하나만 제대로 보여주자’고 제안했고, 나머지 기능은 과감히 접었습니다. 대신 발표 시나리오를 직접 다시 써서 5분 안에 문제와 해결을 보여주는 데 집중했습니다. 결과적으로 30개 팀 중 3위를 받았고, 심사위원이 ‘가장 문제 정의가 명확했다’고 평가해 주셨습니다. 리소스가 부족할수록 ‘무엇을 포기할지’를 먼저 정하는 편입니다.`,
    (job) => `6개월 안에 만들고 싶은 변화는 ‘${job}에서 가장 자주 오는 문의 20건에 바로 답할 수 있는 기본 안내’를 만드는 것입니다. 작은 팀일수록 같은 질문에 반복해서 답하는 시간이 크다고 보기 때문입니다. 첫 달에는 실제로 가장 많이 오는 문의 20건을 직접 정리해 FAQ로 만들고, 둘째 달부터는 간단한 자동 응답을 붙여 사람이 꼭 봐야 하는 문의에만 집중하겠습니다. 성공 기준은 ‘반복 문의 처리 시간 절반’으로 잡고, 첫 달 안에 결과로 보여드리겠습니다.`
  ]
};

/* 꼬리질문 유형(num·diff·team·user·snip)별 100점 모범답변 */
const TAIL_MODELS = {
  num: (job, x) => {
    const d = x && x.firstDigit ? x.firstDigit : '30%';
    return `말씀드린 ‘${d}’ 지표는 제가 직접 측정 기준을 정해 비교한 것입니다. 개선 전에는 4주 동안 같은 기준으로 매주 수치를 기록해 평균을 냈고, 개선 후에도 같은 기간·같은 조건에서 다시 쟀습니다. 예를 들어 문의 처리 시간이라면 들어온 시각부터 답변이 나간 시각까지를 스프레드시트에 자동 기록해 눈대중으로 어림하지 않았습니다. 팀원은 수집을, 저는 분석과 개선안 적용을 맡았습니다. 그 결과 개선 전과 비교해 ‘${d}’ 변화가 확인됐고, 저는 이 수치를 근거로 다음 개선의 우선순위를 정했습니다.`;
  },
  diff: (job) => `가장 어려웠던 의사결정은 ‘일단 빠르게 막는 방법’과 ‘원인을 다시 확인하는 방법’ 중 무엇을 택할지였습니다. 일정이 급해 팀 모두가 빠른 조치를 원했지만, 같은 문제가 다시 생기면 두 배의 시간이 든다고 봤습니다. 그래서 이틀이라는 시간을 정해 원인을 데이터로 다시 확인하자고 제안했고, 지난번 비슷한 문제가 재발해 쓴 시간을 수치로 보여드리며 팀을 설득했습니다. 결과적으로 임시 조치는 버리고 근본 원인을 고쳐 재발 건수를 0건으로 줄였습니다. 저는 결정 전에 ‘이 선택이 일주일 뒤 어떤 결과를 만들지’를 먼저 적어보는 편입니다.`,
  team: (job) => `팀원은 자료 조사와 일정 조율을 맡았고, 저는 문의 200건을 항목별로 분류해 문제가 몰린 곳을 찾아내 개선안을 만들고 적용하는 일을 직접 했습니다. ‘제가 직접 한 일’을 한 문장으로 말씀드리면, “저는 데이터로 원인을 찾아 개선안을 설계하고 끝까지 실행했습니다”입니다. 팀원 덕분에 일정이 지켜졌고, 제가 찾은 원인 덕분에 같은 문제가 다시 생기지 않았습니다. ‘${job}’에서도 맡은 일은 팀과 나누고, 내가 맡은 일은 끝까지 책임지겠습니다.`,
  user: (job) => `가장 큰 변화는 ‘같은 문제로 다시 문의하는 사람이 줄었다’는 점입니다. 이를 확인하려고 개선 전후 한 달 동안의 문의 건수를 같은 기준으로 비교했고, 만족도 설문에서 ‘다시 이용할 의향이 있다’는 응답이 70%에서 85%로 올랐습니다. 숫자만 보지 않고 실제 사용자 5명에게 직접 물어 ‘어디가 달라졌는지’를 듣기도 했습니다. ‘절차가 쉬워졌다’는 답이 가장 많았고, 이 말은 팀 회고에서 다음 개선의 근거로도 쓰였습니다. ‘${job}’에서도 지표와 사용자의 말을 함께 확인하겠습니다.`,
  snip: (job, x, q) => {
    const m = String(q || '').match(/“([^”]+)”/);
    const snip = m ? m[1] : '';
    const ref = snip ? `방금 말씀드린 “${snip}” 부분은` : '방금 말씀드린 그 선택은';
    return `${ref} ‘빨리 끝내는 것보다 다시 일어나지 않게 하는 것이 결국 더 빠르다’는 판단 기준에서 나온 선택이었습니다. 당시에는 일정이 촉박해 바로 조치하는 쪽이 편해 보였지만, 이전에 비슷한 문제를 급하게 막았다가 두 달 뒤 같은 문제가 다시 생긴 일이 있었습니다. 그래서 ‘이번 한 번을 막는 방법’과 ‘원인을 없애는 방법’ 중 후자를 골랐고, 팀원들에게 정리한 데이터와 예상 일정을 보여드리며 동의를 구했습니다. 결과적으로 일정은 이틀 늦어졌지만 같은 문제가 다시 생기지 않아 전체로는 더 빨랐습니다.`;
  }
};

const PERSONA_TIP = {
  corp: '신입 면접은 ‘왜 그렇게 행동했는지’를 봅니다. 결론과 함께 그때의 판단 기준을 한 문장으로 덧붙여 보세요.',
  bigtech: '주니어 실무 면접은 ‘본인이 직접 한 일’을 봅니다. 함께 했다면 내 역할을 ‘제가 ~했습니다’로 분명히 말하세요.',
  ceo: '스타트업 면접은 오너십과 속도를 봅니다. 입사 후 6개월 안에 해보고 싶은 일을 한 문장으로 준비해 두세요.'
};

const PERSONA_TIP_EN = {
  corp: '영어 면접은 결론을 첫 문장에 두고 First, Second, As a result 같은 신호어로 구분하면 전달력이 좋아져요.',
  bigtech: '“I personally built …”처럼 본인이 직접 한 일을 주어로 말하면 기여가 분명해져요.',
  ceo: '스타트업 영어 면접은 오너십을 봅니다. “In the first six months, I would …”로 시작하는 실행 계획을 준비하세요.'
};

/* ── 영어 면접 질문 (질문 음성과 동일 — 직무명은 ‘this role/this position’으로 읽음) ── */
const EN_MAIN_Q = {
  corp: [
    j => `Let's start with a one-minute self-introduction. As an applicant for the ${j} role, tell me about the one experience you want to highlight first, and why it fits this position.`,
    j => `Tell me about your biggest achievement from school, an internship, a club, or a part-time job, and walk me through it using the STAR structure: situation, task, action, and result.`,
    j => `How do you handle conflict when it arises in a team or club? Please share a real example of what you did.`
  ],
  bigtech: [
    j => `You're applying for the ${j} role. Pick the project you've worked hardest on recently and introduce it in under a minute, making sure your own contribution comes through clearly.`,
    j => `What was the hardest problem you ran into during that project, and how did you solve it? I'd also like to know why you chose that approach over the alternatives.`,
    j => `Tell me about a specific time you disagreed with a teammate in your role, and how you reached an agreement.`
  ],
  ceo: [
    j => `Why are you applying for the ${j} position? I'd like to hear about something you've built yourself and how it connects to that reason.`,
    j => `Working at a startup, resources are always tight. Tell me about a time you finished something despite a shortage of time or budget. How did you make it happen, and what did you give up?`,
    j => `Last question. If you joined our team, what change would you want to create within the first six months, and why does that change matter now?`
  ]
};

const EN_TAIL_Q = {
  num: "You mentioned a number in your answer. Which metric did you personally improve, and how did you measure it before and after?",
  diff: "What was the most difficult decision in that situation, and why did you rule out the other options?",
  team: "How do you separate your teammates' contribution from what you personally did? Please describe your own contribution in one sentence.",
  user: "What concrete change did that result create for customers or the organization, and what evidence do you have to confirm it?"
};

/* ── 영어 예시 답변 (예시 답변 넣기) ── */
const MAIN_SAMPLES_EN = [
  () => "Hello, I'm a candidate who digs into problems until they turn into results. During a university team project and an internship, I spotted repeated inefficiencies, reorganized the data myself, and pushed an improvement through that lifted a key metric by 30%. That hands-on execution is exactly what this role needs, which is why I applied.",
  () => "The situation was an internship project running a week behind schedule while customer inquiries doubled. The task was to find the root cause and stop the problem from recurring. I personally reviewed 200 inquiries, grouped them by type, and found that 60% came from one step, the refund process. I worked with my teammate to rewrite the guidance and FAQ. As a result, handling time dropped by 25%, and repeat questions fell by 40% within a month.",
  () => "In a club joint event, I clashed with the PR team over the budget. First I asked each person why they wanted their option and found our shared goal was recruiting 100 participants. Instead of arguing, I suggested comparing last year's results by channel, and we ran a one-week test on each channel. In the end we focused the budget on the channel that brought twice as many participants and reached 120. When conflict comes up, I bring the conversation back to the shared goal and the data."
];

const TAIL_SAMPLES_EN = [
  () => "The metric I mentioned was measured with a standard I set myself over four weeks. Before the improvement I recorded the number every week to set a baseline, and after the change I measured under the same conditions and confirmed the 30% shift. My teammate collected the data while I handled the analysis and rollout.",
  () => "The hardest decision was whether to pause the step we suspected and test another hypothesis instead. The team wanted a quick fix because of the deadline, but I showed them the time we had lost to similar recurring issues and convinced them to spend two days confirming the root cause. In the end we fixed the real cause and cut repeat cases to zero.",
  () => "The criterion I care about most is whether users actually feel the change. To make sure we weren't just improving internal numbers, I tracked user feedback for three months, and satisfaction rose from 4.2 to 4.7. I'll keep checking both the numbers and the voice of the people on the ground."
];

/* ── 영어 100점 모범답안 (화면 표시 = 모범답안 음성 파일과 동일한 문장) ── */
const EN_MAIN_MODELS = {
  corp: [
    "Hello, and thank you for the opportunity. I'm a candidate who finds everyday problems with data and fixes them end to end. As treasurer of a student club, I inherited a manual dues tracker for a hundred and twenty members. I first asked members where the process confused them most, and they pointed to payment confirmation. So I rebuilt the tracker with an online form and an automatic summary sheet. What used to take three hours every week now takes thirty minutes. That is the kind of practical execution this role needs, and that's why I'm here.",
    "The situation was an internship project that had fallen a week behind while customer inquiries doubled. My task was to find the root cause and make sure the same problem didn't come back. I personally reviewed two hundred inquiries and sorted them by type. Sixty percent of them were about one step: the refund process. Together with a teammate, I rewrote the guidance and built a short FAQ. As a result, handling time fell by twenty-five percent, and the same questions dropped by forty percent a month later. That experience taught me to confirm the cause with data before trying to fix it.",
    "At a joint club event, I disagreed with the PR team over how to split the budget. I first asked why they preferred their plan and realized our shared goal was recruiting a hundred participants. Instead of arguing, I proposed comparing last year's results by channel. Each team ran a small one-week test, and one channel brought in twice as many participants. We moved the budget there and hit our goal of a hundred and twenty. When a conflict comes up, I bring the conversation back to the shared goal and the data, and I try a small test before choosing a side."
  ],
  bigtech: [
    "The project I've worked hardest on is a browser extension that solves overcrowded university notices. On a three-person team, I owned planning and the front end, and I built the core feature that sorts notices by keyword. I started by surveying fifty students and confirmed that people couldn't keep up with notices in one place. Two weeks later I shipped a minimal version, and within a month three hundred people had installed it. I released three updates based on user feedback. That experience of taking something from an idea to a shipped product is what I'd bring to this role.",
    "The hardest problem was a bug that sent duplicate notifications. At first I assumed the fix belonged on the server, so I added a condition there, but about ten percent were still duplicated. I added logging at each step to trace where they overlapped, and found the client was sending the same request twice. I compared forcing a block on the server with attaching a unique ID to every request. Since our product principle was to filter duplicates at the request stage, I went with the unique ID approach. In the end duplicate notifications dropped to zero.",
    "In a team project, a backend teammate and I disagreed for over an hour about the API design. I wanted a single request per screen, and he wanted separate, smaller requests. We first wrote down, in one sentence each, why we thought so, and realized we were both worried about the launch deadline. So we ran a one-hour spike comparing how fast each option could be built. We chose the faster one and documented the reason in our team wiki so the debate wouldn't repeat."
  ],
  ceo: [
    "I'm applying because this role matches my experience of building something from scratch in a small team. With a friend, I planned, built, and launched a used-textbook trading app. I had never coded before, so I used a no-code tool, and I promoted it myself on the school board, reaching eighty sign-ups in the first month. But only twenty trades happened, so I called ten users directly and heard that shipping cost was higher than the book price. I added an in-person handoff option, and trades tripled within two months. That's the kind of ownership I want to bring from day one.",
    "At a three-day campus hackathon, two of my four teammates dropped out because of exams. With half the time and people, I suggested we nail one core feature instead of all of them, and we cut the rest on purpose. I rewrote the pitch to show the problem and solution in five minutes. We finished third out of thirty teams, and the judges said our problem definition was the clearest. When resources are short, I decide what to give up first before deciding what to build.",
    "In the first six months, I would build a simple answer guide for the twenty most common questions this team receives. In a small team, repeating answers to the same questions costs the most time. In month one, I would collect those twenty questions myself and turn them into an FAQ. From month two, I would add a simple auto-reply and focus people on the questions that truly need a human. My success measure is cutting the time spent on repeat questions in half, and I'd show the first result within a month."
  ]
};

const EN_TAIL_MODELS = {
  num: "The metric I mentioned was measured against a standard I set myself. Before the improvement, I recorded it weekly for four weeks to set a baseline. After the change, I measured again over the same period and under the same conditions. For example, with handling time, I logged the time from when a request came in to when the reply went out, rather than estimating by feel. My teammate collected the data and I analyzed it and applied the fix. That's how I confirmed the shift and used it to prioritize the next improvement.",
  diff: "The hardest decision was choosing between a quick fix and taking time to recheck the root cause. The team wanted to act fast because of the deadline, but I believed a repeat would cost twice as much time. So I asked for two days to verify the cause with data, and I showed the team how much time similar recurring issues had already cost us. In the end we skipped the temporary patch, fixed the root cause, and brought repeat cases to zero. Before deciding, I like to write down what each option will look like a week later.",
  team: "My teammates handled the research and scheduling, while I personally reviewed two hundred inquiries to find where the problem concentrated, designed the fix, and applied it. If I had to put my contribution in one sentence: I used data to find the cause, designed the improvement, and carried it through to the end. Thanks to the team the schedule held, and thanks to that root-cause work the same issue didn't return. In this role too, I'll share the work with the team and own my part to the finish.",
  user: "The biggest change was that fewer people had to ask about the same issue again. To confirm it, we compared inquiry counts for the month before and after under the same standard, and in our satisfaction survey the share who said they would use the service again rose from seventy percent to eighty-five percent. I also asked five users directly what felt different, and most said the steps became simpler. I'll keep checking both the metrics and what users actually say."
};

const JOB_EN = {
  '인턴':'Intern', '신입 공채':'New Grad', '백엔드 주니어':'Junior Backend', '프론트엔드 주니어':'Junior Frontend',
  '마케팅 주니어':'Junior Marketing', '서비스 기획':'Service Planner', '데이터 분석':'Data Analyst', '영업·BD':'Sales & BD'
};

let interviewLang = 'ko';
const ai = { persona:'corp', job:'', bg:'', stage:0, inTail:false, answers:[], pendingTail:null, currentMain:null, busy:false, phase:'answering', pendingNext:null, lang:'ko' };

function renderPersonas(){
  $('#personaChips').innerHTML = PERSONA_ORDER.map(key => {
    const p = PERSONAS[key];
    return `<button type="button" class="chip" data-persona="${key}" aria-pressed="${ai.persona === key}" title="${esc(p.desc)}">${esc(p.short)}</button>`;
  }).join('');
  const cur = PERSONAS[ai.persona];
  if (cur && $('#personaNow')) $('#personaNow').textContent = cur.name;
}
$('#personaChips').addEventListener('click', e => {
  const b = e.target.closest('[data-persona]');
  if (!b) return;
  ai.persona = b.dataset.persona;
  $$('#personaChips [data-persona]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.persona === ai.persona)));
  if ($('#personaNow')) $('#personaNow').textContent = PERSONAS[ai.persona].name;
});
$('#jobChips').addEventListener('click', e => {
  const c = e.target.closest('.qs-job');
  if (!c) return;
  $('#aiJob').value = c.dataset.job;
  $('#aiJobErr').hidden = true;
  startInterview();
});
$('#aiJob').addEventListener('input', () => { $('#aiJobErr').hidden = true; });
$('#aiJob').addEventListener('keydown', e => {
  if (e.key === 'Enter'){ e.preventDefault(); startInterview(); }
});
$$('[data-goto]').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.goto)));

/* ── 면접 언어 (한국어 / 영어) 토글 + 직무 큰 마이크 버튼 ── */
function renderLang(){
  $$('#langSeg [data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === interviewLang)));
  $$('#jobChips .qs-job').forEach(c => {
    const ko = c.dataset.jobKo || c.dataset.job;
    const en = c.dataset.jobEn || JOB_EN[ko] || ko;
    c.dataset.job = interviewLang === 'en' ? en : ko;
    const sp = c.querySelector('span'); if (sp) sp.textContent = c.dataset.job;
  });
  const inp = $('#aiJob');
  if (inp){
    inp.placeholder = interviewLang === 'en' ? 'Or type another role (e.g. Product Manager)' : '다른 직무 직접 입력';
    const cur = inp.value.trim();
    if (cur){
      Object.keys(JOB_EN).forEach(k => {
        if (cur === k) inp.value = JOB_EN[k];
        else if (cur === JOB_EN[k]) inp.value = k;
      });
    }
  }
  const ta = $('#ansInput');
  if (ta) ta.placeholder = interviewLang === 'en'
    ? 'Speak naturally, as in a real interview. Tap the red 🎤 button above and just talk — your words appear here, and you can replay your own voice.'
    : '말하듯 편하게 답해 보세요. 위의 빨간 🎤 버튼을 누르고 말하면 바로 글로 들어와요.';
  if (!ai.job) ai.lang = interviewLang;
  try { if (typeof renderJobCats === 'function') renderJobCats(); } catch(e){}
  try { if (jobCatOpen && typeof openJobCat === 'function') openJobCat(jobCatOpen); } catch(e){}
  updateCount();
}
$('#langSeg').addEventListener('click', e => {
  const b = e.target.closest('[data-lang]');
  if (!b || b.dataset.lang === interviewLang) return;
  interviewLang = b.dataset.lang;
  LS.set('myeonjeopon.lang', interviewLang);
  renderLang();
  toast(interviewLang === 'en'
    ? '🇺🇸 영어 면접으로 바꿨어요. 질문·모범답안·음성까지 영어로 나옵니다.'
    : '🇰🇷 한국어 면접으로 바꿨어요.');
});
/* btnJobMic: 웹앱 전용 받아쓰기로 연결 (아래 WEB APP 섹션) */
$('#aiJob').addEventListener('input', () => {
  $('#aiJobErr').hidden = true;
  const st = $('#jobMicStatus');
  if (st && !st.hidden && inp_hasValue()) st.textContent = '✍️ 말한 직무가 글로 들어오고 있어요. 다 되면 [면접 시작]을 누르세요!';
  function inp_hasValue(){ return $('#aiJob').value.trim().length > 0; }
});

function showAIView(name){
  const map = { home:'#aiHome', room:'#aiRoom', analyzing:'#aiAnalyzing', report:'#aiReport', resumeCoach:'#aiResumeCoach' };
  /* v1.6.2 — 어떤 화면으로 바뀌어도 파란 피키 인트로 모달·홍보 영상을 즉시 닫고 멈춘다(겹침 0) */
  try { if (typeof Welcome !== 'undefined' && Welcome.isOpen()) Welcome.suppress(); } catch(e){}
  if (name === 'room' || name === 'report' || name === 'analyzing'){
    try { if (typeof Welcome !== 'undefined' && !Welcome.suppressed) Welcome.suppress(); } catch(e){}
    try { if (typeof stopPromoVideos === 'function') stopPromoVideos(name); } catch(e){}
  }
  Object.keys(map).forEach(k => { const el = $(map[k]); if (el) el.hidden = (k !== name); });
  document.body.classList.toggle('in-room', name === 'room');
  /* v1.6.1 — 면접실에서는 플로팅 부엉이(피키)의 음성 가로채기·오버레이를 자동 비활성화한다.
     → 단일 마이크(#btnMic “누르고 말하기”)로 통합, 클릭 방해·이중 마이크 충돌 0건. */
  if (name === 'room'){
    try { if (typeof robotOneShotActive !== 'undefined' && robotOneShotActive) stopRobotOneShot(true); } catch(e){}
    try { if (typeof robotSRRunning !== 'undefined' && robotSRRunning) stopRobotSR(); } catch(e){}
    try { if (typeof robotListenBubble === 'function') robotListenBubble(false); } catch(e){}
  }
  try { if (typeof onAIViewChange === 'function') onAIViewChange(name); } catch(e){}
  window.scrollTo(0, 0);
}

function mainQ(persona, stage, job){
  if (ai.mode === 'resume'){
    const arr = ai.resumeQueue || [];
    const it = arr[Math.min(stage, Math.max(0, arr.length - 1))];
    return it ? it.question : '';
  }
  if (ai.mode === 'exec'){
    const arr = ai.execQueue || [];
    const it = arr[Math.min(stage, Math.max(0, arr.length - 1))];
    return it ? it.q : '';
  }
  let c = ai.company || '';
  /* v1.5.3 버그 3 — 구어체 잔여물이 회사명 자리에 남아 “싶어 HR·인사 포지션 기준으로…”처럼 앞말이 붙는 것 방지 */
  if (c && /(싶어|십시오|지원하고|지원해|보고\s*싶|일하고|다니고|볼래|해줘|부탁해)/.test(c)) c = '';
  const table = ai.lang === 'en' ? EN_MAIN_Q : MAIN_Q;
  const base = table[persona];
  if (stage < base.length){
    let q0 = base[stage](job);
    if (c && q0.indexOf(c) === -1){
      q0 = ai.lang === 'en' ? `[${c}] ` + q0 : `${c} ${job} 포지션 기준으로 여쭤볼게요. ` + q0;
    }
    return q0;
  }
  const extra = ai.lang === 'en' ? EN_EXTRA_MAIN_Q : EXTRA_MAIN_Q;
  const arr = extra[persona] || extra.corp;
  let q = arr[(stage - base.length) % arr.length](job, c);
  if (c && q.indexOf(c) === -1){
    q = ai.lang === 'en' ? `[${c}] ` + q : `${c} 기준으로, ` + q;
  }
  return q;
}

function roomHeader(){
  /* v1.4.2 — 영어 방(lang === 'en')에서만 상단 🇰🇷 한국어로 바꾸기 원탭 버튼 */
  const koBar = $('#roomKoBar'); if (koBar) koBar.hidden = ai.lang !== 'en';
  if (ai.mode === 'exec'){
    const ex = ai.execQueue || [];
    const n = Math.max(1, ex.length);
    const idx = Math.min(n, ai.stage + 1);
    const exBar = $('#execRoomBar'); if (exBar) exBar.hidden = false;
    const en = ai.lang === 'en';
    const setName = ai.execSet === 'deep' ? (en ? 'Deep Dive 30' : '심화 예상 30문항')
      : ai.execSet === 'bspe' ? (en ? 'BSPE 4 axes · 90-day' : '임원 BSPE 4축 · 90일 가설')
      : (en ? 'Core 13 · Executive' : '핵심 면접 질문 13');
    $('#roomPersona').textContent = (en ? '👔 Executive interviewer · Peter Bang Executive Guide · ' : '👔 임원 면접관 · Peter Bang Executive Guide · ') + VOICE_LABEL[voiceGender] + (en ? ' · 🇺🇸 English' : ' 목소리');
    $('#roomJob').textContent = (en ? '🇺🇸 ' : '') + setName + (ai.job ? ' · ' + ai.job : '');
    $('#roomStep').textContent = '문항 ' + idx + ' / ' + n;
    const tailEl = $('#roomTail'); if (tailEl) tailEl.hidden = true;
    const bar = $('#roomBar');
    if (bar && bar.children.length !== n) bar.innerHTML = Array.from({ length: n }, () => '<span></span>').join('');
    $$('#roomBar span').forEach((s, i) => { s.className = i < ai.answers.length ? 'done' : (i === ai.stage && ai.phase === 'answering' ? 'now' : (i === ai.stage ? 'done' : '')); });
    const cbBtn = $('#btnCompanyBrief'); if (cbBtn) cbBtn.textContent = '🏢 ' + (ai.company || '기업') + ' 브리핑';
    return;
  }
  /* v1.5 — 이력서 맞춤 역량면접 방 (📄 내 이력서 맞춤 · 밴드 · 문항 x/n · 꼬리질문 1/2) */
  if (ai.mode === 'resume'){
    const rq = ai.resumeQueue || []; const n = Math.max(1, rq.length); const idx = Math.min(n, ai.stage + 1); const en = ai.lang === 'en';
    const paper = ai.resumePaper || {}; const band = paper.seniority_band || '경력직';
    const exBarR = $('#execRoomBar'); if (exBarR) exBarR.hidden = true;
    $('#roomPersona').textContent = (en ? '📄 My resume · tailored interviewer' : '📄 내 이력서 맞춤 면접관') + ' · ' + (en ? 'Tailored' : band) + ' · ' + VOICE_LABEL[voiceGender] + (en ? ' · 🇺🇸 English' : ' 목소리');
    const dLab = ({ beginner: en ? '🟢 Beginner' : '🟢 초급', intermediate: en ? '🟡 Intermediate' : '🟡 중급', advanced: en ? '🟠 Advanced' : '🟠 고급', deep: en ? '🔴 Deep dive' : '🔴 심화' })[ai.resumeDifficulty || 'beginner'] || '';
    $('#roomJob').textContent = '📄 ' + (en ? 'Resume-tailored' : '내 이력서 맞춤') + (dLab ? ' · ' + dLab : '') + ' · ' + band + (paper.target_role ? ' · ' + paper.target_role : '') + ' · ' + (en ? 'Draft practice' : '이력서 기반');
    $('#roomStep').textContent = '문항 ' + idx + ' / ' + n;
    const tailEl = $('#roomTail'); if (tailEl) tailEl.hidden = !ai.inTail;
    const bar = $('#roomBar');
    if (bar && bar.children.length !== n) bar.innerHTML = Array.from({ length: n }, () => '<span></span>').join('');
    $$('#roomBar span').forEach((s, i) => { s.className = i < ai.answers.length ? 'done' : (i === ai.stage && ai.phase === 'answering' ? 'now' : (i === ai.stage ? 'done' : '')); });
    return;
  }
  const exBar = $('#execRoomBar'); if (exBar) exBar.hidden = true;
  const p = PERSONAS[ai.persona];
  $('#roomPersona').textContent = 'AI 면접관 · ' + p.short + (ai.lang === 'en' ? ' · 🇺🇸 영어 면접' : '') + ' · ' + VOICE_LABEL[voiceGender] + ' 목소리';
  const maxQ = Math.max(1, Math.min(20, ai.maxQuestions || 6));
  $('#roomJob').textContent = (ai.lang === 'en' ? '🇺🇸 English Interview · ' : '') + (ai.company ? ai.company + ' · ' : '') + ai.job + (ai.bg ? ' · ' + ai.bg : '') + ' · ' + maxQ + '문항 집중';
  const answering = ai.phase === 'answering';
  const k = answering ? ai.answers.length + 1 : Math.max(1, ai.answers.length);
  $('#roomStep').textContent = '문항 ' + Math.min(maxQ, k) + ' / ' + maxQ;
  $('#roomTail').hidden = !ai.inTail;
  const bar = $('#roomBar');
  if (bar && bar.children.length !== maxQ){
    bar.innerHTML = Array.from({ length: maxQ }, () => '<span></span>').join('');
  }
  $$('#roomBar span').forEach((s, i) => {
    if (answering) s.className = i < ai.answers.length ? 'done' : (i === ai.answers.length ? 'now' : '');
    else s.className = i < ai.answers.length ? 'done' : '';
  });
  const cbBtn = $('#btnCompanyBrief'); if (cbBtn) cbBtn.textContent = '🏢 ' + (ai.company || '기업') + ' 브리핑';
}
function addMessage(who, text, isTail){
  const chat = $('#chatLog');
  const wrap = document.createElement('div');
  wrap.className = 'msg ' + (who === 'me' ? 'me' : 'ai');
  const whoLabel = (who === 'me' ? '나' : (ai.mode === 'exec' ? (ai.lang === 'en' ? 'AI interviewer · Peter Bang Executive Guide' : 'AI 임원 면접관 · Peter Bang Executive Guide') : (ai.mode === 'resume' ? (ai.lang === 'en' ? '📄 Resume-tailored interviewer' : '📄 내 이력서 맞춤 면접관') : ('AI 면접관 · ' + PERSONAS[ai.persona].short)))) + (isTail ? ' · 꼬리질문' : '');
  wrap.innerHTML = `<div class="msg-who">${esc(whoLabel)}</div><div class="bubble">${esc(text)}</div>`;
  if (who === 'ai' && !isTail && ai.mode === 'exec' && ai.execQueue && ai.execQueue[ai.stage]){
    wrap.insertAdjacentHTML('beforeend', execRubricHTML(ai.execQueue[ai.stage], ai.stage));
  }
  chat.appendChild(wrap);
  setTimeout(() => { wrap.scrollIntoView({ behavior:'smooth', block:'nearest' }); }, 30);
}
function countWords(s){ return (String(s || '').match(/[A-Za-z0-9’'\-]+/g) || []).length; }
function updateCount(){
  const v = $('#ansInput').value;
  const n = v.length;
  if (interviewLang === 'en'){
    const w = countWords(v);
    $('#ansCount').textContent = w + '단어' + (w >= 90 ? ' · 충분한 분량' : '');
  } else {
    $('#ansCount').textContent = n + '자' + (n >= 180 ? ' · 충분한 분량' : '');
  }
}

function startInterview(){
  let job = $('#aiJob').value.trim();
  /* v1.5.2 — 말로 한 경력 소개 문장이 그대로 들어오면 직무와 경력 한 줄을 나눈다 */
  if (job){
    const sp = splitCareerLine(job);
    if (sp.bg){
      job = cleanJobLabel(sp.job) || sp.job; $('#aiJob').value = job; /* v1.5.3 — 구어체 꼬리 정리 */
      const bgEl = $('#aiBg'); if (bgEl && !bgEl.value.trim()) bgEl.value = sp.bg;
    } else {
      /* v1.5.3 버그 3 — “싶어 HR·인사”·“인사 쪽으로 일하고 싶어” 같은 구어체 직무 입력을 표준 라벨로 */
      const cj = cleanJobLabel(job);
      if (cj && cj !== job){ job = cj; $('#aiJob').value = cj; }
    }
  }
  /* v1.6.2 — 음성 오인식 ‘요’·‘아’ 같은 1~2글자 가짜 직무명은 ‘핵심 직무’로 대체(깨진 모범답안·‘요’ 직무 문구 0건) */
  if (job && !isValidJobName(job)){
    job = interviewLang === 'en' ? 'Core Role' : '핵심 직무';
    if ($('#aiJob')) $('#aiJob').value = job;
  }
  if (!job){
    const err = $('#aiJobErr');
    err.textContent = interviewLang === 'en' ? 'Please enter a role first. e.g. Backend Engineer' : '지원 직무를 입력해 주세요. 예: 백엔드 개발';
    err.hidden = false;
    $('#aiJob').focus();
    return;
  }
  clearCoachTimer();
  stopModelAudio();
  ai.lang = interviewLang;
  ai.job = job;
  ai.mode = 'standard'; ai.execQueue = null; ai.execSet = '';
  try { stopDeepTimer(); } catch(e){}
  ai.resumeDifficulty = ''; ai.deepEndsAt = 0; ai.deepExpired = false;
  const _exBar = $('#execRoomBar'); if (_exBar) _exBar.hidden = true;
  ai.bg = $('#aiBg').value.trim();
  const _ps = ai._pendingSetup || null;
  ai.company = _ps ? (_ps.company || '') : (ai.nextCompany || '');
  /* v1.5.3 버그 3 — “싶어·보고 싶어·지원하고” 같은 구어체 잔여물이 회사명으로 들어오지 않게 한 번 더 거른다 */
  if (ai.company && /(싶어|싶어요|지원하고|지원해|보고\s*싶|일하고|다니고|볼래|볼게|할래|해줘|해주세요|부탁해|면접하고)/.test(ai.company)) ai.company = '';
  ai.maxQuestions = Math.max(1, Math.min(20, _ps ? (_ps.maxQuestions || 6) : (ai.nextMaxQuestions || 6)));
  ai._pendingSetup = null; ai.nextCompany = null; ai.nextMaxQuestions = null;
  ai.stage = 0; ai.inTail = false; ai.answers = []; ai.pendingTail = null; ai.pendingNext = null;
  ai.busy = false; ai.phase = 'answering';
  $('#chatLog').innerHTML = '';
  $('#ansInput').value = ''; $('#ansErr').hidden = true; updateCount();
  $('#composer').hidden = false;
  $('#voiceHow').hidden = true;
  const ms = $('#micStatus'); if (ms) ms.hidden = true;
  ai.currentMain = mainQ(ai.persona, 0, ai.job);
  showAIView('room');
  roomHeader();
  addMessage('ai', ai.currentMain, false);
  /* 질문 음성: 탭 직후(사용자 클릭 이벤트 안)에 바로 재생 */
  setQuestionAudio(questionAudioSrc('main'));
  /* AI 비서가 인사(TTS)하는 중이면 그 말이 끝난 뒤에 질문 음성을 재생한다 */
  const _playMainQ = () => { if (ai.phase === 'answering' && !$('#aiRoom').hidden){ if (TTS.speaking) TTS.cancel(); playQuestionAudio(); } };
  if (TTS.speaking && TTS._lastPromise) Promise.race([TTS._lastPromise, new Promise(r => setTimeout(r, FLOW_DELAYS.greetMaxMs))]).then(_playMainQ); else _playMainQ();
  recResetDraft();
  Flow.begin();
}

function makeTailEn(ans, persona){
  const body = ans.replace(/\s+/g, ' ').trim();
  const hasNum = /\d/.test(body);
  const hasDiff = /difficult|problem|challenge|conflict|fail|issue|obstacle|crisis|struggle|delay|shortage|bug|risk|disagree|mistake/i.test(body);
  const hasTeam = /\b(team|teammate|colleague|coworker|together|collaborat\w*|member)\b/i.test(body);
  const hasUser = /\b(customer|user|metric|result|satisf\w*|revenue|sales|cost|conversion|kpi|impact|performance|traffic|retention|participant)\b/i.test(body);
  const used = new Set(ai.answers.filter(a => a.kind === 'tail' && a.tailKey).map(a => a.tailKey));
  const cands = [];
  if (hasNum) cands.push('num');
  if (hasDiff) cands.push('diff');
  if (hasTeam) cands.push('team');
  if (hasUser) cands.push('user');
  const key = cands.find(k => !used.has(k)) || ['num','diff','team','user'].find(k => !used.has(k)) || 'diff';
  return { key, text: PERSONAS[persona].prefixEn + EN_TAIL_Q[key] };
}
function makeTail(stage, ans, job, persona){
  if (ai.lang === 'en') return makeTailEn(ans, persona);
  const body = ans.replace(/\s+/g, ' ').trim();
  const hasNum = /\d/.test(body);
  const hasDiff = /어려|문제|갈등|실패|장애|지연|부족|위기|충돌/.test(body);
  const hasTeam = /팀|협업|동료|함께|구성원/.test(body);
  const hasUser = /고객|사용자|지표|성과|만족|매출|비용/.test(body);
  const prefix = PERSONAS[persona].prefix;
  const used = new Set(ai.answers.filter(a => a.kind === 'tail' && a.tailKey).map(a => a.tailKey));
  const cands = [];
  if (hasNum) cands.push(['num', '방금 말씀하신 수치 중 본인이 직접 개선한 지표는 무엇이고, 개선 전후를 어떻게 측정하셨나요?']);
  if (hasDiff) cands.push(['diff', '그 상황에서 가장 어려웠던 의사결정은 무엇이었고, 다른 선택지는 왜 버리셨나요?']);
  if (hasTeam) cands.push(['team', '그 일에서 팀원의 기여와 본인이 직접 해낸 부분은 어떻게 구분되나요? 본인만의 기여를 한 문장으로 말씀해 주세요.']);
  if (hasUser) cands.push(['user', '그 성과가 실제 고객(사용자)이나 조직에 어떤 변화를 만들었는지, 확인한 근거가 있으신가요?']);
  let pick = cands.find(c => !used.has(c[0]));
  if (!pick){
    const snip = body.split(/[.!?。]/)[0].trim().slice(0, 18);
    pick = ['snip', '방금 “' + snip + (snip.length >= 18 ? '…' : '') + '” 부분이 인상적입니다. 그 선택을 하게 된 판단 기준을 좀 더 구체적으로 말씀해 주세요.'];
  }
  return { key: pick[0], text: prefix + pick[1] };
}

let coachTimer = null;
function clearCoachTimer(){ if (coachTimer){ clearTimeout(coachTimer); coachTimer = null; } }

/* v1.5.3 버그 2 — 답변 칸에 들어온 글이 '면접 답변'인지 '코치에게 묻는 질문'인지 제출 전에 분류한다.
   “이렇게 말하면 될까?”, “어디를 강조할까?”, “도와줄 수 있어?” 같은 코칭 요청은
   절대 점수로 채점하거나 다음 질문으로 넘기지 않고 1:1 옆자리 코치로 보낸다. */
const COACH_ASK_STRONG_RE = /(어떨까|어떻지(?:요)?(?:\s|$)|어때(?:요)?(?:\s|$)|될까(?:요)?|좋을까(?:요)?|맞을까(?:요)?|괜찮을까|괜찮아(?:요)?(?:\s|\?|$)|어디를?\s*(?:좀\s*)?강조|어디에\s*(?:좀\s*)?힘을|강조해서\s*말하는\s*게|도와\s*(?:줄|줘|주세요|주실)|조언\s*(?:좀|해|줘|주세요|부탁)|피드백\s*(?:좀|해|줘|주세요|부탁)|코칭\s*(?:좀|해|줘|주세요|부탁)|힌트\s*(?:좀|줘|주세요|부탁)|예시\s*(?:좀|보여|들려|알려)|추천\s*(?:좀|해|줘|주세요|부탁)|다시\s*말해\s*볼까|한\s*번\s*더\s*말해\s*볼까)/;
const COACH_ASK_SOFT_RE = /(어떻게\s*말하면|어떻게\s*말할까|어떻게\s*말하는\s*게|어떻게\s*말해(?:요|줄래|줘|줄래요)?|어떤\s*(?:점|부분|게|거)\s*(?:이\s*)?(?:좋|나아|말하면|강조)|뭐라고\s*(?:말|하면)|뭐가\s*(?:좋|나아)|어느\s*부분|어디서부터\s*말|이렇게\s*(?:하면|하는\s*게|하니까|말하고|답하고)\s*(?:될까|어때|어떨까|좋을까|맞을까|괜찮)|이런\s*(?:거|것|쪽|방향|식으로)\s*(?:어때|어떨까|될까|좋을까|괜찮|돼))/;
/* v1.6.1 — 짧은 “코칭·면접 코칭·코칭 부탁” · “팁·도와줘·어떻게 말해·어떨까” → 언제나 AI 1:1 옆자리 코치 (채점·03 예약 탭 이동 0건) */
const COACH_ASK_SHORT_RE = /^(?:(?:네|응|어|좋아|좀|지금|바로|그럼|잠깐|일단|그리고|또|자)\s+)*(?:(?:면접픽\s*)?면접\s*코칭|(?:(?:면접픽\s*)?(?:ai\s*)?)코칭)(?:\s*(?:좀|한\s*번|한번))?(?:\s*(?:부탁(?:해|해요|합니다|드려요|드립니다|좀)?|해\s*줘|해줘|해\s*주세요|해주세요|해\s*볼래|해볼래|해\s*볼까|해볼까|해|줘|주세요|받고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|받아\s*볼래|받아볼래|받을래|받을게|듣고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|하고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|시작|시작해줘|시작해\s*줘|시작해주세요|볼래|볼까))?(?:\s*(?:please|now|부탁해|부탁해요))?\s*\??$/i;
const COACH_ASK_TIP_RE = /^(?:(?:네|응|어|좋아|좀|지금|바로|그럼|잠깐|일단|그리고|또|자)\s+)*(?:팁(?:\s*(?:좀|한\s*번|한번|주세요|줘|알려줘|알려주세요|부탁해|부탁해요|줄래|주실래|하나))*|도와\s*(?:줘|주세요|줄래|줄래요|줘요|주실래|주실래요)|도와줘요?|어떻게\s*말해(?:요|줄래|줘|줄래요)?|어떻게\s*말하면\s*(?:돼|되|돼요|되나요|좋을까|좋아|좋아요|될까|할까|할까요|하나요)?|어떻게\s*말해야\s*(?:돼|되|돼요|하나요|할까|할까요)?|어떨까(?:요)?|어떨까\s*싶어(?:요)?|어떤\s*게\s*좋을까(?:요)?)(?:\s*(?:please|now|부탁해|부탁해요))?\s*\??$/i;
function isCoachingAsk(text){
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) return false;
  const compact = t.replace(/\s+/g, '');
  /* ① 물음표로 끝나는 발화(짧은 코칭 질문·긴 복붙 질문 포함) → 면접관이 아니라 코치에게 묻는 말 */
  if (/[?？]\s*$/.test(t) && compact.length <= 400) return true;
  /* ② 강한 코칭 요청 신호 — 길어도(음성 인식 반복 등) 코칭으로 본다 */
  if (COACH_ASK_STRONG_RE.test(t) && compact.length <= 600) return true;
  /* ③ 부드러운 코칭 신호 — 짧거나 묻는 표현이 함께 있을 때만 */
  if (COACH_ASK_SOFT_RE.test(t) && (compact.length <= 18 || /(좋을까|어때|될까|괜찮|알려|보여|도와|조언|힌트|추천|말해줘)/.test(t))) return true;
  /* ④ v1.6.1 — 짧은 “코칭·면접 코칭·코칭 부탁” / “팁·도와줘·어떻게 말해·어떨까” → AI 옆자리 코치 */
  if (compact.length <= 30 && (COACH_ASK_SHORT_RE.test(t) || COACH_ASK_TIP_RE.test(t))) return true;
  return false;
}
/* ═══════════════════════════════════════════════════════════════════════════
   v1.6 — 제출 전 4갈래 의도 라우터 (model_answer · ask · switch · answer)
   v1.6.1 — 음성 오타(모범다·모범다다·모범답·모험다·모험답) 모범답안 인식 +
            짧은 발화·명령어·잡담은 절대 채점하지 않는 “답변 길이·완결성 가드”(clarify) 추가
   · 점수 오판 0건: 모범답안·코칭·전환/중단·짧은 발화는 절대 채점하지 않는다.
   ═══════════════════════════════════════════════════════════════════════════ */
const ANSWER_INTENT_MODEL_RE = /(모범\s*답안|모범\s*답변|모법\s*답안|모법\s*답변|모험\s*답|모험답|모험\s*다음|모험\s*다안|모험\s*담|모범\s*담|모범\s*닫|모범\s*다[안음]|모든\s*답안|모음\s*답안|모델\s*답안|백점\s*답|100\s*점\s*(?:답|답안|답변)|정답\s*(?:알려|보여)|예시\s*답변|답변\s*예시|예시\s*답|샘플\s*답변|모범\s*앤서|모번다다?|모벋다다?|모범다다?|모번다다?|모범\s*답|모험\s*다|모법\s*답|모버\s*답|모벋\s*답|(?:sample|model|example)\s*answers?|mobeom)/i;
const ANSWER_INTENT_SWITCH_RE = /^(?:(?:다른|딴)\s*(?:거|것|질문|문제|난이도)(?:\s*(?:로|으로))?\s*(?:할래|할게|해|해줘|해주세요|보여줘|볼래|보여|주세요|주면\s*돼|하고\s*싶어|하고싶어)?|(?:난이도|레벨|단계)\s*(?:를|가)?\s*(?:바꿔|바꿔줘|바꿔주세요|변경|변경해줘|다시\s*(?:선택|고르|골라)|전환|바꿀래|바꿀게|바꿔\s*줘)(?:\s*(?:줘|주세요|할래|볼래))?|(?:그만|종료|중단|멈춰|스톱|stop|quit)(?:\s*(?:할래|할게|해|해줘|해주세요|할까|둘래|하고\s*싶어|하고\s*싶어요))?|(?:다음|다음\s*질문|넘어가|건너뛰|건너뛰기|스킵|skip|next|pass)(?:\s*(?:질문|으로|로|해줘|해주세요|할래|할게|해|가|가자))?|(?:질문|문제)\s*(?:그만|바꿔|건너뛰)|다른\s*(?:질문|거)\s*(?:로)?\s*(?:해|줘|할래|볼래|보여줘|주세요)?|change|switch)(?:[\s.!?~…]*)$/i;
const ANSWER_INTENT_COACH_RE = /(코칭\s*(?:해\s*줘|해줘|해\s*주세요|해주세요|좀|받고|해\s*볼래|해봐)|coach\s*me|도와\s*(?:줘|주세요|줄래)|조언\s*(?:해|줘|주세요)|피드백\s*(?:해|줘|주세요)|힌트\s*(?:줘|주세요|좀)|어떻게\s*말(?:하면|할까|해야|하는)|어디를?\s*(?:좀\s*)?강조|강조해서\s*말|이렇게\s*말하면\s*(?:될까|어때)|어떨까|될까|괜찮을까)/i;
/* v1.6.1 — 짧은 발화·명령어·잡담은 절대 채점 금지: 공백 제외 15자 미만 또는 명령 키워드가 섞인 짧은 발화는 clarify(친절한 확인)로 보낸다 */
const ANSWER_MIN_ANSWER_CHARS = 15;
const ANSWER_CMD_WORD_RE = /(다음|코칭|모범|모험|모법|모버|모벋|그만|멈춰|스톱|잠깐|쉬자|등록|질문|부탁|패스|스킵|넘어가|건너\s*뛰|도와줘|팁|어떨까)/;
const ANSWER_SENTENCE_SIGNAL_RE = /(했습니다|했어요|되었습니다|이었습니다|였습니다|입니다|이에요|예요|습니다|합니다|했고|했던|하는|해서|하여|경험|프로젝트|성과|담당|개선|달성|매출|팀원|고객|데이터|분석|결과|경력|근무|증가|감소|절감|성장|이끌|줄였|늘렸)/;
const ANSWER_NEXT_WORD_RE = /(다음|넘어가|건너\s*뛰|스킵|패스|next|skip|pass)/i;
const ANSWER_STOP_WORD_RE = /(그만|멈춰|스톱|스탑|잠깐|잠시|쉬자|쉬어|중단|종료|끝내|stop|quit)/i;
const ANSWER_CMD_FILLER_RE = /(부탁합니다|부탁해요|부탁해|부탁|해주세요|해줘요|해줘|해줄래요|해줄래|해요|질문|문제|문항|좀|지금|바로|그냥|제발|한\s*번|한번|다시|네|응|어|please|now)/gi;
const ANSWER_CLARIFY_MSG = '방금 말씀하신 게 다음 질문/코칭/모범답안 요청이신가요? 아니면 실제 답변으로 계속 말씀해 주세요!';
/* v1.6.1 — 조용히 멈춘 뒤 “계속/이어서/재개” */
const ANSWER_RESUME_RE = /^(?:(?:네|응|어|좋아|자|그럼)\s+)*(?:계속|계속\s*해|계속\s*해줘|계속\s*해주세요|이어서|이어서\s*해|이어서\s*해줘|재개|continue|resume|go\s*on)(?:\s*(?:please|now|부탁해|부탁해요))?$/i;
function isResumeCommand(text){ const t = String(text || '').replace(/\s+/g, ' ').trim(); return !!t && ANSWER_RESUME_RE.test(t); }
function answerClarifyMsg(){ return (typeof ai !== 'undefined' && ai && ai.lang === 'en') ? 'Was that a request for the next question, coaching, or a model answer? Or please continue with your actual answer.' : ANSWER_CLARIFY_MSG; }
function isLooseNextCommand(text){
  const s = String(text || '').trim();
  if (!s || !ANSWER_NEXT_WORD_RE.test(s)) return false;
  const compact = s.replace(/\s+/g, '');
  if (compact.length > 30) return false;
  const rest = s.replace(new RegExp(ANSWER_NEXT_WORD_RE.source, 'gi'), ' ').replace(ANSWER_CMD_FILLER_RE, ' ').replace(/[\s.?!~…,()\[\]{}]/g, '');
  return rest.length <= 1;
}
function isLooseStopCommand(text){
  const s = String(text || '').trim();
  if (!s || !ANSWER_STOP_WORD_RE.test(s)) return false;
  const compact = s.replace(/\s+/g, '');
  if (compact.length > 20) return false;
  const rest = s.replace(new RegExp(ANSWER_STOP_WORD_RE.source, 'gi'), ' ').replace(ANSWER_CMD_FILLER_RE, ' ')
    .replace(/(하고\s*싶어|하고\s*싶어요|할래|할래요|할게|할게요|둘래|둘래요|둘게|하자|해|해요|해줘|해주세요|줘|주세요)/gi, ' ')
    .replace(/[\s.?!~…,()\[\]{}]/g, '');
  return rest.length <= 1;
}
function isShortNonAnswer(text){
  const t = String(text || '').trim();
  if (!t) return true;
  const compact = t.replace(/\s+/g, '');
  if (compact.length < ANSWER_MIN_ANSWER_CHARS) return true;
  if (compact.length <= 30 && ANSWER_CMD_WORD_RE.test(t) && !ANSWER_SENTENCE_SIGNAL_RE.test(t)) return true;
  return false;
}
function classifyAnswerIntent(text){
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) return 'answer';
  const compact = t.replace(/\s+/g, '');
  /* ① 모범답안 요청 — 절대 채점 금지 */
  if (ANSWER_INTENT_MODEL_RE.test(t) && compact.length <= 80) return 'model_answer';
  /* ② 전환·중단 — 절대 채점 금지 */
  if (compact.length <= 40 && ANSWER_INTENT_SWITCH_RE.test(t)) return 'switch';
  if (isLooseNextCommand(t)) return 'switch';
  if (isLooseStopCommand(t)) return 'switch';
  if (isResumeCommand(t)) return 'switch';
  /* ③ 코칭·도움 요청 — 절대 채점 금지 */
  if (compact.length <= 160 && ANSWER_INTENT_COACH_RE.test(t)) return 'ask';
  if (isCoachingAsk(t)) return 'ask';
  /* ④ v1.6.1 — 짧은 발화·명령어·잡담 — 절대 채점 금지 (친절히 확인하거나 명령을 즉시 실행) */
  if (isShortNonAnswer(t)) return 'clarify';
  /* ⑤ 실제 면접 답변만 채점 */
  return 'answer';
}
function toastSafe(msg){ try { toast(msg); } catch(e){} }
function handleAnswerAskIntent(val){
  $('#ansErr').hidden = true;
  Flow._clear();
  Flow.paused = false;
  Flow.state = 'idle';
  setFlowStrip('idle', '🎧 코치에게 물어보는 중 — 지금 질문과 점수는 그대로 유지돼요');
  setRobotMood('idle');
  toastSafe('🎧 점수 대신 코치가 먼저 답해드려요 — 질문은 그대로 유지돼요.');
  try {
    if (window.PICK_LIVE && typeof PICK_LIVE.askCoachQuestion === 'function') PICK_LIVE.askCoachQuestion(val);
    else if (window.PICK_LIVE && typeof PICK_LIVE.askLiveCoach === 'function') PICK_LIVE.askLiveCoach('ask', val);
  } catch(e){}
  /* v1.5.3 동작 유지 — 코칭 질문 텍스트는 입력칸에 그대로 둔다(테스트·재질문 편의) */
}
function handleAnswerSwitchIntent(val){
  const t = String(val || '').replace(/\s+/g, ' ').trim();
  const compact = t.replace(/\s+/g, '');
  const en = ai.lang === 'en';
  $('#ansErr').hidden = true;
  const ta = $('#ansInput'); if (ta) ta.value = ''; try { updateCount(); } catch(e){}
  /* v1.6.1 — “계속/이어서/재개” → 조용히 멈춘 흐름을 이어서 다시 듣기 */
  if (isResumeCommand(t)) { Flow.resume(); return; }
  /* 난이도 변경 → 진행 중 면접 정리 후 홈의 난이도 선택 카드로 */
  if (/(난이도|레벨|단계|difficulty|level)/i.test(t)) {
    toastSafe(en ? 'Changing difficulty — pick a new level.' : '🔁 난이도를 바꿀게요 — 원하는 단계를 골라 주세요.');
    reopenDifficultyPickerFromRoom();
    return;
  }
  /* 다음 질문 / 건너뛰기 → 코칭 카드가 있으면 다음으로, 아니면 현재 질문 건너뛰기 */
  if (/^(?:(?:다음|다음\s*질문|넘어가|건너뛰|스킵|skip|next|pass|다른\s*질문))/i.test(compact) || isLooseNextCommand(t)) {
    if (ai.phase === 'coaching' && ai.pendingNext) { goNext(); return; }
    if (typeof skipRoomQuestion === 'function') { skipRoomQuestion(); return; }
  }
  /* 다른 거 할래 → 심화 꼬리 질문이면 다음 기본 질문으로, 아니면 즉시 종료·전환 안내 */
  if (/다른|딴|change|switch/i.test(compact)) {
    if (ai.mode === 'resume' && ai.inTail) {
      /* 꼬리 질문 → 다음 기본 질문으로 전환 */
      const rq = ai.resumeQueue || [];
      if (ai.stage + 1 < rq.length) { ai.inTail = false; ai.stage += 1; ai.currentMain = rq[ai.stage].question; ai.phase = 'answering'; ai.busy = false; ai.pendingTail = null; ai.pendingNext = null; roomHeader(); const chat = $('#chatLog'); addMessage('ai', ai.currentMain, false); backToAnswering(); Flow.onQuestionShown && Flow.onQuestionShown(); toastSafe('🔁 다른 질문으로 넘어갈게요.'); return; }
    }
    toastSafe(en ? 'Okay — stopping this question. Say “change difficulty” or “stop”.' : '🔁 알겠어요 — 다른 질문으로 갈까요? “난이도 바꿔” 또는 “그만”이라고 말해도 돼요.');
    reopenDifficultyPickerFromRoom();
    return;
  }
  /* v1.6.1 — “멈춰·스톱·잠깐·쉬자”는 면접을 끝내지 않고 마이크만 즉시 멈춰 조용히 대기 (채점·다음 질문 0건) */
  if (isTypedQuietPause(t)) { Flow.quietPause(); return; }
  /* 그만 / 종료 / 중단 / 멈춰 */
  if (/(그만|종료|중단|멈춰|스톱|stop|quit)/i.test(t)) { Flow.stopInterview(); return; }
}
function submitAnswer(){
  if (ai.busy || ai.phase !== 'answering') return;
  TTS.cancel(); Flow._clear();
  Flow.paused = false; /* v1.6.1 — 조용히 멈춘 뒤 직접 제출하면 흐름 재개 */
  if (Rec.active) Rec.cancel();
  const ta = $('#ansInput');
  const val = ta.value.trim();
  if (!val){
    /* v1.6.1 — 빈 입력: 마이크는 즉시 종료, 조용히 대기 (억지 채점·다음 질문 이동 0건) */
    Flow.state = 'idle';
    setFlowStrip('idle', '🔇 조용히 기다릴게요 — 답변을 말씀하시거나 직접 적어 주세요. (채점·다음 질문 이동 없음)');
    const err = $('#ansErr');
    err.textContent = '아직 답변이 비어 있어요. 답변을 말씀하시거나(🎤) 적어 주세요 — “다음 질문”·“코칭”·“모범답안”도 말로 할 수 있어요.';
    err.hidden = false;
    ta.focus();
    return;
  }
  /* v1.6 — 4갈래 의도 라우터: 실제 답변(answer)일 때만 채점한다.
     “그만”·“코칭해 줘” 같은 5자 미만 명령도 먼저 의도로 잡는다. */
  let answerIntent = classifyAnswerIntent(val);
  if (isCoachingAsk(val)) { /* v1.5.3 — 코칭 질문은 절대 채점하지 않는다 */ if (answerIntent === 'answer') answerIntent = 'ask'; }
  if (answerIntent === 'model_answer') {
    $('#ansErr').hidden = true;
    const taM = $('#ansInput'); if (taM) taM.value = ''; try { updateCount(); } catch(e){}
    toastSafe(ai.lang === 'en' ? '📖 No scoring — showing the resume-tailored model answer.' : '📖 점수 없이 이력서 밀착 모범답안을 보여드릴게요.');
    showModelAnswerNow();
    return;
  }
  if (answerIntent === 'switch') { handleAnswerSwitchIntent(val); return; }
  if (answerIntent === 'ask') { handleAnswerAskIntent(val); return; }
  /* v1.6.1 — 짧은 발화·명령어·잡담은 절대 채점하지 않는다 (36점 오판 0건). 친절히 확인한다. */
  if (answerIntent === 'clarify') {
    $('#ansErr').hidden = true;
    Flow._clear(); Flow.state = 'idle';
    setFlowStrip('idle', '🤔 ' + answerClarifyMsg());
    setRobotMood('idle');
    toastSafe('🤔 ' + answerClarifyMsg());
    try { Robot.say(answerClarifyMsg(), { speak: false, ms: 7000 }); } catch(e){}
    return;
  }
  if (val.length < 5){
    const err = $('#ansErr');
    err.textContent = '답변을 조금 더 적어 주세요. (5자 이상)';
    err.hidden = false;
    ta.focus();
    return;
  }
  $('#ansErr').hidden = true;
  stopModelAudio();
  const qa = $('#qAudio'); if (qa){ try { qa.pause(); } catch(e){} }
  ai.busy = true;
  ai.phase = 'coaching';
  const isTail = ai.inTail;
  const qText = isTail ? ai.pendingTail.text : ai.currentMain;
  const rec = { stage: ai.stage, kind: isTail ? 'tail' : 'main', q: qText, a: val, audioUrl: takeAnswerAudioUrl(), audioSec: takeAnswerAudioSec() };
  if (isTail) rec.tailKey = ai.pendingTail.key;
  if (ai.mode === 'exec' && ai.execQueue) rec.execItem = ai.execQueue[ai.stage] || null;
  if (ai.mode === 'resume') rec.resumeItem = (ai.resumeQueue || [])[ai.stage] || null;
  ai.answers.push(rec);
  addMessage('me', val, false);
  ta.value = ''; updateCount();

  /* 다음에 이어질 질문 예약: 꼬리질문 → 다음 기본질문 → 리포트 (설정된 문항 수 반영) */
  const maxQ = Math.max(1, ai.maxQuestions || 6);
  let next;
  if (ai.mode === 'resume'){
    /* v1.5 — 사전 생성 꼬리질문(런타임 LLM 0) · 문항당 최대 2회 꼬리질문 */
    const rq = ai.resumeQueue || [];
    ai.resumeFU = ai.resumeFU || {};
    const fuN = ai.resumeFU[ai.stage] || 0;
    const item = rq[ai.stage] || null;
    let pick = null;
    try { pick = (typeof window !== 'undefined' && window.V15 && V15.pickFollowUp) ? V15.pickFollowUp(item, val, fuN) : null; } catch(e){ pick = null; }
    const isDeepResume = ai.resumeDifficulty === 'deep';
    if (isDeepResume && isDeepSessionActive()){
      /* v1.6 심화(deep) — 직전 답변+이력서를 파고드는 꼬리 질문을 /api/resume-questions(follow_up)로 계속 생성 */
      const fbText = (pick && pick.probe) || (ai.lang === 'en' ? 'Can you add the numbers and what you personally did?' : '그 경험에서 본인이 직접 한 부분과 수치를 한 가지만 더 구체적으로 말씀해 주세요.');
      const pendingTailObj = { key: 'deep_follow', text: fbText, guideRef: 'DEEP-FU', pending: true, aiFollow: true };
      ai.pendingTail = pendingTailObj;
      ai.resumeFU[ai.stage] = fuN + 1;
      next = { kind:'tail' };
      try {
        if (window.PICK_LIVE && typeof PICK_LIVE.requestDeepFollowUp === 'function') {
          const exQ = (ai.answers || []).map(a => a.q).filter(Boolean);
          PICK_LIVE.requestDeepFollowUp({ question: qText, answer: val, exclude: exQ }).then(fq => {
            if (fq && fq.question && ai.pendingTail === pendingTailObj) {
              ai.pendingTail.text = fq.question;
              ai.pendingTail.pending = false;
              ai.pendingTail.intent = fq.intent || '';
              ai.pendingTail.focus = fq.focus || '';
              ai.pendingTail.type = fq.type || 'follow_up';
            }
          }).catch(() => {});
        }
      } catch(e){}
    } else if (pick && fuN < 2){
      ai.pendingTail = { key: pick.trigger || 'always', text: pick.probe, guideRef: pick.guide_ref || (item && item.guide_ref) || '' };
      ai.resumeFU[ai.stage] = fuN + 1;
      next = { kind:'tail' };
    } else if (ai.stage + 1 < rq.length){
      next = { kind:'main' };
    } else if (isDeepResume && isDeepSessionActive()){
      /* 심화 — 마지막 기본 문항 뒤에도 꼬리 질문 계속 */
      const fbText = (pick && pick.probe) || (ai.lang === 'en' ? 'What would you do in your first 90 days (0-30/31-60/61-90)?' : '합류 후 90일(0–30일 진단·경청 → 31–60일 우선순위 합의 → 61–90일 실행·검증)을 어떻게 채우겠어요?');
      const pendingTailObj = { key: 'deep_follow', text: fbText, guideRef: 'DEEP-90', pending: true, aiFollow: true };
      ai.pendingTail = pendingTailObj;
      next = { kind:'tail' };
      try {
        if (window.PICK_LIVE && typeof PICK_LIVE.requestDeepFollowUp === 'function') {
          const exQ = (ai.answers || []).map(a => a.q).filter(Boolean);
          PICK_LIVE.requestDeepFollowUp({ question: qText, answer: val, exclude: exQ }).then(fq => {
            if (fq && fq.question && ai.pendingTail === pendingTailObj) { ai.pendingTail.text = fq.question; ai.pendingTail.pending = false; }
          }).catch(() => {});
        }
      } catch(e){}
    } else {
      next = { kind:'report' };
    }
  } else if (ai.mode === 'exec'){
    const ex = ai.execQueue || [];
    next = (ai.stage + 1 < ex.length) ? { kind:'main' } : { kind:'report' };
  } else if (!isTail){
    if (ai.answers.length >= maxQ){
      next = { kind:'report' };
    } else {
      ai.pendingTail = makeTail(ai.stage, val, ai.job, ai.persona);
      next = { kind:'tail' };
    }
  } else if (ai.answers.length < maxQ){
    next = { kind:'main' };
  } else {
    next = { kind:'report' };
  }
  ai.pendingNext = next;
  roomHeader();

  /* 실시간 코칭 — 제출하자마자 그 자리에서 점수·잘한점·보완점·100점 모범답변 */
  rec.coach = buildCoach(rec);

  const wait = document.createElement('div');
  wait.className = 'coach-wait';
  wait.id = 'coachWait';
  wait.innerHTML = '<span class="cw-dot" aria-hidden="true"></span> 실시간 코칭 작성 중…';
  $('#chatLog').appendChild(wait);
  setTimeout(() => { wait.scrollIntoView({ behavior:'smooth', block:'nearest' }); }, 30);

  clearCoachTimer();
  coachTimer = setTimeout(() => {
    coachTimer = null;
    wait.remove();
    const card = renderCoach(rec, next);
    $('#chatLog').appendChild(card);
    $('#composer').hidden = true;
    roomHeader();
    setTimeout(() => { card.scrollIntoView({ behavior:'smooth', block:'start' }); }, 30);
    onCoachShown(rec, next);
    try { if (typeof window !== 'undefined' && window.V15 && V15.onCoachRendered) V15.onCoachRendered(rec, card, next); } catch(e){}
  }, FLOW_DELAYS.coachMs);
}

function goNext(){
  TTS.cancel(); Flow._clear();
  stopModelAudio();
  try { if (typeof window !== 'undefined' && window.V15 && V15.onAdvance) V15.onAdvance(); } catch(e){}
  ai.preview = false;
  const cards = $$('#chatLog .coach');
  const cur = cards[cards.length - 1];
  if (cur){
    cur.dataset.open = 'false';
    const tg = cur.querySelector('[data-coach-toggle]');
    if (tg) tg.setAttribute('aria-expanded', 'false');
    const acts = cur.querySelector('.coach-actions');
    if (acts) acts.hidden = true;
  }
  const next = ai.pendingNext;
  ai.pendingNext = null;
  if (!next) return;
  ai.busy = false;
  if (next.kind === 'tail'){
    ai.inTail = true;
    if (ai.mode === 'resume') setQuestionAudio(''); else setQuestionAudio(questionAudioSrc('tail', ai.pendingTail.key));
    roomHeader();
    addMessage('ai', ai.pendingTail.text, true);
    if (ai.mode !== 'resume') playQuestionAudio();
    backToAnswering();
    Flow.onQuestionShown();
  } else if (next.kind === 'main'){
    ai.stage += 1;
    ai.inTail = false;
    ai.currentMain = mainQ(ai.persona, ai.stage, ai.job);
    if (ai.mode === 'exec' || ai.mode === 'resume') setQuestionAudio(''); else setQuestionAudio(questionAudioSrc('main'));
    roomHeader();
    addMessage('ai', ai.currentMain, false);
    if (ai.mode !== 'exec' && ai.mode !== 'resume') playQuestionAudio();
    backToAnswering();
    Flow.onQuestionShown();
  } else {
    finishInterview();
  }
}

function backToAnswering(){
  ai.phase = 'answering';
  $('#composer').hidden = false;
  roomHeader();
}

function renderCoach(rec, next){
  const c = rec.coach;
  const label = next.kind === 'tail' ? '꼬리질문으로'
    : next.kind === 'main' ? '다음 질문으로'
    : (ai.mode === 'exec' ? '임원 면접 리포트 보기' : '면접 결과 리포트 보기');
  const noteTxt = (ai.lang === 'en' ? '남성 임원 목소리 · 직무명은 ‘this role’로 읽어요' : '남성 임원 목소리 · 직무명은 ‘지원하신 직무’로 읽어요');
  const modelHasAudio = ai.mode !== 'exec' && ai.mode !== 'resume' && !(rec.kind === 'tail' && rec.tailKey === 'snip');
  const modelAudioBlock = modelHasAudio
    ? `<button type="button" class="btn btn-ghost btn-block btn-sm model-audio-btn" data-model-audio aria-pressed="false">
          <span class="ma-ico" aria-hidden="true">🔊</span><span class="ma-label">모범답안 음성 듣기</span>
        </button>
        <p class="model-audio-note">${noteTxt}</p>`
    : (ai.mode === 'exec'
        ? `<p class="model-audio-note">${ai.lang === 'en' ? 'Peter Bang guide examples are shown as text.' : 'Peter Bang 가이드 예시는 글로 확인해요.'}</p>`
        : (ai.mode === 'resume'
          ? `<p class="model-audio-note">이력서 맞춤 문항은 모범답안 대신 맞춤 코칭으로 확인해요.</p>`
          : `<p class="model-audio-note">이 꼬리질문은 앞선 문장을 인용해 만든 모범답안이라 음성 대신 글로 확인해요.</p>`));
  const sec = document.createElement('section');
  sec.className = 'coach';
  sec.dataset.open = 'true';
  sec.dataset.coach = String(ai.answers.length - 1);
  sec.innerHTML = `
    <button type="button" class="coach-head" data-coach-toggle aria-expanded="true">
      <span class="c-title">실시간 코칭 · 방금 내 답변</span>
      <span class="c-score"><b>${c.score}</b><em>점</em></span>
      <svg class="coach-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
    <div class="coach-body">
      <p class="coach-grade">${esc(c.grade)}</p>
      ${rec.audioUrl ? `<button type="button" class="btn btn-ghost btn-block btn-sm answer-audio-btn" data-answer-audio="${ai.answers.length - 1}" aria-pressed="false"><span class="aa-ico" aria-hidden="true">🔊</span><span class="aa-label">내 답변 다시 듣기${rec.audioSec ? ' · ' + rec.audioSec + '초' : ''}</span></button>` : ''}
      ${!rec.audioUrl && typeof SR_ONLY_ANDROID !== 'undefined' && SR_ONLY_ANDROID ? '<p class="fine coach-replay-note" style="margin:2px 0 8px">📝 안드로이드 폰은 실시간 글 변환 우선 모드로 동작해 이 답변은 글로만 저장됐어요 — 내 목소리 녹음·다시 듣기는 PC·iPhone(Safari)에서 지원돼요.</p>' : ''}
      <div class="coach-block good">
        <h4>잘한 점</h4>
        <ul>${c.good.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
      </div>
      <div class="coach-block fix">
        <h4>이렇게 바꿔보세요</h4>
        <ul>${c.fix.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
      </div>
      ${rec.execItem && rec.execItem.pitfalls ? `<p class="coach-guide-pitfall"><b>⚠️ ${ai.lang === 'en' ? 'Guide pitfall' : '가이드 주의할 점'}</b> ${esc(rec.execItem.pitfalls)}</p>` : ''}
      <div class="coach-model">
        <div class="coach-model-head"><b>${c.modelIsGuide ? (ai.lang === 'en' ? 'Peter Bang guide point' : '대표님 가이드 코칭 포인트') : (ai.lang === 'en' ? '100-point model answer' : '100점 모범답변 예시')}</b><span class="cm-hint">길게 눌러 복사</span></div>
        <p>${esc(c.model)}</p>
        ${ai.mode === 'resume' ? `<button type="button" class="btn btn-ghost btn-block btn-sm" data-resume-model-answer aria-pressed="false"><span aria-hidden="true">📖</span> 이력서 맞춤 모범답안 보기</button>` : ''}
        ${modelAudioBlock}
      </div>
      <div class="coach-actions">
        <button type="button" class="btn btn-primary btn-block btn-lg coach-next" data-next="${next.kind}">${label}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <button type="button" class="btn btn-ghost btn-block coach-edit" data-edit-answer>✏️ 답변 수정해서 다시 코칭받기</button>
      </div>
    </div>`;
  return sec;
}

function editLastAnswer(card){
  if (!card) return;
  const idx = Number(card.dataset.coach);
  if (idx !== ai.answers.length - 1) return;
  if (ai.phase !== 'coaching') return;
  const rec = ai.answers.pop();
  if (!rec) return;
  stopModelAudio();
  const qa = $('#qAudio'); if (qa){ try { qa.pause(); } catch(e){} }
  const meMsgs = $$('#chatLog .msg.me');
  if (meMsgs.length) meMsgs[meMsgs.length - 1].remove();
  card.remove();
  ai.phase = 'answering';
  ai.busy = false;
  ai.pendingNext = null;
  $('#composer').hidden = false;
  $('#ansInput').value = rec.a;
  $('#ansErr').hidden = true;
  updateCount();
  roomHeader();
  try { $('#ansInput').focus({ preventScroll:true }); } catch(e){}
  toast('답변을 고쳐서 다시 제출해 보세요. 다시 코칭해 드릴게요.');
  setTimeout(() => {
    const comp = $('#composer'); if (comp) comp.scrollIntoView({ behavior:'smooth', block:'center' });
  }, 60);
}

$('#chatLog').addEventListener('click', e => {
  const tg = e.target.closest('[data-coach-toggle]');
  if (tg){
    const card = tg.closest('.coach');
    const open = card.dataset.open === 'true';
    card.dataset.open = String(!open);
    tg.setAttribute('aria-expanded', String(!open));
    return;
  }
  const nx = e.target.closest('[data-next]');
  if (nx) { goNext(); return; }
  const pnx = e.target.closest('[data-preview-next]');
  if (pnx) { goNext(); return; }
  const pna = e.target.closest('[data-preview-answer]');
  if (pna) { resumeAnsweringFromPreview(); return; }
  const ed = e.target.closest('[data-edit-answer]');
  if (ed) { editLastAnswer(ed.closest('.coach')); return; }
  const ma = e.target.closest('[data-model-audio]');
  if (ma) { toggleModelAudio(ma); return; }
  const rma = e.target.closest('[data-resume-model-answer]');
  if (rma) { showModelAnswerNow(); return; }
  const aa = e.target.closest('[data-answer-audio]');
  if (aa) { toggleAnswerAudio(aa); return; }
});

/* ── 큰 마이크 버튼: 웹앱 전용 원탭 녹음으로 연결 (아래 WEB APP 섹션) ── */
let micArmed = false;

/* ── 면접관 목소리 (남성 / 여성 임원) + 질문 음성 재생 ── */
const VOICE_LABEL = { male:'남성 임원', female:'여성 임원' };
let voiceGender = 'male';
let audioMuted = false;
let curAudioSrc = null;

function questionAudioSrc(kind, key){
  if (kind === 'main' && ai.stage >= 3) return ''; /* 4번째 질문 이후(확장 질문 풀)는 Web Speech TTS로 읽어요 */
  if (ai.lang === 'en'){
    if (kind === 'main') return 'audio/en_' + voiceGender + '_' + ai.persona + '_q' + (ai.stage + 1) + '.mp3';
    return 'audio/en_' + voiceGender + '_tail_' + key + '.mp3';
  }
  if (kind === 'main') return 'audio/' + voiceGender + '_' + ai.persona + '_q' + (ai.stage + 1) + '.mp3';
  return 'audio/' + voiceGender + '_tail_' + key + '.mp3';
}
/* 모범답안 음성: 대표(남성 임원) 목소리 mp3 — 질문별 모범답안 파일 */
function modelAudioSrc(rec){
  if (ai.lang === 'en'){
    if (rec.kind === 'main') return 'audio/en_model_male_' + ai.persona + '_q' + (rec.stage + 1) + '.mp3';
    return 'audio/en_model_male_tail_' + (rec.tailKey || 'diff') + '.mp3';
  }
  if (rec.kind === 'main') return 'audio/model_male_' + ai.persona + '_q' + (rec.stage + 1) + '.mp3';
  return 'audio/model_male_tail_' + (rec.tailKey || 'diff') + '.mp3';
}
function setModelBtn(btn, playing){
  if (!btn) return;
  btn.setAttribute('aria-pressed', String(playing));
  const lab = btn.querySelector('.ma-label'); if (lab) lab.textContent = playing ? '모범답안 음성 정지' : '모범답안 음성 듣기';
  const ico = btn.querySelector('.ma-ico'); if (ico) ico.textContent = playing ? '⏸' : '🔊';
}
let modelBtnEl = null;
function stopModelAudio(){
  const a = $('#modelAudio');
  if (a){ try { a.pause(); } catch(e){} }
  if (modelBtnEl) setModelBtn(modelBtnEl, false);
  modelBtnEl = null;
  $$('#chatLog [data-model-audio][aria-pressed="true"]').forEach(b => setModelBtn(b, false));
}
function toggleModelAudio(btn){
  const a = $('#modelAudio');
  if (!a || !btn) return;
  const card = btn.closest('.coach');
  const rec = card ? ai.answers[Number(card.dataset.coach)] : null;
  if (!rec) return;
  if (modelBtnEl === btn && !a.paused){ stopModelAudio(); return; }
  if (audioMuted){ toast('음소거 상태예요. 위의 🔇 음소거를 해제한 뒤 들려주세요.'); return; }
  stopModelAudio();
  const qa = $('#qAudio'); if (qa){ try { qa.pause(); } catch(e){} }
  const src = modelAudioSrc(rec);
  try {
    if (a.getAttribute('src') !== src) a.setAttribute('src', src);
    try { a.currentTime = 0; } catch(e){}
    modelBtnEl = btn;
    setModelBtn(btn, true);
    a.onended = () => { if (modelBtnEl === btn){ setModelBtn(btn, false); modelBtnEl = null; } };
    a.onerror = () => { if (modelBtnEl === btn){ setModelBtn(btn, false); modelBtnEl = null; } toast('모범답안 음성을 불러오지 못했어요.'); };
    const pr = a.play();
    if (pr && pr.catch) pr.catch(() => { if (modelBtnEl === btn){ setModelBtn(btn, false); modelBtnEl = null; } });
  } catch(e){ setModelBtn(btn, false); }
}
function setQuestionAudio(src){
  curAudioSrc = src;
  const btn = $('#btnReplay');
  if (btn) btn.disabled = !src;
  const note = $('#raNote');
  if (note) note.textContent = VOICE_LABEL[voiceGender] + (ai.lang === 'en' ? ' · English voice' : ' 목소리');
  if (!src){ const a = $('#qAudio'); if (a){ try { a.pause(); } catch(e){} } }
}
function playQuestionAudio(){
  if (!curAudioSrc || audioMuted) return;
  const a = $('#qAudio');
  if (!a) return;
  try {
    if (a.getAttribute('src') !== curAudioSrc) a.setAttribute('src', curAudioSrc);
    try { a.currentTime = 0; } catch(e){}
    const pr = a.play();
    if (pr && pr.catch) pr.catch(() => { try { Flow.onQuestionAudioBlocked(); } catch(e){} });
  } catch(e){}
}
function renderVoicePick(){
  $$('#voiceChips [data-voice]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.voice === voiceGender));
  });
}
$('#voiceChips').addEventListener('click', e => {
  const b = e.target.closest('[data-voice]');
  if (!b) return;
  voiceGender = b.dataset.voice;
  LS.set('myeonjeopon.voice', voiceGender);
  renderVoicePick();
});
$('#btnReplay').addEventListener('click', playQuestionAudio);
$('#btnMute').addEventListener('click', () => {
  audioMuted = !audioMuted;
  const b = $('#btnMute');
  b.setAttribute('aria-pressed', String(audioMuted));
  b.textContent = audioMuted ? '🔊 소리 켜기' : '🔇 음소거';
  const a = $('#qAudio');
  const m = $('#modelAudio');
  if (audioMuted){
    if (a){ try { a.pause(); } catch(e){} }
    stopModelAudio();
  }
});

function fillSample(){
  const ta = $('#ansInput');
  const en = ai.lang === 'en';
  const arr = en ? (ai.inTail ? TAIL_SAMPLES_EN : MAIN_SAMPLES_EN) : (ai.inTail ? TAIL_SAMPLES : MAIN_SAMPLES);
  const t = arr[ai.stage](ai.job || '지원 직무');
  ta.value = t;
  $('#ansErr').hidden = true;
  updateCount();
  try { ta.focus({ preventScroll:true }); } catch(e){}
  toast(en ? 'Sample answer filled in. Edit it freely.' : '예시 답변을 넣었습니다. 자유롭게 고쳐 보세요.');
}

$('#btnStart').addEventListener('click', startInterview);
$('#btnSend').addEventListener('click', submitAnswer);
$('#btnSample').addEventListener('click', fillSample);
$('#ansInput').addEventListener('input', () => {
  $('#ansErr').hidden = true;
  updateCount();
  if (micArmed){
    const st = $('#micStatus');
    if (st) st.textContent = '✍️ 말한 내용이 글로 들어오고 있어요. 다 되면 [답변 제출]을 누르세요!';
  }
});
$('#ansInput').addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)){ e.preventDefault(); submitAnswer(); }
});
$('#roomBack').addEventListener('click', () => {
  clearCoachTimer();
  stopModelAudio();
  try { stopDeepTimer(); } catch(e){}
  Flow.reset();
  ai.busy = false; ai.inTail = false; ai.stage = 0; ai.answers = []; ai.pendingNext = null; ai.phase = 'answering';
  ai.preview = false; ai.pendingTail = null;
  ai.mode = 'standard'; ai.execQueue = null; ai.execSet = '';
  ai.resumeDifficulty = ''; ai.deepEndsAt = 0; ai.deepExpired = false;
  micArmed = false;
  const ms = $('#micStatus'); if (ms) ms.hidden = true;
  curAudioSrc = null;
  const a = $('#qAudio'); if (a){ try { a.pause(); } catch(e){} }
  try { if (window.PICK_LIVE && PICK_LIVE.onInterviewEnd) PICK_LIVE.onInterviewEnd('back'); } catch(e){}
  showAIView('home');
});

/* ── AI: scoring & report ── */
function analyzeText(a, job, lang){
  const s = String(a || '').trim();
  const en = (lang || ai.lang) === 'en';
  const len = s.replace(/\s+/g, '').length;
  const words = countWords(s);
  const size = en ? words : len;
  const digitMatches = s.match(/\d+(?:[.,]\d+)?\s*(?:%|퍼센트|건|명|개|원|배|시간|일|주|달|개월|년|점|회|percent|people|users|weeks?|months?|days?|hours?|minutes?)?/gi) || [];
  const tokens = String(job || '').toLowerCase().split(/[\s,./·|()]+/).filter(t => t.length >= 2);
  const low = s.toLowerCase();
  const ownEn = (s.match(/\b(?:I|my|me|myself)\b/g) || []).length + (s.match(/\b(?:led|built|created|designed|implemented|improved|owned|drove|launched|developed|managed|reduced|increased|organized|handled|wrote|reviewed|proposed|decided|convinced|shipped|rewrote)\b/gi) || []).length;
  return {
    len, words, size, en,
    digits: digitMatches.length,
    firstDigit: (digitMatches[0] || '').trim(),
    star: en ? /\b(?:situation|task|action|result|challenge|outcome)\b/i.test(s) : /상황|과제|행동|결과/.test(s),
    own: en ? ownEn : (s.match(/제가|직접|저는|본인|주도|리딩|맡아|만들|개선|해냈|이끌|설계/g) || []).length,
    team: en ? /\b(?:team|teammate|colleague|coworker|together|collaborat\w*|member|we)\b/i.test(s) : /팀|동료|함께|협업|구성원/.test(s),
    outcome: en ? /\b(?:result|improve\w*|increas\w*|reduc\w*|grew|growth|achiev\w*|sav\w*|boost\w*|cut|decreas\w*|percent|rose|fell|dropped|tripled)\b|%/i.test(s) : /성과|개선|달성|절감|증가|단축|줄였|줄이|올렸|높였|높이|늘렸|만족|매출|성장|빨라/.test(s),
    reflect: en ? /\b(?:learn\w*|realiz\w*|lesson\w*|principle\w*|feedback|reflect\w*|takeaway\w*|habit\w*|taught)\b/i.test(s) : /배웠|느꼈|알게|습관|원칙|피드백|회고|깨달/.test(s),
    jobMention: tokens.some(t => low.includes(t)),
    sent: s.split(/[.!?。？！\n]+/).map(x => x.trim()).filter(x => x.length >= 4).length
  };
}
function scoreAnswer(x){
  const en = !!x.en;
  const mid = en ? 65 : 60, small = en ? 35 : 30;
  let structure = 35;
  if (x.size >= mid) structure += 15; else if (x.size >= small) structure += 8;
  if (x.size >= (en ? 100 : 120)) structure += 10;
  if (x.star) structure += 18;
  if (x.digits > 0) structure += 10;
  if (x.digits > 1) structure += 6;
  if (x.outcome) structure += 6;
  structure = Math.min(98, structure);

  let fit = 40;
  if (x.size >= mid) fit += 14; else if (x.size >= small) fit += 7;
  if (x.jobMention) fit += 16;
  if (x.team) fit += 8;
  if (x.outcome) fit += 10;
  if (x.reflect) fit += 6;
  fit = Math.min(98, fit);

  let delivery = 40;
  if (en){
    if (x.size >= 80 && x.size <= 220) delivery += 25;
    else if (x.size >= 50 && x.size <= 280) delivery += 15;
    else if (x.size >= 25) delivery += 6;
  } else {
    if (x.len >= 80 && x.len <= 350) delivery += 25;
    else if (x.len >= 50 && x.len <= 450) delivery += 15;
    else if (x.len >= 25) delivery += 6;
  }
  if (x.digits > 0) delivery += 10;
  if (x.own > 0) delivery += 10;
  if (x.sent >= 2) delivery += 10;
  delivery = Math.min(98, delivery);

  let impact = 30;
  if (x.digits > 0) impact += 22;
  if (x.digits > 1) impact += 8;
  if (x.outcome) impact += 18;
  if (x.own >= 2) impact += 12; else if (x.own === 1) impact += 6;
  if (x.reflect) impact += 5;
  impact = Math.min(98, impact);

  return { structure, fit, delivery, impact };
}

/* ── 실시간 코칭: 답변 1개마다 점수 · 잘한 점 · 보완점 · 100점 모범답변 ── */
function coachGrade(score){
  if (score >= 85) return '아주 좋아요! 바로 쓸 수 있을 만큼 설득력이 있어요.';
  if (score >= 70) return '좋아요! 한 끗만 다듬으면 90점대예요.';
  if (score >= 55) return '괜찮아요! 아래 두 가지만 고치면 훨씬 좋아져요.';
  return '이제 시작이에요. 아래 100점 모범답변을 소리 내어 한 번 읽어보세요.';
}

function modelFor(rec, x){
  if (ai.lang === 'en'){
    if (rec.kind === 'main') return EN_MAIN_MODELS[ai.persona][rec.stage];
    return EN_TAIL_MODELS[rec.tailKey] || EN_TAIL_MODELS.user;
  }
  if (rec.kind === 'main') return MAIN_MODELS[ai.persona][rec.stage](ai.job, x);
  const fn = TAIL_MODELS[rec.tailKey] || TAIL_MODELS.snip;
  return fn(ai.job, x, rec.q);
}

function buildCoach(rec){
  if (ai.mode === 'exec') return buildExecCoach(rec);
  const en = ai.lang === 'en';
  const x = analyzeText(rec.a, ai.job, ai.lang);
  const ss = scoreAnswer(x);
  const score = Math.max(35, Math.min(98, Math.round(
    0.28 * ss.structure + 0.24 * ss.fit + 0.22 * ss.delivery + 0.26 * ss.impact
  )));

  const good = [];
  if (x.digits > 0) good.push(x.firstDigit ? `‘${x.firstDigit}’ 같은 숫자로 성과를 구체적으로 보여줬어요.` : '숫자를 넣어 성과를 구체적으로 보여줬어요.');
  if (en){
    if (x.own >= 2) good.push(`‘I · my’ 같은 본인 기여 표현이 ${x.own}번 나와 내 역할이 분명했어요.`);
    else if (x.own === 1) good.push('본인 기여를 밝힌 표현이 들어가 좋았어요.');
  } else {
    if (x.own >= 2) good.push(`‘제가·직접’ 표현이 ${x.own}번 나와 본인 기여가 분명했어요.`);
    else if (x.own === 1) good.push('‘제가’처럼 본인 기여를 밝힌 표현이 들어가 좋았어요.');
  }
  if (x.star) good.push(en ? 'Situation·Task·Action·Result 흐름이 잡혀 면접관이 따라가기 쉬웠어요.' : '상황·과제·행동·결과가 구조로 잡혀 면접관이 따라가기 쉬웠어요.');
  if (x.outcome) good.push('행동 뒤에 결과(성과)를 붙여 설득력이 있었어요.');
  if (en && x.words >= 70 && x.words <= 230) good.push(`60~90초 분량(${x.words}단어)으로 길이가 딱 좋았어요.`);
  if (!en && x.len >= 80 && x.len <= 380) good.push(`60~90초 분량(${x.len}자)으로 길이가 딱 좋았어요.`);
  if (x.jobMention) good.push(`‘${ai.job}’ 직무와 연결해 지원 동기가 자연스러웠어요.`);
  if (x.team) good.push('팀·협업 맥락을 함께 말해 상황이 잘 그려졌어요.');
  if (x.reflect) good.push('배운 점·원칙을 덧붙여 성장 가능성이 보였어요.');
  if (!good.length) good.push('질문의 의도에 맞게 성실히 답하려는 태도가 좋았어요.');

  const fix = [];
  if (en){
    if (x.words < 60) fix.push(`조금만 더 길게! 지금 ${x.words}단어예요. 60~90초(110~170단어) 분량으로 Situation → Action → Result를 한 번에 풀어보세요.`);
    if (x.words > 230) fix.push(`조금만 더 짧게! 지금 ${x.words}단어예요. 결론을 첫 두 문장에 두고 사례는 하나만 남겨보세요.`);
    if (x.digits === 0) fix.push('성과를 숫자 하나로 말해보세요. “improved” 대신 “cut handling time by 25%”처럼 전·후 수치를 붙이면 확 달라져요.');
    if (x.own === 0) fix.push('“I personally …”처럼 본인이 한 일을 한 문장 넣어 주세요. 팀 성과와 내 기여를 구분해야 해요.');
    if (!x.outcome) fix.push('행동 뒤에 결과를 한 문장 붙여보세요. “As a result, …”');
    if (!x.star) fix.push('답변 첫 문장에 결론부터! 이어서 Situation → Action → Result 순서로 말하면 구조가 잡혀요.');
    if (!x.jobMention) fix.push(`답변에 ‘${ai.job}’과 연결되는 표현을 한 번 넣어 직무와 연결해 보세요.`);
    if (!x.reflect) fix.push('마지막에 “What I learned is …” 한 문장을 붙이면 성장 가능성이 전달돼요.');
    if (fix.length < 2) fix.push(PERSONA_TIP_EN[ai.persona]);
  } else {
    if (x.len < 70) fix.push(`조금만 더 길게! 지금 ${x.len}자예요. 60~90초(250~350자) 분량으로 상황 → 행동 → 결과를 한 번에 풀어보세요.`);
    if (x.len > 420) fix.push(`조금만 더 짧게! 지금 ${x.len}자예요. 결론을 첫 두 문장에 두고 사례는 하나만 남겨보세요.`);
    if (x.digits === 0) fix.push('성과를 숫자 하나로 말해보세요. “개선했다” 대신 “처리 시간 25% 단축”처럼 전·후 수치를 붙이면 확 달라져요.');
    if (x.own === 0) fix.push('“제가 직접 ~했어요”처럼 본인이 한 일을 한 문장 넣어 주세요. 팀 성과와 내 기여를 구분해야 해요.');
    if (!x.outcome) fix.push('행동 뒤에 결과를 한 문장 붙여보세요. “그래서 ○○가 □□% 좋아졌어요.”');
    if (!x.star) fix.push('답변 첫 문장에 결론부터! 이어서 상황 → 행동 → 결과 순서로 말하면 구조가 잡혀요.');
    if (!x.jobMention) fix.push(`답변에 ‘${ai.job}’이라는 단어를 한 번 넣어 직무와 연결해 보세요.`);
    if (!x.reflect) fix.push('마지막에 “그때 배운 점은 ~예요” 한 문장을 붙이면 성장 가능성이 전달돼요.');
    if (fix.length < 2) fix.push(PERSONA_TIP[ai.persona]);
  }

  return {
    score,
    grade: coachGrade(score),
    good: good.slice(0, 2),
    fix: fix.slice(0, 2),
    modelIsGuide: ai.mode === 'resume',
    model: (ai.mode === 'resume') ? '질문의 의도에 맞춰 이력서의 실제 성과를 첫 문장 결론 → 상황 → 본인 행동 → 수치 결과 순서로 말해 보세요. “모범답안”이라고 말하거나 아래 버튼을 누르면 이력서에 딱 맞춘 100점 모범답안을 만들어 드려요.' : modelFor(rec, x)
  };
}

const SUB_LABELS = { structure:'구조화', fit:'직무 적합성', delivery:'전달력', impact:'성과 임팩트' };
const SUB_SUBJ = { structure:'구조화가', fit:'직무 적합성이', delivery:'전달력이', impact:'성과 임팩트가' };
const SUB_OBJ = { structure:'구조화를', fit:'직무 적합성을', delivery:'전달력을', impact:'성과 임팩트를' };

function matchInterviewers(job){
  const j = String(job || '').toLowerCase();
  let domain = null;
  if (/(개발|엔지니어|백엔드|프론트|서버|소프트웨어|앱|웹|java|python|spring|dev|풀스택|인프라|보안|데브옵스|코딩|engineer|developer|software|backend|frontend|data|analyst|full.?stack)/.test(j)) domain = 'dev';
  else if (/(pm|프로덕트|기획|po|서비스 기획|제품|product|planner)/.test(j)) domain = 'pm';
  else if (/(마케팅|브랜드|그로스|콘텐츠|홍보|광고|marketing|marketer|brand|growth)/.test(j)) domain = 'mkt';
  else if (/(hr|인사|채용|조직|노무|people|recruit)/.test(j)) domain = 'hr';
  else if (/(영업|세일즈|bd|사업개발|비즈니스|sales|business)/.test(j)) domain = 'sales';
  let picks = [];
  if (domain){
    picks = INTERVIEWERS.filter(p => p.match.indexOf(domain) !== -1)
      .sort((a, b) => (b.rating * b.reviews) - (a.rating * a.reviews));
  }
  const out = [];
  picks.forEach(p => { if (p && out.indexOf(p) === -1) out.push(p); });
  ['q4','h1','h2','s1'].forEach(id => {
    if (out.length >= 2) return;
    const p = INTERVIEWERS.find(x => x.id === id);
    if (p && out.indexOf(p) === -1) out.push(p);
  });
  return out.slice(0, 2).map(p => p.id);
}

function buildReport(setup){
  const en = setup.lang === 'en';
  const execMode = ai.mode === 'exec';
  const xs = ai.answers.map(a => analyzeText(a.a, setup.job, setup.lang));
  const ss = xs.map(scoreAnswer);
  const n = Math.max(1, ss.length);
  const avg = k => Math.round(ss.reduce((s, o) => s + o[k], 0) / n);
  const subs = { structure: avg('structure'), fit: avg('fit'), delivery: avg('delivery'), impact: avg('impact') };

  const jobMentions = xs.filter(x => x.jobMention).length;
  if (jobMentions >= 2) subs.fit = Math.min(98, subs.fit + 5);

  const total = Math.max(35, Math.min(98, Math.round(
    0.28 * subs.structure + 0.24 * subs.fit + 0.22 * subs.delivery + 0.26 * subs.impact
  )));

  const mainX = xs.filter((x, i) => ai.answers[i].kind === 'main');
  const tailX = xs.filter((x, i) => ai.answers[i].kind === 'tail');
  const avgLen = Math.round(xs.reduce((s, x) => s + x.len, 0) / n);
  const avgWords = Math.round(xs.reduce((s, x) => s + x.words, 0) / n);
  const mainAvgLen = mainX.length ? Math.round(mainX.reduce((s, x) => s + x.len, 0) / mainX.length) : avgLen;
  const tailAvgLen = tailX.length ? Math.round(tailX.reduce((s, x) => s + x.len, 0) / tailX.length) : avgLen;
  const mainAvgWords = mainX.length ? Math.round(mainX.reduce((s, x) => s + x.words, 0) / mainX.length) : avgWords;
  const tailAvgWords = tailX.length ? Math.round(tailX.reduce((s, x) => s + x.words, 0) / tailX.length) : avgWords;
  const avgSize = en ? avgWords : avgLen;
  const mainAvgSize = en ? mainAvgWords : mainAvgLen;
  const tailAvgSize = en ? tailAvgWords : tailAvgLen;
  const numAnswerCount = xs.filter(x => x.digits > 0).length;
  const starCount = xs.filter(x => x.star).length;
  const ownTotal = xs.reduce((s, x) => s + x.own, 0);
  const reflectCount = xs.filter(x => x.reflect).length;
  const sampleDigit = (xs.find(x => x.firstDigit) || {}).firstDigit || '';
  const tipSet = en ? PERSONA_TIP_EN : PERSONA_TIP;

  const strengths = [];
  if (subs.structure >= 80 || starCount >= 2) strengths.push(en ? 'Situation·Task·Action·Result 흐름이 드러나는 답변이 많아 면접관이 핵심을 따라가기 쉬웠습니다.' : '상황·과제·행동·결과가 드러나는 답변이 많아 면접관이 핵심을 따라가기 쉬웠습니다.');
  if (numAnswerCount >= 2) strengths.push('수치 근거를 ' + numAnswerCount + '개 답변에서 제시해 성과가 구체적으로 전달됐습니다.' + (sampleDigit ? ' 예: “' + sampleDigit + '”' : ''));
  if (ownTotal >= 4) strengths.push((en ? '‘I·my’처럼' : '‘제가·직접’처럼') + ' 본인 기여를 밝힌 표현이 ' + ownTotal + '회 나와 역할이 분명하게 드러났습니다.');
  if (subs.impact >= 78) strengths.push('행동 뒤에 결과(성과)를 붙이는 습관이 있어 답변의 설득력이 높았습니다.');
  if (reflectCount >= 2) strengths.push('경험에서 배운 점과 원칙을 덧붙여 성장 가능성이 잘 전달됐습니다.');
  if (tailAvgSize >= mainAvgSize * 0.85 && tailAvgSize >= (en ? 50 : 60)) strengths.push('꼬리질문에서도 답변 분량과 태도를 유지해 압박 질문에 흔들리지 않았습니다.');
  if (jobMentions >= 1) strengths.push('‘' + setup.job + '’ 직무와 경험을 연결하려는 시도가 보여 지원 동기가 자연스럽게 들렸습니다.');
  if (strengths.length < 2) strengths.push('질문의 의도를 파악하고 성실하게 답변하려는 태도가 좋았습니다.');
  if (strengths.length < 2) strengths.push('면접의 기본 흐름(자기소개 → 사례 → 가치관)을 끝까지 완주했습니다.');

  const gaps = [];
  if (numAnswerCount < 2) gaps.push(en ? '성과를 숫자로 말해 주세요. “improved”보다 “cut response time by 30%”처럼 전후 수치를 붙이면 설득력이 커집니다.' : '성과를 숫자로 말해 주세요. “개선했다”보다 “응답 시간 30% 단축”처럼 전후 수치를 붙이면 설득력이 커집니다.');
  if (ownTotal < 3) gaps.push(en ? '팀 성과 안에서 본인 역할을 더 선명하게 구분해 주세요. “I personally handled …” 문장을 하나 더 넣어 보세요.' : '팀 성과 안에서 본인 역할을 더 선명하게 구분해 주세요. “제가 맡아 ~했습니다” 문장을 하나 더 넣어 보세요.');
  if (starCount === 0) gaps.push(en ? '답변 첫 문장에 결론(핵심 성과)을 먼저 두고, Situation → Action → Result 순서로 이어 가면 구조가 잡힙니다.' : '답변 첫 문장에 결론(핵심 성과)을 먼저 두고, 상황→행동→결과 순서로 이어 가면 구조가 잡힙니다.');
  if (avgSize < (en ? 60 : 70)) gaps.push(en ? '답변이 짧은 편입니다. 60~90초 분량(110~170단어)으로 사례를 하나 더 풀어 보세요.' : '답변이 짧은 편입니다. 60~90초 분량(250~400자)으로 사례를 하나 더 풀어 보세요.');
  if (avgSize > (en ? 230 : 420)) gaps.push(en ? '답변이 긴 편입니다. 결론을 첫 두 문장에 두고, 사례는 하나만 남겨 핵심이 묻히지 않게 하세요.' : '답변이 긴 편입니다. 결론을 첫 두 문장에 두고, 사례는 하나만 남겨 핵심이 묻히지 않게 하세요.');
  if (tailAvgSize < mainAvgSize * 0.65) gaps.push('꼬리질문 답변이 본 질문보다 짧아졌습니다. 꼬리질문은 근거·수치·본인 역할을 보충하는 자리로 활용하세요.');
  gaps.push(tipSet[setup.persona]);
  if (gaps.length < 2) gaps.push('마무리 역질문을 1~2개 준비해 두면 면접의 완성도가 올라갑니다.');

  const order = Object.keys(subs).sort((a, b) => subs[b] - subs[a]);
  const top = order[0], weak = order[order.length - 1];
  const summary = (execMode ? (en ? 'Executive interview · ' : '임원·경력직 면접 · ') : (ai.mode === 'resume' ? '이력서 맞춤 면접 · ' : '')) + (en ? '영어 면접 · ' : '') + (ai.company ? ai.company + ' ' : '') + setup.job + ' 면접 기준으로 ' + SUB_SUBJ[top] + ' 가장 강하고, ' + SUB_OBJ[weak] + ' 보완하면 준비도가 한 단계 올라갑니다.';
  const grade = total >= 85 ? '매우 좋음' : total >= 70 ? '좋음' : total >= 55 ? '보완 필요' : '기초 다지기';

  return {
    persona: setup.persona, job: setup.job, bg: setup.bg || '', lang: setup.lang || 'ko',
    company: ai.company || '', maxQuestions: ai.maxQuestions || 6,
    mode: execMode ? 'exec' : (ai.mode === 'resume' ? 'resume' : 'standard'), execSet: ai.execSet || '',
    resume_band: ai.mode === 'resume' && ai.resumePaper ? (ai.resumePaper.seniority_band || '') : '',
    date: todayLabel(), total, grade, summary, subs,
    strengths: strengths.slice(0, 3), gaps: gaps.slice(0, 3),
    matchIds: matchInterviewers(setup.job),
    qa: ai.answers.map(a => ({ kind: a.kind, q: a.q, a: a.a, score: a.coach ? a.coach.score : null, audioUrl: a.audioUrl || null })),
    stats: { avgLen, avgWords, mainAvgLen, tailAvgLen, numAnswerCount, starCount, ownTotal, reflectCount, jobMentions }
  };
}

function animateNumber(el, from, to, dur){
  if (!el) return;
  const t0 = performance.now();
  function tick(now){
    const p = Math.min(1, (now - t0) / dur);
    const e = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(from + (to - from) * e);
    if (p < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function renderReport(rep){
  const subs = rep.subs;
  const subMeta = [['structure','구조화'],['fit','직무 적합성'],['delivery','전달력'],['impact','성과 임팩트']];
  const matches = rep.matchIds.map(id => INTERVIEWERS.find(p => p.id === id)).filter(Boolean);
  const C = 2 * Math.PI * 54;
  const offset = C * (1 - rep.total / 100);
  const qa = rep.qa || [];
  const pName = rep.mode === 'exec' ? 'Peter Bang Executive Guide · 임원 면접관' : (rep.mode === 'resume' ? '📄 내 이력서 맞춤 면접관 · Peter Bang Executive Guide' : (PERSONAS[rep.persona] ? PERSONAS[rep.persona].name : 'AI 면접관'));

  $('#reportWrap').innerHTML = `
    <div class="report-head">
      <span class="ptype">면접 준비도 리포트</span>
      <h2 class="page-title">${rep.company ? esc(rep.company) + ' ' : ''}${esc(rep.job)} 면접,<br>준비도는 ${rep.total}점입니다</h2>
      <p class="sec-sub">${esc(pName)} · ${rep.lang === 'en' ? '🇺🇸 English Interview · ' : ''}${rep.company ? esc(rep.company) + ' · ' : ''}${rep.maxQuestions || 6}문항 집중 · ${esc(rep.date)} · 답변 ${qa.length}개 기준</p>
    </div>

    <section class="score-card" aria-label="종합 점수">
      <div class="ring">
        <svg viewBox="0 0 128 128" aria-hidden="true">
          <circle class="ring-track" cx="64" cy="64" r="54" fill="none" stroke-width="10"></circle>
          <circle class="ring-bar" cx="64" cy="64" r="54" fill="none" stroke-width="10" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}" data-offset="${offset.toFixed(1)}"></circle>
        </svg>
        <div class="ring-num"><b id="ringNum">0</b><span>준비도 · 100점 만점</span></div>
      </div>
      <div class="score-side">
        <span class="grade">${esc(rep.grade)}</span>
        <p>${esc(rep.summary)}</p>
      </div>
    </section>

    <section class="card">
      <h3 class="sub-title">4가지 지표</h3>
      ${subMeta.map(([k, l]) => `<div class="metric"><span>${l}</span><div class="bar"><i data-w="${subs[k]}" style="width:0%"></i></div><b>${subs[k]}</b></div>`).join('')}
    </section>

    <section class="card">
      <h3 class="sub-title">강점</h3>
      <ul class="points">${rep.strengths.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
    </section>

    <section class="card">
      <h3 class="sub-title">보완 포인트</h3>
      <ul class="points improve">${rep.gaps.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
    </section>

    <section class="match-sec">
      <h3 class="sub-title">다음 단계 · 맞춤 현직자 매칭</h3>
      <p class="sec-sub">‘${esc(rep.job)}’ 직무에 맞는 현직자에게 실전 피드백을 받아보세요.</p>
      <div class="match-grid">
        ${matches.map(p => `
          <article class="match">
            <div class="pro-head">
              <div class="mono" aria-hidden="true">${esc(p.name.slice(0, 1))}</div>
              <div class="pro-id"><div class="pro-name">${esc(p.name)}</div><div class="pro-org">${esc(p.org)}</div></div>
            </div>
            <p class="pro-blurb">${esc(p.blurb)}</p>
            <div class="pro-foot">
              <div class="pro-price"><span class="dur">${p.min}분</span><b>${fmt(p.price)}원</b></div>
              <button type="button" class="btn btn-primary btn-sm" data-golive="${esc(p.id)}">라이브에서 보기</button>
            </div>
          </article>`).join('')}
      </div>
    </section>

    <div class="report-actions">
      <button type="button" class="btn btn-ink btn-block" data-rep-act="retry">다른 조건으로 다시 연습</button>
      <button type="button" class="btn btn-ghost btn-block" data-rep-act="golive">면접픽 라이브 전체 보기</button>
    </div>

    <details class="qa-details">
      <summary>내 답변 다시 보기 (${qa.length}문항)</summary>
      <ol class="qa-list">
        ${qa.map(item => `<li><div class="qa-q">${item.kind === 'tail' ? '꼬리질문 · ' : ''}${esc(item.q)}${item.score != null ? `<span class="qa-score">${item.score}점</span>` : ''}</div><div class="qa-a">${esc(item.a).replace(/\n/g, '<br>')}</div>${item.audioUrl ? `<button type="button" class="btn btn-ghost btn-sm answer-audio-btn" data-answer-src="${esc(item.audioUrl)}" aria-pressed="false"><span class="aa-ico" aria-hidden="true">🔊</span><span class="aa-label">내 답변 다시 듣기</span></button>` : ''}</li>`).join('')}
      </ol>
    </details>

    <p class="fine">이 리포트는 체험용 알고리즘이 답변의 구조·수치·본인 기여 표현 등을 바탕으로 계산한 참고용 진단입니다. 실제 합격 가능성을 예측하지 않습니다.</p>
  `;

  requestAnimationFrame(() => {
    setTimeout(() => {
      const bar = $('#reportWrap .ring-bar');
      if (bar) bar.style.strokeDashoffset = bar.dataset.offset;
      $$('#reportWrap .bar i').forEach(i => { i.style.width = i.dataset.w + '%'; });
      animateNumber($('#ringNum'), 0, rep.total, 900);
    }, 60);
  });
}

/* ═══════════════════════════════════════════════════════════════════════════
   v1.6 — 심화(deep) 1회 세션 최대 30분 제한 타이머
   · 시작 시 ⏱ 심화 남은 시간 30:00 → 00:00 · 5분 전 안내 · 30분 도달 시 꼬리질문 중단·요약 종료
   ═══════════════════════════════════════════════════════════════════════════ */
const DEEP_SESSION_LIMIT_SEC = 30 * 60;
const DEEP_WARN_SEC = 5 * 60;
let deepTimerInt = null;
function isDeepSessionActive(){
  return !!(ai && ai.mode === 'resume' && ai.resumeDifficulty === 'deep' && ai.deepEndsAt && Date.now() < ai.deepEndsAt && !ai.deepExpired);
}
function fmtMMSS(sec){ const s = Math.max(0, Math.floor(sec)); const m = Math.floor(s / 60); const r = s % 60; return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0'); }
function renderDeepTimer(left){
  const wrap = $('#deepTimer'); if (!wrap) return;
  const en = ai.lang === 'en';
  const lab = $('#deepTimerLabel'); if (lab) lab.textContent = en ? 'Deep dive time left' : '심화 남은 시간';
  const val = $('#deepTimerVal'); if (val) val.textContent = fmtMMSS(left);
  wrap.classList.toggle('is-warn', left <= DEEP_WARN_SEC && left > 0);
  wrap.classList.toggle('is-over', left <= 0);
  wrap.setAttribute('aria-label', (en ? 'Deep dive time left ' : '심화 남은 시간 ') + fmtMMSS(left));
}
function stopDeepTimer(keepVisible){
  if (deepTimerInt) { clearInterval(deepTimerInt); deepTimerInt = null; }
  if (!keepVisible) { const wrap = $('#deepTimer'); if (wrap) wrap.hidden = true; }
}
function startDeepTimer(){
  stopDeepTimer(true);
  ai.deepEndsAt = Date.now() + DEEP_SESSION_LIMIT_SEC * 1000;
  ai.deepWarned5 = false;
  ai.deepExpired = false;
  const wrap = $('#deepTimer'); if (wrap) wrap.hidden = false;
  renderDeepTimer(DEEP_SESSION_LIMIT_SEC);
  deepTimerInt = setInterval(tickDeepTimer, 1000);
}
function tickDeepTimer(){
  if (ai.mode !== 'resume' || ai.resumeDifficulty !== 'deep' || !ai.deepEndsAt) { stopDeepTimer(); return; }
  const left = Math.max(0, Math.ceil((ai.deepEndsAt - Date.now()) / 1000));
  renderDeepTimer(left);
  if (!ai.deepWarned5 && left <= DEEP_WARN_SEC && left > 0) {
    ai.deepWarned5 = true;
    toastSafe('⏱ 심화 면접이 5분 남았어요. 핵심 포인트를 정리해 보세요!');
  }
  if (left <= 0) { finishDeepSession(); }
}
function finishDeepSession(){
  stopDeepTimer();
  ai.deepExpired = true;
  ai.busy = false; ai.preview = false; ai.pendingNext = null;
  toastSafe('⏱ 30분 심화 면접이 마무리됐어요! 수고하셨습니다.');
  try { TTS.cancel(); } catch(e){}
  try { if (Rec.active) Rec.cancel(); } catch(e){}
  try { clearCoachTimer(); } catch(e){}
  try { Flow._clear(); } catch(e){}
  const had = ai.answers && ai.answers.length > 0;
  if (had) finishInterview();
  else { try { Flow.reset(); } catch(e){} showAIView('home'); }
}
function reopenDifficultyPickerFromRoom(){
  const en = ai.lang === 'en';
  try { TTS.cancel(); } catch(e){}
  try { stopModelAudio(); } catch(e){}
  clearCoachTimer();
  try { Flow.reset(); } catch(e){}
  stopDeepTimer();
  ai.busy = false; ai.inTail = false; ai.stage = 0; ai.answers = []; ai.pendingNext = null; ai.phase = 'answering';
  ai.preview = false; ai.pendingTail = null;
  ai.mode = 'standard'; ai.execQueue = null; ai.execSet = ''; ai.resumeQueue = null; ai.resumePaper = null; ai.resumeFU = {};
  ai.resumeDifficulty = ''; ai.deepEndsAt = 0; ai.deepExpired = false;
  try { if (Rec.active) Rec.cancel(); } catch(e){}
  try { const qa = $('#qAudio'); if (qa) qa.pause(); } catch(e){}
  showAIView('home');
  try { if (window.PICK_LIVE && PICK_LIVE.openDifficultyPicker) PICK_LIVE.openDifficultyPicker(true); } catch(e){}
  try { const dp = document.getElementById('rhDifficulty'); if (dp && dp.scrollIntoView) dp.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch(e){}
  toastSafe(en ? 'Choose a difficulty to start again.' : '🔁 난이도를 다시 골라 주세요.');
}

let anaTimers = [];
function finishInterview(){
  /* v1.6 — 면접 종료 시 심화 타이머 정지 */
  try { stopDeepTimer(); } catch(e){}
  /* v1.5.2 — 면접 종료 = 입력한 이력서·질문·코치 대화 즉시 자동 삭제(기본값 저장 안 함) */
  try { if (window.PICK_LIVE && PICK_LIVE.onInterviewEnd) PICK_LIVE.onInterviewEnd('finish'); } catch(e){}
  const rep = buildReport({ persona: ai.persona, job: ai.job, bg: ai.bg, lang: ai.lang });
  ai.lastReport = rep;
  try { const savedRep = JSON.parse(JSON.stringify(rep)); (savedRep.qa || []).forEach(q => { delete q.audioUrl; }); LS.set('myeonjeopon.ai.last', JSON.stringify(savedRep)); } catch(e){}
  Flow.reset();
  showAIView('analyzing');
  const steps = ['답변 구조를 분석하고 있습니다', '직무 적합도와 성과 근거를 확인하고 있습니다', '맞춤 현직자를 찾고 있습니다'];
  let i = 0;
  $('#anaText').textContent = steps[0];
  anaTimers.forEach(t => { clearInterval(t); clearTimeout(t); });
  anaTimers = [];
  const iv = setInterval(() => { i += 1; if (i < steps.length) $('#anaText').textContent = steps[i]; }, 600);
  anaTimers.push(iv);
  const to = setTimeout(() => {
    clearInterval(iv);
    renderReport(rep);
    showAIView('report');
    refreshLastCard();
  }, 1950);
  anaTimers.push(to);
}

function refreshLastCard(){
  const rep = readJSON('myeonjeopon.ai.last');
  const card = $('#lastCard');
  if (rep && rep.total && rep.job){
    $('#lastCardText').textContent = rep.job + (rep.lang === 'en' ? ' · English' : '') + ' · ' + rep.total + '점 · ' + (rep.date || '');
    card.hidden = false;
  } else {
    card.hidden = true;
  }
}
$('#btnLastReport').addEventListener('click', () => {
  const rep = readJSON('myeonjeopon.ai.last');
  if (!rep) return;
  renderReport(rep);
  showAIView('report');
});
$('#reportWrap').addEventListener('click', e => {
  const g = e.target.closest('[data-golive]');
  if (g){ goLive(g.dataset.golive); return; }
  const a = e.target.closest('[data-rep-act]');
  if (!a) return;
  if (a.dataset.repAct === 'retry'){ showAIView('home'); }
  else if (a.dataset.repAct === 'golive'){ goLive(null); }
});

/* ═══════════════════════════════════════════════════════════
   ② 면접픽 톡 — 면접 후기
   ═══════════════════════════════════════════════════════════ */
const TALK_POSTS = [
  { id:'t1', type:'대기업 신입', job:'IT · 백엔드 신입', company:'대기업 금융 계열사', title:'기술 질문보다 “왜 그렇게 만들었나”를 계속 물었습니다',
    body:'1차는 코딩 테스트, 2차는 기술 면접 60분이었어요. 프로젝트 경험을 이력서에 적은 대로만 물으실 거라 생각했는데, 실제로는 “그 구조를 선택한 이유”와 “다른 방법은 왜 안 썼는지”를 꼬리질문으로 계속 확인하셨습니다. 신입인데도 선택지 두 개를 비교해서 말해 보라는 질문이 많았어요. 답변은 결론부터 말하고, 선택지 두 개를 비교해 드리는 방식이 잘 먹혔습니다. 마지막 10분은 역질문 시간이었고, 팀의 기술 부채를 어떻게 다루는지 여쭤보니 대화가 편해졌어요.',
    questions:['1분 자기소개와 지원 동기','가장 어려웠던 문제와 해결 과정','캐시를 도입한 이유와 버린 선택지','입사 후 5년 뒤 어떤 역할을 맡고 싶은지'],
    author:'지원자 A', meta:'신입 · 2026.12.16', likes:42 },
  { id:'t2', type:'스타트업 주니어', job:'백엔드 개발 · 2년차', company:'시리즈 B AI 스타트업', title:'대표 면접은 기술보다 “오너십”을 봤습니다',
    body:'CTO 면접 40분, 대표 면접 30분이었습니다. CTO는 시스템 설계와 장애 대응을 파고들었고, 대표는 “자율적으로 일해 본 경험”과 “회사가 어려울 때 무엇을 했는지”를 물었어요. 특히 “지금 우리 팀에 온다면 첫 한 달에 뭘 하겠냐”는 질문에 구체적인 순서를 말하니 반응이 좋았습니다. 작은 팀일수록 거창한 비전보다 손에 잡히는 실행 계획이 통한다는 느낌이었어요.',
    questions:['최근 가장 대표적인 프로젝트와 본인 기여','자율적으로 우선순위를 정해 본 경험','실패한 시도와 거기서 배운 점','첫 한 달 동안 무엇을 하겠는지'],
    author:'지원자 B', meta:'2년차 · 2026.12.14', likes:37 },
  { id:'t3', type:'대기업 신입', job:'프로덕트 매니저 신입', company:'국내 대형 이커머스', title:'지표 질문 3연타, 숫자로 말하지 않으면 버티기 어렵습니다',
    body:'PM 직무 면접은 케이스 30분 + 경험 면접 40분이었어요. 케이스는 “검색 전환율이 떨어졌을 때 어디부터 보겠냐”였고, 경험 면접에서는 “그 지표가 정말 성과인가”를 세 번 정도 꼬리질문으로 물었습니다. 숫자 뒤의 기준(어떤 지표를 왜 골랐는지)을 준비해 가시길 추천합니다. 면접관 세 분이 돌아가며 질문하니 한 사람에게만 시선을 두지 말고 모든 분과 눈을 맞추는 게 좋았어요.',
    questions:['검색 전환율 하락 원인을 어떻게 좁힐지','성공했다고 판단한 지표와 그 이유','개발·디자인과 우선순위가 충돌했을 때의 합의 방식','출시 후 배운 점과 다시 한다면 바꿀 점'],
    author:'지원자 C', meta:'신입 · 2026.12.12', likes:51 },
  { id:'t4', type:'스타트업 주니어', job:'마케팅 · 1년차', company:'초기 스타트업', title:'팀 3명, 예산 0원에서 무엇을 먼저 할지 물었습니다',
    body:'면접 제목부터 실전이었어요. “예산 0원, 팀 3명이라면 첫 달에 뭘 하겠느냐”는 질문에 채널 하나를 고르고, 왜 그 채널이 우리 제품에 맞는지, 전환 측정은 어떻게 할지 말씀드렸습니다. 대표님은 답보다 “가설을 세우는 방식”을 보시는 것 같았어요. 이전 공모전·인턴 경험 수치를 그대로 말하기보다, 지금 팀 규모에 맞게 다시 계산해서 말하는 게 포인트였습니다.',
    questions:['예산 0원·팀 3명일 때 첫 달 실행 계획','우리 제품의 타깃 고객을 어떻게 정의할지','캠페인 성과를 어떤 기준으로 판단할지','실패한 캠페인에서 배운 점'],
    author:'지원자 D', meta:'1년차 · 2026.12.10', likes:28 },
  { id:'t5', type:'인턴·공채', job:'공공기관 행정 신입', company:'공공기관', title:'NCS·상황판단이 절반, 지원동기는 “진심”이 보여야 합니다',
    body:'서류·필기 뒤에 구조화 면접 25분, 토론 20분이 있었어요. 구조화 면접은 답변 시간이 정해져 있어서 결론-근거-사례 세 덩어리로 연습해 가면 시간 관리가 쉬웠습니다. 상황판단은 “동료가 업무를 독점할 때 어떻게 하겠냐” 같은 평범한 갈등 질문이었고, 감정보다 절차와 원칙을 먼저 말하는 답변이 좋게 평가되는 분위기였습니다.',
    questions:['지원 동기와 우리 기관이 하는 일','상사·동료와 갈등이 생겼을 때 대처 방식','공공 서비스에서 가장 중요한 가치는 무엇인지','기존 업무를 개선해 본 경험'],
    author:'지원자 E', meta:'신입 · 2026.12.09', likes:33 },
  { id:'t6', type:'인턴·공채', job:'마케팅 인턴', company:'대기업 소비재 계열사', title:'인턴 면접은 “오래, 즐겁게 일할 사람인가”를 봤습니다',
    body:'지원 후 일주일 만에 20분 화상면접이 잡혔어요. 질문은 세 가지였습니다. “왜 이 회사·이 직무인가”, “해본 일 중 가장 힘들었던 것”, “주 3일 근무 가능한가”. 스펙 질문은 거의 없었고, 공모전·동아리 경험을 ‘내가 직접 한 일’ 중심으로 말하니 질문이 이어졌습니다. 인턴은 오래 일할 수 있는지, 팀에 잘 어울리는지를 더 본다는 느낌이었어요.',
    questions:['지원 동기와 이 직무를 고른 이유','힘들었던 일을 해낸 경험','인턴 기간 중 가능한 근무 요일','학교 수업과 병행할 수 있는지'],
    author:'지원자 G', meta:'인턴 · 2026.12.13', likes:31 },
  { id:'t7', type:'인턴·공채', job:'신입 공채 · 영업/마케팅', company:'대기업 소비재 계열사', title:'인성 면접 20분, 같은 질문을 세 가지 상황으로 바꿔 물었어요',
    body:'“팀에서 갈등이 생기면 어떻게 하느냐”를 한 번 묻고 끝내는 게 아니라, 상사와 갈등일 때, 후배와 갈등일 때, 고객과 갈등일 때로 바꿔서 세 번 물었습니다. 외운 답변은 바로 티가 났고, 실제 경험을 떠올리듯 답한 지원자가 반응이 좋았어요. 지원 동기를 말할 때는 회사가 최근 낸 기사·캠페인을 하나 골라 언급했더니 질문이 이어져서 대화처럼 진행됐습니다.',
    questions:['상사·후배·고객과의 갈등 상황 각각','지원 동기와 회사를 알게 된 계기','약속을 지키기 어려웠던 경험','팀 성과와 개인 성과 중 무엇이 더 중요한지'],
    author:'지원자 F', meta:'신입 · 2026.12.08', likes:46 },
  { id:'t8', type:'질문족보', job:'신입 면접 공통', company:'질문 족보', title:'신입·주니어 면접 단골 8질문과 숨은 의도',
    body:'신입·주니어 면접은 정답보다 ‘경험의 진심’을 봅니다. 질문 뒤에 깔린 의도를 알고 들어가면 훨씬 수월해요.\n\n① “1분 자기소개” → 직무와 연결되는 한 가지 경험을 말하는지 봅니다.\n② “그 프로젝트에서 본인이 한 일은?” → 팀 성과와 내 기여를 구분하는지 봅니다.\n③ “어려웠던 점과 해결 방식” → 막혔을 때의 태도를 봅니다.\n④ “갈등이 생기면 어떻게?” → 사람을 대하는 성숙도를 봅니다.\n⑤ “실패해 본 경험” → 원인을 자기 언어로 설명하는지 봅니다.\n⑥ “입사 후 6개월, 무엇을 해보고 싶나?” → 준비의 깊이를 봅니다.\n⑦ “마지막으로 궁금한 점은?” → 회사에 관심이 있는지 봅니다.\n⑧ “본인의 약점은?” → 약점을 인지하고 보완하는 습관을 봅니다.',
    questions:['자기소개: 직무와의 연결을 확인','본인 기여: 팀과 나를 구분하는지 확인','실패 경험: 원인을 설명하는지 확인','역질문: 관심과 준비의 깊이를 확인'],
    author:'면접픽 에디터', meta:'질문 정리 · 2026.12.15', likes:71 },
  { id:'t9', type:'질문족보', job:'네카라쿠베 주니어 면접', company:'질문 족보', title:'네카라쿠베 주니어 면접 단골 질문 8',
    body:'주니어 실무 면접에서 반복적으로 등장하는 질문 유형을 정리했습니다. 정답을 외우기보다 각 질문이 무엇을 확인하려는지(오너십인지, 트레이드오프인지, 협업인지) 먼저 생각해 보세요.\n\n① 최근 가장 공들인 프로젝트와 본인이 직접 만든 것\n② 그 기술(방식)을 고른 이유와 버린 선택지\n③ 막혔던 문제와 해결 순서\n④ 동료와 의견이 충돌했을 때 합의한 방식\n⑤ 지금 다시 한다면 바꾸고 싶은 점\n⑥ 6개월 뒤 우리 팀에서 어떤 변화를 만들고 싶은지\n⑦ 요즘 가장 관심 있는 기술·시장 트렌드\n⑧ 마지막으로 궁금한 점',
    questions:['오너십: “본인이 직접 만든 것”을 묻는 질문','판단: “왜 그 선택을 했나”를 묻는 질문','회고: “다시 한다면”을 묻는 질문','협업: “충돌했을 때 어떻게”를 묻는 질문'],
    author:'면접픽 에디터', meta:'질문 정리 · 2026.12.11', likes:64 }
];

const talkState = { type:'전체', open:new Set(), qopen:new Set() };

function allTalkPosts(){
  const mine = LS.keys('myeonjeopon.talk.post.').map(k => readJSON(k)).filter(o => o && o.id);
  mine.sort((a, b) => (b.created || 0) - (a.created || 0));
  return mine.concat(TALK_POSTS);
}
function isLiked(id){ return LS.get('myeonjeopon.talk.like.' + id) === '1'; }

function renderTalk(){
  $$('#talkChips .chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.type === talkState.type)));
  const posts = allTalkPosts().filter(p => talkState.type === '전체' || p.type === talkState.type);
  const list = $('#talkList');
  if (!posts.length){
    list.innerHTML = '<div class="empty">아직 이 분류의 후기가 없습니다.<br>첫 후기를 남겨 보세요.</div>';
    return;
  }
  list.innerHTML = posts.map(p => {
    const liked = isLiked(p.id);
    const likeCount = (p.likes || 0) + (liked ? 1 : 0);
    const open = talkState.open.has(p.id);
    const qopen = talkState.qopen.has(p.id);
    const qs = p.questions || [];
    const long = String(p.body || '').length > 140;
    return `<article class="post" data-id="${esc(p.id)}">
      <div class="post-top">
        <span class="ptype">${esc(p.type)}</span>
        ${p.own ? '<span class="ptype mine">내가 쓴 후기</span>' : ''}
        <span class="post-meta">${esc(p.meta || '')}</span>
      </div>
      <h3 class="post-title">${esc(p.title)}</h3>
      <p class="post-meta">${esc(p.job || '')}${p.company ? ' · ' + esc(p.company) : ''}</p>
      <div class="post-body ${long && !open ? 'clamp' : ''}">${esc(p.body).replace(/\n/g, '<br>')}</div>
      ${long ? `<button type="button" class="link-btn" data-act="expand" data-id="${esc(p.id)}">${open ? '접기' : '더 읽기'}</button>` : ''}
      ${qs.length ? `<button type="button" class="q-toggle" data-act="qtoggle" data-id="${esc(p.id)}" aria-expanded="${qopen}">받은 질문 ${qs.length}개 ${qopen ? '접기' : '보기'}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <div class="q-wrap" ${qopen ? '' : 'hidden'}><ol class="q-list">${qs.map(q => `<li>${esc(q)}</li>`).join('')}</ol></div>` : ''}
      <div class="post-foot">
        <span class="post-meta">${esc(p.author || '')}</span>
        <div class="post-acts">
          ${p.own ? `<button type="button" class="link-btn danger" data-act="delpost" data-id="${esc(p.id)}">삭제</button>` : ''}
          <button type="button" class="like-btn ${liked ? 'liked' : ''}" data-act="like" data-id="${esc(p.id)}" aria-pressed="${liked}" aria-label="좋아요">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 20.3 4.6 13a4.9 4.9 0 0 1 0-7 4.9 4.9 0 0 1 7 0l.4.4.4-.4a4.9 4.9 0 0 1 7 0 4.9 4.9 0 0 1 0 7Z" fill="${liked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>
            <span class="like-count">${likeCount}</span>
          </button>
        </div>
      </div>
    </article>`;
  }).join('');
}

$('#talkChips').addEventListener('click', e => {
  const c = e.target.closest('.chip');
  if (!c) return;
  talkState.type = c.dataset.type;
  renderTalk();
});
$('#talkList').addEventListener('click', e => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const id = btn.dataset.id;
  const act = btn.dataset.act;
  if (act === 'like'){
    const on = isLiked(id);
    if (on) LS.del('myeonjeopon.talk.like.' + id); else LS.set('myeonjeopon.talk.like.' + id, '1');
    btn.classList.toggle('liked', !on);
    btn.setAttribute('aria-pressed', String(!on));
    const path = btn.querySelector('path');
    if (path) path.setAttribute('fill', !on ? 'currentColor' : 'none');
    const c = btn.querySelector('.like-count');
    if (c) c.textContent = String(Number(c.textContent) + (on ? -1 : 1));
  } else if (act === 'expand'){
    if (talkState.open.has(id)) talkState.open.delete(id); else talkState.open.add(id);
    renderTalk();
  } else if (act === 'qtoggle'){
    if (talkState.qopen.has(id)) talkState.qopen.delete(id); else talkState.qopen.add(id);
    renderTalk();
  } else if (act === 'delpost'){
    armConfirm(btn, '한 번 더 누르면 삭제', () => {
      LS.del('myeonjeopon.talk.post.' + id);
      talkState.open.delete(id); talkState.qopen.delete(id);
      renderTalk();
      toast('후기가 삭제되었습니다.');
    });
  }
});

function openTalkComposer(){
  const form = $('#talkForm');
  form.reset();
  $('#tpAnon').checked = true;
  $('#tpErr').hidden = true;
  $$('#tpType .chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.type === '대기업 신입')));
  openOverlay('ovTalk');
}
$('#btnNewPost').addEventListener('click', openTalkComposer);
$('#tpType').addEventListener('click', e => {
  const c = e.target.closest('.chip');
  if (!c) return;
  $$('#tpType .chip').forEach(x => x.setAttribute('aria-pressed', String(x === c)));
});
$('#talkForm').addEventListener('submit', e => {
  e.preventDefault();
  const typeBtn = $('#tpType .chip[aria-pressed="true"]');
  const type = typeBtn ? typeBtn.dataset.type : '대기업 신입';
  const title = $('#tpTitle').value.trim();
  const body = $('#tpBody').value.trim();
  const err = $('#tpErr');
  if (title.length < 2){ err.textContent = '제목을 2자 이상 적어 주세요.'; err.hidden = false; $('#tpTitle').focus(); return; }
  if (body.length < 10){ err.textContent = '후기 내용을 10자 이상 적어 주세요.'; err.hidden = false; $('#tpBody').focus(); return; }
  err.hidden = true;
  const id = 'u' + Date.now();
  const post = {
    id, type,
    job: $('#tpJob').value.trim() || '직무 미입력',
    company: $('#tpCompany').value.trim() || '익명',
    title, body,
    questions: $('#tpQuestions').value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 8),
    author: $('#tpAnon').checked ? '익명 지원자' : '나',
    meta: '나 · ' + todayLabel(),
    own: true, created: Date.now(), likes: 0
  };
  if (!LS.set('myeonjeopon.talk.post.' + id, JSON.stringify(post))){
    err.textContent = '저장 공간을 쓸 수 없어 저장하지 못했습니다.';
    err.hidden = false;
    return;
  }
  talkState.type = '전체';
  closeOverlay('ovTalk');
  renderTalk();
  toast('후기가 저장되었습니다. 이 기기의 앱 안에 남아요.');
});

/* ═══════════════════════════════════════════════════════════
   ③ 면접픽 라이브 — 실전 면접관 마켓 (1단계: 대학생·신입·주니어)
   ═══════════════════════════════════════════════════════════ */
const DEFAULT_SLOTS = ['12/21 (월) 11:00', '12/21 (월) 14:30', '12/22 (화) 13:00', '12/23 (수) 11:30', '12/23 (수) 16:00'];
const INTERVIEWERS = [
  { id:'q1', name:'한○준', org:'대형 IT 기업 · 백엔드 개발 3년차', tier:'quick', min:10, price:10000, rating:4.9, reviews:38,
    tags:['백엔드','Java·Spring','신입 기술면접'], blurb:'신입·주니어 기술 질문 3개를 실전처럼 던지고, 답변 구조와 빠진 키워드를 바로 짚어드립니다.',
    slots:['12/21 (월) 11:00','12/22 (화) 13:00','12/23 (수) 16:00'], match:['dev'] },
  { id:'q2', name:'윤○서', org:'네카라쿠베급 IT 기업 · 프로덕트 매니저 3년차', tier:'quick', min:10, price:10000, rating:4.8, reviews:27,
    tags:['PM','지표 설계','케이스 질문'], blurb:'주니어 PM 면접: 지표·케이스 질문 2개로 10분 만에 감각을 점검해 드립니다.',
    slots:['12/21 (월) 14:30','12/23 (수) 11:30'], match:['pm'] },
  { id:'q3', name:'박○린', org:'소비재 대기업 · 마케팅 2년차', tier:'quick', min:10, price:10000, rating:4.9, reviews:19,
    tags:['마케팅','브랜드','캠페인'], blurb:'주니어 마케팅 면접: 캠페인·공모전 경험을 STAR 구조로 정리하는 10분 퀵 코칭.',
    slots:['12/22 (화) 13:00','12/23 (수) 16:00'], match:['mkt'] },
  { id:'q4', name:'배○아', org:'대기업 · 채용 담당 HR 3년차', tier:'quick', min:10, price:10000, rating:4.8, reviews:29,
    tags:['신입 공채','역량면접','자기소개'], blurb:'신입 공채 역량면접: 1분 자기소개와 지원 동기를 10분 만에 점검해 드립니다.',
    slots:['12/21 (월) 11:00','12/22 (화) 13:00'], match:['hr'] },
  { id:'s1', name:'오○현', org:'스타트업 · 백엔드 팀장 7년차', tier:'senior', min:20, price:29000, rating:4.9, reviews:54,
    tags:['시스템 설계','코드 리뷰','실무 딥다이브'], blurb:'주니어 개발자 면접 20분: 설계 선택지와 트레이드오프를 함께 정리합니다.',
    slots:['12/21 (월) 11:00','12/22 (화) 13:00','12/23 (수) 16:00'], match:['dev'] },
  { id:'s2', name:'문○호', org:'B2B SaaS · 영업팀 리드 8년차', tier:'senior', min:20, price:29000, rating:4.9, reviews:15,
    tags:['B2B 영업','협상','실적 스토리'], blurb:'영업·BD 주니어 면접: 인턴·활동 경험을 실적 스토리로 다듬어 드립니다.',
    slots:['12/22 (화) 13:00','12/23 (수) 16:00'], match:['sales'] },
  { id:'h1', name:'김○석', org:'대기업 HR 팀장 · 15년', tier:'hr', min:30, price:59000, rating:4.9, reviews:41,
    tags:['신입 공채','역량면접','인성면접'], blurb:'신입·주니어 역량면접 30분: 답변을 채용 담당자 시선에서 한 줄씩 피드백합니다.',
    slots:['12/21 (월) 11:00','12/22 (화) 13:00','12/23 (수) 11:30'], match:['hr'] },
  { id:'h2', name:'서○영', org:'IT 기업 · 인사팀장 12년차', tier:'hr', min:30, price:59000, rating:4.8, reviews:33,
    tags:['직무 적합도','연봉협상','커리어 코칭'], blurb:'주니어 이직 면접과 연봉 협상 시나리오를 함께 준비합니다.',
    slots:['12/21 (월) 14:30','12/23 (수) 16:00'], match:['hr'] }
];

const liveState = { filter:'all', highlight:null };

function myProfileFromMe(me){
  return {
    id:'me', name:'나 (체험 프로필)', org: me.org, tier:'me', min: me.min, price: me.price,
    rating:null, reviews:0, tags:[me.field, me.years], blurb: me.intro, slots: DEFAULT_SLOTS, match:[], custom:true
  };
}
function getProById(pid){
  if (pid === 'me'){ const me = readJSON('myeonjeopon.live.me'); return me ? myProfileFromMe(me) : null; }
  return INTERVIEWERS.find(p => p.id === pid) || null;
}

function proCardHtml(p){
  const initial = (p.name || '?').trim().slice(0, 1);
  const tags = (p.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join('');
  const rating = p.rating
    ? `<span class="pro-rate"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 3.6l2.5 5.1 5.6.8-4 3.9.9 5.6L12 16.3 7 19l.9-5.6-4-3.9 5.6-.8z" fill="currentColor"/></svg>${Number(p.rating).toFixed(1)} <em>리뷰 ${p.reviews}</em></span>`
    : `<span class="pro-rate me">체험 프로필</span>`;
  return `<article class="pro ${p.custom ? 'mine-pro' : ''}" id="pro-${esc(p.id)}">
    <div class="pro-head">
      <div class="mono" aria-hidden="true">${esc(initial)}</div>
      <div class="pro-id">
        <div class="pro-name">${esc(p.name)}${p.custom ? ' <span class="ptype mine">내 프로필</span>' : ''}</div>
        <div class="pro-org">${esc(p.org)}</div>
      </div>
      ${rating}
    </div>
    <p class="pro-blurb">${esc(p.blurb)}</p>
    <div class="tags">${tags}</div>
    <div class="pro-foot">
      <div class="pro-price"><span class="dur">${p.min}분</span><b>${fmt(p.price)}원</b></div>
      <div class="pro-btns">
        ${p.custom ? `<button type="button" class="btn btn-ghost btn-sm" data-act="delme">등록 취소</button>` : ''}
        <button type="button" class="btn btn-primary btn-sm" data-book="${esc(p.id)}">예약하기</button>
      </div>
    </div>
  </article>`;
}

function renderBookings(){
  const wrap = $('#liveBookings');
  const items = LS.keys('myeonjeopon.live.booking.').map(k => readJSON(k)).filter(b => b && b.id);
  items.sort((a, b) => (b.created || 0) - (a.created || 0));
  if (!items.length){ wrap.hidden = true; wrap.innerHTML = ''; return; }
  wrap.hidden = false;
  wrap.innerHTML = `<h3 class="sub-title">내 모의 예약 <span class="post-meta">${items.length}건</span></h3>` + items.map(b => `
    <article class="booking">
      <div>
        <div class="bk-name">${esc(b.name)}<span class="bk-min">${b.min}분</span></div>
        <div class="bk-meta">${esc(b.org)}</div>
        <div class="bk-slot">${esc(b.slot)} · ${fmt(b.price)}원 <span class="mock">모의 예약</span></div>
        ${b.note ? `<div class="bk-meta">메모: ${esc(b.note)}</div>` : ''}
      </div>
      <button type="button" class="link-btn danger" data-cancel="${esc(b.id)}">예약 취소</button>
    </article>`).join('');
}

function renderLive(){
  $$('#liveChips .chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.tier === liveState.filter)));
  const me = readJSON('myeonjeopon.live.me');
  let html = '';
  if (me) html += proCardHtml(myProfileFromMe(me));
  const list = INTERVIEWERS.filter(p => liveState.filter === 'all' || p.tier === liveState.filter);
  html += list.map(proCardHtml).join('');
  $('#liveList').innerHTML = html;
  if (liveState.highlight){
    const el = document.getElementById('pro-' + liveState.highlight);
    if (el){
      el.classList.add('highlight');
      setTimeout(() => el.classList.remove('highlight'), 2600);
    }
    liveState.highlight = null;
  }
  renderBookings();
}

function goLive(pid){
  liveState.filter = 'all';
  liveState.highlight = pid || null;
  switchTab('live');
  renderLive();
  if (pid){
    setTimeout(() => {
      const el = document.getElementById('pro-' + pid);
      if (el) el.scrollIntoView({ behavior:'smooth', block:'center' });
    }, 140);
  }
}

$('#liveChips').addEventListener('click', e => {
  const c = e.target.closest('.chip');
  if (!c) return;
  liveState.filter = c.dataset.tier;
  renderLive();
});
$('#liveList').addEventListener('click', e => {
  const b = e.target.closest('[data-book]');
  if (b){ openBooking(b.dataset.book); return; }
  const d = e.target.closest('[data-act="delme"]');
  if (d){
    armConfirm(d, '한 번 더 누르면 취소', () => {
      LS.del('myeonjeopon.live.me');
      renderLive();
      toast('면접관 등록을 취소했습니다.');
    });
  }
});
$('#liveBookings').addEventListener('click', e => {
  const c = e.target.closest('[data-cancel]');
  if (!c) return;
  armConfirm(c, '한 번 더 누르면 취소', () => {
    LS.del('myeonjeopon.live.booking.' + c.dataset.cancel);
    renderLive();
    toast('모의 예약을 취소했습니다.');
  });
});

/* ── booking sheet ── */
let bookState = { pid:null, slot:null };

function openBooking(pid){
  const p = getProById(pid);
  if (!p) return;
  bookState = { pid, slot:null };
  $('#bookTitle').textContent = '모의 예약';
  renderBookForm(p);
  openOverlay('ovBook');
}
function renderBookForm(p){
  const slots = p.slots && p.slots.length ? p.slots : DEFAULT_SLOTS;
  $('#bookBody').innerHTML = `
    <div class="book-pro">
      <div class="mono" aria-hidden="true">${esc((p.name || '?').slice(0, 1))}</div>
      <div class="pro-id"><div class="pro-name">${esc(p.name)}</div><div class="pro-org">${esc(p.org)}</div></div>
    </div>
    <div class="book-line"><span>${p.min}분 실전 면접 · ${esc((p.tags || [])[0] || '면접 코칭')}</span><b>${fmt(p.price)}원</b></div>
    <div class="field">
      <span class="field-label" id="slotLab">면접 시간 선택</span>
      <div class="chips" role="group" aria-labelledby="slotLab" id="bookSlots">
        ${slots.map(s => `<button type="button" class="chip" data-slot="${esc(s)}" aria-pressed="false">${esc(s)}</button>`).join('')}
      </div>
    </div>
    <div class="field">
      <label for="bookNote">질문하고 싶은 포인트 <span class="opt">(선택)</span></label>
      <textarea class="textarea" id="bookNote" rows="2" placeholder="예: 신입 공채 자기소개에서 인턴 경험을 어떻게 말할지"></textarea>
    </div>
    <p class="err" id="bookErr" hidden></p>
    <div class="pay-box"><span>결제 예정 금액 <em>모의 예약 · 실제 결제 없음</em></span><b>${fmt(p.price)}원</b></div>
    <div style="margin-top:14px"><button type="button" class="btn btn-primary btn-block" id="btnBookGo">예약 요청 보내기 (모의)</button></div>
    <p class="fine">체험용 모의 예약입니다. 실제 결제·확정·환불은 베타 오픈 시 제공됩니다.</p>
  `;
}
$('#bookBody').addEventListener('click', e => {
  const slotBtn = e.target.closest('[data-slot]');
  if (slotBtn){
    bookState.slot = slotBtn.dataset.slot;
    $$('#bookSlots .chip').forEach(x => x.setAttribute('aria-pressed', String(x === slotBtn)));
    $('#bookErr').hidden = true;
    return;
  }
  const go = e.target.closest('#btnBookGo');
  if (go){
    const err = $('#bookErr');
    if (!bookState.slot){
      err.textContent = '면접 시간을 하나 선택해 주세요.';
      err.hidden = false;
      return;
    }
    const p = getProById(bookState.pid);
    if (!p) return;
    const note = ($('#bookNote') ? $('#bookNote').value.trim() : '');
    const id = 'b' + Date.now();
    const booking = {
      id, pid: p.id, name: p.name, org: p.org, min: p.min, price: p.price,
      slot: bookState.slot, note, created: Date.now()
    };
    if (!LS.set('myeonjeopon.live.booking.' + id, JSON.stringify(booking))){
      err.textContent = '저장 공간을 쓸 수 없어 예약을 저장하지 못했습니다.';
      err.hidden = false;
      return;
    }
    renderBookSuccess(p, bookState.slot);
    renderLive();
    toast('모의 예약이 접수되었습니다.');
    return;
  }
  const done = e.target.closest('[data-act="book-done"]');
  if (done){
    closeOverlay('ovBook');
    window.scrollTo({ top:0, behavior:'smooth' });
  }
});
function renderBookSuccess(p, slot){
  $('#bookBody').innerHTML = `
    <div class="done">
      <div class="done-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
      <h3 class="done-title">예약 요청이 접수되었습니다</h3>
      <p class="done-sub">모의 예약이라 실제 결제와 확정은 일어나지 않습니다.</p>
      <div class="done-card">
        <div><b>${esc(p.name)}</b> · ${p.min}분</div>
        <div class="bk-meta">${esc(p.org)}</div>
        <div class="bk-slot">${esc(slot)} · ${fmt(p.price)}원 <span class="mock">모의 예약</span></div>
      </div>
      <button type="button" class="btn btn-ink btn-block" data-act="book-done">내 예약 확인</button>
    </div>
  `;
}

/* ── interviewer registration wizard ── */
const FIELDS = ['개발', 'PM·기획', '마케팅', 'HR·인사', '영업', '디자인', '데이터', '공공·금융'];
const YEARS = ['3~5년', '6~9년', '10~15년', '16년 이상'];
const TIMES = ['평일 오전', '평일 오후', '평일 저녁', '주말'];
const PRESETS = [{min:10, price:10000}, {min:20, price:29000}, {min:30, price:59000}, {min:30, price:120000}];
let reg = { step:0, org:'', field:'', years:'', min:20, price:29000, intro:'', times:[] };

function openReg(){
  reg = { step:0, org:'', field:'', years:'', min:20, price:29000, intro:'', times:[] };
  renderReg();
  openOverlay('ovReg');
}
function updateRegPay(){
  const priceEl = $('#rgPrice'), minEl = $('#rgMin'), payEl = $('#rgPay');
  if (!priceEl || !payEl) return;
  let price = Number(priceEl.value) || 0;
  if (price < 0) price = 0;
  const fee = Math.round(price * 0.2), pay = price - fee;
  payEl.textContent = fmt(pay) + '원';
  const feeEl = $('#rgFee');
  if (feeEl) feeEl.textContent = '수수료 20% (' + fmt(fee) + '원) 차감 후';
  const minV = minEl ? Number(minEl.value) : reg.min;
  $$('#rgPresets .chip').forEach(c => c.setAttribute('aria-pressed', String(Number(c.dataset.min) === minV && Number(c.dataset.price) === price)));
}
function renderReg(){
  const body = $('#regBody');
  if (reg.step < 3){
    const bar = `<div class="wiz-top"><span class="wiz-step">${reg.step + 1} / 3</span><div class="progress small">${[0,1,2].map(i => `<span class="${i < reg.step ? 'done' : i === reg.step ? 'now' : ''}"></span>`).join('')}</div></div><p class="err" id="rgErr" hidden></p>`;
    if (reg.step === 0){
      body.innerHTML = bar + `
        <h3 class="sheet-sub">어떤 전문가이신가요?</h3>
        <p class="sec-sub">현직 경험을 나눠 줄 면접관님의 기본 정보를 알려주세요.</p>
        <div class="field"><label for="rgOrg">소속 · 직함</label>
          <input class="input" id="rgOrg" type="text" maxlength="40" placeholder="예: 대형 IT 기업 백엔드 리드" value="${esc(reg.org)}" autocomplete="off"></div>
        <div class="field"><span class="field-label" id="rgFieldLab">전문 분야</span>
          <div class="chips" role="group" aria-labelledby="rgFieldLab">${FIELDS.map(f => `<button type="button" class="chip" data-field="${esc(f)}" aria-pressed="${reg.field === f}">${esc(f)}</button>`).join('')}</div></div>
        <div class="field"><span class="field-label" id="rgYearsLab">경력 연차</span>
          <div class="chips" role="group" aria-labelledby="rgYearsLab">${YEARS.map(y => `<button type="button" class="chip" data-years="${esc(y)}" aria-pressed="${reg.years === y}">${esc(y)}</button>`).join('')}</div></div>
        <div class="wiz-btns"><button type="button" class="btn btn-ink btn-block" data-reg="next0">다음</button></div>
        <p class="fine">체험용 온보딩입니다. 실제 등록은 베타 오픈 후 심사·인증 절차를 거칩니다.</p>`;
    } else if (reg.step === 1){
      body.innerHTML = bar + `
        <h3 class="sheet-sub">어떤 상품으로 만나고 싶으신가요?</h3>
        <p class="sec-sub">시간과 가격은 언제든 바꿀 수 있어요. 플랫폼 수수료는 20%입니다.</p>
        <div class="field" style="margin-top:14px"><span class="field-label" id="rgPresetLab">추천 상품</span>
          <div class="chips" id="rgPresets" role="group" aria-labelledby="rgPresetLab">${PRESETS.map(p => `<button type="button" class="chip" data-min="${p.min}" data-price="${p.price}" aria-pressed="${reg.min === p.min && reg.price === p.price}">${p.min}분 · ${fmt(p.price)}원</button>`).join('')}</div></div>
        <div class="row2">
          <div class="field"><label for="rgMin">진행 시간</label>
            <div class="select-wrap"><select class="select" id="rgMin">${[10,20,30,45,60].map(m => `<option value="${m}" ${reg.min === m ? 'selected' : ''}>${m}분</option>`).join('')}</select>
            <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div></div>
          <div class="field"><label for="rgPrice">가격 (원)</label>
            <input class="input" id="rgPrice" type="number" inputmode="numeric" min="5000" max="500000" step="1000" value="${reg.price}"></div>
        </div>
        <div class="pay-box"><span>정산 예상 <em id="rgFee">수수료 20% 차감 후</em></span><b id="rgPay">${fmt(Math.round(reg.price * 0.8))}원</b></div>
        <div class="wiz-btns"><button type="button" class="btn btn-ghost" data-reg="back">이전</button><button type="button" class="btn btn-ink" data-reg="next1" style="flex:1">다음</button></div>`;
      updateRegPay();
    } else {
      body.innerHTML = bar + `
        <h3 class="sheet-sub">프로필을 완성해 주세요</h3>
        <p class="sec-sub">지원자가 가장 먼저 보는 한 줄 소개입니다.</p>
        <div class="field"><label for="rgIntro">한 줄 소개</label>
          <textarea class="textarea" id="rgIntro" maxlength="100" rows="3" placeholder="예: 실무 딥다이브 20분, 설계 선택지와 트레이드오프를 함께 정리해 드립니다.">${esc(reg.intro)}</textarea>
          <p class="hint" id="rgCount">${reg.intro.length} / 100자</p></div>
        <div class="field"><span class="field-label" id="rgTimesLab">가능한 시간대</span>
          <div class="chips" role="group" aria-labelledby="rgTimesLab">${TIMES.map(t => `<button type="button" class="chip" data-time="${esc(t)}" aria-pressed="${reg.times.indexOf(t) !== -1}">${esc(t)}</button>`).join('')}</div></div>
        <div class="pay-box"><span>${esc(reg.field || '전문 분야')} · ${esc(reg.years || '경력')} <em>${reg.min}분 상품 · 수수료 20% 차감 후 정산 예상</em></span><b>${fmt(Math.round(reg.price * 0.8))}원</b></div>
        <div class="wiz-btns"><button type="button" class="btn btn-ghost" data-reg="back">이전</button><button type="button" class="btn btn-primary" data-reg="submit" style="flex:1">등록 신청하기 (체험)</button></div>`;
    }
    return;
  }
  /* step 3: success */
  const me = reg.me;
  const p = myProfileFromMe(me);
  body.innerHTML = `
    <div class="done">
      <div class="done-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
      <h3 class="done-title">면접관 프로필이 등록되었습니다</h3>
      <p class="done-sub">체험용 등록입니다. 실제 등록·노출은 베타 오픈 후 심사와 재직 인증을 거칩니다.</p>
      <div class="preview-wrap">${proCardHtml(p).replace('id="pro-me"', '')}</div>
      <button type="button" class="btn btn-ink btn-block" data-reg="done">라이브 목록에서 확인하기</button>
    </div>`;
}
function regErr(msg){
  const e = $('#rgErr');
  if (e){ e.textContent = msg; e.hidden = false; }
}
$('#btnRegOpen').addEventListener('click', openReg);
$('#regBody').addEventListener('click', e => {
  const act = e.target.closest('[data-reg]');
  if (act){
    const v = act.dataset.reg;
    if (v === 'next0'){
      const org = $('#rgOrg').value.trim();
      if (!org){ regErr('소속·직함을 입력해 주세요.'); $('#rgOrg').focus(); return; }
      if (!reg.field){ regErr('전문 분야를 하나 선택해 주세요.'); return; }
      if (!reg.years){ regErr('경력 연차를 선택해 주세요.'); return; }
      reg.org = org; reg.step = 1; renderReg();
    } else if (v === 'next1'){
      const min = Number($('#rgMin').value) || 20;
      const price = Number($('#rgPrice').value) || 0;
      if (price < 5000 || price > 500000){ regErr('가격은 5,000원 ~ 500,000원 사이로 입력해 주세요.'); $('#rgPrice').focus(); return; }
      reg.min = min; reg.price = price; reg.step = 2; renderReg();
    } else if (v === 'back'){
      if (reg.step === 2){ reg.intro = $('#rgIntro') ? $('#rgIntro').value : reg.intro; reg.step = 1; }
      else if (reg.step === 1){ reg.min = Number($('#rgMin').value) || reg.min; reg.price = Number($('#rgPrice').value) || reg.price; reg.step = 0; }
      renderReg();
    } else if (v === 'submit'){
      reg.intro = $('#rgIntro').value.trim();
      if (reg.intro.length < 5){ regErr('한 줄 소개를 5자 이상 적어 주세요.'); $('#rgIntro').focus(); return; }
      if (!reg.times.length){ regErr('가능한 시간대를 하나 이상 선택해 주세요.'); return; }
      const me = { id:'me', org: reg.org, field: reg.field, years: reg.years, min: reg.min, price: reg.price, intro: reg.intro, times: reg.times, created: Date.now() };
      if (!LS.set('myeonjeopon.live.me', JSON.stringify(me))){ regErr('저장 공간을 쓸 수 없어 등록하지 못했습니다.'); return; }
      reg.me = me; reg.step = 3; renderReg(); renderLive();
      toast('면접관 프로필이 등록되었습니다. (체험)');
    } else if (v === 'done'){
      closeOverlay('ovReg');
      renderLive();
      setTimeout(() => {
        const el = document.getElementById('pro-me');
        if (el) el.scrollIntoView({ behavior:'smooth', block:'center' });
      }, 120);
    }
    return;
  }
  const f = e.target.closest('[data-field]');
  if (f){
    reg.field = f.dataset.field;
    $$('[data-field]', $('#regBody')).forEach(x => x.setAttribute('aria-pressed', String(x === f)));
    const er = $('#rgErr'); if (er) er.hidden = true;
    return;
  }
  const y = e.target.closest('[data-years]');
  if (y){
    reg.years = y.dataset.years;
    $$('[data-years]', $('#regBody')).forEach(x => x.setAttribute('aria-pressed', String(x === y)));
    const er = $('#rgErr'); if (er) er.hidden = true;
    return;
  }
  const tm = e.target.closest('[data-time]');
  if (tm){
    const val = tm.dataset.time;
    const idx = reg.times.indexOf(val);
    if (idx === -1) reg.times.push(val); else reg.times.splice(idx, 1);
    tm.setAttribute('aria-pressed', String(idx === -1));
    const er = $('#rgErr'); if (er) er.hidden = true;
    return;
  }
  const pre = e.target.closest('#rgPresets [data-min]');
  if (pre){
    $('#rgMin').value = pre.dataset.min;
    $('#rgPrice').value = pre.dataset.price;
    updateRegPay();
  }
});
$('#regBody').addEventListener('input', e => {
  if (e.target.id === 'rgPrice' || e.target.id === 'rgMin'){ reg.price = Number($('#rgPrice').value) || 0; reg.min = Number($('#rgMin').value) || reg.min; updateRegPay(); }
  if (e.target.id === 'rgIntro'){ reg.intro = e.target.value; const c = $('#rgCount'); if (c) c.textContent = e.target.value.length + ' / 100자'; }
});
$('#regBody').addEventListener('change', e => {
  if (e.target.id === 'rgMin'){ reg.min = Number(e.target.value); updateRegPay(); }
});

/* ═══════════════════════════════════════════════════════════
   ④ 면접픽 비즈 — 대학·기업·행사
   ═══════════════════════════════════════════════════════════ */
const BIZ_PRODUCTS = ['대학 취업설명회', '채용 브랜딩 광고', '커리어 행사 프로모션'];
let bizState = { product:0 };

function openBiz(idx){
  bizState.product = Number(idx) || 0;
  renderBizForm();
  openOverlay('ovBiz');
}
function renderBizForm(){
  $('#bizBody').innerHTML = `
    <div class="field" style="margin-top:0">
      <span class="field-label" id="bzProdLab">관심 상품</span>
      <div class="chips" id="bzProds" role="group" aria-labelledby="bzProdLab">
        ${BIZ_PRODUCTS.map((p, i) => `<button type="button" class="chip" data-bizp="${i}" aria-pressed="${bizState.product === i}">${esc(p)}</button>`).join('')}
      </div>
    </div>
    <div class="field"><label for="bzOrg">기업 · 기관명</label>
      <input class="input" id="bzOrg" type="text" maxlength="40" placeholder="예: ㅇㅇ대학교 취업지원센터 / ㅇㅇ 주식회사" autocomplete="off"></div>
    <div class="field"><label for="bzContact">담당자 연락처</label>
      <input class="input" id="bzContact" type="text" maxlength="50" placeholder="이메일 또는 전화번호" autocomplete="off"></div>
    <div class="field"><label for="bzNote">문의 내용 <span class="opt">(선택)</span></label>
      <textarea class="textarea" id="bzNote" rows="3" placeholder="예: 2027년 상반기 채용 브랜딩 캠페인 견적이 궁금합니다."></textarea></div>
    <p class="err" id="bzErr" hidden></p>
    <div style="margin-top:14px"><button type="button" class="btn btn-primary btn-block" id="btnBizGo">문의 보내기 (체험)</button></div>
    <p class="fine">체험용 문의 접수입니다. 실제 담당자 전달·영업 연락은 이루어지지 않으며, 입력한 내용은 이 기기의 앱 안에만 저장됩니다.</p>
  `;
}
$('#bizBody').addEventListener('click', e => {
  const p = e.target.closest('[data-bizp]');
  if (p){
    bizState.product = Number(p.dataset.bizp);
    $$('#bzProds .chip').forEach(x => x.setAttribute('aria-pressed', String(x === p)));
    $('#bzErr').hidden = true;
    return;
  }
  const go = e.target.closest('#btnBizGo');
  if (go){
    const err = $('#bzErr');
    const org = $('#bzOrg').value.trim();
    const contact = $('#bzContact').value.trim();
    if (!org){ err.textContent = '기업·기관명을 입력해 주세요.'; err.hidden = false; $('#bzOrg').focus(); return; }
    if (!contact){ err.textContent = '담당자 연락처를 입력해 주세요.'; err.hidden = false; $('#bzContact').focus(); return; }
    err.hidden = true;
    const id = 'i' + Date.now();
    const item = { id, product: BIZ_PRODUCTS[bizState.product], org, contact, note: $('#bzNote').value.trim(), date: todayLabel(), created: Date.now() };
    if (!LS.set('myeonjeopon.biz.inquiry.' + id, JSON.stringify(item))){
      err.textContent = '저장 공간을 쓸 수 없어 접수하지 못했습니다.';
      err.hidden = false;
      return;
    }
    $('#bizBody').innerHTML = `
      <div class="done">
        <div class="done-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
        <h3 class="done-title">문의가 접수되었습니다</h3>
        <p class="done-sub">체험용 접수라 실제 담당자에게 전달되지는 않습니다.</p>
        <div class="done-card">
          <div><b>${esc(item.product)}</b></div>
          <div class="bk-meta">${esc(item.org)} · ${esc(item.contact)}</div>
          ${item.note ? `<div class="bk-meta">${esc(item.note)}</div>` : ''}
        </div>
        <button type="button" class="btn btn-ink btn-block" data-act="biz-done">확인</button>
      </div>`;
    renderBizInq();
    toast('문의가 접수되었습니다. (체험)');
    return;
  }
  if (e.target.closest('[data-act="biz-done"]')){ closeOverlay('ovBiz'); }
});
$$('.banner [data-inq]').forEach(b => b.addEventListener('click', () => openBiz(b.dataset.inq)));

function renderBizInq(){
  const wrap = $('#bizInqWrap');
  const items = LS.keys('myeonjeopon.biz.inquiry.').map(k => readJSON(k)).filter(o => o && o.id);
  items.sort((a, b) => (b.created || 0) - (a.created || 0));
  if (!items.length){ wrap.hidden = true; $('#bizInqList').innerHTML = ''; return; }
  wrap.hidden = false;
  $('#bizInqList').innerHTML = items.map(it => `
    <article class="booking">
      <div>
        <div class="bk-name">${esc(it.product)} <span class="mock">접수 완료 · 체험</span></div>
        <div class="bk-meta">${esc(it.org)} · ${esc(it.contact)} · ${esc(it.date)}</div>
        ${it.note ? `<div class="bk-meta">${esc(it.note)}</div>` : ''}
      </div>
      <button type="button" class="link-btn danger" data-inq-del="${esc(it.id)}">삭제</button>
    </article>`).join('');
}
$('#bizInqList').addEventListener('click', e => {
  const b = e.target.closest('[data-inq-del]');
  if (!b) return;
  armConfirm(b, '한 번 더 누르면 삭제', () => {
    LS.del('myeonjeopon.biz.inquiry.' + b.dataset.inqDel);
    renderBizInq();
    toast('문의 내역을 삭제했습니다.');
  });
});

/* ── revenue simulator ── */
const SIM = [
  { id:'mau', label:'월간 활성 사용자 (MAU)', min:1000, max:50000, step:1000, value:10000, fmt:v => fmt(v) + '명' },
  { id:'conv', label:'유료 구독 전환율', min:1, max:15, step:0.5, value:5, fmt:v => v + '%' },
  { id:'deals', label:'월 전문가 면접 거래', min:100, max:3000, step:100, value:1000, fmt:v => fmt(v) + '건' },
  { id:'avg', label:'평균 면접 거래 단가', min:10000, max:120000, step:5000, value:30000, fmt:v => fmt(v) + '원' },
  { id:'ads', label:'월 광고 기업 수', min:0, max:20, step:1, value:5, fmt:v => fmt(v) + '개사' },
  { id:'adp', label:'기업당 월 광고 단가', min:300000, max:1000000, step:50000, value:500000, fmt:v => fmt(v) + '원' },
  { id:'ev', label:'월 기업·대학 행사 계약', min:0, max:10, step:1, value:2, fmt:v => fmt(v) + '건' },
  { id:'evp', label:'행사 계약 평균 단가', min:500000, max:3000000, step:250000, value:1000000, fmt:v => fmt(v) + '원' }
];
function initSim(){
  $('#simSliders').innerHTML = SIM.map(s => `
    <div class="slider-row">
      <div class="lab"><label for="sim-${s.id}">${esc(s.label)}</label><span class="val" id="simv-${s.id}">${esc(s.fmt(s.value))}</span></div>
      <input type="range" id="sim-${s.id}" min="${s.min}" max="${s.max}" step="${s.step}" value="${s.value}">
    </div>`).join('');
  SIM.forEach(s => {
    $('#sim-' + s.id).addEventListener('input', () => {
      $('#simv-' + s.id).textContent = s.fmt(Number($('#sim-' + s.id).value));
      updateSim();
    });
  });
  updateSim();
}
function updateSim(){
  const v = {};
  SIM.forEach(s => { v[s.id] = Number($('#sim-' + s.id).value); });
  const sub = v.mau * (v.conv / 100) * 9900;
  const match = v.deals * v.avg * 0.2;
  const ad = v.ads * v.adp;
  const ev = v.ev * v.evp;
  const total = sub + match + ad + ev;
  $('#simTotal').textContent = fmt(Math.round(total));
  $('#simAnnual').textContent = fmt(Math.round(total * 12));
  const parts = [['sub', sub], ['match', match], ['ad', ad], ['ev', ev]];
  parts.forEach(([k, val]) => {
    $('#simAmt-' + k).textContent = fmt(Math.round(val));
    $('#simBar-' + k).style.width = (total > 0 ? Math.max(val > 0 ? 2 : 0, Math.round(val / total * 100)) : 0) + '%';
  });
}

/* ═══════════════════════════════════════════════════════════
   init
   ═══════════════════════════════════════════════════════════ */
function init(){
  const sv = LS.get('myeonjeopon.voice');
  if (sv === 'male' || sv === 'female') voiceGender = sv;
  const sl = LS.get('myeonjeopon.lang');
  if (sl === 'ko' || sl === 'en') interviewLang = sl;
  ai.lang = interviewLang;
  renderVoicePick();
  renderPersonas();
  renderLang();
  refreshLastCard();
  renderTalk();
  renderLive();
  renderBizInq();
  initSim();
  let savedTab = 'ai';
  try { savedTab = sessionStorage.getItem('myeonjeopon.tab') || 'ai'; } catch(e){}
  switchTab(savedTab, { keepScroll:true });
  initWeb();
}

/* ═══════════════════════════════════════════════════════════════
   myeonjeop-on-web v1.0 — WEB APP 확장 모듈 (NOVA 개발팀)
   ① 원탭 빨간 마이크 녹음(MediaRecorder) + 실시간 STT(Web Speech)
   ② 내 답변 다시 듣기 (Blob URL)
   ③ 상주형 AI 로봇 '면접픽 AI 봇' + 음성 명령 + 핸즈프리 자동 진행
   ④ 남/여 임원 음성 · 한/영 · 실시간 모범답안 코칭
   ═══════════════════════════════════════════════════════════════ */
const WEB_KEYS = { hf:'myeonjeopon.web.hf', robotVoice:'myeonjeopon.web.robotVoice', lastJob:'myeonjeopon.web.lastJob' };
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
const TTS_SUPPORTED = (typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined');
const REC_SUPPORTED = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
/* v1.3.3 — 자동 전환 타이밍 최적화: 말을 멈추고 약 1.0~1.2초 침묵이면 즉시 자동 완료 → 즉시 코칭 → 바로 다음 질문 */
const REC_LIMITS = { silenceMs: 1800, noSpeechMs: 9000, maxMs: 120000, srSilenceMs: 1200 };
const FLOW_DELAYS = { coachMs: 140, nextMs: 200, listenMs: 150, greetMaxMs: 2200 };
/* v1.4.11 — 소음 환경에서 SpeechRecognition 이 no-speech/일시 종료돼도 무음 공백 없이 즉시 재개 */
const REC_SR_RESTART_MS = 60;   /* v1.4.9 180ms → 60ms */
const REC_SR_RESUME_MS = 40;    /* no-speech(정상 침묵·소음 종료) 뒤 즉시 재개 */
const IS_ANDROID = /Android/i.test(navigator.userAgent || '');
/* 안드로이드 Chrome·갤럭시는 getUserMedia 와 SpeechRecognition 이 마이크를 동시에 열면
   SpeechRecognition 이 무음(0자)만 받는 하드웨어 마이크 독점 충돌이 생긴다.
   → 안드로이드 + SpeechRec 지원 브라우저에서는 실시간 글 변환(SpeechRecognition) 단독 모드로 동작한다. */
const SR_ONLY_ANDROID = IS_ANDROID && !!SpeechRec;
/* v1.4.16 — 삼성 인터넷은 onend/onerror 가 한 번 난 SpeechRecognition 인스턴스를 다시 start() 하면
   먹통이 되는 사례가 많다 → 재시작 때마다 새 인스턴스를 만든다 (다른 브라우저는 기존처럼 재사용) */
const IS_SAMSUNG_BROWSER = /SamsungBrowser/i.test(navigator.userAgent || '');
const SR_FRESH_RESTART = IS_SAMSUNG_BROWSER;
/* v1.4.16 — 안드로이드·삼성 인터넷은 getUserMedia(SmartBarge 감시 스트림)를 놓은 직후 같은 틱에
   SpeechRecognition 을 켜면 마이크 독점 충돌(no-speech · audio-capture · aborted)로 먹통이 된다.
   → MediaStreamTrack.stop() · AudioContext.close() 뒤 이 쿨다운이 지난 다음에 시작한다. */
const SR_MIC_COOLDOWN_MS = IS_ANDROID ? 200 : 0;
/* v1.5.1 — 삼성 인터넷(SpeechRecognition 이 짧은 침묵마다 onend 로 끊기는 기기) 보완 상수
   · SR_SAMSUNG_SILENCE_MS: 엔진이 onend 로 끊겨도 바로 제출하지 않고, 마지막 말/소리 뒤 이만큼 조용하면 자동 마무리.
   · SR_CONT_MAX_ENDS: 결과 없이 onend 만 반복될 때 계속 재시작하는 상한(무한 루프 방지).
   · STT_FAIL_LIMIT: network·권한 등 치명 오류 연속 횟수 — 넘으면 자동 재청취를 멈추고 직접 입력으로 전환. */
const SR_SAMSUNG_SILENCE_MS = 2600;
const SR_CONT_MAX_ENDS = 12;
const STT_FAIL_LIMIT = 2;
let sttFailStreak = 0;

let handsFree = true;
try { if (LS.get(WEB_KEYS.hf) === '0') handsFree = false; } catch(e){}
let robotVoiceOn = true;
try { if (LS.get(WEB_KEYS.robotVoice) === '0') robotVoiceOn = false; } catch(e){}
let robotListenOn = false;
let robotSR = null;
let robotSRRunning = false;
let robotSRFails = 0;
let robotRestartTimer = null;
let robotOneShotActive = false;
let robotOneShotSR = null;
let robotOneShotTimer = null;
let robotOneShotStartTimer = null;
let robotOneShotLingerTimer = null;
let robotOneShotAttempts = 0;
let robotOneShotCleanTries = 0;
let robotOneShotInterim = '';
let robotOneShotCmdTimer = null;
let robotOneShotCmdPending = '';
let robotVoiceTurn = false;
let ansAudioEl = null;
let ansAudioBtn = null;

/* ═══════════════════════════════════════════════════════════════
   v1.6.2 — 단일 마이크 오디오 락 (MicLock)
   앱 전체에서 SpeechRecognition 인스턴스 / 마이크 점유는 항상 1개만 살아 있게 한다.
   owner: 'room'(면접 답변) · 'welcome' · 'robot'(상시 피키 명령 듣기) · 'oneshot'(피키 1회 듣기) · 'coach'(옆자리 AI 코치)
   ═══════════════════════════════════════════════════════════════ */
const MicLock = {
  owner: null,
  history: [],
  stopOthers(owner){
    const prev = this.owner;
    if (!prev || prev === owner) return;
    try {
      if (prev === 'room'){ try { if (typeof Rec !== 'undefined' && Rec.active) Rec.cancel(); } catch(e){} }
      else if (prev === 'robot'){ try { if (typeof stopRobotSR === 'function') stopRobotSR(); } catch(e){} }
      else if (prev === 'oneshot'){ try { if (typeof stopRobotOneShot === 'function') stopRobotOneShot(true); } catch(e){} }
      else if (prev === 'welcome'){ try { if (typeof Welcome !== 'undefined' && Welcome.stopSR) Welcome.stopSR(); } catch(e){} }
      else if (prev === 'coach'){ try { if (window.PICK_LIVE && PICK_LIVE.stopCoachMic) PICK_LIVE.stopCoachMic(); } catch(e){} }
      try { if (typeof SmartBarge !== 'undefined' && (SmartBarge.active || SmartBarge.starting)) SmartBarge.disarm(); } catch(e){}
    } catch(e){}
  },
  acquire(owner){
    if (this.owner && this.owner !== owner) this.stopOthers(owner);
    this.owner = owner || null;
    if (owner && this.history[this.history.length - 1] !== owner){
      this.history.push(owner);
      if (this.history.length > 60) this.history = this.history.slice(-30);
    }
    return this.owner;
  },
  release(owner){ if (!owner || this.owner === owner) this.owner = null; },
  is(owner){ return this.owner === owner; }
};

/* v1.6.2 — 홍보 영상(피키 오프닝 #brandVideo 등 <video>)이 다른 탭·면접실·리포트·모달 뒤에서 계속 돌지 않게 즉시 정지 */
function stopPromoVideos(reason){
  try {
    document.querySelectorAll('video').forEach(v => {
      if (!v) return;
      try {
        if (typeof v.pause === 'function' && !v.paused) v.pause();
        try { v.muted = true; } catch(e){}
        try { if (v.readyState > 0 && v.currentTime > 0) v.currentTime = 0; } catch(e){}
      } catch(e){}
    });
  } catch(e){}
  try {
    if (typeof Intro !== 'undefined' && Intro.isOpen()){
      Intro.clearWatchdog && Intro.clearWatchdog();
      Intro.close(reason || 'stop');
    }
  } catch(e){}
}

/* ── ① TTS: 추가 질문 · 로봇 · 코칭 음성 피드백 (Web Speech Synthesis) ── */
/* TTS 글자수 기반 최대 발화 시간 — 안드로이드 Chrome 은 speechSynthesis 의 onend 가 오지 않는 버그가 있어
   onend/onerror 가 없어도 이 시간이 지나면 반드시 다음 단계로 넘어간다. */
function ttsMaxMs(text){
  const len = String(text || '').length;
  return Math.max(1800, Math.min(60000, 1000 + len * 220));
}
/* v1.4.8 — AI 답변 끊김·버퍼링 근본 수정 (안드로이드 실기기)
   ① 긴 문장을 통째로 speak 하면(특히 안드로이드 Chromium) ~12~15초에서 말이 뚝 끊기거나 onend 가 오지 않는다.
      → 문장 단위(한국어 60자·영어 130자)로 나눠 이어 말하고, 청크 사이에는 speechSynthesis.cancel() 을 부르지 않는다(자연 연결).
   ② 말하기 전 무조건 speechSynthesis.cancel() → speak() 를 같은 틱에 부르면 Chromium 이 새 발화를 버리거나 바로 끊는다.
      → 엔진이 실제로 말하고 있을 때만 cancel 하고, 안드로이드는 짧은 간격(80ms) 뒤 speak 한다. */
const TTS_CHUNK_CHARS = { ko: 60, en: 130 };
const TTS_CANCEL_GAP_MS = IS_ANDROID ? 80 : 0;
function ttsChunkLimit(lang){ return lang === 'en' ? TTS_CHUNK_CHARS.en : TTS_CHUNK_CHARS.ko; }
function ttsChunks(text, lang){
  const raw = String(text || '').replace(/\s+/g, ' ').trim();
  if (!raw) return [];
  const lim = ttsChunkLimit(lang);
  if (raw.length <= lim) return [raw];
  const parts = raw.split(/(?<=[.!?。？！])\s+/).map(s => s.trim()).filter(Boolean);
  const out = [];
  const splitLong = (p) => {
    const bits = p.split(/(?<=[,，、;；:])\s*/).filter(Boolean);
    let cur = '';
    for (const b of bits){
      if (b.length > lim){
        if (cur){ out.push(cur); cur = ''; }
        let rest = b;
        while (rest.length > lim){
          let cut = rest.lastIndexOf(' ', lim);
          if (cut < Math.floor(lim * 0.5)) cut = lim;
          out.push(rest.slice(0, cut).trim());
          rest = rest.slice(cut).trim();
        }
        if (rest) cur = rest;
        continue;
      }
      if (cur && (cur.length + 1 + b.length) > lim){ out.push(cur); cur = b; }
      else cur = cur ? (cur + ' ' + b) : b;
    }
    if (cur) out.push(cur);
  };
  let cur = '';
  for (const p of (parts.length ? parts : [raw])){
    if (p.length > lim){ if (cur){ out.push(cur); cur = ''; } splitLong(p); continue; }
    if (cur && (cur.length + 1 + p.length) > lim){ out.push(cur); cur = p; }
    else cur = cur ? (cur + ' ' + p) : p;
  }
  if (cur) out.push(cur);
  const fin = out.filter(Boolean);
  return fin.length ? fin : [raw];
}
const TTS = {
  voices: [],
  speaking: false,
  _curText: '',
  _fin: null,
  _lastPromise: null,
  _seq: 0,
  _chunks: [],
  load(){
    if (!TTS_SUPPORTED) return;
    try { this.voices = window.speechSynthesis.getVoices() || []; } catch(e){ this.voices = []; }
  },
  pick(lang, gender){
    const want = lang === 'en' ? 'en' : 'ko';
    const list = (this.voices || []).filter(v => String(v.lang || '').toLowerCase().indexOf(want) === 0);
    if (!list.length) return null;
    const fem = /(female|여성|woman|yuna|heami|sunhi|seoyeon|jiyu|samantha|victoria|karen|moira|tessa|fiona|zira|aria|jenny)/i;
    const mal = /(male|남성|man\b|injoon|gook|minsu|jaewon|daniel|alex|david|mark\b|guy|george)/i;
    const scored = list.map(v => {
      let s = v.default ? 0.5 : 0;
      if (gender === 'female'){ if (fem.test(v.name)) s += 2; if (mal.test(v.name)) s -= 2; }
      else { if (mal.test(v.name)) s += 2; if (fem.test(v.name)) s -= 2; }
      return { v, s };
    });
    scored.sort((a, b) => b.s - a.s);
    return scored[0].v;
  },
  speak(text, opt){
    const str = String(text || '');
    const p = new Promise(resolve => {
      const force = !!(opt && opt.force);
      if (!TTS_SUPPORTED || !str || (!force && (!robotVoiceOn || audioMuted))){ resolve(false); return; }
      const synth = window.speechSynthesis;
      const lang = (opt && opt.lang) || 'ko';
      const gender = (opt && opt.gender) || voiceGender;
      const chunks = ttsChunks(str, lang);
      this._chunks = chunks;
      let done = false;
      let chunkTimer = null, noStart = null, startGuard = null, gapTimer = null, nextTimer = null;
      const clearTimers = () => {
        if (chunkTimer){ clearTimeout(chunkTimer); chunkTimer = null; }
        if (noStart){ clearTimeout(noStart); noStart = null; }
        if (startGuard){ clearTimeout(startGuard); startGuard = null; }
        if (gapTimer){ clearTimeout(gapTimer); gapTimer = null; }
        if (nextTimer){ clearTimeout(nextTimer); nextTimer = null; }
      };
      const fin = (v, cancelSpeech) => {
        if (done) return; done = true;
        clearTimers();
        const wasCur = (this._fin === fin);
        if (wasCur){ this.speaking = false; this._fin = null; }
        if (cancelSpeech){ try { synth.cancel(); } catch(e){} }
        try { syncRobotListen(); } catch(e){}
        /* v1.4.4 — 발화 종료 → Barge-in 감시 정지·중단 바 숨김 */
        if (wasCur){ this._curText = ''; try { onTtsSpeakEnd(); } catch(e){} }
        resolve(v);
      };
      try {
        /* 안드로이드 Chrome 은 음성 목록이 늦게 채워질 때가 있어 말하기 직전에 한 번 더 새로 읽는다 */
        if (!this.voices.length){ try { this.load(); } catch(e){} }
        const wasActive = this.speaking || !!(synth && (synth.speaking || synth.pending));
        const prev = this._fin; this._fin = null;
        if (prev){ try { prev(false); } catch(e){} }
        const seq = ++this._seq;
        this.speaking = true;
        this._fin = fin;
        this._curText = str;
        /* v1.4.8 — AI 발화 시작 시 백그라운드 듣기(연속 SR)를 먼저 내린다: 안드로이드에서 TTS 와 SR 동시 가동은 오디오 포커스 충돌로 TTS 가 끊긴다 */
        try { if (robotSRRunning) stopRobotSR(); } catch(e){}
        try { onTtsSpeakStart(str); } catch(e){}
        try { if (!Rec.active) setRobotMood('speaking'); } catch(e){}

        const speakChunk = (i, started0) => {
          if (done || seq !== this._seq) return;
          let started = started0;
          if (i >= chunks.length){ fin(true); return; }
          try {
            const u = new SpeechSynthesisUtterance(chunks[i]);
            u.lang = lang === 'en' ? 'en-US' : 'ko-KR';
            const v = this.pick(lang, gender);
            if (v) u.voice = v;
            u.rate = lang === 'en' ? 1.0 : 1.02;
            u.pitch = gender === 'female' ? 1.12 : 0.82;
            u.onstart = () => { started = true; if (startGuard){ clearTimeout(startGuard); startGuard = null; } try { if (typeof SmartBarge !== 'undefined') SmartBarge.onUtterStart(); } catch(e){} };
            u.onend = () => {
              if (done || seq !== this._seq) return;
              if (chunkTimer){ clearTimeout(chunkTimer); chunkTimer = null; }
              if (i + 1 < chunks.length){
                /* 다음 청크는 cancel 없이 이어 말한다 (자연 연결 · 버퍼링 없음) */
                nextTimer = setTimeout(() => { nextTimer = null; if (!done && seq === this._seq) speakChunk(i + 1, true); }, 0);
              } else fin(true);
            };
            u.onerror = () => {
              if (done || seq !== this._seq) return;
              if (chunkTimer){ clearTimeout(chunkTimer); chunkTimer = null; }
              if (i + 1 < chunks.length){
                nextTimer = setTimeout(() => { nextTimer = null; if (!done && seq === this._seq) speakChunk(i + 1, true); }, 0);
              } else fin(false);
            };
            synth.speak(u);
            try { if (synth.paused) synth.resume(); } catch(e){}
            /* 안전장치 ① — 글자수 기반 최대 타임아웃: onend 가 안 와도 그 청크를 끝내고 다음 청크로 넘어간다 */
            chunkTimer = setTimeout(() => {
              chunkTimer = null;
              if (done || seq !== this._seq) return;
              if (i + 1 < chunks.length){
                try { synth.cancel(); } catch(e){}
                if (TTS_CANCEL_GAP_MS > 0) gapTimer = setTimeout(() => { gapTimer = null; if (!done && seq === this._seq) speakChunk(i + 1, true); }, TTS_CANCEL_GAP_MS);
                else speakChunk(i + 1, true);
              }
              else fin(false, true);
            }, ttsMaxMs(chunks[i]));
            if (i === 0){
              /* 안전장치 ② — 음성 목록이 비어 있고 엔진이 말을 시작(onstart)하지도 않은 무음 TTS 환경 */
              if (!this.voices.length) noStart = setTimeout(() => { if (!done && !started) fin(false, true); }, 400);
              /* 안전장치 ③ (v1.4) — 자동 재생이 브라우저 정책으로 막혀 onstart 가 오지 않을 때 빠르게 포기 */
              if (opt && opt.startTimeoutMs) startGuard = setTimeout(() => { if (!done && !started) fin(false, true); }, Math.max(120, Number(opt.startTimeoutMs) || 900));
            }
          } catch(e){ fin(false); }
        };

        if (wasActive){
          /* 이전 발화가 아직 엔진을 붙잡고 있으면 한 번만 취소하고 잠시 뒤(안드로이드 80ms) 시작 */
          try { synth.cancel(); } catch(e){}
          gapTimer = setTimeout(() => { gapTimer = null; if (!done && seq === this._seq) speakChunk(0, false); }, TTS_CANCEL_GAP_MS);
        } else {
          speakChunk(0, false);
        }
      } catch(e){ fin(false); }
    });
    this._lastPromise = p;
    return p;
  },
  stop(){ this.cancel(); },
  cancel(){
    if (!TTS_SUPPORTED) return;
    /* v1.4.5 — 0ms 즉시 정지: 어떤 JS 처리보다 먼저 브라우저 음성 엔진을 끊는다 */
    try { window.speechSynthesis.cancel(); } catch(e){}
    this._seq += 1;
    const f = this._fin; this._fin = null;
    this.speaking = false;
    this._curText = '';
    /* v1.4.4 — 다른 경로로 TTS가 끊기면 모범답안 시뮬레이션도 함께 멈춘다 */
    try { if (typeof ModelSim !== 'undefined' && ModelSim.active) haltModelSim(); } catch(e){}
    try { onTtsSpeakEnd(); } catch(e){}
    try { if (f) f(false); } catch(e){}
  }
};
if (TTS_SUPPORTED){
  TTS.load();
  try { window.speechSynthesis.onvoiceschanged = () => TTS.load(); } catch(e){}
}

/* ═══════════════════════════════════════════════════════════════════════
   v1.4.4 — 음성인식 고도화(대안 0~4 + 한글 자모 퍼지 매칭) · 모범답안 음성 시뮬레이션 · Barge-in
   ═══════════════════════════════════════════════════════════════════════ */
const SR_MAX_ALT = 5; /* 모든 SpeechRecognition 인스턴스에 maxAlternatives = 5 */
const HANGUL_INIT = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const HANGUL_MED = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const HANGUL_FIN = ['', 'ㄱ','ㄲ','ㄳ','ㄴ','ㄵ','ㄶ','ㄷ','ㄹ','ㄺ','ㄻ','ㄼ','ㄽ','ㄾ','ㄿ','ㅀ','ㅁ','ㅂ','ㅄ','ㅅ','ㅆ','ㅇ','ㅈ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
function hangulToJamo(s){
  let out = '';
  for (const ch of String(s || '').toLowerCase()){
    const code = ch.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3){
      const n = code - 0xAC00;
      out += HANGUL_INIT[Math.floor(n / 588)] + HANGUL_MED[Math.floor((n % 588) / 28)] + (HANGUL_FIN[n % 28] || '');
    } else if (/[a-z0-9]/.test(ch)) out += ch;
  }
  return out;
}
const JAMO_SIM_GROUPS = ['ㄱㅋㄲ', 'ㄷㅌㄸ', 'ㅂㅍㅃ', 'ㅅㅆ', 'ㅈㅊㅉ', 'ㅁㅂㅍ', 'ㅇㅎ', 'ㄴㅁㅇ', 'ㄹㄴ', 'ㅏㅓㅗㅜㅡㅣ', 'ㅐㅔㅒㅖ'];
function jamoSubCost(a, b){
  if (a === b) return 0;
  for (const g of JAMO_SIM_GROUPS){ if (g.indexOf(a) >= 0 && g.indexOf(b) >= 0) return 0.5; }
  return 1;
}
function jamoDistance(a, b){
  const n = a.length, m = b.length;
  if (!n) return m; if (!m) return n;
  let prev = new Array(m + 1), cur = new Array(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = j;
  for (let i = 1; i <= n; i++){
    cur[0] = i;
    for (let j = 1; j <= m; j++){
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + jamoSubCost(a[i - 1], b[j - 1]));
    }
    const t = prev; prev = cur; cur = t;
  }
  return prev[m];
}
function jamoSimilarity(a, b){
  const ja = hangulToJamo(a), jb = hangulToJamo(b);
  if (!ja || !jb) return 0;
  if (ja === jb) return 1;
  return Math.max(0, 1 - jamoDistance(ja, jb) / Math.max(ja.length, jb.length));
}
const FUZZ_FILLER_RE = /(알려줘요|알려줘|알려|보여줘요|보여줘|보여|들려줘요|들려줘|들려|말해줘요|말해줘|말해|해줘요|해줘|해요|주세요|줘요|줘|좀|지금|바로|다시|한번|한\s*번|부탁해요|부탁해|이제|그냥|저기요|저기|제발|켜줘|열어줘|열어|보기|듣고\s*싶어|듣고싶어|듣고|듣기|싶어요|싶어|할래요|할래|할게|볼래|볼게|들을래|들을게|버전|으로|해)/g;
const FUZZ_TARGETS = {
  sample: ['모범답안', '모범답변', '모은답안', '모은다면', '모험다음', '무덤답안', '모범다반', '보범답안', '모범담안', '모법답안', '못본답안', '모든답안', '모음답안', '모델답안', '답안알려', '예시답변', '샘플답변', '모범방안'],
  roomstop: ['그만', '그만해', '그만해줘', '구만', '그만둘래', '그만할래', '그만할게', '그만하고싶어', '멈춰', '멈춰줘', '멈춰요', '중단', '끝내', '끝내줘', '종료', '스톱'],
  langKo: ['한국말', '한국어', '한궁말', '항국말', '한글', '국문', '우리말'],
  langEn: ['영어', '영문', '잉글리시', '잉글리쉬', '잉글레시', 'english'],
};
function fuzzCoreOf(text){
  let t = normalizeCmd(text);
  let core = t.replace(FUZZ_FILLER_RE, '').replace(/\s+/g, '');
  core = core.replace(/(로|으로)$/, '');
  return core;
}
/* 한글 발음·자모 유사도 퍼지 명령 매칭 — 짧은 발화 & 답변 신호 없음일 때만 (오탐 방지) */
function fuzzyMatchCommand(raw){
  const text = normalizeCmd(raw);
  if (!text) return null;
  /* v1.4.5 — “잠깐/잠시만/잠깐 멈춰”는 소프트 인터럽트(종료 아님) — 퍼지 종료 매칭에서 제외 */
  try { if (BARGE_HOLD_RE.test(text)) return null; } catch(e){}
  const compact = text.replace(/\s+/g, '');
  if (compact.length > 24) return null;
  if (ROOM_ANSWER_SIGNAL_RE.test(text)) return null;
  if (/(그만\s*(?:두|둔|둘|두었|두고)|그만큼)/.test(text)) return null;
  const core = fuzzCoreOf(text);
  if (!core || core.length > 10 || !/[가-힣a-z]/.test(core)) return null;
  let best = { intent: null, score: 0 };
  const test = (intent, targets, th) => {
    for (const tg of targets){
      const s = jamoSimilarity(core, tg);
      if (s >= th && s > best.score) best = { intent, score: s };
    }
  };
  test('sample', FUZZ_TARGETS.sample, 0.62);
  test('roomstop', FUZZ_TARGETS.roomstop, 0.60);
  test('langKo', FUZZ_TARGETS.langKo, 0.75);
  test('langEn', FUZZ_TARGETS.langEn, 0.75);
  if (!best.intent) return null;
  if (best.intent === 'langKo') return { intent: 'roomlang', lang: 'ko', score: best.score };
  if (best.intent === 'langEn') return { intent: 'roomlang', lang: 'en', score: best.score };
  return { intent: best.intent, score: best.score };
}
/* SpeechRecognition 결과 r 의 대안 후보 0~4번 transcript 목록 */
function srAltTexts(r, maxN){
  const out = [];
  if (!r) return out;
  let n = 1;
  try { n = Math.max(1, Math.min(maxN || SR_MAX_ALT, Number(r.length) || 1)); } catch(e){ n = 1; }
  for (let k = 0; k < n; k++){
    let t = '';
    try { t = String((r[k] && r[k].transcript) || '').trim(); } catch(e){ t = ''; }
    if (t) out.push(t);
  }
  return out;
}
function robotTextHasIntent(text, room){
  if (!text) return false;
  try {
    if (room){ const rc = parseRoomVoiceCommand(text); if (rc && rc.intent) return true; }
    const rb = parseRobotCommand(text); if (rb && rb.intent !== 'unknown') return true;
    const fz = fuzzyMatchCommand(text); if (fz && fz.intent) return true;
    if (!room && (ONB_JUNIOR_RE.test(text) || ONB_EXEC_RE.test(text) || ONB_EN_RE.test(text) || ONB_KO_RE.test(text) || ONB_CANCEL_RE.test(text) || extractJobFromText(text))) return true;
  } catch(e){}
  return false;
}
/* 0번 후보보다 1~4번 대안에서 명령 의도가 잡히면 그 대안을 우선 사용 */
function pickBestAltText(alts, primary, room){
  const list = (alts || []).filter(Boolean);
  for (const a of list){ if (robotTextHasIntent(a, room)) return a; }
  return primary || (list[0] || '');
}
/* v1.4.18 — 누적형 결과 배열에서 앞말이 자란 조각(“대한”, “대한 피터”)이 최신 문장(“대한 피터 방”)보다
   먼저 명령 의도로 잡혀 선택되지 않도록, 최신 문장의 접두 조각인 대안은 걸러낸다. */
function filterCumulativeAlts(alts, primary){
  const cp = s => String(s || '').replace(/\s+/g, '');
  const p = cp(primary);
  const list = (alts || []).filter(Boolean);
  if (!p) return list;
  const out = list.filter(a => { const c = cp(a); return c && !(c !== p && p.startsWith(c)); });
  return out.length ? out : list;
}

/* ── 모범답안 실제 음성 시뮬레이션 ── */
const SIM_BAR_TEXT_KO = "🔊 모범답안 시뮬레이션 중 · '그만' 말하거나 탭하면 멈춤";
const SIM_BAR_TEXT_EN = "🔊 Simulating the model answer · say 'stop' or tap to stop";
const BARGE_BAR_TEXT_KO = '🛑 말 끊고 말하기 / 그만';
const BARGE_BAR_TEXT_EN = '🛑 Interrupt & speak / stop';
/* v1.4.8 — 에코 위험 기기(안드로이드)에서는 마이크 감시 대신 탭으로 끊기 */
const BARGE_BAR_TEXT_TAP_KO = '🛑 AI가 말하는 중 · 끊고 말하려면 탭';
const BARGE_BAR_TEXT_TAP_EN = '🛑 AI is speaking · tap to interrupt';
const SIM_BAR_TEXT_TAP_KO = '🔊 모범답안을 들려드리는 중 · 탭하면 멈춤';
const SIM_BAR_TEXT_TAP_EN = '🔊 Playing the model answer · tap to stop';
/* v1.4.5 — Barge-in 고도화 상수 */
const BARGE_START_DELAY_MS = 120; /* TTS 시작 후 감시 인식기 가동 지연 (v1.4.4 280ms → 120ms: 첫 음절부터 잡는다) */
const BARGE_RESTART_MS = 70;      /* 감시 인식기 onend 후 재시동 지연 (v1.4.4 260ms → 70ms: 인식 공백 최소화) */
const BARGE_VAD_GUARD_MS = 350;   /* v1.4.5 — TTS 시작 직후 스피커 초기 잔향만 피하는 가드(이후 사람 목소리 시작 신호엔 즉시 반응) */
const BARGE_CAPTURE_MS = 2200;    /* v1.4.5 — VAD 로 끊은 뒤 첫 인식 결과를 기다리는 최대 시간 */
/* v1.4.8 — 에코 위험 기기(안드로이드·삼성 인터넷): 스피커 소리가 마이크로 그대로 들어와 onspeechstart 가
   자기 TTS 를 사람 목소리로 오인 → 즉시 컷(cancel)을 반복하는 ‘끊김·버퍼링’의 주원인이었습니다.
   또 TTS 와 SpeechRecognition 을 동시에 켜면 안드로이드에서 오디오 포커스·마이크를 뺐어 TTS 가 끊깁니다.
   → 이 기기들에서는 AI 발화 중 마이크 감시(자동 VAD 컷)를 끄고, 화면의 🛑 중단 바 탭(또는 🎤 탭)으로만 끊습니다. */
const BARGE_ECHO_RISK = IS_ANDROID || /SamsungBrowser/i.test(navigator.userAgent || '');
const BARGE_MIC_WATCH = !BARGE_ECHO_RISK;
/* “잠깐/잠시만/잠깐 멈춰” 소프트 인터럽트 — 면접을 끝내지 않고 AI 말만 끊고 마이크를 연다 */
const BARGE_HOLD_RE = /^(?:(?:잠깐|잠시)(?:만|요|만요)?(?:\s*(?:멈춰|멈춰줘|멈춰요|멈춰주세요|기다려|기다려줘|기다려요|해줘|해요|주세요))*|(?:wait|hold\s*on|one\s*second|just\s*a\s*second)(?:\s*(?:a\s*second|please|now))*)$/;
const ModelSim = { active: false, token: 0, model: '', lang: 'ko', en: false, chunks: [], idx: 0 };

function modelSimChunks(text, en){
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) return [];
  /* v1.4.8 — 청크 상한을 TTS 청크 상한과 맞춤(한국어 60자·영어 130자): 한 청크가 안드로이드 Chromium 한계(~15초)를 넘지 않게 */
  const lim = en ? 130 : 60;
  let parts = t.split(/(?<=[.!?。？！])\s+/).map(s => s.trim()).filter(Boolean);
  if (!parts.length) parts = [t];
  const out = [];
  let cur = '';
  for (const p of parts){
    if (cur && (cur.length + 1 + p.length) > lim){ out.push(cur); cur = p; }
    else cur = cur ? (cur + ' ' + p) : p;
  }
  if (cur) out.push(cur);
  const fin = [];
  for (const c of out){
    if (c.length <= lim + 30){ fin.push(c); continue; }
    for (let i = 0; i < c.length; i += lim) fin.push(c.slice(i, i + lim));
  }
  return fin.length ? fin : [t];
}
function setSimBar(on, en, kind){
  const bar = $('#simBar');
  if (!bar) return;
  bar.hidden = !on;
  if (!on) return;
  const k = (kind || ModelSim.kind || 'sample');
  const T = {
    sample: BARGE_MIC_WATCH ? (en ? SIM_BAR_TEXT_EN : SIM_BAR_TEXT_KO) : (en ? SIM_BAR_TEXT_TAP_EN : SIM_BAR_TEXT_TAP_KO),
    coach: BARGE_MIC_WATCH ? (en ? "🔊 Playing the coaching · say 'stop' or tap to stop" : "🔊 코칭을 들려드리는 중 · '그만' 말하거나 탭하면 멈춤")
                           : (en ? '🔊 Playing the coaching · tap to stop' : '🔊 코칭을 들려드리는 중 · 탭하면 멈춤'),
    qvar: BARGE_MIC_WATCH ? (en ? "🔊 Reading the question types · say 'stop' or tap to stop" : "🔊 질문 유형을 들려드리는 중 · '그만' 말하거나 탭하면 멈춤")
                          : (en ? '🔊 Reading the question types · tap to stop' : '🔊 질문 유형을 들려드리는 중 · 탭하면 멈춤')
  };
  bar.textContent = T[k] || T.sample;
  bar.classList.toggle('is-en', !!en);
}
function haltModelSim(){
  const was = ModelSim.active;
  ModelSim.active = false; ModelSim.token += 1;
  setSimBar(false, ModelSim.en);
  return was;
}
/* “모범답안을 직접 들려드릴게요.” 멘트 후 모범답안 전문을 문장 단위 TTS로 실제 시뮬레이션
   v1.4.9 — opt.intro 로 첫 멘트를 바꿀 수 있다(“다른 모범답안을 들려드릴게요.”) */
function simulateModelAnswer(modelText, opt){
  const room = $('#aiRoom'); if (!room || room.hidden) return false;
  const text = String(modelText || '').replace(/\s+/g, ' ').trim();
  if (!text) return false;
  const en = (opt && opt.lang === 'en') || ai.lang === 'en';
  try { TTS.cancel(); } catch(e){}
  try { Flow._clear(); } catch(e){}
  try { stopModelAudio(); } catch(e){}
  try { $('#qAudio').pause(); } catch(e){}
  if (Rec.active) Rec.cancel();
  ModelSim.token += 1;
  const token = ModelSim.token;
  ModelSim.active = true; ModelSim.kind = 'sample'; ModelSim.model = text; ModelSim.lang = en ? 'en' : 'ko'; ModelSim.en = en;
  ModelSim.chunks = modelSimChunks(text, en); ModelSim.idx = 0;
  ai.preview = true; ai.phase = 'coaching';
  Flow.state = 'preview';
  setSimBar(true, en, 'sample');
  setFlowStrip('preview', en ? "🔊 Playing the model answer — say 'stop' or tap the bar to stop"
                             : "🔊 모범답안을 들려드리는 중 · '그만'이라고 말하거나 바를 누르면 멈춰요");
  setRobotMood('speaking');
  const intro = (opt && opt.intro) ? String(opt.intro) : (en ? "I'll read the model answer out loud for you." : '모범답안을 직접 들려드릴게요.');
  const seq = [intro].concat(ModelSim.chunks);
  const step = i => {
    if (!ModelSim.active || ModelSim.token !== token) return;
    if (i >= seq.length){ finishModelSim(token); return; }
    ModelSim.idx = i;
    TTS.speak(seq[i], { lang: ModelSim.lang, gender: voiceGender, force: !audioMuted }).then(() => {
      if (!ModelSim.active || ModelSim.token !== token) return;
      setTimeout(() => { if (ModelSim.active && ModelSim.token === token) step(i + 1); }, 30);
    });
  };
  step(0);
  return true;
}
/* v1.4.9 — 코칭 음성(의도·전략 / 질문 유형 / 루브릭의 모범답안 듣기)을 재생한다.
   모범답안 미리보기처럼 ai.phase·ai.preview 를 바꾸지 않고, 끝나면 하던 답변 단계로 자연스럽게 돌아간다. */
function speakCoachScript(text, opt){
  const room = $('#aiRoom'); if (!room || room.hidden) return false;
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) return false;
  const en = (opt && opt.lang === 'en') || ai.lang === 'en';
  const kind = (opt && opt.kind) || 'coach';
  try { TTS.cancel(); } catch(e){}
  try { Flow._clear(); } catch(e){}
  try { stopModelAudio(); } catch(e){}
  try { $('#qAudio').pause(); } catch(e){}
  if (Rec.active) Rec.cancel();
  try { if (typeof SmartBarge !== 'undefined') SmartBarge.release(); } catch(e){}
  ModelSim.token += 1;
  const token = ModelSim.token;
  const inPreview = !!(ai.phase === 'coaching' && ai.preview);
  ModelSim.active = true; ModelSim.kind = kind; ModelSim.model = t; ModelSim.lang = en ? 'en' : 'ko'; ModelSim.en = en;
  ModelSim.chunks = modelSimChunks(t, en); ModelSim.idx = 0;
  Flow.state = inPreview ? 'preview' : 'coach';
  setSimBar(true, en, kind);
  setFlowStrip(inPreview ? 'preview' : 'coach', en ? "🔊 Playing the coaching — say 'stop' or tap the bar to stop"
                                                   : "🔊 코칭을 들려드리는 중 · '그만'이라고 말하거나 바를 누르면 멈춰요");
  setRobotMood('speaking');
  const intro = (opt && opt.intro) ? String(opt.intro) : (en ? 'Let me explain the coaching point.' : '코칭 내용을 알려드릴게요.');
  const seq = intro ? [intro].concat(ModelSim.chunks) : ModelSim.chunks;
  const step = i => {
    if (!ModelSim.active || ModelSim.token !== token) return;
    if (i >= seq.length){ finishModelSim(token); return; }
    ModelSim.idx = i;
    TTS.speak(seq[i], { lang: ModelSim.lang, gender: voiceGender, force: !audioMuted }).then(() => {
      if (!ModelSim.active || ModelSim.token !== token) return;
      setTimeout(() => { if (ModelSim.active && ModelSim.token === token) step(i + 1); }, 30);
    });
  };
  step(0);
  return true;
}
function finishModelSim(token){
  if (!ModelSim.active || ModelSim.token !== token) return;
  const kind = ModelSim.kind || 'sample';
  ModelSim.active = false;
  const en = ModelSim.en;
  setSimBar(false, en, kind);
  if (ai.phase === 'coaching' && ai.preview){
    const doneMsg = (kind === 'sample')
      ? (en ? 'That was the model answer — say “next question” or answer it yourself.'
            : '모범답안 시뮬레이션이 끝났어요 — “다음 질문”이라고 말하거나 직접 답해 보세요.')
      : (en ? 'Coaching finished — say “next question” or answer it yourself.'
            : '코칭을 마쳤어요 — “다음 질문”이라고 말하거나 직접 답해 보세요.');
    if (handsFree && !Flow.paused){
      Flow.state = 'listening';
      setFlowStrip('listening', '🎙️ ' + doneMsg);
      setRobotMood('answering');
      Rec.start('answer');
    } else {
      Flow.state = 'idle';
      setFlowStrip('idle', '📖 ' + doneMsg);
      setRobotMood('idle');
    }
    return;
  }
  if (ai.phase === 'answering'){
    /* v1.4.9 — 루브릭의 🔊 의도·전략 / 🔊 모범답안 / 질문 유형 듣기 뒤 답변 단계로 복귀 */
    if (handsFree && !Flow.paused){
      Flow.state = 'listening';
      setFlowStrip('listening', en ? '🎙️ Listening — answer whenever you are ready' : '🎙️ 이어서 답해 보세요 — 준비되면 말씀해 주세요');
      setRobotMood('answering');
      Rec.start('answer', { fast: true });
    } else {
      Flow.state = 'idle';
      setFlowStrip('idle', en ? '✏️ Now answer the question' : '✏️ 이제 답해 보세요');
      setRobotMood('idle');
    }
  }
}
/* v1.4.5 — VAD 에코 오작동으로 끊긴 모범답안 시뮬레이션을 중단된 청크부터 이어서 재생 */
function resumeModelSim(fromIdx){
  if (!ModelSim.model || !ModelSim.chunks || !ModelSim.chunks.length) return false;
  const en = ModelSim.lang === 'en';
  const token = ++ModelSim.token;
  ModelSim.active = true;
  ModelSim.idx = Math.max(0, Math.min(ModelSim.chunks.length - 1, fromIdx | 0));
  try { Flow._clear(); } catch(e){}
  Flow.state = 'preview';
  ai.preview = true; ai.phase = 'coaching';
  setSimBar(true, en, ModelSim.kind || 'sample');
  setFlowStrip('preview', en ? "🔊 Playing the model answer — say 'stop' or tap the bar to stop"
                             : "🔊 모범답안을 들려드리는 중 · '그만'이라고 말하거나 바를 누르면 멈춰요");
  setRobotMood('speaking');
  const step = i => {
    if (!ModelSim.active || ModelSim.token !== token) return;
    if (i >= ModelSim.chunks.length){ finishModelSim(token); return; }
    ModelSim.idx = i;
    TTS.speak(ModelSim.chunks[i], { lang: ModelSim.lang, gender: voiceGender, force: !audioMuted }).then(() => {
      if (!ModelSim.active || ModelSim.token !== token) return;
      setTimeout(() => { if (ModelSim.active && ModelSim.token === token) step(i + 1); }, 30);
    });
  };
  step(ModelSim.idx);
  return true;
}
/* “그만”·“이제 그만 듣고 싶어” 또는 상태 바 탭 → 즉시 시뮬레이션 TTS를 끊고 대기 상태로 */
function stopModelSimulation(opt){
  const kind = ModelSim.kind || 'sample';
  const was = haltModelSim();
  if (!was) return false;
  try { TTS.stop(); } catch(e){}
  const en = ModelSim.en;
  if (ai.phase === 'coaching' && ai.preview){
    const msg = (kind === 'sample')
      ? (en ? 'Model answer stopped — say “next question” or answer it yourself.'
            : '모범답안 시뮬레이션을 멈췄어요 — “다음 질문”이라고 말하거나 직접 답해 보세요.')
      : (en ? 'Coaching stopped — say “next question” or answer it yourself.'
            : '코칭을 멈췄어요 — “다음 질문”이라고 말하거나 직접 답해 보세요.');
    if (handsFree && !Flow.paused && !(opt && opt.noListen)){
      Flow.state = 'listening';
      setFlowStrip('listening', '🎙️ ' + msg);
      setRobotMood('answering');
      Rec.start('answer');
    } else {
      Flow.state = 'idle';
      setFlowStrip('idle', '📖 ' + msg);
      setRobotMood('idle');
    }
    return true;
  }
  if (ai.phase === 'answering'){
    const msg = en ? 'Stopped — go ahead and answer whenever you are ready.' : '멈췄어요 — 준비되면 답해 보세요.';
    if (handsFree && !Flow.paused && !(opt && opt.noListen)){
      Flow.state = 'listening';
      setFlowStrip('listening', '🎙️ ' + msg);
      setRobotMood('answering');
      Rec.start('answer', { fast: true });
    } else {
      Flow.state = 'idle';
      setFlowStrip('idle', '✏️ ' + msg);
      setRobotMood('idle');
    }
  }
  return true;
}
/* v1.4.9 — “다른 모범답안 / 또 다른 거 없어?”: 새 변주를 만들어 화면에 표시하고 즉시 들려준다 */
function nextModelAnswerNow(){
  const room = $('#aiRoom'); if (!room || room.hidden) return false;
  if (!(ai.phase === 'coaching' && ai.preview && $('#coachPreview'))) return showModelAnswerNow({ advance: true });
  const it = roomSampleItem(); if (!it) return false;
  const en = ai.lang === 'en';
  const v = SampleGen.next(it, ai.lang);
  if (!v) return false;
  paintPreviewSample(v);
  if (ai.mode === 'exec'){ const rb = rubricElByIdx(ai.stage); if (rb) paintRubricSample(rb, v); }
  simulateModelAnswer(v.text, { lang: ai.lang, intro: en ? 'Here is another model answer.' : '다른 모범답안을 들려드릴게요.' });
  return true;
}
/* v1.4.9 — 면접관의 의도·답변 전략·주의할 점 음성 코칭 */
function speakCoachGuide(kind){
  const room = $('#aiRoom'); if (!room || room.hidden) return false;
  const it = roomSampleItem(); if (!it) return false;
  const en = ai.lang === 'en';
  const script = (kind === 'intent') ? coachIntentScript(it, en)
               : (kind === 'strategy') ? coachStrategyScript(it, en)
               : (kind === 'caution') ? coachCautionScript(it, en)
               : coachIntentStrategyScript(it, en);
  if (!script){
    Robot.say(en ? 'There is no coaching note for this question.' : '이 질문에는 아직 코칭 내용이 없어요.', { speak: false, ms: 3500 });
    return false;
  }
  const intro = (kind === 'intent') ? (en ? 'Let me explain what the interviewer is really asking.' : '면접관의 의도와 핵심 전략을 알려드릴게요.')
              : (kind === 'strategy') ? (en ? 'Here is the answer strategy and what to watch out for.' : '답변 전략과 주의할 점을 알려드릴게요.')
              : (kind === 'caution') ? (en ? 'Here are the pitfalls to watch out for.' : '이 질문에서 꼭 주의할 점을 알려드릴게요.')
              : (en ? 'Let me walk through the intent, strategy and pitfalls.' : '면접관의 의도와 답변 전략, 주의할 점을 함께 알려드릴게요.');
  /* v1.4.18 — 루브릭 패널이 접혀 있으면 펼쳐 보여준다(미리보기 중에는 스크롤까지는 하지 않는다) */
  if (ai.mode === 'exec'){
    const rb = rubricElByIdx(ai.stage);
    if (rb){
      rb.open = true;
      if (!(ai.phase === 'coaching' && ai.preview)){ try { rb.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch(e){} }
    }
  }
  speakCoachScript(script, { kind: 'coach', intro });
  return true;
}
/* ═══════════════════════════════════════════════════════════════
   v1.4.18 — 03 면접관·코칭 탭 음성 지원
   “면접 코칭 해줘”·“코칭 탭 열어줘” → 즉시 03 면접관·코칭 탭으로 전환(스크롤 포함)하고
   핵심 코칭 프로그램·전달력/두괄식 팁을 피키 음성이 읽어준다. 탭 안의 🔊 코칭 안내 듣기 버튼도 같은 안내.
   ═══════════════════════════════════════════════════════════════ */
const CoachTab = { openCount: 0, speakCount: 0, lastScript: '', lastLang: '' };
const COACHING_GUIDE_SCRIPT = {
  ko: '면접픽 03 면접관·코칭 탭이에요. 10분 현직자 퀵 코칭은 1만 원이고, 20분 실무 코칭과 30분 HR·팀장 코칭으로 실전 피드백을 받을 수 있어요. 아래 멘탈·동기부여·이미지메이킹 강의도 신청할 수 있습니다. 답변은 결론부터 말하는 두괄식으로 — 결론, 근거, 사례, 마무리 순서로 말하고, 숫자와 기간을 붙여 60에서 90초로 또박또박 말하면 전달력이 좋아져요.',
  en: 'This is the Interviewer and Coaching tab. Book a ten-minute quick coaching session with a practitioner for ten thousand won, a twenty-minute practical coaching, or a thirty-minute HR and team-lead coaching. Below, you can also apply for mindset, motivation and image-making lectures. Lead your answer with the conclusion — conclusion, evidence, example, wrap-up — and support it with numbers and timeframes in sixty to ninety seconds.'
};
function coachingGuideLang(){
  const l = (typeof interviewLang !== 'undefined' && interviewLang) || (ai && ai.lang) || 'ko';
  return l === 'en' ? 'en' : 'ko';
}
function speakCoachingTabGuide(opt){
  const lang = (opt && opt.lang) || coachingGuideLang();
  const text = COACHING_GUIDE_SCRIPT[lang] || COACHING_GUIDE_SCRIPT.ko;
  try { TTS.cancel(); } catch(e){}
  try { if (typeof stopModelAudio === 'function') stopModelAudio(); } catch(e){}
  try { $('#qAudio').pause(); } catch(e){}
  CoachTab.speakCount += 1; CoachTab.lastScript = text; CoachTab.lastLang = lang;
  try { Robot.say(lang === 'en' ? 'Here is the coaching guide.' : '코칭 안내를 들려드릴게요.', { speak: false, ms: 4500, lang }); } catch(e){}
  try { setRobotMood('speaking'); } catch(e){}
  return TTS.speak(text, { lang, gender: voiceGender, force: !audioMuted });
}
function openCoachingTab(source){
  try { TTS.cancel(); } catch(e){}
  try { if (typeof SmartBarge !== 'undefined') SmartBarge.disarm(); } catch(e){}
  try { if (typeof Flow !== 'undefined' && Flow._clear) Flow._clear(); } catch(e){}
  try { if (typeof stopModelAudio === 'function') stopModelAudio(); } catch(e){}
  try { $('#qAudio').pause(); } catch(e){}
  try { if (Rec.active) Rec.cancel(); } catch(e){}
  try { if (typeof robotListenBubble === 'function') robotListenBubble(false); } catch(e){}
  switchTab('live');
  CoachTab.openCount += 1;
  const sec = $('#coachGuideSec');
  try { if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch(e){}
  try {
    const en = coachingGuideLang() === 'en';
    Robot.say(en ? 'Opening the Interviewer & Coaching tab — 01 returns you to the interview.' : '03 면접관·코칭 탭으로 이동했어요 — 01 탭으로 돌아가면 면접이 그대로 이어져요.', { speak: false, ms: 5000 });
  } catch(e){}
  try { speakCoachingTabGuide({ lang: coachingGuideLang(), source: source || 'command' }); } catch(e){}
  return true;
}
/* v1.4.9 — “이런 질문은 어떤 식으로 해?”: 같은 의도의 질문 유형(기본·압박·꼬리·실전)을 화면에 펼치고 음성으로 들려준다 */
function speakQvarHelp(onlyIdx){
  const room = $('#aiRoom'); if (!room || room.hidden) return false;
  const it = roomSampleItem(); if (!it) return false;
  const en = ai.lang === 'en';
  const qvs = Array.isArray(it.qVariants) ? it.qVariants : [];
  if (qvs.length <= 1){
    Robot.say(en ? 'This is the standard type. In the Executive track you can hear pressure and follow-up variants of the same intent.'
                 : '이 질문은 기본형이에요. 경력직·임원 스페셜 면접에서 같은 의도의 압박형·꼬리질문 유형을 들어보실 수 있어요.', { speak: false, ms: 4500 });
  }
  const sel = (onlyIdx != null) ? onlyIdx : 0;
  if (ai.mode === 'exec'){
    const rb = rubricElByIdx(ai.stage);
    if (rb){ rb.open = true; paintRubricQvar(rb, sel); try { rb.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch(e){} }
  } else if ($('#coachPreview')){
    paintPreviewQvar(sel);
  }
  const script = coachQvarScript(it, en, onlyIdx);
  if (!script) return false;
  const intro = (onlyIdx != null) ? (en ? 'Here is that type of question.' : '요청하신 유형의 질문을 들려드릴게요.')
                                  : (en ? 'Here are the question types that share the same intent.' : '같은 의도의 다른 질문 유형을 들려드릴게요.');
  speakCoachScript(script, { kind: 'qvar', intro });
  return true;
}
/* v1.4.9 — 루브릭 · 미리보기 카드의 버튼(이벤트 위임) → 음성/변주 동작 */
function buildPreviewSampleHTML(it, lang, variant){
  const en = lang === 'en';
  const bases = SampleGen.bases(it, lang);
  const qvs = (it && Array.isArray(it.qVariants) && it.qVariants.length) ? it.qVariants : [{ type: en ? 'Standard' : '기본형', text: (it && it.q) || '' }];
  const chips = bases.length > 1 ? bases.map((b, bi) => `<button type="button" class="cp-chip${variant.base === bi && !variant.frame ? ' is-on' : ''}" data-cp-act="sample-base" data-cp-base="${bi}" aria-label="${esc((en ? 'Sample ' : '예시 ') + (bi + 1))}">${bi + 1}</button>`).join('') : '';
  const qchips = qvs.length > 1 ? qvs.map((q, qi) => `<button type="button" class="cp-chip qv${qi === 0 ? ' is-on' : ''}" data-cp-act="qv" data-cp-qv="${qi}">${esc(q.type || (en ? 'Type ' + (qi + 1) : '유형 ' + (qi + 1)))}</button>`).join('') : '';
  return `
        <div class="cp-sample-bar"><span class="cp-sample-label">${esc(variant.label || '')}</span>${chips ? `<span class="cp-sample-chips">${chips}</span>` : ''}</div>
        <p>${esc(variant.text)}</p>
        <div class="cp-sample-btns" role="group" aria-label="${en ? 'Model answer controls' : '모범답안 음성·변주'}">
          <button type="button" class="btn btn-ghost btn-sm" data-cp-act="listen-sample">🔊 ${en ? 'Sample' : '모범답안'}</button>
          <button type="button" class="btn btn-ghost btn-sm" data-cp-act="next-sample">🔄 ${en ? 'More sample answers' : '다른 모범답안 더 보기'}</button>
          <button type="button" class="btn btn-ghost btn-sm" data-cp-act="listen-intent">🔊 ${en ? 'Intent · Strategy' : '의도·전략'}</button>
          ${qchips ? `<button type="button" class="btn btn-ghost btn-sm" data-cp-act="qvar-open">🔀 ${en ? 'Question types' : '질문 유형'}</button>` : ''}
        </div>
        ${qchips ? `<div class="cp-qvar" hidden><div class="cp-qvar-head"><b>🔀 ${en ? 'Same intent, different question types' : '같은 의도, 다른 질문 유형'}</b></div><div class="cp-qvar-chips">${qchips}</div><div class="cp-qvar-text">${esc((qvs[0] && qvs[0].text) || '')}</div><div class="cp-qvar-btns"><button type="button" class="btn btn-ghost btn-sm" data-cp-act="qv-listen">🔊 ${en ? 'Hear this type' : '이 질문 듣기'}</button><button type="button" class="btn btn-ghost btn-sm" data-cp-act="qv-all">🔊 ${en ? 'Hear all types' : '유형별 질문 모두 듣기'}</button></div></div>` : ''}`;
}
function handleCoachUIAction(btn){
  if (!btn) return false;
  const erAct = btn.getAttribute('data-er-act');
  const cpAct = btn.getAttribute('data-cp-act');
  const act = erAct || cpAct;
  if (!act) return false;
  const isPreview = !!cpAct;
  const en = ai.lang === 'en';
  if (act === 'sample-base'){
    const bi = Number(isPreview ? btn.getAttribute('data-cp-base') : btn.getAttribute('data-sample-base')) || 0;
    if (isPreview){
      const it = roomSampleItem();
      const v = SampleGen.selectBase(it, ai.lang, bi);
      paintPreviewSample(v);
      if (ai.mode === 'exec'){ const rb = rubricElByIdx(ai.stage); if (rb) paintRubricSample(rb, v); }
    } else {
      const rb = btn.closest('.exec-rubric');
      const idx = Number(rb && rb.getAttribute('data-er-idx'));
      const it = execItemByIdx(idx); if (!it) return false;
      const v = SampleGen.selectBase(it, ai.lang, bi);
      paintRubricSample(rb, v);
    }
    return true;
  }
  if (act === 'next-sample'){
    if (isPreview) return nextModelAnswerNow();
    const rb = btn.closest('.exec-rubric');
    const idx = Number(rb && rb.getAttribute('data-er-idx'));
    const it = execItemByIdx(idx); if (!it) return false;
    const v = SampleGen.next(it, ai.lang);
    if (!v) return false;
    paintRubricSample(rb, v);
    if (ai.stage === idx && ai.phase === 'coaching' && ai.preview && $('#coachPreview')) paintPreviewSample(v);
    speakCoachScript(v.text, { kind: 'sample', intro: en ? 'Here is another model answer.' : '다른 모범답안을 들려드릴게요.' });
    return true;
  }
  if (act === 'listen-sample'){
    if (ai.phase === 'coaching' && ai.preview && $('#coachPreview')){
      const it = roomSampleItem();
      const v = it ? SampleGen.current(it, ai.lang) : null;
      if (v){ simulateModelAnswer(v.text, { lang: ai.lang }); return true; }
    }
    const rb = btn.closest('.exec-rubric');
    let it = null;
    if (rb) it = execItemByIdx(Number(rb.getAttribute('data-er-idx')));
    else it = roomSampleItem();
    const v = it ? SampleGen.current(it, ai.lang) : null;
    if (!v) return false;
    speakCoachScript(v.text, { kind: 'sample', intro: en ? "I'll read the model answer out loud for you." : '모범답안을 직접 들려드릴게요.' });
    return true;
  }
  if (act === 'listen-intent'){ return speakCoachGuide('intentstrategy'); }
  if (act === 'qvar-open'){
    if (isPreview){
      const card = btn.closest('#coachPreview');
      const box = card && card.querySelector('.cp-qvar');
      if (box && box.hidden){ box.hidden = false; paintPreviewQvar(0); try { box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch(e){} }
      else if (box){ box.hidden = true; }
      return true;
    }
    const rb = btn.closest('.exec-rubric'); if (!rb) return false;
    const box = rb.querySelector('.er-qvar');
    if (box && box.hidden){ box.hidden = false; paintRubricQvar(rb, 0); try { box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch(e){} }
    else if (box){ box.hidden = true; }
    return true;
  }
  if (act === 'qv'){
    const qi = Number(isPreview ? btn.getAttribute('data-cp-qv') : btn.getAttribute('data-qv')) || 0;
    if (isPreview) paintPreviewQvar(qi);
    else paintRubricQvar(btn.closest('.exec-rubric'), qi);
    return true;
  }
  if (act === 'qv-listen' || act === 'qv-all'){
    const box = btn.closest(isPreview ? '#coachPreview' : '.exec-rubric');
    let sel = 0;
    if (box){
      const cur = box.querySelector('.er-chip.qv.is-on, .cp-chip.qv.is-on');
      if (cur) sel = Number(cur.getAttribute('data-qv') || cur.getAttribute('data-cp-qv') || 0);
    }
    return speakQvarHelp(act === 'qv-listen' ? sel : null);
  }
  return false;
}

/* ── AI 발화 중 실시간 중단(Barge-in) v1.4.5 — VAD(onspeechstart) 0.1초 컷 + 키워드 감시 + 일반 발화 캡처 + 원탭 중단 바 ── */
const BargeIn = {
  sr: null, running: false, timer: null, restartTimer: null, attempts: 0, fails: 0,
  spoken: '', recent: [], stopDelay: null, backoffUntil: 0, lastStartAt: 0, maxAttempts: 12,
  speakStartedAt: 0, capturing: false, captureText: '', captureTimer: null, captureStabTimer: null,
  vadSpoken: '', vadWasSim: false, vadSimIdx: 0, vadBackoffUntil: 0, vadEchoFails: 0, armTries: 0,
  supported(){ return !!SpeechRec && !(typeof MINI_APP !== 'undefined' && MINI_APP); },
  canWatch(){ return this.supported() && BARGE_MIC_WATCH && TTS.speaking && robotInRoom() && !Welcome.isOpen() && !Rec.active && !Rec.starting && !robotOneShotActive; },
  onSpeakStart(text){
    const t = String(text || '');
    this.spoken = t;
    this.speakStartedAt = Date.now();
    /* v1.4.5 — 최근 발화 4개를 7초간 기억해 문장 사이 에코도 거른다 */
    if (t){ this.recent.push({ t, at: Date.now() }); while (this.recent.length > 4) this.recent.shift(); }
    if (this.stopDelay){ clearTimeout(this.stopDelay); this.stopDelay = null; }
    if (this.capturing) return;
    syncBargeUI();
    this._armWatch();
  },
  /* v1.4.5 — 감시 인식기 가동 예약. Rec가 막 내려간 직후처럼 잠시 canWatch 가 false 면 곧바로 재시도한다 */
  _armWatch(){
    clearTimeout(this.timer); this.timer = null;
    if (!TTS.speaking || this.capturing) return;
    if (Date.now() < this.backoffUntil) return;
    if (this.canWatch()){
      this.armTries = 0;
      this.attempts = 0; this.fails = 0;
      /* v1.4.5 — 280ms → 120ms: 사용자가 말을 끊는 첫 음절부터 잡는다 */
      this.timer = setTimeout(() => { this.timer = null; this.start(); }, BARGE_START_DELAY_MS);
      return;
    }
    if (Rec.active || Rec.starting || robotOneShotActive){
      this.armTries = (this.armTries || 0) + 1;
      if (this.armTries <= 40) this.timer = setTimeout(() => { this.timer = null; this._armWatch(); }, 60);
    }
  },
  onSpeakEnd(){
    syncBargeUI();
    if (this.capturing) return; /* v1.4.5 — VAD 캡처 중에는 감시 인식기를 유지한다 */
    if (ModelSim.active && this.running) return; /* 시뮬레이션 문장 사이에도 감시 유지 */
    clearTimeout(this.timer); this.timer = null;
    if (this.stopDelay) clearTimeout(this.stopDelay);
    this.stopDelay = setTimeout(() => { this.stopDelay = null; if (!TTS.speaking) this.stop(); }, 120);
  },
  start(){
    if (!BARGE_MIC_WATCH) return; /* v1.4.8 — 에코 위험 기기에서는 AI 발화 중 마이크 감시를 켜지 않는다 */
    if (!this.canWatch() || this.running) return;
    if (Date.now() < this.backoffUntil) return;
    if (this.attempts >= this.maxAttempts) return;
    try {
      if (!this.sr){
        this.sr = new SpeechRec();
        this.sr.continuous = false;
        this.sr.interimResults = true;
        this.sr.maxAlternatives = SR_MAX_ALT;
        this.sr.__barge = true;
      }
      /* v1.4.5 — barge 감시 인식기는 항상 ko-KR: 영어 면접방이어도 “그만·다음·한국말로”를 한국어로 알아듣는다 */
      this.sr.lang = 'ko-KR';
      this.sr.onresult = ev => { this.onResult(ev); };
      this.sr.onerror = ev => { this.onError(ev); };
      this.sr.onspeechstart = () => { this.onSpeechStart(); };
      this.sr.onend = () => {
        this.running = false;
        if (this.capturing){ this._captureOnEnd(); return; }
        if (!TTS.speaking) return;
        if (!this.canWatch() || this.attempts >= this.maxAttempts) return;
        clearTimeout(this.restartTimer);
        /* v1.4.5 — 재시동 260ms → 70ms: 말을 끊는 사이의 인식 공백을 줄인다 */
        this.restartTimer = setTimeout(() => { this.restartTimer = null; if (TTS.speaking && this.canWatch()) this.start(); }, BARGE_RESTART_MS);
      };
      this.attempts += 1;
      this.lastStartAt = Date.now();
      this.running = true;
      this.sr.start();
    } catch(e){ this.running = false; this.fails += 1; this.guardError(); }
  },
  stop(){
    clearTimeout(this.timer); this.timer = null;
    clearTimeout(this.restartTimer); this.restartTimer = null;
    clearTimeout(this.captureTimer); this.captureTimer = null;
    clearTimeout(this.captureStabTimer); this.captureStabTimer = null;
    this.capturing = false;
    if (!this.running && !this.sr) return false;
    const was = this.running;
    this.running = false;
    try { if (this.sr){ this.sr.onresult = null; this.sr.onend = null; this.sr.onerror = null; this.sr.onspeechstart = null; this.sr.abort(); } } catch(e){}
    return was;
  },
  onError(ev){
    this.running = false;
    const e = (ev && ev.error) || '';
    if (e === 'no-speech' || e === 'aborted') return; /* onend 가 재시작을 이어받는다 */
    this.fails += 1;
    this.guardError();
  },
  guardError(){
    if (this.fails >= 2){
      this.backoffUntil = Date.now() + 8000;
      clearTimeout(this.timer); this.timer = null;
      clearTimeout(this.restartTimer); this.restartTimer = null;
      try { if (this.sr){ this.sr.onresult = null; this.sr.onend = null; this.sr.onerror = null; this.sr.onspeechstart = null; this.sr.abort(); } } catch(e){}
      this.running = false;
    }
  },
  /* ── v1.4.5 — VAD(onspeechstart): 사람 목소리 시작 신호가 오면 단어 매칭을 기다리지 않고 0.1초 컷 ── */
  onSpeechStart(){
    if (!BARGE_MIC_WATCH) return; /* v1.4.8 — 자기 TTS 에코로 끊지 않는다 */
    if (!this.running || this.capturing) return;
    if (!TTS.speaking || !this.canWatch()) return;
    if (Date.now() - this.speakStartedAt < BARGE_VAD_GUARD_MS) return; /* TTS 시작 직후 350ms 초기 잔향 가드 */
    if (Date.now() < this.vadBackoffUntil) return;                    /* 에코 오작동 뒤 백오프 */
    this.beginVadCapture();
  },
  beginVadCapture(){
    if (this.capturing) return;
    this.capturing = true;
    this.captureText = '';
    this.vadSpoken = this.spoken || '';
    this.vadWasSim = !!ModelSim.active;
    this.vadSimIdx = ModelSim.idx || 0;
    /* 즉시 AI 발화 끊기 — TTS.stop() → TTS.cancel() 첫 줄에서 speechSynthesis.cancel() 이 0ms 로 실행된다 */
    try { TTS.stop(); } catch(e){}
    try { Flow._clear(); } catch(e){}
    try { Flow.state = 'listening'; } catch(e){}
    try { $('#qAudio').pause(); } catch(e){}
    try { stopModelAudio(); } catch(e){}
    setFlowStrip('listening', ai.lang === 'en' ? '🎙️ Interrupted — listening…' : '🎙️ 말 끊고 듣고 있어요…');
    setRobotMood('answering');
    syncBargeUI();
    clearTimeout(this.captureTimer);
    this.captureTimer = setTimeout(() => {
      this.captureTimer = null;
      if (!this.capturing) return;
      const text = String(this.captureText || '').trim();
      this.capturing = false;
      clearTimeout(this.captureStabTimer); this.captureStabTimer = null;
      if (text) this.fireSpeech(text); else { this.stop(); try { bargeInSpeak('', 'vad'); } catch(e){} }
    }, BARGE_CAPTURE_MS);
  },
  _captureOnEnd(){
    const text = String(this.captureText || '').trim();
    this.capturing = false;
    clearTimeout(this.captureTimer); this.captureTimer = null;
    clearTimeout(this.captureStabTimer); this.captureStabTimer = null;
    if (text) this.fireSpeech(text);
    else { this.stop(); try { bargeInSpeak('', 'vad'); } catch(e){} }
  },
  _captureCands(ev){
    const results = (ev && ev.results) || [];
    const ri = (ev && typeof ev.resultIndex === 'number' && isFinite(ev.resultIndex)) ? ev.resultIndex : 0;
    const cands = []; let anyFinal = false;
    try {
      for (let i = ri; i < results.length; i++){
        if (results[i] && results[i].isFinal) anyFinal = true;
        for (const a of srAltTexts(results[i], SR_MAX_ALT)) cands.push(a);
      }
    } catch(e){}
    return { cands, anyFinal };
  },
  _captureHandle(ev){
    const cap = this._captureCands(ev);
    const cands = cap.cands;
    if (!cands.length) return;
    const stopCap = () => { this.capturing = false; clearTimeout(this.captureTimer); this.captureTimer = null; clearTimeout(this.captureStabTimer); this.captureStabTimer = null; };
    /* ① 명령이 완성되어 보이면 (interim 이라도) 즉시 실행 */
    for (const c of cands){
      const t = String(c || '').trim(); if (!t) continue;
      if (t.replace(/\s+/g, '').length > 24) continue;
      const f = this.echoFreeText(t); if (!f) continue;
      const rc = parseRoomVoiceCommand(f);
      if (rc && rc.intent && (rc.intent === 'roomstop' || rc.intent === 'roomnext' || rc.intent === 'sample' || rc.intent === 'samplemore' || rc.intent === 'intenthelp' || rc.intent === 'strategyhelp' || rc.intent === 'qvarhelp' || rc.intent === 'roomlang' || rc.intent === 'roomjob' || rc.intent === 'roomguide' || rc.intent === 'roomstart' || rc.intent === 'roomdifficulty')){
        stopCap(); this.fire(rc, f); return;
      }
      if (BARGE_HOLD_RE.test(f)){ stopCap(); this.fireHold(f); return; }
    }
    /* ② 자유 발화 — 에코가 아닌 부분을 모아 180ms 안정화 뒤 시드로 넘긴다 */
    let best = '';
    for (const c of cands){
      const raw = String(c || '').trim(); if (!raw) continue;
      const f = this.echoFreeText(raw);
      if (f.length > best.length) best = f;
    }
    if (best){
      this.captureText = best;
      if (cap.anyFinal){ stopCap(); this.fireSpeech(best); return; }
      clearTimeout(this.captureStabTimer);
      this.captureStabTimer = setTimeout(() => {
        this.captureStabTimer = null;
        if (!this.capturing) return;
        const text = String(this.captureText || '').trim();
        this.capturing = false;
        clearTimeout(this.captureTimer); this.captureTimer = null;
        if (text) this.fireSpeech(text); else { this.stop(); try { bargeInSpeak('', 'vad'); } catch(e){} }
      }, 180);
      return;
    }
    /* ③ 모든 후보가 자기 TTS 에코 → VAD 가 AI 자기 목소리를 잡은 것 → 끊은 말을 이어서 다시 들려준다 */
    if (cands.some(c => String(c || '').trim())) this.resumeAfterVadEcho();
  },
  resumeAfterVadEcho(){
    const sp = this.vadSpoken;
    const wasSim = this.vadWasSim, simIdx = this.vadSimIdx;
    this.capturing = false;
    clearTimeout(this.captureTimer); this.captureTimer = null;
    clearTimeout(this.captureStabTimer); this.captureStabTimer = null;
    this.stop();
    /* 같은 발화에서 VAD 가 또 오작동하지 않도록 에코 백오프(1.5s → 3s → 6s → 최대 15s) */
    this.vadEchoFails = (this.vadEchoFails || 0) + 1;
    this.vadBackoffUntil = Date.now() + Math.min(15000, 1500 * Math.pow(2, this.vadEchoFails - 1));
    if (wasSim){ try { resumeModelSim(simIdx); } catch(e){} return; }
    if (!sp) return;
    try {
      if (ai.phase === 'coaching' && !ai.preview) Flow.state = 'coaching';
      const pr = TTS.speak(sp, { lang: ai.lang, gender: voiceGender, force: !audioMuted });
      if (pr && pr.then) pr.then(() => {
        if (TTS.speaking) return;
        if (ai.phase === 'answering' && Flow.state === 'listening' && handsFree && !Flow.paused) Flow.startListening();
        else if (ai.phase === 'coaching' && Flow.state === 'coaching' && handsFree && !Flow.paused){
          Flow._later(() => { if (Flow.state === 'coaching' && handsFree && !Flow.paused && ai.phase === 'coaching') goNext(); }, FLOW_DELAYS.nextMs);
        }
      });
    } catch(e){}
  },
  _normEcho(s){ return String(s || '').replace(/[\s.,!?~"'“”‘’()]/g, '').toLowerCase(); },
  _echoMatchesText(t, s){
    if (!t) return true;
    if (!s) return false;
    if (s.indexOf(t) >= 0) return true; /* TTS 가 말한 문장 속 단어 = 자기 목소리 에코 */
    if (t.length >= 2 && s.length >= t.length){
      const jt = hangulToJamo(t);
      const js = hangulToJamo(s);
      const stepN = Math.max(1, Math.floor(jt.length / 2));
      for (let i = 0; i + jt.length <= js.length; i += stepN){
        const win = js.slice(i, i + jt.length);
        if (win && jamoSimilarity(win, jt) >= 0.82) return true;
      }
    }
    return false;
  },
  isSelfEcho(text){
    const t = this._normEcho(text);
    if (!t) return true;
    /* v1.4.5 — 현재 문장 + 최근 7초 발화 4개까지 에코 후보로 본다 */
    const now = Date.now();
    this.recent = (this.recent || []).filter(r => now - r.at < 7000);
    const pool = [this.spoken].concat((this.recent || []).map(r => r.t));
    for (const s0 of pool){
      const s = this._normEcho(s0);
      if (!s) continue;
      if (this._echoMatchesText(t, s)) return true;
    }
    return false;
  },
  /* v1.4.5 — 인식 문장에서 자기 TTS 에코 토큰을 걷어내고 ‘사용자가 실제로 말한 부분’만 남긴다 */
  echoFreeText(text){
    const raw = String(text || '').trim();
    if (!raw) return '';
    const toks = raw.split(/\s+/).filter(Boolean);
    if (toks.length <= 1) return this.isSelfEcho(raw) ? '' : raw;
    const kept = toks.filter(tk => !this.isSelfEcho(tk));
    return kept.join(' ').trim();
  },
  onResult(ev){
    if (this.capturing){ this._captureHandle(ev); return; }
    if (!TTS.speaking || !this.canWatch()) return;
    const results = (ev && ev.results) || [];
    const ri = (ev && typeof ev.resultIndex === 'number' && isFinite(ev.resultIndex)) ? ev.resultIndex : 0;
    const cands = [];
    try {
      for (let i = ri; i < results.length; i++){
        const alts = srAltTexts(results[i], SR_MAX_ALT);
        for (const a of alts) cands.push(a);
      }
    } catch(e){}
    /* ① 키워드 명령 (0~4번 대안 전체) — “그만”·“다음”·“모범답안”·“영어로”·“다른 직무”·“잠깐” */
    for (const c of cands){
      const t = String(c || '').trim();
      if (!t) continue;
      const compact = t.replace(/\s+/g, '');
      if (compact.length > 24) continue; /* barge-in 키워드는 짧은 발화만 */
      if (this.isSelfEcho(t)) continue;  /* 자기 TTS 에코 필터 */
      const rc = parseRoomVoiceCommand(t);
      if (rc && rc.intent){
        if (!(rc.intent === 'roomstop' || rc.intent === 'roomnext' || rc.intent === 'sample' || rc.intent === 'samplemore' || rc.intent === 'intenthelp' || rc.intent === 'strategyhelp' || rc.intent === 'qvarhelp' || rc.intent === 'roomlang' || rc.intent === 'roomjob' || rc.intent === 'roomguide' || rc.intent === 'roomstart' || rc.intent === 'roomdifficulty')) continue;
        this.fire(rc, t);
        return;
      }
      /* v1.4.5 — “잠깐/잠시만/잠깐 멈춰” 소프트 인터럽트: 면접 종료 아님, 말 끊고 마이크 ON */
      if (BARGE_HOLD_RE.test(t)){ this.fireHold(t); return; }
    }
    /* ② v1.4.5 — 명령이 아닌 일반 발화도 놓치지 않는다:
          AI가 말하는 중 사용자가 끼어들면 즉시 TTS를 멈추고 그 첫 부분을 답변/다음 말로 이어받는다 */
    for (const c of cands){
      const raw = String(c || '').trim();
      if (!raw) continue;
      const t = this.echoFreeText(raw);
      if (!t) continue;
      /* 에코를 걷어낸 부분에 명령이 숨어 있으면 먼저 실행한다 (예: “지원자님의 강점을 말씀해 그만”) */
      const rc2 = parseRoomVoiceCommand(t);
      if (rc2 && rc2.intent && (rc2.intent === 'roomstop' || rc2.intent === 'roomnext' || rc2.intent === 'sample' || rc2.intent === 'samplemore' || rc2.intent === 'intenthelp' || rc2.intent === 'strategyhelp' || rc2.intent === 'qvarhelp' || rc2.intent === 'roomlang' || rc2.intent === 'roomjob' || rc2.intent === 'roomguide' || rc2.intent === 'roomstart' || rc2.intent === 'roomdifficulty')){
        this.fire(rc2, t); return;
      }
      if (BARGE_HOLD_RE.test(t)){ this.fireHold(t); return; }
      const compact = t.replace(/\s+/g, '');
      if (compact.length < 3) continue; /* 추임새·잡음(2글자 이하)은 거른다 */
      if (compact.length > 120) continue; /* 너무 긴 인식 결과는 오인식으로 본다 */
      this.fireSpeech(t);
      return;
    }
  },
  fire(rc, text){
    this.capturing = false;
    clearTimeout(this.captureTimer); this.captureTimer = null;
    clearTimeout(this.captureStabTimer); this.captureStabTimer = null;
    this.vadEchoFails = 0;
    this.stop();
    const wasSim = ModelSim.active;
    if (wasSim && rc.intent === 'roomstop'){ stopModelSimulation(); return; }
    if (wasSim) haltModelSim();
    try { TTS.stop(); } catch(e){}
    try { executeRoomVoiceCommand(rc, 'barge-in'); } catch(e){}
  },
  fireHold(text){
    this.capturing = false;
    clearTimeout(this.captureTimer); this.captureTimer = null;
    clearTimeout(this.captureStabTimer); this.captureStabTimer = null;
    this.vadEchoFails = 0;
    this.stop();
    try { bargeInSpeak('', 'hold'); } catch(e){}
  },
  fireSpeech(text){
    this.capturing = false;
    clearTimeout(this.captureTimer); this.captureTimer = null;
    clearTimeout(this.captureStabTimer); this.captureStabTimer = null;
    this.vadEchoFails = 0;
    this.stop();
    try { bargeInSpeak(text, 'speech'); } catch(e){}
  }
};
function stopBargeInWatch(silent){
  const was = BargeIn.stop();
  clearTimeout(BargeIn.stopDelay); BargeIn.stopDelay = null;
  if (!silent) syncBargeUI();
  return was;
}
function syncBargeUI(){
  const bar = $('#bargeBar');
  if (!bar) return;
  const show = !!TTS.speaking && robotInRoom() && !Welcome.isOpen() && !ModelSim.active;
  bar.hidden = !show;
  if (show) bar.textContent = (ai.lang === 'en') ? (BARGE_MIC_WATCH ? BARGE_BAR_TEXT_EN : BARGE_BAR_TEXT_TAP_EN) : (BARGE_MIC_WATCH ? BARGE_BAR_TEXT_KO : BARGE_BAR_TEXT_TAP_KO);
}
function onTtsSpeakStart(text){
  syncBargeUI();
  try { BargeIn.onSpeakStart(text); } catch(e){}
  try { if (typeof SmartBarge !== 'undefined') SmartBarge.onTtsStart(); } catch(e){}
}
function onTtsSpeakEnd(){
  syncBargeUI();
  try { BargeIn.onSpeakEnd(); } catch(e){}
  try { if (typeof SmartBarge !== 'undefined') SmartBarge.onTtsEnd(); } catch(e){}
}

/* ═══════════════════════════════════════════════════════════════════════
   v1.4.11 — 소음 환경(환풍기·화장실 등)에서도 사람 목소리만 골라 즉각 반응하는 스마트 보이스 바지인
   v1.4.9 의 얇은 전제(가까운 사람 목소리 감지)는 그대로 두고, 소음 환경 대응·반응 속도를 끌어올렸다.
   · getUserMedia: echoCancellation·noiseSuppression·autoGainControl 모두 명시적으로 true
   · 사람 목소리 대역 분리(WebAudio BiquadFilterNode):
       MediaStreamSource → highpass 300Hz → lowpass 3,400Hz → AnalyserNode
       → 환풍기·에어컨의 저주파 웅~ 소음(~250Hz 이하)과 고주파 화이트노이즈를 배제하고
         사람 말의 포먼트 대역(300~3,400Hz) 에너지(RMS)만 측정한다.
   · 적응형 노이즈 플로어(Adaptive Noise Floor):
       최근 1초(50 × 20ms) 음성 대역 에너지의 하위 25백분위 + 비대칭 이동평균
       (하향 α=0.35 빠르게 · 상향 α=0.02 느리게 — 사람 말·일시 소음에 기준선이 끌려 올라가지 않는다)
       threshold = max(MIN_RMS, noiseFloor × 2.2, echoFloor × 2.5)
       → ‘정상 소음 대비 사람 목소리 돌출(SNR)’ + ‘최소 절대 문턱’으로 판별한다.
   · 반응 속도: 가드 200ms(에코·소음 기준선 측정 동안 컷 금지) → 초과가 HOLD_MS 90ms 지속되면
       20ms 샘플링 안에서 즉시 speechSynthesis.cancel() → Rec.start() 로 직행
   · v1.4.9 유지: SpeechRecognition 없이 감시(오디오 포커스 충돌 없음) · 웰컴 인사 포함 모든 AI 발화·#qAudio ·
     컷 뒤 에코 재시도 루프 없음 · getUserMedia 권한 실패 시 #bargeBar(🛑 탭 중단) 폴백
   ═══════════════════════════════════════════════════════════════════════ */
const SMART_BARGE = {
  GUARD_MS: 200,         /* 발화 시작 뒤 에코·소음 기준선 측정 시간 — 이 구간에서는 끊지 않는다 (v1.4.9 350 → 200ms) */
  HOLD_MS: 60,           /* v1.4.13 — 90 → 60ms: 발화 시작 앞말 손실을 줄이기 위해 감지 지속 시간을 단축(50~70ms) */
  POLL_MS: 20,           /* 음성 대역 에너지 샘플링 간격 (50Hz) */
  BAND_LO_HZ: 300,       /* 사람 목소리 대역 하한 — 환풍기 저주파(~250Hz 이하) 차단 */
  BAND_HI_HZ: 3400,      /* 사람 목소리 대역 상한 — 고주파 화이트노이즈 차단 */
  MIN_RMS: 0.045,        /* 최소 절대 문턱 (음성 대역 RMS) */
  ECHO_MULT: 2.5,        /* TTS 에코 기준선 대비 배수 */
  NOISE_MULT: 2.2,       /* 적응형 노이즈 플로어 대비 돌출 배수 (SNR) */
  NOISE_WIN: 50,         /* 하위 백분위 창 (50 × 20ms = 1초) */
  NOISE_PCT: 25,         /* 하위 25백분위 — 정상 소음 기준선 */
  ECHO_PCT: 80,          /* 가드 구간 에코·소음 기준선(80백분위) — 순간 클릭에 흔들리지 않게 */
  NOISE_ALPHA_UP: 0.02,  /* 비대칭 이동평균 — 상향은 천천히 */
  NOISE_ALPHA_DOWN: 0.35 /* 비대칭 이동평균 — 하향은 빠르게 */
};
/* ── v1.4.11 스마트 바지인 판정 상태 머신 (순수 함수 — 합성 오디오 오프라인 테스트 가능) ── */
function sbVadNewState(now){
  return { echoFloor: 0, noiseFloor: 0, noiseEma: 0, threshold: SMART_BARGE.MIN_RMS, overSince: 0,
           samples: 0, guardUntil: (now || 0) + SMART_BARGE.GUARD_MS, calibrated: false, ring: [], lastRms: 0 };
}
function sbVadReset(s, now){
  s.echoFloor = 0; s.noiseFloor = 0; s.noiseEma = 0; s.threshold = SMART_BARGE.MIN_RMS;
  s.overSince = 0; s.samples = 0; s.guardUntil = (now || 0) + SMART_BARGE.GUARD_MS;
  s.calibrated = false; s.ring = []; s.lastRms = 0;
}
function sbVadPercentile(ring, pct){
  if (!ring || !ring.length) return 0;
  const a = ring.slice().sort((x, y) => x - y);
  const i = Math.min(a.length - 1, Math.max(0, Math.floor((a.length - 1) * pct / 100)));
  return a[i];
}
function sbVadThreshold(s){
  const SB = SMART_BARGE;
  return Math.max(SB.MIN_RMS, (s.noiseFloor || 0) * SB.NOISE_MULT, (s.echoFloor || 0) * SB.ECHO_MULT);
}
function sbVadStep(s, rms, now){
  const SB = SMART_BARGE;
  rms = (rms > 0 && isFinite(rms)) ? rms : 0;
  s.samples = (s.samples || 0) + 1;
  s.lastRms = rms;
  if (!s.ring) s.ring = [];
  s.ring.push(rms);
  if (s.ring.length > SB.NOISE_WIN) s.ring.shift();
  if (now < (s.guardUntil || 0)){
    /* 가드 — TTS 시작 직후 에코·환경 소음 기준선만 측정하고 절대 끊지 않는다 */
    const pct0 = sbVadPercentile(s.ring, SB.NOISE_PCT);
    s.noiseFloor = pct0; s.noiseEma = pct0;
    s.echoFloor = sbVadPercentile(s.ring, SB.ECHO_PCT);
    s.threshold = sbVadThreshold(s);
    return false;
  }
  s.calibrated = true;
  if (!(s.noiseEma > 0)) s.noiseEma = (s.noiseFloor > 0 ? s.noiseFloor : rms);
  s.noiseEma += (rms - s.noiseEma) * (rms < s.noiseEma ? SB.NOISE_ALPHA_DOWN : SB.NOISE_ALPHA_UP);
  /* 하위 백분위(최근 1초) — 가끔 튀는 사람 말에 흔들리지 않는 정상 소음 기준선 */
  const pct = sbVadPercentile(s.ring, SB.NOISE_PCT);
  s.noiseFloor = Math.min(s.noiseEma, pct);
  s.threshold = sbVadThreshold(s);
  if (rms > s.threshold){
    if (!s.overSince) s.overSince = now;
    if (now - s.overSince >= SB.HOLD_MS) return true;
  } else {
    s.overSince = 0;
  }
  return false;
}
const SmartBarge = {
  stream: null, ctx: null, src: null, hp: null, lp: null, analyser: null, buf: null,
  timer: null, starting: false, armed: false, active: false, session: 0,
  guardUntil: 0, echoFloor: 0, noiseFloor: 0, noiseEma: 0, threshold: 0, overSince: 0, samples: 0, ring: [],
  lastRms: 0, fires: 0, reason: 'idle', denied: false, backoffUntil: 0, calibrated: false, media: false, gumCalls: 0,
  fireAt: 0, handoffMs: null, handoffBusy: false, releasedAt: 0, _gumPromise: null,
  enabled(){
    return BARGE_ECHO_RISK && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
      && !!(window.AudioContext || window.webkitAudioContext);
  },
  speaking(){ return !!TTS.speaking || !!this.media; },
  alive(){ return this.speaking() || (typeof ModelSim !== 'undefined' && !!ModelSim.active); },
  contextOpen(){
    if (typeof Welcome !== 'undefined' && Welcome.isOpen()) return Welcome.phase !== 'listening';
    if (robotInRoom()) return true;
    /* v1.4.13 — 메인 화면 AI 코치(피키) 말풍선 안내(TTS) 중에도 끼어들기(바지인) 허용 */
    const bs = $('#brandStage');
    if (bs && !bs.hidden) return false;
    return !!TTS.speaking && !robotOneShotActive && !Rec.active && !Rec.starting;
  },
  canArm(){
    return this.enabled() && this.speaking() && this.contextOpen()
      && !Rec.active && !Rec.starting && !robotOneShotActive
      && !this.denied && Date.now() >= this.backoffUntil;
  },
  /* TTS speak 시작 훅 */
  onTtsStart(){ this.media = false; if (!this.canArm()) return; this.arm(); },
  onTtsEnd(){ /* 다음 tick 이 TTS 종료를 보고 스트림을 놓는다 (ModelSim 청크 사이는 유지) */ },
  /* 질문 오디오(#qAudio) 재생 시작/종료 훅 */
  onMediaStart(){ this.media = true; this.arm(); },
  onMediaEnd(){ this.media = false; },
  /* 실제 발화(onstart)가 시작된 시점에 맞춰 가드를 다시 잡는다 (첫 청크에만) */
  onUtterStart(){
    if (!this.active || this.calibrated || this.media) return;
    sbVadReset(this, Date.now());
  },
  /* v1.4.11 — 사람 목소리 대역(300~3,400Hz) 필터 체인: source → highpass → lowpass → AnalyserNode */
  buildGraph(ctx, streamOrSource){
    const src = (streamOrSource && typeof streamOrSource.getTracks === 'function')
      ? ctx.createMediaStreamSource(streamOrSource) : streamOrSource;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = SMART_BARGE.BAND_LO_HZ; hp.Q.value = 0.707;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = SMART_BARGE.BAND_HI_HZ; lp.Q.value = 0.707;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0;
    src.connect(hp); hp.connect(lp); lp.connect(analyser);
    return { src, hp, lp, analyser };
  },
  arm(){
    if (!this.canArm()) return false;
    this.armed = true;
    if (this.active || this.starting) return true;
    this.starting = true;
    const session = ++this.session;
    this.gumCalls += 1;
    const gum = (() => {
      try { return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); }
      catch(e){ this.starting = false; this.reason = 'error:gum'; return null; }
    })();
    if (!gum) return false;
    const gp = Promise.resolve(gum).then(stream => {
      if (!this.armed || session !== this.session || !this.alive()){
        try { stream.getTracks().forEach(t => { try { t.stop(); } catch(e){} }); } catch(e){}
        /* v1.4.16 — 해제 직후 늦게 도착한 스트림도 실제로 멈춘 시각을 기록해야 쿨다운이 정확하다 */
        this.releasedAt = Date.now();
        if (session === this.session) this.starting = false;
        return;
      }
      this.stream = stream;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        const g = this.buildGraph(this.ctx, stream);
        this.src = g.src; this.hp = g.hp; this.lp = g.lp; this.analyser = g.analyser;
        this.buf = new Float32Array(this.analyser.fftSize);
        if (this.ctx.state === 'suspended'){ try { this.ctx.resume(); } catch(e){} }
      } catch(e){
        this.reason = 'error:analyser';
        try { stream.getTracks().forEach(t => { try { t.stop(); } catch(e){} }); } catch(_){}
        this.releasedAt = Date.now();
        this.stream = null; this.starting = false;
        return;
      }
      this.starting = false; this.active = true;
      sbVadReset(this, Date.now());
      this.reason = 'listening';
      clearInterval(this.timer);
      this.timer = setInterval(() => this.tick(), SMART_BARGE.POLL_MS);
    }).catch(err => {
      if (session === this.session) this.starting = false;
      const n = (err && err.name) || '';
      this.reason = 'error:' + n;
      if (n === 'NotAllowedError' || n === 'SecurityError') this.denied = true;
      else this.backoffUntil = Date.now() + 5000; /* 일시 오류만 잠시 쉬고 #bargeBar 탭으로 폴백 */
    });
    this._gumPromise = gp;
    gp.then(() => { if (this._gumPromise === gp) this._gumPromise = null; });
    return true;
  },
  readRms(){
    if (!this.analyser) return 0;
    try {
      if (!this.buf || this.buf.length !== this.analyser.fftSize) this.buf = new Float32Array(this.analyser.fftSize);
      this.analyser.getFloatTimeDomainData(this.buf);
      let sum = 0;
      for (let i = 0; i < this.buf.length; i++){ const v = this.buf[i]; sum += v * v; }
      return Math.sqrt(sum / this.buf.length);
    } catch(e){
      try {
        const b = new Uint8Array(this.analyser.fftSize);
        this.analyser.getByteTimeDomainData(b);
        let sum = 0;
        for (let i = 0; i < b.length; i++){ const v = (b[i] - 128) / 128; sum += v * v; }
        return Math.sqrt(sum / b.length);
      } catch(_){ return 0; }
    }
  },
  tick(){
    if (!this.active) return;
    if (!this.armed || !this.alive() || !this.contextOpen() || Rec.active || Rec.starting || robotOneShotActive){ this.release(); return; }
    const now = Date.now();
    const rms = this.readRms();
    if (sbVadStep(this, rms, now)) this.fire();
  },
  fire(){
    if (!this.active) return;
    this.fires += 1;
    this.reason = 'cut';
    this.fireAt = Date.now();
    const wasWelcome = (typeof Welcome !== 'undefined' && Welcome.isOpen());
    const inRoom = robotInRoom();
    /* v1.4.13 — 앞말 잘림 최소화를 위한 0ms 핸드오프 순서:
       ① AI 발화 엔진부터 즉시 정지 (speechSynthesis.cancel → TTS.stop)
          · 이 때 TTS 종료 콜백이 백그라운드 ‘항상 듣기’ SR을 먼저 켜지 않도록 handoffBusy 로 잠시 막는다.
       ② 감시 스트림(마이크 트랙·AudioContext) 즉시 해제 — 마이크를 바로 반환
       ③ 같은 틱에서 SpeechRecognition 시작 (웰컴 listen / 면접방 Rec.start / 메인 1회 듣기) */
    this.handoffBusy = true;
    try {
      try { window.speechSynthesis.cancel(); } catch(e){}
      try { TTS.stop(); } catch(e){}
      this.release();
      try { Flow._clear(); } catch(e){}
      try { $('#qAudio').pause(); } catch(e){}
      try { stopModelAudio(); } catch(e){}
      this.media = false;
      if (wasWelcome){
        /* 웰컴 인사·코치 멘트를 끊고 바로 사람 말을 듣는다 */
        try {
          if (Welcome.open && !Welcome.dismissed && Welcome.phase !== 'listening'){
            Welcome.interim = ''; Welcome.finalText = '';
            Welcome.listen({ barge: true });
          }
        } catch(e){}
        this.handoffMs = Date.now() - this.fireAt;
        return;
      }
      if (inRoom){
        /* 면접방 — 무조건 사용자 말 듣기(Rec.start)로 직행. 에코 재시도 루프 없음 */
        try { bargeInSpeak('', 'smart'); } catch(e){}
        this.handoffMs = Date.now() - this.fireAt;
        return;
      }
      /* 메인 화면(피키 말풍선 안내 중) — 즉시 끊고 바로 1회 집중 듣기 */
      try { startRobotOneShot(); } catch(e){}
      this.handoffMs = Date.now() - this.fireAt;
    } finally {
      this.handoffBusy = false;
    }
  },
  release(){
    clearInterval(this.timer); this.timer = null;
    this.session += 1;
    const held = !!(this.stream || this.ctx || this.src || this.analyser || this.starting);
    if (this.stream){ try { this.stream.getTracks().forEach(t => { try { t.stop(); } catch(e){} }); } catch(e){} }
    try { if (this.src) this.src.disconnect(); } catch(e){}
    try { if (this.hp) this.hp.disconnect(); } catch(e){}
    try { if (this.lp) this.lp.disconnect(); } catch(e){}
    try { if (this.analyser) this.analyser.disconnect(); } catch(e){}
    try { if (this.ctx && this.ctx.close) this.ctx.close(); } catch(e){}
    this.stream = null; this.ctx = null; this.src = null; this.hp = null; this.lp = null; this.analyser = null; this.buf = null;
    this.active = false; this.starting = false; this.armed = false;
    if (held) this.releasedAt = Date.now(); /* v1.4.16 — 마이크를 실제로 놓은 시각 */
    this.echoFloor = 0; this.noiseFloor = 0; this.noiseEma = 0; this.threshold = SMART_BARGE.MIN_RMS;
    this.overSince = 0; this.samples = 0; this.guardUntil = 0; this.calibrated = false; this.ring = []; this.lastRms = 0;
  },
  /* v1.4.16 — getUserMedia 해제 뒤 SpeechRecognition 을 켜기 전까지 남은 쿨다운(ms).
     마이크를 놓은 직후 같은 틱에 SR 을 시작하면 안드로이드·삼성 인터넷에서 마이크 독점 충돌로 먹통이 된다. */
  micFreeDelay(){
    if (!SR_MIC_COOLDOWN_MS) return 0;
    let d = 0;
    if (this.releasedAt) d = Math.max(d, SR_MIC_COOLDOWN_MS - (Date.now() - this.releasedAt));
    if (this.starting) d = Math.max(d, SR_MIC_COOLDOWN_MS);
    return Math.max(0, d);
  },
  /* 해제(대기 중인 getUserMedia 포함)와 쿨다운이 모두 끝나면 resolve */
  whenMicFree(){
    const waitStep = () => {
      if (this._gumPromise) return Promise.resolve(this._gumPromise).catch(() => {}).then(waitStep);
      const d = this.micFreeDelay();
      if (d > 0) return new Promise(r => setTimeout(r, d + 5)).then(waitStep);
      return Promise.resolve();
    };
    return waitStep();
  },
  disarm(){ this.media = false; this.release(); }
};

/* v1.4.5 — 사용자가 말을 끊었을 때(일반 발화·“잠깐”) 즉시 TTS를 멈추고 그 말을 이어받는다.
   - 질문 TTS 중: 캡처한 첫 부분을 답변 시드로 넣고 바로 마이크 ON
   - 모범답안 시뮬레이션/미리보기 중: 시뮬레이션 중단 + 직접 답변 모드로 전환하며 캡처한 부분 이어받기
   - 코칭 TTS 중: TTS만 끊고 자동 다음 질문 취소, 코칭 카드 유지 + 마이크로 다음 말·명령 받기 */
function bargeInSpeak(text, source){
  const seed = String(text || '').trim();
  try { if (typeof SmartBarge !== 'undefined') SmartBarge.disarm(); } catch(e){}
  try { TTS.stop(); } catch(e){}
  stopBargeInWatch(true);
  try { Flow._clear(); } catch(e){}
  try { $('#qAudio').pause(); } catch(e){}
  try { stopModelAudio(); } catch(e){}
  if (ai.preview && ai.phase === 'coaching'){
    /* 미리보기·모범답안 시뮬레이션 중 끼어들기 → 시뮬레이션 중지 + 직접 답변 모드로 전환, 캡처한 말 이어받기 */
    return resumeAnsweringFromPreview(seed ? { seed } : undefined);
  }
  if (ai.phase === 'coaching'){
    /* 코칭 TTS 중 끼어들기 → 자동 다음 질문 취소, 코칭 카드 유지 */
    Flow.state = 'idle';
    setFlowStrip('idle', ai.lang === 'en' ? '🎙️ Interrupted — say “next question” or “stop”.' : '🎙️ 말씀하세요 — 준비되면 “다음 질문”이라고 말해 주세요.');
    setRobotMood('answering');
    if (Rec.active) Rec.cancel();
    Rec.start('answer', seed ? { seed, fast: true } : { fast: true });
    return true;
  }
  if (ai.phase === 'answering'){
    if (Rec.active) Rec.cancel();
    Flow.state = 'listening';
    setFlowStrip('listening', ai.lang === 'en' ? '🎙️ Interrupted — go ahead and speak' : '🎙️ 말 끊고 말하기 — 편하게 말씀해 주세요');
    setRobotMood('answering');
    Rec.start('answer', Object.assign({ fast: true, barge: true }, seed ? { seed } : {}));
    return true;
  }
  return false;
}
/* 원탭 중단 바/마이크 탭 → 0ms 즉시 TTS.stop() + 대기 없이 마이크 ON */
function bargeInTap(){
  try { if (typeof SmartBarge !== 'undefined') SmartBarge.disarm(); } catch(e){}
  const wasSim = ModelSim.active;
  if (wasSim){ stopModelSimulation(); return true; }
  try { TTS.stop(); } catch(e){}
  stopBargeInWatch(true);
  if (!robotInRoom()) return false;
  try { Flow._clear(); } catch(e){}
  try { $('#qAudio').pause(); } catch(e){}
  const hadRec = Rec.active;
  if (Rec.active) Rec.cancel();
  if (ai.phase === 'answering' || ai.phase === 'coaching'){
    Flow.state = 'listening';
    setFlowStrip('listening', ai.lang === 'en' ? '🎙️ Interrupted — go ahead and speak' : '🎙️ 말 끊고 말하기 — 편하게 말씀해 주세요');
    setRobotMood('answering');
    /* v1.4.5 — 260ms 대기 제거: Rec 정리만 확인되면 20ms 폴링으로 바로 Rec.start (fast) */
    const tryStart = (n) => {
      if (!robotInRoom() || Flow.state !== 'listening') return;
      if (!(ai.phase === 'answering' || ai.phase === 'coaching')) return;
      if (Rec.active || Rec.starting){ if (n < 12) setTimeout(() => tryStart(n + 1), 20); return; }
      Rec.start('answer', { fast: true });
    };
    if (hadRec && Rec.active) setTimeout(() => tryStart(0), 20);
    else tryStart(0);
    return true;
  }
  return false;
}

/* ── ③ AI 로봇 명령 파서 (순수 함수 · 테스트 가능) ── */
function normalizeCmd(s){
  return String(s || '').toLowerCase()
    .replace(/[.,!?~…"'“”‘’()\[\]]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
/* v1.4.18 — 실시간 인식(interim) 조각 합치기 · 중복 제거.
   안드로이드 Chrome·일부 인식기가 결과 배열을 “누적형”으로 보내면
   [“대한”, “대한 피터”, “대한 피터 방”] 처럼 앞말이 자란 조각들이 모두 들어와
   자막·말풍선에 “대한 대한 피터 대한 피터 방 대한…” 처럼 같은 말이 반복됐습니다.
   → 이미 들어 있는 말/앞말이 자란 확장형은 최신 문장으로 교체하고, 끝·앞이 겹치는 조각은 한 번만 붙인다. */
function mergeStreamText(parts){
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const compact = s => norm(s).replace(/\s+/g, '');
  let out = '';
  for (const raw of (parts || [])){
    const t = norm(raw);
    if (!t) continue;
    if (!out){ out = t; continue; }
    const a = compact(out), b = compact(t);
    if (!b) continue;
    if (b === a || a.endsWith(b) || a.includes(b)) continue;      /* 이미 들어 있는 같은 말(중복 조각)은 건너뛴다 */
    if (b.startsWith(a) || b.includes(a)){ out = t; continue; }   /* 앞말이 자란 확장형 → 최신 문장으로 교체 */
    /* 끝과 시작이 겹치면 겹친 부분은 한 번만 (“토스 마케팅” + “마케팅 면접” → “토스 마케팅 면접”) */
    const aw = out.split(' '), bw = t.split(' ');
    let overlap = 0;
    for (let k = Math.min(aw.length, bw.length); k >= 1; k--){
      if (aw.slice(-k).join(' ') === bw.slice(0, k).join(' ')){ overlap = k; break; }
    }
    out = out + ' ' + bw.slice(overlap).join(' ');
  }
  return norm(out);
}
/* v1.5.3 버그 1 — 안드로이드 크롬 SpeechRecognition 중복 누적 방어.
   · 직전 final 과 같거나 포함 관계인 final 조각은 추가하지 않는다.
   · 이전 final 전체를 다시 포함해 길어지는 누적형 final 은 최신 문장으로 교체한다.
   · 끝·앞이 겹치는 조각은 겹친 부분을 한 번만 붙인다. */
function appendDedupeText(prev, piece){
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const p = norm(prev), t = norm(piece);
  if (!t) return p;
  if (!p) return t;
  const cp = p.replace(/\s+/g, ''), ct = t.replace(/\s+/g, '');
  if (!ct) return p;
  if (ct === cp || cp.endsWith(ct) || cp.indexOf(ct) >= 0) return p;   /* 이미 들어 있는 말 · 중복 조각 */
  if (ct.indexOf(cp) === 0) return t;                                   /* 앞말이 자란 누적형 → 최신 문장으로 교체 */
  if (ct.indexOf(cp) >= 0) return t;                                    /* 새 조각이 이전 말 전체를 포함 */
  const aw = p.split(' '), bw = t.split(' ');
  let k = Math.min(aw.length, bw.length);
  for (; k >= 1; k--){ if (aw.slice(-k).join(' ') === bw.slice(0, k).join(' ')) break; }
  if (k >= 1) return norm(p + ' ' + bw.slice(k).join(' '));
  /* 띄어쓰기가 다른 겹침(문자열 기준)도 한 번만 */
  const maxC = Math.min(cp.length, ct.length, 40);
  for (let n = maxC; n >= 4; n--){ if (cp.slice(-n) === ct.slice(0, n)) return norm(p + ' ' + t.slice(n)); }
  return norm(p + ' ' + t);
}
/* srFinal 에 이미 들어간 말을 뺀 '새 interim 부분'만 남긴다(입력칸 중복 방지) */
function interimRemainder(base, interim){
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const b = norm(base), it = norm(interim);
  if (!it) return '';
  if (!b) return it;
  const cb = b.replace(/\s+/g, ''), ci = it.replace(/\s+/g, '');
  if (ci === cb || cb.indexOf(ci) >= 0) return '';
  const aw = b.split(' '), bw = it.split(' ');
  if (ci.indexOf(cb) === 0){
    if (bw.length > aw.length) return bw.slice(aw.length).join(' ');
    if (aw.length === 1 && bw.length === 1 && bw[0].length > aw[0].length) return bw[0].slice(aw[0].length);
    return '';
  }
  let k = Math.min(aw.length, bw.length);
  for (; k >= 1; k--){ if (aw.slice(-k).join(' ') === bw.slice(0, k).join(' ')) break; }
  if (k >= 1) return bw.slice(k).join(' ');
  return it;
}
/* [정규식, 한국어 직무명, 영어 직무명] — 위에서부터 먼저 맞는 한 가지를 고른다 */
const ROBOT_JOB_MAP = [
  [/전략|strategy/, '전략기획', 'Strategy & Planning'],
  [/브랜드|brand/, '브랜드 매니지먼트', 'Brand Management'],
  [/마케팅|marketing|그로스|growth/, '마케팅', 'Marketing'],
  [/백엔드|backend|서버|server/, '백엔드 개발', 'Backend Engineer'],
  [/프론트엔드|프론트|frontend/, '프론트엔드 개발', 'Frontend Engineer'],
  [/풀스택|full\s*stack/, '풀스택 개발', 'Full-stack Developer'],
  [/AI\s*·?\s*데이터|인공지능|데이터|data|analyst|\bai\b/, 'AI·데이터', 'AI & Data'],
  [/디자인|design|ux|ui/, 'UX·UI 디자인', 'UX/UI Designer'],
  [/인사|피플|people|채용|\bhr\b/, 'HR·인사', 'HR & People'],
  [/영업|세일즈|sales|\bbd\b|사업개발/, '영업·BD', 'Sales & BD'],
  [/글로벌|해외\s*영업|global/, '글로벌·해외영업', 'Global Business'],
  [/고객\s*성공|\bcs\b|customer success/, '고객성공·CS', 'Customer Success'],
  [/서비스\s*기획|기획|프로덕트|product|\bpm\b|\bpo\b|planner/, '서비스기획(PM·PO)', 'Service Planner (PM/PO)'],
  [/세무|tax/, '세무·회계', 'Tax & Accounting'],
  [/회계|재무|finance|accounting|account/, '회계·재무', 'Finance & Accounting'],
  [/총무|법무|legal/, '총무·법무', 'General Affairs & Legal'],
  [/개발|developer|engineer|엔지니어|프로그래머|코딩|software/, '소프트웨어 개발', 'Software Development'],
  [/생산|품질|quality/, '생산·품질', 'Production & Quality'],
  [/구매|물류|유통|logistics|scm/, '구매·물류·유통', 'Purchasing & Logistics'],
  [/연구|research|\br&d\b/, '연구·R&D', 'Research & Development'],
  [/분석|analytics|애널리스트/, '데이터 분석', 'Data Analyst'],
  [/투자|\bib\b|증권|investment/, '투자·IB', 'Investment & IB'],
  [/보안|security|정보보호/, '정보보안', 'Information Security'],
  [/노무|인사\s*노무/, '노무·HR', 'Labor & HR'],
  [/교육|교사|강사|teacher|training/, '교육·강사', 'Education & Training'],
  [/간호|의료|병원|clinical|nurse/, '의료·간호', 'Healthcare & Nursing'],
  [/건설|건축|토목|architecture|construction|civil/, '건설·건축', 'Construction & Architecture'],
  [/비서|secretary/, '비서·총무', 'Executive Assistant'],
  [/경영\s*지원|경영|운영|operations/, '경영지원', 'Business Operations'],
  [/콘텐츠|content/, '콘텐츠 기획', 'Content Planner'],
  [/\bpd\b|영상|video|producer/, 'PD·영상', 'Producer / Video'],
  [/광고|퍼포먼스|performance/, '광고·퍼포먼스', 'Performance Marketing'],
  [/컨설팅|consult/, '컨설팅', 'Consultant'],
  [/공공|공무원|public/, '공공기관', 'Public Sector'],
  [/금융|은행|bank/, '금융·은행', 'Banking & Finance'],
  [/인턴|intern/, '인턴', 'Intern'],
  [/신입|공채|new\s*grad/, '신입 공채', 'New Grad']
];
/* v1.5 — 매핑에 없는 "XX 면접" 도 동적 직무(XX)로 바로 시작하기 위한 보조 파서.
   · 직무·면접 단어가 아닌 잡음(시작·준비·해줘·오늘·영어·신입 등)과 알려진 회사명은 직무명에서 뺀다.
   · "회계 면접"처럼 ROBOT_JOB_MAP 에 있는 직무는 그 매핑을 우선한다. */
const DYN_JOB_STOP = /^(신입|경력|경력직|경력자|임원|주니어|인턴|공채|대기업|중견기업|스타트업|외국계|공공기관|공기업|빅테크|네카라쿠베|플랫폼|글로벌|해외|영어|english|한국어|한국말|국문|영문|korean|면접|인터뷰|interview|연습|실전|모의|시작|준비|질문|문제|문항|회사|기업|직무|포지션|position|role|좋아|싫어|어때|뭐|왜|어떻게|잘|모르|다시|다음|이제|그냥|진짜|정말|네|응|아니|오늘|지금|바로|일단|제발|좀|하나|한번|같이|함께|도와|도와줘|알려|알려줘|보여|보여줘|해줘|해봐|하자|가자|볼래|볼게|할래|싶어|있어|없어|되나|돼|합니다|저는|나는|내가|제가|나|저|내|it|job|company|please)$/i;
const DYN_JOB_STRIP = /(?:면접|인터뷰|interview)/gi;
function dynamicJobFromText(raw){
  let t = normalizeCmd(raw);
  if (!t) return null;
  if (t.replace(/\s+/g, '').length > 26) return null;
  if (/(그만|중단|종료|멈춰|다음\s*질문|모범\s*답안|가이드|체크\s*리스트|브리핑|기업\s*정보|후기|면접\s*코칭|주의할\s*점|어때|모르겠|없어|안\s*돼|안돼|싫어|재미없)/.test(t)) return null;
  t = t.replace(/(영어|english|in\s*english|한국어|한국말|한글|국문|우리말|korean)/gi, ' ');
  t = t.replace(/(?:질문|문항|문제)?\s*\d+\s*(?:개|문항|문제|questions?)?/g, ' ');
  t = t.replace(/(?:열|아홉|여덟|일곱|여섯|다섯|네|세|두|한|스무|스물)\s*(?:개|문항|문제)/g, ' ');
  t = t.replace(DYN_JOB_STRIP, ' ');
  t = t.replace(/(준비해\s*줘|준비해\s*주세요|준비해\s*봐|준비\s*해\s*줘|준비|시작해\s*줘|시작해\s*주세요|시작|연습해\s*줘|연습|해\s*줘\s*주세요|해\s*줘|해줘요|해줘|해\s*주세요|해주세요|해\s*봐|해봐|보여\s*줘|보여줘|틀어\s*줘|틀어줘|열어\s*줘|열어줘|하고\s*싶어|하고\s*싶어요|하자|가자|볼래|볼래요|볼게|할래|할래요|좀|으로|로|직무|포지션|으로서|쪽|분야|쪽으로|관련|관련해서|준비된|모드|focus|mode|start|begin|please)/gi, ' ');
  t = t.replace(/(오늘|지금|바로|일단|제발|빨리|그냥|이따|내일|저는|나는|내가|제가|나|저|좀)/g, ' ');
  const toks = t.split(/\s+/).map(s => s.replace(/^(?:[\[\](){}'"“”‘’])|(?:[\[\](){}'"“”‘’:：,.!?])$/g, '')).map(s => s.replace(/(에서|으로|의|은|는|을|를|에|도|만|와|과|이랑|랑|하고|쪽|분야)$/i, '')).filter(Boolean);
  if (!toks.length || toks.length > 3) return null;
  /* v1.6.1 버그 3 — 의문·청유·구어체 어미(“줄래”·“부탁”·“아직”·“등록증”)가 섞인 발화는 직무명이 아니다.
     두 어절 이상 문장형 입력도 직무명으로 쓰지 않는다 (예: “등록증 줄래 면접” → job 없음). */
  if (toks.length >= 2) return null;
  if (toks.some(tk => /(줄래|줄래요|해줘|해줄래|할래|할래요|부탁|부탁해|부탁해요|부탁합니다|아직|등록|등록증|다시|어디|코칭|뭐야|뭐지|어떻게|왜)/.test(tk))) return null;
  let c = toks.join(' ').trim();
  if (c.length < 1 || c.length > 20) return null;
  /* v1.6.2 — 1~2글자 가짜 직무명(‘요’·‘아’·‘어’·‘음’…)은 직무로 쓰지 않는다 */
  if (!isValidJobName(c)) return null;
  if (DYN_JOB_STOP.test(c)) return null;
  if (toks.every(tk => DYN_JOB_STOP.test(tk))) return null;
  if (typeof COMPANY_PROFILES !== 'undefined' && Array.isArray(COMPANY_PROFILES) && toks.some(tk => tk.length >= 2 && COMPANY_PROFILES.some(p => p && (p.name === tk || (p.keys && p.keys.test(tk)))))) return null;
  if (!/[가-힣A-Za-z]/.test(c)) return null;
  if (/(아니에요|아니야|없습니다|모릅니다|했습니다|했다|한다|할게요|주세요|줘요|네요|어요|아요|습니다|입니다)$/.test(c)) return null;
  return c;
}
/* v1.5 — "XX 면접" 처럼 시작 동사 없이 면접/인터뷰만 붙은 짧은 발화인지 판별 */
function isBareInterviewStart(text){
  const t = normalizeCmd(text);
  const compact = t.replace(/\s+/g, '');
  if (!compact || compact.length > 28) return false;
  if (/(기업|브리핑|후기|면접관|코칭|모범|가이드|체크|질문\s*목록|문항\s*목록|주의|의도|전략|어때|뭐야|뭐지|왜|어떻게|떨려|긴장|일정|장소|시간|결과|합격|준비됐|준비\s*됐|어려워|잘\s*봐|잘\s*봤|연기|취소|미루)/.test(t)) return false;
  const m = t.match(/^(.+?)\s*(?:면접|인터뷰|interview)\s*(?:(?:좀|한번|바로|준비|연습|시작|해\s*줘|해줘|해\s*봐|해봐|하기|볼래|볼래요|볼게|보고\s*싶어|보고\s*싶어요|가자|하자|으로|로|모드)\s*)*$/i);
  if (!m) return false;
  const pre = m[1].replace(/(이|가|을|를|은|는|도|에|로|으로|의)$/, '').trim();
  if (!pre) return false;
  const preToks = pre.split(/\s+/);
  if (preToks.every(t => /^(그만|다음|이제|잠깐|다시|오늘|지금|바로|일단|제발|좀|아니|안|못)$/.test(t))) return false;
  /* v1.5 — “영어 인터뷰”·“한국어 인터뷰”처럼 언어만 말한 경우는 기존 온보딩(트랙 되묻기)에 맡김 (언어+직무+면접은 바로 시작) */
  if (/^(영어|english|in\s*english|한국어|한국말|한글|국문|우리말|korean)$/i.test(pre)) return false;
  return true;
}
const JOB_EN_EXT = Object.assign({}, JOB_EN, {
  '전략기획':'Strategy & Planning', '풀스택 개발':'Full-stack Developer', 'UX·UI 디자인':'UX/UI Designer',
  'HR·인사':'HR & People', '재무·회계':'Finance & Accounting', '컨설팅':'Consultant', '공공·금융':'Public Sector',
  '회계·재무':'Finance & Accounting', '총무·법무':'General Affairs & Legal', '경영지원':'Business Operations',
  '서비스기획(PM·PO)':'Service Planner (PM/PO)', '백엔드 개발':'Backend Engineer', '프론트엔드 개발':'Frontend Engineer',
  'AI·데이터':'AI & Data', '마케팅':'Marketing', '글로벌·해외영업':'Global Business', '고객성공·CS':'Customer Success',
  '콘텐츠 기획':'Content Planner', 'PD·영상':'Producer / Video', '광고·퍼포먼스':'Performance Marketing',
  '브랜드 매니지먼트':'Brand Management', '공공기관':'Public Sector', '금융·은행':'Banking & Finance'
});

/* ── 확장 질문 풀 — 기본 3문항 이후(최대 10문항 이상 집중 모드) · 회사명 동적 삽입 ── */
const EXTRA_MAIN_Q = {
  corp: [
    (j, c) => `지원 동기를 여쭤볼게요. 왜 ${c || '우리 회사'}이고, 왜 지금 이 ${j} 직무인가요? 다른 회사가 아니라 ${c || '이 회사'}를 고른 이유를 한 가지 사례로 말씀해 주세요.`,
    (j, c) => `${j} 업무에서 가장 중요하다고 생각하는 역량은 무엇이고, 그 역량을 본인의 경험으로 어떻게 증명할 수 있나요?`,
    (j, c) => `실패했거나 기대에 못 미쳤던 경험을 하나 말씀해 주세요. 무엇이 원인이었고, 그 뒤에 무엇을 바꿨는지까지 듣고 싶습니다.`,
    (j, c) => `마감 안에 끝내기 어렵다고 판단될 때, 본인은 일을 어떻게 정리하고 주변에 어떻게 알리나요? 실제 사례가 있으면 함께 말씀해 주세요.`,
    (j, c) => `본인의 강점과 약점을 하나씩 말씀해 주세요. 약점은 최근에 어떻게 보완하고 있는지 구체적으로 말씀해 주세요.`,
    (j, c) => `${c || '입사'} 입사 후 5년 뒤 어떤 모습이 되어 있고 싶나요? 그 목표를 위해 지금 준비하고 있는 것이 있다면 함께 말씀해 주세요.`,
    (j, c) => `${c || '우리 회사'}의 최근 사업이나 제품·서비스 중 관심 있게 본 것이 있나요? 그 이유와, ${j} 직무에서 무엇을 더 해볼 수 있을지 말씀해 주세요.`,
    (j, c) => `여러 일이 동시에 몰렸을 때 우선순위를 어떻게 정하나요? 기준과 실제 사례를 함께 말씀해 주세요.`,
    (j, c) => `마지막으로, ${j} 직무 면접관에게 꼭 하고 싶은 말이나 역질문이 있다면 말씀해 주세요.`
  ],
  bigtech: [
    (j, c) => `최근에 해본 프로젝트나 공부 중 ${c || '우리 팀'}의 ${j} 직무와 가장 가깝다고 느낀 것은 무엇인가요? 왜 그렇게 생각했는지도 함께 말씀해 주세요.`,
    (j, c) => `본인이 만든 결과물 중 사용자가 실제로 써본 것을 하나 골라 소개해 주세요. 사용자 피드백을 받아 고친 경험이 있다면 더 좋습니다.`,
    (j, c) => `기술이나 방식 하나를 고를 때 어떤 기준으로 비교하나요? 실제로 다른 대안과 비교해 선택한 사례를 말씀해 주세요.`,
    (j, c) => `일정이 촉박해 완성도를 포기해야 할 때, 무엇을 남기고 무엇을 자를지 어떻게 정하나요?`,
    (j, c) => `동료가 본인 코드나 결과물에 수정 의견을 줬을 때 어떻게 반응하고 처리했는지 말씀해 주세요.`,
    (j, c) => `지금 다시 그 프로젝트를 한다면 무엇을 바꾸고 싶나요? 왜 그렇게 바꾸고 싶은지도 말씀해 주세요.`,
    (j, c) => `${c || '우리 팀'}에 온다면 첫 한 달 동안 무엇을 해보고 싶나요? ${j} 직무에서 가장 먼저 개선해 보고 싶은 지점과 함께 말씀해 주세요.`,
    (j, c) => `앞으로 1년 동안 새로 익히고 싶은 기술이나 분야는 무엇이고, 어떻게 익힐 계획인가요?`,
    (j, c) => `마지막으로, ${c || '우리 팀'}에 대해 궁금한 점이 있다면 편하게 질문해 주세요.`
  ],
  ceo: [
    (j, c) => `${c || '우리 팀'}은 팀 규모가 작습니다. 작은 팀에서 일해 본 경험이나 그런 환경을 좋아하는 이유를 말씀해 주세요.`,
    (j, c) => `주도적으로 시작해서 끝까지 해낸 일 중 가장 자랑스러운 것을 하나 말씀해 주세요.`,
    (j, c) => `계획이 틀어졌을 때 빠르게 방향을 바꿔 본 경험을 말씀해 주세요. 무엇을 근거로 판단했나요?`,
    (j, c) => `연봉이나 처우보다 더 중요하게 보는 것이 무엇인가요? 지금 ${c || '우리 팀'}에 지원한 이유와 연결해서 말씀해 주세요.`,
    (j, c) => `혼자 일할 때와 팀으로 일할 때 본인이 달라지는 점이 있나요? 최근 사례로 말씀해 주세요.`,
    (j, c) => `${c || '우리'}의 제품이나 서비스를 써봤다면 어떤 점이 인상적이었고, 어떤 점을 개선하고 싶었나요?`,
    (j, c) => `실패가 예상되는 상황에서도 시도해 봐야 한다고 생각하나요, 아니면 멈춰야 한다고 생각하나요? 본인의 기준을 말씀해 주세요.`,
    (j, c) => `입사 후 6개월 안에 스스로 정한 목표를 어떻게 세우고 확인하나요?`,
    (j, c) => `마지막으로, 대표에게 직접 하고 싶은 말씀이 있다면 한 가지만 말씀해 주세요.`
  ]
};
const EN_EXTRA_MAIN_Q = {
  corp: [
    (j, c) => `Why ${c || 'our company'}, and why this ${j} role now? Tell me about one concrete reason you chose ${c || 'us'} over other companies.`,
    (j, c) => `What competency matters most in the ${j} role, and how does your experience prove you have it?`,
    (j, c) => `Tell me about a time you failed or fell short of expectations. What caused it, and what did you change afterwards?`,
    (j, c) => `When a deadline looks at risk, how do you reorganize the work and tell the people around you? Please share a real example.`,
    (j, c) => `What is one strength and one weakness of yours? How have you been working on that weakness recently?`,
    (j, c) => `Where do you see yourself five years after joining ${c || 'us'}? What are you doing now to get there?`,
    (j, c) => `What recent product, service, or business of ${c || 'ours'} caught your attention, and what could you add to it in this ${j} role?`,
    (j, c) => `How do you set priorities when several tasks land at once? Share your criteria and a real example.`,
    (j, c) => `Last question. Is there anything you want to say to the ${j} interviewer, or a question you'd like to ask us?`
  ],
  bigtech: [
    (j, c) => `Which recent project or study feels closest to the ${j} role at ${c || 'our team'}? Tell me why.`,
    (j, c) => `Pick one thing you built that real users actually used. What did you change after hearing their feedback?`,
    (j, c) => `How do you compare technical options before choosing one? Walk me through a real decision and the alternatives you dropped.`,
    (j, c) => `When the schedule is tight and quality has to give, how do you decide what to keep and what to cut?`,
    (j, c) => `Tell me about a time a teammate reviewed your code or work and gave you feedback. How did you respond?`,
    (j, c) => `If you redid that project now, what would you change, and why?`,
    (j, c) => `If you join ${c || 'our team'}, what would you like to do in your first month? What would you improve first in the ${j} role?`,
    (j, c) => `What skill or field would you like to learn over the next year, and how do you plan to learn it?`,
    (j, c) => `Last question. Do you have any questions about ${c || 'our team'} or the role?`
  ],
  ceo: [
    (j, c) => `${c || 'Our team'} is small. Tell me about your experience working in a small team, or why you like that kind of environment.`,
    (j, c) => `Tell me about something you started on your own and carried to the end — the one you're proudest of.`,
    (j, c) => `Tell me about a time your plan went off track and you changed direction quickly. What did you base that decision on?`,
    (j, c) => `What matters to you more than salary or title? Please connect it to why you're applying to ${c || 'us'} now.`,
    (j, c) => `How are you different when working alone versus in a team? Share a recent example.`,
    (j, c) => `If you've tried ${c || 'our'} product or service, what impressed you and what would you improve?`,
    (j, c) => `Would you still try when failure is likely, or would you stop? Tell me your own rule.`,
    (j, c) => `How do you set and check your own goals for your first six months?`,
    (j, c) => `Last question. Is there one thing you'd like to say directly to the founder?`
  ]
};

/* ── 회사명 · 문항 수 추출 (AI 비서 음성 명령 보조 파서) ── */
const KO_NUM = { '한':1, '두':2, '세':3, '네':4, '다섯':5, '여섯':6, '일곱':7, '여덟':8, '아홉':9, '열':10, '스무':20, '스물':20, '서른':30 };
function extractCount(text){
  let m = text.match(/(\d+)\s*(?:개|문항|문제|question|questions)/) || text.match(/(?:질문|문항|문제)\s*(\d+)/) || text.match(/(\d+)\s*questions?/);
  if (m){ const n = parseInt(m[1], 10); if (n >= 1 && n <= 30) return n; }
  m = text.match(/(열|아홉|여덟|일곱|여섯|다섯|네|세|두|한|스무|스물)\s*(?:개|문항|문제)/);
  if (m && KO_NUM[m[1]]) return KO_NUM[m[1]];
  return null;
}
const COMPANY_STOP = /^(면접|면접인데|면접이고|면접에서|면접을|면접이|면접은|인터뷰|interview|질문|문항|문제|집중|집중해줘|집중해|집중해요|집중하자|집중해서|시작|시작해|시작해줘|시작해요|시작하자|해줘|해주세요|해봐|줘|좀|제발|빨리|지금|바로|당장|모드|으로|로|에서|인데|이고|이면|이야|야|이요|요|with|for|at|in|the|a|an|and|of|please|mode|focus|questions?|question|start|begin|go|to|on|me|my|do|case|스터디|study|맞춤|맞춤형|준비|준비해줘|준비해|담당자|담당|매니저|실무자|리더|책임자|체험|연습|바꿔|바꿔줘|바꿔주세요|전환|전환해|전환해줘|돌려|돌려줘|틀어줘|면접관|직무|포지션|position|role|회사|기업|케이스|정보|브리핑|소개|평판|기사|보여줘|보여|알려줘|요약|주요|어때|경영|비즈니스|프로덕트|콘텐츠|미디어|신입|인턴|공공|금융|해외|글로벌|개발|스타트업|대기업|네카라쿠베|빅테크|주니어|공채|플랫폼|스타트|초기|부서|팀|에|도|만|는|은|이|가|을|를|와|과|싶어|싶어요|싶다|싶은데|지원|지원하고|지원해|지원해서|지원하는|보고|보고서|일하고|일할|다니고|다닐|하고|해줘|해줘요|해주세요|해요|해|볼래|볼래요|볼게|할래|할래요|할게|부탁해|부탁해요|원해|원해요|좋아|좋아요|어때|어때요|어떨까|될까|좋을까|추천|알려줘|괜찮아|면접하고|취업|준비중|지망|희망|관심|쪽|분야|직무로|쪽으로|으로|로|아직|등록|등록증|줄래|줄래요|줄까|줄까요|해줄래|해줄래요|부탁|부탁해|부탁해요|부탁합니다|부탁드려요|코칭|다시|어디|어디서|어디에|뭐야|뭐지|뭐예요|뭐냐|누구|왜|언제|어느|어떤|어떻게|해요|해줄게|할게요|할래요|볼래요|볼게요|좋아요|좋겠어|좋겠어요|싶어요|있는지|있나요|있어요|없어요|되나요|돼요|그래서|그런데|근데|그리고|저기|저기요|일단|잠깐|잠시)$/;
function extractCompany(text, jobMatch){
  let t = String(text || '');
  t = t.replace(/영어|english|한국어|한국말|한글|korean|hanguk|hangook|hankuk|hankook/gi, ' ');
  if (jobMatch) t = t.replace(jobMatch, ' ');
  t = t.replace(/(?:질문|문항|문제)?\s*\d+\s*(?:개|문항|문제|question|questions)?/g, ' ');
  t = t.replace(/(?:열|아홉|여덟|일곱|여섯|다섯|네|세|두|한|스무|스물)\s*(?:개|문항|문제)/g, ' ');
  const tokens = t.split(/\s+/).map(s => s.trim()).filter(Boolean);
  const keep = [];
  for (let tok of tokens){
    tok = tok.replace(/^[^가-힣A-Za-z0-9]+|[^가-힣A-Za-z0-9]+$/g, ''); /* “·인사” 같은 구분자 꼬리 제거 */
    for (let k = 0; k < 2; k++) tok = tok.replace(/(에서|으로|의|은|는|이|가|을|를|에|도|만|와|과|이랑|랑|하고)$/i, '');
    if (!tok || /^\d+$/.test(tok) || tok.length < 2) continue;
    if (COMPANY_STOP.test(tok)) continue;
    /* v1.5.3 버그 3 — 구어체 어미가 붙은 토큰(“보고싶어”·“지원하고”·“일하고싶어”)은 회사명에서 제외 */
    if (/(싶어|싶어요|싶다|지원하고|지원해|지원|일하고|다니고|볼래|볼게|할래|할게|해줘|해주세요|부탁해|원해|좋을까|어떨까|될까|어때|보고|쪽으로|쪽|분야|직무|포지션)(?:요)?$/.test(tok)) continue;
    if (/(싶어|싶어요|지원|일하고|다니고|볼래|해줘|부탁해|보고싶)/.test(tok)) continue;
    /* v1.6.1 버그 3 — 의문·청유·구어체 어미(“줄래”·“해줘”·“할래”·“부탁”·“아직”·“등록증”)가 붙은 토큰은 절대 회사명이 아니다 */
    if (/(줄래|줄래요|줄까|줄까요|해줄래|해줄래요|해줘|해줘요|해주세요|할래|할래요|할게|할게요|부탁|부탁해|부탁해요|부탁합니다|부탁드려요|아직|등록|등록증|다시|어디|어디서|코칭|뭐야|뭐지|뭐예요|뭐냐|왜|언제|어느|어떻게|일까|될까|어때|어떨까|좋을까|인가요|인가|이에요|예요|입니다|합니다|했어|했어요|했다|한다|하자|보자|보고)(?:요)?$/.test(tok)) continue;
    if (/(줄래|부탁|등록증|아직|코칭)/.test(tok)) continue;
    /* v1.5.3 — 직무명의 나머지 조각(“HR·인사”에서 ‘hr’만 지워진 ‘인사’)은 회사명이 아니다 */
    if (ROBOT_JOB_MAP.some(pair => pair[0].test(tok))) continue;
    keep.push(tok);
  }
  if (!keep.length) return null;
  /* v1.6.1 버그 3 — 두 어절 이상 남으면 문장형 입력으로 보고 회사명으로 추출하지 않는다
     (예: “아직 등록증 줄래 신입 공채 면접” → company 없음) */
  if (keep.length >= 2) return null;
  let c = keep.join(' ');
  if (c.length > 24) c = c.slice(0, 24);
  if (!/[가-힣]/.test(c)) c = c.replace(/\b[a-z]/g, ch => ch.toUpperCase());
  return c;
}

/* 일상 인사·마이크 테스트·일반 대화 패턴 (명령으로 못 알아듣지 않고 다정하게 대화형으로 응답) */
const ROBOT_CHAT_RE = /들리|들려|테스트|아아|여보세요|안녕|반가|피터|비서|뭐야|누구|(^|\s)(하이|헬로|hello|hi|hey)(\s|$)/;
/* v1.4.13 — 인사·오프닝 건너뛰기 명령 (“바로 넘어가”·“넘어가 줘”·“건너뛰어”·“스킵”·“인사 그만”·“그만하고 넘어가”·“넘어가 좋아” 등)
   · “그만” 종료보다 먼저 판정한다(단, “인사/오프닝”이 붙은 경우만 — 단독 “그만”은 기존대로 종료).
   · “다음·스킵·딴 거·다른 질문”은 기존대로 intent 'next' 로 통일한다. */
const ROBOT_SKIP_RE = /^(?:(?:네|응|어|좋아|좋아요|그래|그래요|그럼|자|바로|지금|일단|좀|빨리|그냥|잠깐|오케이|ok|okay|now|just)\s+)*(?:(?:(?:환영\s*인사|시작\s*인사|인사말|인사|오프닝)(?:은|는|도|이|가|을|를)?\s*(?:그만(?:해|해요|해줘|해주세요|하고|두고|됐어|됐어요|이야)?|관둬|관둘래|생략(?:해|해줘|해요|해주세요)?|빼고|빼|말고|없이|안\s*해도\s*(?:돼|돼요)|필요\s*없(?:어|어요)|됐어(?:요)?|스킵(?:해|해줘|해요)?|건너\s*뛰(?:어|어줘|어요|기|고)|넘어가\s*(?:줘|요|주세요|줘요)?|넘겨)(?:\s*(?:좋아|좋아요|그래|그래요|네|응|어|해|해줘|해요|줘|주세요|please|now|부탁해|부탁해요))*)|(?:(?:(?:환영\s*인사|시작\s*인사|인사말|인사|오프닝)(?:은|는|도|이|가|을|를)?\s*)?(?:그만(?:하고|두고)\s+)?(?:바로\s*|빨리\s*|그냥\s*|좀\s*)?(?:넘어가\s*(?:줘|줘요|주세요|요|세요|볼게|볼래|주실래|갈래|가요|볼까|시다)?|너머가\s*(?:줘|줘요|주세요|요|볼게)?|건너\s*뛰(?:어|어\s*줘|어줘|어요|어주세요|어\s*좋아|어\s*좋아요|기|고|자|어\s*볼래)?|스킵(?:해|해줘|해요|해주세요|할래|하고|좋아)?|skip|next|pass|다음(?:\s*(?:으로|질문|단계|화면|진행|넘어가|이동|시작))?|넥스트(?:\s*(?:질문|퀘스천))?)(?:\s*(?:좋아|좋아요|그래|그래요|네|응|어|해|해줘|해요|줘|주세요|please|now|부탁해|부탁해요))*))$/;
/* v1.4.13 — 앞말이 잘린 부분 발화(예: “준비해 줘”, “해 줘”, “시작”) 판별.
   · 직무·회사·면접 같은 실제 내용이 없는 짧은 조각만 해당한다(일반 대화·답변은 제외). */
const PARTIAL_JOB_RE = /(마케팅|인사\s*담당|인사|개발|백엔드|프론트|디자인|영업|재무|회계|전략|기획|데이터|운영|생산|품질|구매|물류|유통|광고|홍보|고객|서비스|연구|분석|관리|비서|법무|투자|상품|콘텐츠|마케터|엔지니어|프로덕트|pm|pd|hr|ux|ui|삼성|토스|네이버|카카오|쿠팡|현대|lg|sk|신입|경력|임원|영어|한국어)/i;
const PARTIAL_FRAGMENT_RE = /^(?:(?:좀|그냥|바로|지금|일단|제발|빨리|그거|그걸|이거|이걸)\s+)*(?:준비\s*(?:해|해\s*줘|해\s*주세요)?|해\s*줘|해\s*주세요|해줘|해줘요|해주세요|해\s*볼래|해볼래|시작|시작\s*해|시작해\s*줘|시작해줘|시작해\s*주세요|시작해주세요|하고\s*싶어|하고\s*싶어요|하고\s*싶다|할래|할래요|볼래|볼래요|원해|원해요|주세요|줘|줘요|도와\s*줘|도와줘|열어\s*줘|열어줘|틀어\s*줘|틀어줘|보여\s*줘|보여줘|가\s*줘|갈래|면접|인터뷰|연습|연습\s*해|연습해\s*줘|연습해줘|하면\s*돼|할\s*수\s*있어|도와|help)(?:\s*(?:줘|줘요|주세요|요|해|해요|해줘|해주세요|할래|볼래|좋아|좋아요))*$/;
function isPartialUtterance(raw){
  const t = normalizeCmd(raw);
  const compact = t.replace(/\s+/g, '');
  if (!compact || compact.length > 14) return false;
  if (PARTIAL_JOB_RE.test(t)) return false;
  return PARTIAL_FRAGMENT_RE.test(t);
}
function parseRobotCommand(raw){
  const text = normalizeCmd(raw);
  const out = { raw: String(raw || ''), text, intent: 'unknown', job: null, jobEn: null, lang: null, persona: null, voice: null, tab: null, count: null, company: null, execSet: null };
  if (!text) return out;
  const hasHangul = /[가-힣]/.test(text);
  if (!hasHangul) out.lang = 'en';
  const has = re => re.test(text);
  const compact = text.replace(/\s+/g, '');
  const isShort = compact.length <= 30;

  /* v1.4.13 — 인사·오프닝 건너뛰기 ("바로 넘어가"·"넘어가 줘"·"건너뛰어"·"스킵"·"인사 그만"·"그만하고 넘어가"·"넘어가 좋아") → next (종료 '그만'보다 먼저)
     단독 '그만'·'그만하고 싶어'는 ROBOT_SKIP_RE 에 걸리지 않으므로 기존대로 stop 이다. */
  if (isShort && ROBOT_SKIP_RE.test(text)){ out.intent = 'next'; out.skip = true; return out; }

  /* 그만 / 종료 → stop  (먼저 검사: "그만"은 멈춤보다 강하다) */
  if (isShort && (has(/(^|\s)(그만|그만해|그만해줘|그만둘래|그만할래|그만할게|그만하고\s*싶어\w*|이제\s*그만|종료|종료해|끝|끝내|끝내줘|끝낼래|중지|중단|중단해|스톱|stop|quit|exit)(\s|$)/)
      || has(/(면접|interview)\s*(그만|종료|끝|중지|중단|stop|quit)/))) { out.intent = 'stop'; return out; }
  /* 잠깐 멈춰 → pause */
  if (has(/(잠깐|잠시|잠깐만)?\s*(멈춰|멈춰줘|멈춤|멈춰요|일시정지|일시\s*멈춤|스탑|pause|hold on)/)
      || has(/^(잠깐|잠시)(\s*만)?$/) || has(/\bwait\b/)) { out.intent = 'pause'; return out; }
  /* 계속 → resume */
  if (has(/(계속|계속해|계속해줘|이어서|이어서\s*해|재개|resume|continue|go on|다시\s*시작)/)) { out.intent = 'resume'; return out; }
  /* 소리 */
  if (has(/(소리\s*(켜|켜줘|올려)|음소거\s*(해제|풀어)|볼륨\s*(올려|켜)|unmute|sound on)/)) { out.intent = 'unmute'; return out; }
  if (has(/(음소거|조용히|무음|소리\s*(꺼|꺼줘|줄여|줄여줘|끄)|mute|silence)/)) { out.intent = 'mute'; return out; }
  /* 목소리 성별 — "남성/여성 비서" 캐릭터 전환도 같은 명령으로 */
  if (has(/(여성|여자|female|woman)/)) { out.intent = 'voice'; out.voice = 'female'; return out; }
  if (has(/(남성|남자|\bmale\b|\bman\b)/)) { out.intent = 'voice'; out.voice = 'male'; return out; }

  /* v1.4 스페셜 · 경력직·임원 실전 면접 (Peter Bang Executive Guide) — 일반 ‘면접 시작’보다 먼저 */
  /* v1.4.5 — “경력직 역량 면접”·“역량 면접”·“경력자”·“임원 면접” 등 어떤 뉘앙스도 경력직·임원 스페셜 트랙으로 */
  const execWord = has(/(경력직|경력\s*직|경력자|경력\s*면접|역량\s*면접|역량\s*인터뷰|역량\s*평가|임원\s*면접|임원|executive|experienced|experience\s*hire|competency|스페셜\s*면접|special\s*interview)/);
  if (execWord && (has(/(면접|interview|가이드|guide|체크리스트|checklist|시작|start|begin|연습|practice)/) || compact === '임원' || compact === '경력직' || compact === '경력자' || compact === 'executive' || compact === '역량면접')){
    if (has(/(가이드|guide|체크리스트|checklist|질문\s*목록|문항\s*목록|목록|리스트)/) && !has(/(시작|start|begin|연습|practice)/)){
      out.intent = 'execguide';
      out.lang = has(/(영어|english|in english)/) ? 'en' : (has(/(한국어|한국말|한글|국문|우리말|korean|hanguk|hangook|hankuk|hankook)/) ? 'ko' : (hasHangul ? null : 'en'));
      return out;
    }
    out.intent = 'special';
    out.lang = has(/(영어|english|in english)/) ? 'en' : (has(/(한국어|한국말|한글|국문|우리말|korean|hanguk|hangook|hankuk|hankook)/) ? 'ko' : (hasHangul ? null : 'en'));
    out.execSet = has(/(심화|deep|30)/) ? 'deep' : has(/(bspe|임원\s*핵심|90일|90\s*day)/) ? 'bspe' : 'core';
    return out;
  }
  /* v1.4.18 — 03 면접관·코칭 탭 전환 + 코칭 안내 · 면접 가이드 / 주의할 점 음성 읽기 (일반 ‘면접 시작’보다 먼저) */
  /* v1.6.1 — “사람 면접관·현직자 예약·코칭 예약”처럼 명확히 03 사람 예약 탭을 말할 때만 03 탭 */
  if (compact.length <= 40 && COACH_TAB_STRONG_RE.test(text)){ out.intent = 'coaching'; out.tabExplicit = true; return out; }
  /* v1.6.1 — “팁·도와줘·어떻게 말해·어떨까” → AI 1:1 옆자리 코치 (언제나 #ovLiveCoach) */
  if (compact.length <= 40 && COACH_ASK_TIP_RE.test(text)){ out.intent = 'aicoach'; return out; }
  /* v1.6.1 — “면접 코칭·코칭 부탁” → coaching. 03 면접관·코칭 탭은 “사람 면접관/현직자 예약/코칭 예약/코칭 탭”처럼 명시할 때만 */
  if (compact.length <= 40 && ROOM_AI_COACH_RE.test(text) && !COACH_TAB_EXPLICIT_RE.test(text)){ out.intent = 'coaching'; return out; }
  if (compact.length <= 40 && ROOM_COACHING_RE.test(text)){ out.intent = 'coaching'; out.tabExplicit = COACH_TAB_EXPLICIT_RE.test(text); return out; }
  if (compact.length <= 40 && ROOM_GUIDEHELP_RE.test(text)){ out.intent = 'guidehelp'; return out; }
  if (compact.length <= 40 && ROOM_CAUTION_RE.test(text)){ out.intent = 'cautionhelp'; return out; }
  /* 면접 시작 (회사명 · 문항 수 · 직무 · 언어 · 면접관 유형 추출) */
  const interviewWord = has(/(면접|interview|인터뷰)/);
  const startWord = has(/(시작|시작해|시작해줘|스타트|start|begin|켜줘|틀어|해줘|해\s*줘|준비해\s*줘|준비\s*해\s*줘|해봐|해\s*봐|go\b)/)
    || (interviewWord && has(/(바꿔\s*줘|바꿔\s*주세요|전환해\s*줘|전환해\s*주세요|돌려\s*줘|돌려\s*주세요|틀어\s*줘|틀어\s*주세요)/))
    /* v1.5 — "회계 면접"·"간호사 면접"처럼 XX 면접만 말해도 예시 안내로 막지 않고 바로 시작 */
    || (interviewWord && isBareInterviewStart(text));
  if (interviewWord && startWord){
    out.intent = 'start';
    if (has(/(영어|english|in english)/)) out.lang = 'en';
    else if (has(/(한국어|한국말|한글|국문|우리말|korean|hanguk|hangook|hankuk|hankook)/)) out.lang = 'ko';
    let jobMatch = null;
    for (const [re, ko, en] of ROBOT_JOB_MAP){ const mm = text.match(re); if (mm){ out.job = ko; out.jobEn = en; jobMatch = mm[0]; break; } }
    if (!jobMatch){
      /* v1.5 — 매핑에 없는 직무도 "XX 면접" 이면 동적 직무명(XX)으로 시작. 알려진 회사/일반 명사는 직무로 삼지 않는다 */
      const dj = dynamicJobFromText(text);
      if (dj){ out.job = dj; out.jobEn = dj; out.jobDynamic = true; jobMatch = dj; }
    }
    out.count = extractCount(text);
    out.company = extractCompany(text, jobMatch);
    if (has(/(대기업|신입\s*공채|공채|corp)/)) out.persona = 'corp';
    else if (has(/(네카라쿠베|빅테크|big\s*tech|주니어|it\s*기업|플랫폼|bigtech)/)) out.persona = 'bigtech';
    else if (has(/(스타트업|startup|초기\s*기업)/)) out.persona = 'ceo';
    return out;
  }
  /* 언어만 바꾸기 (v1.4.2 — “한국말·한국말로·Korean·switch to Korean·hanguk” 포함, edit의 ‘바꿀게’보다 먼저) */
  if (has(/(영어|english)/)) { out.intent = 'lang'; out.lang = 'en'; return out; }
  if (has(/(한국어|한국말|한글|국문|우리말|korean|hangul|hanguk|hangook|hankuk|hankook)/)) { out.intent = 'lang'; out.lang = 'ko'; return out; }
  /* ── 키보드 없이 조작하는 음성 명령들 ── */
  /* v1.4.5 — “다음/넘어가/넘어가줘/패스/스킵/딴 거/다른 질문” 등 넘김 뉘앙스 확대 */
  if (isShort && (has(/^(다음|다음\s*질문|다음\s*질문으로|다음으로|다음\s*문제|넘어가|넘어가줘|넘어가요|넘어가주세요|스킵|skip|next|딴\s*(?:거|것|질문|문제)|다른\s*(?:질문|문제|문항|거|것)|넥스트)(\s|$)/) || has(/^(?:딴\s*거|다른\s*질문|다른\s*거)(?:\s*(?:로|으로|해줘|해요|주세요|넘어가|넘어가줘|보여줘|틀어|할래|할게))?$/))) { out.intent = 'next'; return out; }
  if (has(/(다시\s*(들려|말해|틀어|재생)|질문\s*(다시|한\s*번\s*더)|한\s*번\s*더\s*(들려|말해)|repeat|say (it )?again|play (the )?question)/)) { out.intent = 'repeat'; return out; }
  if (has(/(내\s*(답변|목소리|말)|내가\s*(한|말한)|my (answer|voice)|replay my)/)) { out.intent = 'myanswer'; return out; }
  if (has(/(다시\s*녹음|다시\s*말할게|다시\s*말해볼게|지우고\s*다시|retry|record again)/)) { out.intent = 'retry'; return out; }
  if (has(/(답변\s*수정|수정|고칠|고쳐|바꿀게|edit)/)) { out.intent = 'edit'; return out; }
  if (isShort && has(/(제출|보내기|submit|send answer)/)) { out.intent = 'submit'; return out; }
  if (has(/(건너뛰|스킵|skip|pass|패스)/)) { out.intent = 'skip'; return out; }
  /* 문항 수만 바꾸기: "질문 5개만" */
  const cnt = extractCount(text);
  if (cnt && has(/(질문|문항|문제|개|question)/)){ out.intent = 'count'; out.count = cnt; return out; }
  /* 기업 정보 · 평판 · 기사 브리핑 */
  if (has(/(기업\s*정보|회사\s*정보|기업\s*브리핑|회사\s*브리핑|회사\s*소개|브리핑|평판|주요\s*기사|company info|company briefing)/)){
    out.intent = 'company';
    out.company = extractCompany(text, null);
    return out;
  }
  /* v1.4.9 — 같은 의도의 질문 유형 · 다른 모범답안 · 의도 · 전략 (면접방 전용, 홈에서는 안내) */
  if (compact.length <= 40 && ROOM_QVAR_RE.test(text)){ out.intent = 'qvarhelp'; const qv = roomQvarTypeFromText(text); if (qv != null) out.qvar = qv; return out; }
  if (compact.length <= 40 && ROOM_SAMPLE_MORE_RE.test(text)){ out.intent = 'samplemore'; return out; }
  if (compact.length <= 40 && ROOM_INTENT_RES.some(re => re.test(text))){ out.intent = 'intenthelp'; return out; }
  if (compact.length <= 40 && ROOM_STRATEGY_RES.some(re => re.test(text))){ out.intent = 'strategyhelp'; return out; }
  /* v1.4.1 — 면접방 즉시 모범답안·코칭 보기 */
  if (has(/(모범\s*답안|모범\s*답변|모법\s*답안|모법\s*답변|못\s*본\s*답안|못본\s*답안|모든\s*답안|예시\s*답변|답변\s*예시|예시\s*답|샘플\s*답변|sample\s*answers?|model\s*answers?|example\s*answers?|mobeom|mot\s*bon\s*(?:dahan|dapan|dab\s*an)|sample\s*dahan|model\s*dahan)/)
      || (isShort && has(/(^|\s)코칭\s*(보여|보기|카드|열어|들려|으로|로|해)?(\s|$)/))) { out.intent = 'sample'; return out; }
  /* v1.4.1 — 가이드·체크리스트 열기 (#ovExec) */
  if (isShort && has(/(^|\s)(가이드|체크\s*리스트|체크리스트|guide|checklist|check\s*list)(\s|$)/)) {
    out.intent = 'execguide';
    out.lang = has(/(영어|english)/) ? 'en' : (has(/(한국어|한국말|한글|국문|우리말|korean|hanguk|hangook|hankuk|hankook)/) ? 'ko' : null);
    return out;
  }
  /* 탭 이동 */
  if (has(/(면접\s*후기|후기|톡|talk)/)) { out.intent = 'tab'; out.tab = 'talk'; return out; }
  if (has(/(실전\s*면접관|현직자|라이브|live)/)) { out.intent = 'tab'; out.tab = 'live'; return out; }
  if (has(/(기업|행사|비즈|biz|광고)/)) { out.intent = 'tab'; out.tab = 'biz'; return out; }
  if (has(/(홈|처음으로|메인|모의면접\s*화면|home)/)) { out.intent = 'tab'; out.tab = 'ai'; return out; }
  /* 도움말 */
  if (has(/(도움말|명령어|뭐\s*할\s*수|사용법|help|어떻게\s*써)/)) { out.intent = 'help'; return out; }
  /* 인사 · 마이크 테스트 · 일반 대화 — "지금 잘 들리나요", "잘 들려", "들리니", "안녕", "여보세요", "테스트", "피터" 등 */
  if (has(ROBOT_CHAT_RE)) { out.intent = 'chat'; return out; }
  /* v1.4.4 — 한글 자모·발음 퍼지 매칭 폴백 (구만·한궁말·잉글리시·모은다면 등) */
  const fz = fuzzyMatchCommand(text);
  if (fz && fz.intent){
    if (fz.intent === 'sample'){ out.intent = 'sample'; return out; }
    if (fz.intent === 'roomstop'){ out.intent = 'stop'; return out; }
    if (fz.intent === 'roomlang'){ out.intent = 'lang'; out.lang = fz.lang; return out; }
  }
  return out;
}

/* ═══════════════════════════════════════════════════════════════════════
   v1.4.1 — 면접방 실시간 음성 명령 인터셉트
   · 답변으로 제출하기 전에 final·interim 발화를 먼저 명령어 파서로 검사한다
     ① 언어 전환 (영어 버전으로 바꿔줘 · 영어로 바꿔줘 · 영어 면접 · English · 한국어로 바꿔줘 · 국문으로)
        → 질문 인덱스·스페셜 트랙 상태를 유지한 채 즉시 KO↔EN 전환 후 해당 언어 질문 안내·시작
     ② 모범답안·코칭 즉시 보기 (모범답안 알려줘 · 못 본 답안 알려줘 · 예시 답변 · 코칭 보여줘 · sample answer)
        → 답변하지 않아도 즉시 코칭 카드로 전환, 짧게 읽어준 뒤 사용자의 다음 말/선택을 기다림(자동 강제 넘김 없음)
     ③ 즉시 중단·종료 (그만 · 그만하고 싶어 · 이제 그만 · 멈춰 · 끝내줘 · 중단 · stop · quit)
        → TTS·Rec·Flow 타이머 즉시 전부 중단, 답변이 있으면 리포트 / 없으면 홈
     ④ 다음 질문·건너뛰기 (다음 질문 · 패스 · 건너뛰기 · skip · next)
     ⑤ 가이드·체크리스트 열기 (가이드 · 체크리스트 → #ovExec)
   ═══════════════════════════════════════════════════════════════════════ */
const ROOM_CMD_MAX = 60; /* v1.4.3 — 구어체·앞뒤 수식어가 붙은 20~60자 발화도 핵심 의도가 분명하면 명령으로 처리 */
/* v1.4.2 — 면접방 언어 전환 키워드: 한국말·한국말로·Korean·switch to Korean + en-US 오인식(hanguk/hangul/korea) */
const ROOM_LANG_KO_WORD = '(?:한국말로|한국말|한국어로|한국어|한글로|한글|국문으로|국문|우리말로|우리말|korean\\s*mal|hanguk\\s*malro|hangukmalro|hanguk\\s*mal|hangook\\s*malro|hangook\\s*mal|hankuk\\s*malro|hankuk\\s*mal|hankook\\s*malro|hankook\\s*mal|hangukmal|korean|hangul|hanguk|hangook|hankuk|hankook|korea)';
const ROOM_LANG_EN_WORD = '(?:영어로|영어|영문으로|영문|english)';
const ROOM_LANG_KO_RE = new RegExp(ROOM_LANG_KO_WORD);
const ROOM_LANG_EN_RE = new RegExp(ROOM_LANG_EN_WORD);
const ROOM_LANG_WORD_RE = new RegExp(ROOM_LANG_KO_WORD + '|' + ROOM_LANG_EN_WORD);
const ROOM_LANG_STRIP_RE = new RegExp('(?:' + ROOM_LANG_KO_WORD + '|' + ROOM_LANG_EN_WORD + ')(?:\\s*(?:로|으로))?', 'g');
/* v1.4.2 — interim 명령 확정 안정화(ms): 이 시간 안에 추가 단어가 없으면 1.2초 침묵을 기다리지 않고 즉시 실행 */
const ROOM_CMD_STABILIZE_MS = 250;
const ROOM_STOP_RE = /^(?:(?:아|아이|아니|어|음|이제|그냥|잠깐|잠시|잠시만|지금|지금은|이제는|일단|면접|좀|나|난|내가|저|저는|제가|저기|저기요|여보세요|이봐|이봐요|자|근데|그런데|그래서|아무튼|암튼|수고\s*하셨습니다|수고\s*했어요|수고\s*했어|고생\s*했어요|고생\s*했어|여기까지|이만|ok|okay|now|alright|all\s*right|um|uh|well|so|then|just|please|hey|peter)\s+)*(?:그\s*만(?:\s*(?:해|해요|해줘|해주세요|하고\s*싶어[가-힣]*|하고\s*싶습니다|하고\s*싶다|하고\s*싶은데[가-힣]*|하고\s*싶어서|할래[가-힣]*|할게[가-힣]*|할까[가-힣]*|둘래[가-힣]*|둘게[가-힣]*|하자[가-힣]*|두고\s*싶어[가-힣]*|두겠[가-힣]*))*|그만두고\s*싶어[가-힣]*|그만둘래[가-힣]*|그만둘게[가-힣]*|그만두겠[가-힣]*|그만두자[가-힣]*|관두고\s*싶어[가-힣]*|관둘래[가-힣]*|관둘게[가-힣]*|안\s*할래[가-힣]*|안할래[가-힣]*|하지\s*않을래[가-힣]*|접을래[가-힣]*|때려\s*칠래[가-힣]*|때려칠래[가-힣]*|이제\s*됐어[가-힣]*|됐어\s*그만|이만\s*그만|그만\s*이만|멈춰(?:\s*(?:줘|줘요|주세요))?|그만해(?:\s*(?:줘|요|주세요))?|중단(?:\s*(?:해|해요|해줘|해주세요|할래|할게))?|중지(?:\s*(?:해|해요|해줘|해주세요))?|끝내(?:\s*(?:줘|줘요|주세요|줄래|줄게))?|끝낼래|종료(?:\s*(?:해|해요|해줘|해주세요|할래))?|스톱|스탑|stop(?:\s*(?:it|this|now|please|the\s*interview))?|quit|exit|(?:i\s*(?:want|wanna|would\s*like)\s*to|let\s*me)\s*(?:stop|quit|end)(?:\s*(?:it|this|the\s*interview))?|i\s*dont\s*want\s*to\s*(?:continue|do\s*this|go\s*on)|thats\s*enough|that\s*is\s*enough|end\s*(?:it|this|the\s*interview)|(?:ku|gu|geu|keu)\s*man(?:\s*(?:hae|haeyo|hago\s*(?:sipeo|shipeo|shipo|sippo)|hal\s*lae|hal\s*ge|dul\s*lae|dul\s*ge))?)(?:\s*(?:please|now|부탁해|부탁해요|제발))?$/;
const ROOM_NEXT_RE = /^(?:(?:네|응|어|좋아|좋아요|그래|그래요|자|그럼|바로|지금|잠깐|ok|okay|now|alright|please|yeah|yes)\s+)*(?:다음(?:\s*(?:질문|문제|문항|걸음|단계|것|거|으로|로|넘어가|넘어가줘|넘어가요|넘어가주세요|가|가자|가요|해|해줘|해요|해주세요|틀어|틀어줘|보여줘|보여|시작|할래|할게))*|넘어가(?:\s*(?:줘|요|주세요|볼게|볼래))?|패스(?:\s*(?:할래|할게|해|해줘|해요))?|건너\s*뛰(?:\s*(?:기|어|어줘|어요|어주세요|자|어\s*볼래))?|스킵(?:\s*(?:해|해줘|해요|할래))?|skip(?:\s*(?:it|this|one|please|now))*|next(?:\s*(?:question|one|please|now|go))*|pass(?:\s*(?:it|this|please|now))*|go\s*next|move\s*on|(?:딴|다른)\s*(?:질문|문제|문항|거|것)(?:\s*(?:으로|로|넘어가|넘어가줘|넘어가요|넘어가주세요|해|해줘|해요|주세요|보여줘|보여|할래|할게|틀어|시작|가|가자))*|(?:daum|daeum|taum|dahm)(?:\s*(?:jilmun|question))?|넥스트(?:\s*(?:질문|퀘스천))?)(?:\s*(?:please|now|부탁해|부탁해요|제발))?$/;
/* v1.6.1 — 말로 “그만/멈춰/스톱/잠깐/쉬자”는 면접을 끝내지 않고 마이크만 즉시 멈춰 조용히 대기한다 */
const ROOM_QUIET_PAUSE_RE = /^(?:(?:네|응|어|좋아|그래|자|그럼|일단|지금|이제|좀|그냥)\s+)*(?:그만(?:해|해요|해줘|해주세요)?|멈춰(?:줘|줘요|주세요)?|멈춤|스톱|스탑|stop|잠깐|잠깐만|잠시|잠시만|쉬자|쉬어|쉬어요|쉬자요|쉬고\s*싶어(?:요)?|잠깐\s*쉬자|잠깐\s*쉬어|잠깐\s*멈춰|잠시\s*멈춰|잠깐만\s*멈춰)(?:\s*(?:please|now|부탁해|부탁해요))?$/;
function isQuietPauseUtterance(text){
  const t = normalizeCmd(text);
  if (!t) return false;
  return ROOM_QUIET_PAUSE_RE.test(t);
}
function isTypedQuietPause(text){
  /* 답변칸에 직접 써서 제출한 “멈춰·스톱·잠깐·쉬자”만 조용히 대기. “그만”은 기존대로 면접 종료. */
  const t = normalizeCmd(text);
  if (!t) return false;
  if (/^(?:그만|그만해|그만해요|그만해줘|그만해주세요)$/.test(t)) return false;
  return isQuietPauseUtterance(t);
}
/* v1.6.1 — 면접 중 “코칭/면접 코칭/코칭 부탁/도와줘/어떻게 말해/팁/어떨까”는 03 사람 예약 탭이 아니라
   AI 1:1 옆자리 코치(피키)로 바로 연다. “사람 면접관”·“현직자 예약”·“코칭 예약”·“코칭 탭”처럼
   명확히 03 탭을 말할 때만 03 면접관·코칭 탭으로 이동한다. */
const COACH_TAB_EXPLICIT_RE = /(사람\s*면접관|현직자\s*(?:예약|코칭|연결|상담|분)?|면접관\s*예약|코칭\s*예약|예약\s*(?:하기|해줘|해주세요)|유료\s*면접관|코칭\s*(?:탭|화면|페이지|프로그램|안내|가이드)|면접관\s*코칭\s*(?:탭|화면|페이지|프로그램))/;
const COACH_TAB_STRONG_RE = /(사람\s*면접관|현직자\s*예약|면접관\s*예약|코칭\s*예약|예약\s*(?:하기|해줘|해주세요|할래|볼래)|유료\s*면접관|현직자\s*(?:연결|상담|코칭))/;
const ROOM_AI_COACH_RE = /^(?:(?:네|응|어|좋아|좀|지금|바로|그럼|잠깐|일단|그리고|또|자)\s+)*(?:(?:(?:면접픽\s*)?면접\s*코칭|(?:(?:면접픽\s*)?(?:ai\s*)?)코칭)(?:\s*(?:좀|한\s*번|한번))?(?:\s*(?:부탁(?:해|해요|합니다|드려요|드립니다|좀)?|해\s*줘|해줘|해\s*주세요|해주세요|해\s*볼래|해볼래|해\s*볼까|해볼까|해|줘|주세요|받고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|받아\s*볼래|받아볼래|받을래|받을게|듣고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|하고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|시작|시작해줘|시작해\s*줘|시작해주세요|볼래|볼까))?|팁(?:\s*(?:좀|한\s*번|한번|주세요|줘|알려줘|알려주세요|부탁해|부탁해요|줄래|주실래|하나))*|도와\s*(?:줘|주세요|줄래|줄래요|줘요|주실래|주실래요)|도와줘요?|어떻게\s*말해(?:요|줄래|줘|줄래요)?|어떻게\s*말하면\s*(?:돼|되|돼요|되나요|좋을까|좋아|좋아요|될까|할까|할까요|하나요)?|어떻게\s*말해야\s*(?:돼|되|돼요|하나요|할까|할까요)?|어떨까(?:요)?|어떨까\s*싶어(?:요)?|어떤\s*게\s*좋을까(?:요)?)(?:\s*(?:please|now|부탁해|부탁해요))?\s*\??$/i;
const ROOM_SAMPLE_KW_RE = /(모범\s*답안|모범\s*답변|모법\s*답안|모법\s*답변|모험\s*다음|모험\s*답안|모험\s*답|모험답|모험\s*다반|모범\s*다반|모범\s*담|모험\s*담|못\s*본\s*답안|못본\s*답안|모든\s*답안|모음\s*답안|모범\s*방안|모델\s*답안|모범\s*답|모범다다?|모벋다다?|모번다다?|모버\s*답|모벋\s*답|모법\s*답|모험\s*다|답안\s*알려|예시\s*답변|답변\s*예시|예시\s*답|샘플\s*답변|가이드\s*답안|샘플\s*앤서|모델\s*앤서|모범\s*앤서|(?:sample|model|example)\s*answers?|mobeom|mobeom\s*dahan|mot\s*bon\s*(?:dahan|dapan|dab\s*an)|sample\s*dahan|model\s*dahan)/;
const ROOM_SAMPLE_FILLER_RE = /(알려줘|알려|보여줘|보여주세요|보여|보기|들려줘|들려|열어줘|열어|켜줘|해줘|주세요|줘|좀|지금|바로|다시|한번|한\s*번|please|show|me|the|a|let|see|what|is|whats|s|to|tell|give|read|can|could|would|you|now|again|for|it|question|부탁합니다|부탁해요|부탁해|부탁|말해|말해줘|대답해줘|대답)/g;
/* ═══════════════════════════════════════════════════════════════
   v1.4.9 — 면접방 음성 명령 확장
   ① 같은 의도의 질문 유형 변형 요청: “이런 질문은 어떤 식으로 해?” · “다른 질문 유형” · “압박 질문은 어떻게 해?” · “꼬리질문은?”
   ② 다른 모범답안 요청: “또 다른 거 없어?” · “다른 예시” · “다른 모범답안” · “하나 더”
   ③ 면접관의 의도: “이 면접 의도가 뭐야” · “질문 취지” · “왜 물어보는 거야” · “의도 알려줘”
   ④ 답변 전략·코칭: “답변 전략” · “코칭” · “어떻게 답해” · “전략 알려줘”
   ═══════════════════════════════════════════════════════════════ */
const ROOM_QVAR_RE = /^(?:(?:네|응|어|좀|지금|바로|잠깐|일단|그럼|그리고|또|자)\s+)*(?:(?:이런|그런|같은(?:\s*의도(?:의)?)?|비슷한|같은\s*질문)\s*(?:질문(?:은|이|도|을|를)?\s*)?(?:어떤\s*식으로\s*(?:해|하는|하지|물어|묻|나와|나오는|나올까|질문해|질문|대답해|준비)|어떻게\s*(?:해|하는|하지|물어|묻|나와|나오는|나올까|질문해|질문|대답해|준비|나오지|물어보지|물어요|묻나요|물어봐|물으면)|뭐가\s*있(?:어|나요|지|니)|뭐야|뭐지|뭐예요|무슨\s*질문|어떤\s*질문|다른\s*(?:질문|표현|유형|버전|각도|식)|변형|유형|종류|있어|있나요|알려|알려줘|알려주세요|보여|보여줘|보여주세요|들려|들려줘|들려주세요|줘|해줘|해|봐|볼래)|(?:다른|또\s*다른|또는|딴|새로운|비슷한|같은)\s*(?:질문\s*)?(?:유형|표현|변형|버전|질문\s*유형|질문\s*표현|질문\s*변형|질문\s*버전)(?:\s*(?:으로|로|을|를|은|는|이|가|도|에선|에서))?\s*(?:보여|보여줘|보여주세요|알려|알려줘|알려주세요|들려|들려줘|들려주세요|해줘|해|해주세요|있어|있나요|뭐야|뭐지|뭐|볼래|보기|보자|줘|좀)?|(?:압박|돌직구|꼬리|심층|심화|기본|실전|확장)\s*(?:질문|질문형|형|버전|유형)?\s*(?:은|는|이|가|도|으로|로|을|를|에선|에서)?\s*(?:어떤\s*식으로\s*(?:해|하는|하지|물어|묻|나와|나올까|질문해|대답해|준비)|어떻게\s*(?:해|하는|하지|물어|묻|나와|나올까|질문해|대답해|준비|물어요|묻나요|물어보지|물어봐|물으면|나오지)|뭐가\s*있(?:어|나요|지|니)|뭐야|뭐지|뭐예요|무슨\s*질문|어떤\s*질문|있어|있나요|알려|알려줘|보여|보여줘|들려|들려줘|줘|해줘|해|봐|볼래|줄래|주세요|주실래요)?|(?:질문\s*유형|질문\s*변형|질문\s*표현|유형별\s*질문|질문\s*종류)\s*(?:보여|보여줘|알려|알려줘|들려|들려줘|해줘|해|있어|있나요|뭐야|뭐지|볼래|줘|좀|어떻게\s*(?:해|하는|하지|물어|묻)|어떤\s*식으로\s*(?:해|하는|물어|묻))?|(?:압박|돌직구|꼬리|심층|심화)\s*질문\s*(?:해\s*(?:줘|봐|볼래)|하나\s*(?:줘|해줘|보여줘|들려줘)|보여줘|들려줘|알려줘)|(?:different|other|another|more)\s*question\s*(?:types?|formats?|versions?|variants?)|question\s*types?|how\s*(?:else|would|do)\s*(?:you|they)\s*ask\s*(?:this|it)|pressure\s*(?:version|question|type)|follow[\s-]*up\s*(?:version|question|type))(?:\s*(?:please|now|보여줘|알려줘|들려줘|줘|해줘))?\s*\??$/;
const ROOM_SAMPLE_MORE_RE = /^(?:(?:네|응|어|그래|좀|지금|바로|또|그럼|아니|음|일단)\s+)*(?:(?:(?:또|또는|다른|딴|새|새로운|다음|그\s*다음)\s*(?:모범\s*답안|모범\s*답변|모법\s*답안|예시|답변|답안|사례|버전|각도|스타일|표현|문장)(?:\s*(?:은|는|이|가|도|을|를|의|으로|로))?\s*(?:보여|보여줘|보여주세요|알려|알려줘|알려주세요|들려|들려줘|들려주세요|해줘|해|있어|있나요|없어|없나요|없지|없어요|뭐야|뭐지|뭐가\s*있|있나|있어요|줘|좀|더|볼래|보기|보자)?|(?:또|또는|다른|딴|새|새로운|다음|그\s*다음)\s*(?:거|것|걸|게)(?:\s*(?:은|는|이|가|도|을|를|의|으로|로))?\s*(?:없어|없나요|없어요|없지|있어|있나요|알려|알려줘|알려주세요|보여|보여줘|보여주세요|들려|들려줘|들려주세요|해줘|해|줘|좀|더|볼래|보기|보자))|(?:모범\s*답안|모범\s*답변|예시|답변|답안|사례)\s*(?:은|는|이|가|도|을|를)?\s*(?:다른\s*(?:거|것|걸|게|것도|건|것은|예시|답안|답변|사례|각도|버전|스타일)\s*(?:없어|없나요|없어요|없지|있어|있나요|알려|알려줘|보여|보여줘|들려|들려줘|해줘|해|줘|좀|더|보기|볼래)?|더\s*(?:없어|없나요|없어요|없지|있어|있나요|보여|들려|알려|줘|해)|또\s*(?:없어|없나요|없어요|있어|하나|다른)|하나\s*더|한\s*개\s*더|한\s*번\s*더|추가|더\s*보여)|(?:또|더|다른|한\s*개|하나)\s*더\s*(?:없어|없나요|없어요|줘|보여줘|알려줘|들려줘|해줘|해)?|하나\s*더(?:\s*줘|\s*보여줘|\s*들려줘|\s*알려줘|\s*해줘|\s*해)?|한\s*개\s*더(?:\s*줘|\s*보여줘|\s*들려줘|\s*알려줘|\s*해줘|\s*해)?|한\s*번\s*더(?:\s*줘|\s*보여줘|\s*들려줘|\s*알려줘|\s*해줘|\s*해)?|또\s*다른\s*(?:거|것|걸|게|예시|모범\s*답안|답변|답안|사례|각도|버전|스타일)\s*(?:은|는|이|가|도|을|를)?\s*(?:없어|없나요|없어요|없지|있어|있나요|알려|알려줘|보여|보여줘|들려|들려줘|해줘|해|줘|좀)?|또\s*없어(?:\s*요)?|더\s*없어(?:\s*요)?|또\s*하나(?:\s*줘|\s*보여줘|\s*들려줘|\s*알려줘|\s*해줘|\s*해)?|다른\s*거\s*(?:없어|없나요|없어요|없지|줘|보여줘|들려줘|알려줘|해줘|해|있어|있나요)?|another(?:\s*one)?|one\s*more|next\s*(?:one|sample|answer|example|variant)|other\s*(?:samples?|answers?|examples?)|different\s*(?:sample|answer|example)(?:\s*(?:please|one))?|more\s*(?:samples?|answers?|examples?|please)|show\s*me\s*another(?:\s*one)?|give\s*me\s*another)(?:\s*(?:please|now|부탁해|부탁해요))?\s*\??$/;
const ROOM_INTENT_RES = [
  /^(?:(?:네|응|어|좀|지금|바로|그럼|잠깐|일단)\s+)*(?:이\s*질문(?:의)?|이|그|그\s*질문|질문(?:의)?|면접관(?:의|이)?)?\s*(?:면접관(?:의)?\s*)?(?:면접\s*의도|질문\s*의도|면접관\s*의도|의도)(?:\s*(?:은|는|이|가|도|을|를|으로|로))?\s*(?:뭐야|뭐지|뭐예요|뭐임|뭐냐|무엇|무슨|어떤|알려|알려줘|알려주세요|보여|보여줘|말해|말해줘|설명|설명해|설명해줘|들려|들려줘|해|해줘|해주세요|있어|있나요|궁금|궁금해|좀|줘)?\s*\??$/,
  /^(?:(?:네|응|어|좀|지금|바로|그럼|잠깐|일단)\s+)*(?:질문\s*취지|질문의\s*취지|질문\s*의도|질문의\s*의도|출제\s*의도|출제\s*취지|면접관\s*의도|면접\s*의도|면접관\s*취지)(?:\s*(?:은|는|이|가|도|을|를|은요|는요))?\s*(?:뭐야|뭐지|뭐예요|뭐냐|뭐세요|무엇|무슨|어떤|알려|알려줘|알려주세요|보여|보여줘|말해|말해줘|설명|설명해|설명해줘|들려|들려줘|해|해줘|해주세요|있어|있나요|궁금|궁금해|좀|줘)?\s*\??$/,
  /^(?:(?:네|응|어|좀|지금|바로|그럼)\s+)*(?:왜|무슨\s*이유로|어떤\s*이유로|어째서)\s*(?:이런|이|그런|그)?\s*(?:질문(?:을|은|이)?\s*(?:하(?:는|시는|나요|세요|지|시나요|시지)|물어(?:보(?:는|시는|나요|세요)|보시나요)|묻(?:는|나요|지|시나요))|물어(?:보(?:는|시는|나요|세요|시나요)|보시나요)|묻(?:는|나요|지|시나요)|질문이(?:야|에요|지|야요|죠))\s*(?:거(?:야|예요|지|에요|니|냐|죠|지요|임|입니까)?|건가요|건지|걸까|걸까요|나요|고요|죠|야|예요|지)?\s*\??$/,
  /^(?:(?:네|응|어|좀|지금|바로|그럼)\s+)*(?:이|그|이런|그런)?\s*(?:질문(?:은|이)?\s*)?(?:왜\s*(?:물어(?:보|보시|보나요|보세요|보는|봐요|봐)|묻(?:는|나요|지|시나요|지요))|무슨\s*의도(?:야|예요|지|인가요|죠)?|어떤\s*의도(?:야|예요|지|인가요|죠)?|의도가\s*(?:뭐야|뭐지|뭐예요|뭐냐|뭔데|무엇))(?:\s*(?:거(?:야|예요|지|에요|니|냐)?|건가요|건지|걸까|걸까요))?\s*\??$/,
  /^(?:(?:네|응|어|좀|지금|바로|그럼)\s+)*(?:이|그|이런|그런)?\s*질문(?:은|이|을)?\s*왜\s*(?:하(?:는|나요|세요|지|시나요|시지)|물어(?:보(?:는|나요|세요|시나요)|보시나요)|묻(?:는|나요|지|시나요))(?:\s*(?:거(?:야|예요|지|에요|니|냐)?|건가요|건지|걸까|걸까요))?\s*\??$/,
  /^(?:(?:what\s*(?:is|are)|what's)\s*(?:the\s*)?(?:interviewer'?s?\s*)?(?:intent|point)(?:\s*(?:of|behind)\s*(?:this|the)\s*question)?|why\s*(?:are\s*you|do\s*you|would\s*you)\s*ask(?:ing)?\s*(?:this|that|me)?|what\s*is\s*the\s*intent(?:\s*of\s*this\s*question)?)(?:\s*(?:please|here))?\s*\??$/i
];
const ROOM_STRATEGY_RES = [
  /^(?:(?:네|응|어|좀|지금|바로|그럼|잠깐|일단)\s+)*(?:답변\s*(?:전략|코칭|포인트|가이드|방법|접근)|대답\s*(?:전략|방법)|응답\s*전략|면접\s*전략|질문\s*전략)(?:\s*(?:은|는|이|가|도|을|를))?\s*(?:뭐야|뭐지|뭐예요|뭐냐|무엇|무슨|어떤|알려|알려줘|알려주세요|보여|보여줘|말해|말해줘|설명|설명해|설명해줘|들려|들려줘|해|해줘|해주세요|있어|있나요|좀|줘)?\s*\??$/,
  /^(?:(?:네|응|어|좀|지금|바로|그럼|잠깐|일단)\s+)*(?:코칭|코칭\s*(?:해줘|해|해주세요|부탁해|부탁해요|좀|으로|로)|coaching)(?:\s*(?:좀|해줘|해|해주세요|주세요|줘))?\s*\??$/,
  /^(?:(?:네|응|어|좀|지금|바로|그럼|잠깐|일단)\s+)*(?:어떻게\s*(?:답(?:해|하면|해야|할까|할지|해요|하나요|하지|하는|할까요)|대답(?:해|하면|해야|할까|할지|해요|하나요|하지|하는|할까요)|답변(?:해|하면|해야|할까|할지|해요|하나요|하지|하는|할까요))|어떤\s*(?:전략|방식|식)으로\s*(?:답(?:해|하면|해야|할까|할지|해요|하나요|하는)|대답|답변)|답변\s*(?:어떻게|어케)(?:\s*(?:해|하는|하지|할까|해요|하나요))?|뭐라고\s*(?:답(?:해|하면|해야|할까|할지|해요|하나요|하는|하죠)|대답|답변)(?:\s*(?:해|해요|하나요|할까|할까요|하지|하면|해야|할지))?)(?:\s*(?:해|해요|하나요|할까|할까요|할지|하죠|하나|돼|돼요|되나요|될까요|될까|되죠|되나|요|줘|줄래|주세요))?\s*\??$/,
  /^(?:(?:네|응|어|좀|지금|바로|그럼|잠깐|일단)\s+)*(?:전략|답변\s*전략|답변\s*코칭)(?:\s*(?:은|는|이|가|도|을|를))?\s*(?:알려|알려줘|알려주세요|알려줄래|보여|보여줘|보여주세요|말해|말해줘|설명|설명해|설명해줘|들려|들려줘|들려주세요|해|해줘|해주세요|주세요|줘|좀|뭐야|뭐지|뭐예요)?\s*\??$/,
  /^(?:(?:what\s*(?:is|are)|what's)\s*(?:the\s*)?(?:answer\s*)?(?:strategy|coaching(?:\s*points?)?|approach)|how\s*(?:should|do|would)\s*i\s*answer(?:\s*this)?|how\s*to\s*answer(?:\s*this(?:\s*question)?)?|coaching(?:\s*please)?)(?:\s*(?:please|for\s*this\s*question))?\s*\??$/i
];
/* v1.4.18 — 자연어 음성 명령: 03 면접관·코칭 탭 전환 + 코칭 안내 · 면접 가이드/주의할 점 음성 읽기 */
const ROOM_COACHING_RE = /^(?:(?:네|응|어|좀|지금|바로|그럼|잠깐|일단|그리고|또|자)\s+)*(?:(?:면접픽\s*)?면접관?\s*코칭(?:\s*(?:탭|화면|페이지|프로그램|안내|가이드|목록|종류))?(?:\s*(?:을|를|으로|로|에|에서|은|는|이|가|도))?(?:\s*(?:좀\s*)?(?:열어|열어줘|열어주세요|켜줘|틀어줘|보여줘|보여|보여주세요|알려줘|알려|알려주세요|들려줘|들려|들려주세요|말해줘|해줘|해|해주세요|해요|주세요|줘|가자|가요|갈래|볼래|보자|받고\s*싶(?:어|어요|어서|어서요|다|은데|은데요|네요)|받아\s*볼래|받아볼래|받을래|받을게|듣고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|시작|시작해줘|시작해\s*줘|시작해주세요|해\s*볼래|해볼래|해볼까|볼까|하고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|열어\s*볼래|열어볼래|가\s*볼래|가볼래|들어가|들어가줘|들어가볼래))?|(?:면접\s*)?코칭\s*(?:탭|화면|페이지|프로그램|안내|가이드)(?:\s*(?:을|를|으로|로|에|에서|은|는|이|가|도))?(?:\s*(?:좀\s*)?(?:열어|열어줘|열어주세요|켜줘|틀어줘|보여줘|보여|보여주세요|알려줘|알려|알려주세요|들려줘|들려|들려주세요|말해줘|해줘|해|해주세요|해요|주세요|줘|가자|가요|갈래|볼래|보자|받고\s*싶(?:어|어요|어서|어서요|다|은데|은데요|네요)|받아\s*볼래|받아볼래|받을래|받을게|듣고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|시작|시작해줘|시작해\s*줘|시작해주세요|해\s*볼래|해볼래|해볼까|볼까|하고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|열어\s*볼래|열어볼래|가\s*볼래|가볼래|들어가|들어가줘|들어가볼래))?|(?:면접\s*)?코칭\s*(?:(?:좀\s*)?(?:받고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|받아\s*볼래|받아볼래|받을래|받을게|듣고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|하고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|해\s*볼래|해볼래|볼래)|안내(?:\s*(?:해줘|해|해주세요|들려줘|들려|보여줘|알려줘|알려주세요|듣기))?|프로그램(?:\s*(?:알려줘|보여줘|들려줘|해줘|해|주세요|좀))?))(?:\s*(?:please|now|부탁해|부탁해요))?\s*\??$/;
const ROOM_GUIDEHELP_RE = /^(?:(?:네|응|어|좀|지금|바로|그럼|잠깐|일단|그리고|또|자)\s+)*(?:(?:이|그|이번|현재|지금)?\s*(?:질문|답변)?\s*면접\s*가이드(?:\s*(?:내용|요약|설명))?\s*(?:를|을|은|는|이|가|도)?\s*(?:좀\s*)?(?:알려줘|알려|알려줄래|알려줄래요|알려주세요|읽어줘|읽어|읽어줄래|읽어주세요|들려줘|들려|들려줄래|들려주세요|설명해줘|설명해|설명해줄래|설명해주세요|말해줘|말해|말해줄래|말해주세요|보여줘|보여|보여주세요|해줘|해줄래|해주세요|듣고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|궁금해|궁금해요)?|(?:이|그|이번|현재|지금)?\s*(?:질문|답변)?\s*(?:답변\s*|질문\s*)?가이드(?:\s*(?:내용|요약|설명))?\s*(?:를|을|은|는|이|가|도)?\s*(?:좀\s*)?(?:알려줘|알려|알려줄래|알려줄래요|알려주세요|읽어줘|읽어|읽어줄래|읽어주세요|들려줘|들려|들려줄래|들려주세요|설명해줘|설명해|설명해줄래|설명해주세요|말해줘|말해|말해줄래|말해주세요|보여줘|보여|보여주세요|해줘|해줄래|해주세요|듣고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|궁금해|궁금해요)|(?:면접\s*|이\s*질문\s*|질문\s*|답변\s*)?가이드(?:\s*(?:는|은|가|이|도))?\s*(?:뭐야|뭐지|뭐예요|뭐냐|무엇|어떤\s*거야|어떤\s*거예요|어떻게|있어|있나요|알려줘|보여줘|읽어줘|들려줘)|어떻게\s*답해야\s*(?:돼|되|해|하나|하나요|할까|할까요|하지|하는\s*거야|하는\s*건지|하는지)|어떻게\s*답하는\s*(?:거야|건데|거예요|건가요)|어떤\s*(?:식|방식|전략)으로\s*답해야\s*(?:돼|되|해|하나요|할까요)|뭐라고\s*답해야\s*(?:돼|되|해|하나요|할까요))(?:\s*(?:please|now|부탁해|부탁해요))?\s*\??$/;
const ROOM_CAUTION_RE = /^(?:(?:네|응|어|좀|지금|바로|그럼|잠깐|일단|그리고|또|자)\s+)*(?:이|그|이번|현재|지금)?\s*(?:질문|답변)?\s*(?:면접\s*)?(?:주의\s*할\s*점|주의\s*사항|조심\s*할\s*점|실수\s*하기\s*쉬운\s*점)(?:\s*(?:이|가|은|는|을|를|도|에\s*대한))?\s*(?:좀\s*)?(?:알려줘|알려|알려줄래|알려줄래요|알려주세요|읽어줘|읽어|읽어줄래|들려줘|들려|들려줄래|설명해줘|설명해|설명해줄래|말해줘|말해|말해줄래|보여줘|보여|보여줄래|해줘|해줄래|해주세요|듣고\s*싶(?:어|어요|어서|다|은데|은데요|네요)|뭐야|뭐지|뭐예요|뭐냐|뭐가\s*있어|뭐가\s*있나요|있어|있나요|어떤\s*거야|어떤\s*거예요|뭐가\s*문제야|뭐가\s*중요해|어떻게\s*(?:돼|되|해야\s*돼|피해))?(?:\s*(?:please|now|부탁해|부탁해요))?\s*\??$/;
function roomQvarTypeFromText(text){
  const t = String(text || '');
  if (/(압박|돌직구|직설|pressure)/i.test(t)) return 1;
  if (/(꼬리|심층|심화|후속|follow[\s-]*up)/i.test(t)) return 2;
  if (/(실전|확장|적용|시니어|applied|senior)/i.test(t)) return 3;
  if (/(기본|standard)/i.test(t)) return 0;
  return null;
}

const ROOM_GUIDE_RE = /^(?:(?:네|자|잠깐|지금)\s+)*(?:가이드|체크\s*리스트|체크리스트|guide|checklist|check\s*list)(?:\s*(?:좀|보여줘|보여주세요|보여|열어줘|열어|열어주세요|켜줘|틀어줘|보기|시트|화면|볼래|열어\s*볼래|보자|해줘|줘|해))*$/;
/* v1.4.2 — 면접방 안에서 다른 직무·회사 면접으로 전환하는 요청 문장의 끝맺음 (“…면접 해줘”, “…인터뷰 준비해줘”) */
const ROOM_START_TAIL_RE = /(?:준비해\s*(?:줘|줘요|주세요|볼래|볼래요)|시작해\s*(?:줘|줘요|주세요|볼래|볼래요)|시작|해\s*(?:줘|줘요|주세요|줄래|줄래요|볼래|볼래요)|돌려\s*(?:줘|주세요|줄래)|바꿔\s*(?:줘|주세요|줄래)|전환해\s*(?:줘|주세요)|틀어\s*(?:줘|주세요)|해봐|prepare|start|go)(?:\s*please)?$/;
/* v1.4.5 — 면접방 안 “다른 직무/직무 바꿔/직무 갈아타줘” 직무 갈아타기 명령 (짧은 요청만, 답변 문장은 제외) */
const ROOM_JOB_SWITCH_RE = /^(?:(?:네|응|좀|지금|바로|잠깐|일단)\s+)?(?:다른|새|새로운|딴)\s*(?:직무|직업|포지션|job|role)(?:\s*(?:로|으로))?(?:\s*(?:바꿔|바꿔줘|바꿔주세요|바꿔볼래|변경|변경해줘|전환|전환해줘|갈아타|갈아타줘|갈아탈래|해줘|해요|줄래|할래|보여줘|골라줘|고르게|다시\s*고르|면접|인터뷰|시작|시작해줘|준비해줘|면접\s*(?:시작|준비)(?:해줘|해요|해주세요|줄래|할래)?|인터뷰\s*(?:시작|준비)(?:해줘|해요|해주세요|줄래|할래)?))*$|^(?:직무|직업|포지션)\s*(?:를|을)?\s*(?:바꿔|바꿔줘|바꿔주세요|변경|변경해줘|전환|전환해줘|갈아타|갈아타줘|갈아탈래|다시\s*고르|다시\s*고를래|다시\s*선택)(?:\s*(?:줘|줘요|주세요|해|해요|해줘|할래|볼래))?$/;
/* v1.4.3 — 구어체·앞뒤 수식어가 붙어 20~60자로 길어진 발화도 ‘답변 신호’가 없으면 핵심 의도로 즉시 명령 처리 */
const ROOM_ANSWER_SIGNAL_RE = /(프로젝트|성과|매출|전환율|팀원|담당했|개선했|달성|고객|경력|리드했|근무|말씀드리|분석|줄였|늘렸|했습니다|했어요|이끌었|직접|데이터|팀과|결과|시절|면접관으로|일했|합니다|입니다)/;
const ROOM_STOP_CORE_RE = /(?:그\s*만(?!큼|둔|두었)|멈춰|끝내|중단)/;
const ROOM_SAMPLE_CORE_RE = /(?:모범(?!적)|모험\s*다음|모험\s*답|모험답|모험\s*다반|모범\s*담|모험\s*담|모법\s*답|모음\s*답안|못\s*본\s*답안|예시\s*답변|예시\s*답|샘플\s*답변|모델\s*답안|답안\s*알려|모범다다?|모벋다다?|모번다다?|모버\s*답|모벋\s*답|모험\s*다|모범\s*답)/;
function looseRoomCommand(text){
  /* 실제 면접 답변 신호가 있으면 절대 명령으로 가로채지 않는다 */
  if (ROOM_ANSWER_SIGNAL_RE.test(text)) return null;
  /* ① 즉시 종료 — “지금 인터뷰가 있을 때 나 그만하고 싶어”, “이제 그만하고 싶은데요” */
  if (ROOM_STOP_CORE_RE.test(text)) return { intent: 'roomstop' };
  /* ② 모범답안 — STT 오인식 “이거 모험 다음 바로 알려줘” 포함 */
  if (ROOM_SAMPLE_CORE_RE.test(text)) return { intent: 'sample' };
  /* ③ 언어 전환 — “영어 버전으로 바꿔줘”, “한국말로 다시 말해줘” */
  if (ROOM_LANG_WORD_RE.test(text)){
    const lang = roomLangCommandIntent(text);
    if (lang) return { intent: 'roomlang', lang };
    const en = ROOM_LANG_EN_RE.test(text), ko = ROOM_LANG_KO_RE.test(text);
    if (en !== ko && /(바꿔|바꾸|전환|변경|돌려|switch|change|turn)/.test(text)) return { intent: 'roomlang', lang: en ? 'en' : 'ko' };
  }
  /* ④ 직무 전환 — “인터뷰 준비해줘”, “면접 해줘”, “면접 시작” */
  if (/(?:인터뷰\s*준비|면접\s*(?:준비|해\s*줘|해줘|시작|바꿔|전환))/.test(text)){
    const rb = parseRobotCommand(text);
    if (rb.intent === 'start' || rb.intent === 'special') return { intent: 'roomstart', lang: rb.lang || null, robot: rb };
  }
  return null;
}
const ROBOT_ROOM_LISTEN_HINT = '“영어로 바꿔줘”, “모범답안 알려줘”, “다음 질문”, “그만”처럼 편하게 말 걸어 주세요.';

/* 언어 전환: 언어 키워드와 명령 어미만 남기고 전부 지워지면 명령으로 판정 (답변 문장 속 ‘영어’ 오인 방지)
   v1.4.2 — “한국말·한국말로·한국어·Korean·switch to Korean·hanguk” 등 한국말 전환 표현 전부 포함 */
function roomLangCommandIntent(text){
  const isEn = ROOM_LANG_EN_RE.test(text);
  const isKo = ROOM_LANG_KO_RE.test(text);
  if (isEn === isKo) return null; /* 둘 다 없거나 둘 다 있으면 명령이 아니다 */
  const rest = text
    .replace(new RegExp(ROOM_LANG_KO_WORD + '|' + ROOM_LANG_EN_WORD, 'g'), ' ')
    .replace(/(버전|면접|인터뷰|질문|문항|모드|interview|version|question|switch|change|turn|back|speak|talk|say|tell|start|lets|let|us|please|kindly|just|can|could|would|will|you|into|in|to|it|do|the|an|a|now|again|okay|ok|peter|hey|want|wanna|like|prefer|we|me|my|i|go|그만|그냥|이제)/g, ' ')
    .replace(/(으로|로|을|를|은|는|이|가|좀|지금|바로|잠깐|다시|한\s*번|한번|살짝|그냥|이제|면접을|질문을|답변을|부탁해요|부탁해|제발|주세요|줘|해줘|해주세요|해요|해|바꿔주세요|바꿔줘|바꿔|바꾸어|바꾸고|바꿀래|바꿀게|변경|전환|돌려|시작|할래|할게|볼래|해볼래|말해줘|말해주세요|말해|말하자|말할게|말할래|말해봐|말하고\s*싶어\w*|말하고|싶어\w*|대답해줘|대답해|답해줘|답해|주실래|해\s*줘|할까|볼까)/g, ' ')
    .replace(/\s+/g, '');
  if (rest) return null;
  return isEn ? 'en' : 'ko';
}

function parseRoomVoiceCommand(raw){
  const text = normalizeCmd(raw);
  const out = { raw: String(raw || ''), text, intent: null, lang: null };
  if (!text) return out;
  const compact = text.replace(/\s+/g, '');
  if (compact.length > ROOM_CMD_MAX) return out; /* 긴 문장은 답변으로 본다 */
  /* ⓪ v1.4.2 — 언어 키워드가 붙어도 종료 의사가 분명하면 종료를 먼저 처리 (예: “한국말로 그만하고 싶어” → roomstop).
        “그만 한국말로 바꿔줘”처럼 바꿔줘가 남으면 종료가 아니므로 언어 전환이 그대로 잡힌다. */
  if (ROOM_LANG_WORD_RE.test(text)){
    const stopPart = text.replace(ROOM_LANG_STRIP_RE, ' ').replace(/\s+/g, ' ').trim();
    if (stopPart && stopPart !== text && ROOM_STOP_RE.test(stopPart)){ out.intent = 'roomstop'; return out; }
  }
  /* ① 언어 전환 (한국말·Korean·switch to Korean·hanguk 포함) */
  const lang = roomLangCommandIntent(text);
  if (lang){ out.intent = 'roomlang'; out.lang = lang; return out; }
  /* v1.6 — 난이도 변경: “난이도 바꿔” · “다른 난이도로” · “change difficulty” */
  if (/(난이도|레벨|단계|difficulty|level)/i.test(text) && /(바꿔|변경|전환|다시|다른|change|switch|갈아|고르|골라)/i.test(text)){ out.intent = 'roomdifficulty'; return out; }
  /* v1.6.1 — 조용히 멈춘 뒤 “계속/이어서/재개” → 다시 듣기 */
  if (isResumeCommand(text)){ out.intent = 'resume'; return out; }
  /* v1.6.1 — “그만·멈춰·스톱·잠깐·쉬자”(단독) → 마이크 즉시 멈춤 + 조용히 대기 */
  if (isQuietPauseUtterance(text)){ out.intent = 'roomstop'; out.quiet = true; return out; }
  /* v1.6.1 — 음성 오타 “모범다·모범다다·모범답·모험다”가 섞인 짧은 발화 → 모범답안 (채점 0건) */
  if (compact.length <= 40 && /(모범다다?|모벋다다?|모번다다?|모범\s*답|모법\s*답|모버\s*답|모벋\s*답|모험\s*다|모험\s*답)/.test(text)){ out.intent = 'sample'; return out; }
  /* v1.6.1 — “사람 면접관·현직자 예약·코칭 예약”처럼 명확히 03 사람 예약 탭을 말할 때만 03 탭 */
  if (compact.length <= 40 && COACH_TAB_STRONG_RE.test(text)){ out.intent = 'coaching'; out.tabExplicit = true; return out; }
  /* v1.6.1 — “코칭·면접 코칭·코칭 부탁·도와줘·어떻게 말해·팁·어떨까” → AI 1:1 옆자리 코치 (03 탭은 명시할 때만) */
  if (ROOM_AI_COACH_RE.test(text) && !COACH_TAB_EXPLICIT_RE.test(text)){ out.intent = 'coaching'; return out; }
  /* ①-a v1.4.18 — 03 면접관·코칭 탭 전환 + 코칭 안내 / 면접 가이드·주의할 점 음성 읽기 */
  if (ROOM_COACHING_RE.test(text)){ out.intent = 'coaching'; out.tabExplicit = COACH_TAB_EXPLICIT_RE.test(text); return out; }
  if (ROOM_GUIDEHELP_RE.test(text)){ out.intent = 'guidehelp'; return out; }
  if (ROOM_CAUTION_RE.test(text)){ out.intent = 'cautionhelp'; return out; }
  /* ①-b v1.4.9 — 같은 의도의 질문 유형 변형 요청 (“이런 질문은 어떤 식으로 해?” · “다른 질문 유형” · “압박 질문은 어떻게 해?” · “꼬리질문은?”) */
  if (ROOM_QVAR_RE.test(text)){
    const qv = roomQvarTypeFromText(text);
    out.intent = 'qvarhelp';
    if (qv != null) out.qvar = qv;
    return out;
  }
  /* ①-c v1.4.9 — 다른 모범답안 요청 (“또 다른 거 없어?” · “다른 예시” · “다른 모범답안” · “하나 더”) */
  if (ROOM_SAMPLE_MORE_RE.test(text)){ out.intent = 'samplemore'; return out; }
  /* ①-d v1.4.9 — 면접관의 의도 (“이 면접 의도가 뭐야” · “질문 취지” · “왜 물어보는 거야” · “의도 알려줘”) */
  if (ROOM_INTENT_RES.some(re => re.test(text))){ out.intent = 'intenthelp'; return out; }
  /* ①-e v1.4.9 — 답변 전략·코칭 (“답변 전략” · “코칭” · “어떻게 답해” · “전략 알려줘”) */
  if (ROOM_STRATEGY_RES.some(re => re.test(text))){ out.intent = 'strategyhelp'; return out; }
  /* ② 모범답안·코칭 즉시 보기 (‘못 본 답안’ 같은 음성인식 오인식도 포함) */
  if (ROOM_SAMPLE_KW_RE.test(text)){
    const rest = text.replace(new RegExp(ROOM_SAMPLE_KW_RE.source, 'g'), ' ')
      .replace(ROOM_SAMPLE_FILLER_RE, ' ')
      .replace(/[을를은는이가도만의]/g, ' ').replace(/\s+/g, '');
    if (!rest){ out.intent = 'sample'; return out; }
  }
  if (compact.length <= 16 && /^(?:(?:네|좀|지금|바로)\s+)?코칭(?:\s*(?:카드|보여줘|보여주세요|보여|보기|열어줘|열어|들려줘|들려|으로|로|해줘))?$/.test(text)){
    out.intent = 'sample'; return out;
  }
  /* v1.4.9 — “예시 들려줘” · “예시 보여줘” (짧은 요청만) → 모범답안 재생 */
  if (compact.length <= 16 && /^(?:(?:네|좀|지금|바로)\s+)?예시(?:\s*(?:하나|한\s*번|다시|좀|답|답변|보여줘|보여주세요|보여|들려줘|들려주세요|들려|알려줘|알려|해줘|해|줘))*$/.test(text)){
    out.intent = 'sample'; return out;
  }
  /* ③ 즉시 중단·종료 */
  if (ROOM_STOP_RE.test(text)){ out.intent = 'roomstop'; return out; }
  /* ④ 다음 질문·건너뛰기 — v1.6.1: “부탁합니다 다음 다음 질문”처럼 앞말·반복이 붙은 짧은 다음 명령도 즉시 넘김 */
  if (ROOM_NEXT_RE.test(text)){ out.intent = 'roomnext'; return out; }
  if (compact.length <= 30 && isLooseNextCommand(text)){ out.intent = 'roomnext'; return out; }
  /* ⑤ 가이드·체크리스트 */
  if (ROOM_GUIDE_RE.test(text)){ out.intent = 'roomguide'; return out; }
  /* ⑤-b v1.4.5 — “다른 직무/직무 바꿔/직무 갈아타줘” → 직무 갈아타기 (면접방을 나가 직무 선택으로) */
  if (ROOM_JOB_SWITCH_RE.test(text)){ out.intent = 'roomjob'; return out; }
  /* ⑥ v1.4.2 — 면접방 안에서 다른 직무·회사 면접으로 즉시 전환 (“나는 인사 담당자 인터뷰 준비해줘”, “인사 직무 면접 해줘”)
        · 짧은 요청 문장(…해줘·준비해줘·시작해줘·시작·바꿔줘로 끝) + 면접/인터뷰 단어가 있을 때만. 답변 문장은 꼬리맺음이 달라 걸리지 않는다.
        · parseRobotCommand 의 직무·회사·문항수 파서를 그대로 재사용한다. */
  if (compact.length <= 30 && /(면접|인터뷰|interview)/.test(text)
      && (ROOM_START_TAIL_RE.test(text) || /^(?:start|begin|switch|change|do|prepare|take)\b/.test(text))){
    let rb = parseRobotCommand(raw);
    /* “마케팅 면접 다시 시작해줘”는 parseRobotCommand 에서 resume(‘다시 시작’)으로 잡히므로, 직무가 있으면 ‘다시’를 뺀 문장으로 다시 본다 */
    if (rb.intent !== 'start' && rb.intent !== 'special'){
      const rbAlt = parseRobotCommand(text.replace(/다시\s*/g, ' '));
      if (rbAlt.intent === 'start') rb = rbAlt;
    }
    if ((rb.intent === 'start' || rb.intent === 'special')
        && (rb.job || rb.company || rb.count || rb.persona || rb.execSet || rb.lang
            || /(다시|새로|처음부터|다른|바꿔|전환|change|switch|another|new)/.test(text))){
      out.intent = 'roomstart'; out.lang = rb.lang || null; out.robot = rb; return out;
    }
  }
  /* ⑦ v1.4.3 — 앞뒤에 접속사·구어체가 붙어 길어진(≤60자) 발화도 답변 신호가 없고 핵심 의도가 분명하면 즉시 명령으로 실행
        (예: “이거 모험 다음 바로 알려줘” → sample, “지금 인터뷰가 있을 때 나 그만하고 싶어” → roomstop) */
  const loose = looseRoomCommand(text);
  if (loose){
    out.intent = loose.intent;
    if (loose.lang) out.lang = loose.lang;
    if (loose.robot) out.robot = loose.robot;
    return out;
  }
  /* ⑧ v1.4.4 — 한글 자모·발음 퍼지 매칭 폴백
        “모은다면 말해줘요”→sample, “구만”→roomstop, “한궁말·항국말·잉글리시”→roomlang */
  const fz = fuzzyMatchCommand(text);
  if (fz && fz.intent){
    out.intent = fz.intent;
    if (fz.lang) out.lang = fz.lang;
    return out;
  }
  return out;
}

let roomGuideResume = false;

function robotInRoom(){
  const r = $('#aiRoom');
  return !!(r && !r.hidden);
}

/* ═══════════════════════════════════════════════════════════════
   v1.6.2 — 지능형 경청/명령 분기 (answer vs command)
   · 길이(공백 제외 15자 미만) · 명령 키워드 · 호출어(피키야·코치야) · 답변 신호를 조합해 안전하게 나눈다.
   · 불확실하면 명령으로 가로채지 않는다 → 조용히 받아적기만(억지 채점 0).
   ═══════════════════════════════════════════════════════════════ */
const ROOM_CALL_RE = /(?:^|\s)(?:피키야|피키|코치야|코치님|코치|면접픽(?:아)?)(?=\s|[,.!?]|$)/;
const ROOM_CMD_SHORT_MAX = 15;
const ROOM_STRONG_CMD_RE = /(다음\s*(?:질문|문제|문항|으로|넘어)|모범\s*답|모법\s*답|모험\s*다|모험\s*답|모번다|모벋다|모법다|모범다|코칭|어떻게\s*말해|그만|멈춰|멈춤|스톱|스탑|잠깐|잠시|쉬자|이어서|계속|재개|패스|스킵|넘어가|건너\s*뛰|다시\s*들려|질문\s*다시|가이드|의도|전략|주의\s*할\s*점|제출|영어로|한국말로|한국어로|바꿔|전환|면접\s*시작|시작해)/;
function classifyRoomUtterance(raw){
  const text = normalizeCmd(raw);
  const compact = text.replace(/\s+/g, '');
  if (!compact) return null;
  const called = ROOM_CALL_RE.test(text);
  const body = called ? text.replace(new RegExp(ROOM_CALL_RE.source, 'g'), ' ').replace(/\s+/g, ' ').replace(/^[\s,.!?]+|[\s,.!?]+$/g, '').trim() : text;
  /* 호출어만 말한 경우(피키야 / 코치야) → 호출 응답만, 채점 0 */
  if (called && (!body || body.replace(/\s+/g, '').length <= 2)) return { kind: 'command', intent: 'call', called: true, cmd: { intent: 'call', raw: body || text } };
  const rc = parseRoomVoiceCommand(body || text);
  if (rc && rc.intent){
    if (called) return { kind: 'command', called: true, cmd: rc };
    if (compact.length < ROOM_CMD_SHORT_MAX) return { kind: 'command', cmd: rc };
    /* 15자 이상: 강한 명령 키워드가 섞인 짧은 요청(≤24자)은 명령, 답변 신호가 있으면 절대 명령으로 가로채지 않는다 */
    if (ROOM_STRONG_CMD_RE.test(text) && compact.length <= 24) return { kind: 'command', cmd: rc };
    if (ROOM_ANSWER_SIGNAL_RE.test(text)) return { kind: 'answer' };
    if (ROOM_STRONG_CMD_RE.test(text)) return { kind: 'command', cmd: rc };
    return { kind: 'uncertain', cmd: rc };
  }
  return { kind: 'answer' };
}

/* 답변 듣기·질문 TTS 중에 들어온 말을 명령으로 최우선 처리. 명령으로 처리되면 true. */
function interceptRoomVoiceCommand(raw, source){
  if (!robotInRoom()) return false;
  /* v1.6.2 — 지능 분기: 명확한 명령일 때만 실행(답변 문장을 명령으로 가로채지 않는다) */
  const cl = classifyRoomUtterance(raw);
  if (!cl || cl.kind !== 'command') return false;
  const rc = cl.cmd || parseRoomVoiceCommand(raw);
  if (!rc || !rc.intent) return false;
  if (!executeRoomVoiceCommand(rc, source || 'room-voice')) return false;
  return true;
}

function onReportView(){
  const r = $('#aiReport');
  return !!(r && !r.hidden);
}
/* v1.6.1 — AI 1:1 옆자리 코치(피키 · #ovLiveCoach)를 바로 연다. 점수·질문은 그대로. */
function openAiSideCoach(raw){
  const msg = String(raw || '').trim();
  const en = ai.lang === 'en';
  const askText = msg || (en ? 'Can you coach me on this?' : '코칭 부탁해요');
  try { TTS.cancel(); } catch(e){}
  try { if (typeof SmartBarge !== 'undefined') SmartBarge.disarm(); } catch(e){}
  try { if (Rec.active) Rec.cancel(); } catch(e){}
  try { if (typeof robotListenBubble === 'function') robotListenBubble(false); } catch(e){}
  try { if (typeof Flow !== 'undefined' && Flow._clear) Flow._clear(); } catch(e){}
  try { if (typeof stopModelAudio === 'function') stopModelAudio(); } catch(e){}
  try { setRobotMood('idle'); } catch(e){}
  try { if (typeof Flow !== 'undefined'){ Flow.paused = false; Flow.state = 'idle'; } } catch(e){}
  try {
    if (window.PICK_LIVE && typeof PICK_LIVE.askCoachQuestion === 'function'){ PICK_LIVE.askCoachQuestion(askText); return true; }
    if (window.PICK_LIVE && typeof PICK_LIVE.askLiveCoach === 'function'){ PICK_LIVE.askLiveCoach('ask', askText); return true; }
  } catch(e){}
  try { openOverlay('ovLiveCoach'); return true; } catch(e){}
  return false;
}
/* v1.6.1 — “면접 코칭/코칭 부탁”은 AI 옆자리 코치로. 03 사람 예약 탭은 명시적으로 말할 때만. */
function routeCoachingCommand(cmd, source){
  const t = String((cmd && (cmd.text || cmd.raw)) || '');
  if (t && (cmd.tabExplicit || COACH_TAB_EXPLICIT_RE.test(t))) return openCoachingTab(source || 'room-voice');
  try { Robot.say(ai.lang === 'en' ? 'Opening the 1:1 AI coach beside you — your question stays the same.' : '🎧 1:1 옆자리 AI 코치를 열게요 — 질문은 그대로예요.', { speak: false, ms: 4000 }); } catch(e){}
  return openAiSideCoach(t);
}
function executeRoomVoiceCommand(cmd, source){
  if (!cmd || !cmd.intent) return false;
  if (!robotInRoom()) return false;
  /* v1.4.4 — 모범답안 시뮬레이션 중 “그만/이제 그만 듣고 싶어”는 면접 종료가 아니라 시뮬레이션 중단 */
  if (ModelSim.active){
    if (cmd.intent === 'roomstop'){ stopModelSimulation(); return true; }
    haltModelSim();
  }
  /* v1.6.1 — 말로 “그만·멈춰·스톱·잠깐·쉬자”(단독)는 면접을 끝내지 않고 마이크만 즉시 멈춰 조용히 대기 */
  if (cmd.intent === 'roomstop' && (cmd.quiet || isQuietPauseUtterance(cmd.raw || cmd.text))){ Flow.quietPause(); return true; }
  try { setRobotMood('command'); } catch(e){}
  switch (cmd.intent){
    case 'call': return pikiCallAck();
    case 'roomlang': return switchRoomLang(cmd.lang);
    case 'sample': return showModelAnswerNow();
    case 'samplemore': return nextModelAnswerNow();
    case 'intenthelp': return speakCoachGuide('intent');
    case 'strategyhelp': return speakCoachGuide('strategy');
    case 'guidehelp': return speakCoachGuide('intentstrategy');
    case 'cautionhelp': return speakCoachGuide('caution');
    case 'coaching': return routeCoachingCommand(cmd, source || 'room-voice');
    case 'qvarhelp': return speakQvarHelp(cmd.qvar == null ? null : cmd.qvar);
    case 'roomstop': Flow.stopInterview(); return true;
    case 'resume': Flow.resume(); return true;
    case 'roomdifficulty': reopenDifficultyPickerFromRoom(); return true;
    case 'roomnext': return skipRoomQuestion();
    case 'roomguide': return openRoomGuide(cmd.lang || ai.lang || interviewLang);
    case 'roomstart': return executeRoomStart(cmd);
    case 'roomjob': return switchRoomJob();
  }
  return false;
}

/* ⑥ v1.4.2 — 면접방 안에서 다른 직무·회사 면접으로 즉시 전환 (parseRobotCommand 결과를 그대로 실행) */
function executeRoomStart(cmd){
  const rb = cmd && cmd.robot;
  if (!rb) return false;
  if (rb.intent === 'special'){ doRobotExecStart(rb); return true; }
  doRobotStart(rb);
  return true;
}

/* ⑤-b v1.4.5 — 직무 갈아타기: 진행 중인 면접을 정리하고 홈 직무 선택으로 안내 */
function switchRoomJob(){
  const room = $('#aiRoom'); if (!room || room.hidden) return false;
  const en = ai.lang === 'en';
  try { TTS.cancel(); } catch(e){}
  try { stopModelAudio(); } catch(e){}
  clearCoachTimer();
  try { Flow.reset(); } catch(e){}
  ai.busy = false; ai.inTail = false; ai.stage = 0; ai.answers = []; ai.pendingNext = null; ai.phase = 'answering';
  ai.preview = false; ai.pendingTail = null;
  ai.mode = 'standard'; ai.execQueue = null; ai.execSet = ''; ai.resumeQueue = null; ai.resumePaper = null; ai.resumeFU = {};
  try { stopDeepTimer(); } catch(e){}
  ai.resumeDifficulty = ''; ai.deepEndsAt = 0; ai.deepExpired = false;
  micArmed = false;
  const ms = $('#micStatus'); if (ms) ms.hidden = true;
  curAudioSrc = null;
  const a = $('#qAudio'); if (a){ try { a.pause(); } catch(e){} }
  showAIView('home');
  try { const cats = $('#jobCats'); if (cats && cats.scrollIntoView) cats.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch(e){}
  try { Robot.say(en ? "Sure — let's switch to another role. Pick a role below." : '좋아요, 다른 직무로 바꿔볼게요. 아래에서 원하는 직무를 골라 주세요.', { speak: false, ms: 5000 }); } catch(e){}
  return true;
}

/* ① 언어 전환 — 현재 질문 인덱스·스페셜 트랙 상태를 그대로 유지한 채 KO↔EN */
function switchRoomLang(lang){
  lang = execLk(lang);
  if (!robotInRoom()){ setInterviewLang(lang); return true; }
  TTS.cancel(); Flow._clear(); stopModelAudio();
  try { $('#qAudio').pause(); } catch(e){}
  if (Rec.active) Rec.cancel();
  const en = lang === 'en';
  ai.lang = lang; interviewLang = lang; setInterviewLang(lang, true); renderLang();
  if (ai.mode === 'exec' && ai.execQueue) ai.execQueue = buildExecQueue(lang, ai.execSet); /* 같은 단계(인덱스) 유지 */
  if (ai.mode === 'resume' && window.V15 && V15.regeneratePaper){
    try { const rp = V15.regeneratePaper(lang); if (rp && rp.questions && rp.questions.length){ ai.resumePaper = rp; ai.resumeQueue = rp.questions; ai.stage = Math.min(ai.stage, rp.questions.length - 1); ai.resumeFU = {}; } } catch(e){}
  }
  /* 코칭 카드가 이미 떠 있으면 같은 문항의 코칭은 그대로 두고, 다음 문항부터 새 언어로 */
  if (ai.phase === 'coaching' && ai.pendingNext && !ai.preview){
    if (ai.pendingNext.kind === 'tail'){
      const lastA = (ai.answers[ai.answers.length - 1] || {}).a || '';
      ai.pendingTail = makeTailEn(lastA, ai.persona);
    }
    goNext();
    Robot.say(en ? 'Switched to English. Continuing with the next question.' : '한국어 면접으로 바꿨어요. 이어서 진행할게요.', { speak: false, ms: 3200 });
    return true;
  }
  /* 답변 중이면 같은 문항을 새 언어로 다시 안내하고 이어서 시작 */
  ai.phase = 'answering'; ai.busy = false; ai.pendingNext = null; ai.preview = false;
  $('#composer').hidden = false;
  const errEl = $('#ansErr'); if (errEl) errEl.hidden = true;
  const ta = $('#ansInput'); if (ta) ta.value = '';
  try { updateCount(); } catch(e){}
  if (ai.mode === 'exec'){
    const it = (ai.execQueue || [])[ai.stage];
    if (it) ai.currentMain = it.q;
  } else if (ai.mode === 'resume'){
    const it = (ai.resumeQueue || [])[ai.stage];
    if (it) ai.currentMain = it.question;
  } else if (ai.inTail && ai.pendingTail){
    const lastA = (ai.answers[ai.answers.length - 1] || {}).a || '';
    ai.pendingTail = en ? makeTailEn(lastA, ai.persona) : makeTail(ai.stage, lastA, ai.job, ai.persona);
    ai.currentMain = ai.pendingTail.text;
  } else {
    ai.currentMain = mainQ(ai.persona, ai.stage, ai.job);
  }
  setQuestionAudio((ai.mode === 'exec' || ai.mode === 'resume') ? '' : questionAudioSrc(ai.inTail ? 'tail' : 'main', ai.inTail && ai.pendingTail ? ai.pendingTail.key : undefined));
  roomHeader();
  addMessage('ai', ai.currentMain, ai.inTail);
  if (ai.mode !== 'exec' && ai.mode !== 'resume') playQuestionAudio();
  backToAnswering();
  Flow.retries = 0;
  Flow.onQuestionShown();
  Robot.say(en ? 'Switched to the English version. Here is the same question in English.' : '한국어 버전으로 바꿨어요. 같은 질문을 한국어로 다시 들려드릴게요.', { speak: false, ms: 3600 });
  return true;
}

function nextAfterCurrentQuestion(){
  if (ai.mode === 'resume'){
    const rq = ai.resumeQueue || [];
    return (ai.stage + 1 < rq.length) ? { kind: 'main' } : { kind: 'report' };
  }
  if (ai.mode === 'exec'){
    const ex = ai.execQueue || [];
    return (ai.stage + 1 < ex.length) ? { kind: 'main' } : { kind: 'report' };
  }
  const maxQ = Math.max(1, ai.maxQuestions || 6);
  if (ai.answers.length + 1 >= maxQ) return { kind: 'report' };
  return { kind: 'main' };
}

/* ② 모범답안·코칭 즉시 보기 — 답변하지 않아도 코칭 카드로 전환, 다음 질문으로 강제로 넘기지 않는다
   v1.4.9 — 모범답안 3종(1·2·3) + 🔄 다른 모범답안 더 보기(무한 변주) + 🔊 의도·전략 + 🔀 질문 유형 */
/* ═══════════════════════════════════════════════════════════════════════════
   v1.6 — 이력서 100% 밀착 모범답안 (/api/model-answer 우선 · 실패 시에만 로컬 폴백)
   · "모범답안 알려줘" · "모험답 알려줘" · [📖 이력서 맞춤 모범답안 보기] 버튼 → 절대 채점 안 함
   ═══════════════════════════════════════════════════════════════════════════ */
function localResumeModelAnswer(question, lang){
  const en = lang === 'en';
  const resume = (window.PICK_LIVE && PICK_LIVE.state && PICK_LIVE.state.resumeMasked) || '';
  const lines = String(resume).split(/\n+/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const head = (lines[0] || (en ? 'your resume' : '이력서')).slice(0, 50);
  const numLine = (lines.find(l => /\d/.test(l)) || '').slice(0, 70);
  if (en) {
    return {
      source: 'local',
      answer: `Start with a one-sentence conclusion tied to "${head}" from your resume. Then use STAR — the situation in one line, what you personally did, and the result${numLine ? ` using the figure on your resume — "${numLine}"` : ' with the numbers from your resume'}. Close by connecting it to this question and the role.`,
      strategy: 'Conclusion first → Situation → Action → Result → link to the role.',
      cautions: ['Only use numbers and companies that are actually on your resume.'],
      key_points: ['Conclusion first', 'Your personal contribution', 'Numbers from the resume']
    };
  }
  return {
    source: 'local',
    answer: `이력서에 적힌 “${head}”에 연결해 첫 문장을 결론으로 시작해 보세요. 이어서 STAR로 — 상황 한 줄, 본인이 직접 한 행동, 결과${numLine ? ` (이력서에 적힌 “${numLine}” 활용)` : ' (이력서의 수치 활용)'} 순서로 말하고, 마지막에 이 질문·지원 직무와 어떻게 연결되는지 한 문장으로 닫아 주세요.`,
    strategy: '결론 → 상황 → 행동 → 결과 → 직무 연결 순서로 말하세요.',
    cautions: ['이력서에 없는 수치·회사명·직함은 말하지 마세요.'],
    key_points: ['첫 문장 결론', '본인 기여', '이력서의 수치']
  };
}
function showResumeModelAnswer(question, opt){
  const room = $('#aiRoom'); if (!room || room.hidden) return false;
  const en = ai.lang === 'en';
  const q = String(question || (ai.inTail && ai.pendingTail ? ai.pendingTail.text : ai.currentMain) || '').trim();
  if (!q) return false;
  TTS.cancel(); Flow._clear(); stopModelAudio();
  try { $('#qAudio').pause(); } catch(e){}
  if (Rec.active) Rec.cancel();
  if (ai.phase === 'answering') {
    ai.preview = true; ai.phase = 'coaching';
    ai.pendingNext = nextAfterCurrentQuestion();
  }
  const next = ai.pendingNext || nextAfterCurrentQuestion();
  const nextLabel = next.kind === 'report' ? (en ? 'View interview report' : '면접 결과 리포트 보기') : (en ? 'Next question' : '다음 질문으로');
  $$('#coachPreview').forEach(el => { if (el && el.parentNode) el.parentNode.removeChild(el); });
  const sec = document.createElement('section');
  sec.className = 'coach coach-preview';
  sec.id = 'coachPreview';
  sec.dataset.open = 'true';
  sec.dataset.coach = 'preview';
  sec.innerHTML = `
    <button type="button" class="coach-head" data-coach-toggle aria-expanded="true">
      <span class="c-title">${en ? '📖 Resume-tailored model answer' : '📖 이력서 밀착 모범답안'}</span>
      <span class="c-score preview-tag"><b>${en ? 'MODEL' : '모범답안'}</b></span>
      <svg class="coach-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
    <div class="coach-body">
      <p class="coach-grade">${en ? 'No scoring — built only from what is on your resume.' : '점수 없이 — 이력서에 적힌 경력·수치만으로 만든 모범답안이에요.'}</p>
      <div class="cp-ai-wait" id="cpAiWait">✨ ${en ? 'Gemini 3.5 Flash Lite is writing your resume-tailored model answer…' : 'Gemini 3.5 Flash Lite가 이력서에 밀착한 모범답안을 쓰고 있어요…'}</div>
      <div id="cpAiBody" hidden></div>
      <div class="coach-actions">
        <button type="button" class="btn btn-primary btn-block btn-lg coach-next" data-preview-next>${esc(nextLabel)}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <button type="button" class="btn btn-ghost btn-block" data-preview-answer>✏️ ${en ? 'Answer it myself' : '직접 답해 보기'}</button>
      </div>
    </div>`;
  $('#chatLog').appendChild(sec);
  $('#composer').hidden = true;
  Flow.state = 'preview';
  setFlowStrip('preview', en ? '📖 Model answer — say “next question” or answer yourself' : '📖 모범답안을 보고 있어요 — “다음 질문”이라고 말하거나 직접 답해 보세요');
  setRobotMood('feedback');
  try { setTimeout(() => { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30); } catch(e){}
  const t0 = performance.now();
  (async () => {
    let res = null;
    try { if (window.PICK_LIVE && typeof PICK_LIVE.fetchModelAnswer === 'function') res = await PICK_LIVE.fetchModelAnswer({ question: q, difficulty: ai.resumeDifficulty || 'beginner', lang: ai.lang, role: ai.job }); } catch(e){ res = null; }
    const okAi = !!(res && res.ok && res.answer);
    const data = okAi ? res : localResumeModelAnswer(q, ai.lang);
    const body = document.getElementById('cpAiBody');
    if (!body) return;
    const wait = document.getElementById('cpAiWait'); if (wait) wait.hidden = true;
    body.hidden = false;
    const ms = okAi && res.ms != null ? res.ms : Math.round(performance.now() - t0);
    const srcLabel = okAi ? '✨ Google Gemini 3.5 Flash Lite' : (en ? '🟢 Local fallback' : '🟢 로컬 폴백');
    const list = arr => (Array.isArray(arr) && arr.length) ? '<ul class="cp-ai-list">' + arr.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '';
    body.innerHTML =
      `<div class="coach-model"><div class="coach-model-head"><b>${en ? '100-point model answer' : '100점 모범답안'}</b><span class="cm-hint">${en ? 'Long-press to copy' : '길게 눌러 복사'}</span></div>` +
      `<p class="cp-ai-answer">${esc(data.answer)}</p></div>` +
      (data.strategy ? `<div class="cp-rows"><div class="cp-row"><b>${en ? 'Strategy' : '답변 전략'}</b><span>${esc(data.strategy)}</span></div></div>` : '') +
      (data.key_points && data.key_points.length ? `<p class="coach-guide-pitfall"><b>${en ? '⭐ Key points' : '⭐ 핵심 포인트'}</b></p>${list(data.key_points)}` : '') +
      (data.cautions && data.cautions.length ? `<p class="coach-guide-pitfall"><b>${en ? '⚠️ Cautions' : '⚠️ 주의할 점'}</b></p>${list(data.cautions)}` : '') +
      `<div class="cp-ai-foot">${srcLabel} · ${ms}ms · ${en ? 'not stored' : '저장 안 함'}${okAi ? '' : (en ? ' · AI unavailable' : ' · AI 연결 대기')}</div>`;
  })();
  return true;
}

function showModelAnswerNow(opt){
  const room = $('#aiRoom'); if (!room || room.hidden) return false;
  const advance = !!(opt && opt.advance);
  const en = ai.lang === 'en';
  /* v1.6 — 이력서 맞춤 트랙: 일반 템플릿 대신 이력서 100% 밀착 모범답안(/api/model-answer) */
  if (ai.mode === 'resume') {
    if (ai.phase === 'coaching' && ai.preview && advance) return nextModelAnswerNow();
    const q = (ai.inTail && ai.pendingTail ? ai.pendingTail.text : ai.currentMain);
    return showResumeModelAnswer(q, opt);
  }
  if (ai.phase === 'coaching'){
    /* 이미 코칭/미리보기 카드가 떠 있으면 그 카드를 펼쳐서 보여준다 */
    const cards = $$('#chatLog .coach');
    const cur = cards[cards.length - 1];
    if (!cur) return false;
    cur.dataset.open = 'true';
    const tg = cur.querySelector('[data-coach-toggle]'); if (tg) tg.setAttribute('aria-expanded', 'true');
    const acts = cur.querySelector('.coach-actions'); if (acts) acts.hidden = false;
    try { cur.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch(e){}
    /* v1.4.4 — 모범답안 미리보기(#coachPreview)라면 그 모범답안 전문을 다시 음성으로 시뮬레이션 */
    if (ai.preview && cur.id === 'coachPreview'){
      if (advance) return nextModelAnswerNow();
      const it = roomSampleItem();
      const v = it ? SampleGen.current(it, ai.lang) : null;
      const mtxt = v ? v.text : '';
      if (mtxt){ try { Flow.state = 'preview'; } catch(e){} simulateModelAnswer(mtxt, { lang: ai.lang }); }
    }
    return true;
  }
  if (ai.phase !== 'answering') return false;
  TTS.cancel(); Flow._clear(); stopModelAudio();
  try { $('#qAudio').pause(); } catch(e){}
  if (Rec.active) Rec.cancel();
  const it = roomSampleItem();
  const isExec = (ai.mode === 'exec' && it && it.set !== 'std');
  let intent = '', strategy = '', pitfalls = '', modelLabel = '', grade = '';
  if (isExec){
    intent = it.intent || ''; strategy = it.strategy || ''; pitfalls = it.pitfalls || '';
    modelLabel = it.sample ? (en ? 'Peter Bang guide · sample answer' : '대표님 가이드 · 답변 예시 (모범답안)')
                           : (en ? 'Peter Bang guide · coaching point' : '대표님 가이드 · 코칭 포인트');
  } else {
    const sc = standardCoachCopy(en);
    strategy = sc.strategy; pitfalls = sc.pitfalls;
    modelLabel = en ? '100-point model answer' : '100점 모범답변 예시 (모범답안)';
    grade = en ? 'You have not answered yet — here is the model answer for this question.'
               : '아직 답변하지 않았어요 — 이 질문의 모범답안이에요.';
  }
  const variant = it ? (advance ? SampleGen.next(it, ai.lang) : SampleGen.current(it, ai.lang)) : null;
  const model = variant ? variant.text : '';
  const next = nextAfterCurrentQuestion();
  ai.pendingNext = next;
  ai.preview = true;
  ai.phase = 'coaching';
  const nextLabel = next.kind === 'report'
    ? (ai.mode === 'exec' ? (en ? 'View executive interview report' : '임원 면접 리포트 보기') : (en ? 'View interview report' : '면접 결과 리포트 보기'))
    : (en ? 'Next question' : '다음 질문으로');
  const L = en;
  const rows = [];
  if (intent) rows.push([L ? 'Interviewer intent' : '면접관의 의도', intent]);
  if (strategy) rows.push([L ? 'Response strategy' : '답변 전략', strategy]);
  if (pitfalls) rows.push([L ? 'Pitfalls' : '주의할 점', pitfalls]);
  /* v1.4.5 — 같은 문항의 미리보기 카드가 이미 있으면 새로 추가하지 않고 교체한다(중복 id 방지) */
  $$('#coachPreview').forEach(el => { if (el && el.parentNode) el.parentNode.removeChild(el); });
  const sec = document.createElement('section');
  sec.className = 'coach coach-preview';
  sec.id = 'coachPreview';
  sec.dataset.open = 'true';
  sec.dataset.coach = 'preview';
  sec.innerHTML = `
    <button type="button" class="coach-head" data-coach-toggle aria-expanded="true">
      <span class="c-title">${L ? '📖 Model answer · coaching preview' : '📖 모범답안 · 코칭 미리보기'}</span>
      <span class="c-score preview-tag"><b>${L ? 'MODEL' : '모범답안'}</b></span>
      <svg class="coach-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
    <div class="coach-body">
      ${grade ? `<p class="coach-grade">${esc(grade)}</p>` : ''}
      ${rows.length ? `<div class="cp-rows">${rows.map(r => `<div class="cp-row"><b>${esc(r[0])}</b><span>${esc(r[1])}</span></div>`).join('')}</div>` : ''}
      <div class="coach-model">
        <div class="coach-model-head"><b>${esc(modelLabel)}</b><span class="cm-hint">길게 눌러 복사</span></div>
        ${variant ? buildPreviewSampleHTML(it, ai.lang, variant) : `<p>${esc(model)}</p>`}
      </div>
      <div class="coach-actions">
        <button type="button" class="btn btn-primary btn-block btn-lg coach-next" data-preview-next>${esc(nextLabel)}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <button type="button" class="btn btn-ghost btn-block" data-preview-answer>✏️ ${L ? 'Answer it myself' : '직접 답해 보기'}</button>
      </div>
    </div>`;
  $('#chatLog').appendChild(sec);
  $('#composer').hidden = true;
  Flow.state = 'preview';
  setFlowStrip('preview', L ? '📖 Model answer — say “next question” or answer yourself' : '📖 모범답안을 보고 있어요 — “다음 질문”이라고 말하거나 직접 답해 보세요');
  setRobotMood('feedback');
  try { setTimeout(() => { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30); } catch(e){}
  /* v1.4.4 — “모범답안을 직접 들려드릴게요.” 멘트 후 모범답안 전문을 실제 음성으로 시뮬레이션(#simBar) */
  simulateModelAnswer(model, { lang: ai.lang });
  /* v1.6.2 — 이력서 텍스트가 있으면 live Worker /api/model-answer(Gemini)를 우선 호출해 모범답안을 실제 AI 답변으로 교체 */
  try { if (window.PICK_LIVE && PICK_LIVE.state && String(PICK_LIVE.state.resumeMasked || '').length >= 30) upgradePreviewModelWithLive((ai.inTail && ai.pendingTail ? ai.pendingTail.text : ai.currentMain)); } catch(e){}
  return true;
}
/* v1.6.2 — 표준 면접 모범답안: 이력서가 있을 때 live Worker /api/model-answer 결과로 교체 */
function upgradePreviewModelWithLive(qText){
  const en = ai.lang === 'en';
  const q = String(qText || ai.currentMain || '').trim();
  if (!q || !window.PICK_LIVE || typeof PICK_LIVE.fetchModelAnswer !== 'function') return;
  Promise.resolve(PICK_LIVE.fetchModelAnswer({ question: q, difficulty: ai.resumeDifficulty || 'beginner', lang: ai.lang, role: ai.job })).then(res => {
    if (!res || !res.ok || !res.answer) return;
    const sec = document.getElementById('coachPreview');
    if (!sec) return;
    const model = sec.querySelector('.coach-model');
    if (!model) return;
    const p = model.querySelector('p');
    if (p) p.textContent = res.answer;
    const head = model.querySelector('.coach-model-head b');
    if (head) head.textContent = (en ? '100-point model answer' : '100점 모범답안') + ' · ✨ Gemini 3.5 Flash Lite';
    const hint = model.querySelector('.cm-hint');
    if (hint) hint.textContent = en ? 'AI · not stored' : 'AI 생성 · 저장 안 함';
  }).catch(() => {});
}

function resumeAnsweringFromPreview(opt){
  if (!ai.preview) return false;
  if (ModelSim.active){ haltModelSim(); try { TTS.cancel(); } catch(e){} }
  ai.preview = false;
  ai.phase = 'answering'; ai.busy = false; ai.pendingNext = null;
  const card = $('#coachPreview');
  if (card){
    card.dataset.open = 'false';
    const tg = card.querySelector('[data-coach-toggle]'); if (tg) tg.setAttribute('aria-expanded', 'false');
    const acts = card.querySelector('.coach-actions'); if (acts) acts.hidden = true;
  }
  const comp = $('#composer'); if (comp) comp.hidden = false;
  /* v1.4.5 — 말 끊기(barge-in)로 캡처한 첫 말은 답변창에 시드로 이어받는다 */
  const seed = (opt && opt.seed) ? String(opt.seed).trim() : '';
  const ta = $('#ansInput'); if (ta) ta.value = seed;
  try { updateCount(); } catch(e){}
  roomHeader();
  Flow.retries = 0;
  const en = ai.lang === 'en';
  if (handsFree && !Flow.paused){
    Flow.state = 'listening';
    setFlowStrip('listening', en ? '🎙️ Listening for your answer — pause to finish' : '🎙️ 직접 답변을 듣고 있어요 — 말을 멈추면 자동으로 마쳐요');
    setRobotMood('answering');
    Rec.start('answer', seed ? { seed, fast: true } : undefined);
  } else {
    Flow.state = 'idle';
    setFlowStrip('idle', seed ? (en ? '✏️ Got it — your first words are in the answer box.' : '✏️ 말씀하신 첫 부분을 답변으로 이어받았어요 — 이어서 말하거나 제출해 주세요.') : (en ? '✏️ Now try answering yourself' : '✏️ 이제 직접 답해 보세요'));
    setRobotMood('idle');
  }
  return true;
}

function acceptAnswerFromPreview(text){
  if (ModelSim.active){ haltModelSim(); try { TTS.cancel(); } catch(e){} }
  const card = $('#coachPreview');
  if (card && card.parentNode) card.parentNode.removeChild(card);
  ai.preview = false;
  ai.phase = 'answering'; ai.busy = false; ai.pendingNext = null;
  const comp = $('#composer'); if (comp) comp.hidden = false;
  const ta = $('#ansInput'); if (ta) ta.value = String(text || '');
  try { updateCount(); } catch(e){}
  submitAnswer();
  return true;
}

/* ④ 다음 질문·건너뛰기 — 답변하지 않고 현재 문항을 건너뛰어 다음 문항으로 */
function skipRoomQuestion(){
  const room = $('#aiRoom'); if (!room || room.hidden) return false;
  if (ai.phase === 'coaching'){
    if (ai.pendingNext){ goNext(); return true; }
    return false;
  }
  if (ai.phase !== 'answering') return false;
  TTS.cancel(); Flow._clear(); Flow.paused = false; stopModelAudio();
  try { $('#qAudio').pause(); } catch(e){}
  if (Rec.active) Rec.cancel();
  const en = ai.lang === 'en';
  if (ai.mode === 'exec' && ai.execQueue){
    if (ai.stage + 1 < ai.execQueue.length){
      ai.stage += 1; ai.inTail = false;
      ai.currentMain = ai.execQueue[ai.stage].q;
      ai.pendingNext = null; ai.preview = false; ai.busy = false; ai.phase = 'answering';
      setQuestionAudio('');
      roomHeader(); addMessage('ai', ai.currentMain, false);
      backToAnswering(); Flow.retries = 0; Flow.onQuestionShown();
      Robot.say(en ? 'Next question.' : '다음 질문으로 넘어갈게요.', { speak: false, ms: 2500 });
      return true;
    }
    ai.pendingNext = { kind: 'report' };
    finishInterview();
    return true;
  }
  const maxQ = Math.max(1, ai.maxQuestions || 6);
  if (ai.stage + 1 >= maxQ || ai.answers.length >= maxQ){
    ai.pendingNext = { kind: 'report' };
    finishInterview();
    return true;
  }
  ai.stage += 1; ai.inTail = false; ai.pendingTail = null; ai.pendingNext = null;
  ai.preview = false; ai.busy = false; ai.phase = 'answering';
  ai.currentMain = mainQ(ai.persona, ai.stage, ai.job);
  setQuestionAudio(questionAudioSrc('main'));
  roomHeader(); addMessage('ai', ai.currentMain, false);
  playQuestionAudio();
  backToAnswering(); Flow.retries = 0; Flow.onQuestionShown();
  Robot.say(en ? 'Next question.' : '다음 질문으로 넘어갈게요.', { speak: false, ms: 2500 });
  return true;
}

/* ⑤ 가이드·체크리스트 열기 (#ovExec) — 닫으면 면접방 흐름을 이어서 재개 */
function openRoomGuide(langKey){
  if (!robotInRoom()) return openExecGuide(langKey);
  TTS.cancel(); Flow._clear();
  try { $('#qAudio').pause(); } catch(e){}
  if (Rec.active) Rec.cancel();
  roomGuideResume = true;
  Flow.state = 'idle';
  setFlowStrip('idle', ai.lang === 'en' ? '📋 Guide opened — close it to continue' : '📋 가이드를 열었어요 — 닫으면 이어서 진행할게요');
  setRobotMood('idle');
  openExecGuide(langKey || ai.lang || interviewLang);
  return true;
}
function resumeRoomAfterGuide(){
  if (!roomGuideResume) return;
  roomGuideResume = false;
  const room = $('#aiRoom'); if (!room || room.hidden) return;
  if (ai.phase !== 'answering' || ai.preview) return;
  if (Flow.paused || Flow.state !== 'idle') return;
  if (!handsFree) return;
  if (ai.mode !== 'exec' && curAudioSrc) playQuestionAudio();
  Flow.onQuestionShown();
}

/* 화면 우측 하단 #robotBtn — 면접방에서도 진행 중인 TTS·질문 루프·답변 듣기를 즉시 멈추고 명령을 받는다 */
function interruptRoomForRobot(){
  try { TTS.cancel(); } catch(e){}
  try { stopModelAudio(); } catch(e){}
  try { $('#qAudio').pause(); } catch(e){}
  try { Flow._clear(); } catch(e){}
  if (Rec.active){ try { Rec.cancel(); } catch(e){} }
  Flow.paused = false;
  if (ai.phase === 'answering'){
    Flow.state = 'idle';
    setFlowStrip('idle', '🤖 AI 비서에게 말 걸고 있어요 — “영어로 바꿔줘” · “모범답안” · “다음 질문” · “그만”');
  } else if (ai.phase === 'coaching' && Flow.state === 'coaching'){
    Flow.state = 'idle';
  }
  setRobotMood('idle');
}
function resumeRoomAfterRobotCommand(){
  if (!robotInRoom()) return;
  if (typeof currentTab !== 'undefined' && currentTab !== 'ai') return; /* v1.4.18 — 다른 탭(예: 03 코칭 탭)에 있으면 면접 흐름을 재개하지 않는다 */
  if (ai.phase !== 'answering' || ai.preview) return;
  if (Flow.state !== 'idle' || Flow.paused || !handsFree) return;
  const ex = $('#ovExec'); if (ex && !ex.hidden) return;
  if ($('#coachPreview')) return;
  if (ai.mode !== 'exec' && curAudioSrc) playQuestionAudio();
  Flow.onQuestionShown();
}

/* ── ① 침묵 감지 판단 (순수 함수 · 100ms 폴링에서 호출) ── */
function silenceDecision(st, now, lim){
  const L = lim || REC_LIMITS;
  if (!st || typeof st.startedAt !== 'number') return null;
  if (now - st.startedAt >= L.maxMs) return 'max';
  if (st.speechStarted && now - st.lastVoiceAt >= L.silenceMs) return 'silence';
  if (!st.speechStarted && now - st.startedAt >= L.noSpeechMs) return 'nospeech';
  return null;
}

/* ── ① + ② 원탭 녹음기: MediaRecorder + Web Speech 실시간 자막 + 침묵 감지 ── */
const Rec = {
  active: false, starting: false, stopping: false, mode: 'answer', finalizing: false, srOnly: SR_ONLY_ANDROID,
  stream: null, mr: null, chunks: [], mime: '',
  sr: null, srFinal: '', srInterim: '', srNextIdx: 0, baseText: '', srErrors: 0, srAborts: 0, srNoSpeech: 0, srLastNoSpeech: false, srRetryTimer: null, sttBroken: false,
  srAltFinal: '', srAltInterim: '', srLang: 'ko-KR',
  audioCtx: null, analyser: null, srcNode: null, buf: null,
  timer: null, startedAt: 0, lastVoiceAt: 0, speechStarted: false, level: 0,
  lastUrl: null, lastSec: 0, fresh: false, stopReason: '', cancelNext: false, _roomCmd: null,
  _roomCmdTimer: null, _roomCmdPending: '', bargeHandoffMs: null,

  readLevel(){
    if (!this.analyser) return 0;
    try {
      if (!this.buf || this.buf.length !== this.analyser.fftSize) this.buf = new Uint8Array(this.analyser.fftSize);
      this.analyser.getByteTimeDomainData(this.buf);
      let sum = 0;
      for (let i = 0; i < this.buf.length; i++){ const v = (this.buf[i] - 128) / 128; sum += v * v; }
      return Math.sqrt(sum / this.buf.length);
    } catch(e){ return 0; }
  },
  paintLevel(){
    const lv = $('#micLevel');
    if (lv) lv.style.setProperty('--lv', String(Math.min(1, this.level * 4.5)));
  },
  poll(){
    const now = Date.now();
    const el = $('#recTimer');
    if (el){ const s = Math.floor((now - this.startedAt) / 1000); el.textContent = '● ' + Math.floor(s / 60) + ':' + pad2(s % 60); }
    if (this.mode === 'answer'){
      if (this.analyser){
        this.level = this.readLevel();
        this.paintLevel();
        if (this.level > 0.045){ this.speechStarted = true; this.lastVoiceAt = now; }
      }
      /* SR 단독 모드(안드로이드 마이크 독점 회피)는 analyser 가 없으므로
         SpeechRecognition 결과가 들어올 때 _onSRResult 가 speechStarted·lastVoiceAt 를 갱신한다.
         마지막 인식 결과 뒤 1.2초(srSilenceMs) 동안 새 결과가 없으면 자동 완료 → 자동 제출. */
      const lim = this.srOnly ? Object.assign({}, REC_LIMITS, { silenceMs: SR_FRESH_RESTART ? SR_SAMSUNG_SILENCE_MS : REC_LIMITS.srSilenceMs }) : REC_LIMITS;
      const d = silenceDecision({ startedAt: this.startedAt, lastVoiceAt: this.lastVoiceAt, speechStarted: this.speechStarted }, now, lim);
      if (d) this.stop(d);
    } else if (this.mode === 'job'){
      if (now - this.startedAt > 12000) this.stop('timeout');
      else if (this.srOnly && this.speechStarted && !this.srInterim && now - this.lastVoiceAt >= REC_LIMITS.srSilenceMs) this.stop('silence');
    } else if (now - this.startedAt > 12000){
      this.stop('timeout');
    }
  },
  composedText(){
    const join = (a, b) => {
      a = String(a || '').trim(); b = String(b || '').trim();
      if (!a) return b; if (!b) return a;
      return a + (/[가-힣A-Za-z0-9]$/.test(a) ? ' ' : '') + b;
    };
    const base = this.mode === 'answer' ? this.baseText : '';
    return join(join(base, this.srFinal), this.srInterim);
  },
  _onSRResult(ev){
    const finalParts = [];
    const interimParts = [];
    let gotText = false;
    let sawFinal = false;
    let altFinalMatch = '', altInterimMatch = '';
    try {
      const results = (ev && ev.results) || [];
      /* v1.5.3 버그 1 — resultIndex/srNextIdx 에 의존하지 않고 이벤트의 전체 results 를 재조합한다.
         안드로이드 크롬은 continuous 모드에서 이전 final 전체를 다시 포함한 누적형 final 을
         새 인덱스로 보내거나 resultIndex 를 0 으로 되돌려 같은 문장을 반복 전달한다.
         → final 조각은 appendDedupeText 로 중복·누적을 방어하고, interim 은 mergeStreamText 로 합친다. */
      for (let i = 0; i < results.length; i++){
        const r = results[i];
        const alts = srAltTexts(r, SR_MAX_ALT); /* v1.4.4 — 0~4번 대안 후보 전체 */
        const t = alts[0] || '';
        if (String(t).trim()) gotText = true;
        if (r && r.isFinal){
          const piece = String(t).trim();
          if (piece){
            const before = String(this.srFinal || '').trim();
            const merged = appendDedupeText(before, piece);
            if (merged !== before){ finalParts.push(piece); this.srFinal = merged; sawFinal = true; }
          }
          for (const a of alts){ const ra = parseRoomVoiceCommand(a); if (ra && ra.intent){ altFinalMatch = a; break; } }
        } else if (String(t).trim()){
          /* v1.4.18 — 결과 배열이 누적형([“대한”, “대한 피터”, “대한 피터 방”])이어도 같은 말이 반복되지 않게 합친다 */
          interimParts.push(t);
          for (const a of alts){ const ra = parseRoomVoiceCommand(a); if (ra && ra.intent){ altInterimMatch = a; break; } }
        }
      }
      const finMerged = mergeStreamText(finalParts);
      if (finMerged) this.srNextIdx = (results.length || 0);
    } catch(e){}
    if (sawFinal) this.srAltFinal = altFinalMatch || '';
    else if (altFinalMatch) this.srAltFinal = altFinalMatch;
    this.srAltInterim = altInterimMatch || '';
    this.srErrors = 0; this.srAborts = 0; this.srLastNoSpeech = false;
    this.srInterim = interimRemainder(this.srFinal, mergeStreamText(interimParts));
    /* SR 단독 모드: analyser 없이도 침묵 감지가 확실히 돌도록
       srFinal / srInterim 이 들어오면 발화 시작·마지막 음성 시각을 갱신한다. */
    if (gotText || this.srInterim || String(this.srFinal || '').trim()){ this.markSpeechFromSR(); this.srContEnds = 0; sttFailStreak = 0; try { this.setPulse('speech'); } catch(e){} }
    this.applyTranscript();
    /* v1.4.2 — final 이면 즉시, interim 이면 250ms 안정화 뒤 즉시 명령 실행(1.2초 침묵 대기 없음) */
    this._checkRoomCmdFromSR(sawFinal);
  },
  _clearRoomCmd(){
    if (this._roomCmdTimer){ clearTimeout(this._roomCmdTimer); this._roomCmdTimer = null; }
    this._roomCmdPending = '';
  },
  /* v1.4.4 — 0번 결과 + 1~4번 대안(alternatives)까지 모두 검사해 명령어 매칭을 우선 적용 */
  _roomCmdCandidate(){
    const text = this.composedText();
    /* v1.6.2 — 답변 vs 명령 지능 분기: 명확한 명령일 때만 가로채고, 답변·불확실은 조용히 받아적는다 */
    const cl = text ? classifyRoomUtterance(text) : null;
    if (cl && cl.kind === 'command'){
      const rc = cl.cmd || parseRoomVoiceCommand(text);
      if (rc && rc.intent) return { rc, src: text, alt: false };
    }
    const a1 = String(this.srAltInterim || '').trim();
    if (a1){ const c1 = classifyRoomUtterance(a1); if (c1 && c1.kind === 'command' && c1.cmd && c1.cmd.intent) return { rc: c1.cmd, src: a1, alt: true }; }
    const a2 = String(this.srAltFinal || '').trim();
    if (a2){ const c2 = classifyRoomUtterance(a2); if (c2 && c2.kind === 'command' && c2.cmd && c2.cmd.intent) return { rc: c2.cmd, src: a2, alt: true }; }
    return null;
  },
  _checkRoomCmdFromSR(sawFinal){
    if (this.mode !== 'answer' || !this.active || this.stopping) return;
    const cand = this._roomCmdCandidate();
    if (!cand){ this._clearRoomCmd(); return; }
    const rc = cand.rc, src = cand.src;
    if (sawFinal && !String(this.srInterim || '').trim()){
      this._clearRoomCmd(); this._roomCmd = rc; this.stop('roomcmd'); return;
    }
    const key = src + '|' + rc.intent + '|' + (rc.lang || '');
    if (this._roomCmdPending === key && this._roomCmdTimer) return; /* 같은 interim 반복 — 안정화 타이머 유지 */
    this._clearRoomCmd();
    this._roomCmdPending = key;
    this._roomCmdTimer = setTimeout(() => {
      this._roomCmdTimer = null; this._roomCmdPending = '';
      if (!this.active || this.stopping) return;
      const c2 = this._roomCmdCandidate();
      if (c2 && c2.rc && c2.rc.intent){ this._roomCmd = c2.rc; this.stop('roomcmd'); }
    }, ROOM_CMD_STABILIZE_MS);
  },
  markSpeechFromSR(){
    this.speechStarted = true;
    this.lastVoiceAt = Date.now();
  },
  /* v1.5.1 — SR 이벤트 기반 시각 피드백(SR 단독 모드): 별도 마이크(getUserMedia) 없이 소리/말소리 감지를 표시 */
  srHeardSound(){
    if (!this.active) return;
    this.lastSoundAt = Date.now();
    try { this.setPulse('sound'); } catch(e){}
    const st = $('#liveText');
    if (st && !String(this.srInterim || '').trim() && !String(this.srFinal || '').trim()) st.textContent = '소리가 들어와요… 말씀해 주세요';
  },
  srHeardSpeech(){
    if (!this.active) return;
    this.markSpeechFromSR();
    this.srContEnds = 0;
    try { this.setPulse('speech'); } catch(e){}
    const st = $('#liveText');
    if (st && !String(this.srInterim || '').trim() && !String(this.srFinal || '').trim()) st.textContent = '🎙️ 말소리를 듣고 있어요…';
  },
  setPulse(state){
    const p = $('#srPulse'); if (!p) return;
    p.hidden = !(this.active && this.srOnly && this.mode === 'answer');
    p.dataset.state = (state === 'speech' || state === 'sound') ? state : 'idle';
  },
  /* final 없이 interim 에만 남은 마지막 어절을 버리지 않고 확정 텍스트로 승격한다. */
  commitInterim(){
    const it = String(this.srInterim || '').trim();
    if (!it) return false;
    const prev = String(this.srFinal || '').trim();
    this.srFinal = appendDedupeText(prev, it); /* v1.5.3 — 같은 말·겹침 중복 방지 */
    this.srInterim = '';
    try { this.applyTranscript(); } catch(e){}
    return true;
  },
  applyTranscript(immediateCmd){
    const text = this.composedText();
    const target = this.mode === 'answer' ? $('#ansInput') : $('#aiJob');
    if (target) target.value = text;
    /* v1.4.8 — ‘듣는 중’ 상태 줄 중복 제거: 실시간 자막 바(#liveCaption · #liveText) 하나로 통일.
       인터림이 들어오면 같은 바에 “🎙️ 듣는 중: “…”” 로 표시한다. */
    const ip = String(this.srInterim || '').trim();
    const lt = $('#liveText');
    if (lt) lt.textContent = ip ? ('🎙️ 듣는 중: "' + ip + '"') : (text || '듣고 있어요…');
    const rs = $('#recStatus'); if (rs) rs.hidden = true;
    if (this.mode === 'answer'){
      if (typeof updateCount === 'function') updateCount();
      /* v1.4.2 — 즉시 실행 경로(테스트 훅 등 immediateCmd=true)만 여기서 바로 인터셉트.
         실시간 SR 결과는 _checkRoomCmdFromSR 이 final=즉시 / interim=250ms 안정화 뒤 실행한다. */
      if (immediateCmd && text){
        const roomCmd = parseRoomVoiceCommand(text);
        if (roomCmd.intent){ this._roomCmd = roomCmd; this.stop('roomcmd'); return; }
      }
    } else if (this.mode === 'job'){
      const st = $('#jobMicStatus'); if (st && !st.hidden) st.textContent = '✍️ 말한 직무가 글로 들어오고 있어요: ' + (text || '…');
    }
  },
  /* v1.4.16 — SpeechRecognition 인스턴스 생성 + 핸들러 연결.
     삼성 인터넷(SR_FRESH_RESTART)은 onend/onerror 가 난 인스턴스를 다시 start 하면 먹통이 되므로
     재시작(_scheduleSrRestart)마다 이 함수로 새 인스턴스를 만든다. */
  _makeSR(langCode){
    const sr = new SpeechRec();
    sr.lang = langCode; sr.continuous = true; sr.interimResults = true; sr.maxAlternatives = SR_MAX_ALT;
    sr.onresult = ev => this._onSRResult(ev);
    /* v1.5.1 — SR 단독 모드 시각 피드백: 인식기가 소리/말소리를 감지하는 즉시 표시하고 마지막 음성 시각을 갱신 */
    sr.onsoundstart = () => { if (this.active && !this.stopping) this.srHeardSound(); };
    sr.onspeechstart = () => { if (this.active && !this.stopping) this.srHeardSpeech(); };
    sr.onsoundend = () => { if (this.active && !this.stopping) this.setPulse('idle'); };
    sr.speechend = () => { if (this.active && !this.stopping) this.setPulse('idle'); };
    sr.onerror = ev => {
      const e = (ev && ev.error) || '';
      /* v1.4.11 — 소음·침묵으로 인식 세션이 스스로 끝나도(no-speech) 공백 없이 곧바로 재개한다 */
      if (e === 'no-speech'){ this.srLastNoSpeech = true; this.srNoSpeech = (this.srNoSpeech || 0) + 1; }
      const keepNote = this.srOnly ? '직접 입력해도 좋아요.' : '녹음과 내 목소리 다시 듣기는 그대로 동작해요 — 직접 입력해도 좋아요.';
      if (e === 'not-allowed' || e === 'service-not-allowed' || e === 'network'){
        this.sttBroken = true;
        if (e === 'not-allowed' || e === 'service-not-allowed'){
          showRecNote('음성 인식 권한이 없어요. 주소창의 자물쇠·마이크 아이콘에서 “허용”으로 바꿔 주세요 — ' + keepNote);
        } else {
          showRecNote(this.srOnly ? '음성 인식 서버에 연결하지 못했어요(오프라인?). 아래 입력칸에 직접 입력하거나 🎤를 다시 눌러 주세요.' : '실시간 자막 서버에 연결하지 못했어요(오프라인?). 녹음·다시 듣기는 그대로 동작해요 — 직접 입력해도 좋아요.');
        }
        /* v1.5.1 — 더 이상 소리도 못 듣는 상태로 noSpeechMs(9초)를 버리지 않는다.
           즉시 녹음을 멈추고 텍스트 입력·원탭 재시도로 전환한다(계속 인지 안 되는 재청취 루프 방지). */
        if (this.active && !this.stopping){ try { this._sttFatal = e; this.stop('sttbroken'); } catch(err){} }
        return;
      }
      if (e === 'aborted' || e === 'audio-capture'){
        /* 다른 인식기와 겹치거나 마이크가 잠시 점유됐을 때 — 300ms 뒤 1~2회 다시 시작 */
        if (this.active && !this.stopping && !this.sttBroken){
          this.srAborts += 1;
          if (this.srAborts <= 2) this._scheduleSrRestart(300);
          else {
            this.sttBroken = true;
            showRecNote('실시간 글 변환이 잠시 멈췄어요. ' + keepNote, 'alert');
          }
        }
      }
    };
    sr.onend = () => {
      if (!this.active || this.stopping || this.sttBroken || !this.sr) return;
      /* v1.5.1 — 삼성 인터넷은 continuous=true 여도 말을 잠깐 쉬거나 구절이 끝나면 onend 가 온다.
         기존에는 이 순간 즉시 제출해서 “1~2초 만에 끊기고 말을 잘 못 알아듣는” 답변이 됐다.
         → 지금까지 받은 말은 srFinal 로 보존하고 인식기를 새로 켜 이어 듣는다(완료는 침묵 타이머가 판단). */
      if (this.srOnly && SR_FRESH_RESTART && (this.speechStarted || this.srFinal || this.srInterim)){
        this.srContEnds = (this.srContEnds || 0) + 1;
        if (this.srContEnds <= SR_CONT_MAX_ENDS){
          try { this.commitInterim(); } catch(e){}
          this.srNextIdx = 0;
          this.srLastNoSpeech = false;
          this.lastVoiceAt = Date.now(); /* 엔진이 끊긴 시각부터 침묵 타이머를 다시 센다 */
          try { this.setPulse('idle'); } catch(e){}
          this._scheduleSrRestart(REC_SR_RESUME_MS);
          return;
        }
      }
      /* SR 단독 모드: 인식이 스스로 끝나면 말을 마친 것으로 보고 자동 완료
         (안드로이드 Chrome은 침묵하면 onend 가 오고, 그때까지 받은 글로 마무리한다.
          final 없이 interim 만 남은 채 onend 가 와도 버리지 않고 승격해 자동 제출한다) */
      if (this.srOnly && (this.speechStarted || this.srFinal || this.srInterim)){
        try { this.commitInterim(); } catch(e){}
        this.stop('silence');
        return;
      }
      /* v1.4.11 — no-speech 는 실패가 아니라 정상 침묵·소음 종료 → 횟수에 세지 않고 40ms 만에 바로 재개 */
      const wasNoSpeech = !!this.srLastNoSpeech;
      this.srLastNoSpeech = false;
      if (wasNoSpeech) this.srErrors = 0;
      else this.srErrors += 1;
      if (this.srErrors > 80) return;
      try { this.commitInterim(); } catch(e){}
      this._scheduleSrRestart(wasNoSpeech ? REC_SR_RESUME_MS : REC_SR_RESTART_MS);
    };
    return sr;
  },
  async start(mode, opt){
    if (this.active){ this.stop('tap'); return; }
    if (this.starting) return;
    /* v1.6.1 — 단일 마이크 통합: 면접실 답변 마이크가 켜지면 플로팅 부엉이의 1회 듣기·백그라운드 듣기를 먼저 내린다 */
    try { if (typeof robotOneShotActive !== 'undefined' && robotOneShotActive) stopRobotOneShot(true); } catch(e){}
    try { if (typeof robotSRRunning !== 'undefined' && robotSRRunning) stopRobotSR(); } catch(e){}
    /* v1.4.9 — 스마트 바지인 감시 스트림이 마이크를 잡고 있으면 즉시 놓아 SpeechRecognition 이 바로 쓸 수 있게 */
    try { if (typeof SmartBarge !== 'undefined') SmartBarge.disarm(); } catch(e){}
    const wantMode = mode || 'answer';
    /* 직무 입력은 오디오 저장이 필요 없으므로 SpeechRecognition 단독 실행(getUserMedia 사용 안 함).
       안드로이드 답변 입력은 getUserMedia 와 SpeechRecognition 의 마이크 독점 충돌을 피하려
       SpeechRecognition 단독(실시간 글 변환 우선) 모드로 실행한다. */
    /* v1.5.1 — 서버 STT(OpenAI Whisper · Cloudflare Worker /v1/stt/transcribe)가 켜져 있으면
       브라우저 SpeechRecognition 대신 녹음(MediaRecorder·음량 미터) → 서버 변환으로 동작한다.
       (서버 미연결·규칙 엔진 모드에서는 기존과 100% 동일하게 동작) */
    let serverStt = false;
    try { serverStt = !!(wantMode === 'answer' && REC_SUPPORTED && window.V15 && typeof V15.canUseSTTServer === 'function' && V15.canUseSTTServer()); } catch(e){}
    this.serverStt = serverStt;
    const srOnly = serverStt ? false : ((wantMode === 'job') ? !!SpeechRec : (wantMode === 'answer' && SR_ONLY_ANDROID));
    if (wantMode === 'job' && !SpeechRec){
      const why = NO_SPEECH_ROBOT_MSG;
      showRecNote(why, 'alert'); toast(why);
      if (Flow.state === 'listening') Flow.onListenFailed();
      return;
    }
    if (!srOnly && !REC_SUPPORTED){
      const m = '이 브라우저는 마이크 녹음을 지원하지 않아요. Chrome · Safari 최신 버전에서 열어 주세요.';
      showRecNote(m); toast(m); if (Flow.state === 'listening') Flow.onListenFailed(); return;
    }
    if (!window.isSecureContext){
      const m = '마이크는 HTTPS 주소(또는 localhost)에서만 켤 수 있어요. 배포는 꼭 https:// 로 해 주세요.';
      showRecNote(m); toast(m); if (Flow.state === 'listening') Flow.onListenFailed(); return;
    }
    this.mode = wantMode;
    this.srOnly = srOnly;
    this.finalizing = false; this.cancelNext = false;
    this.starting = true;
    /* v1.6.2 — 단일 마이크 오디오 락: 답변 인식기가 마이크를 잡으면 다른 인식기·코치 마이크를 내린다 */
    try { if (typeof MicLock !== 'undefined') MicLock.acquire('room'); } catch(e){}
    /* 안드로이드 Chrome은 SpeechRecognition을 동시에 1개만 허용한다.
       AI 비서(로봇)의 인식기가 살아 있으면 먼저 완전히 내리고 잠시 기다린 뒤 답변 인식기를 켠다. */
    try { if (robotOneShotActive) stopRobotOneShot(true); } catch(e){}
    if (robotSRRunning){
      try { stopRobotSR(); } catch(e){}
      await new Promise(r => setTimeout(r, 280));
    }
    /* v1.4.4 — Barge-in 감시 인식기가 살아 있으면 먼저 내리고(안드로이드 인식기 1개 제한) 잠시 뒤 켠다 */
    try {
      const hadBarge = BargeIn.stop();
      clearTimeout(BargeIn.stopDelay); BargeIn.stopDelay = null;
      /* v1.4.5 — 말 끊기 직후(fast)에는 200ms→40ms 로 대기를 줄여 즉시 듣기 시작 */
      if (hadBarge) await new Promise(r => setTimeout(r, (opt && opt.fast) ? 40 : 200));
    } catch(e){}
    if (this.cancelNext){ this.cancelNext = false; this.starting = false; return; }
    /* v1.4.16 — SmartBarge(getUserMedia) 해제 직후 같은 틱에 SpeechRecognition 을 켜면 안드로이드·삼성 인터넷에서
       마이크 독점 충돌(무음 0자 · audio-capture · aborted)이 난다.
       → 트랙 stop · AudioContext close 뒤 쿨다운이 끝난 다음에 SpeechRecognition 을 시작한다. */
    try {
      if (typeof SmartBarge !== 'undefined' && SmartBarge.micFreeDelay && SmartBarge.micFreeDelay() > 0){
        await SmartBarge.whenMicFree();
        if (this.cancelNext){ this.cancelNext = false; this.starting = false; return; }
      }
    } catch(e){}
    this.chunks = []; this.mr = null; this.stream = null; this.audioCtx = null; this.analyser = null; this.srcNode = null; this.buf = null;
    if (!srOnly){
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      } catch(err){
        const n = (err && err.name) || '';
        let why = '마이크를 켤 수 없어요.';
        if (n === 'NotAllowedError' || n === 'SecurityError') why = '마이크 권한이 필요해요. 주소창의 자물쇠·마이크 아이콘에서 “허용”으로 바꿔 주세요.';
        else if (n === 'NotFoundError' || n === 'DevicesNotFoundError') why = '마이크 장치를 찾지 못했어요.';
        else if (n === 'NotReadableError') why = '다른 앱이 마이크를 쓰고 있어요. 잠시 후 다시 눌러 주세요.';
        this.starting = false;
        showRecNote(why); toast(why);
        if (Flow.state === 'listening') Flow.onListenFailed();
        try { syncRobotListen(); } catch(e){}
        return;
      }
      if (this.cancelNext){
        /* 시작(await) 도중 취소 요청이 오면 마이크를 바로 닫고 끝낸다 */
        this.cancelNext = false; this.starting = false;
        try { if (this.stream) this.stream.getTracks().forEach(t => { try { t.stop(); } catch(e){} }); } catch(e){}
        this.stream = null;
        return;
      }
      /* MediaRecorder — 내 목소리 저장용 */
      this.chunks = [];
      try {
        const cands = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
        let mime = '';
        if (window.MediaRecorder && MediaRecorder.isTypeSupported){ for (const c of cands){ if (MediaRecorder.isTypeSupported(c)){ mime = c; break; } } }
        this.mime = mime;
        this.mr = mime ? new MediaRecorder(this.stream, { mimeType: mime }) : new MediaRecorder(this.stream);
      } catch(e){
        try { this.mr = new MediaRecorder(this.stream); } catch(_){ this.mr = null; }
      }
      if (this.mr){
        this.mr.ondataavailable = ev => { if (ev.data && ev.data.size) this.chunks.push(ev.data); };
        this.mr.onstop = () => this._onMrStop();
        try { this.mr.start(250); } catch(e){ try { this.mr.start(); } catch(_){} }
      }
      /* 음량 분석 — 침묵 감지 + 레벨 미터 */
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC){
          this.audioCtx = new AC();
          this.srcNode = this.audioCtx.createMediaStreamSource(this.stream);
          this.analyser = this.audioCtx.createAnalyser();
          this.analyser.fftSize = 1024; this.analyser.smoothingTimeConstant = 0.55;
          this.srcNode.connect(this.analyser);
          this.buf = new Uint8Array(this.analyser.fftSize);
          if (this.audioCtx.state === 'suspended'){ try { this.audioCtx.resume(); } catch(e){} }
        }
      } catch(e){ this.analyser = null; }
    }
    /* SpeechRecognition — 실시간 자막 (SR 단독 모드에서는 이것만 켠다) */
    this.srFinal = ''; this.srInterim = ''; this.srNextIdx = 0; this.srErrors = 0; this.srAborts = 0; this.srNoSpeech = 0; this.srLastNoSpeech = false; this.sttBroken = false;
    this.srContEnds = 0; this._sttFatal = ''; this._sttBlob = null; this.lastSoundAt = 0;
    this.srAltFinal = ''; this.srAltInterim = '';
    clearTimeout(this.srRetryTimer); this.srRetryTimer = null;
    this.baseText = this.mode === 'answer' && $('#ansInput') ? $('#ansInput').value.trim() : '';
    /* v1.4.5 — 말 끊기(barge-in)로 캡처한 첫 부분을 답변 시드로 이어받는다 (첫 음절을 놓치지 않는다) */
    const seedText = (opt && opt.seed && this.mode === 'answer') ? String(opt.seed).trim() : '';
    if (seedText){
      /* v1.4.5 — 미리보기 전환(resumeAnsweringFromPreview)에서 이미 답변창에 시드가 들어가 있어도 중복되지 않게 */
      const bt = String(this.baseText || '').trim();
      if (!bt) this.baseText = seedText;
      else if (bt.indexOf(seedText) < 0 && seedText.indexOf(bt) < 0) this.baseText = bt + ' ' + seedText;
      const taSeed = $('#ansInput'); if (taSeed) taSeed.value = this.baseText;
      try { updateCount(); } catch(e){}
    }
    if (SpeechRec && !this.serverStt){
      try {
        const langCode = (this.mode === 'job' ? interviewLang : ai.lang) === 'en' ? 'en-US' : 'ko-KR';
        this.srLang = langCode;
        this.sr = this._makeSR(langCode);
        this.sr.start();
        /* v1.4.13 — 바지인 컷 → SpeechRecognition 시작까지의 핸드오프 지연 계측(ms) */
        if (opt && opt.barge && typeof SmartBarge !== 'undefined' && SmartBarge.fireAt){
          this.bargeHandoffMs = Date.now() - SmartBarge.fireAt;
        }
      } catch(e){ this.sr = null; }
    } else if (!this.serverStt){
      showRecNote(NO_SPEECH_MSG, 'alert');
    }

    this.active = true; this.stopping = false; this.starting = false;
    this.startedAt = Date.now(); this.lastVoiceAt = 0; this.speechStarted = false; this.level = 0;
    this.stopReason = '';
    this._clearRoomCmd();
    this.setUI(true);
    syncRobotListen();
    /* v1.4.5 — 시드가 있으면 이미 말이 시작된 것으로 보고(침묵 1.2~1.8초 뒤 자동 마무리) 화면에 바로 표시 */
    if (seedText){
      this.speechStarted = true; this.lastVoiceAt = Date.now();
      try { this.applyTranscript(); } catch(e){}
    }
    this.timer = setInterval(() => this.poll(), 100);
  },
  _scheduleSrRestart(delay){
    if (!this.active || this.stopping || this.sttBroken || !this.sr) return;
    if (this.srRetryTimer) return;
    const srRef = this.sr;
    this.srRetryTimer = setTimeout(() => {
      this.srRetryTimer = null;
      if (!this.active || this.stopping || this.sttBroken) return;
      if (!SR_FRESH_RESTART && this.sr !== srRef) return;
      try { this.commitInterim(); } catch(e){}
      this.srNextIdx = 0; /* 새 인식 세션은 결과 인덱스가 0부터 다시 시작한다 */
      try {
        /* v1.4.16 — 삼성 인터넷: 끝난 인스턴스를 재사용하지 않고 새 인스턴스로 재시작 */
        if (SR_FRESH_RESTART){
          try { srRef.onresult = null; srRef.onend = null; srRef.onerror = null; srRef.stop(); } catch(e){}
          this.sr = this._makeSR(this.srLang || 'ko-KR');
        }
        this.sr.start();
      } catch(e){
        /* v1.4.11 — 인식기 종료 직후 start 가 잠시 거부돼도 끊기지 않고 곧바로 다시 붙인다 */
        try { this._scheduleSrRestart(50); } catch(_){}
      }
    }, delay);
  },
  stop(reason){
    if (!this.active || this.stopping) return;
    this.stopping = true;
    this.stopReason = reason || 'tap';
    this._clearRoomCmd();
    /* 마지막 어절이 interim 에만 남아 있어도 버리지 않고 답변 텍스트로 승격한다 */
    if (this.mode === 'answer' && reason !== 'cancel' && reason !== 'pause' && reason !== 'stop'){
      try { this.commitInterim(); } catch(e){}
    }
    clearTimeout(this.srRetryTimer); this.srRetryTimer = null;
    try { if (this.sr){ this.sr.onend = null; this.sr.onerror = null; this.sr.stop(); } } catch(e){}
    try {
      if (this.mr && this.mr.state !== 'inactive') this.mr.stop();
      else this._onMrStop();
    } catch(e){ this._onMrStop(); }
    clearInterval(this.timer); this.timer = null;
  },
  cancel(){
    if (!this.active){ if (this.starting) this.cancelNext = true; return; }
    this.cancelNext = true;
    this.stop('cancel');
  },
  _onMrStop(){
    if (this.finalizing) return;
    this.finalizing = true;
    const durMs = Date.now() - this.startedAt;
    const reason = this.cancelNext ? 'cancel' : this.stopReason;
    if (this.mode === 'answer' && reason !== 'cancel'){
      try {
        if (this.chunks && this.chunks.length){
          const blob = new Blob(this.chunks, { type: this.mime || 'audio/webm' });
          if (blob.size > 0){
            if (this.lastUrl){ try { URL.revokeObjectURL(this.lastUrl); } catch(e){} }
            this.lastUrl = URL.createObjectURL(blob);
            this.lastSec = Math.max(1, Math.round(durMs / 1000));
            this.fresh = true;
            if (this.serverStt) this._sttBlob = blob;
          }
        }
      } catch(e){}
    }
    this.chunks = [];
    try { if (this.stream) this.stream.getTracks().forEach(t => { try { t.stop(); } catch(e){} }); } catch(e){}
    try { if (this.audioCtx && this.audioCtx.close) this.audioCtx.close(); } catch(e){}
    this.stream = null; this.mr = null; this.sr = null; this.audioCtx = null; this.analyser = null; this.srcNode = null;
    this.active = false; this.starting = false; this.stopping = false; this.cancelNext = false; this.level = 0;
    clearTimeout(this.srRetryTimer); this.srRetryTimer = null;
    this.setUI(false);
    try { if (typeof MicLock !== 'undefined') MicLock.release('room'); } catch(e){}
    try { if (typeof pikiAnswerBubble === 'function') pikiAnswerBubble(false); } catch(e){}
    syncRobotListen();
    /* v1.5.1 — 서버 STT(Whisper) 모드: 녹음한 답변 오디오를 서버로 보내 글로 변환한 뒤 제출 흐름으로 */
    if (this.mode === 'answer' && this.serverStt && this._sttBlob && reason !== 'cancel'){
      const blob = this._sttBlob; this._sttBlob = null;
      const stopReason = reason;
      try { Flow._clear(); } catch(e){}
      Flow.state = 'coaching';
      setFlowStrip('coaching', '☁️ 음성을 글로 옮기고 있어요…');
      let pr = null;
      try { pr = window.V15.transcribeAudio(blob, durMs / 1000, ai.lang); } catch(e){ pr = null; }
      Promise.resolve(pr || { ok: false }).then(r => {
        if (r && r.ok && r.data && r.data.text){
          const ta = $('#ansInput');
          if (ta){ const prev = String(ta.value || '').trim(); ta.value = (prev ? prev + ' ' : '') + String(r.data.text).trim(); }
          try { updateCount(); } catch(e){}
          sttFailStreak = 0;
          onAnswerRecordingDone({ reason: stopReason, durMs, viaServerStt: true });
        } else {
          sttFailStreak += 1;
          showRecNote('서버 음성인식으로 옮기지 못했어요 — 아래 입력칸에 직접 입력하거나 🎤를 다시 눌러 주세요.', 'alert');
          Flow.state = 'idle';
          setFlowStrip('idle', '✍️ 직접 입력으로 전환 — 입력칸에 답을 적고 [답변 제출]을 눌러 주세요');
          setRobotMood('idle');
          try { $('#ansInput').focus({ preventScroll: true }); } catch(e){}
        }
      });
      return;
    }
    if (this.mode === 'answer') onAnswerRecordingDone({ reason, durMs });
    else onJobDictationDone({ reason });
  },
  setUI(recording){
    if (this.mode === 'answer'){
      const btn = $('#btnMic'); if (btn) btn.setAttribute('aria-pressed', String(recording));
      const t = $('#btnMicTitle'); if (t) t.textContent = recording ? '듣는 중… 탭하면 완료' : '누르고 말하기';
      const sub = $('#btnMicSub');
      if (sub) sub.textContent = recording
        ? (this.srOnly ? '말을 멈추면 자동으로 마무리돼요 · 실시간 글 변환 모드' : '말을 멈추면 자동으로 마무리돼요')
        : (this.srOnly ? '빨간 버튼 한 번 — 말하면 글이 돼요 (안드로이드: 실시간 글 변환 우선 모드)' : '빨간 버튼 한 번 — 말하면 글로 바뀌고 내 목소리도 녹음돼요');
      const cap = $('#liveCaption'); if (cap) cap.hidden = !recording;
      const lt = $('#liveText');
      if (lt){ if (recording) lt.textContent = '듣고 있어요… 말씀해 주세요'; else lt.textContent = ''; }
      /* v1.4.18 — 녹음이 끝나면 자막 글도 비워 잔여 텍스트가 남지 않게 한다 */
      /* v1.4.8 — #recStatus 상태 줄은 더 이상 따로 띄우지 않는다(자막 바 하나로 통일 — 중복 제거) */
      const rs = $('#recStatus'); if (rs) rs.hidden = true;
      const timer = $('#recTimer'); if (timer){ timer.hidden = !recording; if (recording) timer.textContent = '● 0:00'; }
      const lv = $('#micLevel'); if (lv){ lv.hidden = !recording || !!this.srOnly; if (recording) lv.style.setProperty('--lv', '0'); }
      /* v1.5.1 — SR 단독 모드(안드로이드·삼성 인터넷)에서는 음량 미터 대신 SR 활동 펄스(#srPulse)를 보여준다 */
      try { this.setPulse('idle'); } catch(e){}
      micArmed = recording;
    } else {
      const btn = $('#btnJobMic'); if (btn) btn.setAttribute('aria-pressed', String(recording));
      const jt = $('#btnJobMicTitle'); if (jt) jt.textContent = recording ? '듣는 중… 탭하면 완료' : '🎙️ 내 경력을 직접 말로 하세요';
      const js = $('#btnJobMicSub'); if (js) js.textContent = recording ? '직무·경력을 말해 보세요 (예: “마케팅 5년차, 퍼포먼스 경험 있어요”)' : '“마케팅 5년차, 퍼포먼스·브랜드 경험 있어요”처럼 말해 보세요 — 직무명만 말해도 바로 시작!';
      const jst = $('#jobMicStatus'); if (jst){ jst.hidden = !recording; if (recording) jst.textContent = '🎙️ 듣고 있어요… 직무·경력을 말해 보세요'; }
    }
  }
};

const NO_SPEECH_MSG = '실시간 글 변환은 Chrome 브라우저에서 열면 바로 돼요 (현재 브라우저에서도 녹음·다시 듣기는 가능)';
const NO_SPEECH_ROBOT_MSG = '삼성 인터넷 등에서는 음성 인식이 안 돼요. 오른쪽 위 ⋮ → Chrome에서 열기를 눌러 주세요!';
/* AI 비서 말풍선 onerror 코드 → 친절한 한국어 안내 */
const ROBOT_SR_ERROR_TEXT = {
  denied: '마이크 권한이 없어서 음성 명령을 듣지 못했어요. 주소창의 마이크·자물쇠 아이콘에서 “허용”으로 바꾼 뒤 로봇을 다시 탭해 주세요.',
  unavailable: '마이크를 켤 수 없었어요. 다른 앱이 마이크를 쓰고 있는지 확인한 뒤 로봇을 다시 탭해 주세요.',
  offline: '음성 인식 서버에 연결하지 못했어요. 인터넷 연결을 확인하거나 오른쪽 위 ⋮ → Chrome에서 다시 시도해 주세요.',
  lang: '이 기기에서는 지금 선택한 언어의 음성 인식을 지원하지 않아요. ⚙️ 설정에서 명령을 골라 주세요.',
  aborted: '음성 인식이 중간에 끊겼어요. 다시 탭해서 말 걸어 주세요.',
  interrupted: '음성 인식이 잠시 멈췄어요. 다시 탭해서 말 걸어 주세요.',
  nospeech: '아직 말씀이 안 들렸어요. 다시 탭해서 편하게 말 걸어 주시거나 ⚙️ 설정에서 골라 주세요.'
};
function showRecNote(msg, kind){
  const st = $('#micStatus');
  if (st){ st.textContent = msg; st.hidden = false; if (kind !== undefined) st.classList.toggle('is-alert', kind === 'alert'); }
  const jst = $('#jobMicStatus');
  if (jst && !$('#aiHome').hidden){ jst.textContent = msg; jst.hidden = false; if (kind !== undefined) jst.classList.toggle('is-alert', kind === 'alert'); }
}
/* SpeechRecognition을 지원하지 않는 브라우저(예: 안드로이드 삼성 인터넷)에서 녹음 버튼 바로 위에 안내를 고정 표시 */
function refreshSpeechRecNotice(){
  if (SpeechRec) return;
  const room = $('#aiRoom');
  if (room && !room.hidden){
    const st = $('#micStatus');
    if (st){ st.textContent = NO_SPEECH_MSG; st.hidden = false; st.classList.add('is-alert'); }
  }
  const home = $('#aiHome');
  if (home && !home.hidden){
    const jst = $('#jobMicStatus');
    if (jst){ jst.textContent = NO_SPEECH_MSG; jst.hidden = false; jst.classList.add('is-alert'); }
  }
}
function recResetDraft(){
  Rec.fresh = false;
  const st = $('#micStatus'); if (st){ st.hidden = true; st.classList.remove('is-alert'); }
  const cap = $('#liveCaption'); if (cap) cap.hidden = true;
  const rs = $('#recStatus'); if (rs) rs.hidden = true;
  const timer = $('#recTimer'); if (timer) timer.hidden = true;
  const lv = $('#micLevel'); if (lv) lv.hidden = true;
  Rec.setUI(false);
  try { refreshSpeechRecNotice(); } catch(e){}
}
function takeAnswerAudioUrl(){ if (Rec.fresh && Rec.lastUrl){ Rec.fresh = false; return Rec.lastUrl; } return null; }
function takeAnswerAudioSec(){ return Rec.lastSec || null; }

/* ── ② 내 답변 다시 듣기 ── */
function setAnsAudioBtn(btn, playing){
  if (!btn) return;
  btn.setAttribute('aria-pressed', String(playing));
  const lab = btn.querySelector('.aa-label');
  if (lab) lab.textContent = playing ? '내 답변 정지' : (btn.dataset.audioLabel || '내 답변 다시 듣기');
  const ico = btn.querySelector('.aa-ico'); if (ico) ico.textContent = playing ? '⏸' : '🔊';
}
function toggleAnswerAudio(btn){
  if (!btn) return;
  if (!btn.dataset.audioLabel){ const l = btn.querySelector('.aa-label'); btn.dataset.audioLabel = l ? l.textContent : '내 답변 다시 듣기'; }
  let url = btn.dataset.answerSrc || '';
  if (!url && btn.dataset.answerAudio != null){
    const r = ai.answers[Number(btn.dataset.answerAudio)];
    url = (r && r.audioUrl) || '';
  }
  if (!url){ toast('이 답변에는 녹음된 음성이 없어요. 🎤 버튼으로 말해서 답하면 내 목소리를 다시 들을 수 있어요.'); return; }
  if (!ansAudioEl) ansAudioEl = new Audio();
  if (ansAudioBtn === btn && !ansAudioEl.paused){ ansAudioEl.pause(); setAnsAudioBtn(btn, false); ansAudioBtn = null; return; }
  if (ansAudioBtn && ansAudioBtn !== btn) setAnsAudioBtn(ansAudioBtn, false);
  try { $('#qAudio').pause(); } catch(e){}
  stopModelAudio(); TTS.cancel();
  try {
    ansAudioEl.src = url; ansAudioEl.currentTime = 0;
    ansAudioBtn = btn; setAnsAudioBtn(btn, true);
    ansAudioEl.onended = () => { if (ansAudioBtn === btn){ setAnsAudioBtn(btn, false); ansAudioBtn = null; } };
    ansAudioEl.onerror = () => { setAnsAudioBtn(btn, false); ansAudioBtn = null; toast('내 답변 음성을 재생하지 못했어요.'); };
    const pr = ansAudioEl.play();
    if (pr && pr.catch) pr.catch(() => { setAnsAudioBtn(btn, false); ansAudioBtn = null; });
  } catch(e){ setAnsAudioBtn(btn, false); ansAudioBtn = null; }
}

/* ── ③ 핸즈프리 자동 진행 상태 머신 ── */
const FLOW_TEXT = {
  idle: '🎤 버튼을 눌러 말하거나 직접 입력해도 돼요',
  question: '🔊 질문을 듣고 있어요 — 끝나면 마이크가 저절로 켜져요',
  listening: '🎙️ 답변을 듣고 있어요 — 말을 멈추면 자동으로 마쳐요',
  coaching: '💬 실시간 코칭 — 곧 다음 질문으로 넘어가요',
  paused: '⏸ 잠깐 멈췄어요 — “계속”이라고 말하거나 🤖를 탭하세요'
};
function setFlowStrip(state, text){
  const strip = $('#flowStrip'), t = $('#flowText');
  if (!strip) return;
  if (state) strip.dataset.state = state;
  if (t) t.textContent = text || FLOW_TEXT[state] || '';
}
function setFlowStripText(text){ setFlowStrip(null, text); }

const Flow = {
  state: 'idle', paused: false, retries: 0, timers: [],
  _clear(){ this.timers.forEach(t => clearTimeout(t)); this.timers = []; },
  _later(fn, ms){ const t = setTimeout(fn, ms); this.timers.push(t); return t; },
  setState(s){ this.state = s; setFlowStrip(s); },

  reset(){
    this._clear(); this.paused = false; this.retries = 0; this.state = 'idle';
    ai.preview = false; roomGuideResume = false;
    if (Rec.active) Rec.cancel();
    TTS.cancel();
    try { $('#qAudio').pause(); } catch(e){}
    if (ansAudioEl){ try { ansAudioEl.pause(); } catch(e){} if (ansAudioBtn){ setAnsAudioBtn(ansAudioBtn, false); ansAudioBtn = null; } }
    setFlowStrip('idle');
    setRobotMood(robotListenOn && robotCanListen() ? 'listening' : 'idle');
  },
  begin(){
    this._clear(); this.paused = false; this.retries = 0;
    this.onQuestionShown();
  },
  onQuestionShown(){
    this._clear();
    if (ai.phase !== 'answering') return;
    this.retries = 0;
    this.state = 'question';
    if (!handsFree || this.paused){ setFlowStrip('idle', '✋ 수동 모드 — 🎤 버튼을 눌러 답해 보세요'); setRobotMood('idle'); return; }
    setFlowStrip('question');
    const go = () => { if (this.state === 'question' && handsFree && !this.paused && ai.phase === 'answering') this.startListening(); };
    if (!curAudioSrc && ai.currentMain){
      /* 4번째 질문 이후(확장 질문 풀)는 녹음 파일이 없으므로 임원 목소리 TTS로 읽어 준다 */
      setRobotMood('speaking');
      TTS.speak(ai.currentMain, { lang: ai.lang, gender: voiceGender, force: !audioMuted }).then(() => {
        /* v1.4.4 — 다른 TTS(새 질문 등)가 이미 말을 시작했거나 barge-in 으로 끊긴 경우에는 시작하지 않는다 */
        if (TTS.speaking) return;
        if (this.state === 'question' && handsFree && !this.paused && ai.phase === 'answering') this.startListening();
        else if (this.state !== 'listening') setRobotMood('idle');
      });
      return;
    }
    if (audioMuted || !curAudioSrc) this._later(go, 900);
    else {
      /* 질문 음성 ended 이벤트가 안 올 때의 안전장치 — 실제 길이 + 여유(모르면 16초) */
      let wait = 16000;
      try {
        const a = $('#qAudio');
        if (a && a.getAttribute('src') === curAudioSrc && isFinite(a.duration) && a.duration > 0){
          wait = Math.max(4000, Math.min(30000, Math.round(a.duration * 1000) + 2500));
        }
      } catch(e){}
      this._later(go, wait);
    }
  },
  onQuestionAudioEnd(){
    if (this.state !== 'question' || !handsFree || this.paused || ai.phase !== 'answering') return;
    this._clear();
    this._later(() => { if (this.state === 'question' && handsFree && !this.paused && ai.phase === 'answering') this.startListening(); }, FLOW_DELAYS.listenMs);
  },
  onQuestionAudioBlocked(){
    if (this.state !== 'question' || !handsFree || this.paused) return;
    toast('질문 소리가 자동 재생되지 않았어요. 화면 한 번 탭하거나 “🔊 질문 음성 듣기”를 눌러 주세요.');
    this._clear();
    this._later(() => { if (this.state === 'question' && handsFree && !this.paused && ai.phase === 'answering') this.startListening(); }, 900);
  },
  startListening(){
    if (!(handsFree && !this.paused)) return;
    if (ai.phase !== 'answering') return;
    this._clear();
    this.state = 'listening';
    setFlowStrip('listening');
    setRobotMood('answering');
    try { pikiAnswerBubble(true); } catch(e){}
    Rec.start('answer');
  },
  onListenFailed(){
    this._clear();
    this.state = 'idle';
    setFlowStrip('idle', '🎤 버튼을 눌러 말하거나 직접 입력해 주세요');
    setRobotMood('idle');
  },
  pause(){
    if (!(ai.phase === 'answering' || ai.phase === 'coaching')){ Robot.say('지금은 멈출 면접이 없어요.'); return; }
    this.paused = true;
    this._clear(); TTS.cancel();
    if (Rec.active) Rec.cancel();
    try { $('#qAudio').pause(); } catch(e){}
    stopModelAudio();
    this.state = 'paused';
    setFlowStrip('paused');
    setRobotMood('paused');
    Robot.say('잠깐 멈췄어요. 이어서 하려면 “계속”, 그만하려면 “그만”이라고 말해 주세요.', { speak: true });
  },
  /* v1.6.1 — “그만·멈춰·스톱·잠깐·쉬자” 또는 무음/빈 입력 → 마이크 즉시 종료 + 조용히 대기.
     TTS 안내 없이 조용히 멈추고, 억지 채점·다음 질문 이동은 절대 하지 않는다. */
  quietPause(){
    this._clear();
    try { TTS.cancel(); } catch(e){}
    if (Rec.active) { try { Rec.cancel(); } catch(e){} }
    try { if (typeof stopModelAudio === 'function') stopModelAudio(); } catch(e){}
    try { $('#qAudio').pause(); } catch(e){}
    this.paused = true;
    this.state = 'paused';
    const en = ai.lang === 'en';
    setFlowStrip('paused', en ? '⏸ Paused quietly — tap 🎤 or say “continue” when you are ready. (no scoring, no auto-advance)' : '⏸ 잠시 멈췄어요 — 조용히 기다릴게요. 준비되면 🎤를 누르거나 “계속”이라고 말씀해 주세요. (채점·다음 질문 이동 없음)');
    setRobotMood('paused');
    try { syncRobotListen(); } catch(e){} /* v1.6.2 — 면접실에서는 상시 피키가 “명령 대기”로 듣는다(배지 복원) */
    try { toast(en ? '⏸ Stopped — waiting quietly.' : '⏸ 멈췄어요 — 조용히 기다릴게요.'); } catch(e){}
  },
  resume(){
    if (!this.paused){
      if (ai.phase === 'answering' && this.state === 'idle') this.onQuestionShown();
      return;
    }
    this.paused = false; setRobotMood('idle');
    Robot.say('계속할게요.', { speak: robotVoiceTurn });
    if (ai.phase === 'answering'){
      playQuestionAudio();
      this.onQuestionShown();
      if (audioMuted && handsFree) this.startListening();
    } else if (ai.phase === 'coaching' && handsFree && ai.pendingNext){
      goNext();
    }
  },
  stopInterview(){
    this._clear(); TTS.cancel(); clearCoachTimer();
    try { stopDeepTimer(); } catch(e){}
    if (Rec.active) Rec.cancel();
    try { $('#qAudio').pause(); } catch(e){}
    stopModelAudio();
    ai.preview = false;
    const had = ai.answers && ai.answers.length > 0;
    this.paused = false;
    if (had){
      ai.busy = false;
      Robot.say('알겠어요. 면접을 마무리하고 리포트를 만들게요.', { speak: robotVoiceTurn });
      finishInterview();
    } else {
      Robot.say('알겠어요. 면접을 종료했어요.', { speak: robotVoiceTurn });
      try { if (window.PICK_LIVE && PICK_LIVE.onInterviewEnd) PICK_LIVE.onInterviewEnd('stop'); } catch(e){}
      this.reset();
      showAIView('home');
    }
  }
};

function onAnswerRecordingDone(res){
  const ta = $('#ansInput');
  const text = ta ? ta.value.trim() : '';
  if (res.reason === 'cancel'){ if (Rec._roomCmd) Rec._roomCmd = null; return; }
  /* v1.5.1 — 음성인식 서버 연결 실패(network)·권한 차단 등 치명 오류:
     9초 무음 대기·자동 재청취 루프 대신 즉시 직접 입력으로 전환한다(원탭 재시도는 🎤). */
  if (res.reason === 'sttbroken'){
    sttFailStreak = (sttFailStreak || 0) + 1;
    const en = ai.lang === 'en';
    let msg = en ? 'Voice recognition is not connecting. Type your answer below, or tap 🎤 to try again.'
      : '음성인식이 연결되지 않았어요. 아래 입력칸에 직접 입력하시거나, 🎤를 다시 누르면 다시 시도해요.';
    if ((sttFailStreak || 0) >= STT_FAIL_LIMIT) msg = en ? 'Voice recognition keeps failing to connect. Typing is faster now — or try Chrome.' : '음성인식 연결이 계속 어려워요. 지금은 직접 입력이 더 빨라요 — Chrome 브라우저에서 열면 인식이 더 안정적이에요.';
    showRecNote(msg, 'alert');
    try { toast('✍️ ' + (en ? 'Switch to typing.' : '직접 입력으로 전환했어요.')); } catch(e){}
    Flow._clear(); Flow.state = 'idle';
    setFlowStrip('idle', '✍️ ' + msg);
    setRobotMood('idle');
    try { if (ta){ ta.focus({ preventScroll: true }); ta.scrollIntoView({ behavior: 'smooth', block: 'center' }); } } catch(e){}
    return;
  }
  /* v1.4.1 — 답변으로 제출하기 전에 실시간 음성 명령을 최우선 인터셉트 (final·승격 텍스트 포함) */
  if (res.reason === 'roomcmd'){
    const rc = Rec._roomCmd || parseRoomVoiceCommand(text);
    Rec._roomCmd = null;
    if (ta) ta.value = '';
    try { updateCount(); } catch(e){}
    if (rc && rc.intent && executeRoomVoiceCommand(rc, 'room-voice')) return;
    if (ta) ta.value = text; /* 명령이 아니었다면 원래 텍스트를 되돌려 일반 흐름으로 */
  } else if (text && interceptRoomVoiceCommand(text, 'room-voice')){
    if (ta) ta.value = '';
    try { updateCount(); } catch(e){}
    return;
  }
  if (res.reason === 'pause'){ Flow.pause(); return; }
  if (res.reason === 'stop'){ Flow.stopInterview(); return; }
  /* v1.4.5 — 한국어 면접 중 영어로 말하면 자동으로 영어 인터뷰 모드로 전환해 그 답변을 이어간다 */
  if (ai.lang !== 'en' && ai.phase === 'answering' && !ai.preview && text && res.reason !== 'cancel' && isEnglishUtterance(text)){
    switchRoomLang('en');
    const taEn = $('#ansInput'); if (taEn) taEn.value = text;
    try { updateCount(); } catch(e){}
    Flow.retries = 0;
    submitAnswer();
    return;
  }
  /* v1.4.1 — 모범답안·코칭 미리보기 상태에서 사용자의 다음 말/선택 처리 */
  if (ai.preview && ai.phase === 'coaching'){
    if (text){
      if (text.length <= 24 && /(다시|직접|답|풀어|시도|해\s*볼게|네|응|try|myself|answer|yes)/i.test(text)) return resumeAnsweringFromPreview();
      if (text.length >= 5) return acceptAnswerFromPreview(text);
      return resumeAnsweringFromPreview();
    }
    if (handsFree && !Flow.paused){
      Flow.state = 'idle';
      const en = ai.lang === 'en';
      const waitMsg = en ? 'Say “next question” or tap 🎤 to answer yourself.' : '“다음 질문”이라고 말하거나 🎤를 눌러 직접 답해 보세요.';
      setFlowStrip('idle', '📖 ' + waitMsg);
      setRobotMood('idle');
    }
    return;
  }
  if (res.reason === 'tap'){
    if (handsFree && !Flow.paused && ai.phase === 'answering'){
      if (text.length >= 5){ submitAnswer(); }
      else {
        /* v1.6.1 — 너무 짧은 발화: 자동 재청취 없이 마이크 종료 + 조용히 대기 (채점·다음 질문 0건) */
        Flow._clear(); Flow.state = 'idle';
        toast('답변이 너무 짧아요. 준비되면 🎤를 누르거나 “계속”이라고 말씀해 주세요.');
        setRobotMood('idle');
      }
    } else { setFlowStrip('idle'); setRobotMood('idle'); }
    return;
  }
  /* silence · nospeech · max — v1.6.1: 말이 없으면 마이크를 즉시 멈추고 조용히 기다린다 (억지 채점·자동 재청취·다음 질문 이동 0건) */
  if (text.length >= 5){
    if (handsFree && !Flow.paused && ai.phase === 'answering') submitAnswer();
    else { setFlowStrip('idle'); setRobotMood('idle'); }
  } else if (ai.phase === 'answering'){
    Flow._clear(); Flow.state = 'idle';
    if (Rec.active) { try { Rec.cancel(); } catch(e){} }
    const quietMsg = ai.lang === 'en'
      ? '🔇 Quiet — mic off, waiting. Tap 🎤 or say “continue” when ready. (no scoring, no auto-advance)'
      : '🔇 조용히 기다릴게요 — 말씀하실 준비가 되면 🎤를 누르거나 “계속”이라고 말씀해 주세요. (억지 채점·다음 질문 이동 없음)';
    setFlowStrip('idle', quietMsg);
    setRobotMood('idle');
    try { toast(quietMsg); } catch(e){}
  } else { setFlowStrip('idle'); setRobotMood('idle'); }
}
/* v1.5.2 — "내 경력을 직접 말로" 문장에서 직무와 경력 한 줄을 나눈다.
   예: "마케팅 5년차, 퍼포먼스·브랜드 경험 있어요" → { job:'마케팅', bg:'5년차, 퍼포먼스·브랜드 경험 있어요' }
   짧은 직무명("마케팅 직무")은 기존처럼 그대로 직무로 둔다. */
const CAREER_JOB_KEYWORDS = [
  ['서비스기획(PM·PO)', '서비스기획(PM·PO)'], ['서비스기획', '서비스기획(PM·PO)'], ['서비스 기획', '서비스기획(PM·PO)'], ['프로덕트 매니저', '서비스기획(PM·PO)'], ['기획', '서비스기획(PM·PO)'], ['PM', '서비스기획(PM·PO)'], ['PO', '서비스기획(PM·PO)'],
  ['백엔드', '백엔드 개발'], ['프론트엔드', '프론트엔드 개발'], ['프론트', '프론트엔드 개발'], ['풀스택', '백엔드 개발'], ['개발', '백엔드 개발'], ['엔지니어', '백엔드 개발'],
  ['AI·데이터', 'AI·데이터'], ['데이터', 'AI·데이터'], ['디자인', 'UX·UI 디자인'], ['UX', 'UX·UI 디자인'],
  ['마케팅', '마케팅'], ['퍼포먼스', '광고·퍼포먼스'], ['브랜드', '브랜드 매니지먼트'],
  ['영업', '영업·BD'], ['BD', '영업·BD'], ['글로벌', '글로벌·해외영업'], ['해외영업', '글로벌·해외영업'], ['고객성공', '고객성공·CS'], ['CS', '고객성공·CS'],
  ['콘텐츠', '콘텐츠 기획'], ['PD', 'PD·영상'], ['영상', 'PD·영상'],
  ['회계', '회계·재무'], ['재무', '회계·재무'], ['전략기획', '전략기획'], ['전략', '전략기획'], ['인사', 'HR·인사'], ['HR', 'HR·인사'], ['총무', '총무·법무'], ['법무', '총무·법무'], ['경영지원', '경영지원'],
  ['공공기관', '공공기관'], ['금융', '금융·은행'], ['은행', '금융·은행']
];
function splitCareerLine(raw){
  const t = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!t) return { job: '', bg: '' };
  const compact = t.replace(/\s+/g, '');
  const hasCareerSignal = /(년차|년\s*경력|경력\s*\d|경험|프로젝트|담당|리드|재직|일했|일해|해왔|했습니다|했어요|있어요|있습니다)/.test(t) || compact.length > 14;
  if (!hasCareerSignal) return { job: t, bg: '' };
  const lower = t.toLowerCase();
  let best = null;
  for (const pair of CAREER_JOB_KEYWORDS){
    const kw = pair[0];
    const idx = lower.indexOf(kw.toLowerCase());
    /* 먼저 나온 직무 키워드를 우선하고, 같은 위치면 더 긴 키워드를 고른다 */
    if (idx >= 0 && (!best || idx < best[2] || (idx === best[2] && kw.length > best[0].length))) best = [kw, pair[1], idx];
  }
  if (!best) return { job: t.slice(0, 30), bg: t };
  const bg = t.replace(best[0], ' ').replace(/^[\s,·.\-]+|[\s,·.\-]+$/g, '').replace(/\s+/g, ' ').trim();
  return { job: best[1], bg: bg.slice(0, 60) };
}
/* v1.5.3 버그 3 — 직무명에 섞여 들어온 구어체 조사·어미를 정리해 표준 직무 라벨만 남긴다.
   예: “싶어 HR·인사” · “인사 쪽으로 일하고 싶어” · “마케팅 지원하고 싶어” → “HR·인사” · “마케팅” */
const JOB_NOISE_RE = /(싶어|싶어요|지원하고|지원해|지원\s|지원$|면접|볼래|볼래요|볼게|할래|할래요|할게|해줘|해줘요|해주세요|해\s*주세요|해봐|준비해|시작해|보고\s*싶|일하고|다니고|쪽으로|쪽|분야|으로|추천|알려줘|보여줘|부탁해|하고\s*싶)/;
/* ═══════════════════════════════════════════════════════════════
   v1.6.2 — 1~2글자 가짜 직무명(‘요’·‘아’·‘어’·‘음’·‘그’…) 완전 차단
   · 한 글자 단독(감탄사·조사·어미 토막)은 절대 직무명이 아니다.
   · 두 글자도 감탄사·어미 꼬리(…요·…아·…어·…음·…네·…예)면 알려진 직무일 때만 인정.
   ═══════════════════════════════════════════════════════════════ */
const JOB_FAKE_STOP = /^(?:요|아|어|음|그|이|저|네|예|응|흠|엥|잉|험|허|헤|후|오|와|우|으|야|여|뭐|좀|잠|자|또|안|못|왜|해|줘|가|나|다|라|마|한|두|세|게|도|호|아아|어어|그그|음음|저저|응응|예예|네네|요요|흐음|음흠|어흠|뭐야|뭐지|아니|네요|예요|이요|아요|어요|잖아)$/;
const JOB_FAKE_TAIL_RE = /(?:요|아|어|음|그|네|예|응|흠)$/;
const JOB_KNOWN_SHORT_RE = /^(?:기획|인사|회계|재무|영업|개발|분석|보안|노무|교육|간호|의료|건설|비서|경영|광고|금융|은행|투자|공공|인턴|신입|공채|전략|서버|프론트|데이터|품질|생산|물류|구매|연구|법무|총무|세무|상품|운영|홍보|기자|작가|번역|약사|간호사|교사|강사|의사|요리|조리|미용|패션|방송|연출|편집|사진|음향|음악|미술|체육|복지|보육|행정|사무|상담|pd|hr|ux|ui|ai|cs|bd|ib|it|qa|pm|po|fe|be|ml)$/i;
function isValidJobName(raw){
  const t = String(raw || '').replace(/\s+/g, ' ').trim();
  const compact = t.replace(/\s+/g, '');
  if (!compact) return false;
  if (compact.length < 2) return false;                /* 한 글자 단독(요·아·어·음·그…) 금지 */
  if (JOB_FAKE_STOP.test(compact)) return false;
  if (compact.length <= 2 && JOB_FAKE_TAIL_RE.test(compact) && !JOB_KNOWN_SHORT_RE.test(compact)) return false;
  if (/^[가-힣]+$/.test(compact) && compact.length <= 2 && JOB_FAKE_TAIL_RE.test(compact[compact.length - 1]) && !JOB_KNOWN_SHORT_RE.test(compact)) return false;
  return true;
}
function sanitizeJobName(raw, fallback){
  const t = String(raw || '').replace(/\s+/g, ' ').trim();
  if (isValidJobName(t)) return t;
  return fallback || (typeof interviewLang !== 'undefined' && interviewLang === 'en' ? 'Core Role' : '핵심 직무');
}
function cleanJobLabel(raw){
  const out = cleanJobLabelCore(raw);
  if (!out) return '';
  return isValidJobName(out) ? out : '';
}
function cleanJobLabelCore(raw){
  let t = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  /* 경력 소개 문장은 splitCareerLine 이 담당하므로 그대로 둔다 */
  if (/(년차|년\s*경력|경력\s*\d|경험|프로젝트|담당|리드|재직|일했|일해|해왔|했습니다|했어요|있어요|있습니다)/.test(t)) return t.slice(0, 40);
  /* 한글이 없는 영어 직무명은 원문 유지(예: Backend Engineer) */
  if (!/[가-힣]/.test(t)) return t.slice(0, 40);
  /* 구어체·군더더기가 없으면 원문 라벨 유지 */
  if (!JOB_NOISE_RE.test(t)) return t.slice(0, 40);
  let s = t.replace(/^(?:저는|나는|내가|제가|음|어|그|저기)\s+/, '').replace(/[?？.!,~]+$/g, '').trim();
  const stripTail = () => { s = s.replace(/(?:지원하고\s*싶어요?|지원하고\s*싶어|지원하고|지원해요?|지원|하고\s*싶어요?|하고\s*싶어|하고싶어요?|하고싶어|일하고\s*싶어요?|다니고\s*싶어요?|면접\s*보고\s*싶어요?|보고\s*싶어요?|보고\s*싶어|볼래요?|볼게요?|할래요?|할게요?|해\s*주세요|해주세요|해줘요?|해봐요?|준비해\s*줘요?|시작해\s*줘요?|부탁해요?|추천해\s*줘요?|알려줘요?|보여줘요?)\s*$/g, '').trim(); };
  for (let i = 0; i < 4; i++) stripTail();
  s = s.replace(/\s*(?:쪽으로|쪽|분야에서|분야로|분야|직무로|직무|포지션으로|포지션|으로|로)\s*$/g, '').trim();
  s = s.replace(/^(?:싶어|하고\s*싶어|지원하고|지원|면접|보고|일하고|다니고)\s+/g, '').trim();
  s = s.replace(/\s*(?:면접|인터뷰|포지션|직무)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) s = t;
  /* 표준 직무 라벨이 있으면 그 라벨로 */
  for (const [re, ko] of ROBOT_JOB_MAP){ if (re.test(s)) return ko; }
  const dj = dynamicJobFromText(s);
  if (dj) return dj;
  return s.slice(0, 30);
}
function onJobDictationDone(res){
  if (res.reason === 'cancel') return;
  const field = $('#aiJob');
  const rawV = field ? field.value.trim() : '';
  /* v1.5.3 버그 3 — 받아쓴 직무에서 구어체 꼬리(“지원하고 싶어”·“면접 보고 싶어”·“쪽으로 일하고 싶어”)를 정리 */
  const v = rawV ? (cleanJobLabel(rawV) || rawV) : '';
  if (field && v !== rawV) field.value = v;
  const st = $('#jobMicStatus');
  const sp = splitCareerLine(v);
  if (v && sp.bg){
    if (field) field.value = sp.job;
    const bgEl = $('#aiBg'); if (bgEl && !bgEl.value.trim()) bgEl.value = sp.bg;
    if (st){ st.textContent = '🎙️ 경력을 글로 옮겼어요: ' + sp.job + ' · ' + sp.bg + ' — [면접 시작]을 누르거나 그대로 두면 바로 시작해요.'; st.hidden = false; }
    toast('🎙️ 경력을 글로 옮겼어요: ' + sp.job + ' · ' + sp.bg.slice(0, 24));
    return;
  }
  if (v){ if (st){ st.textContent = '🎙️ 직무를 글로 옮겼어요: ' + v + ' — [면접 시작]을 누르거나 그대로 두면 바로 시작해요.'; st.hidden = false; } toast('직무를 글로 옮겼어요: ' + v); }
  else if (st){ st.textContent = '직무를 못 들었어요. 다시 눌러 말하거나 직접 입력해 주세요.'; st.hidden = false; }
}

/* TTS 로 읽을 짧은 핵심 한 줄 — 긴 보완점은 첫 문장(또는 maxLen 자)까지만 읽어 피드백이 빨리 끝나게 한다 */
function shortVoiceLine(text, maxLen){
  const lim = maxLen || 32;
  let t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  let out = '';
  const parts = t.split(/(?<=[.!?。？！])\s+/);
  for (const p of parts){
    if (out && (out + ' ' + p).length > lim) break;
    out = out ? out + ' ' + p : p;
    if (out.length >= 14) break;
  }
  if (out.length > lim) out = out.slice(0, lim).trim() + '…';
  return out;
}
function coachVoiceLine(rec){
  const c = (rec && rec.coach) || {};
  if (ai.lang === 'en'){
    const line = shortVoiceLine((c.fix && c.fix[0]) || '', 56) || "Let's move on.";
    return `Score ${c.score}. ${line}`;
  }
  const line = shortVoiceLine((c.fix && c.fix[0]) || '', 32);
  return `${c.score}점이에요. ${line}`.trim();
}
function onCoachShown(rec, next){
  Flow._clear();
  Flow.state = 'coaching';
  Flow.retries = 0;
  setRobotMood('feedback');
  if (!handsFree || Flow.paused){ setFlowStrip('coaching', '💬 코칭을 확인하고 다음 질문으로 넘어가세요'); return; }
  setFlowStrip('coaching');
  /* 짧은 핵심 음성 피드백 → 끝나면(또는 onend 가 안 와도 글자수 기반 안전 타임아웃 뒤) 바로 다음 질문으로 */
  TTS.speak(coachVoiceLine(rec), { lang: ai.lang }).then(() => {
    if (Flow.state !== 'coaching' || !handsFree || Flow.paused) return;
    Flow._later(() => {
      if (Flow.state === 'coaching' && handsFree && !Flow.paused && ai.phase === 'coaching') goNext();
    }, FLOW_DELAYS.nextMs);
  });
}

/* ── ③ 면접픽 AI 봇: 상주 위젯 · 음성 명령 리스너 ── */
const Robot = {
  bubbleTimer: null,
  say(text, opt){
    const b = $('#robotBubble'); if (!b) return null;
    try { if (typeof pikiAnswerBubbleOn !== 'undefined') pikiAnswerBubbleOn = false; } catch(e){}
    b.textContent = text; b.hidden = false;
    clearTimeout(this.bubbleTimer);
    this.bubbleTimer = setTimeout(() => { b.hidden = true; }, (opt && opt.ms) || 6000);
    const speak = opt && opt.speak !== undefined ? !!opt.speak : robotVoiceTurn;
    const lang = (opt && opt.lang) || (ai && ai.lang) || interviewLang;
    if (speak) return TTS.speak(text, { lang, gender: lang === 'en' ? 'male' : voiceGender });
    return null;
  }
};
/* ── 인사 · 마이크 테스트 · 알 수 없는 말에도 자연스러운 대화형 응답 (말풍선 + TTS + 이어 듣기) ── */
const ROBOT_CHAT_REPLY = '네, 대표님! 아주 잘 들려요! 어떤 회사나 직무로 면접 시작해 볼까요? 예를 들어 ‘삼성전자 면접 질문 10개 집중해 줘’라고 편하게 말씀해 보세요.';
function robotUnknownReplyText(raw){
  const t = String(raw || '').trim();
  const shown = t.length > 40 ? (t.slice(0, 40) + '…') : t;
  return `방금 ‘${shown}’라고 하셨죠? ‘마케팅 면접 시작’이나 ‘삼성전자 질문 10개 해줘’처럼 말씀하시면 바로 열어드릴게요!`;
}
/* v1.4.13 — 앞말이 잘린 부분 인식(“준비해 줘”·“해 줘”·“시작” 등) 처리:
   긴 안내 TTS 로 마이크를 다시 막지 않는다. 화면 토스트만 띄우고, 무음 상태로 즉시 계속 듣는다. */
const PARTIAL_PROMPT_TEXT = '어떤 직무로 시작할까요? 예: 마케팅 면접';
function robotPartialListen(raw){
  try { TTS.cancel(); } catch(e){}
  try { if (typeof SmartBarge !== 'undefined') SmartBarge.disarm(); } catch(e){}
  try { setRobotMood('listening'); } catch(e){}
  toast(PARTIAL_PROMPT_TEXT);
  const b = $('#robotBubble');
  if (b){
    b.textContent = '어떤 직무로 시작할까요? 예: “마케팅 면접”이라고 말씀해 주세요.';
    b.hidden = false;
    clearTimeout(Robot.bubbleTimer);
    Robot.bubbleTimer = setTimeout(() => { b.hidden = true; }, 5000);
  }
  if (robotInRoom()){
    if (!Rec.active && !Rec.starting){ try { Rec.start('answer', { fast: true, barge: true }); } catch(e){} }
    return;
  }
  if (robotOneShotActive) return; /* 이미 듣고 있으면 그대로 유지 */
  if (SpeechRec){ try { startRobotOneShot(); } catch(e){} }
}
/* v1.4.13 — 메인 화면에서 “바로 넘어가·건너뛰어·인사 그만” → 인사·오프닝을 끊고 직무 선택으로 */
function robotSkipToMain(){
  try { TTS.cancel(); } catch(e){}
  try { if (typeof SmartBarge !== 'undefined') SmartBarge.disarm(); } catch(e){}
  try { stopRobotOneShot(true); } catch(e){}
  try { if (typeof Welcome !== 'undefined' && Welcome.isOpen()) Welcome.skip(false); } catch(e){}
  try { if (typeof Intro !== 'undefined' && Intro.isOpen()) Intro.close('start'); } catch(e){}
  try { setRobotMood('idle'); } catch(e){}
  toast('바로 직무 선택으로 넘어갈게요 — ' + PARTIAL_PROMPT_TEXT);
  try { if (typeof Intro !== 'undefined') Intro.scrollToStart(); } catch(e){}
  if (!robotInRoom() && SpeechRec && !robotListenOn){
    /* 계속 듣기(무음) — 다음 말을 바로 받을 수 있게 */
    try { startRobotOneShot(); } catch(e){}
  } else {
    try { syncRobotListen(); } catch(e){}
  }
}
/* 대화형으로 대답(말풍선+TTS)한 뒤, 바로 이어서 들을 준비(1회 집중 듣기)를 다시 켠다 */
function robotReplyAndKeepListening(reply){
  const t0 = Date.now();
  const pr = Robot.say(reply, { speak: true, lang: 'ko', ms: 9000 });
  try { syncRobotListen(); } catch(e){} /* TTS 로 말하는 동안 백그라운드 듣기는 잠시 쉰다 */
  const keep = () => {
    if (Rec.active || Rec.starting) return;
    const room = $('#aiRoom');
    if (room && !room.hidden) return; /* 면접 방에서는 답변 마이크가 우선 */
    if (robotOneShotActive) return;
    startRobotOneShot();
  };
  /* TTS 가 짧게 끝나거나 음소거일 때도 대답 말풍선을 읽을 시간(최소 1.4초)은 남긴 뒤 이어 듣기를 켠다 */
  const schedule = () => { const wait = Math.max(120, 1400 - (Date.now() - t0)); setTimeout(keep, wait); };
  if (pr && typeof pr.then === 'function') pr.then(schedule);
  else schedule();
}
function setRobotMood(mood){
  const m = mood || 'idle';
  const btn = $('#robotBtn'); if (btn){ btn.dataset.mood = m; btn.dataset.pikiState = m; }
  const st = $('#robotState');
  const inRoom = (typeof robotInRoom === 'function') && robotInRoom();
  /* v1.6.2 — 상태 배지: 면접실 대기 = “명령 대기”, 답변 듣기 = “답변 경청”, 명령 실행 = “명령 감지” */
  if (st) st.textContent = ({
    idle: inRoom ? '명령 대기' : '피키', listening:'듣는 중', answering:'답변 경청',
    speaking:'말하는 중', feedback:'피드백', paused:'멈춤', command:'명령 감지'
  })[m] || '피키';
  const ss = $('#robotSheetStatus');
  if (ss) ss.textContent = ({
    idle: robotListenOn ? '대기 중 — “항상 듣기”가 켜져 있어 말로 명령할 수 있어요.' : '대기 중 · “항상 듣기”를 켜면 말로 명령할 수 있어요.',
    listening: '🎙️ 음성 명령을 듣고 있어요… “삼성전자 면접인데 질문 10개 집중 해줘”처럼 말해 보세요.',
    answering: '🎙️ 답변을 듣고 있어요… 끼어들지 않고 조용히 받아적습니다.',
    speaking: '💬 말하는 중…',
    feedback: '💡 피드백을 준비했어요 — 코치 카드를 확인하세요.',
    paused: '⏸ 멈춤 상태 — “계속”이라고 말해 주세요.',
    command: '⚡ 명령을 감지했어요…'
  })[m] || '';
}
/* v1.6.2 — 경청 중(답변 모드) 말풍선: 끼어들지 않고 짧게 “듣고 있어요 (답변 중)”만 표시 */
let pikiAnswerBubbleOn = false;
let pikiAnswerBubbleTimer = null;
function pikiAnswerBubble(show){
  const b = $('#robotBubble'); if (!b) return;
  if (show){
    pikiAnswerBubbleOn = true;
    clearTimeout(Robot.bubbleTimer); Robot.bubbleTimer = null;
    clearTimeout(pikiAnswerBubbleTimer); pikiAnswerBubbleTimer = null;
    b.textContent = '듣고 있어요 (답변 중)';
    b.hidden = false;
  } else if (pikiAnswerBubbleOn){
    pikiAnswerBubbleOn = false;
    clearTimeout(pikiAnswerBubbleTimer); pikiAnswerBubbleTimer = null;
    b.hidden = true;
  }
}
/* v1.6.2 — 상시 피키가 면접실에서 들은 말을 지능 분기: 명령 → 정확히 실행(채점 0) · 답변/불확실 → 조용히 받아적기만 */
function robotHearRoomAware(text){
  const raw = String(text || '').trim();
  if (!raw) return;
  if (!robotInRoom()){ robotHear(raw); return; }
  const cl = classifyRoomUtterance(raw);
  if (cl && cl.kind === 'command'){
    if (cl.intent === 'call'){ pikiCallAck(); return; }
    const rc = cl.cmd || parseRoomVoiceCommand(raw);
    if (rc && rc.intent && executeRoomVoiceCommand(rc, 'room-voice')) return;
    return;
  }
  if (cl && (cl.kind === 'answer' || cl.kind === 'uncertain')){
    quietTranscribeAnswer(raw);
  }
}
/* 답변 발화를 채점·TTS·다음 질문 없이 답변칸에 조용히 받아적기만 한다 */
function quietTranscribeAnswer(text){
  const ta = $('#ansInput'); if (!ta) return;
  const add = String(text || '').trim(); if (!add) return;
  const cur = String(ta.value || '').trim();
  if (!cur || cur.indexOf(add) === -1){
    ta.value = cur ? (cur + (/[가-힣A-Za-z0-9]$/.test(cur) ? ' ' : '') + add) : add;
    try { updateCount(); } catch(e){}
  }
  try { setRobotMood('answering'); } catch(e){}
  try { pikiAnswerBubble(true); } catch(e){}
  clearTimeout(pikiAnswerBubbleTimer);
  pikiAnswerBubbleTimer = setTimeout(() => {
    pikiAnswerBubbleTimer = null;
    try { pikiAnswerBubble(false); } catch(e){}
    if (robotInRoom() && !Rec.active && Flow.state !== 'listening' && !TTS.speaking) { try { setRobotMood('idle'); } catch(e){} }
  }, 3500);
}
function pikiCallAck(){
  try { TTS.cancel(); } catch(e){}
  try { setRobotMood('listening'); } catch(e){}
  try { Robot.say('네, 부르셨어요? “다음 질문”, “코칭”, “모범답안”, “그만” 중 편하게 말씀해 주세요.', { speak: false, ms: 3500 }); } catch(e){}
  try { syncRobotListen(); } catch(e){}
  return true;
}
function robotCanListen(){
  if (!robotListenOn || !SpeechRec) return false;
  if (Rec.active || Rec.starting) return false;
  if (robotOneShotActive) return false;
  /* v1.6.2 — 면접실에서도 피키가 상시 켜져 있다: 답변 마이크(Rec)가 아닐 때만 '명령 대기'로 듣는다.
     답변 마이크가 켜지는 순간 MicLock 이 robotSR 을 내려 SpeechRecognition 은 항상 1개만 살아 있다. */
  if (TTS.speaking) return false;
  const qa = $('#qAudio'), ma = $('#modelAudio');
  if (qa && !qa.paused && qa.currentTime > 0) return false;
  if (ma && !ma.paused) return false;
  if (ansAudioEl && !ansAudioEl.paused) return false;
  /* v1.6.2 — 옆자리 AI 코치 모달이 열려 있으면 코치 마이크·자동 낭독이 우선 */
  const lcOv = $('#ovLiveCoach'); if (lcOv && !lcOv.hidden) return false;
  /* v1.6.2 — 단일 마이크 락: 다른 기능이 마이크를 잡고 있으면 듣지 않는다 */
  if (typeof MicLock !== 'undefined' && MicLock.owner && MicLock.owner !== 'robot') return false;
  return true;
}
function startRobotSR(){
  if (!SpeechRec || robotSRRunning || robotOneShotActive) return;
  if (!robotCanListen()) return;
  clearTimeout(robotRestartTimer); robotRestartTimer = null;
  /* v1.4.16 — AI 발화 감시(SmartBarge=getUserMedia)가 마이크를 잡고 있었으면 놓고,
     안드로이드·삼성 인터넷에서는 해제 쿨다운이 끝난 뒤에 SpeechRecognition 을 켠다(마이크 독점 충돌 방지) */
  try { if (typeof SmartBarge !== 'undefined' && (SmartBarge.active || SmartBarge.starting)) SmartBarge.disarm(); } catch(e){}
  let holdMs = 0;
  try { holdMs = (typeof SmartBarge !== 'undefined' && SmartBarge.micFreeDelay) ? SmartBarge.micFreeDelay() : 0; } catch(e){}
  if (holdMs > 0){
    robotRestartTimer = setTimeout(() => {
      robotRestartTimer = null;
      if (robotCanListen() && !robotSRRunning && !robotOneShotActive) startRobotSR();
      else syncRobotListen();
    }, holdMs);
    return;
  }
  try {
    /* v1.4.16 — 삼성 인터넷: onend/onerror 뒤 끝난 인스턴스를 재사용하지 않고 새 인스턴스로 재시작 */
    if (SR_FRESH_RESTART && robotSR){
      try { robotSR.onresult = null; robotSR.onerror = null; robotSR.onend = null; robotSR.abort(); } catch(e){}
      robotSR = null;
    }
    if (!robotSR){
      robotSR = new SpeechRec();
      robotSR.continuous = true; robotSR.interimResults = false; robotSR.maxAlternatives = SR_MAX_ALT;
    }
    robotSR.onresult = ev => {
      /* v1.4.18 — 누적형 결과 배열로 같은 말이 반복('대한 대한 피터…')되지 않도록 mergeStreamText 로 합친다 */
      const finalParts = [];
      for (let i = ev.resultIndex; i < ev.results.length; i++){
        if (ev.results[i].isFinal){
          const alts = srAltTexts(ev.results[i], SR_MAX_ALT);
          const picked = pickBestAltText(alts, alts[0] || '', false);
          if (picked) finalParts.push(picked);
        }
      }
      const text = mergeStreamText(finalParts);
      robotSRFails = 0;
      /* v1.6.2 — 면접실에서는 명령/답변을 지능 분기: 명령만 정확히 실행(채점 0), 답변은 조용히 받아적기만 */
      if (text) { if (robotInRoom()) robotHearRoomAware(text); else robotHear(text); }
    };
    robotSR.onerror = ev => {
      const e = (ev && ev.error) || '';
      if (e === 'network' || e === 'audio-capture' || e === 'service-not-allowed') robotSRFails += 1;
      if (e === 'not-allowed' || e === 'service-not-allowed'){ setRobotListen(false); toast('마이크 권한이 없어 음성 명령을 들을 수 없어요.'); }
    };
    robotSR.onend = () => {
      robotSRRunning = false;
      if (!robotListenOn || robotOneShotActive) return;
      if (robotSRFails >= 2){
        /* 반복 실패 시 소리 없이 조용히 멈춘다(깜빡임·배터리 보호) */
        setRobotListen(false);
        setRobotMood('idle');
        return;
      }
      if (!robotCanListen()){ syncRobotListen(); return; }
      /* 재시작을 기다리는 동안에도 '듣는 중' 상태를 유지 — idle을 거치지 않아 깜빡이지 않는다 */
      const rb = $('#robotBtn');
      if (!rb || rb.dataset.mood !== 'listening') setRobotMood('listening');
      clearTimeout(robotRestartTimer);
      robotRestartTimer = setTimeout(() => {
        robotRestartTimer = null;
        if (robotCanListen() && !robotSRRunning) startRobotSR();
        else syncRobotListen();
      }, robotSRFails ? 1200 : 350);
    };
    /* v1.4.5 — AI 비서(백그라운드 듣기)는 항상 ko-KR: ‘영어 면접’ 탭이 선택돼 있어도 한국어 명령을 알아듣는다 */
    robotSR.lang = 'ko-KR';
    try { if (typeof MicLock !== 'undefined') MicLock.acquire('robot'); } catch(e){}
    robotSR.start();
    robotSRRunning = true;
    if (robotInRoom()) setRobotMood('idle'); else setRobotMood('listening');
  } catch(e){ robotSRRunning = false; }
}
function stopRobotSR(){
  robotSRRunning = false;
  clearTimeout(robotRestartTimer); robotRestartTimer = null;
  try { if (robotSR){ robotSR.onend = null; robotSR.abort(); } } catch(e){}
  try { if (typeof MicLock !== 'undefined') MicLock.release('robot'); } catch(e){}
}
function syncRobotListen(){
  /* v1.4.13 — 바지인 컷 핸드오프 중에는 TTS 종료 콜백이 백그라운드 SR을 먼저 켜지 않게 한다 */
  if (typeof SmartBarge !== 'undefined' && SmartBarge.handoffBusy) return;
  const qa = $('#qAudio');
  const qaPlaying = !!(qa && !qa.paused);
  if (!robotListenOn){
    if (robotSRRunning) stopRobotSR();
    if (Rec.active) setRobotMood('answering');
    else if (Flow.paused) setRobotMood('paused');
    else if (robotOneShotActive) setRobotMood('listening');
    else if (!TTS.speaking && !qaPlaying && $('#robotBtn').dataset.mood !== 'idle') setRobotMood('idle');
    return;
  }
  if (robotOneShotActive) return; /* 1회 집중 듣기 중에는 백그라운드 인식기를 건드리지 않는다 */
  if (robotCanListen()){
    if (!robotSRRunning) startRobotSR();
    else if (robotInRoom() && !Rec.active && !TTS.speaking) setRobotMood('idle'); /* v1.6.2 — 면접실 대기 중이면 배지 “명령 대기” 유지 */
  } else {
    if (robotSRRunning) stopRobotSR();
    if (Rec.active) setRobotMood('answering');
    else if (Flow.paused) setRobotMood('paused');
    else if (TTS.speaking) setRobotMood('speaking');
    else if (qaPlaying) setRobotMood('speaking');
    else setRobotMood('idle');
  }
}
function setRobotListen(on){
  robotListenOn = !!on;
  const sw = $('#swRobotListen'); if (sw) sw.checked = robotListenOn;
  if (robotListenOn){
    if (!SpeechRec){
      robotListenOn = false; if (sw) sw.checked = false;
      toast(NO_SPEECH_ROBOT_MSG);
      return;
    }
    robotSRFails = 0;
    Robot.say('듣고 있어요. “마케팅 직무 면접 시작”처럼 말해 보세요.', { speak: false });
    syncRobotListen();
  } else {
    stopRobotSR();
    setRobotMood('idle');
  }
}
/* ── ③-2. AI 비서 탭 → 1회 집중 듣기: 말풍선으로 말 걸고 → 실시간 글로 → 자연스럽게 대답하며 화면 이동 ── */
const ROBOT_LISTEN_HINT = '“토스 마케팅 면접 시작해줘”, “삼성전자 기업 정보 보여줘”처럼 편하게 말 걸어 주세요.';
function robotListenBubble(show, live, hint, head){
  const box = $('#robotListenBubble'); if (!box) return;
  box.hidden = !show;
  if (!show){
    /* v1.4.18 — 닫을 때 말풍선에 듣던 글을 비워 잔여 텍스트가 다시 보이지 않게 한다 */
    const stale = $('#robotLiveText'); if (stale) stale.textContent = '';
    return;
  }
  const headEl = $('#robotListenHead'), textEl = $('#robotLiveText'), hintEl = $('#robotLiveHint');
  if (headEl && head !== undefined) headEl.textContent = head;
  if (textEl){ textEl.hidden = !live; if (live !== undefined) textEl.textContent = live || ''; }
  if (hintEl && hint !== undefined){ hintEl.textContent = hint; hintEl.hidden = !hint; }
}
function stopRobotOneShot(skipResume){
  const was = robotOneShotActive;
  robotOneShotActive = false;
  robotOneShotInterim = '';
  clearTimeout(robotOneShotCmdTimer); robotOneShotCmdTimer = null; robotOneShotCmdPending = '';
  clearTimeout(robotOneShotTimer); robotOneShotTimer = null;
  clearTimeout(robotOneShotStartTimer); robotOneShotStartTimer = null;
  try { if (robotOneShotSR){ robotOneShotSR.onresult = null; robotOneShotSR.onend = null; robotOneShotSR.onerror = null; robotOneShotSR.abort(); } } catch(e){}
  try { if (typeof MicLock !== 'undefined') MicLock.release('oneshot'); } catch(e){}
  robotListenBubble(false);
  if (!was) return;
  if (skipResume){ setRobotMood('idle'); return; }
  if (robotListenOn) syncRobotListen(); else setRobotMood('idle');
}
/* robotOneShotSR 실행 전에 답변용 마이크(Rec.stream)·인식기(Rec.sr)가 남아 있으면
   완전히 stop() + track.stop() 해서 안드로이드 마이크 독점·인식기 1개 제한 충돌을 막는다. */
function releaseRecForRobotOneShot(){
  let had = false;
  try {
    if (Rec.sr){
      try { Rec.sr.onresult = null; Rec.sr.onend = null; Rec.sr.onerror = null; Rec.sr.stop(); } catch(e){}
      try { Rec.sr.abort(); } catch(e){}
      Rec.sr = null; had = true;
    }
  } catch(e){}
  try {
    if (Rec.stream){
      Rec.stream.getTracks().forEach(t => { try { t.stop(); } catch(e){} });
      Rec.stream = null; had = true;
    }
  } catch(e){}
  if (had){
    try { if (Rec.mr && Rec.mr.state !== 'inactive') Rec.mr.stop(); } catch(e){}
    Rec.mr = null;
    try { if (Rec.audioCtx && Rec.audioCtx.close) Rec.audioCtx.close(); } catch(e){}
    Rec.audioCtx = null; Rec.analyser = null; Rec.srcNode = null; Rec.buf = null;
  }
  return had;
}
function showRobotNoSpeechBubble(){
  /* SpeechRec 미지원 브라우저: 말풍선에 즉시 이유를 띄운다 (삼성 인터넷 → Chrome 안내) */
  clearTimeout(robotOneShotLingerTimer); robotOneShotLingerTimer = null;
  robotListenBubble(true, '', NO_SPEECH_ROBOT_MSG, '🦉 피키');
  toast(NO_SPEECH_ROBOT_MSG);
  setRobotMood('idle');
  robotOneShotLingerTimer = setTimeout(() => {
    robotOneShotLingerTimer = null;
    robotListenBubble(false);
    if (robotListenOn) { try { syncRobotListen(); } catch(e){} }
  }, 6000);
}
function startRobotOneShot(){
  if (!SpeechRec){
    showRobotNoSpeechBubble();
    return;
  }
  if (robotOneShotActive){ stopRobotOneShot(); return; }
  const inRoom = robotInRoom();
  if (inRoom){
    /* v1.4.1 — 면접방에서 질문 TTS·답변 듣기 중에 로봇 버튼을 누르면 진행 중인 소리·루프를 즉시 멈추고 명령을 받는다 */
    interruptRoomForRobot();
  } else if (Rec.active || Rec.starting){
    Robot.say('지금은 답변을 듣고 있어요. “잠깐 멈춰”, “그만”은 말로 그대로 실행돼요.', { ms: 3200 });
    return;
  }
  clearTimeout(robotOneShotLingerTimer); robotOneShotLingerTimer = null;
  clearTimeout(robotOneShotCmdTimer); robotOneShotCmdTimer = null; robotOneShotCmdPending = '';
  robotOneShotActive = true;
  robotOneShotAttempts = 0;
  robotOneShotCleanTries = 0;
  robotOneShotInterim = '';
  const oldBubble = $('#robotBubble'); if (oldBubble) oldBubble.hidden = true;
  setRobotMood('listening');
  robotListenBubble(true, '', inRoom ? ROBOT_ROOM_LISTEN_HINT : ROBOT_LISTEN_HINT, '🎙️ 듣고 있어요…');
  const hadBg = robotSRRunning;
  if (hadBg) stopRobotSR(); /* 안드로이드 Chrome 인식기 1개 제한 — 백그라운드 듣기를 먼저 내린다 */
  /* v1.4.16 — SmartBarge(getUserMedia)가 마이크를 잡고 있으면 놓는다(해제 쿨다운은 beginRobotOneShotSR 에서 대기) */
  try { if (typeof SmartBarge !== 'undefined' && (SmartBarge.active || SmartBarge.starting)) SmartBarge.disarm(); } catch(e){}
  let hadRec = false;
  try { hadRec = releaseRecForRobotOneShot(); } catch(e){}
  clearTimeout(robotOneShotStartTimer);
  robotOneShotStartTimer = setTimeout(beginRobotOneShotSR, (hadBg || hadRec) ? 200 : 20);
  clearTimeout(robotOneShotTimer);
  robotOneShotTimer = setTimeout(() => { if (robotOneShotActive) finishRobotOneShot('nospeech'); }, 12000);
}
function beginRobotOneShotSR(){
  if (!robotOneShotActive || !SpeechRec) return;
  /* 혹시라도 열려 있는 답변 인식기(Rec.sr)·마이크(Rec.stream)가 있으면 완전히 내리고 250ms 뒤 시작 */
  if (Rec.sr || Rec.stream || Rec.active){
    try { if (Rec.active) Rec.cancel(); } catch(e){}
    try { releaseRecForRobotOneShot(); } catch(e){}
    robotOneShotCleanTries += 1;
    if (robotOneShotCleanTries <= 3){
      clearTimeout(robotOneShotStartTimer);
      robotOneShotStartTimer = setTimeout(beginRobotOneShotSR, 250);
      return;
    }
  }
  /* v1.4.16 — SmartBarge 해제 쿨다운이 남았으면 끝난 뒤에 SpeechRecognition 시작 */
  let holdMs = 0;
  try { holdMs = (typeof SmartBarge !== 'undefined' && SmartBarge.micFreeDelay) ? SmartBarge.micFreeDelay() : 0; } catch(e){}
  if (holdMs > 0){
    clearTimeout(robotOneShotStartTimer);
    robotOneShotStartTimer = setTimeout(beginRobotOneShotSR, holdMs);
    return;
  }
  try {
    /* v1.4.16 — 삼성 인터넷: 재시작 때마다 새 SpeechRecognition 인스턴스 */
    if (SR_FRESH_RESTART && robotOneShotSR){
      try { robotOneShotSR.onresult = null; robotOneShotSR.onerror = null; robotOneShotSR.onend = null; robotOneShotSR.abort(); } catch(e){}
      robotOneShotSR = null;
    }
    if (!robotOneShotSR){
      robotOneShotSR = new SpeechRec();
      robotOneShotSR.continuous = false;
      robotOneShotSR.interimResults = true;
      robotOneShotSR.maxAlternatives = SR_MAX_ALT;
    }
    /* v1.4.2 — #robotBtn 1회 듣기는 영어 방에서도 항상 ko-KR: 한국인의 한국어 명령(한국말로 바꿔줘·그만하고 싶어)을
       정확히 듣고, ko-KR 인식기에서도 ‘English·stop·sample answer·next question’ 같은 기초 영단어는 잘 인식된다 */
    robotOneShotSR.lang = 'ko-KR';
    robotOneShotSR.onresult = ev => {
      if (!robotOneShotActive) return;
      const finalParts = [], interimParts = [];
      const allFinal = [], allInterim = [];
      try {
        const results = (ev && ev.results) || [];
        const ri = (ev && typeof ev.resultIndex === 'number' && isFinite(ev.resultIndex)) ? ev.resultIndex : 0;
        for (let i = 0; i < results.length; i++){
          const r = results[i];
          const alts = srAltTexts(r, SR_MAX_ALT); /* v1.4.4 — 0~4번 대안 후보 전체 */
          const t = alts[0] || '';
          if (!String(t).trim()) continue;
          if (r.isFinal){
            if (i >= ri){ finalParts.push(t); for (const a of alts) allFinal.push(a); }
          } else {
            /* v1.4.18 — 누적형 interim([“대한”, “대한 피터”, “대한 피터 방”])도 반복 없이 최신 문장으로 합친다 */
            interimParts.push(t); for (const a of alts) allInterim.push(a);
          }
        }
      } catch(e){}
      const ft = mergeStreamText(finalParts), it = mergeStreamText(interimParts);
      const room = robotInRoom();
      /* v1.4.18 — 누적형 조각(“대한 피터”)이 먼저 의도로 잡히지 않도록 접두 대안은 걸러낸다 */
      const fPick = ft ? pickBestAltText(filterCumulativeAlts(allFinal, ft), ft, room) : '';
      const iPick = it ? pickBestAltText(filterCumulativeAlts(allInterim, it), it, room) : '';
      applyRobotOneShotResult(fPick || ft, iPick || it);
    };
    robotOneShotSR.onerror = ev => {
      if (!robotOneShotActive) return;
      const e = (ev && ev.error) || '';
      if (e === 'not-allowed' || e === 'service-not-allowed') finishRobotOneShot('denied', e);
      else if (e === 'audio-capture') finishRobotOneShot('unavailable', e);
      else if (e === 'network') finishRobotOneShot('offline', e);
      else if (e === 'language-not-supported') finishRobotOneShot('lang', e);
      else if (e === 'aborted') finishRobotOneShot('aborted', e);
      /* no-speech 는 onend에서 다시 시도 → 최종 실패 시 nospeech */
    };
    robotOneShotSR.onend = () => {
      if (!robotOneShotActive) return;
      /* final 없이 interim 만 남은 채 onend 가 오면(안드로이드 Chrome) 그 말을 버리지 않고 즉시 명령으로 실행한다 */
      const lastWords = String(robotOneShotInterim || '').trim();
      if (lastWords){ handleRobotOneShotText(lastWords); return; }
      if (robotOneShotAttempts >= 2){ finishRobotOneShot('nospeech', 'no-speech'); return; }
      setTimeout(() => { if (robotOneShotActive) beginRobotOneShotSR(); }, 220);
    };
    robotOneShotAttempts += 1;
    try { if (typeof MicLock !== 'undefined') MicLock.acquire('oneshot'); } catch(e){}
    robotOneShotSR.start();
  } catch(e){
    if (!robotOneShotActive) return;
    if (robotOneShotAttempts >= 3) finishRobotOneShot('unavailable');
    else setTimeout(() => { if (robotOneShotActive) beginRobotOneShotSR(); }, 260);
  }
}
function applyRobotOneShotResult(finalText, interim){
  if (!robotOneShotActive) return false;
  const live = (finalText || interim || '').trim();
  if (!live) return false;
  if (finalText){
    clearTimeout(robotOneShotCmdTimer); robotOneShotCmdTimer = null; robotOneShotCmdPending = '';
    robotOneShotInterim = '';
    robotListenBubble(true, live, '', '🎙️ 들었어요!');
    handleRobotOneShotText(finalText);
    return true;
  }
  robotOneShotInterim = live; /* onend 가 final 없이 끝나면 이 말을 그대로 명령으로 실행한다 */
  robotListenBubble(true, live, '듣고 있어요… 이어서 편하게 말씀하세요.', '🎙️ 듣고 있어요…');
  /* v1.4.2 — 면접방 명령이 interim 에서 완성되어 보이면 250ms 안정화 뒤 즉시 실행(추가 단어가 오면 취소·재판정) */
  scheduleRobotOneShotInterimCmd(live);
  return false;
}
function scheduleRobotOneShotInterimCmd(live){
  if (!robotInRoom()) return;
  const rc = parseRoomVoiceCommand(live);
  if (!rc || !rc.intent){ clearTimeout(robotOneShotCmdTimer); robotOneShotCmdTimer = null; robotOneShotCmdPending = ''; return; }
  if (robotOneShotCmdPending === live && robotOneShotCmdTimer) return;
  clearTimeout(robotOneShotCmdTimer);
  robotOneShotCmdPending = live;
  robotOneShotCmdTimer = setTimeout(() => {
    robotOneShotCmdTimer = null; robotOneShotCmdPending = '';
    if (!robotOneShotActive) return;
    const cur = String(robotOneShotInterim || '').trim();
    if (!cur) return;
    const rc2 = parseRoomVoiceCommand(cur);
    if (rc2 && rc2.intent) handleRobotOneShotText(cur);
  }, ROOM_CMD_STABILIZE_MS);
}
function handleRobotOneShotText(text){
  /* 알 수 없는 말도 "못 알아들었다"고 하지 않고 방금 들린 말을 확인해 주며 안내한다 (executeRobotCommand 의 unknown) */
  stopRobotOneShot(true);
  robotVoiceTurn = true;
  try {
    /* v1.4.1 — 면접방에서는 실시간 인터셉트와 같은 명령 파서를 먼저 쓴다 (모범답안 · 멈춰 · 그만하고 싶어 · 국문으로 등) */
    if (robotInRoom()){
      const rc = parseRoomVoiceCommand(text);
      if (rc.intent && executeRoomVoiceCommand(rc, 'robot')) return true;
    }
    /* v1.4.3 — 홈에서는 쌍방 대화형 AI 코치 온보딩(신입/경력/영어 → 되묻고 자동으로 마이크 다시 ON)을 먼저 본다 */
    let cmd = null;
    if (!robotInRoom()){
      const onb = coachOnboardingTurn(text, 'robot');
      if (onb.kind === 'handled'){ robotReplyAndKeepListening(onb.reply); return true; }
      if (onb.kind === 'cancel'){
        try { TTS.cancel(); } catch(e){}
        try { setRobotMood('idle'); } catch(e){}
        robotListenBubble(true, '', '알겠어요. 준비되면 다시 불러 주세요.', '🦉 피키');
        return true;
      }
      if (onb.cmd) cmd = onb.cmd;
    }
    if (!cmd) cmd = parseRobotCommand(text);
    executeRobotCommand(cmd, 'voice');
  } finally { robotVoiceTurn = false; }
  try { resumeRoomAfterRobotCommand(); } catch(e){}
  return true;
}
function finishRobotOneShot(reason, code){
  if (!robotOneShotActive) return;
  const baseMsg = (ROBOT_SR_ERROR_TEXT[reason] || '잘 못 들었어요. 로봇을 다시 탭해 주세요.');
  /* onerror 에러 코드도 함께 표시 (예: audio-capture → 친절한 한국어 + 코드) */
  const msg = baseMsg + (code ? ' (' + code + ')' : '');
  robotOneShotActive = false;
  robotOneShotInterim = '';
  clearTimeout(robotOneShotCmdTimer); robotOneShotCmdTimer = null; robotOneShotCmdPending = '';
  clearTimeout(robotOneShotTimer); robotOneShotTimer = null;
  clearTimeout(robotOneShotStartTimer); robotOneShotStartTimer = null;
  try { if (robotOneShotSR){ robotOneShotSR.onresult = null; robotOneShotSR.onend = null; robotOneShotSR.onerror = null; robotOneShotSR.abort(); } } catch(e){}
  try { if (typeof MicLock !== 'undefined') MicLock.release('oneshot'); } catch(e){}
  robotListenBubble(true, '', msg, '🦉 피키');
  setRobotMood('idle');
  clearTimeout(robotOneShotLingerTimer);
  robotOneShotLingerTimer = setTimeout(() => {
    robotOneShotLingerTimer = null;
    robotListenBubble(false);
    if (robotListenOn) syncRobotListen();
  }, 4500);
}
function robotHear(text){
  /* v1.4.5 — 한국어 모드에서 영어 발화 → 영어 인터뷰 자동 전환·진입 */
  try { const auto = autoEnglishFromKorean(text); if (auto){ executeRobotCommand(auto, 'voice'); return; } } catch(e){}
  const cmd = parseRobotCommand(text);
  /* 지금은 unknown 도 버리지 않고 방금 들린 말을 확인해 주며 안내한다 */
  executeRobotCommand(cmd, 'voice');
}
function handleRobotChip(text){
  const cmd = parseRobotCommand(text);
  executeRobotCommand(cmd, 'chip');
  try { const ov = $('#ovRobot'); if (ov && !ov.hidden) closeOverlay('ovRobot'); } catch(e){}
}
function executeRobotCommand(cmd, source){
  switch (cmd.intent){
    case 'start': return doRobotStart(cmd);
    case 'special': return doRobotExecStart(cmd);
    case 'execguide': return robotInRoom() ? openRoomGuide(cmd.lang || ai.lang || interviewLang) : openExecGuide(cmd.lang || interviewLang);
    case 'sample': return robotInRoom() ? showModelAnswerNow() : Robot.say('면접 화면에서 “모범답안”이라고 말하면 바로 보여드릴게요.');
    case 'samplemore': return robotInRoom() ? nextModelAnswerNow() : Robot.say('면접 화면에서 “또 다른 모범답안”이라고 말하면 새로운 예시를 들려드릴게요.');
    case 'intenthelp': return robotInRoom() ? speakCoachGuide('intent') : Robot.say('면접 화면에서 “면접관의 의도가 뭐야?”라고 말하면 설명해 드릴게요.');
    case 'strategyhelp': return robotInRoom() ? speakCoachGuide('strategy') : Robot.say('면접 화면에서 “답변 전략 알려줘”라고 말하면 코칭해 드릴게요.');
    case 'guidehelp': return robotInRoom() ? speakCoachGuide('intentstrategy') : Robot.say('면접 화면에서 “면접 가이드 알려줘”라고 말하면 지금 질문의 면접관 의도·답변 전략·주의할 점을 읽어드릴게요.');
    case 'cautionhelp': return robotInRoom() ? speakCoachGuide('caution') : Robot.say('면접 화면에서 “주의할 점 알려줘”라고 말하면 꼭 주의할 점을 읽어드릴게요.');
    /* v1.6.1 — 면접 중·리포트 화면의 “면접 코칭/코칭 부탁”은 03 사람 예약 탭이 아니라 AI 1:1 옆자리 코치로.
       홈 화면은 기존대로 03 면접관·코칭 탭 안내. */
    case 'coaching': return (robotInRoom() || onReportView()) ? routeCoachingCommand(cmd, source || 'voice') : openCoachingTab(source || 'voice');
    case 'aicoach': return openAiSideCoach(cmd.raw || cmd.text);
    case 'qvarhelp': return robotInRoom() ? speakQvarHelp(cmd.qvar == null ? null : cmd.qvar) : Robot.say('면접 화면에서 “이런 질문은 어떤 식으로 해?”라고 말하면 같은 의도의 다른 질문 유형을 들려드릴게요.');
    case 'pause': return Flow.pause();
    case 'resume': return Flow.resume();
    case 'stop': return Flow.stopInterview();
    case 'next':
      if (robotInRoom() && skipRoomQuestion()) return;
      if (ai.phase === 'coaching' && ai.pendingNext){ goNext(); }
      else if (ai.phase === 'answering'){ Robot.say('답변을 마치면 다음 질문으로 넘어가요. “제출”이라고 말하거나 말을 멈춰 주세요.'); }
      else if (!robotInRoom() && source !== 'chip'){ return robotSkipToMain(); }
      else { Robot.say('지금은 넘어갈 질문이 없어요.'); }
      return;
    case 'repeat': return replayQuestionNow();
    case 'retry': return retryAnswerNow();
    case 'edit': return editAnswerNow();
    case 'myanswer': return replayMyAnswerNow();
    case 'submit':
      if (ai.phase === 'answering' && $('#ansInput') && $('#ansInput').value.trim().length >= 5) submitAnswer();
      else Robot.say('아직 제출할 답변이 없어요. 🎤로 답변을 말해 보세요.');
      return;
    case 'skip':
      if (robotInRoom() && skipRoomQuestion()) return;
      if (ai.phase === 'coaching') goNext();
      else if (!robotInRoom() && source !== 'chip'){ return robotSkipToMain(); }
      else Robot.say('답변을 말하고 “제출”이라고 하거나, 핸즈프리로 말을 멈춰 주세요.');
      return;
    case 'count':
      if (cmd.count){
        if (!$('#aiRoom').hidden && (ai.phase === 'answering' || ai.phase === 'coaching')){
          ai.maxQuestions = cmd.count; roomHeader();
          Robot.say(`문항 수를 ${cmd.count}개로 바꿨어요.`);
        } else {
          ai.nextMaxQuestions = cmd.count;
          Robot.say(`다음 면접은 ${cmd.count}문항으로 준비할게요.`);
        }
      }
      return;
    case 'mute': setMuted(true); Robot.say('음소거했어요. 다시 들으려면 “소리 켜”라고 말해 주세요.'); return;
    case 'unmute': setMuted(false); Robot.say('소리를 켰어요.'); return;
    case 'voice': return setVoiceGender(cmd.voice);
    case 'company':
      Robot.say(`${cmd.company || ai.company || '기업'} 기업 정보와 평판 브리핑을 열어 드릴게요.`, { speak: source === 'voice' || robotVoiceTurn, ms: 4500 });
      return openCompanyBrief(cmd.company || ai.company || '');
    case 'lang':
      if (robotInRoom()) return switchRoomLang(cmd.lang);
      setInterviewLang(cmd.lang); Robot.say(cmd.lang === 'en' ? '영어 면접으로 바꿨어요.' : '한국어 면접으로 바꿨어요.', { speak: source === 'voice' }); return;
    case 'tab': switchTab(cmd.tab); Robot.say(({ talk:'면접 후기 화면으로 이동할게요.', live:'실전 면접관 화면으로 이동할게요.', biz:'기업·행사 화면으로 이동할게요.', ai:'AI 모의면접 홈으로 이동할게요.' })[cmd.tab] || '', { speak: source === 'voice' || robotVoiceTurn, ms: 3500 }); return;
    case 'help': Robot.say('“삼성전자 면접인데 질문 10개 집중 해줘”, “토스 마케팅 면접 10개 해줘”, “영어 면접 시작”, “다음 질문”, “다시 들려줘”, “내 답변 들려줘”, “답변 수정”, “잠깐 멈춰”, “계속”, “그만”이라고 말해 보세요.', { speak: source === 'voice' }); return;
    /* 인사·마이크 테스트(“지금 잘 들리나요?”, “안녕”, “여보세요”) → 다정하게 대화형 응답 + 이어 듣기 */
    case 'chat': return robotReplyAndKeepListening(ROBOT_CHAT_REPLY);
    /* 그 밖의 알 수 없는 말 → 방금 들린 말을 확인해 주며 안내 (인식 실패처럼 말하지 않는다) */
    /* v1.4.13 — 앞말이 잘린 부분 발화면 긴 TTS 없이 토스트만 띄우고 조용히 계속 듣는다 */
    case 'unknown': {
      if (source === 'chip') return;
      const rawU = cmd.raw || cmd.text || '';
      /* v1.5 — 자연어 LLM 모드: 어떤 직무·회사·상황을 자연어로 말해도 되묻지 않고 즉시 맞춤 면접으로 */
      try { if (window.V15 && typeof V15.nlStart === 'function' && V15.nlStart(rawU)) return; } catch(e){}
      if (isPartialUtterance(rawU)) return robotPartialListen(rawU);
      return robotReplyAndKeepListening(robotUnknownReplyText(rawU));
    }
    default: return;
  }
}
function doRobotStart(cmd){
  const lang = cmd.lang || interviewLang;
  let job = null;
  if (cmd.job) job = lang === 'en' ? (cmd.jobEn || JOB_EN_EXT[cmd.job] || cmd.job) : cmd.job;
  else if (lang === 'en' && cmd.jobEn) job = cmd.jobEn;
  if (!job){
    const saved = readJSON(WEB_KEYS.lastJob) || {};
    const other = lang === 'en' ? 'ko' : 'en';
    if (saved[lang]) job = saved[lang];
    else if (saved[other]) job = lang === 'en' ? (JOB_EN_EXT[saved[other]] || 'New Grad') : saved[other];
    else if (lang === interviewLang && $('#aiJob') && $('#aiJob').value.trim()) job = $('#aiJob').value.trim();
    else job = lang === 'en' ? 'New Grad' : '신입 공채';
  }
  /* v1.6.2 — 가짜 1~2글자 직무명은 기본 직무명으로 */
  job = sanitizeJobName(job, lang === 'en' ? 'Core Role' : '핵심 직무');
  switchTab('ai');
  if (ai.phase === 'answering' || ai.phase === 'coaching') Flow.reset();
  showAIView('home');
  setInterviewLang(lang, true);
  renderLang();
  if (cmd.persona){ ai.persona = cmd.persona; renderPersonas(); }
  $('#aiJob').value = job;
  const saved = readJSON(WEB_KEYS.lastJob) || {}; saved[lang] = job; LS.set(WEB_KEYS.lastJob, JSON.stringify(saved));
  /* 회사명 · 문항 수(집중 모드) — startInterview가 읽어 간다 */
  ai._pendingSetup = { company: cmd.company || '', maxQuestions: cmd.count || 6 };
  const label = [cmd.company, job].filter(Boolean).join(' ');
  const langTxt = lang === 'en' ? ' 영어' : '';
  /* v1.5.1 — 인사 TTS 는 말풍선으로만: 종전에는 인사 TTS 를 먼저 말하고 최대 2.2초 뒤 잘라낸 뒤 질문 음성을 틀어
     “시작하자마자 1~2초 멈칫하는 버퍼링”이 생겼다. 방으로 바로 들어가 질문 음성을 즉시 재생한다. */
  Robot.say(`좋아요, ${label || '면접'}${langTxt} 면접${cmd.count ? ' ' + cmd.count + '문항 집중' : ''}으로 바로 들어갈게요!`, { speak: false, ms: 6000 });
  startInterview();
}

/* ── 키보드 없이 조작하는 음성 명령 도우미들 ── */
function replayQuestionNow(){
  if ($('#aiRoom').hidden || ai.phase !== 'answering'){ Robot.say('지금은 들려드릴 질문이 없어요.'); return; }
  if (curAudioSrc){ playQuestionAudio(); }
  else if (ai.currentMain){ setRobotMood('speaking'); TTS.speak(ai.currentMain, { lang: ai.lang, gender: voiceGender, force: !audioMuted }); }
  Robot.say('질문을 다시 들려드려요.', { speak: false, ms: 2500 });
}
function retryAnswerNow(){
  if (ai.phase !== 'answering'){ Robot.say('지금은 다시 녹음할 답변 단계가 아니에요.'); return; }
  if ($('#ansInput')) $('#ansInput').value = '';
  if (typeof updateCount === 'function') updateCount();
  if (Rec.active) Rec.cancel();
  setTimeout(() => {
    if (ai.phase !== 'answering') return;
    if (handsFree && !Flow.paused) Flow.startListening(); else Rec.start('answer');
  }, 280);
  Robot.say('다시 말씀해 주세요.', { speak: false, ms: 2500 });
}
function editAnswerNow(){
  if (ai.phase !== 'coaching'){ Robot.say('코칭 화면에서 “답변 수정”이라고 하면 답변을 고칠 수 있어요.'); return; }
  const cards = $$('#chatLog .coach');
  const cur = cards[cards.length - 1];
  if (cur) editLastAnswer(cur);
}
function replayMyAnswerNow(){
  let btn = null;
  const cards = $$('#chatLog .coach');
  for (let i = cards.length - 1; i >= 0 && !btn; i--){ btn = cards[i].querySelector('[data-answer-audio]'); }
  if (btn){ toggleAnswerAudio(btn); return; }
  const repBtns = $$('#reportWrap .answer-audio-btn');
  if (repBtns.length){ toggleAnswerAudio(repBtns[repBtns.length - 1]); return; }
  Robot.say('아직 다시 들려드릴 내 답변 음성이 없어요. 🎤 버튼으로 말해서 답하면 내 목소리를 다시 들을 수 있어요.');
}

/* ── ② 면접픽 AI 코치 캐릭터 '피키(PICKY)' + 면접관 임원 아바타 — v1.4.10 ── */
/* AI 코치(환영·플로팅 버튼·코치 시트)는 피키 아트를 유지하고, 면접관 역할 선택 카드(.vo-face·.co-face)에는
   정장 남성/여성 임원 아바타를 각각 보여줍니다. 기존 남/여 슬롯(char-wrap data-char)과 목소리 성별 선택 동기화는 그대로 */
const PICKY_ART = '<span class="picky-art ch-bob"><img class="picky-img" src="assets/picky-coach.png" alt="" draggable="false" decoding="async"></span>';
const EXEC_AVATAR = {
  male: '<span class="exec-art ch-bob"><img class="exec-img" src="assets/exec-male.png" alt="" draggable="false" decoding="async"></span>',
  female: '<span class="exec-art ch-bob"><img class="exec-img" src="assets/exec-female.png" alt="" draggable="false" decoding="async"></span>'
};
const CHAR_SVG = {
  male: PICKY_ART,
  female: PICKY_ART
};

let assistantChar = 'male';
try { const c = LS.get('myeonjeopon.web.char'); if (c === 'female' || c === 'male') assistantChar = c; } catch(e){}
function setAssistantChar(g, silent){
  if (g !== 'male' && g !== 'female') return;
  assistantChar = g;
  LS.set('myeonjeopon.web.char', g);
  ['#dockChar', '#sheetAvatar', '#welcomeChar'].forEach(sel => { const el = $(sel); if (el) el.dataset.char = g; });
  $$('#charPick .char-opt').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.char === g)));
  if (!silent) toast(g === 'female' ? '👩 여성 임원 목소리로 바꿨어요.' : '👨 남성 임원 목소리로 바꿨어요.');
}

/* ── ③ 토글 · 설정 도우미 ── */
function setMuted(on){
  if (audioMuted === !!on) return;
  audioMuted = !!on;
  const b = $('#btnMute');
  if (b){ b.setAttribute('aria-pressed', String(audioMuted)); b.textContent = audioMuted ? '🔊 소리 켜기' : '🔇 음소거'; }
  if (audioMuted){
    try { $('#qAudio').pause(); } catch(e){}
    stopModelAudio();
    if (ansAudioEl){ try { ansAudioEl.pause(); } catch(e){} if (ansAudioBtn){ setAnsAudioBtn(ansAudioBtn, false); ansAudioBtn = null; } }
    TTS.cancel();
  }
}
function setVoiceGender(g){
  if (g !== 'male' && g !== 'female') return;
  voiceGender = g;
  LS.set('myeonjeopon.voice', g);
  renderVoicePick();
  setAssistantChar(g, true);
  const note = $('#raNote'); if (note) note.textContent = VOICE_LABEL[voiceGender] + (ai.lang === 'en' ? ' · English voice' : ' 목소리');
  toast(g === 'female' ? '👩 여성 임원 목소리로 바꿨어요.' : '👨 남성 임원 목소리로 바꿨어요.');
  Robot.say(g === 'female' ? '여성 임원 목소리로 바꿨어요.' : '남성 임원 목소리로 바꿨어요.', { speak: robotVoiceTurn });
}
function setInterviewLang(lang, silent){
  if (lang !== 'ko' && lang !== 'en') return;
  if (interviewLang === lang){ renderLang(); return; }
  interviewLang = lang;
  LS.set('myeonjeopon.lang', lang);
  renderLang();
  if (!silent) toast(lang === 'en' ? '🇺🇸 영어 면접으로 바꿨어요. 질문·모범답안·음성까지 영어로 나옵니다.' : '🇰🇷 한국어 면접으로 바꿨어요.');
}
function setHandsFree(v, silent){
  handsFree = !!v;
  LS.set(WEB_KEYS.hf, handsFree ? '1' : '0');
  const b = $('#btnHF');
  if (b){ b.setAttribute('aria-pressed', String(handsFree)); b.textContent = handsFree ? '🤖 핸즈프리 ON' : '🤖 핸즈프리 OFF'; }
  const a = $('#swHFHome'); if (a) a.checked = handsFree;
  const c = $('#swHF2'); if (c) c.checked = handsFree;
  if (!silent) toast(handsFree ? '🤖 핸즈프리 ON — 질문 → 자동 녹음 → 코칭 → 다음 질문이 자동으로 이어져요.' : '✋ 수동 모드 — 🎤 버튼을 눌러 직접 조작해요.');
  if (!$('#aiRoom').hidden && ai.phase === 'answering'){
    if (handsFree && Flow.state === 'idle') Flow.onQuestionShown();
    if (!handsFree && Flow.state !== 'idle'){ Flow._clear(); TTS.cancel(); if (Rec.active) Rec.cancel(); Flow.state = 'idle'; setFlowStrip('idle', '✋ 수동 모드 — 🎤 버튼을 눌러 답해 보세요'); }
  }
}
function openRobotSheet(){
  const sw = $('#swRobotListen'); if (sw) sw.checked = robotListenOn;
  const hf = $('#swHF2'); if (hf) hf.checked = handsFree;
  const rv = $('#swRobotVoice'); if (rv) rv.checked = robotVoiceOn;
  openOverlay('ovRobot');
}
function onAIViewChange(name){
  if (robotOneShotActive){
    setRobotMood('listening');
  } else if (name === 'room') setRobotMood(Flow.paused ? 'paused' : (Rec.active ? 'answering' : (robotListenOn && robotCanListen() ? 'listening' : 'idle')));
  else setRobotMood(robotListenOn && robotCanListen() ? 'listening' : 'idle');
  try { refreshSpeechRecNotice(); } catch(e){}
  try { syncRobotListen(); } catch(e){}
}

/* ── ④ 웹앱 초기화 ── */
function initWeb(){
  setHandsFree(handsFree, true);
  try { Rec.setUI(false); } catch(e){}
  const rv = $('#swRobotVoice');
  if (rv){ rv.checked = robotVoiceOn; rv.addEventListener('change', () => { robotVoiceOn = rv.checked; LS.set(WEB_KEYS.robotVoice, robotVoiceOn ? '1' : '0'); if (!robotVoiceOn) TTS.cancel(); }); }
  const btnMic = $('#btnMic');
  if (btnMic) btnMic.addEventListener('click', () => {
    /* v1.6.1 — “그만·멈춰·잠깐…”으로 조용히 멈춘 뒤 🎤를 누르면 그 자리에서 바로 이어서 듣는다 */
    try { if (Flow.paused && ai.phase === 'answering'){ Flow.paused = false; Flow.state = 'idle'; } } catch(e){}
    if (handsFree && !Flow.paused) Flow.retries = 0;
    /* v1.4.5 — AI가 말하는 중 마이크 버튼을 누르면 즉시 말 끊고 바로 답변 듣기 */
    if (TTS.speaking){ try { bargeInTap(); return; } catch(e){} }
    Rec.start('answer');
  });
  const btnJobMic = $('#btnJobMic');
  if (btnJobMic) btnJobMic.addEventListener('click', () => Rec.start('job'));
  const btnHF = $('#btnHF');
  if (btnHF) btnHF.addEventListener('click', () => setHandsFree(!handsFree));
  /* v1.4.2 — 영어 면접방 상단 🇰🇷 한국어로 바꾸기 원탭 버튼 */
  const btnRoomKo = $('#btnRoomKo');
  if (btnRoomKo) btnRoomKo.addEventListener('click', () => switchRoomLang('ko'));
  /* v1.4.4 — 모범답안 시뮬레이션 상태 바(탭하면 멈춤) + 원탭 중단 바(말 끊고 말하기) */
  const simBar = $('#simBar');
  if (simBar) simBar.addEventListener('click', () => { try { stopModelSimulation(); } catch(e){} });
  const bargeBar = $('#bargeBar');
  if (bargeBar) bargeBar.addEventListener('click', () => { try { bargeInTap(); } catch(e){} });
  /* v1.4.18 — 03 면접관·코칭 탭의 🔊 코칭 안내 듣기 버튼 */
  const btnCoachVoice = $('#btnCoachVoice');
  if (btnCoachVoice) btnCoachVoice.addEventListener('click', () => { try { speakCoachingTabGuide({ lang: coachingGuideLang(), source: 'button' }); } catch(e){} });
  /* v1.4.9 — 루브릭 카드·모범답안 미리보기 카드의 음성/변주 버튼 (동적 DOM 이라 위임) */
  const coachChat = $('#chatLog');
  if (coachChat) coachChat.addEventListener('click', e => {
    const btn = e.target && e.target.closest ? e.target.closest('[data-er-act],[data-cp-act]') : null;
    if (btn){ try { handleCoachUIAction(btn); } catch(err){} }
  });
  const swHFHome = $('#swHFHome');
  if (swHFHome) swHFHome.addEventListener('change', e => setHandsFree(e.target.checked));
  const swHF2 = $('#swHF2');
  if (swHF2) swHF2.addEventListener('change', e => setHandsFree(e.target.checked));
  const qAudio = $('#qAudio');
  if (qAudio){
    qAudio.addEventListener('ended', () => {
      /* v1.5.1 — 질문 오디오가 끝난 순간 감시 스트림(getUserMedia)을 바로 놓아 쿨다운을 앞당기고
         SpeechRecognition 전환을 빠르게 한다(끝난 뒤 첫 음절을 놓치지 않도록) */
      try { if (typeof SmartBarge !== 'undefined'){ SmartBarge.disarm(); SmartBarge.onMediaEnd(); } } catch(e){}
      setRobotMood(Rec.active ? 'answering' : 'idle'); Flow.onQuestionAudioEnd();
    });
    qAudio.addEventListener('play', () => { if (!Rec.active) setRobotMood('speaking'); syncRobotListen(); try { if (typeof SmartBarge !== 'undefined') SmartBarge.onMediaStart(); } catch(e){} });
    qAudio.addEventListener('pause', () => { try { if (typeof SmartBarge !== 'undefined') SmartBarge.onMediaEnd(); } catch(e){} if (!Rec.active && !(robotListenOn && robotCanListen())) setRobotMood('idle'); syncRobotListen(); });
  }
  const btnReplay = $('#btnReplay');
  if (btnReplay) btnReplay.addEventListener('click', () => {
    if (!curAudioSrc && ai.currentMain && ai.phase === 'answering'){
      setRobotMood('speaking');
      TTS.speak(ai.currentMain, { lang: ai.lang, gender: voiceGender, force: !audioMuted });
    }
  });
  const robotBtn = $('#robotBtn');
  if (robotBtn){
    /* 탭 = 바로 말 걸기(1회 집중 듣기) · 길게 누르면 설정/명령 시트 */
    let lpTimer = null, longPressed = false;
    const cancelLp = () => { clearTimeout(lpTimer); lpTimer = null; };
    robotBtn.addEventListener('pointerdown', () => {
      longPressed = false;
      cancelLp();
      lpTimer = setTimeout(() => {
        lpTimer = null; longPressed = true;
        try { clearTimeout(robotOneShotLingerTimer); robotOneShotLingerTimer = null; stopRobotOneShot(true); } catch(e){}
        openRobotSheet();
      }, 550);
    });
    ['pointerup','pointerleave','pointercancel','pointerout'].forEach(ev => robotBtn.addEventListener(ev, cancelLp));
    robotBtn.addEventListener('contextmenu', e => e.preventDefault());
    robotBtn.addEventListener('click', () => {
      if (longPressed){ longPressed = false; return; }
      startRobotOneShot();
    });
  }
  const rbStop = $('#robotListenStop');
  if (rbStop) rbStop.addEventListener('click', () => stopRobotOneShot());
  const rbSet = $('#robotSettingsBtn');
  if (rbSet) rbSet.addEventListener('click', () => {
    clearTimeout(robotOneShotLingerTimer); robotOneShotLingerTimer = null;
    stopRobotOneShot(true);
    openRobotSheet();
    try { if (robotListenOn) syncRobotListen(); } catch(e){}
  });
  const swRL = $('#swRobotListen');
  if (swRL) swRL.addEventListener('change', e => setRobotListen(e.target.checked));
  const cmds = $('#robotCmds');
  if (cmds) cmds.addEventListener('click', e => { const b = e.target.closest('[data-cmd]'); if (b) handleRobotChip(b.dataset.cmd); });
  /* 리포트의 QA 목록 — 내 답변 다시 듣기 버튼 */
  document.addEventListener('click', e => {
    const ab = e.target.closest && e.target.closest('[data-answer-src]');
    if (ab) toggleAnswerAudio(ab);
    if (e.target.closest && e.target.closest('#ovRobot [data-close]')) setTimeout(() => { try { syncRobotListen(); } catch(err){} }, 0);
  });

  /* AI 코치 피키 아트 + 면접관 임원 아바타 주입 · 목소리 성별 선택 동기화 */
  if (!LS.get('myeonjeopon.web.char')) assistantChar = voiceGender === 'female' ? 'female' : 'male';
  const charHTML = '<span class="char" data-char="male">' + CHAR_SVG.male + '</span><span class="char" data-char="female">' + CHAR_SVG.female + '</span>';
  const execHTML = '<span class="char" data-char="male">' + EXEC_AVATAR.male + '</span><span class="char" data-char="female">' + EXEC_AVATAR.female + '</span>';
  $$('.char-wrap').forEach(el => {
    if (!el.innerHTML.trim()) el.innerHTML = (el.classList.contains('vo-face') || el.classList.contains('co-face')) ? execHTML : charHTML;
    if (!el.dataset.char) el.dataset.char = assistantChar;
  });
  setAssistantChar(assistantChar, true);
  const charPick = $('#charPick');
  if (charPick) charPick.addEventListener('click', e => {
    const b = e.target.closest('.char-opt'); if (!b) return;
    setAssistantChar(b.dataset.char);
    setVoiceGender(b.dataset.char);
  });
  const voiceChips = $('#voiceChips');
  if (voiceChips) voiceChips.addEventListener('click', e => {
    const b = e.target.closest('[data-voice]');
    if (b) setTimeout(() => setAssistantChar(voiceGender, true), 0);
  });

  /* 첫 탭에서 AI 비서 '항상 듣기' 자동 켜기 — 키보드 없이 말로만 조작하는 UX */
  autoListenArmed = true;
  try { if (LS.get('myeonjeopon.web.robotAuto') === '0') autoListenArmed = false; } catch(e){}
  document.addEventListener('pointerdown', () => {
    if (!autoListenArmed) return;
    if (typeof Intro !== 'undefined' && Intro.isOpen()) return; /* v1.4.12: 오프닝 터치는 오프닝 버튼이 받는다 */
    if (typeof Welcome !== 'undefined' && Welcome.isOpen()) return; /* v1.4: 첫 터치는 환영 인사·대화가 이어받는다 */
    autoListenArmed = false;
    if (!robotListenOn && SpeechRec) setRobotListen(true);
  }, { passive: true });

  setRobotMood('idle');
  try { refreshSpeechRecNotice(); } catch(e){}
  /* v1.4.14 — 페이지에 들어갈 때마다 피키 오프닝 먼저(첫 방문·재방문 구분 없이 항상) · 웰컴 TTS·환영 오버레이는 오프닝이 닫힌 뒤에만 */
  let introShown = false;
  try { if (typeof Intro !== 'undefined') introShown = Intro.openOnLoad(); } catch(e){ introShown = false; }
  try { if (!introShown && typeof Welcome !== 'undefined') Welcome.start(); } catch(e){}
  /* PWA 서비스 워커 (https 또는 localhost 에서만) — v1.4.3: 새 배포 즉시 반영 (reg.update + controllerchange) */
  try {
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)){
      window.addEventListener('load', () => {
        const hadCtrl = !!navigator.serviceWorker.controller;
        let swReloaded = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          /* 새 버전 SW 가 활성화(claim)되면 즉시 최신 화면으로 전환 — 첫 설치 때는 새로고침하지 않는다 */
          if (!hadCtrl || swReloaded) return;
          swReloaded = true;
          try { window.location.reload(); } catch(e){}
        });
        navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
          const poke = () => { try { reg.update(); } catch(e){} };
          poke();
          /* 탭이 다시 보이거나 포커스를 받을 때·1분마다 sw.js 변경 확인 → 새 버전이 있으면 즉시 설치·활성화 */
          document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') poke(); });
          window.addEventListener('focus', poke);
          setInterval(poke, 60000);
        }).catch(() => {});
      });
    }
  } catch(e){}
  /* 진단·테스트용 훅 */
  window.MO = {
    version: '1.6.2',
    SR_SAMSUNG_SILENCE_MS, SR_CONT_MAX_ENDS, STT_FAIL_LIMIT,
    parseRobotCommand, silenceDecision, handleRobotChip, robotHear, toggleAnswerAudio, setAssistantChar,
    dynamicJobFromText, isBareInterviewStart, extractJobFromText,
    ttsMaxMs, shortVoiceLine, coachVoiceLine, REC_LIMITS, FLOW_DELAYS, ROOM_CMD_STABILIZE_MS, REC_SR_RESTART_MS, REC_SR_RESUME_MS,
    SR_FRESH_RESTART, SR_MIC_COOLDOWN_MS, IS_SAMSUNG_BROWSER, WELCOME_MAX_EMPTY_ENDS, WELCOME_SR_RETRY_MS, WELCOME_LISTEN_DEADLINE_MS,
    looseRoomCommand, coachOnboardingTurn, welcomeState,
    startRobotOneShot, stopRobotOneShot,
    parseRoomVoiceCommand, interceptRoomVoiceCommand, executeRoomVoiceCommand, switchRoomLang,
    showModelAnswerNow, skipRoomQuestion, resumeAnsweringFromPreview, acceptAnswerFromPreview, openRoomGuide,
    SR_MAX_ALT, fuzzyMatchCommand, hangulToJamo, jamoSimilarity, srAltTexts, pickBestAltText,
    simulateModelAnswer, stopModelSimulation, modelSim: ModelSim, bargeIn: BargeIn, bargeInTap, stopBargeInWatch, bargeInSpeak,
    switchRoomJob, BARGE_HOLD_RE, ROOM_JOB_SWITCH_RE, BARGE_START_DELAY_MS, BARGE_RESTART_MS,
    BARGE_VAD_GUARD_MS, BARGE_CAPTURE_MS, isEnglishUtterance, autoEnglishFromKorean, resumeModelSim,
    BARGE_MIC_WATCH, BARGE_ECHO_RISK, ttsChunks, ttsChunkLimit, TTS_CHUNK_CHARS, TTS_CANCEL_GAP_MS,
    smartBarge: SmartBarge, SMART_BARGE, sbVad: { newState: sbVadNewState, reset: sbVadReset, step: sbVadStep, percentile: sbVadPercentile, threshold: sbVadThreshold }, SampleGen, EXEC_V149, nextModelAnswerNow, speakCoachGuide, speakQvarHelp, speakCoachScript,
    handleCoachUIAction, roomSampleItem, coachIntentScript, coachStrategyScript, coachCautionScript, coachIntentStrategyScript, coachQvarScript,
    ROOM_COACHING_RE, ROOM_GUIDEHELP_RE, ROOM_CAUTION_RE, openCoachingTab, speakCoachingTabGuide, coachingGuideLang, COACHING_GUIDE_SCRIPT,
    CoachTab, mergeStreamText, filterCumulativeAlts, COACH_GUIDE_TEXT_KO: COACHING_GUIDE_SCRIPT.ko,
    simulateRobotHeard(text, isFinal){ return applyRobotOneShotResult(isFinal ? String(text || '') : '', isFinal ? '' : String(text || '')); },
    simulateTranscript(text, isFinal){
      if (!Rec.active) return false;
      if (isFinal) Rec.srFinal += ' ' + text; else Rec.srInterim = text;
      Rec.markSpeechFromSR();
      Rec.applyTranscript(true);
      return true;
    },
    isAndroid: IS_ANDROID, srOnlyAndroid: SR_ONLY_ANDROID,
    ROBOT_CHAT_REPLY, robotUnknownReplyText, isPartialUtterance, PARTIAL_FRAGMENT_RE, PARTIAL_PROMPT_TEXT, PARTIAL_JOB_RE,
    ROBOT_SKIP_RE, robotPartialListen, robotSkipToMain,
    getAnswerUrl(){ return Rec.lastUrl; },
    getState(){
      return {
        handsFree, robotListenOn, robotVoiceOn, interviewLang, voiceGender, assistantChar, audioMuted,
        tab: currentTab, phase: ai.phase, stage: ai.stage, inTail: ai.inTail, answers: ai.answers.length,
        job: ai.job, persona: ai.persona, company: ai.company || '', maxQuestions: ai.maxQuestions || 6,
        flow: Flow.state, flowPaused: Flow.paused,
        recActive: Rec.active, recStarting: Rec.starting, hasAudio: !!Rec.lastUrl, recSupported: REC_SUPPORTED,
        recSrOnly: !!Rec.srOnly, recHasStream: !!Rec.stream, recHasAnalyser: !!Rec.analyser, isAndroid: IS_ANDROID,
        recServerStt: !!Rec.serverStt, recContEnds: Rec.srContEnds || 0, recSttBroken: !!Rec.sttBroken, sttFailStreak,
        srPulseShown: !!(document.getElementById('srPulse') && !document.getElementById('srPulse').hidden),
        srPulseState: (function(){ const e = document.getElementById('srPulse'); return (e && e.dataset) ? (e.dataset.state || '') : ''; })(),
        robotListenRunning: robotSRRunning, robotOneShot: robotOneShotActive,
        micOwner: (typeof MicLock !== 'undefined' ? MicLock.owner : null),
        pikiState: (function(){ const b = document.getElementById('robotBtn'); return b ? (b.dataset.pikiState || b.dataset.mood || '') : ''; })(),
        robotStateText: (function(){ const e = document.getElementById('robotState'); return e ? (e.textContent || '') : ''; })(),
        robotBubbleText: (function(){ const e = document.getElementById('robotBubble'); return (e && !e.hidden) ? (e.textContent || '') : ''; })(),
        welcomeSuppressed: !!Welcome.suppressed,
        promoPlaying: Array.from(document.querySelectorAll('video')).some(v => v && !v.paused),
        srSilenceMs: REC_LIMITS.srSilenceMs, srNoSpeech: Rec.srNoSpeech || 0,
        speechRec: !!SpeechRec, ttsSupported: TTS_SUPPORTED, view: $('#aiRoom').hidden === false ? 'room' : ($('#aiReport').hidden === false ? 'report' : ($('#aiAnalyzing').hidden === false ? 'analyzing' : (($('#aiResumeCoach') && !$('#aiResumeCoach').hidden) ? 'resumeCoach' : 'home'))),
        mode: ai.mode || 'standard', execSet: ai.execSet || '', execCount: (ai.execQueue || []).length, execLang: ai.lang,
        resumeDifficulty: ai.resumeDifficulty || '', resumeCount: (ai.resumeQueue || []).length, resumeStage: ai.stage,
        deepEndsAt: ai.deepEndsAt || 0, deepExpired: !!ai.deepExpired, deepWarned5: !!ai.deepWarned5,
        deepTimerVisible: !!(document.getElementById('deepTimer') && !document.getElementById('deepTimer').hidden),
        deepTimerText: (document.getElementById('deepTimerVal') && document.getElementById('deepTimerVal').textContent) || '',
        welcomeOpen: Welcome.isOpen(), welcomePhase: Welcome.phase, welcomeTapped: !!Welcome.tapped,
        welcomeAttempts: Welcome.attempts, welcomeEmptyEnds: Welcome.emptyEnds, welcomeBlockReason: Welcome.lastBlockReason || '',
        welcomeDiag: Welcome.lastDiag ? Object.assign({}, Welcome.lastDiag) : null,
        welcomeDiagText: (function(){ const el = document.getElementById('welcomeDiag'); return (el && !el.hidden) ? (el.textContent || '') : ''; })(),
        welcomeHandoffMs: Welcome.lastHandoffMs == null ? null : Welcome.lastHandoffMs,
        srFreshRestart: SR_FRESH_RESTART, srMicCooldownMs: SR_MIC_COOLDOWN_MS, isSamsungBrowser: IS_SAMSUNG_BROWSER,
        smartBargeReleasedAt: SmartBarge.releasedAt || 0, smartBargeMicFreeDelay: (typeof SmartBarge.micFreeDelay === 'function' ? SmartBarge.micFreeDelay() : 0),
        robotSR: !!robotSR,
        introOpen: typeof Intro !== 'undefined' && Intro.isOpen(), introSeen: typeof Intro !== 'undefined' && Intro.seen(), introReason: (typeof Intro !== 'undefined' ? Intro.reason : ''), introPlayFails: (typeof Intro !== 'undefined' ? Intro.playFails : 0),
        introPlayAttempts: (typeof Intro !== 'undefined' ? Intro.playAttempts : 0), introPoster: (typeof Intro !== 'undefined' ? !!Intro.poster : false), introGestureBound: (typeof Intro !== 'undefined' ? !!Intro.gestureBound : false),
        introWatchdogMs: (typeof Intro !== 'undefined' ? Intro.watchdogMs : 0), introWatchdogAt: (typeof Intro !== 'undefined' ? Intro.watchdogAt : 0), introLastClose: (typeof Intro !== 'undefined' ? (Intro.lastCloseWhy || '') : ''),
        preview: !!ai.preview, coachPreview: !!document.getElementById('coachPreview'), ttsSpeaking: !!TTS.speaking,
        coachGuideOpenCount: CoachTab.openCount, coachGuideSpeakCount: CoachTab.speakCount, coachGuideLastLang: CoachTab.lastLang,
        coachGuideLastScript: CoachTab.lastScript,
        coachGuideVisible: !!(document.getElementById('coachGuideSec') && !document.getElementById('coachGuideSec').closest('.tab').hidden),
        coachGuideScrollY: (function(){ const s = document.getElementById('coachGuideSec'); if (!s) return null; try { return Math.round(s.getBoundingClientRect().top); } catch(e){ return null; } })(),
        onbStep: welcomeState.step, onbLevel: welcomeState.level, onbLangSlot: welcomeState.lang, onbJob: welcomeState.job,
        simActive: !!ModelSim.active, simIdx: ModelSim.idx, simChunks: (ModelSim.chunks || []).length,
        simBarShown: !!document.getElementById('simBar') && !document.getElementById('simBar').hidden,
        bargeBarShown: !!document.getElementById('bargeBar') && !document.getElementById('bargeBar').hidden,
        bargeWatch: !!BargeIn.running,
        bargeAttempts: BargeIn.attempts, bargeRecent: (BargeIn.recent || []).length,
        bargeCapturing: !!BargeIn.capturing,
        bargeMicWatch: BARGE_MIC_WATCH, bargeEchoRisk: BARGE_ECHO_RISK, ttsChunks: (TTS._chunks || []).length,
        smartBargeEnabled: typeof SmartBarge !== 'undefined' && SmartBarge.enabled(),
        smartBargeActive: !!SmartBarge.active, smartBargeArmed: !!SmartBarge.armed, smartBargeFires: SmartBarge.fires || 0,
        smartBargeFloor: SmartBarge.echoFloor || 0, smartBargeNoiseFloor: SmartBarge.noiseFloor || 0, smartBargeThreshold: SmartBarge.threshold || 0,
        smartBargeHoldMs: SMART_BARGE.HOLD_MS, smartBargeBandLo: SMART_BARGE.BAND_LO_HZ, smartBargeBandHi: SMART_BARGE.BAND_HI_HZ,
        smartBargeHandoffMs: SmartBarge.handoffMs == null ? null : SmartBarge.handoffMs,
        recBargeHandoffMs: Rec.bargeHandoffMs == null ? null : Rec.bargeHandoffMs,
        smartBargeFireAt: SmartBarge.fireAt || 0,
        smartBargeRms: SmartBarge.lastRms || 0, smartBargeReason: SmartBarge.reason || '',
        smartBargeMedia: !!SmartBarge.media, simKind: ModelSim.kind || '', smartBargeGumCalls: SmartBarge.gumCalls || 0, smartBargeCalibrated: !!SmartBarge.calibrated, smartBargeSamples: SmartBarge.samples || 0
      };
    },
    flow: Flow, rec: Rec, tts: TTS, setHandsFree, setInterviewLang, setVoiceGender, doRobotStart,
    executeRobotCommand, startExecTrack, openExecGuide, buildExecQueue, buildExecCoach, EXEC_GUIDE,
    welcome: Welcome, WELCOME_GREET, intro: Intro, INTRO_CLIP, INTRO_CLIP_LONG, INTRO_WATCHDOG_MIN_MS, INTRO_WATCHDOG_MARGIN_MS,
    /* v1.5 — 이력서 맞춤 면접 · V15 모듈 연결용 훅 */
    ai, startResumeTrack, showAIView, switchTab, robotReplyAndKeepListening, roomHeader, addMessage, updateCount, submitAnswer,
    recResetDraft, goNext, finishInterview, renderReport, buildReport, setQuestionAudio, toast,
    openOverlay, closeOverlay,
    /* v1.5.2 — PICK LIVE(옆자리 AI 코치 · 이력서 히어로) 연결용 훅 */
    analyzeText, scoreAnswer, buildCoach, editLastAnswer, submitAnswer, startInterview, backToAnswering, splitCareerLine,
    cleanJobLabel, isCoachingAsk, appendDedupeText, interimRemainder,
    classifyAnswerIntent, handleAnswerAskIntent, handleAnswerSwitchIntent,
    /* v1.6.1 — 단일 마이크·짧은 발화 가드·AI 옆자리 코치 라우팅·회사명 엄격 필터 훅 */
    isQuietPauseUtterance, isTypedQuietPause, openAiSideCoach, routeCoachingCommand, COACH_TAB_EXPLICIT_RE, ROOM_AI_COACH_RE,
    answerClarifyMsg, isShortNonAnswer, isLooseNextCommand, isLooseStopCommand, isResumeCommand, ANSWER_MIN_ANSWER_CHARS,
    extractCompany, onReportView, quietPause(){ Flow.quietPause(); },
    startDeepTimer, stopDeepTimer, tickDeepTimer, finishDeepSession, isDeepSessionActive, reopenDifficultyPickerFromRoom,
    showResumeModelAnswer, localResumeModelAnswer, DEEP_SESSION_LIMIT_SEC, DEEP_WARN_SEC,
    /* v1.6.2 — 단일 마이크 락 · 지능형 경청/명령 분기 · 직무명 필터 · 홍보 영상 정지 훅 */
    MicLock, classifyRoomUtterance, robotHearRoomAware, quietTranscribeAnswer, pikiAnswerBubble, pikiCallAck,
    isValidJobName, sanitizeJobName, JOB_FAKE_STOP, ROOM_CALL_RE, ROOM_STRONG_CMD_RE, ROOM_CMD_SHORT_MAX,
    stopPromoVideos, upgradePreviewModelWithLive,
  };
}

/* ═══════════════════════════════════════════════════════════════
   myeonjeop-on-web v1.2 확장 (대표님 추가 지시 반영)
   ① 기업 소개 · 평판 · 주요 기사 브리핑 (면접 화면 · 02 탭 · 음성)
   ② 직무 2단계 드릴다운 (대분류 → 세부 직무)
   ③ 멘탈 · 동기부여 · 이미지메이킹 강의 (03 코칭 · 04 기업·행사)
   ═══════════════════════════════════════════════════════════════ */

/* ── ① 기업 브리핑 데이터 (체험용 예시 — 공개 정보를 참고한 가상 요약) ── */
const COMPANY_PROFILES = [
  { name:'삼성전자', keys:/삼성\s*전자|삼성|samsung/i, industry:'반도체 · 스마트폰 · 가전', size:'글로벌 대기업',
    summary:'메모리 반도체와 스마트폰·가전·디스플레이를 아우르는 글로벌 IT 대기업. 반도체(DS)·디바이스(DX) 두 축으로 움직이며, 최근에는 AI 서버용 HBM 메모리와 파운드리 경쟁력이 최대 화두입니다.',
    good:['신입 공채·직무 적합성 면접 기준이 구조화되어 있다는 평','데이터와 수치로 근거를 대는 사고를 중요하게 본다는 평','교육·복지·해외 경험 기회가 넓음','직무 전문성을 오래 키울 수 있는 환경'],
    caution:['“왜 삼성전자인가”와 지원 직무의 구체적 이해를 반드시 준비','HBM·파운드리·AI 반도체 같은 최근 산업 이슈를 알아야 질문이 이어짐','조용히 메모만 하는 면접 분위기에도 흔들리지 않기','영문 자기소개·영문 키워드 대비'],
    articles:[
      { title:'AI 반도체 경쟁과 HBM 로드맵', source:'종합 경제지', date:'2026.12', summary:'AI 서버 수요가 커지며 고대역폭 메모리(HBM)와 차세대 공정 수주 경쟁이 핵심 이슈로 부각.' },
      { title:'신입 채용, “직무 깊이”를 묻는다', source:'취업 전문 매체', date:'2026.11', summary:'직무 적합성과 문제 해결의 과정을 구체적으로 확인하는 질문이 늘었다는 분석.' },
      { title:'온디바이스 AI로 스마트폰·가전 차별화', source:'테크 매체', date:'2026.10', summary:'기기 안에서 AI를 처리하는 기능과 생태계 연결성이 신제품 경쟁력의 축으로 자리 잡는 흐름.' }
    ],
    tips:['지원 직무의 최근 이슈 1개 + 본인 경험 1개를 연결해 말하기','“입사 후 해보고 싶은 일”을 6개월 단위 행동으로 설명하기','팀 성과와 본인 기여를 분리해 말하고 수치를 붙이기'] },
  { name:'토스', keys:/토스|toss|비바리퍼블리카|viva/i, industry:'핀테크 · 금융 플랫폼', size:'핀테크 유니콘',
    summary:'간편 송금에서 출발해 증권·뱅크·페이·커머스까지 확장한 핀테크 플랫폼. “금융의 모든 순간을 쉽고 편하게”라는 방향으로 빠르게 실험하고 제품을 다듬는 조직 문화로 알려져 있습니다.',
    good:['직군 무관하게 “왜 토스인가”와 제품에 대한 진심을 본다는 평','자율과 속도, 오너십을 강조하는 문화','면접 질문이 실무·제품 중심으로 구체적이라는 후기','복지와 처우에 대한 만족도가 높다는 평'],
    caution:['토스 앱을 직접 써보고 개선점·인상적인 기능을 하나씩 준비','“자율적으로 일해 본 경험”과 실패 후 되돌아온 과정을 말할 준비','논리·수치·우선순위 판단을 꼬리질문으로 확인함','영어 가능 직무는 영어 면접이 병행될 수 있음'],
    articles:[
      { title:'토스, 금융 슈퍼앱 확장 가속', source:'핀테크 매체', date:'2026.12', summary:'증권·뱅크·페이를 잇는 통합 경험과 신규 서비스 출시가 이어지는 흐름.' },
      { title:'“작은 팀이 빠르게 실험한다” — 토스의 일하는 방식', source:'비즈니스 매체', date:'2026.11', summary:'의사결정 구조와 오너십 문화를 조명한 기사.' },
      { title:'채용 시장에서 토스가 원하는 인재상', source:'커리어 매체', date:'2026.10', summary:'직무 전문성과 함께 “제품을 좋아하는 사람”을 본다는 채용 담당자 인터뷰.' }
    ],
    tips:['토스 앱의 특정 기능 하나를 골라 “내가 PM이라면 이렇게 바꾸겠다”를 말하기','속도와 완성도 사이의 트레이드오프 경험을 수치와 함께 말하기','실패한 시도와 거기서 배운 점을 솔직하게'] },
  { name:'크레버스', keys:/크레버스|creverse|청담러닝|에듀/i, industry:'에듀테크 · 교육 서비스', size:'교육 기업',
    summary:'청담어학원 등 영어·학습 교육 브랜드를 운영하며 학습 관리와 콘텐츠·디지털 학습 서비스를 넓혀 가는 교육 기업. “어떻게 가르칠 것인가”보다 “어떻게 배우게 할 것인가”를 고민하는 조직으로 알려져 있습니다.',
    good:['교육·콘텐츠에 대한 애정과 현장 감각을 중요하게 본다는 평','운영·강사·개발 등 직무가 다양하고 팀 간 협업이 많음','고객(학생·학부모) 관점의 문제 해결을 강조'],
    caution:['교육 서비스 특성상 학부모·학생 관점의 상황 질문이 나올 수 있음','내가 배웠던 경험을 “고객의 변화”로 바꿔 말할 준비','디지털 전환·콘텐츠 사업 방향에 대한 관심을 보여주기'],
    articles:[
      { title:'에듀테크, “학습 데이터”로 차별화', source:'교육 전문지', date:'2026.12', summary:'학습 이력·진단 데이터를 활용한 맞춤 학습 서비스가 교육 업계의 주요 화두로 부상.' },
      { title:'교육 기업의 디지털 전환', source:'산업 매체', date:'2026.11', summary:'오프라인 학원과 온라인 학습을 잇는 하이브리드 모델이 확산되는 흐름.' },
      { title:'“가르치는 사람이 곧 콘텐츠” — 강사·운영 인재 채용', source:'커리어 매체', date:'2026.10', summary:'현장 경험과 콘텐츠 감각을 함께 가진 인재를 찾는다는 업계 관계자 인터뷰.' }
    ],
    tips:['내가 배움이 부족했던 순간을 어떻게 극복했는지 사례로 말하기','학생·학부모가 겪는 불편을 하나 골라 개선안 말하기','운영·콘텐츠·디지털을 연결해 본 경험 강조'] },
  { name:'네이버', keys:/네이버|naver/i, industry:'인터넷 플랫폼 · 검색 · 커머스', size:'대형 IT 플랫폼',
    summary:'검색에서 출발해 커머스·콘텐츠·클라우드·AI까지 넓힌 국내 최대 인터넷 플랫폼. 최근에는 자체 거대언어모델(하이퍼클로바X 계열)과 AI 서비스, 커머스 생태계가 핵심 축입니다.',
    good:['직무별 실무 면접의 깊이가 있다는 후기','기술·데이터 기반 의사결정을 강조','복지·근무 환경 만족도가 높다는 평'],
    caution:['“네이버가 지금 잘하는 것·아쉬운 것”을 한 가지씩 준비','AI·커머스·콘텐츠 등 사업 방향과 내 직무를 연결','자기소개에서 지원 직무 관련 프로젝트를 분명하게'],
    articles:[
      { title:'네이버, AI 서비스 경쟁력 강화', source:'테크 매체', date:'2026.12', summary:'검색·커머스·콘텐츠에 생성형 AI를 결합하는 서비스 개편이 이어지는 흐름.' },
      { title:'커머스·콘텐츠 생태계, “창작자와 함께”', source:'산업 매체', date:'2026.11', summary:'크리에이터·판매자 생태계를 키우는 전략이 주요 이슈로 다뤄짐.' },
      { title:'개발 직군 채용, 실무 설계 질문 늘어', source:'커리어 매체', date:'2026.10', summary:'기술 선택의 이유와 트레이드오프를 묻는 면접 문항이 늘었다는 분석.' }
    ],
    tips:['내가 자주 쓰는 네이버 서비스의 불편을 개선안으로 말하기','데이터로 문제를 정의해 본 경험을 수치와 함께','“왜 네이버인가”를 사업 방향과 연결'] },
  { name:'카카오', keys:/카카오|kakao/i, industry:'메신저 · 플랫폼 · 핀테크', size:'대형 IT 플랫폼',
    summary:'카카오톡을 축으로 커머스·모빌리티·금융·콘텐츠까지 서비스를 이어 온 플랫폼 기업. “이용자 중심”의 서비스 기획과 각 자회사·서비스의 독립적 운영이 특징입니다.',
    good:['직무 중심의 실무 면접과 서비스 감각을 중시','자율적 조직 문화와 유연한 근무','서비스 기획·개발 간 협업이 활발'],
    caution:['최근 서비스 개편·조직 변화에 대한 관심 필요','내가 쓰는 카카오 서비스의 “왜 이렇게 동작하는지” 고민해 보기','지원 직무 외 다른 서비스와의 연결 경험도 강조'],
    articles:[
      { title:'카카오, 서비스 개편과 AI 접목', source:'테크 매체', date:'2026.12', summary:'메신저 기반 서비스에 AI 기능을 더하고, 서비스별 재편을 이어가는 흐름.' },
      { title:'“이용자 경험부터” — 카카오의 기획 원칙', source:'비즈니스 매체', date:'2026.11', summary:'새 기능을 낼 때 이용자 불편을 먼저 확인하는 기획 방식을 조명.' },
      { title:'플랫폼 기업의 직무 채용 트렌드', source:'커리어 매체', date:'2026.10', summary:'기획·개발 모두 “서비스에 대한 애정”을 확인한다는 채용 담당자 코멘트.' }
    ],
    tips:['카카오 서비스의 “좋은 점과 아쉬운 점”을 한 가지씩','문제를 이용자 입장에서 정의하고 해결해 본 경험','규모가 큰 서비스에서의 협업· 합의 경험'] },
  { name:'쿠팡', keys:/쿠팡|coupang/i, industry:'이커머스 · 물류', size:'글로벌 이커머스',
    summary:'로켓배송으로 대표되는 이커머스 기업. 자체 물류·풀필먼트와 직고용·자동화 시스템이 경쟁력의 핵심이며, 데이터 기반 운영과 빠른 실행이 강조됩니다.',
    good:['목표 중심·실행력 중심의 문화','직무별 문제 해결 질문이 구체적이라는 후기','성과에 대한 보상이 명확하다는 평'],
    caution:['업무 강도가 높다는 인식이 있어 스트레스 대처 방식을 준비','물류·데이터·운영 관련 수치 감각','“왜 쿠팡인가”를 고객 경험과 연결'],
    articles:[
      { title:'쿠팡, 물류 자동화 투자 지속', source:'산업 매체', date:'2026.12', summary:'배송 속도와 처리량을 높이기 위한 물류 자동화·시스템 투자가 확대되는 흐름.' },
      { title:'이커머스 성수기, 데이터로 수요를 예측', source:'경제 매체', date:'2026.11', summary:'재고·배송 수요 예측에 데이터 분석 역량이 핵심으로 부각.' },
      { title:'쿠팡 인재상, “주인의식”과 실행력', source:'커리어 매체', date:'2026.10', summary:'스스로 문제를 찾아 끝까지 해결하는 태도를 본다는 채용 설명.' }
    ],
    tips:['수치·목표를 기준으로 개선해 본 경험 (예: 처리 시간 20% 단축)','고객 불편을 찾아 해결한 사례','빠른 환경에서의 우선순위 판단'] },
  { name:'LG전자', keys:/LG\s*전자|LG|엘지전자/i, industry:'가전 · 전장 · IT', size:'글로벌 대기업',
    summary:'가전·TV 등 생활가전과 전장(VS)·HVAC을 주력으로 하는 글로벌 기업. 최근에는 구독·서비스형 비즈니스와 스마트 팩토리·AI가 성장 축으로 강조됩니다.',
    good:['직무별 실무·인성 면접을 균형 있게 본다는 평','안정적 근무와 복지','기술과 고객 경험을 함께 보는 분위기'],
    caution:['“구독·서비스” 전환 등 최근 사업 변화에 대한 관심','가전·전장 등 지원 사업부의 최근 이슈','팀워크·협업 사례를 구체적으로'],
    articles:[
      { title:'LG전자, 구독·서비스 비즈니스 확대', source:'산업 매체', date:'2026.12', summary:'제품 판매를 넘어 구독·케어 서비스로 수익 구조를 넓히는 전략.' },
      { title:'전장(HVAC)·스마트팩토리 성장', source:'경제 매체', date:'2026.11', summary:'B2B 전장과 공조 사업이 실적 성장을 이끄는 축으로 부상.' },
      { title:'“고객 경험을 설계하는 사람”', source:'커리어 매체', date:'2026.10', summary:'기술 직군도 고객 관점을 묻는다는 최근 면접 경향.' }
    ],
    tips:['지원 사업부의 최신 제품·서비스를 하나 골라 분석','기술적 선택의 이유를 고객 관점에서 설명','협업으로 문제를 해결한 구체적 사례'] },
  { name:'SK하이닉스', keys:/SK\s*하이닉스|하이닉스|hynix/i, industry:'반도체 · 메모리', size:'글로벌 반도체 기업',
    summary:'DRAM·NAND 등 메모리 반도체를 만드는 글로벌 기업. AI 서버용 HBM(고대역폭 메모리)에서 앞서며, 공정 미세화와 차세대 메모리 기술이 핵심 경쟁력입니다.',
    good:['직무 전문성과 반도체 기본기를 꼼꼼히 본다는 평','기술 설명을 깊이 있게 듣는다는 후기','복지·워라밸 만족도가 높다는 평'],
    caution:['반도체 공정·제품 기본 용어를 지원 직무 수준에서 정리','HBM·AI 메모리 등 최근 이슈','“왜 하이닉스인가”를 기술적 관심과 연결'],
    articles:[
      { title:'HBM 경쟁력, AI 서버 수요와 함께 확대', source:'테크 매체', date:'2026.12', summary:'고대역폭 메모리 수요가 커지며 차세대 제품 개발 속도가 경쟁력의 관건.' },
      { title:'메모리 업황 회복과 설비 투자', source:'경제 매체', date:'2026.11', summary:'AI 데이터센터 투자 확대가 메모리 수요 회복을 이끄는 흐름.' },
      { title:'반도체 직군 면접, “기본기와 이유”', source:'커리어 매체', date:'2026.10', summary:'암기보다 원리 이해와 선택의 이유를 묻는 질문이 늘었다는 분석.' }
    ],
    tips:['지원 직무의 기본 개념을 “왜 그런지”까지 설명하기','수율·공정 개선 등 수치로 말할 수 있는 경험','HBM 등 회사 강점과 지원 직무를 연결'] },
  { name:'현대자동차', keys:/현대\s*자동차|현대차|hyundai/i, industry:'자동차 · 모빌리티', size:'글로벌 완성차',
    summary:'완성차와 전기차·수소차, 모빌리티 서비스로 확장 중인 글로벌 자동차 기업. 정의선 회장 체제에서 전동화·SDV(소프트웨어 중심 차량)·로보틱스가 핵심 방향입니다.',
    good:['체계적인 채용 절차와 직무 면접','안정적 복지와 교육','기술·사업 방향에 대한 관심을 반영한다는 평가'],
    caution:['전동화·SDV·수소 등 사업 전략을 알고 있어야','완성차 특성상 팀워크·현장 이해를 묻는 질문','지원 연구·사업 부문의 최근 이슈'],
    articles:[
      { title:'현대차, 전동화·SDV 전환 가속', source:'산업 매체', date:'2026.12', summary:'소프트웨어 중심 차량과 전기차 라인업 확대가 핵심 전략으로 제시.' },
      { title:'로보틱스·미래 모빌리티 투자', source:'경제 매체', date:'2026.11', summary:'로봇·도심항공 등 미래 모빌리티 사업에 대한 투자와 협업 소식.' },
      { title:'“기술도 고객도” — 현대차 인재상', source:'커리어 매체', date:'2026.10', summary:'기술 이해와 현장 감각을 함께 보는 채용 기조.' }
    ],
    tips:['지원 부문의 제품·기술 이슈를 하나 골라 정리','현장·고객의 문제를 개선한 경험','협업과 조율 사례를 구체적으로'] },
  { name:'당근', keys:/당근|daangn|karrot/i, industry:'로컬 커뮤니티 · 중고거래', size:'스타트업 · 유니콘',
    summary:'“동네”를 기반으로 중고거래·알바·광고까지 연결한 로컬 커뮤니티 플랫폼. 유저와 동네에 대한 진심, 빠른 실험과 작은 팀의 오너십이 특징입니다.',
    good:['유저 중심·신뢰 기반의 제품 철학','작은 팀에서 넓게 맡고 빠르게 배우는 문화','유저에게 진심인 사람을 본다는 평'],
    caution:['당근 앱을 써보고 “동네”라는 특수성을 이해했는지','내가 만든 것·직접 한 일을 분명히','실패 실험과 거기서 배운 점'],
    articles:[
      { title:'당근, 동네 기반 서비스 확장', source:'테크 매체', date:'2026.12', summary:'중고거래를 넘어 지역 광고·알바·생활 정보로 서비스를 넓히는 흐름.' },
      { title:'“동네의 신뢰”를 제품으로', source:'비즈니스 매체', date:'2026.11', summary:'지역 커뮤니티의 신뢰가 플랫폼 경쟁력이 되는 과정을 조명.' },
      { title:'스타트업 채용, “직접 만든 것”을 본다', source:'커리어 매체', date:'2026.10', summary:'프로젝트에서 본인이 직접 한 일과 결과를 확인하는 면접 경향.' }
    ],
    tips:['당근에서 “동네”라는 키워드가 왜 중요한지 생각해 둘 것','내가 직접 만든 결과물의 수치·사용자 반응','왜 큰 회사가 아니라 당근인지에 대한 진심'] },
  { name:'무신사', keys:/무신사|musinsa/i, industry:'패션 커머스 · 브랜드', size:'커머스 플랫폼',
    summary:'온라인 패션 편집숍에서 시작해 자체 브랜드·입점 브랜드·오프라인까지 넓힌 패션 커머스 플랫폼. 트렌드 감각과 데이터 기반 운영, 고객 경험 설계가 주요 역량입니다.',
    good:['패션·커머스에 대한 이해를 중요하게 본다는 평','데이터 기반 운영과 빠른 실행','직무별 전문성을 중시'],
    caution:['무신사 앱·자체 브랜드를 직접 써보고 인상·개선점 준비','트렌드와 수치(매출·전환율)를 함께 말하기','브랜드·물류·테크 등 지원 부문의 최근 이슈'],
    articles:[
      { title:'무신사, 자체 브랜드·오프라인 확장', source:'패션 매체', date:'2026.12', summary:'자체 브랜드 육성과 오프라인 매장 확대가 성장 전략으로 부각.' },
      { title:'패션 커머스의 데이터 기반 운영', source:'산업 매체', date:'2026.11', summary:'수요 예측과 개인화 추천이 경쟁력의 핵심으로 자리 잡음.' },
      { title:'“트렌드를 읽는 사람”', source:'커리어 매체', date:'2026.10', summary:'감각과 데이터 분석을 함께 가진 인재를 찾는다는 채용 설명.' }
    ],
    tips:['무신사에서의 구매·사용 경험을 개선안과 함께','트렌드 분석을 수치·근거로 설명','브랜드·고객 경험을 연결한 기획 사례'] }
];

function findCompanyProfile(name){
  if (!name) return null;
  const nm = String(name).trim();
  for (const p of COMPANY_PROFILES){
    if (p.name === nm || p.keys.test(nm)) return p;
    /* "삼성전자 마케팅" 처럼 회사명 + 직무가 붙어 있어도 찾는다 */
    if (nm.indexOf(p.name) !== -1) return p;
  }
  return null;
}

function companyBriefHTML(name){
  const p = findCompanyProfile(name);
  const cname = p ? p.name : (name || '');
  if (!p){
    return `<div class="cb-card">
      <div class="cb-head"><span class="cb-tag">기업 브리핑</span><h4>${esc(cname || '기업을 골라 주세요')}</h4></div>
      <p class="cb-summary">아직 준비된 브리핑이 없는 기업이에요. 면접 전 10분 체크리스트로 공개 정보를 직접 정리해 보세요 — 또는 아래 인기 기업을 골라 바로 확인할 수 있어요.</p>
      <div class="cb-chips">${COMPANY_PROFILES.map(x => `<button type="button" class="cmd-chip" data-brief-company="${esc(x.name)}">${esc(x.name)}</button>`).join('')}</div>
      <div class="cb-articles"><b>📰 주요 기사 브리핑 만들기 체크리스트</b><ul>
        <li><b>최근 3개월 주요 기사 3건 읽기</b><span>실적·신사업·투자 유치·조직 변화 위주로</span></li>
        <li><b>공식 채용 페이지의 인재상·핵심가치 키워드 3개 메모</b></li>
        <li><b>지원 직무의 실제 업무 예시와 사용 툴 확인</b></li>
        <li><b>제품·서비스 직접 써보고 개선점 하나 적기</b></li>
      </ul></div>
      <div class="cb-tips"><b>🎯 이렇게 말해 보세요</b><ul>
        <li>“${esc(cname || '회사')}의 최근 기사 중 ○○이 인상적이었고, 지원 직무와 연결되어 …”</li>
        <li>“면접관님께 ${esc(cname || '회사')}의 ○○ 방향을 한 가지 여쭤보고 싶습니다.”</li>
      </ul></div>
      <div class="cb-actions"><button type="button" class="btn btn-primary btn-sm" data-start-company="${esc(cname)}">이 회사로 면접 시작</button></div>
      <p class="fine">체험용 예시 데이터입니다. 공개된 기업 이미지·보도를 참고한 가상 요약이며 실시간 뉴스나 사실 검증을 대신하지 않습니다.</p>
    </div>`;
  }
  return `<div class="cb-card">
    <div class="cb-head">
      <div><span class="cb-tag">${esc(p.industry)}</span><span class="cb-tag alt">${esc(p.size)}</span></div>
      <h4>${esc(p.name)}</h4>
    </div>
    <p class="cb-summary">${esc(p.summary)}</p>
    <div class="cb-cols">
      <div class="cb-rep good"><b>👍 좋은 평판</b><ul>${p.good.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>
      <div class="cb-rep caution"><b>⚠️ 준비할 점</b><ul>${p.caution.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>
    </div>
    <div class="cb-articles"><b>📰 주요 기사 브리핑</b>
      <ul>${p.articles.map(a => `<li><div class="cb-art-head"><strong>${esc(a.title)}</strong><span>${esc(a.source)} · ${esc(a.date)}</span></div><p>${esc(a.summary)}</p></li>`).join('')}</ul>
    </div>
    <div class="cb-tips"><b>🎯 면접 포인트</b><ul>${p.tips.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>
    <div class="cb-actions">
      <button type="button" class="btn btn-primary btn-sm" data-start-company="${esc(p.name)}">${esc(p.name)} 면접 시작</button>
      <button type="button" class="btn btn-ghost btn-sm" data-close-company>닫기</button>
    </div>
    <p class="fine">체험용 예시 데이터입니다. 공개된 기업 이미지·보도를 참고한 가상 요약이며 실시간 뉴스나 사실 검증을 대신하지 않습니다.</p>
  </div>`;
}

let briefCompanyName = '';
function openCompanyBrief(name){
  const nm = name || (typeof ai !== 'undefined' && ai.company) || '';
  briefCompanyName = nm;
  const body = $('#companyBriefBody');
  if (body) body.innerHTML = companyBriefHTML(nm);
  const title = $('#companySheetTitle');
  if (title) title.textContent = '🏢 ' + (nm ? nm + ' 기업 브리핑' : '기업 브리핑');
  openOverlay('ovCompany');
}
function renderCompanySection(){
  const chips = $('#companyChips');
  if (chips){
    chips.innerHTML = COMPANY_PROFILES.map(p => `<button type="button" class="chip" data-brief-company="${esc(p.name)}" aria-pressed="false">${esc(p.name)}</button>`).join('');
  }
  const wrap = $('#companyBriefWrap');
  if (wrap && !wrap.innerHTML.trim()){
    wrap.innerHTML = `<p class="fine" style="margin-top:0">위에서 기업을 고르면 <b>회사 소개 · 평판 요약 · 주요 기사 브리핑</b>이 여기에 바로 나타나요. 면접 중에도 “삼성전자 기업 정보”라고 말해 보세요.</p>`;
  }
}
function showCompanyInTab(name){
  const p = findCompanyProfile(name);
  const cname = p ? p.name : name;
  switchTab('talk');
  const wrap = $('#companyBriefWrap');
  if (wrap) wrap.innerHTML = companyBriefHTML(cname);
  $$('#companyChips .chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.briefCompany === cname)));
  $$('#talkChips .chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.type === '전체')));
  talkState.type = '전체'; renderTalk();
  if (wrap) setTimeout(() => { try { wrap.scrollIntoView({ behavior:'smooth', block:'center' }); } catch(e){} }, 60);
}

/* ── ② 직무 2단계 드릴다운 (대분류 → 세부 직무) ── */
const JOB_TREE = [
  { key:'mgmt', ko:'경영', en:'Management', mark:'📊', desc:'회계·재무 · 전략 · 인사 · 총무',
    jobs:[ { Ko:'회계·재무', En:'Finance & Accounting' }, { Ko:'전략기획', En:'Strategy & Planning' }, { Ko:'HR·인사', En:'HR & People' }, { Ko:'총무·법무', En:'General Affairs & Legal' }, { Ko:'경영지원', En:'Business Operations' } ] },
  { key:'product', ko:'프로덕트·개발', en:'Product & Tech', mark:'💻', desc:'서비스기획 · 개발 · AI·데이터 · 디자인',
    jobs:[ { Ko:'서비스기획(PM·PO)', En:'Service Planner (PM/PO)' }, { Ko:'백엔드 개발', En:'Backend Engineer' }, { Ko:'프론트엔드 개발', En:'Frontend Engineer' }, { Ko:'AI·데이터', En:'AI & Data' }, { Ko:'UX·UI 디자인', En:'UX/UI Designer' } ] },
  { key:'biz', ko:'비즈니스', en:'Business', mark:'📈', desc:'마케팅 · 영업·BD · 글로벌 · CS',
    jobs:[ { Ko:'마케팅', En:'Marketing' }, { Ko:'영업·BD', En:'Sales & BD' }, { Ko:'글로벌·해외영업', En:'Global Business' }, { Ko:'고객성공·CS', En:'Customer Success' } ] },
  { key:'content', ko:'콘텐츠·미디어', en:'Content & Media', mark:'🎬', desc:'콘텐츠 기획 · PD·영상 · 광고 · 브랜드',
    jobs:[ { Ko:'콘텐츠 기획', En:'Content Planner' }, { Ko:'PD·영상', En:'Producer / Video' }, { Ko:'광고·퍼포먼스', En:'Performance Marketing' }, { Ko:'브랜드 매니지먼트', En:'Brand Management' } ] },
  { key:'entry', ko:'신입·인턴·공공', en:'Entry & Public', mark:'🎓', desc:'신입 공채 · 인턴 · 공공기관 · 금융',
    jobs:[ { Ko:'신입 공채', En:'New Grad' }, { Ko:'인턴', En:'Intern' }, { Ko:'공공기관', En:'Public Sector' }, { Ko:'금융·은행', En:'Banking & Finance' } ] }
];
let jobCatOpen = null;

function renderJobCats(){
  const wrap = $('#jobCats');
  if (!wrap) return;
  const en = interviewLang === 'en';
  wrap.innerHTML = JOB_TREE.map(c => `
    <button type="button" class="cat-btn" data-cat="${c.key}" aria-expanded="${jobCatOpen === c.key}">
      <span class="cat-mark" aria-hidden="true">${c.mark}</span>
      <span class="cat-t"><b>${esc(en ? c.en : c.ko)}</b><em>${esc(c.desc)}</em></span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>`).join('');
}
function openJobCat(key){
  const cat = JOB_TREE.find(c => c.key === key);
  if (!cat) return;
  jobCatOpen = key;
  const en = interviewLang === 'en';
  const wrap = $('#jobSubWrap'), chips = $('#jobChips'), title = $('#jobSubTitle');
  if (title) title.innerHTML = `<span class="cat-mark" aria-hidden="true">${cat.mark}</span> <b>${esc(en ? cat.en : cat.ko)}</b> <span class="opt">— 세부 직무를 고르면 바로 면접이 시작돼요</span>`;
  if (chips){
    chips.innerHTML = cat.jobs.map(j => {
      const ko = j.Ko, e = j.En;
      return `<button type="button" class="qs-job" data-job-ko="${esc(ko)}" data-job-en="${esc(e)}" data-job="${esc(en ? e : ko)}"><span>${esc(en ? e : ko)}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
    }).join('');
  }
  if (wrap) wrap.hidden = false;
  const cats = $('#jobCats'); if (cats) cats.hidden = true;
  renderJobCats();
}
function closeJobCat(){
  jobCatOpen = null;
  const wrap = $('#jobSubWrap'); if (wrap) wrap.hidden = true;
  const cats = $('#jobCats'); if (cats) cats.hidden = false;
  renderJobCats();
}

/* ── ③ 멘탈 · 동기부여 · 이미지메이킹 강의 · 특강 ── */
const LECTURES = [
  { id:'l1', cat:'멘탈케어', title:'면접 당황 STOP — 3초 호흡과 마음 다스리기', speaker:'김○연', role:'커리어 코치 · 前 HR', format:'온라인 클래스', min:25, schedule:'매주 수 19:00', biz:true,
    desc:'면접 직전 심박이 올라갈 때 쓰는 3-3-6 호흡법과, 망친 답변 뒤에 마음을 리셋하는 루틴을 함께 연습합니다.' },
  { id:'l2', cat:'동기부여', title:'“나의 전성기는 아직 오지 않았다” — 회복탄력성과 도전의 철학', speaker:'방지용', role:'벤처피플 부사장 · 23년 헤드헌터', format:'특강', min:40, schedule:'월 1회 · 기업/대학 행사', biz:true,
    desc:'20년 넘게 C레벨의 커리어를 함께 본 헤드헌터가 들려주는, 실패와 거절을 다시 도전으로 바꾸는 태도와 회복탄력성 이야기.' },
  { id:'l3', cat:'이미지메이킹', title:'첫 30초의 인상 — 목소리·표정·자세 보이스 코칭', speaker:'이○아', role:'보이스 · 이미지 코치', format:'워크숍', min:35, schedule:'격주 화 11:00', biz:true,
    desc:'말의 속도와 톤, 시선, 손의 위치, 앉는 자세까지 — 화면 너머로 전달되는 첫인상을 3가지 습관으로 정리합니다.' },
  { id:'l4', cat:'이미지메이킹', title:'정장·헤어·표정 — 면접 첫인상 메이크업', speaker:'박○미', role:'이미지 컨설턴트', format:'온라인 특강', min:20, schedule:'수시 편성', biz:true,
    desc:'신입·주니어 면접에 맞는 복장과 헤어, 과하지 않은 메이크업과 표정 관리의 기본을 예시와 함께 안내합니다.' },
  { id:'l5', cat:'면접실전', title:'1분 자기소개를 ‘스토리’로 바꾸는 법', speaker:'방지용', role:'벤처피플 부사장', format:'특강', min:30, schedule:'매주 목 11:00', biz:true,
    desc:'지원 동기·핵심 경험·입사 후 포부를 한 줄 스토리로 연결해, 진심으로 남는 1분 자기소개를 만드는 실전 연습.' },
  { id:'l6', cat:'멘탈케어', title:'면접 탈락 후 3일 — 자책 대신 데이터로 돌아보기', speaker:'정○하', role:'커리어 심리 코치', format:'온라인 클래스', min:22, schedule:'격주 금 14:00', biz:false,
    desc:'탈락 소식을 받았을 때 감정에 휩쓸리지 않고, 면접에서 배운 점을 기록으로 남겨 다음 면접의 자산으로 바꾸는 회고법.' },
  { id:'l7', cat:'동기부여', title:'취준생의 하루 루틴 — 작은 승리를 쌓는 90일 플랜', speaker:'한○수', role:'커리어 플래너', format:'워크숍', min:28, schedule:'수시 편성', biz:false,
    desc:'불안할수록 무너지는 공부 대신, 매일 30분의 작은 성공을 기록하는 루틴 설계와 90일 커리어 플랜.' },
  { id:'l8', cat:'이미지메이킹', title:'화상면접 셋업 — 조명·배경·카메라 높이 3가지', speaker:'최○준', role:'영상 · 테크 컨설턴트', format:'온라인 클래스', min:18, schedule:'매주 화 16:00', biz:true,
    desc:'화상면접에서 나를 가장 좋게 보여주는 카메라 높이·조명·배경 정리와, 첫 10초 인사 화법.' },
  { id:'l9', cat:'면접실전', title:'압박질문·꼬리질문, 흔들리지 않고 되받아치는 법', speaker:'방지용', role:'벤처피플 부사장', format:'특강', min:35, schedule:'월 1회 · 대학 취업설명회', biz:true,
    desc:'“그건 왜?”를 계속 묻는 면접관 앞에서 감정이 아니라 기준으로 답하는 STAR·기준·근거 3단 피치.' }
];
const LEC_CATS = ['전체', '멘탈케어', '동기부여', '이미지메이킹', '면접실전'];
let lecFilter = '전체';
let lecState = { id:null };

function lecCardHTML(l){
  return `<article class="lec-card" data-lec="${l.id}">
    <div class="lec-top"><span class="lec-cat cat-${l.cat}">${esc(l.cat)}</span><span class="lec-format">${esc(l.format)} · ${l.min}분</span></div>
    <h4 class="lec-title">${esc(l.title)}</h4>
    <p class="lec-desc">${esc(l.desc)}</p>
    <div class="lec-who"><b>${esc(l.speaker)}</b><span>${esc(l.role)}</span></div>
    <div class="lec-foot"><span class="lec-when">🗓 ${esc(l.schedule)}</span><button type="button" class="btn btn-primary btn-sm" data-lec-apply="${l.id}">신청하기</button></div>
  </article>`;
}
function renderLectures(){
  const chips = $('#lecChips03');
  if (chips){
    chips.innerHTML = LEC_CATS.map(c => `<button type="button" class="chip" data-lec-cat="${c}" aria-pressed="${lecFilter === c}">${c}</button>`).join('');
  }
  const list = LECTURES.filter(l => lecFilter === '전체' || l.cat === lecFilter);
  const l3 = $('#lecList03');
  if (l3) l3.innerHTML = list.map(lecCardHTML).join('');
  const l4 = $('#lecList04');
  if (l4) l4.innerHTML = LECTURES.filter(l => l.biz).map(lecCardHTML).join('');
}
function renderLecMy(){
  const wrap = $('#lecMyWrap');
  if (!wrap) return;
  const items = LS.keys('myeonjeopon.lecture.apply.').map(k => readJSON(k)).filter(o => o && o.id);
  items.sort((a, b) => (b.created || 0) - (a.created || 0));
  if (!items.length){ wrap.innerHTML = ''; return; }
  wrap.innerHTML = `<h4 class="rb-h">내 신청 내역 <span class="opt">${items.length}건</span></h4>` + items.map(it => `
    <article class="booking"><div><div class="bk-name">${esc(it.title)} <span class="mock">신청 완료 · 체험</span></div>
    <div class="bk-meta">${esc(it.name)}${it.org ? ' · ' + esc(it.org) : ''} · ${esc(it.contact)} · ${esc(it.date)}</div>
    ${it.note ? `<div class="bk-meta">${esc(it.note)}</div>` : ''}</div></article>`).join('');
}
function openLecApply(id){
  const l = LECTURES.find(x => x.id === id);
  if (!l) return;
  lecState.id = id;
  const body = $('#lecBody');
  if (!body) return;
  body.innerHTML = `
    <div class="done-card" style="margin-top:0">
      <div class="bk-name">${esc(l.title)}</div>
      <div class="bk-meta">${esc(l.cat)} · ${esc(l.format)} ${l.min}분 · ${esc(l.speaker)} (${esc(l.role)})</div>
      <div class="bk-slot">🗓 ${esc(l.schedule)}</div>
    </div>
    <div class="field" style="margin-top:12px"><label for="lecName">이름</label><input class="input" id="lecName" maxlength="30" placeholder="예: 김지원"></div>
    <div class="field"><label for="lecOrg">소속 · 학교 <span class="opt">(선택)</span></label><input class="input" id="lecOrg" maxlength="40" placeholder="예: ○○대학교 4학년 / ○○기업 인사팀"></div>
    <div class="field"><label for="lecContact">연락처 <span class="opt">(이메일 또는 전화)</span></label><input class="input" id="lecContact" maxlength="50" placeholder="example@email.com"></div>
    <div class="field"><label for="lecNote">듣고 싶은 점 <span class="opt">(선택)</span></label><textarea class="textarea" id="lecNote" rows="2" placeholder="예: 면접 직전 긴장을 다스리는 법이 궁금해요"></textarea></div>
    <p class="err" id="lecErr" hidden></p>
    <button type="button" class="btn btn-primary btn-block" id="btnLecGo">강의 신청하기 (체험)</button>
    <p class="fine">체험용 신청입니다 — 실제 확정·안내는 베타 오픈 후 제공되고, 신청 내역은 이 기기에만 저장돼요.</p>
    <div id="lecMyWrap"></div>`;
  renderLecMy();
  openOverlay('ovLec');
}
function submitLecApply(){
  const l = LECTURES.find(x => x.id === lecState.id);
  const err = $('#lecErr');
  if (!l) return;
  const name = ($('#lecName') ? $('#lecName').value : '').trim();
  const contact = ($('#lecContact') ? $('#lecContact').value : '').trim();
  if (name.length < 2){ if (err){ err.textContent = '이름을 2자 이상 적어 주세요.'; err.hidden = false; } if ($('#lecName')) $('#lecName').focus(); return; }
  if (contact.length < 5){ if (err){ err.textContent = '연락처를 적어 주세요 (이메일 또는 전화번호).'; err.hidden = false; } if ($('#lecContact')) $('#lecContact').focus(); return; }
  const item = { id:'l' + Date.now(), lecId: l.id, title: l.title, name, org: ($('#lecOrg') ? $('#lecOrg').value.trim() : ''), contact, note: ($('#lecNote') ? $('#lecNote').value.trim() : ''), date: todayLabel(), created: Date.now() };
  if (!LS.set('myeonjeopon.lecture.apply.' + item.id, JSON.stringify(item))){
    if (err){ err.textContent = '저장 공간을 쓸 수 없어 신청하지 못했습니다.'; err.hidden = false; }
    return;
  }
  toast('강의 신청이 접수되었습니다. (체험)');
  const body = $('#lecBody');
  if (body) body.innerHTML = `
    <div class="done">
      <div class="done-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
      <h3 class="done-title">강의 신청이 접수되었습니다</h3>
      <p class="done-sub">체험용 접수라 실제 안내는 이루어지지 않습니다.</p>
      <div class="done-card"><div><b>${esc(l.title)}</b></div><div class="bk-meta">${esc(item.name)}${item.org ? ' · ' + esc(item.org) : ''} · ${esc(item.contact)}</div><div class="bk-slot">🗓 ${esc(l.schedule)}</div></div>
      <button type="button" class="btn btn-ink btn-block" data-close="ovLec">확인</button>
    </div>
    <div id="lecMyWrap"></div>`;
  const wrap = $('#lecMyWrap'); if (wrap) wrap.innerHTML = '';
}

/* ── ②+③ 이벤트 연결 + 초기 렌더 (DOM은 스크립트 말미라 준비 완료) ── */
(function setupWebExtras2(){
  /* 직무 2단계 드릴다운 */
  const cats = $('#jobCats');
  if (cats) cats.addEventListener('click', e => {
    const b = e.target.closest('.cat-btn'); if (!b) return;
    openJobCat(b.dataset.cat);
    const sub = $('#jobSubWrap'); if (sub) setTimeout(() => { try { sub.scrollIntoView({ behavior:'smooth', block:'center' }); } catch(_){} }, 60);
  });
  const back = $('#jobSubBack');
  if (back) back.addEventListener('click', closeJobCat);
  renderJobCats();

  /* 기업 브리핑 — 02 탭 */
  renderCompanySection();
  const cChips = $('#companyChips');
  if (cChips) cChips.addEventListener('click', e => {
    const b = e.target.closest('[data-brief-company]'); if (!b) return;
    const nm = b.dataset.briefCompany;
    $$('#companyChips .chip').forEach(c => c.setAttribute('aria-pressed', String(c === b)));
    const wrap = $('#companyBriefWrap'); if (wrap) wrap.innerHTML = companyBriefHTML(nm);
  });
  const cWrap = $('#companyBriefWrap');
  if (cWrap) cWrap.addEventListener('click', e => {
    const s = e.target.closest('[data-start-company]'); if (!s) return;
    const nm = s.dataset.startCompany;
    if (nm){ doRobotStart({ intent:'start', lang: interviewLang, job: null, jobEn: null, persona: null, company: nm, count: null, text: nm }); }
  });
  /* 기업 브리핑 — 모달(면접 화면 · 음성 · 탭 공통) */
  const cBody = $('#companyBriefBody');
  if (cBody) cBody.addEventListener('click', e => {
    const pick = e.target.closest('[data-brief-company]');
    if (pick){ openCompanyBrief(pick.dataset.briefCompany); return; }
    const s = e.target.closest('[data-start-company]');
    if (s) { closeOverlay('ovCompany'); const nm = s.dataset.startCompany; if (nm) doRobotStart({ intent:'start', lang: interviewLang, job: null, jobEn: null, persona: null, company: nm, count: null, text: nm }); return; }
    if (e.target.closest('[data-close-company]')) closeOverlay('ovCompany');
  });
  const btnBrief = $('#btnCompanyBrief');
  if (btnBrief) btnBrief.addEventListener('click', () => openCompanyBrief(ai.company || ''));

  /* 강의 · 특강 */
  renderLectures();
  const lc = $('#lecChips03');
  if (lc) lc.addEventListener('click', e => {
    const b = e.target.closest('[data-lec-cat]'); if (!b) return;
    lecFilter = b.dataset.lecCat; renderLectures();
  });
  document.addEventListener('click', e => {
    const ap = e.target.closest('[data-lec-apply]'); if (!ap) return;
    openLecApply(ap.dataset.lecApply);
  });
  const lBody = $('#lecBody');
  if (lBody) lBody.addEventListener('click', e => { if (e.target.closest('#btnLecGo')) submitLecApply(); });
})();

/* ═══════════════════════════════════════════════════════════════════════
   면접픽 v1.4 — ① 스페셜 · 경력직·임원 실전 면접 (Peter Bang Executive Guide, 한·영)
   원천: Peter_Bang_Executive_Interview_Guide (KR/EN, 16p)
   · 핵심 면접 질문 13 (면접관 의도 · 답변 전략 · 답변 예시 · 주의할 점)
   · 심화 예상 질문 30 (A~E 5개 영역) · 임원 BSPE 4축 + 합류 후 90일 가설
   · 추천 역질문 5 · 면접 직전 체크리스트 10
   ② 접속 즉시 AI 코치 환영인사 & 버튼 없이 대화 시작 (Welcome)
   ═══════════════════════════════════════════════════════════════════════ */
const EXEC_GUIDE = {"ko":{"meta":{"title":"경력직·임원 실전 면접","guideTitle":"Peter Bang Executive Guide","subtitle":"경력직 · 임원 면접 전략 가이드","author":"Peter Bang · EVP & Partner, Venture People","coverLine":"이직을 권하기보다 더 나은 선택을 돕습니다.","edition":"Candidate Edition · 면접 준비용 가이드","note":"기존 면접 준비자료를 기반으로 재구성했습니다. 답변 예시는 연습용이며, 실제 경험과 사실에 맞게 바꾸어 사용하세요.","checkTitle":"면접 직전 체크리스트","checkSub":"면접은 준비의 완성도를 확인하는 시간이자, 다음 선택을 위한 대화입니다.","closing":"면접은 여러분의 가치를 나누고, 더 나은 커리어의 가능성을 발견하는 자리입니다."},"prep":{"quote":"좋은 면접은 서로의 기대를 확인하고 함께 만들 수 있는 성과를 찾는 대화입니다.","axes":[{"name":"역량","q":"이 역할을 해낼 수 있는가"},{"name":"동기","q":"왜 지금 이 회사인가"},{"name":"적합성","q":"함께 성과를 낼 수 있는가"}],"prep":[{"title":"회사와 포지션 이해","desc":"사업 모델, 고객, 경쟁 환경, 조직의 핵심 과제와 JD를 파악합니다."},{"title":"나만의 성과 3가지","desc":"성과의 전후 수치, 기간, 관여 범위와 배운 점을 정리합니다."},{"title":"이직 기준의 명확화","desc":"이번 기회에서 원하는 책임, 성장, 문화, 총보상 기준을 생각합니다."}],"star":[{"letter":"S","en":"Situation","desc":"어떤 상황이었나"},{"letter":"T","en":"Task","desc":"무엇을 해결해야 했나"},{"letter":"A","en":"Action","desc":"내가 취한 행동은"},{"letter":"R","en":"Result","desc":"어떤 결과와 교훈을 얻었나"}]},"core":[{"no":1,"q":"자기소개를 부탁드립니다.","qEn":"Tell me about yourself.","intent":"핵심 역량과 커뮤니케이션 능력, 포지션 적합도를 짧은 시간 안에 파악합니다.","strategy":"현재 전문 분야를 한 문장으로 정의하고, 관련 경력과 성과 1~2개를 제시한 뒤 지원 역할에서 만들 가치로 연결합니다. 60~90초를 기준으로 연습하세요.","sample":"저는 B2B SaaS 사업에서 제품 전략과 조직 성장을 이끌어 온 리더입니다. 이전 회사에서는 제품 출시와 고객 유지율 개선을 주도했습니다. 이러한 경험을 바탕으로 귀사의 제품 경쟁력과 지속 가능한 성장에 기여하고 싶습니다.","pitfalls":"연대기식 이력서 낭독, 개인사 중심 설명, 근거 없는 자기평가."},{"no":2,"q":"왜 이직을 고려하고 계십니까?","qEn":"Why are you considering a career move?","intent":"이직의 진짜 동기와 재발할 수 있는 문제, 장기적 몰입 가능성을 확인합니다.","strategy":"현재까지 얻은 경험과 성과 → 변화가 필요한 이유 → 새로운 역할에서 이루고 싶은 목표 순서로 답합니다. 구조조정·퇴사 사유는 사실대로 설명하고, 전 직장이나 상사에 대한 비난을 피합니다.","sample":"현재 조직에서 신규 사업을 안착시키며 많은 경험을 쌓았습니다. 이제는 사업 전략부터 실행까지 더 넓은 책임을 맡고 싶습니다. 이번 포지션은 그동안 축적한 역량을 더 큰 문제 해결에 활용할 수 있다는 점에서 관심을 갖게 되었습니다.","pitfalls":"퇴사 사유를 바꾸거나 숨기기, 갈등을 감정적으로 묘사하기, 보상만 강조하기."},{"no":3,"q":"우리 회사에 지원한 이유는 무엇입니까?","qEn":"Why do you want to work here?","intent":"회사와 역할을 얼마나 이해했는지, 지원 동기가 구체적인지 살펴봅니다.","strategy":"공개 자료를 바탕으로 회사의 제품·고객·성장 과제를 조사하세요. 관심을 갖게 된 사실 한 가지, 본인의 관련 경험, 기여하고 싶은 방향을 연결합니다. 확인되지 않은 내용은 질문으로 남겨 둡니다.","sample":"귀사가 기존 고객 기반을 바탕으로 새로운 시장을 확장하고 있다는 점에 주목했습니다. 저도 시장 진입 전략과 사업 개발을 경험했기에 그 과정에 기여할 수 있다고 생각합니다. 특히 확장 과정에서 가장 우선하는 과제를 이해하고 싶습니다.","pitfalls":"성장 가능성이 좋아서라는 막연한 답변, 확인되지 않은 정보 단정, 형식적인 칭찬."},{"no":4,"q":"왜 당신이 적임자라고 생각하십니까?","qEn":"Why should we hire you?","intent":"후보자의 역량이 회사의 필요와 맞닿아 있으며 실제 성과로 증명되는지 확인합니다.","strategy":"핵심 요구사항 2~3개를 먼저 정리한 후 각각에 대응하는 성과와 자기 기여를 제시하세요. 회사의 과제를 충분히 파악하지 못했다면 가정임을 밝히고 확인합니다.","sample":"이 역할에 필요한 것은 성장 전략 수립과 실행력이라고 이해했습니다. 저는 이전 조직에서 영업 프로세스를 재설계하고 팀과 함께 매출을 개선한 경험이 있습니다. 그 경험을 귀사의 상황에 맞춰 적용하겠습니다.","pitfalls":"다른 후보자와 비교하거나 자신이 무조건 최고라고 주장하기, 회사에 대한 근거 없는 문제 지적."},{"no":5,"q":"가장 의미 있는 성과는 무엇입니까?","qEn":"What are your key achievements?","intent":"역량의 객관적 증거, 문제 해결 과정과 개인이 실제로 기여한 범위를 확인합니다.","strategy":"STAR(상황·과제·행동·결과)로 사례를 2~3개 준비하세요. 결과는 기간, 기준, 측정 방식과 함께 수치화하되 기밀 정보는 공개하지 않습니다. 팀 성과와 본인의 역할을 구분합니다.","sample":"전환율이 정체된 상황에서 저는 고객 여정을 분석하고 개선 과제를 우선순위화했습니다. 개발·영업과 함께 실험을 운영해 6개월간 전환율을 15% 상대 개선했습니다. 이후 이 실험 체계를 다른 팀에도 확산했습니다.","pitfalls":"성과 숫자만 나열, 팀 성과를 개인 성과처럼 포장, 검증 불가능한 수치 제시."},{"no":6,"q":"본인의 강점은 무엇입니까?","qEn":"What are your strengths?","intent":"직무 성과를 만들어 낼 핵심 역량과 자신에 대한 이해도를 평가합니다.","strategy":"직무와 직접 관련된 강점 2개를 고르고, 각 강점이 발휘된 사례를 연결합니다. 성실함·책임감 같은 성향도 구체적 행동으로 보여 주세요.","sample":"저의 강점은 복잡한 문제의 구조를 잡는 능력과 이해관계자를 움직이는 실행력입니다. 이전 프로젝트에서 고객 이탈의 원인을 데이터로 분류하고, 조직별 책임과 우선순위를 정해 개선안을 실행했습니다.","pitfalls":"형용사만 반복하거나 모든 분야를 잘한다고 답하기."},{"no":7,"q":"개선하고 싶은 약점은 무엇입니까?","qEn":"What are your areas for development?","intent":"자기 인식, 피드백 수용력, 개선을 실제 행동으로 옮기는지 살펴봅니다.","strategy":"사실에 기반한 개선 과제를 하나 선정하세요. 구체적 영향 → 바꾼 행동 → 개선 결과 순서로 말합니다. 핵심 직무에 중대한 약점이라면 숨기지 말고 보완 가능성을 현실적으로 설명합니다.","sample":"과거에는 완성도를 높이기 위해 의사결정을 늦추는 경향이 있었습니다. 지금은 결정의 가역성과 영향도를 구분하고, 필요한 데이터와 마감 시점을 먼저 합의합니다. 덕분에 의사결정 속도가 개선되었습니다.","pitfalls":"완벽주의를 장점처럼 포장하기, 약점이 없다고 답하기, 타인에게 책임 돌리기."},{"no":8,"q":"경력 공백 기간에는 무엇을 하셨습니까?","qEn":"How did you spend your career break?","intent":"경력 전환의 배경, 공백 중 준비, 현재 업무에 몰입할 수 있는 상태인지 확인합니다.","strategy":"공백의 이유를 필요한 범위에서 사실대로 전달하고, 그 기간의 의미와 배운 점, 현재의 준비 상태를 설명합니다. 개인적 사정이나 건강 정보는 필요한 정도만 공유해도 됩니다.","sample":"이전 프로젝트를 마친 뒤 다음 커리어의 방향을 재정비하는 시간을 가졌습니다. 그 기간 동안 관련 산업 동향을 학습하고 전문성을 보완했습니다. 현재는 제 경험을 가장 잘 활용할 수 있는 역할을 찾고 있습니다.","pitfalls":"공백을 숨기거나 경험을 만들어내기, 지나친 개인사 설명, 초조함 드러내기."},{"no":9,"q":"팀으로 일하는 방식은 어떻습니까?","qEn":"How do you work with a team?","intent":"협업 능력, 독립적 판단, 목표를 향한 책임감과 갈등 관리 역량을 확인합니다.","strategy":"공동 목표를 어떻게 설정하고 역할을 나누었는지, 의견 차이를 어떻게 풀었는지 설명합니다. 개인의 전문성이 팀 성과로 이어진 실제 사례를 제시하세요.","sample":"저는 각자의 전문성과 책임을 존중하되 목표와 판단 기준은 함께 맞추는 편입니다. 제품 출시 때 개발과 영업의 요구가 충돌했지만 고객 영향과 일정에 따라 우선순위를 합의해 출시에 성공했습니다.","pitfalls":"나는 혼자 하는 일이 더 편하다는 답변, 팀 갈등의 책임을 다른 부서에 돌리기."},{"no":10,"q":"이전 상사와의 관계는 어떠했습니까?","qEn":"How was your relationship with your previous manager?","intent":"업무 관계를 관리하는 방식, 성숙함과 상호 존중의 태도를 확인합니다.","strategy":"상사의 업무 스타일, 함께 일하며 배운 점, 의견 차이가 있었을 때의 조율 방식을 균형 있게 설명합니다. 실제 어려움은 사실·행동·교훈 중심으로 말하세요.","sample":"이전 상사께서는 결과뿐 아니라 판단의 근거를 중요하게 여기셨습니다. 처음에는 보고 기준을 맞추기 어려웠지만 주요 결정에 대해 선택지와 리스크를 함께 제시하면서 신뢰를 쌓았습니다.","pitfalls":"개인적 험담, 일방적인 평가, 과도한 미화."},{"no":11,"q":"5년 후 어떤 모습이고 싶습니까?","qEn":"Where do you see yourself in five years?","intent":"장기적인 방향성과 이번 포지션의 연결성, 성장 의지를 확인합니다.","strategy":"직함보다 해결하고 싶은 문제와 성장시키고 싶은 역량을 설명합니다. 가까운 시기의 기여 목표와 중장기 방향을 구분하고 현재 지원 역할과 자연스럽게 연결하세요.","sample":"먼저 이 역할에서 회사의 중요한 과제를 해결하고 조직의 성과를 만드는 데 집중하겠습니다. 중장기적으로는 사업과 사람 모두를 성장시키며 더 복잡한 문제를 책임질 수 있는 리더가 되고 싶습니다.","pitfalls":"면접관의 자리를 목표로 하는 표현, 지나치게 추상적인 꿈, 지원 업무와 무관한 계획."},{"no":12,"q":"희망 보상 수준은 어느 정도입니까?","qEn":"What are your compensation expectations?","intent":"역할의 책임 범위와 보상 기대가 회사의 조건과 조율 가능한지 확인합니다.","strategy":"기본급·성과급·주식 보상·복지 등 총보상을 기준으로 기대 범위를 준비하세요. 역할의 구체적 책임과 평가 기준을 먼저 이해하고 필요 시 헤드헌터와 협의합니다. 현재 보상은 공유할 때 정확히 설명합니다.","sample":"역할과 책임, 기대 성과에 상응하는 합리적인 총보상을 기대합니다. 현재 논의 중인 포지션의 범위와 회사의 보상 구조를 좀 더 이해한 뒤 구체적으로 협의하고 싶습니다.","pitfalls":"무조건적인 금액 고집, 사실과 다른 보상 정보, 필요한 협의 자체를 회피하기."},{"no":13,"q":"저희에게 궁금한 점이 있으신가요?","qEn":"Do you have any questions for us?","intent":"사전 준비 수준과 사업 이해도, 질문을 통해 의사결정하는 능력을 확인합니다.","strategy":"대화를 통해 확인되지 않은 내용을 2~3개 질문하세요. 역할의 우선순위·권한·성과 기준·문화가 핵심입니다. 보상, 근무조건, 다음 단계는 필요에 따라 적절한 시점에 확인합니다.","sample":"이 포지션이 합류 후 가장 먼저 해결해야 할 과제는 무엇인가요? 6개월 또는 1년 후 성공적인 합류를 어떻게 평가하실까요? 그 과정에서 리더에게 어느 정도의 의사결정 권한이 주어지나요?","pitfalls":"이미 답변된 내용을 반복하기, 준비 없이 질문을 생략하기, 사실 확인보다 공격적인 질문에 집중하기."}],"deepGroups":[{"id":"A","title":"기여 가치와 회사 이해","sub":"역량과 역할의 연결고리를 정확하게 설명합니다."},{"id":"B","title":"성과 창출과 조직 운영","sub":"리더십과 실행 역량을 구체적으로 보여주세요."},{"id":"C","title":"실패·피드백·변화 대응","sub":"문제를 대하는 태도와 학습 능력을 확인하는 질문입니다."},{"id":"D","title":"리더십과 커리어 선택","sub":"사람을 이끄는 방식과 장기적인 선택 기준을 보여주세요."},{"id":"E","title":"관계·동기·개인적 특성","sub":"과장 없이 솔직하게 답하되 업무와 연결되는 의미를 전달합니다."}],"deep":[{"no":1,"group":"A","q":"다른 후보와 차별화되는 기여는?","tip":"핵심 역량 2개를 회사의 과제와 연결하고 실제 사례로 증명하세요. 아직 모르는 과제는 먼저 질문합니다."},{"no":2,"group":"A","q":"지금까지 얼마나 성공적이었습니까?","tip":"자신만의 성공 기준을 설명하고 사업 성과·조직 성장·고객 가치 등 의미 있는 결과를 근거와 함께 제시합니다."},{"no":3,"group":"A","q":"장래 희망은 무엇입니까?","tip":"지원 역할에서 당장 성과를 낸다는 목표와 장기적인 전문성·리더십 성장 방향을 연결합니다."},{"no":4,"group":"A","q":"우리 회사에 대해 알고 있는 점은?","tip":"제품, 시장, 공개된 사업 전략을 조사한 뒤 관찰과 질문을 제시하세요. 단순 정보 나열은 피합니다."},{"no":5,"group":"A","q":"이 회사에서 성공할 본인의 자질은?","tip":"직무의 요구사항에 가장 가까운 역량 2~3개를 고르고 구체적인 성과로 입증합니다."},{"no":6,"group":"A","q":"직업에서 가장 중요하게 여기는 것은?","tip":"본인의 실제 가치관과 역할을 연결합니다. 성장·자율성·고객 가치 등 우선순위가 무엇인지 분명히 하세요."},{"no":7,"group":"B","q":"성과를 내기까지 얼마나 걸릴까요?","tip":"조직 현황을 이해한 뒤 현실적인 기간과 단계별 목표를 제시합니다. 근거 없이 단기간 성과를 장담하지 않습니다."},{"no":8,"group":"B","q":"어떤 리더십·관리 스타일을 갖고 있나요?","tip":"목표 설정, 위임, 피드백, 상황별 의사결정 방식을 사례로 설명합니다."},{"no":9,"group":"B","q":"가장 어려웠던 경영 상황은?","tip":"복잡한 이해관계와 제약 속 판단 기준, 실행 과정, 성과와 교훈을 구체적으로 이야기합니다."},{"no":10,"group":"B","q":"인재를 채용할 때 무엇을 중요하게 보나요?","tip":"역할에 필요한 역량, 실적의 근거, 협업 방식과 성장 가능성을 일관된 기준으로 평가한 경험을 설명합니다."},{"no":11,"group":"B","q":"성과 부진 또는 인력 조정 경험은?","tip":"사실과 개인 정보 보호를 지키며 상황, 피드백·지원, 관련 절차, 결정과 교훈을 설명합니다. 경험이 없다면 접근 방식을 말하세요."},{"no":12,"group":"B","q":"압박 속 마감 기한을 맞춘 경험은?","tip":"우선순위, 일정·리소스 조정, 협업의 과정을 설명하고 품질과 결과를 함께 제시합니다."},{"no":13,"group":"C","q":"업무에서 가장 힘들었던 상황은?","tip":"문제 자체보다 해결에 활용한 기술, 이해관계 조율, 침착한 판단과 배운 점을 중심으로 답합니다."},{"no":14,"group":"C","q":"달성하지 못한 목표와 이유는?","tip":"목표와 실제 결과의 차이, 본인의 판단, 통제 가능·불가능 요인, 이후 개선 조치를 설명합니다."},{"no":15,"group":"C","q":"업무에 대한 비판을 받은 적이 있나요?","tip":"피드백의 핵심, 수용하거나 검증한 과정, 변경한 행동과 달라진 결과를 제시합니다."},{"no":16,"group":"C","q":"실패를 통해 무엇을 배웠습니까?","tip":"실패의 원인과 본인의 책임을 인정하고 재발 방지를 위해 바꾼 프로세스를 설명합니다."},{"no":17,"group":"C","q":"우리 산업의 주요 변화는 무엇인가요?","tip":"시장, 고객, 기술, 경쟁구도 가운데 2~3가지를 선택하여 근거와 사업적 영향을 분석합니다."},{"no":18,"group":"C","q":"이상적인 근무 환경은 무엇인가요?","tip":"성과를 내기 좋은 환경과 자신의 일하는 방식을 구체적으로 설명하며 현실적인 조건을 이야기합니다."},{"no":19,"group":"D","q":"이전에 몇 명의 조직을 관리했나요?","tip":"직속·간접 인원, 조직 구성, 예산·성과에 대한 책임 범위를 구분하여 정확히 설명합니다."},{"no":20,"group":"D","q":"리더십을 발휘했던 사례는?","tip":"상황과 공동 목표, 팀을 움직인 구체적 행동, 구성원 및 사업의 결과를 연결합니다."},{"no":21,"group":"D","q":"팀원은 본인을 어떻게 평가할까요?","tip":"실제 피드백에 기반하여 강점과 개선점, 구성원 성장과 신뢰 형성 사례를 이야기합니다."},{"no":22,"group":"D","q":"이전 상사는 장단점을 어떻게 말할까요?","tip":"받았던 피드백과 실제 업무 방식에 근거해 답하며 이력서 및 레퍼런스와 일관성을 유지합니다."},{"no":23,"group":"D","q":"어떤 회사 또는 역할에 정착하고 싶나요?","tip":"장기적으로 기여할 사업과 역할의 조건을 말하고 이번 기회와의 접점을 설명합니다."},{"no":24,"group":"D","q":"합류 후 조직을 어떻게 바꾸겠습니까?","tip":"먼저 경영진·팀·고객의 의견과 데이터를 파악한 뒤 변화 필요성을 판단하겠다고 설명합니다."},{"no":25,"group":"E","q":"다른 회사에도 지원하고 있나요?","tip":"공유 가능한 범위에서 진행 상황과 본인의 선택 기준을 솔직히 전달합니다. 회사명 공개는 강요받을 필요가 없습니다."},{"no":26,"group":"E","q":"어떤 책이나 콘텐츠를 즐겨 보나요?","tip":"실제로 관심 있는 콘텐츠와 업무 또는 사고방식에 어떤 영향을 주었는지 짧게 이야기합니다."},{"no":27,"group":"E","q":"무엇이 당신에게 동기를 부여하나요?","tip":"복잡한 과제 해결, 고객 가치, 조직 성장 등 실제 몰입을 끌어낸 상황과 연결합니다."},{"no":28,"group":"E","q":"독창성을 발휘한 경험은?","tip":"기존 방식의 한계, 새 접근법, 이를 검증한 과정과 성과를 설명합니다."},{"no":29,"group":"E","q":"상사·동료·팀원과 어떤 관계를 맺나요?","tip":"상대에 따라 다른 기대를 어떻게 조율하며 명확한 목표와 신뢰를 형성하는지 사례로 답합니다."},{"no":30,"group":"E","q":"여가 활동 및 취미는 무엇인가요?","tip":"진솔하고 간결하게 이야기합니다. 자신의 관심사와 생활 방식이 자연스럽게 드러나면 충분합니다."}],"bspe":[{"key":"Business","name":"사업 성과","desc":"매출·수익성·고객·시장 점유율 등 핵심 지표에 어떤 영향을 만들었는가? 수치와 기간, 본인의 책임 범위를 명확히 합니다."},{"key":"Strategy","name":"전략적 판단","desc":"어떤 가설과 데이터로 전략을 선택했는가? 현실적인 대안과 감수한 리스크, 결정 이후의 검증 과정을 설명합니다."},{"key":"People","name":"조직 리더십","desc":"핵심 인재를 어떻게 발굴·육성·위임했는가? 팀 규모뿐 아니라 조직의 역량 변화와 성과를 제시합니다."},{"key":"Execution","name":"실행력과 책임","desc":"제약이 있는 상황에서 무엇을 우선하고 무엇을 포기했는가? 실행 체계와 성과 관리 방법을 보여주세요."}],"days90":[{"range":"0–30일","title":"진단·경청","desc":"경영진·팀·고객을 만나고 핵심 지표와 리스크를 파악"},{"range":"31–60일","title":"우선순위 합의","desc":"목표, 실행 과제, 역할과 성과 기준을 정렬"},{"range":"61–90일","title":"실행·검증","desc":"초기 개선 과제를 추진하고 결과·학습을 공유"}],"days90Title":"합류 후 90일 가설","days90Caution":"실제 조직의 상황을 이해하기 전에는 개편이나 성과를 단정하지 마세요. 계획은 가설이며 회사의 기대와 함께 조정되어야 합니다.","ask":[{"label":"성과 기준","q":"이 역할의 성공을 6개월, 1년 후 어떤 지표로 판단하십니까?"},{"label":"사업 우선순위","q":"현재 조직이 가장 중요하게 생각하는 사업 과제는 무엇입니까?"},{"label":"역할과 권한","q":"의사결정 범위와 주요 이해관계자는 어떻게 구성되어 있나요?"},{"label":"조직 문화","q":"의견이 다를 때 조직에서는 어떻게 의사결정을 내리는 편인가요?"},{"label":"다음 단계","q":"오늘 대화에서 더 확인하고 싶은 부분이 있다면 말씀 부탁드립니다."}],"askTitle":"추천 역질문 5가지","checklist":["회사 제품, 시장, 최근 주요 변화와 포지션 JD를 검토했다.","60~90초 자기소개와 이직 이유를 자연스럽게 말할 수 있다.","핵심 성과 3가지를 STAR 구조로 준비했다.","성과의 수치, 기간, 개인 기여와 팀 기여를 정확히 구분했다.","실패·갈등·약점 질문에 사실과 개선 행동으로 답할 수 있다.","지원 동기와 회사에 기여할 부분이 명확하다.","임원이라면 사업·조직·실행의 관점에서 이야기할 준비가 되어 있다.","회사에 확인할 질문 2~3개와 이직 판단 기준을 정리했다.","보상·입사일·진행 상황은 사실에 맞춰 전달할 준비를 했다.","면접 일정·장소 또는 화상 링크와 접속 환경을 확인했다."]},"en":{"meta":{"title":"Experienced · Executive Interview","guideTitle":"Peter Bang Executive Guide","subtitle":"Executive Interview Guide · English Edition","author":"Peter Bang · EVP & Partner, Venture People","coverLine":"Rather than pushing you to change jobs, I help you make a better career choice.","edition":"Candidate Edition · English Edition","note":"Adapted from the original interview preparation guide. Sample answers are illustrative: always tailor them to your own experience and facts.","checkTitle":"Your Pre-Interview Checklist","checkSub":"An interview is both a test of preparation and a conversation that helps you make your next career decision.","closing":"An interview is an opportunity to share your value and discover the possibilities of a better career."},"prep":{"quote":"A good interview is a two-way conversation to understand expectations and discover the results you can create together.","axes":[{"name":"CAPABILITY","q":"Can you deliver in this role?"},{"name":"MOTIVATION","q":"Why this company, why now?"},{"name":"FIT","q":"Can you succeed together?"}],"prep":[{"title":"Know the company & role","desc":"Research the business model, customers, competition, organizational priorities and job description."},{"title":"Prepare three achievements","desc":"Document results before and after, timing, the scope of your involvement and what you learned."},{"title":"Clarify your career criteria","desc":"Consider the responsibilities, growth, culture and total compensation you want from this opportunity."}],"star":[{"letter":"S","en":"Situation","desc":"What was the context?"},{"letter":"T","en":"Task","desc":"What needed to be solved?"},{"letter":"A","en":"Action","desc":"What did you do?"},{"letter":"R","en":"Result","desc":"What changed, and what did you learn?"}]},"core":[{"no":1,"q":"Tell me about yourself.","intent":"To assess your core capabilities, communication skills and fit for the role in a short time.","strategy":"Define your current expertise in one sentence. Highlight one or two relevant achievements, then connect them to the value you would bring to the role. Practice a 60-90 second response.","sample":"I am a B2B SaaS leader with experience driving product strategy and organizational growth. In my previous role, I led product launches and initiatives to improve customer retention. I would like to apply that experience to strengthen your product competitiveness and support sustainable growth.","pitfalls":"Reciting your resume chronologically, focusing on personal history, or making unsupported claims."},{"no":2,"q":"Why are you considering a career move?","intent":"To understand your real motivation, potential recurring issues and likelihood of long-term commitment.","strategy":"Explain what you have learned and achieved, why you are ready for a change, and what you hope to accomplish next. Be truthful about restructuring or departure, and avoid criticizing your former employer or manager.","sample":"I have gained valuable experience launching and stabilizing a new business in my current organization. I am now ready to take broader responsibility, from strategy to execution. This opportunity appeals to me because it would allow me to apply my experience to larger, more complex challenges.","pitfalls":"Changing or concealing your reasons for leaving, describing conflict emotionally, or focusing only on compensation."},{"no":3,"q":"Why do you want to work here?","intent":"To assess how well you understand the company and role, and whether your interest is specific and genuine.","strategy":"Research the company's products, customers and growth priorities through public sources. Link one concrete reason for your interest to your relevant experience and the contribution you hope to make. Ask about anything not yet confirmed.","sample":"I was interested to learn that your company is expanding into new markets from its established customer base. Having worked on market entry and business development, I believe I could contribute to that growth. I would particularly like to understand your current priorities for expansion.","pitfalls":"Generic claims about growth potential, unverified assumptions, or superficial praise."},{"no":4,"q":"Why should we hire you?","intent":"To determine whether your capabilities address the company's needs and are supported by a track record.","strategy":"Identify two or three key requirements and match each with an achievement and your personal contribution. If you do not yet fully understand the business challenge, explain your assumption and ask for clarification.","sample":"I understand that this role requires both growth strategy and strong execution. In a previous organization, I helped redesign the sales process and worked with the team to improve revenue. I would bring that experience to your specific circumstances rather than assume a one-size-fits-all approach.","pitfalls":"Comparing yourself with other candidates, claiming to be the best without evidence, or diagnosing the company without sufficient information."},{"no":5,"q":"What are your most meaningful achievements?","intent":"To find objective evidence of your skills, problem-solving process and actual individual contribution.","strategy":"Prepare two or three STAR examples: Situation, Task, Action and Result. Quantify results with a timeframe, baseline and measurement method where possible, without revealing confidential information. Distinguish your role from the team's work.","sample":"When conversion rates stalled, I analyzed the customer journey and prioritized improvement initiatives. Working with engineering and sales, I ran experiments that increased the conversion rate by 15% relative to baseline over six months. We subsequently extended the experiment process to other teams.","pitfalls":"Listing numbers without context, taking personal credit for team results, or presenting unverifiable figures."},{"no":6,"q":"What are your strengths?","intent":"To evaluate your self-awareness and the capabilities most likely to drive success in the position.","strategy":"Select two strengths directly relevant to the role and support each with an example. Demonstrate qualities such as accountability and diligence through concrete actions, not just adjectives.","sample":"My strengths are structuring complex problems and mobilizing stakeholders to take action. On a previous project, I used data to categorize the causes of customer churn, clarified responsibilities and priorities across teams, and put an improvement plan into action.","pitfalls":"Repeating adjectives or claiming to excel at everything."},{"no":7,"q":"What are your areas for development?","intent":"To understand your self-awareness, openness to feedback and ability to translate learning into action.","strategy":"Choose a genuine development area. Describe its impact, the actions you took and the improvement you observed. If the weakness is material to the role, explain honestly how you can address it.","sample":"In the past, I sometimes delayed decisions to improve the quality of the outcome. I now assess the reversibility and impact of decisions, and agree in advance on the data required and the decision deadline. This has improved my decision-making speed.","pitfalls":"Presenting perfectionism as a disguised strength, claiming to have no weaknesses, or blaming others."},{"no":8,"q":"How did you spend your career break?","intent":"To understand the circumstances behind your career transition, preparation during the break and readiness to return.","strategy":"Explain the reason truthfully and within the necessary scope. Discuss what the period meant to you, what you learned and how you are prepared now. Personal or health information can remain private beyond what is relevant.","sample":"After completing my previous project, I took time to reassess my career direction. During that period, I followed industry developments and strengthened my professional knowledge. I am now looking for a role where I can make the best use of my experience.","pitfalls":"Concealing a gap, inventing experience, oversharing personal circumstances or appearing desperate."},{"no":9,"q":"How do you work with a team?","intent":"To assess collaboration, independent judgment, accountability and conflict management.","strategy":"Explain how you establish shared goals, divide responsibilities and resolve differences. Use an example in which your individual expertise contributed to team performance.","sample":"I respect each person's expertise and accountability while aligning the team on goals and decision criteria. During a product launch, engineering and sales had conflicting requirements. We agreed on priorities based on customer impact and timing, and successfully launched the product.","pitfalls":"Insisting that you work better alone, or shifting responsibility for conflict onto other teams."},{"no":10,"q":"How was your relationship with your previous manager?","intent":"To understand how you manage professional relationships and demonstrate maturity and mutual respect.","strategy":"Describe your manager's working style, what you learned and how you handled differences. When discussing difficulties, focus on facts, actions and lessons.","sample":"My previous manager valued the reasoning behind decisions as much as the results. Initially, it took time to align on reporting standards. I built trust by presenting options, evidence and risks together whenever a key decision was needed.","pitfalls":"Personal criticism, one-sided judgment or excessive flattery."},{"no":11,"q":"Where do you see yourself in five years?","intent":"To assess your long-term direction, growth mindset and alignment with this opportunity.","strategy":"Focus on the problems you want to solve and capabilities you want to develop, rather than only a job title. Distinguish your near-term contribution from your longer-term goals, and connect both to the role.","sample":"My first priority is to deliver meaningful results in this role and solve the company's important challenges. Over the longer term, I hope to develop into a leader who grows both the business and its people while taking responsibility for increasingly complex problems.","pitfalls":"Targeting the interviewer's position, offering vague aspirations, or describing plans unrelated to the role."},{"no":12,"q":"What are your compensation expectations?","intent":"To determine whether your expectations are compatible with the responsibilities and the company's compensation structure.","strategy":"Prepare a range based on total compensation, including base salary, bonus, equity and benefits. First understand the scope of responsibility and performance criteria. Consult your recruiter as appropriate and describe current compensation accurately if you choose to share it.","sample":"I am looking for a fair total compensation package reflecting the responsibilities and expected outcomes. I would like to better understand the scope of the role and the company's compensation structure before discussing specific terms.","pitfalls":"Insisting on an inflexible figure, giving false compensation details or avoiding necessary discussions."},{"no":13,"q":"Do you have any questions for us?","intent":"To evaluate preparation, business understanding and your ability to make informed decisions through questions.","strategy":"Prepare two or three questions that have not been answered. Prioritize the role's objectives, authority, success measures and culture. Discuss compensation, working conditions and next steps at an appropriate time.","sample":"What is the most important challenge for this role to address after joining? How would you evaluate a successful hire after six months or a year? What level of decision-making authority would the leader have?","pitfalls":"Repeating already answered questions, having no questions because of lack of preparation, or taking an unnecessarily confrontational tone."}],"deepGroups":[{"id":"A","title":"Value & Company Understanding","sub":"Show how your capabilities connect to the role."},{"id":"B","title":"Performance & Organizational Leadership","sub":"Demonstrate leadership and execution through concrete examples."},{"id":"C","title":"Failure, Feedback & Change","sub":"These questions reveal your approach to challenges and your ability to learn."},{"id":"D","title":"Leadership & Career Choices","sub":"Show how you lead people and make long-term career decisions."},{"id":"E","title":"Relationships, Motivation & Interests","sub":"Be candid and concise while highlighting meaning relevant to your work."}],"deep":[{"no":1,"group":"A","q":"What unique contribution would you bring?","tip":"Connect two core strengths to the company's challenges and substantiate them with examples. Ask first about priorities you do not yet understand."},{"no":2,"group":"A","q":"How successful have you been so far?","tip":"Define what success means to you, then support it with evidence of business performance, team growth or customer value."},{"no":3,"group":"A","q":"What are your career aspirations?","tip":"Connect your immediate goal of delivering results in this role with your long-term professional and leadership development."},{"no":4,"group":"A","q":"What do you know about our company?","tip":"Research products, markets and publicly disclosed strategy. Share observations and thoughtful questions, rather than reciting facts."},{"no":5,"group":"A","q":"What qualities would help you succeed here?","tip":"Identify two or three capabilities closest to the role's requirements and demonstrate them through actual achievements."},{"no":6,"group":"A","q":"What matters most to you in your work?","tip":"Connect your genuine values to the role. Be clear about priorities such as growth, autonomy and customer value."},{"no":7,"group":"B","q":"How long would it take you to deliver results?","tip":"Understand the organization's current position, then propose a realistic timeframe and staged objectives. Do not promise rapid results without evidence."},{"no":8,"group":"B","q":"How would you describe your management style?","tip":"Explain goal setting, delegation, feedback and how you adapt decision-making to different situations, using a real example."},{"no":9,"group":"B","q":"What was your most challenging management situation?","tip":"Describe your judgment criteria, actions, results and lessons under complex stakeholder demands and constraints."},{"no":10,"group":"B","q":"What do you prioritize when hiring talent?","tip":"Explain how you evaluate role-specific capabilities, evidence of performance, collaboration and growth potential using consistent criteria."},{"no":11,"group":"B","q":"How have you handled underperformance or workforce changes?","tip":"Protect privacy and explain the situation, feedback and support, process, decision and lessons. If inexperienced, describe your approach."},{"no":12,"group":"B","q":"Tell us about meeting a deadline under pressure.","tip":"Describe prioritization, scheduling, resource allocation and collaboration, including both quality and outcomes."},{"no":13,"group":"C","q":"What was your most difficult work situation?","tip":"Focus on your problem-solving skills, stakeholder coordination, calm judgment and lessons, rather than on the problem alone."},{"no":14,"group":"C","q":"Describe a goal you did not achieve. Why?","tip":"Explain the gap between target and outcome, your judgment, controllable and uncontrollable factors, and subsequent corrective actions."},{"no":15,"group":"C","q":"Have you ever received criticism about your work?","tip":"Describe the feedback, how you evaluated it, what you changed and the results that followed."},{"no":16,"group":"C","q":"What have you learned from failure?","tip":"Acknowledge the root cause and your responsibility. Explain the processes you changed to reduce the likelihood of recurrence."},{"no":17,"group":"C","q":"What major changes do you see in our industry?","tip":"Select two or three shifts in markets, customers, technology or competition. Explain the evidence and business implications."},{"no":18,"group":"C","q":"What is your ideal work environment?","tip":"Describe the context in which you perform best, your working style and realistic conditions for success."},{"no":19,"group":"D","q":"How many people have you managed?","tip":"Distinguish direct and indirect reports, team composition, budget responsibility and accountability for results."},{"no":20,"group":"D","q":"Tell us about a time you demonstrated leadership.","tip":"Connect the situation, shared objective, specific actions you took to mobilize people, and outcomes for the team and business."},{"no":21,"group":"D","q":"How would your team describe you?","tip":"Use real feedback to discuss strengths, development areas, team member growth and trust-building."},{"no":22,"group":"D","q":"How would your former manager describe your strengths and weaknesses?","tip":"Ground your response in actual feedback and working practices. Maintain consistency with your resume and references."},{"no":23,"group":"D","q":"What kind of company or role would you like to commit to?","tip":"Explain the business and role conditions in which you can contribute long term, then connect them to this opportunity."},{"no":24,"group":"D","q":"How would you change the organization after joining?","tip":"First listen to executives, team members and customers and review data. Then assess whether and where change is necessary."},{"no":25,"group":"E","q":"Are you interviewing with other companies?","tip":"Be honest about your progress and decision criteria within the scope you can share. You need not disclose company names."},{"no":26,"group":"E","q":"What books or content do you enjoy?","tip":"Briefly explain your genuine interests and how the content has influenced your work or thinking."},{"no":27,"group":"E","q":"What motivates you?","tip":"Connect your answer to real situations that energized you, such as solving complex problems, creating customer value or developing people."},{"no":28,"group":"E","q":"Tell us about a time you demonstrated originality.","tip":"Explain the limits of the previous approach, your new idea, how you tested it and the resulting outcome."},{"no":29,"group":"E","q":"How do you build relationships with managers, peers and reports?","tip":"Give an example of aligning different expectations, clarifying shared goals and building trust."},{"no":30,"group":"E","q":"What do you enjoy outside work?","tip":"Respond genuinely and concisely. Let your interests and way of life come through naturally."}],"bspe":[{"key":"BUSINESS","name":"Results","desc":"How have you influenced key metrics such as revenue, profitability, customer growth or market share? Specify the figures, timeframes and scope of your accountability."},{"key":"STRATEGY","name":"Judgment","desc":"What assumptions and data guided your strategy? Explain realistic alternatives, the risks you accepted and how you validated your decisions."},{"key":"PEOPLE","name":"Leadership","desc":"How have you hired, developed and empowered key talent? Demonstrate changes in team capability and results, not merely team size."},{"key":"EXECUTION","name":"Accountability","desc":"Under constraints, what did you prioritize or deprioritize? Describe your execution framework and performance management approach."}],"days90":[{"range":"0–30","title":"Listen & diagnose","desc":"Meet leaders, teams and customers. Assess key metrics and risks."},{"range":"31–60","title":"Align priorities","desc":"Agree on objectives, initiatives, ownership and success criteria."},{"range":"61–90","title":"Execute & validate","desc":"Launch initial improvements and report outcomes and lessons."}],"days90Title":"A hypothetical first 90 days","days90Caution":"Avoid promising restructuring or results before understanding the organization. Treat the plan as a hypothesis to be refined alongside the company's expectations.","ask":[{"label":"Success measures","q":"What outcomes or metrics would define success after six months or one year?"},{"label":"Business priorities","q":"What are the organization's most important business challenges right now?"},{"label":"Scope & authority","q":"How are decision-making authority and key stakeholder relationships structured?"},{"label":"Culture","q":"When opinions differ, how does the organization generally make decisions?"},{"label":"Next steps","q":"Is there anything else you would like to explore or clarify based on today's conversation?"}],"askTitle":"Five questions to ask your interviewer","checklist":["I have reviewed the company's products, markets, recent developments and job description.","I can introduce myself and explain my reason for moving in a natural 60-90 second response.","I have prepared three key achievements using the STAR framework.","I can distinguish metrics, timing, my personal contribution and team achievements.","I can discuss failures, conflicts and development areas honestly and explain corrective actions.","I understand why I am interested and what I could contribute to the company.","For executive roles, I am ready to discuss business, leadership and execution.","I have prepared two or three questions and clarified my career decision criteria.","I am ready to discuss compensation, availability and other processes accurately.","I have confirmed the interview time, location or meeting link and tested my setup."]}};

/* ── BSPE 4축 + 90일 가설 — 연습용 질문·주의점 (가이드 p.15 원문 취지 그대로) ── */
const EXEC_BS_EXTRA = {
  ko: {
    bspeQ: {
      Business: 'Business | 사업 성과 — 매출·수익성·고객·시장 점유율 등 핵심 지표에 어떤 영향을 만들었는지, 수치와 기간, 본인의 책임 범위와 함께 말씀해 주세요.',
      Strategy: 'Strategy | 전략적 판단 — 어떤 가설과 데이터로 전략을 선택했는지, 현실적인 대안과 감수한 리스크, 결정 이후의 검증 과정을 설명해 주세요.',
      People: 'People | 조직 리더십 — 핵심 인재를 어떻게 발굴·육성·위임했는지, 팀 규모뿐 아니라 조직의 역량 변화와 성과를 제시해 주세요.',
      Execution: 'Execution | 실행력과 책임 — 제약이 있는 상황에서 무엇을 우선하고 무엇을 포기했는지, 실행 체계와 성과 관리 방법을 보여주세요.'
    },
    bspePitfall: {
      Business: '수치·기간 없이 성과를 주장하거나, 본인의 책임 범위를 밝히지 않는 답변.',
      Strategy: '가설·데이터 없이 결과만 말하거나, 대안과 감수한 리스크·검증 과정을 빠뜨리는 답변.',
      People: '팀 규모만 말하거나, 조직의 역량 변화와 성과를 보여주지 못하는 답변.',
      Execution: '무엇을 우선하고 포기했는지, 실행 체계와 성과 관리 방법이 드러나지 않는 답변.'
    },
    days90Q: '합류 후 90일을 가설로 말씀해 주세요. 0–30일(진단·경청), 31–60일(우선순위 합의), 61–90일(실행·검증) — 각 단계에서 무엇을 확인하고 어떤 순서로 움직이겠습니까? 실제 조직을 이해하기 전에는 개편이나 성과를 단정하지 말고 가설로 제시해 주세요.'
  },
  en: {
    bspeQ: {
      Business: 'Business | Results — How have you influenced key metrics such as revenue, profitability, customer growth or market share? Specify the figures, timeframes and scope of your accountability.',
      Strategy: 'Strategy | Judgment — What assumptions and data guided your strategy? Explain realistic alternatives, the risks you accepted and how you validated your decisions.',
      People: 'People | Leadership — How have you hired, developed and empowered key talent? Demonstrate changes in team capability and results, not merely team size.',
      Execution: 'Execution | Accountability — Under constraints, what did you prioritize or deprioritize? Describe your execution framework and performance management approach.'
    },
    bspePitfall: {
      Business: 'Claiming results without figures or timeframes, or leaving the scope of your accountability unclear.',
      Strategy: 'Describing outcomes without assumptions or data, or skipping alternatives, accepted risks and validation.',
      People: 'Talking only about team size without showing changes in capability and results.',
      Execution: 'Not saying what you prioritized or dropped, and showing no execution framework or performance management.'
    },
    days90Q: 'Share your first 90 days as a hypothesis — days 0–30 (listen & diagnose), days 31–60 (align priorities), days 61–90 (execute & validate). What would you examine and in what order? Avoid promising restructuring or results before understanding the organization; frame the plan as a hypothesis.'
  }
};


/* ═══════════════════════════════════════════════════════════════════════
   v1.4.9 — 질문별 모범답안 다중 사례(3종: 성과·확장형 / 문제해결·협업형 / 리더십·전략형)와
            같은 의도의 질문 유형 변형(4종: 기본형 / 압박·돌직구형 / 꼬리질문·심층형 / 실전·확장형)
   · EXEC_GUIDE.core 의 sample·q 는 그대로 두고, v1.4.9 확장 데이터를 문항 번호로 덧붙인다.
   · 사용자가 말로 요청하면 SampleGen 이 프레임 조합으로 무한 변주를 생성한다.
   ═══════════════════════════════════════════════════════════════════════ */
const EXEC_V149 = {"ko":{"1":{"samples":[{"style":"성과·확장형","text":"저는 B2B SaaS 사업에서 제품 전략과 조직 성장을 이끌어 온 리더입니다. 이전 회사에서는 제품 출시와 고객 유지율 개선을 주도했습니다. 이러한 경험을 바탕으로 귀사의 제품 경쟁력과 지속 가능한 성장에 기여하고 싶습니다."},{"style":"문제해결·협업형","text":"저는 복잡하게 얽힌 업무 문제를 데이터로 풀어내는 데 강점이 있는 사업가입니다. 지난 조직에서는 부서 간 우선순위가 엇갈려 출시가 지연되던 프로젝트에 들어가, 고객 영향 기준으로 과제를 다시 정리하고 개발·영업과 함께 석 달 만에 출시를 앞당겼습니다. 같은 방식으로 귀사의 복잡한 과제를 풀어내고 싶습니다."},{"style":"리더십·전략형","text":"저는 전략을 세우는 데서 멈추지 않고 조직이 실행하게 만드는 리더입니다. 기존 사업의 성장이 멈춘 시점에 신규 사업의 방향을 잡고, 다섯 명의 태스크포스를 이끌어 첫해 매출 기반을 만들었습니다. 이제 그 경험을 귀사의 다음 성장 단계에 쓰고 싶습니다."}],"qVariants":[{"type":"기본형","text":"자기소개를 부탁드립니다."},{"type":"압박·돌직구형","text":"시간이 없으니 30초 안에 요약해 보세요. 본인이 누구이고, 왜 우리와 일해야 하는지만 말씀하시면 됩니다."},{"type":"꼬리질문·심층형","text":"방금 말씀하신 경험 중 이 역할과 가장 직접적으로 연결되는 한 가지를 더 구체적으로 말씀해 주시겠어요?"},{"type":"실전·확장형","text":"이력서를 보지 않고 기억에 남는 소개를 하신다면, 첫 문장을 무엇으로 시작하시겠습니까?"}]},"2":{"samples":[{"style":"성과·확장형","text":"현재 조직에서 신규 사업을 안착시키며 많은 경험을 쌓았습니다. 이제는 사업 전략부터 실행까지 더 넓은 책임을 맡고 싶습니다. 이번 포지션은 그동안 축적한 역량을 더 큰 문제 해결에 활용할 수 있다는 점에서 관심을 갖게 되었습니다."},{"style":"문제해결·협업형","text":"지난 3년간 신규 사업을 런칭하고 안정 궤도까지 올려놓는 경험을 했습니다. 다만 이제는 그 사업의 다음 단계보다 더 큰 판단이 필요하다는 생각이 들었습니다. 이직은 불만 때문이 아니라, 지금까지 쌓은 역량을 더 넓은 책임에 연결하고 싶어서입니다."},{"style":"리더십·전략형","text":"현재 조직은 안정적이지만 의사결정 권한이 제 역할 범위에 머물러 있습니다. 저는 전략 수립부터 실행과 조직 성장까지 하나의 흐름으로 책임지는 리더로 성장하고 싶습니다. 이 포지션은 그 범위를 함께 만들어 갈 수 있는 자리라고 보았습니다."}],"qVariants":[{"type":"기본형","text":"왜 이직을 고려하고 계십니까?"},{"type":"압박·돌직구형","text":"솔직히 지금 회사에서 어디가 불만입니까? 불만 때문에 나가시는 거라면 그대로 말씀하셔도 됩니다."},{"type":"꼬리질문·심층형","text":"이직한 뒤 지금 회사에서 겪은 그 문제가 다시 나타난다면, 그때는 어떻게 하시겠습니까?"},{"type":"실전·확장형","text":"이직을 결심하게 된 결정적인 순간 하나를 말씀해 주세요. 지금 회사가 잘 나가고 있다면 왜 나가시는지 더 궁금합니다."}]},"3":{"samples":[{"style":"성과·확장형","text":"귀사가 기존 고객 기반을 바탕으로 새로운 시장을 확장하고 있다는 점에 주목했습니다. 저도 시장 진입 전략과 사업 개발을 경험했기에 그 과정에 기여할 수 있다고 생각합니다. 특히 확장 과정에서 가장 우선하는 과제를 이해하고 싶습니다."},{"style":"문제해결·협업형","text":"귀사의 서비스를 직접 써 보며 고객 관점에서 궁금한 점이 생겼습니다. 사용 초반의 이탈 지점을 어떻게 관리하는지가 특히 궁금했는데, 제가 이전에 고객 여정을 분석해 이탈률을 낮춘 경험과 맞닿아 있었습니다. 그 경험으로 귀사의 고객 유지 성과에 기여하고 싶습니다."},{"style":"리더십·전략형","text":"귀사가 새로운 시장으로 사업을 확장하는 시점에 주목했습니다. 확장기는 전략의 방향이 매출을 크게 가른다고 생각합니다. 저는 시장 진입 전략과 파트너십을 설계해 본 경험이 있어, 초기 방향을 잡는 데 함께하고 싶습니다."}],"qVariants":[{"type":"기본형","text":"우리 회사에 지원한 이유는 무엇입니까?"},{"type":"압박·돌직구형","text":"그 말은 어느 회사에나 할 수 있을 것 같습니다. 우리가 아니면 안 되는 이유 하나만 말씀해 주세요."},{"type":"꼬리질문·심층형","text":"우리 제품이나 서비스를 직접 써 보셨습니까? 부족하다고 느낀 점이 있다면 어떻게 바꾸시겠습니까?"},{"type":"실전·확장형","text":"본인 경험은 잠시 내려놓고, 우리 회사가 지금 처한 과제 기준으로 지원 이유를 다시 말씀해 주세요."}]},"4":{"samples":[{"style":"성과·확장형","text":"이 역할에 필요한 것은 성장 전략 수립과 실행력이라고 이해했습니다. 저는 이전 조직에서 영업 프로세스를 재설계하고 팀과 함께 매출을 개선한 경험이 있습니다. 그 경험을 귀사의 상황에 맞춰 적용하겠습니다."},{"style":"문제해결·협업형","text":"이 역할의 핵심은 고객과 이해관계자가 엇갈리는 상황을 조율하는 것이라고 봤습니다. 저는 이전 조직에서 세 부서의 요구가 충돌한 프로젝트를 맡아, 우선순위 기준을 합의하고 일정을 지켜낸 경험이 있습니다. 팀의 실행을 함께 끌어올릴 수 있다고 생각합니다."},{"style":"리더십·전략형","text":"이 역할은 성장 전략과 조직의 실행력을 동시에 요구한다고 이해했습니다. 저는 사업 전략을 세우고, 팀의 성과 기준과 역할을 재정리해 결과로 연결한 경험이 있습니다. 귀사의 과제가 무엇인지 더 듣고, 제 경험이 어디에 맞는지 구체적으로 말씀드리고 싶습니다."}],"qVariants":[{"type":"기본형","text":"왜 당신이 적임자라고 생각하십니까?"},{"type":"압박·돌직구형","text":"비슷한 경력을 가진 후보가 세 명 더 있습니다. 그분들이 아니라 당신이어야 하는 이유가 무엇입니까?"},{"type":"꼬리질문·심층형","text":"그 강점이 이 역할에서 오히려 실패로 이어질 수 있는 상황은 어떤 경우라고 생각하십니까?"},{"type":"실전·확장형","text":"이 역할에 합류해 첫 90일 동안 만들 성과를 숫자와 함께 말씀해 주세요."}]},"5":{"samples":[{"style":"성과·확장형","text":"전환율이 정체된 상황에서 저는 고객 여정을 분석하고 개선 과제를 우선순위화했습니다. 개발·영업과 함께 실험을 운영해 6개월간 전환율을 15% 상대 개선했습니다. 이후 이 실험 체계를 다른 팀에도 확산했습니다."},{"style":"문제해결·협업형","text":"고객 이탈이 늘어나던 시점에 원인을 데이터로 나눠 보니, 온보딩 단계의 혼란이 가장 컸습니다. 저는 고객 성공팀과 함께 온보딩 절차를 재설계했고, 석 달 만에 초기 이탈률을 20% 낮췄습니다. 이 경험으로 원인을 좁히고 협업으로 해결하는 방식을 보여드렸습니다."},{"style":"리더십·전략형","text":"성장이 정체된 사업의 방향을 다시 잡아야 했을 때, 시장·고객 데이터를 근거로 두 개의 전략을 세우고 팀을 나눠 검증했습니다. 그 결과 하나의 축에 집중하기로 결정했고, 다음 해 매출이 두 자릿수로 성장했습니다. 판단의 근거와 실행을 함께 챙긴 성과였다고 생각합니다."}],"qVariants":[{"type":"기본형","text":"가장 의미 있는 성과는 무엇입니까?"},{"type":"압박·돌직구형","text":"그 성과 중 본인이 직접 했다고 100% 말할 수 있는 부분은 어디까지입니까? 팀 성과 아닙니까?"},{"type":"꼬리질문·심층형","text":"그 수치는 어떻게 측정했습니까? 같은 기간 시장이 좋아서 생긴 결과는 아닌가요?"},{"type":"실전·확장형","text":"같은 성과를 한 번 더 내야 한다면, 이 역할에서 어떻게 다른 방식으로 만드시겠습니까?"}]},"6":{"samples":[{"style":"성과·확장형","text":"저의 강점은 복잡한 문제의 구조를 잡는 능력과 이해관계자를 움직이는 실행력입니다. 이전 프로젝트에서 고객 이탈의 원인을 데이터로 분류하고, 조직별 책임과 우선순위를 정해 개선안을 실행했습니다."},{"style":"문제해결·협업형","text":"저는 문제를 구조화해 팀이 같은 그림을 보게 만드는 데 강점이 있습니다. 복잡한 이슈가 여럿 얽혔을 때 원인과 해결 과제를 정리해 공유하는 습관이 있어, 동료들이 우선순위를 빠르게 맞출 수 있었습니다. 협업의 속도가 올라가는 것을 직접 여러 번 확인했습니다."},{"style":"리더십·전략형","text":"제 강점은 전략을 실행 단계까지 끌고 가는 추진력입니다. 목표를 세우는 데서 끝내지 않고, 담당자·기한·성과 기준을 정해 팀이 움직이게 합니다. 이전 사업에서 연초 계획의 80%를 상반기 안에 실행으로 옮긴 경험이 있습니다."}],"qVariants":[{"type":"기본형","text":"본인의 강점은 무엇입니까?"},{"type":"압박·돌직구형","text":"그 강점은 누구나 말합니다. 본인만의 차이가 무엇이라고 생각하십니까?"},{"type":"꼬리질문·심층형","text":"그 강점이 통하지 않았던 가장 답답한 경험은 무엇이었습니까?"},{"type":"실전·확장형","text":"그 강점을 이 직무의 어떤 과제에 가장 먼저 써 보시겠습니까?"}]},"7":{"samples":[{"style":"성과·확장형","text":"과거에는 완성도를 높이기 위해 의사결정을 늦추는 경향이 있었습니다. 지금은 결정의 가역성과 영향도를 구분하고, 필요한 데이터와 마감 시점을 먼저 합의합니다. 덕분에 의사결정 속도가 개선되었습니다."},{"style":"문제해결·협업형","text":"저는 일을 직접 챙기려는 경향이 강해, 과거에는 팀원에게 위임하지 못하고 혼자 병목이 되곤 했습니다. 지금은 업무별로 담당자를 명확히 정하고 결과 기준만 공유한 뒤 맡기는 연습을 하고 있습니다. 덕분에 제가 더 큰 판단에 시간을 쓸 수 있게 됐습니다."},{"style":"리더십·전략형","text":"제 약점은 발표나 회의에서 논리를 너무 촘촘하게 준비하다 보니, 현장에서 즉흥적인 질문에 답이 늦어지는 점입니다. 이를 보완하려고 주요 회의 전에 예상 질문과 핵심 메시지를 세 줄로 정리하고, 동료에게 피드백을 받으며 연습하고 있습니다. 최근에는 답변 속도가 눈에 띄게 빨라졌습니다."}],"qVariants":[{"type":"기본형","text":"개선하고 싶은 약점은 무엇입니까?"},{"type":"압박·돌직구형","text":"그건 약점이 아니라 장점처럼 들립니다. 주변이 실제로 지적하는 약점은 무엇입니까?"},{"type":"꼬리질문·심층형","text":"최근 1년간 그 약점을 고치려고 무엇을 하셨고, 좋아졌다는 것은 어떻게 확인하셨습니까?"},{"type":"실전·확장형","text":"치명적인 약점이 하나 있다면 면접관에게 말씀하시겠습니까? 솔직하게 답해 보세요."}]},"8":{"samples":[{"style":"성과·확장형","text":"이전 프로젝트를 마친 뒤 다음 커리어의 방향을 재정비하는 시간을 가졌습니다. 그 기간 동안 관련 산업 동향을 학습하고 전문성을 보완했습니다. 현재는 제 경험을 가장 잘 활용할 수 있는 역할을 찾고 있습니다."},{"style":"문제해결·협업형","text":"퇴사 후 가족의 간병으로 석 달을 온전히 가정에 썼습니다. 그 기간에도 실무 감각을 잃지 않으려고 짧은 프로젝트 자문과 온라인 강의를 병행했습니다. 지금은 가정 상황이 정리되어, 이전처럼 온전히 일에 몰입할 준비가 되어 있습니다."},{"style":"리더십·전략형","text":"이직과 이직 사이에 시장을 다시 살펴보는 시간을 의도적으로 가졌습니다. 관심 있는 산업의 보고서와 기업 자료를 읽고, 전환하려는 분야의 사람들을 만나며 방향을 구체화했습니다. 그 결과 지금 지원하는 이 영역이 제 경험과 가장 잘 맞는다는 확신을 갖게 됐습니다."}],"qVariants":[{"type":"기본형","text":"경력 공백 기간에는 무엇을 하셨습니까?"},{"type":"압박·돌직구형","text":"공백이 길어요. 그동안 실무에서 손을 떼고 계셨다는 뜻 아닙니까? 지금 속도를 따라올 수 있습니까?"},{"type":"꼬리질문·심층형","text":"왜 지금이어야 합니까? 석 달 전이나 여섯 달 뒤가 아니라 왜 지금인가요?"},{"type":"실전·확장형","text":"그 공백을 리스크로 보는 사람도 있습니다. 리스크가 아니라 투자였다고 설득해 보세요."}]},"9":{"samples":[{"style":"성과·확장형","text":"저는 각자의 전문성과 책임을 존중하되 목표와 판단 기준은 함께 맞추는 편입니다. 제품 출시 때 개발과 영업의 요구가 충돌했지만 고객 영향과 일정에 따라 우선순위를 합의해 출시에 성공했습니다."},{"style":"문제해결·협업형","text":"저는 팀의 목표가 맞으면 역할은 최대한 자율에 맡기는 편입니다. 이전에 마감 직전에 일정이 틀어졌을 때, 각자 맡은 일을 먼저 투명하게 공유하고, 내가 잘하는 부분을 먼저 도와주자고 제안했습니다. 결과적으로 팀 모두가 하나의 목표를 위해 움직였습니다."},{"style":"리더십·전략형","text":"저는 갈등이 생기면 사람보다 목표와 기준으로 돌아가서 이야기합니다. 의견이 팽팽할 때는 고객과 회사에 미치는 영향, 실행 가능성, 기한을 기준으로 선택지를 정리해 팀이 결정하게 돕습니다. 결정이 나면 반대했던 의견도 함께 실행합니다."}],"qVariants":[{"type":"기본형","text":"팀으로 일하는 방식은 어떻습니까?"},{"type":"압박·돌직구형","text":"내가 옳다고 확신하는데 팀원이 끝까지 물러서지 않는다면, 밀어붙이십니까, 양보하십니까?"},{"type":"꼬리질문·심층형","text":"동료와 크게 충돌했던 경험 하나를 말씀해 주세요. 그때 본인의 잘못은 무엇이었습니까?"},{"type":"실전·확장형","text":"상위 리더가 팀의 결정을 무시하고 본인 방식을 고집할 때는 어떻게 하시겠습니까?"}]},"10":{"samples":[{"style":"성과·확장형","text":"이전 상사께서는 결과뿐 아니라 판단의 근거를 중요하게 여기셨습니다. 처음에는 보고 기준을 맞추기 어려웠지만 주요 결정에 대해 선택지와 리스크를 함께 제시하면서 신뢰를 쌓았습니다."},{"style":"문제해결·협업형","text":"상사와 좋은 관계만 있었던 것은 아닙니다. 보고 방식에서 자주 부딪혔지만, 제가 상사의 우선순위와 기준을 먼저 이해하려고 노력했고, 두 달쯤 지나자 서로의 기대가 맞춰졌습니다. 그 경험으로 상사의 기준을 먼저 묻는 습관이 생겼습니다."},{"style":"리더십·전략형","text":"이전 상사는 위임을 잘하는 편이라 제가 큰 프로젝트를 맡을 수 있었습니다. 다만 중간 보고가 적으면 불안해하셔서, 주간 진행 보고를 먼저 정례화했습니다. 그 뒤로는 신뢰가 쌓여 더 큰 권한을 맡을 수 있었습니다."}],"qVariants":[{"type":"기본형","text":"이전 상사와의 관계는 어떠했습니까?"},{"type":"압박·돌직구형","text":"솔직히 그 상사와 잘 맞지 않아 힘들었던 점이 있었을 겁니다. 지금 말씀해 보세요."},{"type":"꼬리질문·심층형","text":"그 상사가 당신을 평가한다면 어떤 점이 아쉽다고 말할까요?"},{"type":"실전·확장형","text":"상사가 부당한 지시를 내렸을 때 구체적으로 어떻게 대처하셨습니까?"}]},"11":{"samples":[{"style":"성과·확장형","text":"먼저 이 역할에서 회사의 중요한 과제를 해결하고 조직의 성과를 만드는 데 집중하겠습니다. 중장기적으로는 사업과 사람 모두를 성장시키며 더 복잡한 문제를 책임질 수 있는 리더가 되고 싶습니다."},{"style":"문제해결·협업형","text":"5년 뒤에는 이 분야에서 ‘이 사람에겐 이 일을 맡긴다’는 신뢰를 받는 전문가가 되고 싶습니다. 가까운 2년은 이 역할의 핵심 성과를 내는 데 집중하고, 그 뒤에는 후배를 키우며 조직의 역량을 넓히고 싶습니다."},{"style":"리더십·전략형","text":"장기적으로는 단일 사업이 아니라, 사업·조직·시장을 함께 보는 리더로 성장하고 싶습니다. 그러기 위해 지금 이 역할에서 현장의 문제를 가장 먼저 해결하는 경험을 쌓고 싶습니다. 5년 뒤에는 회사의 성장 방향을 함께 설계하는 자리에 있고 싶습니다."}],"qVariants":[{"type":"기본형","text":"5년 후 어떤 모습이고 싶습니까?"},{"type":"압박·돌직구형","text":"5년 뒤에는 지금 이 자리를 떠나 있을 것 같은데요. 왜 우리가 당신에게 투자해야 합니까?"},{"type":"꼬리질문·심층형","text":"그 목표에 도달하려면 올해 안에 반드시 배워야 할 역량 하나는 무엇입니까?"},{"type":"실전·확장형","text":"5년 뒤 우리 회사에서 당신이 없으면 안 되는 이유는 무엇이라고 말씀하시겠습니까?"}]},"12":{"samples":[{"style":"성과·확장형","text":"역할과 책임, 기대 성과에 상응하는 합리적인 총보상을 기대합니다. 현재 논의 중인 포지션의 범위와 회사의 보상 구조를 좀 더 이해한 뒤 구체적으로 협의하고 싶습니다."},{"style":"문제해결·협업형","text":"현재 기본급과 성과급을 합해 총보상 기준으로 말씀드리겠습니다. 지금 수준에서 역할의 책임 범위가 넓어지는 만큼 합리적인 인상과 성과 연동 구조를 기대합니다. 구체적인 금액은 포지션의 책임과 평가 기준을 조금 더 이해한 뒤 맞춰 보고 싶습니다."},{"style":"리더십·전략형","text":"보상은 총보상 관점에서 접근하고 싶습니다. 기본급뿐 아니라 성과급, 주식, 복지까지 포함해 역할에 상응하는 수준을 기대합니다. 회사의 보상 철학과 평가 기준을 먼저 듣고, 서로 납득할 수 있는 지점을 찾겠습니다."}],"qVariants":[{"type":"기본형","text":"희망 보상 수준은 어느 정도입니까?"},{"type":"압박·돌직구형","text":"구체적인 숫자로 말씀해 주세요. ‘협의’ 같은 대답은 필요 없습니다."},{"type":"꼬리질문·심층형","text":"제시된 금액이 기대에 못 미친다면, 어떤 조건이면 오실 수 있습니까?"},{"type":"실전·확장형","text":"현재 받는 총보상을 말씀해 주시고, 어느 정도면 이 모험을 결정하시겠습니까?"}]},"13":{"samples":[{"style":"성과·확장형","text":"이 포지션이 합류 후 가장 먼저 해결해야 할 과제는 무엇인가요? 6개월 또는 1년 후 성공적인 합류를 어떻게 평가하실까요? 그 과정에서 리더에게 어느 정도의 의사결정 권한이 주어지나요?"},{"style":"문제해결·협업형","text":"이 역할을 처음 맡은 분 중 가장 성과를 낸 분은 무엇이 달랐는지 궁금합니다. 그리고 현재 팀에서 가장 해결이 어려운 과제가 무엇인지도 여쭙고 싶습니다. 제가 준비한 경험이 그 과제에 닿아 있는지 확인하고 싶습니다."},{"style":"리더십·전략형","text":"앞으로 1년 동안 이 포지션의 성공을 어떤 지표로 보시는지가 가장 궁금합니다. 또한 의사결정 구조에서 이 역할에 주어지는 권한과 협업해야 할 주요 부서는 어디인지 알고 싶습니다. 그 기준을 알고 출발하고 싶습니다."}],"qVariants":[{"type":"기본형","text":"저희에게 궁금한 점이 있으신가요?"},{"type":"압박·돌직구형","text":"질문 시간이 1분 남았습니다. 정말 꼭 알아야 할 것 한 가지를 지금 말씀해 주세요."},{"type":"꼬리질문·심층형","text":"그 질문을 하신 이유가 있습니까? 우리 회사에 어떤 의문이 남아 있어서죠?"},{"type":"실전·확장형","text":"오늘 대화에서 아직 확인되지 않은 부분을 오히려 저에게 질문해 주시겠습니까?"}]}},"en":{"1":{"samples":[{"style":"Result & Growth","text":"I am a B2B SaaS leader with experience driving product strategy and organizational growth. In my previous role, I led product launches and initiatives to improve customer retention. I would like to apply that experience to strengthen your product competitiveness and support sustainable growth."},{"style":"Problem-solving & Collaboration","text":"I am a business leader who turns tangled operational problems into measurable results. In my last organization, a cross-team launch was stalled by conflicting priorities. I helped refocus the teams on customer impact and timeline, and we shipped three months earlier than planned. I would like to bring that same problem-solving approach to your challenges."},{"style":"Leadership & Strategy","text":"I am a leader who turns strategy into execution. When growth stalled in a mature business line, I set the direction for a new business and led a five-person task force that built its first-year revenue base. I now want to apply that experience to your next stage of growth."}],"qVariants":[{"type":"Standard","text":"Tell me about yourself."},{"type":"Pressure / Direct","text":"We only have 30 seconds. Tell me who you are and why we should work with you — right now."},{"type":"Follow-up / Deep-dive","text":"Of the experience you just described, which single example connects most directly to this role, and how?"},{"type":"Applied / Senior","text":"Without walking through your resume, what is the first sentence you want us to remember?"}]},"2":{"samples":[{"style":"Result & Growth","text":"I have gained valuable experience launching and stabilizing a new business in my current organization. I am now ready to take broader responsibility, from strategy to execution. This opportunity appeals to me because it would allow me to apply my experience to larger, more complex challenges."},{"style":"Problem-solving & Collaboration","text":"Over the last three years I have launched and stabilized a new business. I am proud of that, but I feel ready for a broader scope of decisions. This move is not about leaving a problem behind — it is about connecting what I have built to a larger responsibility."},{"style":"Leadership & Strategy","text":"My current organization is stable, but my decision-making authority stays within my current scope. I want to grow into a leader who owns strategy, execution and organizational growth end to end. This role looks like a place where I can build that scope together with the team."}],"qVariants":[{"type":"Standard","text":"Why are you considering a career move?"},{"type":"Pressure / Direct","text":"What do you dislike about your current company? Be honest — are you leaving because of a problem?"},{"type":"Follow-up / Deep-dive","text":"If the problem you are leaving returns in your next role, how will you handle it?"},{"type":"Applied / Senior","text":"Tell me about the single moment you decided to move. If your current company is doing well, why leave at all?"}]},"3":{"samples":[{"style":"Result & Growth","text":"I was interested to learn that your company is expanding into new markets from its established customer base. Having worked on market entry and business development, I believe I could contribute to that growth. I would particularly like to understand your current priorities for expansion."},{"style":"Problem-solving & Collaboration","text":"I used your product myself and noticed questions I would ask as a customer — especially how you manage early drop-offs. That connects to my experience analyzing customer journeys and reducing churn. I would like to contribute that experience to your retention results."},{"style":"Leadership & Strategy","text":"I noticed that your company is expanding into new markets from a strong base. Expansion is a moment when strategic direction makes a large difference. I have designed market-entry strategies and partnerships before, and I would like to help set that early direction."}],"qVariants":[{"type":"Standard","text":"Why do you want to work here?"},{"type":"Pressure / Direct","text":"That could apply to almost any company. Give me one reason it has to be us."},{"type":"Follow-up / Deep-dive","text":"Have you actually used our product? What is missing, and what would you change?"},{"type":"Applied / Senior","text":"Set your own background aside — from the company's challenges, why do you want in?"}]},"4":{"samples":[{"style":"Result & Growth","text":"I understand that this role requires both growth strategy and strong execution. In a previous organization, I helped redesign the sales process and worked with the team to improve revenue. I would bring that experience to your specific circumstances rather than assume a one-size-fits-all approach."},{"style":"Problem-solving & Collaboration","text":"I understand the core of this role is aligning customers and stakeholders when priorities conflict. In a previous organization, I led a project with three teams whose demands clashed — I helped agree on the criteria, and we delivered on time. I believe I can raise the team's execution together."},{"style":"Leadership & Strategy","text":"This role demands both growth strategy and organizational execution. I have set business strategy and then realigned team goals and roles to turn it into results. I would like to hear more about your specific challenges and show where my experience fits."}],"qVariants":[{"type":"Standard","text":"Why should we hire you?"},{"type":"Pressure / Direct","text":"We have three other candidates with similar experience. Why you instead of them?"},{"type":"Follow-up / Deep-dive","text":"In this role, when could your strength actually become a weakness?"},{"type":"Applied / Senior","text":"What will you deliver in your first 90 days — and how will you measure it?"}]},"5":{"samples":[{"style":"Result & Growth","text":"When conversion rates stalled, I analyzed the customer journey and prioritized improvement initiatives. Working with engineering and sales, I ran experiments that increased the conversion rate by 15% relative to baseline over six months. We subsequently extended the experiment process to other teams."},{"style":"Problem-solving & Collaboration","text":"When customer churn was rising, I broke the causes down by data and found that onboarding confusion was the biggest driver. Working with the customer success team, I redesigned the onboarding process and reduced early churn by 20% in three months. It shows how I narrow down a cause and solve it with others."},{"style":"Leadership & Strategy","text":"When growth stalled, I rebuilt the direction of the business: I set two strategic options based on market and customer data, split the team to test both, and then focused on the stronger axis. Revenue grew by double digits the following year. I am proud that the judgment and execution came together."}],"qVariants":[{"type":"Standard","text":"What are your most meaningful achievements?"},{"type":"Pressure / Direct","text":"How much of that result was truly yours? Wasn't it the team's?"},{"type":"Follow-up / Deep-dive","text":"How was that number measured — could it just be market tailwind?"},{"type":"Applied / Senior","text":"If you had to create that result again in this role, how would you do it differently?"}]},"6":{"samples":[{"style":"Result & Growth","text":"My strengths are structuring complex problems and mobilizing stakeholders to take action. On a previous project, I used data to categorize the causes of customer churn, clarified responsibilities and priorities across teams, and put an improvement plan into action."},{"style":"Problem-solving & Collaboration","text":"My strength is structuring complex problems so the team shares one picture. When several issues are tangled, I organize causes and priorities clearly, which helps colleagues align faster. I have seen collaboration speed up because of it more than once."},{"style":"Leadership & Strategy","text":"My strength is driving strategy into execution. I do not stop at setting goals — I define owners, deadlines and success criteria so the team moves. In a previous business, we executed 80% of the annual plan within the first half of the year."}],"qVariants":[{"type":"Standard","text":"What are your strengths?"},{"type":"Pressure / Direct","text":"Everyone says that. What makes your version of this strength different?"},{"type":"Follow-up / Deep-dive","text":"Tell me about a time your strength was not enough — how did you notice?"},{"type":"Applied / Senior","text":"Which challenge in this role would you apply that strength to first?"}]},"7":{"samples":[{"style":"Result & Growth","text":"In the past, I sometimes delayed decisions to improve the quality of the outcome. I now assess the reversibility and impact of decisions, and agree in advance on the data required and the decision deadline. This has improved my decision-making speed."},{"style":"Problem-solving & Collaboration","text":"I have a strong tendency to handle things myself, and in the past I failed to delegate, becoming a bottleneck. Now I assign clear owners and share only the outcome criteria, then let them run. It has freed me to spend more time on bigger decisions."},{"style":"Leadership & Strategy","text":"My weakness is that I prepare my reasoning so thoroughly that I can be slow to answer unexpected questions in the moment. To improve, I now write my key messages and likely questions in three lines before important meetings and practice with peers for feedback. My response speed has noticeably improved recently."}],"qVariants":[{"type":"Standard","text":"What are your areas for development?"},{"type":"Pressure / Direct","text":"That sounds like a disguised strength. What do colleagues actually criticize?"},{"type":"Follow-up / Deep-dive","text":"What did you do about it in the last year, and how did you measure the improvement?"},{"type":"Applied / Senior","text":"If you had a serious weakness, would you tell me? Be honest."}]},"8":{"samples":[{"style":"Result & Growth","text":"After completing my previous project, I took time to reassess my career direction. During that period, I followed industry developments and strengthened my professional knowledge. I am now looking for a role where I can make the best use of my experience."},{"style":"Problem-solving & Collaboration","text":"After leaving my job, I spent three months caring for a family member. To keep my practical skills sharp, I did short consulting projects and took online courses alongside it. Now the family situation is settled, and I am ready to commit fully to work again."},{"style":"Leadership & Strategy","text":"Between roles, I deliberately took time to reassess the market. I read industry reports, studied companies I admired and met people in the field I wanted to move into. As a result, I am confident this area is the best fit for my experience."}],"qVariants":[{"type":"Standard","text":"How did you spend your career break?"},{"type":"Pressure / Direct","text":"A gap that long means you were out of the game. Can you still move at our pace?"},{"type":"Follow-up / Deep-dive","text":"Why now — not six months ago or six months from now?"},{"type":"Applied / Senior","text":"Some will see this gap as a risk. Convince me it was an investment, not a hole."}]},"9":{"samples":[{"style":"Result & Growth","text":"I respect each person's expertise and accountability while aligning the team on goals and decision criteria. During a product launch, engineering and sales had conflicting requirements. We agreed on priorities based on customer impact and timing, and successfully launched the product."},{"style":"Problem-solving & Collaboration","text":"When the team's goal is clear, I give people as much autonomy as possible over their roles. When a deadline slipped once, I suggested sharing everyone's work openly and offering help where each of us was strongest. In the end the whole team moved toward one goal."},{"style":"Leadership & Strategy","text":"When conflict arises, I go back to the goal and criteria rather than the people. If opinions are split, I lay out the options by customer impact, feasibility and timeline and help the team decide. Once a decision is made, I execute it together with those who disagreed."}],"qVariants":[{"type":"Standard","text":"How do you work with a team?"},{"type":"Pressure / Direct","text":"When you are sure you are right and a teammate will not budge, do you push or yield?"},{"type":"Follow-up / Deep-dive","text":"Tell me about a real conflict with a colleague. What was your part in it?"},{"type":"Applied / Senior","text":"What do you do when a senior leader overrides the team's decision?"}]},"10":{"samples":[{"style":"Result & Growth","text":"My previous manager valued the reasoning behind decisions as much as the results. Initially, it took time to align on reporting standards. I built trust by presenting options, evidence and risks together whenever a key decision was needed."},{"style":"Problem-solving & Collaboration","text":"My relationship with my manager was not always smooth. We often disagreed on reporting style, so I worked to understand his priorities and standards first. Within about two months our expectations aligned. Since then, I have made it a habit to ask about my manager's criteria early."},{"style":"Leadership & Strategy","text":"My previous manager delegated well, which allowed me to lead large projects. However, he worried when interim updates were sparse, so I set up a weekly progress report. Trust grew, and I was given broader authority."}],"qVariants":[{"type":"Standard","text":"How was your relationship with your previous manager?"},{"type":"Pressure / Direct","text":"Be honest — what did you find difficult about your last manager?"},{"type":"Follow-up / Deep-dive","text":"What would your manager say was the one thing you should improve?"},{"type":"Applied / Senior","text":"Tell me about a time you pushed back on a manager's instruction."}]},"11":{"samples":[{"style":"Result & Growth","text":"My first priority is to deliver meaningful results in this role and solve the company's important challenges. Over the longer term, I hope to develop into a leader who grows both the business and its people while taking responsibility for increasingly complex problems."},{"style":"Problem-solving & Collaboration","text":"In five years, I want to be a trusted expert in this field — someone people say, 'Give that challenge to them.' For the next two years I will focus on delivering in this role, and after that I want to develop others and broaden the team's capabilities."},{"style":"Leadership & Strategy","text":"Longer term, I want to grow into a leader who looks at business, organization and market together — not a single function. To get there, I want to build hands-on experience solving frontline problems in this role. In five years I hope to be helping shape the company's growth direction."}],"qVariants":[{"type":"Standard","text":"Where do you see yourself in five years?"},{"type":"Pressure / Direct","text":"In five years you will probably have moved on — why should we invest in you?"},{"type":"Follow-up / Deep-dive","text":"What is one capability you must learn this year to get there?"},{"type":"Applied / Senior","text":"Five years from now, what can only you do in our company?"}]},"12":{"samples":[{"style":"Result & Growth","text":"I am looking for a fair total compensation package reflecting the responsibilities and expected outcomes. I would like to better understand the scope of the role and the company's compensation structure before discussing specific terms."},{"style":"Problem-solving & Collaboration","text":"Let me speak in terms of total compensation including base and bonus. Given the broader responsibility of this role, I would expect a reasonable increase and performance-linked structure. I would like to align on the specific number after better understanding the scope and evaluation criteria."},{"style":"Leadership & Strategy","text":"I approach compensation as a total package — base salary, bonus, equity and benefits — and I expect a level that reflects the responsibility. I would first like to hear the company's compensation philosophy and evaluation criteria, then find a point that works for both sides."}],"qVariants":[{"type":"Standard","text":"What are your compensation expectations?"},{"type":"Pressure / Direct","text":"Give me a number — not \"it is negotiable.\""},{"type":"Follow-up / Deep-dive","text":"If our offer falls short, what would make it a yes?"},{"type":"Applied / Senior","text":"What is your current total package, and what number makes this move worthwhile?"}]},"13":{"samples":[{"style":"Result & Growth","text":"What is the most important challenge for this role to address after joining? How would you evaluate a successful hire after six months or a year? What level of decision-making authority would the leader have?"},{"style":"Problem-solving & Collaboration","text":"I am curious what distinguished the people who succeeded most in this role. I would also like to know which challenge is hardest for the team right now, so I can see how my experience connects to it."},{"style":"Leadership & Strategy","text":"My main question is how you will measure success in this role over the next year. I would also like to understand the decision-making authority of the role and the key partners it works with. Knowing those criteria would help me start well."}],"qVariants":[{"type":"Standard","text":"Do you have any questions for us?"},{"type":"Pressure / Direct","text":"You have one minute left. What is the one thing you really need to know?"},{"type":"Follow-up / Deep-dive","text":"What prompted that question — what are you still unsure about?"},{"type":"Applied / Senior","text":"From your side, what has not been clarified today? May I ask about that?"}]}}};

function execLk(lang){ return lang === 'en' ? 'en' : 'ko'; }
function execIsEn(){ return ai.lang === 'en'; }

function execBspeItem(lang, b){
  const lk = execLk(lang); const L = lk === 'en';
  const keyN = String(b.key || '').charAt(0).toUpperCase() + String(b.key || '').slice(1).toLowerCase();
  const ex = EXEC_BS_EXTRA[lk];
  return {
    set: 'bspe', no: 0, key: keyN,
    label: 'BSPE · ' + keyN, tag: 'BSPE · ' + keyN,
    q: ex.bspeQ[keyN] || (keyN + ' — ' + b.desc),
    intent: (L ? 'Executive interview core axis · ' : '임원 면접 핵심 축 · ') + keyN + (b.name ? ' | ' + b.name : '') + ' — ' + b.desc,
    strategy: b.desc, sample: '',
    pitfalls: ex.bspePitfall[keyN] || ''
  };
}
function execDays90Item(lang){
  const lk = execLk(lang); const L = lk === 'en';
  const g = EXEC_GUIDE[lk]; const ex = EXEC_BS_EXTRA[lk];
  const stages = (g.days90 || []).map(d => d.range + ' ' + d.title + ' — ' + d.desc).join(' / ');
  return {
    set: 'days90', no: 0, key: 'days90',
    label: g.days90Title || (L ? 'First 90 days' : '합류 후 90일 가설'),
    tag: L ? '90-day hypothesis' : '합류 후 90일 가설',
    q: ex.days90Q,
    intent: (L ? 'Executive focus · ' : '임원 면접 핵심 · ') + stages,
    strategy: stages + (g.days90Caution ? ' — ' + g.days90Caution : ''),
    sample: '', pitfalls: g.days90Caution || ''
  };
}

/* 가이드 데이터 → 연습 큐 (core 13 · deep 30 · bspe 4축 + 90일 가설) */
function buildExecQueue(lang, setKey){
  const lk = execLk(lang); const g = EXEC_GUIDE[lk]; const L = lk === 'en';
  const vit = it => {
    if (!it) return it;
    if (!Array.isArray(it.samples) || !it.samples.length){
      it.samples = it.sample ? [{ style: L ? 'Sample' : '예시', text: it.sample }] : [];
    }
    if (!Array.isArray(it.qVariants) || !it.qVariants.length){
      it.qVariants = it.q ? [{ type: L ? 'Standard' : '기본형', text: it.q }] : [];
    }
    return it;
  };
  if (setKey === 'deep'){
    const gm = {}; (g.deepGroups || []).forEach(gr => { gm[gr.id] = gr; });
    return g.deep.map(d => {
      const gr = gm[d.group] || { title: '', sub: '' };
      return vit({
        set: 'deep', no: d.no, group: d.group,
        label: (L ? 'Deep ' : '심화 ') + pad2(d.no), tag: (L ? 'Deep Dive ' : '심화 30 · ') + pad2(d.no),
        q: d.q,
        intent: (L ? 'Deep-dive area · ' : '심화 영역 · ') + (gr.title || '') + (gr.sub ? ' — ' + gr.sub : ''),
        strategy: d.tip || '', sample: '', pitfalls: '',
        groupTitle: gr.title || '', qEn: ''
      });
    });
  }
  if (setKey === 'bspe'){
    return g.bspe.map(b => execBspeItem(lk, b)).concat([execDays90Item(lk)]).map(vit);
  }
  return g.core.map(c => {
    const x = (typeof EXEC_V149 !== 'undefined' && EXEC_V149[lk] && EXEC_V149[lk][c.no]) || null;
    const samples = (x && Array.isArray(x.samples) && x.samples.length ? x.samples : [{ style: L ? 'Result & Growth' : '성과·확장형', text: c.sample }])
      .map(s => ({ style: (s && s.style) || '', text: (s && s.text) || '' })).filter(s => s.text);
    const qVariants = (x && Array.isArray(x.qVariants) && x.qVariants.length ? x.qVariants : [{ type: L ? 'Standard' : '기본형', text: c.q }])
      .map(v => ({ type: (v && v.type) || '', text: (v && v.text) || '' })).filter(v => v.text);
    return {
      set: 'core', no: c.no,
      label: (L ? 'Core ' : '핵심 ') + pad2(c.no), tag: (L ? 'Core 13 · ' : '핵심 13 · ') + pad2(c.no),
      q: c.q, qEn: c.qEn || '',
      intent: c.intent, strategy: c.strategy, sample: c.sample, pitfalls: c.pitfalls,
      samples, qVariants
    };
  });
}

/* ═══════════════════════════════════════════════════════════════════════
   v1.4.9 — SampleGen: 모범답안 다중 사례(3종) + 무한 변주 생성기
   · bases: 문항의 samples 3종(성과·확장형 / 문제해결·협업형 / 리더십·전략형, 영문 동일)
   · frames: 말머리(pre) × 맺음(post) 조합을 겹쳐 새로운 각도·톤의 변주를 계속 생성
   · 히스토리로 중복을 막고, 모든 조합을 쓰면 현재 것만 남기고 리셋해 무한 변주가 이어진다.
   ═══════════════════════════════════════════════════════════════════════ */
const SAMPLE_FRAMES = {
  ko: {
    pre: ['', '먼저 말씀드리면, ', '조금 더 구체적으로 말씀드리면, ', '제 경험을 바탕으로 말씀드리면, ', '솔직하게 말씀드리면, '],
    post: ['', ' 이런 점에서 귀사에 기여할 수 있다고 생각합니다.', ' 이 경험을 바탕으로 바로 실행에 옮기겠습니다.', ' 필요하시면 구체적인 수치와 과정을 더 말씀드리겠습니다.', ' 이것이 제가 이 역할을 준비한 이유입니다.']
  },
  en: {
    pre: ['', 'To put it simply, ', 'More specifically, ', 'Based on my experience, ', 'To be direct, '],
    post: ['', ' That is how I would contribute from day one.', ' I would bring the same approach to your team.', ' I am happy to share the specific numbers and process.', ' That is why I have prepared for this role.']
  }
};
const SAMPLE_STATE = {};
const SampleGen = {
  frames(lang){ return SAMPLE_FRAMES[lang === 'en' ? 'en' : 'ko']; },
  keyFor(it, lang){
    const l = lang === 'en' ? 'en' : 'ko';
    if (!it) return l + ':std';
    const id = (it.set || 'core') + ':' + (it.no != null ? it.no : (it.key != null ? it.key : String(it.q || '').slice(0, 12)));
    return l + ':' + id;
  },
  bases(it, lang){
    const en = lang === 'en';
    const out = [];
    if (it && Array.isArray(it.samples)){
      it.samples.forEach((s, i) => {
        const text = typeof s === 'string' ? s : ((s && s.text) || '');
        if (!text) return;
        const style = (typeof s === 'object' && s && s.style) ? s.style : (en ? 'Sample ' + (i + 1) : '예시 ' + (i + 1));
        out.push({ style, text });
      });
    }
    if (!out.length && it){
      const t = it.sample || it.strategy || it.tip || '';
      if (t) out.push({ style: en ? 'Guide strategy' : '가이드 전략', text: t });
    }
    return out;
  },
  state(key){ return SAMPLE_STATE[key] || (SAMPLE_STATE[key] = { seq: 0, hist: [], cur: null, baseSel: 0 }); },
  vid(b, pi, qi){ return b + '-' + pi + '-' + qi; },
  make(st, it, lang, b, pi, qi, isFrame){
    const bases = this.bases(it, lang);
    if (!bases.length) return null;
    const base = bases[Math.max(0, Math.min(bases.length - 1, b))];
    const f = this.frames(lang);
    const pre = f.pre[pi] || ''; const post = f.post[qi] || '';
    const id = this.vid(b, pi, qi);
    st.seq = (st.seq || 0) + 1;
    st.baseSel = b;
    const v = { id, seq: st.seq, base: b, pre: pi, post: qi, style: base.style, frame: !!isFrame, text: (pre + base.text + post).trim() };
    v.label = (lang === 'en' ? 'Sample ' : '모범답안 ') + v.seq + (v.style ? ' · ' + v.style : '') + (v.frame ? (lang === 'en' ? ' · variation' : ' · 변주') : '');
    st.hist.push(id);
    if (st.hist.length > 400) st.hist = st.hist.slice(-200);
    st.cur = v;
    return v;
  },
  current(it, lang){
    const st = this.state(this.keyFor(it, lang));
    if (st.cur) return st.cur;
    return this.make(st, it, lang, 0, 0, 0, false);
  },
  selectBase(it, lang, idx){
    const st = this.state(this.keyFor(it, lang));
    const bases = this.bases(it, lang);
    if (!bases.length) return null;
    const b = Math.max(0, Math.min(bases.length - 1, idx | 0));
    return this.make(st, it, lang, b, 0, 0, false);
  },
  next(it, lang){
    const st = this.state(this.keyFor(it, lang));
    const bases = this.bases(it, lang);
    if (!bases.length) return null;
    const f = this.frames(lang);
    const B = bases.length, P = f.pre.length, Q = f.post.length, total = B * P * Q;
    const enc = (b, pi, qi) => (pi * Q + qi) * B + b;   /* 스타일→프레임 순으로 돌려 변주가 다양하게 보이게 */
    const dec = n => { const b = n % B; const rest = Math.floor(n / B); return { b, pi: Math.floor(rest / Q), qi: rest % Q }; };
    const cur = st.cur || this.current(it, lang);
    const curId = cur ? cur.id : '';
    const curN = cur ? enc(cur.base, cur.pre, cur.post) : -1;
    let pick = -1;
    for (let s = 1; s <= total; s++){
      const n = (curN + s + total) % total;
      const d = dec(n);
      const id = this.vid(d.b, d.pi, d.qi);
      if (id === curId) continue;
      if (st.hist.indexOf(id) === -1){ pick = n; break; }
    }
    if (pick === -1){
      /* 모든 조합을 쓴 뒤에는 현재 것만 남기고 히스토리를 비워 무한 변주를 이어간다 */
      st.hist = curId ? [curId] : [];
      pick = (curN + 1 + total) % total;
      const d0 = dec(pick);
      if (this.vid(d0.b, d0.pi, d0.qi) === curId) pick = (pick + 1) % total;
    }
    const d = dec(pick);
    return this.make(st, it, lang, d.b, d.pi, d.qi, true);
  },
  total(it, lang){
    const f = this.frames(lang); const bases = this.bases(it, lang);
    return bases.length * f.pre.length * f.post.length;
  },
  reset(){ for (const k in SAMPLE_STATE) delete SAMPLE_STATE[k]; }
};

/* 현재 질문의 코칭 아이템 — exec 는 가이드 문항 그대로, standard 는 100점 모범답변을 감싼 가상 아이템 */
function standardCoachCopy(en){
  return {
    strategy: en ? 'Lead with the conclusion, then Situation → Task → Action → Result (STAR). Put numbers and a timeframe on the result and keep it to 60–90 seconds.'
                 : '결론(핵심 성과)부터 말하고, 상황 → 과제 → 행동 → 결과(STAR) 순서로. 성과에는 기간·전후 수치를 붙여 60~90초 분량으로 말해 보세요.',
    pitfalls: en ? 'Avoid a chronological resume recital, unsupported self-praise, or presenting team results as your own.'
                 : '이력서 나열, 근거 없는 자기평가, 팀 성과를 개인 성과처럼 말하기는 피하세요.'
  };
}
function roomSampleItem(){
  const en = ai.lang === 'en';
  if (ai.mode === 'exec' && ai.execQueue && ai.execQueue[ai.stage]) return ai.execQueue[ai.stage];
  const qText = (ai.inTail && ai.pendingTail) ? ai.pendingTail.text : ai.currentMain;
  const kind = ai.inTail ? 'tail' : 'main';
  const rec = { stage: ai.stage, kind, q: qText, a: '', tailKey: ai.inTail && ai.pendingTail ? ai.pendingTail.key : null };
  /* v1.6 — 이력서 맞춤 트랙은 일반 템플릿(MAIN_MODELS)을 쓰지 않는다. 모범답안은 /api/model-answer 로 생성 */
  if (ai.mode === 'resume'){
    const sc = standardCoachCopy(en);
    return {
      set: 'resume', no: ai.stage, key: kind, q: qText, sample: '', samples: [],
      qVariants: [{ type: en ? 'Resume-tailored' : '이력서 맞춤', text: qText }], intent: '', strategy: sc.strategy, pitfalls: sc.pitfalls
    };
  }
  let model = '';
  try { model = modelFor(rec, analyzeText('', ai.job, ai.lang)); } catch(e){}
  const sc = standardCoachCopy(en);
  return {
    set: 'std', no: ai.stage, key: kind, q: qText,
    sample: model,
    samples: [{ style: en ? '100-point model answer' : '100점 모범답변', text: model }],
    qVariants: [{ type: en ? 'Standard' : '기본형', text: qText }],
    intent: '',
    strategy: sc.strategy, pitfalls: sc.pitfalls
  };
}
function execItemByIdx(idx){
  if (ai.mode !== 'exec' || !ai.execQueue) return null;
  return ai.execQueue[idx] || null;
}
function coachIntentScript(it, en){
  const intent = (it && it.intent) || '';
  const strategy = (it && it.strategy) || '';
  if (!intent && !strategy) return '';
  if (en){
    let s = '';
    if (intent) s += 'What the interviewer wants to know: ' + intent + ' ';
    if (strategy) s += 'Your answer strategy: ' + strategy;
    return s.trim();
  }
  let s = '';
  if (intent) s += '면접관의 의도입니다. ' + intent + ' ';
  if (strategy) s += '답변 전략입니다. ' + strategy;
  return s.trim();
}
function coachStrategyScript(it, en){
  const strategy = (it && it.strategy) || '';
  const pitfalls = (it && it.pitfalls) || '';
  if (!strategy && !pitfalls) return '';
  if (en){
    let s = '';
    if (strategy) s += 'Answer strategy: ' + strategy + ' ';
    if (pitfalls) s += 'Watch out for this: ' + pitfalls;
    return s.trim();
  }
  let s = '';
  if (strategy) s += '답변 전략입니다. ' + strategy + ' ';
  if (pitfalls) s += '주의할 점입니다. ' + pitfalls;
  return s.trim();
}
/* v1.4.18 — “주의할 점 알려줘”: 주의할 점 중심으로 읽어준다(없으면 답변 전략으로 대신) */
function coachCautionScript(it, en){
  const pitfalls = (it && it.pitfalls) || '';
  const strategy = (it && it.strategy) || '';
  if (!pitfalls && !strategy) return '';
  if (en){
    let s = '';
    if (pitfalls) s += 'Watch out for this: ' + pitfalls;
    else if (strategy) s += 'Answer strategy: ' + strategy;
    return s.trim();
  }
  let s = '';
  if (pitfalls) s += '주의할 점입니다. ' + pitfalls;
  else if (strategy) s += '답변 전략입니다. ' + strategy;
  return s.trim();
}
function coachIntentStrategyScript(it, en){
  const parts = [];
  if (it && it.intent) parts.push((en ? 'Interviewer intent: ' : '면접관의 의도입니다. ') + it.intent);
  if (it && it.strategy) parts.push((en ? 'Response strategy: ' : '답변 전략입니다. ') + it.strategy);
  if (it && it.pitfalls) parts.push((en ? 'Pitfalls: ' : '주의할 점입니다. ') + it.pitfalls);
  return parts.join(' ').trim();
}
function coachQvarScript(it, en, onlyIdx){
  const qvs = (it && Array.isArray(it.qVariants)) ? it.qVariants : [];
  if (!qvs.length) return '';
  const list = (onlyIdx != null && qvs[onlyIdx]) ? [qvs[onlyIdx]] : qvs.slice(0, 4);
  const parts = list.map(q => (q.type ? q.type + '. ' : '') + (q.text || '')).filter(Boolean);
  if (!parts.length) return '';
  const intro = (onlyIdx != null && list.length === 1)
    ? (en ? 'Here is the question in that format. ' : '요청하신 유형의 질문입니다. ')
    : (en ? 'With the same intent, the question can be asked in these ways. ' : '같은 의도로 이런 질문 유형이 나올 수 있습니다. ');
  return intro + parts.join(' ');
}

/* 질문 말풍선 아래에 붙는 대표님 가이드 코칭 루브릭
   v1.4.9 — 모범답안 3종 전환(1·2·3) + 🔄 다른 모범답안 더 보기 + 🔊 의도·전략 / 🔊 모범답안 / 🔀 질문 유형 */
function execRubricHTML(it, idx){
  const L = execIsEn();
  if (!it) return '';
  const lang = L ? 'en' : 'ko';
  const i = (idx != null) ? idx : Math.max(0, ai.stage | 0);
  const cur = SampleGen.current(it, lang);
  const bases = SampleGen.bases(it, lang);
  const qvs = (Array.isArray(it.qVariants) && it.qVariants.length) ? it.qVariants : [{ type: L ? 'Standard' : '기본형', text: it.q || '' }];
  const rows = [];
  if (it.intent) rows.push([L ? 'Interviewer intent' : '면접관의 의도', it.intent]);
  if (it.strategy) rows.push([L ? 'Response strategy' : '답변 전략', it.strategy]);
  const pits = it.pitfalls || '';
  const chips = bases.map((b, bi) => `<button type="button" class="er-chip${cur && cur.base === bi && !cur.frame ? ' is-on' : ''}" data-er-act="sample-base" data-sample-base="${bi}" aria-label="${esc((L ? 'Sample ' : '예시 ') + (bi + 1))}">${bi + 1}</button>`).join('');
  const qchips = qvs.map((q, qi) => `<button type="button" class="er-chip qv${qi === 0 ? ' is-on' : ''}" data-er-act="qv" data-qv="${qi}">${esc(q.type || (L ? 'Type ' + (qi + 1) : '유형 ' + (qi + 1)))}</button>`).join('');
  return `<details class="exec-rubric" open data-er-idx="${i}" data-er-set="${esc(it.set || '')}" data-er-lang="${lang}">` +
    `<summary>📋 ${L ? 'Peter Bang Guide coaching rubric' : 'Peter Bang 가이드 코칭 루브릭'}${it.tag ? `<span class="er-tag">${esc(it.tag)}</span>` : ''}</summary>` +
    `<div class="er-body">` +
      `<div class="er-quick" role="group" aria-label="${L ? 'Coaching voice controls' : '코칭 음성 듣기'}">` +
        `<button type="button" class="er-vbtn" data-er-act="listen-intent">🔊 ${L ? 'Intent · Strategy' : '의도·전략'}</button>` +
        `<button type="button" class="er-vbtn" data-er-act="listen-sample">🔊 ${L ? 'Sample' : '모범답안'}</button>` +
        `<button type="button" class="er-vbtn" data-er-act="qvar-open">🔀 ${L ? 'Question types' : '질문 유형'}</button>` +
      `</div>` +
      (it.groupTitle ? `<div class="er-group">${esc(it.groupTitle)}</div>` : '') +
      (it.qEn && !L ? `<div class="er-en">EN · ${esc(it.qEn)}</div>` : '') +
      rows.map(r => `<div class="er-row${r[2] ? ' ' + r[2] : ''}"><b>${esc(r[0])}</b><span>${esc(r[1])}</span></div>`).join('') +
      (cur ? `<div class="er-row er-row-sample"><b>${L ? 'Sample answer' : '답변 예시'}</b>` +
        `<div class="er-sample">` +
          `<div class="er-sample-bar"><span class="er-sample-label">${esc(cur.label || '')}</span>` +
            (bases.length > 1 ? `<span class="er-sample-chips">${chips}</span>` : '') + `</div>` +
          `<span class="er-sample-text">${esc(cur.text)}</span>` +
          `<button type="button" class="er-more" data-er-act="next-sample">🔄 ${L ? 'More sample answers' : '다른 모범답안 더 보기'}</button>` +
        `</div></div>` : '') +
      (pits ? `<div class="er-row er-row-pit"><b>${L ? 'Pitfalls' : '주의할 점'}</b><span>${esc(pits)}</span></div>` : '') +
      `<div class="er-qvar" hidden>` +
        `<div class="er-qvar-head"><b>🔀 ${L ? 'Same intent, different question types' : '같은 의도, 다른 질문 유형'}</b></div>` +
        `<div class="er-qvar-chips">${qchips}</div>` +
        `<p class="er-qvar-text">${esc((qvs[0] && qvs[0].text) || '')}</p>` +
        `<div class="er-qvar-actions">` +
          `<button type="button" class="er-vbtn" data-er-act="qv-listen">🔊 ${L ? 'Hear this type' : '이 질문 듣기'}</button>` +
          `<button type="button" class="er-vbtn" data-er-act="qv-all">🔊 ${L ? 'Hear all types' : '유형별 질문 모두 듣기'}</button>` +
        `</div>` +
      `</div>` +
    `</div></details>`;
}
function rubricElByIdx(idx){
  const list = $$('#chatLog .exec-rubric');
  for (let i = list.length - 1; i >= 0; i--){
    if (Number(list[i].getAttribute('data-er-idx')) === Number(idx)) return list[i];
  }
  return null;
}
function paintRubricSample(rubric, variant){
  if (!rubric || !variant) return;
  const lab = rubric.querySelector('.er-sample-label'); if (lab) lab.textContent = variant.label || '';
  const txt = rubric.querySelector('.er-sample-text'); if (txt) txt.textContent = variant.text || '';
  $$('.er-chip[data-er-act="sample-base"]', rubric).forEach(ch => {
    ch.classList.toggle('is-on', Number(ch.getAttribute('data-sample-base')) === variant.base && !variant.frame);
  });
}
function paintPreviewSample(variant){
  const card = $('#coachPreview'); if (!card || !variant) return;
  const p = card.querySelector('.coach-model p'); if (p) p.textContent = variant.text || '';
  const lab = card.querySelector('.cp-sample-label'); if (lab) lab.textContent = variant.label || '';
  $$('.cp-chip[data-cp-act="base"]', card).forEach(ch => {
    ch.classList.toggle('is-on', Number(ch.getAttribute('data-cp-base')) === variant.base && !variant.frame);
  });
}
function paintRubricQvar(rubric, qIdx){
  if (!rubric) return;
  const idx = Number(rubric.getAttribute('data-er-idx'));
  const item = execItemByIdx(idx); if (!item) return;
  const qvs = Array.isArray(item.qVariants) ? item.qVariants : [];
  const q = qvs[qIdx] || qvs[0]; if (!q) return;
  rubric.dataset.qvarSel = String(qIdx);
  const box = rubric.querySelector('.er-qvar'); if (box) box.hidden = false;
  $$('.er-chip.qv', rubric).forEach(ch => ch.classList.toggle('is-on', Number(ch.getAttribute('data-qv')) === Number(qIdx)));
  const txt = rubric.querySelector('.er-qvar-text'); if (txt) txt.textContent = q.text || '';
}
function paintPreviewQvar(qIdx){
  const card = $('#coachPreview'); if (!card) return;
  const item = roomSampleItem();
  const qvs = (item && Array.isArray(item.qVariants)) ? item.qVariants : [];
  const q = qvs[qIdx] || qvs[0]; if (!q) return;
  card.dataset.qvarSel = String(qIdx);
  const box = card.querySelector('.cp-qvar'); if (box) box.hidden = false;
  $$('.cp-chip[data-cp-act="qv"]', card).forEach(ch => ch.classList.toggle('is-on', Number(ch.getAttribute('data-cp-qv')) === Number(qIdx)));
  const txt = card.querySelector('.cp-qvar-text'); if (txt) txt.textContent = q.text || '';
}

/* ── 실시간 AI 코칭(스페셜) — STAR + 대표님 가이드 핵심 포인트(수치·개인 기여·비난 금지 등) ── */
const EXEC_BLAME_RE = /(전\s*상사|전\s*회사|전\s*직장|이전\s*상사|상사가|회사가\s*싫|때문에\s*그만|최악|싫어서|짜증)/;
const EXEC_ABS_RE = /(무조건|최고다|최고입니다|누구보다\s*잘|다른\s*후보|제일\s*잘)/;

function buildExecCoach(rec){
  const L = ai.lang === 'en';
  const it = rec.execItem || {};
  const x = analyzeText(rec.a, ai.job, ai.lang);
  const ss = scoreAnswer(x);
  const fit = Math.min(98, 45 + (x.size >= (L ? 55 : 60) ? 15 : 6) + (x.outcome ? 15 : 0) + (x.own >= 1 ? 10 : 0) + (x.reflect ? 8 : 0) + (x.digits > 0 ? 5 : 0) + (x.star ? 10 : 0));
  const score = Math.max(35, Math.min(98, Math.round(0.32 * ss.structure + 0.14 * fit + 0.22 * ss.delivery + 0.32 * ss.impact)));

  const good = [];
  if (x.digits > 0) good.push(L ? `You backed the result with a number${x.firstDigit ? ` (“${x.firstDigit}”)` : ''} — the guide asks for figures, timeframe and scope.` : `‘${x.firstDigit || '수치'}’로 성과를 구체화했어요 — 가이드의 ‘수치·기간·기준’을 충족합니다.`);
  if (x.own >= 1) good.push(L ? 'You separated your own contribution from the team’s — exactly what the guide asks for.' : '‘제가·직접’ 표현으로 본인 기여를 팀 성과와 구분해 말했어요.');
  if (x.star) good.push(L ? 'The Situation → Task → Action → Result flow came through clearly.' : '상황·과제·행동·결과(STAR) 흐름이 드러났어요.');
  if (x.outcome) good.push(L ? 'You closed the action with a result.' : '행동 뒤에 결과(성과)를 붙여 설득력이 있었어요.');
  if (x.reflect) good.push(L ? 'You added what you learned — growth potential came through.' : '배운 점·원칙을 덧붙여 성장 가능성이 보였어요.');
  if (L ? (x.words >= 70 && x.words <= 230) : (x.len >= 80 && x.len <= 380)) good.push(L ? `Length fits the 60–90 second target (${x.words} words).` : `60~90초 분량(${x.len}자)으로 길이가 적절했어요.`);
  if (!good.length) good.push(L ? 'You answered honestly and on the question’s intent.' : '질문의 의도에 맞게 성실히 답하려는 태도가 좋았어요.');

  const fix = [];
  if (L ? x.words < 60 : x.len < 70) fix.push(L ? `Aim for 60–90 seconds — right now it's ${x.words} words. Use STAR on one case: Situation → Task → Action → Result.` : `60~90초 분량으로 답해 보세요. 지금 ${x.len}자예요 — 상황 → 과제 → 행동 → 결과(STAR) 순서로 한 사례를 끝까지 풀어 주세요.`);
  if (L ? x.words > 230 : x.len > 420) fix.push(L ? `Trim to 60–90 seconds (${x.words} words now). Put the conclusion in the first two sentences and keep one case.` : `결론을 첫 두 문장에 두고 사례는 하나만 남겨 60~90초 분량으로 줄여 보세요. 지금 ${x.len}자예요.`);
  if (x.digits === 0) fix.push(L ? 'Add a number — timeframe, baseline and before→after. E.g. “improved conversion by 15% over six months”.' : '성과는 수치로 말해 주세요 — 기간·기준·전후 수치를 붙이면 “개선했다”보다 훨씬 강해요. 예: “6개월간 전환율 15% 상대 개선”.');
  if (x.own === 0) fix.push(L ? 'Separate your contribution from the team’s — add one “I personally …” sentence.' : '본인 기여를 구분해 주세요 — “제가 직접 ~했습니다”처럼 팀 성과와 내 역할을 나눠 말하세요.');
  if (!x.outcome) fix.push(L ? 'Close the action with a result: “As a result, …”.' : '행동 뒤에 결과를 한 문장 붙여보세요. “그래서 ○○가 □□% 좋아졌어요.”');
  if (!x.star) fix.push(L ? 'Use STAR structure — lead with the conclusion, then Situation → Task → Action → Result.' : 'STAR(상황·과제·행동·결과) 구조로 답해 보세요 — 첫 문장은 결론(핵심 성과)부터.');
  if (!x.reflect && (it.set === 'core' || it.set === 'deep')) fix.push(L ? 'End with one line on what you learned — the guide values lessons and principles.' : '마지막에 “그때 배운 점은 ~”을 한 문장 붙이면 성장 가능성이 전달돼요.');
  if (EXEC_BLAME_RE.test(String(rec.a || ''))) fix.push(L ? 'Avoid criticizing a former employer or manager — stick to facts, actions and lessons.' : '전 직장·상사에 대한 비난은 피하고, 사실·행동·교훈 중심으로 말하세요.');
  if (EXEC_ABS_RE.test(String(rec.a || ''))) fix.push(L ? 'Do not compare yourself with other candidates or claim you are “the best” — show evidence instead.' : '다른 후보와 비교하거나 ‘무조건·최고’라고 주장하지 말고, 역할의 요구사항에 맞춘 성과로 보여주세요.');
  const fx = fix.filter((v, i, a) => a.indexOf(v) === i).slice(0, 2);
  if (fx.length < 2 && it.pitfalls) fx.push((L ? 'Guide caution: ' : '가이드 주의할 점: ') + it.pitfalls);
  if (fx.length < 2 && it.strategy) fx.push((L ? 'Guide strategy: ' : '가이드 답변 전략: ') + it.strategy);
  if (!fx.length) fx.push(L ? 'Keep the STAR flow and one clear result.' : 'STAR 흐름과 결과 한 가지를 더 분명히 해 보세요.');

  const grade = L
    ? (score >= 85 ? 'Excellent — persuasive and ready to use.' : score >= 70 ? 'Good — one small fix takes you into the 90s.' : score >= 55 ? 'Decent — fix the two points below and it improves a lot.' : 'Starting point — read the sample or guide point aloud once.')
    : (score >= 85 ? '아주 좋아요! 임원 면접에서 바로 쓸 수 있을 만큼 설득력이 있어요.' : score >= 70 ? '좋아요! 한 끗만 다듬으면 90점대예요.' : score >= 55 ? '괜찮아요! 아래 두 가지만 고치면 훨씬 좋아져요.' : '이제 시작이에요. 아래 예시·가이드 포인트를 소리 내어 한 번 읽어보세요.');
  return {
    score, grade,
    good: good.slice(0, 2),
    fix: fx.slice(0, 2),
    model: it.sample || it.strategy || '',
    modelIsGuide: !it.sample,
    execGuide: { intent: it.intent || '', strategy: it.strategy || '', pitfalls: it.pitfalls || '' }
  };
}

/* ── 스페셜 트랙 시작 — 핵심 13 · 심화 30 · BSPE 4축+90일 가설 ── */
function startExecTrack(lang, setKey, pickNo, pickKey){
  clearCoachTimer(); stopModelAudio();
  const lk = execLk(lang); const L = lk === 'en';
  const sk = (setKey === 'deep' || setKey === 'bspe') ? setKey : 'core';
  let queue = buildExecQueue(lk, sk);
  if (pickNo != null || pickKey){
    queue = queue.filter(q => (pickNo != null && q.no === Number(pickNo)) || (pickKey && q.key === pickKey));
  }
  if (!queue.length) queue = buildExecQueue(lk, 'core');
  switchTab('ai');
  if (ai.phase === 'answering' || ai.phase === 'coaching') Flow.reset();
  Flow.reset();
  showAIView('home');
  setInterviewLang(lk, true);
  renderLang();
  ai.mode = 'exec';
  ai.execSet = sk;
  ai.execQueue = queue;
  ai.lang = lk;
  interviewLang = lk;
  ai.persona = 'ceo';
  ai.job = L ? 'Executive Interview' : '경력직·임원';
  ai.bg = ''; ai.company = '';
  ai.stage = 0; ai.inTail = false; ai.answers = []; ai.pendingTail = null; ai.pendingNext = null;
  ai.busy = false; ai.phase = 'answering';
  ai.maxQuestions = queue.length;
  $('#chatLog').innerHTML = '';
  $('#ansInput').value = ''; $('#ansErr').hidden = true; updateCount();
  $('#composer').hidden = false;
  $('#voiceHow').hidden = true;
  const ms = $('#micStatus'); if (ms) ms.hidden = true;
  ai.currentMain = queue[0].q;
  showAIView('room');
  roomHeader();
  addMessage('ai', ai.currentMain, false);
  setQuestionAudio('');
  recResetDraft();
  /* AI 비서 인사(TTS)가 끝나거나 greetMaxMs 안에 질문 TTS로 넘어간다 */
  const beginFlow = () => { if (ai.mode === 'exec' && ai.phase === 'answering' && !$('#aiRoom').hidden) Flow.begin(); };
  if (TTS.speaking && TTS._lastPromise) Promise.race([TTS._lastPromise, new Promise(r => setTimeout(r, FLOW_DELAYS.greetMaxMs))]).then(beginFlow);
  else beginFlow();
}

/* ═══════════════════════════════════════════════════════════════════════
   v1.5 — 이력서 맞춤 역량면접 트랙 (문항지 = 사전 생성된 paper.questions)
   · 실시간 LLM 호출 없이 사전 생성 꼬리질문으로 진행 · AI 코칭은 V15.onCoachRendered 가 선택적으로 덧붙임
   ═══════════════════════════════════════════════════════════════════════ */
function startResumeTrack(paper){
  if (!paper || !Array.isArray(paper.questions) || !paper.questions.length) return false;
  clearCoachTimer(); stopModelAudio();
  const queue = paper.questions;
  const lang = paper.lang === 'en' ? 'en' : 'ko';
  switchTab('ai');
  if (ai.phase === 'answering' || ai.phase === 'coaching') Flow.reset();
  Flow.reset();
  showAIView('home');
  setInterviewLang(lang, true);
  renderLang();
  ai.mode = 'resume';
  ai.resumePaper = paper;
  ai.resumeQueue = queue;
  ai.resumeFU = {};
  ai.resumeDifficulty = paper.difficulty || 'beginner';
  ai.deepExpired = false; ai.deepEndsAt = 0; ai.deepWarned5 = false;
  ai.execSet = ''; ai.execQueue = null;
  ai.lang = lang; interviewLang = lang;
  ai.persona = 'ceo';
  ai.job = paper.target_role || (lang === 'en' ? 'Resume-tailored interview' : '이력서 맞춤 면접');
  ai.bg = ''; ai.company = '';
  ai.stage = 0; ai.inTail = false; ai.answers = []; ai.pendingTail = null; ai.pendingNext = null;
  ai.busy = false; ai.phase = 'answering';
  ai.maxQuestions = queue.length;
  $('#chatLog').innerHTML = '';
  $('#ansInput').value = ''; $('#ansErr').hidden = true; updateCount();
  $('#composer').hidden = false;
  $('#voiceHow').hidden = true;
  const ms = $('#micStatus'); if (ms) ms.hidden = true;
  ai.currentMain = queue[0].question;
  showAIView('room');
  roomHeader();
  if (ai.resumeDifficulty === 'deep') startDeepTimer(); else stopDeepTimer();
  addMessage('ai', ai.currentMain, false);
  setQuestionAudio('');
  recResetDraft();
  const beginFlow = () => { if (ai.mode === 'resume' && ai.phase === 'answering' && !$('#aiRoom').hidden) Flow.begin(); };
  if (TTS.speaking && TTS._lastPromise) Promise.race([TTS._lastPromise, new Promise(r => setTimeout(r, FLOW_DELAYS.greetMaxMs))]).then(beginFlow);
  else beginFlow();
  return true;
}

function doRobotExecStart(cmd){
  const lang = execLk(cmd.lang || interviewLang);
  const L = lang === 'en';
  const setKey = cmd.execSet || 'core';
  const label = setKey === 'deep' ? (L ? '30 in-depth questions' : '심화 30문항') : setKey === 'bspe' ? (L ? 'BSPE 4 axes + 90-day hypothesis' : '임원 BSPE 4축·90일 가설') : (L ? '13 essential questions' : '핵심 13문항');
  Robot.say(L ? `Great — starting the Executive Interview practice (${label}).` : `좋아요, 경력직·임원 실전 면접 ${label}으로 바로 들어갈게요!`, { speak: !!robotVoiceTurn, ms: 6000 });
  startExecTrack(lang, setKey);
}

/* ── 가이드 · 체크리스트 시트 (황금색 럭셔리 시트) ── */
let execSheetLang = 'ko';
function execLsGet(key){ return readJSON(key) || {}; }
function execLsSet(key, o){ LS.set(key, JSON.stringify(o)); return Object.keys(o).length; }

function renderExecSheet(){
  const body = $('#execSheetBody'); if (!body) return;
  const lk = execLk(execSheetLang); const L = lk === 'en';
  const g = EXEC_GUIDE[lk]; const meta = g.meta || {};
  const chk = execLsGet('myeonjeopon.exec.check.' + lk);
  const ask = execLsGet('myeonjeopon.exec.ask.' + lk);
  const days = execLsGet('myeonjeopon.exec.days.' + lk);
  const chkCount = Object.keys(chk).length;
  const grp = {}; (g.deepGroups || []).forEach(x => { grp[x.id] = x; });

  const coreHTML = g.core.map(c => `
    <article class="es-q" data-es-core="${c.no}">
      <div class="es-q-head"><span class="es-no">${pad2(c.no)}</span><b>${esc(c.q)}</b></div>
      ${lk === 'ko' && c.qEn ? `<div class="es-q-en">${esc(c.qEn)}</div>` : ''}
      <div class="es-rubric">
        <div><b>${L ? 'Interviewer intent' : '면접관의 의도'}</b><span>${esc(c.intent)}</span></div>
        <div><b>${L ? 'Response strategy' : '답변 전략'}</b><span>${esc(c.strategy)}</span></div>
        <div><b>${L ? 'Sample answer' : '답변 예시'}</b><span>${esc(c.sample)}</span></div>
        <div class="warn"><b>${L ? 'Pitfalls' : '주의할 점'}</b><span>${esc(c.pitfalls)}</span></div>
      </div>
      <button type="button" class="btn btn-ghost btn-sm es-prac" data-exec-practice="core" data-exec-no="${c.no}">▶ ${L ? 'Practice this question' : '이 질문 연습'}</button>
    </article>`).join('');

  const deepHTML = (g.deepGroups || []).map(gr => `
    <div class="es-group">
      <div class="es-group-head"><span class="es-gid">${esc(gr.id)}</span><div><b>${esc(gr.title)}</b><em>${esc(gr.sub)}</em></div></div>
      ${g.deep.filter(d => d.group === gr.id).map(d => `
        <article class="es-q es-deep">
          <div class="es-q-head"><span class="es-no">${pad2(d.no)}</span><b>${esc(d.q)}</b></div>
          <p class="es-tip">💡 ${esc(d.tip)}</p>
          <button type="button" class="btn btn-ghost btn-sm es-prac" data-exec-practice="deep" data-exec-no="${d.no}">▶ ${L ? 'Practice' : '연습'}</button>
        </article>`).join('')}
    </div>`).join('');

  const bspeHTML = g.bspe.map(b => {
    const it = execBspeItem(lk, b);
    return `
    <article class="es-q es-bspe">
      <div class="es-q-head"><span class="es-no">BSPE</span><b>${esc(it.key)}${b.name ? ' | ' + esc(b.name) : ''}</b></div>
      <p class="es-tip">${esc(b.desc)}</p>
      <button type="button" class="btn btn-ghost btn-sm es-prac" data-exec-practice="bspe" data-exec-key="${esc(it.key)}">▶ ${L ? 'Practice this axis' : '이 축 연습'}</button>
    </article>`;
  }).join('');

  const daysHTML = `
    <div class="es-days">
      ${g.days90.map((d, i) => `
        <label class="es-day ${days[i] ? 'is-done' : ''}">
          <input type="checkbox" data-exec-days="${i}" ${days[i] ? 'checked' : ''}>
          <span class="es-day-r">${esc(d.range)}</span>
          <span class="es-day-t"><b>${esc(d.title)}</b><em>${esc(d.desc)}</em></span>
        </label>`).join('')}
    </div>
    <p class="es-caution">⚠️ ${esc(g.days90Caution)}</p>
    <button type="button" class="btn btn-ghost btn-sm es-prac" data-exec-practice="bspe" data-exec-key="days90">▶ ${L ? 'Practice the 90-day hypothesis' : '90일 가설로 답변 연습'}</button>`;

  const askHTML = g.ask.map((a, i) => `
    <div class="es-ask ${ask[i] ? 'is-done' : ''}">
      <input type="checkbox" id="exAsk_${lk}_${i}" data-exec-ask="${i}" ${ask[i] ? 'checked' : ''}>
      <label for="exAsk_${lk}_${i}" class="es-ask-t"><b>${esc(a.label)}</b><em>${esc(a.q)}</em></label>
      <button type="button" class="es-say" data-exec-say="${i}" aria-label="${L ? 'Play question' : '질문 듣기'}">🔊</button>
    </div>`).join('');

  const checkHTML = g.checklist.map((c, i) => `
    <label class="es-check ${chk[i] ? 'is-done' : ''}">
      <input type="checkbox" data-exec-check="${i}" ${chk[i] ? 'checked' : ''}>
      <span>${esc(c)}</span>
    </label>`).join('');

  const langBtns = `<div class="es-lang" role="group" aria-label="가이드 언어">
      <button type="button" class="${lk === 'ko' ? 'is-on' : ''}" data-exec-lang="ko" aria-pressed="${lk === 'ko'}">🇰🇷 한국어 가이드</button>
      <button type="button" class="${lk === 'en' ? 'is-on' : ''}" data-exec-lang="en" aria-pressed="${lk === 'en'}">🇺🇸 English</button>
    </div>`;

  body.innerHTML = `
    <div class="es-head">
      <div class="es-kicker">PETER BANG'S CAREER INSIGHT · ${esc(meta.edition || '')}</div>
      <h3 class="es-title">${esc(meta.subtitle || meta.title || '')}</h3>
      <p class="es-cover">“${esc(meta.coverLine || '')}”</p>
      <p class="es-author">${esc(meta.author || '')}</p>
      ${langBtns}
      <p class="es-note">${esc(meta.note || '')}</p>
    </div>

    <section class="es-sec es-prep">
      <h4>${L ? 'The purpose of an interview' : '면접의 본질'}</h4>
      <p class="es-quote">“${esc(g.prep.quote)}”</p>
      <div class="es-axes">${g.prep.axes.map(a => `<div class="es-axis"><b>${esc(a.name)}</b><span>${esc(a.q)}</span></div>`).join('')}</div>
      <div class="es-star">${g.prep.star.map(s => `<div><b>${esc(s.letter)}</b><em>${esc(s.en)}</em><span>${esc(s.desc)}</span></div>`).join('')}</div>
      <ul class="es-prep-list">${g.prep.prep.map(p => `<li><b>${esc(p.title)}</b> — ${esc(p.desc)}</li>`).join('')}</ul>
    </section>

    <section class="es-sec" id="esCore">
      <div class="es-sec-head"><h4>${L ? '13 Essential Interview Questions' : '핵심 면접 질문 13'}</h4>
        <button type="button" class="btn btn-primary btn-sm" data-exec-set="core">▶ ${L ? 'Start all 13' : '핵심 13 전체 연습'}</button></div>
      <p class="es-sec-sub">${L ? 'Every question carries interviewer intent, response strategy, a sample answer and pitfalls.' : '각 질문에 면접관의 의도 · 답변 전략 · 답변 예시 · 주의할 점을 그대로 담았습니다.'}</p>
      ${coreHTML}
    </section>

    <section class="es-sec" id="esDeep">
      <div class="es-sec-head"><h4>${L ? '30 In-Depth Practice Questions' : '심화 예상 질문 30'}</h4>
        <button type="button" class="btn btn-primary btn-sm" data-exec-set="deep">▶ ${L ? 'Start all 30' : '심화 30 전체 연습'}</button></div>
      <p class="es-sec-sub">${L ? 'Grouped A–E: value & company, performance & organization, failure & change, leadership & career, relationships & motivation.' : 'A~E 5개 영역 — 기여가치·성과/조직·실패·변화/리더십/관계·동기.'}</p>
      ${deepHTML}
    </section>

    <section class="es-sec" id="esBspe">
      <div class="es-sec-head"><h4>${L ? 'Executive focus — BSPE 4 axes' : '임원 면접의 핵심 — BSPE 4축'}</h4>
        <button type="button" class="btn btn-primary btn-sm" data-exec-set="bspe">▶ ${L ? 'BSPE + 90-day' : 'BSPE 4축 + 90일 가설 연습'}</button></div>
      <p class="es-sec-sub">${L ? 'C-level interviews go beyond individual expertise to judgment, organizational leadership and accountability for outcomes.' : 'C-Level 인터뷰에서는 개인의 전문성을 넘어 경영 판단, 조직 운영, 성과 책임을 확인합니다.'}</p>
      ${bspeHTML}
      <h5 class="es-h5">${esc(g.days90Title)}</h5>
      ${daysHTML}
    </section>

    <section class="es-sec" id="esAsk">
      <h4>${esc(g.askTitle)}</h4>
      <p class="es-sec-sub">${L ? 'Tick each question once you are ready to ask it — tap 🔊 to hear it.' : '면접관에게 물어볼 준비가 되면 체크하세요 — 🔊 로 질문을 들어볼 수 있어요.'}</p>
      ${askHTML}
    </section>

    <section class="es-sec" id="esCheck">
      <div class="es-sec-head"><h4>${esc(meta.checkTitle)} <span class="es-count" id="execCheckCount">${chkCount} / ${g.checklist.length}</span></h4></div>
      <p class="es-sec-sub">${esc(meta.checkSub)}</p>
      ${checkHTML}
      <p class="es-closing">${esc(meta.closing)}</p>
    </section>`;
}

function openExecGuide(langKey){
  execSheetLang = langKey === 'en' ? 'en' : 'ko';
  renderExecSheet();
  openOverlay('ovExec');
  const sb = $('#execSheetBody'); if (sb) sb.scrollTop = 0;
}

function bindExecSheet(){
  const body = $('#execSheetBody'); if (!body) return;
  body.addEventListener('change', e => {
    const t = e.target;
    if (!t || !t.matches) return;
    if (t.matches('[data-exec-check]')){
      const lk = execLk(execSheetLang); const o = execLsGet('myeonjeopon.exec.check.' + lk);
      if (t.checked) o[t.dataset.execCheck] = 1; else delete o[t.dataset.execCheck];
      const n = execLsSet('myeonjeopon.exec.check.' + lk, o);
      const lab = t.closest('.es-check'); if (lab) lab.classList.toggle('is-done', t.checked);
      const el = $('#execCheckCount'); if (el) el.textContent = n + ' / ' + EXEC_GUIDE[lk].checklist.length;
    } else if (t.matches('[data-exec-ask]')){
      const lk = execLk(execSheetLang); const o = execLsGet('myeonjeopon.exec.ask.' + lk);
      if (t.checked) o[t.dataset.execAsk] = 1; else delete o[t.dataset.execAsk];
      execLsSet('myeonjeopon.exec.ask.' + lk, o);
      const row = t.closest('.es-ask'); if (row) row.classList.toggle('is-done', t.checked);
    } else if (t.matches('[data-exec-days]')){
      const lk = execLk(execSheetLang); const o = execLsGet('myeonjeopon.exec.days.' + lk);
      if (t.checked) o[t.dataset.execDays] = 1; else delete o[t.dataset.execDays];
      execLsSet('myeonjeopon.exec.days.' + lk, o);
      const row = t.closest('.es-day'); if (row) row.classList.toggle('is-done', t.checked);
    }
  });
  body.addEventListener('click', e => {
    const lb = e.target.closest('[data-exec-lang]');
    if (lb){ execSheetLang = lb.dataset.execLang === 'en' ? 'en' : 'ko'; renderExecSheet(); const sb = $('#execSheetBody'); if (sb) sb.scrollTop = 0; return; }
    const say = e.target.closest('[data-exec-say]');
    if (say){ const g = EXEC_GUIDE[execLk(execSheetLang)]; const a = g.ask[Number(say.dataset.execSay)]; if (a) TTS.speak(a.q, { lang: execLk(execSheetLang), gender: voiceGender, force: true }); return; }
    const pr = e.target.closest('[data-exec-practice]');
    if (pr){ const set = pr.dataset.execPractice; const no = (pr.dataset.execNo != null && pr.dataset.execNo !== '') ? Number(pr.dataset.execNo) : null; const key = pr.dataset.execKey || null; closeOverlay('ovExec'); startExecTrack(execSheetLang, set, no, key); return; }
    const st = e.target.closest('[data-exec-set]');
    if (st){ closeOverlay('ovExec'); startExecTrack(execSheetLang, st.dataset.execSet, null, null); return; }
  });
}

function bindExecHero(){
  const hero = $('#execHero'); if (!hero) return;
  const bko = $('#btnExecStartKo'), ben = $('#btnExecStartEn'), bgd = $('#btnExecGuide');
  if (bko) bko.addEventListener('click', e => { e.stopPropagation(); startExecTrack('ko', 'core'); });
  if (ben) ben.addEventListener('click', e => { e.stopPropagation(); startExecTrack('en', 'core'); });
  if (bgd) bgd.addEventListener('click', e => { e.stopPropagation(); openExecGuide(interviewLang); });
  hero.addEventListener('click', e => { if (e.target.closest('button')) return; startExecTrack(interviewLang, 'core'); });
  const gr = $('#btnExecGuideRoom'); if (gr) gr.addEventListener('click', () => openExecGuide(interviewLang));
}

/* ═══════════════════════════════════════════════════════════════════════
   v1.4 ② 접속 즉시 AI 코치 환영인사 & 버튼 없이 대화 시작
   · 로드 직후: 환영 오버레이 + 환영 인사 자동 재생(TTS) 시도 → 되면 바로 1회 듣기
   · 모바일 Chrome/Safari 정책으로 자동 재생·마이크가 막히면:
     화면 아무 곳이나 한 번 터치 → 인사 음성 + 마이크 ON → 들은 말로 면접 화면 이동
   ═══════════════════════════════════════════════════════════════════════ */
/* v1.4.17 — 환영 인사는 핵심만 짧고 밝게(46자 · TTS 1청크): 기다리다 지치지 않도록 줄이고 바로 듣기로 이어진다 */
const WELCOME_GREET = '안녕하세요, 면접픽 AI 코치 피키예요! 어떤 직무로 시작할까요? 예: 마케팅 면접';
const WELCOME_HINT_TAP = '👆 화면을 한 번만 누르면 AI 코치가 바로 인사하고 말로 대화가 이어져요';

let autoListenArmed = true; /* initWeb 에서 저장값으로 초기화 · 첫 탭에 ‘항상 듣기’ 자동 ON */

/* ═══════════════════════════════════════════════════════════════════════
   v1.4.3 — 쌍방 대화형 AI 코치 온보딩 (Welcome · #robotBtn 공용 상태 머신)
   · 한 번에 “삼성전자 마케팅 면접 시작”처럼 말하면 기존처럼 바로 시작
   · 단계적으로 말하면(슬롯) 코치가 되묻고 자동으로 마이크를 다시 켠다
     “신입입니다”/“취준생”/“주니어” → 직무 묻기 → “인사 담당자” → 해당 직무 면접
     “경력직”/“경력자”/“임원” → 언어 묻기 → “영어”/“한국어” → 스페셜 임원 트랙
     “영어 버전 하고 싶다”/“영어 인터뷰” → 트랙 묻기 → “임원”/“인사 담당자” → 영어 트랙
     “그만하고 싶다”/“그만” → 즉시 환영 대화·마이크·TTS 중단
   ═══════════════════════════════════════════════════════════════════════ */
const welcomeState = { level: null, lang: null, job: null, step: null };
(function(){ try { const s = LS.get('myeonjeopon.web.welcome'); if (s) Object.assign(welcomeState, JSON.parse(s)); } catch(e){} })();
function saveWelcomeState(){ try { LS.set('myeonjeopon.web.welcome', JSON.stringify(welcomeState)); } catch(e){} }
function resetWelcomeState(){ welcomeState.level = null; welcomeState.lang = null; welcomeState.job = null; welcomeState.step = null; saveWelcomeState(); }

const ONB_ASK_JOB = '좋아요! 신입·주니어 면접으로 준비해 드릴게요. 어떤 직무를 희망하시나요? (예: 마케팅, 인사, 개발)';
const ONB_ASK_JOB_AGAIN = '어떤 직무를 희망하시나요? 마케팅, 인사, 개발처럼 편하게 말씀해 주세요.';
const ONB_ASK_JOB_EN = '영어로 진행할게요! 어떤 직무를 희망하시나요? (예: Marketing, HR, Engineering)';
const ONB_ASK_LANG = '경력·임원 트랙이시군요! 한국어와 영어 중 어느 버전으로 연습할까요?';
const ONB_ASK_LANG_AGAIN = '한국어와 영어 중 어느 버전으로 연습할까요?';
const ONB_ASK_TRACK_EN = '바로 영어 면접으로 준비할게요! 경력·임원 면접과 직무별 면접 중 어떤 걸 희망하시나요?';
const ONB_ASK_TRACK_EN_AGAIN = '경력·임원 면접과 직무별 면접 중 어떤 걸 희망하시나요?';
const ONB_ASK_JOB_EN_JUNIOR = '좋아요! 신입·주니어 영어 면접으로 준비해 드릴게요. 어떤 직무를 희망하시나요? (예: Marketing, HR, Engineering)';
const ONB_JUNIOR_RE = /(신입|취준생|주니어|new\s*grad|junior|entry[\s-]*level)/;
const ONB_EXEC_RE = /(경력직|경력자|경력\s*직|경력\s*면접|임원|executive|experienced)/;
const ONB_EN_RE = /(영어|english|in\s*english)/;
const ONB_KO_RE = /(한국어|한국말|국문|우리말|korean)/;
const ONB_CANCEL_RE = /(?:그\s*만(?!큼)|관둬|관둘래|중단|멈춰|종료|스톱|스탑|\bstop\b|\bquit\b|\bcancel\b)/;

function extractJobFromText(text){
  for (const [re, ko, en] of ROBOT_JOB_MAP){ if (re.test(text)) return { job: ko, jobEn: en }; }
  const dj = dynamicJobFromText(text);
  if (dj) return { job: dj, jobEn: dj, dynamic: true };
  return null;
}

/* v1.4.5 — 한·영 양방향 자동 인지: 한글이 없고 영단어 2개 이상(또는 영어 의도 단어)이면 영어 발화로 본다 */
function isEnglishUtterance(text){
  const raw = String(text || '').trim();
  if (!raw) return false;
  if (/[가-힣]/.test(raw)) return false;
  const words = raw.toLowerCase().match(/[a-z]{2,}/g) || [];
  if (words.length >= 2) return true;
  if (words.length === 1 && /^(?:english|interview|interviews|executive|practice|start|hello|hi)$/.test(words[0])) return true;
  return false;
}
/* v1.4.5 — 한국어 모드에서 영어 발화 감지 → 영어 인터뷰 모드로 자동 전환·진입할 명령을 만든다 */
function autoEnglishFromKorean(text){
  if (interviewLang === 'en') return null;
  if (!isEnglishUtterance(text)) return null;
  const full = parseRobotCommand(text);
  if (full.intent === 'special'){ full.lang = 'en'; return full; }
  if (full.intent === 'start'){ full.lang = 'en'; return full; }
  let job = null, jobEn = null;
  for (const [re, ko, en] of ROBOT_JOB_MAP){ const mm = String(text).toLowerCase().match(re); if (mm){ job = ko; jobEn = en; break; } }
  if (/(executive|experienced|senior\s*leader|leadership|director|head\s*of)/i.test(text)) return { intent: 'special', lang: 'en', execSet: 'core' };
  return { intent: 'start', lang: 'en', job, jobEn, count: null, company: null, persona: null, _autoEn: true };
}
/* 반환값: {kind:'handled', reply} — 코치가 되물음(자동 마이크 다시 ON)
           {kind:'start', cmd}   — 슬롯이 다 차서 면접 시작
           {kind:'cancel'}       — 그만 → 대화/마이크/TTS 중단
           {kind:'continue', cmd} — 온보딩과 무관 → 기존 명령 파서 결과 그대로 실행 */
function coachOnboardingTurn(raw, source){
  const text = normalizeCmd(raw);
  if (!text) return { kind: 'continue' };
  const compact = text.replace(/\s+/g, '');
  const step = welcomeState.step;
  const full = parseRobotCommand(text);
  const hasInterviewWord = /(면접|인터뷰|interview)/.test(text);
  const hasStartVerb = /(면접|인터뷰|interview|시작|start|begin|연습|practice|해\s*줘|해줘|준비)/.test(text);

  /* v1.4.5 — 한국어 모드에서 영어로 말하면 자동으로 영어 인터뷰 모드로 전환·진입 */
  if (interviewLang !== 'en' && isEnglishUtterance(text)){
    const j0 = extractJobFromText(text);
    if (full.intent === 'start'){ resetWelcomeState(); full.lang = 'en'; return { kind: 'continue', cmd: full }; }
    if (full.intent === 'special' || /(executive|experienced|leadership|leader|director)/i.test(text)){
      resetWelcomeState();
      return { kind: 'continue', cmd: { intent: 'special', lang: 'en', execSet: 'core' } };
    }
    if (j0){
      resetWelcomeState();
      return { kind: 'start', cmd: { intent: 'start', job: j0.job, jobEn: j0.jobEn, lang: 'en', count: null, company: null, persona: null } };
    }
    resetWelcomeState();
    const autoEn = autoEnglishFromKorean(text) || { intent: 'start', lang: 'en', job: null, jobEn: null, count: null, company: null, persona: null };
    return { kind: 'continue', cmd: autoEn };
  }

  /* v1.4.13 — 인사·오프닝 건너뛰기 (“바로 넘어가”·“넘어가 줘”·“건너뛰어”·“스킵”·“인사 그만”·“넘어가 좋아” 등) → 오버레이 닫고 메인(직무 선택)으로 */
  if (compact.length <= 30 && !ROOM_ANSWER_SIGNAL_RE.test(text) && ROBOT_SKIP_RE.test(text)){
    resetWelcomeState();
    return { kind: 'skip' };
  }
  /* ① 그만 — 환영 대화·마이크·TTS 즉시 중단 */
  if (compact.length <= 24 && !ROOM_ANSWER_SIGNAL_RE.test(text) && ONB_CANCEL_RE.test(text)){
    resetWelcomeState();
    return { kind: 'cancel' };
  }
  /* v1.4.4 — “구만” 같은 한글 발음 오인식도 종료로 인식 */
  if (compact.length <= 24 && !ROOM_ANSWER_SIGNAL_RE.test(text) && !ONB_CANCEL_RE.test(text)){
    const fz0 = fuzzyMatchCommand(text);
    if (fz0 && fz0.intent === 'roomstop'){ resetWelcomeState(); return { kind: 'cancel' }; }
  }
  /* v1.4.13 — 앞말이 잘린 부분 발화(“준비해 줘”·“해 줘”·“시작”) → 긴 TTS 없이 토스트 + 다시 듣기 */
  if (full.intent === 'unknown' && isPartialUtterance(text)) return { kind: 'partial' };
  /* ② 한 번에 말한 완성된 시작 명령은 바로 실행 (단 “임원”·“경력직”처럼 트랙만 말하면 대화로 이어간다) */
  if ((full.intent === 'start' || full.intent === 'special' || full.intent === 'execguide')
      && (hasInterviewWord || full.intent === 'execguide' || (hasStartVerb && full.intent === 'start'))){
    resetWelcomeState();
    return { kind: 'continue', cmd: full };
  }

  /* ③ 슬롯 채우기 — 코치가 되묻는 중 */
  if (step === 'askJob'){
    const j = extractJobFromText(text);
    if (j){
      const lang = welcomeState.lang || (interviewLang === 'en' ? 'en' : 'ko');
      welcomeState.job = j.job; welcomeState.step = null; saveWelcomeState();
      return { kind: 'start', cmd: { intent: 'start', job: j.job, jobEn: j.jobEn, lang, count: null, company: null, persona: null } };
    }
    if (ONB_EXEC_RE.test(text)){
      welcomeState.level = 'exec'; welcomeState.step = 'askLang'; saveWelcomeState();
      return { kind: 'handled', reply: ONB_ASK_LANG };
    }
    if (ONB_EN_RE.test(text) && welcomeState.lang !== 'en'){
      welcomeState.lang = 'en'; saveWelcomeState();
      return { kind: 'handled', reply: ONB_ASK_JOB_EN };
    }
    /* v1.5 — 목록에 없는 직무도 예시를 반복하지 않고 동적 직무명으로 바로 시작 */
    const dj = dynamicJobFromText(text);
    if (dj && !/\?$/.test(text)){
      const lang = welcomeState.lang || (interviewLang === 'en' ? 'en' : 'ko');
      welcomeState.job = dj; welcomeState.step = null; saveWelcomeState();
      return { kind: 'start', cmd: { intent: 'start', job: dj, jobEn: dj, lang, count: null, company: null, persona: null, jobDynamic: true } };
    }
    return { kind: 'handled', reply: ONB_ASK_JOB_AGAIN };
  }
  if (step === 'askLang'){
    const en = ONB_EN_RE.test(text), ko = ONB_KO_RE.test(text);
    if (en && !ko){
      welcomeState.lang = 'en'; welcomeState.step = null; saveWelcomeState();
      return { kind: 'start', cmd: { intent: 'special', lang: 'en', execSet: 'core' } };
    }
    if (ko && !en){
      welcomeState.lang = 'ko'; welcomeState.step = null; saveWelcomeState();
      return { kind: 'start', cmd: { intent: 'special', lang: 'ko', execSet: 'core' } };
    }
    const j = extractJobFromText(text);
    if (j && !ONB_EXEC_RE.test(text)){
      const lang = welcomeState.lang || (interviewLang === 'en' ? 'en' : 'ko');
      welcomeState.job = j.job; welcomeState.step = null; saveWelcomeState();
      return { kind: 'start', cmd: { intent: 'start', job: j.job, jobEn: j.jobEn, lang, count: null, company: null, persona: null } };
    }
    return { kind: 'handled', reply: ONB_ASK_LANG_AGAIN };
  }
  if (step === 'askTrackEn'){
    if (ONB_EXEC_RE.test(text)){
      welcomeState.lang = 'en'; welcomeState.step = null; saveWelcomeState();
      return { kind: 'start', cmd: { intent: 'special', lang: 'en', execSet: 'core' } };
    }
    const j = extractJobFromText(text);
    if (j){
      welcomeState.lang = 'en'; welcomeState.job = j.job; welcomeState.step = null; saveWelcomeState();
      return { kind: 'start', cmd: { intent: 'start', job: j.job, jobEn: j.jobEn, lang: 'en', count: null, company: null, persona: null } };
    }
    if (ONB_JUNIOR_RE.test(text)) return { kind: 'handled', reply: ONB_ASK_JOB_EN_JUNIOR };
    return { kind: 'handled', reply: ONB_ASK_TRACK_EN_AGAIN };
  }

  /* ④ 새 대화 — 신입/경력/영어 첫 슬롯 */
  if (ONB_JUNIOR_RE.test(text) && !ONB_EXEC_RE.test(text)){
    welcomeState.level = 'junior'; welcomeState.step = 'askJob'; saveWelcomeState();
    return { kind: 'handled', reply: ONB_ASK_JOB };
  }
  if (ONB_EXEC_RE.test(text)){
    welcomeState.level = 'exec'; welcomeState.step = 'askLang'; saveWelcomeState();
    return { kind: 'handled', reply: ONB_ASK_LANG };
  }
  if (ONB_EN_RE.test(text)){
    welcomeState.lang = 'en'; welcomeState.step = 'askTrackEn'; saveWelcomeState();
    return { kind: 'handled', reply: ONB_ASK_TRACK_EN };
  }
  return { kind: 'continue', cmd: full };
}

/* v1.4.16 — 웰컴 듣기 재시도 · 진단 상수
   · 기존에는 startSR 의 attempts+1 과 onend 의 attempts+1 이 겹쳐 첫 onend 한 번에 attempts=2 → 즉시 “잘 안 들렸어요”로 죽었다.
   · 이제 무음/조기 종료는 emptyEnds 로 따로 세고, 최대 WELCOME_MAX_EMPTY_ENDS 회까지 재시도한 뒤에만 blocked 안내.
   · 한 번의 듣기 턴 전체는 WELCOME_LISTEN_DEADLINE_MS 로 제한해 무한 루프·배터리 폭주를 막는다.
   v1.4.17 — 삼성 인터넷(SR_FRESH_RESTART)은 무음/초기화 지연으로 no-speech · 조기 onend 가 1~2초 만에 자주 돌아온다.
     · WELCOME_MAX_EMPTY_ENDS 3 → 12, WELCOME_LISTEN_DEADLINE_MS 20000 → 30000.
     · 30초 한도 안에서는 조기 종료로 죽지 않고 220ms 간격으로 부드럽게 계속 재시도한다. */
const WELCOME_MAX_EMPTY_ENDS = 12;
const WELCOME_SR_RETRY_MS = 220;
const WELCOME_LISTEN_DEADLINE_MS = 30000;

const Welcome = {
  open: false, phase: 'idle', tapped: false, autoTried: false, dismissed: false, suppressed: false,
  sr: null, srRunning: false, attempts: 0, emptyEnds: 0, interim: '', finalText: '',
  timer: null, restartTimer: null, epoch: 0, lastDiag: null, lastBlockReason: '', lastHandoffMs: null,

  isOpen(){ return !!this.open; },
  setStatus(t){ const el = $('#welcomeStatus'); if (el) el.textContent = t; },
  setLive(t){
    const box = $('#welcomeLive'), lt = $('#welcomeLiveText');
    if (box) box.hidden = !t;
    if (lt) lt.textContent = t || '';
  },
  /* v1.4.17 — 실기기 진단용 작은 회색 1줄(#welcomeDiag).
     SpeechRecognition 이벤트(started/audio/sound/speech/result)가 어디까지 왔는지와
     오류 · emptyEnds 를 실시간으로 보여줘 삼성 인터넷 실기기에서 멈춘 단계를 바로 알 수 있다. */
  setDiag(t){ const el = $('#welcomeDiag'); if (!el) return; el.textContent = t || ''; el.hidden = !t; },
  diagLine(diag, blocked){
    const d = diag || {};
    const m = v => v ? '✓' : '✗';
    let line = '진단 · started ' + m(d.started) + ' · audio ' + m(d.audio) + ' · sound ' + m(d.sound) + ' · speech ' + m(d.speech)
      + ' · result ' + m(d.result) + ' · error ' + (d.error || '-') + ' · emptyEnds ' + (this.emptyEnds || 0) + ' · 시도 ' + (this.attempts || 0);
    if (blocked){
      let stage = 'engine';
      if (d.result) stage = 'result';
      else if (d.speech) stage = 'speech';
      else if (d.sound) stage = 'sound';
      else if (d.audio) stage = 'audio';
      else if (d.started) stage = 'started';
      line += ' · 멈춘 단계 ' + stage;
    }
    return line;
  },
  refreshDiag(diag, blocked){ this.setDiag(this.diagLine(diag || this.lastDiag || {}, !!blocked)); },
  /* v1.4.17 — 듣는 중 실시간 피드백: SR 이벤트가 오면 상태 줄 문구를 짧게 바꿔 마이크 입력이 살아 있음을 바로 보여준다 */
  listeningStatus(t){ if (this.open && this.phase === 'listening') this.setStatus(t); },

  start(){
    if (typeof MINI_APP !== 'undefined' && MINI_APP) return; /* 피클 미니앱: 실시간 마이크·자동 대화 없음 */
    if (this.suppressed) return; /* v1.6.2 — 면접실 진입·탭/오버레이 전환 뒤에는 파란 피키 인트로 모달을 다시 띄우지 않는다(겹침 0) */
    if (typeof Intro !== 'undefined' && Intro.isOpen()) return; /* v1.4.14 — 피키 오프닝(#brandStage)이 열려 있는 동안에는 환영 오버레이가 먼저 덮지 않는다 */
    if (currentTab !== 'ai') return;
    const ov = $('#welcomeOverlay'); if (!ov) return;
    /* v1.4.16 — 다른 TTS 가 말하고 있으면 먼저 끊어 SmartBarge·SpeechRecognition 이 엉키지 않게 한다 */
    try { if (typeof TTS !== 'undefined' && TTS.speaking) TTS.cancel(); } catch(e){}
    try { if (typeof SmartBarge !== 'undefined' && (SmartBarge.active || SmartBarge.starting)) SmartBarge.disarm(); } catch(e){}
    this.open = true; this.dismissed = false; this.phase = 'idle'; this.tapped = false; this.autoTried = false;
    this.attempts = 0; this.emptyEnds = 0; this.interim = ''; this.finalText = ''; this.lastBlockReason = ''; this.lastHandoffMs = null; this.lastDiag = null;
    resetWelcomeState();
    const wm = $('#welcomeMsg'); if (wm) wm.textContent = WELCOME_GREET.replace(/^안녕하세요, 면접픽 AI 코치 피키예요!\s*/, '');
    ov.hidden = false;
    document.body.classList.add('welcome-open');
    const wc = $('#welcomeChar'); if (wc) wc.dataset.char = assistantChar;
    this.setStatus(WELCOME_HINT_TAP);
    this.setLive('');
    this.setDiag('');
    setTimeout(() => { if (this.open && !this.dismissed) this.autoTry(); }, 60);
  },

  /* 로드 직후 자동 재생 시도 — 되면 이어서 자동 1회 듣기, 막히면 탭 안내로 전환 */
  autoTry(){
    if (!this.open || this.autoTried || this.dismissed || this.suppressed) return;
    if (typeof Intro !== 'undefined' && Intro.isOpen()) return; /* v1.4.16 — 오프닝이 열려 있으면 인사·듣기 시작하지 않는다 */
    this.autoTried = true;
    this.phase = 'greeting';
    this.setStatus('🔊 환영 인사를 준비하고 있어요…');
    try { setRobotMood('speaking'); } catch(e){}
    let pr;
    try { pr = TTS.speak(WELCOME_GREET, { force: true, lang: 'ko', gender: voiceGender, startTimeoutMs: 900 }); } catch(e){ pr = Promise.resolve(false); }
    Promise.resolve(pr).then(ok => {
      if (!this.open || this.dismissed || this.phase !== 'greeting') return;
      if (typeof Intro !== 'undefined' && Intro.isOpen()) return;
      if (ok){ this.listen(); }
      else {
        this.phase = 'idle';
        try { setRobotMood('idle'); } catch(e){}
        this.setStatus(WELCOME_HINT_TAP);
      }
    });
  },

  /* 화면 아무 곳이나 첫 터치 → 인사 음성 + 마이크 ON
     (v1.4.16: '잘 안 들렸어요' blocked 상태의 탭은 인사를 다시 듣지 않고 그 제스처 안에서 바로 다시 듣는다)
     (v1.4.17: 인사(TTS)가 재생 중일 때 화면을 탭해도 끝까지 기다리지 않고 즉시 TTS 를 끊고 바로 듣기로 전환) */
  onTap(){
    if (!this.open || this.dismissed) return;
    this.tapped = true;
    autoListenArmed = false;
    if (this.phase === 'listening') return;
    if (this.phase === 'greeting'){ this.tapDuringGreeting(); return; }
    if (this.phase === 'blocked'){ this.retryFromTap(); return; }
    this.greetThenListen();
  },

  /* v1.4.17 — 인사(TTS) 재생 중 화면 탭: 인사를 기다리지 않고 즉시 TTS 를 끊고 그 제스처 안에서 바로 듣기로 전환 */
  tapDuringGreeting(){
    if (!this.open || this.dismissed) return;
    try { TTS.cancel(); } catch(e){}
    try { if (typeof SmartBarge !== 'undefined' && (SmartBarge.active || SmartBarge.starting)) SmartBarge.disarm(); } catch(e){}
    this.listen();
  },

  /* v1.4.16 — blocked(잘 안 들렸어요·권한·엔진 무응답 등) 상태에서 화면을 탭하면
     긴 환영 인사 TTS 를 다시 재생하지 않고, 탭한 사용자 제스처 안에서 곧바로 SpeechRecognition 을 다시 켠다. */
  retryFromTap(){
    if (!this.open || this.dismissed) return false;
    if (!SpeechRec){
      this.phase = 'manual';
      this.setStatus('이 브라우저에서는 음성 인식을 쓸 수 없어요. 아래 버튼으로 바로 시작하거나 화면에서 골라 주세요.');
      return false;
    }
    try { TTS.cancel(); } catch(e){}
    try { if (typeof SmartBarge !== 'undefined' && (SmartBarge.active || SmartBarge.starting)) SmartBarge.disarm(); } catch(e){}
    this.emptyEnds = 0;
    this.lastBlockReason = '';
    this.listen();
    return true;
  },

  greetThenListen(){
    this.phase = 'greeting';
    this.setStatus('🔊 환영 인사를 들려드리고 있어요…');
    try { setRobotMood('speaking'); } catch(e){}
    let pr;
    try { pr = TTS.speak(WELCOME_GREET, { force: true, lang: 'ko', gender: voiceGender }); } catch(e){ pr = Promise.resolve(false); }
    Promise.resolve(pr).then(() => {
      if (!this.open || this.dismissed || this.phase !== 'greeting') return;
      this.listen();
    });
  },

  /* v1.4.3 — 코치가 되묻는 말을 말풍선(#welcomeMsg) + 음성으로 전하고 자동으로 마이크를 다시 켠다 */
  sayAndListen(reply){
    if (!this.open || this.dismissed) return;
    this.phase = 'greeting';
    const msg = $('#welcomeMsg'); if (msg) msg.textContent = reply;
    this.setLive('');
    this.setStatus('🔊 코치가 말하고 있어요…');
    try { setRobotMood('speaking'); } catch(e){}
    let pr;
    try { pr = TTS.speak(reply, { force: true, lang: 'ko', gender: voiceGender }); } catch(e){ pr = Promise.resolve(false); }
    Promise.resolve(pr).then(() => {
      if (!this.open || this.dismissed || this.phase !== 'greeting') return;
      this.listen();
    });
  },

  /* v1.4.3 — “그만” → 환영 대화·마이크·TTS 즉시 중단 후 오버레이 닫기 */
  cancelDialog(){
    this.stopSR();
    clearTimeout(this.timer); this.timer = null;
    try { TTS.cancel(); } catch(e){}
    try { if (typeof SmartBarge !== 'undefined') SmartBarge.disarm(); } catch(e){}
    this.open = false; this.dismissed = true; this.phase = 'done';
    const ov = $('#welcomeOverlay'); if (ov) ov.hidden = true;
    document.body.classList.remove('welcome-open');
    this.setLive('');
    autoListenArmed = false;
    try { setRobotMood('idle'); } catch(e){}
    resetWelcomeState();
  },

  /* v1.4.16 — 듣기 시작: epoch 로 이전 세션의 늦은 콜백을 무효화하고,
     SmartBarge(getUserMedia) 해제 쿨다운이 끝난 다음 틱에 SpeechRecognition 을 켠다. */
  listen(opts){
    if (!this.open || this.dismissed) return;
    if (!SpeechRec){
      this.phase = 'manual';
      this.setStatus('이 브라우저에서는 음성 인식을 쓸 수 없어요. 아래 버튼으로 바로 시작하거나 화면에서 골라 주세요.');
      try { setRobotMood('idle'); } catch(e){}
      return;
    }
    clearTimeout(this.restartTimer); this.restartTimer = null;
    const epoch = ++this.epoch;
    this.phase = 'listening';
    this.attempts = 0; this.emptyEnds = 0; this.interim = ''; this.finalText = '';
    this.lastBlockReason = ''; this.lastHandoffMs = null; this.lastDiag = null;
    this.setDiag('');
    this.setStatus('🎙️ 듣고 있어요… “경력직 면접 시작”처럼 편하게 말씀해 주세요');
    try { setRobotMood('listening'); } catch(e){}
    /* 백그라운드 ‘항상 듣기’가 켜져 있으면 잠시 내려 인식기 1개 제한 충돌을 막는다 */
    try { if (robotSRRunning) stopRobotSR(); } catch(e){}
    try { if (typeof SmartBarge !== 'undefined') SmartBarge.disarm(); } catch(e){}
    /* 전체 듣기 한도 — 재시도가 이어져도 이 시간이 지나면 blocked 로 안내한다(무한 루프·배터리 폭주 방지) */
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.open || this.dismissed || this.phase !== 'listening' || epoch !== this.epoch) return;
      const last = String(this.interim || '').trim();
      if (last){ this.interim = ''; this.handle(last); return; }
      this.onBlocked(this.classifyEmptyEnd(this.lastDiag || {}));
    }, WELCOME_LISTEN_DEADLINE_MS);
    const begin = () => {
      if (epoch !== this.epoch || !this.open || this.dismissed || this.phase !== 'listening') return;
      this.startSR(epoch, opts || {});
    };
    let waitMs = 0;
    try { if (typeof SmartBarge !== 'undefined' && SmartBarge.micFreeDelay) waitMs = SmartBarge.micFreeDelay(); } catch(e){}
    if (waitMs > 0){
      /* v1.4.16 — 안드로이드·삼성 인터넷: 해제 직후 같은 틱에 SR 을 켜면 마이크 독점 충돌 → 쿨다운 뒤 시작 */
      this.restartTimer = setTimeout(() => { this.restartTimer = null; begin(); }, waitMs);
    } else {
      begin();
    }
  },

  /* v1.4.16 — SpeechRecognition 시작(또는 재시도).
     · 삼성 인터넷(SR_FRESH_RESTART)은 onend/onerror 가 난 인스턴스를 재사용하지 않고 매번 새로 만든다.
     · 무음/조기 종료(emptyEnds)는 최대 3회까지 재시도하고, onstart/onaudiostart/onresult 여부로 원인을 구분한다. */
  startSR(epoch, opts){
    if (epoch == null) epoch = this.epoch;
    if (epoch !== this.epoch || !this.open || this.dismissed || this.phase !== 'listening') return;
    clearTimeout(this.restartTimer); this.restartTimer = null;
    try { if (typeof MicLock !== 'undefined') MicLock.acquire('welcome'); } catch(e){}
    let sr = null;
    try {
      if (!SR_FRESH_RESTART && this.sr){
        sr = this.sr;
      } else {
        try {
          if (this.sr){
            this.sr.onstart = null; this.sr.onresult = null; this.sr.onerror = null; this.sr.onend = null;
            this.sr.onaudiostart = null; this.sr.onsoundstart = null; this.sr.onspeechstart = null;
            this.sr.abort();
          }
        } catch(e){}
        sr = new SpeechRec();
        sr.continuous = false;
        sr.interimResults = true;
        sr.maxAlternatives = SR_MAX_ALT;
      }
    } catch(e){ this.onBlocked('unavailable'); return; }
    this.sr = sr;
    /* v1.4.5 — 환영 온보딩 인식기도 항상 ko-KR (한국어 명령 우선) */
    this.sr.lang = 'ko-KR';
    const diag = { startAt: Date.now(), started: false, audio: false, sound: false, speech: false, result: false, error: '', ended: false };
    this.lastDiag = diag;
    /* v1.4.17 — SR 이벤트 진행 상황을 실시간 상태 줄 + 진단 뱃지(#welcomeDiag)에 바로 반영 */
    sr.onstart = () => { if (epoch === this.epoch){ diag.started = true; this.refreshDiag(diag); } };
    sr.onaudiostart = () => { if (epoch === this.epoch){ diag.audio = true; this.refreshDiag(diag); this.listeningStatus('🎙️ 듣고 있어요… 마이크에 소리가 들어오고 있어요. 편하게 말씀해 주세요'); } };
    sr.onsoundstart = () => { if (epoch === this.epoch){ diag.sound = true; this.refreshDiag(diag); this.listeningStatus('🎙️ 듣고 있어요… 소리가 들려요! 말씀해 주세요'); } };
    sr.onspeechstart = () => { if (epoch === this.epoch){ diag.speech = true; this.refreshDiag(diag); this.listeningStatus('🎙️ 듣고 있어요… 말소리를 듣고 있어요!'); } };
    sr.onresult = ev => {
      if (epoch !== this.epoch || !this.open || this.phase !== 'listening') return;
      diag.result = true;
      this.refreshDiag(diag);
      let interim = '', finalText = '';
      const allFinal = [], allInterim = [], interimPartsW = [], finalPartsW = [];
      try {
        for (let i = 0; i < ev.results.length; i++){
          const r = ev.results[i];
          const alts = srAltTexts(r, SR_MAX_ALT); /* v1.4.4 — 0~4번 대안 후보 전체 */
          const t = alts[0] || '';
          if (!String(t).trim()) continue;
          if (r.isFinal){ finalPartsW.push(t); for (const a of alts) allFinal.push(a); }
          else { interimPartsW.push(t); for (const a of alts) allInterim.push(a); }
        }
      } catch(e){}
      /* v1.4.18 — 누적형 interim 조각도 반복 없이 합친다 · v1.5.3 누적형 final 도 한 번만 */
      interim = mergeStreamText(interimPartsW);
      finalText = mergeStreamText(finalPartsW);
      const ft = finalText.trim(), it = interim.trim();
      const fPick = ft ? pickBestAltText(filterCumulativeAlts(allFinal, ft), ft, false) : '';
      const iPick = it ? pickBestAltText(filterCumulativeAlts(allInterim, it), it, false) : '';
      const live = (fPick || iPick || ft || it).trim();
      if (live) this.setLive(live);
      if (fPick) this.handle(fPick);
      else this.interim = iPick || it;
    };
    sr.onerror = ev => {
      if (epoch !== this.epoch || !this.open || this.phase !== 'listening') return;
      const e = (ev && ev.error) || '';
      diag.error = e;
      this.refreshDiag(diag);
      /* v1.4.16 — 원인을 구분해 안내한다: 권한 막힘 / 마이크 잡힘 / 네트워크 / 언어 미지원.
         no-speech · aborted 는 onend 가 재시도를 이어받는다. */
      if (e === 'not-allowed' || e === 'service-not-allowed'){ this.onBlocked('permission'); return; }
      if (e === 'audio-capture'){ this.onBlocked('audiocapture'); return; }
      if (e === 'network'){ this.onBlocked('network'); return; }
      if (e === 'language-not-supported'){ this.onBlocked('lang'); return; }
    };
    sr.onend = () => {
      if (epoch !== this.epoch || !this.open || this.phase !== 'listening') return;
      diag.ended = true;
      this.srRunning = false;
      this.refreshDiag(diag);
      const last = String(this.interim || '').trim();
      if (last){ this.interim = ''; this.handle(last); return; }
      /* v1.4.16 — attempts 이중 증가 버그 수정:
         기존에는 startSR 의 attempts+1 · onend 의 attempts+1 이 겹쳐 첫 onend 한 번에 attempts=2 가 되어
         단 1회 무음/조기 종료만으로 “잘 안 들렸어요”로 죽었다.
         이제 무음/조기 종료는 emptyEnds 로 세어 최대 WELCOME_MAX_EMPTY_ENDS 회까지 재시도한다. */
      this.emptyEnds = (this.emptyEnds || 0) + 1;
      if (this.emptyEnds >= WELCOME_MAX_EMPTY_ENDS){ this.onBlocked(this.classifyEmptyEnd(diag)); return; }
      /* v1.4.17 — 조기 무음/onend 로도 바로 죽지 않고, 다시 듣는 중임을 상태 줄에 부드럽게 알린다 */
      this.refreshDiag(diag);
      this.listeningStatus('🎙️ 듣고 있어요… 아직 잘 안 들렸어요. 다시 듣는 중 (' + this.emptyEnds + '/' + WELCOME_MAX_EMPTY_ENDS + ') — 편하게 말씀해 주세요');
      this.restartTimer = setTimeout(() => {
        this.restartTimer = null;
        if (epoch === this.epoch && this.open && this.phase === 'listening') this.startSR(epoch, opts);
      }, WELCOME_SR_RETRY_MS);
    };
    this.attempts += 1;
    this.srRunning = true;
    this.refreshDiag(diag);
    try {
      sr.start();
      if (opts && opts.barge && typeof SmartBarge !== 'undefined' && SmartBarge.fireAt){
        this.lastHandoffMs = Date.now() - SmartBarge.fireAt;
      }
    } catch(e){
      this.srRunning = false;
      diag.error = 'start-exception';
      this.emptyEnds = (this.emptyEnds || 0) + 1;
      if (this.emptyEnds >= WELCOME_MAX_EMPTY_ENDS){ this.onBlocked('unavailable'); return; }
      this.restartTimer = setTimeout(() => {
        this.restartTimer = null;
        if (epoch === this.epoch && this.open && this.phase === 'listening') this.startSR(epoch, opts);
      }, WELCOME_SR_RETRY_MS);
    }
  },

  /* v1.4.16 — 무음 종료 원인 분류:
     · onstart/onaudiostart/onresult 가 하나도 없었다 → 엔진 자체가 응답하지 않음(noengine)
     · onstart 는 왔지만 onaudiostart 가 없다 → 마이크 입력이 잡히지 않음(noaudio)
     · 그 외(no-speech 포함) → 소리만 못 들었음(nospeech) */
  classifyEmptyEnd(diag){
    const d = diag || {};
    if (d.error === 'no-speech') return 'nospeech';
    if (d.result || d.audio || d.sound || d.speech) return 'nospeech';
    if (d.started) return 'noaudio';
    if (d.error) return 'unavailable';
    return 'noengine';
  },

  stopSR(){
    this.epoch = (this.epoch || 0) + 1;
    clearTimeout(this.timer); this.timer = null;
    clearTimeout(this.restartTimer); this.restartTimer = null;
    this.srRunning = false;
    try { if (typeof MicLock !== 'undefined') MicLock.release('welcome'); } catch(e){}
    try {
      if (this.sr){
        this.sr.onresult = null; this.sr.onend = null; this.sr.onerror = null; this.sr.onstart = null;
        this.sr.onaudiostart = null; this.sr.onsoundstart = null; this.sr.onspeechstart = null;
        this.sr.abort();
      }
    } catch(e){}
  },

  onBlocked(reason){
    this.stopSR();
    this.phase = 'blocked';
    this.lastBlockReason = reason || 'nospeech';
    const tail = ' 또는 아래 버튼으로 바로 시작할 수 있어요.';
    let msg;
    if (reason === 'permission') msg = '마이크 권한이 막혀 있어요. 주소창의 자물쇠·마이크 아이콘에서 “허용”으로 바꾼 뒤 화면을 한 번 탭해 주세요.';
    else if (reason === 'audiocapture') msg = '마이크가 다른 앱에서 쓰이고 있거나 잠시 잡히지 않았어요. 화면을 한 번 탭해 다시 말씀해 주세요.';
    else if (reason === 'network') msg = '음성 인식 연결이 안 돼요. 화면을 한 번 탭하면 다시 시도할게요.';
    else if (reason === 'lang') msg = '이 기기에서는 한국어 음성 인식을 지원하지 않아요.';
    else if (reason === 'noengine') msg = '이 브라우저의 음성 인식 엔진이 응답하지 않아요. 화면을 한 번 탭해 다시 시도해 주세요.';
    else if (reason === 'noaudio') msg = '마이크 입력이 잘 잡히지 않았어요. 화면을 한 번 탭하고 다시 말씀해 주세요.';
    else if (reason === 'unavailable') msg = '마이크를 켜지 못했어요. 화면을 한 번 탭해 다시 시도해 주세요.';
    else if (reason === 'timeout') msg = '아직 말씀이 안 들렸어요. 화면을 한 번 탭하고 다시 말씀해 주세요.';
    else msg = '잘 안 들렸어요. 화면을 한 번 탭하고 다시 말씀해 주세요.';
    this.setStatus('👆 ' + msg + tail);
    this.setLive('');
    /* v1.4.17 — blocked 시 실기기 원인 파악용 진단 1줄: 어느 단계(started/audio/sound/speech/result)에서 멈췄는지 */
    this.refreshDiag(this.lastDiag, true);
    try { setRobotMood('idle'); } catch(e){}
  },

  handle(text){
    const t = String(text || '').trim();
    if (!t || !this.open || this.dismissed) return;
    this.stopSR();
    clearTimeout(this.timer); this.timer = null;
    this.setLive('');
    /* v1.4.3 — 쌍방 티키타카 온보딩: 슬롯을 되묻는 중이거나 단계형 답변이면 오버레이를 유지한 채 대화를 이어간다 */
    const onb = coachOnboardingTurn(t, 'welcome');
    if (onb.kind === 'handled'){ this.sayAndListen(onb.reply); return; }
    if (onb.kind === 'cancel'){ this.cancelDialog(); return; }
    if (onb.kind === 'skip'){ this.skipToMain(); return; }
    if (onb.kind === 'partial'){ this.partialPrompt(); return; }
    const cmd = onb.cmd || parseRobotCommand(t);
    this.open = false; this.dismissed = true; this.phase = 'done';
    const ov = $('#welcomeOverlay'); if (ov) ov.hidden = true;
    document.body.classList.remove('welcome-open');
    autoListenArmed = false;
    if (SpeechRec){ robotListenOn = true; const sw = $('#swRobotListen'); if (sw) sw.checked = true; }
    try { setRobotMood('idle'); } catch(e){}
    robotVoiceTurn = true;
    try { executeRobotCommand(cmd, 'welcome'); } finally { robotVoiceTurn = false; }
    try { syncRobotListen(); } catch(e){}
  },

  pickExec(){
    if (!this.open) return;
    this.stopSR();
    try { TTS.cancel(); } catch(e){}
    try { if (typeof SmartBarge !== 'undefined') SmartBarge.disarm(); } catch(e){}
    this.open = false; this.dismissed = true; this.phase = 'done';
    const ov = $('#welcomeOverlay'); if (ov) ov.hidden = true;
    document.body.classList.remove('welcome-open');
    autoListenArmed = false;
    if (SpeechRec && !robotListenOn){ robotListenOn = true; const sw = $('#swRobotListen'); if (sw) sw.checked = true; }
    try { setRobotMood('idle'); } catch(e){}
    startExecTrack(execLk(interviewLang), 'core');
  },

  /* v1.4.13 — “바로 넘어가·건너뛰어·인사 그만” → 웰컴 TTS·오버레이 즉시 닫고 메인(직무 선택)으로 */
  skipToMain(){
    this.stopSR();
    clearTimeout(this.timer); this.timer = null;
    try { TTS.cancel(); } catch(e){}
    try { if (typeof SmartBarge !== 'undefined') SmartBarge.disarm(); } catch(e){}
    this.open = false; this.dismissed = true; this.phase = 'done';
    const ov = $('#welcomeOverlay'); if (ov) ov.hidden = true;
    document.body.classList.remove('welcome-open');
    this.setLive('');
    autoListenArmed = false;
    resetWelcomeState();
    try { setRobotMood('idle'); } catch(e){}
    toast('바로 직무 선택으로 넘어갈게요 — ' + PARTIAL_PROMPT_TEXT);
    try { if (typeof Intro !== 'undefined') Intro.scrollToStart(); } catch(e){}
    if (SpeechRec && !robotListenOn){ robotListenOn = true; const sw = $('#swRobotListen'); if (sw) sw.checked = true; }
    try { syncRobotListen(); } catch(e){}
  },

  /* v1.4.13 — 앞말이 잘린 부분 발화: 긴 TTS 없이 토스트만 띄우고 조용히 계속 듣는다 */
  partialPrompt(){
    if (!this.open || this.dismissed) return;
    toast(PARTIAL_PROMPT_TEXT);
    try { TTS.cancel(); } catch(e){}
    const msg = $('#welcomeMsg'); if (msg) msg.textContent = '어떤 직무로 시작할까요? 예: “마케팅 면접”이라고 말씀해 주세요.';
    this.setLive('');
    this.setStatus('🎙️ 계속 듣고 있어요 — ' + PARTIAL_PROMPT_TEXT);
    this.listen();
  },

  /* v1.6.2 — 면접실 진입 · 탭 이동 · 어떤 오버레이가 열릴 때: 파란 피키 인트로/온보딩 모달을 무조건 즉시 닫고
     이 세션에서는 다시 자동으로 뜨지 않게 잠근다 (면접실·모달 겹침 0 · 이중 대화창 0). */
  suppress(){
    this.suppressed = true;
    this.stopSR();
    clearTimeout(this.timer); this.timer = null;
    clearTimeout(this.restartTimer); this.restartTimer = null;
    try { TTS.cancel(); } catch(e){}
    try { if (typeof SmartBarge !== 'undefined' && (SmartBarge.active || SmartBarge.starting)) SmartBarge.disarm(); } catch(e){}
    this.open = false; this.dismissed = true; this.phase = 'done';
    const ov = $('#welcomeOverlay'); if (ov) ov.hidden = true;
    document.body.classList.remove('welcome-open');
    this.setLive('');
    autoListenArmed = false;
    try { setRobotMood('idle'); } catch(e){}
    try { resetWelcomeState(); } catch(e){}
    try { if (typeof MicLock !== 'undefined') MicLock.release('welcome'); } catch(e){}
  },

  /* 테스트 · 건너뛰기용: 환영 오버레이를 조용히 닫는다 (arm=true 면 기존 첫 탭처럼 ‘항상 듣기’ ON) */
  skip(arm){
    this.stopSR();
    try { TTS.cancel(); } catch(e){}
    try { if (typeof SmartBarge !== 'undefined' && (SmartBarge.active || SmartBarge.starting)) SmartBarge.disarm(); } catch(e){}
    clearTimeout(this.timer); this.timer = null;
    this.open = false; this.dismissed = true; this.phase = 'done';
    const ov = $('#welcomeOverlay'); if (ov) ov.hidden = true;
    document.body.classList.remove('welcome-open');
    try { setRobotMood('idle'); } catch(e){}
    if (arm && SpeechRec && !robotListenOn){
      autoListenArmed = false;
      try { setRobotListen(true); } catch(e){}
    }
  }
};

/* ══════════ v1.4.13 — 인라인 브랜드 스테이지 (피키(PICKY) 단독 5초 클립 1종 고정 · 다시 보기)
   · v1.4.12 의 전면 고정(fixed) 오버레이·자동재생 영상·건너뛰기 버튼 조합이 모바일 광고 차단기에
     전면 동영상 광고로 오인되던 문제를 해결: 홈 본문 최상단의 인라인 카드(#brandStage)에서 재생한다.
   · v1.4.14 — 페이지에 들어갈 때마다(첫 방문·재방문·새로고침 구분 없이 항상) 오프닝 카드를 먼저 펼침
   · v1.4.16 — 첫 터치 전 소리 자동재생 차단 정책을 가장 자연스럽게 해결:
     · 진입 시에는 영상이 (무음으로도) 자동 재생되지 않는다.
       포스터(첫 프레임 assets/picky-poster.jpg) + 중앙 “▶ 탭하여 피키 영상 보기” 카드로 대기한다.
     · 화면 아무 곳(#brandStage 영역 포함)을 한 번 탭/클릭하면 그 사용자 제스처 안에서 muted=false —
       소리까지 100% 켜진 피키 오프닝 영상을 즉시 재생한다.
     · 재생 중·완료 후에도 우측 상단 ‘접기 ✕’ 와 하단 ‘바로 면접 시작하기 →’ 유지.
       소리 토글 버튼(🔇 소리 켜기)은 두지 않는다(심플).
     · 영상 상단에 구워진 “PICK · 면접픽” 워터마크와 겹치던 HTML “MYEONJEOP PICK” 오버레이는 제거. */
const INTRO_CLIP = { key: 'picky', src: 'assets/intro-picky.mp4', poster: 'assets/picky-poster.jpg', label: '피키(PICKY) 단독' };
/* v1.5 — 15초 원본 피키 오프닝 옵션 (선택형 · 메인 흐름은 기존 5초 클립 그대로) */
const INTRO_CLIP_LONG = { key: 'picky15', src: 'assets/intro-picky-15s.mp4', poster: 'assets/picky-poster.jpg', label: '피키(PICKY) 15초 원본' };
const INTRO_KEY_SEEN = 'mp_intro_seen';
/* v1.4.16 — 오프닝은 반드시 실제 <video> ended(재생 완료)까지 끝까지 재생한다(중간 강제 컷 금지).
   재생 실패·무한 멈춤 방지를 위한 안전 타임아웃만 영상 실제 길이(duration) + 여유(5초 클립 → 12초 이상)로 둔다. */
const INTRO_WATCHDOG_MIN_MS = 12000;
const INTRO_WATCHDOG_MARGIN_MS = 7000;

const Intro = {
  open: false, reason: '', deferredWelcome: false, playAttempts: 0, playFails: 0, closeTimer: null,
  playSeq: 0, poster: false, gestureBound: false, _gestureHandler: null, _lastGestureAt: 0,
  watchdogTimer: null, watchdogMs: 0, watchdogAt: 0, lastCloseWhy: '',

  isOpen(){ return !!this.open; },
  seen(){ return LS.get(INTRO_KEY_SEEN) === '1'; },

  /* 페이지에 들어갈 때마다 항상 인라인 스테이지를 펼쳐 피키 오프닝 카드를 먼저 보여준다 */
  openOnLoad(){
    return this.show('load');
  },

  show(reason, clipOverride){
    const stage = $('#brandStage'); if (!stage) return false;
    const v = $('#brandVideo'); if (!v) return false;
    const clip = clipOverride || INTRO_CLIP;
    clearTimeout(this.closeTimer); this.closeTimer = null;
    this.clearWatchdog();
    this.clearGesture();
    this.playSeq++;
    this.lastCloseWhy = '';
    this.reason = reason || 'replay';
    this.deferredWelcome = (this.reason === 'load');
    this.open = true;
    stage.hidden = false;
    stage.classList.remove('is-collapsing');
    stage.dataset.clip = clip.key;
    /* 스테이지가 펼쳐진 동안 환영 음성 오버레이·웰컴 TTS 가 겹쳐 울리지 않게 정리 */
    try { if (typeof Welcome !== 'undefined' && Welcome.isOpen()) Welcome.skip(false); } catch(e){}
    try { if (typeof TTS !== 'undefined') TTS.cancel(); } catch(e){}
    try { if (typeof SmartBarge !== 'undefined' && (SmartBarge.active || SmartBarge.starting)) SmartBarge.disarm(); } catch(e){}
    try { v.pause(); } catch(e){}
    if (v.getAttribute('src') !== clip.src) v.src = clip.src;
    try { v.poster = clip.poster; } catch(e){}
    try { v.currentTime = 0; } catch(e){}
    try { v.muted = true; } catch(e){}
    try { v.load(); } catch(e){}
    /* 다시 보기일 때만 그 자리로 부드럽게 스크롤(상단 고정 헤더에 가리지 않게 scroll-margin-top).
       페이지 진입 로드는 새로고침 뒤 브라우저가 이전 스크롤을 복원해 스테이지가 화면 밖으로 밀리지 않도록
       스크롤 복원을 끄고 맨 위(스테이지 첫 화면)로 올린다 */
    if (this.reason === 'replay'){ try { if (stage.scrollIntoView) stage.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch(e){} }
    else {
      try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch(e){}
      try { if (window.scrollY > 0) window.scrollTo(0, 0); } catch(e){}
      try { window.addEventListener('load', () => { if (this.open && this.reason === 'load') { try { window.scrollTo(0, 0); } catch(e){} } }, { once: true }); } catch(e){}
    }
    if (this.reason === 'replay'){
      /* ‘🎬 오프닝’ 버튼 클릭으로 열기 → 사용자 제스처 안이므로 즉시 소리 켜진 재생 */
      this.poster = false;
      this.setPlayHint(false);
      this.playWithSound();
    } else {
      /* 페이지 진입: 무음 자동재생도 하지 않고 포스터 + “▶ 탭하여 피키 영상 보기” 로 대기 */
      this.poster = true;
      this.setPlayHint(true);
      this.bindGesture();
    }
    return true;
  },

  /* v1.4.16 — 포스터 상태에서 첫 탭/클릭(화면 아무 곳 · #brandStage 포함) → 소리 100% 켜진 재생.
     ‘접기 ✕’·‘바로 면접 시작하기 →’ 버튼은 각자 동작(닫기)에 맡긴다. */
  bindGesture(){
    if (this.gestureBound || !this.open) return;
    const handler = (e) => {
      const t = e.target && e.target.closest ? e.target.closest('#brandCollapseBtn, #brandStartBtn') : null;
      if (t) return;
      /* pointerdown → touchstart → click 가 같은 탭에서 연달아 오므로 한 번만 재생 시도 */
      if (Date.now() - (this._lastGestureAt || 0) < 350) return;
      this._lastGestureAt = Date.now();
      this.playWithSound();
    };
    this._gestureHandler = handler;
    this.gestureBound = true;
    try {
      document.addEventListener('pointerdown', handler, true);
      document.addEventListener('touchstart', handler, true);
      document.addEventListener('click', handler, true);
    } catch(e){}
  },

  clearGesture(){
    const handler = this._gestureHandler;
    if (handler){
      try {
        document.removeEventListener('pointerdown', handler, true);
        document.removeEventListener('touchstart', handler, true);
        document.removeEventListener('click', handler, true);
      } catch(e){}
    }
    this._gestureHandler = null;
    this.gestureBound = false;
  },

  /* 사용자 제스처 안에서 소리 켜진 상태(muted=false)로 재생 시작 */
  playWithSound(){
    if (!this.open) return;
    const v = $('#brandVideo'); if (!v) return;
    this.clearGesture();
    this.poster = false;
    this.setPlayHint(false);
    try { v.muted = false; } catch(e){}
    try { v.currentTime = 0; } catch(e){}
    this.tryPlay();
  },

  /* 재생 시도. 실패(정책·디코딩 등)하면 포스터+안내로 되돌리고 다음 탭을 기다린다 */
  tryPlay(){
    const v = $('#brandVideo'); if (!v) return;
    const seq = this.playSeq;
    this.playAttempts++;
    let pr = null;
    try { pr = v.play(); } catch(e){ pr = null; }
    if (pr && typeof pr.then === 'function'){
      pr.then(() => {
        if (seq !== this.playSeq) return;
        this.setPlayHint(false);
        /* v1.4.16 — 재생이 실제로 시작됐으니 ‘영상 길이 + 여유(≥12초)’ 안전 타임아웃만 무장한다.
           그 전에는 어떤 고정 타이머로도 접지 않고 실제 ended(또는 사용자의 접기/시작 버튼)까지만 기다린다. */
        this.armWatchdog();
      }).catch(() => {
        if (seq !== this.playSeq) return;
        this.playFails++;
        this.clearWatchdog();
        this.poster = true;
        this.setPlayHint(true);
        this.bindGesture();
      });
    }
  },

  /* v1.4.16 — 안전 타임아웃(영상 실제 길이 + 여유, 최소 12초). 정상 재생은 ended 로 먼저 닫히고,
     이 타이머는 ended 가 끝내 오지 않는 무한 멈춤·정지 상황에서만 마지막 수단으로 동작한다. */
  armWatchdog(msOverride){
    this.clearWatchdog();
    if (!this.open || this.poster) return;
    const v = $('#brandVideo'); if (!v) return;
    const dur = (isFinite(v.duration) && v.duration > 0) ? v.duration : ((v.getAttribute('src') === INTRO_CLIP_LONG.src) ? 15 : 5);
    const remain = Math.max(0, dur - (v.currentTime || 0));
    const auto = Math.max(INTRO_WATCHDOG_MIN_MS, Math.ceil(remain * 1000) + INTRO_WATCHDOG_MARGIN_MS);
    const ms = (typeof msOverride === 'number' && msOverride > 0) ? msOverride : auto;
    this.watchdogMs = ms;
    this.watchdogAt = Date.now() + ms;
    this.watchdogTimer = setTimeout(() => {
      this.watchdogTimer = null;
      if (!this.open || this.poster) return;
      const vv = $('#brandVideo');
      this.close((vv && vv.ended) ? 'ended' : 'watchdog');
    }, ms);
  },

  clearWatchdog(){
    clearTimeout(this.watchdogTimer); this.watchdogTimer = null;
    this.watchdogMs = 0; this.watchdogAt = 0;
  },

  setPlayHint(on){ const b = $('#brandPlayBtn'); if (b) b.hidden = !on; },

  tapPlay(){
    if (!this.open || !this.poster) return;
    this.playWithSound();
  },

  /* 스테이지 접기 — mp_intro_seen 기록 저장 후 부드럽게 접어 메인 히어로가 바로 보이게 */
  close(reason){
    if (!this.open) return;
    const why = reason || 'collapse';
    this.clearWatchdog();
    this.lastCloseWhy = why;
    this.clearGesture();
    this.playSeq++;
    const v = $('#brandVideo'); if (v){ try { v.pause(); } catch(e){} }
    const stage = $('#brandStage');
    LS.set(INTRO_KEY_SEEN, '1');
    const wasLoad = this.deferredWelcome;
    this.open = false;
    this.deferredWelcome = false;
    this.poster = false;
    this.setPlayHint(false);
    const finish = () => {
      if (this.open) return; /* 그 사이 다시 펼쳐졌으면 접지 않는다 */
      if (stage){ stage.hidden = true; stage.classList.remove('is-collapsing'); }
      this.closeTimer = null;
      if (why === 'start'){
        /* “바로 면접 시작하기 →” — 환영 대화를 건너뛰고 바로 직무 선택(메인 화면)으로 */
        this.scrollToStart();
        try { if (typeof Welcome !== 'undefined' && Welcome.isOpen()) Welcome.skip(false); } catch(e){}
        return;
      }
      /* 페이지 진입에서 스테이지가 끝나거나 접히면 기존 환영 인사(웰컴 TTS) 흐름을 이어서 시작 */
      if (wasLoad){
        try { if (typeof Welcome !== 'undefined' && !Welcome.isOpen()) Welcome.start(); } catch(e){}
      }
    };
    if (stage){
      stage.classList.add('is-collapsing');
      clearTimeout(this.closeTimer);
      this.closeTimer = setTimeout(finish, 240);
    } else finish();
  },

  scrollToStart(){
    try {
      const sec = document.getElementById('qsTitle') || document.getElementById('jobCats');
      if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch(e){}
  },

  replay(){ return this.show('replay'); },
  /* v1.5 — 15초 원본 오프닝 보기 (사용자 클릭 제스처 안에서 항상 소리 켜짐) */
  playLong(){ return this.show('replay', INTRO_CLIP_LONG); }
};

function bindIntro(){
  const stage = $('#brandStage');
  if (stage){
    stage.addEventListener('click', e => {
      if (e.target.closest('#brandCollapseBtn')){ e.stopPropagation(); Intro.close('collapse'); return; }
      if (e.target.closest('#brandStartBtn')){ e.stopPropagation(); Intro.close('start'); return; }
      if (e.target.closest('#brandPlayBtn')){ e.stopPropagation(); Intro.tapPlay(); return; }
      /* v1.4.16 — 포스터 상태에서 스테이지 영역 아무 곳 탭 → 소리 켜진 재생 (문서 capture 리스너가 먼저 처리) */
      if (Intro.poster && Date.now() - (Intro._lastGestureAt || 0) >= 350) Intro.playWithSound();
    });
  }
  const v = $('#brandVideo');
  if (v){
    /* v1.4.16 — 영상은 실제 ended(재생 완료)까지만 닫는다. ended 전에 닫히는 고정 타이머는 없다(안전 타임아웃만). */
    v.addEventListener('ended', () => { if (Intro.isOpen()){ Intro.clearWatchdog(); Intro.close('ended'); } });
    v.addEventListener('playing', () => { Intro.setPlayHint(false); if (Intro.isOpen()) Intro.armWatchdog(); });
  }
  const rb = $('#btnIntroReplay');
  if (rb) rb.addEventListener('click', e => { e.preventDefault(); Intro.replay(); });
  const lb = $('#btnIntroLong');
  if (lb) lb.addEventListener('click', e => { e.preventDefault(); Intro.playLong(); });
  document.addEventListener('keydown', e => {
    if (!Intro.isOpen()) return;
    if (e.key === 'Escape'){ e.preventDefault(); Intro.close('collapse'); }
    if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); if (Intro.poster){ Intro.playWithSound(); } }
  });
}

function bindWelcome(){
  const ov = $('#welcomeOverlay'); if (!ov) return;
  ov.addEventListener('click', e => {
    if (e.target.closest('#welcomeExecBtn')){ e.stopPropagation(); Welcome.pickExec(); return; }
    if (e.target.closest('#welcomeSkipBtn')){ e.stopPropagation(); Welcome.skip(false); return; }
    Welcome.onTap();
  });
  document.addEventListener('keydown', e => {
    if (!Welcome.isOpen()) return;
    if (e.key === 'Enter' || e.key === ' '){ Welcome.onTap(); }
  });
}

/* v1.6.2 — 탭이 백그라운드로 가면 홍보 영상·오디오를 즉시 멈춘다(뒤에서 소리·영상이 계속 돌지 않게) */
try {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden){ try { stopPromoVideos('hidden'); } catch(e){} }
  });
} catch(e){}

(function setupV14(){
  bindExecHero();
  bindExecSheet();
  bindWelcome();
  bindIntro();
})();


init();

})();