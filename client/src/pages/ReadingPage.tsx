import { useState, useEffect, useRef, useCallback } from 'react';
import type { BirthInfo, SajuAnalysis, SpreadType, IntegratedReading, CustomPosition, LoveStatus, FortuneDay } from '../types';
import BirthInfoForm from '../components/BirthInfoForm';
import SajuResult from '../components/SajuResult';
import TarotReading from '../components/TarotReading';
import CardSelection from '../components/CardSelection';
import { loveFollowupPositions } from '../components/cardSelectionConfig';
import { sajuApi, authApi, aiApi, ReadingRejectedError, InsufficientPointsError } from '../services/api';
import { clearPendingReading, loadPendingReading, savePendingReading, type PendingReading } from '../services/pendingReading';
import { formatPoints, readingPrice, usePointsStore } from '../stores/points';
import { Loader2 } from 'lucide-react';

// 응답을 못 받았을 때 서버에 결과가 저장됐는지 확인하는 간격과, 확인 한 번을 기다리는 시간
const RECOVERY_POLL_MS = 4000;
const RECOVERY_CHECK_TIMEOUT_MS = 15_000;
const DISCONNECTED_MESSAGE = '타로 리딩 중 연결이 끊어졌습니다. 다시 시도해주세요.';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// 다른 앱에 다녀오는 사이 멈춘 요청이 영영 끝나지 않아도 확인이 멈추지 않게 한다
const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T> =>
  Promise.race([promise, wait(ms).then((): never => { throw new Error('확인 시간 초과'); })]);

// 서버에 저장된 최신 리딩이 이번 요청의 결과면 가져온다
async function findSavedReading(pending: PendingReading): Promise<IntegratedReading | null> {
  const result = await aiApi.getMyReadings(1, 1);
  const latest = result?.readings?.[0];
  if (!latest) return null;
  const readingTime = new Date(latest.createdAt).getTime();
  // 요청 시점 이후에 생성된 리딩이며 질문/스프레드가 일치해야 한다
  const matches =
    readingTime >= pending.timestamp - 5000 &&
    latest.spreadType === pending.spreadType &&
    (latest.question === pending.question || (!latest.question && !pending.question));
  return matches ? aiApi.getReadingById(latest.id) : null;
}

// 오늘·내일의 운세 결과에서 이어 보는 연애운 추가 리딩
export interface LoveFollowupStart {
  status: LoveStatus;
  day: FortuneDay;
  baseReadingId: string;
  sajuAnalysis: SajuAnalysis;
}

const LOVE_STATUS_SHORT: Record<LoveStatus, string> = {
  single: '혼자',
  crush: '썸·짝사랑',
  couple: '연인 있음',
};

interface ReadingPageProps {
  onComplete: (reading: IntegratedReading) => void;
  onBack: () => void;
  // 있으면 생년월일·스프레드 고르기를 건너뛰고 바로 카드 세 장을 고른다
  loveFollowup?: LoveFollowupStart;
}

