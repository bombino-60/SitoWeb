import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { IconClose, IconUser } from './Icons';

interface LoginModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, onClose }) => {
    const { login } = useAuth();
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isBusy, setIsBusy] = useState(false);

    if (!isOpen) return null;

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsBusy(true);
        try {
            await login(username, password);
            onClose();
        } catch (err: any) {
            setError(err.message || 'Login fallito');
        } finally {
            setIsBusy(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in" onClick={onClose}>
            <div 
                className="bg-white dark:bg-neutral-900 w-full max-w-sm rounded-3xl shadow-2xl p-8 border border-neutral-200 dark:border-white/10 relative overflow-hidden" 
                onClick={e => e.stopPropagation()}
            >
                {/* Decorative Elements */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
                <div className="absolute bottom-0 left-0 w-32 h-32 bg-purple-500/10 rounded-full blur-3xl translate-y-1/2 -translate-x-1/2"></div>

                <div className="relative z-10">
                    <div className="flex justify-between items-center mb-6">
                        <h2 className="text-2xl font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                            <IconUser className="text-blue-500" /> Accedi
                        </h2>
                        <button onClick={onClose} className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors">
                            <IconClose />
                        </button>
                    </div>

                    <form onSubmit={handleLogin} className="space-y-4">
                        <div>
                            <input 
                                type="text" 
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                className="w-full bg-neutral-50 dark:bg-black/40 border border-neutral-200 dark:border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                                placeholder="Email o Username"
                                autoFocus
                            />
                        </div>
                        <div>
                            <input 
                                type="password" 
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full bg-neutral-50 dark:bg-black/40 border border-neutral-200 dark:border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500 transition-colors"
                                placeholder="Password"
                            />
                        </div>

                        {error && (
                            <div className="text-xs text-red-500 bg-red-50 dark:bg-red-900/10 p-2 rounded-lg font-medium">
                                {error}
                            </div>
                        )}

                        <button 
                            type="submit" 
                            disabled={isBusy}
                            className="w-full py-3 bg-black dark:bg-white text-white dark:text-black rounded-xl font-bold hover:opacity-90 transition-opacity disabled:opacity-50"
                        >
                            {isBusy ? 'Verifica...' : 'Entra'}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};