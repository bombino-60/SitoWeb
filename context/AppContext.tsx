
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { 
  AppContextType, 
  Photo, 
  MenuItem, 
  SavedFilter, 
  TagMeta, 
  HomeConfig, 
  Theme, 
  LayoutMode 
} from '../types';
import { StorageService } from '../services/storageService';
import { TagUtils } from '../utils/tagUtils'; // Import TagUtils

const defaultState: AppContextType = {
  photos: [],
  menuItems: [],
  savedFilters: [],
  sortedTags: [],
  homeConfig: { carouselPhotoIds: [], maxCategories: 0, showCategories: true, isDevMode: true },
  isLoading: true,
  theme: 'light',
  layoutMode: 'sidebar',
  tagsVersion: 0,
  refreshData: async () => {},
  addPhoto: async () => {},
  addPhotos: async () => {},
  editPhoto: async () => {},
  removePhoto: async () => {},
  updateMenu: async () => {},
  addSavedFilter: async () => {},
  removeSavedFilter: async () => {},
  toggleTheme: () => {},
  toggleLayout: () => {},
  updateLocalPhotos: () => {}
};

const AppContext = createContext<AppContextType>(defaultState);

// --- HELPER: Recursive Cover Discovery ---
const findFirstPhotoForCategory = (item: MenuItem, allPhotos: Photo[]): Photo | undefined => {
    const shouldUseTags = typeof item.useTags === 'boolean' ? item.useTags : (item.tags && item.tags.length > 0);
    
    if (shouldUseTags) {
        const searchTerms = new Set<string>();
        if (item.tags) item.tags.forEach(t => searchTerms.add(t.toLowerCase()));
        if (item.tagFilter) searchTerms.add(item.tagFilter.toLowerCase());
        
        const termsArray = Array.from(searchTerms);
        
        if (termsArray.includes('all') && allPhotos.length > 0) return allPhotos[0];

        if (termsArray.length > 0) {
            if (item.filterLogic === 'AND') {
                 const match = allPhotos.find(p => termsArray.every(term => p.tags.some(pt => pt.toLowerCase() === term)));
                 if (match) return match;
            } else {
                 const match = allPhotos.find(p => termsArray.some(term => p.tags.some(pt => pt.toLowerCase() === term)));
                 if (match) return match;
            }
        }
    }

    if (/^\d{4}$/.test(item.label)) {
        const year = parseInt(item.label);
        const match = allPhotos.find(p => {
            const d = new Date(p.shootDate || p.date || 0);
            return d.getFullYear() === year;
        });
        if (match) return match;
    }

    if (item.children && item.children.length > 0) {
        for (const child of item.children) {
            const childPhoto = findFirstPhotoForCategory(child, allPhotos);
            if (childPhoto) return childPhoto;
        }
    }

    return undefined;
};

const autoPopulateCovers = (items: MenuItem[], allPhotos: Photo[]): MenuItem[] => {
    return items.map(item => {
        const newItem = { ...item };
        if (newItem.children && newItem.children.length > 0) {
            newItem.children = autoPopulateCovers(newItem.children, allPhotos);
        }
        if (!newItem.coverImageUrl) {
            const foundPhoto = findFirstPhotoForCategory(newItem, allPhotos);
            if (foundPhoto) {
                newItem.coverImageUrl = foundPhoto.url;
            }
        }
        return newItem;
    });
};


