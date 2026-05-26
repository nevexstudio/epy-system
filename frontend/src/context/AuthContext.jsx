import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import api, { setPortfolioInterceptor } from '../api/client';

const AuthContext = createContext(null);

const STORAGE_USER = 'epi_user';
const STORAGE_TOKEN = 'epi_token';
const STORAGE_PORTFOLIO = 'epi_portfolio';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_USER)); } catch { return null; }
  });

  // Portfólio selecionado atualmente (slug: 'bunzl', 'sp', 'all' ou null)
  const [selectedPortfolio, setSelectedPortfolioState] = useState(() => {
    return localStorage.getItem(STORAGE_PORTFOLIO) || null;
  });

  const isAdmin = user?.role === 'analyst_admin';
  const isPortfolioUser = user?.role === 'portfolio_user';

  // Sincroniza interceptor do axios ao mudar portfolio
  // Modo comparativo não envia portfolio param (rotas normais mostram todos os dados)
  useEffect(() => {
    let slug;
    if (isAdmin) {
      slug = selectedPortfolio === 'comparativo' ? null : (selectedPortfolio || 'bunzl');
    } else {
      slug = user?.portfolio_slug;
    }
    setPortfolioInterceptor(slug || null);
  }, [selectedPortfolio, user]);

  const login = useCallback(async (email, senha) => {
    const { data } = await api.post('/auth/login', { email, senha });
    localStorage.setItem(STORAGE_TOKEN, data.token);
    localStorage.setItem(STORAGE_USER, JSON.stringify(data.user));

    // Define portfólio inicial
    let initialPortfolio;
    if (data.user.role === 'analyst_admin') {
      initialPortfolio = data.user.portfolios?.[0]?.slug || 'bunzl';
    } else {
      initialPortfolio = data.user.portfolio_slug;
    }

    localStorage.setItem(STORAGE_PORTFOLIO, initialPortfolio || '');
    setSelectedPortfolioState(initialPortfolio);
    setPortfolioInterceptor(initialPortfolio);
    setUser(data.user);
    return data;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_TOKEN);
    localStorage.removeItem(STORAGE_USER);
    localStorage.removeItem(STORAGE_PORTFOLIO);
    setUser(null);
    setSelectedPortfolioState(null);
    setPortfolioInterceptor(null);
  }, []);

  const setSelectedPortfolio = useCallback((slug) => {
    if (!isAdmin) return;
    localStorage.setItem(STORAGE_PORTFOLIO, slug || '');
    setSelectedPortfolioState(slug);
    setPortfolioInterceptor(slug === 'comparativo' ? null : (slug || null));
  }, [isAdmin]);

  const COMPARATIVO_PF = { slug: 'comparativo', nome: 'Comparativo', cor_tema: '#7C3AED' };

  // Portfólio efetivo: para usuário comum é fixo; para admin é o selecionado
  const activePortfolio = isAdmin
    ? (selectedPortfolio === 'comparativo'
        ? COMPARATIVO_PF
        : (user?.portfolios?.find(p => p.slug === selectedPortfolio) || user?.portfolios?.[0]))
    : { slug: user?.portfolio_slug, nome: user?.portfolio_nome, cor_tema: user?.portfolio_cor };

  return (
    <AuthContext.Provider value={{
      user, login, logout,
      isAdmin, isPortfolioUser,
      selectedPortfolio: activePortfolio?.slug,
      selectedPortfolioObj: activePortfolio,
      setSelectedPortfolio,
      portfolios: user?.portfolios || [],
      isComparativo: isAdmin && selectedPortfolio === 'comparativo'
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
