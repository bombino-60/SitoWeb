
import React, { useState, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MenuItem } from '../types';
import { 
    IconLock, IconChevronRight, IconChevronDown, IconSettings, IconLogOut, 
    IconUser, IconLayoutTop, IconLayoutSidebar, IconSun, IconMoon, 
    IconSearch, IconMenu, IconCalendar, IconMap, IconFilter, IconClose, IconTag, IconFilterOff
} from './Icons';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';

// Helper to check if any menu item is a Calendar type
const hasCalendarItem = (items: MenuItem[]): boolean => {
    return items.some(i => i.isCalendar === true || (i.children && hasCalendarItem(i.children)));
};

// Interface for Breadcrumb Data passed from pages
export interface BreadcrumbData {
    segments: { label: string; url: string }[];
    currentLabel?: string;
    countLabel?: string;
    description?: string;
    tags?: string[]; // For drill-down in header
    activeFilters?: string[]; // For drill-down
    onToggleFilter?: (tag: string) => void;
    onClearFilters?: () => void;
}

// ... MenuLinkItem ...
export const MenuLinkItem: React.FC<{ 
    item: MenuItem; 
    depth?: number; 
    activeId: string | null;
    onNavigate: () => void;
    parentPath?: string;
    onOpenDateSelector?: () => void; // New prop for calendar mode
}> = ({ item, depth = 0, activeId, onNavigate, parentPath = "", onOpenDateSelector }) => {
    const { homeConfig } = useApp();
    const enableRewrite = homeConfig.enableUrlRewrite || false;
    
    const isActive = activeId === item.id;
    const hasChildren = item.children && item.children.length > 0;

    const isChildActive = useMemo(() => {
        if (!activeId) return false;
        const check = (nodes: MenuItem[]): boolean => {
            return nodes.some(n => n.id === activeId || (n.children && check(n.children)));
        };
        return hasChildren ? check(item.children!) : false;
    }, [item, activeId, hasChildren]);

    const [isOpen, setIsOpen] = useState(isActive || isChildActive);

    const handleToggle = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (hasChildren) setIsOpen(!isOpen);
    };

    const handleClick = (e: React.MouseEvent) => {
        if (item.isCalendar && onOpenDateSelector) {
            e.preventDefault();
            onOpenDateSelector();
            onNavigate(); // Close mobile menu if open
        } else {
            onNavigate();
        }
    };

    let targetLink = "/";
    if (item.tagFilter !== 'all' && item.id !== 'm1') {
        if (enableRewrite) {
            targetLink = parentPath ? `${parentPath}/${item.tagFilter}` : `/${item.tagFilter}`;
        } else {
            targetLink = `/menu/${item.id}`;
        }
    }

    return (
        <div className="flex flex-col mb-1">
            <div className="flex items-center group/item relative">
                <Link
                    to={item.isCalendar ? '#' : targetLink}
                    className={`relative overflow-hidden flex-1 flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all duration-200 select-none app-font-menu group-hover/item:shadow-md ${
                        isActive 
                            ? 'text-blue-600 dark:text-blue-400 font-semibold' 
                            : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                    }`}
                    style={{ paddingLeft: `${(depth + 1) * 12}px` }}
                    onClick={handleClick}
                >
                    <div className="absolute inset-[-100%] bg-[conic-gradient(from_0deg,transparent_0_320deg,#ef4444_360deg)] dark:bg-[conic-gradient(from_0deg,transparent_0_320deg,#fbbf24_360deg)] animate-[spin_2s_linear_infinite] opacity-0 group-hover/item:opacity-100 transition-opacity duration-300" />
                    <div className={`absolute inset-[1px] rounded-[10px] transition-colors duration-200 ${isActive ? 'bg-blue-50 dark:bg-[#1a1a1a]' : 'bg-white dark:bg-neutral-900'}`} />
                    <span className="relative z-10 flex-1 truncate flex items-center gap-2">
                        {item.isPrivate && <IconLock width={12} height={12} className="text-amber-500" />}
                        {item.label}
                    </span>
                    {isActive && <div className="relative z-10 w-1.5 h-1.5 rounded-full bg-blue-50 shadow-[0_0_8px_rgba(59,130,246,0.8)] shrink-0"></div>}
                </Link>
                {hasChildren && (
                    <button onClick={handleToggle} className="relative z-20 p-2.5 ml-1 rounded-xl transition-colors text-neutral-400 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/5">
                        <span className={`block transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`}><IconChevronRight width={14} height={14} /></span>
                    </button>
                )}
            </div>
            {/* DEFERRED LOADING: Render children only when open to save DOM nodes and memory */}
            {isOpen && hasChildren && (
                <div className="grid grid-rows-[1fr] transition-all duration-300 ease-in-out animate-fade-in">
                    <div className="overflow-hidden">
                        {item.children!.map(child => <MenuLinkItem key={child.id} item={child} depth={depth + 1} activeId={activeId} onNavigate={onNavigate} parentPath={targetLink} onOpenDateSelector={onOpenDateSelector} />)}
                    </div>
                </div>
            )}
        </div>
    );
};

