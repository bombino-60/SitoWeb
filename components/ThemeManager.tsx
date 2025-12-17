
import React, { useEffect } from 'react';
import { useApp } from '../context/AppContext';

export const ThemeManager: React.FC = () => {
    const { homeConfig } = useApp();
    const design = homeConfig.design || {
        fontFamily: 'Inter',
        borderRadius: 8, 
        buttonStyle: 'solid',
        uiDensity: 'comfortable',
        fonts: {
            menu: 'Inter',
            path: 'Inter',
            leaf: 'Inter',
            cardTitle: 'Inter'
        }
    };

    // 0. Update Document Title & Favicon
    useEffect(() => {
        // Title
        if (homeConfig.siteTitle) {
            document.title = homeConfig.siteTitle;
        } else {
            document.title = "Bombacci.it"; // Fallback default
        }

        // Favicon
        if (homeConfig.faviconUrl) {
            let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement;
            if (!link) {
                link = document.createElement('link');
                link.rel = 'icon';
                document.getElementsByTagName('head')[0].appendChild(link);
            }
            link.href = homeConfig.faviconUrl;
        }
    }, [homeConfig.siteTitle, homeConfig.faviconUrl]);

    // 1. Load ALL Google Fonts dynamically
    useEffect(() => {
        // Gather unique fonts
        const fontSet = new Set<string>();
        if (design.fontFamily) fontSet.add(design.fontFamily);
        if (design.fonts?.menu) fontSet.add(design.fonts.menu);
        if (design.fonts?.path) fontSet.add(design.fonts.path);
        if (design.fonts?.leaf) fontSet.add(design.fonts.leaf);
        if (design.fonts?.cardTitle) fontSet.add(design.fonts.cardTitle);

        const fontsToLoad = Array.from(fontSet);
        if (fontsToLoad.length === 0) return;

        const linkId = 'dynamic-google-fonts';
        let link = document.getElementById(linkId) as HTMLLinkElement;

        if (!link) {
            link = document.createElement('link');
            link.id = linkId;
            link.rel = 'stylesheet';
            document.head.appendChild(link);
        }

        // Construct multi-font URL
        const baseUrl = "https://fonts.googleapis.com/css2";
        const fontParams = fontsToLoad.map(font => 
            `family=${font.replace(/\s+/g, '+')}:wght@300;400;500;600;700;800`
        ).join('&');
        
        link.href = `${baseUrl}?${fontParams}&display=swap`;

    }, [design]);

    // 2. Inject CSS Variables and Overrides
    useEffect(() => {
        const styleId = 'dynamic-theme-styles';
        let style = document.getElementById(styleId) as HTMLStyleElement;

        if (!style) {
            style = document.createElement('style');
            style.id = styleId;
            document.head.appendChild(style);
        }

        const baseRadius = design.borderRadius;
        
        // Define Specific Fonts
        const fontGlobal = design.fontFamily || 'Inter';
        const fontMenu = design.fonts?.menu || fontGlobal;
        const fontPath = design.fonts?.path || fontGlobal;
        const fontLeaf = design.fonts?.leaf || fontGlobal;
        const fontCardTitle = design.fonts?.cardTitle || fontGlobal;

        // Colors
        const lightBg = design.lightBackground || '#fafafa'; // default neutral-50
        const darkBg = design.darkBackground || '#000000';   // default black

        const cssContent = `
            :root {
                --font-primary: '${fontGlobal}', sans-serif;
                --font-menu: '${fontMenu}', sans-serif;
                --font-path: '${fontPath}', sans-serif;
                --font-leaf: '${fontLeaf}', sans-serif;
                --font-card-title: '${fontCardTitle}', sans-serif;
                
                --radius-base: ${baseRadius}px;
                --radius-lg: ${baseRadius * 1.5}px;
                --radius-xl: ${baseRadius * 2}px;
            }

            body {
                font-family: var(--font-primary) !important;
                background-color: ${lightBg} !important;
            }

            body.dark {
                background-color: ${darkBg} !important;
            }

            /* --- SPECIFIC FONT TARGETS --- */
            .app-font-menu { font-family: var(--font-menu) !important; }
            .app-font-path { font-family: var(--font-path) !important; }
            .app-font-leaf { font-family: var(--font-leaf) !important; }
            .app-font-card-title { font-family: var(--font-card-title) !important; }

            /* Override Tailwind Rounded Utilities */
            .rounded-lg { border-radius: var(--radius-base) !important; }
            .rounded-xl { border-radius: var(--radius-lg) !important; }
            .rounded-2xl { border-radius: var(--radius-xl) !important; }
            .rounded-3xl { border-radius: calc(var(--radius-base) * 3) !important; }
            
            /* Apply specific styles for buttons based on config */
            ${design.buttonStyle === 'outline' ? `
                button[class*="bg-blue-600"], button[class*="bg-neutral-900"] {
                    background-color: transparent !important;
                    border: 2px solid currentColor !important;
                }
            ` : ''}
            
            ${design.buttonStyle === 'soft' ? `
                button[class*="bg-blue-600"] {
                    background-color: rgba(37, 99, 235, 0.15) !important;
                    color: rgb(37, 99, 235) !important;
                }
            ` : ''}
        `;

        style.innerHTML = cssContent;

    }, [design]);

    return null;
};