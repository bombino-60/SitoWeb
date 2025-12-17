
import React, { useEffect, useState } from 'react';
import { Photo } from '../types';
import { IconClose, IconChevronLeft, IconChevronRight, IconPlay, IconPause } from './Icons';
import { useApp } from '../context/AppContext';

interface LightboxProps {
  photo: Photo;
  onClose: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  hasNext: boolean;
  hasPrev: boolean;
}

export const Lightbox: React.FC<LightboxProps> = ({ photo, onClose, onNext, onPrev, hasNext, hasPrev }) => {
  const { homeConfig } = useApp();
  const showTags = homeConfig.design?.showPhotoTags !== false;
  const showDescription = homeConfig.design?.showPhotoDescription !== false;
  const [isPlaying, setIsPlaying] = useState(true);

  // Autoplay Logic
  useEffect(() => {
      let interval: any;
      if (isPlaying && hasNext) {
          interval = setInterval(() => {
              if (onNext) onNext();
          }, 10000); // 10 seconds per slide
      }
      return () => clearInterval(interval);
  }, [isPlaying, hasNext, onNext]);

  // Handle keyboard events
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && onNext && hasNext) onNext();
      if (e.key === 'ArrowLeft' && onPrev && hasPrev) onPrev();
      if (e.key === ' ') { // Spacebar toggles play/pause
          e.preventDefault();
          setIsPlaying(prev => !prev);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'unset';
    };
  }, [onClose, onNext, onPrev, hasNext, hasPrev]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-white dark:bg-black animate-fade-in text-neutral-900 dark:text-white select-none">
      
      {/* --- CLICK ZONES FOR NAVIGATION (INVISIBLE) --- */}
      {hasPrev && (
          <div 
              className="absolute inset-y-0 left-0 w-1/2 z-[40] cursor-pointer tap-highlight-transparent"
              onClick={(e) => { e.stopPropagation(); onPrev?.(); }}
              title="Precedente"
          />
      )}
      {hasNext && (
          <div 
              className="absolute inset-y-0 right-0 w-1/2 z-[40] cursor-pointer tap-highlight-transparent"
              onClick={(e) => { e.stopPropagation(); onNext?.(); }}
              title="Successiva"
          />
      )}

      {/* Close Button - High Z-Index to stay clickable above nav zones */}
      <button 
        onClick={onClose}
        className="absolute top-4 right-4 text-black/70 dark:text-white/70 hover:text-black dark:hover:text-white bg-white/20 dark:bg-black/20 hover:bg-white/40 dark:hover:bg-black/40 backdrop-blur-md rounded-full p-2 transition-colors z-[60]"
        aria-label="Chiudi"
      >
        <IconClose />
      </button>

      {/* Main Content Container */}
      <div className="relative w-full h-full flex flex-col items-center justify-center p-4 md:p-12" onClick={onClose}>
        
        {photo.isTextOnly && photo.textContent ? (
            <div 
                className="max-w-4xl w-full max-h-[80vh] overflow-y-auto bg-white dark:bg-[#1c1c1e] p-8 md:p-16 rounded-3xl shadow-2xl border border-neutral-200 dark:border-white/10 custom-scrollbar relative z-[50]"
                onClick={(e) => e.stopPropagation()}
            >
                <div 
                    className="prose dark:prose-invert max-w-none text-lg leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: photo.textContent }}
                />
            </div>
        ) : (
            <img 
              src={photo.url} 
              alt={photo.title} 
              className="max-w-full max-h-full object-contain shadow-2xl rounded-sm select-none peer relative z-[30]"
              onClick={(e) => e.stopPropagation()} 
            />
        )}
        
        {/* --- BOTTOM OVERLAY (PLAY/PAUSE & METADATA) --- */}
        {/* Visible on hover of the bottom area or when image is hovered (peer) */}
        {!photo.isTextOnly && (
            <div 
                className="absolute bottom-0 left-0 right-0 p-8 flex flex-col items-center gap-4 pointer-events-auto opacity-0 peer-hover:opacity-100 hover:opacity-100 transition-opacity duration-300 z-[60]"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Play/Pause Button */}
                <button 
                    onClick={() => setIsPlaying(!isPlaying)}
                    className="p-3 rounded-full bg-black/50 hover:bg-black/70 text-white backdrop-blur-md transition-all shadow-lg hover:scale-110"
                    title={isPlaying ? "Pausa (Barra Spaziatrice)" : "Play (Barra Spaziatrice)"}
                >
                    {isPlaying ? <IconPause width={24} height={24} /> : <IconPlay width={24} height={24} />}
                </button>

                {/* Description & Tags */}
                {(showDescription && photo.description) || (showTags && photo.tags.length > 0) ? (
                    <div className="flex flex-col items-center gap-2 max-w-lg text-center">
                        {showDescription && photo.description && (
                            <div className="bg-black/60 backdrop-blur-md px-6 py-2 rounded-2xl text-white text-sm shadow-lg">
                                {photo.description}
                            </div>
                        )}
                        {showTags && photo.tags.length > 0 && (
                            <div className="bg-white/80 dark:bg-black/60 backdrop-blur-md px-4 py-1.5 rounded-full flex flex-wrap justify-center gap-2 shadow-lg">
                                {photo.tags.slice(0,5).map(tag => (
                                    <span key={tag} className="text-[10px] text-neutral-600 dark:text-neutral-300 uppercase tracking-wider font-bold">#{tag}</span>
                                ))}
                            </div>
                        )}
                    </div>
                ) : null}
            </div>
        )}
      </div>
    </div>
  );
};
