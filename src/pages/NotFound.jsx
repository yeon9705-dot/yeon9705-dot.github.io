import { Link } from 'react-router-dom'
import Page, { Card, Empty } from '../components/Page.jsx'

export default function NotFound() {
  return (
    <Page title="페이지를 찾을 수 없어요">
      <Card>
        <Empty>주소가 바뀌었거나 없는 페이지예요.</Empty>
        <p className="center"><Link to="/">홈으로 가기</Link></p>
      </Card>
    </Page>
  )
}
