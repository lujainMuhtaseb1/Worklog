import {
  useEffect,
  useState,
} from 'react'
import { supabase } from '../lib/supabaseClient'
import {
  downloadBlob,
  localISO,
  formatDate,
} from '../lib/helpers'

export default function Settings() {
  const [notifications, setNotifications] =
    useState([])

  const [deleted, setDeleted] =
    useState([])

  const [message, setMessage] =
    useState('')

  const [messageType, setMessageType] =
    useState('success')

  const [loading, setLoading] =
    useState(true)

  const [busy, setBusy] =
    useState(false)

  function showMessage(
    text,
    type = 'success'
  ) {
    setMessage(text)
    setMessageType(type)
  }

  async function load() {
    setLoading(true)

    const [n, d] =
      await Promise.all([
        supabase
          .from('notifications')
          .select('*')
          .order('created_at', {
            ascending: false,
          })
          .limit(50),

        supabase
          .from('deleted_records')
          .select('*')
          .eq(
            'table_name',
            'work_days'
          )
          .order('deleted_at', {
            ascending: false,
          })
          .limit(50),
      ])

    if (n.error || d.error) {
      showMessage(
        'تعذر تحميل بعض بيانات الإعدادات.',
        'danger'
      )
    }

    setNotifications(n.data || [])
    setDeleted(d.data || [])
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  async function markAll() {
    setBusy(true)

    const { error } =
      await supabase
        .from('notifications')
        .update({
          is_read: true,
        })
        .eq(
          'is_read',
          false
        )

    if (error) {
      showMessage(
        'تعذر تحديث التنبيهات.',
        'danger'
      )
    } else {
      showMessage(
        'تم تعليم التنبيهات كمقروءة.'
      )

      await load()
    }

    setBusy(false)
  }

  async function backup() {
    setBusy(true)
    setMessage('')

    try {
      const [
        w,
        s,
        t,
        d,
        r,
        n,
        del,
      ] = await Promise.all([
        supabase
          .from('workers')
          .select('*'),

        supabase
          .from('work_sites')
          .select('*'),

        supabase
          .from('work_types')
          .select('*'),

        supabase
          .from('work_days')
          .select('*'),

        supabase
          .from(
            'worker_daily_records'
          )
          .select('*'),

        supabase
          .from('notifications')
          .select('*'),

        supabase
          .from('deleted_records')
          .select('*'),
      ])

      const firstError = [
        w,
        s,
        t,
        d,
        r,
        n,
        del,
      ].find(x => x.error)

      if (firstError) {
        throw firstError.error
      }

      const data = {
        app: 'WORKLOG',
        version: 3,
        exported_at:
          new Date().toISOString(),

        workers: w.data || [],
        work_sites: s.data || [],
        work_types: t.data || [],
        work_days: d.data || [],
        worker_daily_records:
          r.data || [],
        notifications:
          n.data || [],
        deleted_records:
          del.data || [],
      }

      downloadBlob(
        JSON.stringify(
          data,
          null,
          2
        ),
        `worklog-backup-${localISO()}.json`,
        'application/json;charset=utf-8'
      )

      showMessage(
        'تم إنشاء النسخة الاحتياطية بنجاح.'
      )
    } catch (e) {
      showMessage(
        `تعذر إنشاء النسخة الاحتياطية: ${
          e.message ||
          'خطأ غير معروف'
        }`,
        'danger'
      )
    } finally {
      setBusy(false)
    }
  }

  async function restoreBackup(event) {
    const file =
      event.target.files?.[0]

    event.target.value = ''

    if (!file) return

    try {
      const text =
        await file.text()

      const backup =
        JSON.parse(text)

      const required = [
        'workers',
        'work_sites',
        'work_types',
        'work_days',
        'worker_daily_records',
      ]

      if (
        backup?.app !==
          'WORKLOG' ||
        !required.every(
          key =>
            Array.isArray(
              backup[key]
            )
        )
      ) {
        throw new Error(
          'هذا الملف ليس نسخة WORKLOG صالحة.'
        )
      }

      const today = localISO()

      const futureDay =
        backup.work_days.find(
          day =>
            day?.work_date &&
            day.work_date >
              today
        )

      if (futureDay) {
        throw new Error(
          `النسخة الاحتياطية تحتوي على يوم مستقبلي: ${futureDay.work_date}`
        )
      }

      const backupDayIds =
        new Set(
          backup.work_days.map(
            day => day.id
          )
        )

      const invalidRecord =
        backup.worker_daily_records.find(
          record =>
            !backupDayIds.has(
              record.work_day_id
            ) ||
            !record.worker_id
        )

      if (invalidRecord) {
        throw new Error(
          'النسخة الاحتياطية تحتوي على سجل عامل غير مرتبط بيوم صحيح.'
        )
      }

      const ok = confirm(
        'سيتم دمج بيانات النسخة الاحتياطية مع البيانات الحالية. قد تُحدّث بعض السجلات المطابقة. هل تريد المتابعة؟'
      )

      if (!ok) return

      setBusy(true)
      setMessage('')

      if (backup.workers.length) {
        const { error } =
          await supabase
            .from('workers')
            .upsert(
              backup.workers,
              {
                onConflict:
                  'id',
              }
            )

        if (error) throw error
      }

      if (
        backup.work_sites.length
      ) {
        const { error } =
          await supabase
            .from(
              'work_sites'
            )
            .upsert(
              backup.work_sites,
              {
                onConflict:
                  'id',
              }
            )

        if (error) throw error
      }

      const typeMap =
        new Map()

      for (
        const type of
          backup.work_types
      ) {
        const {
          data: sameId,
          error: sameIdError,
        } = await supabase
          .from(
            'work_types'
          )
          .select(
            'id,name'
          )
          .eq(
            'id',
            type.id
          )
          .maybeSingle()

        if (sameIdError)
          throw sameIdError

        if (sameId) {
          const { error } =
            await supabase
              .from(
                'work_types'
              )
              .update({
                name:
                  type.name,
              })
              .eq(
                'id',
                type.id
              )

          if (error)
            throw error

          typeMap.set(
            type.id,
            type.id
          )

          continue
        }

        const {
          data: sameName,
          error: sameNameError,
        } = await supabase
          .from(
            'work_types'
          )
          .select('id')
          .eq(
            'name',
            type.name
          )
          .maybeSingle()

        if (sameNameError)
          throw sameNameError

        if (sameName) {
          typeMap.set(
            type.id,
            sameName.id
          )

          continue
        }

        const {
          data: inserted,
          error,
        } = await supabase
          .from(
            'work_types'
          )
          .insert(type)
          .select('id')
          .single()

        if (error) throw error

        typeMap.set(
          type.id,
          inserted.id
        )
      }

      const dayMap =
        new Map()

      const sortedDays =
        [...backup.work_days]
          .sort((a, b) =>
            a.work_date.localeCompare(
              b.work_date
            )
          )

      for (
        const day of sortedDays
      ) {
        const {
          data: sameId,
          error: sameIdError,
        } = await supabase
          .from(
            'work_days'
          )
          .select(
            'id,work_date'
          )
          .eq(
            'id',
            day.id
          )
          .maybeSingle()

        if (sameIdError)
          throw sameIdError

        const isHoliday =
          Boolean(
            day.is_holiday
          )

        const holidayReason =
          isHoliday
            ? day.holiday_reason ||
              null
            : null

        if (sameId) {
          const { error } =
            await supabase
              .from(
                'work_days'
              )
              .update({
                general_notes:
                  day.general_notes ||
                  null,

                is_holiday:
                  isHoliday,

                holiday_reason:
                  holidayReason,
              })
              .eq(
                'id',
                sameId.id
              )

          if (error)
            throw error

          dayMap.set(
            day.id,
            sameId.id
          )

          continue
        }

        const {
          data: sameDate,
          error: sameDateError,
        } = await supabase
          .from(
            'work_days'
          )
          .select('id')
          .eq(
            'work_date',
            day.work_date
          )
          .maybeSingle()

        if (sameDateError)
          throw sameDateError

        if (sameDate) {
          dayMap.set(
            day.id,
            sameDate.id
          )

          const { error } =
            await supabase
              .from(
                'work_days'
              )
              .update({
                general_notes:
                  day.general_notes ||
                  null,

                is_holiday:
                  isHoliday,

                holiday_reason:
                  holidayReason,
              })
              .eq(
                'id',
                sameDate.id
              )

          if (error)
            throw error

          continue
        }

        const {
          data: inserted,
          error,
        } = await supabase
          .from(
            'work_days'
          )
          .insert({
            id: day.id,

            work_date:
              day.work_date,

            general_notes:
              day.general_notes ||
              null,

            is_holiday:
              isHoliday,

            holiday_reason:
              holidayReason,
          })
          .select('id')
          .single()

        if (error)
          throw error

        dayMap.set(
          day.id,
          inserted.id
        )
      }

      const recordPayload =
        backup.worker_daily_records
          .map(r => ({
            id: r.id,

            work_day_id:
              dayMap.get(
                r.work_day_id
              ) ||
              r.work_day_id,

            worker_id:
              r.worker_id,

            status:
              r.status,

            site_id:
              r.site_id ||
              null,

            work_type_id:
              r.work_type_id
                ? typeMap.get(
                    r.work_type_id
                  ) ||
                  r.work_type_id
                : null,

            work_details:
              r.work_details ||
              null,

            notes:
              r.notes ||
              null,

            absence_reason:
              r.absence_reason ||
              null,
          }))
          .filter(
            r =>
              r.work_day_id &&
              r.worker_id
          )

      for (
        let i = 0;
        i <
        recordPayload.length;
        i += 100
      ) {
        const chunk =
          recordPayload.slice(
            i,
            i + 100
          )

        const { error } =
          await supabase
            .from(
              'worker_daily_records'
            )
            .upsert(
              chunk,
              {
                onConflict:
                  'work_day_id,worker_id',
              }
            )

        if (error) throw error
      }

      if (
        Array.isArray(
          backup.notifications
        ) &&
        backup.notifications.length
      ) {
        const { error } =
          await supabase
            .from(
              'notifications'
            )
            .upsert(
              backup.notifications,
              {
                onConflict:
                  'id',
              }
            )

        if (error) throw error
      }

      if (
        Array.isArray(
          backup.deleted_records
        ) &&
        backup.deleted_records.length
      ) {
        const { error } =
          await supabase
            .from(
              'deleted_records'
            )
            .upsert(
              backup.deleted_records,
              {
                onConflict:
                  'id',
              }
            )

        if (error) throw error
      }

      showMessage(
        'تم استرجاع النسخة الاحتياطية ودمجها بنجاح.'
      )

      await load()
    } catch (e) {
      showMessage(
        `فشل الاسترجاع: ${
          e.message ||
          'ملف غير صالح أو تعارض في البيانات.'
        }`,
        'danger'
      )
    } finally {
      setBusy(false)
    }
  }

  async function restoreDeleted(item) {
    const snapshot =
      item.record_data

    if (
      !snapshot?.work_date ||
      !snapshot?.id
    ) {
      showMessage(
        'السجل المحذوف لا يحتوي بيانات كافية للاسترجاع.',
        'danger'
      )
      return
    }

    if (
      snapshot.work_date >
      localISO()
    ) {
      showMessage(
        'لا يمكن استرجاع سجل بتاريخ مستقبلي.',
        'danger'
      )
      return
    }

    const ok = confirm(
      `استرجاع سجل ${formatDate(
        snapshot.work_date
      )}؟`
    )

    if (!ok) return

    setBusy(true)
    setMessage('')

    try {
      const {
        data: existing,
        error: existingError,
      } = await supabase
        .from('work_days')
        .select('id')
        .eq(
          'work_date',
          snapshot.work_date
        )
        .maybeSingle()

      if (existingError)
        throw existingError

      if (existing) {
        throw new Error(
          'يوجد حالياً سجل بنفس التاريخ. احذفه أو راجعه أولاً قبل الاسترجاع.'
        )
      }

      const isHoliday =
        Boolean(
          snapshot.is_holiday
        )

      const {
        data: insertedDay,
        error: dayError,
      } = await supabase
        .from('work_days')
        .insert({
          id: snapshot.id,

          work_date:
            snapshot.work_date,

          general_notes:
            snapshot.general_notes ||
            null,

          is_holiday:
            isHoliday,

          holiday_reason:
            isHoliday
              ? snapshot.holiday_reason ||
                null
              : null,
        })
        .select('id')
        .single()

      if (dayError)
        throw dayError

      /*
       * العطلة المفروض ما يكون إلها
       * سجلات عمال.
       */
      const rows = isHoliday
        ? []
        : (
            snapshot.worker_daily_records ||
            []
          ).map(r => ({
            id: r.id,

            work_day_id:
              insertedDay.id,

            worker_id:
              r.worker_id,

            status:
              r.status,

            site_id:
              r.site_id ||
              null,

            work_type_id:
              r.work_type_id ||
              null,

            work_details:
              r.work_details ||
              null,

            notes:
              r.notes ||
              null,

            absence_reason:
              r.absence_reason ||
              null,
          }))

      if (rows.length) {
        const {
          error: rowsError,
        } = await supabase
          .from(
            'worker_daily_records'
          )
          .insert(rows)

        if (rowsError) {
          await supabase
            .from(
              'work_days'
            )
            .delete()
            .eq(
              'id',
              insertedDay.id
            )

          throw rowsError
        }
      }

      const {
        error: deleteBinError,
      } = await supabase
        .from(
          'deleted_records'
        )
        .delete()
        .eq(
          'id',
          item.id
        )

      if (deleteBinError) {
        await supabase
          .from('work_days')
          .delete()
          .eq(
            'id',
            insertedDay.id
          )

        throw deleteBinError
      }

      showMessage(
        `تم استرجاع سجل ${formatDate(
          snapshot.work_date
        )}.`
      )

      await load()
    } catch (e) {
      showMessage(
        `تعذر الاسترجاع: ${
          e.message ||
          'خطأ غير معروف'
        }`,
        'danger'
      )
    } finally {
      setBusy(false)
    }
  }

  async function permanentlyDelete(item) {
    if (
      !confirm(
        'حذف النسخة من سلة المحذوفات نهائياً؟ لا يمكن التراجع عن ذلك.'
      )
    ) {
      return
    }

    setBusy(true)

    const { error } =
      await supabase
        .from(
          'deleted_records'
        )
        .delete()
        .eq(
          'id',
          item.id
        )

    if (error) {
      showMessage(
        `تعذر الحذف النهائي: ${error.message}`,
        'danger'
      )
    } else {
      showMessage(
        'تم الحذف النهائي.'
      )

      await load()
    }

    setBusy(false)
  }

  async function permanentlyDeleteAll() {
    if (
      deleted.length === 0
    ) {
      return
    }

    const ok = confirm(
      `سيتم حذف جميع السجلات الموجودة في سلة المحذوفات (${deleted.length}) نهائياً. لا يمكن التراجع عن ذلك. هل تريد المتابعة؟`
    )

    if (!ok) return

    setBusy(true)
    setMessage('')

    const { error } =
      await supabase
        .from(
          'deleted_records'
        )
        .delete()
        .eq(
          'table_name',
          'work_days'
        )

    if (error) {
      showMessage(
        `تعذر حذف السلة بالكامل: ${error.message}`,
        'danger'
      )
    } else {
      showMessage(
        'تم حذف جميع عناصر سلة المحذوفات نهائياً.'
      )

      await load()
    }

    setBusy(false)
  }

  function print() {
    window.print()
  }

  return (
    <div className="page stack-lg">
      <div className="page-header">
        <div>
          <h1>الإعدادات</h1>

          <p className="muted">
            النسخ الاحتياطي،
            الاسترجاع، التنبيهات،
            وسلة المحذوفات.
          </p>
        </div>
      </div>

      <div className="settings-grid">
        <section className="card">
          <div className="section-head">
            <div>
              <h2>
                النسخ الاحتياطي
              </h2>

              <p className="muted small">
                نسخة JSON من بيانات
                النظام الحالية.
              </p>
            </div>
          </div>

          <div className="tool-row">
            <button
              onClick={backup}
              disabled={busy}
            >
              إنشاء نسخة احتياطية
            </button>

            <label className="button-like secondary">
              استرجاع نسخة

              <input
                type="file"
                accept="application/json,.json"
                onChange={
                  restoreBackup
                }
                hidden
                disabled={busy}
              />
            </label>
          </div>

          <p className="muted small top-gap">
            الاسترجاع يدمج البيانات ولا
            يغيّر معرّفات الأيام الموجودة
            مسبقاً.
          </p>
        </section>

        <section
          className="card"
          id="notifications"
        >
          <div className="section-head">
            <div>
              <h2>التنبيهات</h2>

              <p className="muted small">
                الأيام الناقصة والتنبيهات
                التي أنشأها النظام.
              </p>
            </div>

            <button
              className="secondary"
              onClick={markAll}
              disabled={busy}
            >
              تعليم الكل كمقروء
            </button>
          </div>

          {loading ? (
            <div className="loading-block">
              جارٍ التحميل...
            </div>
          ) : notifications.length ===
            0 ? (
            <div className="empty">
              لا توجد تنبيهات حالياً.
            </div>
          ) : (
            <div className="notification-list">
              {notifications.map(
                n => (
                  <div
                    className={`notification ${
                      n.is_read
                        ? 'read'
                        : ''
                    }`}
                    key={n.id}
                  >
                    <span className="notification-dot" />

                    <div>
                      <strong>
                        {n.type ===
                        'missing_day'
                          ? 'يوم غير مسجل'
                          : n.type ===
                            'missing_data'
                          ? 'بيانات ناقصة'
                          : 'تنبيه'}
                      </strong>

                      <p>
                        {n.message}
                      </p>

                      <small>
                        {n.related_date
                          ? formatDate(
                              n.related_date
                            )
                          : new Date(
                              n.created_at
                            ).toLocaleString(
                              'ar'
                            )}
                      </small>
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </section>
      </div>

      {message && (
        <div
          className={`alert ${
            messageType === 'danger'
              ? 'danger'
              : 'success'
          }`}
        >
          {message}
        </div>
      )}

      <section className="card">
        <div className="section-head">
          <div>
            <h2>
              سلة المحذوفات
            </h2>

            <p className="muted small">
              السجلات اليومية المحذوفة
              مؤقتاً ويمكن استرجاعها.
            </p>
          </div>

          <div className="tool-row">
            <span className="pill">
              {deleted.length}
            </span>

            {deleted.length > 0 && (
              <button
                className="danger-btn"
                onClick={
                  permanentlyDeleteAll
                }
                disabled={busy}
              >
                حذف الكل نهائياً
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="loading-block">
            جارٍ التحميل...
          </div>
        ) : deleted.length ===
          0 ? (
          <div className="empty">
            سلة المحذوفات فارغة.
          </div>
        ) : (
          <div className="deleted-list">
            {deleted.map(
              item => (
                <div
                  className="deleted-row"
                  key={item.id}
                >
                  <div>
                    <strong>
                      {formatDate(
                        item.record_data
                          ?.work_date
                      )}
                    </strong>

                    <span className="muted small">
                      حُذف في{' '}
                      {new Date(
                        item.deleted_at
                      ).toLocaleString(
                        'ar'
                      )}
                    </span>
                  </div>

                  <div className="tool-row">
                    <button
                      className="secondary small-btn"
                      onClick={() =>
                        restoreDeleted(
                          item
                        )
                      }
                      disabled={busy}
                    >
                      استرجاع
                    </button>

                    <button
                      className="danger-btn small-btn"
                      onClick={() =>
                        permanentlyDelete(
                          item
                        )
                      }
                      disabled={busy}
                    >
                      حذف نهائي
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        )}
      </section>

      <section className="card">
        <div className="section-head">
          <div>
            <h2>
              أدوات النظام
            </h2>

            <p className="muted small">
              إجراءات إضافية أثناء التشغيل.
            </p>
          </div>
        </div>

        <div className="tool-row">
          <button
            className="secondary"
            onClick={print}
          >
            طباعة الصفحة الحالية
          </button>
        </div>
      </section>
    </div>
  )
}