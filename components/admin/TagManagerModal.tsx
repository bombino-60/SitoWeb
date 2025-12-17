import React, { useState, useMemo, useEffect } from 'react';
import { TagMeta } from '../../types';
import { IconClose, IconList, IconCheck, IconEdit, IconTrash, IconPlus } from '../Icons';

interface TagManagerModalProps {
    isOpen: boolean;
    onClose: () => void;
    tags: TagMeta[];
    onRename: (oldTag: string, newTag: string) => Promise<void>;
    onDeleteTag: (tag: string) => Promise<void>;
    onDeletePhotos: (tag: string) => Promise<void>;
    onAddTag: (tag: string) => Promise<void>;
}

export const TagManagerModal: React.FC<TagManagerModalProps> = ({ isOpen, onClose, tags, onRename, onDeleteTag, onDeletePhotos, onAddTag }) => {
    const [search, setSearch] = useState('');
    const [sort, setSort] = useState<'alpha' | 'count'>('count');
    const [filter, setFilter] = useState<'all' | 'used'>('all');
    const [editingTagId, setEditingTagId] = useState<string | null>(null);
    const [editValue, setEditValue] = useState('');
    const [newTag, setNewTag] = useState('');

    useEffect(() => {
        if (isOpen) {
            setSearch('');
            setSort('count');
            setFilter('all');
            setEditingTagId(null);
            setNewTag('');
        }
    }, [isOpen]);

    const filteredTags = useMemo(() => {
        let result = [...tags];
        if (search) {
            const lowerSearch = search.toLowerCase();
            result = result.filter(t => t.id.toLowerCase().includes(lowerSearch));
        }
        if (filter === 'used') {
            result = result.filter(t => t.count > 0);
        }
        result.sort((a, b) => {
            if (sort === 'alpha') {
                return a.id.localeCompare(b.id, undefined, { sensitivity: 'base' });
            } else {
                if (a.count > 0 && b.count === 0) return -1;
                if (a.count === 0 && b.count > 0) return 1;
                return b.count - a.count;
            }
        });
        return result;
    }, [tags, search, sort, filter]);

    const startEditing = (tag: string) => {
        setEditingTagId(tag);
        setEditValue(tag);
    };

    const saveEditing = async () => {
        if (editingTagId && editValue && editValue !== editingTagId) {
            await onRename(editingTagId, editValue);
        }
        setEditingTagId(null);
    };

    const handleAddTag = async () => {
        if (!newTag.trim()) return;
        await onAddTag(newTag.trim());
        setNewTag('');
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-fade-in">
            <div className="bg-white dark:bg-[#1c1c1e] w-full max-w-4xl h-[85vh] rounded-3xl shadow-2xl flex flex-col border border-neutral-200 dark:border-white/10 overflow-hidden">
                <div className="p-6 border-b border-neutral-200 dark:border-white/10 flex flex-col gap-4 bg-neutral-50 dark:bg-neutral-900">
                    <div className="flex justify-between items-center">
                        <h3 className="text-xl font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                            <IconList /> Gestione Tag
                            <span className="text-sm font-normal text-neutral-500 bg-neutral-200 dark:bg-white/10 px-2 py-1 rounded-full">{filteredTags.length}</span>
                        </h3>
                        <button onClick={onClose} className="p-2 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-full transition-colors"><IconClose /></button>
                    </div>
                    
                    {/* Add Tag Section */}
                    <div className="flex flex-col md:flex-row gap-3 pt-2">
                         <div className="flex-1 flex items-center gap-2">
                             <input 
                                 type="text" 
                                 value={newTag}
                                 onChange={(e) => setNewTag(e.target.value)}
                                 placeholder="Nuovo tag da aggiungere..."
                                 className="flex-1 glass-input px-4 py-2 rounded-xl text-sm"
                                 onKeyDown={(e) => e.key === 'Enter' && handleAddTag()}
                             />
                             <button onClick={handleAddTag} className="px-4 py-2 bg-blue-600 text-white rounded-xl font-bold flex items-center gap-2 hover:bg-blue-500 shadow-lg shadow-blue-600/20 transition-all">
                                 <IconPlus width={16} height={16} /> Aggiungi
                             </button>
                         </div>
                    </div>

                    <div className="flex flex-col md:flex-row gap-3 pt-4 border-t border-neutral-200 dark:border-white/5">
                        <input 
                            type="text" 
                            placeholder="Cerca tag..." 
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="flex-1 glass-input px-4 py-2 rounded-xl text-sm"
                        />
                        <div className="flex gap-1 bg-neutral-200 dark:bg-white/5 p-1 rounded-xl shrink-0">
                            <button onClick={() => setSort('alpha')} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${sort === 'alpha' ? 'bg-white dark:bg-neutral-700 shadow' : 'text-neutral-500'}`}>A-Z</button>
                            <button onClick={() => setSort('count')} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${sort === 'count' ? 'bg-white dark:bg-neutral-700 shadow' : 'text-neutral-500'}`}>Frequenza</button>
                        </div>
                        <div className="flex gap-1 bg-neutral-200 dark:bg-white/5 p-1 rounded-xl shrink-0">
                            <button onClick={() => setFilter('all')} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${filter === 'all' ? 'bg-white dark:bg-neutral-700 shadow' : 'text-neutral-500'}`}>Tutti</button>
                            <button onClick={() => setFilter('used')} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${filter === 'used' ? 'bg-white dark:bg-neutral-700 shadow' : 'text-neutral-500'}`}>Solo Usati</button>
                        </div>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 bg-neutral-100 dark:bg-black/20">
                    <div className="grid grid-cols-1 gap-2">
                        {filteredTags.map(tag => (
                            <div key={tag.id} className="flex items-center justify-between bg-white dark:bg-neutral-800/50 p-3 rounded-xl border border-transparent hover:border-neutral-200 dark:hover:border-white/10 transition-colors group">
                                {editingTagId === tag.id ? (
                                    <div className="flex-1 flex items-center gap-2 mr-4">
                                        <input 
                                            type="text" 
                                            value={editValue}
                                            onChange={(e) => setEditValue(e.target.value)}
                                            className="flex-1 glass-input px-3 py-1.5 rounded-lg text-sm bg-white dark:bg-black/40"
                                            autoFocus
                                            onKeyDown={(e) => e.key === 'Enter' && saveEditing()}
                                        />
                                        <button onClick={saveEditing} className="p-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-500"><IconCheck width={14} height={14}/></button>
                                        <button onClick={() => setEditingTagId(null)} className="p-1.5 bg-neutral-200 dark:bg-white/10 text-neutral-500 rounded-lg hover:text-black"><IconClose width={14} height={14}/></button>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-3 flex-1 truncate mr-4">
                                        <span className="font-medium text-sm text-neutral-800 dark:text-neutral-200 truncate" title={tag.id}>{tag.id}</span>
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${tag.count > 0 ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400' : 'bg-neutral-200 dark:bg-white/5 text-neutral-400'}`}>
                                            {tag.count}
                                        </span>
                                    </div>
                                )}

                                <div className="flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                                    <button onClick={() => startEditing(tag.id)} className="p-2 text-neutral-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors" title="Rinomina Tag"><IconEdit width={16} height={16} /></button>
                                    <button onClick={() => onDeleteTag(tag.id)} className="p-2 text-neutral-400 hover:text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-900/20 rounded-lg transition-colors" title="Rimuovi tag dalle foto"><IconTrash width={16} height={16} /></button>
                                    <button onClick={() => onDeletePhotos(tag.id)} className="p-2 text-neutral-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors" title="Elimina foto con questo tag"><IconClose width={16} height={16} /></button>
                                </div>
                            </div>
                        ))}
                        {filteredTags.length === 0 && (
                            <div className="text-center py-12 text-neutral-400">Nessun tag trovato.</div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};