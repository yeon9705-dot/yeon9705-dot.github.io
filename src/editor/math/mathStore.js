// 지금 편집 중인 수식(있으면 툴바가 [수식] 리본으로 바뀌어요)
import { useSyncExternalStore } from 'react'

let active = null // { mf, view, insert(latex), done(), toggle(), isBlock, getLatex(), setLatex(s) }
const subs = new Set()
export function setActiveMath(a) {
  active = a
  subs.forEach((f) => f())
}
export const getActiveMath = () => active
export function useActiveMath() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => active)
}
