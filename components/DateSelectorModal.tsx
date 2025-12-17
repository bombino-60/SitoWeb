
import React, { useState, useEffect, useRef } from 'react';
import { Photo } from '../types';
import { IconClose, IconCalendar, IconCheck } from './Icons';
import { useNavigate } from 'react-router-dom';

interface DateSelectorModalProps {
    isOpen: boolean;
    onClose: () => void;
    photos: Photo[];
    onSelect?: (dateTag: string) => void;
}

const MONTH_MAP: Record<string, number> = {
    'gennaio': 1, 'febbraio': 2, 'marzo': 3, 'aprile': 4, 'maggio': 5, 'giugno': 6,
    'luglio': 7, 'agosto': 8, 'settembre': 9, 'ottobre': 10, 'novembre': 11, 'dicembre': 12
};

const parseDateTag = (tag: string) => {
    const clean = tag.toLowerCase().trim();
    const match = clean.match(/^(\d{1,2})\s+([a-zà-ù]+)\s+(\d{4})$/);
    if (match) {
        return {
            day: match[1].padStart(2, '0'),
            month: match[2], 
            year: match[3],
            fullTag: tag
        };
    }
    return null;
};

interface RollerProps {
    items: { label: string; value: string }[];
    selectedValue: string;
    onChange: (val: string) => void;
    label: string;
}

