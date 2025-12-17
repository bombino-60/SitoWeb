
import { supabase } from '../supabaseClient';
import { Photo, MenuItem, SavedFilter, TagMeta, HomeConfig, AllowedUser } from '../types';
import { RAW_MENU_TREE } from '../utils/initialMenuData';
import { RAW_HISTORICAL_DATA } from '../utils/migrationData';
import JSZip from 'jszip';
import { TagUtils } from '../utils/tagUtils';

// --- CONSTANTS ---
const TABLE_PHOTOS = 'photos';
const TABLE_TAGS = 'tags';
const TABLE_SETTINGS = 'settings';
const TABLE_FILTERS = 'saved_filters'; 
const TABLE_USERS = 'users';

const BUCKET_PHOTOS = 'photos'; 

const MENU_ROW_ID = 'main_menu';
const HOME_CONFIG_ID = 'home_config';

const INITIAL_MENU: MenuItem[] = [
    { id: 'm1', label: 'Tutti i Lavori', tagFilter: 'all', tags: [], filterLogic: 'OR', isActive: true, isVisible: true, isPrivate: false, useTags: true, children: [] }
];

// --- HELPERS ---

const dataURItoBlob = (dataURI: string) => {
  try {
      const byteString = atob(dataURI.split(',')[1]);
      const mimeString = dataURI.split(',')[0].split(':')[1].split(';')[0];
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }
      return new Blob([ab], {type: mimeString});
  } catch (e) {
      console.error("Error converting DataURI to Blob", e);
      throw new Error("Formato immagine non valido (DataURI corrotto).");
  }
};

const chunkArray = <T>(array: T[], size: number): T[][] => {
    const chunked: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
        chunked.push(array.slice(i, i + size));
    }
    return chunked;
};

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const updateTagCounts = async (tags: string[], change: number) => {
    if (!tags || tags.length === 0) return;
    const uniqueTags = Array.from(new Set(tags));
    
    for (const tag of uniqueTags) {
        if (!tag) continue;
        
        const { data: currentData } = await supabase
            .from(TABLE_TAGS)
            .select('count')
            .eq('id', tag)
            .maybeSingle();

        const newCount = (currentData?.count || 0) + change;

        if (newCount <= 0 && change < 0) {
             await supabase.from(TABLE_TAGS).delete().eq('id', tag); 
        } else {
            await supabase.from(TABLE_TAGS).upsert({ 
                id: tag, 
                count: Math.max(0, newCount), 
                last_updated: new Date().toISOString() 
            });
        }
    }
};

const fromDbPhoto = (row: any): Photo => {
    const dbCreatedAt = row.created_at;
    const dateObj = dbCreatedAt ? new Date(dbCreatedAt) : new Date();
    
    return {
        id: row.id,
        url: row.url,
        title: row.title || 'Senza titolo',
        tags: row.tags || [],
        createdAt: dateObj.getTime(),
        gps: row.gps,
        order: row.sort_order ?? 0, 
        date: dbCreatedAt, 
        shootDate: row.shoot_date, 
        isVisible: row.is_visible ?? true,
        description: row.description,
        width: row.width,
        height: row.height,
        sizeInBytes: row.size_in_bytes,
        originalFilename: row.original_filename,
        isTextOnly: row.is_text_only || false,
        textContent: row.text_content,
        categoryOrders: row.category_orders || {}, 
        objectPosition: row.object_position,
        scale: row.scale
    };
};

const toDbPhoto = (p: Photo) => {
    let creationDateStr = p.date;
    if (!creationDateStr && p.createdAt) {
        creationDateStr = new Date(p.createdAt).toISOString();
    } else if (!creationDateStr) {
        creationDateStr = new Date().toISOString();
    }

    return {
        id: p.id,
        url: p.url,
        title: p.title,
        tags: p.tags,
        created_at: creationDateStr, 
        shoot_date: p.shootDate || null,
        gps: p.gps || null,
        sort_order: p.order || 0,
        is_visible: p.isVisible !== false,
        description: p.description || null,
        width: p.width || null,
        height: p.height || null,
        size_in_bytes: p.sizeInBytes || null,
        original_filename: p.originalFilename || null,
        is_text_only: p.isTextOnly || false,
        text_content: p.textContent || null,
        category_orders: p.categoryOrders || {},
        object_position: p.objectPosition || null,
        scale: p.scale || null
    };
};

const toDbPhotoPartial = (p: Partial<Photo>) => {
    const mapped: any = {};
    if (p.url !== undefined) mapped.url = p.url;
    if (p.title !== undefined) mapped.title = p.title;
    if (p.tags !== undefined) mapped.tags = p.tags;
    if (p.description !== undefined) mapped.description = p.description;
    if (p.gps !== undefined) mapped.gps = p.gps;
    if (p.order !== undefined) mapped.sort_order = p.order;
    if (p.isVisible !== undefined) mapped.is_visible = p.isVisible;
    if (p.width !== undefined) mapped.width = p.width;
    if (p.height !== undefined) mapped.height = p.height;
    if (p.sizeInBytes !== undefined) mapped.size_in_bytes = p.sizeInBytes;
    if (p.originalFilename !== undefined) mapped.original_filename = p.originalFilename;
    if (p.isTextOnly !== undefined) mapped.is_text_only = p.isTextOnly;
    if (p.textContent !== undefined) mapped.text_content = p.textContent;
    if (p.categoryOrders !== undefined) mapped.category_orders = p.categoryOrders;
    if (p.objectPosition !== undefined) mapped.object_position = p.objectPosition;
    if (p.scale !== undefined) mapped.scale = p.scale;
    if (p.shootDate !== undefined) mapped.shoot_date = p.shootDate;
    if (p.date !== undefined) mapped.created_at = p.date;
    return mapped;
};

// --- CORE FUNCTIONS ---

const checkDatabasePermissions = async (): Promise<{success: boolean, message: string}> => {
    try {
        const { error } = await supabase.from(TABLE_PHOTOS).select('id').limit(1);
        if (error) throw error;
        return { success: true, message: "Connessione Supabase: OK" };
    } catch (e: any) {
        console.error("Permission Check Failed:", e);
        let msg = e.message;
        if (msg && (msg.includes("Unexpected token") || msg.includes("JSON") || msg.includes("<"))) {
            msg = "Risposta invalida (HTML). Verifica URL/Key Supabase.";
        }
        return { success: false, message: `Errore Supabase: ${msg}` };
    }
};

