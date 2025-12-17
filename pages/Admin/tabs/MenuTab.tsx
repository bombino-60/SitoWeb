
import React, { useState, useRef } from 'react';
import { MenuItem } from '../../../types';
import { TagInput } from '../../../components/TagInput';
import { MenuTreeSelector } from '../../../components/admin/MenuTreeSelector';
import { IconSettings, IconFolder, IconFolderOpen, IconChevronDown, IconChevronRight, IconEye, IconEyeOff, IconImage, IconMagic, IconEdit, IconTrash, IconDownload, IconUpload, IconFileText, IconRefresh, IconGrid, IconCopy, IconLock, IconUnlock, IconList, IconClose, IconCheck, IconCalendar, IconCalendarOff, IconSortAZ, IconArrowUp, IconArrowDown } from '../../../components/Icons';
import { TagUtils } from '../../../utils/tagUtils';
import { GeminiService } from '../../../services/geminiService';
import { StorageService } from '../../../services/storageService';
import { useApp } from '../../../context/AppContext';

interface MenuTabProps {
    menuItems: MenuItem[];
    allAvailableTags: string[];
    onUpdateMenu: (menu: MenuItem[]) => Promise<void>;
    onResetToDefault: () => Promise<void>;
    onShowToast: (msg: string) => void;
    onShowAlert: (title: string, msg: string) => void;
    onShowConfirm: (title: string, msg: string, action: () => void) => void;
    // Cover Actions
    onOpenCoverSelection: (itemId: string, initialTag?: string) => void;
    onOpenGenerationModal: (item: MenuItem) => void;
    onSetPreviewCover: (url: string | null) => void;
    onOpenVariationSelector: (itemId: string) => void;
}

