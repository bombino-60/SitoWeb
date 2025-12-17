
import { MenuItem } from '../types';

export const UrlUtils = {
    /**
     * Given a flat URL path (e.g. "nel-tempo/2008/gennaio"), 
     * traverses the menu tree to find the matching MenuItem.
     */
    findItemByPath: (items: MenuItem[], pathSegments: string[]): MenuItem | null => {
        if (pathSegments.length === 0) return null;

        let currentItems = items;
        let foundItem: MenuItem | null = null;

        for (const segment of pathSegments) {
            // Find child matching current segment
            const match = currentItems.find(i => 
                i.tagFilter.toLowerCase() === segment.toLowerCase()
            );

            if (!match) return null; // Path broken
            
            foundItem = match;
            currentItems = match.children || [];
        }

        return foundItem;
    },

    /**
     * Given a MenuItem ID, finds the full hierarchical path slugs.
     * Returns array like ['nel-tempo', '2008', 'gennaio']
     */
    buildPathToId: (items: MenuItem[], targetId: string): string[] | null => {
        for (const item of items) {
            if (item.id === targetId) {
                return [item.tagFilter];
            }
            if (item.children && item.children.length > 0) {
                const childPath = UrlUtils.buildPathToId(item.children, targetId);
                if (childPath) {
                    return [item.tagFilter, ...childPath];
                }
            }
        }
        return null;
    }
};
