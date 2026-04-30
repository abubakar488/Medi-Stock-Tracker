import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import HomePage          from './pages/public/HomePage.jsx';
import AboutPage         from './pages/public/AboutPage.jsx';
import ContactPage       from './pages/public/ContactPage.jsx';
import AdminLogin        from './pages/auth/AdminLogin.jsx';
import PharmacyLogin     from './pages/auth/PharmacyLogin.jsx';
import RegisterPharmacy  from './pages/pharmacy/RegisterPharmacy.jsx';
import AdminDashboard    from './pages/admin/AdminDashboard.jsx';
import PharmacyDashboard from './pages/pharmacy/PharmacyDashboard.jsx';
import ProtectedRoute    from './components/shared/ProtectedRoute.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public pages */}
        <Route path="/"        element={<HomePage />} />
        <Route path="/about"   element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />

        {/* Auth routes */}
        <Route path="/admin/login"       element={<AdminLogin />} />
        <Route path="/pharmacy/login"    element={<PharmacyLogin />} />
        <Route path="/pharmacy/register" element={<RegisterPharmacy />} />
        <Route path="/login"             element={<Navigate to="/pharmacy/login" replace />} />

        {/* Protected routes */}
        <Route path="/admin/dashboard" element={
          <ProtectedRoute role="admin"><AdminDashboard /></ProtectedRoute>
        } />
        <Route path="/pharmacy/dashboard" element={
          <ProtectedRoute role="pharmacy"><PharmacyDashboard /></ProtectedRoute>
        } />

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
