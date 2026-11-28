import { BarChart3, Bookmark, History, Home, MoreHorizontal } from 'lucide-react';
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { FlashbackOverlay } from './components/FlashbackOverlay';
import { GameProvider, useGame } from './game/GameContext';
import { AccountPage } from './pages/AccountPage';
import { GamePage } from './pages/GamePage';
import { GrowthPage } from './pages/GrowthPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { MorePage } from './pages/MorePage';
import { ReviewPage } from './pages/ReviewPage';

const FULLSCREEN_ROUTES = ['/game', '/account'];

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
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {!isFullscreen ? (
        <nav className="tabbar" aria-label="主导航">
          <div className="tabbar-inner">
            <NavLink to="/" end className={({ isActive }) => `tabbar-item ${isActive ? 'tabbar-item--active' : ''}`}>
              <Home size={22} />
              <span>首页</span>
            </NavLink>
            <NavLink to="/growth" className={({ isActive }) => `tabbar-item ${isActive ? 'tabbar-item--active' : ''}`}>
              <BarChart3 size={22} />
              <span>成长</span>
            </NavLink>
            <NavLink to="/review" className={({ isActive }) => `tabbar-item ${isActive ? 'tabbar-item--active' : ''}`}>
              <Bookmark size={22} />
              {reviewCount > 0 ? <span className="tabbar-badge">{reviewCount > 99 ? '99+' : reviewCount}</span> : null}
              <span>复习</span>
            </NavLink>
            <NavLink to="/history" className={({ isActive }) => `tabbar-item ${isActive ? 'tabbar-item--active' : ''}`}>
              <History size={22} />
              <span>对话</span>
            </NavLink>
            <NavLink to="/more" className={({ isActive }) => `tabbar-item ${isActive ? 'tabbar-item--active' : ''}`}>
              <MoreHorizontal size={22} />
              <span>更多</span>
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