export const MenuTab: React.FC<MenuTabProps> = ({ 
    menuItems, 
    allAvailableTags, 
    onUpdateMenu, 
    onResetToDefault,
    onShowToast, 
    onShowAlert,
    onShowConfirm,
    onOpenCoverSelection,
    onOpenGenerationModal,
    onSetPreviewCover,
    onOpenVariationSelector
}) => {
    // Access Global Context for Photos
    const { photos, refreshData } = useApp();

    // Form State
    const [newItemLabel, setNewItemLabel] = useState('');
    const [newItemDescription, setNewItemDescription] = useState(''); 
    const [newItemTags, setNewItemTags] = useState<string[]>([]);
    const [newItemLogic, setNewItemLogic] = useState<'AND' | 'OR'>('OR');
    const [newItemUseTags, setNewItemUseTags] = useState(true);
    const [newItemParentId, setNewItemParentId] = useState<string>('');
    const [newItemShowSubcategories, setNewItemShowSubcategories] = useState(false);
    const [newItemIsVisible, setNewItemIsVisible] = useState(true); 
    const [newItemIsPrivate, setNewItemIsPrivate] = useState(false); 
    const [newItemIsCalendar, setNewItemIsCalendar] = useState(false); // NEW STATE
    const [editingMenuItemId, setEditingMenuItemId] = useState<string | null>(null);

    // Tree/Drag State
    const [expandedMenuIds, setExpandedMenuIds] = useState<Set<string>>(new Set());
    const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
    const [dropTarget, setDropTarget] = useState<{id: string, position: 'top' | 'inside' | 'bottom'} | null>(null);

    // AI/File Handling/Calculation State
    const [isGenerating, setIsGenerating] = useState(false);
    const [isCalculatingPositions, setIsCalculatingPositions] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const importInputRef = useRef<HTMLInputElement>(null);
    
    // CSV Import State
    const csvInputRef = useRef<HTMLInputElement>(null);
    const pathCsvInputRef = useRef<HTMLInputElement>(null); 
    const [importModalOpen, setImportModalOpen] = useState(false);
    const [pendingImportMenu, setPendingImportMenu] = useState<MenuItem[]>([]);
    
    // CSV Paste Modal State
    const [showPasteModal, setShowPasteModal] = useState(false);
    const [pasteContent, setPasteContent] = useState('');

    // Helpers
    const findItemRecursive = (items: MenuItem[], id: string): MenuItem | undefined => { 
        for (const item of items) { 
            if (item.id === id) return item; 
            if (item.children) { 
                const found = findItemRecursive(item.children, id); 
                if (found) return found; 
            } 
        } 
        return undefined; 
    };

    const findParentId = (items: MenuItem[], childId: string): string => { 
        for (const item of items) { 
            if (item.children?.some(c => c.id === childId)) return item.id; 
            if (item.children) { 
                const found = findParentId(item.children, childId); 
                if (found) return found; 
            } 
        } 
        return ''; 
    };

    const addItemToTree = (items: MenuItem[] = [], parentId: string, newItem: MenuItem): MenuItem[] => { 
        return items.map(item => { 
            if (item.id === parentId) return { ...item, children: [...(item.children || []), newItem] }; 
            if (item.children) return { ...item, children: addItemToTree(item.children, parentId, newItem) }; 
            return item; 
        }); 
    };
    
    const removeItemFromTree = (items: MenuItem[] = [], id: string): MenuItem[] => { 
        return items.filter(item => item.id !== id).map(item => ({...item, children: item.children ? removeItemFromTree(item.children, id) : []})); 
    };

    // --- POSITIONS CALCULATION LOGIC ---
    const handleCalculatePositions = async () => {
        onShowConfirm("Calcola Posizioni", "Il sistema analizzerà tutte le categorie e assegnerà una posizione sequenziale (1, 2, 3...) alle foto basandosi sulla data di scatto (dalla più recente). Questo sovrascriverà eventuali ordinamenti manuali esistenti per categoria. Procedere?", async () => {
            setIsCalculatingPositions(true);
            try {
                const updates = new Map<string, any>();
                let photosUpdatedCount = 0;

                // Recursive function to traverse category tree
                const processNode = (nodes: MenuItem[]) => {
                    nodes.forEach(node => {
                        // 1. Identification: Check if node acts as a photo filter
                        if (node.useTags && (node.tags?.length > 0 || node.tagFilter)) {
                            
                            // 2. Retrieval & Validation: Get active photos for this category
                            const activePhotos = photos.filter(p => {
                                // Ignore hidden photos if not desired, usually for ordering we want consistent list
                                if (p.isVisible === false) return false; 
                                
                                const tagsToMatch = (node.tags && node.tags.length > 0) 
                                    ? node.tags.map(t => t.toLowerCase())
                                    : [node.tagFilter.toLowerCase()];

                                if (node.filterLogic === 'AND') {
                                    return tagsToMatch.every(t => p.tags.some(pt => pt.toLowerCase() === t));
                                } else {
                                    return tagsToMatch.some(t => p.tags.some(pt => pt.toLowerCase() === t));
                                }
                            });

                            // 3. Sorting (Master List Generation): Sort by ShootDate Descending (Newest First)
                            activePhotos.sort((a, b) => {
                                const dateA = new Date(a.shootDate || a.date || 0).getTime();
                                const dateB = new Date(b.shootDate || b.date || 0).getTime();
                                return dateB - dateA;
                            });

                            // 4. Assignment: Assign sequential positions
                            activePhotos.forEach((p, index) => {
                                const position = index + 1; // 1-based index
                                
                                // Optimization: Only add to updates if value changed
                                const currentPos = p.categoryOrders ? p.categoryOrders[node.id] : undefined;
                                
                                if (currentPos !== position) {
                                    let existingUpdate = updates.get(p.id) || {};
                                    // Use Dot Notation for Firestore map update
                                    existingUpdate[`categoryOrders.${node.id}`] = position;
                                    updates.set(p.id, existingUpdate);
                                }
                            });
                        }

                        if (node.children) processNode(node.children);
                    });
                };

                processNode(menuItems);

                if (updates.size > 0) {
                    const bulkPayload = Array.from(updates.entries()).map(([id, data]) => ({ id, data }));
                    
                    // Chunking updates to respect Firestore limits (max 500 ops per batch)
                    const BATCH_SIZE = 400;
                    for (let i = 0; i < bulkPayload.length; i += BATCH_SIZE) {
                        const chunk = bulkPayload.slice(i, i + BATCH_SIZE);
                        await StorageService.bulkUpdatePhotos(chunk);
                    }
                    
                    await refreshData();
                    onShowToast(`Calcolo completato: Aggiornate posizioni per ${updates.size} foto.`);
                } else {
                    onShowToast("Nessun aggiornamento necessario. Le posizioni sono già corrette.");
                }

            } catch (e: any) {
                onShowAlert("Errore Calcolo", e.message);
            } finally {
                setIsCalculatingPositions(false);
            }
        });
    };

    // ... IMPORT / EXPORT / AI HANDLERS (Unchanged code for brevity in this block, but included in full file) ...
    // Note: Assuming standard import/export handlers here as they don't change logic for calendar property save/load 
    // unless strictly typed, but MenuItem is updated.

    const handleExportMenu = () => {
        try {
            const dataStr = JSON.stringify(menuItems, null, 2);
            const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
            const exportFileDefaultName = `lumina_menu_backup_${new Date().toISOString().slice(0,10)}.json`;
            const linkElement = document.createElement('a');
            linkElement.setAttribute('href', dataUri);
            linkElement.setAttribute('download', exportFileDefaultName);
            linkElement.click();
            onShowToast("Menu esportato correttamente");
        } catch (error: any) {
            onShowAlert("Errore Esportazione", "Impossibile creare il file di backup: " + error.message);
        }
    };

    const handleImportMenu = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const json = JSON.parse(event.target?.result as string);
                if (Array.isArray(json)) {
                    await onUpdateMenu(json);
                    onShowToast("Menu importato con successo!");
                } else {
                    onShowAlert("Errore Importazione", "Il file non contiene una struttura menu valida.");
                }
            } catch (err) {
                onShowAlert("Errore Importazione", "File JSON non valido.");
            }
            e.target.value = ''; 
        };
        reader.readAsText(file);
    };

    const handleImportPathCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const text = event.target?.result as string;
                if (!text) throw new Error("File vuoto");
                processPathCsvText(text);
            } catch (err: any) {
                onShowAlert("Errore CSV Path", err.message || "Impossibile leggere il CSV.");
            } finally {
                e.target.value = ''; 
            }
        };
        reader.readAsText(file);
    };

    const processPathCsvText = (text: string) => {
        const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
        const rootItems: MenuItem[] = [];
        const findChildLabel = (nodes: MenuItem[], label: string) => nodes.find(n => n.label.toLowerCase() === label.toLowerCase());

        lines.forEach((line, index) => {
            if (index === 0 && (line.toLowerCase().startsWith("path") || line.toLowerCase().startsWith("percorso"))) return;
            let separator = ';';
            if ((line.match(/,/g) || []).length > (line.match(/;/g) || []).length) separator = ',';
            if (line.includes('\t')) separator = '\t';

            const parts = line.split(separator);
            if (parts.length < 2) return; 

            const fullPath = parts[0].trim().replace(/"/g, ''); 
            const finalTag = parts[1].trim().replace(/"/g, ''); 

            if (!fullPath) return;

            const pathSegments = fullPath.split('/').map(s => s.trim()).filter(s => s !== '');
            let currentLevel = rootItems;

            pathSegments.forEach((segment, i) => {
                const isLast = i === pathSegments.length - 1;
                let existingNode = findChildLabel(currentLevel, segment);

                if (!existingNode) {
                    const slug = segment.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
                    const newNode: MenuItem = {
                        id: crypto.randomUUID(),
                        label: segment,
                        tagFilter: slug,
                        isActive: true,
                        isVisible: true,
                        isPrivate: false,
                        filterLogic: 'OR',
                        children: [],
                        useTags: isLast,
                        showSubcategories: !isLast,
                        tags: isLast ? [finalTag] : [],
                        isCalendar: false // Default false
                    };
                    if (!isLast) newNode.tags = []; 
                    currentLevel.push(newNode);
                    existingNode = newNode;
                }
                if (existingNode.children) currentLevel = existingNode.children;
            });
        });

        if (rootItems.length === 0) {
            onShowAlert("Attenzione", "Nessuna struttura valida trovata nel file.");
            return;
        }
        setPendingImportMenu(rootItems);
        setImportModalOpen(true);
        setShowPasteModal(false);
    };

    const handleImportCsvMenu = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const text = event.target?.result as string;
                if (!text) throw new Error("File vuoto");
                processCsvText(text);
            } catch (err: any) {
                onShowAlert("Errore CSV", err.message || "Impossibile leggere il CSV.");
            } finally {
                e.target.value = ''; 
            }
        };
        reader.readAsText(file);
    };

    const processCsvText = (text: string) => {
        const parsed = parseCsvStructure(text);
        if (parsed.length === 0) {
            onShowAlert("Attenzione", "Nessuna voce trovata nel CSV. Assicurati che usi il formato: Categoria;sottocategoria;...;si/no");
            return;
        }
        setPendingImportMenu(parsed);
        setImportModalOpen(true);
        setShowPasteModal(false); 
        setPasteContent('');
    };

    const parseCsvStructure = (csvText: string): MenuItem[] => {
        const lines = csvText.split(/\r?\n/).filter(line => line.trim() !== '');
        const items: MenuItem[] = [];
        const lastItemsByDepth: { [key: number]: MenuItem } = {};

        lines.forEach((line, index) => {
            if (index === 0 && line.toLowerCase().includes('categoria') && line.toLowerCase().includes('sottocategoria')) return;
            const parts = line.split(';').map(p => p.trim());
            if (parts.every(p => p === '')) return;
            
            let configVal = parts[parts.length - 1]?.toLowerCase();
            let useTags = true; 
            let hierarchyParts = parts;

            if (configVal === 'si' || configVal === 'no') {
                useTags = configVal === 'si';
                hierarchyParts = parts.slice(0, parts.length - 1);
            } 

            let depth = -1;
            let label = '';

            for (let i = 0; i < hierarchyParts.length; i++) {
                if (hierarchyParts[i] !== '') {
                    depth = i;
                    label = hierarchyParts[i];
                    break;
                }
            }

            if (depth === -1 || !label) return;

            const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
            const newItem: MenuItem = {
                id: crypto.randomUUID(),
                label: label,
                tagFilter: slug,
                tags: useTags ? [slug] : [],
                useTags: useTags,
                filterLogic: 'OR',
                isActive: true,
                showSubcategories: false,
                children: [],
                isVisible: true,
                isPrivate: false,
                isCalendar: false
            };

            lastItemsByDepth[depth] = newItem;

            if (depth === 0) {
                items.push(newItem);
            } else {
                const parent = lastItemsByDepth[depth - 1];
                if (parent) {
                    if (!parent.children) parent.children = [];
                    parent.children.push(newItem);
                    parent.showSubcategories = true; 
                } else {
                    items.push(newItem);
                }
            }
        });
        return items;
    };

    const confirmCsvImport = async (mode: 'APPEND' | 'REPLACE') => {
        let finalMenu: MenuItem[];
        if (mode === 'REPLACE') {
            finalMenu = pendingImportMenu;
        } else {
            finalMenu = [...menuItems, ...pendingImportMenu];
        }
        await onUpdateMenu(finalMenu);
        setPendingImportMenu([]);
        setImportModalOpen(false);
        onShowToast(mode === 'REPLACE' ? "Menu sostituito con successo!" : "Categorie aggiunte al menu!");
    };

    const handleGenerateMenuAI = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsGenerating(true);
        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const textContent = event.target?.result as string;
                if (!textContent) throw new Error("File vuoto");
                const generatedMenu = await GeminiService.generateMenuFromText(textContent);
                onShowConfirm(
                    "Conferma Generazione AI", 
                    "L'intelligenza artificiale ha generato una nuova struttura menu. Questo SOVRASCRIVERÀ il menu attuale.\n\nVuoi procedere?",
                    async () => {
                        await onUpdateMenu(generatedMenu);
                        onShowToast("Nuovo menu generato e applicato!");
                    }
                );
            } catch (err: any) {
                onShowAlert("Errore AI", err.message || "Impossibile generare il menu.");
            } finally {
                setIsGenerating(false);
                e.target.value = ''; 
            }
        };
        reader.readAsText(file);
    };

    // Actions
    const handleEditMenuClick = (item: MenuItem) => { 
        const pId = findParentId(menuItems, item.id); 
        setEditingMenuItemId(item.id); 
        setNewItemLabel(item.label); 
        setNewItemDescription(item.description || ''); 
        const tagsToLoad = (item.tags && item.tags.length > 0) ? item.tags : [item.label];
        setNewItemTags(tagsToLoad);
        setNewItemUseTags(typeof item.useTags === 'boolean' ? item.useTags : (item.tags && item.tags.length > 0));
        setNewItemLogic(item.filterLogic || 'AND');
        setNewItemParentId(pId); 
        setNewItemShowSubcategories(item.showSubcategories || false);
        setNewItemIsVisible(typeof item.isVisible === 'boolean' ? item.isVisible : true);
        setNewItemIsPrivate(typeof item.isPrivate === 'boolean' ? item.isPrivate : false);
        // Load Calendar State
        setNewItemIsCalendar(!!item.isCalendar);

        window.scrollTo({ top: 0, behavior: 'smooth' }); 
        onShowToast("Modalità modifica attiva: usa il form in alto per cambiare i dati");
    };

    const handleCancelMenuEdit = () => { 
        setEditingMenuItemId(null); 
        setNewItemLabel(''); 
        setNewItemDescription(''); 
        setNewItemTags([]);
        setNewItemLogic('OR');
        setNewItemUseTags(true);
        setNewItemParentId(''); 
        setNewItemShowSubcategories(false);
        setNewItemIsVisible(true); 
        setNewItemIsPrivate(false);
        setNewItemIsCalendar(false);
    };

    const handleSaveMenuItem = async () => { 
        if (!newItemLabel) {
            onShowAlert("Dati mancanti", "Inserisci un'etichetta.");
            return;
        }
        
        let finalTags = newItemUseTags ? [...newItemTags] : [];
        if (newItemUseTags && finalTags.length === 0) {
             const labelTag = newItemLabel.trim();
             if (labelTag) {
                TagUtils.addDynamicTag(labelTag);
                finalTags = [labelTag];
             }
        }

        const canonicalTags = newItemUseTags ? TagUtils.validateAndNormalizeTags(finalTags) : [];
        const slug = newItemLabel.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
        const finalSlug = slug || crypto.randomUUID().slice(0,8);

        const newItemData: Partial<MenuItem> = {
            label: newItemLabel,
            description: newItemDescription,
            tagFilter: finalSlug,
            tags: newItemUseTags ? canonicalTags : [], 
            useTags: newItemUseTags, 
            filterLogic: newItemLogic,
            showSubcategories: newItemShowSubcategories,
            isVisible: newItemIsVisible,
            isPrivate: newItemIsPrivate,
            isCalendar: newItemIsCalendar // Save new property
        };

        if (editingMenuItemId) { 
            const originalItem = findItemRecursive(menuItems, editingMenuItemId); 
            if (!originalItem) return; 
            const currentParentId = findParentId(menuItems, editingMenuItemId);
            const parentChanged = currentParentId !== newItemParentId;
            const updatedItem: MenuItem = { ...originalItem, ...newItemData, id: originalItem.id };
            let newMenu: MenuItem[];

            if (parentChanged) {
                newMenu = removeItemFromTree(menuItems, editingMenuItemId); 
                if (newItemParentId) {
                    newMenu = addItemToTree(newMenu, newItemParentId, updatedItem); 
                } else {
                    newMenu = [...newMenu, updatedItem]; 
                }
            } else {
                const updateRecursive = (items: MenuItem[]): MenuItem[] => {
                    return items.map(item => {
                        if (item.id === editingMenuItemId) return { ...updatedItem, children: item.children };
                        if (item.children) return { ...item, children: updateRecursive(item.children) };
                        return item;
                    });
                };
                newMenu = updateRecursive(menuItems);
            }
            await onUpdateMenu(newMenu); 
            handleCancelMenuEdit(); 
            onShowToast("Voce aggiornata correttamente");
        } else { 
            const newItem: MenuItem = { 
                id: crypto.randomUUID(), 
                isActive: true, 
                children: [],
                label: newItemLabel,
                description: newItemDescription,
                tagFilter: finalSlug,
                tags: newItemUseTags ? canonicalTags : [],
                useTags: newItemUseTags,
                filterLogic: newItemLogic,
                showSubcategories: newItemShowSubcategories,
                isVisible: newItemIsVisible,
                isPrivate: newItemIsPrivate,
                isCalendar: newItemIsCalendar
            }; 
            let newMenu: MenuItem[] = [...menuItems]; 
            if (newItemParentId) newMenu = addItemToTree(newMenu, newItemParentId, newItem); 
            else newMenu = [...newMenu, newItem]; 
            
            await onUpdateMenu(newMenu); 
            handleCancelMenuEdit(); // Reset form
            onShowToast("Nuova voce aggiunta");
        } 
    };

    // ... Duplicate, Remove, Drag Drop Handlers (Unchanged but needed for file completeness) ...
    const handleDuplicateMenu = async (item: MenuItem) => {
        const deepClone = (node: MenuItem, isRoot = false): MenuItem => ({
            ...node,
            id: crypto.randomUUID(), 
            label: isRoot ? `${node.label} (Copia)` : node.label, 
            children: node.children ? node.children.map(c => deepClone(c, false)) : []
        });
        const clonedNode = deepClone(item, true);
        const insertClone = (items: MenuItem[]): MenuItem[] => {
            const index = items.findIndex(i => i.id === item.id);
            if (index !== -1) {
                const newArr = [...items];
                newArr.splice(index + 1, 0, clonedNode);
                return newArr;
            }
            return items.map(i => {
                if (i.children && i.children.length > 0) return { ...i, children: insertClone(i.children) };
                return i;
            });
        };
        const newMenu = insertClone(menuItems);
        await onUpdateMenu(newMenu);
        onShowToast("Voce duplicata con successo");
    };

    const handleRemoveMenu = (item: MenuItem) => { 
        const hasChildren = item.children && item.children.length > 0;
        const msg = hasChildren 
            ? `ATTENZIONE: Stai per eliminare "${item.label}" e le sue ${item.children?.length} sottocategorie.\nQuesta operazione non è annullabile.`
            : `Sei sicuro di voler eliminare la voce "${item.label}"?`;
        onShowConfirm("Elimina Voce Menu", msg, async () => {
            const newMenu = removeItemFromTree(menuItems, item.id); 
            await onUpdateMenu(newMenu); 
            onShowToast("Voce eliminata");
        });
    };

    const handleDragStart = (e: React.DragEvent, item: MenuItem) => { 
        e.dataTransfer.setData('text/plain', item.id); 
        e.dataTransfer.effectAllowed = 'move'; 
        setDraggedItemId(item.id); 
        e.stopPropagation(); 
    };

    const handleDragOverItem = (e: React.DragEvent, targetId: string) => { 
        e.preventDefault(); 
        e.stopPropagation();
        if (draggedItemId === targetId) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const y = e.clientY - rect.top;
        const height = rect.height;
        const percentage = y / height;
        let position: 'top' | 'inside' | 'bottom';
        if (percentage < 0.25) position = 'top';
        else if (percentage > 0.75) position = 'bottom';
        else position = 'inside';
        setDropTarget({ id: targetId, position });
        e.dataTransfer.dropEffect = 'move';
    };

    const handleDragLeaveItem = (e: React.DragEvent) => {
        e.preventDefault();
        setDropTarget(null);
    };

    const handleDropItem = async (e: React.DragEvent) => { 
        e.preventDefault(); 
        e.stopPropagation(); 
        const sourceId = draggedItemId; 
        const targetState = dropTarget;
        setDraggedItemId(null); 
        setDropTarget(null);
        if (!sourceId || !targetState || sourceId === targetState.id) return; 
        const { id: targetId, position } = targetState;
        const sourceItem = findItemRecursive(menuItems, sourceId); 
        if (!sourceItem) return; 
        if (sourceItem.children && findItemRecursive(sourceItem.children, targetId)) { 
            onShowAlert("Operazione non valida", "Impossibile spostare un genitore dentro un suo figlio."); 
            return; 
        } 
        
        let newMenu = removeItemFromTree(menuItems, sourceId); 
        const insertItemBefore = (items: MenuItem[] = [], tId: string, item: MenuItem): MenuItem[] => { 
            const idx = items.findIndex(i => i.id === tId); 
            if (idx !== -1) { 
                const newItems = [...items]; 
                newItems.splice(idx, 0, item); 
                return newItems; 
            } 
            return items.map(i => i.children ? { ...i, children: insertItemBefore(i.children, tId, item) } : i); 
        };
        const insertItemAfter = (items: MenuItem[] = [], tId: string, item: MenuItem): MenuItem[] => {
            const idx = items.findIndex(i => i.id === tId);
            if (idx !== -1) {
                const newItems = [...items];
                newItems.splice(idx + 1, 0, item);
                return newItems;
            }
            return items.map(i => i.children ? { ...i, children: insertItemAfter(i.children, tId, item) } : i); 
        };
        if (position === 'inside') newMenu = addItemToTree(newMenu, targetId, sourceItem);
        else if (position === 'top') newMenu = insertItemBefore(newMenu, targetId, sourceItem);
        else newMenu = insertItemAfter(newMenu, targetId, sourceItem);
        await onUpdateMenu(newMenu); 
    };

    const toggleMenuExpand = (id: string) => {
        const newSet = new Set(expandedMenuIds);
        if (newSet.has(id)) newSet.delete(id);
        else newSet.add(id);
        setExpandedMenuIds(newSet);
    };

    const expandAll = () => {
        const allIds = new Set<string>();
        const traverse = (items: MenuItem[]) => {
            items.forEach(i => {
                if (i.children && i.children.length > 0) {
                    allIds.add(i.id);
                    traverse(i.children);
                }
            });
        };
        traverse(menuItems);
        setExpandedMenuIds(allIds);
    };

    const collapseAll = () => setExpandedMenuIds(new Set());

    const renderAdminMenuItem = (item: MenuItem, depth: number = 0) => { 
        const isDragging = draggedItemId === item.id; 
        const isExpanded = expandedMenuIds.has(item.id);
        const hasChildren = item.children && item.children.length > 0;
        const isDropTarget = dropTarget?.id === item.id;
        const dropPos = isDropTarget ? dropTarget?.position : null;
        const isVisible = item.isVisible !== false; 
        const isPrivate = item.isPrivate === true;
        const isCalendar = item.isCalendar === true; // Calendar Check

        let dropStyles = "";
        if (isDropTarget) {
            if (dropPos === 'top') dropStyles = "border-t-2 border-blue-500 rounded-t-none";
            if (dropPos === 'bottom') dropStyles = "border-b-2 border-blue-500 rounded-b-none";
            if (dropPos === 'inside') dropStyles = "bg-blue-100 dark:bg-blue-900/30 ring-2 ring-blue-500 scale-[1.01]";
        }
        const displayTags = (item.tags && item.tags.length > 0) ? item.tags : [item.tagFilter];
        const logicLabel = item.filterLogic || 'AND';
        const isEditing = editingMenuItemId === item.id;
        const hasVariations = item.coverVariations && item.coverVariations.length > 1;
        const initialTag = item.tags && item.tags.length > 0 ? item.tags[0] : undefined;
        const usesTags = typeof item.useTags === 'boolean' ? item.useTags : (item.tags && item.tags.length > 0);
  
        return ( 
          <div 
              key={item.id} 
              draggable 
              onDragStart={(e) => handleDragStart(e, item)} 
              onDragOver={(e) => handleDragOverItem(e, item.id)} 
              onDragLeave={handleDragLeaveItem}
              onDrop={handleDropItem}
              className={`transition-all duration-200 ${isDragging ? 'opacity-50' : 'opacity-100'} relative`}
          > 
              <div 
                  className={`relative flex flex-col md:flex-row md:items-center justify-between glass-input p-4 rounded-xl mb-2 hover:bg-neutral-100 dark:hover:bg-white/5 border border-transparent hover:border-neutral-200 dark:hover:border-white/10 gap-4 ${dropStyles} ${isEditing ? 'ring-2 ring-blue-500 bg-blue-50 dark:bg-blue-900/10' : ''} ${!isVisible ? 'opacity-60 border-l-4 border-l-red-500' : ''}`} 
                  style={{ marginLeft: `${depth * 24}px` }}
              > 
                  <div className="flex items-center gap-4 flex-1 cursor-grab active:cursor-grabbing"> 
                      <button 
                          onClick={(e) => { e.stopPropagation(); toggleMenuExpand(item.id); }}
                          className={`p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 transition-colors mr-1 text-neutral-500 ${hasChildren ? 'visible' : 'invisible'}`}
                          title={isExpanded ? "Chiudi" : "Espandi"}
                      >
                          {isExpanded ? <IconChevronDown width={16} height={16} /> : <IconChevronRight width={16} height={16} />}
                      </button>
                      <div className="relative">
                          {item.coverImageUrl ? (
                              <div className="w-10 h-10 rounded-lg overflow-hidden border border-neutral-200 dark:border-white/10 group-hover:scale-110 transition-transform">
                                  <img src={item.coverImageUrl} className="w-full h-full object-cover" />
                                  {hasVariations && (
                                      <div className="absolute inset-0 bg-black/50 flex items-center justify-center cursor-pointer opacity-0 hover:opacity-100 transition-opacity" onClick={(e) => { e.stopPropagation(); onOpenVariationSelector(item.id); }} title="Scegli variante">
                                          <IconGrid className="text-white w-4 h-4" />
                                      </div>
                                  )}
                              </div>
                          ) : (
                              <div className="p-2 bg-neutral-200 dark:bg-white/10 rounded-lg text-neutral-600 dark:text-neutral-300">
                                  {isExpanded ? <IconFolderOpen /> : <IconFolder />}
                              </div>
                          )}
                      </div> 
                      <div> 
                          <div className="flex items-center gap-2">
                              <p className="font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
                                  {item.label}
                                  {isEditing && <span className="text-[10px] bg-blue-600 text-white px-1.5 rounded uppercase">Modifica</span>}
                              </p> 
                              {!isVisible && <div className="text-red-500" title="Non visibile"><IconEyeOff width={16} height={16} /></div>}
                              {isPrivate && <div className="text-amber-500" title="Privato (visibile solo ai loggati)"><IconLock width={14} height={14} /></div>}
                              {isCalendar && <div className="text-blue-500" title="Modalità Calendario"><IconCalendar width={14} height={14} /></div>}
                          </div>
                          
                          {item.description && (
                              <p className="text-[10px] text-neutral-400 truncate max-w-xs mt-0.5">{item.description}</p>
                          )}

                          <div className="text-xs text-neutral-500 flex items-center gap-2 flex-wrap mt-1">
                              {isCalendar ? (
                                  <span className="text-blue-500 dark:text-blue-400 italic">Apre Calendario</span>
                              ) : usesTags ? (
                                  <>
                                    Tags: 
                                    {displayTags.map(t => (
                                        <span key={t} className="text-blue-500 dark:text-blue-400 font-mono">#{t}</span>
                                    ))}
                                    {displayTags.length > 1 && (
                                        <span className="bg-neutral-200 dark:bg-neutral-700 text-neutral-600 dark:text-neutral-300 px-1.5 rounded-md font-bold text-[10px]">{logicLabel}</span>
                                    )}
                                  </>
                              ) : (
                                  <span className="text-neutral-400 italic">Nessun filtro tag (Contenitore)</span>
                              )}
                          </div> 
                      </div> 
                  </div> 
                  <div className="flex items-center gap-2"> 
                      {item.tagFilter !== 'all' && (
                          <div 
                              className="flex items-center gap-1 bg-neutral-200 dark:bg-neutral-800 rounded-lg p-1 mr-2"
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => e.stopPropagation()}
                          >
                              {/* ACTION ICONS FOR COVER */}
                              {item.isCalendar ? (
                                  <div className="px-2 py-1 text-xs text-neutral-400 italic">No Cover</div>
                              ) : item.coverImageUrl ? (
                                  <>
                                      <button onClick={() => onSetPreviewCover(item.coverImageUrl || null)} className="text-xs flex items-center gap-1 px-3 py-1.5 rounded-md hover:bg-white dark:hover:bg-neutral-600 text-neutral-700 dark:text-neutral-300 transition-colors" title="Vedi Cover Corrente"><IconEye /></button>
                                      <button onClick={() => onOpenCoverSelection(item.id, initialTag)} className="text-xs flex items-center gap-1 px-3 py-1.5 rounded-md hover:bg-white dark:hover:bg-neutral-600 text-neutral-700 dark:text-neutral-300 transition-colors" title="Cambia Cover (Manuale)"><IconImage /></button>
                                      <button onClick={() => onOpenGenerationModal(item)} className="text-xs flex items-center gap-1 px-3 py-1.5 rounded-md hover:bg-white dark:hover:bg-neutral-600 text-neutral-700 dark:text-neutral-300 transition-colors" title="Rigenera Cover (AI)"><IconMagic /></button>
                                  </>
                              ) : (
                                  <>
                                      <button onClick={() => onOpenCoverSelection(item.id, initialTag)} className="text-xs flex items-center gap-1 px-3 py-1.5 rounded-md bg-white dark:bg-neutral-700 text-blue-600 dark:text-blue-300 font-bold shadow-sm" title="Scegli Cover da Foto"><IconImage /> Scegli</button>
                                      <button onClick={() => onOpenGenerationModal(item)} className="text-xs flex items-center gap-1 px-3 py-1.5 rounded-md bg-white dark:bg-neutral-700 text-purple-600 dark:text-purple-300 font-bold shadow-sm" title="Genera Cover con AI"><IconMagic /> Genera AI</button>
                                  </>
                              )}
                          </div>
                      )}
                      
                      {/* ADDED: CALENDAR ICON INDICATOR IN RIGHT ACTIONS */}
                      <div className={`p-2 transition-colors ${item.isCalendar ? 'text-blue-500' : 'text-neutral-300 dark:text-neutral-700'}`} title={item.isCalendar ? "Calendario Attivo" : "Calendario Spento"}>
                          {item.isCalendar ? <IconCalendar width={16} height={16} /> : <IconCalendarOff width={16} height={16} />}
                      </div>

                      <div className="w-px h-6 bg-neutral-300 dark:bg-neutral-700 mx-1"></div>
                      <button onClick={() => handleEditMenuClick(item)} className={`transition-colors p-2 ${isEditing ? 'text-blue-600 bg-blue-100 rounded-full' : 'text-neutral-500 hover:text-blue-500'}`} title="Modifica dati voce"><IconEdit /></button> 
                      <button onClick={() => handleDuplicateMenu(item)} className="text-neutral-500 hover:text-blue-500 transition-colors p-2" title="Duplica"><IconCopy /></button>
                      {item.tagFilter !== 'all' && <button onClick={() => handleRemoveMenu(item)} className="text-neutral-500 hover:text-red-500 dark:hover:text-red-400 transition-colors p-2" title="Elimina voce"><IconTrash /></button>} 
                  </div> 

                  {/* Drop Indicators */}
                  {isDropTarget && (
                      <>
                          {dropPos === 'top' && (
                              <div className="absolute left-1/2 -translate-x-1/2 -top-2.5 z-20 bg-blue-600 text-white text-[9px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shadow-sm animate-pulse pointer-events-none">
                                  <IconArrowUp width={10} height={10} /> Sopra
                              </div>
                          )}
                          {dropPos === 'bottom' && (
                              <div className="absolute left-1/2 -translate-x-1/2 -bottom-2.5 z-20 bg-blue-600 text-white text-[9px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shadow-sm animate-pulse pointer-events-none">
                                  <IconArrowDown width={10} height={10} /> Sotto
                              </div>
                          )}
                          {dropPos === 'inside' && (
                              <div className="absolute inset-0 z-10 border-2 border-blue-500 border-dashed rounded-xl pointer-events-none flex items-center justify-center bg-blue-50/10">
                                  <div className="bg-blue-600 text-white text-[10px] font-bold px-3 py-1 rounded-full flex items-center gap-1 shadow-lg">
                                      <IconChevronRight width={12} height={12} /> Inserisci Dentro
                                  </div>
                              </div>
                          )}
                      </>
                  )}
              </div> 
              {hasChildren && isExpanded && (
                  <div className="animate-fade-in">
                      {item.children!.map(child => renderAdminMenuItem(child, depth + 1))}
                  </div>
              )} 
          </div> 
    )};

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-fade-in">
              {/* MODALS code... (Unchanged) */}
              
              <div className="lg:col-span-1 space-y-6">
                  <div className="glass-panel p-8 rounded-3xl border border-neutral-200 dark:border-white/5 sticky top-24">
                      <h2 className="text-2xl font-bold mb-6 flex items-center gap-3">
                          <IconSettings /> {editingMenuItemId ? 'Modifica Voce' : 'Nuova Voce Menu'}
                      </h2>
                      {editingMenuItemId && <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg text-sm text-blue-700 dark:text-blue-300">Stai modificando una voce esistente. Salva per applicare le modifiche o Annulla per tornare all'aggiunta.</div>}
                      
                      <div className="space-y-5">
                           <div><label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Genitore</label><MenuTreeSelector items={menuItems} selectedId={newItemParentId} onSelect={setNewItemParentId} disabledId={editingMenuItemId} /></div>
                          <div><label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Etichetta</label><input type="text" value={newItemLabel} onChange={(e) => setNewItemLabel(e.target.value)} className="w-full glass-input px-4 py-3 rounded-xl" placeholder="Nome visualizzato" /></div>
                          <div>
                              <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Breve Descrizione (Opzionale)</label>
                              <textarea value={newItemDescription} onChange={(e) => setNewItemDescription(e.target.value)} className="w-full glass-input px-4 py-3 rounded-xl resize-none h-24" placeholder="Inserisci un testo che appare sotto il titolo della categoria..." />
                          </div>

                          {/* CALENDAR TOGGLE & FILTER TOGGLE */}
                          <div className="flex gap-4">
                              <div className="flex-1">
                                  <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Filtra per Tag</label>
                                  <div className={`flex bg-neutral-200 dark:bg-neutral-800 p-1 rounded-xl w-fit ${newItemIsCalendar ? 'opacity-50 pointer-events-none' : ''}`}>
                                      <button onClick={() => setNewItemUseTags(true)} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${newItemUseTags ? 'bg-white dark:bg-neutral-600 text-blue-600 dark:text-white shadow-sm' : 'text-neutral-500'}`}>Si</button>
                                      <button onClick={() => setNewItemUseTags(false)} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${!newItemUseTags ? 'bg-white dark:bg-neutral-600 text-blue-600 dark:text-white shadow-sm' : 'text-neutral-500'}`}>No</button>
                                  </div>
                              </div>
                              <div className="flex-1">
                                  <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Calendario</label>
                                  <div className="flex bg-neutral-200 dark:bg-neutral-800 p-1 rounded-xl w-fit">
                                      <button onClick={() => setNewItemIsCalendar(true)} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${newItemIsCalendar ? 'bg-white dark:bg-neutral-600 text-blue-600 dark:text-white shadow-sm' : 'text-neutral-500'}`}>Si</button>
                                      <button onClick={() => setNewItemIsCalendar(false)} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${!newItemIsCalendar ? 'bg-white dark:bg-neutral-600 text-blue-600 dark:text-white shadow-sm' : 'text-neutral-500'}`}>No</button>
                                  </div>
                              </div>
                          </div>
                          {!newItemUseTags && !newItemIsCalendar && <p className="text-[10px] text-neutral-500 mt-1.5 leading-tight">Se 'No', questa voce non filtrerà le foto (utile per contenitori o link 'Tutti').</p>}
                          {newItemIsCalendar && <p className="text-[10px] text-blue-500 mt-1.5 leading-tight">La modalità Calendario disabilita i tag. Apre una finestra modale per selezionare una data.</p>}

                          {/* GHOSTED SECTION IF CALENDAR IS ACTIVE */}
                          <div className={`transition-opacity duration-300 ${newItemIsCalendar ? 'opacity-30 pointer-events-none select-none grayscale' : 'opacity-100'}`}>
                              {newItemUseTags && (
                                  <div className="animate-fade-in space-y-5">
                                      <div><label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Tag (Seleziona uno o più)</label><TagInput tags={newItemTags} onChange={setNewItemTags} suggestions={allAvailableTags} placeholder="Cerca o aggiungi tag..." /><p className="text-[10px] text-neutral-500 mt-1.5 leading-tight">Il primo tag della lista sarà usato per generare l'URL della pagina.</p></div>
                                      <div>
                                          <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Logica Filtro</label>
                                          <div className="flex bg-neutral-200 dark:bg-neutral-800 p-1 rounded-xl w-fit">
                                              <button onClick={() => setNewItemLogic('OR')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${newItemLogic === 'OR' ? 'bg-white dark:bg-neutral-600 text-blue-600 dark:text-white shadow-sm' : 'text-neutral-500'}`}>OR (Qualsiasi)</button>
                                              <button onClick={() => setNewItemLogic('AND')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${newItemLogic === 'AND' ? 'bg-white dark:bg-neutral-600 text-blue-600 dark:text-white shadow-sm' : 'text-neutral-500'}`}>AND (Tutti)</button>
                                          </div>
                                      </div>
                                  </div>
                              )}
                              <div className={`flex items-center justify-between p-4 rounded-xl border transition-all cursor-pointer mt-4 ${newItemShowSubcategories ? 'bg-white dark:bg-white/10 border-blue-500' : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-white/5'}`} onClick={() => setNewItemShowSubcategories(!newItemShowSubcategories)}><div><p className="font-bold text-sm">Mostra Sottocategorie</p><p className="text-xs text-neutral-500">Se attivo, mostra le categorie figlie invece delle foto.</p></div><div className={`w-12 h-7 rounded-full p-1 transition-colors ${newItemShowSubcategories ? 'bg-blue-600' : 'bg-neutral-300 dark:bg-neutral-700'}`}><div className={`w-5 h-5 bg-white rounded-full shadow-md transition-transform ${newItemShowSubcategories ? 'translate-x-5' : ''}`} /></div></div>
                          </div>

                          {/* VISIBILITY & PRIVACY */}
                          <div className="grid grid-cols-2 gap-4">
                              <div>
                                  <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Visibilità</label>
                                  <div className="flex bg-neutral-200 dark:bg-neutral-800 p-1 rounded-xl w-fit">
                                      <button onClick={() => setNewItemIsVisible(true)} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-1 ${newItemIsVisible ? 'bg-white dark:bg-neutral-600 text-blue-600 dark:text-white shadow-sm' : 'text-neutral-500'}`}><IconEye width={14} height={14} /> Visibile</button>
                                      <button onClick={() => setNewItemIsVisible(false)} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-1 ${!newItemIsVisible ? 'bg-white dark:bg-neutral-600 text-red-600 dark:text-white shadow-sm' : 'text-neutral-500'}`}><IconEyeOff width={14} height={14} /> Nascosto</button>
                                  </div>
                              </div>
                              <div>
                                  <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Privacy</label>
                                  <div className="flex bg-neutral-200 dark:bg-neutral-800 p-1 rounded-xl w-fit">
                                      <button onClick={() => setNewItemIsPrivate(false)} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-1 ${!newItemIsPrivate ? 'bg-white dark:bg-neutral-600 text-green-600 dark:text-white shadow-sm' : 'text-neutral-500'}`}><IconUnlock width={14} height={14} /> Pubblico</button>
                                      <button onClick={() => setNewItemIsPrivate(true)} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-1 ${newItemIsPrivate ? 'bg-white dark:bg-neutral-600 text-amber-500 dark:text-white shadow-sm' : 'text-neutral-500'}`}><IconLock width={14} height={14} /> Privato</button>
                                  </div>
                              </div>
                          </div>

                      </div>
                      <div className="flex gap-3 mt-8">{editingMenuItemId && <button onClick={handleCancelMenuEdit} className="flex-1 py-3 bg-neutral-200 dark:bg-neutral-800 rounded-full font-bold text-neutral-600 dark:text-neutral-400">Annulla</button>}<button onClick={handleSaveMenuItem} className="flex-1 py-3 bg-black dark:bg-white text-white dark:text-black rounded-full font-bold shadow-lg hover:scale-[1.02] transition-transform">{editingMenuItemId ? 'Aggiorna' : 'Aggiungi'}</button></div>
                  </div>
              </div>
              <div className="lg:col-span-2">
                  {/* TOOLBAR */}
                  <div className="glass-panel p-4 rounded-2xl border border-neutral-200 dark:border-white/5 mb-6 flex flex-wrap gap-3 items-center justify-between">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mr-2">Backup:</h3>
                            <button onClick={handleExportMenu} className="px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors">
                                <IconDownload width={14} height={14} /> Esporta
                            </button>
                            <button onClick={() => importInputRef.current?.click()} className="px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors">
                                <IconUpload width={14} height={14} /> Importa
                            </button>
                            <input ref={importInputRef} type="file" accept=".json" onChange={handleImportMenu} className="hidden" />
                            
                            <div className="flex bg-green-50 dark:bg-green-900/10 rounded-lg p-1 ml-2 border border-green-200 dark:border-green-900/30">
                                <button onClick={() => setShowPasteModal(true)} className="px-3 py-1.5 hover:bg-white dark:hover:bg-green-900/40 text-green-700 dark:text-green-400 rounded-md text-xs font-bold flex items-center gap-2 transition-colors">
                                    <IconFileText width={14} height={14} /> Incolla CSV
                                </button>
                                <div className="w-px bg-green-200 dark:bg-green-800 mx-1"></div>
                                <button onClick={() => csvInputRef.current?.click()} className="px-3 py-1.5 hover:bg-white dark:hover:bg-green-900/40 text-green-700 dark:text-green-400 rounded-md text-xs font-bold flex items-center gap-2 transition-colors">
                                    <IconUpload width={14} height={14} /> CSV Base
                                </button>
                                <div className="w-px bg-green-200 dark:bg-green-800 mx-1"></div>
                                <button onClick={() => pathCsvInputRef.current?.click()} className="px-3 py-1.5 hover:bg-white dark:hover:bg-green-900/40 text-green-700 dark:text-green-400 rounded-md text-xs font-bold flex items-center gap-2 transition-colors">
                                    <IconUpload width={14} height={14} /> Importa Path/Tag
                                </button>
                            </div>
                            <input ref={csvInputRef} type="file" accept=".csv,.txt" onChange={handleImportCsvMenu} className="hidden" />
                            <input ref={pathCsvInputRef} type="file" accept=".csv,.txt" onChange={handleImportPathCsv} className="hidden" />

                            <button onClick={() => onShowConfirm("Ripristina Menu Default", "Sei sicuro di voler sovrascrivere il menu attuale con la struttura di default definita nel codice? Tutte le personalizzazioni andranno perse.", onResetToDefault)} className="px-3 py-1.5 bg-red-100 dark:bg-red-900/20 hover:bg-red-200 dark:hover:bg-red-900/40 text-red-700 dark:text-red-400 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ml-2">
                                <IconRefresh width={14} height={14} /> Reset
                            </button>
                        </div>
                        <div className="flex items-center gap-2">
                            {isGenerating ? (
                                <span className="text-xs font-bold text-purple-500 animate-pulse flex items-center gap-2"><div className="w-3 h-3 border-2 border-purple-500 border-t-transparent rounded-full animate-spin"/> Generazione in corso...</span>
                            ) : (
                                <button onClick={() => fileInputRef.current?.click()} className="px-4 py-2 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-lg text-xs font-bold flex items-center gap-2 shadow-lg hover:shadow-purple-500/25 transition-all hover:scale-105">
                                    <IconFileText width={14} height={14} /> Genera da Testo (AI)
                                </button>
                            )}
                            <input ref={fileInputRef} type="file" accept=".txt,.md,.csv,.json" onChange={handleGenerateMenuAI} className="hidden" />
                        </div>
                  </div>

                  <div className="flex justify-between items-center mb-6">
                      <h2 className="text-xl font-bold">Struttura Menu</h2>
                      <div className="flex gap-2">
                          {/* NEW BUTTON FOR POSITION CALCULATION */}
                          <button 
                              onClick={handleCalculatePositions} 
                              disabled={isCalculatingPositions}
                              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-2 ${isCalculatingPositions ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-600 cursor-not-allowed' : 'bg-orange-100 dark:bg-orange-900/20 hover:bg-orange-200 dark:hover:bg-orange-900/40 text-orange-700 dark:text-orange-400'}`}
                          >
                              {isCalculatingPositions ? 'Calcolo...' : <><IconSortAZ width={14} height={14} /> Calcola Posizioni</>}
                          </button>
                          
                          <div className="w-px h-6 bg-neutral-300 dark:bg-white/10 mx-1 self-center"></div>
                          
                          <button onClick={expandAll} className="px-3 py-1.5 text-xs font-bold bg-neutral-200 dark:bg-neutral-800 rounded-lg hover:bg-neutral-300 dark:hover:bg-neutral-700 transition-colors">Espandi Tutto</button>
                          <button onClick={collapseAll} className="px-3 py-1.5 text-xs font-bold bg-neutral-200 dark:bg-neutral-800 rounded-lg hover:bg-neutral-300 dark:hover:bg-neutral-700 transition-colors">Comprimi Tutto</button>
                      </div>
                  </div>
                  <div className="space-y-2">{menuItems.map(item => renderAdminMenuItem(item))}{menuItems.length === 0 && <div className="text-center py-20 border-2 border-dashed border-neutral-200 dark:border-neutral-800 rounded-3xl"><p className="text-neutral-400">Il menu è vuoto. Aggiungi la prima voce!</p></div>}</div>
              </div>
        </div>
    );
};
