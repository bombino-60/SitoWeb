
import React, { useState, useRef, useEffect } from 'react';
import { MenuItem } from '../../types';
import { IconChevronDown, IconChevronRight, IconGrid, IconFolder, IconFolderOpen } from '../Icons';

interface MenuTreeSelectorProps {
    items: MenuItem[];
    selectedId: string;
    onSelect: (id: string) => void;
    disabledId?: string | null;
}

export const MenuTreeSelector: React.FC<MenuTreeSelectorProps> = ({ items, selectedId, onSelect, disabledId }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const toggleExpand = (id: string, e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const newExpanded = new Set(expanded);
        if (newExpanded.has(id)) {
            newExpanded.delete(id);
        } else {
            newExpanded.add(id);
        }
        setExpanded(newExpanded);
    };

    const getSelectedLabel = () => {
        if (!selectedId) return "Radice (Principale)";
        const findLabel = (nodes: MenuItem[]): string | null => {
            for (const node of nodes) {
                if (node.id === selectedId) return node.label;
                if (node.children) {
                    const found = findLabel(node.children);
                    if (found) return found;
                }
            }
            return null;
        };
        return findLabel(items) || "Selezionato (Non trovato)";
    };

    const renderTreeNodes = (nodes: MenuItem[], depth: number = 0) => {
        return nodes.map(node => {
            if (disabledId && node.id === disabledId) return null;

            const hasChildren = node.children && node.children.length > 0;
            const isExpanded = expanded.has(node.id);
            const isSelected = selectedId === node.id;

            return (
                <div key={node.id} className="select-none">
                    <div 
                        className={`flex items-center py-2 px-3 cursor-pointer transition-colors ${isSelected ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-bold' : 'hover:bg-neutral-100 dark:hover:bg-white/5 text-neutral-700 dark:text-neutral-300'}`}
                        onClick={() => {
                            onSelect(node.id);
                            setIsOpen(false);
                        }}
                    >
                        <div style={{ width: depth * 20 }} className="shrink-0"></div>
                        <div 
                            className={`w-6 h-6 flex items-center justify-center rounded-md mr-1 hover:bg-black/5 dark:hover:bg-white/10 transition-colors ${hasChildren ? 'text-neutral-500' : 'opacity-0 pointer-events-none'}`}
                            onClick={(e) => hasChildren && toggleExpand(node.id, e)}
                        >
                            {isExpanded ? <IconChevronDown /> : <IconChevronRight />}
                        </div>
                        <div className={`mr-2 ${isSelected ? 'text-blue-600' : 'text-neutral-400'}`}>
                            {isExpanded ? <IconFolderOpen /> : <IconFolder />}
                        </div>
                        <span className="truncate text-sm">{node.label}</span>
                    </div>
                    {hasChildren && isExpanded && (
                        <div className="border-l border-neutral-200 dark:border-white/5 ml-[calc(1.25rem+10px)]">
                            {renderTreeNodes(node.children!, depth + 1)}
                        </div>
                    )}
                </div>
            );
        });
    };

    return (
        <div className="relative w-full" ref={containerRef}>
            <div 
                className="w-full glass-input rounded-xl p-3 text-sm cursor-pointer flex justify-between items-center bg-white dark:bg-black/20"
                onClick={() => setIsOpen(!isOpen)}
            >
                <div className="flex items-center gap-2 truncate">
                    <span className={`w-2 h-2 rounded-full ${selectedId ? 'bg-blue-500' : 'bg-neutral-400'}`}></span>
                    <span className="text-neutral-900 dark:text-white font-medium">{getSelectedLabel()}</span>
                </div>
                <div className={`text-neutral-500 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}>
                    <IconChevronDown />
                </div>
            </div>

            {isOpen && (
                <div className="absolute top-full left-0 w-full mt-2 bg-white dark:bg-[#1c1c1e] border border-neutral-200 dark:border-white/10 rounded-xl shadow-2xl z-50 max-h-80 overflow-y-auto animate-fade-in custom-scrollbar">
                    <div 
                        className={`flex items-center py-2.5 px-3 cursor-pointer border-b border-neutral-100 dark:border-white/5 ${!selectedId ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 font-bold' : 'hover:bg-neutral-50 dark:hover:bg-white/5 text-neutral-700 dark:text-neutral-300'}`}
                        onClick={() => {
                            onSelect(""); 
                            setIsOpen(false);
                        }}
                    >
                        <div className="w-6 mr-1"></div>
                        <div className="mr-2"><IconGrid /></div>
                        <span className="text-sm">Radice (Principale)</span>
                    </div>
                    <div className="py-1">
                        {renderTreeNodes(items)}
                    </div>
                </div>
            )}
        </div>
    );
};