const Roller: React.FC<RollerProps> = ({ items, selectedValue, onChange, label }) => {
    const scrollRef = useRef<HTMLDivElement>(null);
    const itemHeight = 50; 

    useEffect(() => {
        if (scrollRef.current) {
            const index = items.findIndex(i => i.value === selectedValue);
            if (index !== -1) {
                scrollRef.current.scrollTo({
                    top: index * itemHeight,
                    behavior: 'smooth'
                });
            }
        }
    }, [selectedValue, items]);

    const handleMomentumScrollEnd = () => {
        if (!scrollRef.current) return;
        const scrollTop = scrollRef.current.scrollTop;
        const index = Math.round(scrollTop / itemHeight);
        if (items[index]) {
            if (items[index].value !== selectedValue) {
                onChange(items[index].value);
            }
        }
    };

    return (
        <div className="flex flex-col items-center w-full">
            <span className="text-[10px] uppercase font-bold text-neutral-500 mb-2">{label}</span>
            <div className="relative w-full h-[150px] overflow-hidden bg-neutral-100 dark:bg-neutral-800 rounded-xl border border-neutral-200 dark:border-white/10 shadow-inner group">
                <div className="absolute top-0 left-0 right-0 h-10 bg-gradient-to-b from-white/90 dark:from-[#1c1c1e]/90 to-transparent z-10 pointer-events-none"></div>
                <div className="absolute bottom-0 left-0 right-0 h-10 bg-gradient-to-t from-white/90 dark:from-[#1c1c1e]/90 to-transparent z-10 pointer-events-none"></div>
                <div className="absolute top-1/2 left-2 right-2 h-[50px] -translate-y-1/2 border-y-2 border-blue-500/30 dark:border-blue-400/30 bg-blue-50/10 pointer-events-none z-0 rounded-lg"></div>

                <div 
                    ref={scrollRef}
                    className="h-full overflow-y-scroll snap-y snap-mandatory scrollbar-hide py-[50px]" 
                    onScroll={() => {}}
                    onMouseUp={handleMomentumScrollEnd}
                    onTouchEnd={handleMomentumScrollEnd}
                    onKeyUp={handleMomentumScrollEnd}
                >
                    {items.map((item) => (
                        <div 
                            key={item.value}
                            onClick={() => onChange(item.value)}
                            className={`h-[50px] flex items-center justify-center snap-center cursor-pointer transition-all duration-200 ${item.value === selectedValue ? 'text-lg font-bold text-blue-600 dark:text-blue-400 scale-110' : 'text-sm text-neutral-400 font-medium opacity-60 hover:opacity-100'}`}
                        >
                            {item.label}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export const DateSelectorModal: React.FC<DateSelectorModalProps> = ({ isOpen, onClose, photos, onSelect }) => {
    const navigate = useNavigate();
    const [dateTree, setDateTree] = useState<Record<string, Record<string, string[]>>>({});
    const [selectedYear, setSelectedYear] = useState<string>('');
    const [selectedMonth, setSelectedMonth] = useState<string>('');
    const [selectedDay, setSelectedDay] = useState<string>('');

    useEffect(() => {
        if (!isOpen) return;

        const tree: Record<string, Record<string, string[]>> = {};
        
        photos.forEach(photo => {
            photo.tags.forEach(tag => {
                const parsed = parseDateTag(tag);
                if (parsed) {
                    const { year, month, day } = parsed;
                    if (!tree[year]) tree[year] = {};
                    if (!tree[year][month]) tree[year][month] = [];
                    if (!tree[year][month].includes(day)) tree[year][month].push(day);
                }
            });
        });

        Object.keys(tree).forEach(y => {
            Object.keys(tree[y]).forEach(m => {
                tree[y][m].sort((a, b) => parseInt(a) - parseInt(b));
            });
        });

        setDateTree(tree);

        const savedStateJson = localStorage.getItem('date_selector_last');
        let savedState = null;
        try { savedState = savedStateJson ? JSON.parse(savedStateJson) : null; } catch (e) {}

        const years = Object.keys(tree).sort((a, b) => parseInt(b) - parseInt(a));
        
        if (years.length > 0) {
            let targetYear = years[0];
            if (savedState && savedState.year && tree[savedState.year]) targetYear = savedState.year;
            
            setSelectedYear(targetYear);
            
            const months = Object.keys(tree[targetYear]).sort((a, b) => (MONTH_MAP[a] || 0) - (MONTH_MAP[b] || 0));
            if (months.length > 0) {
                let targetMonth = months[0];
                if (savedState && savedState.month && tree[targetYear][savedState.month]) targetMonth = savedState.month;

                setSelectedMonth(targetMonth);
                
                const days = tree[targetYear][targetMonth]; 
                if (days.length > 0) {
                    let targetDay = days[0];
                    if (savedState && savedState.day && days.includes(savedState.day)) targetDay = savedState.day;
                    setSelectedDay(targetDay);
                } else {
                    setSelectedDay('');
                }
            } else {
                setSelectedMonth('');
                setSelectedDay('');
            }
        }
    }, [isOpen, photos]);

    const handleYearChange = (year: string) => {
        setSelectedYear(year);
        const months = getAvailableMonths(year);
        if (months.length > 0) {
            const newMonth = months[0].value;
            setSelectedMonth(newMonth);
            const days = getAvailableDays(year, newMonth);
            if (days.length > 0) setSelectedDay(days[0].value);
            else setSelectedDay('');
        } else {
            setSelectedMonth('');
            setSelectedDay('');
        }
    };

    const handleMonthChange = (month: string) => {
        setSelectedMonth(month);
        const days = getAvailableDays(selectedYear, month);
        if (days.length > 0) setSelectedDay(days[0].value);
        else setSelectedDay('');
    };

    useEffect(() => {
        if (selectedYear && selectedMonth && selectedDay) {
            localStorage.setItem('date_selector_last', JSON.stringify({
                year: selectedYear,
                month: selectedMonth,
                day: selectedDay
            }));
        }
    }, [selectedYear, selectedMonth, selectedDay]);

    const getAvailableYears = () => {
        return Object.keys(dateTree)
            .sort((a, b) => parseInt(b) - parseInt(a)) 
            .map(y => ({ label: y, value: y }));
    };

    const getAvailableMonths = (year: string) => {
        if (!dateTree[year]) return [];
        return Object.keys(dateTree[year])
            .sort((a, b) => (MONTH_MAP[a] || 0) - (MONTH_MAP[b] || 0))
            .map(m => ({ label: m.charAt(0).toUpperCase() + m.slice(1), value: m }));
    };

    const getAvailableDays = (year: string, month: string) => {
        if (!dateTree[year] || !dateTree[year][month]) return [];
        return dateTree[year][month].map(d => ({ label: d, value: d }));
    };

    const handleConfirm = () => {
        if (selectedYear && selectedMonth && selectedDay) {
            const queryTag = `${selectedDay} ${selectedMonth} ${selectedYear}`;
            if (onSelect) {
                onSelect(queryTag);
            } else {
                navigate('/search', { state: { autoSearchTag: queryTag } });
            }
            onClose();
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in" onClick={onClose}>
            <div 
                className="bg-white dark:bg-[#1c1c1e] w-full max-w-lg rounded-3xl shadow-2xl flex flex-col border border-neutral-200 dark:border-white/10 overflow-hidden relative"
                onClick={e => e.stopPropagation()}
            >
                <div className="p-6 border-b border-neutral-200 dark:border-white/10 flex justify-between items-center bg-neutral-50 dark:bg-neutral-900">
                    <h3 className="text-xl font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                        <IconCalendar className="text-blue-500" /> Macchina del Tempo
                    </h3>
                    <button onClick={onClose} className="p-2 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-full transition-colors"><IconClose /></button>
                </div>

                <div className="p-8 bg-white dark:bg-[#151515]">
                    {Object.keys(dateTree).length === 0 ? (
                        <div className="text-center text-neutral-500 py-10">
                            Nessuna foto con data trovata.
                        </div>
                    ) : (
                        <div className="flex gap-4">
                            <div className="flex-1">
                                <Roller 
                                    label="Anno"
                                    items={getAvailableYears()} 
                                    selectedValue={selectedYear} 
                                    onChange={handleYearChange} 
                                />
                            </div>
                            <div className="flex-[1.5]">
                                <Roller 
                                    label="Mese"
                                    items={getAvailableMonths(selectedYear)} 
                                    selectedValue={selectedMonth} 
                                    onChange={handleMonthChange} 
                                />
                            </div>
                            <div className="flex-1">
                                <Roller 
                                    label="Giorno"
                                    items={getAvailableDays(selectedYear, selectedMonth)} 
                                    selectedValue={selectedDay} 
                                    onChange={setSelectedDay} 
                                />
                            </div>
                        </div>
                    )}
                </div>

                <div className="p-6 border-t border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-900 flex justify-center">
                    <button 
                        onClick={handleConfirm}
                        disabled={!selectedDay}
                        className="w-full py-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-2xl font-bold text-lg shadow-lg shadow-blue-600/20 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                        <IconCheck className="w-6 h-6" /> {onSelect ? "SELEZIONA DATA" : "VAI ALLA DATA"}
                    </button>
                </div>
            </div>
        </div>
    );
};
