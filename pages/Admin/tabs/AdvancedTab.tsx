
import React, { useState, useRef, useEffect } from 'react';
import { IconDatabase, IconServer, IconCheck, IconClose, IconRefresh, IconLink, IconUnlink, IconUser, IconFileText, IconUpload, IconTrash, IconActivity, IconPlus, IconEdit, IconDownload, IconCopy, IconAlert, IconFolderOpen, IconMap, IconQuestion, IconMaximize, IconTerminal } from '../../../components/Icons';
import { StorageService } from '../../../services/storageService';
import { SqlExportService } from '../../../services/sqlExportService';

export interface AdvancedTabProps {
    onOpenUserManagement: () => void;
    onShowToast: (msg: string) => void;
    onShowAlert: (title: string, msg: string) => void;
    onShowConfirm: (title: string, msg: string, action: () => void) => void;
    onRefreshData: () => Promise<void>;
}

// Blocking Overlay
const BlockingOverlay = ({ message }: { message: string }) => {
  return (
    <div className="fixed inset-0 z-[1000] bg-black/90 flex flex-col items-center justify-center text-white backdrop-blur-sm animate-fade-in cursor-wait">
      <div className="w-16 h-16 border-4 border-white/10 border-t-blue-500 rounded-full animate-spin mb-6"></div>
      <h2 className="text-2xl font-bold mb-2 tracking-tight text-center">Operazione in corso</h2>
      <p className="text-neutral-400 text-center max-w-lg whitespace-pre-line animate-pulse">{message}</p>
    </div>
  );
};

// Help Modal
const CsvHelpModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
    if (!isOpen) return null;
    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in">
            <div className="bg-white dark:bg-[#1c1c1e] w-full max-w-2xl rounded-3xl p-8 border border-neutral-200 dark:border-white/10 shadow-2xl relative">
                <button onClick={onClose} className="absolute top-4 right-4 p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-white/10"><IconClose /></button>
                <h3 className="text-xl font-bold mb-4">Formato CSV per GPS</h3>
                <p className="text-sm text-neutral-600 dark:text-neutral-300 mb-4">
                    Il file CSV deve avere le seguenti colonne (l'ordine non è tassativo se c'è l'intestazione, ma questo tool cerca colonne specifiche):
                </p>
                <ul className="list-disc pl-5 text-sm text-neutral-600 dark:text-neutral-300 space-y-2">
                    <li><b>Original Name</b>: Nome file originale (es. IMG_123.jpg)</li>
                    <li><b>Hash/New Name</b>: Nome file (se diverso, opzionale)</li>
                    <li><b>Latitude</b>: Latitudine (es. 41.9028)</li>
                    <li><b>Longitude</b>: Longitudine (es. 12.4964)</li>
                </ul>
            </div>
        </div>
    );
};

