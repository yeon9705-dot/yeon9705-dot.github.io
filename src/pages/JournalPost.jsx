import { Link } from 'react-router-dom'
import Page, { Card, Empty } from '../components/Page.jsx'

export default function JournalPost() {
  return (
    <Page title="연구 일지">
      <Card>
        <Empty>글을 찾을 수 없어요.</Empty>
        <p className="center"><Link to="/journal">연구 일지 목록으로</Link></p>
      </Card>
    </Page>
  )
}
