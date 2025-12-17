
import firebase from 'firebase/compat/app';
import { db, storage, auth, getActiveFirebaseConfig } from '../firebaseConfig';
import { Photo, MenuItem, SavedFilter, TagMeta, HomeConfig, AllowedUser } from '../types';
import { RAW_MENU_TREE } from '../utils/initialMenuData';
import { RAW_HISTORICAL_DATA } from '../utils/migrationData';
import JSZip from 'jszip';

const COLL_PHOTOS = 'photos';
const COLL_MENU = 'settings';
const DOC_MENU = 'main_menu'; 
const COLL_USERS = 'users';
const COLL_TAGS = 'tags';
const COLL_SAVED_FILTERS = 'saved_filters';
const DOC_HOME_CONFIG = 'home_config';

// Helper per chunk array
const chunkArray = <T>(array: T[], size: number): T[][] => {
    const chunked: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
        chunked.push(array.slice(i, i + size));
    }
    return chunked;
};

// Helper to estimate size in bytes
const getSizeInBytes = (obj: any) => {
    try {
        const str = JSON.stringify(obj);
        return new TextEncoder().encode(str).length;
    } catch(e) {
        return 0;
    }
};

// Helper for Throttling (Backoff)
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export const StorageService = {
    // --- DATABASE EXPORT/IMPORT (FULL STATE JSON) ---
    
    exportDatabaseState: async (): Promise<string> => {
        const collections = [COLL_PHOTOS, COLL_USERS, COLL_TAGS, COLL_MENU, COLL_SAVED_FILTERS];
        const exportData: Record<string, any[]> = {};

        for (const collName of collections) {
            const snap = await db.collection(collName).get();
            exportData[collName] = snap.docs.map(doc => ({
                __docId: doc.id, // Store ID to restore it exactly
                ...doc.data()
            }));
        }

        return JSON.stringify(exportData, null, 2);
    },

    importDatabaseState: async (jsonString: string, onProgress: (msg: string) => void): Promise<void> => {
        // --- URL REPLACEMENT LOGIC ---
        // Replace external bucket URLs with the current project's bucket URL
        onProgress("🔄 Normalizzazione riferimenti Storage...");
        
        const config = getActiveFirebaseConfig() as any;
        // Fallback to constructing bucket name from projectId if storageBucket is missing in config
        const currentBucket = config.storageBucket || `${config.projectId}.firebasestorage.app`;
        
        // Regex matches: https://firebasestorage.googleapis.com/v0/b/[ANY_BUCKET_NAME]/o
        const storageRegex = /https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[^/]+\/o/g;
        const newUrlPrefix = `https://firebasestorage.googleapis.com/v0/b/${currentBucket}/o`;
        
        // Perform replacement on raw string BEFORE parsing
        const processedJsonString = jsonString.replace(storageRegex, newUrlPrefix);

        let data: Record<string, any[]>;
        try {
            data = JSON.parse(processedJsonString);
        } catch (e) {
            throw new Error("File JSON non valido.");
        }

        const collections = [COLL_PHOTOS, COLL_USERS, COLL_TAGS, COLL_MENU, COLL_SAVED_FILTERS];

        // 1. DELETE EXISTING DATA
        onProgress("🗑️ Cancellazione dati esistenti...");
        for (const collName of collections) {
            const snap = await db.collection(collName).get();
            if (!snap.empty) {
                const batchSize = 400;
                const chunks = chunkArray(snap.docs, batchSize);
                let deletedCount = 0;
                
                for (const chunk of chunks) {
                    const batch = db.batch();
                    chunk.forEach((doc: any) => batch.delete(doc.ref));
                    await batch.commit();
                    await delay(500); // Throttle
                    deletedCount += chunk.length;
                }
                onProgress(`- Cancellati ${deletedCount} documenti da ${collName}`);
            }
        }

        // 2. INSERT NEW DATA
        onProgress("💾 Inserimento nuovi dati...");
        for (const collName of collections) {
            const items = data[collName];
            if (items && Array.isArray(items) && items.length > 0) {
                const batchSize = 400;
                const chunks = chunkArray(items, batchSize);
                let insertedCount = 0;

                for (const chunk of chunks) {
                    const batch = db.batch();
                    chunk.forEach((item: any) => {
                        const docId = item.__docId;
                        // Remove the meta field before saving
                        const { __docId, ...docData } = item;
                        
                        if (docId) {
                            const ref = db.collection(collName).doc(docId);
                            batch.set(ref, docData);
                        } else {
                            const ref = db.collection(collName).doc();
                            batch.set(ref, docData);
                        }
                    });
                    await batch.commit();
                    await delay(500); // Throttle
                    insertedCount += chunk.length;
                }
                onProgress(`+ Ripristinati ${insertedCount} documenti in ${collName}`);
            }
        }
    },

    // --- CLEAN ORPHAN FILES FROM STORAGE ---
    findAndDeleteOrphans: async (performDelete: boolean, onProgress: (msg: string) => void): Promise<{ found: number, deleted: number, sizeFreed: number }> => {
        onProgress("🔍 Analisi referenze nel database...");
        
        const validPaths = new Set<string>();

        // 1. Collect from Photos
        const photos = await StorageService.getPhotos();
        photos.forEach(p => {
            if (p.url && (p.url.includes('firebasestorage') || p.url.startsWith('gs://'))) {
                try {
                    const ref = storage.refFromURL(p.url);
                    validPaths.add(ref.fullPath);
                } catch(e) {}
            }
        });
        onProgress(`✅ Trovate ${validPaths.size} foto valide.`);

        // 2. Collect from Menu (Covers)
        const menu = await StorageService.getMenu();
        const collectFromMenu = (items: MenuItem[]) => {
            items.forEach(item => {
                if (item.coverImageUrl && item.coverImageUrl.includes('firebasestorage')) {
                    try { validPaths.add(storage.refFromURL(item.coverImageUrl).fullPath); } catch(e){}
                }
                if (item.coverVariations) {
                    item.coverVariations.forEach(url => {
                        if (url.includes('firebasestorage')) {
                            try { validPaths.add(storage.refFromURL(url).fullPath); } catch(e){}
                        }
                    });
                }
                if (item.children) collectFromMenu(item.children);
            });
        };
        collectFromMenu(menu);
        onProgress(`✅ Inclusi riferimenti Menu e Cover.`);

        // 3. Collect from Config (Logo, Favicon)
        const config = await StorageService.getHomeConfig();
        if (config.logoUrl && config.logoUrl.includes('firebasestorage')) {
            try { validPaths.add(storage.refFromURL(config.logoUrl).fullPath); } catch(e){}
        }
        if (config.faviconUrl && config.faviconUrl.includes('firebasestorage')) {
            try { validPaths.add(storage.refFromURL(config.faviconUrl).fullPath); } catch(e){}
        }

        // 4. Scan Storage (Optimized)
        onProgress("📂 Scansione completa Storage (iterativa per evitare timeout)...");
        // FIX: Use listAllPathsRecursive which now uses a loop instead of listAll()
        const allFiles = await StorageService.listAllPathsRecursive(''); 
        onProgress(`📂 Scansione completata. Trovati ${allFiles.length} file totali.`);
        
        const orphans = allFiles.filter(f => {
            // Ignore system files
            if (f.name.startsWith('.keep')) return false;
            // Check if path is in whitelist
            return !validPaths.has(f.fullPath);
        });

        if (!performDelete) {
            return { found: orphans.length, deleted: 0, sizeFreed: 0 };
        }

        // 5. Delete Logic
        onProgress(`🗑️ Trovati ${orphans.length} file orfani. Inizio eliminazione...`);
        let deleted = 0;
        
        // Delete in batches of 50 to avoid timeout/rate limits
        const BATCH_SIZE = 50;
        for (let i = 0; i < orphans.length; i += BATCH_SIZE) {
            const chunk = orphans.slice(i, i + BATCH_SIZE);
            await Promise.all(chunk.map(async (file) => {
                try {
                    const ref = storage.ref(file.fullPath);
                    await ref.delete();
                    deleted++;
                } catch (e: any) {
                    onProgress(`⚠️ Errore eliminazione ${file.name}: ${e.message}`);
                }
            }));
            await delay(200); // Throttle slightly
            if (i % 100 === 0 && i > 0) onProgress(`... eliminati ${deleted}/${orphans.length} file.`);
        }

        return { found: orphans.length, deleted, sizeFreed: 0 };
    },

    // --- DIRECT STORAGE UPLOAD ---
    uploadFilesToStorageBucket: async (files: File[], folder: 'photos' | 'covers' | 'assets', onProgress: (msg: string) => void): Promise<void> => {
        let uploaded = 0;
        const total = files.length;

        // Process sequentially to avoid overwhelming browser/network
        for (const file of files) {
            try {
                const path = `${folder}/${file.name}`; // Simple flat structure as requested
                const ref = storage.ref(path);
                await ref.put(file);
                uploaded++;
                if (uploaded % 5 === 0 || uploaded === total) {
                    onProgress(`Caricato ${uploaded}/${total}: ${file.name}`);
                }
            } catch (e: any) {
                onProgress(`❌ Errore file ${file.name}: ${e.message}`);
            }
        }
    },

    // --- FILE SYSTEM (Storage) ---
    listContents: async (path: string): Promise<{ folders: string[], files: { name: string, fullPath: string, url: string }[] }> => {
        const listRef = storage.ref(path);
        
        // For shallow listing, pagination is safer if folder has > 1000 items
        let items: firebase.storage.Reference[] = [];
        let prefixes: firebase.storage.Reference[] = [];
        let pageToken: string | undefined = undefined;

        do {
            const res = await listRef.list({ maxResults: 100, pageToken });
            items.push(...res.items);
            prefixes.push(...res.prefixes);
            pageToken = res.nextPageToken;
        } while (pageToken);
        
        const folders = prefixes.map((folderRef) => folderRef.name);
        const filePromises = items.map(async (itemRef) => {
            const url = await itemRef.getDownloadURL();
            return {
                name: itemRef.name,
                fullPath: itemRef.fullPath,
                url: url
            };
        });
        
        const files = await Promise.all(filePromises);
        return { folders, files };
    },

    listAllFilesRecursive: async (path: string): Promise<{ name: string, fullPath: string, url: string }[]> => {
        // Fallback to path scanner + URL fetching (expensive)
        const paths = await StorageService.listAllPathsRecursive(path);
        
        // Fetch URLs in batches to avoid 429 errors
        const filesWithUrls: { name: string, fullPath: string, url: string }[] = [];
        const BATCH = 50;
        
        for (let i = 0; i < paths.length; i += BATCH) {
            const chunk = paths.slice(i, i + BATCH);
            const chunkPromises = chunk.map(async (p) => {
                try {
                    const url = await p.ref.getDownloadURL();
                    return { name: p.name, fullPath: p.fullPath, url };
                } catch (e) {
                    return null;
                }
            });
            const results = await Promise.all(chunkPromises);
            results.forEach(r => { if(r) filesWithUrls.push(r); });
        }
        
        return filesWithUrls;
    },

    // Optimized version: Iterative Queue-based listing (Prevents Stack Overflow & Timeouts)
    listAllPathsRecursive: async (path: string): Promise<{ name: string, fullPath: string, ref: firebase.storage.Reference }[]> => {
        let allFiles: { name: string, fullPath: string, ref: firebase.storage.Reference }[] = [];
        
        // Queue for BFS traversal
        const queue: firebase.storage.Reference[] = [storage.ref(path)];
        
        while (queue.length > 0) {
            const currentRef = queue.shift()!;
            let pageToken: string | undefined = undefined;
            
            // Paginate through current directory
            do {
                try {
                    // Use list() with maxResults instead of listAll() to avoid hanging
                    const res: firebase.storage.ListResult = await currentRef.list({ maxResults: 1000, pageToken });
                    
                    // Add Files
                    res.items.forEach(itemRef => {
                        allFiles.push({
                            name: itemRef.name,
                            fullPath: itemRef.fullPath,
                            ref: itemRef
                        });
                    });
                    
                    // Add Subfolders to Queue
                    res.prefixes.forEach(folderRef => {
                        queue.push(folderRef);
                    });
                    
                    pageToken = res.nextPageToken;
                } catch (e) {
                    console.error("Error listing path:", currentRef.fullPath, e);
                    // Break pagination loop on error to avoid infinite loop
                    break;
                }
            } while (pageToken);
        }
        
        return allFiles;
    },

    // ... upload methods ...
    uploadFileToPath: async (file: File, path: string): Promise<string> => {
        // Sanitize path to remove trailing slashes and prevent double slashes which cause "Invalid segment" error
        const cleanPath = path.replace(/\/+$/, '').replace(/\/+/g, '/');
        const fullPath = cleanPath ? `${cleanPath}/${file.name}` : file.name;
        const ref = storage.ref(fullPath);
        await ref.put(file);
        return await ref.getDownloadURL();
    },

    createFolder: async (path: string, folderName: string): Promise<void> => {
        const cleanPath = path.replace(/\/+$/, '');
        const fullPath = cleanPath ? `${cleanPath}/${folderName}/.keep` : `${folderName}/.keep`;
        const ref = storage.ref(fullPath);
        // Upload a dummy file to create the folder structure
        const blob = new Blob(["placeholder"], { type: "text/plain" });
        await ref.put(blob);
    },

    deleteFileFromUrl: async (url: string): Promise<void> => {
        try {
            // Check if it's a full URL (Storage) or a Path
            if (url.startsWith('http') || url.startsWith('gs://')) {
                const ref = storage.refFromURL(url);
                await ref.delete();
            } else {
                // If it's a path, use ref directly
                const ref = storage.ref(url);
                await ref.delete();
            }
        } catch (e) {
            console.error("Delete file failed", e);
            throw e; // Re-throw to let UI handle it
        }
    },

    uploadCustomCover: async (file: File): Promise<string> => {
        // Uploads to a generic 'covers' folder
        return await StorageService.uploadFileToPath(file, 'covers');
    },

    uploadSiteLogo: async (file: File): Promise<string> => {
        // Uploads to 'assets' folder
        return await StorageService.uploadFileToPath(file, 'assets');
    },

    uploadMenuCover: async (menuId: string, base64Data: string, index: number): Promise<string> => {
        const ref = storage.ref(`menu_covers/${menuId}_${index}.jpg`);
        await ref.putString(base64Data, 'data_url');
        return await ref.getDownloadURL();
    },

    getAllCovers: async (): Promise<string[]> => {
        // Assume covers are in 'covers' folder. Shallow listing.
        const res = await StorageService.listContents('covers');
        return res.files.map(f => f.url);
    },

    // ... database config methods ...
    getHomeConfig: async (): Promise<HomeConfig> => {
        const doc = await db.collection(COLL_MENU).doc(DOC_HOME_CONFIG).get();
        if (doc.exists) {
            return doc.data() as HomeConfig;
        }
        return { carouselPhotoIds: [], maxCategories: 0, showCategories: true };
    },

    saveHomeConfig: async (config: HomeConfig): Promise<void> => {
        await db.collection(COLL_MENU).doc(DOC_HOME_CONFIG).set(config);
    },

    // ... menu methods ...
    getMenu: async (): Promise<MenuItem[]> => {
        const doc = await db.collection(COLL_MENU).doc(DOC_MENU).get();
        if (doc.exists) {
            const data = doc.data();
            
            // Handle Chunked Menu Strategy (bypass 1MB limit)
            if (data?.isChunked && data.chunkCount > 0) {
                console.log(`Loading chunked menu (${data.chunkCount} parts)...`);
                const chunkPromises = [];
                for (let i = 0; i < data.chunkCount; i++) {
                    chunkPromises.push(db.collection(COLL_MENU).doc(`${DOC_MENU}_chunk_${i}`).get());
                }
                const chunkDocs = await Promise.all(chunkPromises);
                let allItems: MenuItem[] = [];
                // Sort by index implicitly by order of promises loop
                chunkDocs.forEach(c => {
                    if (c.exists) {
                        const cData = c.data();
                        if (cData?.items) {
                            allItems = allItems.concat(cData.items);
                        }
                    }
                });
                return allItems;
            }

            // Check 'items' (standard) or 'Main_menu' (user specified legacy/custom field)
            return data?.items || data?.Main_menu || [];
        }
        return [];
    },

    saveMenu: async (menu: MenuItem[]): Promise<void> => {
        // Determine size
        const fullPayload = { items: menu };
        const size = getSizeInBytes(fullPayload);
        const MAX_SIZE = 950000; // ~950KB safety limit (Firestore is 1MB)

        const batch = db.batch();
        const mainDocRef = db.collection(COLL_MENU).doc(DOC_MENU);

        if (size < MAX_SIZE) {
            // Standard Save
            batch.set(mainDocRef, { items: menu, isChunked: false, updatedAt: Date.now() });
            
            // Cleanup old chunks if any (just in case we switched back from large to small)
            // We delete up to 20 potential chunks to be safe without reading
            for(let i=0; i<20; i++) {
                batch.delete(db.collection(COLL_MENU).doc(`${DOC_MENU}_chunk_${i}`));
            }
        } else {
            // Chunked Save
            console.log(`Menu too large (${size} bytes). Splitting into chunks...`);
            
            const chunks: MenuItem[][] = [];
            let currentChunk: MenuItem[] = [];
            let currentSize = 0;

            for (const item of menu) {
                const itemSize = getSizeInBytes(item);
                // If a single item is huge, this simple logic might still fail, 
                // but usually top-level splitting is sufficient.
                if (currentSize + itemSize > MAX_SIZE) {
                    if (currentChunk.length > 0) {
                        chunks.push(currentChunk);
                        currentChunk = [];
                        currentSize = 0;
                    }
                }
                currentChunk.push(item);
                currentSize += itemSize;
            }
            if (currentChunk.length > 0) chunks.push(currentChunk);

            // Write Chunks
            chunks.forEach((chunk, index) => {
                const chunkRef = db.collection(COLL_MENU).doc(`${DOC_MENU}_chunk_${index}`);
                batch.set(chunkRef, { items: chunk, index, updatedAt: Date.now() });
            });

            // Write Manifest to main doc
            batch.set(mainDocRef, { 
                isChunked: true, 
                chunkCount: chunks.length, 
                updatedAt: Date.now(),
                totalItems: menu.length 
            });

            // Cleanup excess chunks if previous save had more chunks
            for(let i=chunks.length; i<25; i++) {
                batch.delete(db.collection(COLL_MENU).doc(`${DOC_MENU}_chunk_${i}`));
            }
        }

        await batch.commit();
    },

    resetMenuToDefault: async (): Promise<void> => {
        // Convert RAW_MENU_TREE to MenuItem[] structure
        const convert = (obj: any): MenuItem[] => {
            if (Array.isArray(obj)) {
                return obj.map(label => ({
                    id: crypto.randomUUID(),
                    label: label,
                    tagFilter: label.toLowerCase().replace(/\s+/g, '-'),
                    tags: [label.toLowerCase().replace(/\s+/g, '-')], // Default tag is slug
                    useTags: true,
                    filterLogic: 'OR',
                    isActive: true,
                    isVisible: true,
                    isPrivate: false,
                    isCalendar: false,
                    children: [],
                    showSubcategories: false
                }));
            }
            return Object.keys(obj).map(key => ({
                id: crypto.randomUUID(),
                label: key.charAt(0).toUpperCase() + key.slice(1).replace(/-/g, ' '),
                tagFilter: key,
                tags: [],
                useTags: false, // Folders don't filter by default
                filterLogic: 'OR',
                isActive: true,
                isVisible: true,
                isPrivate: false,
                isCalendar: false,
                children: convert(obj[key]),
                showSubcategories: true
            }));
        };
        
        const defaultMenu = convert(RAW_MENU_TREE);
        await StorageService.saveMenu(defaultMenu);
    },

    // ... users methods ...
    getUsers: async (): Promise<AllowedUser[]> => {
        const snap = await db.collection(COLL_USERS).get();
        return snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as AllowedUser));
    },

    addUser: async (email: string, username: string, tempPassword?: string): Promise<void> => {
        const id = email.toLowerCase();
        await db.collection(COLL_USERS).doc(id).set({
            email,
            username,
            role: 'editor',
            addedAt: Date.now(),
            tempPassword: tempPassword || null,
            mustChangePassword: !!tempPassword
        });
    },

    updateUser: async (id: string, updates: Partial<AllowedUser>): Promise<void> => {
        await db.collection(COLL_USERS).doc(id).update(updates);
    },

    deleteUser: async (id: string): Promise<void> => {
        await db.collection(COLL_USERS).doc(id).delete();
    },

    // ... photos methods ...
    getPhotos: async (): Promise<Photo[]> => {
        // Removed orderBy to ensure all photos are returned even if 'order' is missing
        const snap = await db.collection(COLL_PHOTOS).get(); 
        const photos = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Photo));
        // Sort client-side
        return photos.sort((a, b) => (b.order || 0) - (a.order || 0));
    },

    getPhotosByIds: async (ids: string[]): Promise<Photo[]> => {
        if (ids.length === 0) return [];
        
        // CRITICAL FIX: Filter out IDs that are actually URLs (custom covers)
        // Firestore doc() IDs cannot contain slashes or look like URLs
        const validDbIds = ids.filter(id => !id.includes('/') && !id.startsWith('http'));
        
        if (validDbIds.length === 0) return [];

        // Firestore 'in' query supports max 10 items. Using Promise.all is robust for batched fetching.
        // We limit concurrency if needed, but for typical carousel size (10-20), Promise.all is fine.
        const promises = validDbIds.map(id => db.collection(COLL_PHOTOS).doc(id).get());
        const docs = await Promise.all(promises);
        return docs.filter(d => d.exists).map(d => ({ id: d.id, ...d.data() } as Photo));
    },

    savePhoto: async (photo: Photo): Promise<void> => {
        let finalPhoto = { ...photo };

        // CRITICAL FIX: Handle Base64 URL (Upload to Storage first)
        // If the URL is a data URI, upload it to storage and use the download URL
        if (finalPhoto.url && finalPhoto.url.startsWith('data:')) {
             try {
                 const timestamp = Date.now();
                 // Sanitize filename or use default
                 let filename = finalPhoto.title || `photo_${timestamp}`;
                 filename = filename.replace(/[^a-zA-Z0-9.-]/g, '_'); 
                 
                 // If filename doesn't have extension, try to guess or default to .jpg
                 let ext = '';
                 const match = finalPhoto.url.match(/^data:image\/(\w+);base64,/);
                 if (match) {
                     ext = `.${match[1] === 'jpeg' ? 'jpg' : match[1]}`;
                 }
                 
                 if (!filename.toLowerCase().endsWith(ext) && ext) {
                     filename += ext;
                 }

                 const storagePath = `photos/${timestamp}_${filename}`;
                 const ref = storage.ref(storagePath);
                 
                 await ref.putString(finalPhoto.url, 'data_url');
                 finalPhoto.url = await ref.getDownloadURL();
             } catch (e: any) {
                 console.error("Error uploading photo to storage during save:", e);
                 throw new Error("Caricamento immagine fallito: " + e.message);
             }
        }

        // Convert to plain object to avoid custom type issues
        const data = JSON.parse(JSON.stringify(finalPhoto));
        await db.collection(COLL_PHOTOS).doc(finalPhoto.id).set(data);
        
        // Update tags collection
        if (finalPhoto.tags) {
            finalPhoto.tags.forEach(tag => {
                db.collection(COLL_TAGS).doc(tag).set({ 
                    id: tag, 
                    count: firebase.firestore.FieldValue.increment(1) 
                }, { merge: true });
            });
        }
    },

    updatePhoto: async (photo: Photo): Promise<void> => {
        const data = JSON.parse(JSON.stringify(photo));
        await db.collection(COLL_PHOTOS).doc(photo.id).update(data);
        // Note: Tag count update on edit is complex (needs old tags), simplified here.
        // A periodic "recalculate tags" function is better for consistency.
    },

    bulkUpdatePhotos: async (updates: { id: string, data: Partial<Photo> }[]): Promise<void> => {
        const BATCH_SIZE = 400;
        const chunks = chunkArray(updates, BATCH_SIZE);
        
        for (const chunk of chunks) {
            const batch = db.batch();
            chunk.forEach(u => {
                const ref = db.collection(COLL_PHOTOS).doc(u.id);
                const cleanData = JSON.parse(JSON.stringify(u.data));
                batch.update(ref, cleanData);
            });
            await batch.commit();
            await delay(500); // Throttle
        }
    },

    deletePhoto: async (id: string): Promise<void> => {
        const docRef = db.collection(COLL_PHOTOS).doc(id);
        const doc = await docRef.get();
        if (doc.exists) {
            const photo = doc.data() as Photo;
            
            // Delete from Storage if it's a firebase URL
            if (photo.url && photo.url.includes('firebasestorage')) {
                try {
                    const storageRef = storage.refFromURL(photo.url);
                    await storageRef.delete();
                } catch (e) {
                    console.warn("Could not delete file from storage", e);
                }
            }
            
            await docRef.delete();
            
            // Decrement tags
            if (photo.tags) {
                photo.tags.forEach(tag => {
                    db.collection(COLL_TAGS).doc(tag).update({ 
                        count: firebase.firestore.FieldValue.increment(-1) 
                    }).catch(() => {});
                });
            }
        }
    },
    
    deleteAllPhotos: async (): Promise<void> => {
        const snap = await db.collection(COLL_PHOTOS).get();
        const batchSize = 400;
        let batch = db.batch();
        let count = 0;
        
        for (const doc of snap.docs) {
            batch.delete(doc.ref);
            count++;
            if (count >= batchSize) {
                await batch.commit();
                await delay(500); // Throttle
                batch = db.batch();
                count = 0;
            }
        }
        if (count > 0) {
            await batch.commit();
            await delay(500);
        }
        
        // Clear tags collection too
        const tagSnap = await db.collection(COLL_TAGS).get();
        batch = db.batch();
        count = 0;
        for (const doc of tagSnap.docs) {
            batch.delete(doc.ref);
            count++;
            if (count >= batchSize) {
                await batch.commit();
                await delay(500);
                batch = db.batch();
                count = 0;
            }
        }
        if (count > 0) await batch.commit();
    },
    
    replacePhotoFile: async (photoId: string, newFile: File): Promise<{ url: string, width: number, height: number, sizeInBytes: number, originalFilename: string, title: string }> => {
        const docRef = db.collection(COLL_PHOTOS).doc(photoId);
        const doc = await docRef.get();
        if (!doc.exists) throw new Error("Foto non trovata");
        const photo = doc.data() as Photo;

        // Calculate dimensions
        let width = 0;
        let height = 0;
        const sizeInBytes = newFile.size;

        try {
             const dims = await new Promise<{width: number, height: number}>((resolve) => {
                const img = new Image();
                const url = URL.createObjectURL(newFile);
                img.onload = () => {
                    URL.revokeObjectURL(url);
                    resolve({ width: img.naturalWidth, height: img.naturalHeight });
                };
                img.onerror = () => {
                    URL.revokeObjectURL(url);
                    resolve({ width: 0, height: 0 });
                };
                img.src = url;
            });
            width = dims.width;
            height = dims.height;
        } catch(e) {
            console.warn("Failed to calculate dimensions", e);
        }

        // 1. Delete old file if on firebase
        if (photo.url && photo.url.includes('firebasestorage')) {
            try {
                const oldRef = storage.refFromURL(photo.url);
                await oldRef.delete();
            } catch (e) { console.warn("Vecchia foto non eliminata:", e); }
        }

        // 2. Upload new
        const newRef = storage.ref(`photos/${Date.now()}_${newFile.name}`);
        await newRef.put(newFile);
        const newUrl = await newRef.getDownloadURL();

        // 3. Update DB
        const updates = { 
            url: newUrl,
            width,
            height,
            sizeInBytes,
            originalFilename: newFile.name,
            title: newFile.name
        };
        await docRef.update(updates);
        return updates;
    },

    // --- RECONCILIATION LOGIC ---
    reconcileDatabaseAndStorage: async (onLog: (msg: string) => void): Promise<{ deletedGhosts: number, createdOrphans: number }> => {
        onLog("🚀 Avvio analisi coerenza Database <-> Storage...");
        
        // 1. Fetch ALL Storage Paths (Optimized: No URLs yet)
        onLog("📂 Scansione file Storage in corso...");
        const storageFiles = await StorageService.listAllPathsRecursive(''); // Only paths
        const storagePathSet = new Set(storageFiles.map(f => f.fullPath));
        onLog(`✅ Storage scansionato: ${storageFiles.length} file trovati.`);

        // 2. Fetch ALL DB Records
        onLog("💾 Lettura record Database in corso...");
        const dbPhotos = await StorageService.getPhotos();
        onLog(`✅ Database letto: ${dbPhotos.length} record trovati.`);

        // 3. Identify GHOSTS (In DB, Not in Storage)
        const ghosts: string[] = []; // IDs to delete
        const activeStoragePaths = new Set<string>(); // Paths used by DB

        for (const p of dbPhotos) {
            try {
                // If it's a Firebase URL, check if path exists
                if (p.url.includes('firebasestorage') || p.url.startsWith('gs://')) {
                    const ref = storage.refFromURL(p.url);
                    if (!storagePathSet.has(ref.fullPath)) {
                        ghosts.push(p.id);
                    } else {
                        activeStoragePaths.add(ref.fullPath);
                    }
                } else {
                    // External URL - Assume valid or skip check
                    // activeStoragePaths.add(p.url); // Not a storage path, don't add
                }
            } catch (e) {
                // If URL parsing fails, it's likely a bad record
                ghosts.push(p.id);
            }
        }

        // 4. Identify ORPHANS (In Storage, Not in DB)
        // Filter out system files like .keep or non-image types if possible
        const orphans = storageFiles.filter(f => 
            !activeStoragePaths.has(f.fullPath) && 
            !f.name.startsWith('.') && 
            f.fullPath.includes('photos/') // Focus on photos folder mostly
        );

        onLog(`🔍 Analisi completata:`);
        onLog(`👻 Fantasmi (DB senza file): ${ghosts.length}`);
        onLog(`🥚 Orfani (File senza DB): ${orphans.length}`);

        // 5. DELETE GHOSTS
        if (ghosts.length > 0) {
            onLog(`🗑️ Eliminazione ${ghosts.length} record fantasma dal DB...`);
            const batchSize = 400;
            const chunks = chunkArray(ghosts, batchSize);
            for (const chunk of chunks) {
                const batch = db.batch();
                chunk.forEach(id => {
                    const ref = db.collection(COLL_PHOTOS).doc(id);
                    batch.delete(ref);
                });
                await batch.commit();
                await delay(500); // Throttle
            }
            onLog(`✅ Cancellazione record completata.`);
        }

        // 6. CREATE ORPHANS (Recover files)
        let createdCount = 0;
        if (orphans.length > 0) {
            onLog(`🌱 Ripristino ${orphans.length} file orfani nel DB...`);
            
            // Limit concurrency for getDownloadURL calls
            const CHUNK_SIZE = 50; 
            for (let i = 0; i < orphans.length; i += CHUNK_SIZE) {
                const chunk = orphans.slice(i, i + CHUNK_SIZE);
                
                const restorePromises = chunk.map(async (fileInfo) => {
                    try {
                        const url = await fileInfo.ref.getDownloadURL();
                        
                        // Basic metadata recovery from filename
                        const cleanName = fileInfo.name.replace(/\.[^/.]+$/, "").replace(/_/g, ' ');
                        
                        const newPhoto: Photo = {
                            id: crypto.randomUUID(),
                            url: url,
                            title: cleanName,
                            originalFilename: fileInfo.name,
                            tags: ['Recuperato'], // Mark as recovered
                            createdAt: Date.now(),
                            isVisible: true,
                            order: 0
                        };
                        
                        await db.collection(COLL_PHOTOS).doc(newPhoto.id).set(newPhoto);
                        createdCount++;
                    } catch (e: any) {
                        onLog(`⚠️ Errore ripristino ${fileInfo.name}: ${e.message}`);
                    }
                });
                
                await Promise.all(restorePromises);
                onLog(`... processati ${Math.min(i + CHUNK_SIZE, orphans.length)}/${orphans.length}`);
            }
            onLog(`✅ Ripristino completato: ${createdCount} nuove foto aggiunte.`);
        }

        return { deletedGhosts: ghosts.length, createdOrphans: createdCount };
    },

    // --- DETECT MISSING DIMENSIONS ---
    detectAndSaveMissingDimensions: async (onProgress: (msg: string) => void): Promise<number> => {
        onProgress("Lettura database...");
        const photos = await StorageService.getPhotos();
        
        // Filter photos missing metadata (Width/Height OR Size)
        const targets = photos.filter(p => !p.width || !p.height || !p.sizeInBytes);
        
        if (targets.length === 0) return 0;

        onProgress(`Trovate ${targets.length} foto con metadati incompleti. Avvio analisi...`);

        let updatedCount = 0;
        // Process in chunks
        const CHUNK_SIZE = 10;
        
        for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
            const chunk = targets.slice(i, i + CHUNK_SIZE);
            const batch = db.batch();
            let batchHasWrites = false;

            const promises = chunk.map(async (photo) => {
                if (!photo.url) return;

                let width = photo.width || 0;
                let height = photo.height || 0;
                let sizeInBytes = photo.sizeInBytes || 0;
                let hasUpdates = false;

                try {
                    // 1. Try to get Size via Metadata (Firebase) or HEAD (External)
                    // This avoids CORS issues on full download if possible
                    if (!sizeInBytes) {
                        if (photo.url.includes('firebasestorage') || photo.url.startsWith('gs://')) {
                            try {
                                const ref = storage.refFromURL(photo.url);
                                const meta = await ref.getMetadata();
                                if (meta.size) {
                                    sizeInBytes = meta.size;
                                    hasUpdates = true;
                                }
                            } catch (e) {
                                // console.warn(`Metadata fetch failed for ${photo.id}`, e);
                            }
                        } else if (photo.url.startsWith('http')) {
                             // Try HEAD for external
                             try {
                                 const res = await fetch(photo.url, { method: 'HEAD' });
                                 const len = res.headers.get('Content-Length');
                                 if (len) {
                                     sizeInBytes = parseInt(len, 10);
                                     hasUpdates = true;
                                 }
                             } catch(e) {}
                        }
                    }

                    // 2. Try to get Dimensions via Image Object (Robust against CORS for dimensions)
                    if (!width || !height) {
                        await new Promise<void>((resolve) => {
                            const img = new Image();
                            img.onload = () => {
                                width = img.naturalWidth;
                                height = img.naturalHeight;
                                hasUpdates = true;
                                resolve();
                            };
                            img.onerror = () => {
                                resolve(); // Skip dimensions if load fails
                            };
                            img.src = photo.url;
                        });
                    }

                    if (hasUpdates) {
                        const ref = db.collection(COLL_PHOTOS).doc(photo.id);
                        const updates: any = {};
                        if (width > 0) updates.width = width;
                        if (height > 0) updates.height = height;
                        if (sizeInBytes > 0) updates.sizeInBytes = sizeInBytes;
                        
                        batch.update(ref, updates);
                        batchHasWrites = true;
                        updatedCount++;
                    }

                } catch (e: any) {
                    console.warn(`Error processing photo ${photo.id}:`, e.message);
                }
            });

            await Promise.all(promises);

            if (batchHasWrites) {
                await batch.commit();
                await delay(200); // Small throttle
                onProgress(`Aggiornate ${updatedCount} foto (Processate ${Math.min(i + CHUNK_SIZE, targets.length)}/${targets.length})...`);
            }
        }

        return updatedCount;
    },

    // RECALCULATE POSITIONS
    recalculateCategoryPositions: async (menuItems: MenuItem[], allPhotos: Photo[], affectedTags?: string[]): Promise<number> => {
        const updates = new Map<string, any>();
        let updatedCount = 0;

        // Flatten menu or traverse
        const processNode = (nodes: MenuItem[]) => {
            nodes.forEach(node => {
                // Optimization: Skip if we have affectedTags and this node doesn't match any
                if (affectedTags && affectedTags.length > 0) {
                    const nodeTags = (node.tags || [node.tagFilter]).map(t => t.toLowerCase());
                    const hasOverlap = affectedTags.some(t => nodeTags.includes(t.toLowerCase()));
                    // Also check wildcard 'all' or special cases if needed, but usually strictly by tag
                    // If node uses no tags (container), skip unless it has special logic
                    if (!hasOverlap && node.tagFilter !== 'all') {
                        if (node.children) processNode(node.children);
                        return; 
                    }
                }

                if (node.useTags && (node.tags?.length > 0 || node.tagFilter)) {
                    // Filter photos
                    const tagsToMatch = (node.tags && node.tags.length > 0) 
                        ? node.tags.map(t => t.toLowerCase())
                        : [node.tagFilter.toLowerCase()];

                    const matchingPhotos = allPhotos.filter(p => {
                        // Assuming we index all photos regardless of visibility for admin consistency
                        if (node.filterLogic === 'AND') {
                            return tagsToMatch.every(t => p.tags.some(pt => pt.toLowerCase() === t));
                        } else {
                            return tagsToMatch.some(t => p.tags.some(pt => pt.toLowerCase() === t));
                        }
                    });

                    // Sort by Date Descending (Newest first)
                    matchingPhotos.sort((a, b) => {
                        const dateA = new Date(a.shootDate || a.date || 0).getTime();
                        const dateB = new Date(b.shootDate || b.date || 0).getTime();
                        return dateB - dateA;
                    });

                    // Assign positions
                    matchingPhotos.forEach((p, index) => {
                        const newPos = index + 1;
                        const currentPos = p.categoryOrders ? p.categoryOrders[node.id] : undefined;
                        
                        if (currentPos !== newPos) {
                            let existingUpdate = updates.get(p.id) || {};
                            existingUpdate[`categoryOrders.${node.id}`] = newPos;
                            updates.set(p.id, existingUpdate);
                        }
                    });
                }

                if (node.children) processNode(node.children);
            });
        };

        processNode(menuItems);

        if (updates.size > 0) {
            const bulkPayload = Array.from(updates.entries()).map(([id, data]) => ({ id, data }));
            // bulkUpdatePhotos handles chunking
            await StorageService.bulkUpdatePhotos(bulkPayload);
            updatedCount = updates.size;
        }
        
        return updatedCount;
    },

    // TAGS
    getAllTags: async (): Promise<TagMeta[]> => {
        const snap = await db.collection(COLL_TAGS).get();
        return snap.docs.map((doc: any) => doc.data() as TagMeta);
    },

    addTag: async (tag: string): Promise<void> => {
        await db.collection(COLL_TAGS).doc(tag).set({ id: tag, count: 0 }, { merge: true });
    },

    renameTag: async (oldTag: string, newTag: string): Promise<void> => {
        // 1. Create new tag
        const oldTagDoc = await db.collection(COLL_TAGS).doc(oldTag).get();
        const count = oldTagDoc.exists ? oldTagDoc.data()?.count || 0 : 0;
        await db.collection(COLL_TAGS).doc(newTag).set({ id: newTag, count: count }, { merge: true });

        // 2. Find all photos with old tag
        const photosSnap = await db.collection(COLL_PHOTOS).where('tags', 'array-contains', oldTag).get();
        
        // 3. Batch update photos (Throttled)
        const BATCH_SIZE = 400;
        const chunks = chunkArray(photosSnap.docs, BATCH_SIZE);
        
        for (const chunk of chunks) {
            const batch = db.batch();
            chunk.forEach((doc: any) => {
                const p = doc.data() as Photo;
                const newTags = p.tags.map(t => t === oldTag ? newTag : t);
                const uniqueTags = Array.from(new Set(newTags));
                batch.update(doc.ref, { tags: uniqueTags });
            });
            await batch.commit();
            await delay(500);
        }

        // 4. Delete old tag
        await db.collection(COLL_TAGS).doc(oldTag).delete();
    },

    deleteTag: async (tag: string): Promise<void> => {
        const photosSnap = await db.collection(COLL_PHOTOS).where('tags', 'array-contains', tag).get();
        // Batch loop (Throttled)
        const BATCH_SIZE = 400;
        const chunks = chunkArray(photosSnap.docs, BATCH_SIZE);

        for (const chunk of chunks) {
            const batch = db.batch();
            chunk.forEach((doc: any) => {
                const p = doc.data() as Photo;
                const newTags = p.tags.filter(t => t !== tag);
                batch.update(doc.ref, { tags: newTags });
            });
            await batch.commit();
            await delay(500);
        }
        await db.collection(COLL_TAGS).doc(tag).delete();
    },

    deletePhotosByTag: async (tag: string): Promise<void> => {
        const photosSnap = await db.collection(COLL_PHOTOS).where('tags', 'array-contains', tag).get();
        // Batch delete DB records (Throttled)
        const BATCH_SIZE = 400;
        const chunks = chunkArray(photosSnap.docs, BATCH_SIZE);

        for (const chunk of chunks) {
            const batch = db.batch();
            chunk.forEach((doc: any) => {
                batch.delete(doc.ref);
            });
            await batch.commit();
            await delay(500);
        }
        // Also remove tag
        await db.collection(COLL_TAGS).doc(tag).delete();
    },

    rebuildTagsFromPhotos: async (): Promise<{ totalTags: number, removed: number }> => {
        // 1. Get all tags from all photos
        const photosSnap = await db.collection(COLL_PHOTOS).get();
        const tagCounts = new Map<string, number>();

        photosSnap.forEach((doc: any) => {
            const p = doc.data();
            if (Array.isArray(p.tags)) {
                p.tags.forEach((t: string) => {
                    if (t) {
                        const count = tagCounts.get(t) || 0;
                        tagCounts.set(t, count + 1);
                    }
                });
            }
        });

        // 2. Get existing tags from DB to find what to remove
        const tagsSnap = await db.collection(COLL_TAGS).get();
        const existingTags = new Set<string>();
        tagsSnap.forEach((doc: any) => existingTags.add(doc.id));

        const batchSize = 400;
        let batch = db.batch();
        let opCount = 0;
        let removedCount = 0;

        // 3. Upsert tags found in photos
        for (const [tag, count] of tagCounts) {
            const ref = db.collection(COLL_TAGS).doc(tag);
            batch.set(ref, { id: tag, count: count }, { merge: true });
            opCount++;
            if (opCount >= batchSize) {
                await batch.commit();
                await delay(200);
                batch = db.batch();
                opCount = 0;
            }
        }

        // 4. Delete tags NOT in photos
        for (const existingTag of existingTags) {
            if (!tagCounts.has(existingTag)) {
                const ref = db.collection(COLL_TAGS).doc(existingTag);
                batch.delete(ref);
                removedCount++;
                opCount++;
                if (opCount >= batchSize) {
                    await batch.commit();
                    await delay(200);
                    batch = db.batch();
                    opCount = 0;
                }
            }
        }

        if (opCount > 0) {
            await batch.commit();
        }

        return { totalTags: tagCounts.size, removed: removedCount };
    },

    findCaseInsensitiveDuplicates: async (): Promise<{ normalized: string, variants: string[] }[]> => {
        const snap = await db.collection(COLL_TAGS).get();
        const tags = snap.docs.map((d: any) => d.id);
        const map = new Map<string, string[]>();
        
        tags.forEach(t => {
            const lower = t.toLowerCase();
            if (!map.has(lower)) map.set(lower, []);
            map.get(lower)?.push(t);
        });

        const duplicates: { normalized: string, variants: string[] }[] = [];
        map.forEach((variants, normalized) => {
            if (variants.length > 1) {
                duplicates.push({ normalized, variants });
            }
        });
        return duplicates;
    },

    // FILTERS
    getSavedFilters: async (): Promise<SavedFilter[]> => {
        const snap = await db.collection(COLL_SAVED_FILTERS).get();
        return snap.docs.map(doc => doc.data() as SavedFilter);
    },

    saveSavedFilter: async (filter: SavedFilter): Promise<void> => {
        await db.collection(COLL_SAVED_FILTERS).doc(filter.id).set(filter);
    },

    deleteSavedFilter: async (id: string): Promise<void> => {
        await db.collection(COLL_SAVED_FILTERS).doc(id).delete();
    },

    // UTILS
    checkDatabasePermissions: async (): Promise<{ success: boolean, message: string }> => {
        try {
            await db.collection('test_permissions').add({ timestamp: Date.now() });
            return { success: true, message: "Scrittura e lettura database funzionanti." };
        } catch (e: any) {
            return { success: false, message: "Errore permessi: " + e.message };
        }
    },

    initializeEmptyDatabase: async (): Promise<boolean> => {
        const menuDoc = await db.collection(COLL_MENU).doc(DOC_MENU).get();
        if (menuDoc.exists) return false; // Already initialized

        await StorageService.resetMenuToDefault();
        await StorageService.saveHomeConfig({
            carouselPhotoIds: [],
            maxCategories: 0,
            showCategories: true,
            isDevMode: false
        });
        return true;
    },

    cleanInvalidMenuCovers: async (): Promise<number> => {
        const menu = await StorageService.getMenu();
        const allPhotos = await StorageService.getPhotos();
        const validUrls = new Set(allPhotos.map(p => p.url));
        let removedCount = 0;

        const traverse = (items: MenuItem[]): MenuItem[] => {
            return items.map(item => {
                let newItem = { ...item };
                if (newItem.coverImageUrl && !validUrls.has(newItem.coverImageUrl)) {
                    newItem.coverImageUrl = undefined;
                    removedCount++;
                }
                if (newItem.children) {
                    newItem.children = traverse(newItem.children);
                }
                return newItem;
            });
        };

        const cleanedMenu = traverse(menu);
        await StorageService.saveMenu(cleanedMenu);
        return removedCount;
    },

    bulkUpdateVisibility: async (ids: string[], isVisible: boolean): Promise<void> => {
        const batchSize = 400;
        const chunks = chunkArray(ids, batchSize);
        
        for (const chunk of chunks) {
            const batch = db.batch();
            chunk.forEach(id => {
                const ref = db.collection(COLL_PHOTOS).doc(id);
                batch.update(ref, { isVisible });
            });
            await batch.commit();
            await delay(500); // Throttle
        }
    },

    // ... CSV & BULK OPERATIONS (as before) ...
    updateGpsFromCsv: async (file: File, overwriteGps: boolean, onProgress: (msg: string) => void): Promise<{ updated: number, missing: number, totalDbPhotos: number, totalCsvRows: number }> => {
        // ... implementation as existing ...
        onProgress("Lettura file CSV...");
        const text = await file.text();
        const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
        
        onProgress("Caricamento foto dal database...");
        const photos = await StorageService.getPhotos();
        const totalDbPhotos = photos.length;
        
        const mapByTitle = new Map<string, Photo>();
        photos.forEach(p => {
            mapByTitle.set(p.title.toLowerCase().trim(), p);
        });

        let updated = 0;
        let missing = 0;
        let validRows = 0;
        let batch = db.batch();
        let opCount = 0;

        const startIdx = lines[0].toLowerCase().includes('latitudine') ? 1 : 0;

        for (let i = startIdx; i < lines.length; i++) {
            const line = lines[i];
            let separator = ',';
            if (line.includes('\t')) separator = '\t';
            else if (line.includes(';')) separator = ';';
            
            const parts = line.split(separator).map(p => p.trim());
            if (parts.length < 3) continue; 

            const originalName = parts[1];
            const hashFilename = parts[2];
            let rawLat = parts[3];
            let rawLng = parts[4];

            if (!originalName || !hashFilename) continue;
            validRows++;

            const parseCoordinate = (val: string): number | null => {
                if (!val) return null;
                const clean = val.replace(/\./g, '').replace(',', '.');
                if ((val.match(/\./g) || []).length > 1) {
                    const digits = val.replace(/\./g, '');
                    const intPart = digits.substring(0, 2);
                    const decPart = digits.substring(2);
                    return parseFloat(`${intPart}.${decPart}`);
                }
                const p = parseFloat(val.replace(',', '.'));
                return isNaN(p) ? null : p;
            };

            const lat = parseCoordinate(rawLat);
            const lng = parseCoordinate(rawLng);
            const hasGpsInCsv = lat !== null && lng !== null;

            let match = photos.find(p => p.title.toLowerCase().includes(hashFilename.toLowerCase()));
            if (!match) {
                match = mapByTitle.get(originalName.toLowerCase());
                if (!match) {
                    match = photos.find(p => p.url.includes(hashFilename));
                }
            }

            if (match) {
                const ref = db.collection(COLL_PHOTOS).doc(match.id);
                const updates: any = { originalFilename: originalName };

                if (hasGpsInCsv && overwriteGps) {
                    updates.gps = { lat, lng };
                }

                batch.update(ref, updates);
                updated++;
                opCount++;
            } else {
                missing++;
            }

            if (opCount >= 400) {
                await batch.commit();
                await delay(500); // Throttle
                batch = db.batch();
                opCount = 0;
                onProgress(`💾 Salvataggio batch...`);
            }
        }

        if (opCount > 0) {
            await batch.commit();
            await delay(500);
        }

        return { updated, missing, totalDbPhotos, totalCsvRows: validRows };
    },

    applyHistoricalData: async (): Promise<{ updated: number, missing: { name: string }[] }> => {
        const photos = await StorageService.getPhotos();
        const mapByFilename = new Map<string, Photo>();
        
        photos.forEach(p => {
            const cleanTitle = p.title.toLowerCase().trim();
            mapByFilename.set(cleanTitle, p);
            
            // Also map by URL hash if possible
            try {
                const urlParts = p.url.split('%2F').pop()?.split('?')[0];
                if (urlParts) mapByFilename.set(urlParts.toLowerCase(), p);
            } catch(e) {}
        });

        let updated = 0;
        const missing: { name: string }[] = [];
        const batch = db.batch();
        let opCount = 0;

        for (const record of RAW_HISTORICAL_DATA) {
            const target = record.filename.toLowerCase();
            const match = mapByFilename.get(target);

            if (match) {
                // Parse date "DD/MM/YYYY HH:mm"
                const [d, t] = record.date.split(' ');
                const [day, month, year] = d.split('/');
                const [hour, minute] = t.split(':');
                const dateObj = new Date(parseInt(year), parseInt(month)-1, parseInt(day), parseInt(hour), parseInt(minute));
                
                const ref = db.collection(COLL_PHOTOS).doc(match.id);
                batch.update(ref, {
                    shootDate: dateObj.toISOString(),
                    order: record.order
                });
                
                updated++;
                opCount++;
            } else {
                missing.push({ name: record.filename });
            }

            if (opCount >= 400) {
                await batch.commit();
                await delay(500); // Throttle
                opCount = 0;
            }
        }

        if (opCount > 0) {
            await batch.commit();
            await delay(500);
        }
        return { updated, missing };
    },

    applyExcelUpdate: async (jsonData: any[]): Promise<{ updated: number, missing: any[] }> => {
        const photos = await StorageService.getPhotos();
        let updated = 0;
        const missing: any[] = [];
        const batch = db.batch();
        let opCount = 0;

        for (const row of jsonData) {
            // Assume row has 'ID', 'Title', or 'Filename' column
            const id = row.ID || row.id;
            let match = photos.find(p => p.id === id);
            
            if (!match && row.Filename) {
                match = photos.find(p => p.title.toLowerCase().includes(row.Filename.toLowerCase()));
            }

            if (match) {
                const updates: any = {};
                if (row.Title) updates.title = row.Title;
                if (row.Description) updates.description = row.Description;
                if (row.Lat && row.Lng) updates.gps = { lat: row.Lat, lng: row.Lng };
                
                const ref = db.collection(COLL_PHOTOS).doc(match.id);
                batch.update(ref, updates);
                updated++;
                opCount++;
            } else {
                missing.push(row);
            }

            if (opCount >= 400) {
                await batch.commit();
                await delay(500); // Throttle
                opCount = 0;
            }
        }
        if (opCount > 0) {
            await batch.commit();
            await delay(500);
        }
        return { updated, missing };
    },

    applyShootDateFromCsv: async (file: File, onProgress: (msg: string) => void): Promise<{ updated: number }> => {
        onProgress("Lettura file CSV...");
        const text = await file.text();
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        
        onProgress("Caricamento DB...");
        const photos = await StorageService.getPhotos();
        const batch = db.batch();
        let count = 0;
        let opCount = 0;

        for (const line of lines) {
            const parts = line.split(/[;,]/); // Split by ; or ,
            if (parts.length < 2) continue;
            
            const filename = parts[0].trim().toLowerCase();
            const dateStr = parts[1].trim(); // Expect ISO or parsable string
            
            const match = photos.find(p => p.title.toLowerCase().includes(filename));
            if (match) {
                const d = new Date(dateStr);
                if (!isNaN(d.getTime())) {
                    batch.update(db.collection(COLL_PHOTOS).doc(match.id), { shootDate: d.toISOString() });
                    count++;
                    opCount++;
                }
            }
            
            if (opCount >= 400) {
                await batch.commit();
                await delay(500); // Throttle
                opCount = 0;
            }
        }
        if (opCount > 0) {
            await batch.commit();
            await delay(500);
        }
        return { updated: count };
    },

    applyTagsAndDescriptionFromCsv: async (file: File, onProgress: (msg: string) => void): Promise<{ updated: number }> => {
        onProgress("Lettura CSV...");
        const text = await file.text();
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        
        const photos = await StorageService.getPhotos();
        const batch = db.batch();
        let count = 0;
        let opCount = 0;

        for (const line of lines) {
            const parts = line.split(/[;,]/);
            if (parts.length < 2) continue;
            
            const filename = parts[0].trim().toLowerCase();
            // Assume format: Filename;Tag1,Tag2;Description
            const tagsPart = parts[1] || '';
            const descPart = parts[2] || '';
            
            const match = photos.find(p => p.title.toLowerCase().includes(filename));
            if (match) {
                const newTags = tagsPart.split('|').map(t => t.trim()).filter(t => t);
                const updates: any = {};
                
                if (newTags.length > 0) {
                    updates.tags = Array.from(new Set([...match.tags, ...newTags]));
                }
                if (descPart) {
                    updates.description = descPart.trim();
                }
                
                if (Object.keys(updates).length > 0) {
                    batch.update(db.collection(COLL_PHOTOS).doc(match.id), updates);
                    count++;
                    opCount++;
                }
            }
            if (opCount >= 400) {
                await batch.commit();
                await delay(500); // Throttle
                opCount = 0;
            }
        }
        if (opCount > 0) {
            await batch.commit();
            await delay(500);
        }
        return { updated: count };
    },

    backupStorageToZip: async (onProgress: (msg: string) => void): Promise<void> => {
        onProgress("Inizializzazione ZIP...");
        
        onProgress("Elenco file storage...");
        const allFiles = await StorageService.listAllFilesRecursive('');
        const totalFiles = allFiles.length;
        onProgress(`Trovati ${totalFiles} file.`);
        
        const BLOCK_SIZE = 3000;
        const totalBatches = Math.ceil(totalFiles / BLOCK_SIZE);

        for (let i = 0; i < totalBatches; i++) {
            const zip = new JSZip();
            const start = i * BLOCK_SIZE;
            const end = Math.min(start + BLOCK_SIZE, totalFiles);
            const chunk = allFiles.slice(start, end);
            
            onProgress(`Elaborazione Blocco ${i + 1}/${totalBatches} (${chunk.length} file)...`);

            let processedInChunk = 0;
            for (const file of chunk) {
                try {
                    // Fetch file content
                    const response = await fetch(file.url);
                    if (!response.ok) throw new Error(`HTTP ${response.status}`);
                    const blob = await response.blob();
                    
                    // Add to zip (preserve path)
                    zip.file(file.fullPath, blob);
                    processedInChunk++;
                    
                    // Update progress globally
                    if (processedInChunk % 20 === 0) {
                        onProgress(`Scaricati ${start + processedInChunk}/${totalFiles} file (Blocco ${i + 1})...`);
                    }
                } catch (e: any) {
                    onProgress(`Errore file ${file.name}: ${e.message}`);
                }
            }
            
            onProgress(`Generazione file ZIP Blocco ${i + 1}...`);
            const content = await zip.generateAsync({ type: "blob" });
            
            // Save
            const a = document.createElement("a");
            a.href = URL.createObjectURL(content);
            const suffix = totalBatches > 1 ? `_part${i + 1}` : '';
            a.download = `backup_storage_${new Date().toISOString().slice(0,10)}${suffix}.zip`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            
            // Small delay to allow download start before heavy processing of next chunk might interfere (though JS is single threaded)
            await new Promise(r => setTimeout(r, 1000));
        }
        
        onProgress("Fatto! Download completati.");
    },

    restoreStorageFromZip: async (file: File, onProgress: (msg: string) => void): Promise<void> => {
        onProgress("Lettura ZIP...");
        const zip = await JSZip.loadAsync(file);
        const files = Object.keys(zip.files);
        
        onProgress(`Trovati ${files.length} file nel backup.`);
        
        let processed = 0;
        for (const filename of files) {
            const zipEntry = zip.files[filename];
            if (zipEntry.dir) continue;
            
            try {
                const blob = await zipEntry.async("blob");
                const ref = storage.ref(filename); // Use path from zip
                await ref.put(blob);
                
                processed++;
                if (processed % 10 === 0) onProgress(`Caricati ${processed}/${files.length}...`);
            } catch (e: any) {
                onProgress(`Errore caricamento ${filename}: ${e.message}`);
            }
        }
        onProgress("Ripristino completato!");
    },

    saveToLocalFolder: async (dirHandle: any, onProgress: (msg: string) => void): Promise<void> => {
        // Requires File System Access API (Chrome/Edge only)
        const allFiles = await StorageService.listAllFilesRecursive('');
        onProgress(`Trovati ${allFiles.length} file.`);
        
        for (const file of allFiles) {
            try {
                const response = await fetch(file.url);
                const blob = await response.blob();
                
                // Create nested directories if needed
                const parts = file.fullPath.split('/');
                const fileName = parts.pop()!;
                
                let currentDir = dirHandle;
                for (const part of parts) {
                    currentDir = await currentDir.getDirectoryHandle(part, { create: true });
                }
                
                const fileHandle = await currentDir.getFileHandle(fileName, { create: true });
                const writable = await fileHandle.createWritable();
                await writable.write(blob);
                await writable.close();
                
                onProgress(`Salvato: ${file.fullPath}`);
            } catch (e: any) {
                onProgress(`Errore ${file.fullPath}: ${e.message}`);
            }
        }
    },

    generateDownloadScript: async (type: 'win' | 'unix', onProgress?: (msg: string) => void): Promise<{ blob: Blob, filename: string }> => {
        // ... (Download script generation code) ...
        const fetchUrlsBatch = async (items: { name: string, fullPath: string, ref: firebase.storage.Reference }[]) => {
            const results = [];
            const BATCH = 50;
            for (let i = 0; i < items.length; i += BATCH) {
                const current = items.slice(i, i + BATCH);
                const promises = current.map(async (item) => {
                    try {
                        const url = await item.ref.getDownloadURL();
                        return { fullPath: item.fullPath, url };
                    } catch (e) {
                        console.warn(`Skipping ${item.fullPath} (No Access/Missing)`);
                        return null;
                    }
                });
                const fetched = await Promise.all(promises);
                results.push(...fetched.filter((i): i is { fullPath: string, url: string } => i !== null));
            }
            return results;
        };

        const createWinContent = (files: { fullPath: string, url: string }[]) => {
            let c = "# PowerShell Download Script\n$ErrorActionPreference = 'Continue'\n\n";
            files.forEach(f => {
                const path = f.fullPath.replace(/\//g, '\\').replace(/'/g, "''");
                const dir = path.substring(0, path.lastIndexOf('\\'));
                c += `if (-not (Test-Path "${path}")) {\n`;
                c += `    if (-not (Test-Path "${dir}")) { New-Item -ItemType Directory -Force -Path "${dir}" | Out-Null }\n`;
                c += `    Write-Host "Downloading ${path}..."\n`;
                c += `    try {\n`;
                c += `        Invoke-WebRequest -Uri "${f.url}" -OutFile "${path}"\n`;
                c += `    } catch {\n`;
                c += `        Write-Host "Error downloading ${path}: $_" -ForegroundColor Red\n`;
                c += `    }\n`;
                c += `} else {\n`;
                c += `    Write-Host "Skipping ${path} (Exists)" -ForegroundColor Gray\n`;
                c += `}\n`;
            });
            return c;
        };

        const createUnixContent = (files: { fullPath: string, url: string }[]) => {
            let c = "#!/bin/bash\n\n";
            files.forEach(f => {
                const dir = f.fullPath.substring(0, f.fullPath.lastIndexOf('/')).replace(/"/g, '\\"');
                const safePath = f.fullPath.replace(/"/g, '\\"');
                c += `if [ ! -f "${safePath}" ]; then\n`;
                c += `  mkdir -p "${dir}"\n`;
                c += `  echo "Downloading ${safePath}..."\n`;
                c += `  curl -L "${f.url}" -o "${safePath}"\n`;
                c += `else\n`;
                c += `  echo "Skipping ${safePath} (Exists)"\n`;
                c += `fi\n`;
            });
            return c;
        };

        if(onProgress) onProgress("Scansione elenco file Storage...");
        const allRefs = await StorageService.listAllPathsRecursive('');
        
        if(onProgress) onProgress(`Trovati ${allRefs.length} file. Inizio generazione script...`);

        const CHUNK_SIZE = 2500; 
        const ext = type === 'win' ? 'ps1' : 'sh';
        const generator = type === 'win' ? createWinContent : createUnixContent;

        if (allRefs.length <= CHUNK_SIZE) {
            if(onProgress) onProgress(`Recupero URL di download per ${allRefs.length} file...`);
            const resolved = await fetchUrlsBatch(allRefs);
            const content = generator(resolved);
            return { blob: new Blob([content], { type: "text/plain" }), filename: `download_all.${ext}` };
        } else {
            const zip = new JSZip();
            const chunks = chunkArray(allRefs, CHUNK_SIZE);
            const total = chunks.length;

            if(onProgress) onProgress(`File numerosi. Generazione di un archivio ZIP con ${total} script parziali.`);

            for (let i = 0; i < total; i++) {
                if(onProgress) onProgress(`Parte ${i+1}/${total}: Recupero URL...`);
                const resolved = await fetchUrlsBatch(chunks[i]);
                
                if(onProgress) onProgress(`Parte ${i+1}/${total}: Scrittura script...`);
                const content = generator(resolved);
                zip.file(`download_part_${i+1}.${ext}`, content);
            }

            if (type === 'win') {
                const runner = `# PowerShell Master Runner
$ErrorActionPreference = 'Stop'
Write-Host "Avvio Download Sequenziale a Coppie..." -ForegroundColor Cyan
$scripts = Get-ChildItem "download_part_*.ps1" | Sort-Object { [int]($_.BaseName -split '_')[-1] }
for ($i = 0; $i -lt $scripts.Count; $i+=2) {
    $p1 = $scripts[$i]
    $p2 = if (($i+1) -lt $scripts.Count) { $scripts[$i+1] } else { $null }
    $jobs = @()
    if ($p1) {
        Write-Host "Avvio: $($p1.Name)" -ForegroundColor Green
        $jobs += Start-Process powershell -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File \`"$($p1.FullName)\`"" -PassThru
    }
    if ($p2) {
        Write-Host "Avvio: $($p2.Name)" -ForegroundColor Green
        $jobs += Start-Process powershell -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File \`"$($p2.FullName)\`"" -PassThru
    }
    if ($jobs.Count -gt 0) {
        $jobs | ForEach-Object { $_.WaitForExit() }
    }
}
Write-Host "Tutti i download completati!" -ForegroundColor Cyan
Read-Host "Premi Invio per uscire"
`;
                zip.file('run_all.ps1', runner);
            } else {
                const runner = `#!/bin/bash
echo "Avvio Download a Coppie..."
files=($(ls download_part_*.sh | sort -V))
total=\${#files[@]}
for (( i=0; i<total; i+=2 )); do
    f1="\${files[i]}"
    f2="\${files[i+1]}"
    pids=""
    if [ -f "$f1" ]; then
        echo "Avvio $f1..."
        chmod +x "$f1"
        ./"$f1" &
        pids="$pids $!"
    fi
    if [ ! -z "$f2" ] && [ -f "$f2" ]; then
        echo "Avvio $f2..."
        chmod +x "$f2"
        ./"$f2" &
        pids="$pids $!"
    fi
    for pid in $pids; do
        wait $pid
    done
done
echo "Tutti i download completati!"
`;
                zip.file('run_all.sh', runner);
            }

            if(onProgress) onProgress("Compressione archivio ZIP finale...");
            const zipBlob = await zip.generateAsync({ type: "blob" });
            return { blob: zipBlob, filename: `download_scripts.zip` };
        }
    }
};