const getPhotos = async (): Promise<Photo[]> => {
    try {
        const { data, error } = await supabase
            .from(TABLE_PHOTOS)
            .select('*')
            .order('sort_order', { ascending: false });

        if (error) throw error;
        return (data || []).map(fromDbPhoto);
    } catch (error: any) {
        console.error("Supabase getPhotos error:", error.message);
        return [];
    }
};

const getPhotosByIds = async (ids: string[]): Promise<Photo[]> => {
    if (ids.length === 0) return [];
    const validDbIds = ids.filter(id => !id.includes('/') && !id.startsWith('http'));
    if (validDbIds.length === 0) return [];

    const { data, error } = await supabase
        .from(TABLE_PHOTOS)
        .select('*')
        .in('id', validDbIds);

    if (error) return [];
    return (data || []).map(fromDbPhoto);
};

const savePhoto = async (photo: Photo): Promise<void> => {
    try {
        let finalUrl = photo.url;

        if (photo.url.startsWith('data:')) {
            const blob = dataURItoBlob(photo.url);
            const ext = blob.type.split('/')[1] || 'jpg';
            const fileName = `${Date.now()}_${photo.id}.${ext}`;
            
            const { error } = await supabase.storage
                .from(BUCKET_PHOTOS)
                .upload(fileName, blob, { contentType: blob.type, upsert: true });
            
            if (error) throw error;

            const { data: publicData } = supabase.storage
                .from(BUCKET_PHOTOS)
                .getPublicUrl(fileName);
                
            finalUrl = publicData.publicUrl;
        }

        const validTags = TagUtils.validateAndNormalizeTags(photo.tags);
        
        const payload = toDbPhoto({
            ...photo,
            url: finalUrl,
            tags: validTags
        });

        const { error } = await supabase.from(TABLE_PHOTOS).upsert(payload);
        if (error) throw error;

        await updateTagCounts(validTags, 1);

    } catch (error: any) {
        console.error("Supabase savePhoto error:", error);
        let msg = error.message || "Errore sconosciuto";
        
        // Handle HTML response error (typically 404/500/502 from Supabase Proxy)
        if (msg.includes("Unexpected token") || msg.includes("is not valid JSON") || msg.includes("<")) {
            msg = "Errore Critico: Risposta non valida dal server Supabase. Il progetto potrebbe essere in pausa o eliminato, oppure le credenziali (URL/Key) sono errate.";
        }
        
        throw new Error(msg);
    }
};

const updatePhoto = async (updatedPhoto: Photo): Promise<void> => {
    try {
        const { data: oldData, error: fetchError } = await supabase
            .from(TABLE_PHOTOS)
            .select('tags')
            .eq('id', updatedPhoto.id)
            .single();
            
        if (fetchError) throw fetchError;

        const oldTags: string[] = oldData?.tags || [];
        const validNewTags = TagUtils.validateAndNormalizeTags(updatedPhoto.tags);

        const payload = toDbPhoto(updatedPhoto);
        const { created_at, ...updatePayload } = payload; 

        const { error } = await supabase
            .from(TABLE_PHOTOS)
            .update(updatePayload)
            .eq('id', updatedPhoto.id);

        if (error) throw error;

        const newTagsSet = new Set(validNewTags);
        const oldTagsSet = new Set(oldTags);
        
        const addedTags = validNewTags.filter(x => !oldTagsSet.has(x));
        const removedTags = oldTags.filter(x => !newTagsSet.has(x));
        
        await updateTagCounts(addedTags, 1);
        await updateTagCounts(removedTags, -1);
        
    } catch (e: any) {
        console.error("Error updating photo", e.message);
        throw new Error(e.message);
    }
};

const bulkUpdatePhotos = async (updates: { id: string, data: Partial<Photo> }[]): Promise<void> => {
    const CONCURRENCY = 10;
    for (let i = 0; i < updates.length; i += CONCURRENCY) {
        const chunk = updates.slice(i, i + CONCURRENCY);
        await Promise.all(chunk.map(u => 
            supabase.from(TABLE_PHOTOS).update(toDbPhotoPartial(u.data)).eq('id', u.id)
        ));
    }
};

const deletePhoto = async (id: string): Promise<void> => {
    try {
        const { data: photoData, error: fetchError } = await supabase
            .from(TABLE_PHOTOS)
            .select('tags, url')
            .eq('id', id)
            .single();
        
        if (fetchError && fetchError.code !== 'PGRST116') throw fetchError;
        
        const { error } = await supabase
            .from(TABLE_PHOTOS)
            .delete()
            .eq('id', id);

        if (error) throw error;
        
        if (photoData && photoData.tags) {
            await updateTagCounts(photoData.tags, -1);
        }
        
        if (photoData?.url) {
            try {
                if (photoData.url.includes(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)) {
                    const path = photoData.url.split(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)[1];
                    if (path) {
                        await supabase.storage.from(BUCKET_PHOTOS).remove([decodeURIComponent(path)]);
                    }
                }
            } catch(e) {}
        }

    } catch (error: any) {
        console.error("Supabase deletePhoto error:", error.message);
        throw new Error(error.message);
    }
};

const deleteAllPhotos = async (): Promise<void> => {
    const { data } = await supabase.from(TABLE_PHOTOS).select('id');
    if (data) {
        const ids = data.map(d => d.id);
        const BATCH = 100;
        for(let i=0; i<ids.length; i+=BATCH) {
            await supabase.from(TABLE_PHOTOS).delete().in('id', ids.slice(i, i+BATCH));
        }
    }
    await supabase.from(TABLE_TAGS).delete().gte('count', 0); 
};

