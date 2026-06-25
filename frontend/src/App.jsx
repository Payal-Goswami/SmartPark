import { Routes, Route } from 'react-router-dom';
import { FilterProvider } from './context/FilterContext';
import Header from './components/layout/Header';
import DiscoveryPage from './pages/DiscoveryPage';
import LotDetailPage from './pages/LotDetailPage';
import FavoritesPage from './pages/FavoritesPage';
import NotFoundPage from './pages/NotFoundPage';

export default function App() {
  return (
    <FilterProvider>
      <div className="min-h-screen bg-surface">
        <Header />
        <Routes>
          <Route path="/" element={<DiscoveryPage />} />
          <Route path="/lots/:id" element={<LotDetailPage />} />
          <Route path="/favorites" element={<FavoritesPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </div>
    </FilterProvider>
  );
}
