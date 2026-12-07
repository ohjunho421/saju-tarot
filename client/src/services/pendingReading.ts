import type { SpreadType } from '../types';

// 리딩 요청 중 다른 앱으로 가거나 화면이 꺼져 응답을 못 받았을 때,
// 서버가 끝까지 만들어 저장한 결과를 찾아오기 위한 기록
const STORAGE_KEY = 'pendingReading';

// 서버 해석이 오래 걸려도(긴 스프레드, 예비 모델 전환) 결과를 기다려 주는 시간
export const RECOVERY_WINDOW_MS = 6 * 60 * 1000;

export interface PendingReading {
  timestamp: number;
  question: string;
  spreadType: SpreadType;
}

const isPendingReading = (value: unknown): value is PendingReading => {
  if (typeof value !== 'object' || value === null) return false;
  const { timestamp, question, spreadType } = value as Record<string, unknown>;
  return typeof timestamp === 'number' && typeof question === 'string' && typeof spreadType === 'string';
};

export function savePendingReading(pending: PendingReading): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(pending));
}

export function clearPendingReading(): void {
  localStorage.removeItem(STORAGE_KEY);
}

// 아직 기다릴 만한 기록만 돌려준다. 오래됐거나 깨진 기록은 지운다
export function loadPendingReading(): PendingReading | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const pending: unknown = JSON.parse(raw);
    if (isPendingReading(pending) && Date.now() - pending.timestamp <= RECOVERY_WINDOW_MS) return pending;
  } catch {
    // 깨진 기록은 아래에서 지운다
  }
  clearPendingReading();
  return null;
}