const replacePhotoFile = async (photoId: string, newFile: File): Promise<{ url: string, width: number, height: number, sizeInBytes: number, originalFilename: string, title: string }> => {
    const { data: currentPhoto } = await supabase.from(TABLE_PHOTOS).select('url').eq('id', photoId).single();
    
    const timestamp = Date.now();
    const fileName = `${timestamp}_${newFile.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
    const { error } = await supabase.storage.from(BUCKET_PHOTOS).upload(fileName, newFile, { upsert: true });
    if (error) throw new Error(error.message);
    
    const { data: publicData } = supabase.storage.from(BUCKET_PHOTOS).getPublicUrl(fileName);
    const newUrl = publicData.publicUrl;

    if (currentPhoto && currentPhoto.url && currentPhoto.url.includes(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)) {
        try {
            const oldPath = currentPhoto.url.split(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)[1];
            if (oldPath) await supabase.storage.from(BUCKET_PHOTOS).remove([decodeURIComponent(oldPath)]);
        } catch(e) {}
    }

    let width = 0;
    let height = 0;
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
    } catch(e) {}

    const dbUpdates = {
        url: newUrl,
        width,
        height,
        size_in_bytes: newFile.size,
        original_filename: newFile.name,
        title: newFile.name
    };

    await supabase.from(TABLE_PHOTOS).update(dbUpdates).eq('id', photoId);
    
    return { 
        url: newUrl,
        width,
        height,
        sizeInBytes: newFile.size,
        originalFilename: newFile.name,
        title: newFile.name
    };
};

const listContents = async (path: string): Promise<{ folders: string[], files: { name: string, fullPath: string, url: string }[] }> => {
    const { data, error } = await supabase.storage.from(BUCKET_PHOTOS).list(path);
    if (error) return { folders: [], files: [] };
    
    const folders: string[] = [];
    const files: any[] = [];
    
    data.forEach(item => {
        if (!item.id) { 
            folders.push(item.name);
        } else {
            const fullPath = path ? `${path}/${item.name}` : item.name;
            const { data: pub } = supabase.storage.from(BUCKET_PHOTOS).getPublicUrl(fullPath);
            files.push({ name: item.name, fullPath, url: pub.publicUrl });
        }
    });
    
    return { folders, files };
};

const listAllFilesRecursive = async (path: string): Promise<{ name: string, fullPath: string, url: string }[]> => {
    let allFiles: { name: string, fullPath: string, url: string }[] = [];
    const queue = [path];

    while (queue.length > 0) {
        const currentPath = queue.shift() || '';
        const { data, error } = await supabase.storage.from(BUCKET_PHOTOS).list(currentPath, { limit: 1000 });
        
        if (error || !data) {
            console.error('Error listing files:', error);
            continue;
        }

        for (const item of data) {
            const itemFullPath = currentPath ? `${currentPath}/${item.name}` : item.name;
            if (!item.id) {
                queue.push(itemFullPath);
            } else {
                const { data: pub } = supabase.storage.from(BUCKET_PHOTOS).getPublicUrl(itemFullPath);
                allFiles.push({
                    name: item.name,
                    fullPath: itemFullPath,
                    url: pub.publicUrl
                });
            }
        }
    }
    return allFiles;
};

const listAllPathsRecursive = async (path: string): Promise<{ name: string, fullPath: string }[]> => {
    let allFiles: { name: string, fullPath: string }[] = [];
    const queue = [path];

    while (queue.length > 0) {
        const currentPath = queue.shift() || '';
        const { data, error } = await supabase.storage.from(BUCKET_PHOTOS).list(currentPath, { limit: 1000 });
        
        if (error || !data) {
            console.error('Error listing files:', error);
            continue;
        }

        for (const item of data) {
            const itemFullPath = currentPath ? `${currentPath}/${item.name}` : item.name;
            if (!item.id) {
                queue.push(itemFullPath);
            } else {
                allFiles.push({
                    name: item.name,
                    fullPath: itemFullPath
                });
            }
        }
    }
    return allFiles;
};

const uploadFileToPath = async (file: File, path: string): Promise<string> => {
    const cleanPath = path.replace(/^\/+/, '').replace(/\/+$/, '').replace(/\/+/g, '/');
    const fileName = cleanPath ? `${cleanPath}/${file.name}` : file.name;
    const { data, error } = await supabase.storage.from(BUCKET_PHOTOS).upload(fileName, file, { upsert: true });
    if (error) throw new Error(error.message);
    const { data: publicData } = supabase.storage.from(BUCKET_PHOTOS).getPublicUrl(fileName);
    return publicData.publicUrl;
};

const uploadFilesToStorageBucket = async (files: File[], folder: 'photos' | 'covers' | 'assets', onProgress: (msg: string) => void): Promise<void> => {
    let uploaded = 0;
    const total = files.length;

    for (const file of files) {
        try {
            await uploadFileToPath(file, `${folder}/`);
            uploaded++;
            if (uploaded % 5 === 0 || uploaded === total) {
                onProgress(`Caricato ${uploaded}/${total}: ${file.name}`);
            }
        } catch (e: any) {
            onProgress(`❌ Errore file ${file.name}: ${e.message}`);
        }
    }
};

const createFolder = async (path: string, folderName: string): Promise<void> => {
    const cleanPath = path.replace(/\/+$/, '');
    const fullPath = cleanPath ? `${cleanPath}/${folderName}/.keep` : `${folderName}/.keep`;
    const dummy = new Blob([''], { type: 'text/plain' });
    await supabase.storage.from(BUCKET_PHOTOS).upload(fullPath, dummy);
};

const deleteFileFromUrl = async (url: string): Promise<void> => {
    try {
        if (url.includes(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)) {
            const path = url.split(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)[1];
            if (path) {
                await supabase.storage.from(BUCKET_PHOTOS).remove([decodeURIComponent(path)]);
            }
        }
    } catch(e) {}
};

const uploadSiteLogo = async (file: File) => uploadFileToPath(file, 'assets');
const uploadCustomCover = async (file: File) => uploadFileToPath(file, 'covers');

const uploadMenuCover = async (menuId: string, base64Data: string, index: number): Promise<string> => {
    const blob = dataURItoBlob(base64Data);
    const fileName = `menu_covers/${menuId}_${index}.jpg`;
    const { error } = await supabase.storage.from(BUCKET_PHOTOS).upload(fileName, blob, { contentType: 'image/jpeg', upsert: true });
    if(error) throw error;
    const { data } = supabase.storage.from(BUCKET_PHOTOS).getPublicUrl(fileName);
    return data.publicUrl;
};

const getAllCovers = async (): Promise<string[]> => {
    const res = await listContents('covers');
    return res.files.map(f => f.url);
};

const getHomeConfig = async (): Promise<HomeConfig> => {
    const { data } = await supabase.from(TABLE_SETTINGS).select('*').eq('id', HOME_CONFIG_ID).maybeSingle();
    
    let configVal = data?.value;
    if (typeof configVal === 'string') {
        try {
            configVal = JSON.parse(configVal);
        } catch (e) {
            console.error("Error parsing home config JSON:", e);
        }
    }

    const config = (configVal as HomeConfig) || { carouselPhotoIds: [], maxCategories: 0, showCategories: true };
    if (config.isDevMode === undefined) config.isDevMode = true;
    return config;
};

const saveHomeConfig = async (config: HomeConfig): Promise<void> => {
    await supabase.from(TABLE_SETTINGS).upsert({ id: HOME_CONFIG_ID, value: config });
};

const getMenu = async (): Promise<MenuItem[]> => {
    try {
        const { data, error } = await supabase.from(TABLE_SETTINGS).select('*').eq('id', MENU_ROW_ID).maybeSingle();
        if (error || !data) return INITIAL_MENU;
        
        let value = data.value;
        if (typeof value === 'string') {
             try {
                value = JSON.parse(value);
             } catch (e) {
                console.error("Error parsing menu JSON:", e);
             }
        }

        const items = value?.items;
        return Array.isArray(items) ? items : INITIAL_MENU;
    } catch (error) {
        return INITIAL_MENU;
    }
};

const saveMenu = async (menu: MenuItem[]): Promise<void> => {
    const { error } = await supabase.from(TABLE_SETTINGS).upsert({ id: MENU_ROW_ID, value: { items: menu } });
    if (error) throw new Error(error.message);
};

const resetMenuToDefault = async (): Promise<void> => {
    const convert = (obj: any): MenuItem[] => {
        if (Array.isArray(obj)) {
            return obj.map(label => ({
                id: crypto.randomUUID(),
                label: label,
                tagFilter: label.toLowerCase().replace(/\s+/g, '-'),
                tags: [label.toLowerCase().replace(/\s+/g, '-')],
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
            useTags: false,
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
    await saveMenu(defaultMenu);
};

const getUsers = async (): Promise<AllowedUser[]> => {
    const { data } = await supabase.from(TABLE_USERS).select('*');
    return (data || []) as AllowedUser[];
};

const addUser = async (email: string, username: string, tempPassword?: string): Promise<void> => {
    const id = email.toLowerCase();
    await supabase.from(TABLE_USERS).upsert({ 
        id, 
        email, 
        username, 
        role: 'editor', 
        addedAt: Date.now(),
        tempPassword: tempPassword || null,
        mustChangePassword: !!tempPassword
    });
};

const updateUser = async (id: string, updates: Partial<AllowedUser>): Promise<void> => {
    await supabase.from(TABLE_USERS).update(updates).eq('id', id);
};

const deleteUser = async (id: string): Promise<void> => {
    await supabase.from(TABLE_USERS).delete().eq('id', id);
};

const getAllTags = async (): Promise<TagMeta[]> => {
    const { data } = await supabase.from(TABLE_TAGS).select('*');
    return (data || []).map((d: any) => ({ id: d.id, count: d.count }));
};

const addTag = async (tag: string): Promise<void> => {
    await supabase.from(TABLE_TAGS).upsert({ id: tag, count: 0 }, { onConflict: 'id' });
};

const renameTag = async (oldTag: string, newTag: string): Promise<void> => {
    const { data: oldData } = await supabase.from(TABLE_TAGS).select('count').eq('id', oldTag).maybeSingle();
    const count = oldData?.count || 0;
    await supabase.from(TABLE_TAGS).upsert({ id: newTag, count: count }, { onConflict: 'id' });

    const { data: photos } = await supabase.from(TABLE_PHOTOS).select('id, tags').contains('tags', [oldTag]);
    if (photos && photos.length > 0) {
         const updates = photos.map((p: any) => {
             const newTags = (p.tags || []).map((t: string) => t === oldTag ? newTag : t);
             const uniqueTags = Array.from(new Set(newTags));
             return { id: p.id, data: { tags: uniqueTags as string[] } };
         });
         await bulkUpdatePhotos(updates);
    }
    await supabase.from(TABLE_TAGS).delete().eq('id', oldTag);
};

const deleteTag = async (tag: string): Promise<void> => {
    const { data: photos } = await supabase.from(TABLE_PHOTOS).select('id, tags').contains('tags', [tag]);
    if (photos && photos.length > 0) {
        const updates = photos.map((p: any) => {
            const newTags = (p.tags || []).filter((t: string) => t !== tag);
            return { id: p.id, data: { tags: newTags as string[] } };
        });
        await bulkUpdatePhotos(updates);
    }
    await supabase.from(TABLE_TAGS).delete().eq('id', tag);
};

const deletePhotosByTag = async (tag: string): Promise<void> => {
    const { data: photos } = await supabase.from(TABLE_PHOTOS).select('id').contains('tags', [tag]);
    if (photos && photos.length > 0) {
        const ids = photos.map((p: any) => p.id);
        const BATCH = 100;
        for (let i = 0; i < ids.length; i += BATCH) {
            await supabase.from(TABLE_PHOTOS).delete().in('id', ids.slice(i, i + BATCH));
        }
    }
    await supabase.from(TABLE_TAGS).delete().eq('id', tag);
};

const rebuildTagsFromPhotos = async (): Promise<{ totalTags: number, removed: number }> => {
    const photosSnap = await supabase.from(TABLE_PHOTOS).select('tags');
    const tagCounts = new Map<string, number>();

    photosSnap.data?.forEach((p: any) => {
        if (Array.isArray(p.tags)) {
            p.tags.forEach((t: string) => {
                if (t) {
                    const count = tagCounts.get(t) || 0;
                    tagCounts.set(t, count + 1);
                }
            });
        }
    });

    const tagsSnap = await supabase.from(TABLE_TAGS).select('id');
    const existingTags = new Set<string>();
    tagsSnap.data?.forEach((d: any) => existingTags.add(d.id));

    let removedCount = 0;

    const upserts = Array.from(tagCounts.entries()).map(([id, count]) => ({ id, count }));
    for(let i=0; i<upserts.length; i+=100) {
        await supabase.from(TABLE_TAGS).upsert(upserts.slice(i, i+100));
    }

    const toDelete: string[] = [];
    for (const existingTag of existingTags) {
        if (!tagCounts.has(existingTag)) {
            toDelete.push(existingTag);
        }
    }

    if (toDelete.length > 0) {
         for(let i=0; i<toDelete.length; i+=100) {
            await supabase.from(TABLE_TAGS).delete().in('id', toDelete.slice(i, i+100));
            removedCount += toDelete.slice(i, i+100).length;
        }
    }

    return { totalTags: tagCounts.size, removed: removedCount };
};

const findCaseInsensitiveDuplicates = async (): Promise<{ normalized: string, variants: string[] }[]> => {
    const { data } = await supabase.from(TABLE_TAGS).select('id');
    const tags = data?.map((d: any) => d.id) || [];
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
};

// FILTERS
const getSavedFilters = async (): Promise<SavedFilter[]> => {
    const { data, error } = await supabase.from(TABLE_FILTERS).select('*');
    if (error) return [];
    
    return data.map((d: any) => ({
        id: d.id,
        name: d.name || 'Filtro',
        tags: d.tags || [],
        logic: (d.logic === 'AND' || d.logic === 'OR') ? d.logic : 'OR'
    }));
};

const saveSavedFilter = async (filter: SavedFilter): Promise<void> => {
    await supabase.from(TABLE_FILTERS).upsert(filter);
};

const deleteSavedFilter = async (id: string): Promise<void> => {
    await supabase.from(TABLE_FILTERS).delete().eq('id', id);
};

// UTILS
const initializeEmptyDatabase = async (): Promise<boolean> => {
    const menuDoc = await supabase.from(TABLE_SETTINGS).select('value').eq('id', MENU_ROW_ID).maybeSingle();
    if (menuDoc.data) return false; 

    await resetMenuToDefault();
    await saveHomeConfig({
        carouselPhotoIds: [],
        maxCategories: 0,
        showCategories: true,
        isDevMode: false
    });
    return true;
};

const cleanInvalidMenuCovers = async (): Promise<number> => {
    const menu = await getMenu();
    const allPhotos = await getPhotos();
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
    await saveMenu(cleanedMenu);
    return removedCount;
};

const bulkUpdateVisibility = async (ids: string[], isVisible: boolean): Promise<void> => {
    const batchSize = 400;
    const chunks = chunkArray(ids, batchSize);
    
    for (const chunk of chunks) {
        await supabase.from(TABLE_PHOTOS).update({ is_visible: isVisible }).in('id', chunk);
        await delay(500); // Throttle
    }
};

// --- CSV & BULK OPERATIONS ---
const updateGpsFromCsv = async (file: File, overwriteGps: boolean, onProgress: (msg: string) => void): Promise<{ updated: number, missing: number, totalDbPhotos: number, totalCsvRows: number }> => {
    onProgress("Lettura file CSV...");
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
    
    onProgress("Caricamento foto dal database...");
    const photos = await getPhotos();
    const totalDbPhotos = photos.length;
    
    const mapByTitle = new Map<string, Photo>();
    photos.forEach(p => {
        mapByTitle.set(p.title.toLowerCase().trim(), p);
    });

    let updated = 0;
    let missing = 0;
    let validRows = 0;

    const startIdx = lines[0].toLowerCase().includes('latitudine') ? 1 : 0;
    const updates: { id: string, data: Partial<Photo> }[] = [];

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
            const updateData: any = { originalFilename: originalName };
            if (hasGpsInCsv && overwriteGps) {
                updateData.gps = { lat, lng };
            }
            updates.push({ id: match.id, data: updateData });
            updated++;
        } else {
            missing++;
        }

        if (updated % 100 === 0 && updated > 0) onProgress(`Processate ${updated}...`);
    }

    if (updates.length > 0) {
        onProgress("Salvataggio modifiche nel database...");
        await bulkUpdatePhotos(updates);
    }

    return { updated, missing, totalDbPhotos, totalCsvRows: validRows };
};

const applyHistoricalData = async (): Promise<{ updated: number, missing: { name: string }[] }> => {
    const photos = await getPhotos();
    const mapByFilename = new Map<string, Photo>();
    
    photos.forEach(p => {
        const cleanTitle = p.title.toLowerCase().trim();
        mapByFilename.set(cleanTitle, p);
        
        try {
            const urlParts = p.url.split('%2F').pop()?.split('?')[0];
            if (urlParts) mapByFilename.set(urlParts.toLowerCase(), p);
        } catch(e) {}
    });

    let updated = 0;
    const missing: { name: string }[] = [];
    const updates: { id: string, data: any }[] = [];

    for (const record of RAW_HISTORICAL_DATA) {
        const target = record.filename.toLowerCase();
        const match = mapByFilename.get(target);

        if (match) {
            const [d, t] = record.date.split(' ');
            const [day, month, year] = d.split('/');
            const [hour, minute] = t.split(':');
            const dateObj = new Date(parseInt(year), parseInt(month)-1, parseInt(day), parseInt(hour), parseInt(minute));
            
            updates.push({
                id: match.id,
                data: {
                    shootDate: dateObj.toISOString(),
                    order: record.order
                }
            });
            updated++;
        } else {
            missing.push({ name: record.filename });
        }
    }

    if (updates.length > 0) {
        await bulkUpdatePhotos(updates);
    }
    return { updated, missing };
};

const applyExcelUpdate = async (jsonData: any[]): Promise<{ updated: number, missing: any[] }> => {
    const photos = await getPhotos();
    let updated = 0;
    const missing: any[] = [];
    const updates: { id: string, data: any }[] = [];

    for (const row of jsonData) {
        const id = row.ID || row.id;
        let match = photos.find(p => p.id === id);
        
        if (!match && row.Filename) {
            match = photos.find(p => p.title.toLowerCase().includes(row.Filename.toLowerCase()));
        }

        if (match) {
            const data: any = {};
            if (row.Title) data.title = row.Title;
            if (row.Description) data.description = row.Description;
            if (row.Lat && row.Lng) data.gps = { lat: row.Lat, lng: row.Lng };
            
            updates.push({ id: match.id, data });
            updated++;
        } else {
            missing.push(row);
        }
    }
    
    if (updates.length > 0) {
        await bulkUpdatePhotos(updates);
    }
    return { updated, missing };
};

const applyShootDateFromCsv = async (file: File, onProgress: (msg: string) => void): Promise<{ updated: number }> => {
    onProgress("Lettura file CSV...");
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    
    onProgress("Caricamento DB...");
    const photos = await getPhotos();
    const updates: { id: string, data: any }[] = [];

    for (const line of lines) {
        const parts = line.split(/[;,]/); 
        if (parts.length < 2) continue;
        
        const filename = parts[0].trim().toLowerCase();
        const dateStr = parts[1].trim(); 
        
        const match = photos.find(p => p.title.toLowerCase().includes(filename));
        if (match) {
            const d = new Date(dateStr);
            if (!isNaN(d.getTime())) {
                updates.push({ id: match.id, data: { shootDate: d.toISOString() } });
            }
        }
    }
    
    if (updates.length > 0) {
        onProgress(`Salvataggio ${updates.length} aggiornamenti...`);
        await bulkUpdatePhotos(updates);
    }
    return { updated: updates.length };
};

const applyTagsAndDescriptionFromCsv = async (file: File, onProgress: (msg: string) => void): Promise<{ updated: number }> => {
    onProgress("Lettura CSV...");
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    
    const photos = await getPhotos();
    const updates: { id: string, data: any }[] = [];

    for (const line of lines) {
        const parts = line.split(/[;,]/);
        if (parts.length < 2) continue;
        
        const filename = parts[0].trim().toLowerCase();
        const tagsPart = parts[1] || '';
        const descPart = parts[2] || '';
        
        const match = photos.find(p => p.title.toLowerCase().includes(filename));
        if (match) {
            const newTags = tagsPart.split('|').map(t => t.trim()).filter(t => t);
            const data: any = {};
            
            if (newTags.length > 0) {
                data.tags = Array.from(new Set([...match.tags, ...newTags]));
            }
            if (descPart) {
                data.description = descPart.trim();
            }
            
            if (Object.keys(data).length > 0) {
                updates.push({ id: match.id, data });
            }
        }
    }
    
    if (updates.length > 0) {
        onProgress(`Salvataggio ${updates.length} aggiornamenti...`);
        await bulkUpdatePhotos(updates);
    }
    return { updated: updates.length };
};

const backupStorageToZip = async (onProgress: (msg: string) => void): Promise<void> => {
    onProgress("Inizializzazione ZIP...");
    
    onProgress("Elenco file storage...");
    const allFiles = await listAllFilesRecursive('');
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
                const response = await fetch(file.url);
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const blob = await response.blob();
                
                zip.file(file.fullPath, blob);
                processedInChunk++;
                
                if (processedInChunk % 20 === 0) {
                    onProgress(`Scaricati ${start + processedInChunk}/${totalFiles} file (Blocco ${i + 1})...`);
                }
            } catch (e: any) {
                onProgress(`Errore file ${file.name}: ${e.message}`);
            }
        }
        
        onProgress(`Generazione file ZIP Blocco ${i + 1}...`);
        const content = await zip.generateAsync({ type: "blob" });
        
        const a = document.createElement("a");
        a.href = URL.createObjectURL(content);
        const suffix = totalBatches > 1 ? `_part${i + 1}` : '';
        a.download = `backup_storage_${new Date().toISOString().slice(0,10)}${suffix}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        
        await new Promise(r => setTimeout(r, 1000));
    }
    
    onProgress("Fatto! Download completati.");
};

