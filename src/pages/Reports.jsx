import {
  useEffect,
  useMemo,
  useState,
} from 'react'
import {
  useSearchParams,
} from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import {
  monthRange,
  formatMonth,
  formatDate,
  weekdayName,
  downloadBlob,
  toExcelHtml,
  MONTHS_AR,
  daysBetween,
  localISO,
} from '../lib/helpers'

export default function Reports() {
  const now = new Date()
  const [params] =
    useSearchParams()

  const yearParam =
    params.get('year')

  const monthParam =
    params.get('month')

  const requestedYear =
    yearParam === null
      ? null
      : Number(yearParam)

  const requestedMonth =
    monthParam === null
      ? null
      : Number(monthParam)

  const initialYear =
    Number.isInteger(
      requestedYear
    ) &&
    requestedYear >= 2000 &&
    requestedYear <= 2100
      ? requestedYear
      : now.getFullYear()

  const initialMonth =
    Number.isInteger(
      requestedMonth
    ) &&
    requestedMonth >= 0 &&
    requestedMonth <= 11
      ? requestedMonth
      : now.getMonth()

  const [year, setYear] =
    useState(initialYear)

  const [month, setMonth] =
    useState(initialMonth)

  const [days, setDays] =
    useState([])

  const [workers, setWorkers] =
    useState([])

  const [loading, setLoading] =
    useState(true)

  const [message, setMessage] =
    useState('')

  const range =
    monthRange(
      year,
      month
    )

  useEffect(() => {
    const yParam =
      params.get('year')

    const mParam =
      params.get('month')

    const y =
      yParam === null
        ? null
        : Number(yParam)

    const m =
      mParam === null
        ? null
        : Number(mParam)

    if (
      Number.isInteger(y) &&
      y >= 2000 &&
      y <= 2100
    ) {
      setYear(y)
    }

    if (
      Number.isInteger(m) &&
      m >= 0 &&
      m <= 11
    ) {
      setMonth(m)
    }
  }, [params])

  async function load() {
    setLoading(true)
    setMessage('')

    const [d, w] =
      await Promise.all([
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
              work_details,
              notes,
              absence_reason,
              workers(name),
              work_sites(name),
              work_types(name)
            )
          `)
          .gte(
            'work_date',
            range.start
          )
          .lte(
            'work_date',
            range.end
          )
          .order('work_date'),

        supabase
          .from('workers')
          .select('*')
          .order('name'),
      ])

    setDays(d.data || [])
    setWorkers(w.data || [])
    setLoading(false)

    if (
      d.error ||
      w.error
    ) {
      setMessage(
        'تعذر تحميل بعض بيانات التقرير.'
      )
    }
  }

  useEffect(() => {
    load()
  }, [year, month])

  const rows =
    useMemo(
      () =>
        days.flatMap(
          d => {
            if (
              d.is_holiday
            ) {
              return [
                {
                  date:
                    d.work_date,

                  day:
                    weekdayName(
                      d.work_date
                    ),

                  worker: '',

                  status:
                    'عطلة',

                  site: '',

                  workType:
                    '',

                  details:
                    d.holiday_reason ||
                    '',

                  notes:
                    d.general_notes ||
                    '',
                },
              ]
            }

            return (
              d.worker_daily_records ||
              []
            ).map(r => ({
              date:
                d.work_date,

              day:
                weekdayName(
                  d.work_date
                ),

              worker:
                r.workers?.name ||
                '',

              status:
                r.status ===
                'present'
                  ? 'حاضر'
                  : 'غائب',

              site:
                r.work_sites?.name ||
                '',

              workType:
                r.work_types?.name ||
                '',

              details:
                r.work_details ||
                '',

              notes:
                r.notes ||
                r.absence_reason ||
                '',
            }))
          }
        ),
      [days]
    )

  const missingDates =
    useMemo(() => {
      const today =
        localISO()

      const last =
        range.end <
        today
          ? range.end
          : today

      if (
        last <
        range.start
      ) {
        return []
      }

      const existing =
        new Set(
          days.map(
            d =>
              d.work_date
          )
        )

      return daysBetween(
        range.start,
        last
      ).filter(
        d =>
          !existing.has(d)
      )
    }, [
      days,
      range.start,
      range.end,
    ])

  const holidayCount =
    days.filter(
      d => d.is_holiday
    ).length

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

  function excel() {
    const headers = [
      'التاريخ',
      'اليوم',
      'العامل',
      'الحالة',
      'الموقع',
      'نوع العمل',
      'تفاصيل العمل',
      'ملاحظات',
    ]

    const body =
      rows.map(r => [
        formatDate(r.date),
        r.day,
        r.worker,
        r.status,
        r.site,
        r.workType,
        r.details,
        r.notes,
      ])

    downloadBlob(
      toExcelHtml(
        headers,
        body
      ),
      `worklog-${year}-${String(
        month + 1
      ).padStart(2, '0')}.xls`,
      'application/vnd.ms-excel;charset=utf-8'
    )

    setMessage(
      'تم تنزيل ملف Excel المتوافق.'
    )
  }

  function text() {
    const present =
      rows.filter(
        r =>
          r.status ===
          'حاضر'
      ).length

    const absent =
      rows.filter(
        r =>
          r.status ===
          'غائب'
      ).length

    const lines = [
      `تقرير WORKLOG — ${formatMonth(
        year,
        month
      )}`,

      `أيام مسجلة: ${days.length}`,

      `أيام العمل: ${
        days.filter(
          d =>
            !d.is_holiday
        ).length
      }`,

      `أيام العطلة: ${holidayCount}`,

      `أيام غير مسجلة حتى اليوم: ${missingDates.length}`,

      `إجمالي الحضور: ${present}`,

      `إجمالي الغياب: ${absent}`,

      '',

      ...days.map(d => {
        if (
          d.is_holiday
        ) {
          return `${formatDate(
            d.work_date
          )} — ${weekdayName(
            d.work_date
          )}\nالحالة: عطلة\nسبب العطلة: ${
            d.holiday_reason ||
            '—'
          }\nملاحظات: ${
            d.general_notes ||
            '—'
          }`
        }

        const rr =
          d.worker_daily_records ||
          []

        return `${formatDate(
          d.work_date
        )} — ${weekdayName(
          d.work_date
        )}\nالحضور: ${
          rr
            .filter(
              r =>
                r.status ===
                'present'
            )
            .map(
              r =>
                r.workers?.name
            )
            .join('، ') ||
          '—'
        }\nالغياب: ${
          rr
            .filter(
              r =>
                r.status ===
                'absent'
            )
            .map(
              r =>
                r.workers?.name
            )
            .join('، ') ||
          '—'
        }\nملاحظات: ${
          d.general_notes ||
          '—'
        }`
      }),
    ]

    downloadBlob(
      lines.join('\n\n'),
      `worklog-report-${year}-${String(
        month + 1
      ).padStart(2, '0')}.txt`
    )

    setMessage(
      'تم إنشاء التقرير النصي.'
    )
  }

  function pdf() {
    document.title =
      `WORKLOG - ${formatMonth(
        year,
        month
      )}`

    window.print()

    setTimeout(() => {
      document.title =
        'WORKLOG'
    }, 1000)
  }

  if (loading) {
    return (
      <div className="loading-block">
        جارٍ تجهيز التقرير...
      </div>
    )
  }

  return (
    <div className="page stack-lg">
      <div className="page-header">
        <div>
          <h1>
            التقارير والتصدير
          </h1>

          <p className="muted">
            أنشئ تقرير الشهر أو صدّر
            البيانات بصيغة Excel أو اطبعها
            كملف PDF.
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

      {missingDates.length >
        0 && (
        <div className="attention">
          <div>
            <strong>
              أيام غير مسجلة
            </strong>

            <p className="muted small">
              يوجد{' '}
              {missingDates.length}
              يوم حتى اليوم بدون سجل.
            </p>
          </div>

          <div className="attention-dates">
            {missingDates
              .slice(0, 8)
              .map(d => (
                <span key={d}>
                  {formatDate(d)}
                </span>
              ))}

            {missingDates.length >
              8 && (
              <span>
                +
                {missingDates.length -
                  8}
              </span>
            )}
          </div>
        </div>
      )}

      {message && (
        <div className="alert success">
          {message}
        </div>
      )}

      <div className="export-grid">
        <ExportCard
          title="تقرير نصي"
          text="ملخص كامل قابل للنسخ والمشاركة."
          action={text}
          label="إنشاء التقرير"
        />

        <ExportCard
          title="Excel"
          text="ملف Excel متوافق مع جداول البيانات."
          action={excel}
          label="تصدير Excel"
        />

        <ExportCard
          title="PDF"
          text="نسخة للطباعة والحفظ كملف PDF."
          action={pdf}
          label="طباعة / PDF"
        />
      </div>

      <section className="card print-report">
        <div className="section-head">
          <div>
            <h2>
              معاينة التقرير
            </h2>

            <p className="muted small">
              {formatMonth(
                year,
                month
              )}{' '}
              · {days.length} أيام مسجلة ·{' '}
              {holidayCount} عطلات ·{' '}
              {
                workers.filter(
                  w =>
                    w.active
                ).length
              }{' '}
              عمال نشطين
            </p>
          </div>
        </div>

        <div className="report-summary">
          <div>
            <span>الحضور</span>

            <strong>
              {
                rows.filter(
                  r =>
                    r.status ===
                    'حاضر'
                ).length
              }
            </strong>
          </div>

          <div>
            <span>الغياب</span>

            <strong>
              {
                rows.filter(
                  r =>
                    r.status ===
                    'غائب'
                ).length
              }
            </strong>
          </div>

          <div>
            <span>العطلات</span>

            <strong>
              {holidayCount}
            </strong>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>التاريخ</th>
                <th>العامل</th>
                <th>الحالة</th>
                <th>الموقع</th>
                <th>العمل</th>
                <th>التفاصيل</th>
              </tr>
            </thead>

            <tbody>
              {rows.map(
                (r, i) => (
                  <tr
                    key={`${r.date}-${r.worker}-${i}`}
                  >
                    <td>
                      {formatDate(
                        r.date
                      )}
                    </td>

                    <td>
                      {r.worker ||
                        '—'}
                    </td>

                    <td>
                      {r.status}
                    </td>

                    <td>
                      {r.site ||
                        '—'}
                    </td>

                    <td>
                      {r.workType ||
                        '—'}
                    </td>

                    <td>
                      {r.details ||
                        r.notes ||
                        '—'}
                    </td>
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function ExportCard({
  title,
  text,
  action,
  label,
}) {
  return (
    <div className="card export-card">
      <div className="export-icon">
        ⇩
      </div>

      <h2>
        {title}
      </h2>

      <p className="muted">
        {text}
      </p>

      <button
        className="secondary"
        onClick={action}
      >
        {label}
      </button>
    </div>
  )
}