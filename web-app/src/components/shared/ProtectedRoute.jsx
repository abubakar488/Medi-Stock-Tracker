import { Navigate } from 'react-router-dom';

export default function ProtectedRoute({ children, role }) {
  const token = localStorage.getItem('token');
  if (!token) {
    const redirect = role === 'admin' ? '/admin/login' : '/pharmacy/login';
    return <Navigate to={redirect} replace />;
  }
  return children;
}
