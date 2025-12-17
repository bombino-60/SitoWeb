
import React, { useState, useRef, useEffect } from 'react';
import { IconPlus, IconX } from './Icons';

interface TagInputProps {
  tags: string[];
  onChange: (tags: string[]) => void;
  suggestions: string[];
  placeholder?: string;
  direction?: 'up' | 'down'; // New prop to control drop direction
}

export const TagInput: React.FC<TagInputProps> = ({ tags, onChange, suggestions, placeholder = "Aggiungi tag...", direction = 'down' }) => {
  const [input, setInput] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Close suggestions when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredSuggestions = suggestions
    .filter(s => s.toLowerCase().includes(input.toLowerCase()) && !tags.includes(s));

  const addTag = (tag: string) => {
    const trimmed = tag.trim(); // Do NOT lowercase here, preserve case from suggestion
    // Check case-insensitive existence
    const exists = tags.some(t => t.toLowerCase() === trimmed.toLowerCase());
    
    if (trimmed && !exists) {
      onChange([...tags, trimmed]);
    }
    setInput('');
    setShowSuggestions(false);
  };

  const removeTag = (tagToRemove: string) => {
    onChange(tags.filter(t => t !== tagToRemove));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (input.trim()) {
          // If the input matches exactly (case-insensitive) a suggestion, use the suggestion's casing
          const match = suggestions.find(s => s.toLowerCase() === input.trim().toLowerCase());
          addTag(match || input.trim());
      }
    } else if (e.key === 'Backspace' && !input && tags.length > 0) {
      removeTag(tags[tags.length - 1]);
    }
  };

  // Logic: Show "Create tag" only if the input DOES NOT match an existing suggestion (case-insensitive)
  // This forces users to pick "Mare" if they typed "mare", instead of creating a duplicate "mare"
  const showCreateOption = input && 
    !filteredSuggestions.some(s => s.toLowerCase() === input.toLowerCase()) && 
    !tags.some(t => t.toLowerCase() === input.toLowerCase());

  return (
    <div className="w-full relative z-10" ref={wrapperRef}>
      <div className="flex flex-wrap gap-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded p-2 focus-within:border-blue-500 transition-colors">
        {tags.map(tag => (
          <span key={tag} className="flex items-center gap-1 bg-neutral-200 dark:bg-neutral-700 text-neutral-800 dark:text-neutral-200 text-xs px-2 py-1 rounded">
            {tag}
            <button 
                onClick={() => removeTag(tag)}
                className="hover:text-red-500 dark:hover:text-red-400 transition-colors"
            >
                <IconX />
            </button>
          </span>
        ))}
        
        <div className="flex-1 relative min-w-[100px]">
            <input
                type="text"
                value={input}
                onChange={(e) => {
                    setInput(e.target.value);
                    setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                onKeyDown={handleKeyDown}
                placeholder={tags.length === 0 ? placeholder : ""}
                className="w-full bg-transparent text-neutral-900 dark:text-white outline-none text-sm placeholder-neutral-500 dark:placeholder-neutral-600"
            />
        </div>
      </div>

      {/* Autocomplete Dropdown */}
      {showSuggestions && (input || filteredSuggestions.length > 0) && (
        <div className={`absolute left-0 w-full bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded shadow-2xl z-50 max-h-80 overflow-y-auto ${direction === 'up' ? 'bottom-full mb-1' : 'top-full mt-1'}`}>
            {filteredSuggestions.map(suggestion => (
                <button
                    key={suggestion}
                    onClick={() => addTag(suggestion)}
                    className="block w-full text-left px-3 py-2 text-sm text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700 hover:text-black dark:hover:text-white transition-colors"
                >
                    {suggestion}
                </button>
            ))}
            {showCreateOption && (
                <button
                    onClick={() => addTag(input)}
                    className="block w-full text-left px-3 py-2 text-sm text-blue-600 dark:text-blue-400 hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors border-t border-neutral-100 dark:border-white/5"
                >
                    Crea nuovo tag "<b>{input}</b>"
                </button>
            )}
        </div>
      )}
    </div>
  );
};
