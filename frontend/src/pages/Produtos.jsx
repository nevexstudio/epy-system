import { useState, useCallback, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  Search, Filter, Download, X, ChevronUp, ChevronDown,
  ChevronLeft, ChevronRight, RefreshCw, Package, ExternalLink, SlidersHorizontal
} from 'lucide-react';

// ── Helpers ──────────────────────────────────────────────
const CA_STATUS_BADGE = {
  valido: 'badge-green',
  vencendo: 'badge-yellow',
  vencido: 'badge-red',
  sem_ca: 'badge-gray'
};
const CA_STATUS_LABEL = { valido: 'Válido', vencendo: 'Vencendo', vencido: 'Vencido', sem_ca: 'Sem CA' };

function useDebounce(value, delay = 400) {
  const [debounced, setDebounced] = useState(value);
  const timer = useRef(null);
  const set = useCallback((v) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setDebounced(v), delay);
  }, [delay]);
  return [debounced, set];
}

// ── Main Component ────────────────────────────────────────
export default function Produtos() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { selectedPortfolio, selectedPortfolioObj } = useAuth();

  const [page, setPage] = useState(1);
  const [limit] = useState(50);
  const [rawSearch, setRawSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useDebounce('');
  const [showFilters, setShowFilters] = useState(false);
  const [sort, setSort] = useState('sku');
  const [dir, setDir] = useState('asc');
  const [filters, setFilters] = useState({
    familia: searchParams.get('familia') || '',
    nr: '',
    segmento: '',
    ca_status: searchParams.get('ca_status') || '',
    prod_venda: searchParams.get('prod_venda') || '',
    marca: ''
  });

  const handleSearch = (val) => {
    setRawSearch(val);
    setDebouncedSearch(val);
    setPage(1);
  };

  const handleFilter = (key, val) => {
    setFilters(f => ({ ...f, [key]: val }));
    setPage(1);
  };

  const handleSort = (col) => {
    if (sort === col) setDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSort(col); setDir('asc'); }
    setPage(1);
  };

  const clearFilters = () => {
    setFilters({ familia: '', nr: '', segmento: '', ca_status: '', prod_venda: '', marca: '' });
    setRawSearch('');
    setDebouncedSearch('');
    setPage(1);
  };

  const activeFilterCount = Object.values(filters).filter(Boolean).length + (debouncedSearch ? 1 : 0);

  // ── Queries ────────────────────────────────────────────
  const queryParams = {
    page, limit, search: debouncedSearch, sort, dir,
    portfolio: selectedPortfolio,
    ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v))
  };

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['produtos', queryParams, selectedPortfolio],
    queryFn: () => api.get('/produtos', { params: queryParams }).then(r => r.data),
    keepPreviousData: true,
    staleTime: 30_000
  });

  const { data: filterOptions } = useQuery({
    queryKey: ['filter-options', selectedPortfolio],
    queryFn: () => api.get('/produtos/options/filters', { params: { portfolio: selectedPortfolio } }).then(r => r.data),
    staleTime: 300_000
  });

  const handleExport = async () => {
    try {
      const params = new URLSearchParams({ ...queryParams, limit: 50000 });
      const res = await api.get(`/produtos/export?${params}`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url; a.download = `produtos_epi_${Date.now()}.xlsx`;
      a.click(); URL.revokeObjectURL(url);
    } catch { alert('Erro ao exportar'); }
  };

  const SortIcon = ({ col }) => {
    if (sort !== col) return <ChevronUp size={12} className="opacity-20" />;
    return dir === 'asc' ? <ChevronUp size={12} className="text-brand-600" /> : <ChevronDown size={12} className="text-brand-600" />;
  };

  const { data: rows = [], pagination } = data || {};

  return (
    <div className="space-y-4 fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg md:text-2xl font-bold text-gray-900">Produtos</h1>
          <p className="text-gray-500 text-sm mt-0.5">
            {pagination ? `${pagination.total.toLocaleString('pt-BR')} produtos encontrados` : 'Carregando...'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => refetch()} className="btn-secondary" title="Atualizar">
            <RefreshCw size={15} className={isFetching ? 'animate-spin' : ''} />
          </button>
          <button onClick={handleExport} className="btn-secondary">
            <Download size={15} /> <span className="hidden sm:inline">Exportar Excel</span>
          </button>
        </div>
      </div>

      {/* Search + Filters bar */}
      <div className="card p-4 space-y-3">
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              className="input pl-9"
              placeholder="Buscar por SKU, descrição, CA, marca..."
              value={rawSearch}
              onChange={e => handleSearch(e.target.value)}
            />
            {rawSearch && (
              <button onClick={() => handleSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                <X size={14} />
              </button>
            )}
          </div>
          <button
            onClick={() => setShowFilters(v => !v)}
            className={`btn-secondary relative ${showFilters ? 'border-[#2F81F7]' : ''}`}
            style={showFilters ? { background: 'rgba(47,129,247,0.1)', color: '#4D8DFF' } : {}}
          >
            <SlidersHorizontal size={15} /> Filtros
            {activeFilterCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-brand-600 text-white text-xs rounded-full flex items-center justify-center font-bold">
                {activeFilterCount}
              </span>
            )}
          </button>
          {activeFilterCount > 0 && (
            <button onClick={clearFilters} className="btn-secondary text-red-600 hover:text-red-700 hover:bg-red-50">
              <X size={15} /> Limpar
            </button>
          )}
        </div>

        {showFilters && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-gray-100">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Família de Risco</label>
              <select className="select text-xs" value={filters.familia} onChange={e => handleFilter('familia', e.target.value)}>
                <option value="">Todas</option>
                {filterOptions?.familias?.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">NR</label>
              <select className="select text-xs" value={filters.nr} onChange={e => handleFilter('nr', e.target.value)}>
                <option value="">Todas</option>
                {filterOptions?.nrs?.map(n => <option key={n.id} value={n.id}>{n.codigo}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Segmento</label>
              <select className="select text-xs" value={filters.segmento} onChange={e => handleFilter('segmento', e.target.value)}>
                <option value="">Todos</option>
                {filterOptions?.segmentos?.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Status CA</label>
              <select className="select text-xs" value={filters.ca_status} onChange={e => handleFilter('ca_status', e.target.value)}>
                <option value="">Todos</option>
                {filterOptions?.ca_status?.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Prod. Venda</label>
              <select className="select text-xs" value={filters.prod_venda} onChange={e => handleFilter('prod_venda', e.target.value)}>
                <option value="">Todos</option>
                <option value="S">Sim</option>
                <option value="N">Não</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Marca</label>
              <select className="select text-xs" value={filters.marca} onChange={e => handleFilter('marca', e.target.value)}>
                <option value="">Todas</option>
                {filterOptions?.marcas?.slice(0, 100).map(m => <option key={m.id} value={m.id}>{m.codigo}</option>)}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table min-w-[900px]">
            <thead>
              <tr>
                {[
                  { key: 'sku', label: 'SKU' },
                  { key: 'descricao', label: 'Descrição' },
                  { key: 'familia', label: 'Família Risco' },
                  { key: 'nr', label: 'NR' },
                  { key: 'ca', label: 'CA' },
                  { key: null, label: 'Status CA' },
                  { key: 'validade_ca', label: 'Validade' },
                  { key: null, label: 'Segmento' },
                  { key: null, label: '' }
                ].map(col => (
                  <th
                    key={col.key || col.label}
                    onClick={col.key ? () => handleSort(col.key) : undefined}
                    className={col.key ? 'cursor-pointer select-none hover:bg-gray-100' : ''}
                  >
                    <span className="flex items-center gap-1">
                      {col.label}
                      {col.key && <SortIcon col={col.key} />}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 12 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 9 }).map((_, j) => (
                      <td key={j}><div className="h-4 bg-gray-100 rounded animate-pulse w-full"></div></td>
                    ))}
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-16 text-gray-400">
                    <Package size={40} className="mx-auto mb-3 opacity-30" />
                    <p className="font-medium">Nenhum produto encontrado</p>
                    <p className="text-sm mt-1">Tente ajustar os filtros ou termos de busca</p>
                  </td>
                </tr>
              ) : rows.map(p => (
                <tr key={p.id} className="cursor-pointer" onClick={() => navigate(`/produtos/${p.id}`)}>
                  <td>
                    <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded" style={{ color: '#4D8DFF', background: 'rgba(47,107,255,0.12)' }}>
                      {p.sku}
                    </span>
                  </td>
                  <td className="max-w-[280px]">
                    <span className="text-xs text-gray-900 line-clamp-2 leading-relaxed">{p.descricao}</span>
                  </td>
                  <td>
                    {p.familia_risco && (
                      <span className="flex items-center gap-1.5 text-xs">
                        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: p.familia_cor || '#6B7280' }}></span>
                        <span className="text-gray-700">{p.familia_risco.replace('Proteção ', '')}</span>
                      </span>
                    )}
                  </td>
                  <td>
                    {p.nr_principal && (
                      <span className="badge badge-blue text-xs">{p.nr_principal}</span>
                    )}
                  </td>
                  <td>
                    <span className="font-mono text-xs text-gray-600">{p.ca || '—'}</span>
                  </td>
                  <td>
                    <span className={`badge text-xs ${CA_STATUS_BADGE[p.ca_status] || 'badge-gray'}`}>
                      {CA_STATUS_LABEL[p.ca_status] || p.ca_status}
                    </span>
                  </td>
                  <td className="text-xs text-gray-600 whitespace-nowrap">
                    {p.validade_ca ? new Date(p.validade_ca).toLocaleDateString('pt-BR') : '—'}
                  </td>
                  <td className="text-xs text-gray-600">{p.segmento || '—'}</td>
                  <td>
                    <button className="p-1.5 text-gray-400 hover:text-[#4D8DFF] hover:bg-white/5 rounded transition-all">
                      <ExternalLink size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination && pagination.pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 bg-gray-50">
            <span className="text-xs text-gray-500">
              Mostrando {((page - 1) * limit) + 1}–{Math.min(page * limit, pagination.total)} de {pagination.total.toLocaleString('pt-BR')} produtos
            </span>
            <div className="flex items-center gap-1">
              <button onClick={() => setPage(1)} disabled={page === 1} className="btn-secondary px-2 py-1.5 text-xs disabled:opacity-40">‹‹</button>
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="btn-secondary px-2 py-1.5">
                <ChevronLeft size={14} />
              </button>
              {Array.from({ length: Math.min(5, pagination.pages) }, (_, i) => {
                let p;
                if (pagination.pages <= 5) p = i + 1;
                else if (page <= 3) p = i + 1;
                else if (page >= pagination.pages - 2) p = pagination.pages - 4 + i;
                else p = page - 2 + i;
                return (
                  <button key={p} onClick={() => setPage(p)} className="px-3 py-1.5 text-xs rounded-lg font-medium transition-all" style={page === p ? { background: '#2F81F7', color: '#fff' } : { background: 'rgba(255,255,255,0.05)', color: '#8B949E', border: '1px solid rgba(255,255,255,0.1)' }}>
                    {p}
                  </button>
                );
              })}
              <button onClick={() => setPage(p => Math.min(pagination.pages, p + 1))} disabled={page === pagination.pages} className="btn-secondary px-2 py-1.5">
                <ChevronRight size={14} />
              </button>
              <button onClick={() => setPage(pagination.pages)} disabled={page === pagination.pages} className="btn-secondary px-2 py-1.5 text-xs disabled:opacity-40">››</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
