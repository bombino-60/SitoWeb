
// Lista svuotata: nessun tag di default.
const RAW_ALLOWED_TAGS: string[] = [];

// Map per lookup veloce case-insensitive: "auto" -> "Auto"
const ALLOWED_TAGS_MAP = new Map<string, string>();

const initMap = () => {
    RAW_ALLOWED_TAGS.forEach(tag => {
        ALLOWED_TAGS_MAP.set(tag.toLowerCase(), tag);
    });
};
initMap();

// Regole di pulizia gerarchica centralizzate
// Se esiste "specific", rimuovi "generic"
const HIERARCHY_CLEANUP = [
    { specific: "Occhiali da sole", generic: "Occhiali" },
    { specific: "Bambino", generic: "Persona" },
    { specific: "Bambini", generic: "Persone" },
    { specific: "Bambino", generic: "Persone" },
    { specific: "Uomo", generic: "Persona" },
    { specific: "Donna", generic: "Persona" },
    { specific: "Sposa", generic: "Persona" },
    { specific: "Foresta", generic: "Albero" },
    { specific: "Spiaggia", generic: "Natura" },
    { specific: "Soleggiato", generic: "Luce" },
    { specific: "Auto", generic: "Veicolo" },
    { specific: "Autobus", generic: "Veicolo" },
    { specific: "Bicicletta", generic: "Veicolo" },
    { specific: "Treno", generic: "Veicolo" },
    { specific: "Fiore", generic: "Natura" },
    { specific: "Fiore", generic: "Piante" },
    { specific: "Albero", generic: "Piante" },
    { specific: "Grattacielo", generic: "Edificio" },
    { specific: "Casa", generic: "Edificio" }
];

export const TagUtils = {
    getAllowedTagsString: () => Array.from(ALLOWED_TAGS_MAP.values()).join(", "),

    getAllAllowedTags: () => Array.from(ALLOWED_TAGS_MAP.values()),

    addDynamicTag: (tag: string) => {
        if (!tag) return;
        const normalized = tag.trim();
        const lower = normalized.toLowerCase();
        // Changed: Only set if not already present to preserve existing casing.
        // This prevents overwriting "Mexico" with "mexico".
        if (!ALLOWED_TAGS_MAP.has(lower)) {
            ALLOWED_TAGS_MAP.set(lower, normalized);
        }
    },

    removeTag: (tag: string) => {
        if (!tag) return;
        const lower = tag.trim().toLowerCase();
        ALLOWED_TAGS_MAP.delete(lower);
    },

    // Cerca se esiste un tag (case-insensitive) e restituisce la versione salvata, altrimenti null
    findCanonicalTag: (tag: string): string | null => {
        const lower = tag.trim().toLowerCase();
        if (ALLOWED_TAGS_MAP.has(lower)) {
            return ALLOWED_TAGS_MAP.get(lower) || null;
        }
        return null;
    },

    validateAndNormalizeTags: (inputTags: string[]): string[] => {
        const validTags = new Set<string>();
        inputTags.forEach(tag => {
            if (!tag) return;
            const lower = tag.trim().toLowerCase();
            // Accetta qualsiasi tag se la mappa è vuota (primo avvio) o se presente nella mappa dinamica
            if (ALLOWED_TAGS_MAP.has(lower)) {
                validTags.add(ALLOWED_TAGS_MAP.get(lower)!);
            } else {
                // Se il tag non esiste nella mappa, lo aggiungiamo dinamicamente (per permettere nuovi tag)
                validTags.add(tag.trim());
                ALLOWED_TAGS_MAP.set(lower, tag.trim());
            }
        });
        return Array.from(validTags);
    },

    /**
     * Pulisce i tag ridondanti e limita il numero.
     * Es: Se c'è "Occhiali da sole", rimuove "Occhiali".
     * Taglia l'array al limite specificato.
     */
    cleanAndLimitTags: (tags: string[], limit: number = 10): string[] => {
        let uniqueTags = Array.from(new Set(tags)); // Rimuove duplicati esatti

        // Pulizia gerarchica (Anti-Ridondanza)
        HIERARCHY_CLEANUP.forEach(rule => {
            // Se la lista contiene il termine specifico, rimuovi quello generico
            // Controllo case-insensitive per sicurezza
            const hasSpecific = uniqueTags.some(t => t.toLowerCase() === rule.specific.toLowerCase());
            if (hasSpecific) {
                uniqueTags = uniqueTags.filter(t => t.toLowerCase() !== rule.generic.toLowerCase());
            }
        });

        // Taglio finale
        return uniqueTags.slice(0, limit);
    },

    // Genera una stringa "DD Mese YYYY" da una data ISO
    generateDateTag: (dateIsoString: string): string | null => {
        if (!dateIsoString) return null;
        const d = new Date(dateIsoString);
        if (isNaN(d.getTime())) return null;

        const italianMonths = [
            'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 
            'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'
        ];

        const day = String(d.getDate()).padStart(2, '0');
        const month = italianMonths[d.getMonth()];
        const year = d.getFullYear();
        
        return `${day} ${month} ${year}`;
    }
};
