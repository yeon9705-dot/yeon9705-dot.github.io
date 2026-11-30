import Page, { Card, Empty } from '../components/Page.jsx'
import { useSiteData } from '../lib/siteData.js'
import { safeUrl, EXTERNAL } from '../security.js'

function Section({ title, children }) {
  return (
    <Card>
      <h2 className="section-title">{title}</h2>
      {children}
    </Card>
  )
}

export default function About() {
  const st = useSiteData('about')
  const a = st.data || {}
  if (st.status === 'loading') return <Page title="내 소개"><Card><Empty>불러오고 있어요.</Empty></Card></Page>
  if (st.status === 'error') return <Page title="내 소개"><Card><Empty>데이터를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</Empty></Card></Page>

  const edu = a.education || []
  const interests = a.interests || []
  const skills = a.skills || []
  const labUrl = safeUrl(a.lab?.url)
  const hasLab = a.lab?.name || a.lab?.desc

  return (
    <Page title="내 소개">
      <Card>
        <div className="about-name"><strong>{a.name || '이름 없음'}</strong>{a.affiliation && <span className="muted-inline">{a.affiliation}</span>}</div>
        {a.status && <span className="pill"><i className="dot" aria-hidden="true" />{a.status}</span>}
        {a.tagline && <p className="tagline">{a.tagline}</p>}
        {a.areas?.length > 0 && <div className="chips">{a.areas.map((x) => <span className="chip" key={x}>{x}</span>)}</div>}
      </Card>

      {edu.length > 0 && (
        <Section title="학력">
          <ul className="timeline">
            {edu.map((e, i) => (
              <li key={i}><span className="period">{e.period}</span><div><strong>{e.school}</strong><span className="muted-inline"> {e.degree}</span></div></li>
            ))}
          </ul>
        </Section>
      )}

      {hasLab && (
        <Section title="연구실">
          <p className="lab-name">{labUrl ? <a href={labUrl} {...EXTERNAL}>{a.lab.name || labUrl}</a> : a.lab.name}</p>
          {a.lab.desc && <p className="muted">{a.lab.desc}</p>}
        </Section>
      )}

      {interests.length > 0 && (
        <Section title="관심사">
          <div className="interest-grid">
            {interests.map((x, i) => <div key={i} className="interest"><strong>{x.title}</strong>{x.desc && <p className="muted">{x.desc}</p>}</div>)}
          </div>
        </Section>
      )}

      {skills.length > 0 && (
        <Section title="기술 스택">
          {skills.map((g, i) => (
            <div key={i} className="skill-row"><span className="skill-group">{g.group}</span><div className="chips">{(g.items || []).map((s) => <span key={s} className="chip gray">{s}</span>)}</div></div>
          ))}
        </Section>
      )}

      {!edu.length && !hasLab && !interests.length && !skills.length && (
        <Card><Empty>학력, 연구실, 관심사, 기술 스택은 아직 준비하고 있어요.</Empty></Card>
      )}
    </Page>
  )
}
