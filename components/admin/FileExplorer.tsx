
import React, { useState, useEffect, useRef } from 'react';
import { StorageService } from '../../services/storageService';
import { IconFolder, IconFolderOpen, IconImage, IconChevronRight, IconUpload, IconPlus, IconTrash, IconCheck, IconClose, IconRefresh, IconMagic } from '../Icons';

interface FileExplorerProps {
    initialPath?: string; // e.g. "covers"
    onSelect: (url: string) => void;
    onCancel: () => void;
    onNormalize?: () => void; // New prop for normalization logic
}

interface FileItem {
    name: string;
    fullPath: string;
    url: string;
}

export const FileExplorer: React.FC<FileExplorerProps> = ({ initialPath = "covers", onSelect, onCancel, onNormalize }) => {
    const [currentPath, setCurrentPath] = useState<string>(initialPath);
    const [folders, setFolders] = useState<string[]>([]);
    const [files, setFiles] = useState<FileItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [isDragOver, setIsDragOver] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [newFolderName, setNewFolderName] = useState('');
    const [isCreatingFolder, setIsCreatingFolder] = useState(false);

    // --- NAVIGATION ---
    const loadContents = async (path: string) => {
        setLoading(true);
        try {
            const contents = await StorageService.listContents(path);
            
            // Sort Alphabetically
            const sortedFolders = contents.folders.sort((a, b) => a.localeCompare(b));
            const sortedFiles = contents.files.sort((a, b) => a.name.localeCompare(b.name));

            setFolders(sortedFolders);
            setFiles(sortedFiles);
        } catch (e) {
            console.error(e);
            alert("Errore nel caricamento dei file.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadContents(currentPath);
    }, [currentPath]);

    const navigateToFolder = (folderName: string) => {
        const newPath = currentPath ? `${currentPath}/${folderName}` : folderName;
        setCurrentPath(newPath);
    };

    const navigateUp = () => {
        if (!currentPath || currentPath === 'covers') return;
        const parts = currentPath.split('/');
        parts.pop(); // remove last segment
        setCurrentPath(parts.join('/'));
    };

    const navigateToBreadcrumb = (index: number) => {
        const parts = currentPath.split('/');
        const newPath = parts.slice(0, index + 1).join('/');
        setCurrentPath(newPath);
    };

    // --- ACTIONS ---
    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const uploadedFiles = e.target.files;
        if (!uploadedFiles || uploadedFiles.length === 0) return;
        
        setLoading(true);
        try {
            for (let i = 0; i < uploadedFiles.length; i++) {
                await StorageService.uploadFileToPath(uploadedFiles[i], currentPath);
            }
            await loadContents(currentPath); // Refresh
        } catch (e: any) {
            alert("Errore caricamento: " + e.message);
        } finally {
            setLoading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleCreateFolder = async () => {
        if (!newFolderName.trim()) return;
        setLoading(true);
        try {
            await StorageService.createFolder(currentPath, newFolderName.trim());
            setNewFolderName('');
            setIsCreatingFolder(false);
            await loadContents(currentPath); // Refresh to show new folder
        } catch (e: any) {
            alert("Errore creazione cartella: " + e.message);
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteFile = async (url: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!confirm("Sei sicuro di voler eliminare questo file?")) return;
        setLoading(true);
        try {
            await StorageService.deleteFileFromUrl(url);
            await loadContents(currentPath);
        } catch (e: any) {
            alert("Errore eliminazione: " + e.message);
        } finally {
            setLoading(false);
        }
    };

    // --- DRAG & DROP LOGIC (Recursive) ---
    
    // Helper to traverse directory tree
    const traverseFileTree = async (item: any, path: string) => {
        if (item.isFile) {
            const file = await new Promise<File>((resolve, reject) => {
                // Explicitly type 'f' as any and resolve
                item.file((f: any) => resolve(f as File), reject);
            });
            // Construct full destination path: Current Path + Relative Dragged Path
            const destinationFolder = currentPath + path;
            await StorageService.uploadFileToPath(file, destinationFolder);
        } else if (item.isDirectory) {
            // 1. Create the folder in storage (placeholder) to ensure structure exists
            const parentDest = currentPath + path;
            await StorageService.createFolder(parentDest, item.name);

            // 2. Read entries
            const dirReader = item.createReader();
            const readEntries = async (): Promise<any[]> => {
                return new Promise((resolve, reject) => {
                    dirReader.readEntries(
                        (entries: any[]) => resolve(entries),
                        (err: any) => reject(err)
                    );
                });
            };

            // Loop through entries recursively
            // Note: readEntries might return partial list in some browsers, but usually fine for this scale
            try {
                const entries = await readEntries();
                for (const entry of entries) {
                    await traverseFileTree(entry, path + "/" + item.name);
                }
            } catch (e) {
                console.warn("Error reading folder", item.name, e);
            }
        }
    };

    const handleDrop = async (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragOver(false);
        
        const items = e.dataTransfer.items;
        if (items && items.length > 0) {
            setLoading(true);
            try {
                const promises = [];
                for (let i = 0; i < items.length; i++) {
                    const item = items[i].webkitGetAsEntry(); // Standard modern API for directories
                    if (item) {
                        // Start traversal with empty relative path
                        promises.push(traverseFileTree(item, ""));
                    }
                }
                await Promise.all(promises);
                await loadContents(currentPath);
            } catch (err: any) {
                alert("Errore caricamento struttura: " + err.message);
            } finally {
                setLoading(false);
            }
        } else if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            // Fallback for simple file drop if items API fails
            setLoading(true);
            try {
                const droppedFiles = Array.from(e.dataTransfer.files);
                for (const file of droppedFiles) {
                    await StorageService.uploadFileToPath(file as File, currentPath);
                }
                await loadContents(currentPath);
            } catch (err: any) {
                alert("Errore upload drop: " + err.message);
            } finally {
                setLoading(false);
            }
        }
    };

    const pathSegments = currentPath.split('/').filter(p => p);

    return (
        <div 
            className="flex flex-col h-full bg-white dark:bg-[#1c1c1e] text-neutral-900 dark:text-white"
            onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
        >
            {/* Header / Toolbar */}
            <div className="p-4 border-b border-neutral-200 dark:border-white/10 flex flex-col gap-3">
                <div className="flex justify-between items-center">
                    <h3 className="text-lg font-bold flex items-center gap-2">
                        <IconFolderOpen /> Gestione File
                    </h3>
                    <div className="flex gap-2">
                        <button onClick={() => loadContents(currentPath)} className="p-2 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-full" title="Ricarica"><IconRefresh width={16} height={16}/></button>
                        <button onClick={onCancel} className="p-2 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-full" title="Chiudi"><IconClose width={16} height={16}/></button>
                    </div>
                </div>

                {/* Breadcrumbs */}
                <div className="flex items-center gap-1 text-sm overflow-x-auto whitespace-nowrap bg-neutral-100 dark:bg-black/30 p-2 rounded-lg">
                    {pathSegments.map((segment, index) => (
                        <React.Fragment key={index}>
                            <button 
                                onClick={() => navigateToBreadcrumb(index)}
                                className={`px-2 py-1 rounded hover:bg-white dark:hover:bg-white/10 font-medium ${index === pathSegments.length - 1 ? 'text-blue-600 dark:text-blue-400 font-bold' : ''}`}
                            >
                                {segment}
                            </button>
                            {index < pathSegments.length - 1 && <IconChevronRight className="text-neutral-400" width={12} height={12} />}
                        </React.Fragment>
                    ))}
                </div>

                {/* Actions Row */}
                <div className="flex gap-3 items-center flex-wrap">
                    <button 
                        onClick={() => fileInputRef.current?.click()} 
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold flex items-center gap-2 transition-colors"
                    >
                        <IconUpload width={14} height={14} /> Carica Qui
                    </button>
                    <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleFileUpload} />

                    <div className="h-6 w-px bg-neutral-300 dark:bg-white/10"></div>

                    {!isCreatingFolder ? (
                        <button 
                            onClick={() => setIsCreatingFolder(true)} 
                            className="px-3 py-2 hover:bg-neutral-100 dark:hover:bg-white/5 rounded-lg text-xs font-bold flex items-center gap-2 text-neutral-600 dark:text-neutral-300 transition-colors"
                        >
                            <IconPlus width={14} height={14} /> Nuova Cartella
                        </button>
                    ) : (
                        <div className="flex items-center gap-1 animate-fade-in">
                            <input 
                                type="text" 
                                value={newFolderName}
                                onChange={(e) => setNewFolderName(e.target.value)}
                                placeholder="Nome cartella..."
                                className="bg-neutral-100 dark:bg-black/30 border border-neutral-300 dark:border-white/20 rounded-md px-2 py-1 text-xs outline-none focus:border-blue-500"
                                autoFocus
                                onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder()}
                            />
                            <button onClick={handleCreateFolder} className="p-1 bg-green-600 text-white rounded hover:bg-green-500"><IconCheck width={12} height={12} /></button>
                            <button onClick={() => { setIsCreatingFolder(false); setNewFolderName(''); }} className="p-1 bg-neutral-200 dark:bg-white/10 text-neutral-500 rounded hover:bg-neutral-300"><IconClose width={12} height={12} /></button>
                        </div>
                    )}

                    {onNormalize && (
                        <>
                            <div className="h-6 w-px bg-neutral-300 dark:bg-white/10"></div>
                            <button 
                                onClick={onNormalize} 
                                className="px-3 py-2 bg-purple-100 dark:bg-purple-900/30 hover:bg-purple-200 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-300 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors"
                                title="Assegna automaticamente le cover alle categorie in base al nome del file (es. 'Cover Nome.jpg' -> Categoria 'Nome')"
                            >
                                <IconMagic width={14} height={14} /> Normalizza
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Content Grid */}
            <div className={`flex-1 overflow-y-auto p-4 bg-neutral-50 dark:bg-black/20 ${isDragOver ? 'bg-blue-50 dark:bg-blue-900/10 ring-4 ring-inset ring-blue-500/50' : ''}`}>
                {loading ? (
                    <div className="flex justify-center items-center h-full text-neutral-400 gap-2">
                        <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin"></div> Caricamento struttura...
                    </div>
                ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4">
                        
                        {/* Parent Folder Link */}
                        {pathSegments.length > 1 && (
                            <div 
                                onClick={navigateUp}
                                className="group flex flex-col items-center gap-2 p-4 rounded-xl hover:bg-neutral-200 dark:hover:bg-white/5 cursor-pointer transition-colors"
                            >
                                <IconChevronRight className="rotate-180 text-neutral-400" width={32} height={32} />
                                <span className="text-xs font-bold text-neutral-500">.. (Indietro)</span>
                            </div>
                        )}

                        {/* Folders */}
                        {folders.map(folder => (
                            <div 
                                key={folder}
                                onClick={() => navigateToFolder(folder)}
                                className="group flex flex-col items-center gap-2 p-4 rounded-xl hover:bg-blue-50 dark:hover:bg-blue-900/20 cursor-pointer transition-all border border-transparent hover:border-blue-200 dark:hover:border-blue-800"
                            >
                                <div className="text-yellow-500 group-hover:scale-110 transition-transform">
                                    <IconFolder width={48} height={48} />
                                </div>
                                <span className="text-xs font-bold text-center truncate w-full px-1 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                                    {folder}
                                </span>
                            </div>
                        ))}

                        {/* Files */}
                        {files.filter(f => !f.name.endsWith('.keep')).map((file, idx) => (
                            <div 
                                key={idx}
                                onClick={() => onSelect(file.url)}
                                className="group relative flex flex-col gap-2 p-2 rounded-xl hover:bg-white dark:hover:bg-neutral-800 cursor-pointer transition-all border border-transparent hover:border-neutral-200 dark:hover:border-white/10 hover:shadow-lg"
                            >
                                <div className="aspect-square bg-neutral-200 dark:bg-black/40 rounded-lg overflow-hidden relative">
                                    <img src={file.url} alt={file.name} className="w-full h-full object-cover" loading="lazy" />
                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                        <span className="bg-white text-black text-[10px] font-bold px-2 py-1 rounded shadow">Seleziona</span>
                                    </div>
                                    <button 
                                        onClick={(e) => handleDeleteFile(file.url, e)}
                                        className="absolute top-1 right-1 bg-red-600 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500"
                                        title="Elimina File"
                                    >
                                        <IconTrash width={10} height={10} />
                                    </button>
                                </div>
                                <div className="flex items-center gap-2 px-1">
                                    <IconImage className="text-blue-500 shrink-0" width={12} height={12} />
                                    <span className="text-[10px] font-medium truncate w-full text-neutral-600 dark:text-neutral-300" title={file.name}>
                                        {file.name}
                                    </span>
                                </div>
                            </div>
                        ))}

                        {folders.length === 0 && files.filter(f => !f.name.endsWith('.keep')).length === 0 && (
                            <div className="col-span-full py-12 text-center text-neutral-400 italic">
                                Cartella vuota. Carica file, crea una cartella o trascina una struttura qui.
                            </div>
                        )}
                    </div>
                )}
            </div>
            
            {/* Footer Info */}
            <div className="p-3 bg-neutral-50 dark:bg-neutral-900 border-t border-neutral-200 dark:border-white/10 text-[10px] text-neutral-500 flex justify-between">
                <span>{folders.length} cartelle, {files.length} file</span>
                <span className="font-mono">{currentPath}</span>
            </div>
        </div>
    );
};
