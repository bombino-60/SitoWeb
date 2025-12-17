import React, { useRef } from 'react';
import { Theme, LayoutMode } from '../../../types';
import { IconSun, IconMoon, IconLayoutSidebar, IconLayoutTop, IconTrash, IconUpload, IconType, IconMagic } from '../../Icons';
import { StorageService } from '../../../services/storageService';
import { GeminiService } from '../../../services/geminiService';

interface HomeAppearanceSettingsProps {
    defaultTheme: Theme;
    setDefaultTheme: (t: Theme) => void;
    defaultLayout: LayoutMode;
    setDefaultLayout: (l: LayoutMode) => void;
    logoUrl?: string;
    setLogoUrl: (url: string | undefined) => void;
    siteTitle: string;
    setSiteTitle: (title: string) => void;
    faviconUrl?: string;
    setFaviconUrl: (url: string | undefined) => void;
    lightBg: string;
    setLightBg: (color: string) => void;
    darkBg: string;
    setDarkBg: (color: string) => void;
    onShowToast: (msg: string) => void;
    onShowAlert: (title: string, msg: string) => void;
    isGeneratingFavicon: boolean;
    setIsGeneratingFavicon: (val: boolean) => void;
    maxVisibleTags: number;
    setMaxVisibleTags: (val: number) => void;
    tagVisibilityThreshold: number;
    setTagVisibilityThreshold: (val: number) => void;
}

