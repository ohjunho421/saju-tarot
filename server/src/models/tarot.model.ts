import { Element } from './saju.model';

export type TarotSuit = 'major' | 'wands' | 'cups' | 'swords' | 'pentacles';

// 타로 슈트와 오행 매칭
export const SUIT_TO_ELEMENT: Record<TarotSuit, Element | null> = {
  major: null, // 메이저 아르카나는 복합적
  wands: '목', // 지팡이 = 목(木)
  cups: '화', // 컵 = 화(火) - 감정, 열정
  swords: '금', // 검 = 금(金)
  pentacles: '토' // 펜타클 = 토(土)
};

export interface TarotCard {
  id: string;
  name: string;
  nameKo: string;
  number: number;
  suit: TarotSuit;
  element: Element | null;
  uprightMeaning: string;
  reversedMeaning: string;
  uprightKeywords: string[];
  reversedKeywords: string[];
  description: string;
  imageUrl?: string;
}

export interface DrawnCard {
  card: TarotCard;
  position: number;
  isReversed: boolean;
  positionMeaning: string;
}

export type SpreadType = 'one-card' | 'two-card' | 'three-card' | 'celtic-cross' | 'saju-custom' | 'six-months' | 'yes-no' | 'problem-solution' | 'compatibility' | 'daily-fortune' | 'tomorrow-fortune' | 'custom' | 'love-followup';

// 사용자와 대화로 만든 맞춤 배치의 자리 (spreadType === 'custom')
export interface CustomPosition {
  label: string;    // 자리 이름 (10자 이내)
  meaning: string;  // 이 자리에서 보는 것 (한 문장)
}

// 오늘·내일의 운세 뒤에 이어 보는 연애운 추가 리딩 (spreadType === 'love-followup')
// 연애 상태에 따라 세 자리의 이름이 달라진다.
// 화면 client/src/components/cardSelectionConfig.ts(LOVE_FOLLOWUP_POSITIONS)와 같아야 선택 안내와 AI 해석 자리가 맞는다
export type LoveStatus = 'single' | 'crush' | 'couple';
export type FortuneDay = '오늘' | '내일';

export const LOVE_STATUS_TEXT: Record<LoveStatus, string> = {
  single: '지금 혼자예요',
  crush: '지금 썸을 타거나 짝사랑 중이에요',
  couple: '지금 연인이 있어요',
};

export function getLoveFollowupPositions(status: LoveStatus, day: FortuneDay): string[] {
  switch (status) {
    case 'single': return ['지금 내 연애 기운', '인연이 오는 곳', `${day} 해볼 일`];
    case 'crush': return ['그 사람의 마음', '다가가도 될까', `${day} 해볼 일`];
    case 'couple': return ['두 사람의 분위기', '상대의 마음', `${day} 해볼 일`];
  }
}

export function isLoveStatus(value: unknown): value is LoveStatus {
  return value === 'single' || value === 'crush' || value === 'couple';
}

// 초보자용 "쉽게 보기" 구조화 해석 (결과 화면 도식에 사용)
export type EasyTone = 'good' | 'neutral' | 'caution';
export type EasySignal = 'go' | 'wait' | 'caution';

export interface EasyCard {
  position: string;  // 자리 이름 (예: 현재)
  cardName: string;  // 카드 한글 이름
  oneLine: string;   // 이 카드가 말하는 것 한 문장
  forMe: string;     // 나에게는 이렇게 받아들이기
  action: string;    // 오늘 해볼 한 가지
  tone: EasyTone;
}

export interface EasyReading {
  headline: string;  // 한 줄 결론
  signal: EasySignal;
  cards: EasyCard[];
}

export interface TarotReading {
  id: string;
  spreadType: SpreadType;
  question?: string;
  drawnCards: DrawnCard[];
  interpretation: string;
  advice: string;
  createdAt: Date;
}

