import Page, { Card, Empty } from '../components/Page.jsx'

export default function JournalList() {
  return (
    <Page title="연구 일지">
      <Card><Empty>아직 공개된 연구 일지가 없어요.</Empty></Card>
    </Page>
  )
}
