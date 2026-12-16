/**
 * 유료 전환 스위치.
 *
 * 결제사 심사는 약관·요금·결제 화면이 배포된 뒤에야 받을 수 있는데, 결제 키는 심사가 끝나야 나온다.
 * 그 사이에 배포해도 기존 회원이 리딩을 못 보게 되지 않도록, 유료 적용을 환경변수로 켠다.
 *
 * - PAID_MODE=on            : 모든 회원에게 요금을 적용한다.
 * - PAID_MODE 없음 또는 off : 모든 리딩이 무료다(유료 전환 전과 같다). 충전도 열리지 않는다.
 * - PAID_MODE_TEST_EMAILS   : 쉼표로 구분한 이메일. off 상태에서도 이 계정들만 유료 흐름(요금·충전)을 쓴다.
 *                             결제사 심사용 계정과 출시 전 점검에 쓴다.
 * - OWNER_EMAILS            : 쉼표로 구분한 이메일. 서비스 주인 계정이라 PAID_MODE=on이어도 요금 없이 쓴다
 *                             (포인트 차감·하루 무료 기록 없음, 충전도 열리지 않는다). 위 두 설정보다 먼저 본다.
 *                             저장소가 공개라 이메일은 코드가 아니라 환경변수에만 둔다.
 * - OWNER_USER_IDS          : 쉼표로 구분한 회원번호(User.id). OWNER_EMAILS와 같다. 카카오·구글로 가입해
 *                             로그인 정보에 이메일이 없는 주인 계정은 이것으로 지정한다 (회원번호는 마이페이지에 보인다).
 *
 * 자세한 내용: docs/features/payment.md
 */

export function isPaidModeOn(): boolean {
  return (process.env.PAID_MODE ?? '').trim().toLowerCase() === 'on';
}

function emailSet(value: string | undefined): Set<string> {
  return new Set(
    (value ?? '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** 서비스 주인 계정인가 (요금 없이 쓴다) — 이메일 또는 회원번호로 지정 */
export function isOwner(email: string | undefined | null, userId?: string | null): boolean {
  if (typeof email === 'string' && emailSet(process.env.OWNER_EMAILS).has(email.trim().toLowerCase())) return true;
  if (typeof userId === 'string' && userId) {
    const ids = new Set((process.env.OWNER_USER_IDS ?? '').split(',').map((id) => id.trim()).filter(Boolean));
    return ids.has(userId);
  }
  return false;
}

/** 이 회원에게 요금과 충전을 적용하는가 */
export function isPaidFor(email: string | undefined | null, userId?: string | null): boolean {
  if (isOwner(email, userId)) return false;
  if (isPaidModeOn()) return true;
  if (typeof email !== 'string') return false;
  return emailSet(process.env.PAID_MODE_TEST_EMAILS).has(email.trim().toLowerCase());
}
