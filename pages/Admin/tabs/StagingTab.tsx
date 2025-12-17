
import React, { useState, useRef, useMemo, useEffect } from 'react';
import { Photo, MenuItem } from '../../../types';
import { IconPlus, IconChevronDown, IconCheck, IconTrash, IconFilter, IconFilterOff, IconX, IconToggleLeft, IconToggleRight, IconSortAZ, IconFileText, IconRefresh, IconCalendar, IconType, IconLock } from '../../../components/Icons';
import { TagInput } from '../../../components/TagInput';
import { MenuTreeSelector } from '../../../components/admin/MenuTreeSelector';
import { MetadataService } from '../../../services/metadataService';
import { GeminiService } from '../../../services/geminiService';
import { StorageService } from '../../../services/storageService';
import { TagUtils } from '../../../utils/tagUtils';
import { HtmlEditorModal } from '../../../components/admin/HtmlEditorModal';
import { useApp } from '../../../context/AppContext';

interface StagingTabProps {
    stagedPhotos: Photo[];
    setStagedPhotos: React.Dispatch<React.SetStateAction<Photo[]>>;
    dbPhotos: Photo[];
    menuItems: MenuItem[];
    allAvailableTags: string[];
    onCommit: () => Promise<void>;
    onDirectPublish: (photos: Photo[]) => Promise<void>;
    onShowToast: (msg: string) => void;
    onShowConfirm: (title: string, msg: string, action: () => void) => void;
    onOpenLightbox: (index: number) => void;
    onResetMenu: () => Promise<void>;
}

// Blocking Overlay Component with Timer (Counter Removed)
const BlockingOverlay = ({ message }: { message: string }) => {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setSeconds(s => s + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="fixed inset-0 z-[1000] bg-black/50 flex flex-col items-center justify-center text-white backdrop-blur-sm animate-fade-in cursor-wait">
      <div className="w-20 h-20 border-4 border-white/10 border-t-blue-500 rounded-full animate-spin mb-8"></div>
      
      <h2 className="text-3xl font-bold mb-4 tracking-tight whitespace-pre-line text-center max-w-2xl leading-relaxed">
          {message}
      </h2>

      <div className="px-6 py-2 bg-white/10 rounded-full font-mono text-xl border border-white/10 shadow-lg">
          {new Date(seconds * 1000).toISOString().substr(11, 8)}
      </div>
    </div>
  );
};

// Helper per mappare i mesi numerici in testo
const MONTH_NAMES = [
    'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 
    'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
];

// Helper per estrarre Giorno, Mese (testo) e Anno dalle stringhe data
const extractDateInfoFromTag = (tag: string): { day?: string, month?: string, year?: string } => {
    const cleaned = tag.trim().toLowerCase();
    const result: { day?: string, month?: string, year?: string } = {};

    // 1. Formato YYYYMMDD (es. 20060801)
    if (/^\d{8}$/.test(cleaned)) {
        result.year = cleaned.substring(0, 4);
        const monthNum = parseInt(cleaned.substring(4, 6), 10);
        result.day = cleaned.substring(6, 8);
        
        if (monthNum >= 1 && monthNum <= 12) {
            result.month = MONTH_NAMES[monthNum - 1];
        }
    }
    // 2. Formato DD mese YYYY (es. "01 agosto 2006", "01agosto2006")
    else {
        const match = cleaned.match(/^(\d{1,2})\s*([a-zà-ù]+)\s*(\d{4})$/);
        if (match) {
            result.day = match[1].padStart(2, '0');
            // Capitalizza la prima lettera del mese
            const rawMonth = match[2];
            result.month = rawMonth.charAt(0).toUpperCase() + rawMonth.slice(1);
            result.year = match[3];
        }
    }

    return result;
};

// Helper to find tag from menu item ID
const findMenuItemTag = (items: MenuItem[], id: string): string | undefined => {
    for (const item of items) {
        if (item.id === id) return item.tagFilter; // Return the slug/primary tag
        if (item.children) {
            const found = findMenuItemTag(item.children, id);
            if (found) return found;
        }
    }
    return undefined;
};

// Helper to safely convert date for datetime-local input
const safeIsoDate = (dateStr?: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    const tzOffset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - tzOffset).toISOString().slice(0, 16);
};

