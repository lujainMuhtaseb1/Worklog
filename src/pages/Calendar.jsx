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
  localISO,
  monthRange,
  parseLocalDate,
  MONTHS_AR,
} from '../lib/helpers'

const WEEKDAYS = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
]

export default function Calendar() {
  const now = new Date()
  const today = localISO()

  const [year, setYear] =
    useState(now.getFullYear())

  const [month, setMonth] =
    useState(now.getMonth())

  const [days, setDays] =
    useState([])

  const [loading, setLoading] =
    useState(true)

  const [error, setError] =
    useState('')

  const nav =
    useNavigate()

  const range =
    monthRange(year, month)

  useEffect(() => {
    let mounted = true

    async function load() {
      setLoading(true)
      setError('')

      const {
        data,
        error: fetchError,
      } = await supabase
        .from('work_days')
        .select(`
          id,
          work_date,
          is_holiday,
          holiday_reason,
          worker_daily_records(status)
        `)
        .gte(
          'work_date',
          range.start
        )
        .lte(
          'work_date',
          range.end
        )
        .order('work_date')

      if (!mounted) return

      if (fetchError) {
        setError(
          'تعذر تحميل التقويم.'
        )
      }

      setDays(data || [])
      setLoading(false)
    }

    load()

    return () => {
      mounted = false
    }
  }, [
    range.start,
    range.end,
  ])

  const map =
    useMemo(
      () =>
        Object.fromEntries(
          days.map(d => [
            d.work_date,
            d,
          ])
        ),
      [days]
    )

  const first =
    parseLocalDate(
      range.start
    )

  const total =
    new Date(
      year,
      month + 1,
      0
    ).getDate()

  const cells = []

  for (
    let i = 0;
    i < first.getDay();
    i++
  ) {
    cells.push(null)
  }

  for (
    let d = 1;
    d <= total;
    d++
  ) {
    cells.push(
      localISO(
        new Date(
          year,
          month,
          d
        )
      )
    )
  }

  function changeMonth(delta) {
    const d =
      new Date(
        year,
        month + delta,
        1
      )

    setYear(
      d.getFullYear()
    )

    setMonth(
      d.getMonth()
    )
  }

  function openDate(iso) {
    if (iso > today)
      return

    nav(
      `/daily-log?date=${iso}`
    )
  }

  if (loading) {
    return (
      <div className="loading-block">
        جارٍ تحميل التقويم...
      </div>
    )
  }

  return (
    <div className="page stack-lg">
      <div className="page-header">
        <div>
          <h1>
            التقويم
          </h1>

          <p className="muted">
            كل أيام الشهر ظاهرة هنا.
          </p>
        </div>

        <div className="month-picker">
          <button
            className="secondary"
            onClick={() =>
              changeMonth(-1)
            }
          >
            ‹
          </button>

          <strong>
            {MONTHS_AR[month]} {year}
          </strong>

          <button
            className="secondary"
            onClick={() =>
              changeMonth(1)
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

      <section className="card calendar-card">
        <div className="calendar-head">
          {WEEKDAYS.map(
            x => (
              <span key={x}>
                {x}
              </span>
            )
          )}
        </div>

        <div className="calendar-grid">
          {cells.map(
            (iso, i) => {
              if (!iso) {
                return (
                  <div
                    key={`empty-${i}`}
                    className="calendar-empty"
                  />
                )
              }

              const record =
                map[iso]

              const future =
                iso > today

              const present =
                (
                  record?.worker_daily_records ||
                  []
                ).filter(
                  r =>
                    r.status ===
                    'present'
                ).length

              const absent =
                (
                  record?.worker_daily_records ||
                  []
                ).filter(
                  r =>
                    r.status ===
                    'absent'
                ).length

              const className =
                `calendar-day ${
                  record?.is_holiday
                    ? 'holiday'
                    : record
                    ? 'has-record'
                    : 'missing-record'
                } ${
                  iso === today
                    ? 'today'
                    : ''
                } ${
                  future
                    ? 'future'
                    : ''
                }`

              return (
                <button
                  key={iso}
                  type="button"
                  disabled={future}
                  className={className}
                  onClick={() =>
                    openDate(iso)
                  }
                  title={
                    future
                      ? 'تاريخ مستقبلي'
                      : record?.is_holiday
                      ? `عطلة${
                          record.holiday_reason
                            ? ` — ${record.holiday_reason}`
                            : ''
                        }`
                      : record
                      ? 'فتح السجل وتعديله'
                      : 'إضافة سجل لهذا اليوم'
                  }
                >
                  <strong>
                    {Number(
                      iso.slice(-2)
                    )}
                  </strong>

                  <span>
                    {future
                      ? 'مستقبل'
                      : record?.is_holiday
                      ? 'عطلة'
                      : record
                      ? `${present} حاضر · ${absent} غياب`
                      : 'غير مسجل'}
                  </span>
                </button>
              )
            }
          )}
        </div>
      </section>

      <p className="muted small">
        الأخضر = يوم مسجل، الأزرق =
        عطلة، البرتقالي = يوم حتى الآن
        لم يُسجل.
      </p>
    </div>
  )
}