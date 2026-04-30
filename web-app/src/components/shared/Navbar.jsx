import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => { setMenuOpen(false); }, [location]);

  const isHome    = location.pathname === '/';
  const isAbout   = location.pathname === '/about';
  const isContact = location.pathname === '/contact';

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@600;700;800&family=DM+Sans:wght@400;500;600&display=swap');
        .mst-nav {
          position: fixed; top: 0; left: 0; right: 0; z-index: 1000;
          font-family: 'DM Sans', sans-serif;
          transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .mst-nav.scrolled {
          background: rgba(6,12,24,0.97);
          backdrop-filter: blur(24px);
          border-bottom: 1px solid rgba(16,185,129,0.12);
          box-shadow: 0 8px 40px rgba(0,0,0,0.5), 0 1px 0 rgba(16,185,129,0.08);
        }
        .mst-nav.top {
          background: rgba(6,12,24,0.7);
          backdrop-filter: blur(16px);
          border-bottom: 1px solid transparent;
        }
        .mst-inner {
          max-width: 1280px; margin: 0 auto; padding: 0 28px;
          display: flex; align-items: center; justify-content: space-between; height: 72px;
        }
        .mst-logo {
          text-decoration: none; display: flex; align-items: center; gap: 12px; flex-shrink: 0;
        }
        .mst-logo-icon {
          width: 44px; height: 44px;
          background: linear-gradient(135deg,#10b981 0%,#059669 60%,#047857 100%);
          border-radius: 14px; display: flex; align-items: center; justify-content: center;
          font-size: 22px;
          box-shadow: 0 0 0 1px rgba(16,185,129,0.3), 0 4px 20px rgba(16,185,129,0.35);
          position: relative; overflow: hidden;
          transition: transform 0.3s ease, box-shadow 0.3s ease;
        }
        .mst-logo-icon::after {
          content:''; position: absolute; inset: 0;
          background: linear-gradient(135deg,rgba(255,255,255,0.15) 0%,transparent 60%);
          border-radius: 14px;
        }
        .mst-logo:hover .mst-logo-icon {
          transform: scale(1.08) rotate(-3deg);
          box-shadow: 0 0 0 1px rgba(16,185,129,0.5), 0 6px 28px rgba(16,185,129,0.5);
        }
        .mst-logo-text-main {
          font-family: 'Syne', sans-serif;
          font-size: 19px; font-weight: 800; color: #fff; letter-spacing: -0.5px; line-height: 1.1;
        }
        .mst-logo-text-main span { color: #10b981; }
        .mst-logo-text-sub {
          font-size: 9px; font-weight: 600; color: rgba(16,185,129,0.8);
          letter-spacing: 2.5px; text-transform: uppercase; line-height: 1;
        }
        .mst-links { display: flex; align-items: center; gap: 2px; }
        .mst-navlink {
          position: relative; padding: 8px 16px; border-radius: 10px;
          font-size: 14px; font-weight: 500; text-decoration: none;
          color: rgba(148,163,184,0.9); transition: color 0.2s, background 0.2s;
          letter-spacing: 0.1px;
        }
        .mst-navlink::after {
          content:''; position: absolute; bottom: 4px; left: 50%; transform: translateX(-50%);
          width: 0; height: 2px; background: #10b981; border-radius: 2px;
          transition: width 0.25s cubic-bezier(0.4,0,0.2,1);
        }
        .mst-navlink:hover { color: #fff; background: rgba(255,255,255,0.05); }
        .mst-navlink:hover::after { width: 60%; }
        .mst-navlink.active { color: #10b981; background: rgba(16,185,129,0.1); font-weight: 600; }
        .mst-navlink.active::after { width: 60%; }
        .mst-divider { width: 1px; height: 26px; background: rgba(255,255,255,0.08); margin: 0 10px; }
        .mst-actions { display: flex; align-items: center; gap: 8px; }
        .mst-btn-ghost {
          padding: 8px 18px; border-radius: 10px; font-size: 13.5px; font-weight: 500;
          color: rgba(148,163,184,0.9); text-decoration: none;
          border: 1px solid rgba(148,163,184,0.18); transition: all 0.2s; white-space: nowrap;
          font-family: 'DM Sans', sans-serif;
        }
        .mst-btn-ghost:hover { color: #fff; border-color: rgba(255,255,255,0.3); background: rgba(255,255,255,0.05); }
        .mst-btn-admin {
          padding: 8px 16px; border-radius: 10px; font-size: 13px; font-weight: 600;
          color: rgba(234,179,8,0.9); text-decoration: none;
          border: 1px solid rgba(234,179,8,0.25); background: rgba(234,179,8,0.06);
          transition: all 0.2s; display: flex; align-items: center; gap: 6px;
          white-space: nowrap; font-family: 'DM Sans', sans-serif;
        }
        .mst-btn-admin:hover {
          color: #fbbf24; border-color: rgba(234,179,8,0.5);
          background: rgba(234,179,8,0.12); transform: translateY(-1px);
          box-shadow: 0 4px 16px rgba(234,179,8,0.15);
        }
        .mst-btn-primary {
          padding: 9px 20px; border-radius: 10px; font-size: 13.5px; font-weight: 700;
          background: linear-gradient(135deg,#10b981 0%,#059669 100%);
          color: #fff; text-decoration: none;
          box-shadow: 0 4px 14px rgba(16,185,129,0.35);
          transition: all 0.25s; white-space: nowrap;
          font-family: 'DM Sans', sans-serif;
          border: 1px solid rgba(16,185,129,0.3);
        }
        .mst-btn-primary:hover {
          transform: translateY(-2px); box-shadow: 0 8px 24px rgba(16,185,129,0.5);
          background: linear-gradient(135deg,#34d399 0%,#10b981 100%);
        }
        .mst-hamburger {
          display: none; background: none; border: none; cursor: pointer;
          padding: 8px; border-radius: 8px; transition: background 0.2s;
          flex-direction: column;
        }
        .mst-hamburger:hover { background: rgba(255,255,255,0.08); }
        .mst-ham-bar {
          display: block; width: 22px; height: 2px; background: #fff; border-radius: 2px;
          transition: all 0.3s cubic-bezier(0.4,0,0.2,1); margin: 5px 0;
        }
        .mst-mobile-menu {
          background: rgba(6,12,24,0.98);
          border-top: 1px solid rgba(16,185,129,0.12);
          padding: 16px 24px 28px;
        }
        .mst-mobile-link {
          display: flex; align-items: center; padding: 13px 0;
          color: rgba(203,213,225,0.9); text-decoration: none;
          font-size: 15px; font-weight: 500;
          border-bottom: 1px solid rgba(255,255,255,0.05); transition: color 0.2s;
          font-family: 'DM Sans', sans-serif; gap: 10px;
        }
        .mst-mobile-link.active { color: #10b981; font-weight: 600; }
        .mst-mobile-link:hover { color: #fff; }
        .mst-mobile-actions { display: flex; flex-direction: column; gap: 10px; margin-top: 20px; }
        .mst-mobile-btn {
          display: block; text-align: center; padding: 13px; border-radius: 10px;
          font-size: 14px; font-weight: 600; text-decoration: none; transition: all 0.2s;
          font-family: 'DM Sans', sans-serif;
        }
        @media (max-width: 900px) {
          .mst-links, .mst-divider, .mst-actions { display: none !important; }
          .mst-hamburger { display: flex !important; }
        }
      `}</style>

      <nav className={`mst-nav ${scrolled ? 'scrolled' : 'top'}`}>
        <div className="mst-inner">

          {/* Logo */}
          <Link to="/" className="mst-logo">
            <div className="mst-logo-icon">💊</div>
            <div>
              <div className="mst-logo-text-main">Medi<span>Stock</span> Tracker</div>
              <div className="mst-logo-text-sub">Pakistan</div>
            </div>
          </Link>

          {/* Desktop Nav Links */}
          <div className="mst-links">
            <Link to="/"        className={`mst-navlink ${isHome    ? 'active' : ''}`}>Home</Link>
            <Link to="/about"   className={`mst-navlink ${isAbout   ? 'active' : ''}`}>About Us</Link>
            <Link to="/contact" className={`mst-navlink ${isContact ? 'active' : ''}`}>Contact Us</Link>
          </div>

          {/* Desktop Actions */}
          <div className="mst-actions">
            <Link to="/admin/login" className="mst-btn-admin">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/>
              </svg>
              Admin
            </Link>
            <div className="mst-divider" />
            <Link to="/pharmacy/login"    className="mst-btn-ghost">Login</Link>
            <Link to="/pharmacy/register" className="mst-btn-primary">Register Pharmacy</Link>
          </div>

          {/* Mobile Hamburger */}
          <button className="mst-hamburger" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle menu">
            <span className="mst-ham-bar" style={{ transform: menuOpen ? 'rotate(45deg) translate(5px,5px)' : 'none' }} />
            <span className="mst-ham-bar" style={{ opacity: menuOpen ? 0 : 1 }} />
            <span className="mst-ham-bar" style={{ transform: menuOpen ? 'rotate(-45deg) translate(5px,-5px)' : 'none' }} />
          </button>
        </div>

        {/* Mobile Menu */}
        {menuOpen && (
          <div className="mst-mobile-menu">
            <Link to="/"        className={`mst-mobile-link ${isHome    ? 'active' : ''}`}><span>🏠</span> Home</Link>
            <Link to="/about"   className={`mst-mobile-link ${isAbout   ? 'active' : ''}`}><span>ℹ️</span> About Us</Link>
            <Link to="/contact" className={`mst-mobile-link ${isContact ? 'active' : ''}`}><span>📩</span> Contact Us</Link>
            <div className="mst-mobile-actions">
              <Link to="/admin/login" className="mst-mobile-btn" style={{ background:'rgba(234,179,8,0.1)', border:'1px solid rgba(234,179,8,0.3)', color:'#fbbf24' }}>🔐 Admin Login</Link>
              <Link to="/pharmacy/login" className="mst-mobile-btn" style={{ border:'1px solid rgba(148,163,184,0.3)', color:'#fff' }}>Login</Link>
              <Link to="/pharmacy/register" className="mst-mobile-btn" style={{ background:'linear-gradient(135deg,#10b981,#059669)', color:'#fff' }}>Register Pharmacy</Link>
            </div>
          </div>
        )}
      </nav>
    </>
  );
}
