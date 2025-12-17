
import React, { useState, useEffect } from 'react';
import { IconCheck, IconClose, IconSettings, IconLock } from './Icons';

interface ConsentSettings {
    necessary: boolean;
    analytics: boolean;
    marketing: boolean;
}

export const CookieConsent: React.FC = () => {
    const [isVisible, setIsVisible] = useState(false);
    const [showDetails, setShowDetails] = useState(false);
    
    const [settings, setSettings] = useState<ConsentSettings>({
        necessary: true, // Always true and disabled
        analytics: false,
        marketing: false
    });

    useEffect(() => {
        const saved = localStorage.getItem('cookie_consent');
        if (!saved) {
            const timer = setTimeout(() => setIsVisible(true), 500);
            return () => clearTimeout(timer);
        } else {
            const parsed = JSON.parse(saved);
            setSettings(parsed);
        }
    }, []);

    useEffect(() => {
        if (isVisible) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
        return () => { document.body.style.overflow = ''; };
    }, [isVisible]);

    const savePreferences = (newSettings: ConsentSettings) => {
        localStorage.setItem('cookie_consent', JSON.stringify(newSettings));
        setIsVisible(false);
        setShowDetails(false);
    };

    const handleAcceptAll = () => {
        const allGranted = { necessary: true, analytics: true, marketing: true };
        setSettings(allGranted);
        savePreferences(allGranted);
    };

    const handleRejectAll = () => {
        const allDenied = { necessary: true, analytics: false, marketing: false };
        setSettings(allDenied);
        savePreferences(allDenied);
    };

    const handleSaveSelection = () => {
        savePreferences(settings);
    };

    if (!isVisible) return (
        <button 
            onClick={() => { setIsVisible(true); setShowDetails(true); }}
            className="fixed bottom-4 left-4 z-40 p-2 bg-white/10 hover:bg-white/20 backdrop-blur-md rounded-full text-neutral-500 hover:text-black dark:hover:text-white transition-colors"
            title="Preferenze Cookie"
        >
            <IconLock width={16} height={16} />
        </button>
    );

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in">
            <div className="bg-white dark:bg-[#121212] border border-neutral-200 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden relative">
                
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none"></div>

                {!showDetails ? (
                    <div className="p-8 flex flex-col gap-6 text-center">
                        <div className="w-16 h-16 bg-neutral-100 dark:bg-white/5 rounded-full flex items-center justify-center mx-auto text-neutral-900 dark:text-white">
                            <IconLock width={32} height={32} />
                        </div>
                        
                        <div>
                            <h3 className="text-2xl font-bold text-neutral-900 dark:text-white mb-3">La tua privacy è importante</h3>
                            <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                                Questo sito utilizza cookie tecnici per funzionare correttamente.
                            </p>
                        </div>

                        <div className="flex flex-col gap-3 w-full">
                            <button 
                                onClick={handleAcceptAll} 
                                className="w-full py-3.5 text-sm font-bold bg-neutral-900 dark:bg-white text-white dark:text-black hover:opacity-90 rounded-xl shadow-lg transition-all"
                            >
                                Accetta Tutti
                            </button>
                            
                            <div className="flex gap-3">
                                <button 
                                    onClick={handleRejectAll} 
                                    className="flex-1 py-3 text-sm font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-xl transition-colors"
                                >
                                    Rifiuta
                                </button>
                                <button 
                                    onClick={() => setShowDetails(true)} 
                                    className="flex-1 py-3 text-sm font-bold border border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-white/5 rounded-xl transition-colors flex items-center justify-center gap-2"
                                >
                                    <IconSettings width={16} height={16} /> Personalizza
                                </button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col max-h-[85vh]">
                        <div className="p-6 border-b border-neutral-200 dark:border-white/10 flex justify-between items-center bg-white/50 dark:bg-black/20 backdrop-blur-md">
                            <h3 className="text-lg font-bold text-neutral-900 dark:text-white">Preferenze Cookie</h3>
                            <button onClick={() => setShowDetails(false)} className="p-2 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-full transition-colors">
                                <IconClose />
                            </button>
                        </div>

                        <div className="p-6 space-y-4 overflow-y-auto custom-scrollbar bg-neutral-50 dark:bg-black/20 flex-1">
                            <div className="flex items-start justify-between p-4 bg-white dark:bg-neutral-800 rounded-2xl border border-neutral-200 dark:border-white/5 shadow-sm">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="font-bold text-neutral-900 dark:text-white">Necessari</span>
                                        <span className="text-[10px] uppercase bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 px-2 py-0.5 rounded font-bold">Sempre attivi</span>
                                    </div>
                                    <p className="text-xs text-neutral-500 leading-snug">Cookie essenziali per l'autenticazione, la sicurezza e il salvataggio di queste preferenze.</p>
                                </div>
                                <div className="text-green-500 pt-1">
                                    <IconCheck />
                                </div>
                            </div>
                        </div>

                        <div className="p-6 border-t border-neutral-200 dark:border-white/10 bg-white dark:bg-[#121212] flex gap-3">
                            <button 
                                onClick={handleRejectAll} 
                                className="flex-1 py-3 text-sm font-bold text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-xl transition-colors"
                            >
                                Rifiuta Tutto
                            </button>
                            <button 
                                onClick={handleSaveSelection} 
                                className="flex-1 py-3 text-sm font-bold bg-neutral-900 dark:bg-white text-white dark:text-black rounded-xl shadow-lg hover:opacity-90 transition-all"
                            >
                                Salva Scelte
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
