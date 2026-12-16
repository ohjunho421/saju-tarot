import prisma from './prisma';
import { cleanSpreadText } from './custom-spread';

// 이전 리딩을 다음 리딩·챗봇 프롬프트 재료로 정리
// 저장된 값도 사용 시 다시 정리한다 (cleanSpreadText: 보이지 않는 문자·따옴표·줄바꿈 제거 + 길이 제한)
const describeDrawnCard = (dc: unknown): string => {
  if (!dc || typeof dc !== 'object') return '';
  const { positionMeaning, isReversed, card } = dc as { positionMeaning?: unknown; isReversed?: unknown; card?: { nameKo?: unknown } };
  const name = cleanSpreadText(card?.nameKo, 30);
  if (!name) return '';
  const position = cleanSpreadText(positionMeaning, 30);
  return `${position ? `${position}:` : ''}${name}(${isReversed === true ? '역' : '정'})`;
};

export function toPreviousReading(r: { question: string; createdAt: Date; interpretation: string; drawnCards: unknown; easyReading: unknown }) {
  const cards = Array.isArray(r.drawnCards) ? r.drawnCards.map(describeDrawnCard).filter(Boolean).join(', ') : '';
  const headline = r.easyReading && typeof r.easyReading === 'object'
    ? (r.easyReading as { headline?: unknown }).headline
    : undefined;
  return {
    date: r.createdAt.toISOString().split('T')[0],
    question: cleanSpreadText(r.question, 200),
    // interpretation은 "요약 ===CARD_DETAILS=== 상세" 형식이라 요약만 쓴다
    summary: cleanSpreadText(r.interpretation.split('===CARD_DETAILS===')[0], 300),
    cards: cleanSpreadText(cards, 300),
    headline: cleanSpreadText(headline, 60)
  };
}

export type PreviousReadingContext = ReturnType<typeof toPreviousReading>;

// 최근 리딩 3개 (리딩 흐름 연결용, 리딩과 챗봇이 같은 기준을 쓴다)
// 오늘·내일의 운세(와 거기서 이어 본 연애운 추가 리딩)는 고민 흐름이 없고 매일 쌓이면 실제 고민 리딩을 밀어내므로 제외
// excludeReadingId: 챗봇에서 지금 보고 있는 리딩은 이력에서 뺀다
export async function findRecentReadings(userId: string, excludeReadingId?: string): Promise<PreviousReadingContext[] | null> {
  const recentReadings = await prisma.reading.findMany({
    where: {
      userId,
      spreadType: { notIn: ['daily-fortune', 'tomorrow-fortune', 'love-followup'] },
      ...(excludeReadingId ? { id: { not: excludeReadingId } } : {})
    },
    orderBy: { createdAt: 'desc' },
    take: 3,
    select: {
      question: true,
      createdAt: true,
      interpretation: true,
      drawnCards: true,
      easyReading: true
    }
  });
  // 컨텍스트 생성 (질문 + 그때 카드 + 한 줄 결론 + 요약)
  return recentReadings.length > 0 ? recentReadings.map(toPreviousReading) : null;
}