const restoreStorageFromZip = async (file: File, onProgress: (msg: string) => void): Promise<void> => {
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
            const { error } = await supabase.storage.from(BUCKET_PHOTOS).upload(filename, blob, { upsert: true });
            if (error) throw error;
            
            processed++;
            if (processed % 10 === 0) onProgress(`Caricati ${processed}/${files.length}...`);
        } catch (e: any) {
            onProgress(`Errore caricamento ${filename}: ${e.message}`);
        }
    }
    onProgress("Ripristino completato!");
};

const saveToLocalFolder = async (dirHandle: any, onProgress: (msg: string) => void): Promise<void> => {
    // Requires File System Access API (Chrome/Edge only)
    const allFiles = await listAllFilesRecursive('');
    onProgress(`Trovati ${allFiles.length} file.`);
    
    for (const file of allFiles) {
        try {
            const response = await fetch(file.url);
            const blob = await response.blob();
            
            const parts = file.fullPath.split('/');
            const fileName = parts.pop()!;
            
            let currentDir = dirHandle;
            for (const part of parts) {
                // @ts-ignore
                currentDir = await currentDir.getDirectoryHandle(part, { create: true });
            }
            
            // @ts-ignore
            const fileHandle = await currentDir.getFileHandle(fileName, { create: true });
            const writable = await fileHandle.createWritable();
            await writable.write(blob);
            await writable.close();
            
            onProgress(`Salvato: ${file.fullPath}`);
        } catch (e: any) {
            onProgress(`Errore ${file.fullPath}: ${e.message}`);
        }
    }
};

