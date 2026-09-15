import {
  useEffect,
  useState,
} from 'react'
import {
  useNavigate,
  useLocation,
} from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'

export default function Header() {
  const [q, setQ] = useState('')
  const [unread, setUnread] =
    useState(0)

  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    let mounted = true

    async function refresh() {
      const { count } =
        await supabase
          .from('notifications')
          .select(
            'id',
            {
              count: 'exact',
              head: true,
            }
          )
          .eq(
            'is_read',
            false
          )

      if (mounted) {
        setUnread(count || 0)
      }
    }

    refresh()

    // تحديث دوري حتى يظهر أي تنبيه جديد.
    const timer =
      setInterval(
        refresh,
        15000
      )

    return () => {
      mounted = false
      clearInterval(timer)
    }
  }, [location.pathname])

  function submit(e) {
    e.preventDefault()

    if (q.trim()) {
      navigate(
        `/search?q=${encodeURIComponent(
          q.trim()
        )}`
      )
    }
  }

  async function logout() {
    await supabase.auth.signOut()
  }

  return (
    <header className="topbar">
      <form
        className="global-search"
        onSubmit={submit}
      >
        <span>⌕</span>

        <input
          value={q}
          onChange={e =>
            setQ(e.target.value)
          }
          placeholder="ابحث عن عامل، موقع، تاريخ..."
        />
      </form>

      <div className="topbar-actions">
        <button
          type="button"
          className="icon-button"
          title="التنبيهات"
          onClick={() =>
            navigate(
              '/settings#notifications'
            )
          }
        >
          ⚙️

          {unread > 0 && (
            <b>
              {unread > 9
                ? '9+'
                : unread}
            </b>
          )}
        </button>

        <button
          type="button"
          className="secondary"
          onClick={logout}
        >
          تسجيل الخروج
        </button>
      </div>
    </header>
  )
}