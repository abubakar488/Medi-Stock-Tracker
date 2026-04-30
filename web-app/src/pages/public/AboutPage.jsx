import { Link } from 'react-router-dom';
import Navbar from '../../components/shared/Navbar';

const TEAM = [
  { name:'Dr. Hassan Raza',   role:'CEO & Founder',          icon:'👨‍⚕️', desc:'15 years in pharmaceutical industry. Vision to digitize Pakistan\'s pharmacy sector.' },
  { name:'Ayesha Noor',       role:'CTO',                    icon:'👩‍💻', desc:'Full-stack engineer with expertise in healthcare technology and mobile applications.' },
  { name:'Muhammad Usman',    role:'Head of Operations',     icon:'👨‍💼', desc:'Operations expert ensuring seamless service delivery across all partner pharmacies.' },
  { name:'Fatima Zahra',      role:'Head of Pharmacy Network',icon:'👩‍⚕️', desc:'Licensed pharmacist managing pharmacy onboarding, verification, and quality control.' },
];

const TIMELINE = [
  { year:'2023', title:'Company Founded', desc:'MediStock Tracker was founded with a mission to make medicines accessible to every Pakistani.' },
  { year:'2024', title:'First 10 Pharmacies', desc:'Launched in Lahore with 10 partner pharmacies and over 200 medicines.' },
  { year:'2024', title:'Mobile App Launch', desc:'Launched patient and rider mobile apps on Android and iOS platforms.' },
  { year:'2025', title:'National Expansion', desc:'Expanded to Karachi, Islamabad, Rawalpindi, and Faisalabad with 50+ partners.' },
];

const VALUES = [
  { icon:'💊', t:'Health First',    d:'Every decision we make prioritizes patient health and medicine safety.' },
  { icon:'🔒', t:'Trust & Safety',  d:'All pharmacies are license-verified. We never compromise on standards.' },
  { icon:'⚡', t:'Speed',           d:'We believe fast access to medicine can save lives. Speed is not optional.' },
  { icon:'🌍', t:'Accessibility',   d:'Making quality medicine affordable and accessible to every Pakistani.' },
];