const generateDownloadScript = async (type: 'win' | 'unix', onProgress?: (msg: string) => void): Promise<{ blob: Blob, filename: string }> => {
    // UPDATED: fetchUrlsBatch now accepts items from listAllPathsRecursive (no ref needed for Supabase)
    const fetchUrlsBatch = async (items: { name: string, fullPath: string }[]) => {
        // Supabase getPublicUrl is synchronous
        return items.map(item => {
            const { data } = supabase.storage.from(BUCKET_PHOTOS).getPublicUrl(item.fullPath);
            return { fullPath: item.fullPath, url: data.publicUrl };
        });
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
    const allRefs = await listAllPathsRecursive('');
    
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
};

const reconcileDatabaseAndStorage = async (onLog: (msg: string) => void): Promise<{ deletedGhosts: number, createdOrphans: number }> => {
    onLog("🚀 Avvio analisi coerenza Database <-> Storage...");
    
    // 1. Fetch ALL Storage Paths (Optimized: No URLs yet)
    onLog("📂 Scansione file Storage in corso...");
    const storageFiles = await listAllPathsRecursive(''); // Only paths
    const storagePathSet = new Set(storageFiles.map(f => f.fullPath));
    onLog(`✅ Storage scansionato: ${storageFiles.length} file trovati.`);

    // 2. Fetch ALL DB Records
    onLog("💾 Lettura record Database in corso...");
    const dbPhotos = await getPhotos();
    onLog(`✅ Database letto: ${dbPhotos.length} record trovati.`);

    // 3. Identify GHOSTS (In DB, Not in Storage)
    const ghosts: string[] = []; // IDs to delete
    const activeStoragePaths = new Set<string>(); // Paths used by DB

    for (const p of dbPhotos) {
        try {
            // Check if it's a Supabase Storage URL
            // Pattern: .../storage/v1/object/public/BUCKET/PATH
            if (p.url && p.url.includes(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)) {
                const path = p.url.split(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)[1];
                if (path) {
                    const decodedPath = decodeURIComponent(path);
                    if (!storagePathSet.has(decodedPath)) {
                        ghosts.push(p.id);
                    } else {
                        activeStoragePaths.add(decodedPath);
                    }
                }
            }
        } catch (e) {
            // If URL parsing fails, it's likely a bad record or external
        }
    }

    // 4. Identify ORPHANS (In Storage, Not in DB)
    const orphans = storageFiles.filter(f => 
        !activeStoragePaths.has(f.fullPath) && 
        !f.name.startsWith('.') && 
        f.fullPath.includes('photos/') // Focus on photos folder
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
            await supabase.from(TABLE_PHOTOS).delete().in('id', chunk);
        }
        onLog(`✅ Cancellazione record completata.`);
    }

    // 6. CREATE ORPHANS (Recover files)
    let createdCount = 0;
    if (orphans.length > 0) {
        onLog(`🌱 Ripristino ${orphans.length} file orfani nel DB...`);
        
        // Limit concurrency
        const CHUNK_SIZE = 50; 
        for (let i = 0; i < orphans.length; i += CHUNK_SIZE) {
            const chunk = orphans.slice(i, i + CHUNK_SIZE);
            
            const restorePromises = chunk.map(async (fileInfo) => {
                try {
                    const { data } = supabase.storage.from(BUCKET_PHOTOS).getPublicUrl(fileInfo.fullPath);
                    const url = data.publicUrl;
                    
                    const cleanName = fileInfo.name.replace(/\.[^/.]+$/, "").replace(/_/g, ' ');
                    
                    const newPhoto: Photo = {
                        id: crypto.randomUUID(),
                        url: url,
                        title: cleanName,
                        originalFilename: fileInfo.name,
                        tags: ['Recuperato'], 
                        createdAt: Date.now(),
                        isVisible: true,
                        order: 0
                    };
                    
                    await savePhoto(newPhoto);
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
};

const findAndDeleteOrphans = async (performDelete: boolean, onProgress: (msg: string) => void): Promise<{ found: number, deleted: number, sizeFreed: number }> => {
    onProgress("🔍 Analisi referenze nel database...");
    
    const validPaths = new Set<string>();

    // 1. Collect from Photos
    const photos = await getPhotos();
    photos.forEach(p => {
        if (p.url && p.url.includes(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)) {
            try {
                const path = p.url.split(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)[1];
                if(path) validPaths.add(decodeURIComponent(path));
            } catch(e) {}
        }
    });
    onProgress(`✅ Trovate ${validPaths.size} foto valide.`);

    // 2. Collect from Menu (Covers)
    const menu = await getMenu();
    const collectFromMenu = (items: MenuItem[]) => {
        items.forEach(item => {
            if (item.coverImageUrl && item.coverImageUrl.includes(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)) {
                try { 
                    const path = item.coverImageUrl.split(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)[1];
                    if(path) validPaths.add(decodeURIComponent(path));
                } catch(e){}
            }
            if (item.coverVariations) {
                item.coverVariations.forEach(url => {
                    if (url.includes(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)) {
                        try { 
                            const path = url.split(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)[1];
                            if(path) validPaths.add(decodeURIComponent(path));
                        } catch(e){}
                    }
                });
            }
            if (item.children) collectFromMenu(item.children);
        });
    };
    collectFromMenu(menu);
    onProgress(`✅ Inclusi riferimenti Menu e Cover.`);

    // 3. Collect from Config
    const config = await getHomeConfig();
    if (config.logoUrl && config.logoUrl.includes(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)) {
        try { 
            const path = config.logoUrl.split(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)[1];
            if(path) validPaths.add(decodeURIComponent(path));
        } catch(e){}
    }
    if (config.faviconUrl && config.faviconUrl.includes(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)) {
        try { 
            const path = config.faviconUrl.split(`/storage/v1/object/public/${BUCKET_PHOTOS}/`)[1];
            if(path) validPaths.add(decodeURIComponent(path));
        } catch(e){}
    }

    // 4. Scan Storage
    onProgress("📂 Scansione completa Storage...");
    const allFiles = await listAllPathsRecursive(''); 
    onProgress(`📂 Scansione completata. Trovati ${allFiles.length} file totali.`);
    
    const orphans = allFiles.filter(f => {
        if (f.name.startsWith('.keep')) return false;
        return !validPaths.has(f.fullPath);
    });

    if (!performDelete) {
        return { found: orphans.length, deleted: 0, sizeFreed: 0 };
    }

    // 5. Delete Logic
    onProgress(`🗑️ Trovati ${orphans.length} file orfani. Inizio eliminazione...`);
    let deleted = 0;
    
    const BATCH_SIZE = 50;
    for (let i = 0; i < orphans.length; i += BATCH_SIZE) {
        const chunk = orphans.slice(i, i + BATCH_SIZE);
        const pathsToRemove = chunk.map(f => f.fullPath);
        
        try {
            await supabase.storage.from(BUCKET_PHOTOS).remove(pathsToRemove);
            deleted += chunk.length;
        } catch (e: any) {
            onProgress(`⚠️ Errore batch eliminazione: ${e.message}`);
        }
        
        await delay(200);
        if (i % 100 === 0 && i > 0) onProgress(`... eliminati ${deleted}/${orphans.length} file.`);
    }

    return { found: orphans.length, deleted, sizeFreed: 0 };
};

const detectAndSaveMissingDimensions = async (onProgress: (msg: string) => void): Promise<number> => {
    onProgress("Lettura database...");
    const photos = await getPhotos();
    
    const targets = photos.filter(p => !p.width || !p.height || !p.sizeInBytes);
    
    if (targets.length === 0) return 0;

    onProgress(`Trovate ${targets.length} foto con metadati incompleti. Avvio analisi...`);

    let updatedCount = 0;
    const CHUNK_SIZE = 10;
    
    for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
        const chunk = targets.slice(i, i + CHUNK_SIZE);
        let batchHasWrites = false;

        const promises = chunk.map(async (photo) => {
            if (!photo.url) return;

            let width = photo.width || 0;
            let height = photo.height || 0;
            let sizeInBytes = photo.sizeInBytes || 0;
            let hasUpdates = false;

            try {
                if (!sizeInBytes) {
                    // Try HEAD for size if external or accessible
                    try {
                         const res = await fetch(photo.url, { method: 'HEAD' });
                         const len = res.headers.get('Content-Length');
                         if (len) {
                             sizeInBytes = parseInt(len, 10);
                             hasUpdates = true;
                         }
                    } catch(e) {}
                }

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
                            resolve(); 
                        };
                        img.src = photo.url;
                    });
                }

                if (hasUpdates) {
                    const updates: any = {};
                    if (width > 0) updates.width = width;
                    if (height > 0) updates.height = height;
                    if (sizeInBytes > 0) updates.size_in_bytes = sizeInBytes;
                    
                    await supabase.from(TABLE_PHOTOS).update(updates).eq('id', photo.id);
                    batchHasWrites = true;
                    updatedCount++;
                }

            } catch (e: any) {
                console.warn(`Error processing photo ${photo.id}:`, e.message);
            }
        });

        await Promise.all(promises);

        if (batchHasWrites) {
            await delay(200); 
            onProgress(`Aggiornate ${updatedCount} foto (Processate ${Math.min(i + CHUNK_SIZE, targets.length)}/${targets.length})...`);
        }
    }

    return updatedCount;
};

