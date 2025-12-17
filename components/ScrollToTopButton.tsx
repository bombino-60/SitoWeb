
import React, { useState, useEffect } from 'react';
import { IconChevronUp } from './Icons';

export const ScrollToTopButton: React.FC = () => {
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
        const toggleVisibility = () => {
            if (window.scrollY > 300) {
                setIsVisible(true);
            } else {
                setIsVisible(false);
            }
        };

        window.addEventListener('scroll', toggleVisibility);

        return () => window.removeEventListener('scroll', toggleVisibility);
    }, []);

    const scrollToTop = () => {
        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    };

    return (
        <button
            onClick={scrollToTop}
            className={`fixed bottom-6 right-6 z-[90] p-2.5 rounded-full bg-white dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 border border-neutral-200 dark:border-white/10 shadow-lg hover:shadow-xl hover:text-black dark:hover:text-white hover:bg-neutral-50 dark:hover:bg-neutral-700 hover:-translate-y-1 transition-all duration-300 flex items-center justify-center ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10 pointer-events-none'}`}
            aria-label="Torna su"
            title="Torna all'inizio"
        >
            <IconChevronUp width={18} height={18} strokeWidth={2.5} />
        </button>
    );
};
