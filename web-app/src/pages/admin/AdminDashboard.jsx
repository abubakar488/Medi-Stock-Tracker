import { useState, useEffect, useCallback } from 'react';
import { adminAPI } from '../../services/api';
import { StatCard, EmptyState, Modal, Alert, Spinner } from '../../components/shared/UI';
import { PHARMACY_STATUSES, SERVER_URL } from '../../utils/constants';

// ── Sidebar ───────────────────────────────────────────────────────────────────
function Sidebar({ active, onNav, onLogout }) {
  const items = [
    { key: 'dashboard',  icon: '📊', label: 'Dashboard'  },
    { key: 'pharmacies', icon: '🏥', label: 'Pharmacies' },
    { key: 'riders',     icon: '🛵', label: 'Riders'      },
    { key: 'orders',     icon: '📦', label: 'Orders'     },
  ];
  return (
    <aside className="w-60 shrink-0 bg-white border-r border-gray-100 min-h-screen flex flex-col">
      <div className="px-5 py-6 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 bg-emerald-500 rounded-xl flex items-center justify-center text-white text-lg">💊</div>
          <div>
            <p className="font-bold text-gray-800 text-sm">MediStock Tracker</p>
            <p className="text-xs text-gray-400">Admin Panel</p>
          </div>
        </div>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {items.map(it => (
          <button key={it.key} onClick={() => onNav(it.key)}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all
              ${active === it.key
                ? 'bg-emerald-500 text-white shadow-sm'
                : 'text-gray-600 hover:bg-gray-100'}`}>
            <span>{it.icon}</span>{it.label}
          </button>
        ))}
      </nav>
      <div className="p-3 border-t border-gray-100">
        <button onClick={onLogout}
          className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-gray-500 hover:bg-gray-100 transition">
          <span>🚪</span> Logout
        </button>
      </div>
    </aside>
  );
}

// ── Pharmacy Row ──────────────────────────────────────────────────────────────
function PharmacyRow({ p, onApprove, onReject }) {
  const [certOpen,   setCertOpen]   = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason,     setReason]     = useState('');
  const st = PHARMACY_STATUSES[p.status];

  return (
    <>
      <tr className="border-b border-gray-50 hover:bg-gray-50/70 transition">
        <td className="px-5 py-3.5">
          <p className="font-semibold text-gray-800 text-sm">{p.pharmacyName}</p>
          <p className="text-xs text-gray-400">{p.ownerName}</p>
        </td>
        <td className="px-5 py-3.5 text-sm text-gray-600">{p.email}</td>
        <td className="px-5 py-3.5 text-sm text-gray-600">{p.contactNumber}</td>
        <td className="px-5 py-3.5 text-xs text-gray-500 max-w-[160px] truncate">{p.licenseNumber}</td>
        <td className="px-5 py-3.5">
          <button onClick={() => setCertOpen(true)}
            className="text-xs text-blue-600 hover:underline font-medium">
            View
          </button>
        </td>
        <td className="px-5 py-3.5">
          <span className={st.color}>{st.label}</span>
        </td>
        <td className="px-5 py-3.5">
          <div className="flex gap-2">
            {p.status !== 'approved' && (
              <button onClick={() => onApprove(p._id)}
                className="px-3 py-1 bg-emerald-500 text-white text-xs font-semibold rounded-lg hover:bg-emerald-600 transition">
                Approve
              </button>
            )}
            {p.status !== 'rejected' && (
              <button onClick={() => setRejectOpen(true)}
                className="px-3 py-1 bg-red-500 text-white text-xs font-semibold rounded-lg hover:bg-red-600 transition">
                Reject
              </button>
            )}
          </div>
        </td>
      </tr>

      {/* Certificate Modal */}
      {certOpen && (
        <Modal isOpen onClose={() => setCertOpen(false)} title={`License — ${p.pharmacyName}`} maxWidth="max-w-lg">
          {p.licenseCertificate ? (
            p.licenseCertificate.toLowerCase().endsWith('.pdf') ? (
              <div className="flex flex-col items-center gap-4 py-6">
                <span className="text-6xl">📄</span>
                <p className="text-gray-600 text-sm">This certificate is a PDF file.</p>
                <a href={p.licenseCertificate} target="_blank" rel="noopener noreferrer"
                  className="btn-primary px-6">Open PDF Certificate ↗</a>
              </div>
            ) : (
              <div>
                <img
                  src={p.licenseCertificate}
                  alt={`License — ${p.pharmacyName}`}
                  className="w-full rounded-xl object-contain max-h-[70vh] bg-gray-50"
                  onError={e => {
                    e.currentTarget.style.display = 'none';
                    const fb = document.getElementById('cert-fallback-' + p._id);
                    if (fb) fb.style.display = 'flex';
                  }}
                />
                <div id={`cert-fallback-${p._id}`} style={{display:'none'}}
                  className="flex-col items-center gap-3 py-8 text-gray-400 text-center">
                  <p className="text-4xl">⚠️</p>
                  <p className="text-sm">Image could not load from Cloudinary.</p>
                  <a href={p.licenseCertificate} target="_blank" rel="noopener noreferrer"
                    className="text-emerald-600 text-sm underline">Try opening directly ↗</a>
                </div>
              </div>
            )
          ) : (
            <p className="text-sm text-gray-400 py-6 text-center">No certificate uploaded.</p>
          )}
        </Modal>
      )}

      {/* Reject Modal */}
      {rejectOpen && (
        <Modal isOpen onClose={() => setRejectOpen(false)} title="Reject Pharmacy">
          <div className="space-y-3">
            <p className="text-sm text-gray-500">Provide a reason (shown to the pharmacy):</p>
            <textarea
              value={reason} onChange={e => setReason(e.target.value)}
              rows={3} placeholder="e.g., Invalid license certificate..."
              className="input resize-none"
            />
            <div className="flex gap-3">
              <button onClick={() => setRejectOpen(false)} className="btn-secondary flex-1">Cancel</button>
              <button onClick={() => { onReject(p._id, reason); setRejectOpen(false); }}
                className="btn-danger flex-1">
                Confirm Reject
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

// ── Independent rider row ───────────────────────────────────────────────────
const DOC_LABELS = {
  license:     'Driving License',
  cnic:        'CNIC Document',
  vehicle:     'Vehicle / Bike Photo',
  securityFee: 'Security Fee Screenshot',
};

function RiderRow({ r, onApprove, onReject }) {
  const [docOpen, setDocOpen] = useState(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState('');
  const pending = r.employmentType === 'independent' && r.isApproved !== true;

  const docUrl = {
    license:     r.licenseCertificate,
    cnic:        r.cnicDocument,
    vehicle:     r.bikeImage,
    securityFee: r.securityFeeScreenshot,
  };

  return (
    <>
      <tr className="border-b border-gray-50 hover:bg-gray-50/70 transition">
        <td className="px-5 py-3.5">
          <p className="font-semibold text-gray-800 text-sm">{r.name}</p>
          <p className="text-xs text-gray-400">{r.city || '—'}{r.address ? ` · ${r.address}` : ''}</p>
        </td>
        <td className="px-5 py-3.5 text-sm text-gray-600">{r.phone}</td>
        <td className="px-5 py-3.5 text-sm text-gray-600">{r.email || '—'}</td>
        <td className="px-5 py-3.5 text-xs text-gray-500 font-mono">{r.cnic}</td>
        <td className="px-5 py-3.5 text-xs text-gray-500 max-w-[120px] truncate" title={r.drivingLicenseNumber}>
          {r.drivingLicenseNumber}
        </td>
        <td className="px-5 py-3.5 text-xs text-gray-500 max-w-[110px] truncate" title={r.vehicleRegistrationNumber || '—'}>
          {r.vehicleRegistrationNumber || '—'}
        </td>
        <td className="px-5 py-3.5">
          <div className="flex flex-wrap gap-1.5">
            {r.licenseCertificate ? (
              <button type="button" onClick={() => setDocOpen('license')}
                className="text-xs text-blue-600 hover:underline font-medium">License</button>
            ) : <span className="text-xs text-gray-300">—</span>}
            {r.cnicDocument ? (
              <button type="button" onClick={() => setDocOpen('cnic')}
                className="text-xs text-blue-600 hover:underline font-medium">CNIC</button>
            ) : null}
            {r.bikeImage ? (
              <button type="button" onClick={() => setDocOpen('vehicle')}
                className="text-xs text-purple-600 hover:underline font-medium">Vehicle</button>
            ) : null}
            {r.securityFeeScreenshot ? (
              <button type="button" onClick={() => setDocOpen('securityFee')}
                className="text-xs text-orange-600 hover:underline font-medium">Security Fee</button>
            ) : null}
          </div>
        </td>
        <td className="px-5 py-3.5">
          <span className={pending ? 'text-amber-600 text-sm font-medium' : 'text-emerald-600 text-sm font-medium'}>
            {pending ? 'Pending' : 'Approved'}
          </span>
        </td>
        <td className="px-5 py-3.5">
          <div className="flex gap-2">
            {pending && (
              <button type="button" onClick={() => onApprove(r._id)}
                className="px-3 py-1 bg-emerald-500 text-white text-xs font-semibold rounded-lg hover:bg-emerald-600 transition">
                Approve
              </button>
            )}
            {pending && (
              <button type="button" onClick={() => setRejectOpen(true)}
                className="px-3 py-1 bg-red-500 text-white text-xs font-semibold rounded-lg hover:bg-red-600 transition">
                Reject
              </button>
            )}
          </div>
        </td>
      </tr>

      {docOpen && (
        <Modal isOpen onClose={() => setDocOpen(null)} title={DOC_LABELS[docOpen] || docOpen} maxWidth="max-w-lg">
          {(() => {
            const url = docUrl[docOpen];
            if (!url) return <p className="text-sm text-gray-400 py-6 text-center">No file uploaded.</p>;
            const lower = url.toLowerCase();
            if (lower.endsWith('.pdf')) {
              return (
                <div className="py-4 text-center space-y-3">
                  <p className="text-sm text-gray-600">PDF document</p>
                  <a href={url} target="_blank" rel="noopener noreferrer" className="text-emerald-600 text-sm font-semibold underline">
                    Open in new tab ↗
                  </a>
                </div>
              );
            }
            return (
              <div className="flex flex-col items-center gap-3 py-2">
                <img src={url} alt={DOC_LABELS[docOpen]} className="max-h-[65vh] rounded-lg border border-gray-100 object-contain" />
                <a href={url} target="_blank" rel="noopener noreferrer" className="text-xs text-emerald-600 hover:underline">
                  Open full size ↗
                </a>
              </div>
            );
          })()}
        </Modal>
      )}

      {rejectOpen && (
        <Modal isOpen onClose={() => setRejectOpen(false)} title="Reject rider registration">
          <div className="space-y-3">
            <p className="text-sm text-gray-500">Reason (stored with the rider record):</p>
            <textarea
              value={reason} onChange={e => setReason(e.target.value)}
              rows={3} placeholder="e.g., Unclear license photo…"
              className="input resize-none"
            />
            <div className="flex gap-3">
              <button type="button" onClick={() => setRejectOpen(false)} className="btn-secondary flex-1">Cancel</button>
              <button type="button" onClick={() => { onReject(r._id, reason); setRejectOpen(false); }} className="btn-danger flex-1">
                Confirm Reject
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

// ── Main Dashboard ────────────────────────────────────────────────────────────
export default function AdminDashboard() {
  const [section,    setSection]    = useState('dashboard');
  const [stats,      setStats]      = useState(null);
  const [pharmacies, setPharmacies] = useState([]);
  const [riders,     setRiders]     = useState([]);
  const [orders,     setOrders]     = useState([]);
  const [tabFilter,  setTabFilter]  = useState('all');
  const [riderTab,   setRiderTab]   = useState('pending');
  const [search,     setSearch]     = useState('');
  const [riderSearch, setRiderSearch] = useState('');
  const [loading,    setLoading]    = useState(false);
  const [error,      setError]      = useState('');
  const [riderError, setRiderError] = useState('');

  const logout = () => { localStorage.clear(); window.location.href = '/admin/login'; };

  // Load stats once
  useEffect(() => {
    adminAPI.getDashboard()
      .then(r => setStats(r.data.stats))
      .catch(() => {});
  }, []);

  // Load pharmacies when section/tab changes
  useEffect(() => {
    if (section !== 'pharmacies') return;
    setLoading(true);
    adminAPI.getPharmacies(tabFilter === 'all' ? undefined : tabFilter)
      .then(r => setPharmacies(r.data.pharmacies))
      .catch(e => setError(e.response?.data?.message || 'Failed to load pharmacies.'))
      .finally(() => setLoading(false));
  }, [section, tabFilter]);

  // Load orders
  useEffect(() => {
    if (section !== 'orders') return;
    setLoading(true);
    adminAPI.getAllOrders()
      .then(r => setOrders(r.data.orders))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [section]);

  // Independent riders (admin approval)
  useEffect(() => {
    if (section !== 'riders') return;
    setLoading(true);
    setRiderError('');
    const params = { employmentType: 'independent' };
    if (riderTab === 'pending') params.isApproved = false;
    else if (riderTab === 'approved') params.isApproved = true;
    adminAPI.getRiders(params)
      .then(r => setRiders(r.data.riders))
      .catch(e => setRiderError(e.response?.data?.message || 'Failed to load riders.'))
      .finally(() => setLoading(false));
  }, [section, riderTab]);

  const handleApprove = async id => {
    await adminAPI.approvePharmacy(id);
    setPharmacies(ps => ps.map(p => p._id === id ? { ...p, status: 'approved' } : p));
    setStats(s => s ? { ...s, approvedPharmacies: s.approvedPharmacies + 1, pendingPharmacies: Math.max(0, s.pendingPharmacies - 1) } : s);
  };

  const handleReject = async (id, reason) => {
    await adminAPI.rejectPharmacy(id, reason);
    setPharmacies(ps => ps.map(p => p._id === id ? { ...p, status: 'rejected', rejectionReason: reason } : p));
  };

  const handleApproveRider = async id => {
    await adminAPI.approveRider(id);
    setRiders(rs => rs.map(r => (r._id === id ? { ...r, isApproved: true, rejectionReason: '' } : r)));
  };

  const handleRejectRider = async (id, reason) => {
    await adminAPI.rejectRider(id, reason);
    setRiders(rs => rs.filter(r => r._id !== id));
  };

  const filteredPharmacies = pharmacies.filter(p =>
    p.pharmacyName.toLowerCase().includes(search.toLowerCase()) ||
    p.email.toLowerCase().includes(search.toLowerCase())
  );

  const filteredRiders = riders.filter(r =>
    r.name.toLowerCase().includes(riderSearch.toLowerCase()) ||
    (r.phone && r.phone.toLowerCase().includes(riderSearch.toLowerCase())) ||
    (r.email && r.email.toLowerCase().includes(riderSearch.toLowerCase()))
  );

  const RIDER_TABS = [
    { key: 'pending', label: 'Pending approval' },
    { key: 'approved', label: 'Approved' },
    { key: 'all', label: 'All independent' },
  ];

  const TABS = [
    { key: 'all',        label: 'All' },
    { key: 'unverified', label: 'Pending' },
    { key: 'approved',   label: 'Approved' },
    { key: 'rejected',   label: 'Rejected' },
  ];

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar active={section} onNav={setSection} onLogout={logout} />

      <main className="flex-1 overflow-auto">
        <header className="bg-white border-b border-gray-100 px-8 py-4 sticky top-0 z-10">
          <h1 className="text-xl font-bold text-gray-800 capitalize">{section}</h1>
        </header>

        <div className="p-8">
          {/* ── Dashboard ── */}
          {section === 'dashboard' && (
            <div className="space-y-6 animate-fade-in">
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                <StatCard label="Total Pharmacies"  value={stats?.totalPharmacies}  icon="🏥" bg="bg-blue-50"    text="text-blue-600" />
                <StatCard label="Pending Review"    value={stats?.pendingPharmacies} icon="⏳" bg="bg-amber-50"  text="text-amber-600" />
                <StatCard label="Approved"          value={stats?.approvedPharmacies}icon="✓" bg="bg-emerald-50" text="text-emerald-600" />
                <StatCard label="Total Orders"      value={stats?.totalOrders}       icon="📦" bg="bg-purple-50" text="text-purple-600" />
              </div>
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                <StatCard label="Delivered Orders"  value={stats?.deliveredOrders}  icon="🎉" bg="bg-emerald-50" text="text-emerald-600" />
                <StatCard label="Total Patients"    value={stats?.totalPatients}    icon="👤" bg="bg-sky-50"    text="text-sky-600" />
                <StatCard label="Total Riders"      value={stats?.totalRiders}      icon="🛵" bg="bg-orange-50" text="text-orange-600" />
                <StatCard label="Rejected"          value={stats?.rejectedPharmacies}icon="❌" bg="bg-red-50"   text="text-red-600" />
              </div>
            </div>
          )}

          {/* ── Pharmacies ── */}
          {section === 'pharmacies' && (
            <div className="card overflow-hidden animate-fade-in">
              {/* Header + Search */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 px-6 py-5 border-b border-gray-100">
                <h2 className="font-bold text-gray-800 text-lg">Pharmacy Management</h2>
                <input value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="Search by name or email…"
                  className="input w-full sm:w-64" />
              </div>

              {/* Tabs */}
              <div className="flex border-b border-gray-100 px-6 gap-1 overflow-x-auto">
                {TABS.map(t => (
                  <button key={t.key} onClick={() => { setTabFilter(t.key); setSearch(''); }}
                    className={`px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors
                      ${tabFilter === t.key
                        ? 'border-emerald-500 text-emerald-600'
                        : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
                    {t.label}
                  </button>
                ))}
              </div>

              {error && <div className="p-4"><Alert type="error" message={error} /></div>}

              {loading ? (
                <div className="flex justify-center py-16"><Spinner /></div>
              ) : filteredPharmacies.length === 0 ? (
                <EmptyState icon="🏥" title="No pharmacies found" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        {['Pharmacy', 'Email', 'Contact', 'License #', 'Cert.', 'Status', 'Actions'].map(h => (
                          <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPharmacies.map(p => (
                        <PharmacyRow key={p._id} p={p} onApprove={handleApprove} onReject={handleReject} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ── Independent riders ── */}
          {section === 'riders' && (
            <div className="card overflow-hidden animate-fade-in">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 px-6 py-5 border-b border-gray-100">
                <h2 className="font-bold text-gray-800 text-lg">Independent riders</h2>
                <input value={riderSearch} onChange={e => setRiderSearch(e.target.value)}
                  placeholder="Search by name, phone, or email…"
                  className="input w-full sm:w-64" />
              </div>
              <div className="flex border-b border-gray-100 px-6 gap-1 overflow-x-auto">
                {RIDER_TABS.map(t => (
                  <button key={t.key} type="button" onClick={() => { setRiderTab(t.key); setRiderSearch(''); }}
                    className={`px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors
                      ${riderTab === t.key
                        ? 'border-emerald-500 text-emerald-600'
                        : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
                    {t.label}
                  </button>
                ))}
              </div>
              {riderError && <div className="p-4"><Alert type="error" message={riderError} /></div>}
              {loading ? (
                <div className="flex justify-center py-16"><Spinner /></div>
              ) : filteredRiders.length === 0 ? (
                <EmptyState icon="🛵" title="No riders in this list" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        {['Rider', 'Phone', 'Email', 'CNIC', 'License #', 'Vehicle Reg', 'Documents', 'Status', 'Actions'].map(h => (
                          <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRiders.map(r => (
                        <RiderRow key={r._id} r={r} onApprove={handleApproveRider} onReject={handleRejectRider} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ── Orders ── */}
          {section === 'orders' && (
            <div className="card overflow-hidden animate-fade-in">
              <div className="px-6 py-5 border-b border-gray-100">
                <h2 className="font-bold text-gray-800 text-lg">All Orders</h2>
              </div>
              {loading ? (
                <div className="flex justify-center py-16"><Spinner /></div>
              ) : orders.length === 0 ? (
                <EmptyState icon="📭" title="No orders yet" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        {['Order ID', 'Patient', 'Pharmacy', 'Amount', 'Status', 'Date'].map(h => (
                          <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map(o => (
                        <tr key={o._id} className="border-b border-gray-50 hover:bg-gray-50/70 transition">
                          <td className="px-5 py-3.5 text-xs font-mono text-gray-600">#{o._id.slice(-6).toUpperCase()}</td>
                          <td className="px-5 py-3.5 text-sm text-gray-700">{o.patientId?.name}</td>
                          <td className="px-5 py-3.5 text-sm text-gray-700">{o.pharmacyId?.pharmacyName}</td>
                          <td className="px-5 py-3.5 text-sm font-semibold text-gray-800">Rs. {o.totalAmount}</td>
                          <td className="px-5 py-3.5">
                            <span className={`badge ${
                              o.status === 'delivered'  ? 'badge-green'  :
                              o.status === 'placed'     ? 'badge-blue'   :
                              o.status === 'on_the_way' ? 'badge-yellow' :
                              o.status === 'reached'    ? 'badge-orange' : 'badge-gray'}`}>
                              {o.status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-xs text-gray-400">
                            {new Date(o.createdAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}