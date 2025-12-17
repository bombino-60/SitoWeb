
import React, { useState, useEffect, useRef } from 'react';
import { IconAlert } from '../Icons';

interface CropEditorProps { 
    imageUrl: string; 
    initialPosition: string; // "crop:x,y,w,h" or legacy
    initialScale: number; // 1 or more
    onChange: (pos: string, scale: number) => void;
    className?: string;
}

export const CropEditor: React.FC<CropEditorProps> = ({ imageUrl, initialPosition, initialScale, onChange, className }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const imgRef = useRef<HTMLImageElement>(null);
    
    // State for drag/resize (Percentages relative to image width/height)
    const [box, setBox] = useState({ x: 0, y: 0, w: 0, h: 0 });
    const [aspect, setAspect] = useState<number | null>(null); // Image Aspect Ratio (W/H), null while loading
    const [isLoaded, setIsLoaded] = useState(false);
    const [hasError, setHasError] = useState(false);
    
    const [isDragging, setIsDragging] = useState(false);
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
    const [boxStart, setBoxStart] = useState({ x: 0, y: 0 });

    const [isResizing, setIsResizing] = useState(false);
    const [resizeStart, setResizeStart] = useState({ x: 0, y: 0, w: 0 });

    // 0. RESET STATE ON IMAGE CHANGE
    useEffect(() => {
        setIsLoaded(false);
        setHasError(false);
        setAspect(null);
    }, [imageUrl]);

    // Check for cached image immediately
    useEffect(() => {
        if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth) {
             const { naturalWidth, naturalHeight } = imgRef.current;
             if (naturalWidth && naturalHeight) {
                 setAspect(naturalWidth / naturalHeight);
                 setIsLoaded(true);
             }
        }
    }, [imageUrl]);

    // 1. INIT: Calculate Box
    useEffect(() => {
        if (!isLoaded || !aspect) return;

        let shouldUseExplicit = false;

        // If explicitly a "crop:" string, parse it directly to restore exact state
        if (initialPosition && initialPosition.startsWith('crop:')) {
            // FIX: Ignore the default 'crop:0,0,100,100' which represents the full image (often non-square).
            // We want to force a centered square crop initially if no specific crop is saved.
            if (initialPosition !== 'crop:0,0,100,100') {
                shouldUseExplicit = true;
            }
        }

        if (shouldUseExplicit) {
            const parts = initialPosition.replace('crop:', '').split(',');
            if (parts.length === 4) {
                setBox({
                    x: parseFloat(parts[0]),
                    y: parseFloat(parts[1]),
                    w: parseFloat(parts[2]),
                    h: parseFloat(parts[3])
                });
                return;
            }
        }

        // Fallback / Default Initialization logic (Centered Square)
        const fraction = 1 / (initialScale || 1); 
        let w_pct, h_pct;

        // Calculate a Square Crop (in pixels)
        // aspect = W / H
        if (aspect >= 1) { 
            // Landscape: Limit by Height (100% H)
            // Square W (px) = H (px)
            // Square W (%) = (H_px / W_px) * 100 = (1 / aspect) * 100
            h_pct = fraction * 100; 
            w_pct = h_pct / aspect; 
        } else {
            // Portrait: Limit by Width (100% W)
            // Square H (px) = W (px)
            // Square H (%) = (W_px / H_px) * 100 = aspect * 100
            w_pct = fraction * 100;
            h_pct = w_pct * aspect;
        }

        const cx = 50; 
        const cy = 50;
        let x = cx - (w_pct / 2);
        let y = cy - (h_pct / 2);

        // Bounds Check
        if (x < 0) x = 0; if (x + w_pct > 100) x = 100 - w_pct;
        if (y < 0) y = 0; if (y + h_pct > 100) y = 100 - h_pct;

        setBox({ x, y, w: w_pct, h: h_pct });

    }, [imageUrl, aspect, initialScale, initialPosition, isLoaded]); 

    const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
        const { naturalWidth, naturalHeight } = e.currentTarget;
        if (naturalWidth && naturalHeight) {
            const ratio = naturalWidth / naturalHeight;
            setAspect(ratio);
            setIsLoaded(true);
        }
    };

    const handleImageError = () => {
        console.error("CropEditor: Failed to load image", imageUrl);
        setHasError(true);
        setIsLoaded(true); // Stop spinner
    };

    // 2. OUTPUT: Emit "crop:x,y,w,h" string
    const emitChange = (bx: number, by: number, bw: number) => {
        if (!aspect) return;
        // Calculate Height % (Square logic: bh_px = bw_px => bh_pct * H = bw_pct * W => bh = bw * A)
        const bh = bw * aspect;

        // Use precise floating point for storage
        const cropString = `crop:${bx.toFixed(5)},${by.toFixed(5)},${bw.toFixed(5)},${bh.toFixed(5)}`;
        
        // Emulate scale for legacy components (100 / smaller dimension %)
        // For Landscape A>1: S = 100 / bh. For Portrait A<1: S = 100 / bw.
        let s = 1;
        if (aspect >= 1) s = 100 / bh; 
        else s = 100 / bw;
        if (s < 1) s = 1;

        onChange(cropString, parseFloat(s.toFixed(3)));
    };

    // --- MOUSE HANDLERS ---
    const getClientCoords = (e: React.MouseEvent | React.TouchEvent) => {
        if ('touches' in e) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
        return { x: (e as React.MouseEvent).clientX, y: (e as React.MouseEvent).clientY };
    };

    const handleDragStart = (e: React.MouseEvent | React.TouchEvent) => {
        e.stopPropagation();
        setIsDragging(true);
        const coords = getClientCoords(e);
        setDragStart({ x: coords.x, y: coords.y });
        setBoxStart({ x: box.x, y: box.y });
    };

    const handleResizeStart = (e: React.MouseEvent | React.TouchEvent) => {
        e.stopPropagation();
        setIsResizing(true);
        const coords = getClientCoords(e);
        setResizeStart({ x: coords.x, y: coords.y, w: box.w });
    };

    const onMove = (e: React.MouseEvent | React.TouchEvent) => {
        if (!containerRef.current || !aspect) return;
        const coords = getClientCoords(e);
        const rect = containerRef.current.getBoundingClientRect(); 

        if (isDragging) {
            const dxPx = coords.x - dragStart.x;
            const dyPx = coords.y - dragStart.y;
            
            const dxPct = (dxPx / rect.width) * 100;
            const dyPct = (dyPx / rect.height) * 100;

            let nextX = boxStart.x + dxPct;
            let nextY = boxStart.y + dyPct;

            // Bounds
            if (nextX < 0) nextX = 0; 
            if (nextX + box.w > 100) nextX = 100 - box.w;
            if (nextY < 0) nextY = 0;
            if (nextY + box.h > 100) nextY = 100 - box.h;

            setBox(prev => ({ ...prev, x: nextX, y: nextY }));
        }

        if (isResizing) {
            const dxPx = coords.x - resizeStart.x;
            const dxPct = (dxPx / rect.width) * 100;
            let newW = resizeStart.w + dxPct;
            if (newW < 10) newW = 10;
            if (box.x + newW > 100) newW = 100 - box.x;
            
            // Force Square Aspect Ratio on Resize: h_pct = w_pct * aspect
            const newH = newW * aspect;
            
            if (box.y + newH > 100) {
                // If height exceeds bottom, limit width based on max height
                const maxH = 100 - box.y;
                newW = maxH / aspect; 
            }
            setBox(prev => ({ ...prev, w: newW, h: newW * aspect }));
        }
    };

    const onEnd = () => {
        if (isDragging || isResizing) emitChange(box.x, box.y, box.w);
        setIsDragging(false);
        setIsResizing(false);
    };

    return (
        <div className={`flex flex-col items-center justify-center select-none w-full h-full ${className} bg-black relative`}>
            
            {!isLoaded && !hasError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center z-20 text-neutral-500">
                    <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin mb-3"></div>
                    <span className="text-xs font-mono text-white/50">Caricamento preview...</span>
                </div>
            )}

            {hasError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center z-20 text-red-500">
                    <IconAlert width={32} height={32} className="mb-2" />
                    <span className="text-xs font-bold">Impossibile caricare l'immagine</span>
                </div>
            )}

            <div 
                className={`relative flex w-fit h-fit shadow-2xl touch-none select-none max-w-full max-h-full transition-opacity duration-300 ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
                ref={containerRef}
                onMouseMove={onMove}
                onMouseUp={onEnd}
                onMouseLeave={onEnd}
                onTouchMove={onMove}
                onTouchEnd={onEnd}
            >
                <img 
                    ref={imgRef}
                    src={imageUrl} 
                    className="block object-contain pointer-events-none select-none max-w-full max-h-full w-auto h-auto" 
                    onLoad={handleImageLoad}
                    onError={handleImageError}
                    draggable={false}
                    // Removed crossOrigin="anonymous" to avoid CORS blocking on non-configured buckets
                />
                
                {/* CROP OVERLAY - Only show when loaded and aspect is valid */}
                {isLoaded && aspect && !hasError && (
                    <div 
                        className="absolute cursor-move z-10 box-content rounded-3xl"
                        style={{
                            left: `${box.x}%`,
                            top: `${box.y}%`,
                            width: `${box.w}%`,
                            height: `${box.h}%`,
                            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.4)', // Ridotto a 0.4 per maggiore trasparenza
                            border: '2px solid white'
                        }}
                        onMouseDown={handleDragStart}
                        onTouchStart={handleDragStart}
                    >
                        <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none opacity-40">
                            {/* Grid Lines */}
                            <div className="border-r border-b border-white/50"></div>
                            <div className="border-r border-b border-white/50"></div>
                            <div className="border-b border-white/50"></div>
                            <div className="border-r border-b border-white/50"></div>
                            <div className="border-r border-b border-white/50"></div>
                            <div className="border-b border-white/50"></div>
                            <div className="border-r border-white/50"></div>
                            <div className="border-r border-white/50"></div>
                            <div></div>
                        </div>
                        <div 
                            className="absolute bottom-0 right-0 w-8 h-8 cursor-nwse-resize z-20 flex items-end justify-end p-1"
                            onMouseDown={handleResizeStart}
                            onTouchStart={handleResizeStart}
                        >
                            <div className="w-3 h-3 bg-blue-500 border border-white rounded-sm shadow-sm"></div>
                        </div>
                    </div>
                )}
            </div>
            
            {isLoaded && !hasError && (
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-black/40 text-white/80 px-3 py-1.5 rounded-full text-xs font-bold pointer-events-none z-20 whitespace-nowrap backdrop-blur-md border border-white/10">
                    Trascina per spostare • Angolo per zoom
                </div>
            )}
        </div>
    );
};
        