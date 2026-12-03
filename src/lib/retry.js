// 재시도 공통 함수: 한 작업당 재시도 최대 2회(0.8초, 2초 뒤).
// - 다시 시도하는 오류: 409·422(최신 sha를 다시 읽어 다시 만듦), 429, 5xx, 네트워크 오류
// - 다시 시도하지 않는 오류: 시간 초과, 취소, 그 밖의 오류, 이미 재시도를 다 쓴 오류(exhausted)
// fn(attempt)는 매번 최신 상태를 다시 읽어 처음부터 만들어야 해요.
import { sleep } from './github.js'

export const RETRY_DELAYS = [800, 2000]

// 휴지통 이동·영구 삭제로 취소된 저장
export class CancelledError extends Error {
  constructor(message = '휴지통으로 옮긴 글이라 저장을 멈췄어요') { super(message); this.cancelled = true }
}

export function retryable(e) {
  if (!e || e.cancelled || e.timeout || e.exhausted) return false
  const s = e.status
  return !!e.network || s === 409 || s === 422 || s === 429 || (s >= 500 && s < 600)
}

export async function withRetry(fn, { onRetry } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn(attempt)
    } catch (e) {
      if (!retryable(e) || attempt >= RETRY_DELAYS.length) {
        if (e && typeof e === 'object') e.exhausted = true // 바깥에서 다시 시도하지 않게
        throw e
      }
      onRetry?.(e)
      await sleep(RETRY_DELAYS[attempt])
    }
  }
}
