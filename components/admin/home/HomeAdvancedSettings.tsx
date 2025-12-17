
import React from 'react';
import { IconServer, IconLink } from '../../Icons';

interface HomeAdvancedSettingsProps {
    isDevMode: boolean;
    setIsDevMode: (val: boolean) => void;
    enableUrlRewrite: boolean;
    setEnableUrlRewrite: (val: boolean) => void;
}

export const HomeAdvancedSettings: React.FC<HomeAdvancedSettingsProps> = ({
    isDevMode,
    setIsDevMode,
    enableUrlRewrite,
    setEnableUrlRewrite
}) => {
    return (
        <div className="p-6 bg-neutral-100 dark:bg-white/5 rounded-2xl border border-neutral-200 dark:border-white/5 mb-8">
            <h3 className="text-lg font-bold text-neutral-900 dark:text-white mb-4 flex items-center gap-2">
                <IconServer width={20} /> Opzioni Avanzate & Sviluppo
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="flex items-center justify-between bg-white dark:bg-black/40 p-4 rounded-xl border border-neutral-200 dark:border-white/10">
                    <div>
                        <span className="block text-sm font-bold text-neutral-900 dark:text-white mb-1">Modalità Sviluppatore</span>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-snug">Se attivo, effettua il login automatico come admin all'avvio dell'app.</p>
                    </div>
                    <div 
                        className={`w-12 h-7 rounded-full p-1 cursor-pointer transition-colors ${isDevMode ? 'bg-green-500' : 'bg-neutral-300 dark:bg-neutral-700'}`}
                        onClick={() => setIsDevMode(!isDevMode)}
                    >
                        <div className={`w-5 h-5 bg-white rounded-full shadow-md transition-transform ${isDevMode ? 'translate-x-5' : ''}`} />
                    </div>
                </div>

                <div className="flex items-center justify-between bg-white dark:bg-black/40 p-4 rounded-xl border border-neutral-200 dark:border-white/10">
                    <div>
                        <span className="block text-sm font-bold text-neutral-900 dark:text-white mb-1 flex items-center gap-1"><IconLink width={14} /> URL Rewrite (Clean URL)</span>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-snug">Attiva BrowserRouter (es. /tag/mare). Richiede config server. Disattivare se si verificano errori 404.</p>
                    </div>
                    <div 
                        className={`w-12 h-7 rounded-full p-1 cursor-pointer transition-colors ${enableUrlRewrite ? 'bg-blue-600' : 'bg-neutral-300 dark:bg-neutral-700'}`}
                        onClick={() => setEnableUrlRewrite(!enableUrlRewrite)}
                    >
                        <div className={`w-5 h-5 bg-white rounded-full shadow-md transition-transform ${enableUrlRewrite ? 'translate-x-5' : ''}`} />
                    </div>
                </div>
            </div>
        </div>
    );
};
