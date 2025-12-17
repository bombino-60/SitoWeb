
// FILE NEUTRALIZZATO PER MIGRAZIONE SUPABASE
// Mantiene gli export per compatibilità ma non inizializza Firebase.

export const getActiveFirebaseConfig = () => ({});
export const isCustomConfigActive = () => false;

// Dummy exports to prevent crash on imports
export const db = null;
export const storage = null;
export const auth = null;
export const googleProvider = null;
export const analytics = null;

export const setAnalyticsConsent = (granted: boolean) => {
    console.log("Analytics consent (Stub):", granted);
};
