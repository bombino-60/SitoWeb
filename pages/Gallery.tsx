
import React, { useMemo, useState, useEffect, Suspense, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { MenuItem, Photo } from '../types';
import { PhotoCard, Lightbox, MobileHeader, Sidebar, TopNavigation, MenuLinkItem, BreadcrumbData } from '../components'; // Used new index
import { CategoryCard } from '../components/CategoryCard';
import { HomeCarousel } from '../components/HomeCarousel';
import { IconGrid, IconClose, IconSave, IconCheck } from '../components/Icons';
import { StorageService } from '../services/storageService';

// --- LAZY LOADED MODALS ---
const LoginModal = React.lazy(() => import('../components/LoginModal').then(module => ({ default: module.LoginModal })));
const DateSelectorModal = React.lazy(() => import('../components/DateSelectorModal').then(module => ({ default: module.DateSelectorModal })));
const PhotoMapModal = React.lazy(() => import('../components/PhotoMapModal').then(module => ({ default: module.PhotoMapModal })));

export const Gallery: React.FC = () => {
    const { 
        photos, 
        menuItems, 
        homeConfig, 
        theme, 
        toggleTheme, 
        layoutMode, 
        toggleLayout, 
        isLoading,
        refreshData,
        updateLocalPhotos // Import the new method
    } = useApp();
    const { user } = useAuth();
    const { menuId, tag } = useParams(); 
    const location = useLocation();
    const navigate = useNavigate();

    // Modals
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
    const [isDateSelectorOpen, setIsDateSelectorOpen] = useState(false); 
    const [isMapOpen, setIsMapOpen] = useState(false); 
    const [selectedPhotoIndex, setSelectedPhotoIndex] = useState<number | null>(null);

    const [localTagFilters, setLocalTagFilters] = useState<string[]>([]);
    
    // --- LOCAL STATE FOR REORDERING & PAGINATION ---
    const [localPhotos, setLocalPhotos] = useState<Photo[]>([]);
    const [visibleCount, setVisibleCount] = useState(24);
    const [draggedPhotoIndex, setDraggedPhotoIndex] = useState<number | null>(null);
    const loadMoreRef = useRef<HTMLDivElement>(null);
    
    // Track unsaved changes: ID -> newOrder
    const pendingUpdates = useRef<Map<string, number>>(new Map());
    const [isSaving, setIsSaving] = useState(false);
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

    // --- NAVIGATION RESET EFFECT ---
    // Reset view state when navigating to a new category/page
    useEffect(() => {
        setLocalTagFilters([]);
        setVisibleCount(24);
        pendingUpdates.current.clear();
        setHasUnsavedChanges(false);
        window.scrollTo(0, 0);
    }, [location.pathname, menuId, tag]);

    const filterVisibleItems = useMemo(() => {
        const filterTree = (items: MenuItem[]): MenuItem[] => {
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

    const currentCategory = useMemo(() => {
        if (isLoading) return null;

        if (menuId) {
            const findById = (items: MenuItem[]): MenuItem | null => {
                for (const item of items) {
                    if (item.id === menuId) return item;
                    if (item.children) {
                        const found = findById(item.children);
                        if (found) return found;
                    }
                }
                return null;
            };
            return findById(menuItems);
        }

        if (tag) {
             return {
                 id: 'tag-view',
                 label: tag,
                 tagFilter: tag,
                 tags: [tag],
                 filterLogic: 'OR',
                 isActive: true,
                 showSubcategories: false,
                 children: [],
                 useTags: true
             } as MenuItem;
        }

        const path = location.pathname;
        if (path === '/' || path === '') return null; 

        const segments = path.split('/').filter(s => s);
        
        const findByPath = (items: MenuItem[], currentSegments: string[]): MenuItem | null => {
            if (currentSegments.length === 0) return null;
            const slug = currentSegments[0];
            // DEFENSIVE CODING: check i.tagFilter exists before lowercasing
            const match = items.find(i => i.tagFilter && i.tagFilter.toLowerCase() === slug.toLowerCase());
            
            if (!match) return null;
            
            if (currentSegments.length === 1) return match;
            
            if (match.children) {
                return findByPath(match.children, currentSegments.slice(1));
            }
            return null;
        };

        return findByPath(menuItems, segments);

    }, [menuItems, menuId, tag, location.pathname, isLoading]);

    const breadcrumbPath = useMemo(() => {
        if (!currentCategory) return [];
        
        const findPath = (nodes: MenuItem[], targetId: string): MenuItem[] | null => {
            for (const node of nodes) {
                if (node.id === targetId) return [node];
                if (node.children) {
                    const childResult = findPath(node.children, targetId);
                    if (childResult) return [node, ...childResult];
                }
            }
            return null;
        };
        
        const pathFromTree = findPath(menuItems, currentCategory.id);
        
        if (!pathFromTree) return [currentCategory];
        
        return pathFromTree;
    }, [menuItems, currentCategory]);

    // Helper: Determine effective order based on context (Global or Category-Specific)
    const getEffectiveOrder = (p: Photo, contextId?: string) => {
        if (contextId && p.categoryOrders && p.categoryOrders[contextId] !== undefined) {
            return p.categoryOrders[contextId];
        }
        return p.order || 0;
    };

    const displayPhotos = useMemo(() => {
        if (!currentCategory) {
            return [];
        }

        // Filtra SEMPRE le foto nascoste, anche per gli admin nella vista pubblica
        let result = photos.filter(p => p.isVisible !== false);

        const shouldUseTags = typeof currentCategory.useTags === 'boolean' ? currentCategory.useTags : (currentCategory.tags && currentCategory.tags.length > 0);
        
        if (shouldUseTags) {
            const catTagFilter = currentCategory.tagFilter || '';
            const tagsToMatch = (currentCategory.tags && currentCategory.tags.length > 0) 
                ? currentCategory.tags.filter(t => t).map(t => t.toLowerCase())
                : [catTagFilter.toLowerCase()];

            if (currentCategory.filterLogic === 'AND') {
                result = result.filter(p => tagsToMatch.every(t => p.tags && p.tags.some(pt => pt && pt.toLowerCase() === t)));
            } else {
                result = result.filter(p => tagsToMatch.some(t => p.tags && p.tags.some(pt => pt && pt.toLowerCase() === t)));
            }
            
            if (result.length === 0 && tagsToMatch.length === 1) {
                const originalTag = tagsToMatch[0];
                const relaxedTag = originalTag.replace(/-/g, ' '); 
                
                if (relaxedTag !== originalTag) {
                    // Safe base pool already filtered for visibility above
                    const fallbackResult = result.filter(p => 
                        p.tags && p.tags.some(pt => pt && pt.toLowerCase() === relaxedTag)
                    );
                    if (fallbackResult.length > 0) {
                        result = fallbackResult;
                    }
                }
            }
        } else {
            if (!currentCategory.showSubcategories) {
                return []; 
            }
        }

        if (localTagFilters.length > 0) {
            result = result.filter(p => localTagFilters.every(filterTag => 
                p.tags && p.tags.some(pt => pt && pt.toLowerCase() === filterTag.toLowerCase())
            ));
        }
        
        // --- ORDERING LOGIC ---
        const contextId = currentCategory.id;
        const sortOrder = homeConfig.defaultSortOrder || 'desc';
        
        return result.sort((a, b) => {
             const orderA = getEffectiveOrder(a, contextId);
             const orderB = getEffectiveOrder(b, contextId);
             
             if (orderA !== orderB) {
                 return sortOrder === 'asc' ? orderA - orderB : orderB - orderA;
             }
             
             // Fallback: Date Ascending (Oldest First)
             const dateA = new Date(a.date || 0).getTime();
             const dateB = new Date(b.date || 0).getTime();
             return dateA - dateB; 
        });

    }, [photos, currentCategory, localTagFilters, homeConfig.defaultSortOrder]);

    // --- DATA SYNC EFFECT ---
    // Update local photos when source changes (e.g. data updates)
    // NOTE: We do NOT reset scroll/pagination here to allow seamless editing/hiding
    useEffect(() => {
        setLocalPhotos(displayPhotos);
    }, [displayPhotos]);

    // --- INFINITE SCROLL / PAGINATION ---
    useEffect(() => {
        if (visibleCount >= localPhotos.length) return;

        const observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting) {
                setVisibleCount(prev => prev + 24);
            }
        }, { rootMargin: '400px' });

        if (loadMoreRef.current) {
            observer.observe(loadMoreRef.current);
        }

        return () => observer.disconnect();
    }, [visibleCount, localPhotos.length]);

    const visiblePhotos = useMemo(() => localPhotos.slice(0, visibleCount), [localPhotos, visibleCount]);

    // --- DEBOUNCED AUTO-SAVE ---
    // Save 2 seconds after the last change
    useEffect(() => {
        if (hasUnsavedChanges && !isSaving) {
            const timer = setTimeout(() => {
                handleManualSave();
            }, 2000);
            return () => clearTimeout(timer);
        }
    }, [hasUnsavedChanges, localPhotos]);

    // --- REORDERING LOGIC (SWAP) ---
    const reorderPhotos = (fromIndex: number, toIndex: number) => {
        if (fromIndex === toIndex) return;
        
        // 1. Swap items in local array (Swap logic as requested)
        const updatedList = [...localPhotos];
        const temp = updatedList[fromIndex];
        updatedList[fromIndex] = updatedList[toIndex];
        updatedList[toIndex] = temp;
        
        setLocalPhotos(updatedList);

        // 2. Recalculate Orders to match Visual Sequence
        // NOTE: This assumes sequential ordering based on current sort direction.
        // If sorting is DESC (9,8,7), first item gets Highest order.
        // If sorting is ASC (1,2,3), first item gets Lowest order.
        
        const total = updatedList.length;
        const contextId = currentCategory?.id;
        const sortOrder = homeConfig.defaultSortOrder || 'desc';

        updatedList.forEach((photo, index) => {
            // Calculate new order based on visual position and sort direction
            // index 0 is top. 
            // If DESC: index 0 should have MAX order. 
            // If ASC: index 0 should have MIN order (1).
            
            const newOrder = sortOrder === 'desc' ? (total - index) : (index + 1);
            const currentOrder = getEffectiveOrder(photo, contextId);

            // Only mark as dirty if order actually changed
            if (currentOrder !== newOrder) {
                
                // Update local object immediately to reflect state
                if (contextId) {
                    if (!photo.categoryOrders) photo.categoryOrders = {};
                    photo.categoryOrders[contextId] = newOrder;
                } else {
                    photo.order = newOrder;
                }

                // Add to pending saves
                pendingUpdates.current.set(photo.id, newOrder);
            }
        });

        if (pendingUpdates.current.size > 0) {
            setHasUnsavedChanges(true);
        }
    };

    // --- DRAG AND DROP HANDLERS ---
    const handleDragStart = (e: React.DragEvent, index: number) => {
        setDraggedPhotoIndex(index);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(index));
    };

    const handleDragOver = (e: React.DragEvent, index: number) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    };

    const handleDrop = (e: React.DragEvent, targetIndex: number) => {
        e.preventDefault();
        if (draggedPhotoIndex === null || draggedPhotoIndex === targetIndex) return;
        
        reorderPhotos(draggedPhotoIndex, targetIndex);
        setDraggedPhotoIndex(null);
    };

    // --- SAVE LOGIC ---
    const handleManualSave = async () => {
        const updates = pendingUpdates.current;
        if (updates.size === 0) return;
        
        setIsSaving(true);
        
        const contextId = currentCategory?.id;

        try {
            // Construct payload for Database
            const bulkData = Array.from(updates.entries()).map(([id, order]) => {
                const updatePayload: any = {};
                if (contextId) {
                    // Use dot notation to update specific map key in Firestore
                    updatePayload[`categoryOrders.${contextId}`] = order;
                } else {
                    updatePayload.order = order;
                }
                return { id, data: updatePayload };
            });
            
            // Construct payload for Memory (Immediate Update)
            const memoryUpdates = Array.from(updates.entries()).map(([id, order]) => {
                const updatePayload: Partial<Photo> = {};
                if (contextId) {
                    // For memory, we pass the nested object structure
                    updatePayload.categoryOrders = { [contextId]: order };
                } else {
                    updatePayload.order = order;
                }
                return { id, data: updatePayload };
            });

            await StorageService.bulkUpdatePhotos(bulkData);
            
            // --- UPDATE GLOBAL STATE IMMEDIATELY ---
            updateLocalPhotos(memoryUpdates);
            
            pendingUpdates.current.clear();
            setHasUnsavedChanges(false);
        } catch (e) {
            console.error("Save failed", e);
            alert("Errore durante il salvataggio automatico. Riprova.");
        } finally {
            setIsSaving(false);
        }
    };

    const maxTags = homeConfig.maxVisibleTags !== undefined ? homeConfig.maxVisibleTags : 5;
    const threshold = homeConfig.tagVisibilityThreshold !== undefined ? homeConfig.tagVisibilityThreshold : 0;

    const topTags = useMemo(() => {
        if (displayPhotos.length === 0 || !currentCategory || maxTags === 0) return [];
        if (displayPhotos.length < threshold) return []; 

        const categoryTags = (currentCategory.tags || []).filter(t=>t).map(t => t.toLowerCase());
        if(currentCategory.tagFilter) categoryTags.push(currentCategory.tagFilter.toLowerCase());
        
        const activeLocalFilters = localTagFilters.map((t: string) => t.toLowerCase());

        const totalVisible = displayPhotos.length;
        const stats = new Map<string, { original: string, count: number }>();
        
        displayPhotos.forEach(p => {
            const uniqueTags = new Set<string>((p.tags || []).filter(t=>t).map((t: string) => t.trim()));

            uniqueTags.forEach((t: string) => {
                const tLower = t.toLowerCase();
                const isNumeric = /^\d+$/.test(t);

                if (!categoryTags.includes(tLower) && !activeLocalFilters.includes(tLower) && !isNumeric) {
                    const entry = stats.get(tLower);
                    if (entry) {
                        entry.count += 1;
                    } else {
                        stats.set(tLower, { original: t, count: 1 });
                    }
                }
            });
        });

        return Array.from(stats.values())
            .filter(item => {
                return item.count < totalVisible;
            })
            .sort((a, b) => b.count - a.count) 
            .slice(0, maxTags) 
            .map(item => item.original);
    }, [displayPhotos, currentCategory, localTagFilters, maxTags, threshold]);

    const showSubcategories = currentCategory 
        ? (currentCategory.showSubcategories && currentCategory.children && currentCategory.children.length > 0)
        : (homeConfig.showCategories); 

    const categoriesToShow = currentCategory 
        ? (currentCategory.children || [])
        : menuItems.filter(i => i.isVisible !== false);

    const visibleCategories = categoriesToShow.filter(item => {
        if (item.isVisible === false) return false;
        if (item.isPrivate && !user) return false;
        return true;
    });

    const isHomePage = !currentCategory;

    const carouselPhotos = useMemo(() => {
        if (!isHomePage || !homeConfig.carouselPhotoIds || homeConfig.carouselPhotoIds.length === 0) return [];
        
        const resolvedPhotos = homeConfig.carouselPhotoIds
            .map(id => {
                const p = photos.find(photo => photo.id === id);
                if (p) return p;
                
                if (id.includes('/') || id.startsWith('http') || id.startsWith('data:') || id.length > 40) {
                    return {
                        id: id,
                        url: id,
                        title: '',
                        tags: [],
                        createdAt: 0
                    } as Photo;
                }
                return null;
            })
            .filter((p): p is Photo => p !== null);
        
        // Filtra SEMPRE le foto nascoste
        return resolvedPhotos.filter(p => p.isVisible !== false);
    }, [isHomePage, homeConfig.carouselPhotoIds, photos]);

    const shouldShowContent = !isHomePage || carouselPhotos.length === 0;

    // --- SCROLL LOCK LOGIC FOR HOME ---
    // If it's Home Page AND we have a carousel, we consider it a "full app" view with no scroll
    const isCarouselActive = isHomePage && carouselPhotos.length > 0;

    const countLabel = showSubcategories
        ? `${visibleCategories.length} Categorie`
        : `${localPhotos.length} Foto`; 

    const toggleLocalFilter = (tag: string) => {
        setLocalTagFilters(prev => 
            prev.includes(tag) 
                ? prev.filter(t => t !== tag) 
                : [...prev, tag]
        );
    };

    // PREPARE BREADCRUMB DATA FOR HEADER
    const breadcrumbData: BreadcrumbData | undefined = useMemo(() => {
        if (isHomePage || !currentCategory) return undefined;
        
        return {
            segments: breadcrumbPath.map(item => {
                const pathSegments = breadcrumbPath.slice(0, breadcrumbPath.indexOf(item) + 1).map(i => i.tagFilter);
                return {
                    label: item.label,
                    url: homeConfig.enableUrlRewrite ? '/' + pathSegments.join('/') : `/menu/${item.id}`
                };
            }),
            countLabel: countLabel,
            description: currentCategory.description,
            tags: !showSubcategories ? topTags : [],
            activeFilters: localTagFilters,
            onToggleFilter: toggleLocalFilter,
            onClearFilters: () => setLocalTagFilters([])
        };
    }, [isHomePage, currentCategory, breadcrumbPath, countLabel, topTags, localTagFilters, showSubcategories]);

    // Dynamic Padding Logic for Main Content
    const mainPadding = useMemo(() => {
        if (layoutMode === 'sidebar') {
            // Mobile (md:hidden header fixed) -> pt-28. Desktop (sidebar) -> no extra top padding needed (pt-0 or small).
            return 'pt-28 md:pt-0'; 
        } else {
            // Mobile (fixed header) -> pt-28. Desktop Topbar (fixed) -> pt-36.
            return 'pt-28 md:pt-36';
        }
    }, [layoutMode]);

    return (
        <div className={`flex flex-col text-neutral-900 dark:text-neutral-100 font-sans selection:bg-blue-500/30 transition-colors duration-300 w-full bg-neutral-50 dark:bg-black ${isCarouselActive ? 'h-screen overflow-hidden' : 'min-h-screen'}`}>
            <Suspense fallback={null}>
                <LoginModal isOpen={isLoginModalOpen} onClose={() => setIsLoginModalOpen(false)} />
            </Suspense>
            
            <Suspense fallback={null}>
                <DateSelectorModal 
                    isOpen={isDateSelectorOpen} 
                    onClose={() => setIsDateSelectorOpen(false)} 
                    photos={photos} 
                />
            </Suspense>

            <Suspense fallback={null}>
                <PhotoMapModal 
                    isOpen={isMapOpen}
                    onClose={() => setIsMapOpen(false)}
                    // Filtra sempre le foto nascoste
                    photos={photos.filter(p => p.isVisible !== false)}
                />
            </Suspense>
            
            <MobileHeader 
                onOpenMenu={() => setIsMobileMenuOpen(true)} 
                logoUrl={homeConfig.logoUrl} 
                onOpenDateSelector={() => setIsDateSelectorOpen(true)}
                onOpenMap={() => setIsMapOpen(true)}
                breadcrumbs={breadcrumbData}
            />

            {isMobileMenuOpen && (
                <div className="fixed inset-0 z-50 bg-white/95 dark:bg-black/95 backdrop-blur-xl p-6 flex flex-col md:hidden animate-fade-in text-neutral-900 dark:text-white">
                    <div className="flex justify-between items-center mb-6 border-b border-neutral-200 dark:border-white/10 pb-4">
                        <span className="text-xl font-bold tracking-tight">Menu</span>
                        <button onClick={() => setIsMobileMenuOpen(false)} className="p-2 rounded-full bg-neutral-100 dark:bg-white/10 hover:bg-neutral-200 dark:hover:bg-white/20 transition-colors"><IconClose /></button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-2">
                        {filterVisibleItems.map(item => (
                            <MenuLinkItem key={item.id} item={item} activeId={null} onNavigate={() => setIsMobileMenuOpen(false)} />
                        ))}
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
                    breadcrumbs={breadcrumbData}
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
                    breadcrumbs={breadcrumbData}
                />
            )}

            <main className={`flex-1 relative max-w-full ${isCarouselActive ? 'overflow-hidden' : 'min-h-screen overflow-x-hidden'} ${layoutMode === 'sidebar' ? 'md:ml-72' : ''} ${mainPadding}`}>
                
                {isHomePage && carouselPhotos.length > 0 && (
                    <HomeCarousel photos={carouselPhotos} layoutMode={layoutMode} />
                )}

                {shouldShowContent && (
                    <>
                        <div className="max-w-[1920px] mx-auto px-4 pb-4 pt-2 md:px-8 md:pb-8 md:pt-4 animate-fade-in relative">
                            
                            {/* SAVE BUTTON FOR ADMIN */}
                            {user && hasUnsavedChanges && (
                                <div className="sticky top-32 z-30 flex justify-end mb-4 animate-fade-in pointer-events-none">
                                    <button 
                                        onClick={handleManualSave}
                                        disabled={isSaving}
                                        className="pointer-events-auto bg-green-600 hover:bg-green-500 text-white px-4 py-2 rounded-full shadow-lg font-bold flex items-center gap-2 text-sm transition-all hover:scale-105"
                                    >
                                        {isSaving ? <span className="animate-pulse">Salvataggio...</span> : <><IconCheck width={16} height={16} /> Modifiche non salvate</>}
                                    </button>
                                </div>
                            )}

                            {/* Show Subcategories Grid */}
                            {showSubcategories && (
                                <div className={`grid gap-6 mb-12 ${
                                    homeConfig.categoryColumns === 2 ? 'grid-cols-1 sm:grid-cols-2' :
                                    homeConfig.categoryColumns === 4 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4' :
                                    homeConfig.categoryColumns === 5 ? 'grid-cols-1 sm:grid-cols-3 lg:grid-cols-5' :
                                    'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                                }`}>
                                    {visibleCategories.map(cat => (
                                        <CategoryCard key={cat.id} item={cat} parentPath={location.pathname === '/' ? '' : location.pathname} />
                                    ))}
                                </div>
                            )}

                            {/* Show Photos Grid (PAGINATED) */}
                            {(!showSubcategories || (currentCategory && currentCategory.useTags)) && (
                                <>
                                    <div className={`grid gap-4 md:gap-6 ${
                                        homeConfig.gridColumns === 2 ? 'grid-cols-1 sm:grid-cols-2' :
                                        homeConfig.gridColumns === 4 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4' :
                                        homeConfig.gridColumns === 5 ? 'grid-cols-1 sm:grid-cols-3 lg:grid-cols-5' :
                                        homeConfig.gridColumns === 6 ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6' :
                                        'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                                    }`}>
                                        {visiblePhotos.map((photo, index) => (
                                            <PhotoCard 
                                                key={photo.id} 
                                                photo={photo} 
                                                onClick={() => {
                                                    if (photo.isTextOnly) {
                                                        navigate(`/view/${photo.id}`);
                                                    } else {
                                                        setSelectedPhotoIndex(index);
                                                    }
                                                }}
                                                // DnD Props
                                                draggable={!!user}
                                                onDragStart={(e) => handleDragStart(e, index)}
                                                onDragOver={(e) => handleDragOver(e, index)}
                                                onDrop={(e) => handleDrop(e, index)}
                                                isDragging={draggedPhotoIndex === index}
                                                // Pass updated displayOrder (recalculated locally if dirty)
                                                displayOrder={user ? (photo.categoryOrders && currentCategory ? photo.categoryOrders[currentCategory.id] : photo.order) : undefined}
                                            />
                                        ))}
                                    </div>
                                    
                                    {/* Load More Sentinel */}
                                    {visiblePhotos.length < localPhotos.length && (
                                        <div ref={loadMoreRef} className="h-20 w-full flex items-center justify-center my-4">
                                            <div className="w-8 h-8 border-4 border-neutral-200 border-t-blue-500 rounded-full animate-spin"></div>
                                        </div>
                                    )}
                                </>
                            )}

                            {/* Empty State */}
                            {!showSubcategories && localPhotos.length === 0 && (
                                <div className="flex flex-col items-center justify-center py-20 text-neutral-400">
                                    <IconGrid width={48} height={48} className="mb-4 opacity-50" />
                                    <p>Nessun contenuto disponibile in questa sezione.</p>
                                    {localTagFilters.length > 0 && (
                                        <button 
                                            onClick={() => setLocalTagFilters([])}
                                            className="mt-4 text-blue-500 hover:underline text-sm"
                                        >
                                            Rimuovi filtri
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    </>
                )}
            </main>

            {/* Lightbox */}
            {selectedPhotoIndex !== null && displayPhotos[selectedPhotoIndex] && (
                <Lightbox 
                    photo={displayPhotos[selectedPhotoIndex]}
                    onClose={() => setSelectedPhotoIndex(null)}
                    onNext={() => setSelectedPhotoIndex(prev => (prev !== null && prev < displayPhotos.length - 1 ? prev + 1 : 0))}
                    onPrev={() => setSelectedPhotoIndex(prev => (prev !== null && prev > 0 ? prev - 1 : displayPhotos.length - 1))}
                    hasNext={selectedPhotoIndex < displayPhotos.length - 1}
                    hasPrev={selectedPhotoIndex > 0}
                />
            )}
        </div>
    );
};
