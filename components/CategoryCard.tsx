
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MenuItem, Photo } from '../types';
import { useApp } from '../context/AppContext';
import { IconGrid, IconLock } from './Icons';

// --- GLOBAL CACHE FOR COVER IMAGES ---
const globalCoverStatusCache = new Map<string, 'loaded' | 'error'>();

interface CategoryCardProps {
    item: MenuItem;
    parentPath: string;
}

const CategoryCardComponent: React.FC<CategoryCardProps> = ({ item, parentPath }) => {
    const { photos: allPhotos, homeConfig } = useApp();
    const enableRewrite = homeConfig.enableUrlRewrite || false;
    
    const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
    
    const showTitle = homeConfig.design?.showCategoryTitle !== false; 
    const titlePos = homeConfig.design?.categoryTitlePosition || 'bottom-left';
    
    const isOutside = titlePos.startsWith('out-');
    const isOutsideTop = isOutside && titlePos.includes('top');

    let textContainerClass = "flex flex-col z-20 transition-all duration-300 ";
    let gradientClass = "absolute inset-0 transition-opacity duration-500 group-hover:opacity-90 ";
    let titleTextColor = "text-white drop-shadow-md"; 

    if (isOutside) {
        textContainerClass += "p-2 "; 
        titleTextColor = "text-neutral-900 dark:text-white"; 
        
        if (titlePos.includes('left')) textContainerClass += "items-start text-left";
        else if (titlePos.includes('right')) textContainerClass += "items-end text-right";
        else textContainerClass += "items-center text-center"; 

    } else {
        textContainerClass += "absolute inset-0 p-6 md:p-8 ";
        
        if (titlePos === 'top-left') textContainerClass += "justify-start items-start text-left";
        else if (titlePos === 'top-right') textContainerClass += "justify-start items-end text-right";
        else if (titlePos === 'center') textContainerClass += "justify-center items-center text-center";
        else if (titlePos === 'bottom-left') textContainerClass += "justify-end items-start text-left";
        else if (titlePos === 'bottom-right') textContainerClass += "justify-end items-end text-right";

        if (titlePos.includes('top')) gradientClass += "bg-gradient-to-b from-black/80 via-black/20 to-transparent opacity-70";
        else if (titlePos === 'center') gradientClass += "bg-black/40 opacity-70"; 
        else gradientClass += "bg-gradient-to-t from-black/90 via-black/40 to-transparent opacity-70"; 
    }

    // Modifica: Escludi foto nascoste dalla ricerca automatica cover
    const discoveryPool = useMemo(() => allPhotos.filter(p => p.isVisible !== false), [allPhotos]); 

    const targetLink = enableRewrite 
        ? (parentPath ? `${parentPath}/${item.tagFilter}` : `/${item.tagFilter}`)
        : `/menu/${item.id}`;

    const displayPhoto = useMemo(() => {
        const findPhotoRecursively = (node: MenuItem): Photo | undefined => {
            if (node.coverImageUrl && node.coverImageUrl !== failedCoverUrl) {
                // Check if the explicitly set cover photo is actually visible (if it's internal)
                const existingPhoto = allPhotos.find(p => p.url === node.coverImageUrl);
                if (existingPhoto) {
                    if (existingPhoto.isVisible !== false) return existingPhoto;
                    // If hidden, fall through to auto-discovery
                } else {
                    // External URL or missing photo object
                    return { 
                        id: 'cover', 
                        url: node.coverImageUrl, 
                        title: node.label, 
                        tags: [], 
                        createdAt: 0 
                    } as Photo;
                }
            }
            
            const shouldUseTags = typeof node.useTags === 'boolean' ? node.useTags : (node.tags && node.tags.length > 0);
            
            const searchInPhotos = (): Photo | undefined => {
                const searchTerms = new Set<string>();
                if (node.tags) node.tags.forEach(t => searchTerms.add(t.toLowerCase()));
                // DEFENSIVE: check if tagFilter exists
                if (node.tagFilter) searchTerms.add(node.tagFilter.toLowerCase());
                
                const termsArray = Array.from(searchTerms);
                if (termsArray.includes('all') && discoveryPool.length > 0) return discoveryPool[0];
                
                if (termsArray.length > 0) {
                    // DEFENSIVE: check tagFilter exists before comparison
                    const slugMatch = node.tagFilter ? discoveryPool.find(p => p.tags && p.tags.some(t => t && t.toLowerCase() === node.tagFilter.toLowerCase())) : undefined;
                    if (slugMatch) return slugMatch;

                    const tagMatch = discoveryPool.find(p => p.tags && p.tags.some(photoTag => photoTag && termsArray.includes(photoTag.toLowerCase())));
                    if (tagMatch) return tagMatch;
                }
                return undefined;
            };

            if (shouldUseTags) {
                const img = searchInPhotos();
                if (img) return img;
            }

            if (/^\d{4}$/.test(node.label)) {
                 const year = parseInt(node.label);
                 const yearMatch = discoveryPool.find(p => {
                     const d = new Date(p.shootDate || p.date || 0);
                     return d.getFullYear() === year;
                 });
                 if (yearMatch) return yearMatch;
            }

            if (node.children && node.children.length > 0) {
                for (const child of node.children) {
                    const childPhoto = findPhotoRecursively(child);
                    if (childPhoto) return childPhoto;
                }
            }

            if (!shouldUseTags) {
                 const fallbackImg = searchInPhotos();
                 if (fallbackImg) return fallbackImg;
            }

            return undefined;
        };
        return findPhotoRecursively(item);
    }, [item, discoveryPool, allPhotos, failedCoverUrl]); 

    // Cache state
    const cachedStatus = displayPhoto ? globalCoverStatusCache.get(displayPhoto.url) : undefined;
    const [loaded, setLoaded] = useState(cachedStatus === 'loaded');

    const getImageStyle = (photo: Photo | undefined) => {
        if (!photo) return {};
        const scale = photo.scale || 1;
        const pos = photo.objectPosition || '50% 50%';
        if (pos.startsWith('crop:')) {
            const parts = pos.replace('crop:', '').split(',');
            if (parts.length === 4) {
                const x = parseFloat(parts[0]);
                const y = parseFloat(parts[1]);
                const w = parseFloat(parts[2]);
                const h = parseFloat(parts[3]);
                return {
                    width: `${100 * 100 / w}%`,
                    height: 'auto',
                    position: 'absolute' as const,
                    left: `${- (x / w) * 100}%`,
                    top: `${- (y / h) * 100}%`,
                    maxWidth: 'none', 
                    maxHeight: 'none',
                    objectFit: 'fill' as const, 
                    transform: 'none'
                };
            }
        }
        if (pos.startsWith('ctrl:')) {
            const [tx, ty] = pos.replace('ctrl:', '').split(' ');
            return {
                objectPosition: '0% 0%', 
                transformOrigin: '50% 50%',
                transform: `translate(${tx}, ${ty}) scale(${scale})`,
                width: '100%',
                height: '100%',
                objectFit: 'cover' as const
            };
        } 
        return {
            objectPosition: pos,
            transformOrigin: '50% 50%',
            transform: `scale(${scale})`,
            width: '100%',
            height: '100%',
            objectFit: 'cover' as const
        };
    };

    const imgStyle = getImageStyle(displayPhoto);

    const renderTextContent = () => (
        <div className={textContainerClass}>
            <div className={`flex items-center gap-2 ${titleTextColor}`}>
                {item.isPrivate && <IconLock width={16} height={16} className="text-amber-500 mb-1" />}
                <h3 className="text-2xl md:text-3xl font-medium tracking-wide leading-tight app-font-card-title">
                    {item.label}
                </h3>
            </div>
            <div className={`h-1 w-12 mt-3 rounded-full transition-all duration-500 group-hover:w-24 ${isOutside ? 'bg-neutral-900 dark:bg-white' : 'bg-white'}`} />
        </div>
    );

    return (
        <Link to={targetLink} className={`group block transition-all duration-500 hover:-translate-y-1 flex ${isOutside && isOutsideTop ? 'flex-col-reverse' : 'flex-col'}`}>
            <div className="relative w-full aspect-square rounded-2xl overflow-hidden bg-white dark:bg-black shadow-md hover:shadow-2xl">
                <div className="absolute inset-[-50%] bg-[conic-gradient(from_0deg,transparent_0_320deg,#ef4444_360deg)] dark:bg-[conic-gradient(from_0deg,transparent_0_320deg,#fbbf24_360deg)] animate-[spin_3s_linear_infinite] opacity-0 group-hover:opacity-100 transition-opacity duration-300 will-change-transform" />
                
                <div className="absolute inset-[2px] rounded-xl overflow-hidden bg-white dark:bg-black isolate">
                    {/* Skeleton */}
                    <div className={`absolute inset-0 bg-neutral-200 dark:bg-neutral-800 animate-pulse ${loaded ? 'hidden' : 'block'}`} />

                    {displayPhoto ? (
                        <img 
                            src={displayPhoto.url} 
                            alt={item.label} 
                            className={`absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105 ${loaded ? 'opacity-100' : 'opacity-0'}`} 
                            style={imgStyle}
                            loading="lazy" 
                            decoding="async"
                            onLoad={() => {
                                setLoaded(true);
                                globalCoverStatusCache.set(displayPhoto.url, 'loaded');
                            }}
                            onError={() => {
                                setFailedCoverUrl(displayPhoto.url);
                                globalCoverStatusCache.set(displayPhoto.url, 'error');
                            }}
                        />
                    ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-neutral-100 dark:bg-neutral-900 text-neutral-400 dark:text-neutral-700 p-4 text-center">
                            <IconGrid width={32} height={32} />
                        </div>
                    )}
                    
                    {showTitle && !isOutside && <div className={gradientClass} />}
                    {showTitle && !isOutside && renderTextContent()}
                </div>
            </div>
            {showTitle && isOutside && renderTextContent()}
        </Link>
    );
};

export const CategoryCard = React.memo(CategoryCardComponent, (prev, next) => {
    return (
        prev.item.id === next.item.id &&
        prev.item.label === next.item.label &&
        prev.item.coverImageUrl === next.item.coverImageUrl &&
        prev.item.isVisible === next.item.isVisible &&
        prev.parentPath === next.parentPath
    );
});