export const HomeAppearanceSettings: React.FC<HomeAppearanceSettingsProps> = ({
    defaultTheme, setDefaultTheme,
    defaultLayout, setDefaultLayout,
    logoUrl, setLogoUrl,
    siteTitle, setSiteTitle,
    faviconUrl, setFaviconUrl,
    lightBg, setLightBg,
    darkBg, setDarkBg,
    onShowToast,
    onShowAlert,
    isGeneratingFavicon,
    setIsGeneratingFavicon,
    maxVisibleTags,
    setMaxVisibleTags,
    tagVisibilityThreshold,
    setTagVisibilityThreshold
}) => {
    const logoInputRef = useRef<HTMLInputElement>(null);
    const faviconInputRef = useRef<HTMLInputElement>(null);

    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const url = await StorageService.uploadSiteLogo(file);
            setLogoUrl(url);
            onShowToast("Logo caricato. Salva per applicare.");
        } catch (err: any) {
            onShowAlert("Errore", err.message);
        }
    };

    const handleFaviconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const url = await StorageService.uploadSiteLogo(file);
            setFaviconUrl(url);
            onShowToast("Favicon caricata. Salva per applicare.");
        } catch (err: any) {
            onShowAlert("Errore", err.message);
        }
    };

    const handleGenerateFavicon = async () => {
        setIsGeneratingFavicon(true);
        try {
            const prompt = `A simple, minimalist, vector-style app icon or favicon for a photography portfolio site named "${siteTitle || 'Portfolio'}". High contrast, scalable, flat design. No realistic photos.`;
            const url = await GeminiService.generateFavicon(prompt);
            if (url) {
                const blob = await (await fetch(url)).blob();
                const file = new File([blob], "favicon_ai.png", { type: "image/png" });
                const storedUrl = await StorageService.uploadSiteLogo(file);
                setFaviconUrl(storedUrl);
                onShowToast("Favicon generata dall'AI!");
            } else {
                onShowAlert("Errore", "L'AI non ha restituito un'immagine valida.");
            }
        } catch (e: any) {
            onShowAlert("Errore AI", e.message);
        } finally {
            setIsGeneratingFavicon(false);
        }
    };

    return (
        <div className="mt-8 p-6 bg-neutral-100 dark:bg-white/5 rounded-2xl border border-neutral-200 dark:border-white/5 mb-8">
            <h3 className="text-lg font-bold text-neutral-900 dark:text-white mb-4">Aspetto Predefinito Sito (Per nuovi visitatori)</h3>
            
            {/* Row 1: Theme, Layout, Logo */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                <div>
                    <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Tema di Default</label>
                    <div className="flex bg-white dark:bg-black/40 p-1 rounded-xl">
                        <button onClick={() => setDefaultTheme('light')} className={`flex-1 py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-all ${defaultTheme === 'light' ? 'bg-neutral-200 dark:bg-neutral-700 text-black dark:text-white shadow-sm' : 'text-neutral-500'}`}><IconSun width={16} height={16} /> Chiaro</button>
                        <button onClick={() => setDefaultTheme('dark')} className={`flex-1 py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-all ${defaultTheme === 'dark' ? 'bg-neutral-200 dark:bg-neutral-700 text-black dark:text-white shadow-sm' : 'text-neutral-500'}`}><IconMoon width={16} height={16} /> Scuro</button>
                    </div>
                </div>
                <div>
                    <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Layout di Default</label>
                    <div className="flex bg-white dark:bg-black/40 p-1 rounded-xl">
                        <button onClick={() => setDefaultLayout('sidebar')} className={`flex-1 py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-all ${defaultLayout === 'sidebar' ? 'bg-neutral-200 dark:bg-neutral-700 text-black dark:text-white shadow-sm' : 'text-neutral-500'}`}><IconLayoutSidebar width={16} height={16} /> Sidebar</button>
                        <button onClick={() => setDefaultLayout('topbar')} className={`flex-1 py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-all ${defaultLayout === 'topbar' ? 'bg-neutral-200 dark:bg-neutral-700 text-black dark:text-white shadow-sm' : 'text-neutral-500'}`}><IconLayoutTop width={16} height={16} /> Topbar</button>
                    </div>
                </div>
                <div>
                    <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Logo del Sito</label>
                    <div className="flex items-center gap-4">
                        <div className="h-12 flex-1 bg-white dark:bg-black/40 rounded-xl border border-neutral-200 dark:border-white/10 flex items-center justify-center overflow-hidden relative group">
                            {logoUrl ? <img src={logoUrl} alt="Logo" className="h-full w-auto object-contain p-1" /> : <span className="text-xs text-neutral-400 italic">Nessun logo</span>}
                            {logoUrl && <button onClick={() => setLogoUrl(undefined)} className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white"><IconTrash width={16} height={16} /></button>}
                        </div>
                        <input ref={logoInputRef} type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                        <button onClick={() => logoInputRef.current?.click()} className="p-3 bg-neutral-200 dark:bg-neutral-800 rounded-xl hover:bg-neutral-300 dark:hover:bg-neutral-700 transition-colors"><IconUpload width={16} height={16} /></button>
                    </div>
                </div>
            </div>

            {/* Row 2: Title & Favicon */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-6 border-t border-neutral-200 dark:border-white/5">
                {/* Site Title */}
                <div className="md:col-span-1">
                    <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Title Site</label>
                    <div className="flex items-center bg-white dark:bg-black/40 rounded-xl border border-neutral-200 dark:border-white/10 overflow-hidden">
                        <div className="pl-3 text-neutral-400"><IconType width={16} /></div>
                        <input 
                            type="text" 
                            value={siteTitle} 
                            onChange={(e) => setSiteTitle(e.target.value)} 
                            placeholder="Nome Sito" 
                            className="w-full bg-transparent px-3 py-3 text-sm outline-none font-bold text-neutral-900 dark:text-white"
                        />
                    </div>
                </div>

                {/* Generate Favicon AI */}
                <div className="md:col-span-1">
                    <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">AI Favicon</label>
                    <button 
                        onClick={handleGenerateFavicon} 
                        disabled={isGeneratingFavicon}
                        className="w-full py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
                    >
                        {isGeneratingFavicon ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <IconMagic width={16} />} 
                        Genera Favicon con AI
                    </button>
                </div>

                {/* Favicon Preview & Upload */}
                <div className="md:col-span-1">
                    <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Mostra Favicon</label>
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-white dark:bg-black/40 rounded-xl border border-neutral-200 dark:border-white/10 flex items-center justify-center overflow-hidden relative group shrink-0">
                            {faviconUrl ? (
                                <img src={faviconUrl} alt="Favicon" className="w-8 h-8 object-contain" />
                            ) : (
                                <div className="text-xs text-neutral-300">N/A</div>
                            )}
                            {faviconUrl && <button onClick={() => setFaviconUrl(undefined)} className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white"><IconTrash width={12} /></button>}
                        </div>
                        <input ref={faviconInputRef} type="file" accept="image/*" onChange={handleFaviconUpload} className="hidden" />
                        <button onClick={() => faviconInputRef.current?.click()} className="flex-1 py-3 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-xs font-bold rounded-xl transition-colors">Carica</button>
                    </div>
                </div>
            </div>

            {/* Row 3: Tag Configuration (NEW) */}
            <div className="mt-6 pt-6 border-t border-neutral-200 dark:border-white/5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                        <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Numero Tag nelle Liste (0-10)</label>
                        <input
                            type="number"
                            min="0"
                            max="10"
                            value={maxVisibleTags}
                            onChange={(e) => setMaxVisibleTags(Math.min(10, Math.max(0, parseInt(e.target.value) || 0)))}
                            className="w-full glass-input px-3 py-3 rounded-xl text-sm font-bold text-neutral-900 dark:text-white"
                        />
                        <p className="text-[10px] text-neutral-400 mt-1">Imposta a 0 per nascondere i tag suggeriti nella galleria.</p>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Soglia Visualizzazione (Min. Foto)</label>
                        <input
                            type="number"
                            min="0"
                            max="100"
                            value={tagVisibilityThreshold}
                            onChange={(e) => setTagVisibilityThreshold(Math.max(0, parseInt(e.target.value) || 0))}
                            className="w-full glass-input px-3 py-3 rounded-xl text-sm font-bold text-neutral-900 dark:text-white"
                        />
                        <p className="text-[10px] text-neutral-400 mt-1">
                            Mostra la barra dei tag solo se la lista contiene almeno questo numero di foto.
                        </p>
                    </div>
                </div>
            </div>

            {/* Color Pickers */}
            <div className="mt-6 pt-6 border-t border-neutral-200 dark:border-white/5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                        <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Sfondo Tema Chiaro</label>
                        <div className="flex items-center gap-3">
                            <input type="color" value={lightBg} onChange={(e) => setLightBg(e.target.value)} className="w-10 h-10 rounded-lg cursor-pointer border border-neutral-200"/>
                            <input type="text" value={lightBg} onChange={(e) => setLightBg(e.target.value)} className="glass-input px-3 py-2 rounded-lg text-sm w-32 font-mono uppercase" />
                        </div>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Sfondo Tema Scuro</label>
                        <div className="flex items-center gap-3">
                            <input type="color" value={darkBg} onChange={(e) => setDarkBg(e.target.value)} className="w-10 h-10 rounded-lg cursor-pointer border border-neutral-700"/>
                            <input type="text" value={darkBg} onChange={(e) => setDarkBg(e.target.value)} className="glass-input px-3 py-2 rounded-lg text-sm w-32 font-mono uppercase" />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};