export default function ReadingPage({ onComplete, onBack, loveFollowup }: ReadingPageProps) {
  const [step, setStep] = useState<'birth' | 'saju' | 'tarot' | 'cardSelection'>(loveFollowup ? 'cardSelection' : 'birth');
  const [sajuAnalysis, setSajuAnalysis] = useState<SajuAnalysis | null>(loveFollowup?.sajuAnalysis ?? null);
  const [selectedSpread, setSelectedSpread] = useState<SpreadType | null>(loveFollowup ? 'love-followup' : null);
  // 연애운 추가 리딩의 질문은 기록 목록에 보이는 이름이다 (AI에 보내는 질문은 서버가 연애 상태로 만든다)
  const [question, setQuestion] = useState<string>(
    loveFollowup ? `${loveFollowup.day} 연애운 더 보기 (${LOVE_STATUS_SHORT[loveFollowup.status]})` : ''
  );
  const [includeAdviceCard, setIncludeAdviceCard] = useState<boolean>(false);
  const [partnerBirthInfo, setPartnerBirthInfo] = useState<BirthInfo | undefined>(undefined);
  const [partnerMbti, setPartnerMbti] = useState<string | undefined>(undefined);
  const [customPositions, setCustomPositions] = useState<CustomPosition[] | undefined>(
    loveFollowup ? loveFollowupPositions(loveFollowup.status, loveFollowup.day) : undefined
  );
  const [loading, setLoading] = useState(false);
  // 카드 해석을 기다리는 중 (사주 분석 로딩과 문구를 구분)
  const [interpreting, setInterpreting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 결과를 아직 화면에 넘기지 않은 리딩이 있음
  const pendingReadingRef = useRef(false);
  const pollingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // AI 해석 중 화면 잠금 방지 (Wake Lock API)
  useEffect(() => {
    if (!loading || !('wakeLock' in navigator)) return;
    let wakeLock: WakeLockSentinel | null = null;
    navigator.wakeLock.request('screen').then((lock) => {
      wakeLock = lock;
    }).catch(() => {});
    return () => {
      wakeLock?.release();
    };
  }, [loading]);

  // 결과는 한 번만 넘긴다 — 원래 요청과 복구 확인이 둘 다 성공해도 한 번
  const finishReading = useCallback((reading: IntegratedReading) => {
    if (!pendingReadingRef.current) return;
    pendingReadingRef.current = false;
    clearPendingReading();
    onComplete(reading);
  }, [onComplete]);

  const failReading = useCallback((message: string) => {
    if (!pendingReadingRef.current) return;
    pendingReadingRef.current = false;
    clearPendingReading();
    setError(message);
    setInterpreting(false);
    setLoading(false);
  }, []);

  // 다른 앱으로 가거나 화면이 꺼져 응답을 못 받아도 서버는 해석을 끝까지 하고 저장한다.
  // 저장될 때까지 몇 초마다 확인하고, 기다릴 시간이 지나면(기록이 사라지면) 실패로 끝낸다
  const waitForSavedReading = useCallback(async () => {
    if (pollingRef.current) return;
    pollingRef.current = true;
    try {
      while (pendingReadingRef.current && mountedRef.current) {
        const pending = loadPendingReading();
        if (!pending) {
          failReading(DISCONNECTED_MESSAGE);
          return;
        }
        try {
          const saved = await withTimeout(findSavedReading(pending), RECOVERY_CHECK_TIMEOUT_MS);
          if (saved && mountedRef.current) {
            finishReading(saved);
            return;
          }
        } catch {
          // 연결이 아직 돌아오지 않았으면 다음 확인에서 다시 본다
        }
        await wait(RECOVERY_POLL_MS);
      }
    } finally {
      pollingRef.current = false;
    }
  }, [failReading, finishReading]);

  // 다른 앱에서 돌아오면 원래 요청이 끊겼어도 저장된 결과를 바로 확인한다
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && pendingReadingRef.current) {
        void waitForSavedReading();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [waitForSavedReading]);

  // 페이지가 새로 열렸을 때(다른 앱에 다녀오는 사이 브라우저가 페이지를 다시 연 경우 등) 기다리던 리딩을 이어서 찾는다
  useEffect(() => {
    if (!loadPendingReading()) return;
    pendingReadingRef.current = true;
    setInterpreting(true);
    setLoading(true);
    void waitForSavedReading();
  }, [waitForSavedReading]);

  // 로그인한 사용자 정보 자동 로드 (연애운 추가 리딩은 방금 본 운세의 사주를 그대로 쓴다)
  useEffect(() => {
    if (loveFollowup) return;
    const loadUserInfo = async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        // 비로그인 사용자는 접근 불가
        setError('로그인이 필요한 서비스입니다. 홈으로 돌아가서 로그인해주세요.');
        setTimeout(() => {
          onBack();
        }, 2000);
        return;
      }
      
      try {
        const user = await authApi.getMe();
        if (user.birthInfo && user.sajuAnalysis) {
          setSajuAnalysis(user.sajuAnalysis as SajuAnalysis);
          setStep('tarot'); // 생년월일 입력과 사주 분석 모두 스킵하고 바로 타로 리딩으로
        }
        // 사용자 정보가 없어도 계속 진행 (생년월일 입력부터 시작)
      } catch (error) {
        console.error('사용자 정보 로드 실패:', error);
        // 에러가 나도 토큰이 있으면 진행 허용 (생년월일 입력부터)
      }
    };
    loadUserInfo();
  }, [onBack, loveFollowup]);

  const handleBirthInfoSubmit = async (info: BirthInfo) => {
    setLoading(true);
    setError(null);
    
    try {
      const analysis = await sajuApi.analyze(info);
      setSajuAnalysis(analysis);
      setStep('saju');
    } catch (err) {
      setError(err instanceof Error ? err.message : '사주 분석 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleContinueToTarot = () => {
    setStep('tarot');
  };

  const handleTarotComplete = async (spreadType: SpreadType, userQuestion?: string, includeAdvice?: boolean, partnerInfo?: BirthInfo, mbti?: string, positions?: CustomPosition[]) => {
    // 카드를 다 고른 뒤에 포인트 부족을 알게 되지 않도록 여기서 먼저 확인한다 (최종 판단·차감은 서버)
    const { prices, points, usedFreeToday, openCharge, paid } = usePointsStore.getState();
    const price = paid ? readingPrice(prices, spreadType, !!partnerInfo, usedFreeToday) : null;
    if (price !== null && points !== null && price > points) {
      openCharge(`이 리딩은 ${formatPoints(price)}가 필요해요. 지금 ${formatPoints(points)} 있어서 ${formatPoints(price - points)}가 모자랍니다.`);
      return;
    }

    // State를 먼저 모두 설정한 후 다음 렌더링에서 step 변경
    setSelectedSpread(spreadType);
    setQuestion(userQuestion || '');
    setIncludeAdviceCard(includeAdvice || false);
    setPartnerBirthInfo(partnerInfo);
    setPartnerMbti(mbti);
    setCustomPositions(spreadType === 'custom' ? positions : undefined);

    // setTimeout을 사용하여 state 업데이트 후 step 전환 보장
    setTimeout(() => {
      setStep('cardSelection');
    }, 0);
  };

  const handleCardSelectionComplete = async (selectedCards: { cardIndex: number; isReversed: boolean }[]) => {
    // 연애운 추가 리딩은 사주를 못 받았어도 보낸다 (서버가 저장된 사주로 채운다)
    if (!selectedSpread || (!sajuAnalysis && !loveFollowup)) return;

    // 사용자가 카드를 모두 선택 완료 - 이제 AI 해석 시작
    setLoading(true);
    setInterpreting(true);
    setError(null);
    pendingReadingRef.current = true;

    // 다른 앱 전환·화면 꺼짐 대비: 진행 중인 리딩 정보를 localStorage에 저장
    savePendingReading({
      timestamp: Date.now(),
      question,
      spreadType: selectedSpread,
    });

    try {
      // 사주 분석과 조언 카드 포함 여부를 함께 전달 (역방향 정보 포함)
      const reading = await aiApi.getAIReading(
        question,
        selectedSpread,
        sajuAnalysis ?? undefined,
        selectedCards,
        includeAdviceCard,
        partnerBirthInfo,
        partnerMbti,
        // 맞춤 배치만 자리를 보낸다. 연애운 추가 리딩의 자리는 서버가 연애 상태로 정한다
        selectedSpread === 'custom' ? customPositions : undefined,
        loveFollowup ? { loveStatus: loveFollowup.status, baseReadingId: loveFollowup.baseReadingId } : undefined
      );

      // 정상 완료 (복구 확인이 먼저 결과를 넘겼으면 건너뜀)
      finishReading(reading);
    } catch (err) {
      // 서버가 거절하거나 실패를 알려 온 요청(호출 한도, 잘못된 질문, 해석 실패 후 환불 등)은
      // 저장된 리딩이 없으니 안내를 바로 보여준다
      if (err instanceof ReadingRejectedError) {
        clearPendingReading();
        pendingReadingRef.current = false;
        if (err instanceof InsufficientPointsError) {
          usePointsStore.getState().setPoints(err.balance);
          usePointsStore.getState().openCharge(err.message);
        }
        setError(err.message);
        setInterpreting(false);
        setLoading(false);
        return;
      }
      // 복구 확인이 이미 결과를 넘겼거나 실패를 알렸다
      if (!pendingReadingRef.current) return;
      // 응답을 못 받음(다른 앱 전환·화면 꺼짐으로 연결이 끊김 등) — 서버는 계속 해석해 저장하므로 저장될 때까지 기다린다
      void waitForSavedReading();
    }
  };

  if (loading) {
    const loadingMessage = interpreting
      ? '✨ 선택하신 카드를 해석하고 있습니다...'
      : '사주를 분석하고 있습니다...';

    const subMessage = interpreting
      ? 'AI가 선택한 카드의 의미를 깊이 분석하고 있습니다'
      : '잠시만 기다려주세요';

    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <Loader2 className="w-16 h-16 text-primary-400 animate-spin mb-4" />
        <p className="text-xl text-white/80">{loadingMessage}</p>
        <p className="text-white/60 mt-2">{subMessage}</p>
        {interpreting && (
          <p className="text-white/40 text-sm mt-4">다른 앱에 다녀오거나 화면이 꺼져도 결과는 자동으로 이어집니다</p>
        )}
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-2xl mx-auto card text-center">
        <div className="text-red-400 text-6xl mb-4">⚠️</div>
        <h2 className="text-2xl font-bold mb-4">오류가 발생했습니다</h2>
        <p className="text-white/80 mb-6">{error}</p>
        <div className="flex gap-4 justify-center">
          <button onClick={onBack} className="btn-secondary">
            처음으로
          </button>
          <button
            onClick={() => {
              setError(null);
              if (loveFollowup) {
                setStep('cardSelection');
              } else if (step === 'tarot') {
                setStep('saju');
              } else {
                setStep('birth');
              }
            }}
            className="btn-primary"
          >
            다시 시도
          </button>
        </div>
      </div>
    );
  }

  // 카드 선택도 3단계(타로 리딩)에 속함
  const inTarotStep = step === 'tarot' || step === 'cardSelection';

  return (
    <div>
      {/* 진행 표시 */}
      <div className={`${step === 'cardSelection' ? 'mb-3 md:mb-6' : 'mb-6 md:mb-8'} px-4`}>
        <div className="flex justify-center items-center gap-2 md:gap-4">
          <div className={`flex items-center gap-1 md:gap-2 ${step === 'birth' ? 'text-primary-400' : 'text-white/50'}`}>
            <div className={`w-7 h-7 md:w-8 md:h-8 rounded-full flex items-center justify-center font-bold text-sm md:text-base ${
              step !== 'birth' ? 'bg-primary-600' : 'bg-white/20'
            }`}>
              {step !== 'birth' ? '✓' : '1'}
            </div>
            <span className="text-xs md:text-base">생년월일시</span>
          </div>
          <div className="w-8 md:w-16 h-1 bg-white/20 rounded" />
          <div className={`flex items-center gap-1 md:gap-2 ${step === 'saju' ? 'text-primary-400' : inTarotStep ? 'text-white/50' : 'text-white/30'}`}>
            <div className={`w-7 h-7 md:w-8 md:h-8 rounded-full flex items-center justify-center font-bold text-sm md:text-base ${
              inTarotStep ? 'bg-primary-600' : step === 'saju' ? 'bg-white/20' : 'bg-white/10'
            }`}>
              {inTarotStep ? '✓' : '2'}
            </div>
            <span className="text-xs md:text-base">사주 분석</span>
          </div>
          <div className="w-8 md:w-16 h-1 bg-white/20 rounded" />
          <div className={`flex items-center gap-1 md:gap-2 ${inTarotStep ? 'text-primary-400' : 'text-white/30'}`}>
            <div className={`w-7 h-7 md:w-8 md:h-8 rounded-full flex items-center justify-center font-bold text-sm md:text-base ${
              inTarotStep ? 'bg-white/20' : 'bg-white/10'
            }`}>
              3
            </div>
            <span className="text-xs md:text-base">타로 리딩</span>
          </div>
        </div>
      </div>

      {/* 컨텐츠 */}
      {step === 'birth' && (
        <BirthInfoForm onSubmit={handleBirthInfoSubmit} />
      )}

      {step === 'saju' && sajuAnalysis && (
        <div>
          <SajuResult analysis={sajuAnalysis} />
          <div className="text-center mt-8">
            <button onClick={handleContinueToTarot} className="btn-primary text-lg px-12 py-4">
              타로 리딩 시작
            </button>
          </div>
        </div>
      )}

      {step === 'tarot' && (
        <TarotReading onComplete={handleTarotComplete} />
      )}

      {step === 'cardSelection' && (() => {
        if (!selectedSpread) {
          return (
            <div className="text-center text-white">
              ⚠️ selectedSpread가 null입니다. 다시 시도해주세요.
            </div>
          );
        }
        
        return (
          <CardSelection 
            spreadType={selectedSpread}
            question={question}
            includeAdviceCard={includeAdviceCard}
            onComplete={handleCardSelectionComplete}
            customPositions={customPositions}
          />
        );
      })()}

      {/* 뒤로가기 버튼 */}
      <div className="text-center mt-8">
        <button
          onClick={() => {
            if (step === 'birth' || loveFollowup) {
              onBack();
            } else if (step === 'saju') {
              setStep('birth');
            } else {
              setStep('saju');
            }
          }}
          className="text-white/60 hover:text-white transition-colors"
        >
          ← 이전으로
        </button>
      </div>
    </div>
  );
}
