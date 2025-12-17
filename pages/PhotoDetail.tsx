
import React, { useMemo, useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { MobileHeader, Sidebar, TopNavigation, MenuLinkItem } from '../components/Navigation';
import { IconArrowLeft, IconClose, IconLock, IconCrop, IconCheck, IconX, IconCamera, IconCalendar, IconMap, IconEye, IconEyeOff, IconMaximize } from '../components/Icons';
import { LoginModal } from '../components/LoginModal';
import { MenuItem, Photo } from '../types';
import { CropEditor } from '../components/admin/CropEditor';
import { DateSelectorModal } from '../components/DateSelectorModal';
import { PhotoMapModal } from '../components/PhotoMapModal';

export const PhotoDetail: React.FC = () => {
    const { photoId } = useParams<{ photoId: string }>();
    const navigate = useNavigate();
    const { photos, menuItems, theme, toggleTheme, layoutMode, toggleLayout, homeConfig, isLoading, editPhoto } = useApp();
    const { user } = useAuth();

    const isAdmin = user || homeConfig.isDevMode;

    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
    const [isDateSelectorOpen, setIsDateSelectorOpen] = useState(false);
    const [isMapOpen, setIsMapOpen] = useState(false);
    
    // --- EDIT MODE STATE ---
    const [isCropping, setIsCropping] = useState(false);
    const [tempCropState, setTempCropState] = useState<{pos: string, scale: number} | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const photo = useMemo(() => photos.find(p => p.id === photoId), [photos, photoId]);

    // Define breadcrumbs for navigation components
    const breadcrumbData = useMemo(() => {
        if (!photo) return undefined;
        return {
            segments: [
                { label: 'Home', url: '/' },
                { label: photo.title || 'Dettaglio', url: '#' }
            ]
        };
    }, [photo]);

    // Filter visible menu items for sidebar/mobile menu (Copying logic from Gallery to maintain consistency)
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

    useEffect(() => {
        document.body.style.overflow = isMobileMenuOpen ? 'hidden' : '';
        return () => { document.body.style.overflow = ''; }
    }, [isMobileMenuOpen]);

    const handleSaveCrop = async () => {
        if (!photo || !tempCropState) return;
        setIsSaving(true);
        try {
            await editPhoto({
                ...photo,
                objectPosition: tempCropState.pos,
                scale: tempCropState.scale
            });
            setIsCropping(false);
        } catch (e) {
            alert("Errore salvataggio: " + e);
        } finally {
            setIsSaving(false);
        }
    };

    const handleToggleVisibility = async () => {
        if (!photo) return;
        // Default isVisible is true if undefined, so check explicit false
        const currentVisibility = photo.isVisible !== false;
        try {
            await editPhoto({
                ...photo,
                isVisible: !currentVisibility
            });
        } catch (e) {
            console.error("Error updating visibility", e);
        }
    };

    // Helper formatting for bytes
    const formatBytes = (bytes: number, decimals = 2) => {
        if (!bytes) return '0 B';
        const k = 1024;
        const dm = decimals < 0 ? 0 : decimals;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
    };

    if (isLoading) return <div className="h-screen flex items-center justify-center">Caricamento...</div>;

    // --- SECURITY CHECK: Don't show hidden photos to public (but allow admin to see for preview/edit) ---
    if (!photo || (photo.isVisible === false && !isAdmin)) {
        return (
            <div className="h-screen flex flex-col items-center justify-center bg-neutral-50 dark:bg-black text-neutral-900 dark:text-white">
                <h2 className="text-2xl font-bold mb-4">Contenuto non disponibile</h2>
                <button onClick={() => navigate('/')} className="px-6 py-2 bg-blue-600 text-white rounded-full">Torna alla Home</button>
            </div>
        );
    }

    // --- FULL SCREEN CROP "PAGE" MODE ---
    if (isCropping) {
        return (
            <div className="fixed inset-0 z-[100] bg-black text-white flex flex-col animate-fade-in h-screen w-screen overflow-hidden">
                {/* Header */}
                <div className="p-4 border-b border-white/10 flex justify-between items-center bg-neutral-900 shrink-0">
                    <h3 className="text-xl font-bold flex items-center gap-2"><IconCrop /> Ritaglio Rapido</h3>
                    <div className="text-sm text-neutral-400 font-mono hidden md:block">Modifica posizione e zoom per l'anteprima</div>
                    <div className="w-8"></div> {/* Spacer */}
                </div>

                {/* Main Area */}
                <div className="flex-1 relative bg-black flex items-center justify-center p-4 min-h-0">
                    <CropEditor 
                        imageUrl={photo.url}
                        initialPosition={photo.objectPosition || 'crop:0,0,100,100'}
                        initialScale={photo.scale || 1}
                        onChange={(pos, scale) => setTempCropState({ pos, scale })}
                        className="w-full h-full"
                    />
                </div>