export const StagingTab: React.FC<StagingTabProps> = ({ 
    stagedPhotos, 
    setStagedPhotos,
    dbPhotos, 
    menuItems,
    allAvailableTags, 
    onCommit,
    onDirectPublish,
    onShowToast,
    onShowConfirm,
    onOpenLightbox,
    onResetMenu
}) => {
    // Access context to force refresh after manual upload loop
    const { refreshData } = useApp();

    // UI State
    const [isUploadSectionOpen, setIsUploadSectionOpen] = useState(true);
    const [importMetadataOnly, setImportMetadataOnly] = useState(true);
    const [directPublish, setDirectPublish] = useState(false);
    
    // Upload Config State
    // Default date: Current Local Time ISO string without seconds/ms
    const [uploadDate, setUploadDate] = useState<string>(() => {
        const now = new Date();
        now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
        return now.toISOString().slice(0, 16);
    });
    
    // AUTO-CALCULATION FOR START ORDER
    const calculatedNextOrder = useMemo(() => {
        let max = 0;
        if (dbPhotos.length > 0) {
            const dbMax = dbPhotos.reduce((acc, p) => p.order ? Math.max(acc, p.order) : acc, 0);
            max = Math.max(max, dbMax);
        }
        if (stagedPhotos.length > 0) {
            const stageMax = stagedPhotos.reduce((acc, p) => p.order ? Math.max(acc, p.order) : acc, 0);
            max = Math.max(max, stageMax);
        }
        return max + 1;
    }, [dbPhotos, stagedPhotos]);

    const [startOrder, setStartOrder] = useState<number>(calculatedNextOrder);

    useEffect(() => {
        setStartOrder(calculatedNextOrder);
    }, [calculatedNextOrder]);

    const [selectedMenuId, setSelectedMenuId] = useState<string>('');
    const [blockingState, setBlockingState] = useState<{active: boolean, message: string} | null>(null);

    // Filter State
    const [filterTags, setFilterTags] = useState<string[]>([]);
    const [filterLogic, setFilterLogic] = useState<'AND' | 'OR'>('OR');
    const [tagSearchTerm, setTagSearchTerm] = useState('');
    const [isFilterOpen, setIsFilterOpen] = useState(false);

    // Pagination / Lazy Load State
    const [visibleCount, setVisibleCount] = useState(10);
    const BATCH_SIZE = 10;
    const loadMoreRef = useRef<HTMLDivElement>(null);
    
    // Batch Upload State (for drag & drop)
    const [isDragOver, setIsDragOver] = useState(false);
    const [bulkTagText, setBulkTagText] = useState('');
    
    // HTML Editor State
    const [editingTextPhotoId, setEditingTextPhotoId] = useState<string | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const fileInputId = "file-upload-input";

    const filteredStagedPhotos = useMemo(() => {
        if (filterTags.length === 0) return stagedPhotos;

        return stagedPhotos.filter(photo => {
            if (filterLogic === 'OR') {
                return filterTags.some(tag => photo.tags.includes(tag));
            } else {
                return filterTags.every(tag => photo.tags.includes(tag));
            }
        });
    }, [stagedPhotos, filterTags, filterLogic]);

    const displayedFilterTags = useMemo(() => {
        if (!tagSearchTerm) return allAvailableTags;
        return allAvailableTags.filter(t => t.toLowerCase().includes(tagSearchTerm.toLowerCase()));
    }, [allAvailableTags, tagSearchTerm]);

    useEffect(() => {
        setVisibleCount(BATCH_SIZE);
    }, [filterTags, filterLogic, stagedPhotos.length]);

    useEffect(() => {
        const observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting && visibleCount < filteredStagedPhotos.length) {
                setVisibleCount(prev => prev + BATCH_SIZE);
            }
        }, { threshold: 0.1, rootMargin: '100px' });

        if (loadMoreRef.current) observer.observe(loadMoreRef.current);
        return () => { if (loadMoreRef.current) observer.unobserve(loadMoreRef.current); };
    }, [visibleCount, filteredStagedPhotos.length]);

    const visibleStagedPhotos = useMemo(() => {
        return filteredStagedPhotos.slice(0, visibleCount);
    }, [filteredStagedPhotos, visibleCount]);


    // --- PROCESSING & BATCH LOGIC ---

    const processFilesBatch = async (allFiles: File[], startIndex: number = 0, totalProcessedPreviously: number = 0) => {
        const UPLOAD_BATCH_SIZE = 100;
        const currentBatchFiles = allFiles.slice(startIndex, startIndex + UPLOAD_BATCH_SIZE);
        const isLastBatch = startIndex + UPLOAD_BATCH_SIZE >= allFiles.length;
        const batchNumber = Math.floor(startIndex / UPLOAD_BATCH_SIZE) + 1;
        const totalBatches = Math.ceil(allFiles.length / UPLOAD_BATCH_SIZE);

        setBlockingState({ 
            active: true, 
            message: totalBatches > 1 
                ? `Elaborazione Batch ${batchNumber} di ${totalBatches}...\n(${currentBatchFiles.length} foto in analisi)` 
                : `Elaborazione ${currentBatchFiles.length} foto...`
        });

        // 1. Process files (Metadata + AI)
        const processedPhotos: Photo[] = [];
        const fallbackDate = new Date(uploadDate);
        
        const categoryTag = selectedMenuId ? findMenuItemTag(menuItems, selectedMenuId) : undefined;
        if (categoryTag) {
            TagUtils.addDynamicTag(categoryTag);
        }

        const processingPromises = currentBatchFiles.map((file, index) => new Promise<void>((resolve) => {
            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    const base64 = event.target?.result as string;
                    
                    // --- EXTRACT DIMENSIONS & SIZE ---
                    let width = 0;
                    let height = 0;
                    const sizeInBytes = file.size;

                    try {
                        await new Promise<void>((res) => {
                            const img = new Image();
                            img.onload = () => {
                                width = img.naturalWidth;
                                height = img.naturalHeight;
                                res();
                            };
                            img.onerror = () => res(); // Continue even if img load fails
                            img.src = base64;
                        });
                    } catch (e) {
                        console.warn("Failed to extract dimensions", e);
                    }
                    // ---------------------------------

                    let finalTags: string[] = [];
                    let gpsData: { lat: number, lng: number } | undefined = undefined;
                    
                    let dateTaken = !isNaN(fallbackDate.getTime()) ? fallbackDate.toISOString() : new Date(file.lastModified).toISOString();
                    let shootDate: string | undefined = undefined;

                    let currentOrder = startOrder + totalProcessedPreviously + index;

                    const metadata = await MetadataService.extractMetadataTags(file);
                    const metaTags = metadata.tags;
                    gpsData = metadata.gps;
                    
                    const isFirstPhotoOfBatch = (index === 0 && startIndex === 0 && totalProcessedPreviously === 0);

                    if (metadata.date) {
                        dateTaken = metadata.date.toISOString();
                        if (isFirstPhotoOfBatch) {
                            const localDateStr = new Date(metadata.date.getTime() - (metadata.date.getTimezoneOffset() * 60000)).toISOString().slice(0, 16);
                            setUploadDate(localDateStr);
                        }
                    }

                    if (metadata.shootDate) {
                        shootDate = metadata.shootDate.toISOString();
                    }

                    let description = metadata.description;

                    const derivedTags: string[] = [];
                    metaTags.forEach(tag => {
                        const { day, month, year } = extractDateInfoFromTag(tag);
                        if (day) derivedTags.push(day);
                        if (month) derivedTags.push(month);
                        if (year) derivedTags.push(year);
                    });
                    
                    const allInitialTags = [...metaTags, ...derivedTags];
                    allInitialTags.forEach(tag => TagUtils.addDynamicTag(tag));
                    let currentTags = TagUtils.validateAndNormalizeTags(allInitialTags);
    
                    // --- AUTOMATIC DATE TAG GENERATION (DD Mese YYYY) ---
                    // Use shootDate if available, otherwise dateTaken (which has fallbacks to file mod time)
                    const dateSourceForTag = shootDate || dateTaken;
                    if (dateSourceForTag) {
                        const newTagRaw = TagUtils.generateDateTag(dateSourceForTag);
                        // Se il tag generato è valido e non è già presente
                        if (newTagRaw) {
                            // Check canonical to reuse existing casing (like internal function)
                            const existingCanonical = TagUtils.findCanonicalTag(newTagRaw);
                            const finalTag = existingCanonical || newTagRaw;

                            if (!currentTags.includes(finalTag)) {
                                TagUtils.addDynamicTag(finalTag); // Ensure it's registered
                                currentTags.push(finalTag);
                            }
                        }
                    }

                    if (!importMetadataOnly && (currentTags.length < 10 || !description)) {
                        setBlockingState(prev => ({ ...prev!, message: `Analisi AI (Tag & Descrizione):\n${file.name}` }));
                        const mime = file.type;
                        const aiResult = await GeminiService.generateTagsAndDescription(base64, mime, currentTags, description);
                        currentTags = [...currentTags, ...aiResult.tags];
                        if (!description && aiResult.description) {
                            description = aiResult.description;
                        }
                    }
                    
                    if (categoryTag && !currentTags.includes(categoryTag)) {
                        currentTags.push(categoryTag);
                    }

                    const limit = Math.max(10, currentTags.length);
                    finalTags = TagUtils.cleanAndLimitTags(currentTags, limit);
                    if (finalTags.length === 0) finalTags = ['Altro'];

                    const newPhoto: Photo = {
                        id: crypto.randomUUID(),
                        url: base64,
                        title: file.name, // Use original filename with extension as requested
                        originalFilename: file.name, // ADDED: Set originalFilename on import
                        tags: finalTags,
                        createdAt: Date.now(),
                        gps: gpsData,
                        order: currentOrder,
                        date: dateTaken,
                        shootDate: shootDate,
                        isVisible: true,
                        description: description,
                        // NEW METADATA FIELDS
                        width: width > 0 ? width : undefined,
                        height: height > 0 ? height : undefined,
                        sizeInBytes: sizeInBytes > 0 ? sizeInBytes : undefined
                    };
                    processedPhotos.push(newPhoto);
                } catch (err) {
                    console.error("Error processing file", file.name, err);
                }
                resolve();
            };
            reader.onerror = () => resolve();
            reader.readAsDataURL(file);
        }));
    
        await Promise.all(processingPromises);

        const currentTotalProcessed = totalProcessedPreviously + processedPhotos.length;

        // 2. Action based on Direct Publish
        if (directPublish) {
            setBlockingState({ 
                active: true, 
                message: `Pubblicazione Batch ${batchNumber} in corso...`
            });
            
            // FAST PARALLEL UPLOAD IN CHUNKS OF 20
            const CHUNK_SIZE = 20;
            for (let i = 0; i < processedPhotos.length; i += CHUNK_SIZE) {
                const chunk = processedPhotos.slice(i, i + CHUNK_SIZE);
                await Promise.all(chunk.map(p => StorageService.savePhoto(p)));
            }

            await refreshData();
        } else {
            setStagedPhotos(prev => [...prev, ...processedPhotos]);
        }

        // 3. Next Step Logic (Automatic Recursive Call)
        if (!isLastBatch) {
            const nextIndex = startIndex + UPLOAD_BATCH_SIZE;
            // Recursively call for next batch without blocking
            await processFilesBatch(allFiles, nextIndex, currentTotalProcessed);
        } else {
            setBlockingState(null);
            onShowToast(directPublish 
                ? `Operazione completata: ${currentTotalProcessed} foto pubblicate nel database.` 
                : `Operazione completata: ${currentTotalProcessed} foto aggiunte allo staging.`
            );
        }
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            const files: File[] = Array.from(e.target.files);
            
            // Check FULL FILENAMES including extensions
            const stagedTitles = new Set(stagedPhotos.map(p => p.title.toLowerCase()));
            const dbTitles = new Set(dbPhotos.map(p => p.title.toLowerCase()));
            const uniqueFiles: File[] = [];
            const rejectedNames: string[] = [];

            files.forEach(file => {
                // Modified: Compare FULL Filenames (Case Insensitive) to match title field which now holds full filename
                const fileNameFull = file.name.toLowerCase();
                
                if (stagedTitles.has(fileNameFull) || dbTitles.has(fileNameFull)) {
                    rejectedNames.push(file.name);
                } else {
                    uniqueFiles.push(file);
                    stagedTitles.add(fileNameFull);
                }
            });

            if (rejectedNames.length > 0) {
                onShowToast(`${rejectedNames.length} foto ignorate: già presenti.`);
            }

            if (uniqueFiles.length > 0) {
                await processFilesBatch(uniqueFiles, 0, 0);
            }
            e.target.value = '';
        }
    };

    const handleDrop = async (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            const files: File[] = Array.from(e.dataTransfer.files);
            
            // Check FULL FILENAMES including extensions
            const stagedTitles = new Set(stagedPhotos.map(p => p.title.toLowerCase()));
            const dbTitles = new Set(dbPhotos.map(p => p.title.toLowerCase()));
            const uniqueFiles: File[] = [];
            const rejectedNames: string[] = [];

            files.forEach(file => {
                // Modified: Compare FULL Filenames (Case Insensitive)
                const fileNameFull = file.name.toLowerCase();
                
                if (stagedTitles.has(fileNameFull) || dbTitles.has(fileNameFull)) {
                    rejectedNames.push(file.name);
                } else {
                    uniqueFiles.push(file);
                    stagedTitles.add(fileNameFull);
                }
            });

            if (rejectedNames.length > 0) {
                onShowToast(`${rejectedNames.length} foto ignorate: già presenti.`);
            }

            if (uniqueFiles.length > 0) {
                await processFilesBatch(uniqueFiles, 0, 0);
            }
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragOver(true);
    };
    
    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragOver(false);
    };

    const updateStagedPhoto = (id: string, updates: Partial<Photo>) => {
        setStagedPhotos(prev => prev.map(p => p.id === id ? { ...p, ...updates } : p));
    };

    const removeStagedPhoto = (id: string) => {
        onShowConfirm("Rimuovi Foto", "Rimuovere questa foto dall'area di preparazione?", () => {
             const remainingPhotos = stagedPhotos.filter(p => p.id !== id);
             setStagedPhotos(remainingPhotos);
             onShowToast("Foto rimossa.");
        });
    };

    const handleEmptyStagedPhotos = () => {
        onShowConfirm("Svuota Area Preparazione", "Sei sicuro di voler rimuovere tutte le foto in preparazione?", () => {
            setStagedPhotos([]);
            onShowToast("Area di preparazione svuotata.");
        });
    };

    const applyBulkTag = () => {
        const tagText = bulkTagText.trim();
        if (!tagText) return;
        TagUtils.addDynamicTag(tagText);
        const validated = TagUtils.validateAndNormalizeTags([tagText]);
        if (validated.length === 0) {
            onShowToast("Tag non valido! Usa solo tag consentiti.");
            return;
        }
        const tag = validated[0]; 
        
        const targetIds = new Set(filteredStagedPhotos.map(p => p.id));
        
        let count = 0;
        setStagedPhotos(prev => prev.map(p => {
            if (targetIds.has(p.id) && !p.tags.includes(tag)) {
                count++;
                return { ...p, tags: [...p.tags, tag] };
            }
            return p;
        }));
        setBulkTagText('');
        if (count > 0) onShowToast(`Tag "${tag}" applicato a ${count} foto filtrate.`);
        else onShowToast(`Nessuna foto da aggiornare (filtro attivo o tag già presente).`);
    };

    const handleCommit = async () => {
        if (stagedPhotos.length === 0) return;
        
        const total = stagedPhotos.length;

        // Register all dynamic tags first
        stagedPhotos.forEach(p => {
            p.tags.forEach(t => TagUtils.addDynamicTag(t));
        });

        setBlockingState({ 
            active: true, 
            message: `Pubblicazione di ${total} foto nel database...`
        });

        try {
            // FAST PARALLEL UPLOAD (CHUNKS OF 20)
            // No UI updates inside loop to improve performance
            const CHUNK_SIZE = 20;
            for (let i = 0; i < stagedPhotos.length; i += CHUNK_SIZE) {
                const chunk = stagedPhotos.slice(i, i + CHUNK_SIZE);
                await Promise.all(chunk.map(photo => StorageService.savePhoto(photo)));
            }

            // Once all uploaded, refresh the global app context to show new photos
            await refreshData();
            
            // Clear staging area
            setStagedPhotos([]);
            onShowToast("Tutte le foto sono state pubblicate con successo!");
        } catch(e: any) {
             console.error("Commit failed", e);
             onShowToast("Errore durante la pubblicazione: Alcune foto potrebbero non essere state salvate.");
        } finally {
            setBlockingState(null);
        }
    };

    const toggleFilterTag = (tag: string) => {
        setFilterTags(prev => 
            prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
        );
    };

    const handleDateChange = (id: string, value: string) => {
        if (!value) return;
        const d = new Date(value);
        if (!isNaN(d.getTime())) {
            updateStagedPhoto(id, { date: d.toISOString() });
        }
    };

    const handleDescriptionChange = (id: string, value: string) => {
        updateStagedPhoto(id, { description: value });
    };

    const openTextEditor = (photoId: string) => {
        setEditingTextPhotoId(photoId);
    };

    const handleSaveTextContent = (text: string, isTextOnly: boolean) => {
        if (editingTextPhotoId) {
            updateStagedPhoto(editingTextPhotoId, { textContent: text, isTextOnly: isTextOnly });
            onShowToast("Contenuto testuale salvato.");
        }
    };

    const activeEditingPhoto = useMemo(() => {
        return stagedPhotos.find(p => p.id === editingTextPhotoId);
    }, [stagedPhotos, editingTextPhotoId]);

    return (
        <div className="space-y-8 animate-fade-in">
            {blockingState && <BlockingOverlay message={blockingState.message} />}

            <HtmlEditorModal
                isOpen={!!editingTextPhotoId}
                onClose={() => setEditingTextPhotoId(null)}
                initialText={activeEditingPhoto?.textContent || ''}
                initialFlag={activeEditingPhoto?.isTextOnly || false}
                onSave={handleSaveTextContent}
            />

            <div className="glass-panel p-8 rounded-3xl border border-neutral-200 dark:border-white/5">
                <div className="flex justify-between items-center cursor-pointer mb-4" onClick={() => setIsUploadSectionOpen(!isUploadSectionOpen)}>
                    <h2 className="text-xl font-bold flex items-center gap-3"><span className="bg-blue-600 text-white p-2 rounded-lg"><IconPlus /></span>Carica & Preparazione</h2>
                    <div className={`transition-transform duration-300 ${isUploadSectionOpen ? 'rotate-180' : ''}`}><IconChevronDown /></div>
                </div>
                {isUploadSectionOpen && (
                    <div className="animate-fade-in">
                        <p className="text-neutral-500 dark:text-neutral-400 mb-6 text-sm">Le foto rimangono qui per essere taggate prima della pubblicazione. <b>I duplicati verranno automaticamente scartati.</b></p>
                        
                        <div className="flex flex-col md:flex-row justify-between items-end mb-4 gap-4">
                            <div className="flex flex-wrap gap-4 w-full md:w-auto items-end">
                                <div className="relative">
                                    <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-1">Data Creazione</label>
                                    <div className="relative">
                                        <input 
                                            type="datetime-local" 
                                            value={uploadDate} 
                                            onChange={(e) => setUploadDate(e.target.value)} 
                                            onClick={(e) => (e.currentTarget as any).showPicker && (e.currentTarget as any).showPicker()}
                                            className="glass-input px-3 py-2 pl-9 rounded-xl text-sm font-medium border border-neutral-200 dark:border-white/10 outline-none focus:border-blue-500 cursor-pointer w-full"
                                        />
                                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none">
                                            <IconCalendar width={16} height={16} />
                                        </div>
                                    </div>
                                    <p className="text-[10px] text-neutral-400 mt-1">Default se non presente nei metadati</p>
                                </div>
                                <div className="relative">
                                    <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-1">Posizione (Start)</label>
                                    <div className="relative">
                                        <input 
                                            type="number" 
                                            value={startOrder} 
                                            readOnly
                                            className="glass-input px-3 py-2 pl-9 rounded-xl text-sm font-medium border border-neutral-200 dark:border-white/10 outline-none w-36 bg-neutral-100 dark:bg-white/5 cursor-not-allowed text-neutral-600 dark:text-neutral-400"
                                        />
                                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none">
                                            <IconLock width={14} height={14} />
                                        </div>
                                    </div>
                                    <p className="text-[10px] text-neutral-400 mt-1">Automatico (Max + 1)</p>
                                </div>
                                <div className="w-full md:w-64 flex flex-col gap-1">
                                     <div className="flex justify-between items-center">
                                        <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider">Cartella/Categoria (Opzionale)</label>
                                        <button onClick={() => onShowConfirm("Ripristina Menu Default", "Sei sicuro di voler ripristinare il menu alle categorie predefinite nel codice? Perderai eventuali modifiche personalizzate.", onResetMenu)} className="text-[10px] text-red-500 hover:text-red-600 hover:underline flex items-center gap-1">
                                            <IconRefresh width={10} height={10} /> Reset Categorie da File
                                        </button>
                                     </div>
                                     <MenuTreeSelector 
                                         items={menuItems} 
                                         selectedId={selectedMenuId} 
                                         onSelect={setSelectedMenuId} 
                                     />
                                </div>
                            </div>

                            <div className="flex gap-4 items-center">
                                <div className="flex items-center gap-2 cursor-pointer select-none" onClick={() => setImportMetadataOnly(!importMetadataOnly)}>
                                    <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${importMetadataOnly ? 'bg-blue-600 border-blue-600' : 'border-neutral-500'}`}>{importMetadataOnly && <IconCheck />}</div>
                                    <span className="text-xs font-bold text-neutral-500 uppercase tracking-wide">Solo Metadati (No AI)</span>
                                </div>
                                
                                <div className="flex items-center gap-2 cursor-pointer select-none pl-4 border-l border-neutral-300 dark:border-white/10" onClick={() => setDirectPublish(!directPublish)}>
                                    <div className={`text-2xl transition-colors ${directPublish ? 'text-green-500' : 'text-neutral-400'}`}>
                                        {directPublish ? <IconToggleRight /> : <IconToggleLeft />}
                                    </div>
                                    <span className={`text-xs font-bold uppercase tracking-wide transition-colors ${directPublish ? 'text-green-600 dark:text-green-400' : 'text-neutral-500'}`}>Pubblica Direttamente nel DB</span>
                                </div>
                            </div>
                        </div>

                        <div className={`border-2 border-dashed rounded-2xl p-12 text-center transition-all duration-300 ${isDragOver ? 'border-blue-500 bg-blue-500/10 scale-[1.01]' : 'border-neutral-300 dark:border-neutral-700 hover:border-neutral-400 dark:hover:border-neutral-600'}`} onDrop={handleDrop} onDragOver={handleDragOver} onDragLeave={handleDragLeave}>
                            <input type="file" multiple accept="image/*" onChange={handleFileUpload} className="hidden" id={fileInputId} ref={fileInputRef} />
                            
                            <div className="flex flex-col items-center gap-4">
                                <div className="p-4 bg-neutral-100 dark:bg-neutral-800 rounded-full text-neutral-400"><IconPlus /></div>
                                <div>
                                    <p className="font-bold text-lg mb-1">Trascina le foto qui o usa il pulsante Seleziona</p>
                                    <p className="text-neutral-400 text-sm mb-2">Supporta importazione data e posizione (ordine) dai metadati.</p>
                                    {directPublish && <p className="text-xs font-bold text-green-600 bg-green-100 dark:bg-green-900/20 px-3 py-1 rounded-full inline-block">MODALITÀ PUBBLICAZIONE DIRETTA ATTIVA</p>}
                                </div>
                                <label htmlFor={fileInputId} className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-full cursor-pointer transition-colors shadow-lg shadow-blue-600/20">Seleziona Foto</label>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* --- TAG SEARCH ENGINE & FILTER --- */}
            <div className="glass-panel p-6 rounded-3xl border border-neutral-200 dark:border-white/5 bg-white dark:bg-[#1c1c1e]">
                <div className="flex justify-between items-center cursor-pointer mb-4" onClick={() => setIsFilterOpen(!isFilterOpen)}>
                    <h3 className="text-lg font-bold flex items-center gap-2">
                        <IconFilter /> 
                        {stagedPhotos.length > 0 ? 'Filtra Staging' : 'Esplora Tag Sistema'}
                        {filterTags.length > 0 && <span className="bg-blue-600 text-white text-xs px-2 py-0.5 rounded-full">{filterTags.length}</span>}
                    </h3>
                    <div className={`transition-transform duration-300 ${isFilterOpen ? 'rotate-180' : ''}`}><IconChevronDown /></div>
                </div>
                
                {isFilterOpen && (
                    <div className="animate-fade-in space-y-4">
                        <div className="flex flex-col md:flex-row gap-4">
                            <div className="relative flex-1">
                                <input 
                                    type="text" 
                                    placeholder="Cerca un tag nella lista..." 
                                    value={tagSearchTerm}
                                    onChange={(e) => setTagSearchTerm(e.target.value)}
                                    className="w-full glass-input px-4 py-2.5 rounded-xl text-sm pl-10"
                                />
                                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"><IconFilter width={14} height={14} /></div>
                            </div>
                            <div className="flex bg-neutral-100 dark:bg-white/5 p-1 rounded-xl shrink-0">
                                <button 
                                    onClick={() => setFilterLogic('OR')}
                                    className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${filterLogic === 'OR' ? 'bg-white dark:bg-neutral-700 shadow text-blue-600 dark:text-blue-400' : 'text-neutral-500'}`}
                                >
                                    OR (Qualsiasi)
                                </button>
                                <button 
                                    onClick={() => setFilterLogic('AND')}
                                    className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${filterLogic === 'AND' ? 'bg-white dark:bg-neutral-700 shadow text-blue-600 dark:text-blue-400' : 'text-neutral-500'}`}
                                >
                                    AND (Tutti)
                                </button>
                            </div>
                            {filterTags.length > 0 && (
                                <button onClick={() => setFilterTags([])} className="text-xs font-bold text-red-500 hover:text-red-600 flex items-center gap-1 px-2">
                                    <IconX width={14} height={14} /> Reset
                                </button>
                            )}
                        </div>

                        <div className="max-h-48 overflow-y-auto custom-scrollbar bg-neutral-50 dark:bg-black/20 p-4 rounded-xl border border-neutral-200 dark:border-white/5">
                            <div className="flex flex-wrap gap-2">
                                {displayedFilterTags.map(tag => {
                                    const isSelected = filterTags.includes(tag);
                                    return (
                                        <button
                                            key={tag}
                                            onClick={() => toggleFilterTag(tag)}
                                            className={`px-3 py-1.5 rounded-full text-xs transition-all border ${
                                                isSelected 
                                                ? 'bg-blue-600 text-white border-blue-600 shadow-md' 
                                                : 'bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:border-blue-400'
                                            }`}
                                        >
                                            {tag}
                                        </button>
                                    );
                                })}
                                {displayedFilterTags.length === 0 && (
                                    <p className="text-xs text-neutral-400 italic w-full text-center">Nessun tag trovato.</p>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {stagedPhotos.length > 0 && (
                <div className="space-y-6 animate-fade-in">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-neutral-200 dark:border-white/10 pb-4">
                        <div className="flex items-center gap-2">
                             <h2 className="text-xl font-bold flex items-center gap-2">
                                <span className="w-8 h-8 rounded-full bg-neutral-200 dark:bg-white/10 flex items-center justify-center text-sm">{filteredStagedPhotos.length}</span>
                                Foto Filtrate
                            </h2>
                            {filterTags.length > 0 && <span className="text-xs text-neutral-400">(Filtro Attivo)</span>}
                        </div>
                        <div className="flex gap-3">
                            <button onClick={handleEmptyStagedPhotos} className="px-4 py-2 text-red-500 hover:bg-red-500/10 rounded-lg font-bold text-xs transition-colors">Svuota tutto</button>
                            <button onClick={handleCommit} className="px-6 py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg font-bold shadow-lg shadow-green-600/20 transition-all">Pubblica Tutto nel Database</button>
                        </div>
                    </div>

                    <div className="flex gap-2 p-4 bg-neutral-100 dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-white/5 items-center">
                        <span className="text-xs font-bold uppercase text-neutral-500 whitespace-nowrap hidden md:block">Azione Massiva (sulle foto visibili):</span>
                        <input type="text" value={bulkTagText} onChange={(e) => setBulkTagText(e.target.value)} placeholder="Aggiungi tag a queste foto..." className="glass-input px-4 py-2 rounded-xl w-full text-sm" onKeyDown={(e) => e.key === 'Enter' && applyBulkTag()} />
                        <button onClick={applyBulkTag} className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl font-bold text-sm">Applica</button>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
                        {visibleStagedPhotos.map((photo, idx) => (
                            <div key={photo.id} className="glass-panel p-3 rounded-2xl group relative hover:shadow-xl transition-all">
                                <div className="aspect-square rounded-xl overflow-hidden mb-2 relative cursor-pointer" onClick={() => onOpenLightbox(idx)}>
                                    <img src={photo.url} className="w-full h-full object-cover" loading="lazy" />
                                    {photo.isTextOnly && (
                                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center pointer-events-none">
                                            <div className="bg-white text-black p-2 rounded-lg font-bold text-xs">TESTO</div>
                                        </div>
                                    )}
                                    
                                    <div className="absolute top-2 left-2 flex gap-1">
                                        <button 
                                            onClick={(e) => { e.stopPropagation(); openTextEditor(photo.id); }}
                                            className={`p-1.5 rounded-full shadow-lg transition-colors ${photo.textContent ? 'bg-blue-600 text-white' : 'bg-white/80 hover:bg-white text-black'}`}
                                            title="Inserisci/Modifica Testo"
                                        >
                                            <IconType width={12} height={12} />
                                        </button>
                                    </div>

                                    <button onClick={(e) => { e.stopPropagation(); removeStagedPhoto(photo.id); }} className="absolute top-2 right-2 p-1.5 bg-red-600 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-lg"><IconTrash width={14} height={14} /></button>
                                </div>
                                
                                {/* TITLE INPUT */}
                                <div className="mb-2">
                                    <input 
                                        type="text" 
                                        value={photo.title} 
                                        onChange={(e) => updateStagedPhoto(photo.id, { title: e.target.value })}
                                        className="w-full bg-transparent text-xs font-bold text-neutral-800 dark:text-neutral-200 border-b border-transparent hover:border-neutral-300 dark:hover:border-neutral-600 focus:border-blue-500 outline-none py-1 transition-colors"
                                        placeholder="Nome file..."
                                        title="Nome File Originale (Titolo)"
                                    />
                                    {photo.originalFilename && <p className="text-[9px] text-neutral-400 truncate opacity-70">{photo.originalFilename}</p>}
                                </div>

                                <div className="flex justify-between items-center mb-2 px-1 gap-2">
                                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/30 px-2 py-0.5 rounded shrink-0">
                                        #{photo.order}
                                    </span>
                                    <input 
                                        type="datetime-local"
                                        value={safeIsoDate(photo.date)}
                                        onChange={(e) => handleDateChange(photo.id, e.target.value)}
                                        className="text-[10px] text-neutral-500 dark:text-neutral-400 bg-transparent border border-transparent hover:border-neutral-200 dark:hover:border-neutral-700 rounded px-1 py-0.5 outline-none focus:border-blue-500 text-right w-full min-w-0"
                                    />
                                </div>

                                <textarea
                                    className="w-full bg-transparent text-xs text-neutral-600 dark:text-neutral-300 border border-neutral-200 dark:border-white/10 rounded-lg p-2 mb-2 outline-none focus:border-blue-500 resize-none placeholder-neutral-400"
                                    rows={3} 
                                    maxLength={500}
                                    placeholder="Breve commento..."
                                    value={photo.description || ''}
                                    onChange={(e) => handleDescriptionChange(photo.id, e.target.value)}
                                />

                                <TagInput 
                                    tags={photo.tags} 
                                    onChange={(newTags) => {
                                        newTags.forEach(t => TagUtils.addDynamicTag(t));
                                        // Normalize immediately to fix casing issues (e.g. mexico -> Mexico)
                                        const normalizedTags = TagUtils.validateAndNormalizeTags(newTags);
                                        updateStagedPhoto(photo.id, { tags: normalizedTags });
                                    }} 
                                    suggestions={allAvailableTags} 
                                    placeholder="+ tag" 
                                    direction='up' 
                                />
                            </div>
                        ))}
                    </div>
                    
                    {visibleCount < filteredStagedPhotos.length && (
                        <div ref={loadMoreRef} className="py-8 flex justify-center">
                            <div className="w-8 h-8 border-4 border-neutral-200 border-t-blue-500 rounded-full animate-spin"></div>
                        </div>
                    )}

                    {filteredStagedPhotos.length === 0 && (
                        <div className="text-center py-20 text-neutral-400 bg-neutral-50 dark:bg-white/5 rounded-3xl border border-dashed border-neutral-200 dark:border-white/10">
                            <IconFilter className="mx-auto mb-3 opacity-50" width={32} height={32} />
                            <p>Nessun tag trovato con i filtri correnti.</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
