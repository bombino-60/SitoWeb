
import React, { useState, useEffect } from 'react';
import { HomeConfig, DesignConfig } from '../../../types';
import { IconMagic, IconSave, IconSearch, IconMenu, IconLock, IconChevronRight, IconEye, IconEyeOff, IconTag, IconFileText, IconSun, IconMoon, IconLayoutSidebar, IconLayoutTop } from '../../../components/Icons';

interface DesignTabProps {
    homeConfig: HomeConfig;
    onSaveHomeConfig: (config: HomeConfig) => Promise<void>;
    onShowToast: (msg: string) => void;
    onShowAlert: (title: string, msg: string) => void;
}

const AVAILABLE_FONTS = [
    'Inter', 
    'Roboto', 
    'Playfair Display', 
    'Lato', 
    'Montserrat', 
    'Open Sans', 
    'Merriweather',
    'Poppins', 
    'DM Sans',
    'Kodchasan', 
    'Oswald', 
    'Raleway', 
    'Nunito', 
    'Lora', 
    'Cinzel'
];

type TextPosition = 
    'top-left' | 'top-right' | 'center' | 'bottom-left' | 'bottom-right' |
    'out-top-left' | 'out-top-right' | 'out-bottom-left' | 'out-bottom-right';

export const DesignTab: React.FC<DesignTabProps> = ({ 
    homeConfig, 
    onSaveHomeConfig, 
    onShowToast, 
    onShowAlert 
}) => {
    const [config, setConfig] = useState<DesignConfig>({
        fontFamily: 'Inter',
        borderRadius: 8,
        buttonStyle: 'solid',
        uiDensity: 'comfortable',
        categoryTitlePosition: 'bottom-left',
        showCategoryTitle: true,
        showPhotoTags: true, 
        showPhotoDescription: true, // Default
        fonts: {
            menu: 'Inter',
            path: 'Inter',
            leaf: 'Inter',
            cardTitle: 'Inter'
        }
    });
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (homeConfig.design) {
            // Merge with defaults to ensure all fields exist
            setConfig({
                ...config,
                ...homeConfig.design,
                categoryTitlePosition: homeConfig.design.categoryTitlePosition || 'bottom-left',
                showCategoryTitle: homeConfig.design.showCategoryTitle !== undefined ? homeConfig.design.showCategoryTitle : true,
                showPhotoTags: homeConfig.design.showPhotoTags !== undefined ? homeConfig.design.showPhotoTags : true,
                showPhotoDescription: homeConfig.design.showPhotoDescription !== undefined ? homeConfig.design.showPhotoDescription : true,
                fonts: {
                    menu: homeConfig.design.fonts?.menu || homeConfig.design.fontFamily || 'Inter',
                    path: homeConfig.design.fonts?.path || homeConfig.design.fontFamily || 'Inter',
                    leaf: homeConfig.design.fonts?.leaf || homeConfig.design.fontFamily || 'Inter',
                    cardTitle: homeConfig.design.fonts?.cardTitle || homeConfig.design.fontFamily || 'Inter',
                }
            });
        }
    }, [homeConfig]);

    // --- DYNAMIC FONT LOADER FOR LIVE PREVIEW ---
    useEffect(() => {
        const fontSet = new Set<string>(AVAILABLE_FONTS);
        
        if (config.fontFamily) fontSet.add(config.fontFamily);
        if (config.fonts?.menu) fontSet.add(config.fonts.menu);
        if (config.fonts?.path) fontSet.add(config.fonts.path);
        if (config.fonts?.leaf) fontSet.add(config.fonts.leaf);
        if (config.fonts?.cardTitle) fontSet.add(config.fonts.cardTitle);

        const fontsToLoad = Array.from(fontSet);
        if (fontsToLoad.length === 0) return;

        const linkId = 'preview-google-fonts';
        let link = document.getElementById(linkId) as HTMLLinkElement;

        if (!link) {
            link = document.createElement('link');
            link.id = linkId;
            link.rel = 'stylesheet';
            document.head.appendChild(link);
        }

        const baseUrl = "https://fonts.googleapis.com/css2";
        const fontParams = fontsToLoad.map(font => 
            `family=${font.replace(/\s+/g, '+')}:wght@300;400;500;600;700`
        ).join('&');
        
        link.href = `${baseUrl}?${fontParams}&display=swap`;

    }, [config]); 

    const handleSave = async () => {
        setLoading(true);
        try {
            await onSaveHomeConfig({
                ...homeConfig,
                design: config
            });
            onShowToast("Design aggiornato con successo!");
        } catch (e: any) {
            onShowAlert("Errore", e.message);
        } finally {
            setLoading(false);
        }
    };

    const updateSpecificFont = (key: 'menu' | 'path' | 'leaf' | 'cardTitle', font: string) => {
        setConfig(prev => ({
            ...prev,
            fonts: {
                ...(prev.fonts || {}),
                [key]: font
            }
        }));
    };

    const selectClass = "bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 ring-blue-500/50 w-48 transition-colors text-neutral-900 dark:text-white";

    const renderFontOptions = () => (
        AVAILABLE_FONTS.map(f => (
            <option key={f} value={f} style={{ fontFamily: f }}>
                {f}
            </option>
        ))
    );

    // Smaller Button Helper
    const PositionBtn = ({ pos, current }: { pos: TextPosition, current: TextPosition }) => {
        const isActive = pos === current;
        return (
            <button
                onClick={() => setConfig({ ...config, categoryTitlePosition: pos })}
                className={`w-6 h-6 rounded-full transition-all duration-200 border flex items-center justify-center ${
                    isActive 
                        ? 'bg-blue-600 border-blue-600 scale-110 shadow-md' 
                        : 'bg-white dark:bg-neutral-800 border-neutral-300 dark:border-neutral-600 hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20'
                }`}
                title={pos.replace('out-', 'Esterno ')}
            >
               {isActive && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
            </button>
        );
    };

    // Determine mock styles based on config
    const getPreviewCardStyles = () => {
        const pos = config.categoryTitlePosition || 'bottom-left';
        const show = config.showCategoryTitle !== false;
        const isOutside = pos.startsWith('out-');
        
        // Base container class - handles alignment
        let containerClass = "flex flex-col transition-all duration-300 ";
        let gradientClass = "absolute inset-0 transition-opacity duration-500 pointer-events-none ";
        let textClass = "";

        if (isOutside) {
            // External specific logic
            containerClass += "p-2 "; // less padding for external
            textClass = "text-neutral-900 dark:text-white"; // Contrast color
            
            // Alignment
            if (pos.includes('left')) containerClass += "items-start text-left";
            else if (pos.includes('right')) containerClass += "items-end text-right";
            else containerClass += "items-center text-center"; 
            
            // Disable gradient for outside
            gradientClass += " opacity-0 hidden";
        } else {
            // Internal specific logic
            containerClass += "absolute inset-0 p-6 z-20 ";
            textClass = "text-white drop-shadow-md";

            // Alignment
            if (pos === 'top-left') containerClass += "justify-start items-start text-left";
            else if (pos === 'top-right') containerClass += "justify-start items-end text-right";
            else if (pos === 'center') containerClass += "justify-center items-center text-center";
            else if (pos === 'bottom-left') containerClass += "justify-end items-start text-left";
            else if (pos === 'bottom-right') containerClass += "justify-end items-end text-right";

            // Gradient Logic
            if (pos.includes('top')) gradientClass += "bg-gradient-to-b from-black/80 via-black/20 to-transparent opacity-80";
            else if (pos === 'center') gradientClass += "bg-black/40 opacity-100";
            else gradientClass += "bg-gradient-to-t from-black/90 via-black/40 to-transparent opacity-80";
        }

        if (!show) {
            containerClass += " opacity-0 pointer-events-none"; 
            gradientClass += " opacity-0"; 
        }

        return { containerClass, gradientClass, textClass, isOutside };
    };

    const { containerClass: previewContainer, gradientClass: previewGradient, textClass, isOutside } = getPreviewCardStyles();

    return (
        <div className="max-w-6xl mx-auto animate-fade-in flex flex-col lg:flex-row gap-8">
            {/* LEFT COLUMN: CONTROLS */}
            <div className="flex-1 space-y-6">
                <div className="glass-panel p-8 rounded-3xl border border-neutral-200 dark:border-white/5">
                    <div className="flex justify-between items-center mb-6">
                        <h2 className="text-2xl font-bold flex items-center gap-3">
                            <IconMagic /> Aspetto Grafico
                        </h2>
                        <button 
                            onClick={handleSave} 
                            disabled={loading} 
                            className="px-6 py-2 bg-black dark:bg-white text-white dark:text-black rounded-full font-bold flex items-center gap-2 hover:opacity-80 transition-opacity shadow-lg"
                        >
                            {loading ? '...' : <><IconSave /> Salva</>}
                        </button>
                    </div>
                    
                    <p className="text-neutral-500 mb-8 text-sm">Personalizza l'identità visiva del sito. Le modifiche sono applicate in tempo reale nell'anteprima.</p>

                    <div className="space-y-8">
                        {/* 1. Global & Specific Typography */}
                        <div className="space-y-4">
                            <label className="text-xs font-bold text-neutral-500 uppercase tracking-wider block border-b border-neutral-100 dark:border-white/5 pb-2 mb-4">Tipografia</label>
                            
                            {/* Global Body */}
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">Testo Generale (Body)</span>
                                <select 
                                    value={config.fontFamily}
                                    onChange={(e) => setConfig({ ...config, fontFamily: e.target.value })}
                                    className={selectClass}
                                    style={{ fontFamily: config.fontFamily }}
                                >
                                    {renderFontOptions()}
                                </select>
                            </div>

                            {/* Menu */}
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">Menu Navigazione</span>
                                <select 
                                    value={config.fonts?.menu}
                                    onChange={(e) => updateSpecificFont('menu', e.target.value)}
                                    className={selectClass}
                                    style={{ fontFamily: config.fonts?.menu }}
                                >
                                    {renderFontOptions()}
                                </select>
                            </div>

                            {/* Path */}
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">Percorso (Breadcrumbs)</span>
                                <select 
                                    value={config.fonts?.path}
                                    onChange={(e) => updateSpecificFont('path', e.target.value)}
                                    className={selectClass}
                                    style={{ fontFamily: config.fonts?.path }}
                                >
                                    {renderFontOptions()}
                                </select>
                            </div>

                            {/* Leaf */}
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">Titolo Pagina (Foglia)</span>
                                <select 
                                    value={config.fonts?.leaf}
                                    onChange={(e) => updateSpecificFont('leaf', e.target.value)}
                                    className={selectClass}
                                    style={{ fontFamily: config.fonts?.leaf }}
                                >
                                    {renderFontOptions()}
                                </select>
                            </div>

                            {/* Card Title */}
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">Titolo Card / Foto</span>
                                <select 
                                    value={config.fonts?.cardTitle}
                                    onChange={(e) => updateSpecificFont('cardTitle', e.target.value)}
                                    className={selectClass}
                                    style={{ fontFamily: config.fonts?.cardTitle }}
                                >
                                    {renderFontOptions()}
                                </select>
                            </div>
                        </div>

                        {/* 2. Testo su Categorie (UPDATED LAYOUT) */}
                        <div className="space-y-4 pt-4 border-t border-neutral-100 dark:border-white/5">
                            <div className="flex items-center justify-between">
                                <div>
                                    <label className="text-xs font-bold text-neutral-500 uppercase tracking-wider block">Posizione Testo Categorie</label>
                                    <p className="text-[10px] text-neutral-400 mt-1">Scegli dove posizionare il titolo (dentro o fuori).</p>
                                </div>
                                
                                {/* Visibility Toggle */}
                                <button
                                    onClick={() => setConfig({ ...config, showCategoryTitle: !config.showCategoryTitle })}
                                    className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-2 transition-all ${
                                        config.showCategoryTitle 
                                        ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' 
                                        : 'bg-neutral-200 text-neutral-500 dark:bg-neutral-800'
                                    }`}
                                >
                                    {config.showCategoryTitle ? <><IconEye width={14} height={14} /> Visibile</> : <><IconEyeOff width={14} height={14} /> Nascosto</>}
                                </button>
                            </div>

                            {/* CUSTOM LAYOUT FOR POSITION SELECTOR */}
                            <div className="flex justify-center py-4">
                                <div className="flex flex-col gap-2 bg-neutral-50 dark:bg-black/20 p-4 rounded-3xl border border-neutral-200 dark:border-white/5">
                                    {/* Top Outer Row */}
                                    <div className="flex justify-between w-48 px-2">
                                        <PositionBtn pos="out-top-left" current={config.categoryTitlePosition || 'bottom-left'} />
                                        <PositionBtn pos="out-top-right" current={config.categoryTitlePosition || 'bottom-left'} />
                                    </div>

                                    {/* Inner Card Representation */}
                                    <div className="bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-600 rounded-xl w-48 aspect-[3/2] shadow-sm relative p-2">
                                        {/* Inner Grid */}
                                        <div className="w-full h-full grid grid-cols-3 grid-rows-3">
                                            {/* Row 1 */}
                                            <div className="flex items-start justify-start"><PositionBtn pos="top-left" current={config.categoryTitlePosition || 'bottom-left'} /></div>
                                            <div></div>
                                            <div className="flex items-start justify-end"><PositionBtn pos="top-right" current={config.categoryTitlePosition || 'bottom-left'} /></div>
                                            
                                            {/* Row 2 */}
                                            <div></div>
                                            <div className="flex items-center justify-center"><PositionBtn pos="center" current={config.categoryTitlePosition || 'bottom-left'} /></div>
                                            <div></div>

                                            {/* Row 3 */}
                                            <div className="flex items-end justify-start"><PositionBtn pos="bottom-left" current={config.categoryTitlePosition || 'bottom-left'} /></div>
                                            <div></div>
                                            <div className="flex items-end justify-end"><PositionBtn pos="bottom-right" current={config.categoryTitlePosition || 'bottom-left'} /></div>
                                        </div>
                                    </div>

                                    {/* Bottom Outer Row */}
                                    <div className="flex justify-between w-48 px-2">
                                        <PositionBtn pos="out-bottom-left" current={config.categoryTitlePosition || 'bottom-left'} />
                                        <PositionBtn pos="out-bottom-right" current={config.categoryTitlePosition || 'bottom-left'} />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* 3. PHOTO OPTIONS (Tags & Description) */}
                        <div className="space-y-4 pt-4 border-t border-neutral-100 dark:border-white/5">
                            <h4 className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Overlay Foto (Mouse Over)</h4>
                            
                            {/* Tags Toggle */}
                            <div className="flex items-center justify-between bg-white dark:bg-neutral-800 p-3 rounded-xl border border-neutral-200 dark:border-neutral-700">
                                <div>
                                    <span className="text-sm font-bold text-neutral-900 dark:text-white">Tag in Sovimpressione</span>
                                    <p className="text-[10px] text-neutral-400 mt-0.5">Mostra i tag al passaggio del mouse (Griglia e Lightbox).</p>
                                </div>
                                <button
                                    onClick={() => setConfig({ ...config, showPhotoTags: !config.showPhotoTags })}
                                    className={`relative w-12 h-6 rounded-full transition-colors duration-200 ease-in-out ${config.showPhotoTags !== false ? 'bg-blue-600' : 'bg-neutral-200 dark:bg-neutral-700'}`}
                                    title={config.showPhotoTags !== false ? 'Tag Visibili' : 'Tag Nascosti'}
                                >
                                    <div className={`absolute left-1 top-1 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200 ease-in-out ${config.showPhotoTags !== false ? 'translate-x-6' : 'translate-x-0'}`} />
                                </button>
                            </div>

                            {/* Description Toggle */}
                            <div className="flex items-center justify-between bg-white dark:bg-neutral-800 p-3 rounded-xl border border-neutral-200 dark:border-neutral-700">
                                <div>
                                    <span className="text-sm font-bold text-neutral-900 dark:text-white">Descrizione / Commento</span>
                                    <p className="text-[10px] text-neutral-400 mt-0.5">Mostra il commento al passaggio del mouse nel Lightbox.</p>
                                </div>
                                <button
                                    onClick={() => setConfig({ ...config, showPhotoDescription: !config.showPhotoDescription })}
                                    className={`relative w-12 h-6 rounded-full transition-colors duration-200 ease-in-out ${config.showPhotoDescription !== false ? 'bg-blue-600' : 'bg-neutral-200 dark:bg-neutral-700'}`}
                                    title={config.showPhotoDescription !== false ? 'Commenti Visibili' : 'Commenti Nascosti'}
                                >
                                    <div className={`absolute left-1 top-1 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200 ease-in-out ${config.showPhotoDescription !== false ? 'translate-x-6' : 'translate-x-0'}`} />
                                </button>
                            </div>
                        </div>

                        {/* 4. Border Radius */}
                        <div className="space-y-3 pt-4 border-t border-neutral-100 dark:border-white/5">
                            <div className="flex justify-between">
                                <label className="text-xs font-bold text-neutral-500 uppercase tracking-wider">Curvatura Bordi (Radius)</label>
                                <span className="text-xs font-mono bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 rounded">{config.borderRadius}px</span>
                            </div>
                            <input 
                                type="range" 
                                min="0" 
                                max="24" 
                                step="2"
                                value={config.borderRadius}
                                onChange={(e) => setConfig({ ...config, borderRadius: parseInt(e.target.value) })}
                                className="w-full h-2 bg-neutral-200 dark:bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-blue-600"
                            />
                            <div className="flex justify-between text-[10px] text-neutral-400">
                                <span>Squadrato (0px)</span>
                                <span>Rotondo (24px)</span>
                            </div>
                        </div>

                        {/* 5. Button Style */}
                        <div className="space-y-3">
                            <label className="text-xs font-bold text-neutral-500 uppercase tracking-wider">Stile Bottoni</label>
                            <div className="flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
                                {(['solid', 'soft', 'outline'] as const).map(style => (
                                    <button
                                        key={style}
                                        onClick={() => setConfig({ ...config, buttonStyle: style })}
                                        className={`flex-1 py-2 rounded-lg text-sm font-bold capitalize transition-all ${config.buttonStyle === style ? 'bg-white dark:bg-neutral-600 text-black dark:text-white shadow-sm' : 'text-neutral-500 hover:text-black dark:hover:text-white'}`}
                                    >
                                        {style}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* RIGHT COLUMN: PREVIEW */}
            <div className="flex-1">
                <div className="sticky top-24">
                    <h3 className="text-sm font-bold text-neutral-400 uppercase tracking-wider mb-4">Anteprima Live</h3>
                    
                    {/* PREVIEW CONTAINER */}
                    <div 
                        className="bg-white dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 shadow-2xl p-6 md:p-8 overflow-hidden transition-all duration-300 flex flex-col gap-8"
                        style={{ 
                            fontFamily: `"${config.fontFamily}", sans-serif`, // Base Body Font
                            borderRadius: `${config.borderRadius * 3}px`
                        }}
                    >
                        {/* 1. HEADER & MENU PATH MOCK */}
                        <div className="border-b border-neutral-100 dark:border-white/5 pb-4">
                            <div className="flex justify-between items-center mb-4">
                                <span className="text-xl font-bold italic">Brand<span className="text-neutral-400 font-normal not-italic">.it</span></span>
                                <div className="flex gap-2">
                                    <div className="p-2 bg-neutral-100 dark:bg-white/10 text-neutral-500 rounded-full" style={{ borderRadius: `${config.borderRadius}px` }}><IconSearch width={16} height={16} /></div>
                                    <div className="p-2 bg-neutral-100 dark:bg-white/10 text-neutral-500 rounded-full" style={{ borderRadius: `${config.borderRadius}px` }}><IconMenu width={16} height={16} /></div>
                                </div>
                            </div>
                            
                            {/* Breadcrumbs / Menu Path */}
                            <nav className="flex items-center flex-wrap gap-2 text-sm text-neutral-500">
                                {/* MENU FONT */}
                                <span style={{ fontFamily: `"${config.fonts?.menu}", sans-serif` }} className="hover:text-black dark:hover:text-white cursor-pointer transition-colors uppercase tracking-wider text-xs font-bold">Home</span>
                                <span className="text-neutral-300">/</span>
                                
                                {/* PATH FONT */}
                                <span style={{ fontFamily: `"${config.fonts?.path}", sans-serif` }} className="hover:text-black dark:hover:text-white cursor-pointer transition-colors uppercase tracking-wider text-xs font-bold">Portfolio</span>
                                <span className="text-neutral-300">/</span>
                                
                                <div className="flex items-center gap-2">
                                    {/* LEAF FONT */}
                                    <h1 style={{ fontFamily: `"${config.fonts?.leaf}", sans-serif` }} className="text-lg italic text-black dark:text-white flex items-center gap-1 leading-none">
                                        <IconLock className="text-amber-500 w-3 h-3" />
                                        Viaggi
                                    </h1>
                                    <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest pt-0.5">(CATEGORIA)</span>
                                </div>
                            </nav>
                        </div>

                        {/* 2. CATEGORY CARD & CONTENT GRID */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            
                            {/* Category Card Mock (LIVE) - ADAPTED FOR EXTERNAL TEXT */}
                            <div className="flex flex-col h-full justify-center">
                                {/* Wrapper to simulate the card container flow */}
                                <div className={`flex relative group ${isOutside ? (config.categoryTitlePosition?.includes('top') ? 'flex-col-reverse' : 'flex-col') : 'block'}`}>
                                    
                                    {/* Image Area */}
                                    <div 
                                        className="relative aspect-[4/3] overflow-hidden bg-neutral-200 dark:bg-neutral-800 shadow-md hover:shadow-xl transition-all"
                                        style={{ borderRadius: `${config.borderRadius * 2}px` }}
                                    >
                                        {/* Fake Image Pattern */}
                                        <div className="absolute inset-0 bg-gradient-to-br from-blue-600/20 to-purple-600/20 dark:from-blue-900/40 dark:to-purple-900/40">
                                            <div className="w-full h-full opacity-10 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-black to-transparent"></div>
                                        </div>
                                        
                                        {/* DYNAMIC Gradient Overlay (Hidden if outside) */}
                                        {/* FIXED: Ensure this renders if NOT outside */}
                                        {!isOutside && <div className={previewGradient} />}

                                        {/* DYNAMIC Text Container (Inside) */}
                                        {/* FIXED: Ensure this renders if NOT outside */}
                                        {!isOutside && (
                                            <div className={previewContainer}>
                                                <h3 style={{ fontFamily: `"${config.fonts?.cardTitle}", sans-serif` }} className={`text-2xl font-medium tracking-wide flex items-center gap-2 leading-tight ${textClass}`}>
                                                    Paesaggi
                                                </h3>
                                                <div className="h-0.5 w-8 bg-white/80 mt-2"></div>
                                            </div>
                                        )}
                                    </div>

                                    {/* DYNAMIC Text Container (Outside) */}
                                    {isOutside && (
                                        <div className={previewContainer}>
                                            <h3 style={{ fontFamily: `"${config.fonts?.cardTitle}", sans-serif` }} className={`text-xl font-medium tracking-wide flex items-center gap-2 leading-tight ${textClass}`}>
                                                Paesaggi
                                            </h3>
                                            <div className="h-0.5 w-8 bg-neutral-900 dark:bg-white/80 mt-1"></div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Text Content Mock */}
                            <div className="flex flex-col justify-center space-y-4">
                                <div>
                                    <h4 className="text-lg font-bold mb-2">Titolo Contenuto</h4>
                                    <p className="text-sm text-neutral-500 leading-relaxed">
                                        Questo è un esempio di come appare il testo standard. La leggibilità dipende dal font <b>{config.fontFamily}</b> scelto per il body.
                                    </p>
                                </div>

                                <div className="flex flex-wrap gap-3 mt-2">
                                    {/* Primary Button */}
                                    <button 
                                        className={`px-5 py-2.5 text-sm font-bold flex items-center gap-2 transition-all ${
                                            config.buttonStyle === 'solid' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700' :
                                            config.buttonStyle === 'soft' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 hover:bg-blue-200' :
                                            'bg-transparent border-2 border-blue-600 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/10'
                                        }`}
                                        style={{ borderRadius: `${config.borderRadius * 1.5}px` }}
                                    >
                                        Azione <IconChevronRight width={14} />
                                    </button>
                                    
                                    {/* Secondary Button */}
                                    <button 
                                        className="px-5 py-2.5 text-sm font-bold text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800 transition-colors"
                                        style={{ borderRadius: `${config.borderRadius * 1.5}px` }}
                                    >
                                        Annulla
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* 3. PHOTO CARD MOCK (Small) */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-t border-neutral-100 dark:border-white/5 pt-6">
                             <div className="col-span-full mb-1 flex justify-between">
                                 <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest">Griglia Foto</span>
                                 <span className="text-[10px] font-bold text-blue-500 uppercase tracking-widest">{config.showPhotoTags !== false ? 'Tag Visibili' : 'Tag Nascosti'}</span>
                             </div>
                             {[1, 2, 3].map((i) => (
                                 <div key={i} className="flex flex-col group relative">
                                     <div 
                                        className="aspect-square bg-neutral-100 dark:bg-neutral-800 mb-2 overflow-hidden relative"
                                        style={{ borderRadius: `${config.borderRadius * 1.5}px` }}
                                     >
                                         <div className="w-full h-full bg-neutral-200 dark:bg-neutral-700 animate-pulse"></div>
                                         <div className="absolute top-2 right-2 bg-black/60 text-white text-[9px] px-1.5 py-0.5 rounded backdrop-blur-md font-bold">#{i}</div>
                                         
                                         {/* Mock Tag Overlay */}
                                         {config.showPhotoTags !== false && (
                                             <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent flex flex-col justify-end p-2 opacity-50">
                                                 <div className="flex gap-1">
                                                     <div className="h-1.5 w-8 bg-white/50 rounded-full"></div>
                                                     <div className="h-1.5 w-4 bg-white/50 rounded-full"></div>
                                                 </div>
                                             </div>
                                         )}
                                     </div>
                                     <div className="h-2 w-2/3 bg-neutral-200 dark:bg-neutral-800 rounded mb-1"></div>
                                     <div className="h-2 w-1/3 bg-neutral-100 dark:bg-neutral-900 rounded"></div>
                                 </div>
                             ))}
                        </div>

                    </div>
                </div>
            </div>
        </div>
    );
};
