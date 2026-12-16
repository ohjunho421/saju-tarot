import { useEffect, useState } from 'react';
import type { IntegratedReading, LoveStatus } from '../types';
import { RotateCcw, ChevronDown, ChevronUp } from 'lucide-react';
import ChatBot from './ChatBot';
import EasyReadingView from './EasyReadingView';
import ReadingVoicePlayer from './ReadingVoicePlayer';
import { formatPoints, readingPrice, usePointsStore } from '../stores/points';

interface IntegratedResultProps {
  reading: IntegratedReading;
  onReset: () => void;
  // 오늘·내일의 운세 뒤에 연애 상태를 골라 연애운을 이어 본다 (없으면 버튼을 숨긴다)
  onLoveFollowup?: (status: LoveStatus) => void;
}

const LOVE_STATUS_CHOICES: { status: LoveStatus; label: string; hint: string }[] = [
  { status: 'single', label: '지금 혼자예요', hint: '새 인연이 오는 곳' },
  { status: 'crush', label: '썸·짝사랑 중이에요', hint: '그 사람의 마음' },
  { status: 'couple', label: '연인이 있어요', hint: '두 사람의 분위기' },
];

// 오늘·내일의 운세 제목 아래 날짜 (dayOffset=1이면 내일)
function fortuneDate(dayOffset: number): string {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  return date.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
}

