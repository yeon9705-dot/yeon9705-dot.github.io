import { Link } from 'react-router-dom'
import { thumbnail, excerpt, formatDate } from '../lib/posts.js'

// 네이버 블로그처럼 썸네일이 있는 한 줄
export default function PostListItem({ post, pending, saving }) {
  const th = thumbnail(post.html)
  return (
    <li>
      <Link to={`/journal/${encodeURIComponent(post.id)}`} className="post-row">
        <div className="post-row-text">
          <span className="cat">{post.category}</span>
          <strong className="post-row-title">{post.title}</strong>
          <p className="post-row-excerpt">{excerpt(post.html, 120)}</p>
          <div className="post-row-meta">
            <span>{formatDate(post.createdAt)}</span>
            {post.isPublic === false && <span className="badge-private" aria-label="비공개 글">🔒 비공개</span>}
            {saving ? <span className="badge-pending">저장 중</span> : pending && <span className="badge-pending">배포 대기</span>}
            {(post.tags || []).slice(0, 4).map((t) => <span key={t} className="tag">#{t}</span>)}
          </div>
        </div>
        {th && <div className="post-row-thumb"><img src={th} alt="" loading="lazy" /></div>}
      </Link>
    </li>
  )
}
