import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Photo, MenuItem } from '../../../types';
import { 
    IconSearch, IconTrash, IconTag, IconCheck, IconClose, IconCalendar, 
    IconMap, IconFilterOff, IconSortAZ, IconType, IconEye, IconEyeOff, 
    IconPlus, IconAlert, IconDownload 
} from '../../../components/Icons';
import { TagInput } from '../../../components/TagInput';
import { TagUtils } from '../../../utils/tagUtils';
import { StorageService } from '../../../services/storageService';
import { AdminPhotoCard } from '../../../components/admin/AdminPhotoCard';
import { EditPhotoModal } from '../../../components/admin/EditPhotoModal';

interface ImageSearchEngineTabProps {
    photos: Photo[];
    onEditPhoto: (photo: Photo) => Promise<void>;
    onDeletePhoto: (id: string) => Promise<void>;
    onOpenLightbox: (photo: Photo) => void;
    allAvailableTags: string[];
    onShowToast: (msg: string) => void;
    onShowConfirm: (title: string, msg: string, action: () => void) => void;
    menuItems: MenuItem[];
    onRefresh: () => Promise<void>;
}

type SortOption = 'dateDesc' | 'dateAsc' | 'titleAsc' | 'sizeDesc';
type VisibilityFilter = 'all' | 'visible' | 'hidden';

