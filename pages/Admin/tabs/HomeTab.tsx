
import React, { useState, useEffect } from 'react';
import { HomeConfig, Photo, Theme, LayoutMode } from '../../../types';
import { IconGrid, IconSave } from '../../../components/Icons';
import { StorageService } from '../../../services/storageService';
import { FileExplorer } from '../../../components/admin/FileExplorer';

// Sub-components
import { HomeCarouselManager } from '../../../components/admin/home/HomeCarouselManager';
import { HomeAppearanceSettings } from '../../../components/admin/home/HomeAppearanceSettings';
import { HomeGridSettings } from '../../../components/admin/home/HomeGridSettings';
import { HomeAdvancedSettings } from '../../../components/admin/home/HomeAdvancedSettings';

interface HomeTabProps {
    homeConfig: HomeConfig;
    photos: Photo[];
    allAvailableTags: string[];
    onSaveHomeConfig: (config: HomeConfig) => Promise<void>;
    onShowToast: (msg: string) => void;
    onShowAlert: (title: string, msg: string) => void;
    onRefreshData: () => Promise<void>; 
}

export const HomeTab: React.FC<HomeTabProps> = ({ 
    homeConfig, 
    photos, 
    allAvailableTags, 
    onSaveHomeConfig, 
    onShowToast, 
    onShowAlert
}) => {
    // --- STATE ---
    const [homeCarouselPhotoIds, setHomeCarouselPhotoIds] = useState<string[]>([]);
    const [homeMaxCategories, setHomeMaxCategories] = useState<number>(0);
    const [homeShowCategories, setHomeShowCategories] = useState<boolean>(true);
    
    // Appearance
    const [defaultTheme, setDefaultTheme] = useState<Theme>('light');
    const [defaultLayout, setDefaultLayout] = useState<LayoutMode>('sidebar');
    const [logoUrl, setLogoUrl] = useState<string | undefined>(undefined);
    const [siteTitle, setSiteTitle] = useState<string>(''); 
    const [faviconUrl, setFaviconUrl] = useState<string | undefined>(undefined); 
    const [lightBg, setLightBg] = useState('#fafafa');
    const [darkBg, setDarkBg] = useState('#000000');
    
    // Grid & List
    const [gridColumns, setGridColumns] = useState(3);
    const [categoryColumns, setCategoryColumns] = useState(3);
    const [maxVisibleTags, setMaxVisibleTags] = useState<number>(5); // Default 5
    const [tagVisibilityThreshold, setTagVisibilityThreshold] = useState<number>(0); // Default 0 (always show)
    const [defaultSortOrder, setDefaultSortOrder] = useState<'asc' | 'desc'>('desc');

    // Advanced
    const [isDevMode, setIsDevMode] = useState(false);
    const [enableUrlRewrite, setEnableUrlRewrite] = useState(false);
    
    // UI State
    const [homeConfigLoading, setHomeConfigLoading] = useState(false);
    const [isGeneratingFavicon, setIsGeneratingFavicon] = useState(false); 
    const [showCoverSelector, setShowCoverSelector] = useState(false);

    // Load Config - Sync local state with props
    useEffect(() => {
        if (homeConfig) {
            setHomeCarouselPhotoIds(homeConfig.carouselPhotoIds || []);
            setHomeMaxCategories(homeConfig.maxCategories || 0);
            setHomeShowCategories(homeConfig.showCategories !== undefined ? homeConfig.showCategories : true);
            
            setDefaultTheme(homeConfig.defaultTheme || 'light');
            setDefaultLayout(homeConfig.defaultLayout || 'sidebar');
            
            // Explicitly sync visual identity fields
            setLogoUrl(homeConfig.logoUrl);
            setSiteTitle(homeConfig.siteTitle || ''); 
            setFaviconUrl(homeConfig.faviconUrl); 
            
            setIsDevMode(homeConfig.isDevMode || false);
            setEnableUrlRewrite(homeConfig.enableUrlRewrite || false);
            setGridColumns(homeConfig.gridColumns || 3);
            setCategoryColumns(homeConfig.categoryColumns || 3);
            setMaxVisibleTags(homeConfig.maxVisibleTags !== undefined ? homeConfig.maxVisibleTags : 5);
            setTagVisibilityThreshold(homeConfig.tagVisibilityThreshold !== undefined ? homeConfig.tagVisibilityThreshold : 0);
            setDefaultSortOrder(homeConfig.defaultSortOrder || 'desc');
            
            if (homeConfig.design) {
                setLightBg(homeConfig.design.lightBackground || '#fafafa');
                setDarkBg(homeConfig.design.darkBackground || '#000000');
            }
        }
    }, [homeConfig]);

    // Handlers
    const handleCoverSelection = async (url: string) => {
        const existingPhoto = photos.find(p => p.url === url);
        if (existingPhoto) {
            if (!homeCarouselPhotoIds.includes(existingPhoto.id)) {
                setHomeCarouselPhotoIds(prev => [...prev, existingPhoto.id]);
                onShowToast("Foto aggiunta.");
            }
        } else {
            if (!homeCarouselPhotoIds.includes(url)) {
                setHomeCarouselPhotoIds(prev => [...prev, url]);
                onShowToast("Cover aggiunta.");
            }
        }
        setShowCoverSelector(false);
    };

    const handleSave = async () => {
        setHomeConfigLoading(true);
        const rewriteChanged = enableUrlRewrite !== (homeConfig.enableUrlRewrite || false);

        try {
            // Persist critical setting to LS for router safety
            localStorage.setItem('app_url_rewrite', String(enableUrlRewrite));

            await onSaveHomeConfig({
                carouselPhotoIds: homeCarouselPhotoIds,
                maxCategories: homeMaxCategories,
                showCategories: homeShowCategories,
                defaultTheme: defaultTheme,
                defaultLayout: defaultLayout,
                logoUrl: logoUrl,
                siteTitle: siteTitle, 
                faviconUrl: faviconUrl, 
                isDevMode: isDevMode,
                enableUrlRewrite: enableUrlRewrite,
                gridColumns: gridColumns,
                categoryColumns: categoryColumns,
                maxVisibleTags: maxVisibleTags, // Save tag limit
                tagVisibilityThreshold: tagVisibilityThreshold, // Save threshold
                defaultSortOrder: defaultSortOrder, // Save sort order
                design: {
                    ...homeConfig.design, 
                    fontFamily: homeConfig.design?.fontFamily || 'Inter',
                    borderRadius: homeConfig.design?.borderRadius || 8,
                    buttonStyle: homeConfig.design?.buttonStyle || 'solid',
                    uiDensity: homeConfig.design?.uiDensity || 'comfortable',
                    lightBackground: lightBg,
                    darkBackground: darkBg
                }
            });
            
            if (rewriteChanged) {
                onShowToast("Salvataggio completato. Ricaricamento...");
                setTimeout(() => window.location.reload(), 1000);
            } else {
                onShowToast("Configurazione salvata!");
            }
        } catch (e: any) {
            onShowAlert("Errore", e.message);
        } finally {
            if (!rewriteChanged) setHomeConfigLoading(false);
        }
    };

    return (
        <div className="max-w-4xl mx-auto animate-fade-in">
              
              {showCoverSelector && (
                  <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-md p-6 animate-fade-in">
                      <div className="bg-white dark:bg-[#1c1c1e] w-full max-w-5xl h-[85vh] rounded-3xl shadow-2xl flex flex-col border border-neutral-200 dark:border-white/10 overflow-hidden">
                          <FileExplorer 
                              initialPath="covers"
                              onSelect={handleCoverSelection}
                              onCancel={() => setShowCoverSelector(false)}
                          />
                      </div>
                  </div>
              )}

              <div className="glass-panel p-8 rounded-3xl border border-neutral-200 dark:border-white/5 mb-8">
                   <div className="flex justify-between items-center mb-8">
                        <h2 className="text-2xl font-bold flex items-center gap-3"><IconGrid /> Gestione Home Page</h2>
                        <button onClick={handleSave} disabled={homeConfigLoading} className="px-6 py-2 bg-white text-black rounded-full font-bold flex items-center gap-2 hover:bg-neutral-200 transition-colors shadow-lg">{homeConfigLoading ? 'Salvataggio...' : <><IconSave /> Salva Configurazione</>}</button>
                   </div>
                   
                   <HomeAppearanceSettings 
                       defaultTheme={defaultTheme}
                       setDefaultTheme={setDefaultTheme}
                       defaultLayout={defaultLayout}
                       setDefaultLayout={setDefaultLayout}
                       logoUrl={logoUrl}
                       setLogoUrl={setLogoUrl}
                       siteTitle={siteTitle}
                       setSiteTitle={setSiteTitle}
                       faviconUrl={faviconUrl}
                       setFaviconUrl={setFaviconUrl}
                       lightBg={lightBg}
                       setLightBg={setLightBg}
                       darkBg={darkBg}
                       setDarkBg={setDarkBg}
                       onShowToast={onShowToast}
                       onShowAlert={onShowAlert}
                       isGeneratingFavicon={isGeneratingFavicon}
                       setIsGeneratingFavicon={setIsGeneratingFavicon}
                       maxVisibleTags={maxVisibleTags}
                       setMaxVisibleTags={setMaxVisibleTags}
                       tagVisibilityThreshold={tagVisibilityThreshold}
                       setTagVisibilityThreshold={setTagVisibilityThreshold}
                   />

                   <HomeGridSettings 
                       gridColumns={gridColumns}
                       setGridColumns={setGridColumns}
                       categoryColumns={categoryColumns}
                       setCategoryColumns={setCategoryColumns}
                       defaultSortOrder={defaultSortOrder}
                       setDefaultSortOrder={setDefaultSortOrder}
                   />

                   <HomeAdvancedSettings 
                       isDevMode={isDevMode}
                       setIsDevMode={setIsDevMode}
                       enableUrlRewrite={enableUrlRewrite}
                       setEnableUrlRewrite={setEnableUrlRewrite}
                   />
                   
                   <HomeCarouselManager 
                       selectedIds={homeCarouselPhotoIds}
                       allPhotos={photos}
                       allTags={allAvailableTags}
                       onUpdateSelection={setHomeCarouselPhotoIds}
                       onOpenCoverSelector={() => setShowCoverSelector(true)}
                   />
              </div>
        </div>
    );
};