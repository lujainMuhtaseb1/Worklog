import {useEffect,useMemo,useState} from 'react'
import {supabase} from '../lib/supabaseClient'

export default function Workers(){
  const [workers,setWorkers]=useState([]),
  [records,setRecords]=useState([]),
  [name,setName]=useState(''),
  [q,setQ]=useState(''),
  [edit,setEdit]=useState(null),
  [loading,setLoading]=useState(true),
  [error,setError]=useState(''),
  [saving,setSaving]=useState(false)

  async function load(){
    setLoading(true)

    const [w,r]=await Promise.all([
      supabase
        .from('workers')
        .select('*')
        .order('active',{ascending:false})
        .order('name'),

      supabase
        .from('worker_daily_records')
        .select('worker_id,status,work_days(work_date)')
    ])

    if(w.error||r.error)
      setError('تعذر تحميل بيانات العمال.')

    setWorkers(w.data||[])
    setRecords(r.data||[])
    setLoading(false)
  }

  useEffect(()=>{
    load()
  },[])

  const filtered=useMemo(
    ()=>workers.filter(w=>
      w.name
        .toLowerCase()
        .includes(q.toLowerCase())
    ),
    [workers,q]
  )

  async function save(e){
    e.preventDefault()

    if(!name.trim())
      return

    setSaving(true)
    setError('')

    const payload={
      name:name.trim()
    }

    const res=edit
      ? await supabase
          .from('workers')
          .update(payload)
          .eq('id',edit.id)
      : await supabase
          .from('workers')
          .insert(payload)

    if(res.error){
      setError(
        'تعذر حفظ العامل. ربما الاسم مستخدم أو توجد مشكلة بالاتصال.'
      )
    }else{
      setName('')
      setEdit(null)
      load()
    }

    setSaving(false)
  }

  function startEdit(w){
    setEdit(w)
    setName(w.name)

    window.scrollTo({
      top:0,
      behavior:'smooth'
    })
  }

  async function toggle(w){
    await supabase
      .from('workers')
      .update({
        active:!w.active
      })
      .eq('id',w.id)

    load()
  }

  async function remove(w){
    if(
      !confirm(
        `حذف ${w.name}؟ إذا كان له سجلات مرتبطة لن يسمح النظام بالحذف.`
      )
    )
      return

    const res=await supabase
      .from('workers')
      .delete()
      .eq('id',w.id)

    if(res.error){
      setError(
        'لا يمكن حذف عامل مرتبط بسجلات. استخدم التعطيل بدلاً من الحذف.'
      )
    }else{
      load()
    }
  }

  function stats(w){
    const r=records.filter(
      x=>x.worker_id===w.id
    )

    return {
      p:r.filter(
        x=>x.status==='present'
      ).length,

      a:r.filter(
        x=>x.status==='absent'
      ).length
    }
  }

  if(loading)
    return (
      <div className="loading-block">
        جارٍ تحميل العمال...
      </div>
    )

  return (
    <div className="page stack-lg">

      <PageHeader
        title="العمال"
        subtitle="إدارة قائمة العمال وحالتهم وإحصاء أيام العمل."
      />

      <form
        className="card inline-form"
        onSubmit={save}
      >
        <div className="field grow">
          <label>اسم العامل</label>

          <input
            value={name}
            onChange={e=>setName(e.target.value)}
            placeholder="مثلاً: أحمد محمد"
            required
          />
        </div>

        <button disabled={saving}>
          {
            saving
              ? 'جارٍ الحفظ...'
              : edit
                ? 'حفظ التعديل'
                : 'إضافة عامل'
          }
        </button>

        {edit&&(
          <button
            type="button"
            className="secondary"
            onClick={()=>{
              setEdit(null)
              setName('')
            }}
          >
            إلغاء
          </button>
        )}
      </form>

      {error&&(
        <div className="alert danger">
          {error}
        </div>
      )}

      <section className="card">

        <div className="toolbar">

          <div className="toolbar-title">
            قائمة العمال <span>{workers.length}</span>
          </div>

          <input
            className="compact-search"
            value={q}
            onChange={e=>setQ(e.target.value)}
            placeholder="بحث..."
          />

        </div>

        {filtered.length===0 ? (

          <div className="empty">
            لا يوجد عمال مطابقون.
          </div>

        ) : (

          <div className="table-wrap">

            <table>

              <thead>
                <tr>
                  <th>العامل</th>
                  <th>الحضور</th>
                  <th>الغياب</th>
                  <th>الحالة</th>
                  <th>إجراءات</th>
                </tr>
              </thead>

              <tbody>

                {filtered.map(w=>{

                  const s=stats(w)

                  return (
                    <tr key={w.id}>

                      <td>
                        <strong>
                          {w.name}
                        </strong>
                      </td>

                      <td>
                        {s.p}
                      </td>

                      <td>
                        {s.a}
                      </td>

                      <td>
                        <span
                          className={`status-badge ${
                            w.active
                              ? 'ok'
                              : 'off'
                          }`}
                        >
                          {
                            w.active
                              ? 'نشط'
                              : 'معطّل'
                          }
                        </span>
                      </td>

                      <td>

                        <button
                          className="secondary small-btn"
                          onClick={()=>
                            startEdit(w)
                          }
                        >
                          تعديل
                        </button>

                        <button
                          className="secondary small-btn"
                          onClick={()=>
                            toggle(w)
                          }
                        >
                          {
                            w.active
                              ? 'تعطيل'
                              : 'تفعيل'
                          }
                        </button>

                        <button
                          className="danger-btn small-btn"
                          onClick={()=>
                            remove(w)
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
  subtitle
}){
  return (
    <div className="page-header">

      <div>

        <h1>
          {title}
        </h1>

        <p className="muted">
          {subtitle}
        </p>

      </div>

    </div>
  )
}