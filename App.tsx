
import React from 'react';
import { BrowserRouter, HashRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider } from './context/AuthContext';
import { Gallery } from './pages/Gallery';
import { HomePage } from './pages/HomePage';
import { AdminDashboard } from './pages/Admin/AdminDashboard';
import { Login } from './pages/Login';
import { SearchPage } from './pages/SearchPage';
import { PhotoDetail } from './pages/PhotoDetail';
import { ProtectedRoute, ThemeManager, CookieConsent, ScrollToTopButton, ScrollIndicator } from './components';

// --- ROUTER SELECTION LOGIC ---
const getRouter = () => {
  if (typeof window === 'undefined') return HashRouter; 

  const storedSetting = localStorage.getItem('app_url_rewrite');
  if (storedSetting !== null) {
      return storedSetting === 'true' ? BrowserRouter : HashRouter;
  }

  const hostname = window.location.hostname;
  const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1';
  if (isLocalhost) return BrowserRouter;
  
  return HashRouter; 
};

const AppRouter = getRouter();
const isHashRouter = AppRouter === HashRouter;

// --- SMART ROUTE HANDLER (FALLBACK) ---
const RouteHandler: React.FC = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { menuItems, isLoading } = useApp(); 
    
    React.useEffect(() => {
        if (isLoading) return;

        const path = location.pathname.replace(/^\/+/, ''); 
        
        if (path && !path.includes('/') && path.length > 10) {
             const knownPrefixes = ['login', 'admin', 'search', 'view', 'tag', 'menu'];
             const isRootCategory = menuItems.some(item => item.tagFilter === path);

             if (!isRootCategory && !knownPrefixes.some(p => path.startsWith(p))) {
                 console.log("Redirecting potential orphan ID to viewer:", path);
                 navigate(`/view/${path}`, { replace: true });
             }
        }
    }, [location, navigate, menuItems, isLoading]);

    // Default Fallback
    return <Gallery />;
};

// --- URL STABILIZER ---
// Only needed for BrowserRouter to catch legacy hash links
const UrlStabilizer: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();

    React.useEffect(() => {
        const hash = window.location.hash;
        if (hash && hash.startsWith('#/')) {
            const cleanPath = hash.substring(1); 
            console.log("UrlStabilizer: Legacy hash detected, upgrading to clean URL:", cleanPath);
            navigate(cleanPath, { replace: true });
        }
    }, [navigate, location]);

    return null;
};

const App: React.FC = () => {
  return (
    <AuthProvider>
      <AppProvider>
        <ThemeManager />
        <CookieConsent />
        <ScrollToTopButton />
        <ScrollIndicator />
        <AppRouter>
          {/* Only run Stabilizer if NOT using HashRouter, otherwise it conflicts with native hash routing */}
          {!isHashRouter && <UrlStabilizer />}
          <Routes>
            <Route path="/view/:photoId" element={<PhotoDetail />} />
            <Route path="/login" element={<Login />} />
            <Route path="/search" element={<SearchPage />} />
            <Route 
              path="/admin" 
              element={
                <ProtectedRoute>
                  <AdminDashboard />
                </ProtectedRoute>
              } 
            />
            <Route path="/tag/:tag" element={<Gallery />} />
            <Route path="/menu/:menuId" element={<Gallery />} />
            <Route path="/" element={<HomePage />} />
            <Route path="*" element={<RouteHandler />} />
          </Routes>
        </AppRouter>
      </AppProvider>
    </AuthProvider>
  );
};

export default App;
