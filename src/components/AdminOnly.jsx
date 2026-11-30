import { useAdmin } from '../lib/admin.js'

// 관리자일 때만 보여 줘요. (화면에서 숨기는 것일 뿐, 실제 권한은 GitHub 토큰이 결정)
export default function AdminOnly({ children, fallback = null }) {
  const a = useAdmin()
  return a.status === 'admin' ? children : fallback
}