const TopMenuItemRecursive: React.FC<{ item: MenuItem; depth: number; parentPath?: string; onOpenDateSelector?: () => void }> = ({ item, depth, parentPath = "", onOpenDateSelector }) => {
    const { homeConfig } = useApp();
    const enableRewrite = homeConfig.enableUrlRewrite || false;
    const childCount = item.children?.length || 0;
    const hasChildren = childCount > 0;
    const isMegaMenu = childCount > 10;
    
    let targetLink = "/";
    if (item.tagFilter !== 'all' && item.id !== 'm1') {
        if (enableRewrite) targetLink = parentPath ? `${parentPath}/${item.tagFilter}` : `/${item.tagFilter}`;
        else targetLink = `/menu/${item.id}`;
    }

    const handleClick = (e: React.MouseEvent) => {
        if (item.isCalendar && onOpenDateSelector) {
            e.preventDefault();
            onOpenDateSelector();
        }
    };

    let groupName = "group/level1";
    let hoverTrigger = "group-hover/level1:block";
    if (depth === 2) { groupName = "group/level2"; hoverTrigger = "group-hover/level2:block"; }
    else if (depth === 3) { groupName = "group/level3"; hoverTrigger = "group-hover/level3:block"; }

    return (
        <div className={`relative w-full ${groupName}`}>
             <Link to={item.isCalendar ? '#' : targetLink} onClick={handleClick} className="relative overflow-hidden flex items-center justify-between px-5 py-3 text-xs font-bold uppercase tracking-widest text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white transition-colors w-full whitespace-nowrap app-font-menu group/item">
                <div className="absolute inset-[-100%] bg-[conic-gradient(from_0deg,transparent_0_320deg,#ef4444_360deg)] dark:bg-[conic-gradient(from_0deg,transparent_0_320deg,#fbbf24_360deg)] animate-[spin_2s_linear_infinite] opacity-0 group-hover/item:opacity-100 transition-opacity duration-300" />
                <div className="absolute inset-[1px] bg-white dark:bg-neutral-900" />
                <span className="relative z-10 truncate pr-4 flex items-center gap-2">
                    {item.isPrivate && <IconLock width={10} height={10} className="text-amber-500" />}
                    {item.label}
                </span>
                {hasChildren && <span className="relative z-10 text-neutral-400 dark:text-neutral-600"><IconChevronRight width={10} height={10} /></span>}
            </Link>
            {hasChildren && (
                <div className={`absolute left-full top-0 hidden ${hoverTrigger} bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-white/10 shadow-xl min-w-[200px] z-50 animate-fade-in -ml-1`}>
                    <div className={`py-2 ${isMegaMenu ? 'grid gap-x-6 w-max p-2' : ''}`} style={isMegaMenu ? { gridTemplateRows: 'repeat(10, min-content)', gridAutoFlow: 'column' } : {}}>
                        {item.children?.map(child => <TopMenuItemRecursive key={child.id} item={child} depth={1 + 1} parentPath={targetLink} onOpenDateSelector={onOpenDateSelector} />)}
                    </div>
                </div>
            )}
        </div>
    );
}

