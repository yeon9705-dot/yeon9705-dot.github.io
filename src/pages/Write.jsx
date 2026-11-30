import { lazy, Suspense } from 'react'
import { useParams } from 'react-router-dom'
import Page, { Card, Empty } from '../components/Page.jsx'
import AdminOnly from '../components/AdminOnly.jsx'
import PrivateRepoPanel from '../components/PrivateRepoPanel.jsx'
import { usePosts } from '../lib/store.js'

// 에디터(TipTap)는 무거워서 관리자가 열 때만 불러와요.
const EditorPage = lazy(() => import('../editor/EditorPage.jsx'))

function Editing() {
  const { id } = useParams()
  const st = usePosts()
  if (!id) return <EditorPage key="new" />
  if (st.status === 'loading') return <Card><Empty>불러오고 있어요.</Empty></Card>
  const post = st.posts.find((p) => String(p.id) === id)
  if (!post) return <Card><Empty>수정할 글을 찾을 수 없어요.</Empty></Card>
  return <EditorPage key={id} post={post} />
}

export default function Write() {
  const { id } = useParams()
  return (
    <Page title={id ? '글 수정' : '글쓰기'} wide>
      <AdminOnly fallback={<Card><Empty>관리자 전용 페이지예요.</Empty></Card>}>
        <Suspense fallback={<Card><Empty>에디터를 불러오고 있어요.</Empty></Card>}>
          <Editing />
        </Suspense>
        <PrivateRepoPanel />
      </AdminOnly>
    </Page>
  )
}
