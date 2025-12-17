import React, { useState, useMemo, useEffect } from 'react';
import { TagMeta } from '../../../types';
import { IconList, IconSearch, IconSortAZ, IconEdit, IconTrash, IconClose, IconCheck, IconPlus, IconRefresh, IconType, IconFilter } from '../../../components/Icons';
import { TagUtils } from '../../../utils/tagUtils';
import { StorageService } from '../../../services/storageService';

interface TagsTabProps {
    sortedTags: TagMeta[];
    onRefreshData: () => Promise<void>;
    onShowToast: (msg: string) => void;
    onShowConfirm: (title: string, msg: string, action: () => void) => void;
}

export const TagsTab: React.FC<TagsTabProps> = ({ 
    sortedTags, 
    onRefreshData, 
    onShowToast, 
    onShowConfirm 
}) => {
    // State
    const [search, setSearch] = useState('');
    const [sort, setSort] = useState<'alpha' | 'count'>('count');
    const [filter, setFilter] = useState<'all' | 'used' | 'unused'>('all');
    const [newTag, setNewTag] = useState('');
    
    // Editing State
    const [editingTagId, setEditingTagId] = useState<string | null>(null);
    const [editValue, setEditValue] = useState('');

    // Duplicate Analysis State
    const [duplicates, setDuplicates] = useState<{ normalized: string, variants: string[] }[]>([]);
    const [isCheckingDuplicates, setIsCheckingDuplicates] = useState(false);
    
    // Rebuild State
    const [isRebuilding, setIsRebuilding] = useState(false);

    // --- HANDLERS ---

    const handleAddTag = async () => {
        if (!newTag.trim()) return;
        try {
            await StorageService.addTag(newTag.trim());
            TagUtils.addDynamicTag(newTag.trim());
            setNewTag('');
            await onRefreshData();
            onShowToast("Tag aggiunto con successo.");
        } catch (e: any) {
            onShowToast("Errore: " + e.message);
        }
    };

    const startEditing = (tag: string) => {
        setEditingTagId(tag);
        setEditValue(tag);
    };

    const saveEditing = async () => {
        if (editingTagId && editValue && editValue !== editingTagId) {
            onShowConfirm("Rinomina Tag", `Vuoi rinominare il tag "${editingTagId}" in "${editValue}"? Tutte le foto verranno aggiornate.`, async () => {
                try {
                    await StorageService.renameTag(editingTagId, editValue);
                    TagUtils.removeTag(editingTagId);
                    TagUtils.addDynamicTag(editValue);
                    setEditingTagId(null);
                    await onRefreshData();
                    onShowToast("Tag rinominato.");
                } catch (e: any) {
                    onShowToast("Errore: " + e.message);
                }
            });
        } else {
            setEditingTagId(null);
        }
    };

    const handleDeleteTagOnly = (tag: string) => {
        onShowConfirm("Elimina Tag", `Rimuovere il tag "${tag}" dal sistema? Le foto non verranno cancellate, perderanno solo questo tag.`, async () => {
            try {
                await StorageService.deleteTag(tag);
                TagUtils.removeTag(tag);
                await onRefreshData();
                onShowToast("Tag eliminato.");
            } catch (e: any) {
                onShowToast("Errore: " + e.message);
            }
        });
    };

    const handleDeleteTagAndPhotos = (tag: string) => {
        onShowConfirm("Elimina Foto e Tag", `ATTENZIONE: Stai per eliminare TUTTE le foto che hanno il tag "${tag}". Questa operazione è irreversibile. Procedere?`, async () => {
            try {
                await StorageService.deletePhotosByTag(tag);
                await onRefreshData();
                onShowToast("Foto e tag eliminati.");
            } catch (e: any) {
                onShowToast("Errore: " + e.message);
            }
        });
    };

    const checkDuplicates = async () => {
        setIsCheckingDuplicates(true);
        try {
            const results = await StorageService.findCaseInsensitiveDuplicates();
            setDuplicates(results);
            if (results.length === 0) {
                onShowToast("Ottimo! Nessun duplicato (maiuscole/minuscole) trovato.");
            }
        } catch (e) {
            console.error(e);
        } finally {
            setIsCheckingDuplicates(false);
        }
    };

    const handleMergeDuplicates = async (keepTag: string, variants: string[]) => {
        onShowConfirm("Unisci Tag", `Vuoi unire le varianti ${variants.join(', ')} in "${keepTag}"?`, async () => {
            try {
                const tagsToRemove = variants.filter(t => t !== keepTag);
                for (const oldTag of tagsToRemove) {
                    await StorageService.renameTag(oldTag, keepTag);
                }
                setDuplicates(prev => prev.filter(d => !d.variants.includes(keepTag)));
                await onRefreshData();
                onShowToast("Tag unificati con successo.");
            } catch (e: any) {
                onShowToast("Errore unione: " + e.message);
            }
        });
    };

    const handleRebuildTags = async () => {
        onShowConfirm(
            "Ricostruisci Elenco Tag", 
            "Questa operazione scansionerà tutte le foto nel database, ricalcolerà i conteggi dei tag e rimuoverà dall'elenco i tag non utilizzati da nessuna foto.\n\nProcedere?",
            async () => {
                setIsRebuilding(true);
                try {
                    const result = await StorageService.rebuildTagsFromPhotos();
                    await onRefreshData();
                    onShowToast(`Operazione completata. Totale tag: ${result.totalTags}. Rimossi: ${result.removed}.`);
                } catch (e: any) {
                    onShowToast("Errore: " + e.message);
                } finally {
                    setIsRebuilding(false);
                }
            }
        );
    };

    // --- FILTERING ---
    const filteredTags = useMemo(() => {
        let result = [...sortedTags];
        
        if (search) {
            const lowerSearch = search.toLowerCase();
            result = result.filter(t => t.id.toLowerCase().includes(lowerSearch));
        }
        
        if (filter === 'used') {
            result = result.filter(t => t.count > 0);
        } else if (filter === 'unused') {
            result = result.filter(t => t.count === 0);
        }

        result.sort((a, b) => {
            if (sort === 'alpha') {
                return a.id.localeCompare(b.id, undefined, { sensitivity: 'base' });
            } else {
                if (a.count > 0 && b.count === 0) return -1;
                if (a.count === 0 && b.count > 0) return 1;
                return b.count - a.count;
            }
        });
        return result;
    }, [sortedTags, search, sort, filter]);

    return (
        <div className="animate-fade-in space-y-6">
            
            {/* Header & Controls */}
            <div className="glass-panel p-6 rounded-3xl border border-neutral-200 dark:border-white/5 flex flex-col gap-6">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <h2 className="text-2xl font-bold flex items-center gap-3">
                            <IconList /> Gestione Tag
                            <span className="text-sm font-normal text-neutral-500 bg-neutral-100 dark:bg-white/10 px-2 py-1 rounded-lg">{sortedTags.length}</span>
                        </h2>
                        <p className="text-neutral-500 text-sm mt-1">Crea, modifica, unifica ed elimina i tag del sistema.</p>
                    </div>
                    <div className="flex items-center gap-2">
                         <button onClick={handleRebuildTags} disabled={isRebuilding} className="px-4 py-2 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl text-sm font-bold hover:bg-blue-200 dark:hover:bg-blue-900/50 transition-colors flex items-center gap-2">
                            <IconRefresh width={16} height={16} className={isRebuilding ? 'animate-spin' : ''} /> {isRebuilding ? 'Ricostruzione...' : 'Ricostruisci Elenco'}
                         </button>
                         <button onClick={checkDuplicates} disabled={isCheckingDuplicates} className="px-4 py-2 bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 rounded-xl text-sm font-bold hover:bg-purple-200 dark:hover:bg-purple-900/50 transition-colors flex items-center gap-2">
                            <IconType width={16} height={16} className={isCheckingDuplicates ? 'animate-spin' : ''} /> {isCheckingDuplicates ? 'Analisi...' : 'Verifica Duplicati'}
                         </button>
                    </div>
                </div>

                <div className="flex flex-col md:flex-row gap-4">
                     {/* Add Tag */}
                     <div className="flex-1 flex items-center gap-2 bg-neutral-50 dark:bg-black/20 p-2 rounded-xl border border-neutral-200 dark:border-white/5">
                         <input 
                             type="text" 
                             value={newTag}
                             onChange={(e) => setNewTag(e.target.value)}
                             placeholder="Nuovo tag..."
                             className="flex-1 bg-transparent px-3 py-2 text-sm outline-none"
                             onKeyDown={(e) => e.key === 'Enter' && handleAddTag()}
                         />
                         <button onClick={handleAddTag} className="px-4 py-2 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-500 shadow-md transition-all">
                             <IconPlus width={16} height={16} />
                         </button>
                     </div>

                     {/* Search & Sort */}
                     <div className="flex-1 flex items-center gap-2">
                        <div className="relative flex-1">
                            <IconSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" width={16} height={16} />
                            <input 
                                type="text" 
                                placeholder="Cerca..." 
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="w-full glass-input pl-10 pr-4 py-3 rounded-xl text-sm"
                            />
                        </div>
                        
                        <div className="flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl shrink-0">
                            <button onClick={() => setSort('alpha')} className={`p-2 rounded-lg transition-colors ${sort === 'alpha' ? 'bg-white dark:bg-neutral-600 shadow' : 'text-neutral-400'}`} title="Alfabetico"><IconSortAZ width={18} height={18}/></button>
                            <button onClick={() => setSort('count')} className={`p-2 rounded-lg transition-colors ${sort === 'count' ? 'bg-white dark:bg-neutral-600 shadow' : 'text-neutral-400'}`} title="Per Frequenza"><IconList width={18} height={18}/></button>
                        </div>

                        <div className="flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl shrink-0">
                            <button onClick={() => setFilter('all')} className={`px-3 py-2 rounded-lg text-xs font-bold transition-colors ${filter === 'all' ? 'bg-white dark:bg-neutral-600 shadow' : 'text-neutral-400'}`}>Tutti</button>
                            <button onClick={() => setFilter('used')} className={`px-3 py-2 rounded-lg text-xs font-bold transition-colors ${filter === 'used' ? 'bg-white dark:bg-neutral-600 shadow' : 'text-neutral-400'}`}>Usati</button>
                            <button onClick={() => setFilter('unused')} className={`px-3 py-2 rounded-lg text-xs font-bold transition-colors ${filter === 'unused' ? 'bg-white dark:bg-neutral-600 shadow' : 'text-neutral-400'}`}>Vuoti</button>
                        </div>
                     </div>
                </div>
            </div>

            {/* Duplicates Section */}
            {duplicates.length > 0 && (
                <div className="bg-purple-50 dark:bg-purple-900/10 border border-purple-100 dark:border-purple-900/30 rounded-3xl p-6">
                    <h3 className="text-lg font-bold text-purple-800 dark:text-purple-300 mb-4 flex items-center gap-2">
                        <IconType /> Conflitti Rilevati ({duplicates.length})
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {duplicates.map((group) => (
                            <div key={group.normalized} className="bg-white dark:bg-neutral-900 p-4 rounded-xl border border-neutral-200 dark:border-white/10 flex flex-col gap-3">
                                <div className="flex flex-wrap gap-2">
                                    {group.variants.map(v => (
                                        <span key={v} className="bg-neutral-100 dark:bg-neutral-800 px-2 py-1 rounded text-sm font-mono">{v}</span>
                                    ))}
                                </div>
                                <div className="flex items-center gap-2 mt-auto pt-2 border-t border-neutral-100 dark:border-white/5">
                                    <span className="text-xs font-bold text-neutral-500">Unisci in:</span>
                                    <select 
                                        className="flex-1 bg-neutral-100 dark:bg-black/20 border-none rounded-lg text-xs py-1 px-2 outline-none cursor-pointer"
                                        onChange={(e) => handleMergeDuplicates(e.target.value, group.variants)}
                                        defaultValue=""
                                    >
                                        <option value="" disabled>Seleziona...</option>
                                        {group.variants.map(v => <option key={v} value={v}>{v}</option>)}
                                    </select>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Tags List Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {filteredTags.map(tag => (
                    <div key={tag.id} className="group flex items-center justify-between bg-white dark:bg-[#1c1c1e] p-3 rounded-xl border border-neutral-200 dark:border-white/5 hover:border-blue-300 dark:hover:border-blue-700 transition-all shadow-sm hover:shadow-md">
                        
                        {editingTagId === tag.id ? (
                            <div className="flex-1 flex items-center gap-2">
                                <input 
                                    type="text" 
                                    value={editValue}
                                    onChange={(e) => setEditValue(e.target.value)}
                                    className="flex-1 glass-input px-2 py-1 rounded-lg text-sm"
                                    autoFocus
                                    onKeyDown={(e) => e.key === 'Enter' && saveEditing()}
                                />
                                <button onClick={saveEditing} className="p-1 text-green-600 hover:bg-green-100 rounded"><IconCheck width={14} height={14}/></button>
                                <button onClick={() => setEditingTagId(null)} className="p-1 text-neutral-400 hover:bg-neutral-100 rounded"><IconClose width={14} height={14}/></button>
                            </div>
                        ) : (
                            <div className="flex items-center gap-2 flex-1 min-w-0">
                                <div className="flex flex-col min-w-0">
                                    <span className="font-bold text-sm text-neutral-800 dark:text-neutral-200 truncate" title={tag.id}>{tag.id}</span>
                                </div>
                                {tag.count > 0 && <span className="bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 text-[10px] font-bold px-1.5 py-0.5 rounded">{tag.count}</span>}
                            </div>
                        )}

                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onClick={() => startEditing(tag.id)} className="p-1.5 text-neutral-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg" title="Rinomina"><IconEdit width={14} height={14} /></button>
                            <button onClick={() => handleDeleteTagOnly(tag.id)} className="p-1.5 text-neutral-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-900/20 rounded-lg" title="Rimuovi Tag (Mantieni Foto)"><IconTrash width={14} height={14} /></button>
                            <button onClick={() => handleDeleteTagAndPhotos(tag.id)} className="p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg" title="Elimina Foto collegate"><IconClose width={14} height={14} /></button>
                        </div>
                    </div>
                ))}
            </div>
            
            {filteredTags.length === 0 && (
                <div className="text-center py-20 text-neutral-400 bg-neutral-50 dark:bg-white/5 rounded-3xl border border-dashed border-neutral-200 dark:border-white/10">
                    <IconFilter className="mx-auto mb-3 opacity-50" width={32} height={32} />
                    <p>Nessun tag trovato con i filtri correnti.</p>
                </div>
            )}
        </div>
    );
};