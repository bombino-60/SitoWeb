
import { GoogleGenAI, Type } from "@google/genai";
import { TagUtils } from "../utils/tagUtils";
import { storage } from "../firebaseConfig";
import { MenuItem } from "../types";

// Initialize Gemini Client
const ai = new GoogleGenAI({ apiKey: (typeof process !== 'undefined' && process.env.API_KEY) ? process.env.API_KEY : '' });

// Helper to safely convert URL to Base64 with CORS handling and resizing
const urlToBase64 = async (url: string): Promise<{data: string, mimeType: string} | null> => {
    // Strategy 0: Direct Base64 Data URI
    if (url.startsWith('data:')) {
        try {
            const commaIdx = url.indexOf(',');
            if (commaIdx === -1) return null;
            const meta = url.substring(5, commaIdx); // e.g. "image/jpeg;base64"
            const mimeType = meta.split(';')[0];
            const data = url.substring(commaIdx + 1);
            return { data, mimeType };
        } catch (e) {
            console.warn("Data URI parsing failed", e);
            return null;
        }
    }

    // Strategy 1: Standard Fetch (Prioritize for External/Cross-Bucket/Public URLs)
    if (url.startsWith('http')) {
        try {
            // Append timestamp to bypass cache and potential CORS issues with cached opaque responses
            const fetchUrl = url.includes('?') ? `${url}&t=${Date.now()}` : `${url}?t=${Date.now()}`;
            const response = await fetch(fetchUrl, { 
                mode: 'cors', 
                credentials: 'omit', 
                cache: 'no-store' 
            });
            
            if (response.ok) {
                const blob = await response.blob();
                return new Promise((resolve) => {
                    const reader = new FileReader();
                    reader.onloadend = () => {
                        const res = reader.result as string;
                        if (res) {
                             const data = res.split(',')[1];
                             const dataMime = res.split(';')[0].split(':')[1];
                             const mimeType = dataMime || blob.type || 'image/jpeg';
                             resolve({ data, mimeType });
                        } else {
                            resolve(null);
                        }
                    };
                    reader.onerror = () => resolve(null);
                    reader.readAsDataURL(blob);
                });
            }
        } catch (e: any) {
            console.debug("Strategy 1: Standard fetch failed", e.message);
        }
    }

    // Strategy 2: Firebase SDK (Fallback)
    if (url.includes('firebasestorage.googleapis.com') || url.startsWith('gs://')) {
        try {
            let imageRef;
            if (url.startsWith('gs://') || url.startsWith('http')) {
                imageRef = storage.refFromURL(url);
            } else {
                imageRef = storage.ref(url);
            }
            
            const downloadUrl = await imageRef.getDownloadURL();
            const res = await fetch(downloadUrl);
            const blob = await res.blob();
            
            return new Promise((resolve) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                    const res = reader.result as string;
                    if (res) {
                         const data = res.split(',')[1];
                         const mimeType = blob.type || 'image/jpeg';
                         resolve({ data, mimeType });
                    } else {
                        resolve(null);
                    }
                };
                reader.onerror = () => resolve(null);
                reader.readAsDataURL(blob);
            });

        } catch (firebaseError: any) {
            console.debug(`Strategy 2 failed: ${firebaseError.code}`);
        }
    }

    // Strategy 3: Canvas (Fallback)
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'Anonymous';
        img.onload = () => {
            try {
                const canvas = document.createElement('canvas');
                const MAX_SIZE = 1024; 
                let width = img.width;
                let height = img.height;
                
                if (width > MAX_SIZE || height > MAX_SIZE) {
                    const ratio = Math.min(MAX_SIZE / width, MAX_SIZE / height);
                    width = Math.round(width * ratio);
                    height = Math.round(height * ratio);
                }
                
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) { resolve(null); return; }
                
                ctx.drawImage(img, 0, 0, width, height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
                
                resolve({
                    data: dataUrl.split(',')[1],
                    mimeType: 'image/jpeg'
                });
            } catch (err) {
                resolve(null);
            }
        };
        img.onerror = () => resolve(null);
        img.src = url;
    });
};