// --- IMPORT / EXPORT FUNCTIONS (Defined before export) ---

const exportDatabaseState = async (): Promise<string> => {
    const { data: photos } = await supabase.from(TABLE_PHOTOS).select('*');
    const { data: tags } = await supabase.from(TABLE_TAGS).select('*');
    const { data: settings } = await supabase.from(TABLE_SETTINGS).select('*');
    const { data: filters } = await supabase.from(TABLE_FILTERS).select('*');
    const { data: users } = await supabase.from(TABLE_USERS).select('*');
    
    const exportData = {
        photos: photos || [],
        tags: tags || [],
        settings: settings || [],
        filters: filters || [],
        users: users || []
    };
    return JSON.stringify(exportData, null, 2);
};

const importDatabaseState = async (jsonString: string, onProgress: (msg: string) => void): Promise<void> => {
    try {
        const data = JSON.parse(jsonString);
        
        onProgress("Ripristino Settings...");
        if (data.settings) await supabase.from(TABLE_SETTINGS).upsert(data.settings);
        
        onProgress("Ripristino Tags...");
        if (data.tags) await supabase.from(TABLE_TAGS).upsert(data.tags);
        
        onProgress("Ripristino Filters...");
        if (data.filters) await supabase.from(TABLE_FILTERS).upsert(data.filters);
        
        onProgress("Ripristino Foto (potrebbe richiedere tempo)...");
        if (data.photos && Array.isArray(data.photos)) {
            const chunks = chunkArray(data.photos, 100);
            for(let i=0; i<chunks.length; i++) {
                await supabase.from(TABLE_PHOTOS).upsert(chunks[i]);
                onProgress(`Inserite ${Math.min((i+1)*100, data.photos.length)}/${data.photos.length} foto...`);
            }
        }
    } catch(e: any) {
        throw new Error("Import fallito: " + e.message);
    }
};

