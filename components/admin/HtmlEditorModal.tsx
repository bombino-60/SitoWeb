import React, { useState, useEffect } from 'react';
import { IconClose, IconSave, IconToggleRight, IconToggleLeft } from '../Icons';

interface HtmlEditorModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialText: string;
    initialFlag: boolean;
    onSave: (text: string, isTextOnly: boolean) => void;
}

export const HtmlEditorModal: React.FC<HtmlEditorModalProps> = ({ 
    isOpen, 
    onClose, 
    initialText, 
    initialFlag, 
    onSave 
}) => {
    const [htmlContent, setHtmlContent] = useState('');
    const [isTextOnly, setIsTextOnly] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setHtmlContent(initialText || '');
            setIsTextOnly(initialFlag || false);
        }
    }, [isOpen, initialText, initialFlag]);

    if (!isOpen) return null;

    const handleSave = () => {
        onSave(htmlContent, isTextOnly);
        onClose();
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-fade-in">
            <div className="bg-white dark:bg-[#1c1c1e] w-full max-w-5xl h-[85vh] rounded-3xl shadow-2xl flex flex-col border border-neutral-200 dark:border-white/10 overflow-hidden">
                
                {/* Header */}
                <div className="p-4 border-b border-neutral-200 dark:border-white/10 flex justify-between items-center bg-neutral-50 dark:bg-neutral-900">
                    <h3 className="text-xl font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                        Editor Contenuto HTML
                    </h3>
                    <div className="flex gap-4 items-center">
                        <div 
                            className="flex items-center gap-2 cursor-pointer select-none bg-neutral-200 dark:bg-black/40 px-3 py-1.5 rounded-full"
                            onClick={() => setIsTextOnly(!isTextOnly)}
                        >
                            <span className={`text-xs font-bold uppercase tracking-wide transition-colors ${isTextOnly ? 'text-green-600 dark:text-green-400' : 'text-neutral-500'}`}>
                                Mostra Testo al posto della Foto
                            </span>
                            <div className={`text-xl transition-colors ${isTextOnly ? 'text-green-500' : 'text-neutral-400'}`}>
                                {isTextOnly ? <IconToggleRight /> : <IconToggleLeft />}
                            </div>
                        </div>
                        <button onClick={onClose} className="p-2 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-full transition-colors"><IconClose /></button>
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
                    {/* Input Area */}
                    <div className="flex-1 flex flex-col p-4 border-r border-neutral-200 dark:border-white/5">
                        <label className="text-xs font-bold text-neutral-500 mb-2 uppercase">Codice HTML</label>
                        <textarea
                            value={htmlContent}
                            onChange={(e) => setHtmlContent(e.target.value)}
                            className="flex-1 w-full bg-neutral-50 dark:bg-black/30 p-4 rounded-xl font-mono text-sm border border-neutral-200 dark:border-neutral-800 outline-none resize-none focus:border-blue-500 transition-colors"
                            placeholder="<h1>Titolo</h1><p>Inserisci qui il tuo testo...</p>"
                        />
                        <p className="text-[10px] text-neutral-400 mt-2">
                            Suggerimento: Puoi usare classi TailwindCSS (es. <code>text-3xl font-bold text-blue-500</code>).
                        </p>
                    </div>

                    {/* Preview Area */}
                    <div className="flex-1 flex flex-col p-4 bg-neutral-100 dark:bg-black/50">
                        <label className="text-xs font-bold text-neutral-500 mb-2 uppercase">Anteprima Live</label>
                        <div className="flex-1 w-full bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-white/5 overflow-y-auto p-8 shadow-inner">
                            <div 
                                className="prose dark:prose-invert max-w-none"
                                dangerouslySetInnerHTML={{ __html: htmlContent }} 
                            />
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-neutral-200 dark:border-white/10 bg-white dark:bg-neutral-900 flex justify-end gap-3">
                    <button onClick={onClose} className="px-6 py-2 text-neutral-500 font-bold hover:text-black dark:hover:text-white transition-colors">Annulla</button>
                    <button onClick={handleSave} className="px-8 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-full font-bold shadow-lg shadow-blue-600/20 transition-all flex items-center gap-2">
                        <IconSave /> Salva Contenuto
                    </button>
                </div>
            </div>
        </div>
    );
};