export const ImageSearchEngineTab: React.FC<ImageSearchEngineTabProps> = ({ 
    photos, 
    onEditPhoto, 
    onDeletePhoto, 
    onOpenLightbox,
    allAvailableTags,
    onShowToast,
    onShowConfirm,
    onRefresh
}) => {
    // --- STATE: FILTERS ---
    const [searchTerm, setSearchTerm] = useState('');
    const [filterTags, setFilterTags] = useState<string[]>([]);
    const [onlyGps, setOnlyGps] = useState(false);
    const [onlyOrphans, setOnlyOrphans] = useState(false); // Cerca foto senza tag
    const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [sortOption, setSortOption] = useState<SortOption>('dateDesc');
    
    // --- STATE: SELECTION & BULK ---
    const [selectedPhotos, setSelectedPhotos] = useState<Set<string>>(new Set());
    const [bulkTagInput, setBulkTagInput] = useState('');
    const [isBulkProcessing, setIsBulkProcessing] = useState(false);

    // --- STATE: EDITING ---
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [photoToEdit, setPhotoToEdit] = useState<Photo | null>(null);
    
    // --- STATE: PAGINATION ---
    const [visibleCount, setVisibleCount] = useState(30);
    
    // --- FILTERING LOGIC ---
    const filteredPhotos = useMemo(() => {
        let result = photos;

        // 1. Text Search (Title or Filename)
        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            result = result.filter(p => 
                (p.title && p.title.toLowerCase().includes(lower)) || 
                (p.originalFilename && p.originalFilename.toLowerCase().includes(lower))
            );
        }

        // 2. Visibility Filter
        if (visibilityFilter === 'visible') {
            result = result.filter(p => p.isVisible !== false);
        } else if (visibilityFilter === 'hidden') {
            result = result.filter(p => p.isVisible === false);
        }

        // 3. Orphans (No Tags)
        if (onlyOrphans) {
            result = result.filter(p => !p.tags || p.tags.length === 0);
        }

        // 4. Tags Filter (only if orphans is NOT selected)
        if (!onlyOrphans && filterTags.length > 0) {
            result = result.filter(p => 
                filterTags.every(t => p.tags.some(pt => pt.toLowerCase() === t.toLowerCase()))
            );
        }

        // 5. GPS Filter
        if (onlyGps) {
            result = result.filter(p => p.gps && p.gps.lat !== 0 && p.gps.lng !== 0);
        }

        // 6. Date Range Filter
        if (dateFrom || dateTo) {
            const from = dateFrom ? new Date(dateFrom).getTime() : 0;
            const to = dateTo ? new Date(dateTo).setHours(23, 59, 59, 999) : Infinity;
            
            result = result.filter(p => {
                const dateStr = p.shootDate || p.date;
                const time = dateStr ? new Date(dateStr).getTime() : p.createdAt;
                return time >= from && time <= to;
            });
        }

        // 7. Sorting
        return result.sort((a, b) => {
            const dateA = new Date(a.shootDate || a.date || 0).getTime();
            const dateB = new Date(b.shootDate || b.date || 0).getTime();
            
            switch (sortOption) {
                case 'dateDesc': return dateB - dateA;
                case 'dateAsc': return dateA - dateB;
                case 'titleAsc': return (a.title || '').localeCompare(b.title || '');
                case 'sizeDesc': return (b.sizeInBytes || 0) - (a.sizeInBytes || 0);
                default: return dateB - dateA;
            }
        });
    }, [photos, searchTerm, filterTags, onlyGps, onlyOrphans, visibilityFilter, dateFrom, dateTo, sortOption]);

    const visiblePhotos = filteredPhotos.slice(0, visibleCount);

    // --- HANDLERS ---

    const handleLoadMore = () => {
        setVisibleCount(prev => prev + 30);
    };

    const handleEditClick = (photo: Photo) => {
        setPhotoToEdit(photo);
        setIsEditModalOpen(true);
    };

    const handleSelectAll = () => {
        if (selectedPhotos.size === filteredPhotos.length) {
            setSelectedPhotos(new Set());
        } else {
            setSelectedPhotos(new Set(filteredPhotos.map(p => p.id)));
        }
    };

    const handleToggleSelection = (id: string, event?: React.MouseEvent) => {
        if (event) event.stopPropagation();
        const newSet = new Set(selectedPhotos);
        if (newSet.has(id)) newSet.delete(id);
        else newSet.add(id);
        setSelectedPhotos(newSet);
    };

    const handleClearFilters = () => {
        setSearchTerm('');
        setFilterTags([]);
        setOnlyGps(false);
        setOnlyOrphans(false);
        setVisibilityFilter('all');
        setDateFrom('');
        setDateTo('');
        setVisibleCount(30);
    };

    // --- BULK ACTIONS ---

    const handleBulkDelete = () => {
        onShowConfirm("Eliminazione Multipla", `Sei sicuro di voler eliminare ${selectedPhotos.size} foto selezionate? Questa azione è irreversibile.`, async () => {
            setIsBulkProcessing(true);
            try {
                const ids = Array.from(selectedPhotos);
                for (const id of ids) {
                    await onDeletePhoto(id);
                }
                setSelectedPhotos(new Set<string>());
                onShowToast(`${ids.length} foto eliminate con successo.`);
            } catch (error: any) {
                const msg = (error instanceof Error) ? error.message : String(error);
                onShowToast("Errore durante eliminazione: " + msg);
            } finally {
                setIsBulkProcessing(false);
            }
        });
    };

    const handleBulkAddTag = async () => {
        const tag = bulkTagInput.trim();
        if (!tag) return;

        setIsBulkProcessing(true);
        try {
            TagUtils.addDynamicTag(tag);
            const updates: { id: string, data: Partial<Photo> }[] = [];
            
            Array.from(selectedPhotos).forEach(id => {
                const photo = photos.find(p => p.id === id);
                if (photo && !photo.tags.includes(tag)) {
                    const newTags = TagUtils.validateAndNormalizeTags([...photo.tags, tag]);
                    updates.push({ id, data: { tags: newTags } });
                }
            });

            if (updates.length > 0) {
                await StorageService.bulkUpdatePhotos(updates);
                await onRefresh();
                onShowToast(`Tag "${tag}" aggiunto a ${updates.length} foto.`);
            } else {
                onShowToast("Nessuna foto necessitava di aggiornamento.");
            }
            setBulkTagInput('');
        } catch (error: any) {
            const msg = (error instanceof Error) ? error.message : String(error);
            onShowToast("Errore aggiunta tag: " + msg);
        } finally {
            setIsBulkProcessing(false);
        }
    };

    const handleBulkVisibility = async (isVisible: boolean) => {
        setIsBulkProcessing(true);
        try {
            await StorageService.bulkUpdateVisibility(Array.from(selectedPhotos), isVisible);
            await onRefresh();
            onShowToast(`Visibilità aggiornata per ${selectedPhotos.size} foto.`);
        } catch (error: any) {
            const msg = (error instanceof Error) ? error.message : String(error);
            onShowToast("Errore aggiornamento: " + msg);
        } finally {
            setIsBulkProcessing(false);
        }
    };

    return (
        <div className="animate-fade-in space-y-6">
            
            {/* 1. ADVANCED FILTER BAR */}
            <div className="glass-panel p-5 rounded-3xl border border-neutral-200 dark:border-white/5 space-y-4">
                
                {/* Top Row: Search, Tags, Visibility, Orphans */}
                <div className="flex flex-col lg:flex-row gap-4">
                    {/* Search */}
                    <div className="relative flex-[1.5]">
                        <IconSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
                        <input 
                            type="text" 
                            className="w-full glass-input pl-10 pr-4 py-2.5 rounded-xl text-sm" 
                            placeholder="Cerca titolo o file..." 
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    
                    {/* Tag Filter (Disabled if Orphans selected) */}
                    <div className={`flex-[2] transition-opacity ${onlyOrphans ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
                        <TagInput 
                            tags={filterTags}
                            onChange={setFilterTags}
                            suggestions={allAvailableTags}
                            placeholder="Filtra per tag..."
                        />
                    </div>

                    {/* Visibility Dropdown */}
                    <div className="flex-1 min-w-[140px]">
                        <div className="relative h-full">
                            <select 
                                value={visibilityFilter} 
                                onChange={(e) => setVisibilityFilter(e.target.value as VisibilityFilter)}
                                className="w-full h-full bg-neutral-100 dark:bg-white/5 border border-neutral-200 dark:border-white/10 rounded-xl px-3 py-2 text-sm font-bold outline-none cursor-pointer appearance-none"
                            >
                                <option value="all">👁️ Tutti</option>
                                <option value="visible">✅ Visibili</option>
                                <option value="hidden">⛔ Nascosti</option>
                            </select>
                            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-neutral-500">▼</div>
                        </div>
                    </div>
                </div>

                {/* Bottom Row: Date, GPS, Orphans, Sort, Reset */}
                <div className="flex flex-col lg:flex-row gap-4 items-center justify-between pt-2 border-t border-neutral-200 dark:border-white/5">
                    
                    <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
                        {/* Date Range */}
                        <div className="flex items-center gap-2 bg-neutral-100 dark:bg-white/5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-white/10">
                            <IconCalendar width={14} className="text-neutral-500" />
                            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="bg-transparent text-xs outline-none w-24 text-neutral-700 dark:text-neutral-300" />
                            <span className="text-neutral-400">-</span>
                            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="bg-transparent text-xs outline-none w-24 text-neutral-700 dark:text-neutral-300" />
                        </div>

                        {/* GPS Toggle */}
                        <button 
                            onClick={() => setOnlyGps(!onlyGps)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-all border ${onlyGps ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 border-green-200' : 'bg-neutral-100 dark:bg-white/5 text-neutral-500 border-transparent'}`}
                        >
                            <IconMap width={14} /> GPS
                        </button>

                        {/* Orphans Toggle */}
                        <button 
                            onClick={() => { setOnlyOrphans(!onlyOrphans); if(!onlyOrphans) setFilterTags([]); }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-all border ${onlyOrphans ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 border-orange-200' : 'bg-neutral-100 dark:bg-white/5 text-neutral-500 border-transparent'}`}
                            title="Trova foto senza tag"
                        >
                            <IconAlert width={14} /> Senza Tag
                        </button>
                    </div>

                    <div className="flex items-center gap-3 w-full lg:w-auto justify-between lg:justify-end">
                        {/* Sort Dropdown */}
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-neutral-400 uppercase hidden md:inline">Ordina:</span>
                            <select 
                                value={sortOption} 
                                onChange={(e) => setSortOption(e.target.value as SortOption)}
                                className="bg-neutral-100 dark:bg-white/5 border border-neutral-200 dark:border-white/10 rounded-lg px-2 py-1.5 text-xs font-bold outline-none"
                            >
                                <option value="dateDesc">Data (Recenti)</option>
                                <option value="dateAsc">Data (Vecchi)</option>
                                <option value="titleAsc">Titolo (A-Z)</option>
                                <option value="sizeDesc">Peso (Grandi)</option>
                            </select>
                        </div>

                        <div className="flex items-center gap-3 border-l border-neutral-300 dark:border-white/10 pl-3">
                            <span className="text-xs font-bold text-neutral-400">{filteredPhotos.length} FOTO</span>
                            {(searchTerm || filterTags.length > 0 || onlyGps || onlyOrphans || visibilityFilter !== 'all' || dateFrom || dateTo) && (
                                <button onClick={handleClearFilters} className="text-xs text-red-500 hover:underline flex items-center gap-1 font-bold">
                                    <IconFilterOff width={12} /> Reset
                                </button>
                            )}
                            <button 
                                onClick={handleSelectAll} 
                                className="px-3 py-1.5 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-lg text-xs font-bold hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors"
                            >
                                {selectedPhotos.size === filteredPhotos.length && filteredPhotos.length > 0 ? 'Deseleziona' : 'Seleziona Tutti'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* 2. BULK ACTION BAR (Sticky) */}
            <div className={`sticky top-20 z-30 transition-all duration-300 transform ${selectedPhotos.size > 0 ? 'translate-y-0 opacity-100' : '-translate-y-4 opacity-0 pointer-events-none h-0 overflow-hidden'}`}>
                <div className="bg-blue-600 text-white p-3 rounded-xl shadow-xl flex flex-col md:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="bg-white/20 p-2 rounded-lg font-bold text-sm min-w-[2.5rem] text-center">{selectedPhotos.size}</div>
                        <span className="text-sm font-medium">Selezionati</span>
                    </div>

                    <div className="flex items-center gap-2 flex-1 w-full md:w-auto">
                        <input 
                            type="text" 
                            value={bulkTagInput} 
                            onChange={(e) => setBulkTagInput(e.target.value)} 
                            placeholder="Aggiungi tag a selezione..." 
                            className="bg-white/10 border border-white/20 text-white placeholder-white/50 px-3 py-1.5 rounded-lg text-sm outline-none flex-1 focus:bg-white/20 transition-colors"
                            onKeyDown={(e) => e.key === 'Enter' && handleBulkAddTag()}
                        />
                        <button onClick={handleBulkAddTag} disabled={isBulkProcessing} className="p-2 bg-white text-blue-600 rounded-lg hover:bg-blue-50 font-bold text-xs shadow-sm" title="Aggiungi Tag">
                            <IconPlus width={16} height={16} />
                        </button>
                    </div>

                    <div className="flex items-center gap-2">
                        <button onClick={() => handleBulkVisibility(true)} disabled={isBulkProcessing} className="px-3 py-1.5 hover:bg-white/20 rounded-lg text-white flex items-center gap-1 text-xs font-bold" title="Rendi Visibili">
                            <IconEye width={14} /> Mostra
                        </button>
                        <button onClick={() => handleBulkVisibility(false)} disabled={isBulkProcessing} className="px-3 py-1.5 hover:bg-white/20 rounded-lg text-white flex items-center gap-1 text-xs font-bold" title="Nascondi">
                            <IconEyeOff width={14} /> Nascondi
                        </button>
                        <div className="w-px h-6 bg-white/20 mx-1"></div>
                        <button onClick={handleBulkDelete} disabled={isBulkProcessing} className="px-4 py-1.5 bg-red-500 hover:bg-red-400 text-white rounded-lg text-xs font-bold flex items-center gap-2 transition-colors shadow-sm">
                            <IconTrash width={14} /> Elimina
                        </button>
                        <button onClick={() => setSelectedPhotos(new Set())} className="ml-2 p-1.5 hover:bg-white/20 rounded-lg"><IconClose width={16}/></button>
                    </div>
                </div>
            </div>

            {/* 3. GRID */}
            {filteredPhotos.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                    {visiblePhotos.map(photo => (
                        <AdminPhotoCard 
                            key={photo.id}
                            photo={photo}
                            isSelected={selectedPhotos.has(photo.id)}
                            onToggleSelection={handleToggleSelection}
                            onEdit={onEditPhoto}
                            onDelete={onDeletePhoto}
                            onEditMeta={handleEditClick}
                        />
                    ))}
                </div>
            ) : (
                <div className="text-center py-20 text-neutral-400 bg-neutral-50 dark:bg-white/5 rounded-3xl border border-dashed border-neutral-200 dark:border-white/10">
                    <IconSearch className="mx-auto mb-3 opacity-50" width={48} height={48} />
                    <p className="text-lg font-bold">Nessun risultato</p>
                    <p className="text-sm">Prova a cambiare i filtri di ricerca.</p>
                </div>
            )}
            
            {/* 4. LOAD MORE */}
            {visiblePhotos.length < filteredPhotos.length && (
                <div className="flex justify-center mt-8 pb-8">
                    <button onClick={handleLoadMore} className="px-8 py-3 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-900 dark:text-white rounded-full font-bold transition-all shadow-sm hover:scale-105">
                        Carica Altri ({filteredPhotos.length - visiblePhotos.length} rimanenti)
                    </button>
                </div>
            )}

            {/* 5. EDIT MODAL */}
            {isEditModalOpen && photoToEdit && (
                <EditPhotoModal 
                    isOpen={isEditModalOpen}
                    photo={photoToEdit}
                    onClose={() => setIsEditModalOpen(false)}
                    onSave={async (p) => { await onEditPhoto(p); setIsEditModalOpen(false); }}
                    onDelete={onDeletePhoto}
                    allAvailableTags={allAvailableTags}
                    onShowToast={onShowToast}
                    onShowConfirm={onShowConfirm}
                />
            )}
        </div>
    );
};