const recalculateCategoryPositions = async (menuItems: MenuItem[], allPhotos: Photo[], affectedTags?: string[]): Promise<number> => {
    const updates: { id: string, data: Partial<Photo> }[] = [];
    let updatedCount = 0;

    const processNode = (nodes: MenuItem[]) => {
        nodes.forEach(node => {
            if (affectedTags && affectedTags.length > 0) {
                const nodeTags = (node.tags || [node.tagFilter]).map(t => t.toLowerCase());
                const hasOverlap = affectedTags.some(t => nodeTags.includes(t.toLowerCase()));
                if (!hasOverlap && node.tagFilter !== 'all') {
                    if (node.children) processNode(node.children);
                    return; 
                }
            }

            if (node.useTags && (node.tags?.length > 0 || node.tagFilter)) {
                const tagsToMatch = (node.tags && node.tags.length > 0) 
                    ? node.tags.map(t => t.toLowerCase())
                    : [node.tagFilter.toLowerCase()];

                const matchingPhotos = allPhotos.filter(p => {
                    if (node.filterLogic === 'AND') {
                        return tagsToMatch.every(t => p.tags.some(pt => pt.toLowerCase() === t));
                    } else {
                        return tagsToMatch.some(t => p.tags.some(pt => pt.toLowerCase() === t));
                    }
                });

                matchingPhotos.sort((a, b) => {
                    const dateA = new Date(a.shootDate || a.date || 0).getTime();
                    const dateB = new Date(b.shootDate || b.date || 0).getTime();
                    return dateB - dateA;
                });

                matchingPhotos.forEach((p, index) => {
                    const newPos = index + 1;
                    const currentPos = p.categoryOrders ? p.categoryOrders[node.id] : undefined;
                    
                    if (currentPos !== newPos) {
                        const newOrders = { ...(p.categoryOrders || {}), [node.id]: newPos };
                        updates.push({ id: p.id, data: { categoryOrders: newOrders } });
                    }
                });
            }

            if (node.children) processNode(node.children);
        });
    };

    processNode(menuItems);

    if (updates.length > 0) {
        await bulkUpdatePhotos(updates);
        updatedCount = updates.length;
    }
    
    return updatedCount;
};

