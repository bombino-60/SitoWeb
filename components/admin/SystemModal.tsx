import React from 'react';
import { IconClose, IconActivity } from '../Icons';

interface SystemModalProps {
    isOpen: boolean;
    type: 'alert' | 'confirm';
    title: string;
    message: string;
    onClose: () => void;
    onConfirm?: () => void;
}

export const SystemModal: React.FC<SystemModalProps> = ({ isOpen, type, title, message, onClose, onConfirm }) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-md p-6 animate-fade-in">
            <div className="bg-white dark:bg-[#1c1c1e] rounded-3xl shadow-2xl max-w-md w-full p-8 border border-neutral-200 dark:border-white/10 flex flex-col items-center text-center">
                <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-6 ${type === 'alert' ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400' : 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400'}`}>
                    {type === 'alert' ? <IconClose width={32} height={32} /> : <IconActivity />} 
                </div>
                <h3 className="text-2xl font-bold text-neutral-900 dark:text-white mb-3">{title}</h3>
                <p className="text-neutral-500 dark:text-neutral-400 mb-8 whitespace-pre-line">{message}</p>
                
                <div className="flex gap-4 w-full">
                    {type === 'confirm' && (
                        <button 
                            onClick={onClose} 
                            className="flex-1 py-3 text-neutral-500 hover:text-black dark:hover:text-white font-medium bg-neutral-100 dark:bg-neutral-800 rounded-full transition-colors"
                        >
                            Annulla
                        </button>
                    )}
                    <button 
                        onClick={() => {
                            if (onConfirm) onConfirm();
                            onClose();
                        }} 
                        className={`flex-1 py-3 text-white rounded-full font-bold shadow-lg transition-all hover:scale-105 ${type === 'alert' ? 'bg-red-600 hover:bg-red-500 shadow-red-600/30' : 'bg-blue-600 hover:bg-blue-500 shadow-blue-600/30'}`}
                    >
                        {type === 'confirm' ? 'Conferma' : 'OK'}
                    </button>
                </div>
            </div>
        </div>
    );
};