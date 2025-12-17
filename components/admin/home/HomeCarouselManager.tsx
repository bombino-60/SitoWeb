
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Photo } from '../../../types';
import { IconImage, IconTrash, IconFolderOpen, IconCheck, IconLayoutTop, IconAlert } from '../../Icons';

interface HomeCarouselManagerProps {
    selectedIds: string[];
    allPhotos: Photo[];
    allTags: string[];
    onUpdateSelection: (ids: string[]) => void;
    onOpenCoverSelector: () => void;
}

export const HomeCarouselManager: React.FC<HomeCarouselManagerProps> = ({
    selectedIds,
    allPhotos,
    allTags,
    onUpdateSelection,
    onOpenCoverSelector
}) => {
    const [adminTagFilter, setAdminTagFilter] = useState<string | null>(null);
    const [visibleCount, setVisibleCount] = useState(24);
    const [draggedCarouselId, setDraggedCarouselId] = useState<string | null>(null);
    const loadMoreRef = useRef<HTMLDivElement>(null);
    
    // Track broken images
    const [brokenImages, setBrokenImages] = useState<Set<string>>(new Set());

    // Resolve selected items to Photo objects or placeholders
    const selectedCarouselItems = useMemo(() => {
        return selectedIds.map(id => {
            const found = allPhotos.find(p => p.id === id);
            if (found) return found;
            
            // Handle external/custom covers
            // Enhanced check: includes slash (path), starts with protocol, or is long (likely token/url)
            if (id.includes('/') || id.startsWith('http') || id.startsWith('data:') || id.length > 40) {
                 return { 
                    id, 
                    url: id, 
                    title: 'External', 
                    tags: [], 
                    createdAt: 0 
                } as Photo;
            }
            
            // Broken link placeholder
            return {
                id,
                url: '', 
                title: 'Foto non trovata',
                tags: [],
                createdAt: 0
            } as Photo;
        });
    }, [selectedIds, allPhotos]);

    // Ensure at least 3 visual slots
    const carouselSlots = useMemo(() => {
        const slots = [...selectedCarouselItems];
        if (slots.length < 3) {
            const needed = 3 - slots.length;
            for (let i = 0; i < needed; i++) {
                slots.push({ id: `placeholder-${i}`, url: '', title: '', tags: [], createdAt: 0 } as Photo);
            }
        }
        return slots;
    }, [selectedCarouselItems]);

    // Filtered Gallery Photos
    const filteredPhotos = useMemo(() => {
        if (adminTagFilter === null || adminTagFilter === '') return allPhotos;
        const target = adminTagFilter.toLowerCase().trim();
        return allPhotos.filter(p => p.tags.some(t => t.toLowerCase().trim() === target));
    }, [allPhotos, adminTagFilter]);

    // Sorted Gallery Photos (Strictly Newest Created First)
    // The previous implementation used createdAt, but StorageService now defaults to Descending sort for getPhotos.
    // However, to be safe against mixed data, we re-enforce sort here.
    const galleryPhotos = useMemo(() => {
        const sorted = [...filteredPhotos].sort((a, b) => {
             // Fallback to 0 if date is missing
             const dateA = new Date(a.createdAt || a.date || 0).getTime();
             const dateB = new Date(b.createdAt || b.date || 0).getTime();
             return dateB - dateA; // Descending (Newest first)
        });
        return sorted.slice(0, visibleCount);
    }, [filteredPhotos, visibleCount]);

    // Lazy Loading Observer
    useEffect(() => {
        const observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting && visibleCount < filteredPhotos.length) {
                setVisibleCount(prev => prev + 24);
            }
        }, { threshold: 0.1 });

        if (loadMoreRef.current) observer.observe(loadMoreRef.current);
        return () => { if (loadMoreRef.current) observer.unobserve(loadMoreRef.current); };
    }, [visibleCount, filteredPhotos.length]);

    // Reset pagination on filter change
    useEffect(() => {
        setVisibleCount(24);
    }, [adminTagFilter]);

    // Handlers
    const togglePhotoSelection = (photoId: string) => {
        if (selectedIds.includes(photoId)) {
            onUpdateSelection(selectedIds.filter(id => id !== photoId));
        } else {
            onUpdateSelection([...selectedIds, photoId]);
        }
    };

    const removeFromCarousel = (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        onUpdateSelection(selectedIds.filter(itemId => itemId !== id));
    };

    // Drag & Drop Logic
    const handleDragStart = (e: React.DragEvent, id: string) => {
        e.dataTransfer.setData('text/plain', id);
        setDraggedCarouselId(id);
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
    };

    const handleDrop = (e: React.DragEvent, targetIndex: number) => {
        e.preventDefault();
        const sourceId = draggedCarouselId;
        if (!sourceId) return;
        
        const sourceIndex = selectedIds.indexOf(sourceId);
        if (sourceIndex === -1) return;
        
        let newOrder = [...selectedIds];
        
        if (targetIndex >= selectedIds.length) {
             const [movedItem] = newOrder.splice(sourceIndex, 1);
             newOrder.push(movedItem);
        } else {
             const [movedItem] = newOrder.splice(sourceIndex, 1);
             newOrder.splice(targetIndex, 0, movedItem);
        }
        
        onUpdateSelection(newOrder);
        setDraggedCarouselId(null);
    };

    return (
        <>
            {/* Selected Items (Carousel Strip) */}
            <div className="bg-[#0B1120] p-6 rounded-3xl border border-blue-900/30 mb-8 shadow-2xl overflow-hidden relative">
                <div className="flex items-center gap-3 mb-2">
                    <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-lg shadow-blue-500/30">
                        {selectedCarouselItems.length}
                    </div>
                    <h3 className="text-xl font-bold text-white">Foto Selezionate</h3>
                </div>
                <p className="text-blue-300/60 text-sm mb-6">Queste foto appariranno nel carosello principale della Home Page. Trascina o usa le frecce per riordinare.</p>
                
                <div className="flex gap-4 overflow-x-auto pb-4 custom-scrollbar">
                    {carouselSlots.map((item, idx) => {
                        const isReal = item.url !== '';
                        const isBroken = brokenImages.has(item.id);
                        
                        return (
                            <div 
                                key={item.id} 
                                draggable={isReal}
                                onDragStart={(e) => isReal && handleDragStart(e, item.id)}
                                onDragOver={handleDragOver}
                                onDrop={(e) => handleDrop(e, idx)}
                                className={`relative shrink-0 w-32 md:w-40 aspect-square rounded-2xl overflow-hidden border transition-all ${isReal ? 'border-white/10 group cursor-grab active:cursor-grabbing bg-black' : 'border-dashed border-white/10 bg-white/5'}`}
                            >
                                {isReal && !isBroken ? (
                                    <>
                                        <img 
                                            src={item.url} 
                                            alt="Carousel" 
                                            className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity" 
                                            onError={() => setBrokenImages(prev => new Set(prev).add(item.id))}
                                        />
                                        
                                        {/* Action Overlay */}
                                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                                            <button 
                                                onClick={(e) => removeFromCarousel(e, item.id)} 
                                                className="p-2 bg-red-600 hover:bg-red-500 rounded-full text-white shadow-lg transition-colors"
                                                title="Rimuovi"
                                            >
                                                <IconTrash width={16} height={16} />
                                            </button>
                                        </div>
                                    </>
                                ) : (
                                    <div className="flex flex-col items-center justify-center h-full text-white/20 gap-2 p-2 text-center">
                                        {isBroken ? (
                                            <>
                                                <IconAlert className="text-red-500" width={24} height={24} />
                                                <span className="text-[9px] text-red-400 font-bold">Link Rotto</span>
                                                <button onClick={(e) => removeFromCarousel(e, item.id)} className="text-[9px] underline text-white/50 hover:text-white">Rimuovi</button>
                                            </>
                                        ) : (
                                            <IconImage width={32} height={32} />
                                        )}
                                    </div>
                                )}
                                
                                {/* Number Badge */}
                                <div className="absolute bottom-2 right-2 bg-neutral-900 text-white text-xs font-bold w-6 h-6 rounded-lg flex items-center justify-center border border-white/20 shadow">
                                    {idx + 1}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Gallery Picker */}
            <div className="border border-neutral-200 dark:border-white/10 rounded-2xl overflow-hidden bg-neutral-50 dark:bg-black/40">
                <div className="bg-white dark:bg-black p-4 border-b border-neutral-200 dark:border-white/10 flex justify-between items-center flex-wrap gap-2">
                    <h3 className="text-lg font-bold text-neutral-900 dark:text-white">Aggiungi Foto dalla Galleria</h3>
                    <div className="flex items-center gap-2">
                        <button onClick={onOpenCoverSelector} className="px-3 py-1.5 bg-neutral-200 dark:bg-white/10 hover:bg-neutral-300 dark:hover:bg-white/20 text-neutral-700 dark:text-neutral-300 rounded-lg text-xs font-bold transition-colors flex items-center gap-2">
                            <IconFolderOpen width={14} height={14} /> Archivio Cover
                        </button>
                        <select 
                            value={adminTagFilter || ''} 
                            onChange={(e) => setAdminTagFilter(e.target.value || null)} 
                            className="bg-neutral-100 dark:bg-neutral-900 text-neutral-900 dark:text-white text-xs rounded-lg px-2 py-1.5 border border-neutral-200 dark:border-white/10 outline-none"
                        >
                            <option value="">Tutte le foto</option>
                            {allTags.map(tag => (<option key={tag} value={tag}>{tag}</option>))}
                        </select>
                    </div>
                </div>
                <div className="grid grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-1 p-4 max-h-[500px] overflow-y-auto bg-neutral-100 dark:bg-black/20">
                    {galleryPhotos.map(p => { 
                        const isSelected = selectedIds.includes(p.id); 
                        return (
                            <div key={p.id} onClick={() => togglePhotoSelection(p.id)} className={`relative aspect-square cursor-pointer transition-all duration-200 group rounded-lg overflow-hidden border border-transparent ${isSelected ? 'ring-2 ring-blue-500 scale-95 opacity-50 grayscale' : 'hover:scale-105 hover:shadow-lg hover:z-10'}`}>
                                <img 
                                    src={p.url} 
                                    className="w-full h-full object-cover" 
                                    loading="lazy" 
                                    onError={(e) => { e.currentTarget.style.opacity = '0.3'; }}
                                />
                                {isSelected ? (
                                    <div className="absolute inset-0 flex items-center justify-center bg-blue-900/40">
                                        <div className="w-6 h-6 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold shadow-md"><IconCheck width={12} height={12} /></div>
                                    </div>
                                ) : (
                                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                                        <IconLayoutTop className="text-white opacity-0 group-hover:opacity-100 drop-shadow-md" width={24} height={24} />
                                    </div>
                                )}
                            </div>
                        ); 
                    })}
                    <div ref={loadMoreRef} className="col-span-full h-8 flex items-center justify-center">
                        {visibleCount < filteredPhotos.length && <div className="w-4 h-4 border-2 border-neutral-400 border-t-transparent rounded-full animate-spin"></div>}
                    </div>
                </div>
            </div>
        </>
    );
};
