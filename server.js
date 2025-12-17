import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 8080;
const DIST_DIR = path.resolve(__dirname, 'dist');
const INDEX_PATH = path.join(DIST_DIR, 'index.html');

// --- LOGGING ---
app.use((req, res, next) => {
    // Logga le richieste di navigazione per debug su Cloud Run
    if (!req.url.match(/\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot|map)$/)) {
        console.log(`[Request] ${req.method} ${req.url}`);
    }
    next();
});

// --- ASSET STATICI ---
// 1. Assets con hash (Vite): Cache lunga (1 anno)
app.use('/assets', express.static(path.join(DIST_DIR, 'assets'), {
    maxAge: '1y',
    immutable: true
}));

// 2. Altri file statici root (favicon, robots.txt): Cache standard, NO index automatico
app.use(express.static(DIST_DIR, { index: false }));

// --- SPA CATCH-ALL MIDDLEWARE ---
// Questo middleware gestisce tutto ciò che non è stato trovato sopra.
app.use((req, res, next) => {
    if (req.method !== 'GET') {
        return next();
    }

    // Verifica estensione file
    const ext = path.extname(req.path);
    
    // Se ha un'estensione (es. image.jpg) e siamo qui, significa che il file non esiste.
    // Restituiamo 404 invece di index.html per evitare errori di parsing nel browser.
    // Eccezione: se il client accetta esplicitamente html, potrebbe essere una rotta strana ma valida.
    if (ext && !req.accepts('html')) {
        console.log(`[404] Asset mancante: ${req.url}`);
        return res.status(404).send('Not Found');
    }

    // Per tutte le altre rotte di navigazione (es. /nel-tempo/2006), serviamo l'app.
    if (fs.existsSync(INDEX_PATH)) {
        // Headers anti-cache per l'entry point: garantisce aggiornamenti immediati
        res.set({
            'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0',
            'Surrogate-Control': 'no-store'
        });
        
        console.log(`[Rewrite] Serving index.html per ${req.url}`);
        res.sendFile(INDEX_PATH);
    } else {
        console.error(`[CRITICAL] index.html non trovato in: ${INDEX_PATH}`);
        res.status(500).send('Application Build Missing');
    }
});

app.listen(PORT, () => {
    console.log(`🚀 Server SPA avviato sulla porta ${PORT}`);
    console.log(`📂 Servendo da: ${DIST_DIR}`);
});