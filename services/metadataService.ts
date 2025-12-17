
import exifr from 'exifr';

export const MetadataService = {
    /**
     * Extracts EXIF, IPTC, and XMP metadata tags, GPS data, Date Taken, and Description/Comment.
     */
    extractMetadataTags: async (file: File): Promise<{ tags: string[], gps?: { lat: number, lng: number }, date?: Date, shootDate?: Date, description?: string }> => {
        try {
            const tags: Set<string> = new Set();
            let gpsData: { lat: number, lng: number } | undefined = undefined;
            let extractedComment: string | undefined = undefined;
            
            // Parse file for specific segments
            // We enable iptc and xmp to catch keywords added by Lightroom, Photoshop, or Windows
            const output = await exifr.parse(file, {
                tiff: true, // IFD0 handled via tiff: true
                exif: true,
                gps: true, // Enable GPS extraction
                iptc: true,
                xmp: true,
                jfif: true,
            });

            if (!output) return { tags: [] };

            // --- GPS Data ---
            if (output.latitude && output.longitude) {
                gpsData = {
                    lat: output.latitude,
                    lng: output.longitude
                };
            }

            // --- Date Data Helper ---
            const parseExifDate = (dateVal: any): Date | undefined => {
                if (!dateVal) return undefined;
                // If it's already a Date object
                if (dateVal instanceof Date && !isNaN(dateVal.getTime())) return dateVal;
                
                // If it's a string, handle EXIF format "YYYY:MM:DD HH:MM:SS"
                if (typeof dateVal === 'string') {
                    // Replace colons in date part with dashes: "2025:11:17" -> "2025-11-17"
                    const exifRegex = /^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/;
                    const match = dateVal.match(exifRegex);
                    if (match) {
                        const isoString = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}`;
                        const dt = new Date(isoString);
                        if (!isNaN(dt.getTime())) return dt;
                    }
                    
                    // Fallback standard parse
                    const dt = new Date(dateVal);
                    if (!isNaN(dt.getTime())) return dt;
                }
                return undefined;
            };

            // --- Date Data Separation (Strict) ---
            
            // 1. SHOOT DATE (Acquisition/Capture)
            // Strictly DateTimeOriginal (Camera shutter) or DateTimeDigitized (Scanner)
            const shootDate = parseExifDate(output.DateTimeOriginal) || 
                              parseExifDate(output.DateTimeDigitized);

            // 2. CREATION DATE (File Creation / Digital Creation)
            // Strictly CreateDate (XMP/EXIF creation).
            let creationDate = parseExifDate(output.CreateDate);

            // FILTER LOGIC: If Creation Date is exactly the same as Shoot Date, ignore it.
            // This prevents "Publication Date" from mistakenly being set to the Shoot Date (e.g. 2014)
            // when the user likely wants the File Creation Date (e.g. Today or Upload Time).
            if (creationDate && shootDate && creationDate.getTime() === shootDate.getTime()) {
                creationDate = undefined;
            }

            // --- Comment/Description Data ---
            // Helper to decode text, specifically handling Windows XPComment (UTF-16LE) and EXIF headers
            const decodeText = (val: any, encoding: string = 'utf-8'): string | undefined => {
                if (!val) return undefined;
                try {
                    // 1. Handle String directly
                    if (typeof val === 'string') {
                        // Cleanup common EXIF headers like "ASCII\0\0\0" or "UNICODE\0\0\0"
                        let clean = val.replace(/^(ASCII|UNICODE|JIS)\0+/, '');
                        return clean.replace(/\0/g, '').trim();
                    }
                    
                    // 2. Handle Object with 'value' (sometimes exifr returns {value: "...", attributes: ...})
                    if (typeof val === 'object' && val.value && typeof val.value === 'string') {
                         return val.value.trim();
                    }

                    // 3. Handle Buffer/Array (XPComment is often Uint8Array or Array)
                    if (val instanceof Uint8Array || Array.isArray(val) || (val.buffer && val.buffer instanceof ArrayBuffer)) {
                         let buffer: Uint8Array;
                         if (val instanceof Uint8Array) buffer = val;
                         else if (Array.isArray(val)) buffer = new Uint8Array(val);
                         else buffer = new Uint8Array(val.buffer || val); // Fallback

                         const decoder = new TextDecoder(encoding);
                         const decoded = decoder.decode(buffer);
                         // Remove null bytes which are common in fixed-length fields
                         return decoded.replace(/\0/g, '').trim();
                    }
                } catch (e) {
                    console.warn("Text decoding failed", e);
                }
                return undefined;
            };

            // Priority list for "Comment" to ensure we catch user's comment
            // 1. Windows Comment (XPComment) - usually UTF-16LE
            if (!extractedComment) extractedComment = decodeText(output.XPComment, 'utf-16le');
            
            // 2. Standard UserComment (EXIF)
            if (!extractedComment) extractedComment = decodeText(output.UserComment);
            
            // 3. IPTC Caption
            if (!extractedComment) extractedComment = decodeText(output['Caption-Abstract']); 
            
            // 4. XMP Description (dc:description is often an object { 'x-default': '...' } or string)
            if (!extractedComment) {
                const dcDesc = output['dc:description'];
                if (dcDesc) {
                    if (typeof dcDesc === 'string') extractedComment = dcDesc;
                    else if (typeof dcDesc === 'object' && dcDesc['x-default']) extractedComment = dcDesc['x-default'];
                }
            }

            // 5. Generic Description Fallbacks
            if (!extractedComment) extractedComment = decodeText(output.ImageDescription);
            if (!extractedComment) extractedComment = decodeText(output.Description);
            if (!extractedComment) extractedComment = decodeText(output.Comment);

            // Truncate to 500 chars if present (Updated limit)
            let finalDescription = undefined;
            if (extractedComment) {
                finalDescription = extractedComment.slice(0, 500);
            }

            // --- Technical Data ---
            if (output.Make) tags.add(output.Make.toString().trim());

            // Add Year tag based on Shoot Date (Acquisition) preferably, or Creation Date
            const yearDate = shootDate || creationDate;
            if (yearDate) {
                tags.add(yearDate.getFullYear().toString());
            }

            // --- Descriptive Data (Keywords) ---
            const addRawTags = (val: any, encoding?: string) => {
                if (!val) return;
                if (encoding) {
                    const decoded = decodeText(val, encoding);
                    if (decoded) val = decoded;
                }

                if (Array.isArray(val)) {
                    val.forEach(v => {
                        if (typeof v === 'string') tags.add(v.trim());
                    });
                } else if (typeof val === 'string') {
                    val.split(/[;,]+/).forEach(v => {
                        const cleaned = v.trim();
                        if (cleaned) tags.add(cleaned);
                    });
                }
            };

            if (output.Keywords) addRawTags(output.Keywords);
            if (output.subject) addRawTags(output.subject);
            if (output.XPKeywords) addRawTags(output.XPKeywords, 'utf-16le');
            if (output.HierarchicalSubject) addRawTags(output.HierarchicalSubject);
            if (output['dc:subject']) addRawTags(output['dc:subject']);


            return { 
                tags: Array.from(tags), 
                gps: gpsData, 
                date: creationDate, // Explicitly CreateDate tag (filtered if duplicate)
                shootDate: shootDate, // Explicitly DateTimeOriginal tag
                description: finalDescription
            };

        } catch (error) {
            console.warn("Metadata extraction failed:", error);
            return { tags: [] };
        }
    }
};
