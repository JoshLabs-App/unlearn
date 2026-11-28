import { BarChart3, Bookmark, History, Home, MoreHorizontal } from 'lucide-react';
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { FlashbackOverlay } from './components/FlashbackOverlay';
import { GameProvider, useGame } from './game/GameContext';
import { AboutPage } from './pages/AboutPage';
import { AccountPage } from './pages/AccountPage';
import { BookDetailPage } from './pages/BookDetailPage';
import { CategoryPage } from './pages/CategoryPage';
import { GamePage } from './pages/GamePage';
import { GrowthPage } from './pages/GrowthPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { MorePage } from './pages/MorePage';
import { ReviewPage } from './pages/ReviewPage';

const FULLSCREEN_ROUTES = ['/game', '/account', '/book/', '/category/', '/about'];

function AppLayout() {
  const location = useLocation();
  const { ready, state } = useGame();
  const isFullscreen = FULLSCREEN_ROUTES.some((p) => location.pathname.startsWith(p));
  const reviewCount = state?.reviewQueue.length ?? 0;

  if (!ready) {
    return (
      <div className="loading-screen">
        <div style={{ fontSize: 32 }}>💌</div>
        <div>正在加载故事与词典…</div>
      </div>
    );
  }

  return (
    <div className={`app-shell ${isFullscreen ? 'app-shell--fullscreen' : ''}`}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/game" element={<GamePage />} />
        <Route path="/growth" element={<GrowthPage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/more" element={<MorePage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="/book/:id" element={<BookDetailPage />} />
        <Route path="/category/:skill" element={<CategoryPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {!isFullscreen ? (
        <nav className="tabbar" aria-label="主导航">
          <div className="tabbar-inner">
            <NavLink to="/" end aria-label="首页" className={({ isActive }) => `tabbar-item ${isActive ? 'tabbar-item--active' : ''}`}>
              <Home size={28} />
            </NavLink>
            <NavLink to="/growth" aria-label="角色成长" className={({ isActive }) => `tabbar-item ${isActive ? 'tabbar-item--active' : ''}`}>
              <BarChart3 size={28} />
            </NavLink>
            <NavLink to="/review" aria-label="待复习" className={({ isActive }) => `tabbar-item ${isActive ? 'tabbar-item--active' : ''}`}>
              <Bookmark size={28} />
              {reviewCount > 0 ? <span className="tabbar-badge">{reviewCount > 99 ? '99+' : reviewCount}</span> : null}
            </NavLink>
            <NavLink to="/history" aria-label="全部对话" className={({ isActive }) => `tabbar-item ${isActive ? 'tabbar-item--active' : ''}`}>
              <History size={28} />
            </NavLink>
            <NavLink to="/more" aria-label="更多" className={({ isActive }) => `tabbar-item ${isActive ? 'tabbar-item--active' : ''}`}>
              <MoreHorizontal size={28} />
            </NavLink>
          </div>
        </nav>
      ) : null}

      <FlashbackOverlay />
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <GameProvider>
          <AppLayout />
        </GameProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
