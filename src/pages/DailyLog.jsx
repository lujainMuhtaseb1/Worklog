import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import {
  localISO,
  weekdayName,
  formatDate,
  monthRange,
  formatMonth,
} from '../lib/helpers'

const emptyRow = () => ({
  status: '',
  siteId: '',
  workTypeId: '',
  workTypeName: '',
  details: '',
  notes: '',
  absenceReason: '',
})

export default function DailyLog() {
  const [params] = useSearchParams()

  const [workers, setWorkers] = useState([])
  const [sites, setSites] = useState([])
  const [types, setTypes] = useState([])
  const [days, setDays] = useState([])

  const today = localISO()
  const todayParts = today.split('-').map(Number)

  const [viewYear, setViewYear] = useState(todayParts[0])
  const [viewMonth, setViewMonth] = useState(
    todayParts[1] - 1
  )

  const [date, setDate] = useState(today)
  const [generalNotes, setGeneralNotes] = useState('')
  const [isHoliday, setIsHoliday] = useState(false)

  const [rows, setRows] = useState({})
  const [selectedDay, setSelectedDay] = useState(null)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  const activeWorkers = useMemo(
    () => workers.filter(w => w.active),
    [workers]
  )

  const formWorkers = useMemo(() => {
    if (!selectedDay) return activeWorkers

    const day = days.find(d => d.id === selectedDay)

    const recordedIds = new Set(
      (day?.worker_daily_records || []).map(
        r => r.worker_id
      )
    )

    return workers.filter(
      w => w.active || recordedIds.has(w.id)
    )
  }, [
    workers,
    activeWorkers,
    days,
    selectedDay,
  ])

  const visibleWorkers = useMemo(
    () =>
      formWorkers.filter(w =>
        w.name
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [formWorkers, search]
  )

  const selectableSites = useMemo(() => {
    if (!selectedDay) {
      return sites.filter(s => s.active)
    }

    const day = days.find(d => d.id === selectedDay)

    const recordedSiteIds = new Set(
      (day?.worker_daily_records || [])
        .map(r => r.site_id)
        .filter(Boolean)
    )

    return sites.filter(
      s => s.active || recordedSiteIds.has(s.id)
    )
  }, [
    sites,
    days,
    selectedDay,
  ])

  function buildRows(
    day = null,
    workerList = formWorkers
  ) {
    const result = {}

    workerList.forEach(w => {
      result[w.id] = emptyRow()
    })

    ;(day?.worker_daily_records || []).forEach(
      r => {
        result[r.worker_id] = {
          status: r.status,
          siteId: r.site_id || '',
          workTypeId: r.work_type_id || '',
          workTypeName:
            r.work_types?.name || '',
          details: r.work_details || '',
          notes: r.notes || '',
          absenceReason:
            r.absence_reason || '',
        }
      }
    )

    return result
  }

  const monthRangeValue = monthRange(
    viewYear,
    viewMonth
  )

  const draftKey =
    `worklog-daily-log-draft-${viewYear}-${String(
      viewMonth + 1
    ).padStart(2, '0')}`

  function daySelect(dateValue) {
    return supabase
      .from('work_days')
      .select(`
        id,
        work_date,
        general_notes,
        is_holiday,
        holiday_reason,
        worker_daily_records(
          id,
          worker_id,
          status,
          site_id,
          work_type_id,
          work_details,
          notes,
          absence_reason,
          workers(name),
          work_sites(name),
          work_types(name)
        )
      `)
      .eq('work_date', dateValue)
      .maybeSingle()
  }

  function clearDraft(key = draftKey) {
    try {
      sessionStorage.removeItem(key)
    } catch {
      // Ignore storage errors.
    }
  }

  function hasDraftContent() {
    return Boolean(
      generalNotes.trim() ||
      isHoliday ||
      Object.values(rows).some(r =>
        r.status ||
        r.siteId ||
        r.workTypeId ||
        r.workTypeName ||
        r.details ||
        r.notes ||
        r.absenceReason
      )
    )
  }

  function saveDraft() {
    try {
      if (!hasDraftContent()) {
        clearDraft()
        return
      }

      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          date,
          generalNotes,
          isHoliday,
          rows,
          selectedDay,
        })
      )
    } catch {
      // Ignore storage errors.
    }
  }

  function restoreDraft() {
    try {
      const raw =
        sessionStorage.getItem(draftKey)

      if (!raw) return false

      const draft = JSON.parse(raw)

      if (
        !draft ||
        typeof draft !== 'object'
      ) {
        return false
      }

      if (
        draft.date &&
        draft.date <= localISO()
      ) {
        setDate(draft.date)
      }

      setGeneralNotes(
        draft.generalNotes || ''
      )

      setIsHoliday(
        Boolean(draft.isHoliday)
      )

      setRows(draft.rows || {})
      setSelectedDay(
        draft.selectedDay || null
      )

      return true
    } catch {
      clearDraft()
      return false
    }
  }

  function changeMonth(delta) {
    const next = new Date(
      viewYear,
      viewMonth + delta,
      1
    )

    const nextYear = next.getFullYear()
    const nextMonth = next.getMonth()

    setViewYear(nextYear)
    setViewMonth(nextMonth)
    setError('')

    const nextRange = monthRange(
      nextYear,
      nextMonth
    )

    const nextDate =
      nextRange.start > localISO()
        ? localISO()
        : nextRange.end > localISO()
        ? localISO()
        : nextRange.end

    setDate(nextDate)
    setGeneralNotes('')
    setIsHoliday(false)
    setSelectedDay(null)
    setRows({})
  }

  async function load() {
    setLoading(true)
    setError('')

    const [w, s, t, d] =
      await Promise.all([
        supabase
          .from('workers')
          .select('*')
          .order('name'),

        supabase
          .from('work_sites')
          .select('*')
          .order('active', {
            ascending: false,
          })
          .order('name'),

        supabase
          .from('work_types')
          .select('*')
          .order('name'),

        supabase
          .from('work_days')
          .select(`
            id,
            work_date,
            general_notes,
            is_holiday,
            holiday_reason,
            worker_daily_records(
              id,
              worker_id,
              status,
              site_id,
              work_type_id,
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
            monthRangeValue.start
          )
          .lte(
            'work_date',
            monthRangeValue.end
          )
          .order('work_date', {
            ascending: true,
          }),
      ])

    if (
      w.error ||
      s.error ||
      t.error ||
      d.error
    ) {
      setError(
        'تعذر تحميل بيانات السجل. تأكد من اتصال Supabase.'
      )
    }

    setWorkers(w.data || [])
    setSites(s.data || [])
    setTypes(t.data || [])
    setDays(d.data || [])
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [viewYear, viewMonth])

  useEffect(() => {
    const requested =
      params.get('date')

    if (
      !requested ||
      requested > localISO() ||
      loading
    ) {
      return
    }

    const [
      requestedYear,
      requestedMonth,
    ] = requested
      .split('-')
      .map(Number)

    if (
      requestedYear !== viewYear ||
      requestedMonth - 1 !== viewMonth
    ) {
      setViewYear(requestedYear)
      setViewMonth(
        requestedMonth - 1
      )
      return
    }

    let cancelled = false

    async function openRequestedDate() {
      const cached = days.find(
        d => d.work_date === requested
      )

      if (cached) {
        if (!cancelled) {
          setDate(requested)
          setGeneralNotes('')
          setIsHoliday(false)
          setSelectedDay(null)
          setRows(
            buildRows(null, activeWorkers)
          )

          setError(
            'هذا التاريخ مسجل مسبقاً. إذا بدك تعدّل عليه، استخدم زر "تعديل" من قائمة السجلات.'
          )
        }

        return
      }

      const {
        data,
        error: fetchError,
      } = await daySelect(requested)

      if (cancelled) return

      if (fetchError) {
        setError(
          'تعذر فتح السجل المطلوب.'
        )
        prepareNewDate(requested)
        return
      }

      if (data) {
        setDays(prev =>
          [
            ...prev.filter(
              d => d.id !== data.id
            ),
            data,
          ].sort((a, b) =>
            a.work_date.localeCompare(
              b.work_date
            )
          )
        )

        setDate(requested)
        setGeneralNotes('')
        setIsHoliday(false)
        setSelectedDay(null)
        setRows(
          buildRows(null, activeWorkers)
        )

        setError(
          'هذا التاريخ مسجل مسبقاً. إذا بدك تعدّل عليه، استخدم زر "تعديل" من قائمة السجلات.'
        )
      } else {
        prepareNewDate(requested)
      }
    }

    openRequestedDate()

    return () => {
      cancelled = true
    }
  }, [
    params,
    loading,
    days,
    workers,
    viewYear,
    viewMonth,
  ])

  useEffect(() => {
    if (loading) return

    const requested =
      params.get('date')

    if (requested) return

    restoreDraft()
  }, [
    loading,
    viewYear,
    viewMonth,
  ])

  useEffect(() => {
    if (loading) return
    saveDraft()
  }, [
    date,
    generalNotes,
    isHoliday,
    rows,
    selectedDay,
    loading,
    viewYear,
    viewMonth,
  ])

  function prepareNewDate(iso) {
    if (!iso) return

    if (iso > localISO()) {
      setError(
        'لا يمكن تسجيل تاريخ مستقبلي.'
      )
      return
    }

    const existing =
      days.find(
        d => d.work_date === iso
      )

    if (existing) {
      setDate(iso)
      setGeneralNotes('')
      setIsHoliday(false)
      setSelectedDay(null)
      setRows(
        buildRows(null, activeWorkers)
      )

      setError(
        'هذا التاريخ مسجل مسبقاً. إذا بدك تعدّل عليه، استخدم زر "تعديل" من قائمة السجلات.'
      )

      return
    }

    setDate(iso)
    setGeneralNotes('')
    setIsHoliday(false)
    setSelectedDay(null)
    setRows(
      buildRows(null, activeWorkers)
    )
    setError('')
  }

  function editDay(day) {
    clearDraft(
      `worklog-daily-log-draft-${day.work_date.slice(
        0,
        4
      )}-${day.work_date.slice(5, 7)}`
    )

    const recordedIds = new Set(
      (day.worker_daily_records || []).map(
        r => r.worker_id
      )
    )

    const list = workers.filter(
      w =>
        w.active ||
        recordedIds.has(w.id)
    )

    setDate(day.work_date)

    setGeneralNotes(
      day.general_notes || ''
    )

    setIsHoliday(
      Boolean(day.is_holiday)
    )

    setRows(
      buildRows(day, list)
    )

    setSelectedDay(day.id)
    setError('')

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }

  function reset() {
    clearDraft()

    const currentYear =
      Number(
        localISO().slice(0, 4)
      )

    const currentMonth =
      Number(
        localISO().slice(5, 7)
      ) - 1

    const range = monthRange(
      viewYear,
      viewMonth
    )

    const resetDate =
      viewYear === currentYear &&
      viewMonth === currentMonth
        ? localISO()
        : range.end < localISO()
        ? range.end
        : localISO()

    setDate(resetDate)
    setGeneralNotes('')
    setIsHoliday(false)
    setSelectedDay(null)
    setRows(
      buildRows(null, activeWorkers)
    )
    setError('')
  }

  function change(
    id,
    key,
    value
  ) {
    setRows(prev => {
      const next = {
        ...prev,
        [id]: {
          ...(prev[id] ||
            emptyRow()),
          [key]: value,
        },
      }

      if (
        key === 'status' &&
        value === 'absent'
      ) {
        next[id] = {
          ...next[id],
          siteId: '',
          workTypeId: '',
          workTypeName: '',
          details: '',
        }
      }

      if (
        key === 'status' &&
        value === 'present'
      ) {
        next[id] = {
          ...next[id],
          absenceReason: '',
        }
      }

      return next
    })
  }

  function markAll(status) {
    setRows(prev => {
      const next = { ...prev }

      formWorkers.forEach(w => {
        next[w.id] = {
          ...(next[w.id] ||
            emptyRow()),
          status,
        }

        if (status === 'absent') {
          next[w.id].siteId = ''
          next[w.id].workTypeId = ''
          next[w.id].workTypeName = ''
          next[w.id].details = ''
        } else {
          next[w.id].absenceReason = ''
        }
      })

      return next
    })
  }

  function applyAll(
    key,
    value
  ) {
    if (!value) return

    setRows(prev => {
      const next = { ...prev }

      formWorkers
        .filter(
          w =>
            next[w.id]?.status ===
            'present'
        )
        .forEach(w => {
          next[w.id] = {
            ...(next[w.id] ||
              emptyRow()),
            [key]: value,
          }
        })

      return next
    })
  }

  async function copyYesterday() {
    const d = new Date(
      `${date}T00:00:00`
    )

    d.setDate(
      d.getDate() - 1
    )

    const yesterday = localISO(d)

    let day = days.find(
      x =>
        x.work_date ===
        yesterday
    )

    if (!day) {
      const {
        data,
        error: fetchError,
      } = await supabase
        .from('work_days')
        .select(`
          id,
          work_date,
          general_notes,
          is_holiday,
          holiday_reason,
          worker_daily_records(
            id,
            worker_id,
            status,
            site_id,
            work_type_id,
            work_details,
            notes,
            absence_reason,
            workers(name),
            work_sites(name),
            work_types(name)
          )
        `)
        .eq(
          'work_date',
          yesterday
        )
        .maybeSingle()

      if (fetchError) {
        setError(
          'تعذر قراءة سجل أمس.'
        )
        return
      }

      day = data
    }

    if (!day) {
      setError(
        'لا يوجد سجل لليوم السابق.'
      )
      return
    }

    if (day.is_holiday) {
      setError(
        'اليوم السابق كان عطلة ولا يمكن نسخ بيانات العمال منه.'
      )
      return
    }

    setRows(
      buildRows(
        day,
        formWorkers
      )
    )

    setGeneralNotes(
      day.general_notes || ''
    )

    setIsHoliday(false)
    setSelectedDay(null)
    setError('')
  }

  async function ensureType(name) {
    const clean = name?.trim()

    if (!clean) return null

    const found = types.find(
      t =>
        t.name.toLowerCase() ===
        clean.toLowerCase()
    )

    if (found) return found.id

    const {
      data,
      error: insertError,
    } = await supabase
      .from('work_types')
      .insert({
        name: clean,
      })
      .select()
      .single()

    if (
      insertError?.code ===
      '23505'
    ) {
      const {
        data: again,
        error: againError,
      } = await supabase
        .from('work_types')
        .select('id,name')
        .eq('name', clean)
        .single()

      if (againError)
        throw againError

      return again.id
    }

    if (insertError)
      throw insertError

    setTypes(prev =>
      [...prev, data].sort(
        (a, b) =>
          a.name.localeCompare(
            b.name
          )
      )
    )

    return data.id
  }

  async function save(e) {
    e.preventDefault()
    setError('')

    if (date > localISO()) {
      setError(
        'لا يمكن تسجيل تاريخ مستقبلي.'
      )
      return
    }

    const existingForSelected =
      selectedDay
        ? days.find(
            d =>
              d.id ===
              selectedDay
          )
        : null

    if (
      isHoliday &&
      existingForSelected &&
      (
        existingForSelected
          .worker_daily_records
          ?.length || 0
      ) > 0
    ) {
      setError(
        'هذا اليوم يحتوي سجلات عمال. لا يمكن تحويله إلى عطلة قبل معالجة السجلات الموجودة.'
      )
      return
    }

    if (!selectedDay) {
      const {
        data: existingDay,
        error: existingErr,
      } = await daySelect(date)

      if (existingErr) {
        setError(
          'تعذر التحقق من وجود سجل لهذا التاريخ.'
        )
        return
      }

      if (existingDay) {
        setDays(prev =>
          [
            ...prev.filter(
              d =>
                d.id !==
                existingDay.id
            ),
            existingDay,
          ].sort((a, b) =>
            a.work_date.localeCompare(
              b.work_date
            )
          )
        )

        setError(
          'هذا التاريخ مسجل مسبقاً. لم يتم حفظ البيانات الجديدة. إذا بدك تعدّل عليه، استخدم زر "تعديل" من قائمة السجلات.'
        )

        return
      }
    }

    if (!isHoliday) {
      if (!formWorkers.length) {
        setError(
          'أضف العمال أولاً.'
        )
        return
      }

      const incomplete =
        formWorkers.filter(
          w =>
            !rows[w.id]?.status
        )

      if (incomplete.length) {
        setError(
          `حدد حالة كل العمال قبل الحفظ. المتبقي: ${incomplete
            .map(w => w.name)
            .join('، ')}`
        )
        return
      }

      const missingSite =
        formWorkers.filter(
          w =>
            rows[w.id]?.status ===
              'present' &&
            !rows[w.id]?.siteId
        )

      if (missingSite.length) {
        setError(
          `اختر موقع العمل للعمال الحاضرين: ${missingSite
            .map(w => w.name)
            .join('، ')}`
        )
        return
      }
    }

    setSaving(true)

    try {
      const {
        data: day,
        error: dayErr,
      } = await supabase
        .from('work_days')
        .upsert(
          {
            ...(selectedDay
              ? {
                  id: selectedDay,
                }
              : {}),
            work_date: date,
            general_notes:
              generalNotes.trim() ||
              null,
            is_holiday:
              isHoliday,
            holiday_reason:
              null,
          },
          {
            onConflict:
              'work_date',
          }
        )
        .select()
        .single()

      if (dayErr) throw dayErr

      if (isHoliday) {
        clearDraft()
        reset()
        await load()
        return
      }

      const payload = []

      for (
        const w of formWorkers
      ) {
        const r =
          rows[w.id]

        payload.push({
          work_day_id:
            day.id,

          worker_id:
            w.id,

          status:
            r.status,

          site_id:
            r.status ===
            'present'
              ? r.siteId
              : null,

          work_type_id:
            r.status ===
            'present'
              ? await ensureType(
                  r.workTypeId
                    ? types.find(
                        t =>
                          t.id ===
                          r.workTypeId
                      )?.name
                    : r.workTypeName
                )
              : null,

          work_details:
            r.status ===
            'present'
              ? r.details?.trim() ||
                null
              : null,

          notes:
            r.notes?.trim() ||
            null,

          absence_reason:
            r.status ===
            'absent'
              ? r.absenceReason?.trim() ||
                null
              : null,
        })
      }

      const {
        error: rowErr,
      } = await supabase
        .from(
          'worker_daily_records'
        )
        .upsert(payload, {
          onConflict:
            'work_day_id,worker_id',
        })

      if (rowErr)
        throw rowErr

      const keepIds =
        formWorkers.map(
          w => w.id
        )

      const staleQuery =
        supabase
          .from(
            'worker_daily_records'
          )
          .delete()
          .eq(
            'work_day_id',
            day.id
          )

      if (keepIds.length) {
        staleQuery.not(
          'worker_id',
          'in',
          `(${keepIds.join(',')})`
        )
      }

      const {
        error: staleErr,
      } = await staleQuery

      if (staleErr)
        throw staleErr

      await supabase
        .from('notifications')
        .delete()
        .eq(
          'type',
          'missing_day'
        )
        .eq(
          'related_date',
          date
        )

      clearDraft()
      reset()
      await load()
    } catch (err) {
      setError(
        err.code === '23505'
          ? 'يوجد تعارض في السجل. حدّث الصفحة وحاول مرة أخرى.'
          : `تعذر الحفظ: ${
              err.message ||
              'خطأ غير معروف'
            }`
      )
    } finally {
      setSaving(false)
    }
  }

  async function remove(day) {
    if (
      !confirm(
        `حذف سجل ${formatDate(
          day.work_date
        )} بالكامل؟ يمكنك استرجاعه من سلة المحذوفات.`
      )
    ) {
      return
    }

    setError('')

    const snapshot = {
      id: day.id,
      work_date:
        day.work_date,

      general_notes:
        day.general_notes ||
        null,

      is_holiday:
        Boolean(day.is_holiday),

      holiday_reason:
        day.holiday_reason ||
        null,

      worker_daily_records:
        day.worker_daily_records ||
        [],
    }

    const {
      data: deleted,
      error: archiveError,
    } = await supabase
      .from(
        'deleted_records'
      )
      .insert({
        table_name:
          'work_days',
        record_id:
          day.id,
        record_data:
          snapshot,
      })
      .select()
      .single()

    if (archiveError) {
      setError(
        `تعذر تجهيز السجل للاسترجاع: ${archiveError.message}`
      )
      return
    }

    const {
      error: deleteError,
    } = await supabase
      .from('work_days')
      .delete()
      .eq(
        'id',
        day.id
      )

    if (deleteError) {
      await supabase
        .from(
          'deleted_records'
        )
        .delete()
        .eq(
          'id',
          deleted.id
        )

      setError(
        `تعذر حذف السجل: ${deleteError.message}`
      )
      return
    }

    if (
      selectedDay ===
      day.id
    ) {
      reset()
    }

    if (
      day.work_date <=
      localISO()
    ) {
      await supabase
        .from(
          'notifications'
        )
        .upsert(
          {
            type: 'missing_day',
            message: `لا يوجد سجل عمل ليوم ${formatDate(
              day.work_date
            )}.`,
            related_date:
              day.work_date,
            is_read: false,
          },
          {
            onConflict:
              'type,related_date',
            ignoreDuplicates:
              true,
          }
        )
    }

    await load()
  }

  if (loading) {
    return <Loading />
  }

  return (
    <div className="page stack-lg">
      <PageHeader
        title="السجل اليومي"
        subtitle="أدخل بيانات اليوم مرة واحدة، والنظام يرتبها ويحسبها تلقائياً."
      />

      <div className="page-header">
        <div>
          <span className="muted small">
            الشهر المعروض
          </span>

          <div className="month-picker">
            <button
              type="button"
              className="secondary"
              onClick={() =>
                changeMonth(-1)
              }
            >
              ‹
            </button>

            <strong>
              {formatMonth(
                viewYear,
                viewMonth
              )}
            </strong>

            <button
              type="button"
              className="secondary"
              onClick={() =>
                changeMonth(1)
              }
            >
              ›
            </button>
          </div>
        </div>
      </div>

      <form
        className="card stack-lg"
        onSubmit={save}
      >
        <div className="form-grid three">
          <Field label="التاريخ">
            <input
              type="date"
              value={date}
              max={localISO()}
              disabled={!!selectedDay}
              onChange={e =>
                prepareNewDate(
                  e.target.value
                )
              }
            />
          </Field>

          <div className="date-preview">
            <span>
              {weekdayName(date)}
            </span>

            <strong>
              {formatDate(date)}
            </strong>
          </div>

          <Field label="ملاحظات اليوم">
            <input
              value={generalNotes}
              onChange={e =>
                setGeneralNotes(
                  e.target.value
                )
              }
              placeholder="ملاحظة عامة اختيارية"
            />
          </Field>
        </div>

        <div className="holiday-box">
          <label className="holiday-check">
            <input
              type="checkbox"
              checked={isHoliday}
              onChange={e => {
                setIsHoliday(
                  e.target.checked
                )
              }}
              disabled={
                Boolean(
                  selectedDay &&
                    (
                      days.find(
                        d =>
                          d.id ===
                          selectedDay
                      )?.worker_daily_records
                        ?.length
                    )
                )
              }
            />

            <span>
              هذا اليوم عطلة
            </span>
          </label>
        </div>

        {!isHoliday && (
          <>
            <div className="toolbar">
              <div className="toolbar-title">
                العمال{' '}
                <span>
                  {formWorkers.length}
                </span>
              </div>

              <input
                className="compact-search"
                placeholder="فلترة العمال..."
                value={search}
                onChange={e =>
                  setSearch(
                    e.target.value
                  )
                }
              />

              <button
                type="button"
                className="secondary"
                onClick={() =>
                  markAll(
                    'present'
                  )
                }
              >
                تحديد الكل حاضر
              </button>

              <button
                type="button"
                className="secondary"
                onClick={() =>
                  markAll(
                    'absent'
                  )
                }
              >
                تحديد الكل غائب
              </button>

              <button
                type="button"
                className="secondary"
                onClick={
                  copyYesterday
                }
              >
                نسخ أمس
              </button>
            </div>

            {selectedDay &&
              formWorkers.some(
                w => !w.active
              ) && (
                <div className="alert warning">
                  هذا السجل يحتوي عمالاً غير نشطين حالياً.
                  سيبقى سجلهم محفوظاً ويمكنك تعديله.
                </div>
              )}

            <div className="bulk-row">
              <span className="muted small">
                تطبيق على الحاضرين:
              </span>

              <select
                onChange={e =>
                  applyAll(
                    'siteId',
                    e.target.value
                  )
                }
                defaultValue=""
              >
                <option value="">
                  اختر موقعاً
                </option>

                {selectableSites.map(
                  s => (
                    <option
                      key={s.id}
                      value={s.id}
                    >
                      {s.name}
                      {!s.active
                        ? ' — معطّل'
                        : ''}
                    </option>
                  )
                )}
              </select>

              <select
                onChange={e =>
                  applyAll(
                    'workTypeId',
                    e.target.value
                  )
                }
                defaultValue=""
              >
                <option value="">
                  اختر نوع عمل
                </option>

                {types.map(
                  t => (
                    <option
                      key={t.id}
                      value={t.id}
                    >
                      {t.name}
                    </option>
                  )
                )}
              </select>
            </div>

            <datalist id="work-types">
              {types.map(
                t => (
                  <option
                    key={t.id}
                    value={t.name}
                  />
                )
              )}
            </datalist>

            <div className="worker-log-list">
              {visibleWorkers.map(
                w => {
                  const r =
                    rows[w.id] ||
                    emptyRow()

                  return (
                    <div
                      className={`worker-log-row ${
                        r.status ||
                        ''
                      }`}
                      key={w.id}
                    >
                      <div className="worker-name">
                        <strong>
                          {w.name}
                        </strong>

                        <span>
                          {r.status ===
                          'present'
                            ? 'حاضر'
                            : r.status ===
                              'absent'
                            ? 'غائب'
                            : 'لم يُحدد'}

                          {!w.active
                            ? ' · غير نشط حالياً'
                            : ''}
                        </span>
                      </div>

                      <select
                        value={
                          r.status
                        }
                        onChange={e =>
                          change(
                            w.id,
                            'status',
                            e.target.value
                          )
                        }
                      >
                        <option value="">
                          الحالة
                        </option>

                        <option value="present">
                          حاضر
                        </option>

                        <option value="absent">
                          غائب
                        </option>
                      </select>

                      {r.status ===
                      'present' ? (
                        <>
                          <select
                            value={
                              r.siteId
                            }
                            onChange={e =>
                              change(
                                w.id,
                                'siteId',
                                e.target.value
                              )
                            }
                          >
                            <option value="">
                              الموقع
                            </option>

                            {selectableSites.map(
                              s => (
                                <option
                                  key={
                                    s.id
                                  }
                                  value={
                                    s.id
                                  }
                                >
                                  {s.name}
                                  {!s.active
                                    ? ' — معطّل'
                                    : ''}
                                </option>
                              )
                            )}
                          </select>

                          <input
                            list="work-types"
                            value={
                              r.workTypeName ||
                              (r.workTypeId
                                ? types.find(
                                    t =>
                                      t.id ===
                                      r.workTypeId
                                  )?.name ||
                                  ''
                                : '')
                            }
                            onChange={e => {
                              const match =
                                types.find(
                                  t =>
                                    t.name.toLowerCase() ===
                                    e.target.value.toLowerCase()
                                )

                              change(
                                w.id,
                                'workTypeId',
                                match?.id ||
                                  ''
                              )

                              change(
                                w.id,
                                'workTypeName',
                                e.target.value
                              )
                            }}
                            placeholder="نوع العمل"
                          />

                          <input
                            value={
                              r.details
                            }
                            onChange={e =>
                              change(
                                w.id,
                                'details',
                                e.target.value
                              )
                            }
                            placeholder="شو عمل؟"
                          />

                          <input
                            value={
                              r.notes
                            }
                            onChange={e =>
                              change(
                                w.id,
                                'notes',
                                e.target.value
                              )
                            }
                            placeholder="ملاحظة"
                          />
                        </>
                      ) : (
                        <input
                          value={
                            r.absenceReason
                          }
                          onChange={e =>
                            change(
                              w.id,
                              'absenceReason',
                              e.target.value
                            )
                          }
                          placeholder="سبب الغياب (اختياري)"
                        />
                      )}
                    </div>
                  )
                }
              )}
            </div>
          </>
        )}

        {isHoliday && (
          <div className="holiday-preview">
            <strong>
              هذا اليوم مسجل كعطلة
            </strong>

            <span className="muted small">
              لن يُطلب إدخال حضور أو غياب،
              ولن يُحسب اليوم كيوم عمل.
            </span>
          </div>
        )}

        {error && (
          <div className="alert danger">
            {error}
          </div>
        )}

        <div className="form-actions">
          <button
            disabled={saving}
          >
            {saving
              ? 'جارٍ الحفظ...'
              : selectedDay
              ? 'حفظ التعديلات'
              : 'حفظ السجل'}
          </button>

          {selectedDay && (
            <button
              type="button"
              className="secondary"
              onClick={reset}
            >
              إلغاء التعديل
            </button>
          )}
        </div>
      </form>

      <section className="card">
        <div className="section-head">
          <div>
            <h2>
              سجلات الشهر
            </h2>

            <p className="muted small">
              اضغط على تعديل لتعديل السجل.
            </p>
          </div>
        </div>

        {days.length === 0 ? (
          <div className="empty">
            لا توجد سجلات بعد.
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
                  <th>العمل</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {days.map(d => {
                  const rr =
                    d.worker_daily_records ||
                    []

                  const present =
                    rr.filter(
                      x =>
                        x.status ===
                        'present'
                    )

                  const absent =
                    rr.filter(
                      x =>
                        x.status ===
                        'absent'
                    )

                  const site = [
                    ...new Set(
                      present
                        .map(
                          x =>
                            x
                              .work_sites
                              ?.name
                        )
                        .filter(Boolean)
                    ),
                  ]

                  const wt = [
                    ...new Set(
                      present
                        .map(
                          x =>
                            x
                              .work_types
                              ?.name
                        )
                        .filter(Boolean)
                    ),
                  ]

                  return (
                    <tr
                      key={d.id}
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
                          : (
                              <span className="pill success">
                                {
                                  present.length
                                }
                              </span>
                            )}
                      </td>

                      <td>
                        {d.is_holiday
                          ? '—'
                          : (
                              <span className="pill danger">
                                {
                                  absent.length
                                }
                              </span>
                            )}
                      </td>

                      <td>
                        {d.is_holiday
                          ? '—'
                          : site.join(
                              '، '
                            ) || '—'}
                      </td>

                      <td>
                        {d.is_holiday
                          ? 'عطلة'
                          : wt.join(
                              '، '
                            ) || '—'}
                      </td>

                      <td>
                        <button
                          type="button"
                          className="secondary small-btn"
                          onClick={() =>
                            editDay(d)
                          }
                        >
                          تعديل
                        </button>

                        <button
                          type="button"
                          className="danger-btn small-btn"
                          onClick={() =>
                            remove(d)
                          }
                        >
                          حذف
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function PageHeader({
  title,
  subtitle,
}) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>

        <p className="muted">
          {subtitle}
        </p>
      </div>
    </div>
  )
}

function Field({
  label,
  children,
}) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
    </div>
  )
}

function Loading() {
  return (
    <div className="loading-block">
      جارٍ تحميل البيانات...
    </div>
  )
}