import { NavLink } from 'react-router-dom'
const items=[
 {to:'/',label:'نظرة عامة',icon:'📈',end:true},
 {to:'/daily-log',label:'السجل اليومي',icon:'📋'},
 {to:'/workers',label:'العمال',icon:'👥'},
 {to:'/work-sites',label:'مواقع العمل',icon:'📍'},
 {to:'/calendar',label:'التقويم',icon:'🗓️'},
 {to:'/reports',label:'التقارير',icon:'📄'},
]
const bottom=[{to:'/archive',label:'الأرشيف',icon:'🗄️'},{to:'/settings',label:'الإعدادات',icon:'⚙️'}]
function linkStyle({isActive}){return {}}
export default function Sidebar(){return <aside className="sidebar">
  <div className="brand"><div className="brand-mark">W</div><div><strong>WORKLOG</strong><small>إدارة وتنظيم العمل</small></div></div>
  <nav className="nav-list">{items.map(i=><NavLink key={i.to} to={i.to} end={i.end} className={({isActive})=>`nav-link ${isActive?'active':''}`} style={linkStyle}><span>{i.icon}</span>{i.label}</NavLink>)}</nav>
  <div className="nav-divider"/>
  <nav className="nav-list">{bottom.map(i=><NavLink key={i.to} to={i.to} className={({isActive})=>`nav-link ${isActive?'active':''}`}><span>{i.icon}</span>{i.label}</NavLink>)}</nav>
  <div className="sidebar-footer">نسخة تشغيلية<br/><span>WORKLOG</span></div>
</aside>}
