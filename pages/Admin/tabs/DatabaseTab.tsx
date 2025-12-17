
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useApp } from '../../../context/AppContext';
import { useAuth } from '../../../context/AuthContext';
import { Photo, MenuItem } from '../../../types';
import { IconCheck, IconClose, IconMagic, IconImage, IconGrid, IconRefresh, IconList, IconUpload, IconTrash, IconServer, IconSearch, IconActivity } from '../../../components/Icons'; 
import { Link } from 'react-router-dom';
import { GeminiService } from '../../../services/geminiService';
import { StorageService } from '../../../services/storageService'; 
import { Lightbox } from '../../../components/Lightbox';
import { TagUtils } from '../../../utils/tagUtils'; 

// Components
import { SystemModal } from '../../../components/admin/SystemModal';
import { UserManagementModal } from '../../../components/admin/UserManagementModal';
import { StagingTab } from './tabs/StagingTab';
import { MenuTab } from './tabs/MenuTab';
import { HomeTab } from './tabs/HomeTab';
import { ImageSearchEngineTab } from './tabs/ImageSearchEngineTab';
import { DesignTab } from './tabs/DesignTab';
import { AdvancedTab } from './tabs/AdvancedTab';
import { TagsTab } from './tabs/TagsTab';

export const AdminDashboard: React.FC = () => {
  const { photos, menuItems, sortedTags, homeConfig, addPhotos, removePhoto, editPhoto, updateMenu, refreshData, tagsVersion } = useApp();
  const { logout } = useAuth();
  const [activeTab, setActiveTab] = useState<'photos' | 'library' | 'menu' | 'tags' | 'home' | 'design' | 'advanced'>('photos'); 

  // --- GLOBAL UI STATE ---
  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    type: 'alert' | 'confirm';
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({ isOpen: false, type: 'alert', title: '', message: '' });

  // Advanced Toast State
  const [toastConfig, setToastConfig] = useState<{
      message: string;
      actionLabel?: string;
      onAction?: () => void;
  } | null>(null);

  const [checkingPerms, setCheckingPerms] = useState(false);
  
  // --- SUB-COMPONENT SPECIFIC STATES (Hoisted) ---
  const [stagedPhotos, setStagedPhotos] = useState<Photo[]>([]);
  const [showUserManagement, setShowUserManagement] = useState(false); 
  
  // Lightbox State
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lightboxSource, setLightboxSource] = useState<'staged' | 'database'>('database');
  const [singleLightboxPhoto, setSingleLightboxPhoto] = useState<Photo | null>(null);

  // Cover/Generation State (Menu)
  const [selectingCoverForMenuItemId, setSelectingCoverForMenuItemId] = useState<string | null>(null);
  const [showGenerationModal, setShowGenerationModal] = useState(false);
  const [generationPrompt, setGenerationPrompt] = useState('');
  const [generatingCoverForId, setGeneratingCoverForId] = useState<string | null>(null);
  const [generationRefImage, setGenerationRefImage] = useState<Photo | null>(null);
  const [isSelectingRefImage, setIsSelectingRefImage] = useState(false);
  const [analyzingCover, setAnalyzingCover] = useState(false);
  const [generatedVariations, setGeneratedVariations] = useState<string[]>([]);
  const [previewCoverUrl, setPreviewCoverUrl] = useState<string | null>(null);
  const [coverSelectionFilter, setCoverSelectionFilter] = useState<string | null>(null);
  const [coverSearchTerm, setCoverSearchTerm] = useState('');
  const [coverSource, setCoverSource] = useState<'library' | 'covers'>('library');
  const [repoCovers, setRepoCovers] = useState<string[]>([]);
  const [isLoadingRepoCovers, setIsLoadingRepoCovers] = useState(false);
  
  // Input ref for custom cover upload
  const customCoverInputRef = useRef<HTMLInputElement>(null);

  // New State for Variation Selection Modal (Menu)
  const [variationSelectionItemId, setVariationSelectionItemId] = useState<string | null>(null);

  // --- DERIVED STATE ---
  const findMenuItem = (items: MenuItem[], id: string): MenuItem | undefined => {
      for (const item of items) {
          if (item.id === id) return item;
          if (item.children) {
              const found = findMenuItem(item.children, id);
              if (found) return found;
          }
      }
      return undefined;
  };

  const variationItem = useMemo(() => {
      if (!variationSelectionItemId) return null;
      return findMenuItem(menuItems, variationSelectionItemId);
  }, [variationSelectionItemId, menuItems]);

  const coverSelectionPhotos = useMemo(() => {
      let result = [...photos];
      if (coverSelectionFilter) {
          const filterLower = coverSelectionFilter.toLowerCase();
          result = result.filter(p => p.tags.some(t => t.toLowerCase() === filterLower));
      }
      if (coverSearchTerm) {
          const lower = coverSearchTerm.toLowerCase();
          result = result.filter(p => p.title.toLowerCase().includes(lower) || p.tags.some(t => t.toLowerCase().includes(lower)));
      }
      return result;
  }, [photos, coverSelectionFilter, coverSearchTerm]);

  // --- HELPERS ---
  const showAlert = (title: string, message: string) => setModalConfig({ isOpen: true, type: 'alert', title, message });
  const showConfirm = (title: string, message: string, onConfirm: () => void) => setModalConfig({ isOpen: true, type: 'confirm', title, message, onConfirm });
  const closeSystemModal = () => setModalConfig(prev => ({ ...prev, isOpen: false }));
  
  const showToast = (msg: string, actionLabel?: string, onAction?: () => void) => { 
      setToastConfig({ message: msg, actionLabel, onAction }); 
      setTimeout(() => setToastConfig(null), actionLabel ? 6000 : 3000); 
  };

  const allAvailableTags = useMemo(() => TagUtils.getAllAllowedTags().sort(), [sortedTags, tagsVersion]);

  // Recursively check if a cover URL is used in the menu
  const findCoverUsage = (url: string, items: MenuItem[]): string | null => {
      for (const item of items) {
          if (item.coverImageUrl === url) return item.label;
          if (item.coverVariations?.includes(url)) return `${item.label} (Variante)`;
          
          if (item.children) {
              const found = findCoverUsage(url, item.children);
              if (found) return found;
          }
      }
      return null;
  }

  // --- HANDLERS ---
  const handleCheckPermissions = async () => {
      setCheckingPerms(true);
      const result = await StorageService.checkDatabasePermissions();
      setCheckingPerms(false);
      showAlert("Permessi Database", result.message);
  };

  const handleLogout = async () => {
      await logout();
  };

  const handleOpenLightbox = (index: number, source: 'staged' | 'database') => {
      setLightboxSource(source);
      setLightboxIndex(index);
      setSingleLightboxPhoto(null);
  };

  const handleOpenSingleLightbox = (photo: Photo) => {
      setSingleLightboxPhoto(photo);
      setLightboxIndex(null);
  }

  // --- MENU RESET LOGIC (Shared) ---
  const handleResetMenu = async () => {
      const backupMenu = [...menuItems];
      try {
          await StorageService.resetMenuToDefault();
          await refreshData();
          showToast(
              "Menu ripristinato al default.", 
              "ANNULLA", 
              async () => {
                   await updateMenu(backupMenu);
                   showToast("Ripristino annullato. Menu precedente restaurato.");
              }
          );
      } catch(e: any) {
          showAlert("Errore", e.message);
      }
  };

  // --- SHARED LOGIC (COVER GENERATION & SELECTION) ---
  const handleOpenGenerationModal = (item: MenuItem) => {
      setGeneratingCoverForId(item.id);
      setGenerationPrompt(`Artistic collage of ${item.label} (Context: ${item.tagFilter})`);
      setGenerationRefImage(null);
      setGeneratedVariations([]);
      setShowGenerationModal(true);
  };

  const handleGenerate = async () => {
      if (!generatingCoverForId || !generationPrompt) return;
      setAnalyzingCover(true);
      setGeneratedVariations([]);
      try {
          const variations = await GeminiService.generateCoverVariations(generationPrompt, generationRefImage?.url);
          if (variations.length === 0) throw new Error("Nessuna immagine generata. Riprova.");
          setGeneratedVariations(variations);
      } catch (e: any) {
          showToast("Fallito: " + e.message);
      } finally {
          setAnalyzingCover(false);
      }
  };

  const handleSaveCover = async (selectedBase64Image: string) => {
      if (!generatingCoverForId) return;
      
      try {
          const uploadPromises = generatedVariations.map((variantBase64, index) => 
              StorageService.uploadMenuCover(generatingCoverForId!, variantBase64, index)
          );
          
          const uploadedUrls = await Promise.all(uploadPromises);
          
          const selectedIndex = generatedVariations.indexOf(selectedBase64Image);
          const activeUrl = uploadedUrls[selectedIndex !== -1 ? selectedIndex : 0];

          const updateItemInTree = (items: MenuItem[]): MenuItem[] => items.map(i => {
              if (i.id === generatingCoverForId) return { 
                  ...i, 
                  coverImageUrl: activeUrl,
                  coverVariations: uploadedUrls 
              };
              if (i.children) return { ...i, children: updateItemInTree(i.children) };
              return i;
          });
          
          await updateMenu(updateItemInTree(menuItems));
          showToast("Cover salvata correttamente! (Varianti archiviate)");
          setShowGenerationModal(false);
          setGeneratedVariations([]);
      } catch (e: any) {
          showToast("Errore salvataggio: " + e.message);
      } finally {
          setGeneratingCoverForId(null);
      }
  };

  const handleSelectCoverFromPhoto = async (photoUrl: string) => {
      if (selectingCoverForMenuItemId) {
          const updateItemInTree = (items: MenuItem[]): MenuItem[] => items.map(i => {
              if (i.id === selectingCoverForMenuItemId) return { ...i, coverImageUrl: photoUrl };
              if (i.children) return { ...i, children: updateItemInTree(i.children) };
              return i;
          });
          await updateMenu(updateItemInTree(menuItems));
          setSelectingCoverForMenuItemId(null);
          showToast("Cover aggiornata!");
      } else if (isSelectingRefImage) {
          setGenerationRefImage({ id: 'repo', url: photoUrl, title: 'Repo Cover', tags: [], createdAt: 0 });
          setIsSelectingRefImage(false);
      }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if(!file) return;
      
      try {
          const url = await StorageService.uploadCustomCover(file);
          if (selectingCoverForMenuItemId) {
              handleSelectCoverFromPhoto(url);
          } else {
              handleSelectCoverFromPhoto(url);
          }
          if(coverSource === 'covers') {
               setRepoCovers(prev => [url, ...prev]);
          }
      } catch(e: any) {
          showAlert("Errore Upload", e.message);
      }
  };

  const handleDeleteRepoCover = async (url: string, e: React.MouseEvent) => {
      e.stopPropagation();
      const usedBy = findCoverUsage(url, menuItems);
      if (usedBy) {
          showAlert("Impossibile Eliminare", `Questa immagine è attualmente in uso per la voce: "${usedBy}".\nCambia la cover di quella voce prima di eliminare il file.`);
          return;
      }

      showConfirm("Elimina File", "Sei sicuro di voler eliminare definitivamente questa immagine dal server?", async () => {
          try {
              await StorageService.deleteFileFromUrl(url);
              setRepoCovers(prev => prev.filter(c => c !== url));
              showToast("File eliminato.");
          } catch (e: any) {
              showAlert("Errore", e.message);
          }
      });
  }

  const handleSelectVariation = async (url: string) => {
      if (!variationSelectionItemId) return;
      const updateItemInTree = (items: MenuItem[]): MenuItem[] => items.map(i => {
          if (i.id === variationSelectionItemId) return { ...i, coverImageUrl: url };
          if (i.children) return { ...i, children: updateItemInTree(i.children) };
          return i;
      });
      await updateMenu(updateItemInTree(menuItems));
      setVariationSelectionItemId(null);
      showToast("Cover aggiornata dalla selezione.");
  };

  useEffect(() => {
      if (coverSource === 'covers' && (selectingCoverForMenuItemId || isSelectingRefImage)) {
          setIsLoadingRepoCovers(true);
          StorageService.getAllCovers()
            .then(urls => setRepoCovers(urls))
            .catch(err => showToast("Errore caricamento cover: " + err.message))
            .finally(() => setIsLoadingRepoCovers(false));
      }
  }, [coverSource, selectingCoverForMenuItemId, isSelectingRefImage]);


  const currentLightboxList = lightboxSource === 'staged' ? stagedPhotos : photos; 

  return (
    <div className="min-h-screen bg-neutral-100 dark:bg-black text-neutral-900 dark:text-neutral-200 p-4 md:p-12 pb-32 selection:bg-blue-500/30 transition-colors duration-300">
      
      {/* GLOBAL MODALS */}
      <SystemModal isOpen={modalConfig.isOpen} type={modalConfig.type} title={modalConfig.title} message={modalConfig.message} onClose={closeSystemModal} onConfirm={modalConfig.onConfirm} />
      
      <UserManagementModal
          isOpen={showUserManagement}
          onClose={() => setShowUserManagement(false)}
      />

      {/* 1. COVER SELECTION MODAL */}
      {(selectingCoverForMenuItemId || isSelectingRefImage) && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in">
              <div className="bg-white dark:bg-[#1c1c1e] w-full max-w-5xl h-[85vh] rounded-3xl shadow-2xl flex flex-col border border-neutral-200 dark:border-white/10 overflow-hidden">
                  <div className="p-4 border-b border-neutral-200 dark:border-white/10 flex justify-between items-center bg-neutral-50 dark:bg-neutral-900">
                      <div>
                          <h3 className="text-xl font-bold text-neutral-900 dark:text-white">Seleziona Copertina</h3>
                          <p className="text-sm text-neutral-500">
                              {selectingCoverForMenuItemId ? `Scegli un'immagine per "${findMenuItem(menuItems, selectingCoverForMenuItemId)?.label}"` : 'Scegli immagine di riferimento per AI'}
                          </p>
                      </div>
                      <div className="flex bg-neutral-200 dark:bg-neutral-800 p-1 rounded-xl">
                          <button onClick={() => setCoverSource('library')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${coverSource === 'library' ? 'bg-white dark:bg-neutral-600 shadow text-black dark:text-white' : 'text-neutral-500'}`}>Libreria Foto</button>
                          <button onClick={() => setCoverSource('covers')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${coverSource === 'covers' ? 'bg-white dark:bg-neutral-600 shadow text-black dark:text-white' : 'text-neutral-500'}`}>Archivio Cover</button>
                      </div>
                      <button onClick={() => { setSelectingCoverForMenuItemId(null); setIsSelectingRefImage(false); }} className="p-2 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-full"><IconClose /></button>
                  </div>
                  
                  <div className="p-4 border-b border-neutral-200 dark:border-white/10 bg-white dark:bg-neutral-900 flex gap-4 items-center">
                      <div className="flex-1 relative">
                          <IconSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                          <input type="text" placeholder="Cerca..." value={coverSearchTerm} onChange={(e) => setCoverSearchTerm(e.target.value)} className="w-full glass-input pl-10 pr-4 py-2 rounded-xl text-sm" />
                      </div>
                      <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-neutral-500 uppercase">Filtro Rapido:</span>
                          <select value={coverSelectionFilter || ''} onChange={(e) => setCoverSelectionFilter(e.target.value || null)} className="bg-neutral-100 dark:bg-neutral-800 text-sm rounded-lg px-3 py-2 border border-neutral-200 dark:border-white/10 outline-none">
                              <option value="">Tutte</option>
                              {allAvailableTags.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                      </div>
                      <input ref={customCoverInputRef} type="file" accept="image/*" onChange={handleCoverUpload} className="hidden" />
                      <button onClick={() => customCoverInputRef.current?.click()} className="px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-bold shadow hover:bg-blue-500 flex items-center gap-2"><IconUpload width={14} height={14} /> Carica</button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 bg-neutral-100 dark:bg-black/20">
                      {coverSource === 'library' ? (
                          <div className="grid grid-cols-4 md:grid-cols-6 gap-3">
                              {coverSelectionPhotos.map(p => (
                                  <div key={p.id} className="relative aspect-square cursor-pointer group rounded-lg overflow-hidden border border-neutral-200 dark:border-white/10" onClick={() => handleSelectCoverFromPhoto(p.url)}>
                                      <img src={p.url} className="w-full h-full object-cover transition-transform group-hover:scale-110" loading="lazy" />
                                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center"><IconCheck className="text-white opacity-0 group-hover:opacity-100 transform scale-0 group-hover:scale-100 transition-all" width={32} height={32} /></div>
                                  </div>
                              ))}
                              {coverSelectionPhotos.length === 0 && <div className="col-span-full text-center py-10 text-neutral-400">Nessuna foto trovata.</div>}
                          </div>
                      ) : (
                          <div className="grid grid-cols-4 md:grid-cols-6 gap-3">
                              {isLoadingRepoCovers ? <div className="col-span-full text-center py-10 text-neutral-500">Caricamento...</div> : 
                                repoCovers.map((url, idx) => (
                                  <div key={idx} className="relative aspect-square cursor-pointer group rounded-lg overflow-hidden border border-neutral-200 dark:border-white/10" onClick={() => handleSelectCoverFromPhoto(url)}>
                                      <img src={url} className="w-full h-full object-cover transition-transform group-hover:scale-110" loading="lazy" />
                                      <button onClick={(e) => handleDeleteRepoCover(url, e)} className="absolute top-1 right-1 bg-red-600 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity z-10"><IconTrash width={12} height={12} /></button>
                                  </div>
                              ))}
                              {!isLoadingRepoCovers && repoCovers.length === 0 && <div className="col-span-full text-center py-10 text-neutral-400">Nessuna cover in archivio.</div>}
                          </div>
                      )}
                  </div>
              </div>
          </div>
      )}

      {/* 2. GENERATION MODAL */}
      {showGenerationModal && generatingCoverForId && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in">
              <div className="bg-white dark:bg-[#1c1c1e] w-full max-w-4xl rounded-3xl shadow-2xl flex flex-col border border-neutral-200 dark:border-white/10 overflow-hidden">
                  <div className="p-6 border-b border-neutral-200 dark:border-white/10 flex justify-between items-center">
                      <h3 className="text-xl font-bold flex items-center gap-2"><IconMagic /> Generatore Cover AI</h3>
                      <button onClick={() => setShowGenerationModal(false)} className="p-2 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-full"><IconClose /></button>
                  </div>
                  <div className="p-6 flex-1 overflow-y-auto">
                      <div className="flex gap-4 mb-6">
                          <div className="flex-1">
                              <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Prompt (Descrizione)</label>
                              <textarea value={generationPrompt} onChange={(e) => setGenerationPrompt(e.target.value)} className="w-full h-32 glass-input p-4 rounded-xl resize-none text-sm" placeholder="Descrivi l'immagine che vuoi generare..." />
                          </div>
                          <div className="w-48 flex flex-col">
                              <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Immagine Riferimento</label>
                              <div className="flex-1 border-2 border-dashed border-neutral-300 dark:border-white/20 rounded-xl flex items-center justify-center cursor-pointer hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors relative overflow-hidden" onClick={() => setIsSelectingRefImage(true)}>
                                  {generationRefImage ? <img src={generationRefImage.url} className="w-full h-full object-cover" /> : <div className="text-center text-neutral-400"><IconImage className="mx-auto mb-2" /><span className="text-xs">Scegli da Galleria</span></div>}
                                  {generationRefImage && <button onClick={(e) => { e.stopPropagation(); setGenerationRefImage(null); }} className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-1"><IconClose width={12} height={12} /></button>}
                              </div>
                          </div>
                      </div>
                      <button onClick={handleGenerate} disabled={analyzingCover || !generationPrompt} className="w-full py-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl font-bold shadow-lg disabled:opacity-50 flex items-center justify-center gap-2 mb-8">
                          {analyzingCover ? <><div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Generazione in corso...</> : <><IconMagic /> Genera Varianti</>}
                      </button>
                      
                      {generatedVariations.length > 0 && (
                          <div className="grid grid-cols-3 gap-4">
                              {generatedVariations.map((img, idx) => (
                                  <div key={idx} className="relative aspect-video rounded-xl overflow-hidden group cursor-pointer border-2 border-transparent hover:border-blue-500 transition-all" onClick={() => handleSaveCover(img)}>
                                      <img src={img} className="w-full h-full object-cover" />
                                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                          <span className="bg-blue-600 text-white px-4 py-2 rounded-full font-bold text-sm shadow-lg">Usa Questa</span>
                                      </div>
                                  </div>
                              ))}
                          </div>
                      )}
                  </div>
              </div>
          </div>
      )}

      {/* 3. VARIATION SELECTION MODAL */}
      {variationSelectionItemId && variationItem && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in">
              <div className="bg-white dark:bg-[#1c1c1e] w-full max-w-4xl rounded-3xl shadow-2xl flex flex-col border border-neutral-200 dark:border-white/10 overflow-hidden">
                  <div className="p-6 border-b border-neutral-200 dark:border-white/10 flex justify-between items-center">
                      <h3 className="text-xl font-bold">Varianti Cover: {variationItem.label}</h3>
                      <button onClick={() => setVariationSelectionItemId(null)} className="p-2 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-full"><IconClose /></button>
                  </div>
                  <div className="p-6 grid grid-cols-2 md:grid-cols-3 gap-4 bg-neutral-100 dark:bg-black/20 max-h-[70vh] overflow-y-auto">
                      {variationItem.coverVariations?.map((url, idx) => (
                          <div key={idx} className={`relative aspect-video rounded-xl overflow-hidden cursor-pointer border-4 transition-all ${url === variationItem.coverImageUrl ? 'border-green-500 shadow-xl scale-[1.02]' : 'border-transparent hover:border-blue-500'}`} onClick={() => handleSelectVariation(url)}>
                              <img src={url} className="w-full h-full object-cover" />
                              {url === variationItem.coverImageUrl && <div className="absolute top-2 right-2 bg-green-500 text-white p-1 rounded-full"><IconCheck /></div>}
                          </div>
                      ))}
                      {(!variationItem.coverVariations || variationItem.coverVariations.length === 0) && <div className="col-span-full text-center py-10 text-neutral-500">Nessuna variante disponibile.</div>}
                  </div>
              </div>
          </div>
      )}

      {/* 4. PREVIEW MODAL */}
      {previewCoverUrl && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/95 p-4 animate-fade-in" onClick={() => setPreviewCoverUrl(null)}>
              <img src={previewCoverUrl} className="max-w-full max-h-[90vh] rounded-lg shadow-2xl" />
              <button className="absolute top-4 right-4 text-white/50 hover:text-white p-2" onClick={() => setPreviewCoverUrl(null)}><IconClose width={32} height={32} /></button>
          </div>
      )}
      
      {toastConfig && (
          <div className="fixed bottom-10 right-10 z-[100] bg-neutral-900 text-white px-6 py-3 rounded-xl shadow-2xl animate-fade-in flex items-center gap-4">
              <div className="flex items-center gap-3">
                  <IconCheck />
                  <span className="font-medium">{toastConfig.message}</span>
              </div>
              {toastConfig.onAction && (
                  <button 
                      onClick={() => {
                          toastConfig.onAction!();
                          setToastConfig(null);
                      }}
                      className="bg-white text-black px-3 py-1 rounded-lg text-xs font-bold hover:bg-neutral-200 transition-colors"
                  >
                      {toastConfig.actionLabel}
                  </button>
              )}
          </div>
      )}

      {/* ... Lightbox logic ... */}
      {singleLightboxPhoto && (
          <Lightbox photo={singleLightboxPhoto} onClose={() => setSingleLightboxPhoto(null)} hasNext={false} hasPrev={false} />
      )}

      {lightboxIndex !== null && currentLightboxList[lightboxIndex] && !singleLightboxPhoto && (
          <Lightbox photo={currentLightboxList[lightboxIndex]} onClose={() => setLightboxIndex(null)} onNext={() => setLightboxIndex(prev => (prev !== null && prev < currentLightboxList.length - 1 ? prev + 1 : 0))} onPrev={() => setLightboxIndex(prev => (prev !== null && prev > 0 ? prev - 1 : currentLightboxList.length - 1))} hasNext={lightboxIndex < currentLightboxList.length - 1} hasPrev={lightboxIndex > 0} />
      )}

      {/* --- MAIN HEADER --- */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight text-neutral-900 dark:text-white mb-2">Backoffice</h1>
          <p className="text-neutral-500 dark:text-neutral-400">Gestisci contenuti e configurazioni del sito.</p>
        </div>
        <div className="flex flex-col md:items-end gap-3">
             <div className="flex gap-4 mt-2">
                 <button onClick={handleCheckPermissions} disabled={checkingPerms} className="flex items-center gap-2 px-4 py-2 bg-neutral-800 text-neutral-400 text-xs rounded-full hover:bg-neutral-700 transition-colors"><IconActivity /> {checkingPerms ? '...' : 'Test Database'}</button>
                 <button onClick={() => setShowUserManagement(true)} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-full transition-colors shadow-lg shadow-blue-600/20"><IconList /> Gestione Utenti</button>
                 <Link to="/" className="px-6 py-3 rounded-full bg-neutral-200 dark:bg-white/10 hover:bg-neutral-300 dark:hover:bg-white/20 text-neutral-900 dark:text-white font-bold transition-colors">Apri Galleria</Link>
                 <button onClick={handleLogout} className="px-6 py-3 rounded-full bg-red-600 hover:bg-red-500 text-white font-bold transition-colors shadow-lg shadow-red-600/20">Esci</button>
             </div>
        </div>
    </div>

      {/* --- TABS NAVIGATION (REORGANIZED) --- */}
      <div className="flex gap-2 mb-8 bg-neutral-200 dark:bg-white/5 p-1 rounded-2xl w-fit flex-wrap overflow-x-auto">
          {/* CONTENUTI */}
          <button onClick={() => setActiveTab('photos')} className={`px-6 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === 'photos' ? 'bg-white dark:bg-neutral-800 text-black dark:text-white shadow-sm' : 'text-neutral-500 hover:text-black dark:hover:text-white'}`}>Carica Foto</button>
          <button onClick={() => setActiveTab('library')} className={`px-6 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === 'library' ? 'bg-white dark:bg-neutral-800 text-black dark:text-white shadow-sm' : 'text-neutral-500 hover:text-black dark:hover:text-white'}`}>Libreria</button>
          
          {/* ORGANIZZAZIONE */}
          <div className="w-px h-6 bg-neutral-300 dark:bg-white/10 mx-1 self-center"></div>
          <button onClick={() => setActiveTab('menu')} className={`px-6 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === 'menu' ? 'bg-white dark:bg-neutral-800 text-black dark:text-white shadow-sm' : 'text-neutral-500 hover:text-black dark:hover:text-white'}`}>Menu</button>
          <button onClick={() => setActiveTab('tags')} className={`px-6 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === 'tags' ? 'bg-white dark:bg-neutral-800 text-black dark:text-white shadow-sm' : 'text-neutral-500 hover:text-black dark:hover:text-white'}`}>Tag</button>
          
          {/* ASPETTO */}
          <div className="w-px h-6 bg-neutral-300 dark:bg-white/10 mx-1 self-center"></div>
          <button onClick={() => setActiveTab('home')} className={`px-6 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === 'home' ? 'bg-white dark:bg-neutral-800 text-black dark:text-white shadow-sm' : 'text-neutral-500 hover:text-black dark:hover:text-white'}`}>Home</button>
          <button onClick={() => setActiveTab('design')} className={`px-6 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === 'design' ? 'bg-white dark:bg-neutral-800 text-purple-600 dark:text-purple-400 shadow-sm' : 'text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300'}`}><IconMagic width={16} height={16} /> Design</button>
          
          {/* SISTEMA */}
          <div className="w-px h-6 bg-neutral-300 dark:bg-white/10 mx-1 self-center"></div>
          <button onClick={() => setActiveTab('advanced')} className={`px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2 whitespace-nowrap ${activeTab === 'advanced' ? 'bg-white dark:bg-neutral-800 text-green-600 dark:text-green-400 shadow-sm' : 'text-green-600 dark:text-green-400 hover:text-green-700 dark:hover:text-green-300'}`}><IconServer width={16} height={16} /> Avanzate</button>
      </div>

      {/* --- TAB CONTENT --- */}
      {activeTab === 'photos' && (
            <StagingTab 
                stagedPhotos={stagedPhotos} 
                setStagedPhotos={setStagedPhotos} 
                dbPhotos={photos}
                menuItems={menuItems}
                allAvailableTags={allAvailableTags}
                onCommit={async () => { await addPhotos(stagedPhotos); setStagedPhotos([]); showToast("Foto pubblicate!"); }}
                onDirectPublish={addPhotos}
                onShowToast={(msg) => showToast(msg)}
                onShowConfirm={showConfirm}
                onOpenLightbox={(idx) => handleOpenLightbox(idx, 'staged')}
                onResetMenu={handleResetMenu}
            />
      )}

      {activeTab === 'library' && (
          <ImageSearchEngineTab
              photos={photos}
              onEditPhoto={editPhoto}
              onDeletePhoto={removePhoto}
              onOpenLightbox={handleOpenSingleLightbox}
              allAvailableTags={allAvailableTags}
              onShowToast={(msg) => showToast(msg)}
              onShowConfirm={showConfirm}
              menuItems={menuItems}
          />
      )}

      {activeTab === 'menu' && (
          <MenuTab 
              menuItems={menuItems} 
              allAvailableTags={allAvailableTags} 
              onUpdateMenu={async (m) => { await updateMenu(m); }}
              onResetToDefault={handleResetMenu}
              onShowToast={(msg) => showToast(msg)}
              onShowAlert={showAlert}
              onShowConfirm={showConfirm}
              onOpenCoverSelection={(id, tag) => { 
                  setSelectingCoverForMenuItemId(id); 
                  setCoverSelectionFilter(tag || null); 
                  setCoverSearchTerm(''); 
                  setCoverSource('library');
              }}
              onOpenGenerationModal={handleOpenGenerationModal}
              onSetPreviewCover={setPreviewCoverUrl}
              onOpenVariationSelector={setVariationSelectionItemId}
          />
      )}

      {activeTab === 'tags' && (
          <TagsTab 
              sortedTags={sortedTags}
              onRefreshData={refreshData}
              onShowToast={(msg) => showToast(msg)}
              onShowConfirm={showConfirm}
          />
      )}

      {activeTab === 'home' && (
          <HomeTab 
              homeConfig={homeConfig} 
              photos={photos} 
              allAvailableTags={allAvailableTags} 
              onSaveHomeConfig={async (c) => { await StorageService.saveHomeConfig(c); await refreshData(); }}
              onShowToast={(msg) => showToast(msg)}
              onShowAlert={showAlert}
          />
      )}

      {activeTab === 'design' && (
          <DesignTab 
              homeConfig={homeConfig}
              onSaveHomeConfig={async (c) => { await StorageService.saveHomeConfig(c); await refreshData(); }}
              onShowToast={(msg) => showToast(msg)}
              onShowAlert={showAlert}
          />
      )}

      {activeTab === 'advanced' && (
          <AdvancedTab 
              onOpenUserManagement={() => setShowUserManagement(true)}
              onShowToast={(msg) => showToast(msg)}
              onShowAlert={showAlert}
              onShowConfirm={showConfirm}
              onRefreshData={refreshData}
          />
      )}
    </div>
  );
};
