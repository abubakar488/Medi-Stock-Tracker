import { useState, useEffect } from 'react';

export function useAuth(requiredRole) {
  const [auth, setAuth] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const user  = JSON.parse(localStorage.getItem('user')     || 'null');
    const pharm = JSON.parse(localStorage.getItem('pharmacy') || 'null');

    if (!token) { setLoading(false); return; }

    if (requiredRole === 'admin'    && user?.role === 'admin')    setAuth(user);
    if (requiredRole === 'pharmacy' && pharm)                     setAuth(pharm);
    if (!requiredRole && (user || pharm))                         setAuth(user || pharm);

    setLoading(false);
  }, [requiredRole]);

  const logout = () => { localStorage.clear(); window.location.href = '/login'; };

  return { auth, loading, logout };
}
