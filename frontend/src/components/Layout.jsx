import { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import ThemeToggle from './ThemeToggle';
import {
  LayoutDashboard, Package, Map, Shield,
  LogOut, Activity, BarChart2,
  GitCompare, Sparkles, ChevronLeft, ChevronRight,
  BookOpen, Upload, Search, Bell, Menu, X,
  TrendingUp, ChevronRight as Breadcrumb,
} from 'lucide-react';

/* ── Navigation tree ───────────────────────────────────── */
const NAV_GROUPS = [
  {
    label: 'Operacional',
    items: [
      { to: '/',           icon: LayoutDashboard, label: 'Dashboard',       end: true },
      { to: '/produtos',   icon: Package,         label: 'Produtos' },
    ],
  },
  {
    label: 'Mapa de Risco',
    items: [
      { to: '/mapa-nr',    icon: Map,     label: 'Mapa por NR' },
      { to: '/mapa-risco', icon: Shield,  label: 'Mapa de Risco' },
    ],
  },
  {
    label: 'Executivo',
    adminOnly: true,
    items: [
      { to: '/comparativo',         icon: BarChart2,  label: 'Comparativo',        adminOnly: true },
      { to: '/comparativo/lacunas', icon: GitCompare, label: 'Análise de Lacunas', adminOnly: true },
      { to: '/inteligencia',        icon: Sparkles,   label: 'Inteligência',        adminOnly: true, badge: 'IA' },
    ],
  },
  {
    label: 'Sistema',
    items: [
      { to: '/importacao',   icon: Upload,   label: 'Importação',           adminOnly: true },
    ],
  },
];

const ROUTE_LABELS = {
  '/':                      'Dashboard',
  '/produtos':              'Produtos',
  '/mapa-nr':               'Mapa por NR',
  '/mapa-risco':            'Mapa de Risco',
  '/oportunidades':         'Oportunidades',
  '/comparativo':           'Comparativo',
  '/comparativo/lacunas':   'Análise de Lacunas',
  '/inteligencia':          'Inteligência',
  '/conhecimento':          'Base de Conhecimento',
  '/importacao':            'Importação',
};

/* ── Portfolio selector ────────────────────────────────── */
function PortfolioSelector({ collapsed }) {
  const { user, portfolios, selectedPortfolio, setSelectedPortfolio, isAdmin, isComparativo } = useAuth();
  const theme = useTheme();
  if (!isAdmin) return null;

  const options = [
    ...(portfolios || []),
    { slug: 'comparativo', nome: 'Comparativo', cor_tema: '#8957E5' },
  ];

  if (collapsed) {
    return (
      <div className="px-2 py-3 border-b border-white/5">
        <div
          className="w-8 h-8 rounded-full mx-auto flex items-center justify-center text-xs font-bold transition-all"
          style={{ background: theme.accent, boxShadow: `0 0 12px ${theme.glow}` }}
          title={theme.badge}
        >
          {theme.badge[0]}
        </div>
      </div>
    );
  }

  return (
    <div className="px-3 py-3 border-b border-white/5">
      <p className="sidebar-group-label mb-2">Portfólio</p>
      <div className="space-y-0.5">
        {options.map(pf => {
          const isActive = selectedPortfolio === pf.slug;
          return (
            <button
              key={pf.slug}
              onClick={() => setSelectedPortfolio(pf.slug)}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all text-left ${
                isActive
                  ? 'text-ink-primary'
                  : 'text-ink-secondary hover:text-ink-primary hover:bg-white/5'
              }`}
              style={isActive ? {
                background: `rgba(${pf.slug === 'comparativo' ? '137,87,229' : pf.slug === 'sp' ? '63,185,80' : '47,129,247'}, 0.1)`,
                borderLeft: `2px solid ${pf.cor_tema || '#2F81F7'}`,
                paddingLeft: 'calc(0.625rem - 2px)',
              } : {}}
            >
              <span
                className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ backgroundColor: pf.cor_tema || '#2F81F7', boxShadow: isActive ? `0 0 8px ${pf.cor_tema}` : 'none' }}
              />
              <span className="flex-1 truncate">{pf.nome}</span>
              {isActive && (
                <span className="w-1.5 h-1.5 bg-ink-primary/60 rounded-full" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ── Nav item ──────────────────────────────────────────── */
function NavItem({ to, icon: Icon, label, end, badge, collapsed }) {
  return (
    <NavLink
      to={to}
      end={end}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        `sidebar-link ${isActive ? 'active' : ''} ${collapsed ? 'justify-center px-0' : ''}`
      }
    >
      <Icon size={16} className="flex-shrink-0" />
      {!collapsed && (
        <>
          <span className="flex-1 text-xs">{label}</span>
          {badge && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
              style={{ background: 'rgba(47,129,247,0.2)', color: '#2F81F7' }}>
              {badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

/* ── Breadcrumb ────────────────────────────────────────── */
function Breadcrumbs() {
  const location = useLocation();
  const parts = location.pathname.split('/').filter(Boolean);
  const segments = ['Home', ...parts.map(p =>
    ROUTE_LABELS['/' + p] || p.charAt(0).toUpperCase() + p.slice(1)
  )];
  return (
    <nav className="flex items-center gap-1 text-xs text-ink-muted">
      {segments.map((seg, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <Breadcrumb size={11} />}
          <span className={i === segments.length - 1 ? 'text-ink-secondary' : ''}>{seg}</span>
        </span>
      ))}
    </nav>
  );
}

/* ── Main Layout ───────────────────────────────────────── */
export default function Layout() {
  const { user, logout, isAdmin, selectedPortfolioObj, isComparativo } = useAuth();
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('sidebar-collapsed');
    if (saved !== null) setCollapsed(saved === 'true');
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const toggleSidebar = () => {
    setCollapsed(prev => {
      localStorage.setItem('sidebar-collapsed', !prev);
      return !prev;
    });
  };

  const handleLogout = () => { logout(); navigate('/login'); };

  const portfolioNome = isComparativo
    ? 'Comparativo'
    : (selectedPortfolioObj?.nome || user?.portfolio_nome || 'Portfólio');

  const effectiveCollapsed = collapsed && !mobileOpen;

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-base)' }}>
      {/* ── Mobile backdrop ───────────────────────────────── */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* ── Sidebar ──────────────────────────────────────── */}
      <aside
        className={`flex-shrink-0 flex flex-col border-r transition-all duration-300 ease-in-out
          fixed inset-y-0 left-0 z-50
          md:relative md:translate-x-0
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}
        style={{
          width: effectiveCollapsed ? '60px' : '220px',
          background: 'var(--bg-base)',
          borderColor: 'var(--border)',
        }}
      >
        {/* Mobile close button */}
        <button
          className="absolute top-3 right-3 md:hidden btn-ghost p-1.5 text-ink-muted hover:text-ink-primary"
          onClick={() => setMobileOpen(false)}
        >
          <X size={16} />
        </button>
        {/* Logo */}
        <div
          className={`flex justify-center items-center border-b transition-all duration-300 ${
            effectiveCollapsed ? 'px-2 py-3' : 'px-3 py-3'
          }`}
          style={{ borderColor: 'var(--border)' }}
        >
          <img
            src="/logo.png"
            alt="Bunzl EPI"
            onClick={() => navigate('/')}
            className="object-contain transition-opacity duration-150 hover:opacity-70"
            style={{
              width: effectiveCollapsed ? 44 : 120,
              height: effectiveCollapsed ? 44 : 120,
              filter: 'var(--logo-filter)',
              opacity: 0.9,
              cursor: 'pointer',
            }}
          />
        </div>

        {/* Portfolio selector */}
        <PortfolioSelector collapsed={effectiveCollapsed} />

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-3">
          {NAV_GROUPS.map(group => {
            const visibleItems = group.items.filter(item => !item.adminOnly || isAdmin);
            if (visibleItems.length === 0) return null;
            if (group.adminOnly && !isAdmin) return null;
            return (
              <div key={group.label}>
                {!effectiveCollapsed && (
                  <p className="sidebar-group-label">{group.label}</p>
                )}
                <div className="space-y-0.5">
                  {visibleItems.map(item => (
                    <NavItem key={item.to} {...item} collapsed={effectiveCollapsed} />
                  ))}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Collapse toggle — desktop only */}
        <div
          className="hidden md:block border-t px-2 py-2"
          style={{ borderColor: 'var(--border)' }}
        >
          <button
            onClick={toggleSidebar}
            className="btn-ghost w-full justify-center py-1.5 text-ink-muted hover:text-ink-primary rounded-lg transition-all"
            title={collapsed ? 'Expandir sidebar' : 'Colapsar sidebar'}
          >
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        </div>

        {/* User */}
        {!effectiveCollapsed && (
          <div
            className="border-t px-3 py-3"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg bg-white/[0.03] mb-1">
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                style={{ background: `linear-gradient(135deg, ${theme.accent}, ${theme.accent}88)` }}
              >
                {user?.nome?.[0]?.toUpperCase() || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-ink-primary text-xs font-medium truncate">{user?.nome}</div>
                <div className="text-ink-muted text-[10px]">{isAdmin ? 'Analista Admin' : 'Portfólio'}</div>
              </div>
              <div className="status-online" />
            </div>
            <button
              onClick={handleLogout}
              className="btn-ghost w-full text-xs py-1.5 justify-start gap-2"
            >
              <LogOut size={13} />
              <span>Sair</span>
            </button>
          </div>
        )}

        {effectiveCollapsed && (
          <div
            className="border-t px-2 py-3 flex flex-col items-center gap-2"
            style={{ borderColor: 'var(--border)' }}
          >
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold"
              style={{ background: theme.accent }}
              title={user?.nome}
            >
              {user?.nome?.[0]?.toUpperCase() || 'U'}
            </div>
            <button onClick={handleLogout} className="btn-ghost p-1.5" title="Sair">
              <LogOut size={13} />
            </button>
          </div>
        )}
      </aside>

      {/* ── Content ─────────────────────────────────────── */}
      <main className="flex-1 flex flex-col overflow-hidden min-w-0" style={{ background: 'var(--bg-main)' }}>
        {/* Topbar */}
        <header
          className="flex-shrink-0 flex items-center justify-between px-3 md:px-6 py-0 border-b gap-2"
          style={{
            height: '52px',
            background: 'var(--bg-main)',
            borderColor: 'var(--border)',
          }}
        >
          {/* Left: hamburger (mobile) + breadcrumbs + status */}
          <div className="flex items-center gap-2 md:gap-4 min-w-0">
            <button
              className="md:hidden btn-ghost p-2 flex-shrink-0"
              onClick={() => setMobileOpen(true)}
              title="Menu"
            >
              <Menu size={18} />
            </button>
            <Breadcrumbs />
            <div className="hidden md:flex items-center gap-1.5 text-xs text-ink-muted">
              <span className="status-online" />
              <span>Sistema ativo</span>
            </div>
          </div>

          {/* Center: portfolio badge — hidden on mobile */}
          <div className="hidden sm:flex items-center gap-2 flex-shrink-0">
            <span
              className="portfolio-badge transition-all duration-500"
              style={{
                background: `rgba(${theme.accentRgb}, 0.1)`,
                color: theme.accent,
                borderColor: `rgba(${theme.accentRgb}, 0.25)`,
                boxShadow: `0 0 12px ${theme.glow}`,
              }}
            >
              <span className="animate-glow-pulse">●</span>
              <span className="hidden lg:inline">Analisando: </span>{portfolioNome}
            </span>
          </div>

          {/* Right: actions */}
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={() => setSearchOpen(true)}
              className="btn-ghost px-2.5 py-1.5 gap-2 text-xs hidden md:flex"
              title="Busca global"
            >
              <Search size={14} />
              <span className="text-ink-muted">Buscar...</span>
              <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-surface-overlay text-ink-muted border border-white/10">⌘K</kbd>
            </button>
            <button className="btn-ghost p-2" title="Notificações">
              <Bell size={15} />
            </button>
            <ThemeToggle />
            <div
              className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs"
              style={{ background: 'var(--border)' }}
            >
              <span className="text-ink-secondary">Olá,</span>
              <span className="text-ink-primary font-semibold">{user?.nome?.split(' ')[0]}</span>
            </div>
          </div>
        </header>

        {/* Page content */}
        <div
          className="flex-1 overflow-y-auto"
          style={{ background: 'var(--bg-main)' }}
        >
          <div
            className="min-h-full p-3 md:p-6 fade-in"
            style={{ backgroundImage: theme.gradient, backgroundAttachment: 'fixed' }}
          >
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
