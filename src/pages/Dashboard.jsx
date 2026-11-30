import Page, { Card, Empty } from '../components/Page.jsx'
import { SITE } from '../config.js'

export default function Dashboard() {
  return (
    <Page>
      <Card>
        <h1 className="hero-title">{SITE.name}</h1>
        <p className="muted">연구 일지와 연구 실적을 모아 두는 곳이에요.</p>
      </Card>
      <Card>
        <Empty>홈 화면은 곧 채워질 예정이에요.</Empty>
      </Card>
    </Page>
  )
}