const TopMenuItem: React.FC<{ item: MenuItem; onOpenDateSelector?: () => void }> = ({ item, onOpenDateSelector }) => {
    const { homeConfig } = useApp();
    const enableRewrite = homeConfig.enableUrlRewrite || false;
    const childCount = item.children?.length || 0;
    const hasChildren = childCount > 0;
    const isMegaMenu = childCount > 10;
    
    let targetLink = "/";
    if (item.tagFilter !== 'all' && item.id !== 'm1') {
        if (enableRewrite) targetLink = `/${item.tagFilter}`;
        else targetLink = `/menu/${item.id}`;
    }
        
    const location = useLocation();
    const isHome = item.tagFilter === 'all' || item.label.toLowerCase() === 'home';
    const isActive = location.pathname === targetLink || (targetLink !== '/' && location.pathname.startsWith(targetLink));

    const handleClick = (e: React.MouseEvent) => {
        if (item.isCalendar && onOpenDateSelector) {
            e.preventDefault();
            onOpenDateSelector();
        }
    };

    return (
        <div className="relative group h-full flex items-center">
            <Link to={item.isCalendar ? '#' : targetLink} onClick={handleClick} className={`relative overflow-hidden px-4 py-2 transition-colors group/item flex items-center gap-1 rounded ${isHome ? '' : ''}`}>
                <div className="absolute inset-[-100%] bg-[conic-gradient(from_0deg,transparent_0_320deg,#ef4444_360deg)] dark:bg-[conic-gradient(from_0deg,transparent_0_320deg,#fbbf24_360deg)] animate-[spin_2s_linear_infinite] opacity-0 group-hover/item:opacity-100 transition-opacity duration-300" />
                <div className={`absolute inset-[1px] rounded-[3px] transition-colors ${isHome ? 'bg-white dark:bg-neutral-900' : 'bg-white dark:bg-neutral-900'}`} />
                <span className={`relative z-10 text-xs font-bold uppercase tracking-[0.2em] transition-colors flex items-center gap-1 app-font-menu ${isActive ? 'text-black dark:text-white' : 'text-neutral-500 dark:text-neutral-400 group-hover/item:text-black dark:group-hover/item:text-white'}`}>
                    {item.isPrivate && <IconLock width={10} height={10} className="text-amber-500" />}
                    {item.label}
                </span>
                {hasChildren && <div className="relative z-10"><IconChevronDown width={10} height={10} className="text-neutral-400 dark:text-neutral-600 group-hover/item:text-black dark:group-hover/item:text-white transition-colors ml-1" /></div>}
            </Link>
            {hasChildren && (
                <div className="absolute top-full left-0 hidden group-hover:block pt-4 z-50 animate-fade-in">
                    <div className="bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md border-t border-neutral-200 dark:border-white/10 shadow-2xl min-w-[220px]">
                        <div className={`py-2 ${isMegaMenu ? 'grid gap-x-6 w-max p-4' : ''}`} style={isMegaMenu ? { gridTemplateRows: 'repeat(10, min-content)', gridAutoFlow: 'column' } : {}}>
                            {item.children?.map(child => <TopMenuItemRecursive key={child.id} item={child} depth={1} parentPath={targetLink} onOpenDateSelector={onOpenDateSelector} />)}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

// --- SIDEBAR COMPONENT ---
export const Sidebar: React.FC<{
    menuItems: MenuItem[];
    onThemeToggle: () => void;
    theme: string;
    onLoginClick: () => void;
    activeId: string | null;
    onLayoutToggle: () => void;
    logoUrl?: string;
    onOpenDateSelector: () => void;
    onOpenMap: () => void;
    breadcrumbs?: BreadcrumbData; 
}> = ({ menuItems, onThemeToggle, theme, onLoginClick, activeId, onLayoutToggle, logoUrl, onOpenDateSelector, onOpenMap, breadcrumbs }) => {
    const { user, logout } = useAuth();
    const { homeConfig, menuItems: allMenuItems } = useApp();
    const displayTitle = homeConfig.siteTitle || "Bombacci.it";

    const hasCalendar = useMemo(() => hasCalendarItem(allMenuItems), [allMenuItems]);
    const isAdmin = user || homeConfig.isDevMode;

    return (
        <aside className="hidden md:flex flex-col w-72 h-screen fixed left-0 top-0 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white border-r border-neutral-200 dark:border-white/5 z-40 transition-colors duration-300">
            <div className="p-8 pb-6">
                <Link to="/" className="block group">
                    {logoUrl ? (
                        <img src={logoUrl} alt="Site Logo" className="w-auto max-w-full h-auto object-contain" />
                    ) : (
                        <h1 className="text-3xl font-serif italic font-medium tracking-wide text-neutral-900 dark:text-white group-hover:text-neutral-600 dark:group-hover:text-neutral-300 transition-colors">
                            {displayTitle}
                        </h1>
                    )}
                </Link>
            </div>
            
            {/* Sidebar Path Display if active */}
            {breadcrumbs && (
                <div className="px-6 pb-4 mb-2 border-b border-neutral-100 dark:border-white/5">
                    <div className="text-[10px] uppercase font-bold text-neutral-400 tracking-wider mb-1">Tu sei qui:</div>
                    <nav className="flex flex-wrap items-center gap-1 text-xs">
                        <Link to="/" className="text-neutral-500 hover:text-blue-500 dark:text-neutral-400 dark:hover:text-blue-400">HOME</Link>
                        {breadcrumbs.segments.map((seg, i) => (
                            <React.Fragment key={i}>
                                <span className="text-neutral-300">/</span>
                                <Link to={seg.url} className="font-bold text-neutral-800 dark:text-white hover:text-blue-600">{seg.label}</Link>
                            </React.Fragment>
                        ))}
                    </nav>
                    {breadcrumbs.countLabel && <div className="text-[10px] text-neutral-400 mt-1">{breadcrumbs.countLabel}</div>}
                </div>
            )}

            <div className="flex-1 overflow-y-auto px-4 py-2 scrollbar-hide">
                <div className="mb-6">
                    <Link to="/search" className="relative group overflow-hidden flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white transition-colors mb-4">
                         <div className="absolute inset-[-100%] bg-[conic-gradient(from_0deg,transparent_0_320deg,#ef4444_360deg)] dark:bg-[conic-gradient(from_0deg,transparent_0_320deg,#fbbf24_360deg)] animate-[spin_2s_linear_infinite] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                         <div className="absolute inset-[1px] rounded-[10px] bg-white dark:bg-neutral-900" />
                         <div className="relative z-10 flex items-center gap-3 w-full">
                            <IconSearch width={16} height={16} />
                            <span className="font-medium uppercase tracking-widest text-xs">Cerca</span>
                         </div>
                    </Link>
                    {menuItems.map(item => <MenuLinkItem key={item.id} item={item} activeId={activeId} onNavigate={() => {}} onOpenDateSelector={onOpenDateSelector} />)}
                    
                    {/* TOOLS */}
                    <div className="mt-4 pt-4 border-t border-neutral-100 dark:border-white/5 grid grid-cols-2 gap-2">
                        {!hasCalendar && (
                            <button onClick={onOpenDateSelector} className="flex flex-col items-center justify-center gap-1 px-2 py-3 bg-neutral-50 dark:bg-white/5 hover:bg-blue-50 dark:hover:bg-blue-900/20 text-neutral-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors rounded-xl group">
                                <IconCalendar width={18} height={18} />
                                <span className="text-[10px] font-bold uppercase tracking-wider">Calendario</span>
                            </button>
                        )}
                        <button onClick={onOpenMap} className="flex flex-col items-center justify-center gap-1 px-2 py-3 bg-neutral-50 dark:bg-white/5 hover:bg-green-50 dark:hover:bg-green-900/20 text-neutral-500 hover:text-green-600 dark:hover:text-green-400 transition-colors rounded-xl group"><IconMap width={18} height={18} /><span className="text-[10px] font-bold uppercase tracking-wider">Mappa</span></button>
                    </div>
                </div>
            </div>
            <div className="p-6 border-t border-neutral-200 dark:border-white/5 bg-neutral-50 dark:bg-black/20">
                <div className="flex items-center justify-between gap-2">
                    <button onClick={onThemeToggle} className="p-2 rounded-lg hover:bg-white dark:hover:bg-white/10 text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white transition-colors shadow-sm dark:shadow-none bg-white dark:bg-transparent border border-neutral-200 dark:border-transparent"><IconMoon width={18} height={18} /></button>
                    <button onClick={onLayoutToggle} className="p-2 rounded-lg hover:bg-white dark:hover:bg-white/10 text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white transition-colors shadow-sm dark:shadow-none bg-white dark:bg-transparent border border-neutral-200 dark:border-transparent"><IconLayoutTop width={18} height={18} /></button>
                    <div className="w-px h-6 bg-neutral-300 dark:bg-white/10 mx-1"></div>
                    {isAdmin ? (
                        <div className="flex items-center gap-2">
                            <Link to="/admin" className="p-2 rounded-lg hover:bg-white dark:hover:bg-white/10 text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white transition-colors"><IconSettings width={18} height={18} /></Link>
                            <button onClick={() => logout()} className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 text-neutral-500 dark:text-neutral-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"><IconLogOut width={18} height={18} /></button>
                        </div>
                    ) : (
                        <button onClick={onLoginClick} className="flex items-center gap-2 px-4 py-2 bg-neutral-900 dark:bg-white text-white dark:text-black rounded-lg text-xs font-bold hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors"><IconUser width={14} height={14} /> Login</button>
                    )}
                </div>
            </div>
        </aside>
    );
};

export const TopNavigation: React.FC<{
    menuItems: MenuItem[];
    onThemeToggle: () => void;
    theme: string;
    onLayoutToggle: () => void;
    layout: string;
    onLoginClick: () => void;
    logoUrl?: string;
    onOpenDateSelector: () => void;
    onOpenMap: () => void;
    breadcrumbs?: BreadcrumbData; 
}> = ({ menuItems, onThemeToggle, theme, onLayoutToggle, layout, onLoginClick, logoUrl, onOpenDateSelector, onOpenMap, breadcrumbs }) => {
    const { user, logout } = useAuth();
    const { homeConfig, menuItems: allMenuItems } = useApp();
    const displayTitle = homeConfig.siteTitle || "Bombacci.it";
    const isAdmin = user || homeConfig.isDevMode;

    const hasCalendar = useMemo(() => hasCalendarItem(allMenuItems), [allMenuItems]);

    return (
        <header className="hidden md:flex flex-col fixed top-0 left-0 right-0 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md border-b border-neutral-200 dark:border-white/5 z-40 transition-all duration-300 shadow-sm">
            {/* Main Nav Row */}
            <div className="flex items-center justify-between px-10 h-20 w-full max-w-[1920px] mx-auto">
                <div className="flex items-center gap-12 h-full">
                    <Link to="/" className="block group">
                        {logoUrl ? (
                            <img src={logoUrl} alt="Site Logo" className="max-h-16 w-auto object-contain" />
                        ) : (
                            <h1 className="text-3xl font-serif italic font-medium tracking-wide text-neutral-900 dark:text-white group-hover:text-neutral-600 dark:group-hover:text-neutral-300 transition-colors">
                                {displayTitle}
                            </h1>
                        )}
                    </Link>
                    <nav className="flex items-center gap-2 h-full">
                        {menuItems.map(item => <TopMenuItem key={item.id} item={item} onOpenDateSelector={onOpenDateSelector} />)}
                        
                        <div className="flex items-center border-l border-neutral-200 dark:border-white/10 ml-4 pl-4 gap-1">
                            {!hasCalendar && (
                                <button onClick={onOpenDateSelector} className="p-2 hover:bg-neutral-100 dark:hover:bg-white/5 rounded-full transition-colors text-neutral-500 hover:text-blue-600 dark:hover:text-blue-400" title="Calendario"><IconCalendar width={18} height={18} /></button>
                            )}
                            <button onClick={onOpenMap} className="p-2 hover:bg-neutral-100 dark:hover:bg-white/5 rounded-full transition-colors text-neutral-500 hover:text-green-600 dark:hover:text-green-400" title="Mappa Foto"><IconMap width={18} height={18} /></button>
                        </div>
                    </nav>
                </div>
                <div className="flex items-center gap-4">
                    <Link to="/search" className="p-2 rounded-full text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors" title="Cerca"><IconSearch width={18} height={18} /></Link>
                    <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-800/50 rounded-full p-1 border border-neutral-200 dark:border-white/5">
                        <button onClick={onThemeToggle} className="p-2 rounded-full text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white hover:bg-white dark:hover:bg-white/10 transition-colors">{theme === 'light' ? <IconMoon width={16} height={16} /> : <IconSun width={16} height={16} />}</button>
                        <button onClick={onLayoutToggle} className="p-2 rounded-full text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white hover:bg-white dark:hover:bg-white/10 transition-colors"><IconLayoutSidebar width={16} height={16} /></button>
                    </div>
                    {isAdmin ? (
                        <div className="flex items-center gap-2 pl-4 border-l border-neutral-200 dark:border-white/10">
                            <Link to="/admin" className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-white/10 text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white transition-colors"><IconSettings width={18} height={18} /></Link>
                            <button onClick={() => logout()} className="p-2 rounded-full hover:bg-red-50 dark:hover:bg-red-900/30 text-neutral-500 dark:text-neutral-500 hover:text-red-500 dark:hover:text-red-400 transition-colors"><IconLogOut width={18} height={18} /></button>
                        </div>
                    ) : (
                        <button onClick={onLoginClick} className="ml-4 px-5 py-2 bg-neutral-900 dark:bg-white text-white dark:text-black rounded text-xs font-bold hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors uppercase tracking-wider">Login</button>
                    )}
                </div>
            </div>

            {/* INTEGRATED BREADCRUMB BAR (Only if provided) */}
            {breadcrumbs && (
                <div className="w-full border-t border-neutral-100 dark:border-white/5 bg-neutral-50/50 dark:bg-black/20">
                    <div className="max-w-[1920px] mx-auto px-10 py-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
                        
                        {/* Breadcrumb Path */}
                        <nav className="flex items-center flex-wrap gap-x-2 gap-y-1 text-[10px] md:text-xs font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400 app-font-path">
                            <Link to="/" className="hover:text-blue-500 dark:hover:text-blue-400 transition-colors">HOME</Link>
                            {breadcrumbs.segments.map((seg, idx) => {
                                const isLast = idx === breadcrumbs.segments.length - 1;
                                return (
                                    <React.Fragment key={seg.url}>
                                        <span className="opacity-40">/</span>
                                        {isLast ? (
                                            <span className="text-neutral-900 dark:text-white cursor-default">{seg.label}</span>
                                        ) : (
                                            <Link to={seg.url} className="hover:text-blue-500 dark:hover:text-blue-400 transition-colors">
                                                {seg.label}
                                            </Link>
                                        )}
                                    </React.Fragment>
                                );
                            })}
                            
                            {breadcrumbs.countLabel && (
                                <span className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-neutral-400 ml-1">
                                    ({breadcrumbs.countLabel})
                                </span>
                            )}

                            {breadcrumbs.description && (
                                <>
                                    <span className="text-neutral-300 dark:text-neutral-700 mx-3 hidden sm:inline transform translate-y-[1px]">|</span>
                                    <span className="text-neutral-800 dark:text-neutral-100 normal-case tracking-normal font-medium text-sm md:text-xl">
                                        {breadcrumbs.description}
                                    </span>
                                </>
                            )}
                        </nav>

                        {/* Drill Down Filters (Right Side) */}
                        {((breadcrumbs.tags && breadcrumbs.tags.length > 0) || (breadcrumbs.activeFilters && breadcrumbs.activeFilters.length > 0)) && (
                            <div className="flex flex-wrap gap-2 md:justify-end items-center">
                                {/* Active Filters */}
                                {breadcrumbs.activeFilters?.map(tag => (
                                    <button 
                                        key={tag}
                                        onClick={() => breadcrumbs.onToggleFilter?.(tag)}
                                        className="px-2 py-1 bg-blue-600 text-white border border-blue-600 rounded-full text-[10px] font-bold hover:bg-blue-700 transition-colors flex items-center gap-1 uppercase tracking-wide"
                                    >
                                        <IconFilter width={8} height={8} /> {tag} <IconClose width={8} height={8} />
                                    </button>
                                ))}

                                {/* Suggestions */}
                                {breadcrumbs.tags && breadcrumbs.tags.map(tag => (
                                    <button 
                                        key={tag}
                                        onClick={() => breadcrumbs.onToggleFilter?.(tag)}
                                        className="px-2 py-1 bg-white dark:bg-white/5 border border-neutral-200 dark:border-white/10 rounded-full text-[10px] font-bold text-neutral-600 dark:text-neutral-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-1 uppercase tracking-wide"
                                    >
                                        <IconTag width={8} height={8} /> {tag}
                                    </button>
                                ))}
                                
                                {breadcrumbs.activeFilters && breadcrumbs.activeFilters.length > 0 && (
                                    <button 
                                        onClick={breadcrumbs.onClearFilters}
                                        className="px-2 py-1 text-red-500 hover:text-red-700 dark:hover:text-red-400 text-[10px] font-bold transition-colors"
                                    >
                                        <IconFilterOff width={10} height={10} />
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </header>
    );
};

export const MobileHeader: React.FC<{ 
    onOpenMenu: () => void; 
    logoUrl?: string; 
    onOpenDateSelector: () => void; 
    onOpenMap: () => void;
    breadcrumbs?: BreadcrumbData; 
}> = ({ onOpenMenu, logoUrl, onOpenDateSelector, onOpenMap, breadcrumbs }) => {
    // ... Same as previous implementation ...
    const { homeConfig, menuItems } = useApp();
    const displayTitle = homeConfig.siteTitle || "Bombacci.it";

    const hasCalendar = useMemo(() => hasCalendarItem(menuItems), [menuItems]);

    return (
        <div className="md:hidden fixed top-0 left-0 right-0 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-xl border-b border-neutral-200 dark:border-white/10 z-40 transition-colors duration-300 flex flex-col">
            <div className="h-16 flex items-center justify-between px-6">
                <Link to="/">
                    {logoUrl ? (
                        <img src={logoUrl} alt="Site Logo" className="max-h-12 w-auto object-contain" />
                    ) : (
                        <span className="text-2xl font-serif italic font-medium tracking-wide text-neutral-900 dark:text-white">{displayTitle}</span>
                    )}
                </Link>
                <div className="flex items-center gap-1">
                    {!hasCalendar && (
                        <button onClick={onOpenDateSelector} className="p-2 rounded-full text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white"><IconCalendar width={20} height={20} /></button>
                    )}
                    <button onClick={onOpenMap} className="p-2 rounded-full text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white"><IconMap width={20} height={20} /></button>
                    <Link to="/search" className="p-2 rounded-full text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white"><IconSearch width={20} height={20} /></Link>
                    <button onClick={onOpenMenu} className="p-2 text-neutral-900 dark:text-neutral-400 hover:text-black dark:hover:text-white"><IconMenu width={24} height={24} /></button>
                </div>
            </div>

            {/* Mobile Breadcrumb (Integrated) */}
            {breadcrumbs && (
                <div className="px-6 pb-3 border-t border-neutral-100 dark:border-white/5 pt-2 bg-neutral-50/50 dark:bg-black/20">
                    <nav className="flex items-center flex-wrap gap-x-2 gap-y-1 text-[10px] font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400 app-font-path">
                        <Link to="/">HOME</Link>
                        {breadcrumbs.segments.map((seg, idx) => (
                            <React.Fragment key={seg.url}>
                                <span>/</span>
                                {idx === breadcrumbs.segments.length - 1 ? (
                                    <span className="text-neutral-900 dark:text-white">{seg.label}</span>
                                ) : (
                                    <Link to={seg.url}>{seg.label}</Link>
                                )}
                            </React.Fragment>
                        ))}
                    </nav>
                    {/* Tags row for mobile */}
                    {((breadcrumbs.tags && breadcrumbs.tags.length > 0) || (breadcrumbs.activeFilters && breadcrumbs.activeFilters.length > 0)) && (
                        <div className="flex flex-wrap gap-2 mt-2">
                            {/* Active Filters */}
                            {breadcrumbs.activeFilters?.map(tag => (
                                <button 
                                    key={tag}
                                    onClick={() => breadcrumbs.onToggleFilter?.(tag)}
                                    className="px-2 py-1 bg-blue-600 text-white border border-blue-600 rounded-full text-[10px] font-bold flex items-center gap-1"
                                >
                                    <IconFilter width={8} height={8} /> {tag} <IconClose width={8} height={8} />
                                </button>
                            ))}

                            {/* Suggestions */}
                            {breadcrumbs.tags && breadcrumbs.tags.slice(0, 3).map(tag => (
                                <button key={tag} onClick={() => breadcrumbs.onToggleFilter?.(tag)} className="px-2 py-1 bg-white dark:bg-white/5 border border-neutral-200 dark:border-white/10 rounded-full text-[10px] font-bold text-neutral-600 dark:text-neutral-300">
                                    #{tag}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
    