export default function IntegratedResult({ reading, onReset, onLoveFollowup }: IntegratedResultProps) {
  const { drawnCards, interpretation, elementalHarmony, personalizedAdvice, adviceCardInterpretation, compatibilityReading, easyReading, question, spreadType } = reading;
  const isFortune = spreadType === 'daily-fortune' || spreadType === 'tomorrow-fortune';
  // 유료 전환 전(paid=false)에는 요금을 표시하지 않는다
  const loveFollowupPrice = usePointsStore((state) =>
    state.paid ? readingPrice(state.prices, 'love-followup', false, state.usedFreeToday) : null
  );

  // 아코디언 상태 관리
  const [expandedSections, setExpandedSections] = useState({
    summary: true,
    cards: true, // 카드를 기본으로 펼쳐서 보여줌
    interpretation: false, // 긴 상세 해석은 "쉽게 보기" 아래에 접어둠
    harmony: false,
    advice: false,
    adviceCard: false,
    compatibility: true // 궁합 리딩 기본 펼침
  });

  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };

  // localStorage에 히스토리 저장
  useEffect(() => {
    try {
      const historyItem = {
        id: reading.readingId || Date.now().toString(),
        question,
        spreadType,
        drawnCards,
        interpretation,
        elementalHarmony,
        personalizedAdvice,
        adviceCardInterpretation,
        compatibilityReading,
        easyReading,
        createdAt: new Date().toISOString(),
      };
      
      // 기존 히스토리 가져오기
      const savedHistory = localStorage.getItem('tarot_history');
      const history = savedHistory ? JSON.parse(savedHistory) : [];
      
      // 새 항목을 맨 앞에 추가 (최신순). 연애운 추가 리딩에서 운세 결과로 돌아와 다시 열려도 같은 리딩은 한 번만 남긴다
      const updatedHistory = [historyItem, ...history.filter((item: { id?: string }) => item?.id !== historyItem.id)].slice(0, 50); // 최대 50개까지만 저장
      
      localStorage.setItem('tarot_history', JSON.stringify(updatedHistory));
    } catch (err) {
      // 히스토리 저장 실패 시 무시
    }
  }, [reading]);
  
  // 조언 카드와 일반 카드 분리
  const adviceCard = drawnCards.find(dc => dc.positionMeaning === '조언 카드');
  const mainCards = drawnCards.filter(dc => dc.positionMeaning !== '조언 카드');

  // interpretation을 요약과 세부로 분리 (===CARD_DETAILS=== 구분자 사용)
  const getSummary = (text: string) => {
    if (text.includes('===CARD_DETAILS===')) {
      return text.split('===CARD_DETAILS===')[0].trim();
    }
    // fallback: 첫 번째 문단
    const lines = text.split('\n\n');
    return lines[0] || text.substring(0, 200);
  };

  const getDetailedContent = (text: string) => {
    if (text.includes('===CARD_DETAILS===')) {
      return text.split('===CARD_DETAILS===')[1]?.trim() || '';
    }
    // fallback: 나머지 문단
    const lines = text.split('\n\n');
    return lines.slice(1).join('\n\n') || text.substring(200);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4 md:space-y-6 px-4">
      {/* 헤더 */}
      <div className="text-center">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">
          {spreadType === 'daily-fortune' ? '☀️ 오늘의 운세' : spreadType === 'tomorrow-fortune' ? '🌙 내일의 운세' : '통합 해석 결과'}
        </h1>
        <p className="text-sm md:text-base text-white/70">
          {spreadType === 'daily-fortune' || spreadType === 'tomorrow-fortune'
            ? `${fortuneDate(spreadType === 'tomorrow-fortune' ? 1 : 0)} · 사주 맞춤 운세`
            : '사주 만세력과 타로의 조화'}
        </p>
      </div>

      {/* 상담사 목소리로 듣기 (서버에 목소리 기능이 켜져 있을 때만 보임) */}
      {reading.readingId && <ReadingVoicePlayer key={reading.readingId} readingId={reading.readingId} />}

      {/* 요약 섹션 */}
      <div className="card bg-gradient-to-br from-mystical-gold/20 to-primary-600/20 border-2 border-mystical-gold/50">
        <button
          onClick={() => toggleSection('summary')}
          className="w-full flex items-center justify-between mb-3 md:mb-4"
        >
          <h2 className="text-xl md:text-2xl font-bold flex items-center gap-2">
            <span>✨</span>
            <span>핵심 요약</span>
          </h2>
          {expandedSections.summary ? (
            <ChevronUp className="w-5 h-5 md:w-6 md:h-6 text-mystical-gold flex-shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 md:w-6 md:h-6 text-mystical-gold flex-shrink-0" />
          )}
        </button>
        {expandedSections.summary && (
          <div className="text-white/90 leading-loose text-base md:text-lg whitespace-pre-wrap break-keep animate-slideDown">
            {getSummary(interpretation)}
          </div>
        )}
      </div>

      {/* 쉽게 보기: 결론 신호 + 카드 흐름 도식 + 카드별 3단계 풀이 */}
      <EasyReadingView drawnCards={drawnCards} easyReading={easyReading} spreadType={spreadType} />

      {/* 뽑힌 타로 카드 - 확대된 영역 */}
      <div className="card bg-gradient-to-br from-purple-600/10 to-indigo-600/10 border-2 border-purple-500/30">
        <button
          onClick={() => toggleSection('cards')}
          className="w-full flex items-center justify-between mb-4 md:mb-6"
        >
          <h2 className="text-xl md:text-2xl font-bold flex items-center gap-2">
            <span>🎴</span>
            <span>선택한 타로 카드</span>
          </h2>
          {expandedSections.cards ? (
            <ChevronUp className="w-5 h-5 md:w-6 md:h-6 flex-shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 md:w-6 md:h-6 flex-shrink-0" />
          )}
        </button>
        {expandedSections.cards && (
          <div className="max-h-[600px] overflow-y-auto">
            <div className="flex flex-wrap justify-center gap-4 md:gap-6 animate-slideDown p-4">
              {mainCards.map(({ card, position, isReversed, positionMeaning }) => (
                <div key={position} className="flex flex-col items-center w-40 md:w-48">
                  <div className={`bg-gradient-to-br from-white/10 to-white/5 rounded-xl p-4 md:p-6 mb-3 border-2 border-mystical-gold/30 shadow-lg hover:shadow-mystical-gold/20 transition-all hover:scale-105 ${isReversed ? 'rotate-180' : ''}`}>
                    {card.imageUrl ? (
                      <img 
                        src={card.imageUrl} 
                        alt={card.nameKo}
                        className="w-full h-auto rounded-lg min-h-[200px] object-cover"
                        onError={(e) => {
                          const target = e.currentTarget;
                          const parent = target.parentElement;
                          if (parent) {
                            target.style.display = 'none';
                            const fallback = parent.querySelector('.fallback-icon');
                            if (fallback) {
                              fallback.classList.remove('hidden');
                            }
                          }
                        }}
                      />
                    ) : null}
                    <div className={`fallback-icon ${card.imageUrl ? 'hidden' : ''} text-7xl md:text-8xl flex items-center justify-center min-h-[200px]`}>🎴</div>
                  </div>
                  <div className="text-center space-y-1">
                    <p className="text-base md:text-lg font-bold text-mystical-gold">{card.nameKo}</p>
                    <p className="text-xs md:text-sm text-white/70">{positionMeaning}</p>
                    {isReversed && (
                      <p className="text-xs text-red-400 font-semibold">⚠️ 역방향</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 조언 카드 (별도 표시) */}
      {adviceCard && (
        <div className="card bg-gradient-to-br from-mystical-gold/20 to-primary-600/20 border-2 border-mystical-gold/50">
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <span className="text-mystical-gold">✨</span>
            조언 카드
          </h2>
          <div className="flex flex-col md:flex-row items-center gap-6">
            <div className={`text-center ${adviceCard.isReversed ? 'rotate-180' : ''}`}>
              <div className="bg-mystical-gold/30 rounded-lg p-6 border-2 border-mystical-gold overflow-hidden">
                {adviceCard.card.imageUrl ? (
                  <img 
                    src={adviceCard.card.imageUrl} 
                    alt={adviceCard.card.nameKo}
                    className="w-full max-w-[200px] h-auto rounded-lg mb-3 mx-auto min-h-[250px] object-cover"
                    onError={(e) => {
                      const target = e.currentTarget;
                      const parent = target.parentElement;
                      if (parent) {
                        target.style.display = 'none';
                        const fallback = parent.querySelector('.fallback-advice-icon');
                        if (fallback) {
                          fallback.classList.remove('hidden');
                        }
                      }
                    }}
                  />
                ) : null}
                <div className={`fallback-advice-icon ${adviceCard.card.imageUrl ? 'hidden' : ''} text-8xl mb-3 flex items-center justify-center min-h-[250px]`}>🎴</div>
                <p className="text-lg font-bold text-mystical-gold">{adviceCard.card.nameKo}</p>
                <p className="text-sm text-white/80">{adviceCard.card.name}</p>
              </div>
              {adviceCard.isReversed && (
                <p className="text-sm text-red-400 mt-2">역방향</p>
              )}
            </div>
            <div className="flex-1">
              <div className="bg-white/10 rounded-lg p-4">
                <p className="text-white/90 leading-relaxed">
                  {adviceCard.isReversed ? adviceCard.card.reversedMeaning : adviceCard.card.uprightMeaning}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(adviceCard.isReversed ? adviceCard.card.reversedKeywords : adviceCard.card.uprightKeywords).map((keyword, i) => (
                    <span key={i} className="px-3 py-1 bg-mystical-gold/30 text-mystical-gold rounded-full text-sm">
                      {keyword}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 상세 해석 */}
      {/* AI가 생성한 각 카드 상세 해석 (그림 설명 + 사주 연결 포함) */}
        <div className="card bg-gradient-to-br from-primary-600/10 to-purple-600/10 border-2 border-primary-500/30">
          <button
            onClick={() => toggleSection('interpretation')}
            className="w-full flex items-center justify-between mb-3 md:mb-4"
          >
            <h2 className="text-xl md:text-2xl font-bold flex items-center gap-2">
              <span>🔮</span>
              <span className="text-left">카드가 말해주는 이야기 <span className="text-sm font-normal text-white/60">자세히</span></span>
            </h2>
            {expandedSections.interpretation ? (
              <ChevronUp className="w-5 h-5 md:w-6 md:h-6 flex-shrink-0" />
            ) : (
              <ChevronDown className="w-5 h-5 md:w-6 md:h-6 flex-shrink-0" />
            )}
          </button>
          {expandedSections.interpretation && (
            <div className="text-white/90 leading-loose text-base md:text-lg whitespace-pre-wrap break-keep animate-slideDown" style={{ wordBreak: 'keep-all' }}>
              {getDetailedContent(interpretation)}
            </div>
          )}
        </div>

        {/* 오행의 흐름 */}
        <div className="card">
          <button
            onClick={() => toggleSection('harmony')}
            className="w-full flex items-center justify-between mb-3 md:mb-4"
          >
            <h2 className="text-xl md:text-2xl font-bold flex items-center gap-2">
              <span>🌊</span>
              <span>오행의 흐름</span>
            </h2>
            {expandedSections.harmony ? (
              <ChevronUp className="w-5 h-5 md:w-6 md:h-6 flex-shrink-0" />
            ) : (
              <ChevronDown className="w-5 h-5 md:w-6 md:h-6 flex-shrink-0" />
            )}
          </button>
          {expandedSections.harmony && (
            <div className="text-white/90 leading-loose text-base md:text-lg whitespace-pre-wrap break-keep animate-slideDown" style={{ wordBreak: 'keep-all' }}>
              {elementalHarmony}
            </div>
          )}
        </div>

        {/* 실천할 수 있는 조언 */}
        <div className="card bg-gradient-to-br from-primary-600/20 to-mystical-gold/20">
          <button
            onClick={() => toggleSection('advice')}
            className="w-full flex items-center justify-between mb-3 md:mb-4"
          >
            <h2 className="text-xl md:text-2xl font-bold flex items-center gap-2">
              <span>💡</span>
              <span className="text-left">실천할 수 있는 조언</span>
            </h2>
            {expandedSections.advice ? (
              <ChevronUp className="w-5 h-5 md:w-6 md:h-6 flex-shrink-0" />
            ) : (
              <ChevronDown className="w-5 h-5 md:w-6 md:h-6 flex-shrink-0" />
            )}
          </button>
          {expandedSections.advice && (
            <div className="text-white/90 leading-loose text-base md:text-lg whitespace-pre-wrap break-keep animate-slideDown" style={{ wordBreak: 'keep-all' }}>
              {personalizedAdvice}
            </div>
          )}
        </div>

        {/* 조언 카드의 메시지 */}
        {adviceCardInterpretation && (
          <div className="card bg-gradient-to-br from-mystical-gold/30 to-primary-600/30 border-2 border-mystical-gold">
            <button
              onClick={() => toggleSection('adviceCard')}
              className="w-full flex items-center justify-between mb-4"
            >
              <h2 className="text-2xl font-bold flex items-center gap-2">
                <span className="text-mystical-gold">✨</span>
                조언 카드의 메시지
              </h2>
              {expandedSections.adviceCard ? (
                <ChevronUp className="w-6 h-6 text-mystical-gold" />
              ) : (
                <ChevronDown className="w-6 h-6 text-mystical-gold" />
              )}
            </button>
            {expandedSections.adviceCard && (
              <div className="text-white/90 leading-loose text-lg whitespace-pre-wrap break-keep animate-slideDown" style={{ wordBreak: 'keep-all' }}>
                {adviceCardInterpretation}
              </div>
            )}
          </div>
        )}

        {/* 궁합 리딩 */}
        {compatibilityReading && (
          <div className="card bg-gradient-to-br from-pink-600/20 to-rose-600/20 border-2 border-pink-500/40">
            <button
              onClick={() => toggleSection('compatibility')}
              className="w-full flex items-center justify-between mb-4"
            >
              <h2 className="text-xl md:text-2xl font-bold flex items-center gap-2">
                <span>💑</span>
                <span>궁합 분석</span>
              </h2>
              {expandedSections.compatibility ? (
                <ChevronUp className="w-5 h-5 md:w-6 md:h-6 text-pink-400 flex-shrink-0" />
              ) : (
                <ChevronDown className="w-5 h-5 md:w-6 md:h-6 text-pink-400 flex-shrink-0" />
              )}
            </button>
            {expandedSections.compatibility && (
              <div className="text-white/90 leading-loose text-base md:text-lg whitespace-pre-wrap break-keep animate-slideDown" style={{ wordBreak: 'keep-all' }}>
                {compatibilityReading}
              </div>
            )}
          </div>
        )}

        {/* 연애운 더 보기: 오늘·내일의 운세 뒤에 연애 상태를 듣고 카드 세 장을 더 뽑는다 */}
        {isFortune && onLoveFollowup && (
          <section className="card border border-pink-400/30 bg-gradient-to-br from-pink-600/15 to-primary-600/15" aria-labelledby="love-followup-title">
            <h2 id="love-followup-title" className="text-xl md:text-2xl font-bold flex items-center gap-2">
              <span aria-hidden="true">💕</span>
              <span>연애운, 더 깊게 볼까요?</span>
            </h2>
            <p className="mt-2 text-white/75 text-sm md:text-base break-keep">
              지금 연애 상태를 골라 주시면 카드 세 장을 더 뽑아서 그 상황에 맞게 {spreadType === 'tomorrow-fortune' ? '내일' : '오늘'}의 연애운을 자세히 봐 드려요.
              {loveFollowupPrice !== null && loveFollowupPrice > 0 && (
                <span className="text-mystical-gold"> ({formatPoints(loveFollowupPrice)})</span>
              )}
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {LOVE_STATUS_CHOICES.map(({ status, label, hint }) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => onLoveFollowup(status)}
                  className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-left transition-colors hover:border-pink-300/60 hover:bg-pink-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-pink-300"
                >
                  <span className="block font-semibold">{label}</span>
                  <span className="mt-0.5 block text-xs text-white/55">{hint}까지 봐요</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 챗봇 */}
        <ChatBot reading={reading} />

      {/* 액션 버튼 */}
      <div className="flex flex-wrap gap-4 justify-center">
        <button
          onClick={onReset}
          className="btn-primary flex items-center gap-2"
        >
          <RotateCcw className="w-5 h-5" />
          새로운 리딩 시작
        </button>
      </div>

      {/* 면책 조항 */}
      <div className="text-center text-white/50 text-sm mt-8 p-4 border-t border-white/20">
        <p>⚠️ 본 해석은 엔터테인먼트 목적으로 제공되며, 의료·법률·재정 조언이 아닙니다.</p>
        <p className="mt-1">운세는 참고용이며 최종 결정은 본인의 판단에 따라 이루어져야 합니다.</p>
      </div>

      <style>{`
        @keyframes slideDown {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .animate-slideDown {
          animation: slideDown 0.3s ease-out forwards;
        }
      `}</style>
    </div>
  );
}
