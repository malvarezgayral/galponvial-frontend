import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAppStore } from '@/app/stores/appStore';
import { useAdminPermissions } from '@/features/usuarios/hooks/useAdminPermissions';

interface GestionProtectedRouteProps {
  children: React.ReactNode;
}

/**
 * Ruta de Gestión: solo superadmin o admin con gestion:read (sin comodín).
 * Sin sesión va a /login; sin permiso, a Inicio.
 */
const GestionProtectedRoute: React.FC<GestionProtectedRouteProps> = ({ children }) => {
  const { user } = useAppStore();
  const { canAccessGestion } = useAdminPermissions();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!canAccessGestion()) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

export default GestionProtectedRoute;
