import {
  useEffect,
  useMemo,
  useState,
} from 'react'
import {
  useNavigate,
} from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import {
  formatMonth,
  formatDate,
  weekdayName,
} from '../lib/helpers'

export default function Archive() {
  const [days, setDays] =
    useState([])

  const [loading, setLoading] =
    useState(true)

  const [error, setError] =
    useState('')

  const [year, setYear] =
    useState(
      new Date().getFullYear()
    )

  const [q, setQ] =
    useState('')

  const nav =
    useNavigate()

  useEffect(() => {
    let mounted = true

    async function load() {
      setLoading(true)

      const {
        data,
        error: fetchError,
      } = await supabase
        .from('work_days')
        .select(
          `
          id,
          work_date,
          general_notes,
          is_holiday,
          holiday_reason,
          worker_daily_records(status)
        `
        )
        .order(
          'work_date',
          {
            ascending:
              false,
          }
        )

      if (!mounted)
        return

      if (fetchError) {
        setError(
          'تعذر تحميل الأرشيف.'
        )
      }

      setDays(data || [])
      setLoading(false)
    }

    load()

    return () => {
      mounted = false
    }
  }, [])

  const months =
    useMemo(() => {
      const map = {}

      days.forEach(d => {
        const y =
          Number(
            d.work_date.slice(
              0,
              4
            )
          )

        const mo =
          Number(
            d.work_date.slice(
              5,
              7
            )
          ) - 1

        if (
          y !== year
        ) {
          return
        }

        const key =
          `${y}-${mo}`

        if (!map[key]) {
          map[key] = {
            year: y,
            month: mo,
            count: 0,
            present: 0,
            absent: 0,
            holidays: 0,
          }
        }

        map[key].count++

        if (
          d.is_holiday
        ) {
          map[key].holidays++
        }

        map[key].present += (
          d.worker_daily_records ||
          []
        ).filter(
          r =>
            r.status ===
            'present'
        ).length

        map[key].absent += (
          d.worker_daily_records ||
          []
        ).filter(
          r =>
            r.status ===
            'absent'
        ).length
      })

      return Object.values(
        map
      ).sort(
        (a, b) =>
          b.month -
          a.month
      )
    }, [days, year])

  const filtered =
    useMemo(() => {
      const term =
        q
          .trim()
          .toLowerCase()

      return days
        .filter(d =>
          d.work_date.startsWith(
            String(year)
          )
        )
        .filter(
          d =>
            !term ||
            d.work_date.includes(
              term
            ) ||
            String(
              d.general_notes ||
                ''
            )
              .toLowerCase()
              .includes(term) ||
            String(
              d.holiday_reason ||
                ''
            )
              .toLowerCase()
              .includes(term)
        )
        .slice(0, 200)
    }, [
      days,
      year,
      q,
    ])

  if (loading) {
    return (
      <div className="loading-block">
        جارٍ تحميل الأرشيف...
      </div>
    )
  }

  return (
    <div className="page stack-lg">
      <div className="page-header">
        <div>
          <h1>
            الأرشيف
          </h1>

          <p className="muted">
            كل الأشهر والسنوات المسجلة
            محفوظة في مكان واحد.
          </p>
        </div>

        <div className="year-picker">
          <button
            className="secondary"
            onClick={() =>
              setYear(
                y => y - 1
              )
            }
          >
            ‹
          </button>

          <strong>
            {year}
          </strong>

          <button
            className="secondary"
            onClick={() =>
              setYear(
                y => y + 1
              )
            }
          >
            ›
          </button>
        </div>
      </div>

      {error && (
        <div className="alert danger">
          {error}
        </div>
      )}

      <div className="archive-grid">
        {months.length ? (
          months.map(
            m => (
              <button
                className="archive-card"
                key={`${m.year}-${m.month}`}
                onClick={() =>
                  nav(
                    `/reports?year=${m.year}&month=${m.month}`
                  )
                }
              >
                <span>
                  {formatMonth(
                    m.year,
                    m.month
                  )}
                </span>

                <strong>
                  {m.count}
                </strong>

                <small>
                  {m.count} يوم مسجل · حضور{' '}
                  {m.present}
                  {' · '}
                  غياب{' '}
                  {m.absent}
                  {m.holidays >
                    0 && (
                    <>
                      {' · '}
                      عطلات{' '}
                      {m.holidays}
                    </>
                  )}
                </small>
              </button>
            )
          )
        ) : (
          <div className="empty">
            لا يوجد أرشيف لهذه السنة.
          </div>
        )}
      </div>

      <section className="card">
        <div className="toolbar">
          <div className="toolbar-title">
            سجلات السنة{' '}
            <span>
              {filtered.length}
            </span>
          </div>

          <input
            className="compact-search"
            value={q}
            onChange={e =>
              setQ(
                e.target.value
              )
            }
            placeholder="ابحث بالتاريخ أو الملاحظة أو العطلة..."
          />
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>التاريخ</th>
                <th>اليوم</th>
                <th>الحالة</th>
                <th>الحضور</th>
                <th>الغياب</th>
                <th>ملاحظات</th>
                <th></th>
              </tr>
            </thead>

            <tbody>
              {filtered.map(
                d => {
                  const rr =
                    d.worker_daily_records ||
                    []

                  return (
                    <tr
                      key={d.id}
                      className="clickable-row"
                    >
                      <td>
                        {formatDate(
                          d.work_date
                        )}
                      </td>

                      <td>
                        {weekdayName(
                          d.work_date
                        )}
                      </td>

                      <td>
                        {d.is_holiday ? (
                          <span className="pill holiday-pill">
                            عطلة
                          </span>
                        ) : (
                          <span className="muted small">
                            يوم عمل
                          </span>
                        )}
                      </td>

                      <td>
                        {d.is_holiday
                          ? '—'
                          : rr.filter(
                              r =>
                                r.status ===
                                'present'
                            ).length}
                      </td>

                      <td>
                        {d.is_holiday
                          ? '—'
                          : rr.filter(
                              r =>
                                r.status ===
                                'absent'
                            ).length}
                      </td>

                      <td className="muted">
                        {d.is_holiday
                          ? d.holiday_reason ||
                            d.general_notes ||
                            'عطلة'
                          : d.general_notes ||
                            '—'}
                      </td>

                      <td>
                        <button
                          className="secondary small-btn"
                          onClick={() =>
                            nav(
                              `/daily-log?date=${d.work_date}`
                            )
                          }
                        >
                          فتح السجل
                        </button>
                      </td>
                    </tr>
                  )
                }
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}