// ── Spinner ───────────────────────────────────────────────────────────────────
export function Spinner({ size = 'md' }) {
  const s = { sm: 'h-4 w-4', md: 'h-8 w-8', lg: 'h-12 w-12' }[size];
  return (
    <div className={`${s} animate-spin rounded-full border-2 border-gray-200 border-t-emerald-500`} />
  );
}

// ── Loading Page ──────────────────────────────────────────────────────────────
export function LoadingPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <Spinner size="lg" />
    </div>
  );
}

// ── Alert Banner ──────────────────────────────────────────────────────────────
export function Alert({ type = 'error', message, onClose }) {
  if (!message) return null;
  const styles = {
    error:   'bg-red-50   border-red-200   text-red-700',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    warning: 'bg-amber-50 border-amber-200 text-amber-700',
    info:    'bg-blue-50  border-blue-200  text-blue-700',
  }[type];
  const icons = { error: '⚠️', success: '✓', warning: '⚠️', info: 'ℹ️' };

  return (
    <div className={`flex items-start gap-2 px-4 py-3 border rounded-xl text-sm ${styles} animate-slide-up`}>
      <span>{icons[type]}</span>
      <span className="flex-1">{message}</span>
      {onClose && (
        <button onClick={onClose} className="ml-2 opacity-60 hover:opacity-100 font-bold">×</button>
      )}
    </div>
  );
}

// ── Stat Card ─────────────────────────────────────────────────────────────────
export function StatCard({ label, value, icon, bg = 'bg-emerald-50', text = 'text-emerald-600' }) {
  return (
    <div className="card p-6 flex items-center gap-4">
      <div className={`w-14 h-14 ${bg} rounded-2xl flex items-center justify-center text-2xl`}>
        {icon}
      </div>
      <div>
        <p className={`text-3xl font-bold ${text}`}>{value ?? '—'}</p>
        <p className="text-sm text-gray-500 mt-0.5">{label}</p>
      </div>
    </div>
  );
}

// ── Empty State ───────────────────────────────────────────────────────────────
export function EmptyState({ icon = '📭', title, message }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <span className="text-5xl mb-4">{icon}</span>
      <p className="text-lg font-semibold text-gray-700 mb-2">{title}</p>
      {message && <p className="text-sm text-gray-400 max-w-xs">{message}</p>}
    </div>
  );
}

// ── Modal Wrapper ─────────────────────────────────────────────────────────────
export function Modal({ isOpen, onClose, title, children, maxWidth = 'max-w-md' }) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
         onClick={onClose}>
      <div className={`bg-white rounded-2xl shadow-2xl w-full ${maxWidth} animate-fade-in`}
           onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 className="text-lg font-semibold text-gray-800">{title}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}
