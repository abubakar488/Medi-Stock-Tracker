import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../../components/shared/Navbar';

const SLIDES = [
  { badge:'Real-Time Medicine Search', title:'Find Any Medicine\nNear You Instantly',         sub:"Search across all registered pharmacies in your city. Get live stock, pricing, and delivery in one platform.", cta:'Register Your Pharmacy', link:'/pharmacy/register', icon:'🔍', accent:'#10b981', s1:{v:'500+',l:'Medicines'}, s2:{v:'50+',l:'Pharmacies'}, s3:{v:'24/7',l:'Available'} },
  { badge:'For Pharmacy Owners',       title:'Grow Your Business\nwith MediStock Tracker',         sub:"Join Pakistan's largest pharmacy network. Manage inventory, receive orders, and reach thousands of patients.",  cta:'Join the Network',       link:'/pharmacy/register', icon:'🏥', accent:'#6366f1', s1:{v:'20+',l:'Partners'}, s2:{v:'1000+',l:'Daily Searches'}, s3:{v:'Free',l:'Registration'} },
  { badge:'Fast Home Delivery',        title:'Medicines Delivered\nto Your Doorstep',         sub:"Order from verified pharmacies and track your rider in real-time. Medicines arrive within 30 minutes.",       cta:'Get Started',            link:'/pharmacy/register', icon:'🛵', accent:'#f59e0b', s1:{v:'30min',l:'Avg Delivery'}, s2:{v:'100%',l:'Verified'}, s3:{v:'5★',l:'Rated'} },
  { badge:'Trusted Platform',          title:"Pakistan's Most Trusted\nPharmacy Network",     sub:"All pharmacies are license-verified before going live. Your health and safety are our top priority.",          cta:'Register Pharmacy',      link:'/pharmacy/register', icon:'🛡️', accent:'#ef4444', s1:{v:'100%',l:'Verified'}, s2:{v:'4.9★',l:'Rating'}, s3:{v:'0',l:'Fake Medicines'} },
];

const FEATURES = [
  {icon:'🔍', t:'Real-Time Search',    d:'Search medicines across all pharmacies simultaneously. Live stock updates every few minutes.'},
  {icon:'🏥', t:'Verified Pharmacies', d:'Every pharmacy is license-verified before going live. Your health is our top priority.'},
  {icon:'🛵', t:'Fast Delivery',       d:'Dedicated riders ensure medicines arrive within 30 minutes of placing your order.'},
  {icon:'📱', t:'Mobile App',          d:'Available on Android and iOS. Search, order, and track from your smartphone.'},
  {icon:'💊', t:'500+ Medicines',      d:'From common painkillers to specialized prescription drugs — we have it all.'},
  {icon:'💰', t:'Best Prices',         d:'Compare prices from multiple pharmacies and choose the best deal near you.'},
];

const TESTIMONIALS = [
  {name:'Dr. Ahmed Khan', role:'Pharmacist, Lahore',  text:"MediStock Tracker transformed my pharmacy. Orders increased by 300% in just 2 months!", stars:5, av:'AK'},
  {name:'Sara Malik',     role:'Customer, Karachi',   text:"Found rare insulin at 2 AM during an emergency. This app literally saved my father's life.", stars:5, av:'SM'},
  {name:'Muhammad Ali',   role:'Owner, Islamabad',    text:"The dashboard is incredibly easy to use. Managing inventory has never been this simple.", stars:5, av:'MA'},
];

const CITIES = ['Lahore','Karachi','Islamabad','Rawalpindi','Faisalabad','Multan','Peshawar','Quetta','Sialkot','Gujranwala'];

