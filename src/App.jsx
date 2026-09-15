import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './lib/useAuth'
import MainLayout from './layouts/MainLayout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import DailyLog from './pages/DailyLog'
import Workers from './pages/Workers'
import WorkSites from './pages/WorkSites'
import Calendar from './pages/Calendar'
import Reports from './pages/Reports'
import Archive from './pages/Archive'
import Settings from './pages/Settings'
import Search from './pages/Search'

function ProtectedRoute({ session, children }) {
  if (!session) return <Navigate to="/login" replace />
  return children
}

export default function App() {
  const { session, loading } = useAuth()
  if (loading) return <div className="app-loading">جارٍ التحميل...</div>
  return <BrowserRouter>
    <Routes>
      <Route path="/login" element={session ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/" element={<ProtectedRoute session={session}><MainLayout /></ProtectedRoute>}>
        <Route index element={<Dashboard />} />
        <Route path="daily-log" element={<DailyLog />} />
        <Route path="workers" element={<Workers />} />
        <Route path="work-sites" element={<WorkSites />} />
        <Route path="calendar" element={<Calendar />} />
        <Route path="reports" element={<Reports />} />
        <Route path="archive" element={<Archive />} />
        <Route path="settings" element={<Settings />} />
        <Route path="search" element={<Search />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </BrowserRouter>
}
