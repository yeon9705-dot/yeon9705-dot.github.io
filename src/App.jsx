import { createBrowserRouter, RouterProvider, Outlet, useLocation } from 'react-router-dom'
import Header from './components/Header.jsx'
import Dashboard from './pages/Dashboard.jsx'
import About from './pages/About.jsx'
import JournalList from './pages/JournalList.jsx'
import JournalPost from './pages/JournalPost.jsx'
import Publications from './pages/Publications.jsx'
import Calendar from './pages/Calendar.jsx'
import Write from './pages/Write.jsx'
import NotFound from './pages/NotFound.jsx'

function Layout() {
  const { pathname } = useLocation()
  return (
    <>
      <Header />
      <main className="main">
        {/* 경로가 바뀔 때마다 짧은 페이드 */}
        <div className="fade" key={pathname}>
          <Outlet />
        </div>
      </main>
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
