
import React, { useMemo, useState, useEffect, Suspense } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { MenuItem, Photo } from '../types';
import { PhotoCard, Lightbox, MobileHeader, Sidebar, TopNavigation, MenuLinkItem, BreadcrumbData } from '../components'; 
import { CategoryCard } from '../components/CategoryCard';
import { HomeCarousel } from '../components/HomeCarousel';
import { IconGrid, IconClose } from '../components/Icons';

// --- LAZY LOADED MODALS ---
const LoginModal = React.lazy(() => import('../components/LoginModal').then(module => ({ default: module.LoginModal })));
const DateSelectorModal = React.lazy(() => import('../components/DateSelectorModal').then(module => ({ default: module.DateSelectorModal })));
const PhotoMapModal = React.lazy(() => import('../components/PhotoMapModal').then(module => ({ default: module.PhotoMapModal })));

export const HomePage: React.FC = () => {
    const { 
        photos, 
        menuItems, 
        homeConfig, 
        theme, 
        toggleTheme, 
        layoutMode, 
        toggleLayout, 
        isLoading,
    } = useApp();
    const { user } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    // Modals
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
    const [isDateSelectorOpen, setIsDateSelectorOpen] = useState(false); 
    const [isMapOpen, setIsMapOpen] = useState(false); 
    const [selectedPhotoIndex, setSelectedPhotoIndex] = useState<number | null>(null);

    // Filter Menu Items for Sidebar/Nav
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

    // Carousel Data
    const carouselPhotos = useMemo(() => {
        if (!homeConfig.carouselPhotoIds || homeConfig.carouselPhotoIds.length === 0) return [];
        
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
        
        return resolvedPhotos.filter(p => p.isVisible !== false);
    }, [homeConfig.carouselPhotoIds, photos]);

    const isCarouselActive = carouselPhotos.length > 0;

    // Categories to Show
    const categoriesToShow = menuItems.filter(i => i.isVisible !== false);
    const visibleCategories = categoriesToShow.filter(item => {
        if (item.isPrivate && !user) return false;
        return true;
    });

    const showSubcategories = homeConfig.showCategories !== false;

    // Photos to Show (if no categories or mixed mode)
    // For Home, if we don't show categories, we show ALL public photos (sorted by date)
    const displayPhotos = useMemo(() => {
        if (showSubcategories && visibleCategories.length > 0) return [];
        
        return photos
            .filter(p => p.isVisible !== false)
            .sort((a, b) => {
                const dateA = new Date(a.date || 0).getTime();
                const dateB = new Date(b.date || 0).getTime();
                return dateB - dateA; // Newest first
            })
            .slice(0, 50); // Limit for performance on home
    }, [photos, showSubcategories, visibleCategories]);

    // --- PADDING LOGIC ---
    const mainPadding = useMemo(() => {
        // Sidebar Mode: 
        // Mobile: Header is fixed (h-16 = pt-16)
        // Desktop: No top header, sidebar is left (pt-0)
        
        // Topbar Mode:
        // Mobile: Header is fixed (h-16 = pt-16)
        // Desktop: Header is fixed (h-20 = pt-20)
        
        if (layoutMode === 'sidebar') {
            return 'pt-16 md:pt-0'; 
        } else {
            return 'pt-16 md:pt-20';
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
                    photos={photos.filter(p => p.isVisible !== false)}
                />
            </Suspense>
            
            <MobileHeader 
                onOpenMenu={() => setIsMobileMenuOpen(true)} 
                logoUrl={homeConfig.logoUrl} 
                onOpenDateSelector={() => setIsDateSelectorOpen(true)}
                onOpenMap={() => setIsMapOpen(true)}
                // No breadcrumbs on Home usually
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
                />
            )}

            <main className={`flex-1 relative max-w-full ${isCarouselActive ? 'overflow-hidden' : 'min-h-screen overflow-x-hidden'} ${layoutMode === 'sidebar' ? 'md:ml-72' : ''} ${mainPadding}`}>
                
                {isCarouselActive && (
                    <HomeCarousel photos={carouselPhotos} layoutMode={layoutMode} />
                )}

                {/* Content Section (Only if no carousel or if content exists below) */}
                {!isCarouselActive && (
                    <div className="max-w-[1920px] mx-auto px-4 pb-4 pt-4 md:px-8 md:pb-8 animate-fade-in relative">
                        
                        {/* Show Subcategories Grid */}
                        {showSubcategories && (
                            <div className={`grid gap-6 mb-12 ${
                                homeConfig.categoryColumns === 2 ? 'grid-cols-1 sm:grid-cols-2' :
                                homeConfig.categoryColumns === 4 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4' :
                                homeConfig.categoryColumns === 5 ? 'grid-cols-1 sm:grid-cols-3 lg:grid-cols-5' :
                                'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                            }`}>
                                {visibleCategories.map(cat => (
                                    <CategoryCard key={cat.id} item={cat} parentPath="" />
                                ))}
                            </div>
                        )}

                        {/* Show Photos Grid (If no categories or explicitly mixed) */}
                        {!showSubcategories && (
                            <div className={`grid gap-4 md:gap-6 ${
                                homeConfig.gridColumns === 2 ? 'grid-cols-1 sm:grid-cols-2' :
                                homeConfig.gridColumns === 4 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4' :
                                homeConfig.gridColumns === 5 ? 'grid-cols-1 sm:grid-cols-3 lg:grid-cols-5' :
                                homeConfig.gridColumns === 6 ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6' :
                                'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                            }`}>
                                {displayPhotos.map((photo, index) => (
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
                                    />
                                ))}
                            </div>
                        )}

                        {/* Empty State */}
                        {!showSubcategories && displayPhotos.length === 0 && (
                            <div className="flex flex-col items-center justify-center py-20 text-neutral-400">
                                <IconGrid width={48} height={48} className="mb-4 opacity-50" />
                                <p>Nessun contenuto disponibile.</p>
                            </div>
                        )}
                    </div>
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
