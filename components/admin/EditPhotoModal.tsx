
import React, { useState, useEffect, useRef } from 'react';
import { Photo } from '../../types';
import { CropEditor } from './CropEditor';
import { HtmlEditorModal } from './HtmlEditorModal';
import { LocationPickerModal } from './LocationPickerModal';
import { TagInput } from '../TagInput';
import { IconRefresh, IconType, IconTrash, IconClose, IconEye, IconEyeOff, IconMagic, IconMap, IconCheck, IconCalendar, IconPlus } from '../Icons';
import { StorageService } from '../../services/storageService';
import { GeminiService } from '../../services/geminiService';
import { TagUtils } from '../../utils/tagUtils';

interface EditPhotoModalProps {
    isOpen: boolean;
    photo: Photo;
    onClose: () => void;
    onSave: (updatedPhoto: Photo) => Promise<void>;
    onDelete: (id: string) => Promise<void>;
    allAvailableTags: string[];
    onShowToast: (msg: string) => void;
    onShowConfirm: (title: string, msg: string, action: () => void) => void;
}

// Helper formatting for bytes
const formatBytes = (bytes: number, decimals = 2) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};

export const EditPhotoModal: React.FC<EditPhotoModalProps> = ({
    isOpen,
    photo,
    onClose,
    onSave,
    onDelete,
    allAvailableTags,
    onShowToast,
    onShowConfirm
}) => {
    const [editingPhoto, setEditingPhoto] = useState<Photo | null>(null);
    const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
    const [showTextEditor, setShowTextEditor] = useState(false);
    const [showMapPicker, setShowMapPicker] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (isOpen && photo) {
            setEditingPhoto({ ...photo });
        } else {
            setEditingPhoto(null);
        }
    }, [isOpen, photo]);

    if (!isOpen || !editingPhoto) return null;

    const handleFileReplacement = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        onShowConfirm("Sostituisci File", "Sei sicuro di voler sostituire fisicamente il file immagine?\n\nIl nome e le dimensioni verranno aggiornati.", async () => {
            try {
                const result = await StorageService.replacePhotoFile(editingPhoto.id, file);
                setEditingPhoto(prev => prev ? { 
                    ...prev, 
                    url: result.url,
                    width: result.width,
                    height: result.height,
                    sizeInBytes: result.sizeInBytes,
                    originalFilename: result.originalFilename,
                    title: result.title
                } : null);
                onShowToast("File sostituito con successo. Dimensioni, peso, nome e GPS aggiornati.");
            } catch (err: any) {
                onShowToast("Errore sostituzione file: " + err.message);
            }
        });
        e.target.value = '';
    };

    const handleAiDescription = async () => {
        setIsGeneratingDescription(true);
        try {
            const result = await GeminiService.generateDescriptionFromUrl(
                editingPhoto.url, 
                editingPhoto.tags, 
                editingPhoto.description
            );
            
            if (result.description) {
                setEditingPhoto(prev => prev ? { ...prev, description: result.description } : null);
                onShowToast("Descrizione generata dall'IA!");
            } else {
                onShowToast("L'IA non ha generato una descrizione.");
            }
        } catch (e: any) {
            onShowToast("Errore AI: " + e.message);
        } finally {
            setIsGeneratingDescription(false);
        }
    };

    const handleGenerateDateTag = () => {
        // Use Shoot Date preferably, else Publish Date
        const sourceDate = editingPhoto.shootDate || editingPhoto.date;
        if (!sourceDate) {
            onShowToast("Nessuna data disponibile per generare il tag.");
            return;
        }

        const newTagRaw = TagUtils.generateDateTag(sourceDate);
        if (!newTagRaw) {
             onShowToast("Formato data non valido.");
             return;
        }

        // Check if exists in system (case-insensitive) to reuse existing casing
        const existingCanonical = TagUtils.findCanonicalTag(newTagRaw);
        const finalTag = existingCanonical || newTagRaw;

        if (!editingPhoto.tags.includes(finalTag)) {
            // Add to system logic if new
            TagUtils.addDynamicTag(finalTag);
            
            setEditingPhoto(prev => prev ? {
                ...prev,
                tags: [...prev.tags, finalTag]
            } : null);
            onShowToast(`Tag aggiunto: ${finalTag}`);
        } else {
            onShowToast("Tag data già presente.");
        }
    };

    const updateGpsCoordinates = (lat: number, lng: number) => {
        setEditingPhoto(prev => prev ? { ...prev, gps: { lat, lng } } : null);
    };

    const handleSave = async () => {
        if (editingPhoto) {
            await onSave(editingPhoto);
        }
    };

    const handleDelete = async () => {
        onShowConfirm("Elimina Foto", "Sei sicuro di voler eliminare questa foto? L'azione è irreversibile.", async () => {
            await onDelete(editingPhoto.id);
            onClose(); 
        });
    };

    // Helper to safely convert date for datetime-local input (prevents RangeError on invalid dates)
    const safeIsoDate = (dateStr?: string) => {
        if (!dateStr) return '';
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return '';
        // Adjust for local timezone to show correct local time in input
        const tzOffset = d.getTimezoneOffset() * 60000;
        return new Date(d.getTime() - tzOffset).toISOString().slice(0, 16);
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-fade-in">
            <div className="bg-white dark:bg-[#1c1c1e] rounded-3xl shadow-2xl max-w-7xl w-full h-[90vh] border border-neutral-200 dark:border-white/10 flex flex-col md:flex-row overflow-hidden relative">
                
                {/* Close Button Mobile */}
                <button onClick={onClose} className="absolute top-4 right-4 z-20 md:hidden bg-black/50 text-white p-2 rounded-full"><IconClose /></button>

                <HtmlEditorModal 
                    isOpen={showTextEditor}
                    onClose={() => setShowTextEditor(false)}
                    initialText={editingPhoto.textContent || ''}
                    initialFlag={editingPhoto.isTextOnly || false}
                    onSave={(text, isTextOnly) => setEditingPhoto(prev => prev ? { ...prev, textContent: text, isTextOnly } : null)}
                />

                <LocationPickerModal
                    isOpen={showMapPicker}
                    onClose={() => setShowMapPicker(false)}
                    initialLat={editingPhoto.gps?.lat}
                    initialLng={editingPhoto.gps?.lng}
                    onConfirm={updateGpsCoordinates}
                />

                {/* Left: Image Preview */}
                <div className="md:w-1/2 bg-black flex items-center justify-center relative p-8">
                    {editingPhoto.isTextOnly ? (
                        <div className="text-white text-center">
                            <IconType width={64} height={64} className="mx-auto mb-4 opacity-50" />
                            <p className="text-xl font-bold">Contenuto Testuale</p>
                            <button onClick={() => setShowTextEditor(true)} className="mt-4 px-4 py-2 bg-blue-600 rounded-lg text-sm font-bold">Modifica Testo</button>
                        </div>
                    ) : (
                        <CropEditor 
                            imageUrl={editingPhoto.url} 
                            initialPosition={editingPhoto.objectPosition || 'crop:0,0,100,100'} 
                            initialScale={editingPhoto.scale || 1}
                            onChange={(pos, scale) => setEditingPhoto(prev => prev ? { ...prev, objectPosition: pos, scale } : null)}
                            className="w-full h-full"
                        />
                    )}
                </div>

                {/* Right: Form */}
                <div className="md:w-1/2 flex flex-col bg-neutral-100 dark:bg-[#151515]">
                    {/* Header */}
                    <div className="p-6 border-b border-neutral-200 dark:border-white/10 flex justify-between items-center bg-white dark:bg-[#1c1c1e]">
                        <div>
                            <h3 className="text-2xl font-bold text-neutral-900 dark:text-white">Modifica Foto</h3>
                            <p className="text-xs text-neutral-500 font-mono mt-1">{editingPhoto.id}</p>
                        </div>
                        
                        <div className="flex items-center gap-2">
                            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileReplacement} className="hidden" />
                            <button onClick={() => fileInputRef.current?.click()} className="p-2 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg text-neutral-500 dark:text-neutral-400" title="Sostituisci File Immagine">
                                <IconRefresh width={20} height={20} />
                            </button>
                            <button onClick={() => setShowTextEditor(true)} className={`p-2 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg ${editingPhoto.textContent ? 'text-blue-500' : 'text-neutral-500 dark:text-neutral-400'}`} title="Editor Testo HTML">
                                <IconType width={20} height={20} />
                            </button>
                            <button onClick={handleDelete} className="p-2 hover:bg-red-100 dark:hover:bg-red-900/30 text-neutral-500 dark:text-neutral-400 hover:text-red-600 rounded-lg transition-colors" title="Elimina">
                                <IconTrash width={20} height={20} />
                            </button>
                            <div className="w-px h-6 bg-neutral-300 dark:bg-white/10 mx-2"></div>
                            <button onClick={onClose} className="p-2 hover:bg-neutral-100 dark:hover:bg-white/10 rounded-full transition-colors"><IconClose /></button>
                        </div>
                    </div>

                    {/* Scrollable Content */}
                    <div className="flex-1 overflow-y-auto p-6 space-y-6">
                        
                        {/* Visibility Status */}
                        <div className="bg-white dark:bg-neutral-800/50 p-4 rounded-xl border border-neutral-200 dark:border-white/5 flex justify-between items-center">
                            <div className="flex flex-col">
                                <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-1">Stato Pubblicazione</span>
                                <span className={`text-sm font-bold ${editingPhoto.isVisible !== false ? 'text-green-600 dark:text-green-400' : 'text-red-500'}`}>
                                    {editingPhoto.isVisible !== false ? 'Visibile nella galleria pubblica.' : 'Nascosto (Solo Admin).'}
                                </span>
                            </div>
                            <button 
                                onClick={() => setEditingPhoto(prev => prev ? { ...prev, isVisible: prev.isVisible === false ? true : false } : null)}
                                className={`px-4 py-2 rounded-lg font-bold text-xs flex items-center gap-2 transition-colors ${editingPhoto.isVisible !== false ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-600 dark:text-neutral-300'}`}
                            >
                                {editingPhoto.isVisible !== false ? <><IconEye width={14} /> PUBBLICATA</> : <><IconEyeOff width={14} /> NASCOSTA</>}
                            </button>
                        </div>

                        {/* Title & Technical Info */}
                        <div>
                            <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Titolo</label>
                            <input 
                                type="text" 
                                value={editingPhoto.title}
                                onChange={(e) => setEditingPhoto(prev => prev ? { ...prev, title: e.target.value } : null)}
                                className="w-full glass-input px-4 py-3 rounded-xl font-bold text-lg"
                            />
                            {/* METADATA DISPLAY */}
                            <div className="mt-2 text-[10px] text-neutral-500 font-mono flex flex-col gap-0.5 ml-1">
                                <p>nome originale: <span className="text-neutral-700 dark:text-neutral-300">{editingPhoto.originalFilename || 'N/A'}</span></p>
                                <p>
                                    dimensione: <span className="text-neutral-700 dark:text-neutral-300">{editingPhoto.width || '?'} x {editingPhoto.height || '?'}</span> 
                                    <span className="mx-2">•</span> 
                                    peso: <span className="text-neutral-700 dark:text-neutral-300">{editingPhoto.sizeInBytes ? formatBytes(editingPhoto.sizeInBytes) : 'N/A'}</span>
                                </p>
                            </div>
                        </div>

                        {/* Tags */}
                        <div>
                            <div className="flex justify-between items-center mb-2">
                                <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider">Tags & Categorie</label>
                                <button onClick={handleGenerateDateTag} className="text-[10px] bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-2 py-1 rounded hover:bg-blue-200 font-bold flex items-center gap-1">
                                    <IconPlus width={10} height={10} /> Genera Tag Data
                                </button>
                            </div>
                            <TagInput 
                                tags={editingPhoto.tags}
                                onChange={(tags) => setEditingPhoto(prev => prev ? { ...prev, tags } : null)}
                                suggestions={allAvailableTags}
                            />
                            <p className="text-[10px] text-neutral-400 mt-2">Premi Invio per confermare. I tag sono usati per il motore di ricerca.</p>
                        </div>

                        {/* Description */}
                        <div>
                            <div className="flex justify-between items-center mb-2">
                                <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider">Descrizione / Commento</label>
                                <button onClick={handleAiDescription} disabled={isGeneratingDescription} className="text-[10px] font-bold text-purple-500 hover:text-purple-600 flex items-center gap-1">
                                    {isGeneratingDescription ? 'Generazione...' : <><IconMagic width={12} /> Genera con AI</>}
                                </button>
                            </div>
                            <textarea 
                                value={editingPhoto.description || ''}
                                onChange={(e) => setEditingPhoto(prev => prev ? { ...prev, description: e.target.value } : null)}
                                className="w-full glass-input px-4 py-3 rounded-xl resize-none h-24 text-sm"
                                placeholder="Aggiungi una descrizione..."
                            />
                        </div>

                        {/* Order & Dates */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Posizione (Order)</label>
                                <input 
                                    type="number" 
                                    value={editingPhoto.order || 0}
                                    onChange={(e) => setEditingPhoto(prev => prev ? { ...prev, order: parseInt(e.target.value) } : null)}
                                    className="w-full glass-input px-4 py-3 rounded-xl font-mono text-sm font-bold"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">Pubblicazione</label>
                                <div className="relative">
                                    <input 
                                        type="datetime-local" 
                                        value={safeIsoDate(editingPhoto.date)}
                                        onChange={(e) => {
                                            const d = new Date(e.target.value);
                                            if(!isNaN(d.getTime())) setEditingPhoto(prev => prev ? { ...prev, date: d.toISOString() } : null);
                                        }}
                                        className="w-full glass-input px-4 py-3 pl-10 rounded-xl text-sm font-mono"
                                    />
                                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"><IconCalendar width={14} /></div>
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-blue-500 uppercase tracking-wider mb-2">Data Scatto (Reale)</label>
                                <div className="relative">
                                    <input 
                                        type="datetime-local" 
                                        value={safeIsoDate(editingPhoto.shootDate)}
                                        onChange={(e) => {
                                            const d = new Date(e.target.value);
                                            if(!isNaN(d.getTime())) setEditingPhoto(prev => prev ? { ...prev, shootDate: d.toISOString() } : null);
                                        }}
                                        className="w-full glass-input px-4 py-3 pl-10 rounded-xl text-sm font-mono border-blue-500/20 bg-blue-500/5 focus:border-blue-500"
                                    />
                                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-500 pointer-events-none"><IconCalendar width={14} /></div>
                                </div>
                            </div>
                        </div>

                        {/* GPS */}
                        <div className="bg-neutral-50 dark:bg-neutral-800/30 p-4 rounded-xl border border-neutral-200 dark:border-white/5">
                            <div className="flex justify-between items-center mb-3">
                                <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider flex items-center gap-2">
                                    <IconMap width={14} /> Coordinate GPS
                                </label>
                                {editingPhoto.gps && (
                                    <button onClick={() => setEditingPhoto(prev => prev ? { ...prev, gps: undefined } : null)} className="text-[10px] text-red-500 hover:underline font-bold">Rimuovi GPS</button>
                                )}
                            </div>
                            
                            <div className="flex gap-3 items-center">
                                <div className="flex-1 text-sm font-mono bg-white dark:bg-black/20 px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-400">
                                    {editingPhoto.gps ? `${editingPhoto.gps.lat.toFixed(6)}, ${editingPhoto.gps.lng.toFixed(6)}` : 'Nessuna posizione'}
                                </div>
                                <button onClick={() => setShowMapPicker(true)} className="px-4 py-2 bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 dark:hover:bg-neutral-600 rounded-lg text-xs font-bold transition-colors">
                                    {editingPhoto.gps ? 'Modifica' : 'Imposta'}
                                </button>
                            </div>
                        </div>

                    </div>

                    {/* Footer Actions */}
                    <div className="p-6 border-t border-neutral-200 dark:border-white/10 bg-white dark:bg-[#1c1c1e] flex justify-end gap-4">
                        <button onClick={onClose} className="px-6 py-3 font-bold text-neutral-500 hover:text-black dark:hover:text-white transition-colors">Annulla</button>
                        <button onClick={handleSave} className="px-8 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-full font-bold shadow-lg shadow-blue-600/30 hover:scale-105 transition-all flex items-center gap-2">
                            <IconCheck width={18} height={18} /> Salva Modifiche
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};