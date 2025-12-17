import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { FilterLogic, SavedFilter } from '../types';
import { IconSave, IconTrash, IconCheck, IconFilterOff } from './Icons';

interface AdvancedFilterProps {
  onFilterChange: (tags: string[], logic: FilterLogic) => void;
  activeTags: string[];
  activeLogic: FilterLogic;
  onClose: () => void;
}

export const AdvancedFilter: React.FC<AdvancedFilterProps> = ({ 
  onFilterChange, 
  activeTags, 
  activeLogic, 
  onClose 
}) => {
  const { photos, savedFilters, addSavedFilter, removeSavedFilter } = useApp();
  const [selectedTags, setSelectedTags] = useState<string[]>(activeTags);
  const [logic, setLogic] = useState<FilterLogic>(activeLogic);
  const [filterName, setFilterName] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Derive all unique tags from current photos in DB
  const allAvailableTags = useMemo(() => {
    const tags = new Set<string>();
    photos.forEach(p => p.tags.forEach(t => tags.add(t)));
    return Array.from(tags).sort();
  }, [photos]);

  useEffect(() => {
      onFilterChange(selectedTags, logic);
  }, [selectedTags, logic, onFilterChange]);

  const toggleTag = (tag: string) => {
    setSelectedTags(prev => 
      prev.includes(tag) 
        ? prev.filter(t => t !== tag) 
        : [...prev, tag]
    );
  };

  const handleSaveFilter = async () => {
    if (!filterName.trim() || selectedTags.length === 0) return;
    
    const newFilter: SavedFilter = {
      id: crypto.randomUUID(),
      name: filterName,
      tags: selectedTags,
      logic: logic
    };

    await addSavedFilter(newFilter);
    setFilterName('');
    setIsSaving(false);
  };

  const applySavedFilter = (saved: SavedFilter) => {
      setSelectedTags(saved.tags);
      setLogic(saved.logic);
  };

  const clearFilter = () => {
      setSelectedTags([]);
      setLogic('OR');
  };

  return (
    <div className="bg-neutral-100 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 shadow-2xl p-6 animate-fade-in relative z-30">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row gap-8">
            
            {/* Left: Filter Controls */}
            <div className="flex-1">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-neutral-900 dark:text-white font-bold text-lg flex items-center gap-2">
                        Filtri Avanzati
                        {selectedTags.length > 0 && (
                            <button onClick={clearFilter} className="text-xs font-normal text-neutral-500 hover:text-red-500 dark:hover:text-red-400 flex items-center gap-1 transition-colors">
                                <IconFilterOff /> Pulisci
                            </button>
                        )}
                    </h3>
                    <div className="flex bg-neutral-200 dark:bg-neutral-800 rounded p-1">
                        <button 
                            onClick={() => setLogic('OR')}
                            className={`px-3 py-1 text-xs rounded transition-colors ${logic === 'OR' ? 'bg-white dark:bg-neutral-600 text-black dark:text-white shadow-sm' : 'text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white'}`}
                        >
                            Corrispondi ALMENO UNO (OR)
                        </button>
                        <button 
                            onClick={() => setLogic('AND')}
                            className={`px-3 py-1 text-xs rounded transition-colors ${logic === 'AND' ? 'bg-white dark:bg-neutral-600 text-black dark:text-white shadow-sm' : 'text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white'}`}
                        >
                            Corrispondi TUTTI (AND)
                        </button>
                    </div>
                </div>

                <div className="flex flex-wrap gap-2 mb-6 max-h-40 overflow-y-auto scrollbar-hide">
                    {allAvailableTags.map(tag => (
                        <button
                            key={tag}
                            onClick={() => toggleTag(tag)}
                            className={`px-3 py-1.5 rounded-full text-xs transition-all border ${
                                selectedTags.includes(tag)
                                    ? 'bg-neutral-900 dark:bg-white text-white dark:text-black border-neutral-900 dark:border-white font-medium'
                                    : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border-neutral-300 dark:border-neutral-700 hover:border-neutral-500'
                            }`}
                        >
                            {tag}
                        </button>
                    ))}
                </div>

                {/* Save Current Filter UI */}
                {selectedTags.length > 0 && (
                    <div className="flex items-center gap-2 border-t border-neutral-200 dark:border-neutral-800 pt-4">
                         {!isSaving ? (
                             <button onClick={() => setIsSaving(true)} className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-500 dark:hover:text-blue-300 flex items-center gap-1">
                                 <IconSave /> Salva questa configurazione
                             </button>
                         ) : (
                             <div className="flex items-center gap-2 w-full max-w-sm animate-fade-in">
                                 <input 
                                     type="text" 
                                     value={filterName}
                                     onChange={(e) => setFilterName(e.target.value)}
                                     placeholder="Nome Filtro (es. Urbano Scuro)"
                                     className="bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white text-xs px-3 py-1.5 rounded outline-none focus:border-blue-500 flex-1"
                                     autoFocus
                                 />
                                 <button onClick={handleSaveFilter} className="bg-blue-600 text-white p-1.5 rounded hover:bg-blue-500">
                                     <IconCheck />
                                 </button>
                                 <button onClick={() => setIsSaving(false)} className="text-neutral-500 hover:text-neutral-800 dark:hover:text-white text-xs px-2">
                                     Annulla
                                 </button>
                             </div>
                         )}
                    </div>
                )}
            </div>

            {/* Right: Saved Filters List */}
            <div className="w-full lg:w-72 border-t lg:border-t-0 lg:border-l border-neutral-200 dark:border-neutral-800 pt-6 lg:pt-0 lg:pl-8">
                <h4 className="text-sm font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-4">Filtri Salvati</h4>
                
                {savedFilters.length === 0 ? (
                    <p className="text-xs text-neutral-500 dark:text-neutral-600 italic">Nessun filtro salvato.</p>
                ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                        {savedFilters.map(filter => (
                            <div key={filter.id} className="group flex justify-between items-center bg-white dark:bg-neutral-800/50 hover:bg-neutral-100 dark:hover:bg-neutral-800 p-2 rounded transition-colors cursor-pointer border border-transparent hover:border-neutral-200 dark:hover:border-transparent" onClick={() => applySavedFilter(filter)}>
                                <div>
                                    <p className="text-sm text-neutral-800 dark:text-neutral-200 font-medium">{filter.name}</p>
                                    <p className="text-[10px] text-neutral-500">
                                        {filter.logic} • {filter.tags.length} tag
                                    </p>
                                </div>
                                <button 
                                    onClick={(e) => { e.stopPropagation(); removeSavedFilter(filter.id); }}
                                    className="text-neutral-400 hover:text-red-500 p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                                >
                                    <IconTrash />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    </div>
  );
};