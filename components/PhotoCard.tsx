
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Photo } from '../types';
import { IconTag, IconMap, IconClose, IconCalendar, IconType, IconCamera, IconCrop, IconCheck, IconX, IconEye, IconEyeOff } from './Icons';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { CropEditor } from './admin/CropEditor';

// --- GLOBAL CACHE FOR IMAGE STATUS ---
// Stores the status of image URLs to prevent reloading skeletons on remount
const globalImageStatusCache = new Map<string, 'loaded' | 'error'>();

interface PhotoCardProps {
  photo: Photo;
  onClick?: () => void;
  // Drag & Drop Props
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
  isDragging?: boolean;
  displayOrder?: number; // New prop for showing order/index
}

const PhotoCardComponent: React.FC<PhotoCardProps> = ({ 
    photo, 
    onClick, 
    draggable,
    onDragStart,
    onDragOver,
    onDrop,
    isDragging,
    displayOrder
}) => {
  // Initialize state based on cache
  const cachedStatus = globalImageStatusCache.get(photo.url);
  const [loaded, setLoaded] = useState(cachedStatus === 'loaded');
  const [isBroken, setIsBroken] = useState(cachedStatus === 'error');
  
  const [showMap, setShowMap] = useState(false);
  const { homeConfig, editPhoto } = useApp();
  const { user } = useAuth();

  // Edit Mode State
  const [isCropping, setIsCropping] = useState(false);
  const [tempCropState, setTempCropState] = useState<{pos: string, scale: number} | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Config check: default to true if undefined
  const showTags = homeConfig.design?.showPhotoTags !== false;
  
  // Dev mode bypass
  const isAdmin = user || homeConfig.isDevMode;

  // Defensive check: ensure tags is always an array
  const safeTags = Array.isArray(photo.tags) ? photo.tags : [];

  // Use shootDate if available, otherwise fallback to date (publication date)
  const displayDateRaw = photo.shootDate || photo.date;
  let formattedDate = '';
  try {
      if (displayDateRaw) {
          formattedDate = new Date(displayDateRaw).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
          if (formattedDate === 'Invalid Date') formattedDate = '';
      }
  } catch (e) {
      formattedDate = '';
  }

  // If the image is broken, do not render the card at all (Grid reflows)
  if (isBroken) return null;

  // --- TRANSFORM LOGIC (Shared with AdminPhotoCard) ---
  const getImageStyle = (): React.CSSProperties => {
      const scale = photo.scale || 1;
      const pos = photo.objectPosition || '50% 50%';

      const hqStyles: React.CSSProperties = {
          backfaceVisibility: 'hidden',
          WebkitBackfaceVisibility: 'hidden',
          imageRendering: 'auto'
      };

      if (pos.startsWith('crop:')) {
          const parts = pos.replace('crop:', '').split(',');
          if (parts.length === 4) {
              const x = parseFloat(parts[0]);
              const y = parseFloat(parts[1]);
              const w = parseFloat(parts[2]);
              const h = parseFloat(parts[3]);
              
              return {
                  ...hqStyles,
                  width: `${100 * 100 / w}%`,
                  height: 'auto',
                  position: 'absolute',
                  left: `${- (x / w) * 100}%`,
                  top: `${- (y / h) * 100}%`,
                  maxWidth: 'none', // Override Tailwind
                  maxHeight: 'none',
                  objectFit: 'cover', 
                  transform: 'translate3d(0,0,0)'
              };
          }
      }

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

  const handleToggleVisibility = async (e: React.MouseEvent) => {
      e.stopPropagation();
      try {
          await editPhoto({
              ...photo,
              isVisible: photo.isVisible === false ? true : false
          });
      } catch(e) {
          console.error("Error toggling visibility", e);
      }
  };

  const handleImageLoad = () => {
      setLoaded(true);
      globalImageStatusCache.set(photo.url, 'loaded');
  };

  const handleImageError = () => {
      setIsBroken(true);
      globalImageStatusCache.set(photo.url, 'error');
  };

  const renderContent = () => {
      // ALWAYS RENDER IMAGE IN LIST VIEW
      return (
          <>
            {/* Skeleton loader - Always present underneath, visible until image covers it */}
            <div className={`w-full h-full bg-neutral-200 dark:bg-neutral-800 animate-pulse absolute inset-0 ${loaded ? 'hidden' : 'block'}`} />
            
            <img
                src={photo.url}
                alt={photo.title}
                className={`absolute inset-0 transition-transform duration-700 ease-out ${photo.isVisible === false ? 'opacity-50 grayscale' : ''} ${loaded ? 'opacity-100' : 'opacity-0'}`}
                style={imgStyle}
                onLoad={handleImageLoad}
                onError={handleImageError}
                draggable={false} // Prevent native drag to allow container drag
                loading="lazy"
                decoding="async"
            />

            {/* Hidden Badge */}
            {photo.isVisible === false && (
                <div className="absolute top-2 left-2 z-20 bg-red-600/90 text-white text-[10px] font-bold px-2 py-1 rounded shadow-sm pointer-events-none flex items-center gap-1">
                    <IconEyeOff width={10} height={10} /> NASCOSTO
                </div>
            )}

            {/* ORDER BADGE (Admin Only - Moved to Top Left Overlay) */}
            {displayOrder !== undefined && (
                <div className="absolute top-2 left-2 z-20 bg-blue-600/90 text-white text-[10px] font-bold px-2 py-1 rounded shadow-sm pointer-events-none">
                    #{displayOrder}
                </div>
            )}

            {/* Text Only Indicator Badge */}
            {photo.isTextOnly && (
                <div className="absolute top-2 right-2 z-20 bg-black/60 backdrop-blur-md text-white p-1.5 rounded-lg shadow-lg pointer-events-none" title="Contenuto Testuale">
                    <IconType width={14} height={14} />
                </div>
            )}

            {/* Gradient Overlay - Adaptive (Only on hover for image) - CONDITIONALLY RENDERED */}
            {showTags && !isAdmin && (
                <div className="absolute inset-0 z-20 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-5">
                    <div className="flex items-center gap-3">
                        {/* Tag Icon with Tooltip */}
                        <div className="relative group/tooltip shrink-0">
                            <div className="p-2 bg-white/20 backdrop-blur-md rounded-full text-white hover:bg-white/30 transition-colors cursor-help" onClick={(e) => e.stopPropagation()}>
                                <IconTag />
                            </div>
                            {/* Tooltip */}
                            <div className="absolute bottom-full left-0 mb-2 w-64 p-3 bg-black/80 backdrop-blur-xl border border-white/10 rounded-xl text-white text-xs opacity-0 group-hover/tooltip:opacity-100 transition-opacity pointer-events-none shadow-2xl z-20">
                                <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-2">Tags ({safeTags.length})</p>
                                <div className="flex flex-wrap gap-1">
                                    {safeTags.length > 0 ? safeTags.map(tag => (
                                        <span key={tag} className="bg-white/10 px-1.5 py-0.5 rounded text-[10px] text-neutral-200">
                                            #{tag}
                                        </span>
                                    )) : <span className="text-neutral-500 italic">Nessun tag</span>}
                                </div>
                            </div>
                        </div>

                        {/* Visible Tags (limited) */}
                        <div className="flex flex-wrap gap-1.5">
                            {safeTags.slice(0, 2).map(tag => (
                            <span key={tag} className="text-[10px] uppercase font-semibold bg-white/20 text-white px-2 py-1 rounded-full backdrop-blur-md">
                                {tag}
                            </span>
                            ))}
                            {safeTags.length > 2 && (
                                <span className="text-[10px] bg-white/20 text-white px-2 py-1 rounded-full flex items-center justify-center">
                                    +{safeTags.length - 2}
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            )}
          </>
      );
  };

  return (
    <>
      <div 
        className={`flex flex-col w-full group ${isDragging ? 'opacity-50 scale-95' : ''} transition-all duration-200`}
        draggable={draggable}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDrop={onDrop}
      >
          <div 
            className={`relative cursor-pointer overflow-hidden rounded-2xl md:rounded-3xl bg-white dark:bg-black shadow-lg dark:shadow-none transition-transform duration-300 hover:scale-[1.02] w-full block aspect-square ${draggable ? 'cursor-grab active:cursor-grabbing' : ''}`}
            onClick={onClick}
          >
            {/* BEAM EFFECT: Spinning background layer. Red in light mode, Yellow in dark mode. */}
            <div className="absolute inset-[-50%] bg-[conic-gradient(from_0deg,transparent_0_320deg,#ef4444_360deg)] dark:bg-[conic-gradient(from_0deg,transparent_0_320deg,#fbbf24_360deg)] animate-[spin_3s_linear_infinite] opacity-0 group-hover:opacity-100 transition-opacity duration-300 will-change-transform" />

            {/* INNER CONTAINER: Masks the center to create the border effect. Using standard utility classes to allow ThemeManager overrides. */}
            <div className="absolute inset-[2px] rounded-xl md:rounded-2xl overflow-hidden bg-white dark:bg-neutral-900 h-[calc(100%-4px)] w-[calc(100%-4px)] relative">
                {renderContent()}
            </div>
          </div>
          
          {/* Metadata Footer Row (Date & GPS) - Order Removed from here */}
          <div className="mt-2 flex justify-between items-center px-1">
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5 text-neutral-500 dark:text-neutral-400" title={photo.shootDate ? "Data di Scatto" : "Data Pubblicazione"}>
                        {photo.shootDate ? <IconCamera width={14} height={14} /> : <IconCalendar width={14} height={14} />}
                        <span className="text-xs font-medium tracking-tight">
                            {formattedDate || 'Data sconosciuta'}
                        </span>
                    </div>
                    
                    {/* GPS Icon Button */}
                    {photo.gps && (
                        <button 
                            onClick={(e) => {
                                e.stopPropagation();
                                setShowMap(true);
                            }}
                            className="text-neutral-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center justify-center"
                            title="Vedi posizione sulla mappa"
                        >
                            <IconMap width={14} height={14} />
                        </button>
                    )}

                    {/* Admin Buttons (Crop & Visibility) */}
                    {isAdmin && (
                        <div className="flex items-center ml-2 border-l border-neutral-300 dark:border-neutral-700 pl-2 gap-2">
                            <button
                                onClick={handleToggleVisibility}
                                className={`flex items-center justify-center transition-colors ${photo.isVisible === false ? 'text-red-500' : 'text-neutral-400 hover:text-blue-600 dark:hover:text-blue-400'}`}
                                title={photo.isVisible === false ? "Rendi Visibile" : "Nascondi Foto"}
                            >
                                {photo.isVisible === false ? <IconEyeOff width={14} height={14} /> : <IconEye width={14} height={14} />}
                            </button>
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setIsCropping(true);
                                }}
                                className="text-neutral-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center justify-center"
                                title="Modifica Inquadratura"
                            >
                                <IconCrop width={14} height={14} />
                            </button>
                        </div>
                    )}
                </div>
          </div>
      </div>

      {/* Map Modal Portal */}
      {showMap && photo.gps && createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fade-in" onClick={(e) => { e.stopPropagation(); setShowMap(false); }}>
              <div className="bg-white dark:bg-neutral-900 w-full max-w-4xl h-[80vh] rounded-3xl overflow-hidden relative shadow-2xl flex flex-col border border-neutral-200 dark:border-neutral-800" onClick={e => e.stopPropagation()}>
                  <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex justify-between items-center bg-neutral-50 dark:bg-neutral-900">
                      <h3 className="font-bold text-lg text-neutral-900 dark:text-white flex items-center gap-2"><IconMap /> Posizione Foto</h3>
                      <button onClick={() => setShowMap(false)} className="p-2 hover:bg-neutral-200 dark:hover:bg-neutral-800 rounded-full text-neutral-500 dark:text-neutral-400 transition-colors"><IconClose /></button>
                  </div>
                  <div className="flex-1 bg-neutral-200 dark:bg-neutral-800 relative">
                      <iframe
                          width="100%"
                          height="100%"
                          frameBorder="0"
                          style={{ border: 0 }}
                          src={`https://maps.google.com/maps?q=${photo.gps.lat},${photo.gps.lng}&hl=it&z=14&output=embed`}
                          allowFullScreen
                          loading="lazy"
                          referrerPolicy="no-referrer-when-downgrade"
                          title="Google Maps Embed"
                      ></iframe>
                  </div>
                  <div className="p-3 text-xs text-center text-neutral-500 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
                      <a href={`https://www.google.com/maps/search/?api=1&query=${photo.gps.lat},${photo.gps.lng}`} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 hover:underline font-medium">
                          Apri in Google Maps (App esterna)
                      </a>
                  </div>
              </div>
          </div>,
          document.body
      )}

      {/* Crop Editor Portal */}
      {isCropping && createPortal(
            <div className="fixed inset-0 z-[200] bg-black text-white flex flex-col animate-fade-in" onClick={(e) => e.stopPropagation()}>
                {/* Header */}
                <div className="p-4 border-b border-white/10 flex justify-between items-center bg-neutral-900">
                    <h3 className="text-xl font-bold flex items-center gap-2"><IconCrop /> Ritaglio Rapido</h3>
                    <div className="text-sm text-neutral-400 font-mono hidden md:block">Modifica posizione e zoom per l'anteprima</div>
                    <div className="w-8"></div>
                </div>

                {/* Main Area */}
                <div className="flex-1 overflow-hidden relative bg-black flex items-center justify-center p-8">
                    <CropEditor 
                        imageUrl={photo.url}
                        initialPosition={photo.objectPosition || 'crop:0,0,100,100'}
                        initialScale={photo.scale || 1}
                        onChange={(pos, scale) => setTempCropState({ pos, scale })}
                        className="w-full h-full"
                    />
                </div>

                {/* Footer Toolbar */}
                <div className="p-6 bg-neutral-900 border-t border-white/10 flex justify-center gap-4">
                    <button 
                        onClick={() => setIsCropping(false)} 
                        className="px-8 py-3 rounded-full bg-neutral-800 hover:bg-neutral-700 text-white font-bold transition-colors flex items-center gap-2"
                        disabled={isSaving}
                    >
                        <IconX width={20} height={20} /> Annulla
                    </button>
                    <button 
                        onClick={handleSaveCrop} 
                        className="px-8 py-3 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-bold transition-colors shadow-lg shadow-blue-600/30 flex items-center gap-2"
                        disabled={isSaving}
                    >
                        {isSaving ? 'Salvataggio...' : <><IconCheck width={20} height={20} /> Salva Nuova Inquadratura</>}
                    </button>
                </div>
            </div>,
            document.body
      )}
    </>
  );
};

// Optimization: Memoize to prevent re-renders when parent state (pagination/filters) changes 
// but this specific photo data hasn't changed.
export const PhotoCard = React.memo(PhotoCardComponent, (prev, next) => {
    // Custom comparison function for performance
    return (
        prev.photo.id === next.photo.id &&
        prev.photo.url === next.photo.url &&
        prev.photo.order === next.photo.order &&
        prev.photo.isVisible === next.photo.isVisible &&
        prev.photo.objectPosition === next.photo.objectPosition &&
        prev.photo.scale === next.photo.scale &&
        prev.isDragging === next.isDragging &&
        prev.displayOrder === next.displayOrder && // Added comparison for displayOrder
        // Shallow check tags length to avoid deep compare
        prev.photo.tags.length === next.photo.tags.length &&
        prev.photo.title === next.photo.title
    );
});
    