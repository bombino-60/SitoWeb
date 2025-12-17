
export interface Photo {
  id: string;
  url: string; // In production this points to your specific folder path
  title: string;
  tags: string[];
  createdAt: number;
  gps?: {
    lat: number;
    lng: number;
  };
  order?: number; // Ordinamento manuale globale
  categoryOrders?: Record<string, number>; // Ordinamento specifico per categoria (MenuID -> Order)
  date?: string;  // Data e ora (ISO string) - Data creazione/upload o data generica
  
  // New fields for Text/HTML content
  textContent?: string; // HTML Content
  isTextOnly?: boolean; // If true, shows text instead of image in carousel/lightbox

  // Data Scatto (importata da CSV)
  shootDate?: string; 
  
  // Visibility Flag
  isVisible?: boolean; // Default true if undefined

  // Breve commento (max 500 chars) - Popolato da EXIF Comment o AI
  description?: string;

  // Nome file originale (da CSV o upload)
  originalFilename?: string;

  // Punto focale per il ritaglio CSS (es. '50% 50%', 'top left')
  objectPosition?: string;
  
  // Livello di Zoom/Scala per il ritaglio (1 = default/cover, >1 = zoom in)
  scale?: number;

  // Dimensioni e Peso (Rilevati automaticamente)
  width?: number;
  height?: number;
  sizeInBytes?: number;
}

export interface MenuItem {
  id: string;
  label: string;
  description?: string; // NEW: Description text for the category
  tagFilter: string; // Primary tag used for URL routing (slug)
  tags: string[]; // Full list of tags to filter by
  filterLogic: 'AND' | 'OR'; // Logic to apply to tags
  isActive: boolean;
  coverImageUrl?: string; // URL for the collection header image
  coverVariations?: string[]; // URL list of AI generated variations
  children?: MenuItem[]; // Support for nested menus
  // Fields for specific menu behavior
  showSubcategories?: boolean; // If true, shows children categories instead of photos
  isVisible?: boolean; // Controls visibility in navigation menus and home page
  isPrivate?: boolean; // If true, visible only to logged in users
  useTags?: boolean; // Explicit flag: if false, acts as a container (0 photos unless explicitly handling children)
  isCalendar?: boolean; // NEW: If true, clicking opens the Date Selector Modal
}

export type FilterLogic = 'AND' | 'OR';

export interface SavedFilter {
  id: string;
  name: string;
  tags: string[];
  logic: FilterLogic;
}

export interface DesignConfig {
    fontFamily: string; // 'Inter', 'Playfair Display', 'Roboto', 'Lato', 'Montserrat', 'Open Sans', 'Merriweather'
    fonts?: {
        menu?: string;
        path?: string;
        leaf?: string;
        cardTitle?: string;
    };
    borderRadius: number; // Base radius in px (multiplied for lg/xl)
    buttonStyle: 'solid' | 'soft' | 'outline'; // Button aesthetic
    uiDensity: 'comfortable' | 'compact';
    
    // Category Card Text Options
    categoryTitlePosition?: 'top-left' | 'top-right' | 'center' | 'bottom-left' | 'bottom-right' | 'out-top-left' | 'out-top-right' | 'out-bottom-left' | 'out-bottom-right';
    showCategoryTitle?: boolean;

    // Photo Card Options
    showPhotoTags?: boolean; // Toggle visibility of tags overlay on photo cards
    showPhotoDescription?: boolean; // Toggle visibility of description overlay in lightbox

    // Background Colors
    lightBackground?: string; // Custom background color for light theme
    darkBackground?: string;  // Custom background color for dark theme
}

export interface HomeConfig {
  carouselPhotoIds: string[];
  maxCategories: number;
  showCategories?: boolean; // Controls visibility of category grid on Home
  defaultTheme?: Theme; // Theme to use for new visitors
  defaultLayout?: LayoutMode; // Layout to use for new visitors
  logoUrl?: string; // Custom site logo URL
  siteTitle?: string; // Custom Site Title (Browser Tab & Header)
  faviconUrl?: string; // Custom Favicon URL
  gridColumns?: number; // Number of columns in grid view (3, 4, 5)
  categoryColumns?: number; // Number of columns for categories (3, 4, 5)
  maxVisibleTags?: number; // Number of tags to show in photo lists (0-10)
  tagVisibilityThreshold?: number; // Minimum number of photos required to show tags bar
  isDevMode?: boolean; // If true, auto-login as admin on load
  enableUrlRewrite?: boolean; // If true, forces BrowserRouter (Clean URLs)
  design?: DesignConfig; // New Design System configuration
  defaultSortOrder?: 'asc' | 'desc'; // Sort order for photo lists (asc = 1,2,3; desc = 3,2,1)
}

export interface AllowedUser {
    id: string; // Document ID (usually same as email or uid)
    email: string;
    username: string;
    role: 'admin' | 'editor';
    addedAt: number;
    tempPassword?: string; // Used for initial account creation only
}

export type Theme = 'light' | 'dark';
export type LayoutMode = 'sidebar' | 'topbar';

export interface TagMeta {
    id: string; // The tag string itself
    count: number;
}

export interface AppState {
  photos: Photo[];
  menuItems: MenuItem[];
  savedFilters: SavedFilter[];
  sortedTags: TagMeta[]; // Tags ordered by frequency
  homeConfig: HomeConfig;
  isLoading: boolean;
  theme: Theme;
  layoutMode: LayoutMode;
  tagsVersion: number;
}

export enum ViewMode {
  GRID = 'GRID',
  MASONRY = 'MASONRY',
  LIST = 'LIST'
}

export interface AppContextType extends AppState {
  refreshData: () => Promise<void>;
  addPhoto: (photo: Photo) => Promise<void>;
  addPhotos: (photos: Photo[]) => Promise<void>;
  editPhoto: (photo: Photo) => Promise<void>;
  removePhoto: (id: string) => Promise<void>;
  updateMenu: (menu: MenuItem[]) => Promise<void>;
  addSavedFilter: (filter: SavedFilter) => Promise<void>;
  removeSavedFilter: (id: string) => Promise<void>;
  toggleTheme: () => void;
  toggleLayout: () => void;
  updateLocalPhotos: (updates: { id: string; data: Partial<Photo> }[]) => void;
}