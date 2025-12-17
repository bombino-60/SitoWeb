
import React from 'react';
import { IconSortAZ } from '../../Icons';

interface HomeGridSettingsProps {
    gridColumns: number;
    setGridColumns: (cols: number) => void;
    categoryColumns: number;
    setCategoryColumns: (cols: number) => void;
    defaultSortOrder: 'asc' | 'desc';
    setDefaultSortOrder: (order: 'asc' | 'desc') => void;
}

export const HomeGridSettings: React.FC<HomeGridSettingsProps> = ({
    gridColumns,
    setGridColumns,
    categoryColumns,
    setCategoryColumns,
    defaultSortOrder,
    setDefaultSortOrder
}) => {
    return (
        <div className="p-6 bg-neutral-100 dark:bg-white/5 rounded-2xl border border-neutral-200 dark:border-white/5 mb-8">
            <h3 className="text-lg font-bold text-neutral-900 dark:text-white mb-4">Configurazione Griglie & Liste</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <div>
                    <div className="flex justify-between mb-2">
                        <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider">Colonne Foto (Desktop)</label>
                        <span className="text-xs font-bold bg-neutral-200 dark:bg-black/40 px-2 py-0.5 rounded">{gridColumns}</span>
                    </div>
                    <input 
                        type="range" 
                        min="2" 
                        max="6" 
                        value={gridColumns} 
                        onChange={(e) => setGridColumns(parseInt(e.target.value))} 
                        className="w-full h-2 bg-neutral-200 dark:bg-neutral-700 rounded-lg appearance-none cursor-pointer"
                    />
                </div>
                <div>
                    <div className="flex justify-between mb-2">
                        <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider">Colonne Categorie (Desktop)</label>
                        <span className="text-xs font-bold bg-neutral-200 dark:bg-black/40 px-2 py-0.5 rounded">{categoryColumns}</span>
                    </div>
                    <input 
                        type="range" 
                        min="2" 
                        max="6" 
                        value={categoryColumns} 
                        onChange={(e) => setCategoryColumns(parseInt(e.target.value))} 
                        className="w-full h-2 bg-neutral-200 dark:bg-neutral-700 rounded-lg appearance-none cursor-pointer"
                    />
                </div>
                <div>
                    <div className="flex justify-between mb-2">
                        <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider">Ordine Liste (Posizione)</label>
                    </div>
                    <div className="flex bg-white dark:bg-black/40 p-1 rounded-xl">
                         <button 
                            onClick={() => setDefaultSortOrder('desc')}
                            className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 ${defaultSortOrder === 'desc' ? 'bg-neutral-200 dark:bg-neutral-700 text-black dark:text-white shadow-sm' : 'text-neutral-500 hover:text-black dark:hover:text-white'}`}
                         >
                            <IconSortAZ className="rotate-180" width={14} height={14} /> Decrescente
                         </button>
                         <button 
                            onClick={() => setDefaultSortOrder('asc')}
                            className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 ${defaultSortOrder === 'asc' ? 'bg-neutral-200 dark:bg-neutral-700 text-black dark:text-white shadow-sm' : 'text-neutral-500 hover:text-black dark:hover:text-white'}`}
                         >
                            <IconSortAZ width={14} height={14} /> Crescente
                         </button>
                    </div>
                    <p className="text-[10px] text-neutral-400 mt-2">Decrescente = Posizione più alta prima (9, 8, 7...). Crescente = 1, 2, 3...</p>
                </div>
            </div>
        </div>
    );
};