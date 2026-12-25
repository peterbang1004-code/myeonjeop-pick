# 면접픽 (MYEONJEOP PICK) — 독립 웹앱 v1.6.2

### v1.6.2 (2026-12-25) — 상시 동반자 피키(로봇) · 단일 마이크 오디오 락 · 지능형 경청/명령 분기 · 화면 겹침·‘요’ 직무명 박멸 · 옆자리 AI 코치 자동 낭독·말로 묻기·AI 타임아웃 재시도 · 홍보 영상 즉시 정지
> 상태: 프론트 핫픽스(`app.js`·`live.js`·`index.html`·`styles.css`·`sw.js`) · Worker 소스는 `LIVE_COACH_TIMEOUT_MS 4500→9000` 로 상향해 두었으나 **재배포 전**(현재 배포본 v1.1.0 은 4.5초 타임아웃 → 프론트가 504 를 받으면 새 `turn_id` 로 1회 자동 재시도).
- **피키 상시 노출 + 겹침 0**: v1.6.1 의 `body.in-room .robot-dock{display:none}` 제거 → 면접실·리포트·홈 모든 화면에서 피키(52px)가 우측 하단에 항상 보인다. 면접실은 `body.in-room #aiRoom{padding-right:60px}` 로 오른쪽 60px 전용 여백을 비워 입력창·🎤버튼·제출 버튼·코칭 칩과 박스 겹침 0, 말풍선은 `position:absolute` + `pointer-events:none`(클릭 가로채기 0).
- **파란 피키 인트로 모달 단일 상태 가드**: `Welcome.suppressed` + `Welcome.suppress()` — 면접실 진입(`showAIView`), 탭 이동(`switchTab`), 어떤 오버레이(`openOverlay`)에서도 즉시 닫고 다시 자동으로 뜨지 않는다(면접실 위 겹침 0).
- **단일 마이크 오디오 락(`MicLock`)**: `SpeechRecognition`/마이크 점유는 앱 전체에서 항상 1개만. owner = `room`(답변)·`welcome`·`robot`(상시 피키 명령 듣기)·`oneshot`(피키 1회 듣기)·`coach`(옆자리 코치). 면접실에서도 답변 마이크가 아닐 때는 상시 피키가 명령을 듣는다(“명령 대기”).
- **지능형 경청/명령 분기(`classifyRoomUtterance`)**: 길이(공백 제외 15자 미만) · 호출어(`피키야·코치야`) · 강한 명령 키워드 · 답변 신호를 조합. **답변 발화 중에는 끼어들지 않고(채점 0 · TTS 0 · 다음 질문 0) 조용히 받아적기만** — 피키 배지 “답변 경청”, 말풍선 “듣고 있어요 (답변 중)”. 답변 중이라도 “다음 질문·모범답안·모범다다·코칭 부탁·어떻게 말해·그만·멈춰·잠깐·피키야”는 채점 0건으로 정확 실행. 불확실하면 명령으로 가로채지 않는다.
- **‘요’ 직무명 박멸**: `isValidJobName`/`sanitizeJobName` — 1~2글자 가짜 직무명(요·아·어·음·그·네·예…) 차단, `dynamicJobFromText`·`cleanJobLabel`·`startInterview`·`doRobotStart` 적용. fallback **“핵심 직무”**. 고정 대학생 템플릿(“동아리 총무 120명”) 제거 · 이력서가 있으면 live Worker `/api/model-answer` 우선 교체.
- **옆자리 AI 코치(`#ovLiveCoach`)**: 코치 답변이 오면 **버튼 없이 자동 TTS 낭독** · 상단 주황 `🔊 듣기 멈춤` 바를 **한 번 톡** / 말풍선 탭 / `×` / 음성 “그만·멈춰” 로 즉시 정지 · `🎤 말로 묻기`(단일 마이크 락 `coach`, 말하면 `mode:'ask'` 로 바로 되묻기) · 모달을 닫으면 TTS·코치 마이크 즉시 정지 + 락 반납.
- **AI 코치 폴백 버그 수정**: 라이브 실측 결과 `/api/live-coach` 가 **504 TIMEOUT**(Worker 4.5초 타임아웃)으로 떨어져 로컬 규칙 코치(703ms)로 폴백되던 것이 원인. 클라이언트 타임아웃 12초 + 타임아웃·5xx·네트워크면 **새 `turn_id` 로 1회 자동 재시도** → Gemini 답변·하단 `✨ Google Gemini 3.5 Flash Lite` 표기. 두 번 다 실패하면 “AI로 다시 시도” 칩 + 안내 문구, **배지도 정직하게 로컬**(AI 연결 배지 + 로컬 답변 불일치 0).
- **홍보 영상 즉시 정지(`stopPromoVideos`)**: 피키 오프닝 `<video>` 재생 중 탭 이동·면접실/리포트/모달 전환·`visibilitychange`(백그라운드) 시 즉시 `pause()` + `muted=true` + `currentTime=0`.
- **버전/캐시**: 헤더 배지 **v1.6.2** · `MO`/`V15`/`PICK_LIVE` `VERSION 1.6.2` · `sw.js` 캐시 `myeonjeop-pick-web-v1.6.2`(v1.6.1 정리) · worker core `VERSION 1.6` 그대로.
- **테스트**: `tests/verify_v162.py` **51/51 PASS** · `verify_v161.py` 45/45(옛 v1.6.1 충돌 5항목만 v1.6.2 로 갱신) · `verify_v16.py` 56/56 · `verify_v153.py` 54/54 · `verify_v152.py` 57/57 · `verify_v15.py` 161/161 · `verify_v151.py` 32/32 PASS.

### v1.6.1 (2026-12-25) — 40초 태블릿 실사용 영상에서 잡힌 UX 버그 4건 핫픽스 · 면접실 단일 마이크 통합 · “AI 비서가 내 말을 듣고 정확하게 실행” 엄격 가드 5종 · 마감 2건
> 상태: 프론트 핫픽스(`app.js`·`live.js`·`index.html`·`styles.css`·`sw.js`) · Worker 재배포 없음(재사용 v1.1.0).
- **[버그1] 이중 마이크 충돌 → 단일 마이크 통합**: 면접실(`body.in-room`)에서는 플로팅 부엉이(피키 · `#robotDock`)를 자동 숨김(`display:none`)하고, 면접실 진입 시(`showAIView('room')`) 부엉이 one-shot·백그라운드 SR·듣기 말풍선을 즉시 끈다. 답변 마이크(`Rec.start`, `#btnMic “누르고 말하기”`)가 켜지면 부엉이 one-shot/SR 을 먼저 내린다. 제출 버튼 옆 자리 비우기(`padding-right:78px`)도 제거 → **클릭 방해 0 · 음성 가로채기 0**. 부엉이 one-shot 이 면접실에서 “다음”을 들어도 `roomnext`→`skipRoomQuestion()` 으로 실제 다음 질문으로 넘김.
- **[버그2] 음성 명령·오타 채점 방지**: `ANSWER_INTENT_MODEL_RE` 에 음성 오타 **모범다·모범다다·모범답·모험다·모험답·모버답·모법답·예시 답** 추가. `ROOM_SAMPLE_KW_RE`/`ROOM_SAMPLE_CORE_RE` 와 면접방 조기 규칙에도 추가 → “부탁합니다 모범다다 다음 다음 질문”도 36점 채점 없이 모범답안으로.
- **[버그3] `extractCompany` 엄격 필터**: 의문·청유·구어체 어미(`줄래·해줘·할래·부탁·아직·등록/등록증·코칭·다시·어디…`) 토큰 제외 + **두 어절 이상 남으면 문장형 입력으로 보고 null**. `dynamicJobFromText` 도 동일(2어절 이상·요청 어미 금지). “아직 등록증 줄래 신입 공채 면접” → company 없음 · job 신입 공채 → 리포트 제목·질문에 “아직 등록증 줄래” 오염 0.
- **[버그4] “면접 코칭” → AI 1:1 옆자리 코치(피키)**: 면접 중·리포트 화면에서 “코칭·면접 코칭·코칭 부탁·도와줘·어떻게 말해·팁·어떨까”는 **03 사람 예약 탭으로 보내지 않고** `#ovLiveCoach` AI 옆자리 코치를 바로 연다(`routeCoachingCommand` → `openAiSideCoach` → `/api/live-coach mode:'ask'`, 채점 0). **03 면접관·코칭 탭은 “사람 면접관·현직자 예약·면접관 예약·코칭 예약·코칭 탭/화면”처럼 명확히 말할 때만**(`COACH_TAB_EXPLICIT_RE`/`COACH_TAB_STRONG_RE`). 홈 화면 은 기존대로 03 탭 안내.
- **[가드1] 말 안 하면/그만 → 즉시 멈춤**: 면접실 음성 “그만·멈춰·스톱·잠깐·쉬자” → `Flow.quietPause()` — 마이크 즉시 종료 + **조용히 대기**(flow paused · TTS 없음 · 채점 0 · 다음 질문 0 · 면접 종료 아님). 무음/빈 입력 → 마이크 즉시 종료 + 조용히 기다리기(자동 재청취 루프 제거 · “들리지 않았어요” 반복 없음). 면접을 끝내는 “그만하고 싶어·종료·중단”과 직접 입력 “그만”은 기존대로 면접 종료. 조용히 멈춘 뒤 “계속·이어서·재개” 또는 🎤 탭으로 바로 재개.
- **[가드2] 다음 → 즉시 다음 질문**: “다음·다음 질문·넘어가·패스·스킵·건너뛰기”(직접 입력·음성 공통) → 채점 0 · `skipRoomQuestion()` 즉시 전환. “부탁합니다 다음 다음 질문”처럼 앞말·반복이 붙어도 `isLooseNextCommand` 로 잡는다.
- **[가드3] 코칭 부탁 → AI 옆자리 코치**: 위 버그4와 동일 — 채점 0 · 03 오이동 0 · 코치 바로 응답.
- **[가드4] 모범답안 → 즉시 모범답안**: “모범답안·모범다·모범다다·모험답·예시 답” → 채점 0 · 이력서 밀착 모범답안(`/api/model-answer`).
- **[가드5] 짧은 발화·잡담·명령어 채점 절대 금지**: `ANSWER_MIN_ANSWER_CHARS = 15`(공백 제외 15자 미만) 또는 명령 키워드(`다음·코칭·모범·그만·잠깐·등록·질문·부탁`) 포함 짧은 발화(≤30자, 답변 신호 없음)는 절대 점수를 매기지 않고 **“방금 말씀하신 게 다음 질문/코칭/모범답안 요청이신가요? 아니면 실제 답변으로 계속 말씀해 주세요!”** 로 친절히 확인(`clarify`)하거나 해당 명령을 즉시 실행.
- **마감 2건**: English 모드에서 구독 배지 `🔒 Subscriber only` 로 전환(`renderDiffLang` → `.rdc-lock`) · 언어 토글 국기 이모지 제거(“한국어” / “English” 텍스트 배지).
- **버전/캐시**: 헤더 배지 **v1.6.1** · `MO`/`V15`/`PICK_LIVE` `VERSION 1.6.1` · `sw.js` 캐시 `myeonjeop-pick-web-v1.6.1`(v1.6 정리) · worker core `VERSION 1.6` 그대로(재배포 없음).
- **테스트**: `tests/verify_v161.py` **45/45 PASS** · `verify_v16.py` 56/56 · `verify_v153.py` 54/54 · `verify_v152.py` 57/57 · `verify_v15.py` 161/161 · `verify_v151.py` 32/32 PASS.

### v1.6 (2026-12-25) — 피터방(Peter Bang) 임원·경력직 면접 가이드 KR·EN 통합 · 난이도 4단계(초급3/중급5/고급10/심화 무제한 꼬리·최대 30분) · 이력서 100% 밀착 모범답안 · 4갈래 의도 라우터 · 멀티턴 코칭
> 상태: 라이브 반영 · Worker **v1.1.0** 재배포(deployment `c0567b8269274770aded6333dedfcab8`, `GEMINI_API_KEY` 시크릿 유지) · `meta[name="pick-ai-router-base"]` = `https://pick-ai-router.peterbang1004.workers.dev`.
- **피터방 가이드 내장(Worker `prompts.js` · KR/EN)**: 역량·동기·적합성 / STAR / 핵심 질문 13개 / 심화 30개 / 임원 4축(Business·Strategy·People·Execution) / 합류 후 90일 가설(0–30·31–60·61–90일) / 최종 체크리스트 10개.
- **난이도 4단계 선택 UI (`#rhDifficulty` · `"면접 시작합니다! 난이도를 선택해 주세요"`)**: 🟢 초급(3문항 — ① 전체 커리어 요약 ② 핵심 성공 업적 STAR ③ 3·5·10년 비전) · 🟡 중급(5 = 3대 기본 + 핵심 13 중 2) · 🟠 고급(10 = 3대 기본 + 심화 30·임원 4축 7) · 🔴 심화(무제한 꼬리 질문 + 90일 가설, 1회 최대 30분). 첫 3문항은 모든 난이도에서 **3대 기본 뼈대 고정**이며 이력서의 실제 회사·직책·수치에 밀착한다.
- **🔒 구독 회원 전용 정책 + 1줄 스위치**: 고급·심화 카드에 `🔒 구독 회원 전용` 배지 · `"3월 정식 오픈 시 구독 회원 전용 · 1회 최대 30분"` 안내 · `#ovSubLock` 모달. `live.js` 의 `SUBSCRIBER_ONLY_TIERS = { advanced: false, deep: false }`(현재 무료 베타 체험) → 3월 유료화 시 `true` 1줄로 잠김.
- **심화(deep) 30분 세션 제한**: 룸 상단 `⏱ 심화 남은 시간 30:00 → 00:00` · 5분 전 토스트 `"심화 면접이 5분 남았어요. 핵심 포인트를 정리해 보세요!"` · 00:00 시 꼬리질문 중단 + `"30분 심화 면접이 마무리됐어요! 수고하셨습니다."` + 요약·종료.
- **질문 더 생성하기 · 언어 토글**: `➕ 질문 더 생성하기`(exclude 로 중복 제외 · 같은 난이도) · `한국어 / English` 토글 · 영문 이력서 첨부 시 자동 감지(`"영문 이력서로 보여요 — English로 자동 전환했어요"`) → 완전히 동일한 3대 뼈대·4단계 패턴을 영어로 생성.
- **이력서 100% 밀착 모범답안 (`POST /api/model-answer`)**: `모범답안` 버튼/`"모범답안 알려줘"` → 이력서에 적힌 실제 경력·수치만 근거로 `answer·strategy·cautions·key_points` 생성(없는 수치·회사명·직함 날조 금지 프롬프트 + 이력서 트랙은 일반 템플릿 미사용). 실패 시에만 로컬 폴백. `"그 부분" 부분은…` 어색한 템플릿 문구 제거.
- **제출 전 4갈래 의도 라우터(점수 오판 0)**: `model_answer`(모범답안·모험답·모범 담·100점·sample answer 등) · `ask`(코칭해 줘·어떨까·강조·도와·? 등 → `/api/live-coach` mode:'ask' + 최근 4~6턴 history) · `switch`(다른 거 할래·난이도 바꿔·다음·건너뛰·그만·stop 등) · `answer`(실제 답변만 채점).
- **멀티턴 코칭**: `/api/live-coach` 요청에 `history` 최근 6턴(`MAX_HISTORY_ITEMS: 6`) 전달 · `mode:'ask'` 전용 프롬프트.
- **UI 수정**: 긴 파일명(`VenturePeople_PeterBang_Profile_202612(3).pdf`) 줄바꿈(`#rhFileBadge`·`#rhUploadStatus` `overflow-wrap:anywhere; word-break:break-word`).
- **API 확장**: `POST /api/resume-questions` — `difficulty`(beginner|intermediate|advanced|deep) · `lang`(ko|en) · `count`(3|5|10) · `exclude[]` · `last_answer`+`current_question` · `follow_up` · 응답 `questions[].type`. Gemini 503 자동 1회 재시도(350ms).
- **버전/캐시**: 헤더 배지 **v1.6** · `MO`/`V15`/`PICK_LIVE`/worker core `VERSION 1.6` · Worker `VERSION 1.1.0` · `sw.js` 캐시 `myeonjeop-pick-web-v1.6`(v1.5.3 정리).
- **테스트**: `tests/verify_v16.py` **56/56 PASS** · `verify_v153.py` 54/54 · `verify_v152.py` 57/57 · `verify_v15.py` 161/161 · `verify_v151.py` 32/32 · `verify_web.py` 회귀 PASS · `workers/pick-ai-router/test/unit.mjs` 66/66.

