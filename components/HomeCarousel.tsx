
import React, { useState, useEffect } from 'react';
import { Photo } from '../types';
import { IconChevronLeft, IconChevronRight } from './Icons';

interface HomeCarouselProps {
    photos: Photo[];
    interval?: number;
    layoutMode: string;
}

export const HomeCarousel: React.FC<HomeCarouselProps> = ({ photos, interval = 5000, layoutMode }) => {
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isPaused, setIsPaused] = useState(false);

    useEffect(() => {
        if (photos.length <= 1 || isPaused) return;
        const timer = setInterval(() => {
            setCurrentIndex((prev) => (prev + 1) % photos.length);
        }, interval);
        return () => clearInterval(timer);
    }, [photos.length, isPaused, interval]);

    const nextSlide = (e?: React.MouseEvent) => {
        e?.stopPropagation();
        setCurrentIndex((prev) => (prev + 1) % photos.length);
    };

    const prevSlide = (e?: React.MouseEvent) => {
        e?.stopPropagation();
        setCurrentIndex((prev) => (prev - 1 + photos.length) % photos.length);
    };

    if (!photos || photos.length === 0) return null;

    const mobileHeight = "h-[calc(100vh-4rem)]";
    const desktopHeight = layoutMode === 'topbar' ? "md:h-[calc(100vh-5rem)]" : "md:h-screen";

    return (
        <div 
            className={`relative w-full ${mobileHeight} ${desktopHeight} overflow-hidden group bg-black`}
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
        >
            {/* Slides */}
            {photos.map((photo, index) => {
                const isActive = index === currentIndex;
                
                return (
                    <div 
                        key={photo.id}
                        className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${isActive ? 'opacity-100 z-10' : 'opacity-0 z-0'}`}
                    >
                        <div className="relative w-full h-full overflow-hidden bg-black">
                            <img 
                                src={photo.url} 
                                alt={photo.title} 
                                className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-[10s] ease-linear"
                                style={{
                                    transform: isActive ? 'scale(1.05)' : 'scale(1)' 
                                }}
                                loading={index === 0 ? "eager" : "lazy"} 
                                onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                    e.currentTarget.parentElement!.classList.add('flex', 'items-center', 'justify-center', 'bg-neutral-900');
                                    e.currentTarget.parentElement!.innerHTML = '<div class="text-white opacity-50 flex flex-col items-center gap-2"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg><span>Immagine non disponibile</span></div>';
                                }}
                            />
                        </div>
                    </div>
                );
            })}

            {/* Controls (Only if > 1 slide) */}
            {photos.length > 1 && (
                <>
                    <button 
                        onClick={prevSlide}
                        className="absolute left-4 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white backdrop-blur-md transition-all opacity-0 group-hover:opacity-100 hover:scale-110"
                    >
                        <IconChevronLeft width={24} height={24} />
                    </button>
                    <button 
                        onClick={nextSlide}
                        className="absolute right-4 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white backdrop-blur-md transition-all opacity-0 group-hover:opacity-100 hover:scale-110"
                    >
                        <IconChevronRight width={24} height={24} />
                    </button>

                    {/* Dots */}
                    <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-20 flex gap-2">
                        {photos.map((_, idx) => (
                            <button
                                key={idx}
                                onClick={() => setCurrentIndex(idx)}
                                className={`h-1.5 rounded-full transition-all duration-300 ${idx === currentIndex ? 'w-8 bg-white' : 'w-2 bg-white/40 hover:bg-white/60'}`}
                            />
                        ))}
                    </div>
                </>
            )}
        </div>
    );
};
