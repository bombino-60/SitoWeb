
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { IconClose, IconArrowLeft } from '../components/Icons';

export const Login: React.FC = () => {
  const { login, user, requiresPasswordChange, updatePassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  
  const from = (location.state as any)?.from?.pathname || "/admin";

  // Login State
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  // Change Password State
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Se loggato e non deve cambiare password, redirect
  if (user && !requiresPasswordChange) {
      // In v6, navigating inside render is generally not recommended but we can use useEffect or just return null and effect does it.
      // However, to keep it simple and safe:
      React.useEffect(() => {
         navigate(from, { replace: true });
      }, [navigate, from]);
      return null;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsBusy(true);
    try {
      await login(username, password);
      // Navigation happens automatically via effect/render check
    } catch (err: any) {
      setError(err.message || 'Login fallito');
    } finally {
      setIsBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
      e.preventDefault();
      if (newPassword.length < 6) {
          setError("La password deve essere di almeno 6 caratteri.");
          return;
      }
      if (newPassword !== confirmPassword) {
          setError("Le password non coincidono.");
          return;
      }
      
      setError('');
      setIsBusy(true);
      try {
          await updatePassword(newPassword);
          // Redirect handled by component re-render
      } catch (err: any) {
          setError(err.message);
      } finally {
          setIsBusy(false);
      }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-black p-4 transition-colors duration-300">
      <div className="glass-panel p-8 md:p-12 rounded-3xl max-w-md w-full border border-neutral-200 dark:border-white/10 text-center shadow-2xl relative overflow-hidden">
          
          {/* Background Beam Effect */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-1 bg-gradient-to-r from-transparent via-blue-500 to-transparent opacity-50" />

          {requiresPasswordChange ? (
              // --- CHANGE PASSWORD FORM ---
              <form onSubmit={handleChangePassword} className="animate-fade-in">
                  <div className="w-16 h-16 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center mx-auto mb-6">
                      <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>
                  </div>
                  <h1 className="text-2xl font-bold text-neutral-900 dark:text-white mb-2">Primo Accesso</h1>
                  <p className="text-neutral-500 dark:text-neutral-400 mb-8 text-sm">
                      Per sicurezza, devi impostare una nuova password personale prima di continuare.
                  </p>

                  <div className="space-y-4 text-left mb-8">
                      <div>
                          <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-1">Nuova Password</label>
                          <input 
                              type="password" 
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              className="w-full glass-input px-4 py-3 rounded-xl outline-none focus:border-blue-500 transition-colors"
                              placeholder="Minimo 6 caratteri"
                              autoFocus
                          />
                      </div>
                      <div>
                          <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-1">Conferma Password</label>
                          <input 
                              type="password" 
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              className="w-full glass-input px-4 py-3 rounded-xl outline-none focus:border-blue-500 transition-colors"
                              placeholder="Ripeti password"
                          />
                      </div>
                  </div>

                  {error && (
                      <div className="mb-6 p-3 bg-red-100 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-sm rounded-xl font-medium flex items-center gap-2">
                          <IconClose width={16} height={16} /> {error}
                      </div>
                  )}

                  <button 
                    type="submit"
                    disabled={isBusy}
                    className="w-full py-3.5 bg-blue-600 hover:bg-blue-500 text-white rounded-full font-bold shadow-lg shadow-blue-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-wait"
                  >
                     {isBusy ? 'Aggiornamento...' : 'Imposta Password'}
                  </button>
              </form>
          ) : (
              // --- LOGIN FORM ---
              <div className="animate-fade-in">
                  <form onSubmit={handleLogin}>
                      <h1 className="text-3xl font-bold text-neutral-900 dark:text-white mb-2">Backoffice</h1>
                      <p className="text-neutral-500 dark:text-neutral-400 mb-8">Accedi per gestire il portfolio.</p>
                      
                      <div className="space-y-4 text-left mb-8">
                          <div>
                              <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-1">Email</label>
                              <input 
                                  type="text" 
                                  value={username}
                                  onChange={(e) => setUsername(e.target.value)}
                                  className="w-full glass-input px-4 py-3 rounded-xl outline-none focus:border-blue-500 transition-colors"
                                  placeholder="es. claudio.bombacci@gmail.com"
                                  autoFocus
                              />
                          </div>
                          <div>
                              <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-1">Password</label>
                              <input 
                                  type="password" 
                                  value={password}
                                  onChange={(e) => setPassword(e.target.value)}
                                  className="w-full glass-input px-4 py-3 rounded-xl outline-none focus:border-blue-500 transition-colors"
                                  placeholder="••••••••"
                              />
                          </div>
                      </div>

                      {error && (
                          <div className="mb-6 p-3 bg-red-100 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-sm rounded-xl font-medium flex items-center gap-2">
                              <IconClose width={16} height={16} /> {error}
                          </div>
                      )}
                      
                      <button 
                        type="submit"
                        disabled={isBusy}
                        className="w-full py-3.5 bg-black dark:bg-white text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-full font-bold shadow-lg transition-all flex items-center justify-center gap-3 disabled:opacity-70"
                      >
                         {isBusy ? 'Verifica...' : 'Accedi'}
                      </button>
                      
                      <p className="mt-6 text-xs text-neutral-400">
                         
                      </p>
                  </form>

                  <div className="mt-8 pt-6 border-t border-neutral-200 dark:border-white/10">
                      <Link to="/" className="inline-flex items-center gap-2 px-6 py-2 border-2 border-neutral-200 dark:border-neutral-800 hover:border-blue-500 dark:hover:border-blue-500 rounded-xl text-xs font-bold text-neutral-500 hover:text-blue-600 dark:text-neutral-400 dark:hover:text-blue-400 transition-all uppercase tracking-widest">
                          <IconArrowLeft width={14} height={14} /> Torna alla Home
                      </Link>
                  </div>
              </div>
          )}
      </div>
    </div>
  );
};
