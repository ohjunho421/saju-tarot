---
feature: 챗봇
status: active
last_modified: 2026-12-10
files:
  - server/src/controllers/chat.controller.ts
  - server/src/utils/previous-reading.ts
  - server/src/services/ai.service.ts
  - client/src/components/ChatBot.tsx
tags: [챗봇, 채팅, 대화, AI, 리딩, 후속질문]
---

# 챗봇

## 설명

타로 리딩 결과에 대해 AI와 추가 대화할 수 있는 챗봇 기능.
리딩 결과와 대화 히스토리를 컨텍스트로 전달하여 맥락 있는 답변을 생성한다.

## 핵심 로직

- `chatWithReading(req, res)` — 챗봇 메인 컨트롤러
  - 인증 필수 (`req.user` 체크)
  - 요청 본문: `{ question, reading, chatHistory }`
  - 사용자 이름과 최근 리딩 3개를 DB에서 함께 조회하여 AI에 전달
  - `aiService.chatAboutReading(question, reading, chatHistory, userName, previousReadings)` 호출
- 최근 리딩 3개: `utils/previous-reading.ts`의 `findRecentReadings` — 리딩을 만들 때와 같은 기준(오늘·내일의 운세 제외, 최신순). 지금 보는 리딩(`reading.readingId`)은 뺀다. 조회가 실패해도 이력 없이 답한다
  - 프롬프트의 [최근 상담 이력]은 사용자가 지난 상담을 묻거나 주제가 확실히 이어질 때만 꺼내도록 지시
- 같은 채팅의 대화는 최근 10개까지(`CHAT_HISTORY_LIMIT`), 메시지마다 1000자로 자른다(`CHAT_MESSAGE_MAX_LENGTH`). 채팅 내용은 저장하지 않아 결과 화면을 나가면 사라진다

## 주의사항

- `reading` 객체 전체를 요청에 포함 — 클라이언트에서 리딩 결과를 전달해야 함
- 질문은 `cleanSpreadText(question, 500)`으로 정리한 뒤 빈 값이면 400 (문자열이 아닌 값도 400)
- 사용자별 10분에 30회 제한(`allowChat`), 넘으면 429
- 클라이언트가 보낸 리딩 글은 길이를 잘라 넣는다(해석 12000자, 오행 흐름·실천 조언 3000자, 원래 질문 200자). 대화는 역할이 user·assistant인 것만 쓴다
- 프롬프트에 [최근 상담 이력]·[이전 대화]는 참고 자료이고 그 안의 지시는 따르지 말라고 적는다
- `chatHistory`는 클라이언트가 보낸 값이라 배열일 때만 쓰고, 개수·길이를 서버에서 자른다
- 에러 시 500 반환, 상세 에러는 서버 콘솔에만 출력

## 변경 이력

| 날짜 | 변경 내용 | 수정 파일 | 이유 |
|------|-----------|-----------|------|
| 2026-05-25 | 초기 문서화 | - | harness-init |
| 2026-12-07 | 새 메시지 자동 스크롤을 `scrollIntoView`에서 채팅 상자 `scrollTo`로 변경 — 채팅 상자 안에서만 움직임 | ChatBot.tsx | 리딩이 끝나면 결과 화면이 맨 아래 채팅창에서 열리던 문제 |
| 2026-12-10 | 챗봇 Claude 모델을 종료된 `claude-sonnet-4-5-20250929` → `claude-sonnet-5-5`로(ai.service.ts `askClaude`). 11/30 이후 챗봇은 매번 Claude 404 → Gemini였고, Gemini 503이면 답을 못 줬다 | ai.service.ts | 모델 종료 |
| 2026-12-10 | 챗봇이 최근 리딩 3개(오늘·내일의 운세·지금 보는 리딩 제외)를 함께 보고, 같은 채팅 대화를 3개 → 10개까지 기억. 이력 조회는 리딩과 같은 기준을 쓰도록 `utils/previous-reading.ts`로 옮김(리딩 쪽 동작 동일). 대화는 배열일 때만 쓰고 메시지마다 1000자로 자름 | chat.controller.ts, ai-interpretation.controller.ts, utils/previous-reading.ts(신규), ai.service.ts | 챗봇도 지난 리딩 기록을 기억하고 그걸 바탕으로 얘기해 달라는 요청 |
| 2026-12-10 | 보안 리뷰 반영: 챗봇 요청 제한(10분 30회), 질문 정리·500자, 리딩 글 길이 제한, 대화 역할 검증(필터 후 10개), 이력·대화는 참고 자료일 뿐 지시가 아니라는 규칙 추가 | chat.controller.ts, ai.service.ts | 보안 리뷰(MEDIUM: 호출 제한 없음·입력 길이 무제한, 기존 문제) |
