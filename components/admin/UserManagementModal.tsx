import React, { useState, useEffect } from 'react';
import { AllowedUser } from '../../types';
import { StorageService } from '../../services/storageService';
import { IconClose, IconPlus, IconTrash, IconEdit, IconCheck, IconRefresh } from '../Icons';
import { useAuth } from '../../context/AuthContext';

interface UserManagementModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export const UserManagementModal: React.FC<UserManagementModalProps> = ({ isOpen, onClose }) => {
    const { sendResetEmail } = useAuth();
    const [users, setUsers] = useState<AllowedUser[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    // Add/Edit Form State
    const [isEditing, setIsEditing] = useState<string | null>(null); // ID of user being edited
    const [formEmail, setFormEmail] = useState('');
    const [formUsername, setFormUsername] = useState('');
    const [formPassword, setFormPassword] = useState(''); // Only for new users or reset
    const [isAdding, setIsAdding] = useState(false);

    useEffect(() => {
        if (isOpen) {
            loadUsers();
            resetForm();
        }
    }, [isOpen]);

    const loadUsers = async () => {
        setLoading(true);
        try {
            const list = await StorageService.getUsers();
            setUsers(list);
        } catch (e) {
            setError("Impossibile caricare gli utenti.");
        } finally {
            setLoading(false);
        }
    };

    const resetForm = () => {
        setFormEmail('');
        setFormUsername('');
        setFormPassword('');
        setIsEditing(null);
        setIsAdding(false);
        setError('');
        setSuccessMsg('');
    };

    const handleStartAdd = () => {
        resetForm();
        setIsAdding(true);
    };

    const handleStartEdit = (user: AllowedUser) => {
        resetForm();
        setIsEditing(user.id);
        setFormEmail(user.email);
        setFormUsername(user.username);
        // Password fields stays empty, we don't show current password
    };

    const handleSave = async () => {
        if (!formEmail) {
            setError("L'email è obbligatoria.");
            return;
        }

        setLoading(true);
        setError('');
        setSuccessMsg('');

        try {
            if (isAdding) {
                if (!formPassword || formPassword.length < 6) {
                    throw new Error("La password deve essere di almeno 6 caratteri.");
                }
                // Create user in DB with temp password for first login bootstrap
                await StorageService.addUser(formEmail, formUsername || formEmail.split('@')[0], formPassword);
                setSuccessMsg("Utente aggiunto. Potrà accedere con la password impostata.");
            } else if (isEditing) {
                const updates: any = { username: formUsername };
                
                if (formPassword) {
                    updates.tempPassword = formPassword;
                    updates.mustChangePassword = true;
                    setSuccessMsg("Password temporanea impostata. L'utente dovrà usarla al prossimo accesso (se il bootstrap è attivo).");
                }
                
                await StorageService.updateUser(isEditing, updates);
                if (!formPassword) setSuccessMsg("Dati utente aggiornati.");
            }
            
            await loadUsers();
            if (!isEditing || !formPassword) { 
                 if (!formPassword) setIsAdding(false);
                 if (!formPassword) setIsEditing(null);
            }
            if (isAdding) setIsAdding(false); // Close form after add
            if (isEditing && !formPassword) setIsEditing(null);

        } catch (e: any) {
            setError(e.message || "Errore durante il salvataggio.");
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Sei sicuro di voler rimuovere questo utente? Non potrà più accedere.")) return;
        
        setLoading(true);
        try {
            await StorageService.deleteUser(id);
            await loadUsers();
            setSuccessMsg("Utente rimosso.");
        } catch (e) {
            setError("Errore durante l'eliminazione.");
        } finally {
            setLoading(false);
        }
    };

    const handleSendReset = async (email: string) => {
        try {
            await sendResetEmail(email);
            setSuccessMsg(`Email di reset inviata a ${email}`);
        } catch (e: any) {
            setError("Impossibile inviare email: " + e.message);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in">
            <div className="bg-white dark:bg-[#1c1c1e] w-full max-w-4xl h-[85vh] rounded-3xl shadow-2xl flex flex-col border border-neutral-200 dark:border-white/10 overflow-hidden">
                
                {/* Header */}
                <div className="p-6 border-b border-neutral-200 dark:border-white/10 flex justify-between items-center bg-neutral-50 dark:bg-neutral-900">
                    <div>
                        <h3 className="text-xl font-bold text-neutral-900 dark:text-white">Gestione Utenti</h3>
                        <p className="text-sm text-neutral-500">Gestisci chi può accedere al Backoffice.</p>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-neutral-200 dark:hover:bg-white/10 rounded-full transition-colors"><IconClose /></button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 bg-neutral-100 dark:bg-black/20">
                    
                    {error && <div className="mb-4 p-3 bg-red-100 text-red-600 rounded-xl text-sm font-bold">{error}</div>}
                    {successMsg && <div className="mb-4 p-3 bg-green-100 text-green-600 rounded-xl text-sm font-bold">{successMsg}</div>}

                    {/* Toolbar */}
                    {!isAdding && !isEditing && (
                        <div className="flex justify-end mb-6">
                            <button onClick={handleStartAdd} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-blue-600/20 transition-all">
                                <IconPlus width={16} height={16} /> Aggiungi Utente
                            </button>
                        </div>
                    )}

                    {/* Add/Edit Form */}
                    {(isAdding || isEditing) && (
                        <div className="bg-white dark:bg-neutral-800 p-6 rounded-2xl shadow-sm border border-neutral-200 dark:border-white/5 mb-6 animate-fade-in">
                            <h4 className="font-bold text-lg mb-4">{isAdding ? 'Nuovo Utente' : 'Modifica Utente'}</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                                <div>
                                    <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-1">Email (Login)</label>
                                    <input 
                                        type="email" 
                                        value={formEmail}
                                        onChange={(e) => setFormEmail(e.target.value)}
                                        className="w-full glass-input px-4 py-2 rounded-xl"
                                        disabled={!!isEditing} 
                                    />
                                    {isEditing && <p className="text-[10px] text-neutral-400 mt-1">L'email non può essere modificata. Crea un nuovo utente se necessario.</p>}
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-1">Nome Utente</label>
                                    <input 
                                        type="text" 
                                        value={formUsername}
                                        onChange={(e) => setFormUsername(e.target.value)}
                                        className="w-full glass-input px-4 py-2 rounded-xl"
                                    />
                                </div>
                                <div className="md:col-span-2">
                                    <label className="block text-xs font-bold text-neutral-500 uppercase tracking-wider mb-1">
                                        {isAdding ? 'Password Iniziale' : 'Imposta Nuova Password (Opzionale)'}
                                    </label>
                                    <input 
                                        type="text" 
                                        value={formPassword}
                                        onChange={(e) => setFormPassword(e.target.value)}
                                        className="w-full glass-input px-4 py-2 rounded-xl font-mono"
                                        placeholder={isAdding ? "Minimo 6 caratteri" : "Lascia vuoto per non cambiare"}
                                    />
                                    <p className="text-[10px] text-neutral-400 mt-1">
                                        {isAdding 
                                            ? "L'utente dovrà usare questa password per il primo accesso, poi verrà chiesto di cambiarla."
                                            : "Se inserisci una password qui, verrà impostata come 'temporanea'. L'utente dovrà usarla al prossimo login."}
                                    </p>
                                </div>
                            </div>
                            <div className="flex justify-end gap-3">
                                <button onClick={resetForm} className="px-4 py-2 text-neutral-500 font-bold hover:text-black dark:hover:text-white">Annulla</button>
                                <button onClick={handleSave} disabled={loading} className="px-6 py-2 bg-blue-600 text-white rounded-xl font-bold shadow-md hover:bg-blue-500 disabled:opacity-50">
                                    {loading ? 'Salvataggio...' : 'Salva'}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Users List */}
                    <div className="space-y-2">
                        {users.map(user => (
                            <div key={user.id} className="bg-white dark:bg-neutral-800 p-4 rounded-xl flex flex-col md:flex-row items-center justify-between gap-4 border border-neutral-200 dark:border-white/5">
                                <div className="flex-1 w-full">
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-neutral-900 dark:text-white">{user.username}</span>
                                        <span className="text-xs bg-neutral-200 dark:bg-white/10 px-2 py-0.5 rounded-full text-neutral-600 dark:text-neutral-400">{user.role}</span>
                                    </div>
                                    <div className="text-sm text-neutral-500 dark:text-neutral-400">{user.email}</div>
                                    <div className="text-xs text-neutral-400 mt-1 font-mono tracking-widest">******</div>
                                </div>
                                
                                <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                                    <button 
                                        onClick={() => handleSendReset(user.email)} 
                                        className="p-2 text-neutral-500 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors text-xs font-bold flex items-center gap-1"
                                        title="Invia email per reset password"
                                    >
                                        <IconRefresh width={14} height={14} /> Reset Pwd
                                    </button>
                                    <button 
                                        onClick={() => handleStartEdit(user)} 
                                        className="p-2 text-neutral-500 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                                        title="Modifica"
                                    >
                                        <IconEdit width={16} height={16} />
                                    </button>
                                    <button 
                                        onClick={() => handleDelete(user.id)} 
                                        className="p-2 text-neutral-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                                        title="Elimina"
                                    >
                                        <IconTrash width={16} height={16} />
                                    </button>
                                </div>
                            </div>
                        ))}
                        {users.length === 0 && !loading && (
                            <div className="text-center py-10 text-neutral-400">Nessun utente trovato.</div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};