### v1.5.3 (2026-12-25) — 이력서 파일 첨부(PDF·Word·TXT·MD) + 모바일 UI 수정 + 안드로이드 STT 중복 누적 수정 + 코칭 질문/답변 분리 + 직무명 정리 + 라이브 PICK AI Router 연결
> 상태: 라이브 반영 · `meta[name="pick-ai-router-base"]` = `https://pick-ai-router.peterbang1004.workers.dev` (실시간 Gemini 3.5 Flash Lite 연결, 미연결·429·503 시 로컬 규칙 폴백).
- **이력서 파일 첨부 (`#resumeHero`)**: `#rhDropZone`(드래그 앤 드롭 + 탭 선택) · `#rhResumeFile`(accept `.pdf,.docx,.txt,.md` + MIME) · `#rhFileBadge`(파일명·형식·쪽·글자 수·마스킹 건수) · **`× 파일 빼기`**. PDF는 `vendor/pdf.min.js`(pdf.js), Word `.docx`는 `vendor/mammoth.browser.min.js`(실패 시 내장 ZIP 파서), TXT/MD는 `File.text()`로 **기기 안에서만** 텍스트 추출 → 기존 PII 자동 마스킹(`V15.maskPII`) → 입력칸 반영(사용자 확인·편집 가능). 5MB·40쪽 제한, 구형 `.doc` 안내, 스캔 이미지 PDF(추출 0자) 안내, 원본 파일 서버 미전송.
- **모바일 UI 수정**: ① 이력서 라벨 괄호 안내 `.rh-label .opt` 저대비 → `#FFF3E8`(실측 WCAG 대비 15.8:1) ② CTA `🎯 이력서 맞춤 질문 받기 →` 한 줄 고정(`.rh-cta` nowrap · 15.5px · 360px 이하 14px).
- **안드로이드 STT 중복 누적 수정**: `appendDedupeText`(누적형 final → 최신 문장 교체 · 포함/중복 final 무시 · 끝·앞 겹침 한 번만) · `interimRemainder` · `Rec._onSRResult` 전체 `results` 재조합 · Welcome final 도 `mergeStreamText(finalPartsW)`.
- **코칭 질문 vs 면접 답변 분리**: 제출 전 `isCoachingAsk` 분류 → “이렇게 말하면 될까?”·“어디를 강조할까?”·“도와줄 수 있어?” 같은 코칭 질문은 **채점·다음 질문 이동 없이** 1:1 옆자리 코치(피키)로 바로 응답(현재 질문·단계 유지). 로컬 `buildCoachAsk`(① 질문 핵심 ② 강조·방향 조언 ③ 추천 문장 예시 ④ 다시 답하기) + Router `/api/live-coach` `mode:'ask'`(프롬프트 askBlock). 옆자리 코치 칩 `.lc-quick` `flex-wrap: wrap`으로 390px에서 4개 모두 보임.
- **직무명 구어체 정리**: `cleanJobLabel` — “싶어 HR·인사”·“인사 쪽으로 일하고 싶어”·“마케팅 지원하고 싶어” → `HR·인사`·`마케팅`. `extractCompany`에서 구어체·직무 조각 제외 → “싶어 HR·인사 포지션 기준으로…” 오삽입 방지.
- **버전/캐시**: 헤더 배지 **v1.5.3** · `MO`/`V15`/`PICK_LIVE`/worker core `VERSION 1.5.3` · `sw.js` 캐시 `myeonjeop-pick-web-v1.5.3`(v1.5.2 정리).
- **테스트**: `tests/verify_v153.py` **54/54 PASS** · `verify_v152.py` 57/57 · `verify_v15.py` 161/161 · `verify_v151.py` 32/32 · `verify_web.py` 846/846 · `workers/pick-ai-router/test/unit.mjs` 41/41.

### v1.5.2 (2026-12-25) — PICK AI Router(Gemini 3.5 Flash Lite) + 이력서 밀착 1:1 쪽방 코칭 + P0 개인정보 고지
> 상태: 프론트 **라이브 반영 완료**(`gh-pages` `10c5cd3` · `main` `227b0e1`) · `PICK AI Router` **로컬 구현·실호출 검증 완료 · Cloudflare 배포 대기**(계정 로그인 필요). Router URL(`meta[name="pick-ai-router-base"]`)이 비어 있으면 로컬 규칙 엔진/로컬 규칙 코치로 100% 동작.
- **P0 개인정보 고지 수정**: 푸터·업로드 시트·개인정보처리방침·이력서 코칭 화면의 OpenAI/“기기 봖으로” 문구 → 실제 Google Gemini API 처리 방식. 음성 파일은 브라우저 안에서만, 답변 글·이력서 텍스트는 AI 코칭 연결 시에만 Google Gemini API(Google LLC, 미국) 전송 · **면접이 끝나면 즉시 자동 삭제(저장 안 함)** · 무료 테스트 기간 **가상 데이터로만 테스트 · 타인 실명 이력서 입력 금지**.
- **시그니처 히어로 `#resumeHero`**: `01 AI 모의면접` 직무 선택 화면 최상단(`경영` 버튼 위) — “내 이력서를 직접 입력하고 연습하세요” · “걱정하지 마세요! 면접이 끝나면 자동 삭제됩니다.” · 보관 선택 UI(① 자동 삭제 기본 / ② 계정 저장 — 회원 로그인 오픈 시 · 구독 만료/보관 기간 종료 시 자동 영구 삭제) · 질문 3~5개 · `▶ 이 질문으로 답해보기`.
- **말로 경력 입력**: 히어로 바로 아래 `🎙️ 내 경력을 직접 말로 하세요` — “마케팅 5년차, 퍼포먼스·브랜드 경험 있어요” → 직무/경력 분리(`splitCareerLine`), 직무명만 말해도 기존처럼 시작.
- **1:1 옆자리 AI 코치 `live.js` (`PICK_LIVE`)**: 면접방 원탭 칩(이 답변 괜찮아? · 어떻게 말하면 좋을까? · 다시 말해볼게! · 옆자리 코치) → 4단 구조(판정 · 개선 포인트 1~2 · Before→After 1문장 · 다시 말해보기 1줄). Worker 미연결·429·403·타임아웃 시 로컬 규칙 코치로 즉시 폴백.
- **PICK AI Router `workers/pick-ai-router/`**: MAIN `gemini-3.5-flash-lite` · STANDBY OpenAI 자리(`STANDBY_ENABLED` 1줄 스위치·기본 false) · FALLBACK `{ok:false, fallback:true}` → 프론트 규칙 엔진 · `env.GEMINI_API_KEY` Secret 전용 · CORS · IP/분·일/전역 한도 · `turn_id` 중복 방지 · PII 스크럽 · 환각 숫자 가드 · 저장 0 · 엔드포인트 `GET /api/health` · `POST /api/resume-questions` · `POST /api/live-coach`.
- **테스트**: `tests/verify_v152.py` **57/57 PASS** · `verify_v15.py` 161/161 PASS · `verify_v151.py` 32/32 PASS · `verify_web.py` 846/846 PASS · `workers/pick-ai-router/test/unit.mjs` 41/41 PASS · 실제 Gemini 호출 2개 엔드포인트 HTTP 200 (`test/results/local-live-result.json`).
- `sw.js` 캐시 `myeonjeop-pick-web-v1.5.2`(v1.5.1 정리 · live.js CORE) · 헤더 배지 **v1.5.2** · `MO`/`V15`/`PICK_LIVE`/worker core `VERSION 1.5.2`.

