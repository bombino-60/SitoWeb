
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Photo } from '../types';
import { MobileHeader, Sidebar, TopNavigation } from '../components/Navigation';
import { PhotoCard } from '../components/PhotoCard';
import { Lightbox } from '../components/Lightbox';
import { IconSearch, IconClose, IconMap, IconCalendar, IconSortAZ, IconFilterOff, IconFilter, IconPlus } from '../components/Icons';
import { LoginModal } from '../components/LoginModal';
import { useAuth } from '../context/AuthContext';
import { useLocation, useNavigate } from 'react-router-dom';
import { DateSelectorModal } from '../components/DateSelectorModal';
import { PhotoMapModal } from '../components/PhotoMapModal';

export const SearchPage: React.FC = () => {
    const { photos, menuItems, theme, toggleTheme, layoutMode, toggleLayout, homeConfig } = useApp();
    const { user } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();

    // State from SearchPage logic
    const [searchText, setSearchText] = useState('');
    // NEW: Debounced search text to prevent UI blocking
    const [debouncedSearchText, setDebouncedSearchText] = useState('');

    const [searchField, setSearchField] = useState<'title' | 'tags'>('tags');
    const [onlyGps, setOnlyGps] = useState(false);
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [sortField, setSortField] = useState<'date' | 'title' | 'order'>('date');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    
    // Tag drill down state
    const [selectedTags, setSelectedTags] = useState<string[]>([]);
    const [filterLogic, setFilterLogic] = useState<'AND' | 'OR'>('AND');

    // Specific IDs filter (e.g. from Map Cluster)
    const [specificIds, setSpecificIds] = useState<string[] | null>(null);

    // UI State
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
    const [isDateSelectorOpen, setIsDateSelectorOpen] = useState(false);
    const [isMapOpen, setIsMapOpen] = useState(false);
    
    // Lightbox
    const [selectedPhotoIndex, setSelectedPhotoIndex] = useState<number | null>(null);
    const [visibleCount, setVisibleCount] = useState(20);
    const loadMoreCallbackRef = useRef<HTMLDivElement>(null);

    // Auto-search from navigation (e.g. date selector or map cluster)
    useEffect(() => {
        const state = location.state as any;
        if (state?.autoSearchTag) {
            setSearchText(state.autoSearchTag);
            setSearchField('tags');
            // clear state to prevent loop
            navigate(location.pathname, { replace: true, state: {} });
        }
        if (state?.clusterPhotoIds) {
            setSpecificIds(state.clusterPhotoIds);
            // Reset other filters to ensure clean view of the cluster
            setSearchText('');
            setOnlyGps(false);
            setDateFrom('');
            setDateTo('');
            setSelectedTags([]);
            // clear state to avoid re-trigger on reload if desired, though harmless here
            navigate(location.pathname, { replace: true, state: {} });
        }
    }, [location.state, location.pathname, navigate]);

    // --- DEBOUNCE EFFECT ---
    useEffect(() => {
        const handler = setTimeout(() => {
            setDebouncedSearchText(searchText);
        }, 300); // 300ms delay
        return () => clearTimeout(handler);
    }, [searchText]);

    // Available tags for quick cloud (from all photos)
    const availableTags = useMemo(() => {
        const counts = new Map<string, number>();
        photos.forEach(p => {
            // Respect visibility
            if (p.isVisible === false) return;
            
            if (p.tags) {
                p.tags.forEach(t => {
                    if (!t) return;
                    const lower = t.toLowerCase();
                    counts.set(lower, (counts.get(lower) || 0) + 1);
                });
            }
        });
        
        // Representative map
        const representatives = new Map<string, string>();
        photos.forEach(p => {
             if (p.isVisible === false) return;
             if (p.tags) {
                 p.tags.forEach(t => {
                     if (!t) return;
                     if (!representatives.has(t.toLowerCase())) {
                         representatives.set(t.toLowerCase(), t);
                     }
                 });
             }
        });

        return Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 50)
            .map(([lower, count]) => ({ 
                id: representatives.get(lower) || lower, 
                count 
            }));
    }, [photos]);

    // Filtering Logic
    const filteredPhotos = useMemo(() => {
        // Modifica: Filtra SEMPRE le foto nascoste
        let result = photos.filter(p => p.isVisible !== false);

        // 1. Specific IDs (Map Cluster) - High Priority
        if (specificIds) {
            result = result.filter(p => specificIds.includes(p.id));
        }

        // Use DEBOUNCED text for filtering to improve performance
        if (debouncedSearchText) {
            const term = debouncedSearchText.toLowerCase().trim();
            result = result.filter(p => {
                if (searchField === 'title') {
                    // DEFENSIVE: check title exists
                    return p.title && p.title.toLowerCase().includes(term);
                } else {
                    // DEFENSIVE: check tags exist
                    return p.tags && p.tags.some(t => t && t.toLowerCase().includes(term));
                }
            });
        }

        if (onlyGps) {
            result = result.filter(p => p.gps && p.gps.lat !== 0);
        }

        if (dateFrom) {
            const dFrom = new Date(dateFrom).getTime();
            result = result.filter(p => {
                const pd = new Date(p.date || 0).getTime();
                return pd >= dFrom;
            });
        }

        if (dateTo) {
            const dTo = new Date(dateTo).setHours(23,59,59,999);
            result = result.filter(p => {
                const pd = new Date(p.date || 0).getTime();
                return pd <= dTo;
            });
        }

        if (selectedTags.length > 0) {
            result = result.filter(p => {
                // Defensive mapping
                const pTagsLower = (p.tags || []).filter(t=>t).map(t => t.toLowerCase());
                if (filterLogic === 'AND') {
                    return selectedTags.every(t => pTagsLower.includes(t.toLowerCase()));
                } else {
                    return selectedTags.some(t => pTagsLower.includes(t.toLowerCase()));
                }
            });
        }

        // Sorting
        return result.sort((a, b) => {
            if (sortField === 'date') {
                const da = new Date(a.date || 0).getTime();
                const db = new Date(b.date || 0).getTime();
                return sortOrder === 'asc' ? da - db : db - da;
            } else if (sortField === 'title') {
                const titleA = a.title || '';
                const titleB = b.title || '';
                return sortOrder === 'asc' 
                    ? titleA.localeCompare(titleB)
                    : titleB.localeCompare(titleA);
            } else {
                // Order
                const oa = a.order || 0;
                const ob = b.order || 0;
                return sortOrder === 'asc' ? oa - ob : ob - oa;
            }
        });
    }, [photos, debouncedSearchText, searchField, onlyGps, dateFrom, dateTo, sortField, sortOrder, selectedTags, filterLogic, specificIds]);

    // Suggested Tags based on current result
    const suggestedTags = useMemo(() => {
        if (filteredPhotos.length === 0) return [];
        
        const counts = new Map<string, number>();
        filteredPhotos.forEach(p => {
            if (p.tags) {
                p.tags.forEach(t => {
                    if(!t) return;
                    const lower = t.toLowerCase();
                    // Exclude tags already selected
                    if (!selectedTags.some(st => st.toLowerCase() === lower)) {
                        counts.set(lower, (counts.get(lower) || 0) + 1);
                    }
                });
            }
        });

        // Representative map
        const representatives = new Map<string, string>();
        photos.forEach(p => {
             if (p.tags) {
                 p.tags.forEach(t => {
                     if(!t) return;
                     if (!representatives.has(t.toLowerCase())) representatives.set(t.toLowerCase(), t);
                 });
             }
        });

        return Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(([lower, count]) => ({
                id: representatives.get(lower) || lower,
                count
            }));
    }, [filteredPhotos, selectedTags, photos]);

    // Reset
    const handleReset = () => {
        setSearchText('');
        setOnlyGps(false);
        setDateFrom('');
        setDateTo('');
        setSelectedTags([]);
        setSpecificIds(null);
        setVisibleCount(20);
    };

    // Handlers
    const toggleTag = (tag: string) => {
        setSelectedTags(prev => 
            prev.includes(tag) 
            ? prev.filter(t => t !== tag) 
            : [...prev, tag]
        );
    };

    const isSearchActive = searchText || onlyGps || dateFrom || dateTo || selectedTags.length > 0 || specificIds !== null;

    const visiblePhotos = filteredPhotos.slice(0, visibleCount);

    const handlePhotoClick = (id: string) => {
        const index = filteredPhotos.findIndex(p => p.id === id);
        if (index !== -1) {
            const photo = filteredPhotos[index];
            if (photo.isTextOnly) {
                navigate(`/view/${photo.id}`);
            } else {
                setSelectedPhotoIndex(index);
            }
        }
    };

    // Infinite Scroll
    useEffect(() => {
        const observer = new IntersectionObserver(entries => {
            if (entries[0].isIntersecting && visibleCount < filteredPhotos.length) {
                setVisibleCount(prev => prev + 20);
            }
        });
        if (loadMoreCallbackRef.current) observer.observe(loadMoreCallbackRef.current);
        return () => observer.disconnect();
    }, [visibleCount, filteredPhotos.length]);

    // Filter Menu Items for navigation
    const filterVisibleItems = useMemo(() => {
        const filterTree = (items: any[]): any[] => {
            return items.filter(item => {
                if (item.isVisible === false) return false;
                if (item.isPrivate && !user) return false;
                return true;
            }).map(item => ({
                ...item,
                children: item.children ? filterTree(item.children) : []
            }));
        };
        return filterTree(menuItems);
    }, [menuItems, user]);

    // --- PADDING & STICKY LOGIC ---
    const mainPadding = useMemo(() => {
        if (layoutMode === 'sidebar') {
            return 'pt-16 md:pt-0'; 
        } else {
            return 'pt-16 md:pt-20';
        }
    }, [layoutMode]);

    const stickyTop = useMemo(() => {
        if (layoutMode === 'sidebar') {
            return 'top-16 md:top-0';
        } else {
            return 'top-16 md:top-20';
        }
    }, [layoutMode]);

    return (
        <div className="flex flex-col min-h-screen bg-neutral-50 dark:bg-black text-neutral-900 dark:text-neutral-100 font-sans transition-colors duration-300 w-full">
            <LoginModal isOpen={isLoginModalOpen} onClose={() => setIsLoginModalOpen(false)} />
            <DateSelectorModal isOpen={isDateSelectorOpen} onClose={() => setIsDateSelectorOpen(false)} photos={photos} />
            <PhotoMapModal isOpen={isMapOpen} onClose={() => setIsMapOpen(false)} photos={photos.filter(p => p.isVisible !== false)} />
            
            <MobileHeader 
                onOpenMenu={() => setIsMobileMenuOpen(true)} 
                logoUrl={homeConfig.logoUrl} 
                onOpenDateSelector={() => setIsDateSelectorOpen(true)}
                onOpenMap={() => setIsMapOpen(true)}
                // No breadcrumbs for SearchPage
            />

            {isMobileMenuOpen && (
               <div className="fixed inset-0 z-50 bg-white/95 dark:bg-black/95 backdrop-blur-xl p-6 flex flex-col md:hidden animate-fade-in text-neutral-900 dark:text-white">
                   <div className="flex justify-between items-center mb-6 border-b border-neutral-200 dark:border-white/10 pb-4">
                        <span className="text-xl font-bold tracking-tight">Menu</span>
                        <button onClick={() => setIsMobileMenuOpen(false)} className="p-2 rounded-full bg-neutral-100 dark:bg-white/10 hover:bg-neutral-200 dark:hover:bg-white/20 transition-colors"><IconClose /></button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-2">
                        {/* Note: using filterVisibleItems which contains MenuItems */}
                    </div>
               </div>
            )}

            {layoutMode === 'sidebar' ? (
                <Sidebar 
                    menuItems={filterVisibleItems} 
                    onThemeToggle={toggleTheme} 
                    theme={theme} 
                    onLoginClick={() => setIsLoginModalOpen(true)} 
                    activeId={null}
                    onLayoutToggle={toggleLayout}
                    logoUrl={homeConfig.logoUrl}
                    onOpenDateSelector={() => setIsDateSelectorOpen(true)}
                    onOpenMap={() => setIsMapOpen(true)}
                    // No breadcrumbs
                />
            ) : (
                <TopNavigation 
                    menuItems={filterVisibleItems} 
                    onThemeToggle={toggleTheme} 
                    theme={theme} 
                    onLayoutToggle={toggleLayout} 
                    layout={layoutMode} 
                    onLoginClick={() => setIsLoginModalOpen(true)}
                    logoUrl={homeConfig.logoUrl}
                    onOpenDateSelector={() => setIsDateSelectorOpen(true)}
                    onOpenMap={() => setIsMapOpen(true)}
                    // No breadcrumbs
                />
            )}
            
            <main className={`flex-1 relative min-h-screen max-w-full ${layoutMode === 'sidebar' ? 'md:ml-72' : ''} ${mainPadding}`}>
                {/* Sticky Search Controls */}
                <div className={`sticky z-30 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md border-b border-neutral-200 dark:border-white/5 shadow-sm ${stickyTop}`}>
                    <div className="w-full px-4 py-1">
                        <div className="flex flex-col lg:flex-row gap-2 mb-1">
                            {/* Search Input */}
                            <div className="flex bg-neutral-100 dark:bg-neutral-800 rounded-xl overflow-hidden flex-1 border border-transparent focus-within:border-blue-500 transition-colors h-10">
                                <div className="flex border-r border-neutral-200 dark:border-white/10">
                                    <select 
                                        value={searchField} 
                                        onChange={(e) => setSearchField(e.target.value as any)}
                                        className="bg-transparent text-xs font-bold px-3 outline-none cursor-pointer text-neutral-900 dark:text-white hover:text-black h-full"
                                    >
                                        <option className="bg-white dark:bg-neutral-900 text-black dark:text-white" value="title">Titolo</option>
                                        <option className="bg-white dark:bg-neutral-900 text-black dark:text-white" value="tags">Tags</option>
                                    </select>
                                </div>
                                <div className="flex-1 relative flex items-center">
                                    <IconSearch className="ml-3 text-neutral-500 dark:text-neutral-400" width={16} height={16} />
                                    <input 
                                        type="text" 
                                        value={searchText}
                                        onChange={(e) => setSearchText(e.target.value)}
                                        className="w-full bg-transparent px-3 text-sm outline-none placeholder-neutral-500 text-neutral-900 dark:text-white h-full"
                                        placeholder="Scrivi per cercare..."
                                        autoFocus
                                    />
                                    {searchText && (
                                        <button onClick={() => setSearchText('')} className="mr-3 text-neutral-400 hover:text-black dark:hover:text-white">
                                            <IconClose width={14} height={14} />
                                        </button>
                                    )}
                                </div>
                                <button
                                    onClick={() => setOnlyGps(!onlyGps)}
                                    className={`px-3 border-l border-neutral-200 dark:border-white/10 flex items-center gap-1 text-xs font-bold transition-colors ${
                                        onlyGps
                                        ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400'
                                        : 'bg-transparent text-neutral-500 hover:text-black dark:hover:text-white hover:bg-neutral-50 dark:hover:bg-neutral-700'
                                    }`}
                                    title="Mostra solo foto con GPS"
                                >
                                    <IconMap width={14} height={14} />
                                    <span className="hidden sm:inline">GPS</span>
                                </button>
                            </div>

                            {/* Date, Sort, Reset */}
                            <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1 lg:pb-0 h-10 items-center">
                                <div className="flex items-center gap-2 bg-neutral-100 dark:bg-neutral-800 px-3 rounded-xl shrink-0 h-full">
                                    <IconCalendar width={14} height={14} className="text-neutral-500 dark:text-neutral-400" />
                                    <span className="text-[10px] font-bold text-neutral-500 uppercase">Data:</span>
                                    <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="bg-transparent text-xs text-neutral-800 dark:text-neutral-200 outline-none w-24" />
                                    <span className="text-neutral-400">-</span>
                                    <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="bg-transparent text-xs text-neutral-800 dark:text-neutral-200 outline-none w-24" />
                                </div>
                                <div className="flex bg-neutral-100 dark:bg-neutral-800 rounded-xl overflow-hidden shrink-0 h-full">
                                    <select value={sortField} onChange={(e) => setSortField(e.target.value as any)} className="bg-transparent text-xs px-3 border-r border-neutral-200 dark:border-white/10 outline-none cursor-pointer h-full text-neutral-900 dark:text-white font-medium">
                                        <option className="bg-white dark:bg-neutral-900 text-black dark:text-white" value="date">Data</option>
                                        <option className="bg-white dark:bg-neutral-900 text-black dark:text-white" value="title">Titolo</option>
                                        <option className="bg-white dark:bg-neutral-900 text-black dark:text-white" value="order">Posizione</option>
                                    </select>
                                    <button onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')} className="px-3 hover:bg-black/5 dark:hover:bg-white/10 transition-colors h-full flex items-center text-neutral-900 dark:text-white">
                                        <IconSortAZ className={sortOrder === 'desc' ? 'rotate-180' : ''} width={14} height={14} />
                                    </button>
                                </div>
                                {isSearchActive && (
                                    <button onClick={handleReset} className="text-xs font-bold text-red-500 hover:text-red-600 flex items-center gap-1 transition-colors bg-red-50 dark:bg-red-900/20 px-3 h-full rounded-xl shrink-0">
                                        <IconFilterOff width={12} height={12} /> Reset
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Selected Tags */}
                        {selectedTags.length > 0 && (
                            <div className="flex flex-wrap gap-2 mb-1 items-center">
                                <span className="text-xs font-bold text-neutral-500 uppercase mr-2">Attivi:</span>
                                {selectedTags.map(tag => (
                                    <button key={tag} onClick={() => toggleTag(tag)} className="px-3 py-1 bg-blue-600 text-white rounded-full text-xs font-medium shadow-md hover:bg-blue-700 flex items-center gap-1">
                                        {tag} <IconClose width={10} height={10} className="opacity-70"/>
                                    </button>
                                ))}
                                <button onClick={() => setFilterLogic(prev => prev === 'AND' ? 'OR' : 'AND')} className="ml-auto text-[10px] bg-neutral-100 dark:bg-neutral-800 px-3 py-1 rounded-full text-neutral-600 dark:text-neutral-300 font-bold hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors">
                                    Logica: {filterLogic === 'AND' ? 'TUTTI (AND)' : 'ALMENO UNO (OR)'}
                                </button>
                            </div>
                        )}

                        {/* Specific IDs Indicator (Map Cluster) */}
                        {specificIds && (
                             <div className="flex flex-wrap gap-2 mb-1 items-center">
                                <span className="text-xs font-bold text-neutral-500 uppercase mr-2">Mappa:</span>
                                <button onClick={() => setSpecificIds(null)} className="px-3 py-1 bg-green-600 text-white rounded-full text-xs font-medium shadow-md hover:bg-green-700 flex items-center gap-1">
                                    Cluster Geografico ({specificIds.length}) <IconClose width={10} height={10} className="opacity-70"/>
                                </button>
                            </div>
                        )}

                        {/* Suggestions */}
                        {isSearchActive && suggestedTags.length > 0 && (
                            <div className="mt-1 pt-1 border-t border-neutral-200 dark:border-white/10 animate-fade-in">
                                <div className="flex items-center gap-2 mb-1">
                                    <IconFilter width={12} height={12} className="text-blue-500" />
                                    <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">Raffina Ricerca (Top Tag):</span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {suggestedTags.map(tag => (
                                        <button key={tag.id} onClick={() => toggleTag(tag.id)} className="px-2.5 py-1 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 rounded-full text-[11px] font-medium hover:border-blue-400 dark:hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-1 group">
                                            <IconPlus width={8} height={8} className="text-neutral-400 group-hover:text-blue-500"/>
                                            {tag.id} <span className="opacity-50 text-[9px]">({tag.count})</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Results */}
                <div className="w-full p-4 md:p-8 flex-1">
                    {!isSearchActive ? (
                        <div className="flex flex-col items-center justify-center py-20 opacity-50 h-full">
                            <div className="w-24 h-24 bg-neutral-100 dark:bg-neutral-900 rounded-full flex items-center justify-center mb-6 text-neutral-300 dark:text-neutral-700">
                                <IconSearch width={40} height={40} />
                            </div>
                            <h3 className="text-xl font-bold mb-2">Inizia la ricerca</h3>
                            <p className="text-sm text-neutral-500 max-w-xs text-center">Seleziona un tag, una data o scrivi per filtrare il portfolio.</p>
                            <div className="mt-8 flex flex-wrap justify-center gap-2 max-w-2xl">
                                {availableTags.slice(0, 15).map(tag => (
                                    <button key={tag.id} onClick={() => toggleTag(tag.id)} className="px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-lg text-xs text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors">
                                        #{tag.id} <span className="opacity-50">({tag.count})</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : filteredPhotos.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-20 h-full">
                            <p className="text-lg font-medium mb-2">Nessun risultato trovato</p>
                            <p className="text-sm text-neutral-500">Prova a rimuovere qualche filtro.</p>
                        </div>
                    ) : (
                        <>
                            <div className="mb-6 flex justify-between items-end">
                                <p className="text-sm font-bold text-neutral-500 uppercase tracking-wider">{filteredPhotos.length} RISULTATI</p>
                            </div>
                            <div className={`grid gap-4 md:gap-6 ${
                                homeConfig.gridColumns === 2 ? 'grid-cols-1 sm:grid-cols-2' :
                                homeConfig.gridColumns === 4 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4' :
                                homeConfig.gridColumns === 5 ? 'grid-cols-1 sm:grid-cols-3 lg:grid-cols-5' :
                                homeConfig.gridColumns === 6 ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6' :
                                'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                            }`}>
                                {visiblePhotos.map((photo, index) => (
                                    <PhotoCard key={photo.id} photo={photo} onClick={() => handlePhotoClick(photo.id)} />
                                ))}
                            </div>
                            <div ref={loadMoreCallbackRef} className="h-20 w-full flex items-center justify-center mt-8">
                                {visibleCount < filteredPhotos.length && <div className="w-6 h-6 border-2 border-neutral-300 border-t-blue-500 rounded-full animate-spin"></div>}
                            </div>
                        </>
                    )}
                </div>
            </main>

            {selectedPhotoIndex !== null && filteredPhotos[selectedPhotoIndex] && (
                <Lightbox 
                    photo={filteredPhotos[selectedPhotoIndex]}
                    onClose={() => setSelectedPhotoIndex(null)}
                    onNext={() => setSelectedPhotoIndex(prev => (prev !== null && prev < filteredPhotos.length - 1 ? prev + 1 : 0))}
                    onPrev={() => setSelectedPhotoIndex(prev => (prev !== null && prev > 0 ? prev - 1 : filteredPhotos.length - 1))}
                    hasNext={selectedPhotoIndex < filteredPhotos.length - 1}
                    hasPrev={selectedPhotoIndex > 0}
                />
            )}
        </div>
    );
};
