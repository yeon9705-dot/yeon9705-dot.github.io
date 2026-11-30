import { useState } from 'react'
import Page, { Card, Empty } from '../components/Page.jsx'
import AdminOnly from '../components/AdminOnly.jsx'
import FormModal from '../components/FormModal.jsx'
import { useSiteData } from '../lib/siteData.js'
import { saveSiteData, splitComma, lines } from '../lib/siteEdit.js'
import { safeUrl, EXTERNAL } from '../security.js'

const FIELDS = [
  { name: 'name', label: '이름', required: true },
  { name: 'affiliation', label: '소속' },
  { name: 'status', label: '상태 (초록 점 알약)' },
  { name: 'tagline', label: '한 줄 소개' },
  { name: 'areas', label: '연구 분야', hint: '쉼표로 구분' },
  { name: 'github', label: 'GitHub 주소' },
  { name: 'email', label: '공개 이메일', hint: '비우면 표시하지 않아요' },
  { name: 'scholar', label: 'Google Scholar 주소' },
  { name: 'labName', label: '연구실 이름' },
  { name: 'labUrl', label: '연구실 주소' },
  { name: 'labDesc', label: '연구실 설명', type: 'textarea' },
  { name: 'education', label: '학력', type: 'textarea', rows: 3, hint: '한 줄에 하나: 기간 | 학교 | 학위' },
  { name: 'interests', label: '관심사', type: 'textarea', rows: 3, hint: '한 줄에 하나: 제목 | 설명' },
  { name: 'skills', label: '기술 스택', type: 'textarea', rows: 3, hint: '한 줄에 하나: 그룹: 항목1, 항목2' },
]

function toForm(a) {
  return {
    name: a.name || '', affiliation: a.affiliation || '', status: a.status || '', tagline: a.tagline || '',
    areas: (a.areas || []).join(', '), github: a.links?.github || '', email: a.links?.email || '', scholar: a.links?.scholar || '',
    labName: a.lab?.name || '', labUrl: a.lab?.url || '', labDesc: a.lab?.desc || '',
    education: (a.education || []).map((e) => [e.period, e.school, e.degree].join(' | ')).join('\n'),
    interests: (a.interests || []).map((x) => [x.title, x.desc].join(' | ')).join('\n'),
    skills: (a.skills || []).map((g) => `${g.group}: ${(g.items || []).join(', ')}`).join('\n'),
  }
}
function fromForm(v) {
  const bar = (s) => s.split('|').map((x) => x.trim())
  return {
    name: v.name.trim(), affiliation: v.affiliation.trim(), status: v.status.trim(), tagline: v.tagline.trim(),
    areas: splitComma(v.areas),
    links: { github: v.github.trim(), email: v.email.trim(), scholar: v.scholar.trim() },
    lab: { name: v.labName.trim(), url: v.labUrl.trim(), desc: v.labDesc.trim() },
    education: lines(v.education).map((l) => { const [period = '', school = '', degree = ''] = bar(l); return { period, school, degree } }),
    interests: lines(v.interests).map((l) => { const [title = '', desc = ''] = bar(l); return { title, desc } }),
    skills: lines(v.skills).map((l) => { const i = l.indexOf(':'); return i < 0 ? { group: l, items: [] } : { group: l.slice(0, i).trim(), items: splitComma(l.slice(i + 1)) } }),
  }
}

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
  const [edit, setEdit] = useState(false)
  const editor = (
    <AdminOnly>
      <div className="admin-bar"><button className="btn" onClick={() => setEdit(true)} aria-label="내 소개 수정">내 소개 수정</button></div>
      {edit && (
        <FormModal title="내 소개 수정" wide fields={FIELDS} initial={toForm(a)} onClose={() => setEdit(false)}
          onSubmit={async (v) => { await saveSiteData('about', (latest) => ({ ...latest, ...fromForm(v) }), '내 소개 수정'); setEdit(false) }} />
      )}
    </AdminOnly>
  )
  if (st.status === 'loading') return <Page title="내 소개"><Card><Empty>불러오고 있어요.</Empty></Card></Page>
  if (st.status === 'error') return <Page title="내 소개"><Card><Empty>데이터를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</Empty></Card></Page>

  const edu = a.education || []
  const interests = a.interests || []
  const skills = a.skills || []
  const labUrl = safeUrl(a.lab?.url)
  const hasLab = a.lab?.name || a.lab?.desc

  return (
    <Page title="내 소개">
      {editor}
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
