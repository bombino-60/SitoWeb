
import React, { useState, useEffect, useCallback, useRef } from 'react';

export const ScrollIndicator: React.FC = () => {
    const [scrollProgress, setScrollProgress] = useState(0);
    const [visible, setVisible] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [thumbHeight, setThumbHeight] = useState(0);
    const trackRef = useRef<HTMLDivElement>(null);

    // Calcola l'altezza e la posizione dello slider
    const handleScroll = useCallback(() => {
        const totalHeight = document.body.scrollHeight - window.innerHeight;
        if (totalHeight <= 0) {
            setVisible(false);
            return;
        }
        
        setVisible(true);
        const progress = window.scrollY / totalHeight;
        setScrollProgress(progress);
    }, []);

    // Calcola l'altezza del "pollice" (thumb) in base al contenuto
    const calculateThumbSize = useCallback(() => {
        const windowHeight = window.innerHeight;
        const documentHeight = document.body.scrollHeight;
        
        // Se il contenuto sta tutto nello schermo, nascondi
        if (documentHeight <= windowHeight) {
            setVisible(false);
            return;
        }

        // Altezza minima del thumb per essere cliccabile (es. 50px)
        const minThumbHeight = 60;
        // Calcolo proporzionale
        const calculatedHeight = Math.max(
            (windowHeight / documentHeight) * windowHeight,
            minThumbHeight
        );
        
        setThumbHeight(calculatedHeight);
        setVisible(true);
    }, []);

    useEffect(() => {
        window.addEventListener('scroll', handleScroll);
        window.addEventListener('resize', calculateThumbSize);
        
        // Check iniziale e periodico (per contenuto caricato dinamicamente come le immagini)
        calculateThumbSize();
        const interval = setInterval(calculateThumbSize, 1000);

        return () => {
            window.removeEventListener('scroll', handleScroll);
            window.removeEventListener('resize', calculateThumbSize);
            clearInterval(interval);
        };
    }, [handleScroll, calculateThumbSize]);

    // Gestione Trascinamento
    const handleMouseDown = (e: React.MouseEvent) => {
        e.preventDefault();
        setIsDragging(true);
        document.body.style.userSelect = 'none'; // Evita selezione testo durante il drag
    };

    useEffect(() => {
        const handleMouseMove = (e: MouseEvent) => {
            if (!isDragging) return;
            
            const windowHeight = window.innerHeight;
            const totalContentHeight = document.body.scrollHeight;
            
            // Calcola la percentuale Y del mouse rispetto alla finestra
            // Sottraiamo metà thumbHeight per centrare il cursore
            const yPos = e.clientY;
            const percentage = yPos / windowHeight;
            
            // Calcola il nuovo scroll
            const newScrollY = percentage * (totalContentHeight - windowHeight);
            
            window.scrollTo({
                top: newScrollY,
                behavior: 'auto' // Instant scroll durante il drag per reattività
            });
        };

        const handleMouseUp = () => {
            if (isDragging) {
                setIsDragging(false);
                document.body.style.userSelect = '';
            }
        };

        if (isDragging) {
            window.addEventListener('mousemove', handleMouseMove);
            window.addEventListener('mouseup', handleMouseUp);
        }

        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isDragging]);

    if (!visible) return null;

    // Calcolo posizione top (limitata dai bordi)
    const windowHeight = typeof window !== 'undefined' ? window.innerHeight : 0;
    const availableTrackHeight = windowHeight - thumbHeight;
    const topPosition = Math.min(Math.max(0, scrollProgress * availableTrackHeight), availableTrackHeight);

    return (
        <div 
            ref={trackRef}
            className="fixed top-0 right-1 z-[80] w-3 h-full pointer-events-none"
        >
            <div 
                className={`
                    absolute right-0 w-1.5 hover:w-3 
                    bg-neutral-400/30 dark:bg-white/20 
                    hover:bg-neutral-500/60 dark:hover:bg-white/40
                    backdrop-blur-md 
                    border border-white/10 
                    rounded-full 
                    cursor-grab active:cursor-grabbing 
                    pointer-events-auto 
                    transition-all duration-150 ease-out
                    shadow-sm
                    ${isDragging ? 'w-3 bg-blue-500/50 dark:bg-blue-400/50 border-blue-400/30' : ''}
                `}
                style={{ 
                    height: `${thumbHeight}px`,
                    transform: `translateY(${topPosition}px)`,
                    /* Aggiungi un margine di sicurezza sopra e sotto visivo se necessario */
                }}
                onMouseDown={handleMouseDown}
                title="Scorri"
            />
        </div>
    );
};
