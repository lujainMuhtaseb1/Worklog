export const WEEKDAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
export const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']

export function localISO(date = new Date()) {
  const d = new Date(date)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseLocalDate(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function weekdayName(iso) {
  return WEEKDAYS_AR[parseLocalDate(iso).getDay()]
}

export function monthRange(year, month) {
  const start = new Date(year, month, 1)
  const end = new Date(year, month + 1, 0)
  return { start: localISO(start), end: localISO(end) }
}

export function monthKey(iso) { return iso?.slice(0, 7) }
export function formatDate(iso) {
  if (!iso) return '—'
  const [y,m,d] = iso.split('-')
  return `${d}/${m}/${y}`
}
export function formatMonth(year, month) { return `${MONTHS_AR[month]} ${year}` }
export function daysBetween(startISO, endISO) {
  const start = parseLocalDate(startISO), end = parseLocalDate(endISO)
  const out=[]
  for (let d=new Date(start); d<=end; d.setDate(d.getDate()+1)) out.push(localISO(d))
  return out
}
export function downloadBlob(content, filename, type='text/plain;charset=utf-8') {
  const blob = new Blob([content], {type})
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href=url; a.download=filename; a.click()
  URL.revokeObjectURL(url)
}
export function toExcelHtml(headers, rows) {
  const esc = (v) => String(v ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  return `<!doctype html><html dir="rtl"><head><meta charset="utf-8"></head><body><table border="1"><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`
}