export default function HomePage() {
  const [slide, setSlide] = useState(0);
  const [fading, setFading] = useState(false);
  const [counts, setCounts] = useState({p:0,m:0,o:0});
  const secRef = useRef(null);

  useEffect(() => {
    const t = setInterval(() => {
      setFading(true);
      setTimeout(() => { setSlide(s => (s+1)%SLIDES.length); setFading(false); }, 300);
    }, 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const ob = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      anim('p',0,50,1500); anim('m',0,500,1500); anim('o',0,1200,1500);
      ob.disconnect();
    }, {threshold:0.3});
    if (secRef.current) ob.observe(secRef.current);
    return () => ob.disconnect();
  }, []);

  function anim(k,from,to,dur) {
    const steps=60, step=(to-from)/steps; let cur=from;
    const t = setInterval(() => { cur+=step; if(cur>=to){cur=to;clearInterval(t);} setCounts(c=>({...c,[k]:Math.floor(cur)})); }, dur/steps);
  }

  const S = SLIDES[slide];

  return (
    <div style={{background:'#060d1a', minHeight:'100vh', fontFamily:"'Segoe UI', system-ui, sans-serif", color:'#fff'}}>
      <Navbar />

      {/* HERO */}
      <section style={{minHeight:'100vh', display:'flex', alignItems:'center', position:'relative', overflow:'hidden', paddingTop:70}}>
        <div style={{position:'absolute', inset:0, background:`radial-gradient(ellipse at 70% 50%, ${S.accent}10 0%, transparent 60%), radial-gradient(ellipse at 20% 80%, rgba(99,102,241,0.07) 0%, transparent 50%)`}} />
        <div style={{position:'absolute', inset:0, backgroundImage:'radial-gradient(rgba(255,255,255,0.025) 1px, transparent 1px)', backgroundSize:'40px 40px'}} />
        <div style={{position:'absolute', top:'15%', right:'8%', width:350, height:350, borderRadius:'50%', background:`radial-gradient(circle, ${S.accent}12 0%, transparent 70%)`, transition:'background 0.8s', pointerEvents:'none'}} />

        <div style={{maxWidth:1200, margin:'0 auto', padding:'80px 24px', width:'100%', position:'relative'}}>
          <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:60, alignItems:'center'}}>

            {/* Left */}
            <div style={{opacity:fading?0:1, transform:fading?'translateY(20px)':'translateY(0)', transition:'all 0.35s ease'}}>
              <div style={{display:'inline-flex', alignItems:'center', gap:8, background:`${S.accent}12`, border:`1px solid ${S.accent}30`, borderRadius:100, padding:'6px 16px', marginBottom:24}}>
                <div style={{width:7, height:7, borderRadius:'50%', background:S.accent, boxShadow:`0 0 8px ${S.accent}`}} />
                <span style={{fontSize:12, fontWeight:700, color:S.accent, letterSpacing:0.5}}>{S.badge}</span>
              </div>

              <h1 style={{fontSize:50, fontWeight:900, color:'#fff', lineHeight:1.1, margin:'0 0 20px', letterSpacing:'-1.5px'}}>
                {S.title.split('\n').map((l,i) => (
                  <span key={i}>
                    {i===1 ? <span style={{background:`linear-gradient(135deg,${S.accent},#34d399)`, WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent'}}>{l}</span> : l}
                    {i===0 && <br/>}
                  </span>
                ))}
              </h1>

              <p style={{fontSize:16, color:'#94a3b8', lineHeight:1.75, margin:'0 0 36px', maxWidth:460}}>{S.sub}</p>

              <div style={{display:'flex', gap:14, flexWrap:'wrap', marginBottom:44}}>
                <Link to={S.link} style={{padding:'13px 30px', borderRadius:12, fontSize:15, fontWeight:700, background:`linear-gradient(135deg,${S.accent},#059669)`, color:'#fff', textDecoration:'none', boxShadow:`0 8px 25px ${S.accent}40`, transition:'transform 0.2s'}}
                  onMouseEnter={e=>e.target.style.transform='translateY(-2px)'} onMouseLeave={e=>e.target.style.transform='translateY(0)'}>
                  {S.cta} →
                </Link>
                <Link to="/about" style={{padding:'13px 24px', borderRadius:12, fontSize:15, fontWeight:600, border:'1px solid rgba(255,255,255,0.1)', color:'#e2e8f0', textDecoration:'none', transition:'background 0.2s'}}
                  onMouseEnter={e=>e.target.style.background='rgba(255,255,255,0.05)'} onMouseLeave={e=>e.target.style.background='transparent'}>
                  Learn More
                </Link>
              </div>

              <div style={{display:'flex', gap:36}}>
                {[S.s1,S.s2,S.s3].map((s,i)=>(
                  <div key={i}>
                    <div style={{fontSize:26, fontWeight:900}}>{s.v}</div>
                    <div style={{fontSize:12, color:'#64748b', fontWeight:600, marginTop:3}}>{s.l}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Card */}
            <div style={{opacity:fading?0:1, transform:fading?'scale(0.96)':'scale(1)', transition:'all 0.35s ease', display:'flex', justifyContent:'center'}}>
              <div style={{position:'relative', width:'100%', maxWidth:400}}>
                <div style={{background:'rgba(255,255,255,0.04)', border:`1px solid ${S.accent}25`, borderRadius:28, padding:40, backdropFilter:'blur(20px)', boxShadow:`0 24px 60px rgba(0,0,0,0.5), 0 0 0 1px ${S.accent}10`}}>
                  <div style={{fontSize:72, textAlign:'center', marginBottom:20}}>{S.icon}</div>
                  <div style={{fontSize:22, fontWeight:800, textAlign:'center', marginBottom:6}}>MediStock Tracker</div>
                  <div style={{fontSize:13, color:'#64748b', textAlign:'center', marginBottom:24}}>Pakistan's #1 Medicine Platform</div>
                  <div style={{display:'flex', flexWrap:'wrap', gap:8, justifyContent:'center', marginBottom:20}}>
                    {['Live Stock','Fast Delivery','Verified','Affordable','Mobile App','24/7'].map(tag=>(
                      <span key={tag} style={{padding:'4px 12px', borderRadius:100, background:`${S.accent}12`, border:`1px solid ${S.accent}25`, fontSize:11, fontWeight:600, color:S.accent}}>{tag}</span>
                    ))}
                  </div>
                  <div style={{display:'flex', alignItems:'center', justifyContent:'center', gap:8, padding:'10px 16px', borderRadius:10, background:'rgba(16,185,129,0.08)', border:'1px solid rgba(16,185,129,0.15)'}}>
                    <div style={{width:7, height:7, borderRadius:'50%', background:'#10b981', animation:'pulse 1.5s infinite'}} />
                    <span style={{fontSize:12, color:'#10b981', fontWeight:600}}>System Online — All Active</span>
                  </div>
                </div>
                <div style={{position:'absolute', top:-14, left:-14, background:'linear-gradient(135deg,#10b981,#059669)', borderRadius:14, padding:'10px 14px', boxShadow:'0 8px 20px rgba(16,185,129,0.4)'}}>
                  <div style={{fontSize:18, fontWeight:900}}>500+</div>
                  <div style={{fontSize:10, color:'rgba(255,255,255,0.8)', fontWeight:600}}>Medicines</div>
                </div>
                <div style={{position:'absolute', bottom:-14, right:-14, background:'linear-gradient(135deg,#6366f1,#4f46e5)', borderRadius:14, padding:'10px 14px', boxShadow:'0 8px 20px rgba(99,102,241,0.4)'}}>
                  <div style={{fontSize:18, fontWeight:900}}>50+</div>
                  <div style={{fontSize:10, color:'rgba(255,255,255,0.8)', fontWeight:600}}>Pharmacies</div>
                </div>
              </div>
            </div>
          </div>

          {/* Dots */}
          <div style={{display:'flex', gap:8, justifyContent:'center', marginTop:56}}>
            {SLIDES.map((sl,i)=>(
              <button key={i} onClick={()=>setSlide(i)} style={{height:4, width:i===slide?30:10, borderRadius:2, border:'none', cursor:'pointer', background:i===slide?sl.accent:'rgba(255,255,255,0.2)', transition:'all 0.3s'}} />
            ))}
          </div>
        </div>
      </section>

      {/* TICKER */}
      <div style={{background:'rgba(16,185,129,0.05)', borderTop:'1px solid rgba(16,185,129,0.1)', borderBottom:'1px solid rgba(16,185,129,0.1)', padding:'12px 0', overflow:'hidden'}}>
        <div style={{display:'flex', gap:48, animation:'ticker 25s linear infinite', width:'max-content'}}>
          {[...CITIES,...CITIES,...CITIES].map((c,i)=>(
            <span key={i} style={{display:'flex', alignItems:'center', gap:8, color:'#475569', fontSize:13, fontWeight:600, whiteSpace:'nowrap'}}>
              <span style={{color:'#10b981'}}>📍</span> {c}
            </span>
          ))}
        </div>
      </div>

      {/* COUNTERS */}
      <section ref={secRef} style={{maxWidth:1200, margin:'0 auto', padding:'80px 24px'}}>
        <div style={{display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:20}}>
          {[{v:counts.p,s:'+',l:'Partner Pharmacies',i:'🏥',c:'#10b981'},{v:counts.m,s:'+',l:'Medicines Available',i:'💊',c:'#6366f1'},{v:counts.o,s:'+',l:'Orders Delivered',i:'🛵',c:'#f59e0b'}].map((x,i)=>(
            <div key={i} style={{background:'rgba(255,255,255,0.03)', border:`1px solid ${x.c}20`, borderRadius:24, padding:36, textAlign:'center', position:'relative', overflow:'hidden'}}>
              <div style={{position:'absolute', top:0, left:0, right:0, height:3, background:`linear-gradient(90deg,transparent,${x.c},transparent)`}} />
              <div style={{fontSize:44, marginBottom:8}}>{x.i}</div>
              <div style={{fontSize:48, fontWeight:900, letterSpacing:'-2px', lineHeight:1}}>{x.v.toLocaleString()}<span style={{color:x.c}}>{x.s}</span></div>
              <div style={{fontSize:14, color:'#64748b', marginTop:8, fontWeight:600}}>{x.l}</div>
            </div>
          ))}
        </div>
      </section>

      {/* FEATURES */}
      <section style={{background:'rgba(255,255,255,0.02)', borderTop:'1px solid rgba(255,255,255,0.04)', padding:'80px 0'}}>
        <div style={{maxWidth:1200, margin:'0 auto', padding:'0 24px'}}>
          <div style={{textAlign:'center', marginBottom:56}}>
            <div style={{display:'inline-block', background:'rgba(16,185,129,0.08)', border:'1px solid rgba(16,185,129,0.2)', borderRadius:100, padding:'5px 18px', fontSize:12, fontWeight:700, color:'#10b981', marginBottom:16, textTransform:'uppercase', letterSpacing:1}}>Why MediStock Tracker</div>
            <h2 style={{fontSize:40, fontWeight:900, margin:'0 0 14px', letterSpacing:'-1px'}}>Everything You Need</h2>
            <p style={{fontSize:16, color:'#64748b', maxWidth:480, margin:'0 auto', lineHeight:1.6}}>Built for Pakistan's pharmacy ecosystem — patients, owners, and riders all in one platform.</p>
          </div>
          <div style={{display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:18}}>
            {FEATURES.map((f,i)=>(
              <div key={i} style={{background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.06)', borderRadius:20, padding:28, transition:'all 0.3s', cursor:'default'}}
                onMouseEnter={e=>{e.currentTarget.style.background='rgba(16,185,129,0.05)';e.currentTarget.style.borderColor='rgba(16,185,129,0.2)';e.currentTarget.style.transform='translateY(-4px)';}}
                onMouseLeave={e=>{e.currentTarget.style.background='rgba(255,255,255,0.03)';e.currentTarget.style.borderColor='rgba(255,255,255,0.06)';e.currentTarget.style.transform='translateY(0)';}}>
                <div style={{fontSize:36, marginBottom:14}}>{f.icon}</div>
                <div style={{fontSize:16, fontWeight:700, marginBottom:8}}>{f.t}</div>
                <div style={{fontSize:14, color:'#64748b', lineHeight:1.6}}>{f.d}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section style={{maxWidth:1200, margin:'0 auto', padding:'80px 24px'}}>
        <div style={{textAlign:'center', marginBottom:56}}>
          <h2 style={{fontSize:40, fontWeight:900, margin:'0 0 12px', letterSpacing:'-1px'}}>What They Say</h2>
          <p style={{fontSize:16, color:'#64748b'}}>Real feedback from our partners and customers</p>
        </div>
        <div style={{display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:20}}>
          {TESTIMONIALS.map((t,i)=>(
            <div key={i} style={{background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.07)', borderRadius:24, padding:28}}>
              <div style={{display:'flex', gap:2, marginBottom:18}}>{[...Array(t.stars)].map((_,j)=><span key={j} style={{color:'#f59e0b', fontSize:15}}>★</span>)}</div>
              <p style={{fontSize:14, color:'#94a3b8', lineHeight:1.75, margin:'0 0 22px', fontStyle:'italic'}}>"{t.text}"</p>
              <div style={{display:'flex', alignItems:'center', gap:12}}>
                <div style={{width:42, height:42, borderRadius:'50%', background:'linear-gradient(135deg,#10b981,#059669)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:14, fontWeight:800}}>{t.av}</div>
                <div>
                  <div style={{fontSize:14, fontWeight:700}}>{t.name}</div>
                  <div style={{fontSize:12, color:'#64748b'}}>{t.role}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section style={{padding:'60px 24px 80px'}}>
        <div style={{maxWidth:800, margin:'0 auto', background:'linear-gradient(135deg,rgba(16,185,129,0.12),rgba(99,102,241,0.08))', border:'1px solid rgba(16,185,129,0.2)', borderRadius:28, padding:'56px 40px', textAlign:'center'}}>
          <h2 style={{fontSize:38, fontWeight:900, margin:'0 0 14px', letterSpacing:'-1px'}}>Ready to Join?</h2>
          <p style={{fontSize:16, color:'#94a3b8', margin:'0 0 32px', lineHeight:1.7}}>Register your pharmacy today and start reaching thousands of patients. Free to get started.</p>
          <div style={{display:'flex', gap:14, justifyContent:'center', flexWrap:'wrap'}}>
            <Link to="/pharmacy/register" style={{padding:'13px 32px', borderRadius:12, fontSize:15, fontWeight:700, background:'linear-gradient(135deg,#10b981,#059669)', color:'#fff', textDecoration:'none', boxShadow:'0 8px 25px rgba(16,185,129,0.4)', transition:'transform 0.2s'}}
              onMouseEnter={e=>e.target.style.transform='translateY(-2px)'} onMouseLeave={e=>e.target.style.transform='translateY(0)'}>
              Register Free →
            </Link>
            <Link to="/pharmacy/login" style={{padding:'13px 24px', borderRadius:12, fontSize:15, fontWeight:600, border:'1px solid rgba(255,255,255,0.15)', color:'#fff', textDecoration:'none', transition:'background 0.2s'}}
              onMouseEnter={e=>e.target.style.background='rgba(255,255,255,0.06)'} onMouseLeave={e=>e.target.style.background='transparent'}>
              Already a member? Login
            </Link>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer style={{borderTop:'1px solid rgba(255,255,255,0.05)', padding:'36px 24px', textAlign:'center'}}>
        <div style={{display:'flex', alignItems:'center', justifyContent:'center', gap:10, marginBottom:12}}>
          <div style={{width:32, height:32, background:'linear-gradient(135deg,#10b981,#059669)', borderRadius:9, display:'flex', alignItems:'center', justifyContent:'center', fontSize:16}}>💊</div>
          <span style={{fontSize:16, fontWeight:800}}>MediStock Tracker Pakistan</span>
        </div>
        <p style={{color:'#334155', fontSize:13}}>© 2025 MediStock Tracker. All rights reserved. Building a healthier Pakistan.</p>
      </footer>

      <style>{`
        @keyframes pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:0.5;transform:scale(1.4)}}
        @keyframes ticker{0%{transform:translateX(0)}100%{transform:translateX(-33.33%)}}
        @media(max-width:900px){
          h1{font-size:34px!important}
          div[style*="grid-template-columns: 1fr 1fr"]{grid-template-columns:1fr!important}
          div[style*="grid-template-columns: repeat(3"]{grid-template-columns:repeat(2,1fr)!important}
        }
        @media(max-width:600px){
          div[style*="grid-template-columns: repeat(2"]{grid-template-columns:1fr!important}
        }
      `}</style>
    </div>
  );
}
