
// Lista fornita dall'utente, pulita dagli asterischi e formattata
const RAW_ALLOWED_TAGS = [
  "2005", "2006", "2007", "2008", "2009", "2010", "2011", "2012", "2013", "2014", "2015", "2016", "2018", "2019", "2020",
  "Abbigliamento", "Abito", "acapulco", "agosto", "Albero", "alessandro moretti", "alicante", "All'aperto", "Altro",
  "Animale", "animali", "architettura", "Arte", "Artropode", "Attrezzatura fotografica", "Auto", "Autobus",
  "bambini", "Bambino", "bandiera", "Barca", "barcellona", "Barile", "Bevanda", "bicicletta", "bordoux", "Bottiglia",
  "Calcio", "Camera da letto", "Camera", "campeche", "cartelli", "casa", "Cascata", "Cavallo", "chicago", "cibo",
  "cielo", "Cioccolato", "Ciotola", "claudia", "claudio", "colori", "Comodino", "Computer", "Concerto", "Corno francese",
  "cuba", "da dietro", "deserto", "Dessert", "dettagli", "Dicembre", "Divano", "Edificio", "Elemento architettonico",
  "Evento naturale", "Evento", "Farfalla", "ferservizi", "Finestra", "finestre", "Fiore", "fiori", "firenze", "Fontana",
  "forli", "Formaggio", "fortezza di radicofani", "Fotografia", "francia", "gennaio", "Gioco della palla", "Gioielli",
  "grattacielo", "Grotta", "havana", "Illuminazione", "Illustrazione", "indonesia", "Infrastruttura", "Insetto",
  "isla de le mujeres", "Jeans", "la rochelle", "Lampione", "las vegas", "le mans", "Letto", "Libreria", "Lima",
  "los angeles", "luci", "luminar", "Luna", "Maglietta", "Makassar", "Mammifero", "margarita valdovinos", "marocco",
  "marrakech", "mazunte", "Metallo", "metropolitam", "mexico city", "mexico", "milano", "Mobili e decorazioni",
  "moma", "Montagna", "montepulciano", "mosse", "movimenti", "museo", "Natura", "newmexico", "newyork", "niccolo",
  "nizza", "nuvole", "Occhiali da sole", "Occhiali", "ombre", "Orologio", "oxacaca", "Paesaggio", "palenque",
  "Pallacanestro", "Pantaloncini", "Pappagallo", "Parco divertimenti", "parigi", "patrizia toloni", "Persona",
  "persone", "Perù", "philadelphia", "Pianoforte", "piante", "piatto", "pisa", "Piscina", "Pittura", "Pollo",
  "pordenone", "porta", "porte", "Primate", "Prodotti da forno", "puerto angel", "Recinto", "Rettile", "riflessi",
  "roma", "Ruota", "Sabbia", "san francisco", "saragoza", "Sassofono", "scale", "Scarpa", "Scogliera", "Scrivania",
  "Scultura", "Sedia", "sedie", "segnali stradali", "sfuocate", "single", "Sorriso", "spagna", "Specchio d'acqua",
  "Specchio", "Spiaggia", "Sport", "Sposa", "Statua", "Strumento musicale", "Tamburi", "Tanzania", "Tartaruga",
  "Tavola", "Torre", "torredemdarra", "tramonto", "Treno", "Treppiede", "trieste", "Tromba", "Uccello", "usa",
  "Utensili da cucina", "valeria", "Veicolo", "Violino", "volti", "Zanzibar"
];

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
        ALLOWED_TAGS_MAP.set(normalized.toLowerCase(), normalized);
    },

    removeTag: (tag: string) => {
        if (!tag) return;
        const lower = tag.trim().toLowerCase();
        ALLOWED_TAGS_MAP.delete(lower);
    },

    validateAndNormalizeTags: (inputTags: string[]): string[] => {
        const validTags = new Set<string>();
        inputTags.forEach(tag => {
            if (!tag) return;
            const lower = tag.trim().toLowerCase();
            if (ALLOWED_TAGS_MAP.has(lower)) {
                validTags.add(ALLOWED_TAGS_MAP.get(lower)!);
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
    }
};