// Log Modal
const LogModal: React.FC<{ isOpen: boolean; logs: string[]; onClose?: () => void }> = ({ isOpen, logs, onClose }) => {
    const endRef = useRef<HTMLDivElement>(null);
    useEffect(() => { if (isOpen) endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [logs, isOpen]);
    if (!isOpen) return null;
    
    return (
        <div className="fixed inset-0 z-[500] flex items-center justify-center bg-black/90 backdrop-blur-md p-6">
            <div className="bg-[#0f0f0f] w-full max-w-3xl h-[600px] rounded-2xl border border-white/10 flex flex-col shadow-2xl overflow-hidden font-mono text-xs">
                <div className="p-4 border-b border-white/10 bg-white/5 flex justify-between items-center">
                    <span className="font-bold text-white uppercase tracking-wider flex items-center gap-2"><IconActivity className="animate-pulse text-green-500"/> Console Processi</span>
                    {onClose && <button onClick={onClose} className="hover:text-white text-neutral-500"><IconClose /></button>}
                </div>
                <div className="flex-1 overflow-y-auto p-4 space-y-1 text-neutral-300">
                    {logs.map((log, i) => (
                        <div key={i} className={`border-b border-white/5 pb-1 ${log.includes('❌') ? 'text-red-400' : log.includes('✅') ? 'text-green-400' : ''}`}>{log}</div>
                    ))}
                    <div ref={endRef}></div>
                </div>
            </div>
        </div>
    );
};

export const AdvancedTab: React.FC<AdvancedTabProps> = ({ 
    onOpenUserManagement,
    onShowToast, 
    onShowAlert,
    onShowConfirm,
    onRefreshData
}) => {
    // Config State
    const [isSeeding, setIsSeeding] = useState(false);
    const [isExportingSql, setIsExportingSql] = useState(false);
    const [isCleaning, setIsCleaning] = useState(false);

    // Refs for File Inputs
    const excelInputRef = useRef<HTMLInputElement>(null);
    const shootDateInputRef = useRef<HTMLInputElement>(null);
    const tagsCsvInputRef = useRef<HTMLInputElement>(null);
    const gpsCsvInputRef = useRef<HTMLInputElement>(null);
    const zipRestoreInputRef = useRef<HTMLInputElement>(null);
    const dbImportRef = useRef<HTMLInputElement>(null);
    const directPhotoUploadRef = useRef<HTMLInputElement>(null);
    
    // Log Modal
    const [showLogModal, setShowLogModal] = useState(false);
    const [processLogs, setProcessLogs] = useState<string[]>([]);
    const [isProcessing, setIsProcessing] = useState(false);

    // Helper Modals
    const [showCsvHelp, setShowCsvHelp] = useState(false);

    // Drag & Drop State
    const [dragOverZone, setDragOverZone] = useState<'photos' | 'covers' | null>(null);

    // --- HANDLERS ---

    const handleInitializeDB = async () => {
        setIsSeeding(true);
        try {
            const success = await StorageService.initializeEmptyDatabase();
            if (success) {
                onShowToast("Database inizializzato!");
                setTimeout(() => window.location.reload(), 1500);
            } else {
                onShowAlert("Info", "Database già popolato.");
            }
        } catch (e: any) { onShowAlert("Errore", e.message); } 
        finally { setIsSeeding(false); }
    };

    const handleCleanInvalidCovers = async () => {
        onShowConfirm("Pulisci Cover Menu", "Questa operazione rimuoverà dal menu tutte le copertine (URL) che non corrispondono a nessuna foto presente nel database. Utile dopo un cambio di database.", async () => {
            setIsCleaning(true);
            try {
                const removedCount = await StorageService.cleanInvalidMenuCovers();
                await onRefreshData();
                onShowAlert("Pulizia Completata", `Sono state rimosse ${removedCount} copertine non valide.`);
            } catch(e: any) {
                onShowAlert("Errore", e.message);
            } finally {
                setIsCleaning(false);
            }
        });
    };

    const handleReconcileStorage = async () => {
        onShowConfirm(
            "Riparazione Database <-> Storage", 
            "Questa operazione analizzerà tutti i file e il database.\n\n1. ELIMINERÀ dal DB le foto che non hanno un file corrispondente (Fantasmi).\n2. AGGIUNGERÀ al DB i file presenti nello storage ma non indicizzati (Orfani).\n\nProcedere? Potrebbe richiedere tempo.",
            async () => {
                setProcessLogs([]);
                setShowLogModal(true);
                setIsProcessing(true);
                try {
                    const result = await StorageService.reconcileDatabaseAndStorage((msg) => setProcessLogs(p => [...p, msg]));
                    setProcessLogs(p => [...p, `\n✅ OPERAZIONE COMPLETATA.`]);
                    setProcessLogs(p => [...p, `🗑️ Record eliminati: ${result.deletedGhosts}`]);
                    setProcessLogs(p => [...p, `🆕 File recuperati: ${result.createdOrphans}`]);
                    await onRefreshData();
                } catch(e: any) {
                    setProcessLogs(p => [...p, `\n❌ ERRORE: ${e.message}`]);
                } finally {
                    setIsProcessing(false);
                }
            }
        );
    };

    const handleCleanStorageOrphans = async () => {
        // Step 1: Scan and Ask
        setProcessLogs([]);
        setShowLogModal(true);
        setIsProcessing(true);
        try {
            const { found } = await StorageService.findAndDeleteOrphans(false, (msg) => setProcessLogs(p => [...p, msg]));
            
            if (found === 0) {
                setProcessLogs(p => [...p, `\n✅ Nessun file orfano trovato. Storage pulito.`]);
                setIsProcessing(false);
                return;
            }

            // Step 2: Confirm Deletion
            onShowConfirm(
                "Conferma Pulizia Storage", 
                `Sono stati trovati ${found} file nello storage che NON sono referenziati nel database (Orfani).\n\nVuoi eliminarli definitivamente?`,
                async () => {
                    setIsProcessing(true); // Restart spinner
                    setProcessLogs(p => [...p, `\n🗑️ Avvio eliminazione di ${found} file...`]);
                    try {
                        const { deleted } = await StorageService.findAndDeleteOrphans(true, (msg) => setProcessLogs(p => [...p, msg]));
                        setProcessLogs(p => [...p, `\n✅ PULIZIA COMPLETATA.`]);
                        setProcessLogs(p => [...p, `🗑️ File eliminati: ${deleted}`]);
                    } catch(e: any) {
                        setProcessLogs(p => [...p, `\n❌ ERRORE DURANTE ELIMINAZIONE: ${e.message}`]);
                    } finally {
                        setIsProcessing(false);
                    }
                }
            );
            
            // Stop spinner while waiting for confirmation
            setIsProcessing(false);

        } catch(e: any) {
            setProcessLogs(p => [...p, `\n❌ ERRORE SCANSIONE: ${e.message}`]);
            setIsProcessing(false);
        }
    };

    const handleCalculateDimensions = async () => {
        onShowConfirm(
            "Calcolo Dimensioni Mancanti", 
            "Il sistema scansionerà tutte le foto nel database prive di informazioni su larghezza, altezza e peso (bytes).\n\nPer ogni foto, il file verrà scaricato e analizzato per estrarre questi dati.\n\nL'operazione potrebbe richiedere tempo a seconda del numero di foto.",
            async () => {
                setProcessLogs([]);
                setShowLogModal(true);
                setIsProcessing(true);
                try {
                    const updated = await StorageService.detectAndSaveMissingDimensions((msg) => setProcessLogs(p => [...p, msg]));
                    setProcessLogs(p => [...p, `\n✅ OPERAZIONE COMPLETATA.`]);
                    setProcessLogs(p => [...p, `📏 Foto aggiornate: ${updated}`]);
                    await onRefreshData();
                } catch(e: any) {
                    setProcessLogs(p => [...p, `\n❌ ERRORE CRITICO: ${e.message}`]);
                } finally {
                    setIsProcessing(false);
                }
            }
        );
    };

    const handleExportSql = async () => {
        setIsExportingSql(true);
        try {
            await SqlExportService.generateAndDownloadSql();
            onShowToast("Export SQL completato.");
        } catch(e: any) {
            onShowAlert("Errore Export", e.message);
        } finally {
            setIsExportingSql(false);
        }
    };

    const handleExportJson = async () => {
        try {
            const jsonStr = await StorageService.exportDatabaseState();
            const blob = new Blob([jsonStr], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `backup_db_state_${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
            onShowToast("Export JSON completato.");
        } catch (e: any) {
            onShowAlert("Errore Export", e.message);
        }
    };

    const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        onShowConfirm(
            "IMPORTAZIONE DISTRUTTIVA", 
            "ATTENZIONE: Questa operazione CANCELLERÀ COMPLETAMENTE tutti i dati attuali del database e li sovrascriverà con quelli del file importato.\n\nSei sicuro di voler procedere?",
            async () => {
                setProcessLogs([]);
                setShowLogModal(true);
                setIsProcessing(true);
                try {
                    const text = await file.text();
                    await StorageService.importDatabaseState(text, (msg) => setProcessLogs(p => [...p, msg]));
                    setProcessLogs(p => [...p, `\n✅ IMPORTAZIONE COMPLETATA.`]);
                    await onRefreshData();
                } catch(err: any) {
                    setProcessLogs(p => [...p, `\n❌ ERRORE: ${err.message}`]);
                } finally {
                    setIsProcessing(false);
                    e.target.value = '';
                }
            }
        );
        if(!isProcessing) e.target.value = '';
    };

    // --- DIRECT STORAGE UPLOAD ---
    const executeDirectUpload = async (items: { file: File, relativePath: string }[], folder: 'photos' | 'covers') => {
        if (items.length === 0) return;

        setProcessLogs([]);
        setShowLogModal(true);
        setIsProcessing(true);
        
        try {
            setProcessLogs(p => [...p, `Avvio caricamento di ${items.length} file in ${folder}/ ...`]);
            let uploaded = 0;
            const total = items.length;

            for (const item of items) {
                try {
                    const targetDir = item.relativePath ? `${folder}/${item.relativePath}` : folder;
                    await StorageService.uploadFileToPath(item.file, targetDir);
                    uploaded++;
                    if (uploaded % 5 === 0 || uploaded === total) {
                        setProcessLogs(p => [...p, `Caricato ${uploaded}/${total}: ${item.file.name}`]);
                    }
                } catch (e: any) {
                    setProcessLogs(p => [...p, `❌ Errore file ${item.file.name}: ${e.message}`]);
                }
            }
            setProcessLogs(p => [...p, `\n✅ CARICAMENTO COMPLETATO.`]);
        } catch(err: any) {
            setProcessLogs(p => [...p, `\n❌ ERRORE GLOBALE: ${err.message}`]);
        } finally {
            setIsProcessing(false);
        }
    };

    const handleDirectStorageUpload = async (e: React.ChangeEvent<HTMLInputElement>, folder: 'photos' | 'covers') => {
        const files = e.target.files;
        if (!files || files.length === 0) return;
        const items = Array.from(files).map(f => ({ file: f as File, relativePath: '' }));
        await executeDirectUpload(items, folder);
        e.target.value = '';
    };

    const traverseFileTree = async (item: any, path: string, fileList: { file: File, relativePath: string }[]) => {
        if (item.isFile) {
            const file = await new Promise<File>((resolve, reject) => {
                item.file((f: any) => resolve(f as File), reject);
            });
            fileList.push({ file, relativePath: path });
        } else if (item.isDirectory) {
            const dirReader = item.createReader();
            const readEntries = async (): Promise<any[]> => {
                let entries: any[] = [];
                let read = async () => {
                    const batch = await new Promise<any[]>((resolve, reject) => dirReader.readEntries(resolve, reject));
                    if (batch.length > 0) {
                        entries = entries.concat(batch);
                        await read(); 
                    }
                };
                await read();
                return entries;
            };
            try {
                const entries = await readEntries();
                for (const entry of entries) {
                    const nextPath = path ? `${path}/${item.name}` : item.name;
                    await traverseFileTree(entry, nextPath, fileList);
                }
            } catch (e) {
                console.warn("Error reading folder", item.name, e);
            }
        }
    };

    const handleDrop = async (e: React.DragEvent, folder: 'photos' | 'covers') => {
        e.preventDefault();
        setDragOverZone(null);
        
        const items = e.dataTransfer.items;
        const uploadQueue: { file: File, relativePath: string }[] = [];

        if (items && items.length > 0) {
            const promises = [];
            for (let i = 0; i < items.length; i++) {
                const item = items[i].webkitGetAsEntry ? items[i].webkitGetAsEntry() : null;
                if (item) {
                    promises.push(traverseFileTree(item, "", uploadQueue));
                } else if (items[i].kind === 'file') {
                    const f = items[i].getAsFile();
                    if (f) uploadQueue.push({ file: f as File, relativePath: '' });
                }
            }
            await Promise.all(promises);
        } else if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
             for (let i = 0; i < e.dataTransfer.files.length; i++) {
                uploadQueue.push({ file: e.dataTransfer.files[i] as File, relativePath: '' });
            }
        }

        if (uploadQueue.length > 0) {
            await executeDirectUpload(uploadQueue, folder);
        }
    };

    const handleBackupStorage = async () => {
        setProcessLogs([]);
        setShowLogModal(true);
        setIsProcessing(true);
        try {
            await StorageService.backupStorageToZip((msg) => setProcessLogs(p => [...p, msg]));
            setProcessLogs(p => [...p, `✅ Backup completato.`]);
        } catch(e: any) {
            setProcessLogs(p => [...p, `❌ ERRORE: ${e.message}`]);
        } finally {
            setIsProcessing(false);
        }
    };

    const handleRestoreStorage = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setProcessLogs([]);
        setShowLogModal(true);
        setIsProcessing(true);
        try {
            await StorageService.restoreStorageFromZip(file, (msg) => setProcessLogs(p => [...p, msg]));
            setProcessLogs(p => [...p, `✅ Ripristino completato.`]);
            await onRefreshData();
        } catch(e: any) {
            setProcessLogs(p => [...p, `❌ ERRORE: ${e.message}`]);
        } finally {
            setIsProcessing(false);
            e.target.value = '';
        }
    };

    const handleImportHistorical = async () => {
        onShowConfirm("Importa Storico", "Questa operazione applicherà date e ordinamento dal file di migrazione interno (migrationData.ts).", async () => {
            try {
                const result = await StorageService.applyHistoricalData();
                await onRefreshData();
                onShowToast(`Aggiornate ${result.updated} foto. ${result.missing.length} non trovate.`);
            } catch (e: any) {
                onShowAlert("Errore", e.message);
            }
        });
    };

    const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        onShowAlert("Non supportato", "L'importazione diretta di file Excel non è supportata in questa versione. Converti il file in CSV e usa le funzioni CSV.");
        e.target.value = '';
    };

    const handleShootDateUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setProcessLogs([]);
        setShowLogModal(true);
        setIsProcessing(true);
        try {
            const res = await StorageService.applyShootDateFromCsv(file, (msg) => setProcessLogs(p => [...p, msg]));
            setProcessLogs(p => [...p, `✅ Aggiornate ${res.updated} foto.`]);
            await onRefreshData();
        } catch(e: any) {
            setProcessLogs(p => [...p, `❌ ERRORE: ${e.message}`]);
        } finally {
            setIsProcessing(false);
            e.target.value = '';
        }
    };

    const handleTagsAndDescUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setProcessLogs([]);
        setShowLogModal(true);
        setIsProcessing(true);
        try {
            const res = await StorageService.applyTagsAndDescriptionFromCsv(file, (msg) => setProcessLogs(p => [...p, msg]));
            setProcessLogs(p => [...p, `✅ Aggiornate ${res.updated} foto.`]);
            await onRefreshData();
        } catch(e: any) {
            setProcessLogs(p => [...p, `❌ ERRORE: ${e.message}`]);
        } finally {
            setIsProcessing(false);
            e.target.value = '';
        }
    };

    const handleGpsUpdateFromCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setProcessLogs([]);
        setShowLogModal(true);
        setIsProcessing(true);
        try {
            const res = await StorageService.updateGpsFromCsv(file, true, (msg) => setProcessLogs(p => [...p, msg]));
            setProcessLogs(p => [...p, `✅ Aggiornate ${res.updated} foto.`]);
            setProcessLogs(p => [...p, `⚠️ Mancanti (non trovate nel DB): ${res.missing}`]);
            await onRefreshData();
        } catch(e: any) {
            setProcessLogs(p => [...p, `❌ ERRORE: ${e.message}`]);
        } finally {
            setIsProcessing(false);
            e.target.value = '';
        }
    };

    const handleDownloadScript = async (type: 'win' | 'unix') => {
        setProcessLogs([]);
        setShowLogModal(true);
        setIsProcessing(true);
        try {
            const result = await StorageService.generateDownloadScript(type, (msg) => setProcessLogs(p => [...p, msg]));
            
            const url = URL.createObjectURL(result.blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = result.filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            
            setProcessLogs(p => [...p, `✅ Script generato e scaricato.`]);
        } catch(e: any) {
            setProcessLogs(p => [...p, `❌ ERRORE: ${e.message}`]);
        } finally {
            setIsProcessing(false);
        }
    };

    const handleBackupToFolder = async () => {
        if (!('showDirectoryPicker' in window)) {
            onShowAlert("Non supportato", "Il tuo browser non supporta il File System Access API (usa Chrome o Edge).");
            return;
        }
        
        try {
            const dirHandle = await (window as any).showDirectoryPicker();
            setProcessLogs([]);
            setShowLogModal(true);
            setIsProcessing(true);
            
            await StorageService.saveToLocalFolder(dirHandle, (msg) => setProcessLogs(p => [...p, msg]));
            setProcessLogs(p => [...p, `✅ Backup su cartella locale completato.`]);
        } catch (e: any) {
            if (e.name !== 'AbortError') {
                setProcessLogs(p => [...p, `❌ ERRORE: ${e.message}`]);
            } else {
                setShowLogModal(false);
                setIsProcessing(false);
            }
        } finally {
            setIsProcessing(false);
        }
    };

    const handleDeleteAllPhotos = async () => {
        onShowConfirm("SVUOTA DATABASE", "Sei sicuro di voler ELIMINARE TUTTE le foto e i tag? Operazione IRREVERSIBILE.", async () => {
            try {
                await StorageService.deleteAllPhotos();
                await onRefreshData();
                onShowToast("Database svuotato.");
            } catch (e: any) { onShowAlert("Errore", e.message); }
        });
    };

    return (
        <div className="max-w-5xl mx-auto animate-fade-in space-y-8 pb-32">
            
            {/* Global Logs Modal */}
            <LogModal isOpen={showLogModal} logs={processLogs} onClose={!isProcessing ? () => setShowLogModal(false) : undefined} />
            <CsvHelpModal isOpen={showCsvHelp} onClose={() => setShowCsvHelp(false)} />

            {/* --- SECTION 1: MIGRATION & BACKUP (DB State) --- */}
            <div className="glass-panel p-8 rounded-3xl border border-blue-500/20 shadow-lg shadow-blue-500/5 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none"></div>
                
                <h3 className="text-xl font-bold mb-6 flex items-center gap-2 relative z-10 text-neutral-900 dark:text-white">
                    <IconServer /> Migrazione Dati & Backup (Stato DB)
                </h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 relative z-10">
                    {/* EXPORT JSON */}
                    <button onClick={handleExportJson} className="flex flex-col items-center justify-center p-6 bg-neutral-900 dark:bg-white text-white dark:text-black rounded-2xl hover:opacity-90 transition-all shadow-lg group h-full">
                        <IconDownload width={32} height={32} className="mb-2 group-hover:scale-110 transition-transform" />
                        <span className="font-bold">Esporta tutto il DB (JSON)</span>
                        <span className="text-xs opacity-70 mt-1">Salva lo stato attuale dei dati (foto, tag, menu)</span>
                    </button>

                    {/* IMPORT JSON */}
                    <div className="relative h-full">
                        <input ref={dbImportRef} type="file" accept=".json" onChange={handleImportJson} className="hidden" />
                        <button onClick={() => dbImportRef.current?.click()} className="w-full h-full flex flex-col items-center justify-center p-6 bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white border-2 border-dashed border-neutral-300 dark:border-neutral-600 rounded-2xl hover:border-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-all group">
                            <IconUpload width={32} height={32} className="mb-2 group-hover:text-red-500 transition-colors" />
                            <span className="font-bold group-hover:text-red-600 dark:group-hover:text-red-400">Importa DB (Sovrascrivi)</span>
                            <span className="text-xs opacity-60 mt-1">Cancella e ripristina dal file JSON</span>
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4 relative z-10">
                    <button onClick={handleExportSql} disabled={isExportingSql} className="flex items-center justify-center gap-2 px-4 py-4 bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 rounded-xl font-bold text-sm hover:bg-neutral-300 dark:hover:bg-neutral-700 transition-colors">
                        <IconDatabase /> Export SQL (MySQL)
                    </button>
                    <button onClick={() => handleDownloadScript('win')} className="flex items-center justify-center gap-2 px-4 py-4 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-xl font-bold text-sm hover:bg-blue-200 transition-colors">
                        <IconTerminal /> Script Download (Win)
                    </button>
                    <button onClick={() => handleDownloadScript('unix')} className="flex items-center justify-center gap-2 px-4 py-4 bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 rounded-xl font-bold text-sm hover:bg-neutral-300 dark:hover:bg-neutral-700 transition-colors">
                        <IconTerminal /> Script Download (Unix)
                    </button>
                </div>
            </div>

            {/* --- SECTION 2: STORAGE MANAGEMENT (Files) --- */}
            <div className="glass-panel p-8 rounded-3xl border border-neutral-200 dark:border-white/5">
                <h3 className="text-xl font-bold mb-6 flex items-center gap-2 text-neutral-900 dark:text-white">
                    <IconFolderOpen /> Gestione Storage (File Fisici)
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                    {/* DIRECT UPLOAD */}
                    <div 
                        className={`md:col-span-1 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center p-6 text-center transition-all ${dragOverZone === 'photos' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'border-neutral-300 dark:border-white/10 hover:border-neutral-400'}`}
                        onDragOver={(e) => { e.preventDefault(); setDragOverZone('photos'); }}
                        onDragLeave={() => setDragOverZone(null)}
                        onDrop={(e) => handleDrop(e, 'photos')}
                    >
                        <IconUpload width={32} height={32} className="mb-2 text-neutral-400" />
                        <span className="font-bold text-sm">Carica Foto Direttamente</span>
                        <span className="text-[10px] text-neutral-500 mb-3">Upload massivo in "photos/" (senza DB)</span>
                        <input ref={directPhotoUploadRef} type="file" multiple onChange={(e) => handleDirectStorageUpload(e, 'photos')} className="hidden" />
                        <button onClick={() => directPhotoUploadRef.current?.click()} className="px-4 py-1.5 bg-neutral-200 dark:bg-neutral-800 rounded-lg text-xs font-bold">Seleziona File</button>
                    </div>

                    {/* BACKUP TO ZIP */}
                    <div className="md:col-span-1 flex flex-col gap-3">
                        <button onClick={handleBackupStorage} className="flex-1 bg-neutral-100 dark:bg-neutral-800 rounded-2xl p-4 flex flex-col items-center justify-center hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors">
                            <IconDownload width={24} height={24} className="mb-2" />
                            <span className="font-bold text-sm">Backup Storage (ZIP)</span>
                        </button>
                        <button onClick={handleBackupToFolder} className="flex-1 bg-neutral-100 dark:bg-neutral-800 rounded-2xl p-4 flex flex-col items-center justify-center hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors">
                            <IconFolderOpen width={24} height={24} className="mb-2" />
                            <span className="font-bold text-sm">Backup su Cartella Locale</span>
                            <span className="text-[9px] text-neutral-500">(Chrome/Edge Only)</span>
                        </button>
                    </div>

                    {/* RESTORE FROM ZIP */}
                    <div className="md:col-span-1 flex flex-col justify-center gap-2">
                        <input ref={zipRestoreInputRef} type="file" accept=".zip" onChange={handleRestoreStorage} className="hidden" />
                        <button onClick={() => zipRestoreInputRef.current?.click()} className="h-full bg-neutral-100 dark:bg-neutral-800 rounded-2xl p-4 flex flex-col items-center justify-center hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors border-2 border-dashed border-transparent hover:border-blue-500">
                            <IconUpload width={24} height={24} className="mb-2" />
                            <span className="font-bold text-sm">Ripristina Storage da ZIP</span>
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <button onClick={handleReconcileStorage} className="px-4 py-3 bg-blue-100 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-blue-200 dark:hover:bg-blue-900/40">
                        <IconRefresh /> Sincronizza DB ↔ Storage (Riconciliazione)
                    </button>
                    <button onClick={handleCleanStorageOrphans} className="px-4 py-3 bg-orange-100 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300 rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-orange-200 dark:hover:bg-orange-900/40">
                        <IconTrash /> Pulisci File Orfani (Storage Cleaner)
                    </button>
                </div>
            </div>

            {/* --- SECTION 3: CSV & METADATA TOOLS --- */}
            <div className="glass-panel p-8 rounded-3xl border border-neutral-200 dark:border-white/5">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="text-xl font-bold flex items-center gap-2 text-neutral-900 dark:text-white">
                        <IconFileText /> Aggiornamenti Massivi (CSV)
                    </h3>
                    <button onClick={() => setShowCsvHelp(true)} className="text-blue-500 hover:text-blue-600 text-sm font-bold flex items-center gap-1">
                        <IconQuestion width={16} /> Guida Formati
                    </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* INTERNAL HISTORICAL */}
                    <button onClick={handleImportHistorical} className="p-4 bg-neutral-100 dark:bg-neutral-800 rounded-2xl hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors text-left group">
                        <IconRefresh className="mb-2 text-purple-500 group-hover:scale-110 transition-transform" />
                        <span className="block font-bold text-sm">Importa Storico Interno</span>
                        <span className="text-[10px] text-neutral-500">Applica date e ordinamento dal file di migrazione (migrationData.ts).</span>
                    </button>

                    {/* GPS UPDATE */}
                    <div className="relative">
                        <input ref={gpsCsvInputRef} type="file" accept=".csv,.txt" onChange={handleGpsUpdateFromCsv} className="hidden" />
                        <button onClick={() => gpsCsvInputRef.current?.click()} className="w-full h-full p-4 bg-neutral-100 dark:bg-neutral-800 rounded-2xl hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors text-left group">
                            <IconMap className="mb-2 text-green-500 group-hover:scale-110 transition-transform" />
                            <span className="block font-bold text-sm">Aggiorna GPS da CSV</span>
                            <span className="text-[10px] text-neutral-500">Usa nome file originale per mappare le coordinate.</span>
                        </button>
                    </div>

                    {/* SHOOT DATE UPDATE */}
                    <div className="relative">
                        <input ref={shootDateInputRef} type="file" accept=".csv,.txt" onChange={handleShootDateUpload} className="hidden" />
                        <button onClick={() => shootDateInputRef.current?.click()} className="w-full h-full p-4 bg-neutral-100 dark:bg-neutral-800 rounded-2xl hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors text-left group">
                            <IconRefresh className="mb-2 text-blue-500 group-hover:scale-110 transition-transform" />
                            <span className="block font-bold text-sm">Aggiorna Date da CSV</span>
                            <span className="text-[10px] text-neutral-500">Imposta Data Scatto in base al nome file.</span>
                        </button>
                    </div>

                    {/* TAGS UPDATE */}
                    <div className="relative">
                        <input ref={tagsCsvInputRef} type="file" accept=".csv,.txt" onChange={handleTagsAndDescUpload} className="hidden" />
                        <button onClick={() => tagsCsvInputRef.current?.click()} className="w-full h-full p-4 bg-neutral-100 dark:bg-neutral-800 rounded-2xl hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors text-left group">
                            <IconFileText className="mb-2 text-orange-500 group-hover:scale-110 transition-transform" />
                            <span className="block font-bold text-sm">Tag & Desc. da CSV</span>
                            <span className="text-[10px] text-neutral-500">Arricchisci metadati in bulk.</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* --- SECTION 4: DANGEROUS ZONE --- */}
            <div className="p-6 bg-red-50 dark:bg-red-900/10 rounded-3xl border border-red-200 dark:border-red-900/30">
                <h3 className="text-xl font-bold mb-6 flex items-center gap-2 text-red-700 dark:text-red-400">
                    <IconAlert /> Area Pericolosa & Manutenzione
                </h3>
                
                <div className="flex flex-wrap gap-4">
                    <button onClick={handleInitializeDB} disabled={isSeeding} className="px-6 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl font-bold text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800">
                        {isSeeding ? '...' : 'Inizializza DB Vuoto'}
                    </button>
                    
                    <button onClick={handleCleanInvalidCovers} disabled={isCleaning} className="px-6 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl font-bold text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800">
                        Pulisci Cover Menu Invalide
                    </button>

                    <button onClick={handleCalculateDimensions} className="px-6 py-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl font-bold text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center gap-2">
                        <IconMaximize width={16} /> Calcola Dimensioni Mancanti
                    </button>

                    <div className="flex-1"></div>

                    <button onClick={handleDeleteAllPhotos} className="px-6 py-3 bg-red-600 hover:bg-red-500 text-white rounded-xl font-bold text-sm shadow-lg shadow-red-600/30 flex items-center gap-2">
                        <IconTrash width={16} /> SVUOTA DATABASE (RESET)
                    </button>
                </div>
            </div>

        </div>
    );
};
