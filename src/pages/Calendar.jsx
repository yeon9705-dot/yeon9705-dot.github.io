import Page, { Card, Empty } from '../components/Page.jsx'

export default function Calendar() {
  return (
    <Page title="캘린더">
      <Card><Empty>등록된 일정이 없어요.</Empty></Card>
    </Page>
  )
}