### v1.5.1 (2026-12-21) — 삼성 인터넷 음성 인지·버퍼링 긴급 QA 개선 (이어 듣기 · 즉시 텍스트 입력 전환 · SR 활동 펄스 · 304 재검증 캐시)
> 삼성 인터넷 PWA 실기기 피드백(“아직까지 버퍼링이 있고 말을 잘 못 알아듣는다. 계속적으로 인지가 안 된다”)에 대한 품질팀 진단·수정.
- **음성 인지(삼성 인터넷)**: `continuous=true`여도 짧은 침묵·구절마다 onend 가 오는 삼성 인터넷 특성 때문에 1~2초 만에 답변이 끊겨 제출되던 문제 수정 — onend 가 와도 받은 말을 `srFinal` 로 보존하고 **새 인식기로 이어 듣기**(`SR_CONT_MAX_ENDS 12`), 완료는 침묵 **2.6초**(`SR_SAMSUNG_SILENCE_MS`) 뒤에만. `onsoundstart`/`onspeechstart` 로 마지막 음성 시각을 즉시 갱신.
- **치명 오류 즉시 전환**: SpeechRecognition `network`·권한 오류 시 9초 무음 대기·자동 재청취 루프 대신 **즉시(≈5ms) 녹음 중단 → 입력칸 포커스 + 직접 입력 안내 + 🎤 원탭 재시도**(`STT_FAIL_LIMIT 2`).
- **시각 피드백**: 안드로이드 SR 단독 모드에서도 `#srPulse`(소리/말소리 감지 펄스)와 “소리가 들어와요 / 말소리를 듣고 있어요” 자막 표시.
- **버퍼링**: sw NETWORK_FIRST `cache:'no-cache'`(ETag 304 재검증 — 앱을 열 때마다 app.js 645KB·v15.js·CSS 를 새로 받던 것 제거) · 외부 폰트 CSS 비동기 로드(렌더 블로킹 제거) · 면접방 진입 인사 TTS 제거(말풍선만 → 질문 오디오 즉시 재생, 2.2초 대기 제거) · 질문 오디오 ended 즉시 SmartBarge 해제(질문 종료→녹음 시작 ≈215ms).
- **서버 STT(Whisper) 배선**: Worker `/v1/stt/transcribe`(`STT_ENABLED=true` · OpenAI 키 연결 시) → `V15.canUseSTTServer/transcribeAudio` 자동 사용(녹음 MediaRecorder+음량 미터 → 전사 → 답변 제출). 미연결 시 규칙 엔진 100%.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.5.1`(v1.5.0 정리) · 헤더 배지 **v1.5.1** · `MO`/`V15`/Worker `VERSION 1.5.1` · `tests/verify_v151.py` **32/32 PASS** · `verify_v15.py` 161/161 PASS · `verify_web.py` 705+380 PASS 0 FAIL



### v1.5.0 (2026-12-21) — 생성형 LLM + 서버 AI 음성인식(Whisper급) + 이력서 맞춤 역량면접 + 고객/관리자 분리 (GATE 01 FAIL-SAFE · GATE 02 SECURITY & COST)
> **배포 상태: 로컬 구현 완료 · 배포 대기** — OpenAI API 키·Cloudflare Workers/D1/KV 계정이 아직 연결되지 않았습니다. API 서버(`meta[name="pick-api-base"]`)가 비어 있으면 모든 v1.5 기능이 자동으로 **v1.4.18 규칙 엔진**으로 동작합니다(네트워크·키·비용 없이 100%).
- **이력서 업로드 → 브라우저 파싱 → PII 마스킹 → 이력서 코칭 (홈 카드 1개 · 새 화면 1개 · Zero-Clutter)**: PDF(`vendor/pdf.min.js` + `pdf.worker.min.js` 지연 로드) · DOCX(`vendor/mammoth.browser.min.js`, 실패 시 내장 ZIP+`DecompressionStream` 파서) · TXT/MD(EUC-KR 폴백)를 **기기 안에서만** 읽습니다(5MB · 40쪽 · 30,000자 상한, 스캔 PDF·구형 .doc·사진은 안내 후 붙여넣기 유도). 마스킹 미리보기에서 **이름·전화·이메일·주민번호·카드·주소·생년월일·링크**를 자동 가림(경력 기간 날짜는 유지), 사용자가 수정 후 `[이 내용으로 코칭 시작]` 1탭. 이력서 코칭 화면: 총평 + 4점수 칩(완성도·구조·성과·직무) + 3그룹 칩(🔴 필수 수정·🟠 개선 제안·🟢 강점) + 원문 밑줄 마크(탭 → 바텀시트: 원문·제안/물어볼 질문·왜·근거 `guide_ref` · **[적용]/[무시]**, 숫자 입력 시 문장 보강). 회사명 가명화(A사·B사…) 옵션(exec). **첨삭을 하나도 적용하지 않아도** 하단 CTA `🎤 이 이력서로 맞춤 면접 시작` 활성.
- **이력서 맞춤 역량면접 문항지 5~10개 + 사전 생성 꼬리질문 루프**: 로컬 규칙 생성이 즉시(대기 0) 만들고 LLM 연결 시 서버 생성으로 업그레이드. 경력직 7문항(CORE-01/02 · 내 이력서 2 · DEEP 2 · REVQ) · 리더 10(CORE 2 · 이력서 2 · DEEP 2 · BSPE-B/P · PLAN90 · REVQ) · 임원 10(CORE 1 · 이력서 2 · DEEP 1 · BSPE-B/S/P/E · PLAN90 · REVQ). 각 문항 `qid·kind·guide_ref·rubric_version·intent·must_have_signals·red_flags·evidence_refs·follow_ups(always/metric_missing/ownership_vague/result_missing)·rubric`. 꼬리질문은 답변에서 evidence_flag 를 규칙 판정해 **문항당 최대 2회**만 고르고 다음 문항으로(모범 답변이면 꼬리질문 없이 완주). 면접방은 `📄 내 이력서 맞춤 면접관` · `문항 x / n` · 문항 미리보기(기본 접힘, 빼기 가능·최소 5개) · 리포트에 `resume_band`.
- **연습 모드 / 실전 모드** (한 줄 세그먼트): 실전 모드는 답변 직후 간단 코치 카드만 보여주고(~1초 뒤 자동 다음 문항) 자세한 코칭은 마지막 리포트에서. 연습 모드는 답변마다 즉시 코칭.
- **자연어 LLM 모드 + 자동 폴백 (GATE 01)**: 초대코드 연결 시 `✨ AI 코칭 연결됨 · 자연어 LLM` — (1) 턴 평가 **턴당 LLM 1회**(`/v1/interview/turn`, 타임아웃 5.2초, 늦게 온 이전 턴 응답은 턴 ID 검사로 폐기) (2) **자유 발화 해석**(`/v1/interview/interpret`)으로 “서울대병원 간호사 자리 면접 보고 싶어요” 같은 말도 되묻지 않고 즉시 맞춤 면접 시작. 429(예산 소진)·타임아웃·네트워크 오류·health off·오프라인 어느 경우에도 **규칙 코칭 카드가 이미 떠 있는 구조**라 끊김 없이 규칙 엔진으로 이어집니다. 규칙 엔진 고정(`rule`) 선택 가능. 최종 리포트는 서버 호출 0(브라우저 집계).
- **v1.4.18 실기기 스티어링 수정(규칙 엔진 웰컴 파서)**: “회계 면접”·“재무 면접”·“세무/인사/영업/법무/기획/개발 면접” 등을 즉시 매핑(회계·재무, 세무·회계, HR·인사, 영업·BD, 총무·법무, 서비스기획(PM·PO), 소프트웨어 개발 …)하고, 목록에 없는 **“XX 면접”은 예시 멘트를 반복하지 않고 동적 직무명 XX로 즉시 시작**(`dynamicJobFromText` · `isBareInterviewStart` · jobDynamic). “영어 인터뷰”는 기존 온보딩(트랙 되묻기)에 유지, “삼성전자 면접”은 company만 인식, “오늘 점심 메뉴 추천해줘”는 그대로 unknown.
- **Zero-Clutter 유지**: 기존 4탭·홈 히어로·직무 선택 흐름 그대로, 홈에는 `연습/실전·AI 상태 바`와 `내 이력서로 연습` 카드만 추가(히어로 하단 → 첫 화면 844px 안에 직무 선택 유지). 바텀시트 3개(업로드·마크·안내/설정)만 사용.
- **개인정보 고지·이용약관·점수 안내·데이터 삭제**: 설정 시트(`안내·데이터`)에 정식 개인정보처리방침(만 19세 이상, 수집 항목·보관·제3자·국외이전 OpenAI·파기·권리) · 이용약관 · **“점수는 면접 준비도 지표 · 합격·불합격 기준이 아닙니다”** · **“최대 2시간만 임시 저장 후 자동 삭제”**(‘무저장’ 표현 미사용) · 초대코드 입력 · `🗑️ 이 기기의 면접픽 데이터 전체 삭제`(localStorage `myeonjeopon*`·`mp_*` + sessionStorage 토큰 + 서버 세션 DELETE). 이력서 화면에도 `[내 이력서·세션 즉시 삭제]`. 이력서·답변 원문은 메모리·KV(2시간 TTL)에만 두고 **localStorage 에 저장하지 않음**(세션 토큰만 sessionStorage). 리포트·코치 카드에 점수 고지 문구.
- **15초 원본 피키 오프닝 옵션**: 히어로 하단 `🎬 15초 원본` 버튼 → `assets/intro-picky-15s.mp4`(15.0초 · 2.56MB · faststart)로 오프닝 재생. 기존 5초 클립(`intro-picky.mp4`)·`🎬 오프닝`·`introOpen`·watchdog 로직 그대로.
- **관리자 · CEO 대시보드 `admin.html` (고객 화면과 완전 분리)**: 토큰 없으면 데이터 0(인증 게이트만). 이메일 OTP(`/v1/admin/otp/request` → `/v1/admin/session`) 또는 최초 부트스트랩 토큰, **15분 admin 토큰**(sessionStorage 전용, 후보자 토큰과 purpose 분리·상호 401), 10분 무입력 자동 잠금, 화면이 보일 때만 5초 폴링. 카드: **North Star(최근 7일 3문항 이상 답변·완주 고유 세션)** · 활성 세션(60초) · 누적 완주·완주율 · 이력서 코칭 완료 · 만족도 · **AI 비용 원장(spent/reserved/cap/ratio/mode/세션당 평균/예상 잔여 세션)** · 품질(TTFT p50/p95·지연 p50/p95·턴 평가/폴백률/스키마 무효) · 일일 시리즈 7일 · **초대코드 발급·철회(코드 원문 1회 표시 · DB엔 해시만)** · 파일럿 가명 현황 · 최근 활동 · 알림(50/80/90/100%).
- **백엔드 스캐폴드 `worker/` (Cloudflare Workers + D1 + KV, 의존성 0 · 배포 대기)**:
  - `wrangler.toml` (vars: AI_ENABLED·STT_ENABLED=false·MODEL_FAST `gpt-6-luna`·MODEL_QUALITY `gpt-6.1-terra`·MODEL_STT `gpt-4o-mini-transcribe`·MONTHLY_BUDGET_KRW 50000·SOFT_BUDGET_KRW 45000·ALLOWED_ORIGINS·ADMIN_EMAIL / 바인딩 DB·KV / secrets: `OPENAI_API_KEY`·`SESSION_SECRET`·`ADMIN_SESSION_SECRET`·`ADMIN_BOOTSTRAP_TOKEN`·`RESEND_API_KEY`는 `wrangler secret put`).
  - `schema.sql`: `invites(code_hash UNIQUE 만)` · `sessions_v` · `events` · `ai_usage` · `budget(month, spent_krw, reserved_krw, cap_krw, soft_cap_krw)` · `feedback` · `rate_limits` · `admin_otp` · `admin_audit`. 이력서/답변 원문 컬럼 없음.
  - `src/core.js`(순수 로직: 토큰 HMAC·예산 모드·비용 추정/정산·환각 가드·검증기·프롬프트 래퍼) + `src/index.js`(라우터: `/v1/health` · `/v1/auth/session` · `/v1/resume/analyze` · `/v1/questions/generate` · `/v1/interview/turn` · `/v1/interview/interpret` · `/v1/interview/debrief` · `/api/stt`·`/v1/stt/transcribe` · `DELETE /v1/session/{id}` · `/v1/events` · `/v1/feedback` · `/v1/admin/*`).
  - **GATE 02 통제**: API 키는 Worker secret 에서만(`store:false`, 응답·로그·캐시에 키 없음) · Origin 허용목록(외 403) · 초대코드 해시 인증·만료·철회·사용한도 · 기기당 세션 3/일·호출 10/분·40/일·전역 60/분·세션 12턴·꼬리 2·문항 5~10 · 페이로드 상한(이력서 30k·답변 3k·오디오 10MB) · **월 예산 ₩50,000 원자적 예약(`spent+reserved+est ≤ cap`)으로 동시 요청 초과 0** · 단계별 자동 통제(normal → ≥70% lite: quality→fast·출력×0.6 → ≥90% minimal: 이력서 분석 429·문항 fast 5개·턴 240토큰 → 100% off: 429 `fallback:true`) · 실패·타임아웃 시 예약 즉시 해제·`ai_usage` 기록 · 프롬프트 인젝션 방어(외부 텍스트는 `<RESUME>`·`<ANSWER>` 데이터로만, 닫는 태그 제거) · 환각 가드(이력서에 없는 수치 제안·문항 폐기) · 초대코드 원문 미저장.
  - `worker/README.md` 배포 절차 · `.dev.vars.example` · `.gitignore`.
- **테스트**: `tests/verify_web.py` **기존 831 전 항목 PASS** + v1.5 스티어링 15검사 추가(실행 1085건 · 고유 847검사 전부 PASS) · **`tests/verify_v15.py` 161/161 PASS** (정적 보안 스캔 + Worker 를 목 D1·KV·OpenAI 로 실제 실행: 인증/세션 분리/예산 4단계/동시성 가드/타임아웃·5xx·스키마 위반 폴백/STT/삭제/환각·인젝션 가드 + 프론트 E2E: TXT·DOCX·PDF 파싱·마스킹·마크 적용/무시·맞춤 면접방·꼬리질문 상한·실전 모드·LLM 성공/429/네트워크 오류/늦은 응답 폐기·자연어 interpret·health off·admin 대시보드·기기 데이터 삭제). `tests/v15_mock_env.js`(목 D1/KV/OpenAI)·`tests/v15_harness.html`·`tests/fixtures_v15/`.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.5.0`(구 v1.4.18 캐시 자동 정리 · v15.js CORE · 외부 API 응답 캐시 금지) · 헤더 배지 **v1.5.0** · `MO.version 1.5.0`.

### v1.4.18 (2026-12-20) — 음성 면접 가이드(의도·전략·주의할 점 읽기) · 03 면접관·코칭 탭 음성 전환/안내 · 실시간 자막 중복 제거
- **면접 가이드 · 주의할 점 음성 읽기 (`guidehelp` / `cautionhelp`)**: 면접방에서 `"면접 가이드 알려줘"` · `"면접 가이드 좀 알려줄래"` · `"가이드 읽어줘"` · `"어떻게 답해야 돼"`라고 말하면 지금 질문의 **면접관의 의도 + 답변 전략 + 주의할 점**을 피키 음성(TTS)으로 읽어주고, `"주의할 점 알려줘"` · `"주의할 점이 뭐야"`는 **주의할 점 중심**으로 읽어줍니다. 루브릭 패널이 접혀 있으면 자동으로 펼쳐(`rb.open = true`) 보여주며, 코칭이 끝나면 하던 답변 단계로 그대로 돌아갑니다. 홈에서는 면접 화면에서 말해 달라는 안내를 합니다.
- **면접 코칭 탭 전환 + 음성 코칭 안내 (`coaching`)**: `"면접 코칭 해줘"` · `"면접 코칭 좀 해줘"` · `"면접관 코칭 가자"` · `"코칭 탭 열어줘"` · `"코칭 받고 싶어"`라고 말하면 즉시 **03 면접관·코칭 탭**으로 전환하고(코칭 안내 섹션으로 스크롤) 핵심 코칭 프로그램(10분 현직자 퀵 코칭 10,000원 · 20분 실무 코칭 · 30분 HR·팀장 코칭 · 멘탈·동기부여·이미지메이킹 강의)과 **전달력·두괄식 팁**(결론 → 근거 → 사례 → 마무리, 숫자·기간 붙이기, 60~90초 또박또박)을 피키 음성(TTS)으로 안내합니다. 면접방 답변 듣기 중에 말해도 즉시 전환되며, 다른 탭에 있을 때는 면접 자동 재개(`resumeRoomAfterRobotCommand`)가 끼어들지 않습니다.
- **03 면접관·코칭 탭 코칭 가이드 섹션 + `🔊 코칭 안내 듣기` 버튼**: 탭 상단에 `#coachGuideSec`(코칭 프로그램 4종 카드 + 전달력·두괄식 팁)와 `#btnCoachVoice` 버튼을 추가했습니다. 버튼을 누르면 같은 코칭 안내를 한국어/영어(면접 언어)로 TTS 재생합니다. 로봇 명령 칩에 `“면접 코칭 해줘”` · `“면접 가이드 알려줘”`도 추가했습니다.
- **실시간 자막·말풍선 중복 제거 (`mergeStreamText`)**: 안드로이드 Chrome·일부 인식기가 결과 배열을 누적형(`"대한"` → `"대한 피터"` → `"대한 피터 방"`)으로 보내면 자막·말풍선에 `"대한 대한 피터 대한 피터 방 대한…"`처럼 반복되던 문제를 고쳤습니다. `Rec._onSRResult`(라이브 자막·답변칸) · `robotOneShotSR.onresult`(AI 코치 말풍선) · `robotSR.onresult`(항상 듣기) · 웰컴 온보딩 인식기에 적용하고, 최신 문장의 접두 조각(`filterCumulativeAlts`)이 먼저 명령 의도로 선택되지 않게 했습니다. 녹음 종료·말풍선 닫기 시 듣던 글도 비워 잔여 텍스트가 남지 않습니다.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.18` · 헤더 배지 **v1.4.18** · `MO.version 1.4.18` · 피클 미니앱(`1670cf66-…`) v1.4.18 동기화 · `tests/verify_web.py` **TOTAL 831 · PASS 831 · FAIL 0**


### v1.4.17 (2026-12-20) — 웰컴(초기 안내) 삼성 인터넷 음성 인식 개선 · 짧은 인사·탭 즉시 듣기·실시간 진단 뱃지
- **웰컴 듣기 여유·재시도 강화 (삼성 인터넷 조기 no-speech/onend 대응)**:
  - `WELCOME_MAX_EMPTY_ENDS` **3 → 12**, `WELCOME_LISTEN_DEADLINE_MS` **20000 → 30000ms**. 삼성 인터넷(`SR_FRESH_RESTART`)에서 `SpeechRecognition`이 무음·초기화 지연으로 `no-speech`/조기 `onend`를 1~2초 만에 돌려보내도, 30초 한도 안에서는 220ms 간격(`WELCOME_SR_RETRY_MS`)으로 계속 부드럽게 재시도하고, 재시도 중에는 상태 줄에 **“🎙️ 듣고 있어요… 아직 잘 안 들렸어요. 다시 듣는 중 (n/12)”**를 표시합니다. 11회 연속 무음까지는 blocked로 죽지 않고, 12회째에만 원인별 안내(`잘 안 들렸어요`·`noengine`·`noaudio` 등)로 전환하며, blocked 상태에서 화면을 탭하면 인사 재생 없이 즉시 다시 듣습니다.
- **환영 인사 짧고 밝게**: `WELCOME_GREET`을 **“안녕하세요, 면접픽 AI 코치 피키예요! 어떤 직무로 시작할까요? 예: 마케팅 면접”**(46자 · TTS 1청크)으로 줄여 기다리다 지치지 않게 했습니다. 헤더 문구(`#welcomeTitle`)와 메시지(`#welcomeMsg`)도 같은 문장으로 맞췄습니다.
- **인사(TTS) 재생 중 화면을 탭하면 즉시 듣기 (`tapDuringGreeting`)**: 기존에는 `phase === 'greeting'` 중 탭을 무시하고 인사가 끝나기를 기다렸지만, v1.4.17부터 인사가 나오는 도중 화면을 탭하면 **그 제스처 안에서 `TTS.cancel()` + `SmartBarge.disarm()` 후 곧바로 `listen()`**으로 전환합니다(인사 재호출 없음 · 중복 듣기 없음). “오프닝(첫 탭) → Welcome 인사 중 미리 말 시작” 상황에서도 바로 들립니다.
- **실시간 마이크 입력 피드백 + 진단 뱃지 (`#welcomeDiag`)**:
  - 환영 오버레이 상태 줄 아래 **작은 회색 1줄 진단 뱃지**를 추가했습니다. `SpeechRecognition` 이벤트(`onstart`/`onaudiostart`/`onsoundstart`/`onspeechstart`/`onresult`/`onerror`)가 올 때마다 `started · audio · sound · speech · result · error · emptyEnds · 시도`를 실시간으로 갱신합니다: `진단 · started ✓ · audio ✓ · sound ✗ · speech ✗ · result ✗ · error - · emptyEnds 0 · 시도 1`.
  - 듣는 중 상태 줄도 이벤트에 따라 **“마이크에 소리가 들어오고 있어요” → “소리가 들려요! 말씀해 주세요” → “말소리를 듣고 있어요!”**로 바로 바뀌어, 사용자가 마이크에 소리가 들어가는지 눈으로 확인할 수 있습니다.
  - `onBlocked` 시에는 같은 1줄에 **`멈춘 단계 engine/started/audio/sound/speech/result`**를 함께 표시해, 삼성 인터넷 실기기에서 어느 단계(`diag.started`, `diag.audio`, `diag.speech`, `diag.error`, `emptyEnds`)에서 멈췄는지 100% 파악할 수 있습니다. `getState().welcomeDiagText`로도 노출됩니다.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.17` · 헤더 배지 **v1.4.17** · `MO.version 1.4.17` · 피클 미니앱(`1670cf66-…`) v1.4.17 동기화 · `tests/verify_web.py` **TOTAL 807 · PASS 807 · FAIL 0**


### v1.4.16 (2026-12-20) — 삼성 인터넷 음성 인식 근본 수정 · 오프닝 포스터+첫 탭 소리 재생 · 상단 로고 겹침 정리
- **웰컴 `attempts` 이중 증가 버그 수정 (첫 무음 1회에 “잘 안 들렸어요”로 죽던 문제)**:
  - 기존에는 `Welcome.startSR()`의 `attempts += 1`과 `onend`의 `attempts += 1; if (attempts >= 2) onBlocked('nospeech')`가 겹쳐, `sr.start()` 직후 첫 `onend` 한 번만 나도 `attempts === 2`가 되어 즉시 blocked로 죽었습니다.
  - 이제 시작 횟수(`attempts`)와 무음/조기 종료 횟수(`emptyEnds`)를 분리했습니다. 무음 종료는 **최대 `WELCOME_MAX_EMPTY_ENDS`(3)회까지 220ms 간격으로 재시도**하고, 전체 듣기 턴은 `WELCOME_LISTEN_DEADLINE_MS`(20초) 한도로 묶어 무한 루프·배터리 폭주를 막습니다.
- **blocked 상태의 탭은 인사 재생 없이 즉시 다시 듣기 (`retryFromTap`)**: “잘 안 들렸어요…” 상태에서 화면을 탭하면 긴 환영 인사 TTS를 다시 재생하지 않고, **탭한 사용자 제스처 안에서 곧바로 SpeechRecognition을 다시 켭니다**(`onTap → retryFromTap()`).
- **원인별 안내 구분**: `onerror`/`onstart`/`onaudiostart`/`onresult` 기록(`Welcome.lastDiag`)으로 무음 종료를 **nospeech(소리만 못 들음) · noaudio(마이크 입력이 잡히지 않음) · noengine(브라우저 음성 인식 엔진 자체가 응답하지 않음)**으로 구분하고, `not-allowed`(권한 막힘) · `audio-capture`(마이크 점유) · `network` · `language-not-supported` 도 각각 다른 안내 문구로 처리합니다. `epoch` 토큰으로 이전 세션의 늦은 콜백을 무효화합니다.
- **안드로이드·삼성 인터넷 마이크 독점 충돌 해결 (`getUserMedia` ↔ `SpeechRecognition` 핸드오프 쿨다운)**:
  - 웰컴 인사·질문 TTS 중에는 `SmartBarge`(안드로이드 스마트 바지인)가 `getUserMedia`로 마이크를 잡고, TTS가 끝나면 즉시 `SpeechRecognition`을 켜는데, 안드로이드·삼성 인터넷에서는 **해제 직후 같은 틱에 SR을 켜면 마이크 독점 충돌(no-speech · audio-capture · aborted, 무음 0자)**이 났습니다.
  - `SmartBarge.release()`가 마이크를 실제로 놓은 시각(`releasedAt`)을 기록하고, `micFreeDelay()` / `whenMicFree()` 게이트를 새로 두었습니다. 안드로이드에서는 **`SR_MIC_COOLDOWN_MS` = 200ms** 쿨다운이 끝난 다음에만 SpeechRecognition을 시작합니다.
  - 적용 경로: `Welcome.listen()` · `Rec.start()`(면접방 답변·직무 입력) · `startRobotSR()`(홈 ‘항상 듣기’) · `beginRobotOneShotSR()`(로봇 1회 듣기). `TTS 종료 후 마이크 재개`도 같은 게이트를 거칩니다.
- **삼성 인터넷 SpeechRecognition 인스턴스 재사용 먹통 해결 (`SR_FRESH_RESTART`)**:
  - `IS_SAMSUNG_BROWSER = /SamsungBrowser/i` 감지 시, **onend/onerror 뒤 재시작마다 새 `SpeechRecognition` 인스턴스**를 만듭니다. 적용: 웰컴 `Welcome.startSR()` · 홈 백그라운드 `robotSR` · 로봇 1회 `robotOneShotSR` · 면접방 `Rec._makeSR()`/`_scheduleSrRestart()`. 다른 브라우저(Chrome 데스크톱 등)는 기존처럼 인스턴스를 재사용합니다.
- **`Welcome.start()` 상태 전이 정리**: 오프닝(`Intro`)이 열려 있으면 양보하고, 다른 TTS가 재생 중이면 `TTS.cancel()` 후 `SmartBarge`를 해제한 뒤 시작합니다(`autoTry`도 Intro가 열려 있으면 시작하지 않음).
- **오프닝 `#brandStage` — 첫 터치 전 자동재생 차단 정책 해결(포스터 대기 → 첫 탭에 소리 100% 켜진 재생)**:
  - 페이지 진입 시에는 영상이 (무음으로도) 자동 재생되지 않습니다. 첫 프레임 포스터(`assets/picky-poster.jpg`) + 중앙 **“▶ 탭하여 피키 영상 보기 / 화면을 한 번 탭하면 소리와 함께 재생돼요”** 카드로 대기합니다.
  - **화면 아무 곳(`#brandStage` 영역 포함)을 한 번 탭/클릭**하면 그 사용자 제스처 안에서 `muted = false` — 소리까지 100% 켜진 피키 오프닝 영상이 즉시 재생됩니다(`playWithSound()` · 문서 capture 1회 리스너, `접기 ✕` · `바로 면접 시작하기 →` 제외).
  - **`🔇 소리 켜기` 토글 버튼은 제거**해 심플하게 유지했습니다. 우측 상단 **`접기 ✕`**, 하단 **`바로 면접 시작하기 →`**, 히어로 **`🎬 오프닝`** 다시 보기(클릭으로 열리므로 항상 `muted=false` 즉시 재생), Esc 접기 유지.
  - **영상은 실제 `<video>`의 `ended`(재생 완료)까지만 재생**하고, 그 전에는 어떤 고정 타이머로도 자르지 않습니다. 재생 실패·무한 멈춤 방지용 안전 타임아웃만 **영상 실제 길이 + 여유(5초 클립 → 최소 12초, `INTRO_WATCHDOG_MIN_MS` 12000 · `INTRO_WATCHDOG_MARGIN_MS` 7000)**로 무장하며, `ended`가 오면 해제하고 닫습니다.
  - **상단 로고 겹침 정리**: 영상에 구워진 “PICK · 면접픽” 워터마크와 겹치던 HTML 오버레이 `MYEONJEOP PICK`(`.brand-mark`)을 제거하고 `.brand-top`에는 `접기 ✕`만 우측 정렬했습니다.
  - `assets/picky-poster.jpg`(62KB, 720×1280) 신설 · `sw.js` CORE 프리캐시에 포스터 포함(mp4 오프닝 클립은 기존처럼 런타임 캐시).
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.16` · 헤더 배지 **v1.4.16** · `MO.version 1.4.16` · 피클 미니앱(`1670cf66-…`) v1.4.16 동기화 · `tests/verify_web.py` **TOTAL 786 · PASS 786 · FAIL 0** · 미니앱 스모크 112/112 PASS

### v1.4.15 (2026-12-20) — 오프닝 소리 자동 켜기 · 첫 터치 즉시 음소거 해제
- **진입 시 먼저 소리 켠 재생 시도**: `Intro.show()`가 페이지에 들어올 때(`reason='load'`) `video.muted = false` 상태로 `play()`를 먼저 시도합니다. PWA·이전 상호작용으로 브라우저가 허용하면 처음부터 피키 오프닝에 소리가 켜진 채로 재생됩니다.
- **정책으로 거부되면 즉시 muted 폴백 + 첫 터치에 소리 켜기**: 브라우저 자동 재생 정책으로 `play()`가 거부(`NotAllowedError` 등)되면 즉시 `video.muted = true`로 폴백해 영상이 멈추지 않고 재생을 이어가고, **화면 어디든 첫 터치/포인터/클릭 순간 `capture` 1회 리스너가 즉시 `video.muted = false`로 소리를 켭니다**(`접기 ✕` · `바로 면접 시작하기 →` · 소리 토글 버튼 제외). muted 재생까지 막히면 기존 가운데 ▶ 폴백이 뜨고, ▶를 탭하면 소리도 함께 켜집니다.
- **`🎬 오프닝` 다시 보기는 항상 즉시 소리 켜짐**: 사용자 클릭으로 열리는 다시 보기(`reason='replay'`)는 항상 `muted = false`로 재생합니다.
- **버튼 라벨 정확 동기화**: `🔇 소리 켜기` / `🔊 소리 끄기` 라벨과 `aria-pressed`를 실제 `video.muted`와 항상 일치시킵니다(`syncSoundUI` · `volumechange` 리스너).
- **기존 UX 유지**: 페이지 진입마다 항상 `#brandStage` 표시, `접기 ✕`, `바로 면접 시작하기 →`, 5초 종료·Esc 시 `is-collapsing` 부드러운 접힘, 환영 오버레이 겹침 방지, 새로고침 스크롤 복원 방지.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.15` · 헤더 배지 **v1.4.15** · `MO.version 1.4.15` · 피클 미니앱(`1670cf66-…`) v1.4.15 동기화 · `tests/verify_web.py` 전 항목 PASS

### v1.4.14 (2026-12-20) — 페이지에 들어갈 때마다 항상 피키(PICKY) 오프닝 먼저 노출
- **페이지 진입 시 항상 오프닝 자동 재생**: `Intro.openOnLoad()`에서 `mp_intro_seen`(재방문) 체크로 오프닝을 건너뛰던 조건을 제거했습니다. 이제 첫 방문·재방문·새로고침·PWA 재실행 모두에서 홈 본문 최상단 인라인 브랜드 스테이지(`#brandStage`)가 펼쳐지고 피키 단독 5초 클립(`assets/intro-picky.mp4`)이 muted 자동 재생됩니다.
- **기존 UX 제어 유지**: 우측 상단 **`접기 ✕`**, **`🔇 소리 켜기` / `🔊 소리 끄기`**, 하단 **`바로 면접 시작하기 →`**, 5초 영상 종료·접기·Esc 시 **`is-collapsing`(240ms) 부드러운 접힘**, 히어로 **`🎬 오프닝`** 다시 보기 버튼, 자동 재생 차단 시 가운데 **▶** 폴백은 그대로입니다.
- **새로고침 스크롤 복원 방지**: 페이지 진입 로드(`reason='load'`)에서는 `history.scrollRestoration='manual'` + 맨 위로 스크롤해, 아래로 스크롤한 뒤 새로고침·재방문해도 오프닝 스테이지가 화면 밖으로 밀리지 않고 항상 첫 화면에 보이게 했습니다.
- **환영 오버레이 겹침 방지 강화**: 오프닝(`#brandStage`)이 열려 있는 동안에는 기존 `welcomeOverlay`(피키 환영 인사 팝업)·웰컴 TTS·첫 탭 ‘항상 듣기’가 절대 먼저 올라오지 않도록 `Welcome.start()`에도 가드를 추가했습니다. 오프닝이 끝나거나 접힌 **뒤에만** 기존 환영 인사가 이어서 뜨고, `바로 면접 시작하기 →`는 환영 인사를 건너뛰고 직무 선택으로 바로 스크롤합니다. 다시 보기(`🎬 오프닝`)는 환영 오버레이를 다시 열지 않습니다.
- **`mp_intro_seen` 기록 유지**: 접기·종료 시 기존처럼 `mp_intro_seen='1'`을 저장하고 `getState().introSeen`으로 노출하지만, 더 이상 오프닝 표시를 막는 조건으로 쓰지 않습니다.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.14` · 헤더 배지 **v1.4.14** · `MO.version 1.4.14` · 피클 미니앱(`1670cf66-…`) v1.4.14 동기화 · `tests/verify_web.py` 전 항목 PASS

### v1.4.13 (2026-12-20) — AI 발화 중 앞말 잘림·“바로 넘어가” 스킵·긴 안내 TTS 차단 수정 + 인라인 브랜드 스테이지(광고 차단기 오인 방지)
- **AI 발화 중 앞말 잘림 최소화 (안드로이드 Chrome · Custom Tabs 실기기)**:
  - `SMART_BARGE.HOLD_MS` **90 → 60ms** (음성 대역 돌출이 60ms 지속되면 사람 목소리로 판정 — 앞말이 날아가기 전에 더 빨리 끊는다. 소음 오작동은 기존 가드 200ms·적응형 노이즈 플로어·에코 ×2.5 그대로 방어).
  - `SmartBarge.fire()` **0ms 핸드오프 순서** 재정렬: ① `speechSynthesis.cancel()` → `TTS.stop()` 로 AI 발화를 먼저 0ms 정지 → ② 감시 스트림(마이크 트랙·AudioContext) 즉시 `release()` → ③ **같은 틱에서 SpeechRecognition `start()`** (웰컴 `Welcome.listen({barge:true})` / 면접방 `bargeInSpeak('', 'smart')` → `Rec.start('answer', {fast:true, barge:true})` / 메인 화면은 1회 집중 듣기). 종전엔 스트림을 먼저 닫고 TTS를 끊어 그 사이 마이크 반환·SR을 기다렸다.
  - 핸드오프 지연 계측: `SmartBarge.handoffMs`(컷→듣기 시작) · `Rec.bargeHandoffMs`(컷→SR `start()` 호출) 를 `getState()` 에 노출(`smartBargeHandoffMs` · `recBargeHandoffMs`).
  - **메인 화면 AI 코치(피키) 말풍선 TTS 중에도 바지인 허용** — `SmartBarge.contextOpen()` 이 홈 TTS 중에도 켜져 말을 끊고 바로 1회 집중 듣기로 이어간다.
- **“바로 넘어가”·“인사 그만” 스킵 명령 강화**:
  - `ROBOT_SKIP_RE` 신설 — **“바로 넘어가” · “넘어가 줘” · “넘어가줘” · “넘어가요” · “건너뛰어” · “건너뛰어 줘” · “스킵” · “인사 그만” · “인사는 그만” · “인사말 생략” · “환영 인사 스킵” · “오프닝 건너뛰어” · “인사 그만하고 넘어가” · “그만하고 넘어가” · “넘어가 좋아” · “바로 넘어가 좋아” · “다음” · “넥스트”** 등 구어체·dictation 결합 변형을 모두 `next` 로 인식. 단독 “그만·그만해·그만하고 싶어·이제 그만”은 기존대로 `stop`.
  - 웰컴 인사·온보딩(`coachOnboardingTurn`→`Welcome.skipToMain()`) 및 메인 화면(`robotSkipToMain()`)에서 스킵 명령이 들어오면 **즉시 웰컴 TTS를 끄고 환영 오버레이를 닫아 직무 선택(`#qsTitle`)으로 바로 이동** + 토스트 + 무음 계속 듣기. 안내 TTS 없음.
  - “마케팅 면접 준비해 줘”(띄어쓴 `해 줘`·`준비해 줘`)도 `start` 명령으로 정확히 인식되도록 `startWord` 보강.
- **부분 인식·앞말 잘림 시 긴 안내 TTS 차단 금지**:
  - `isPartialUtterance()` 신설 — **“준비해 줘” · “해 줘” · “시작” · “해줘” · “하고 싶어” · “연습해줘”** 처럼 앞말이 잘린 짧은 조각(직무·회사·일반 대화가 아닌 것)을 판별.
  - 웰컴 되묻기 단계(`Welcome.partialPrompt()`) 및 메인 화면(`executeRobotCommand('unknown') → robotPartialListen()`)에서 부분 발화가 들어오면 **긴 “방금 ‘준비해 줘’라고 하셨죠?…” TTS를 새로 틀지 않고**, 토스트 **“어떤 직무로 시작할까요? 예: 마케팅 면접”** 만 띄우고 **무음 상태로 즉시 계속 듣기**(웰컴 `Welcome.listen()` / 홈 1회 집중 듣기 SR)로 유지한다.
- **인라인 브랜드 스테이지 — 광고 차단기 오인 방지 (v1.4.12 오프닝 대체)**:
  - v1.4.12 의 `position: fixed; inset:0` 전면 팝업(`#introOverlay`) + 자동재생 `<video>` + `건너뛰기` 버튼 조합이 삼성 인터넷·애드가드 등 모바일 광고 차단기에 **전면 동영상 광고**로 오인되던 문제를 해결. 홈 본문 `<main>` 최상단 `#aiHome` 안의 **인라인 브랜드 스테이지 카드(`#brandStage`)**로 렌더링한다.
  - ID/클래스/aria-label 에서 광고 필터 키워드(`ad`·`popup`·`interstitial`·`skip`·`overlay`)를 배제: `#brandStage` · `#brandFrame` · `#brandVideo` · `#brandCollapseBtn`(**`접기 ✕`**) · `#brandSoundBtn`(**`🔇 소리 켜기`**) · `#brandStartBtn`(**`바로 면접 시작하기 →`**) · `#brandPlayBtn`(▶ 폴백). `role="dialog" aria-modal`·`body.intro-open` 스크롤 잠금 제거.
  - 동작은 v1.4.12 와 동일: 첫 방문 1회 muted 자동 재생 → 5초 종료 · `접기` · `바로 면접 시작하기 →` · Esc 어느 쪽이든 **부드럽게 접힘**(`is-collapsing`, 240ms) + `mp_intro_seen='1'` 저장. 재방문 0초 · 히어로의 `🎬 오프닝`(`#btnIntroReplay`)으로 같은 자리에서 다시 펼쳐 재생. 스테이지가 펼쳐진 동안 웰컴 오버레이·웰컴 TTS 는 양보하고, 첫 방문에서 접/종료하면 기존 환영 인사가 이어지며 `바로 면접 시작하기 →`는 직무 선택으로 바로 스크롤한다.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.13` · 헤더 배지 **v1.4.13** · `MO.version 1.4.13` · 피클 미니앱(`1670cf66-…`) v1.4.13 동기화 · `tests/verify_web.py` 전 항목 PASS

### v1.4.12 (2026-12-20) — 경량 홈페이지 오프닝: 피키(PICKY) 단독 5초 클립 1종 고정 · 첫 방문 1회 자동 재생 + 🎬 다시 보기
- **피키 단독 오프닝 클립 1종(`assets/intro-picky.mp4`)**: 시안 A(취준생 훅)의 가장 임팩트 있는 0~5초 구간("면접 앞두고 떨고 있나요?" → "당신의 면접을 켜다, 면접픽!")을 **720×1280 · 24fps · H.264(High, `+faststart`) + AAC 96k**로 모바일 웹 최적화(5.0초 · **1.48MB** · 끝 0.3초 페이드아웃). 대표님 최종 지시("피키를 홈페이지 메인으로, 나머지는 쇼츠·릴스로")에 따라 홈페이지 오프닝은 **피키(PICKY) 단독 1종 고정**이며, 시안 B(프리미엄 티저)·시안 C(피키·픽몬 듀오)·픽몬 단독은 웹 에셋에 넣지 않고 쇼츠·릴스용으로 분리해 로딩·캐시를 가볍게 유지합니다(`intro-a/b/c.mp4`·`intro-2-pickmon.mp4` 등 미탑재).
- **첫 방문 1회 자동 재생**: `!localStorage['mp_intro_seen']`이면 `#introOverlay`가 열리고 `<video muted playsinline autoplay>`로 즉시 재생합니다. 우측 상단 **`건너뛰기 ✕`**(44px, 어두운 유리 알약), 하단 **`지금 면접 시작하기 →`**(전체 너비 56px, 브랜드 오렌지), **`🔇 소리 켜기` / `🔊 소리 끄기`** 토글, 자동 재생이 막힌 브라우저에는 가운데 **▶** 폴백 버튼. 영상 종료 · 건너뛰기 · 시작 · Esc 키 어느 쪽이든 즉시 닫고 `mp_intro_seen='1'`을 저장합니다.
- **재방문 0초 + 다시 보기**: `mp_intro_seen='1'`이면 오프닝 없이 곧바로 기존 화면(환영 인사)이 열립니다. 메인 히어로 상단(배지 옆)의 작은 **`🎬 오프닝`** 버튼(`#btnIntroReplay`)으로 언제든 같은 피키 오프닝을 다시 볼 수 있습니다.
- **겹침 없는 순서 제어**: 오프닝이 열려 있는 동안 기존 환영 오버레이·웰컴 TTS·첫 탭 '항상 듣기'를 양보합니다(`welcomeOpen`·TTS 호출 0). 첫 방문에서 오프닝이 끝나거나 건너뛰면 기존 환영 인사가 이어지고, "지금 면접 시작하기 →"는 환영 인사를 건너뛰고 직무 선택(`#qsTitle`)으로 바로 스크롤합니다.
- **캐시·경량화**: `sw.js` 캐시 `myeonjeop-pick-web-v1.4.12` — CORE 프리캐시에 영상을 넣지 않고, 첫 재생 때만 런타임 캐시(`.mp4`)에 담습니다. 헤더 배지 **v1.4.12** · `MO.version 1.4.12`.
- **검증 추가**: `tests/verify_web.py`에 피키 단독 오프닝 정적·E2E 검사 추가 — 1.48MB·faststart·1종 고정(다른 intro 미탑재) / 첫 방문 자동 재생(currentTime 진행·5초) · 웰컴 TTS 미겹침 · 버튼 배치(우측 상단 건너뛰기·하단 시작·소리 토글) · 소리 토글 · 건너뛰기 즉시 닫힘·`mp_intro_seen` · 다시 보기 · ended 자동 닫힘 · Esc · 시작 버튼 스크롤 · 재방문 미표시 · 자동 재생 차단 ▶ 폴백.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.12` · 헤더 배지 **v1.4.12** · `MO.version 1.4.12` · 피클 미니앱(`1670cf66-…`) v1.4.12 동기화(오프닝 클립은 data URL 인라인) · `tests/verify_web.py` **TOTAL 707 · PASS 707 · FAIL 0**

### v1.4.11 (2026-12-20) — 소음 환경(환풍기·화장실) 음성 인지 고도화 · 말 바로바로 즉각 반응 · SR no-speech 즉시 재개
- **사람 목소리 대역 분리(WebAudio BiquadFilterNode)**: 스마트 보이스 바지인(`SmartBarge`) 파이프라인을 `MediaStreamSource → highpass 300Hz → lowpass 3,400Hz → AnalyserNode`로 바꿔 환풍기·에어컨의 저주파 웅~ 소음(~250Hz 이하)과 고주파 화이트노이즈를 배제하고 사람 말의 포먼트 대역(300~3,400Hz) 에너지만 측정합니다. `getUserMedia` 오디오 제약은 `echoCancellation: true`, `noiseSuppression: true`, `autoGainControl: true`, `channelCount: 1`을 모두 명시적으로 켭니다.
- **적응형 노이즈 플로어**: 최근 1초(50 × 20ms) 음성 대역 에너지의 하위 25백분위 + 비대칭 이동평균(하향 α=0.35 빠르게 · 상향 α=0.02 느리게)으로 정상 소음 기준선을 두고, 가드(200ms)에서 잰 에코·소음 기준선(80백분위)과 함께 `threshold = max(MIN_RMS 0.045, noiseFloor × 2.2, echoFloor × 2.5)` — 소음 대비 사람 목소리 돌출(SNR) + 최소 절대 문턱으로 판별합니다. 판정 로직은 순수 함수 `sbVadStep`으로 분리해 합성 오디오로 검증합니다.
- **말 바로바로 — 반응 속도**: 가드 350→200ms, 발화 감지 지속 `HOLD_MS` 180→90ms, 샘플링 45→20ms. 소음 위에 사람 목소리가 얹히면 합성 테스트 100ms(≤120ms), 실측 폴링 112ms 만에 `speechSynthesis.cancel()` → `Rec.start()`로 듣기 모드로 직행합니다(hold 90ms + 20ms 폴링).
- **안드로이드 SpeechRecognition 무음 공백 제거**: `no-speech`(정상 침묵·소음 종료)는 실패 횟수에서 빼고 40ms 만에 바로 재개(`REC_SR_RESUME_MS`), 일반 onend 재개도 180→60ms(`REC_SR_RESTART_MS`)로 줄였고 start가 잠시 거부돼도 50ms 뒤 다시 붙입니다.
- **검증 추가**: `tests/verify_web.py`에 환풍기 저주파 소음(60·100·140Hz + 바람) + 사람 목소리 합성 케이스(소음만이면 무시 · 소음 위 목소리는 120ms 내 인지) · 적응형 노이즈 플로어 · 실측 반응 시간 · no-speech 즉시 재개 테스트를 추가했습니다.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.11` · 헤더 배지 **v1.4.11** · `MO.version 1.4.11` · 피클 미니앱(`1670cf66-…`) v1.4.11 동기화 · `tests/verify_web.py` **TOTAL 664 · PASS 664 · FAIL 0**

### v1.4.10 (2026-12-20) — 면접관 정장 남/여 임원 아바타 구분 · 스페셜 카드 문안·배치 개선
- **면접관 아바타 구분**: '면접관 목소리' 선택 카드(`.vo-face`)와 코치 시트 목소리 선택(`.co-face`)에 각각 **정장 남성 임원**(`assets/exec-male.png`)·**정장 여성 임원**(`assets/exec-female.png`) 아바타를 적용해 한눈에 구분되게 했습니다(320×320 PNG, 웜 3D 세미리얼 톤). AI 코치 **피키(PICKY)**는 환영 오버레이·플로팅 버튼·코치 시트 아바타·코칭 루브릭에 그대로 유지합니다(`CHAR_SVG = PICKY_ART`, 면접관 선택 영역만 `EXEC_AVATAR` 주입).
- **문구 정리**: 카드 설명 "정장 남성 면접관 · 카리스마" / "정장 여성 면접관 · 프로페셔널", 안내 "선택한 성별에 맞춰 **정장 임원 면접관**이 질문을 음성으로 읽어드려요", 코치 시트 목소리 선택 `aria-label="임원 면접관 목소리 선택"`으로 다듬었습니다.
- **스페셜 카드 문안**: 경력직·임원 실전 면접 배너 본문에서 한글 성함 표기를 제거하고 "**20년+ C-Level 서치 노하우**를 담은 **Peter Bang Executive Guide**. 면접관 의도·전략부터 90일 가설·역질문까지 — **클릭 한 번**으로 바로 실전 코칭."으로 간결하게 정리했습니다. 가이드 메타 저자(한·영)도 `Peter Bang · EVP & Partner, Venture People`로 통일.
- **홈 배치 순서**: 한국어/영어 전환 바로 아래에 **일반 AI 모의면접 시작 카드**(히어로 → 핸즈프리 → 직무 선택·직접 입력·면접 시작·면접관 목소리 선택)를 먼저 배치하고, **경력직·임원 스페셜 배너**는 그 아래로 옮겼습니다.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.10` (CORE에 `assets/exec-male.png`·`assets/exec-female.png` 추가) · 헤더 배지 **v1.4.10** · `MO.version 1.4.10` · 피클 미니앱(`1670cf66-…`) v1.4.10 동기화 · `tests/verify_web.py` **TOTAL 651 · PASS 651 · FAIL 0**

> **“말하듯 면접 보고, 1초 만에 픽(PICK) 받기.”**
> 피클 미니앱 샌드박스 밖, 실제 브라우저(Chrome · Edge · Safari, 모바일/PC)에서 바로 동작하는 독립 웹앱(PWA)입니다.

### v1.4.9 (2026-12-20) — 모범답안 3종·무한 변주 + 의도·전략 음성 코칭 + 같은 의도 질문 유형 + 안드로이드 스마트 보이스 바지인 + 블루 피키 아이콘
- **모범답안 다중 사례(3종) + 무한 변주(`SampleGen`)**: 핵심 13문항(한·영)마다 답변 예시를 **① 성과·확장형 ② 문제해결·협업형 ③ 리더십·전략형** 3가지 사례로 확장(`EXEC_V149`). 루브릭 카드·모범답안 미리보기 카드에 **예시 1·2·3 칩**과 **🔄 다른 모범답안 더 보기** 버튼을 두어, 누를 때마다 말머리(pre)×맺음(post) 프레임 조합으로 새 변주를 계속 생성(문항당 3×5×5=75조합 · 중복 방지 히스토리 · 다 쓰면 리셋해 무한 변주)하고 즉시 음성으로 들려줍니다. 음성으로 **“또 다른 거 없어? / 다른 예시 / 다른 모범답안 / 하나 더”** → 새 변주를 만들어 화면에 표시하고 바로 재생. **“모범답안 알려줘 / 예시 들려줘”** → 미리보기·재생.
- **면접관 의도·답변 전략·코칭 음성**: 루브릭 카드에 **🔊 의도·전략**(면접관의 의도 + 답변 전략 + 주의할 점) · **🔊 모범답안** · **🔀 질문 유형** 작은 버튼. 음성 명령 **“이 면접 의도가 뭐야 / 질문 취지 / 왜 물어보는 거야 / 의도 알려줘”** → 의도+핵심 전략, **“답변 전략 / 코칭 / 어떻게 답해 / 전략 알려줘”** → 전략+주의할 점 음성 코칭. 재생 중 `#simBar`·`#bargeBar`로 언제든 탭 중단.
- **같은 의도, 다른 질문 유형 4종**: 문항마다 **기본형 / 압박·돌직구형 / 꼬리질문·심층형 / 실전·확장형** 질문 변형(한·영). 루브릭의 🔀 질문 유형 → 칩으로 전환 · 🔊 이 질문 듣기 · 🔊 유형별 질문 모두 듣기. 음성 **“이런 질문은 어떤 식으로 해? / 다른 질문 유형 / 압박 질문은 어떻게 해? / 꼬리질문은?”** → 같은 의도의 변형 질문을 화면에 펼치고 음성으로 들려줍니다.
- **안드로이드 스마트 보이스 바지인(`SmartBarge`)**: v1.4.8에서 안드로이드·삼성 인터넷의 SpeechRecognition 바지인을 끄면서 “말로 끊어도 AI가 혼자 계속 말하는” 문제를 해결. SpeechRecognition 없이 `getUserMedia({ echoCancellation:true, noiseSuppression:true, autoGainControl:true })` + WebAudio `AnalyserNode` RMS만 초경량 감시 — 350ms 에코 기준선(echoFloor) 측정 동안 컷 금지 → 이후 `rms > max(0.055, echoFloor×2.5)`가 180ms 이상 지속되면 즉시 `speechSynthesis.cancel()` → `Rec.start()`로 바로 듣기 모드(에코 재시도 루프 없음). **웰컴 인사·질문·코칭·모범답안·피드백 등 모든 AI 발화**와 질문 오디오(#qAudio)에 적용, 웰컴 인사 중이면 끊고 바로 `Welcome.listen()`. 권한 실패 시 `#bargeBar` 탭 중단으로 폴백.
- **앱 아이콘 — 밝은 블루 + 피키 줌인**: 딥 네이비·골드 링을 내려놓고 밝고 친근한 블루(#2B86FF 계열) 배경에 피키(얼굴·헤드셋·주황 체크)를 85~92% 크기로 꼭 차게. `icon-512.png` · `icon-192.png` · `icon.svg`, manifest `theme_color #2B86FF` · `background_color #EAF3FF`.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.9` · 헤더 배지 **v1.4.9** · `MO.version 1.4.9` · 피클 미니앱(`1670cf66-…`) v1.4.9 동기화 · `tests/verify_web.py` **TOTAL 620 · PASS 620 · FAIL 0**

### v1.4.8 (2026-12-19) — AI 답변 끊김·버퍼링 긴급 수정 (안드로이드 삼성 인터넷 실기기)
- **원인 ① — 자기 목소리 에코로 스스로 끊김(VAD 자기컷)**: v1.4.5의 Barge-in 이 TTS 시작 120ms 뒤 마이크 감시(SpeechRecognition)를 켜고 `onspeechstart`가 오면 즉시 `speechSynthesis.cancel()`로 끊었는데, 안드로이드 폰 스피커 소리가 마이크로 들어오면 AI가 자기 목소리를 사람 발화로 오인해 자기 답변을 계속 끊고(→에코 캡처→같은 문장 다시 재생 반복) 캡처가 비면 답변 듣기(`듣는 중… 0자`)로 빠졌습니다. TTS와 인식기를 동시에 켜면 안드로이드 오디오 포커스 충돌로 TTS 자체가 끊기는 문제도 있었습니다.
  → **에코 위험 기기(Android·삼성 인터넷)에서는 AI 발화 중 마이크 감시(Barge VAD)를 끄고**(`BARGE_ECHO_RISK` · `BARGE_MIC_WATCH`), 화면의 **🛑 원탭 중단 바**(`#bargeBar` — “AI가 말하는 중 · 끊고 말하려면 탭”)와 🎤 버튼 탭으로만 즉시 끊고 말합니다. AI 발화 시작 시 백그라운드 듣기(연속 SR)도 먼저 내립니다. 데스크톱의 기존 VAD·키워드 barge-in은 그대로 유지됩니다.
- **원인 ② — 12초 안전 타임아웃이 긴 말을 중간에 컷**: `ttsMaxMs` 상한이 12초라 65자 넘는 문장(긴 질문·모범답안 청크·답변 멘트)은 말하다가 취소됐습니다. → 상한을 60초로 올리고 `1000 + 글자수 × 220ms`.
- **원인 ③ — 청크 사이 cancel→speak 경쟁·버퍼링**: 긴 글은 문장 단위(한국어 60자·영어 130자, `ttsChunks`)로 나눠 **청크 사이 `speechSynthesis.cancel()` 없이** 자연스럽게 이어 말하고(청크마다 글자수 기반 안전 타임아웃), 말하기 전에는 엔진이 실제로 말 중일 때만 취소하며 안드로이드는 취소 후 **80ms 간격**(`TTS_CANCEL_GAP_MS`) 뒤 speak 합니다(Chromium의 cancel 직후 speak 무시·즉시 끊김 버그 회피). 모범답안 시뮬레이션 청크도 같은 상한으로 맞췄습니다.
- **듣는 중 UI 중복 제거**: 버튼(“듣는 중… 탭하면 완료”) + 대시 박스(`#recStatus` “🎙️ 듣는 중…”) + 검은 자막 바(`#liveText` “듣고 있어요…”)가 동시에 뜨던 것을 **자막 바 하나로 통일** — 자막 바에 “🎙️ 듣는 중: “…”” 인터림을 바로 표시하고 `#recStatus`는 숨깁니다.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.8` · 헤더 배지 **v1.4.8** · `MO.version 1.4.8` · 피클 미니앱(`1670cf66-…`) v1.4.8 동기화 · `tests/verify_web.py` **TOTAL 564 · PASS 564 · FAIL 0** (v1.4.8 안드로이드 에코 가드·청크 이어말하기·cancel 간격 회귀 테스트 16종 추가)

### v1.4.7 (2026-12-19) — 앱 아이콘 **피키(PICKY)** 고대비 교체 (딥 네이비 `#0B172E` + 라이트 스포트라이트 + 골드 링 `#E6B84D`)
- **PWA 아이콘·favicon → 피키(PICKY)**: 주황(빨강) 배경의 픽몬 아이콘을 내려놓고, `downloads/pick-char-1-picky-owl.png` 원본에서 흰 배경·바닥 그림자만 정밀 제거(외곽 flood fill + 알파 매팅·페더링, 부엉이 깃털·눈 흰자·체크 발광부 보존)한 뒤 **딥 네이비(`#0B172E`) 둥근 사각형 + 중앙 라이트 블루-그레이 스포트라이트 + 실루엣 라이트 글로우 + 선명한 골드 링(`#E6B84D`, 12px)** 배경 위에 피키를 올린 `icon-512.png` · `icon-192.png` · `icon.svg`(512·192 PNG base64 내장)로 교체했습니다. 네모난 배경 박스·흰 테두리 없이 깔끔하게 떠 있습니다.
- **작은 홈 화면 아이콘에서도 또렷한 대비**: 배경을 더 어두운 네이비로 내리고 골드 링을 밝고 두껍게, 피키는 대비·채도·샤프니스 보정 + 주황 체크(✓) 채도를 강조했습니다. 180~32px 축소 시트에서도 피키 윤곽과 체크가 한눈에 보입니다.
- 브랜드 마크(topbar 워드마크·히어로 배너 씰)는 픽몬(PICKMON) 그대로 유지합니다.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.7` · 헤더 배지 **v1.4.7** · `MO.version 1.4.7` · 피클 미니앱(`1670cf66-…`) v1.4.7 동기화 · `tests/verify_web.py` **TOTAL 548 · PASS 548 · FAIL 0** (v1.4.7 아이콘 픽셀 검사 5종 추가)

### v1.4.6 (2026-12-19) — AI 코치 **피키(PICKY)** · 브랜드 마크 **픽몬(PICKMON)** · 홈 화면 이름 정리
- **앱 내부 AI 코치 아바타 → 피키(PICKY)**: 첫 화면 환영 오버레이 원형 아바타(`#welcomeChar`), 우하단 플로팅 코치 버튼(`#robotBtn` · `#dockChar`), AI 코치 시트(`#sheetAvatar`), 목소리·캐릭터 선택 칩(`.co-face` · `.vo-face`)의 정장 남/여 인라인 SVG를 **헤드셋을 쓴 부엉이 AI 코치 '피키(PICKY)'** 일러스트(`assets/picky-coach.png`, 512px · 투명 여백 제거 후 크림 `#F2ECE0` 배경)로 교체했습니다. 기존 남/여 선택 슬롯(`char-wrap[data-char]` · `setAssistantChar` · `setVoiceGender`)과 음성 인식·명령어 파서·핸즈프리·barge-in 동작은 그대로 유지합니다(선택에 따라 임원 목소리만 바뀌고 캐릭터는 피키). 이미지 상태 애니메이션(`pickyTilt` · `pickyTalk` · `pickyCheer`) 추가.
- **브랜드 마크·앱 아이콘 → 픽몬(PICKMON)**: 상단 워드마크 브랜드 마크(`.wm-mascot`), 메인 히어로 배너의 원형 씰(`.hero-seal img.hs-mascot`), PWA 아이콘 `icon-192.png` · `icon-512.png` · `icon.svg`, favicon(`icon.svg` + `icon-192.png`)·apple-touch-icon을 **주황색 마스코트 '픽몬(PICKMON)'**(`assets/pickmon.png`)으로 교체했습니다.
- **코치 표기 정리**: 환영 인사 “안녕하세요! 면접픽 AI 코치 피키입니다.”, 배지 “면접픽 AI 코치 · 피키”, 플로팅 라벨 “피키”, 시트 “🦉 면접픽 AI 코치 피키” / “피키 (PICKY)”, 목소리 선택 “남성/여성 임원 목소리 · 피키 코치”.
- **홈 화면 설치 이름 `면접픽`**: `manifest.webmanifest`의 `name`·`short_name`과 `<title>`·`apple-mobile-web-app-title`을 **면접픽**으로 통일해 홈 화면 아이콘 라벨이 `면접픽 · AI 모의면...`처럼 잘리지 않습니다.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.6`(CORE에 `assets/picky-coach.png` · `assets/pickmon.png` 추가) · 헤더 배지 **v1.4.6** · `MO.version 1.4.6` · 피클 미니앱(`1670cf66-…`)도 v1.4.6 재빌드(피키·픽몬 data URL 인라인) · `tests/verify_web.py` **TOTAL 544 · PASS 544 · FAIL 0**

### v1.4.5 (2026-12-19) — 말 끊기(Barge-in) 고도화 · QA·검증팀 1차 전수 점검
- **일반 발화도 놓치지 않는 말 끊기 (`bargeInSpeak`)** — v1.4.4까지는 `그만`·`다음 질문`·`모범답안` 같은 키워드만 반응했습니다. 이제 AI가 질문·코칭·모범답안을 말하는 중 사용자가 아무 말이나 끊고 들어와도(예: “제 강점은…”) 에코가 아닌 실제 발화로 판단되면 **즉시 TTS를 0ms로 멈추고 그 첫 부분을 답변 시드(`Rec.start('answer', { seed })`)로 이어받아** 마이크를 켭니다. 미리보기·모범답안 시뮬레이션 중이면 시뮬레이션을 중단하고 직접 답변 모드로 전환하며 첫 부분을 이어받습니다.
- **“잠깐/잠시만/잠깐 멈춰” 소프트 인터럽트** — 면접을 끝내지 않고 AI 말만 끊고 바로 말할 수 있게 마이크를 엽니다(`BARGE_HOLD_RE`).
- **“다른 직무/직무 바꿔” 직무 갈아타기** — AI가 말하는 중에도 즉시 인식해 면접을 정리하고 홈 직무 선택으로 안내합니다(`ROOM_JOB_SWITCH_RE` → `roomjob` → `switchRoomJob`).
- **감시 민감도·재시동 타이밍** — barge-in 감시 인식기 가동 지연 **280ms → 120ms**, `onend` 후 재시동 **260ms → 70ms**, 최대 시도 8 → 12회. **에코 필터 강화** — 최근 7초 발화 4개까지 에코 후보로 보고, 문장 속 토큰별로 자기 TTS 에코를 걷어내 실제로 말한 부분만 남깁니다(`echoFreeText`).
- **0ms 즉시 정지·원탭** — `TTS.cancel()` 첫 줄에서 `speechSynthesis.cancel()`을 바로 호출하고, `#bargeBar` 탭·🎤 마이크 버튼 탭 시 260ms 대기 없이 20ms 폴링으로 즉시 마이크를 켭니다(`bargeInTap`, `fast`).
- **VAD — 사람 목소리 시작 즉시 0.1초 컷(`onspeechstart`)** — TTS 시작 350ms 초기 잔향 가드 뒤에는 경량 인식기의 `onspeechstart`(또는 첫 interim)가 뜨는 순간 단어 매칭을 기다리지 않고 `speechSynthesis.cancel()`로 즉시 끊고 경청(캡처) 상태로 들어갑니다. 캡처 중 들린 말(“그만/다음 질문”은 즉시 명령 실행, 일반 발화는 180ms 안정화 뒤 답변 시드)은 잘리지 않고 그대로 이어집니다. VAD 가 자기 TTS 에코를 잡으면 끊은 발화를 이어서 다시 들려주고(모범답안 시뮬은 중단 청크부터 재개) 에코 백오프로 재오작동을 막습니다.
- **AI 비서 인식기 `ko-KR` 고정** — `#robotBtn` 1회 듣기 · 백그라운드 듣기 · 환영 온보딩 · barge 감시 인식기를 모두 `ko-KR`로 고정해 ‘🇺🇸 영어 면접’ 탭이 선택돼 있어도 “경력직 역량 면접” 같은 한국어 명령을 정확히 알아듣습니다(영어 면접방에서도 “그만/다음/한국말로” 즉시 인식).
- **매칭 확대** — “경력직 역량 면접 · 역량 면접 · 경력직 · 경력자 · 임원 면접” → 경력직·임원 스페셜 트랙(현재 선택된 한/영 언어 유지), “그만 · 그만할래 · 다음 · 넘어가 · 넘어가줘 · 패스 · 스킵 · 딴 거 · 다른 질문” → 즉시 중단/넘김. 영어 방(en-US 답변 인식기)에서도 로마자 한국어 명령(kuman/geuman/daum/넥스트/샘플 앤서 등)을 인식합니다.
- **한·영 양방향 자동 전환** — 한국어 홈·온보딩·면접방에서 한글 없이 영단어 2개 이상(예: “I want a marketing interview”)이 인식되면 자동으로 영어 인터뷰 모드로 전환·진입하고, 한국어 면접 중 영어로 답하면 영어 모드로 바꿔 그 답변으로 코칭을 이어갑니다. (단일 인식기의 한·영 혼용 한계는 v1.5 Whisper 다국어 STT 로 보완 예정)
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.5` · 헤더 배지 **v1.4.5** · `MO.version 1.4.5` · `tests/verify_web.py` **TOTAL 527 · PASS 527 · FAIL 0** (스크린샷 + `47~49_v145_*.png`, QA `50~57_v145_qa_*.png`)

### v1.4.4 (2026-12-19) — 모범답안 음성 실시뮬레이션 · AI 발화 중 중단(Barge-in) · 음성인식 고도화
- **음성인식 정확도 고도화**: 모든 `SpeechRecognition` 인스턴스(`Rec.sr` · `robotOneShotSR` · `robotSR` · `Welcome.sr` · barge-in 감시)에 **`maxAlternatives = 5`** 를 설정하고, 결과 0번뿐 아니라 **1~4번 대안 후보 전체**를 검사해 명령어 매칭에 우선 적용합니다. 한글을 자모(초성·중성·종성)로 풀어 편집 거리(유사 자모 0.5 비용)로 발음 유사도를 계산하는 **`fuzzyMatchCommand`** 를 추가 — `모은다면`·`모은답안`·`모험다음`·`못본답안`·`무덤답안`·`모범다반`·`보범답안`·`모범담안` → `sample`, `구만`·`그만해`·`이제 그만 듣고 싶어`·`그만 들을래`·`그만 듣고`·`그만할래`·`멈춰줘` → `roomstop`, `한궁말`·`항국말`·`한국말로`·`영어로`·`잉글리시` → `roomlang`. 긴 문장·답변 신호가 있는 발화는 퍼지 매칭에서도 절대 가로채지 않습니다.
- **모범답안 실제 음성 시뮬레이션 (`simulateModelAnswer`)**: “모범답안 알려줘”(또는 오인식)를 말하면 미리보기 카드(`#coachPreview`)를 띄우고 **“모범답안을 직접 들려드릴게요.”** 멘트 뒤 **모범답안 전문을 문장 단위 `TTS.speak` 로 소리 내어 시뮬레이션**합니다. 시뮬레이션 중에는 **`#simBar` — “🔊 모범답안 시뮬레이션 중 · '그만' 말하거나 탭하면 멈춤”** 상태 바가 표시되고, **“그만”·“이제 그만 듣고 싶어”** 를 말하거나 바를 누르면 즉시 TTS를 끊고 대기 상태(마이크 ON)로 전환합니다.
- **AI 발화 중 실시간 중단(Barge-in)**: 질문·코칭·모범답안 시뮬레이션을 말할 때(`TTS.speak` 중) 화면에 **“🛑 말 끊고 말하기 / 그만”** 원탭 중단 바(`#bargeBar`)를 표시 — 탭하면 즉시 `TTS.stop()` + 마이크 ON. 동시에 경량 barge-in 키워드 감시(`그만` · `멈춰` · `다음 질문` · `모범답안`)가 말만 해도 즉시 TTS를 끊고 명령을 실행합니다. **자기 발화 텍스트 에코 필터**(TTS가 말한 문장과 유사한 인식은 무시)와 **안드로이드 안전 가드**(연속 오류 시 8초 백오프·녹음/흐름 상태는 건드리지 않음·`Rec.start` 전 barge 인식기 정리)를 적용했습니다.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.4` · 헤더 배지 **v1.4.4** · `MO.version 1.4.4` · `tests/verify_web.py` **TOTAL 479 · PASS 479 · FAIL 0** (스크린샷 51장 — 신규 `43~46_v144_*.png`)

### v1.4.3 (2026-12-19) — 캐시 즉시갱신(Network-First) · STT 오인식 방어(≤60자) · 헤더 버전 배지 · 실시간 자막 · 쌍방 티키타카 온보딩
- **서비스 워커 캐시 즉시갱신 + 헤더 버전 배지**: `sw.js` 캐시 `myeonjeop-pick-web-v1.4.3` · 앱 셸(`./` · `index.html` · `app.js` · `styles.css` · `manifest.webmanifest`)은 **Network-First**(`fetch(req, {cache:'no-store'})` 성공 시 최신본 즉시 사용 + 캐시 갱신, 오프라인일 때만 캐시 폴백 · navigate 포함). 앱 등록부는 `register('sw.js', {updateViaCache:'none'})` + `reg.update()`(로드·visibility·focus·60초) + `controllerchange` 감지 시 즉시 `location.reload()`(첫 설치 때는 제외). 상단 헤더 태그라인 옆 **`v1.4.3` 배지(`#verBadge`)** 로 실기기 캡처만 봐도 최신 버전 확인 가능.
- **음성인식 오인식 + 구어체 20~60자 명령 방어**: `ROOM_SAMPLE_KW_RE`에 `모험 다음·모험 답안·모험 다반·모범 다반·모음 답안·모범 방안·모델 답안·모범 답·답안 알려` 추가. `ROOM_CMD_MAX 60` + `looseRoomCommand` — 문장에 답변 신호(`프로젝트·성과·매출·전환율·팀원·담당했·개선했·달성·고객·경력·리드했·근무` 등)가 없고 종료(`그만·멈춰·끝내·중단`)·모범답안·언어전환·직무전환 의도가 분명하면 **채점(submitAnswer 37~41점)으로 넘기지 않고 즉시 명령 실행**. “이거 모험 다음 바로 알려줘” → 모범답안 미리보기(채점 0), “지금 인터뷰가 있을 때 나 그만하고 싶어” → 즉시 중단.
- **실시간 인식 자막 `#recStatus`**: 듣기 바에 `🎙️ 듣는 중: "…"`로 interim 텍스트를 바로 표시.
- **쌍방 대화형 AI 코치 온보딩(Welcome · `#robotBtn` 공용 상태 머신)**: 한 번에 “삼성전자 마케팅 면접 시작”은 기존처럼 바로 시작하고, 단계적으로 말하면 코치가 되묻고 자동으로 마이크를 다시 켭니다. “신입입니다/취준생/주니어” → *“좋아요! 신입·주니어 면접으로 준비해 드릴게요. 어떤 직무를 희망하시나요?”* → “인사 담당자” → HR·인사 면접. “경력직/경력자/임원” → *“한국어와 영어 중 어느 버전으로 연습할까요?”* → “영어/한국어” → 스페셜 임원 트랙. “영어 인터뷰/영어 버전 하고 싶다” → *“경력·임원 면접과 직무별 면접 중 어떤 걸 희망하시나요?”* → “임원/인사 담당자” → 영어 해당 트랙. “그만하고 싶다/그만” → 즉시 중단·오버레이 닫기. 환영 첫 터치 안내도 “👆 화면을 한 번만 누르면 AI 코치가 바로 인사하고 말로 대화가 이어져요”로 다듬음.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.3` · `tests/verify_web.py` **TOTAL 447 · PASS 447 · FAIL 0** (스크린샷 47장 — 신규 `38_v143_version_badge_home.png`·`39_v143_model_answer_misrecognized.png`·`40~42_v143_onboarding_*.png`).

### v1.4.2 (2026-12-19) — 한국말 전환·영어 방 명령 인식·실시간 즉시 반응 + “나 그만하고 싶어” 100% 종료 + 면접방 직무/회사 전환
- **“한국말·한국말로·Korean·switch to Korean·hanguk” → 한국어 전환**: `roomLangCommandIntent`·`parseRoomVoiceCommand`·`parseRobotCommand` 모두에 `한국말`·`한국말로`·`한국어`·`Korean`·`hanguk/hangul/korea` 등 en-US 오인식까지 `lang: 'ko'`로 인식하도록 보완. “한국말로 바꿔 줘”, “한국말로 바꿔”, “switch to Korean”, “in korean” 모두 즉시 KO 전환.
- **종료 표현 100% 최우선 가로채기**: “나 그만하고 싶어”, “그만할래”, “그만하자”, “그만두고 싶어”, “관둘래”, “안 할래”, “그만하고 싶어요”, “한국말로 그만하고 싶어” 등 인칭·부사가 붙은 모든 종료 표현을 `ROOM_STOP_RE`가 통째로 잡아 **답변으로 채점하지 않고(37점 채점 금지) 즉시 종료**. “그만둔 뒤에 새로운 프로젝트를 시작했습니다” 같은 답변 문장은 그대로 답변으로 통과.
- **영어 방 명령 인식 근본 해결**: ① `#robotBtn` AI 코치 1회 듣기는 영어 방에서도 **항상 `ko-KR`**로 듣습니다(한국어 명령 정확 인식 + ko-KR 에서도 English·stop·sample answer·next question 인식). ② 영어 방(`lang === 'en'`) 상단에 **🇰🇷 한국어로 바꾸기 원탭 버튼(`#btnRoomKo`)** 배치 — 같은 문항 인덱스 유지한 채 0.1초 만에 KO 복귀. ③ en-US `Rec` 에서도 **Korean·stop·quit·exit·sample answer·model answer·next question·next question please·i want to stop·stop it** 및 한국어→영어 오인식(**kuman·kuman hago sipeo·hanguk·hangul·korea**)을 안전 범위에서 즉시 포착.
- **실시간 즉시 반응(1.2초 침묵 대기 생략)**: `Rec.sr.onresult`·`robotOneShotSR.onresult` 의 **interim 단계**에서 명령이 완성되어 보이면 **250ms 안정화(`ROOM_CMD_STABILIZE_MS`) 뒤 추가 단어가 없으면 즉시 `Rec.stop('roomcmd')` → 실행** (실측 255~260ms). 안정화 시간 안에 말이 이어지면 타이머를 취소·재판정해 답변 문장 오탐을 막습니다. final 결과는 기존처럼 즉시 실행.
- **면접방 안에서 다른 직무·회사 면접으로 즉시 전환**: “나는 인사 담당자 인터뷰 준비해줘”, “인사 직무 면접 해줘”, “경영 직무 면접 해줘”, “토스 마케팅 면접 시작해줘”, “삼성전자 백엔드 면접 준비해줘”, “마케팅 면접 다시 시작해줘”, “인사 면접으로 바꿔줘” → 답변으로 채점하지 않고 `parseRobotCommand` 의 직무/회사/문항수 파서를 그대로 써서 **즉시 새 면접(예: HR·인사, 경영지원)으로 전환**(`roomstart` → `doRobotStart`/`doRobotExecStart`). ‘담당자’ 등 직책 단어는 회사명으로 잡히지 않게 `COMPANY_STOP` 보강.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.2` · `tests/verify_web.py` **TOTAL 419 · PASS 419 · FAIL 0** (스크린샷 42장 — 신규 `36_v142_inroom_hr_switch.png`·`37_v142_en_room_ko_button.png`).

### v1.4.1 (2026-12-19) — 면접방 실시간 음성 명령 인터셉트 + 로봇 버튼 + 무한 루프 방지
- **면접방 실시간 음성 명령 인터셉트 (`parseRoomVoiceCommand` · `interceptRoomVoiceCommand`)**: 답변 칸에 답변으로 올라가기 전에 `Rec`의 `final`·`interim`(승격 포함) 발화를 먼저 명령어 파서로 검사합니다. 짧은 발화이거나 문장 전체가 명령 의도일 때만 명령으로 처리하고, 실제 답변 문장 속 단어(‘영어’, ‘모범답안’ 등)는 가로채지 않습니다.
  - **① 언어 전환** `영어 버전으로 바꿔줘` · `영어로 바꿔줘` · `영어 면접` · `English` · `한국어로 바꿔줘` · `국문으로` → 질문 인덱스·스페셜 트랙 상태를 그대로 유지한 채 즉시 KO↔EN 전환, 같은 질문을 새 언어로 다시 안내·시작(영어 음성·영어 루브릭).
  - **② 모범답안·코칭 즉시 보기** `모범답안 알려줘` · `모범 답안` · `못 본 답안 알려줘`(음성인식 오인식 방어) · `예시 답변` · `코칭 보여줘` · `sample answer` → 답변하지 않아도 즉시 **모범답안 · 코칭 미리보기 카드**(`#coachPreview`: 면접관의 의도·답변 전략·주의할 점·모범답안)로 전환, 짧게 읽어준 뒤 “다음 질문 갈까요, 아니면 직접 다시 답해 보실래요?”라고 묻고 **사용자의 다음 말/버튼을 기다립니다(강제 자동 넘김 없음)**. `다음 질문`·`직접 답해 보기`·실제 답변으로 이어집니다.
  - **③ 즉시 중단·종료** `그만` · `그만하고 싶어` · `이제 그만` · `멈춰` · `끝내줘` · `중단` · `stop` · `quit` → TTS·Rec·Flow 타이머 즉시 전부 중단, 답변이 있으면 리포트 / 없으면 홈으로 깔끔하게 종료.
  - **④ 다음 질문·건너뛰기** `다음 질문` · `패스` · `건너뛰기` · `skip` · `next` → 답하지 않고 다음 문항으로.
  - **⑤ 가이드·체크리스트 열기** `가이드` · `체크리스트` → `#ovExec` 가이드 시트, 닫으면 면접방 흐름 재개.
- **`#robotBtn` 면접방 동작 개선**: 질문 TTS·답변 듣기 중 로봇 버튼을 누르면 진행 중인 TTS/질문 루프·녹음을 즉시 멈추고 AI 비서 말풍선(“영어로 바꿔줘”, “모범답안 알려줘”, “다음 질문”, “그만”)으로 바로 명령을 듣고 실행합니다.
- **무음 무한 루프 방지**: 아무 말 없이 `onend`가 반복될 때 다음 질문으로 강제 진행하지 않고 “들리지 않았어요. 말씀하시거나 ‘모범답안’, ‘그만’이라고 해주세요” 안내 후 **1회만 재청취**, 그래도 비면 대기합니다.
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.1` · `tests/verify_web.py` TOTAL 391 · PASS 391 · FAIL 0

### v1.4.0 (2026-12-19) — 스페셜 경력·임원 트랙 + 접속 즉시 환영인사
- **👔 스페셜 · 경력직·임원 실전 면접 (Peter Bang Executive Guide, 한·영)** — 홈 최상단 전용 카드에서 클릭 한 번(또는 음성 `경력직 면접 시작` · `임원 면접 시작` · `Executive interview`)으로 입장. 방지용 대표 가이드 그대로 **핵심 질문 13**(면접관 의도·답변 전략·답변 예시·주의할 점 코칭 루브릭) · **심화 예상 질문 30**(A~E 5개 영역) · **임원 BSPE 4축 + 합류 후 90일 가설** · **추천 역질문 5** · **면접 직전 체크리스트 10**(localStorage 저장). 실시간 AI 코칭은 STAR 구조 + 대표님 가이드 핵심 포인트(수치·기간·기준, 개인 기여 구분, 비난 금지 등)를 짚어줍니다.
- **접속 즉시 AI 코치 환영인사 & 버튼 없이 대화** — 로드 직후 정장 AI 코치가 환영 말풍선과 음성 인사(“안녕하세요! 면접픽 AI 코치입니다. 오늘 어떤 면접을 연습해 볼까요? 경력직·임원 면접이나 원하시는 직무를 편하게 말씀해 주세요.”)를 건네고 바로 1회 듣기로 이어집니다. 모바일 Chrome/Safari 정책으로 자동 재생·마이크가 막히면 화면 아무 곳이나 **한 번 탭** → 인사 음성 + 마이크 ON → 들은 말로 면접 화면 전환. (`SR_ONLY_ANDROID` 규칙과 기존 `#robotBtn`·핸즈프리 루프 유지)
- `sw.js` 캐시 `myeonjeop-pick-web-v1.4.0` · `tests/verify_web.py` **TOTAL 352 · PASS 352 · FAIL 0**

- 만든 곳: ⑧ 노바(NOVA) 슈퍼앱 사업·프로덕트 본부 (AI Dream Team v3.4)
- 기준 기획: `interview-superapp-masterplan.md` (v1.2 → v1.3 대표님 지시 반영)
- 폴더명 `myeonjeop-on-web/`은 경로 호환을 위해 유지하고, 화면·문서의 공식 브랜드명은 **면접픽 (PICK)** 입니다.

---

## 1. 파일 구성

| 파일 | 설명 |
|---|---|
| `index.html` | 화면 골격 (4탭: 01 AI 모의면접 · 02 후기·기업정보 · 03 면접관·코칭 · 04 기업·행사) |
| `styles.css` | 디자인 시스템 (porcelain ivory + signal orange + **프리미엄 다크 네이비 히어로**) |
| `app.js` | 전체 로직 (면접 진행 · 원탭 녹음 · AI 비서 · 회사/문항수 파서 · 기업 브리핑 · 강의) |
| `audio/` | 임원 면접관 음성 80개 MP3 (남/여 × 한/영 × 면접관 3종 × 질문/꼬리질문 + 모범답안) |
| `assets/` | AI 코치 **피키(PICKY)** `picky-coach.png` · 브랜드 마스코트 **픽몬(PICKMON)** `pickmon.png` |
| `manifest.webmanifest` · `sw.js` · `icon-*.png` · `icon.svg` | PWA(홈 화면에 추가 · 오프라인 캐시) — 앱 아이콘·파비콘은 **피키(PICKY)**(v1.4.7, 딥 네이비 `#0B172E` + 골드 링 `#E6B84D`), 홈 화면 이름 `면접픽` |
| `tests/verify_web.py` | Playwright 자동 검증 (419개 PASS/FAIL 체크) + `tests/screenshots/` 결과 스크린샷 |

---

## 2. 실행 방법 (로컬)

```bash
cd myeonjeop-on-web
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080/index.html 열기
```

> ⚠️ **마이크(getUserMedia · SpeechRecognition)는 HTTPS 또는 `localhost`에서만 동작합니다.**
> 파일을 두 번 클릭해서 `file://`로 열면 마이크가 켜지지 않습니다. 위처럼 로컬 서버로 열거나 아래 배포 채널(HTTPS)로 올려 주세요.

### 브라우저 지원
| 기능 | Chrome / Edge (Android·PC) | Safari (iOS 14.1+ / macOS) | Firefox |
|---|---|---|---|
| 원탭 녹음(MediaRecorder) · 내 답변 다시 듣기 | ✅ | ✅ | ✅ |
| 실시간 받아쓰기(Web Speech Recognition) | ✅ | ✅ | ❌ (녹음만 됨 · 직접 입력 가능) |
| AI 비서 음성 명령 · TTS | ✅ | ✅ | 부분 |

> 📱 **안드로이드 폰(Chrome 등) v1.3.2**: 안드로이드에서 `getUserMedia`와 `SpeechRecognition`을 동시에 열면 하드웨어 마이크가 `getUserMedia`에 독점되어 `SpeechRecognition`이 무음(0자)만 받는 충돌이 있어, **안드로이드 + SpeechRecognition 지원 브라우저에서는 실시간 글 변환(SpeechRecognition) 단독 우선 모드**로 동작합니다(내 목소리 녹음·다시 듣기는 PC·iPhone(Safari)에서 지원). 직무 음성 입력은 모든 브라우저에서 `getUserMedia` 없이 `SpeechRecognition`만 사용합니다.
>
> ⚡ **v1.3.3 자동 전환 타이밍 최적화**: 말을 멈추고 **약 1.2초** 침묵이면 즉시 자동 완료 → 즉시 코칭 카드 → 짧은 핵심 음성 피드백 → 바로 다음 질문으로 넘어갑니다. `final` 없이 `interim`만 남은 채 인식이 끝나도 마지막 어절까지 승격해 자동 제출하고, **모든 TTS에 글자수 기반 최대 타임아웃 안전장치**를 두어 안드로이드 Chrome에서 TTS `onend`가 누락돼도 절대 멈추지 않습니다. AI 비서 1회 듣기도 `interim`/`onend` 즉시 명령을 실행합니다.

---

## 3. 핵심 기능

### ① 원탭 빨간 마이크 — 녹음 + 실시간 STT
- 화면 안의 큰 빨간/오렌지 🎤 버튼 하나로 PC·iOS Safari에서는 `getUserMedia` + `MediaRecorder` + Web Speech `SpeechRecognition` 즉시 시작. **안드로이드(Chrome 등)에서는 마이크 독점 충돌을 피해 `SpeechRecognition` 단독(실시간 글 변환 우선) 모드**로 동작합니다(타이머 `● 0:00 → 0:01`, 실시간 자막, 1.2초 침묵 감지 자동 완료/제출).
- 말한 내용이 실시간으로 답변 칸에 글로 들어오고, **말을 멈추면 침묵(안드로이드 SR 단독 모드 기본 1.2초)을 감지**해 자동 마무리. 버튼을 다시 누르면 바로 종료.
- **직무 음성 입력(`말로 직무 입력`)은 모든 브라우저에서 `getUserMedia`/`MediaRecorder`/`AudioContext` 없이 `SpeechRecognition`만 단독 실행**합니다.

### ② 내 답변 다시 듣기
- `MediaRecorder` 녹음(Blob URL)을 답변에 붙여, 코칭 카드의 **🔊 내 답변 다시 듣기** 와 리포트의 ‘내 답변 다시 보기’에서 언제든 재생/정지.
- Blob URL은 세션(방문) 동안만 유효하며 서버로 전송되지 않습니다.

### ③ AI 코치 피키(PICKY) — 말 걸면 대화하듯 바로 시작 + 남성/여성 임원 목소리 + 핸즈프리
- 우측 하단 상주 위젯: **헤드셋을 쓴 부엉이 AI 코치 '피키(PICKY)'** (`assets/picky-coach.png`) — v1.4.6에서 정장 남/여 아바타를 교체. 브랜드 마크(topbar·히어로 씰)는 **픽몬(PICKMON)** (`assets/pickmon.png`), 앱 아이콘·파비콘은 v1.4.7부터 **피키(PICKY)**.
  - 대기(호흡·기울임) · 듣는 중(고개 기울임) · 말하는 중(살짝 들썩) · 피드백(반짝임) 상태 애니메이션.
  - 홈의 **남성 임원 / 여성 임원** 선택과 연동 → 임원 면접관 목소리 + 안내 음색이 함께 바뀜(캐릭터는 피키 그대로).
- **로봇을 탭하면 바로 말 걸기(1회 집중 듣기)**: 말풍선으로 먼저 말을 걸고 → 내가 한 말이 말풍선에 실시간으로 글로 보이고 → 비서가 짧고 자연스럽게 대답(TTS·말풍선)하며 해당 면접·화면으로 바로 이동합니다.
  - 말풍선 옆 **⚙️ 설정** 또는 로봇을 **길게 눌러** 설정/명령 칩 시트를 엽니다.
- **항상 듣기(음성 명령)**: 홈·대기 화면에서만 백그라운드로 듣고, 면접 방(`#aiRoom`)에서는 답변 마이크와 겹치지 않게 자동으로 쉬어요. 안드로이드 Chrome의 ‘SpeechRecognition 1개’ 제한에 맞춰 답변 마이크를 켤 때는 로봇 인식기를 먼저 완전히 내립니다. 인식이 2회 연속 실패하면 깜빡임 없이 조용히 멈춥니다.
- **음성 명령 (키보드 타자 0%)** — 말로 전부 조작:
  - 시작: `“삼성전자 면접인데 질문 10개 집중 해줘”`, `“토스 마케팅 면접 10개 해줘”`, `“전략부서 면접 시작”`, `“경영 전략 면접 시작”`, `“영어 면접 시작”`
  - 회사 브리핑: `“삼성전자 기업 정보”`, `“토스 브리핑 보여줘”`
  - 진행: `“잠깐 멈춰”`, `“계속”`, `“다음 질문”`, `“다시 들려줘”`, `“내 답변 들려줘”`, `“답변 수정”`, `“다시 녹음”`, `“제출”`, `“그만”`
  - 설정: `“여성 목소리”`, `“남성 목소리”`, `“음소거”`, `“소리 켜”`, `“질문 5개만”`, `“면접 후기 보여줘”`, `“실전 면접관”`, `“기업 행사”`
  - 인사·마이크 테스트: `“지금 잘 들리나요”`, `“잘 들려”`, `“안녕”`, `“여보세요”`, `“테스트”`, `“피터”` → 다정하게 대화형으로 응답(말풍선+TTS)하고 바로 이어서 들을 준비. 그 밖의 말도 방금 들린 말을 확인해 주며 예시 명령을 안내합니다(“잘 못 알아들었다”고 하지 않음).
- **SpeechRecognition 미지원 브라우저 안내**: 안드로이드 삼성 인터넷 등 `webkitSpeechRecognition`이 없는 브라우저에서는 녹음 버튼 바로 위 `#micStatus`에 **“실시간 글 변환은 Chrome 브라우저에서 열면 바로 돼요 (현재 브라우저에서도 녹음·다시 듣기는 가능)”** 안내를 눈에 띄게 표시합니다.
- **핸즈프리 모드(기본 ON)**: 질문 음성 → 자동 마이크 ON → 침묵 감지 → 자동 제출 → 코칭 음성 피드백 → 다음 질문… 을 자동 반복. 상단 `🤖 핸즈프리 ON/OFF`로 수동 모드 전환.
- 첫 화면 터치 한 번이면 AI 비서 ‘항상 듣기’가 자동으로 켜집니다(음성 명령 대기). AI 비서 시트에서 끄거나 다시 켤 수 있습니다.

### ④ 회사명 · 문항 수까지 알아듣는 10문항 집중 모드
- 음성에서 **회사명 / 직무 / 언어 / 문항 수 / 면접관 유형**을 자동 추출.
- 문항 수 설정(최대 20, 기본 6): 기본 3문항 이후는 **확장 질문 풀**(면접관 3종 × 9문항 + 회사명 동적 삽입)에서 출제, 음성 파일이 없는 확장 질문은 **임원 목소리 TTS(Web Speech)** 로 읽어줍니다.
- 리포트 제목·헤더·진행 바(10칸 등)가 회사명·문항 수에 맞춰 바뀝니다.

### ⑤ 직무 2단계 드릴다운
- 대분류 5개(경영 / 프로덕트·개발 / 비즈니스 / 콘텐츠·미디어 / 신입·인턴·공공) → 클릭하면 세부 직무 4~5개가 열리고, 세부 직무를 누르면 면접 시작.
- 음성으로도 `“경영 전략 면접 시작”`처럼 바로 실행.

### ⑥ 기업 소개 · 평판 · 주요 기사 브리핑
- 면접 화면의 `🏢 기업 브리핑` 버튼, 02 탭(후기·기업정보)의 기업 섹션, 음성 명령(`“삼성전자 기업 정보”`)에서 열림.
- 수록 기업(체험용 예시 데이터): 삼성전자 · 토스 · 크레버스 · 네이버 · 카카오 · 쿠팡 · LG전자 · SK하이닉스 · 현대자동차 · 당근 · 무신사 (그 외 기업은 준비 체크리스트 제공).
- 구성: 회사 소개 · 좋은 평판/준비할 점 · 주요 기사 브리핑 3건 · 면접 포인트 · `이 회사로 면접 시작`.

### ⑦ 멘탈 · 동기부여 · 이미지메이킹 강의
- 03 탭(면접관·코칭): 강의 9개 카드 + 분류 필터(전체/멘탈케어/동기부여/이미지메이킹/면접실전) + `신청하기`(체험 접수, localStorage).
- 04 탭(기업·행사): 대학·기업으로 찾아가는 특강 섹션 + 신청.
- 방지용 대표의 회복탄력성·도전 철학 특강(`“나의 전성기는 아직 오지 않았다”`, `1분 자기소개 스토리`, `압박질문 대응`) 포함.

### ⑧ 4탭 슈퍼앱 골격 (기존 미니앱 기능 계승)
- 01 AI 모의면접(3단계+꼬리질문·실시간 코칭·리포트) · 02 면접 후기(작성/좋아요) · 03 실전 면접관(모의 예약·등록) · 04 기업·행사(문의·매출 시뮬레이터).

---

## 4. 검증

```bash
# Playwright(Chromium) 필요 — 이 환경에서는 추출한 시스템 라이브러리를 LD_LIBRARY_PATH로 지정
LD_LIBRARY_PATH=<syslibs> PLAYWRIGHT_BROWSERS_PATH=<ms-playwright> \
  python3 myeonjeop-on-web/tests/verify_web.py
```

최근 결과: **TOTAL 707 · PASS 707 · FAIL 0** (v1.4.12 경량 홈페이지 오프닝 — 피키(PICKY) 단독 5초 클립(intro-picky.mp4 720×1280 · 1.48MB · faststart · 1종 고정) · 첫 방문 1회 muted playsinline 자동 재생 · 건너뛰기 ✕ · 지금 면접 시작하기 → · 🔇 소리 토글 · ended 자동 닫힘 · 🎬 다시 보기 · 재방문 0초 · 자동 재생 차단 ▶ 폴백 · v1.4.11 소음 환경(환풍기) 사람 목소리 대역 필터(300~3,400Hz) · 적응형 노이즈 플로어 · hold 90ms 즉각 반응 · SR no-speech 즉시 재개 · v1.4.10 면접관 정장 남/여 임원 아바타·스페셜 카드 문안·배치 · v1.4.9 모범답안 3종·무한 변주(SampleGen·EXEC_V149)·의도·전략·코칭·같은 의도 질문 유형 4종 음성/버튼·안드로이드 스마트 보이스 바지인(SmartBarge: getUserMedia echoCancellation + AnalyserNode RMS 350ms/180ms/0.055×2.5 · 웰컴 인사 포함)·밝은 블루 피키 줌인 아이콘 · v1.4.8 AI 답변 끊김·버퍼링 긴급 수정: 안드로이드·삼성 인터넷 에코 자기컷 차단(BARGE_MIC_WATCH)·TTS 문장 청크 이어말하기(취소 없는 연결·60자 상한·ttsMaxMs 60초)·cancel→speak 80ms 가드·듣는 중 UI 중복 제거 · v1.4.7 앱 아이콘 피키(PICKY) 고대비 교체(딥 네이비 #0B172E + 골드 링 #E6B84D) · v1.4.6 AI 코치 피키(PICKY) 아바타 교체·브랜드 마크/앱 아이콘 픽몬(PICKMON)·홈 화면 이름 면접픽·v1.4.5 말 끊기 고도화: VAD onspeechstart 0.1초 컷·캡처 시드·120/70ms 감시 타이밍·에코 필터·“잠깐”/“다른 직무”·비서 SR ko-KR 고정·경력직 역량 면접/딴 거/다른 질문 매칭·한·영 양방향 자동 전환 + QA E2E 13/13 + 정적 검사 + 파서 49케이스 + v1.4 스페셜 파서 7케이스 + v1.4.4 자모 퍼지 파서 + 브라우저 E2E + Fake SpeechRecognition 충돌/재시도 + SpeechRecognition 미지원 브라우저 안내 + v1.3.3 전환 타이밍·interim 승격·TTS 안전 타임아웃 + v1.4 스페셜 경력·임원 트랙·가이드 시트·체크리스트·BSPE·한·영 + 접속 즉시 환영인사(자동 재생 허용/차단·탭 1회 흐름) + v1.4.1 면접방 실시간 음성 명령 인터셉트(언어전환·모범답안·즉시중단·다음질문·가이드)·로봇 버튼·무음 무한루프 방지 + v1.4.2 한국말 전환·영어 방 ko-KR 1회 듣기·🇰🇷 원탭 버튼·interim 즉시 실행(400ms 이내)·“나 그만하고 싶어” 100% 종료·면접방 직무/회사 전환 + v1.4.3 Network-First sw.js·버전 배지·오인식/구어체 ≤60자 방어·#recStatus 실시간 자막·쌍방 티키타카 온보딩(신입→직무→HR·인사 / 영어 인터뷰→임원→EN exec / 그만→중단) + 스크린샷 47장).

검증 범위: 파일/오디오 80개 경로, manifest, 파서 단위 테스트, 원탭 녹음(가짜 마이크) → 실시간 자막 → 침묵 종료 → 자동 제출 → 코칭 카드 → 자동 다음 질문(핸즈프리), 내 답변 다시 듣기(Blob), 멈춤/계속/그만, 한·영 전환, 남·여 목소리·캐릭터, 수동 모드, 10문항 집중(확장 질문 풀·TTS 폴백), 기업 브리핑(모달·02탭·음성), 직무 2단계 드릴다운, 강의·특강 신청, 4탭, 모바일/데스크톱 가로 넘침·겹침 없음, AI 비서 탭→말풍선 대화(실시간 글→자연스러운 대답 TTS→바로 이동), 면접 방에서 로봇 백그라운드 듣기 차단, 답변 인식기 `aborted`/`audio-capture` 재시도·안내, 로봇 깜빡임 제거, SpeechRecognition 미지원 안내 문구·위치. v1.4: 스페셜 경력·임원 트랙(한·영 핵심 13·심화 30·BSPE 4축+90일 가설·역질문 5·체크리스트 10·4부 루브릭·가이드 코칭), 접속 즉시 환영인사·탭 1회 대화 전환·자동 재생 허용 시 무터치 전환.

> 실제 마이크/스피커 음성 품질(실제 사람 목소리 인식, TTS 음색)은 실기기(Chrome Android · Safari iOS)에서 HTTPS 배포 후 확인이 필요합니다.

---

## 5. 배포 (공개 URL 만들기)

정적 파일만으로 동작합니다(서버·DB 없음). 폴더 `myeonjeop-on-web/`을 통째로 올리면 됩니다.

| 채널 | 방법 (클릭 몇 번) | 비고 |
|---|---|---|
| **Netlify Drop** | https://app.netlify.com/drop 에 폴더를 드래그 → 즉시 `https://xxx.netlify.app` URL | 가장 빠름(로그인만) |
| **Vercel** | https://vercel.com/new → 폴더/저장소 Import → Framework “Other” → Deploy | `vercel.json` 불필요 |
| **GitHub Pages** | 새 저장소에 `myeonjeop-on-web/` 내용 push → Settings → Pages → Deploy from branch(main / root) | `https://<계정>.github.io/<repo>/` |
| **Cloudflare Pages** | Direct Upload로 폴더 업로드 | |
| **사내/개인 서버** | `myeonjeop-on-web/`을 정적 호스팅 디렉터리에 복사 | **HTTPS 필수** |

배포 후:
1. 휴대폰 Chrome/Safari로 URL 접속 → 마이크 권한 “허용”.
2. 브라우저 메뉴 → “홈 화면에 추가” → 면접픽(PICK) 아이콘으로 설치(PWA).
3. 첫 화면 터치 → AI 비서 ‘항상 듣기’ 켜짐 → “삼성전자 면접인데 질문 10개 집중 해줘”처럼 말해 시작.

> 이 작업 환경에는 GitHub 연결이 없고(GH_TOKEN 무효) Vercel/Netlify 토큰도 없어, **공개 URL 배포는 실행하지 못했습니다.** 위 채널 중 하나로 폴더만 올리면 됩니다.

---

## 6. 개인정보 · 주의

- 녹음 음성·답변은 **브라우저 안에서만** 사용됩니다(서버 전송 없음). 새로고침하면 녹음 재생(Blob URL)은 사라지고, 리포트·후기·예약·강의 신청만 이 기기의 `localStorage`에 남습니다.
- 기업 브리핑·면접관·후기·강의·매출 시뮬레이터는 **체험용 예시 데이터**이며 실시간 뉴스·사실 검증을 대신하지 않습니다. 실제 서비스 전 공개 정보 기반 검수·업데이트(또는 뉴스 API 연동)가 필요합니다.
- AI는 ‘합격 확률’을 단정하지 않고 면접 준비도·개선점을 제시합니다.