// 스프레드 포지션 정의
export const SPREAD_POSITIONS: Record<SpreadType, string[]> = {
  'one-card': ['현재 상황'],
  'two-card': ['선택지 A', '선택지 B'],  // A vs B 비교용
  'three-card': ['과거', '현재', '미래'],
  'celtic-cross': [
    '현재 상황',
    '장애물/도전',
    '의식적 목표',
    '무의식적 영향',
    '과거',
    '가까운 미래',
    '자신의 태도',
    '외부 영향',
    '희망과 두려움',
    '최종 결과'
  ],
  'saju-custom': ['목(木) 기운', '화(火) 기운', '토(土) 기운', '금(金) 기운', '수(水) 기운'],
  'six-months': ['이번 달', '다음 달', '2개월 후', '3개월 후', '4개월 후', '5개월 후'],
  'yes-no': ['답변'],  // 간단한 예/아니오 질문용
  'problem-solution': ['문제의 원인', '해결책'],  // 문제-해결 구조
  'compatibility': ['나의 기운', '상대방의 기운', '두 사람의 관계', '앞으로의 흐름'],  // 궁합 전용
  'daily-fortune': ['총운', '금전운', '연애운'],  // 오늘의 운세
  'tomorrow-fortune': ['총운', '금전운', '연애운'],  // 내일의 운세 (해석 날짜만 내일)
  'custom': [],  // 맞춤 배치: 자리는 요청마다 customPositions로 받는다
  'love-followup': []  // 연애운 추가 리딩: 자리는 연애 상태에 따라 getLoveFollowupPositions로 정한다
};

// 스프레드 설명 (AI 추천 시 사용)
export const SPREAD_DESCRIPTIONS: Record<SpreadType, { name: string; description: string; bestFor: string }> = {
  'one-card': {
    name: '원 카드',
    description: '한 장의 카드로 핵심 메시지를 전달',
    bestFor: '오늘의 운세, 간단한 조언, 현재 에너지 확인'
  },
  'two-card': {
    name: '투 카드 (A vs B)',
    description: '두 장의 카드로 두 가지 선택지를 비교',
    bestFor: 'A와 B 중 선택, 두 가지 옵션 비교, 양자택일 고민'
  },
  'three-card': {
    name: '쓰리 카드',
    description: '세 장으로 상황의 흐름을 파악',
    bestFor: '과거-현재-미래 흐름, 상황 분석, 결정의 결과 예측'
  },
  'celtic-cross': {
    name: '켈틱 크로스',
    description: '열 장으로 복잡한 상황을 깊이 분석',
    bestFor: '복잡한 관계, 인생의 큰 결정, 종합적 상황 파악'
  },
  'saju-custom': {
    name: '사주 오행',
    description: '다섯 장으로 오행 에너지와 연결',
    bestFor: '타고난 기운 분석, 오행 균형, 본질적 운세'
  },
  'six-months': {
    name: '6개월 흐름',
    description: '여섯 장으로 월별 흐름을 조망',
    bestFor: '장기적 계획, 시기별 운세, 변화의 타이밍'
  },
  'yes-no': {
    name: '예/아니오',
    description: '한 장으로 명확한 답변 제시',
    bestFor: '단순한 예/아니오 질문, 직관적 판단'
  },
  'problem-solution': {
    name: '문제-해결',
    description: '두 장으로 문제의 원인과 해결책 제시',
    bestFor: '현재 어려움의 원인 파악, 구체적 해결 방안'
  },
  'compatibility': {
    name: '궁합 리딩',
    description: '네 장으로 두 사람의 에너지와 관계 흐름 분석',
    bestFor: '연인/배우자 궁합, 이성 관계 탐색, 두 사람의 미래'
  },
  'daily-fortune': {
    name: '오늘의 운세',
    description: '세 장으로 오늘 하루의 총운, 금전운, 연애운을 확인',
    bestFor: '오늘의 전체 운세, 일일 금전/연애 흐름, 하루의 방향'
  },
  'tomorrow-fortune': {
    name: '내일의 운세',
    description: '세 장으로 내일 하루의 총운, 금전운, 연애운을 미리 확인',
    bestFor: '내일의 전체 운세, 내일 일정 준비, 하루 앞의 방향'
  },
  'custom': {
    name: '맞춤 배치',
    description: '사용자와 대화하며 질문에 맞게 만든 2~7장 배치',
    bestFor: '고정 배치로 담기 어려운 질문 (선택지 3개 이상, 여러 측면을 함께 보는 질문)'
  },
  'love-followup': {
    name: '연애운 더 보기',
    description: '오늘·내일의 운세 뒤에 연애 상태를 듣고 세 장으로 연애운을 더 깊게 확인',
    bestFor: '오늘·내일의 운세 결과 화면에서만 시작 (추천 대상 아님)'
  }
};
