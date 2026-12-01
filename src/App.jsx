import { lazy, Suspense, useEffect } from 'react'
import { createBrowserRouter, RouterProvider, Outlet, useLocation } from 'react-router-dom'
import Header from './components/Header.jsx'
import { Toaster } from './components/ui.jsx'
import SaveStatus from './components/SaveStatus.jsx'
import Dashboard from './pages/Dashboard.jsx'
import About from './pages/About.jsx'
import JournalList from './pages/JournalList.jsx'
import Publications from './pages/Publications.jsx'
import Calendar from './pages/Calendar.jsx'
import Write from './pages/Write.jsx'
import Papers from './pages/Papers.jsx'
import NotFound from './pages/NotFound.jsx'

// 글 상세는 수식(KaTeX)이 무거워서 따로 불러와요.
const JournalPost = lazy(() => import('./pages/JournalPost.jsx'))

function Layout() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return (
    <>
      <Header />
      <main className="main">
        {/* 경로가 바뀔 때마다 짧은 페이드 */}
        <div className="fade" key={pathname}>
          <Suspense fallback={<p className="empty">불러오고 있어요.</p>}>
            <Outlet />
          </Suspense>
        </div>
      </main>
      <Toaster />
      <SaveStatus />
    </>
  )
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Dashboard /> },
      { path: '/about', element: <About /> },
      { path: '/journal', element: <JournalList /> },
      { path: '/journal/:id', element: <JournalPost /> },
      { path: '/papers', element: <Papers /> },
      { path: '/publications', element: <Publications /> },
      { path: '/calendar', element: <Calendar /> },
      { path: '/write', element: <Write /> },
      { path: '/write/:id', element: <Write /> },
      { path: '*', element: <NotFound /> },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