export default function AboutPage() {
  return (
    <div style={{background:'#060d1a', minHeight:'100vh', fontFamily:"'Segoe UI', system-ui, sans-serif", color:'#fff'}}>
      <Navbar />

      {/* HERO */}
      <section style={{paddingTop:140, paddingBottom:80, textAlign:'center', position:'relative', overflow:'hidden'}}>
        <div style={{position:'absolute', inset:0, backgroundImage:'radial-gradient(rgba(255,255,255,0.025) 1px, transparent 1px)', backgroundSize:'40px 40px'}} />
        <div style={{position:'absolute', top:'20%', left:'50%', transform:'translateX(-50%)', width:600, height:600, borderRadius:'50%', background:'radial-gradient(circle, rgba(16,185,129,0.08) 0%, transparent 70%)', pointerEvents:'none'}} />
        <div style={{position:'relative', maxWidth:700, margin:'0 auto', padding:'0 24px'}}>
          <div style={{display:'inline-block', background:'rgba(16,185,129,0.08)', border:'1px solid rgba(16,185,129,0.2)', borderRadius:100, padding:'5px 18px', fontSize:12, fontWeight:700, color:'#10b981', marginBottom:20, textTransform:'uppercase', letterSpacing:1}}>About Us</div>
          <h1 style={{fontSize:52, fontWeight:900, margin:'0 0 20px', letterSpacing:'-2px', lineHeight:1.1}}>
            Building a <span style={{background:'linear-gradient(135deg,#10b981,#34d399)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent'}}>Healthier</span> Pakistan
          </h1>
          <p style={{fontSize:18, color:'#94a3b8', lineHeight:1.7, margin:'0 0 36px'}}>
            MediStock Tracker is Pakistan's leading pharmacy search and delivery platform. We connect patients with verified pharmacies for real-time medicine availability and fast home delivery.
          </p>
          <div style={{display:'flex', gap:14, justifyContent:'center', flexWrap:'wrap'}}>
            <Link to="/pharmacy/register" style={{padding:'13px 30px', borderRadius:12, fontSize:15, fontWeight:700, background:'linear-gradient(135deg,#10b981,#059669)', color:'#fff', textDecoration:'none', boxShadow:'0 8px 25px rgba(16,185,129,0.4)', transition:'transform 0.2s'}}
              onMouseEnter={e=>e.target.style.transform='translateY(-2px)'} onMouseLeave={e=>e.target.style.transform='translateY(0)'}>
              Join Our Network →
            </Link>
            <Link to="/" style={{padding:'13px 24px', borderRadius:12, fontSize:15, fontWeight:600, border:'1px solid rgba(255,255,255,0.12)', color:'#e2e8f0', textDecoration:'none', transition:'background 0.2s'}}
              onMouseEnter={e=>e.target.style.background='rgba(255,255,255,0.05)'} onMouseLeave={e=>e.target.style.background='transparent'}>
              Back to Home
            </Link>
          </div>
        </div>
      </section>

      {/* MISSION */}
      <section style={{maxWidth:1200, margin:'0 auto', padding:'60px 24px'}}>
        <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:40, alignItems:'center'}}>
          <div>
            <div style={{fontSize:12, fontWeight:700, color:'#10b981', textTransform:'uppercase', letterSpacing:1, marginBottom:16}}>Our Mission</div>
            <h2 style={{fontSize:38, fontWeight:900, margin:'0 0 20px', letterSpacing:'-1px', lineHeight:1.2}}>Medicine Should Be Available to Everyone</h2>
            <p style={{fontSize:16, color:'#94a3b8', lineHeight:1.75, margin:'0 0 20px'}}>
              In Pakistan, millions of people struggle to find specific medicines — especially in emergencies. They call multiple pharmacies, drive across the city, and often give up.
            </p>
            <p style={{fontSize:16, color:'#94a3b8', lineHeight:1.75}}>
              MediStock Tracker solves this. We built a platform where patients search once and instantly see which nearby pharmacies have their medicine in stock — with real prices and fast delivery options.
            </p>
          </div>
          <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:16}}>
            {[{v:'50+',l:'Cities',c:'#10b981'},{v:'500+',l:'Medicines',c:'#6366f1'},{v:'24/7',l:'Support',c:'#f59e0b'},{v:'100%',l:'Verified',c:'#ef4444'}].map((x,i)=>(
              <div key={i} style={{background:'rgba(255,255,255,0.03)', border:`1px solid ${x.c}20`, borderRadius:20, padding:28, textAlign:'center'}}>
                <div style={{fontSize:36, fontWeight:900, color:x.c, marginBottom:6}}>{x.v}</div>
                <div style={{fontSize:13, color:'#64748b', fontWeight:600}}>{x.l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* VALUES */}
      <section style={{background:'rgba(255,255,255,0.02)', borderTop:'1px solid rgba(255,255,255,0.04)', padding:'80px 0'}}>
        <div style={{maxWidth:1200, margin:'0 auto', padding:'0 24px'}}>
          <div style={{textAlign:'center', marginBottom:52}}>
            <h2 style={{fontSize:38, fontWeight:900, margin:'0 0 12px', letterSpacing:'-1px'}}>Our Core Values</h2>
            <p style={{fontSize:16, color:'#64748b'}}>The principles that guide everything we do</p>
          </div>
          <div style={{display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:18}}>
            {VALUES.map((v,i)=>(
              <div key={i} style={{background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.07)', borderRadius:20, padding:28, textAlign:'center', transition:'all 0.3s'}}
                onMouseEnter={e=>{e.currentTarget.style.background='rgba(16,185,129,0.05)';e.currentTarget.style.borderColor='rgba(16,185,129,0.2)';e.currentTarget.style.transform='translateY(-4px)';}}
                onMouseLeave={e=>{e.currentTarget.style.background='rgba(255,255,255,0.03)';e.currentTarget.style.borderColor='rgba(255,255,255,0.07)';e.currentTarget.style.transform='translateY(0)';}}>
                <div style={{fontSize:40, marginBottom:14}}>{v.icon}</div>
                <div style={{fontSize:16, fontWeight:700, marginBottom:8}}>{v.t}</div>
                <div style={{fontSize:13, color:'#64748b', lineHeight:1.6}}>{v.d}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TIMELINE */}
      <section style={{maxWidth:1200, margin:'0 auto', padding:'80px 24px'}}>
        <div style={{textAlign:'center', marginBottom:52}}>
          <h2 style={{fontSize:38, fontWeight:900, margin:'0 0 12px', letterSpacing:'-1px'}}>Our Journey</h2>
          <p style={{fontSize:16, color:'#64748b'}}>From a small idea to a national platform</p>
        </div>
        <div style={{position:'relative', maxWidth:700, margin:'0 auto'}}>
          <div style={{position:'absolute', left:28, top:0, bottom:0, width:2, background:'linear-gradient(180deg,#10b981,#6366f1,transparent)'}} />
          {TIMELINE.map((t,i)=>(
            <div key={i} style={{display:'flex', gap:28, marginBottom:36, position:'relative'}}>
              <div style={{width:56, height:56, borderRadius:'50%', background:'linear-gradient(135deg,#10b981,#059669)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0, fontSize:13, fontWeight:800, boxShadow:'0 0 20px rgba(16,185,129,0.4)', zIndex:1}}>
                {t.year.slice(2)}
              </div>
              <div style={{background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.07)', borderRadius:18, padding:'20px 24px', flex:1, marginTop:6}}>
                <div style={{fontSize:12, color:'#10b981', fontWeight:700, marginBottom:4}}>{t.year}</div>
                <div style={{fontSize:16, fontWeight:700, marginBottom:8}}>{t.title}</div>
                <div style={{fontSize:14, color:'#64748b', lineHeight:1.6}}>{t.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* TEAM */}
      <section style={{background:'rgba(255,255,255,0.02)', borderTop:'1px solid rgba(255,255,255,0.04)', padding:'80px 0'}}>
        <div style={{maxWidth:1200, margin:'0 auto', padding:'0 24px'}}>
          <div style={{textAlign:'center', marginBottom:52}}>
            <h2 style={{fontSize:38, fontWeight:900, margin:'0 0 12px', letterSpacing:'-1px'}}>Meet the Team</h2>
            <p style={{fontSize:16, color:'#64748b'}}>The people building Pakistan's pharmacy future</p>
          </div>
          <div style={{display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:20}}>
            {TEAM.map((m,i)=>(
              <div key={i} style={{background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.07)', borderRadius:24, padding:28, textAlign:'center', transition:'all 0.3s'}}
                onMouseEnter={e=>{e.currentTarget.style.background='rgba(16,185,129,0.05)';e.currentTarget.style.borderColor='rgba(16,185,129,0.2)';e.currentTarget.style.transform='translateY(-4px)';}}
                onMouseLeave={e=>{e.currentTarget.style.background='rgba(255,255,255,0.03)';e.currentTarget.style.borderColor='rgba(255,255,255,0.07)';e.currentTarget.style.transform='translateY(0)';}}>
                <div style={{fontSize:52, marginBottom:16}}>{m.icon}</div>
                <div style={{fontSize:16, fontWeight:800, marginBottom:4}}>{m.name}</div>
                <div style={{fontSize:13, color:'#10b981', fontWeight:600, marginBottom:12}}>{m.role}</div>
                <div style={{fontSize:13, color:'#64748b', lineHeight:1.6}}>{m.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section style={{padding:'60px 24px 80px'}}>
        <div style={{maxWidth:800, margin:'0 auto', background:'linear-gradient(135deg,rgba(16,185,129,0.12),rgba(99,102,241,0.08))', border:'1px solid rgba(16,185,129,0.2)', borderRadius:28, padding:'56px 40px', textAlign:'center'}}>
          <h2 style={{fontSize:36, fontWeight:900, margin:'0 0 14px', letterSpacing:'-1px'}}>Join Pakistan's Pharmacy Revolution</h2>
          <p style={{fontSize:16, color:'#94a3b8', margin:'0 0 30px', lineHeight:1.7}}>Register your pharmacy today and become part of the network that's changing how Pakistan accesses medicine.</p>
          <Link to="/pharmacy/register" style={{display:'inline-block', padding:'14px 36px', borderRadius:12, fontSize:15, fontWeight:700, background:'linear-gradient(135deg,#10b981,#059669)', color:'#fff', textDecoration:'none', boxShadow:'0 8px 25px rgba(16,185,129,0.4)', transition:'transform 0.2s'}}
            onMouseEnter={e=>e.target.style.transform='translateY(-2px)'} onMouseLeave={e=>e.target.style.transform='translateY(0)'}>
            Register Your Pharmacy — Free →
          </Link>
        </div>
      </section>

      {/* FOOTER */}
      <footer style={{borderTop:'1px solid rgba(255,255,255,0.05)', padding:'36px 24px', textAlign:'center'}}>
        <div style={{display:'flex', alignItems:'center', justifyContent:'center', gap:10, marginBottom:12}}>
          <div style={{width:32, height:32, background:'linear-gradient(135deg,#10b981,#059669)', borderRadius:9, display:'flex', alignItems:'center', justifyContent:'center', fontSize:16}}>💊</div>
          <span style={{fontSize:16, fontWeight:800}}>MediStock Tracker Pakistan</span>
        </div>
        <p style={{color:'#334155', fontSize:13}}>© 2025 MediStock Tracker. All rights reserved.</p>
      </footer>

      <style>{`
        @media(max-width:900px){
          div[style*="grid-template-columns: 1fr 1fr"]{grid-template-columns:1fr!important}
          div[style*="grid-template-columns: repeat(4"]{grid-template-columns:repeat(2,1fr)!important}
          div[style*="grid-template-columns: repeat(3"]{grid-template-columns:repeat(2,1fr)!important}
        }
        @media(max-width:600px){
          div[style*="grid-template-columns: repeat(2"]{grid-template-columns:1fr!important}
        }
      `}</style>
    </div>
  );
}
