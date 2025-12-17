
import React, { useState } from 'react';
import { Photo } from '../../types';
import { IconCheck, IconEye, IconEyeOff, IconTrash, IconMap, IconAlert } from '../Icons';

interface AdminPhotoCardProps {
    photo: Photo;
    isSelected: boolean;
    onToggleSelection: (id: string, event: React.MouseEvent) => void;
    onEdit: (photo: Photo) => void; // For quick edits like visibility
    onDelete: (id: string) => void;
    onView?: (photo: Photo) => void; // Optional/Unused now
    onTextEdit?: (photo: Photo) => void; // Optional/Unused in this view
    onEditMeta: (photo: Photo) => void; // Opens full edit modal
}

export const AdminPhotoCard: React.FC<AdminPhotoCardProps> = ({
    photo,
    isSelected,
    onToggleSelection,
    onEdit,
    onDelete,
    onEditMeta
}) => {
    const [imageError, setImageError] = useState(false);

    // --- TRANSFORM LOGIC ---
    // Handles legacy "object-position" (ctrl: or 50%) and new "crop:" absolute positioning
    const getImageStyle = (): React.CSSProperties => {
        const scale = photo.scale || 1;
        const pos = photo.objectPosition || '50% 50%';

        // Common high-quality rendering styles
        const hqStyles: React.CSSProperties = {
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            // Helps with downscaling artifacts on some browsers
            imageRendering: 'auto' 
        };

        if (pos.startsWith('crop:')) {
            // New absolute cropping: "crop:x,y,w,h" (percentages)
            const parts = pos.replace('crop:', '').split(',');
            if (parts.length === 4) {
                const x = parseFloat(parts[0]);
                const y = parseFloat(parts[1]);
                const w = parseFloat(parts[2]);
                const h = parseFloat(parts[3]); 

                return {
                    ...hqStyles,
                    width: `${100 * 100 / w}%`,
                    height: 'auto', // Auto height to maintain aspect ratio
                    position: 'absolute',
                    left: `${- (x / w) * 100}%`,
                    top: `${- (y / h) * 100}%`,
                    maxWidth: 'none', // Override Tailwind max-w-full
                    maxHeight: 'none',
                    objectFit: 'cover', 
                    transform: 'translate3d(0,0,0)' // Force GPU to reduce aliasing
                };
            }
        }

        // Legacy Fallback
        if (pos.startsWith('ctrl:')) {
            const [tx, ty] = pos.replace('ctrl:', '').split(' ');
            return {
                ...hqStyles,
                objectPosition: '0% 0%', 
                transformOrigin: '50% 50%',
                transform: `translate(${tx}, ${ty}) scale(${scale}) translate3d(0,0,0)`,
                width: '100%',
                height: '100%',
                objectFit: 'cover'
            };
        } 
        
        return {
            ...hqStyles,
            objectPosition: pos,
            transformOrigin: '50% 50%',
            transform: `scale(${scale}) translate3d(0,0,0)`,
            width: '100%',
            height: '100%',
            objectFit: 'cover'
        };
    };

    const imgStyle = getImageStyle();

    return (
        <div className={`bg-white dark:bg-neutral-900 rounded-lg shadow-sm border overflow-hidden group flex flex-col relative transition-all ${isSelected ? 'border-blue-500 ring-1 ring-blue-500' : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-600'}`}>
            {/* Image Area - STRICTLY SQUARE via padding hack */}
            <div 
                className={`relative w-full pt-[100%] bg-neutral-200 dark:bg-neutral-800 overflow-hidden cursor-pointer ${photo.isVisible === false ? 'opacity-50 grayscale' : ''}`}
                onClick={() => onEditMeta(photo)}
            >
                {!imageError ? (
                    <img 
                        src={photo.url} 
                        alt={photo.title} 
                        className="absolute inset-0 transition-transform duration-500 ease-out"
                        style={imgStyle}
                        loading="lazy"
                        onError={() => setImageError(true)}
                    />
                ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-neutral-900 text-neutral-500">
                        <IconAlert width={24} height={24} className="text-red-500 mb-2"/>
                        <span className="text-[10px] font-bold">Immagine non trovata</span>
                    </div>
                )}
                
                {/* GPS Indicator (Minimal Top Right) */}
                {photo.gps && (
                    <div className="absolute top-2 right-2 z-10 pointer-events-none opacity-60">
                        <div className="bg-black/40 text-white p-1 rounded-full backdrop-blur-sm">
                            <IconMap width={8} height={8} />
                        </div>
                    </div>
                )}
                
                {/* Text Indicator */}
                {photo.isTextOnly && (
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center pointer-events-none">
                        <div className="bg-white text-black p-1.5 rounded-lg font-bold text-[10px]">TESTO</div>
                    </div>
                )}

                {/* Selection Circle (Bottom Left) - HOVER ONLY */}
                <div 
                    onClick={(e) => { e.stopPropagation(); onToggleSelection(photo.id, e); }}
                    className={`absolute bottom-2 left-2 cursor-pointer z-20 transition-all duration-200 ${isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
                >
                    <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all shadow-md ${isSelected ? 'bg-blue-600 border-blue-600' : 'bg-white border-neutral-300 hover:border-blue-400'}`}>
                        {isSelected && <IconCheck className="text-white w-3 h-3" />}
                    </div>
                </div>

                {/* Action Buttons (Bottom Right) - HOVER ONLY - Visibility & Trash */}
                <div className="absolute bottom-2 right-2 z-20 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                    <button
                        onClick={(e) => { e.stopPropagation(); onEdit({ ...photo, isVisible: photo.isVisible === false ? true : false }); }}
                        className={`p-1.5 rounded-full shadow-lg transition-colors border ${
                            photo.isVisible !== false 
                            ? 'bg-green-500 text-white border-green-600 hover:bg-green-600' 
                            : 'bg-neutral-200 text-neutral-500 border-neutral-300 hover:bg-neutral-300 dark:bg-neutral-700 dark:text-neutral-400 dark:border-neutral-600'
                        }`}
                        title={photo.isVisible !== false ? "Pubblicata (Clicca per nascondere)" : "Nascosta (Clicca per pubblicare)"}
                    >
                        {photo.isVisible !== false ? <IconEye width={12} height={12} /> : <IconEyeOff width={12} height={12} />}
                    </button>
                    <button 
                        onClick={(e) => { e.stopPropagation(); onDelete(photo.id); }}
                        className="p-1.5 rounded-full shadow-lg transition-colors border bg-white text-red-500 border-neutral-200 hover:bg-red-500 hover:text-white dark:bg-neutral-800 dark:border-neutral-700"
                        title="Elimina"
                    >
                        <IconTrash width={12} height={12} />
                    </button>
                </div>
            </div>
        </div>
    );
};
