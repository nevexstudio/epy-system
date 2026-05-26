import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Produtos from './pages/Produtos';
import ProdutoDetalhe from './pages/ProdutoDetalhe';
import MapaNR from './pages/MapaNR';
import MapaRisco from './pages/MapaRisco';
import Oportunidades from './pages/Oportunidades';
import BaseConhecimento from './pages/BaseConhecimento';
import Importacao from './pages/Importacao';
import Comparativo from './pages/Comparativo';
import Lacunas from './pages/Lacunas';
import Inteligencia from './pages/Inteligencia';

function PrivateRoute({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}

function AdminRoute({ children }) {
  const { user, isAdmin } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return children;
}

function PublicRoute({ children }) {
  const { user } = useAuth();
  return user ? <Navigate to="/" replace /> : children;
}

export default function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
            <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
              <Route index element={<Dashboard />} />
              <Route path="produtos" element={<Produtos />} />
              <Route path="produtos/:id" element={<ProdutoDetalhe />} />
              <Route path="mapa-nr" element={<MapaNR />} />
              <Route path="mapa-risco" element={<MapaRisco />} />
              <Route path="oportunidades" element={<Oportunidades />} />
              <Route path="importacao" element={<Importacao />} />
              <Route path="conhecimento" element={<BaseConhecimento />} />
              <Route path="comparativo" element={<AdminRoute><Comparativo /></AdminRoute>} />
              <Route path="comparativo/lacunas" element={<AdminRoute><Lacunas /></AdminRoute>} />
              <Route path="inteligencia" element={<AdminRoute><Inteligencia /></AdminRoute>} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ThemeProvider>
    </AuthProvider>
  );
}
