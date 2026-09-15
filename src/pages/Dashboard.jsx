import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import {
  localISO,
  monthRange,
  formatDate,
  weekdayName,
  formatMonth,
  daysBetween,
} from '../lib/helpers'

export default function Dashboard() {
  const now = new Date()

  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth())

  const [days, setDays] = useState([])
  const [workers, setWorkers] = useState([])
  const [sites, setSites] = useState([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const navigate = useNavigate()
  const range = monthRange(year, month)

  async function load() {
    setLoading(true)
    setError('')

    const [d, w, s] = await Promise.all([
      supabase
        .from('work_days')
        .select(`
          id,
          work_date,
          general_notes,
          is_holiday,
          holiday_reason,
          worker_daily_records(
            worker_id,
            status,
            site_id,
            work_type_id,
            workers(name),
            work_sites(name),
            work_types(name),
            work_details,
            notes,
            absence_reason
          )
        `)
        .gte('work_date', range.start)
        .lte('work_date', range.end)
        .order('work_date', {
          ascending: true,
        }),

      supabase
        .from('workers')
        .select('*')
        .order('name'),

      supabase
        .from('work_sites')
        .select('*')
        .eq('active', true),
    ])

    if (d.error || w.error || s.error) {
      setError('تعذر تحميل بيانات الشهر بالكامل.')
    }

    setDays(d.data || [])
    setWorkers(w.data || [])
    setSites(s.data || [])

    /*
     * الأيام التي لا يوجد لها سجل حتى اليوم
     * الجمعة مش مستثناة.
     * أيام العطلة تعتبر مسجلة، لذلك لا تظهر Missing Day.
     */
    const today = localISO()

    const endForMissing =
      range.end < today
        ? range.end
        : today

    const existing = new Set(
      (d.data || []).map(day => day.work_date)
    )

    const expected = daysBetween(
      range.start,
      endForMissing
    ).filter(
      date => !existing.has(date)
    )

    if (expected.length) {
      const notificationsPayload = expected
        .slice(0, 50)
        .map(date => ({
          type: 'missing_day',
          message: `لا يوجد سجل عمل ليوم ${formatDate(date)}.`,
          related_date: date,
          is_read: false,
        }))

      const { error: notificationError } =
        await supabase
          .from('notifications')
          .upsert(
            notificationsPayload,
            {
              onConflict: 'type,related_date',
              ignoreDuplicates: true,
            }
          )

      if (notificationError) {
        console.error(
          'Notification error:',
          notificationError
        )
      }
    }

    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [year, month])

  const stats = useMemo(() => {
    const all = days.flatMap(
      day => day.worker_daily_records || []
    )

    const present = all.filter(
      record => record.status === 'present'
    ).length

    const absent = all.filter(
      record => record.status === 'absent'
    ).length

    const totalRecorded = present + absent

    const today = localISO()

    const end =
      range.end < today
        ? range.end
        : today

    const existing = new Set(
      days.map(day => day.work_date)
    )

    const missing =
      end >= range.start
        ? daysBetween(
            range.start,
            end
          ).filter(
            date => !existing.has(date)
          )
        : []

    const workDays = days.filter(
      day => !day.is_holiday
    ).length

    const holidays = days.filter(
      day => day.is_holiday
    ).length

    return {
      present,
      absent,
      workDays,
      holidays,
      missing,
      attendance: totalRecorded
        ? Math.round(
            (present / totalRecorded) * 100
          )
        : 0,
    }
  }, [
    days,
    range.start,
    range.end,
  ])

  const workerStats = useMemo(
    () =>
      workers.map(worker => {
        const records = days.flatMap(
          day =>
            (day.worker_daily_records || []).filter(
              record =>
                record.worker_id === worker.id
            )
        )

        return {
          ...worker,

          present: records.filter(
            record =>
              record.status === 'present'
          ).length,

          absent: records.filter(
            record =>
              record.status === 'absent'
          ).length,
        }
      }),
    [days, workers]
  )

  function changeMonth(delta) {
    const d = new Date(
      year,
      month + delta,
      1
    )

    setYear(d.getFullYear())
    setMonth(d.getMonth())
  }

  if (loading) {
    return (
      <div className="loading-block">
        جارٍ تحميل الملخص...
      </div>
    )
  }

  return (
    <div className="page stack-lg">
      <div className="page-header">
        <div>
          <h1>نظرة عامة</h1>

          <p className="muted">
            الصورة الكاملة للعمل لهذا الشهر
            في مكان واحد.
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
            {formatMonth(year, month)}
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

      <div className="stats-grid">
        <Stat
          label="العمال النشطون"
          value={
            workers.filter(
              worker => worker.active
            ).length
          }
        />

        <Stat
          label="أيام العمل المسجلة"
          value={stats.workDays}
        />

        <Stat
          label="إجمالي الحضور"
          value={stats.present}
        />

        <Stat
          label="إجمالي الغياب"
          value={stats.absent}
        />

        <Stat
          label="مواقع العمل النشطة"
          value={sites.length}
        />
      </div>

      {stats.holidays > 0 && (
        <div className="attention holiday-attention">
          <div>
            <strong>أيام العطلة</strong>

            <p className="muted small">
              هذا الشهر يحتوي على{' '}
              {stats.holidays}{' '}
              {stats.holidays === 1
                ? 'يوم عطلة'
                : 'أيام عطلة'}
              ، وهي غير محسوبة كأيام عمل.
            </p>
          </div>

          <div className="attention-dates">
            {days
              .filter(day => day.is_holiday)
              .map(day => (
                <button
                  key={day.id}
                  type="button"
                  onClick={() =>
                    navigate(
                      `/daily-log?date=${day.work_date}`
                    )
                  }
                  title={
                    day.holiday_reason ||
                    'عطلة'
                  }
                >
                  {formatDate(day.work_date)}
                </button>
              ))}
          </div>
        </div>
      )}

      {stats.missing.length > 0 && (
        <div className="attention">
          <div>
            <strong>
              أيام تحتاج مراجعة
            </strong>

            <p className="muted small">
              يوجد أيام ضمن الشهر حتى اليوم
              لم يُسجل لها سجل.
            </p>
          </div>

          <div className="attention-dates">
            {stats.missing
              .slice(0, 8)
              .map(date => (
                <button
                  key={date}
                  type="button"
                  onClick={() =>
                    navigate(
                      `/daily-log?date=${date}`
                    )
                  }
                >
                  {formatDate(date)}
                </button>
              ))}

            {stats.missing.length > 8 && (
              <span>
                +{stats.missing.length - 8}
              </span>
            )}
          </div>
        </div>
      )}

      <section className="card">
        <div className="section-head">
          <div>
            <h2>السجل الشهري</h2>

            <p className="muted small">
              عرض الأيام من بداية الشهر إلى
              نهايته.
            </p>
          </div>
        </div>

        {days.length === 0 ? (
          <div className="empty">
            لا توجد سجلات في هذا الشهر.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>التاريخ</th>
                  <th>اليوم</th>
                  <th>الحالة</th>
                  <th>الحضور</th>
                  <th>الغياب</th>
                  <th>المواقع</th>
                  <th>أنواع العمل</th>
                  <th>ملاحظات</th>
                </tr>
              </thead>

              <tbody>
                {days.map(day => {
                  const records =
                    day.worker_daily_records || []

                  const presentRecords =
                    records.filter(
                      record =>
                        record.status ===
                        'present'
                    )

                  const absentRecords =
                    records.filter(
                      record =>
                        record.status ===
                        'absent'
                    )

                  const sitesForDay = [
                    ...new Set(
                      presentRecords
                        .map(
                          record =>
                            record.work_sites?.name
                        )
                        .filter(Boolean)
                    ),
                  ]

                  const workTypesForDay = [
                    ...new Set(
                      presentRecords
                        .map(
                          record =>
                            record.work_types?.name
                        )
                        .filter(Boolean)
                    ),
                  ]

                  return (
                    <tr
                      key={day.id}
                      className="clickable-row"
                      onClick={() =>
                        navigate(
                          `/daily-log?date=${day.work_date}`
                        )
                      }
                    >
                      <td>
                        {formatDate(
                          day.work_date
                        )}
                      </td>

                      <td>
                        {weekdayName(
                          day.work_date
                        )}
                      </td>

                      <td>
                        {day.is_holiday ? (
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
                        {day.is_holiday
                          ? '—'
                          : (
                              <span className="pill success">
                                {
                                  presentRecords.length
                                }
                              </span>
                            )}
                      </td>

                      <td>
                        {day.is_holiday
                          ? '—'
                          : (
                              <span className="pill danger">
                                {
                                  absentRecords.length
                                }
                              </span>
                            )}
                      </td>

                      <td>
                        {day.is_holiday
                          ? '—'
                          : sitesForDay.join('، ') ||
                            '—'}
                      </td>

                      <td>
                        {day.is_holiday
                          ? day.holiday_reason ||
                            'عطلة'
                          : workTypesForDay.join(
                              '، '
                            ) || '—'}
                      </td>

                      <td className="muted">
                        {day.general_notes ||
                          '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="two-col">
        <section className="card">
          <div className="section-head">
            <h2>ملخص العمال</h2>
          </div>

          <div className="mini-list">
            {workerStats.map(worker => (
              <div
                className="mini-row"
                key={worker.id}
              >
                <span>
                  {worker.name}

                  {!worker.active && (
                    <small className="muted">
                      {' '}
                      · معطّل
                    </small>
                  )}
                </span>

                <span className="muted">
                  حضور{' '}
                  <b>
                    {worker.present}
                  </b>
                  {' · '}
                  غياب{' '}
                  <b>
                    {worker.absent}
                  </b>
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="section-head">
            <h2>مؤشر الحضور</h2>
          </div>

          <div className="progress-wrap">
            <strong>
              {stats.attendance}%
            </strong>

            <div className="progress">
              <span
                style={{
                  width: `${Math.min(
                    100,
                    stats.attendance
                  )}%`,
                }}
              />
            </div>

            <p className="muted small">
              الحضور ÷ إجمالي سجلات الحضور
              والغياب.
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}

function Stat({ label, value }) {
  return (
    <div className="stat-card">
      <span className="muted small">
        {label}
      </span>

      <strong>{value}</strong>
    </div>
  )
}