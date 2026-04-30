import { useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../../components/shared/Navbar';

export default function ContactPage() {
  const [form, setForm] = useState({ name:'', email:'', phone:'', subject:'', message:'' });
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleChange = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  const handleSubmit = e => {
    e.preventDefault();
    setLoading(true);
    setTimeout(() => { setLoading(false); setSent(true); }, 1500);
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600&display=swap');

        * { box-sizing: border-box; margin: 0; padding: 0; }

        .cp-wrap {
          min-height: 100vh;
          background: #060c18;
          font-family: 'DM Sans', sans-serif;
          color: #fff;
          overflow-x: hidden;
        }

        /* ── Hero band ── */
        .cp-hero {
          padding: 140px 24px 80px;
          text-align: center;
          position: relative;
          background: radial-gradient(ellipse 80% 60% at 50% 0%, rgba(16,185,129,0.12) 0%, transparent 70%);
        }
        .cp-hero::before {
          content: '';
          position: absolute; inset: 0;
          background: url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%2310b981' fill-opacity='0.03'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E");
          pointer-events: none;
        }
        .cp-badge {
          display: inline-flex; align-items: center; gap: 8px;
          padding: 6px 16px; border-radius: 100px;
          background: rgba(16,185,129,0.1); border: 1px solid rgba(16,185,129,0.25);
          font-size: 12px; font-weight: 600; color: #10b981;
          letter-spacing: 1px; text-transform: uppercase; margin-bottom: 24px;
        }
        .cp-badge-dot {
          width: 6px; height: 6px; background: #10b981; border-radius: 50%;
          animation: pulse-dot 2s ease-in-out infinite;
        }
        @keyframes pulse-dot {
          0%,100% { opacity: 1; transform: scale(1); }
          50%      { opacity: 0.5; transform: scale(0.7); }
        }
        .cp-title {
          font-family: 'Syne', sans-serif;
          font-size: clamp(36px, 6vw, 64px);
          font-weight: 800; letter-spacing: -2px; line-height: 1.05;
          color: #fff; margin-bottom: 20px;
        }
        .cp-title span { color: #10b981; }
        .cp-subtitle {
          max-width: 520px; margin: 0 auto 0;
          font-size: 17px; line-height: 1.7; color: rgba(148,163,184,0.9);
        }

        /* ── Main grid ── */
        .cp-grid {
          max-width: 1200px; margin: 0 auto;
          padding: 60px 24px 100px;
          display: grid; grid-template-columns: 1fr 1.4fr; gap: 48px;
          align-items: start;
        }

        /* ── Info cards (left) ── */
        .cp-info-card {
          background: rgba(255,255,255,0.03);
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 20px; padding: 32px;
          margin-bottom: 20px;
          transition: border-color 0.3s, background 0.3s;
        }
        .cp-info-card:hover {
          border-color: rgba(16,185,129,0.2);
          background: rgba(16,185,129,0.04);
        }
        .cp-info-card h3 {
          font-family: 'Syne', sans-serif;
          font-size: 18px; font-weight: 700; margin-bottom: 20px; color: #fff;
        }
        .cp-contact-item {
          display: flex; align-items: flex-start; gap: 14px;
          padding: 14px 0; border-bottom: 1px solid rgba(255,255,255,0.05);
        }
        .cp-contact-item:last-child { border-bottom: none; padding-bottom: 0; }
        .cp-contact-icon {
          width: 40px; height: 40px; flex-shrink: 0; border-radius: 12px;
          display: flex; align-items: center; justify-content: center;
          font-size: 18px;
        }
        .cp-contact-label {
          font-size: 11px; font-weight: 600; color: rgba(100,116,139,0.9);
          text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px;
        }
        .cp-contact-value {
          font-size: 14px; font-weight: 500; color: rgba(203,213,225,0.9);
        }

        /* Social links */
        .cp-socials {
          display: flex; gap: 10px; flex-wrap: wrap; margin-top: 8px;
        }
        .cp-social-link {
          display: flex; align-items: center; gap: 7px;
          padding: 8px 14px; border-radius: 10px; font-size: 13px; font-weight: 600;
          text-decoration: none; transition: all 0.2s;
          border: 1px solid rgba(255,255,255,0.1); color: rgba(148,163,184,0.9);
        }
        .cp-social-link:hover { color: #fff; border-color: rgba(16,185,129,0.4); background: rgba(16,185,129,0.08); }

        /* ── Form (right) ── */
        .cp-form-wrap {
          background: rgba(255,255,255,0.025);
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 24px; padding: 44px;
        }
        .cp-form-title {
          font-family: 'Syne', sans-serif;
          font-size: 26px; font-weight: 800; margin-bottom: 8px; color: #fff;
        }
        .cp-form-sub { font-size: 14px; color: rgba(100,116,139,0.9); margin-bottom: 32px; }

        .cp-form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
        .cp-field { margin-bottom: 20px; }
        .cp-label {
          display: block; font-size: 12.5px; font-weight: 600;
          color: rgba(100,116,139,0.9); text-transform: uppercase;
          letter-spacing: 0.8px; margin-bottom: 8px;
        }
        .cp-input, .cp-textarea, .cp-select {
          width: 100%; padding: 13px 16px; border-radius: 12px;
          background: rgba(255,255,255,0.05);
          border: 1px solid rgba(255,255,255,0.1);
          color: #fff; font-size: 14px; font-family: 'DM Sans', sans-serif;
          outline: none; transition: border-color 0.25s, background 0.25s, box-shadow 0.25s;
        }
        .cp-input::placeholder, .cp-textarea::placeholder { color: rgba(100,116,139,0.7); }
        .cp-input:focus, .cp-textarea:focus, .cp-select:focus {
          border-color: rgba(16,185,129,0.5);
          background: rgba(16,185,129,0.04);
          box-shadow: 0 0 0 3px rgba(16,185,129,0.08);
        }
        .cp-select option { background: #0f172a; color: #fff; }
        .cp-textarea { min-height: 130px; resize: vertical; }

        /* Submit button */
        .cp-submit {
          width: 100%; padding: 15px; border-radius: 13px;
          background: linear-gradient(135deg, #10b981 0%, #059669 100%);
          color: #fff; font-size: 15px; font-weight: 700;
          border: none; cursor: pointer;
          box-shadow: 0 6px 20px rgba(16,185,129,0.35);
          transition: all 0.25s; font-family: 'DM Sans', sans-serif;
          display: flex; align-items: center; justify-content: center; gap: 10px;
          margin-top: 8px;
        }
        .cp-submit:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 10px 30px rgba(16,185,129,0.5);
          background: linear-gradient(135deg, #34d399 0%, #10b981 100%);
        }
        .cp-submit:disabled { opacity: 0.7; cursor: not-allowed; transform: none; }

        /* Success */
        .cp-success {
          text-align: center; padding: 48px 32px;
        }
        .cp-success-icon {
          width: 72px; height: 72px; border-radius: 50%;
          background: linear-gradient(135deg,#10b981,#059669);
          display: flex; align-items: center; justify-content: center;
          font-size: 32px; margin: 0 auto 24px;
          box-shadow: 0 8px 30px rgba(16,185,129,0.4);
          animation: success-pop 0.5s cubic-bezier(0.34,1.56,0.64,1);
        }
        @keyframes success-pop {
          from { transform: scale(0) rotate(-20deg); opacity: 0; }
          to   { transform: scale(1) rotate(0); opacity: 1; }
        }
        .cp-success h3 {
          font-family: 'Syne', sans-serif;
          font-size: 24px; font-weight: 800; margin-bottom: 12px;
        }
        .cp-success p { font-size: 15px; color: rgba(148,163,184,0.9); line-height: 1.7; }

        /* Spinner */
        .cp-spinner {
          width: 18px; height: 18px; border: 2px solid rgba(255,255,255,0.3);
          border-top-color: #fff; border-radius: 50%;
          animation: spin 0.7s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }

        /* Map placeholder */
        .cp-map {
          border-radius: 16px; overflow: hidden;
          border: 1px solid rgba(255,255,255,0.06);
          background: rgba(255,255,255,0.02);
          height: 200px; display: flex; align-items: center; justify-content: center;
          margin-top: 20px; flex-direction: column; gap: 12px;
          color: rgba(100,116,139,0.7); font-size: 14px;
        }
        .cp-map-icon { font-size: 36px; }

        @media (max-width: 768px) {
          .cp-grid { grid-template-columns: 1fr; gap: 32px; }
          .cp-form-wrap { padding: 28px 20px; }
          .cp-form-row { grid-template-columns: 1fr; }
          .cp-hero { padding: 120px 20px 60px; }
        }
      `}</style>

      <div className="cp-wrap">
        <Navbar />

        {/* Hero */}
        <div className="cp-hero">
          <div className="cp-badge">
            <div className="cp-badge-dot" />
            We're here to help
          </div>
          <h1 className="cp-title">
            Get in <span>Touch</span>
          </h1>
          <p className="cp-subtitle">
            Have a question about MediStock Tracker? Need help registering your pharmacy?
            Our team is ready to assist you.
          </p>
        </div>

        {/* Content Grid */}
        <div className="cp-grid">

          {/* Left: Contact Info */}
          <div>
            <div className="cp-info-card">
              <h3>Contact Information</h3>

              <div className="cp-contact-item">
                <div className="cp-contact-icon" style={{ background:'rgba(16,185,129,0.1)' }}>📧</div>
                <div>
                  <div className="cp-contact-label">Email</div>
                  <div className="cp-contact-value">support@medistock.pk</div>
                  <div className="cp-contact-value">business@medistock.pk</div>
                </div>
              </div>

              <div className="cp-contact-item">
                <div className="cp-contact-icon" style={{ background:'rgba(99,102,241,0.1)' }}>📞</div>
                <div>
                  <div className="cp-contact-label">Phone</div>
                  <div className="cp-contact-value">+92 300 1234567</div>
                  <div className="cp-contact-value">+92 42 3456 7890</div>
                </div>
              </div>

              <div className="cp-contact-item">
                <div className="cp-contact-icon" style={{ background:'rgba(245,158,11,0.1)' }}>📍</div>
                <div>
                  <div className="cp-contact-label">Office</div>
                  <div className="cp-contact-value">DHA Phase 6, Lahore</div>
                  <div className="cp-contact-value">Punjab, Pakistan</div>
                </div>
              </div>

              <div className="cp-contact-item">
                <div className="cp-contact-icon" style={{ background:'rgba(16,185,129,0.1)' }}>⏰</div>
                <div>
                  <div className="cp-contact-label">Working Hours</div>
                  <div className="cp-contact-value">Mon–Sat: 9:00 AM – 7:00 PM</div>
                  <div className="cp-contact-value">24/7 Online Support</div>
                </div>
              </div>
            </div>

            <div className="cp-info-card">
              <h3>Follow Us</h3>
              <div className="cp-socials">
                <a href="#" className="cp-social-link">📘 Facebook</a>
                <a href="#" className="cp-social-link">🐦 Twitter</a>
                <a href="#" className="cp-social-link">📸 Instagram</a>
                <a href="#" className="cp-social-link">💼 LinkedIn</a>
              </div>
            </div>

            <div className="cp-map">
              <div className="cp-map-icon">🗺️</div>
              <span>DHA Phase 6, Lahore, Pakistan</span>
            </div>
          </div>

          {/* Right: Form */}
          <div className="cp-form-wrap">
            {sent ? (
              <div className="cp-success">
                <div className="cp-success-icon">✓</div>
                <h3>Message Sent!</h3>
                <p>Thank you for reaching out. Our team will get back to you within 24 hours.</p>
                <button
                  onClick={() => { setSent(false); setForm({ name:'',email:'',phone:'',subject:'',message:'' }); }}
                  style={{ marginTop:28, padding:'11px 28px', borderRadius:10, background:'rgba(16,185,129,0.1)', border:'1px solid rgba(16,185,129,0.3)', color:'#10b981', fontSize:14, fontWeight:600, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
                  Send Another Message
                </button>
              </div>
            ) : (
              <>
                <div className="cp-form-title">Send Us a Message</div>
                <div className="cp-form-sub">Fill out the form below and we'll respond shortly.</div>

                <form onSubmit={handleSubmit}>
                  <div className="cp-form-row">
                    <div className="cp-field">
                      <label className="cp-label">Full Name *</label>
                      <input className="cp-input" name="name" value={form.name} onChange={handleChange} placeholder="Your full name" required />
                    </div>
                    <div className="cp-field">
                      <label className="cp-label">Email Address *</label>
                      <input className="cp-input" type="email" name="email" value={form.email} onChange={handleChange} placeholder="you@example.com" required />
                    </div>
                  </div>

                  <div className="cp-form-row">
                    <div className="cp-field">
                      <label className="cp-label">Phone Number</label>
                      <input className="cp-input" name="phone" value={form.phone} onChange={handleChange} placeholder="+92 300 0000000" />
                    </div>
                    <div className="cp-field">
                      <label className="cp-label">Subject *</label>
                      <select className="cp-select" name="subject" value={form.subject} onChange={handleChange} required>
                        <option value="" disabled>Select a topic</option>
                        <option value="general">General Inquiry</option>
                        <option value="register">Pharmacy Registration</option>
                        <option value="technical">Technical Support</option>
                        <option value="billing">Billing / Payments</option>
                        <option value="partnership">Partnership</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                  </div>

                  <div className="cp-field">
                    <label className="cp-label">Message *</label>
                    <textarea className="cp-textarea" name="message" value={form.message} onChange={handleChange} placeholder="Describe your question or issue in detail..." required />
                  </div>

                  <button type="submit" className="cp-submit" disabled={loading}>
                    {loading ? (
                      <><div className="cp-spinner" /> Sending...</>
                    ) : (
                      <><span>Send Message</span><span>→</span></>
                    )}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
