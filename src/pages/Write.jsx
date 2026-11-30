import Page, { Card, Empty } from '../components/Page.jsx'
import AdminOnly from '../components/AdminOnly.jsx'
import PrivateRepoPanel from '../components/PrivateRepoPanel.jsx'

export default function Write() {
  return (
    <Page title="글쓰기">
      <AdminOnly fallback={<Card><Empty>관리자 전용 페이지예요.</Empty></Card>}>
        <Card><Empty>글쓰기 에디터는 다음 단계에서 만들어요.</Empty></Card>
        <PrivateRepoPanel />
      </AdminOnly>
    </Page>
  )
}