export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [savedFilters, setSavedFilters] = useState<SavedFilter[]>([]);
  const [sortedTags, setSortedTags] = useState<TagMeta[]>([]);
  
  const [homeConfig, setHomeConfig] = useState<HomeConfig>(() => ({ 
      carouselPhotoIds: [], 
      maxCategories: 0, 
      showCategories: true,
      enableUrlRewrite: typeof window !== 'undefined' ? localStorage.getItem('app_url_rewrite') === 'true' : false,
      design: {
          fontFamily: 'Inter',
          borderRadius: 8,
          buttonStyle: 'solid',
          uiDensity: 'comfortable',
          fonts: {
              menu: 'Inter',
              path: 'Inter',
              leaf: 'Inter',
              cardTitle: 'Inter'
          }
      },
      isDevMode: true // DEFAULT TRUE FOR NO LOGIN
  }));

  const [isLoading, setIsLoading] = useState(true);
  const [isFullyLoaded, setIsFullyLoaded] = useState(false); 
  const [theme, setTheme] = useState<Theme>('light');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('sidebar');
  const [tagsVersion, setTagsVersion] = useState(0);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') as Theme;
    if (savedTheme) {
        setTheme(savedTheme);
        if (savedTheme === 'dark') {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }
    }
  }, []);

  useEffect(() => {
      const savedLayout = localStorage.getItem('layout') as LayoutMode;
      if (savedLayout) {
          setLayoutMode(savedLayout);
      }
  }, []);

  const toggleTheme = () => {
    setTheme(prev => {
      const newTheme = prev === 'light' ? 'dark' : 'light';
      localStorage.setItem('theme', newTheme);
      if (newTheme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      return newTheme;
    });
  };

  const toggleLayout = () => {
      setLayoutMode(prev => {
          const newLayout = prev === 'sidebar' ? 'topbar' : 'sidebar';
          localStorage.setItem('layout', newLayout);
          return newLayout;
      });
  };

  const refreshData = useCallback(async () => {
    try {
      const fetchedConfig = await StorageService.getHomeConfig();
      const fetchedMenu = await StorageService.getMenu();
      
      // Ensure isDevMode is preserved from default or explicitly true if undefined
      const finalConfig = {
          ...fetchedConfig,
          isDevMode: fetchedConfig.isDevMode !== undefined ? fetchedConfig.isDevMode : true
      };
      
      setHomeConfig(finalConfig);
      setMenuItems(fetchedMenu); 

      if (!localStorage.getItem('theme') && fetchedConfig.defaultTheme) {
          setTheme(fetchedConfig.defaultTheme);
          if (fetchedConfig.defaultTheme === 'dark') document.documentElement.classList.add('dark');
          else document.documentElement.classList.remove('dark');
      }
      if (!localStorage.getItem('layout') && fetchedConfig.defaultLayout) {
          setLayoutMode(fetchedConfig.defaultLayout);
      }
      if (fetchedConfig.enableUrlRewrite !== undefined) {
          const currentLS = localStorage.getItem('app_url_rewrite');
          const newVal = String(fetchedConfig.enableUrlRewrite);
          if (currentLS !== newVal) localStorage.setItem('app_url_rewrite', newVal);
      }

      if (fetchedConfig.carouselPhotoIds && fetchedConfig.carouselPhotoIds.length > 0) {
          const carouselPhotos = await StorageService.getPhotosByIds(fetchedConfig.carouselPhotoIds);
          setPhotos(carouselPhotos); 
      }
      
      setIsLoading(false); 

      setTimeout(async () => {
          const [allPhotos, fetchedTags, fetchedFilters] = await Promise.all([
              StorageService.getPhotos(),
              StorageService.getAllTags(),
              StorageService.getSavedFilters()
          ]);

          fetchedTags.forEach(t => TagUtils.addDynamicTag(t.id));
          
          const menuWithCovers = autoPopulateCovers(fetchedMenu, allPhotos);
          
          setPhotos(allPhotos);
          setMenuItems(menuWithCovers);
          setSortedTags(fetchedTags);
          setSavedFilters(fetchedFilters);
          setTagsVersion(prev => prev + 1);
          setIsFullyLoaded(true);
      }, 100);

    } catch (error) {
      console.error("Failed to refresh data", error);
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const updateLocalPhotos = (updates: { id: string; data: Partial<Photo> }[]) => {
      setPhotos(prevPhotos => {
          const updateMap = new Map(updates.map(u => [u.id, u.data]));
          return prevPhotos.map(photo => {
              const updatesForPhoto = updateMap.get(photo.id);
              if (!updatesForPhoto) return photo;
              const merged = { ...photo, ...updatesForPhoto };
              if (updatesForPhoto.categoryOrders && photo.categoryOrders) {
                  merged.categoryOrders = {
                      ...photo.categoryOrders,
                      ...updatesForPhoto.categoryOrders
                  };
              }
              return merged;
          });
      });
  };

  const addPhoto = async (photo: Photo) => {
    await StorageService.savePhoto(photo);
    setPhotos(prev => [photo, ...prev]);
  };

  const addPhotos = async (newPhotos: Photo[]) => {
      for (const p of newPhotos) {
          await StorageService.savePhoto(p);
      }
      await refreshData();
  };

  const editPhoto = async (photo: Photo) => {
    const oldPhoto = photos.find(p => p.id === photo.id);
    const oldTags = oldPhoto?.tags || [];
    const newTags = photo.tags || [];

    await StorageService.updatePhoto(photo);
    updateLocalPhotos([{ id: photo.id, data: photo }]);
    
    const added = newTags.filter(t => !oldTags.includes(t));
    const removed = oldTags.filter(t => !newTags.includes(t));
    
    if (added.length > 0 || removed.length > 0) {
        setSortedTags(prev => {
            const newMap = new Map<string, number>(prev.map(t => [t.id, t.count]));
            added.forEach(t => {
                newMap.set(t, (newMap.get(t) || 0) + 1);
                TagUtils.addDynamicTag(t); 
            });
            removed.forEach(t => {
                const current = newMap.get(t) || 0;
                newMap.set(t, Math.max(0, current - 1));
            });
            return Array.from(newMap.entries())
                .map(([id, count]) => ({ id, count }))
                .sort((a, b) => b.count - a.count);
        });
        setTagsVersion(prev => prev + 1);
    }
  };

  const removePhoto = async (id: string) => {
    await StorageService.deletePhoto(id);
    await refreshData();
  };

  const updateMenu = async (menu: MenuItem[]) => {
    try {
        await StorageService.saveMenu(menu);
        
        // Optimistically update local state immediately
        // This avoids the race condition where refreshData() fetches stale data from DB
        const menuWithCovers = autoPopulateCovers(menu, photos);
        setMenuItems(menuWithCovers);
        
        // Removed refreshData() to keep local edits stable
    } catch (e) {
        console.error("Failed to update menu:", e);
        throw e;
    }
  };

  const addSavedFilter = async (filter: SavedFilter) => {
      await StorageService.saveSavedFilter(filter);
      await refreshData();
  };

  const removeSavedFilter = async (id: string) => {
      await StorageService.deleteSavedFilter(id);
      await refreshData();
  };

  return (
    <AppContext.Provider value={{
      photos,
      menuItems,
      savedFilters,
      sortedTags,
      homeConfig,
      isLoading,
      theme,
      layoutMode,
      tagsVersion,
      refreshData,
      addPhoto,
      addPhotos,
      editPhoto,
      removePhoto,
      updateMenu,
      addSavedFilter,
      removeSavedFilter,
      toggleTheme,
      toggleLayout,
      updateLocalPhotos
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);
