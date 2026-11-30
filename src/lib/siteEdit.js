// 관리자 편집(내 소개·연구 실적·일정) → JSON 커밋 → 화면에 바로 반영(배포 대기본)
import { setPendingSiteData } from './siteData.js'
import { toast } from '../components/ui.jsx'

export async function saveSiteData(name, update, message) {
  const { commitSiteData } = await import('./publish.js') // 발행 모듈은 쓸 때만 불러와요
  const { result } = await commitSiteData(name, update, message)
  setPendingSiteData(name, result)
  toast('저장했어요. 방문자 화면에는 1~2분 뒤 보여요')
  return result
}

export const newId = (prefix) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

// 줄 단위 목록 ↔ 배열 (폼에서 여러 항목을 한 칸에 적을 때)
export const splitComma = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean)
export const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean)
