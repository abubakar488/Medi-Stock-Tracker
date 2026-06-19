import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { orderAPI, riderAPI, pharmacyAPI, medicinesMasterAPI, cashAPI } from '../../services/api';
import { EmptyState, Spinner, Modal, Alert } from '../../components/shared/UI';

const INVENTORY_IMPORT_TEMPLATE_CSV = `name,generic_name,manufacturer,category,price,quantity,unit,expiry_date,batch_number,description
Paracetamol 500mg Tablet,Acetaminophen,GSK,Tablets,120.50,200,tablets,2026-12-31,BN-2024-001,Pain and fever
Amoxicillin 250mg Capsule,Amoxicillin,Getz Pharma,Capsules,350,50,capsules,2026-06-15,LOT-8821,Antibiotic
`;

function downloadInventoryTemplate() {
  const blob = new Blob([INVENTORY_IMPORT_TEMPLATE_CSV], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'medistock_inventory_template.csv';
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ─── Order Status Config ──────────────────────────────────────────────────────
const STATUS_INFO = {
  placed:     { label: 'New Orders',  badge: 'badge-blue',   next: 'accepted',   btn: 'Accept Order',  btnClass: 'btn-primary' },
  accepted:   { label: 'Accepted',    badge: 'badge-yellow', next: 'assigned',   btn: 'Assign Rider',  btnClass: 'bg-amber-500 text-white hover:bg-amber-600 btn' },
  assigned:   { label: 'Assigned',    badge: 'badge-blue',   next: null,         btn: null,            btnClass: '' },
  on_the_way: { label: 'On The Way',  badge: 'badge-yellow', next: null,         btn: null,            btnClass: '' },
  reached:    { label: '📍 Reached',  badge: 'badge-orange', next: null,         btn: null,            btnClass: '' },
  delivered:  { label: 'Delivered',   badge: 'badge-green',  next: null,         btn: null,            btnClass: '' },
  cancelled:  { label: 'Cancelled',   badge: 'badge-gray',   next: null,         btn: null,            btnClass: '' },
};

// ─── Order Card ───────────────────────────────────────────────────────────────
function OrderCard({ order, riders, onUpdate }) {
  const preferredId = order.preferredRiderId?._id || order.preferredRiderId || '';
  const defaultRiderSelect = useMemo(() => {
    if (preferredId && riders.some(r => String(r._id) === String(preferredId))) return String(preferredId);
    return '';
  }, [preferredId, riders]);

  const [selectedRider, setSelectedRider] = useState(defaultRiderSelect);
  const [busy, setBusy] = useState(false);
  const info = STATUS_INFO[order.status] || STATUS_INFO.cancelled;
  const canPharmacyCancel = ['placed', 'accepted', 'assigned'].includes(order.status);

  useEffect(() => {
    setSelectedRider(defaultRiderSelect);
  }, [order._id, defaultRiderSelect]);

  const handleUpdate = async () => {
    if (order.status === 'accepted' && !selectedRider) {
      alert('Please select a rider to assign.');
      return;
    }
    setBusy(true);
    await onUpdate(order._id, info.next, selectedRider || undefined);
    setBusy(false);
  };

  const handleCancelOrder = async () => {
    if (!confirm('Cancel this order? The patient will be notified when they refresh their order view.')) return;
    setBusy(true);
    try {
      await onUpdate(order._id, 'cancelled');
    } catch (e) {
      alert(e.response?.data?.message || 'Could not cancel order.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="font-bold text-gray-800">#{order._id.slice(-6).toUpperCase()}</p>
          <p className="text-xs text-gray-400 mt-0.5">{new Date(order.createdAt).toLocaleString()}</p>
        </div>
        <span className={`badge ${info.badge}`}>{info.label}</span>
      </div>

      <div className="flex items-center gap-3 bg-gray-50 rounded-xl p-3">
        <span className="text-xl">👤</span>
        <div>
          <p className="text-sm font-semibold text-gray-800">{order.patientId?.name}</p>
          <p className="text-xs text-gray-500">{order.patientId?.phone}</p>
          {order.preferredRiderId && (
            <p className="text-xs text-emerald-700 mt-1.5 font-medium">
              Patient prefers rider: {order.preferredRiderId?.name || '—'} · ⭐{' '}
              {(order.preferredRiderId?.averageRiderRating ?? 0) > 0
                ? `${Number(order.preferredRiderId.averageRiderRating).toFixed(1)} (${order.preferredRiderId.riderRatingCount || 0} reviews)`
                : 'new'}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        {order.medicines.map((m, i) => (
          <div key={i} className="flex justify-between text-sm">
            <span className="text-gray-600">{m.medicineName} × {m.quantity}</span>
            <span className="font-medium text-gray-800">Rs. {m.totalPrice}</span>
          </div>
        ))}
        <div className="flex justify-between text-sm font-bold border-t border-gray-100 pt-2 mt-1">
          <span className="text-gray-700">Total</span>
          <span className="text-emerald-600">Rs. {order.totalAmount}</span>
        </div>
      </div>

      {order.deliveryLocation?.address && (
        <p className="text-xs text-gray-400">📍 {order.deliveryLocation.address}</p>
      )}

      {info.next && (
        <div className="space-y-2">
          {order.status === 'accepted' && (
            <select value={selectedRider} onChange={e => setSelectedRider(e.target.value)}
              className="input text-sm">
              <option value="">— Select Rider —</option>
              {riders.filter(r => r.isActive).map(r => (
                <option key={r._id} value={r._id}>{r.name} · {r.phone}</option>
              ))}
            </select>
          )}
          <button onClick={handleUpdate} disabled={busy}
            className={`w-full py-2.5 rounded-xl text-sm font-semibold transition ${info.btnClass} disabled:opacity-60`}>
            {busy ? 'Updating…' : info.btn}
          </button>
        </div>
      )}

      {canPharmacyCancel && (
        <button type="button" onClick={handleCancelOrder} disabled={busy}
          className="w-full py-2 rounded-xl text-sm font-semibold border border-red-200 text-red-600 bg-red-50 hover:bg-red-100 transition disabled:opacity-60">
          Cancel order
        </button>
      )}
    </div>
  );
}

// ─── Rider Management ─────────────────────────────────────────────────────────
function RiderManagement() {
  const [riders,   setRiders]   = useState([]);
  const [form,     setForm]     = useState({ name: '', phone: '', cnic: '', password: '' });
  const [editId,   setEditId]   = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');

  const load = async () => {
    setLoading(true);
    try { const r = await riderAPI.getAll(); setRiders(r.data.riders); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const handleSubmit = async e => {
    e.preventDefault(); setError('');
    try {
      if (editId) await riderAPI.update(editId, form);
      else        await riderAPI.add(form);
      setForm({ name: '', phone: '', cnic: '', password: '' });
      setEditId(null); setShowForm(false);
      load();
    } catch (err) { setError(err.response?.data?.message || 'Failed to save rider.'); }
  };

  const handleDelete = async id => {
    if (!confirm('Delete this rider?')) return;
    await riderAPI.remove(id); load();
  };

  const startEdit = r => {
    setForm({ name: r.name, phone: r.phone, cnic: r.cnic, password: '' });
    setEditId(r._id); setShowForm(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-gray-800">Rider Management</h2>
        <button onClick={() => { setShowForm(!showForm); setEditId(null); setForm({ name:'',phone:'',cnic:'',password:'' }); }}
          className="btn-primary">+ Add Rider</button>
      </div>

      {showForm && (
        <div className="card p-6 animate-slide-up">
          <h3 className="font-semibold text-gray-700 mb-4">{editId ? 'Edit Rider' : 'New Rider'}</h3>
          {error && <Alert type="error" message={error} onClose={() => setError('')} />}
          <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-4 mt-3">
            {[
              { label: 'Rider Name', key: 'name',     type: 'text'     },
              { label: 'Phone',      key: 'phone',    type: 'tel'      },
              { label: 'CNIC',       key: 'cnic',     type: 'text'     },
              { label: editId ? 'New Password (optional)' : 'Password', key: 'password', type: 'password' },
            ].map(({ label, key, type }) => (
              <div key={key}>
                <label className="label">{label}</label>
                <input type={type} value={form[key]}
                  onChange={e => setForm({ ...form, [key]: e.target.value })}
                  required={!editId || key !== 'password'}
                  className="input" />
              </div>
            ))}
            <div className="col-span-2 flex gap-3 justify-end">
              <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary">{editId ? 'Update' : 'Add Rider'}</button>
            </div>
          </form>
        </div>
      )}

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-10"><Spinner /></div>
        ) : riders.length === 0 ? (
          <EmptyState icon="🛵" title="No riders yet" message="Add riders to assign deliveries" />
        ) : (
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                {['Name', 'Phone', 'CNIC', 'Status', 'Actions'].map(h => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {riders.map(r => (
                <tr key={r._id} className="border-b border-gray-50 hover:bg-gray-50/70">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-emerald-100 rounded-full flex items-center justify-center font-bold text-emerald-700 text-sm">
                        {r.name[0].toUpperCase()}
                      </div>
                      <span className="font-medium text-gray-800 text-sm">{r.name}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-sm text-gray-600">{r.phone}</td>
                  <td className="px-5 py-3 text-sm text-gray-600">{r.cnic}</td>
                  <td className="px-5 py-3">
                    <span className={r.isActive ? 'badge badge-green' : 'badge badge-gray'}>
                      {r.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex gap-2">
                      <button onClick={() => startEdit(r)}
                        className="px-3 py-1 text-xs bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition font-medium">
                        Edit
                      </button>
                      <button onClick={() => handleDelete(r._id)}
                        className="px-3 py-1 text-xs bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition font-medium">
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ─── Inventory Management (only for hosted pharmacies) ────────────────────────
const EMPTY_MED = {
  name: '', genericName: '', manufacturer: '', category: '',
  price: '', quantity: '', unit: 'tablets',
  expiryDate: '', batchNumber: '', description: '',
};

const UNITS = ['tablets', 'capsules', 'syrup (ml)', 'injection (ml)', 'cream (g)', 'drops', 'sachets', 'other'];

// ── Medicine Autocomplete Input ───────────────────────────────────────────────
function MedicineAutocomplete({ value, onChange, onSelect }) {
  const [suggestions, setSuggestions] = useState([]);
  const [loading,     setLoading]     = useState(false);
  const [showDrop,    setShowDrop]    = useState(false);
  const debounceRef = useRef(null);
  const wrapperRef  = useRef(null);

  useEffect(() => {
    const handler = e => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setShowDrop(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleChange = e => {
    const val = e.target.value;
    onChange(val);
    clearTimeout(debounceRef.current);
    if (val.trim().length < 2) { setSuggestions([]); setShowDrop(false); return; }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await medicinesMasterAPI.search(val.trim());
        setSuggestions(res.data.results || []);
        setShowDrop(true);
      } catch { setSuggestions([]); }
      finally { setLoading(false); }
    }, 250);
  };

  const handleSelect = med => { onSelect(med); setShowDrop(false); setSuggestions([]); };

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <input
          className="input pr-8"
          value={value}
          onChange={handleChange}
          onFocus={() => suggestions.length > 0 && setShowDrop(true)}
          placeholder="Type medicine name to search Pakistan database..."
          autoComplete="off"
        />
        {loading && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 animate-spin">⏳</span>}
      </div>

      {showDrop && suggestions.length > 0 && (
        <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden">
          <p className="px-3 py-1.5 text-xs text-gray-400 bg-gray-50 border-b border-gray-100">
            Pakistan Medicines Database — click to auto-fill
          </p>
          {suggestions.map(med => (
            <button key={med._id} type="button" onClick={() => handleSelect(med)}
              className="w-full text-left px-4 py-3 hover:bg-emerald-50 transition border-b border-gray-50 last:border-0">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-gray-800 text-sm">{med.name}</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {med.manufacturer && <span>{med.manufacturer}</span>}
                    {med.strength     && <span> · {med.strength}</span>}
                    {med.form         && <span> · {med.form}</span>}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  {med.suggestedPrice && <span className="text-xs text-emerald-600 font-medium">Rs. {med.suggestedPrice}</span>}
                  {med.prescriptionRequired && <span className="block text-xs text-amber-500 mt-0.5">Rx</span>}
                </div>
              </div>
              {med.indication && <p className="text-xs text-gray-400 mt-1 truncate">📋 {med.indication}</p>}
            </button>
          ))}
        </div>
      )}

      {showDrop && suggestions.length === 0 && value.trim().length >= 2 && !loading && (
        <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-lg px-4 py-3">
          <p className="text-sm text-gray-400">No match found — you can still fill the form manually.</p>
        </div>
      )}
    </div>
  );
}

// ── Main Inventory Component ──────────────────────────────────────────────────
function InventoryManagement() {
  const [items,    setItems]    = useState([]);
  const [total,    setTotal]    = useState(0);
  const [page,     setPage]     = useState(1);
  const [pages,    setPages]    = useState(1);
  const [search,   setSearch]   = useState('');
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');
  const [success,  setSuccess]  = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form,     setForm]     = useState(EMPTY_MED);
  const [saving,   setSaving]   = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [importOpen,   setImportOpen]   = useState(false);
  const [importStrict, setImportStrict] = useState(false);
  const [importBusy,   setImportBusy]   = useState(false);
  const [importResult, setImportResult] = useState(null);

  const load = useCallback(async (pg = page, q = search) => {
    setLoading(true); setError('');
    try {
      const res = await pharmacyAPI.getInventory({ page: pg, limit: 15, search: q || undefined });
      setItems(res.data.items);
      setTotal(res.data.total);
      setPages(res.data.pages);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load inventory.');
    } finally { setLoading(false); }
  }, [page, search]);

  useEffect(() => { load(); }, []);

  const handleSearch = e => { e.preventDefault(); setPage(1); load(1, search); };

  const openAdd = () => { setForm(EMPTY_MED); setEditItem(null); setShowForm(true); setError(''); };

  const openEdit = item => {
    setForm({
      name:         item.name         || '',
      genericName:  item.genericName  || '',
      manufacturer: item.manufacturer || '',
      category:     item.category     || '',
      price:        item.price        ?? '',
      quantity:     item.quantity     ?? '',
      unit:         item.unit         || 'tablets',
      expiryDate:   item.expiryDate   ? item.expiryDate.split('T')[0] : '',
      batchNumber:  item.batchNumber  || '',
      description:  item.description  || '',
    });
    setEditItem(item); setShowForm(true); setError('');
  };

  const closeForm = () => { setShowForm(false); setEditItem(null); setError(''); };

  // Auto-fill form from master DB selection
  const handleMedicineSelect = med => {
    const unitMap = {
      tablet: 'tablets', capsule: 'capsules', syrup: 'syrup (ml)',
      inject: 'injection (ml)', cream: 'cream (g)', gel: 'cream (g)', drop: 'drops', sachet: 'sachets',
    };
    const detectedUnit = med.form
      ? Object.keys(unitMap).find(k => med.form.toLowerCase().includes(k))
      : null;
    setForm(f => ({
      ...f,
      name:         med.name                              || f.name,
      manufacturer: med.manufacturer                      || f.manufacturer,
      category:     med.form                              || f.category,
      price:        med.suggestedPrice != null ? String(med.suggestedPrice) : f.price,
      description:  med.indication                        || f.description,
      unit:         detectedUnit ? unitMap[detectedUnit]  : f.unit,
    }));
  };

  const handleSave = async e => {
    e.preventDefault(); setSaving(true); setError('');
    try {
      const payload = { ...form, price: parseFloat(form.price), quantity: parseInt(form.quantity) };
      if (editItem) {
        await pharmacyAPI.updateMedicine(editItem._id, payload);
        setSuccess('Medicine updated successfully.');
      } else {
        await pharmacyAPI.addMedicine(payload);
        setSuccess('Medicine added to inventory.');
      }
      closeForm(); setPage(1); load(1, search);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save medicine.');
    } finally { setSaving(false); }
  };

  const handleDelete = async item => {
    if (!confirm(`Delete "${item.name}" from inventory?`)) return;
    setDeleting(item._id);
    try {
      await pharmacyAPI.deleteMedicine(item._id);
      setSuccess('Medicine removed from inventory.');
      load(page, search);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete medicine.');
    } finally { setDeleting(null); }
  };

  const isExpired  = d => d && new Date(d) < new Date();
  const isLowStock = q => q <= 10;

  const openImport = () => {
    setImportResult(null);
    setImportStrict(false);
    setImportOpen(true);
  };

  const closeImport = () => {
    if (importBusy) return;
    setImportOpen(false);
    setImportResult(null);
  };

  const handleImportFile = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportBusy(true);
    setImportResult(null);
    try {
      const res = await pharmacyAPI.importInventory(file, { strict: importStrict });
      const d = res.data;
      setImportResult(d);
      if (d.imported > 0) {
        setPage(1);
        await load(1, search);
        setSuccess(`Imported ${d.imported} medicine${d.imported === 1 ? '' : 's'} from file.`);
      }
    } catch (err) {
      const d = err.response?.data;
      setImportResult(
        d && typeof d === 'object'
          ? { ...d, _httpError: true }
          : { success: false, message: err.response?.data?.message || 'Import failed.', rowErrors: [], _httpError: true }
      );
    } finally {
      setImportBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-800">Medicine Inventory</h2>
          <p className="text-sm text-gray-400 mt-0.5">{total} medicines in stock</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={openImport} className="btn-secondary">
            Import CSV / Excel
          </button>
          <button type="button" onClick={openAdd} className="btn-primary">+ Add Medicine</button>
        </div>
      </div>

      {error   && <Alert type="error"   message={error}   onClose={() => setError('')}   />}
      {success && <Alert type="success" message={success} onClose={() => setSuccess('')} />}

      <form onSubmit={handleSearch} className="flex gap-2">
        <input type="text" placeholder="Search your inventory..." value={search}
          onChange={e => setSearch(e.target.value)} className="input flex-1" />
        <button type="submit" className="btn-primary px-5">Search</button>
        {search && (
          <button type="button" className="btn-secondary"
            onClick={() => { setSearch(''); setPage(1); load(1, ''); }}>Clear</button>
        )}
      </form>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16"><Spinner /></div>
        ) : items.length === 0 ? (
          <EmptyState icon="💊" title="No medicines found"
            message={search ? 'Try a different search term.' : 'Click "+ Add Medicine" to start building your inventory.'} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    {['Medicine', 'Price', 'Qty', 'Unit', 'Expiry', 'Actions'].map(h => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map(item => (
                    <tr key={item._id} className="border-t border-gray-50 hover:bg-gray-50/60 transition">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-gray-800 text-sm">{item.name}</p>
                        <p className="text-xs text-gray-400">{item.manufacturer || item.category || ''}</p>
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-gray-700">Rs. {item.price}</td>
                      <td className="px-4 py-3">
                        <span className={`text-sm font-semibold ${isLowStock(item.quantity) ? 'text-red-500' : 'text-gray-700'}`}>
                          {item.quantity}
                          {isLowStock(item.quantity) && <span className="ml-1 text-xs">⚠️ Low</span>}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-500">{item.unit}</td>
                      <td className="px-4 py-3">
                        <span className={`text-xs font-medium ${isExpired(item.expiryDate) ? 'text-red-500' : 'text-gray-500'}`}>
                          {item.expiryDate
                            ? new Date(item.expiryDate).toLocaleDateString('en-PK', { year: 'numeric', month: 'short', day: 'numeric' })
                            : '—'}
                          {isExpired(item.expiryDate) && ' ⚠️ Expired'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <button onClick={() => openEdit(item)}
                            className="px-3 py-1 text-xs bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition font-medium">
                            Edit
                          </button>
                          <button onClick={() => handleDelete(item)} disabled={deleting === item._id}
                            className="px-3 py-1 text-xs bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition font-medium disabled:opacity-50">
                            {deleting === item._id ? '...' : 'Delete'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100">
                <p className="text-xs text-gray-400">Page {page} of {pages}</p>
                <div className="flex gap-2">
                  <button disabled={page <= 1}
                    onClick={() => { const p = page - 1; setPage(p); load(p, search); }}
                    className="px-3 py-1 text-xs bg-gray-100 text-gray-600 rounded-lg disabled:opacity-40 hover:bg-gray-200 transition">
                    Prev
                  </button>
                  <button disabled={page >= pages}
                    onClick={() => { const p = page + 1; setPage(p); load(p, search); }}
                    className="px-3 py-1 text-xs bg-gray-100 text-gray-600 rounded-lg disabled:opacity-40 hover:bg-gray-200 transition">
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Add / Edit Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={closeForm}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}>
            <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between rounded-t-2xl">
              <h3 className="font-bold text-gray-800 text-lg">
                {editItem ? `Edit: ${editItem.name}` : 'Add Medicine to Inventory'}
              </h3>
              <button onClick={closeForm} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">x</button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-5">
              {error && <Alert type="error" message={error} onClose={() => setError('')} />}

              {/* Autocomplete search — only in Add mode */}
              {!editItem && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                  <label className="label text-emerald-800 mb-2 block">
                    Search Pakistan Medicines Database
                  </label>
                  <MedicineAutocomplete
                    value={form.name}
                    onChange={val => setForm(f => ({ ...f, name: val }))}
                    onSelect={handleMedicineSelect}
                  />
                  <p className="text-xs text-emerald-600 mt-2">
                    Select to auto-fill details. Then set your price, quantity and expiry date.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Show name field separately only in edit mode */}
                {editItem && (
                  <div className="sm:col-span-2">
                    <label className="label">Medicine Name <span className="text-red-400">*</span></label>
                    <input className="input" value={form.name} required
                      onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
                  </div>
                )}

                <div>
                  <label className="label">Manufacturer</label>
                  <input className="input" value={form.manufacturer}
                    onChange={e => setForm(f => ({ ...f, manufacturer: e.target.value }))}
                    placeholder="e.g. GSK" />
                </div>

                <div>
                  <label className="label">Category / Form</label>
                  <input className="input" value={form.category}
                    onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                    placeholder="e.g. Tablet, Syrup" />
                </div>

                <div>
                  <label className="label">Batch Number</label>
                  <input className="input" value={form.batchNumber}
                    onChange={e => setForm(f => ({ ...f, batchNumber: e.target.value }))}
                    placeholder="e.g. BT-2024-001" />
                </div>

                <div>
                  <label className="label">Unit</label>
                  <select className="input" value={form.unit}
                    onChange={e => setForm(f => ({ ...f, unit: e.target.value }))}>
                    {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>

                <div>
                  <label className="label">Your Price (Rs.) <span className="text-red-400">*</span></label>
                  <input className="input" type="number" min="0" step="0.01" value={form.price} required
                    onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
                    placeholder="e.g. 50" />
                </div>

                <div>
                  <label className="label">Quantity in Stock <span className="text-red-400">*</span></label>
                  <input className="input" type="number" min="0" value={form.quantity} required
                    onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))}
                    placeholder="e.g. 100" />
                </div>

                <div className="sm:col-span-2">
                  <label className="label">Expiry Date <span className="text-red-400">*</span></label>
                  <input className="input" type="date" value={form.expiryDate} required
                    onChange={e => setForm(f => ({ ...f, expiryDate: e.target.value }))} />
                </div>

                <div className="sm:col-span-2">
                  <label className="label">Notes / Indication</label>
                  <textarea className="input resize-none" rows={2} value={form.description}
                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    placeholder="What this medicine treats (auto-filled if selected from database)" />
                </div>
              </div>

              <div className="flex gap-3 justify-end pt-2">
                <button type="button" onClick={closeForm} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? 'Saving...' : editItem ? 'Update Medicine' : 'Add to Inventory'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Modal isOpen={importOpen} onClose={closeImport} title="Import inventory from file" maxWidth="max-w-lg">
        {importResult ? (
          <div className="space-y-4">
            <Alert
              type={
                importResult.imported > 0 && importResult.rowErrors?.length
                  ? 'warning'
                  : importResult.success
                    ? 'success'
                    : 'error'
              }
              message={importResult.message || (importResult.success ? 'Done.' : 'Import could not be completed.')}
            />
            <div className="grid grid-cols-2 gap-2 text-sm text-gray-600">
              <p><span className="font-semibold text-gray-800">Imported:</span> {importResult.imported ?? 0}</p>
              <p><span className="font-semibold text-gray-800">Rows in file:</span> {importResult.rowsAnalysed ?? '—'}</p>
              {(importResult.emptyRowsSkipped ?? 0) > 0 && (
                <p className="col-span-2"><span className="font-semibold text-gray-800">Blank rows skipped:</span> {importResult.emptyRowsSkipped}</p>
              )}
            </div>
            {Array.isArray(importResult.rowErrors) && importResult.rowErrors.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Row issues</p>
                <div className="max-h-52 overflow-y-auto border border-gray-100 rounded-xl">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 sticky top-0">
                      <tr>
                        <th className="text-left px-3 py-2 text-gray-500 font-medium">Row</th>
                        <th className="text-left px-3 py-2 text-gray-500 font-medium">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importResult.rowErrors.map((re, i) => (
                        <tr key={i} className="border-t border-gray-50">
                          <td className="px-3 py-2 text-gray-700 whitespace-nowrap">{re.row}</td>
                          <td className="px-3 py-2 text-red-600">{re.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2 justify-end pt-2">
              <button type="button" className="btn-secondary" onClick={() => setImportResult(null)} disabled={importBusy}>
                Import another file
              </button>
              <button type="button" className="btn-primary" onClick={closeImport} disabled={importBusy}>
                Close
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-gray-600 leading-relaxed">
              Upload a <strong className="text-gray-800">.csv</strong>, <strong className="text-gray-800">.xlsx</strong>, or{' '}
              <strong className="text-gray-800">.xls</strong> file (first sheet is used for Excel). Include a header row.
              Required columns: <strong className="text-gray-800">name</strong>, <strong className="text-gray-800">price</strong>,{' '}
              <strong className="text-gray-800">quantity</strong>, <strong className="text-gray-800">expiry date</strong>.
              Up to <strong className="text-gray-800">2,000</strong> rows per file; maximum file size <strong className="text-gray-800">8 MB</strong>.
            </p>
            <p className="text-xs text-gray-500">
              Flexible headers are supported (e.g. <code className="bg-gray-100 px-1 rounded">medicine_name</code>,{' '}
              <code className="bg-gray-100 px-1 rounded">mrp</code>, <code className="bg-gray-100 px-1 rounded">stock</code>,{' '}
              <code className="bg-gray-100 px-1 rounded">expiry</code>). Dates: <code className="bg-gray-100 px-1 rounded">YYYY-MM-DD</code> or{' '}
              <code className="bg-gray-100 px-1 rounded">DD/MM/YYYY</code>.
            </p>
            <label className="flex items-start gap-2 cursor-pointer text-sm text-gray-700">
              <input
                type="checkbox"
                className="mt-1 rounded border-gray-300"
                checked={importStrict}
                onChange={e => setImportStrict(e.target.checked)}
                disabled={importBusy}
              />
              <span>
                <span className="font-medium text-gray-800">Strict mode</span> — if any row is invalid, do not import anything (all-or-nothing).
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-secondary text-sm" onClick={downloadInventoryTemplate} disabled={importBusy}>
                Download CSV template
              </button>
            </div>
            <div>
              <label className="label">Choose file</label>
              <input
                type="file"
                accept=".csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                onChange={handleImportFile}
                disabled={importBusy}
                className="block w-full text-sm text-gray-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
              />
            </div>
            {importBusy && (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <Spinner /> Uploading and validating…
              </div>
            )}
            <div className="flex justify-end pt-2">
              <button type="button" className="btn-secondary" onClick={closeImport} disabled={importBusy}>Cancel</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ─── Cash Monitoring ─────────────────────────────────────────────────────────
function CashMonitoring() {
  const [riders,        setRiders]        = useState([]);
  const [logs,          setLogs]          = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [selectedRider, setSelectedRider] = useState(null);
  const [settling,      setSettling]      = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await cashAPI.getRiderSummary();
      setRiders(res.data.riders       || []);
      setLogs  (res.data.unsettledLogs || []);
    } catch { setRiders([]); setLogs([]); }
    finally  { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleSettle = async (logId, amount) => {
    if (!window.confirm(`Confirm: You received Rs.${amount} from this rider?`)) return;
    setSettling(logId);
    try {
      await cashAPI.settle(logId, amount);
      await load();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed. Try again.');
    } finally { setSettling(null); }
  };

  const selected   = riders.find(r => String(r.riderId) === String(selectedRider));
  const riderLogs  = logs.filter(l => String(l.riderId) === String(selectedRider));

  if (loading) return <div className="flex justify-center py-24"><Spinner /></div>;

  /* ── Rider list ── */
  if (!selectedRider) {
    const totCollected = riders.reduce((s, r) => s + (r.totalCollected || 0), 0);
    const totSettled   = riders.reduce((s, r) => s + (r.totalSettled   || 0), 0);
    const totPending   = riders.reduce((s, r) => s + (r.pendingAmount  || 0), 0);

    return (
      <div className="space-y-6 animate-fade-in">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-gray-800">💰 Cash Monitoring</h2>
          </div>
          <button onClick={load}
            className="text-sm bg-white border border-gray-200 hover:border-emerald-400 text-gray-600 font-semibold px-4 py-2 rounded-xl transition">
            🔄 Refresh
          </button>
        </div>

        {riders.length > 0 && (
          <div className="grid grid-cols-3 gap-4">
            <div className="card p-5 text-center">
              <p className="text-xs text-gray-400 font-semibold uppercase mb-1">Total Collected</p>
              <p className="text-2xl font-black text-blue-600">Rs.{totCollected}</p>
            </div>
            <div className="card p-5 text-center">
              <p className="text-xs text-gray-400 font-semibold uppercase mb-1">Total Settled</p>
              <p className="text-2xl font-black text-emerald-600">Rs.{totSettled}</p>
            </div>
            <div className="card p-5 text-center">
              <p className="text-xs text-gray-400 font-semibold uppercase mb-1">Total Pending</p>
              <p className="text-2xl font-black text-amber-500">Rs.{totPending}</p>
            </div>
          </div>
        )}

        {riders.length === 0 ? (
          <EmptyState icon="💸" title="No cash records found" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {riders.map(r => (
              <button key={r.riderId} onClick={() => setSelectedRider(r.riderId)}
                className="card p-5 text-left hover:shadow-md hover:border-emerald-200 border border-transparent transition group">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-600 font-black text-lg">
                    {(r.riderName || '?')[0].toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-gray-800 truncate">{r.riderName}</p>
                    <p className="text-xs text-gray-400">{r.riderPhone || '—'}</p>
                    <p className="text-xs text-amber-500 font-semibold mt-0.5">
                      {r.averageRiderRating > 0
                        ? `⭐ ${Number(r.averageRiderRating).toFixed(1)} (${r.riderRatingCount} reviews)`
                        : '🆕 New rider'}
                    </p>
                  </div>
                  {r.pendingCount > 0 && (
                    <span className="shrink-0 bg-amber-100 text-amber-600 text-xs font-bold px-2 py-1 rounded-full">
                      {r.pendingCount} pending
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-blue-50 rounded-xl py-3">
                    <p className="text-xs text-blue-400 font-semibold">Collected</p>
                    <p className="text-sm font-black text-blue-600">Rs.{r.totalCollected}</p>
                  </div>
                  <div className="bg-emerald-50 rounded-xl py-3">
                    <p className="text-xs text-emerald-400 font-semibold">Settled</p>
                    <p className="text-sm font-black text-emerald-600">Rs.{r.totalSettled}</p>
                  </div>
                  <div className={`rounded-xl py-3 ${r.pendingAmount > 0 ? 'bg-amber-50' : 'bg-gray-50'}`}>
                    <p className={`text-xs font-semibold ${r.pendingAmount > 0 ? 'text-amber-400' : 'text-gray-400'}`}>Remaining</p>
                    <p className={`text-sm font-black ${r.pendingAmount > 0 ? 'text-amber-500' : 'text-gray-400'}`}>
                      Rs.{r.pendingAmount}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-gray-400 mt-3 text-right">
                  {r.totalOrders} orders · tap to view account →
                </p>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  /* ── Single rider khata ── */
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center gap-3">
        <button onClick={() => setSelectedRider(null)}
          className="w-9 h-9 flex items-center justify-center bg-white border border-gray-200 rounded-xl hover:border-emerald-400 transition text-gray-500 text-lg">
          ←
        </button>
        <div>
          <h2 className="text-xl font-bold text-gray-800">{selected?.riderName || 'Rider'} — Rider Account</h2>
          <p className="text-xs text-gray-400">{selected?.riderPhone}</p>
        </div>
        <button onClick={load}
          className="ml-auto text-sm bg-white border border-gray-200 hover:border-emerald-400 text-gray-600 font-semibold px-4 py-2 rounded-xl transition">
          🔄 Refresh
        </button>
      </div>

      {selected && (
        <div className="grid grid-cols-3 gap-4">
          <div className="card p-5 text-center">
            <p className="text-xs text-gray-400 font-semibold uppercase mb-1">Total Collected</p>
            <p className="text-2xl font-black text-blue-600">Rs.{selected.totalCollected}</p>
            <p className="text-xs text-gray-400 mt-1">{selected.totalOrders} orders</p>
          </div>
          <div className="card p-5 text-center">
            <p className="text-xs text-gray-400 font-semibold uppercase mb-1">Total Settled</p>
            <p className="text-2xl font-black text-emerald-600">Rs.{selected.totalSettled}</p>
          </div>
          <div className="card p-5 text-center">
            <p className="text-xs text-gray-400 font-semibold uppercase mb-1">Remaining</p>
            <p className={`text-2xl font-black ${selected.pendingAmount > 0 ? 'text-amber-500' : 'text-gray-400'}`}>
              Rs.{selected.pendingAmount}
            </p>
            {selected.pendingCount > 0 && (
              <p className="text-xs text-amber-400 mt-1">{selected.pendingCount} unsettled</p>
            )}
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-bold text-gray-800">📋 Settlement Requests</h3>
          <span className="text-sm text-gray-400">{riderLogs.length} pending</span>
        </div>

        {riderLogs.length === 0 ? (
          <div className="py-12 text-center">
            <div className="w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-3">
              <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none"
                stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
            </div>
            <p className="text-gray-400 text-sm font-medium">All settled — no pending requests</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-400 uppercase bg-gray-50">
                <th className="px-6 py-3 font-semibold">Order ID</th>
                <th className="px-6 py-3 font-semibold">Amount Collected</th>
                <th className="px-6 py-3 font-semibold">Status</th>
                <th className="px-6 py-3 font-semibold">Date & Time</th>
                <th className="px-6 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {riderLogs.map(log => (
                <tr key={log._id} className="border-t border-gray-50 hover:bg-gray-50 transition">
                  <td className="px-6 py-4 font-mono text-xs text-gray-500">
                    #{String(log.orderId).slice(-6).toUpperCase()}
                  </td>
                  <td className="px-6 py-4 font-bold text-gray-800">Rs.{log.amountCollected}</td>
                  <td className="px-6 py-4">
                    {log.riderSubmitted
                      ? <span className="bg-blue-100 text-blue-600 text-xs font-bold px-2 py-1 rounded-full">📤 Rider Submitted</span>
                      : <span className="bg-amber-100 text-amber-600 text-xs font-bold px-2 py-1 rounded-full">⏳ Pending</span>
                    }
                  </td>
                  <td className="px-6 py-4 text-gray-400 text-xs">
                    {new Date(log.collectedAt).toLocaleDateString('en-PK')}{' '}
                    {new Date(log.collectedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </td>
                  <td className="px-6 py-4">
                    <button
                      onClick={() => handleSettle(log._id, log.amountCollected)}
                      disabled={settling === log._id}
                      className="bg-emerald-500 hover:bg-emerald-600 disabled:bg-gray-300 text-white text-xs font-bold px-4 py-2 rounded-xl transition whitespace-nowrap">
                      {settling === log._id ? 'Verifying...' : 'Verify & Settle'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────
export default function PharmacyDashboard() {
  const [section,  setSection]  = useState('orders');
  const [orderTab, setOrderTab] = useState('placed');
  const [orders,   setOrders]   = useState([]);
  const [riders,   setRiders]   = useState([]);
  const [loading,  setLoading]  = useState(false);
  const [profile,  setProfile]  = useState(null);
  const [lastRefreshed, setLastRefreshed] = useState(null);

  const pharmacy = JSON.parse(localStorage.getItem('pharmacy') || '{}');
  const logout = () => { localStorage.clear(); window.location.href = '/pharmacy/login'; };

  // Load profile once to know inventoryType
  useEffect(() => {
    pharmacyAPI.getProfile()
      .then(r => setProfile(r.data.pharmacy))
      .catch(() => {});
  }, []);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const [oRes, rRes] = await Promise.all([
        orderAPI.getPharmacyOrders(orderTab),
        riderAPI.getAll(),
      ]);
      setOrders(oRes.data.orders);
      setRiders(rRes.data.riders);
      setLastRefreshed(new Date());
    } finally { setLoading(false); }
  };

  useEffect(() => {
    if (section !== 'orders') return;
    loadOrders();
    const interval = setInterval(() => {
      loadOrders();
    }, 15000);
    return () => clearInterval(interval);
  }, [section, orderTab]);

  const handleUpdate = async (id, status, riderId) => {
    await orderAPI.updateStatus(id, { status, riderId });
    await loadOrders();
  };

  // Nav items — show Inventory only for hosted pharmacies
  const isHosted = profile?.inventoryType === 'hosted';
  const NAV = [
    { key: 'orders',    icon: '📦', label: 'Orders'    },
    ...(isHosted ? [{ key: 'inventory', icon: '💊', label: 'Inventory' }] : []),
    { key: 'riders',    icon: '🛵', label: 'Riders'    },
    { key: 'cash',      icon: '💰', label: 'Cash Monitoring' },
  ];

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="w-60 shrink-0 bg-white border-r border-gray-100 min-h-screen flex flex-col">
        <div className="px-5 py-6 border-b border-gray-100">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-9 h-9 bg-emerald-500 rounded-xl flex items-center justify-center text-white text-lg">💊</div>
            <span className="font-bold text-gray-800 text-sm">MediStock Tracker</span>
          </div>
          <p className="text-xs text-gray-400 truncate pl-11">{pharmacy.pharmacyName}</p>
          {profile && (
            <span className={`mt-2 ml-11 inline-block text-xs px-2 py-0.5 rounded-full font-medium
              ${profile.inventoryType === 'hosted'
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-blue-100 text-blue-700'}`}>
              {profile.inventoryType === 'hosted' ? '🏪 MediStock Inventory' : '🔌 Own API'}
            </span>
          )}
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {NAV.map(it => (
            <button key={it.key} onClick={() => setSection(it.key)}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all
                ${section === it.key ? 'bg-emerald-500 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'}`}>
              <span>{it.icon}</span>{it.label}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t border-gray-100">
          <button onClick={logout}
            className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium text-gray-500 hover:bg-red-50 hover:text-red-600 transition group">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              className="shrink-0">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-auto">
        <header className="bg-white border-b border-gray-100 px-8 py-4 sticky top-0 z-10 flex items-center">
          <h1 className="text-xl font-bold text-gray-800 capitalize">{section}</h1>
          {section === 'orders' && lastRefreshed && (
            <span style={{ fontSize: 11, color: '#64748b', marginLeft: 8 }}>
              Last refreshed: {lastRefreshed.toLocaleTimeString()}
            </span>
          )}
        </header>

        <div className="p-8">
          {/* ── Orders ── */}
          {section === 'orders' && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex gap-2 flex-wrap">
                {Object.entries(STATUS_INFO).map(([key, info]) => (
                  <button key={key} onClick={() => setOrderTab(key)}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all
                      ${orderTab === key
                        ? 'bg-emerald-500 text-white shadow-sm'
                        : 'bg-white text-gray-600 border border-gray-200 hover:border-emerald-300'}`}>
                    {info.label}
                  </button>
                ))}
              </div>

              {loading ? (
                <div className="flex justify-center py-16"><Spinner /></div>
              ) : orders.length === 0 ? (
                <EmptyState icon="📭" title={`No ${STATUS_INFO[orderTab].label} orders`} />
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
                  {orders.map(o => (
                    <OrderCard key={o._id} order={o} riders={riders} onUpdate={handleUpdate} />
                  ))}
                </div>
              )}

            </div>
          )}

          {/* ── Inventory (hosted only) ── */}
          {section === 'inventory' && isHosted && <InventoryManagement />}

          {/* ── API pharmacy info (no inventory tab) ── */}
          {section === 'inventory' && !isHosted && (
            <div className="card p-8 text-center max-w-lg mx-auto">
              <span className="text-5xl">🔌</span>
              <h3 className="text-lg font-bold text-gray-800 mt-4">API-Based Inventory</h3>
              <p className="text-gray-500 text-sm mt-2">
                Your pharmacy uses its own API for inventory management. Medicines are fetched live from your system when patients search. Manage your stock through your own pharmacy management software.
              </p>
            </div>
          )}

          {/* ── Riders ── */}
          {section === 'riders' && <RiderManagement />}

          {/* ── Cash Monitoring ── */}
          {section === 'cash' && <CashMonitoring />}
        </div>
      </main>
    </div>
  );
}
