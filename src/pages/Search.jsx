import {
  useEffect,
  useState,
} from 'react'
import {
  useSearchParams,
  useNavigate,
} from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import {
  formatDate,
  weekdayName,
} from '../lib/helpers'

export default function Search() {
  const [params] =
    useSearchParams()

  const q =
    params.get('q')?.trim() || ''

  const [workers, setWorkers] =
    useState([])

  const [sites, setSites] =
    useState([])

  const [days, setDays] =
    useState([])

  const [recordMatches, setRecordMatches] =
    useState([])

  const [loading, setLoading] =
    useState(true)

  const [error, setError] =
    useState('')

  const nav = useNavigate()

  useEffect(() => {
    let cancelled = false

    async function go() {
      if (!q) {
        setLoading(false)
        setWorkers([])
        setSites([])
        setDays([])
        setRecordMatches([])
        return
      }

      setLoading(true)
      setError('')

      const term = `%${q}%`

      const [
        w,
        s,
        noteDays,
        textRecords,
      ] = await Promise.all([
        supabase
          .from('workers')
          .select('*')
          .ilike('name', term)
          .limit(30),

        supabase
          .from('work_sites')
          .select('*')
          .ilike('name', term)
          .limit(30),

        supabase
          .from('work_days')
          .select(
            'id,work_date,general_notes'
          )
          .ilike(
            'general_notes',
            term
          )
          .limit(50),

        supabase
          .from('worker_daily_records')
          .select(`
            work_day_id,
            worker_id,
            status,
            work_details,
            notes,
            absence_reason,
            workers(name),
            work_sites(name),
            work_types(name)
          `)
          .or(
            `work_details.ilike.${term},notes.ilike.${term},absence_reason.ilike.${term}`
          )
          .limit(100),
      ])

      if (cancelled) return

      if (
        w.error ||
        s.error ||
        noteDays.error ||
        textRecords.error
      ) {
        setError(
          'تعذر تنفيذ البحث بالكامل. حاول مرة أخرى.'
        )
      }

      const workerIds =
        (w.data || []).map(
          x => x.id
        )

      const siteIds =
        (s.data || []).map(
          x => x.id
        )

      const [
        workerRecords,
        siteRecords,
      ] = await Promise.all([
        workerIds.length
          ? supabase
              .from(
                'worker_daily_records'
              )
              .select(`
                work_day_id,
                worker_id,
                status,
                work_details,
                notes,
                absence_reason,
                workers(name),
                work_sites(name),
                work_types(name)
              `)
              .in(
                'worker_id',
                workerIds
              )
              .limit(100)
          : Promise.resolve({
              data: [],
              error: null,
            }),

        siteIds.length
          ? supabase
              .from(
                'worker_daily_records'
              )
              .select(`
                work_day_id,
                worker_id,
                status,
                work_details,
                notes,
                absence_reason,
                workers(name),
                work_sites(name),
                work_types(name)
              `)
              .in(
                'site_id',
                siteIds
              )
              .limit(100)
          : Promise.resolve({
              data: [],
              error: null,
            }),
      ])

      const normalizedDate =
        normalizeDateQuery(q)

      let dateDays = []

      if (normalizedDate) {
        const {
          data,
          error: dateError,
        } = await supabase
          .from('work_days')
          .select(
            'id,work_date,general_notes'
          )
          .eq(
            'work_date',
            normalizedDate
          )
          .limit(1)

        if (dateError) {
          setError(
            'تعذر البحث بالتاريخ.'
          )
        }

        dateDays = data || []
      }

      const records = [
        ...(textRecords.data || []),
        ...(workerRecords.data || []),
        ...(siteRecords.data || []),
      ]

      const uniqueRecords =
        Array.from(
          new Map(
            records.map(r => [
              `${r.work_day_id}-${r.worker_id}`,
              r,
            ])
          ).values()
        )

      const recordIds = [
        ...new Set(
          uniqueRecords.map(
            r => r.work_day_id
          )
        ),
      ]

      let recordDays = []

      if (recordIds.length) {
        const {
          data,
          error: recordDayError,
        } = await supabase
          .from('work_days')
          .select(
            'id,work_date,general_notes'
          )
          .in(
            'id',
            recordIds
          )
          .order(
            'work_date',
            {
              ascending: false,
            }
          )

        if (recordDayError) {
          setError(
            'تعذر تحميل الأيام المطابقة.'
          )
        }

        recordDays = data || []
      }

      if (cancelled) return

      const combined = [
        ...(noteDays.data || []),
        ...dateDays,
        ...recordDays,
      ]

      const uniqueDays =
        Array.from(
          new Map(
            combined.map(d => [
              d.id,
              d,
            ])
          ).values()
        ).sort((a, b) =>
          b.work_date.localeCompare(
            a.work_date
          )
        )

      setWorkers(w.data || [])
      setSites(s.data || [])
      setDays(
        uniqueDays.slice(0, 50)
      )
      setRecordMatches(
        uniqueRecords
      )
      setLoading(false)
    }

    go()

    return () => {
      cancelled = true
    }
  }, [q])

  const recordByDay = new Map()

  recordMatches.forEach(r => {
    if (
      !recordByDay.has(
        r.work_day_id
      )
    ) {
      recordByDay.set(
        r.work_day_id,
        []
      )
    }

    recordByDay
      .get(r.work_day_id)
      .push(r)
  })

  return (
    <div className="page stack-lg">
      <div className="page-header">
        <div>
          <h1>
            نتائج البحث
          </h1>

          <p className="muted">
            البحث عن:{' '}
            <strong>
              {q || '—'}
            </strong>
          </p>
        </div>
      </div>

      {!q ? (
        <div className="empty card">
          اكتب كلمة في مربع البحث
          بالأعلى.
        </div>
      ) : loading ? (
        <div className="loading-block">
          جارٍ البحث...
        </div>
      ) : (
        <>
          <Result
            title="العمال"
            count={workers.length}
          >
            {workers.map(w => (
              <button
                className="result-row"
                key={w.id}
                onClick={() =>
                  nav('/workers')
                }
              >
                <strong>
                  {w.name}
                </strong>

                <span>
                  {w.active
                    ? 'نشط'
                    : 'معطّل'}
                </span>
              </button>
            ))}
          </Result>

          <Result
            title="مواقع العمل"
            count={sites.length}
          >
            {sites.map(s => (
              <button
                className="result-row"
                key={s.id}
                onClick={() =>
                  nav(
                    '/work-sites'
                  )
                }
              >
                <strong>
                  {s.name}
                </strong>

                <span>
                  {s.location || '—'}
                </span>
              </button>
            ))}
          </Result>

          <Result
            title="الأيام والسجلات"
            count={days.length}
          >
            {days.map(d => {
              const matches =
                recordByDay.get(
                  d.id
                ) || []

              return (
                <button
                  className="result-row result-row-stack"
                  key={d.id}
                  onClick={() =>
                    nav(
                      `/daily-log?date=${d.work_date}`
                    )
                  }
                >
                  <strong>
                    {formatDate(
                      d.work_date
                    )}{' '}
                    ·{' '}
                    {weekdayName(
                      d.work_date
                    )}
                  </strong>

                  <span>
                    {matches.length
                      ? matches
                          .map(
                            r =>
                              `${
                                r.workers
                                  ?.name ||
                                'عامل'
                              }: ${
                                r.work_details ||
                                r.notes ||
                                r.absence_reason ||
                                'مطابقة'
                              }`
                          )
                          .join(' · ')
                      : d.general_notes ||
                        'سجل يومي'}
                  </span>
                </button>
              )
            })}
          </Result>

          {error && (
            <div className="alert danger">
              {error}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function normalizeDateQuery(value) {
  if (
    /^\d{4}-\d{2}-\d{2}$/.test(
      value
    )
  ) {
    return value
  }

  const match = value.match(
    /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/
  )

  if (!match) return null

  const [, d, m, y] = match

  const iso = `${y}-${String(
    m
  ).padStart(2, '0')}-${String(
    d
  ).padStart(2, '0')}`

  const date = new Date(
    `${iso}T00:00:00`
  )

  return date.getFullYear() ===
    Number(y) &&
    date.getMonth() + 1 ===
      Number(m) &&
    date.getDate() ===
      Number(d)
    ? iso
    : null
}

function Result({
  title,
  count,
  children,
}) {
  return (
    <section className="card">
      <div className="section-head">
        <h2>{title}</h2>
        <span className="pill">
          {count}
        </span>
      </div>

      {count ? (
        children
      ) : (
        <div className="empty">
          لا توجد نتائج.
        </div>
      )}
    </section>
  )
}