export const GeminiService = {
  // ... existing methods ...
  generateTagsForImage: async (base64Data: string, mimeType: string, existingTags: string[] = []): Promise<string[]> => {
    try {
      if (existingTags.length >= 10) return [];
      const neededCount = 10 - existingTags.length;
      if (typeof process !== 'undefined' && !process.env.API_KEY) return [];

      const data = base64Data.replace(/^data:image\/\w+;base64,/, "");
      const allowedTags = TagUtils.getAllowedTagsString();
      const existingTagsString = existingTags.join(", ");

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: {
          parts: [
            { inlineData: { mimeType: mimeType, data: data } },
            { text: `Agisci come un archivista. CONTESTO: [${existingTagsString}]. OBIETTIVO: Fornisci ALTRI ${neededCount} tag. LISTA CONSENTITA: ${allowedTags}. Output JSON: { tags: string[] }` }
          ]
        },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: { tags: { type: Type.ARRAY, items: { type: Type.STRING } } }
          }
        }
      });

      const result = JSON.parse(response.text || '{}');
      return TagUtils.validateAndNormalizeTags(result.tags || []);
    } catch (error) {
      console.error("Gemini tagging failed", error);
      return [];
    }
  },

  generateTagsAndDescription: async (base64Data: string, mimeType: string, existingTags: string[] = [], existingDescription?: string): Promise<{ tags: string[], description?: string }> => {
    try {
      const neededCount = Math.max(0, 10 - existingTags.length);
      const needsDescription = !existingDescription;
      if (neededCount === 0 && !needsDescription) return { tags: [], description: existingDescription };
      if (typeof process !== 'undefined' && !process.env.API_KEY) return { tags: [], description: existingDescription };

      const data = base64Data.replace(/^data:image\/\w+;base64,/, "");
      const allowedTags = TagUtils.getAllowedTagsString();
      const existingTagsString = existingTags.join(", ");

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: {
          parts: [
            { inlineData: { mimeType: mimeType, data: data } },
            { text: `Agisci come un archivista. CONTESTO: [${existingTagsString}]. ${existingDescription ? `Descrizione presente: "${existingDescription}"` : ''}. OBIETTIVI: 1. Altri ${neededCount} tag dalla lista. 2. ${needsDescription ? 'Scrivi una BREVE descrizione (max 300 char).' : ''} LISTA: ${allowedTags}. Output JSON: { tags: string[], description?: string }` }
          ]
        },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              tags: { type: Type.ARRAY, items: { type: Type.STRING } },
              description: { type: Type.STRING }
            }
          }
        }
      });

      const result = JSON.parse(response.text || '{}');
      return { 
          tags: TagUtils.validateAndNormalizeTags(result.tags || []),
          description: result.description 
      };
    } catch (error) {
      console.error("Gemini analysis failed", error);
      return { tags: [] };
    }
  },

  generateDescriptionFromUrl: async (imageUrl: string, existingTags: string[] = [], existingDescription?: string): Promise<{ tags: string[], description?: string }> => {
      try {
          const imgData = await urlToBase64(imageUrl);
          if (!imgData) throw new Error("Impossible scaricare l'immagine.");
          return await GeminiService.generateTagsAndDescription(imgData.data, imgData.mimeType, existingTags, existingDescription);
      } catch (e) {
          throw e;
      }
  },

  generateCoverImage: async (prompt: string, referenceImageUrl?: string): Promise<string | null> => {
      try {
          if (typeof process !== 'undefined' && !process.env.API_KEY) return null;
          const parts: any[] = [];
          if (referenceImageUrl) {
              const imageData = await urlToBase64(referenceImageUrl);
              if (imageData) parts.push({ inlineData: { data: imageData.data, mimeType: imageData.mimeType } });
          }
          parts.push({ text: `${prompt} Requirements: High resolution, photorealistic, cinematic lighting, elegant portfolio style. Aspect Ratio 16:9.` });

          const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash-image',
            contents: { parts: parts },
            config: { imageConfig: { aspectRatio: "16:9" } }
          });

          for (const part of response.candidates?.[0]?.content?.parts || []) {
            if (part.inlineData) {
                return `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`;
            }
          }
          return null;
      } catch (error) {
          console.error("Gemini image generation failed", error);
          throw error;
      }
  },

  generateCoverVariations: async (prompt: string, referenceImageUrl?: string): Promise<string[]> => {
    try {
        const promises = [1, 2, 3].map(() => GeminiService.generateCoverImage(prompt, referenceImageUrl));
        const results = await Promise.allSettled(promises);
        return results
            .filter(res => res.status === 'fulfilled' && res.value)
            .map(res => (res as PromiseFulfilledResult<string>).value);
    } catch (e) {
        return [];
    }
  },

  generateMenuFromText: async (text: string): Promise<MenuItem[]> => {
      // ... existing implementation ...
      if (typeof process !== 'undefined' && !process.env.API_KEY) throw new Error("API Key missing.");
      const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: { parts: [{ text: `Analizza e crea menu JSON: ${text}` }] }, // Simplified for brevity in diff
          config: { responseMimeType: "application/json" }
      });
      const jsonText = response.text || '[]';
      return JSON.parse(jsonText);
  },

  // --- NEW METHOD ---
  generateFavicon: async (prompt: string): Promise<string | null> => {
      try {
          if (typeof process !== 'undefined' && !process.env.API_KEY) return null;
          
          const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash-image', // or 'gemini-3-pro-image-preview' if available/needed for higher quality
            contents: { 
                parts: [{ 
                    text: `${prompt}
                    Requirements: 
                    - Strictly 1:1 Aspect Ratio. 
                    - Simple, minimalist, vector-like logo icon. 
                    - Flat design, high contrast. 
                    - Suitable for a small favicon (16x16 or 32x32).
                    - White or Transparent background preferred.` 
                }] 
            },
            config: {
                imageConfig: {
                    aspectRatio: "1:1"
                }
            }
          });

          for (const part of response.candidates?.[0]?.content?.parts || []) {
            if (part.inlineData) {
                return `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`;
            }
          }
          return null;
      } catch (error) {
          console.error("Gemini favicon generation failed", error);
          throw error;
      }
  }
};
