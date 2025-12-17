
import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { IconClose } from './Icons';

export const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading: authLoading, isAuthorized, logout } = useAuth();
  const { homeConfig, isLoading: appLoading } = useApp();
  const location = useLocation();

  if (authLoading || appLoading) {
    return <div className="h-screen w-full flex items-center justify-center bg-neutral-900 text-white">Verifica permessi in corso...</div>;
  }

  // BYPASS: If Dev Mode is enabled in config, allow access
  if (homeConfig.isDevMode) {
      return <>{children}</>;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!isAuthorized) {
    return (
        <div className="h-screen w-full flex flex-col items-center justify-center bg-neutral-50 dark:bg-black p-6 text-center">
            <div className="w-16 h-16 bg-red-100 text-red-500 rounded-full flex items-center justify-center mb-6">
                <IconClose width={32} height={32} />
            </div>
            <h1 className="text-2xl font-bold text-neutral-900 dark:text-white mb-2">Accesso Negato</h1>
            <p className="text-neutral-500 mb-8 max-w-md">
                L'indirizzo email <b>{user.email}</b> non è autorizzato ad accedere al pannello di amministrazione.
            </p>
            <button onClick={() => logout()} className="px-6 py-2 bg-neutral-900 dark:bg-white text-white dark:text-black rounded-full font-bold">
                Esci
            </button>
        </div>
    );
  }

  return (
    <>
      {children}
    </>
  );
};
    