// EXPORT
export const StorageService = {
    checkDatabasePermissions,
    getPhotos,
    getPhotosByIds,
    savePhoto,
    updatePhoto,
    deletePhoto,
    deleteAllPhotos,
    replacePhotoFile,
    getMenu,
    saveMenu,
    getHomeConfig,
    saveHomeConfig,
    resetMenuToDefault,
    getUsers,
    addUser,
    updateUser,
    deleteUser,
    getSavedFilters,
    saveSavedFilter,
    deleteSavedFilter,
    uploadFileToPath,
    uploadFilesToStorageBucket, 
    uploadSiteLogo,
    uploadMenuCover,
    uploadCustomCover,
    getAllCovers,
    listContents,
    listAllFilesRecursive,
    listAllPathsRecursive,
    createFolder,
    deleteFileFromUrl,
    getAllTags,
    addTag,
    renameTag,
    deleteTag,
    deletePhotosByTag,
    rebuildTagsFromPhotos,
    findCaseInsensitiveDuplicates,
    bulkUpdatePhotos,
    initializeEmptyDatabase,
    cleanInvalidMenuCovers,
    bulkUpdateVisibility,
    updateGpsFromCsv,
    applyHistoricalData,
    applyShootDateFromCsv,
    applyTagsAndDescriptionFromCsv,
    exportDatabaseState,
    importDatabaseState,
    reconcileDatabaseAndStorage,
    backupStorageToZip,
    restoreStorageFromZip,
    saveToLocalFolder,
    generateDownloadScript,
    findAndDeleteOrphans,
    detectAndSaveMissingDimensions,
    applyExcelUpdate,
    recalculateCategoryPositions
};
