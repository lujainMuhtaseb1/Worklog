export default function Placeholder({ title }) {
  return (
    <div className="card" style={{ minHeight: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>{title} — هاي الشاشة رح نبنيها بالمرحلة الجاية.</p>
    </div>
  )
}
