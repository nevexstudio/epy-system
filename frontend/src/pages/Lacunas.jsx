import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../api/client';
import { GitCompare, Download, Loader2, AlertTriangle, TrendingUp, ChevronDown, ChevronUp } from 'lucide-react';

const fetchLacunas = () => api.get('/comparativo/lacunas').then(r => r.data);

const NIVEL_COLORS = {
  alta:  { bg: 'bg-red-50 border-red-200', badge: 'bg-red-100 text-red-700', dot: 'bg-red-500' },
  media: { bg: 'bg-yellow-50 border-yellow-200', badge: 'bg-yellow-100 text-yellow-700', dot: 'bg-yellow-500' },
  baixa: { bg: 'bg-blue-50 border-blue-200', badge: 'bg-blue-100 text-blue-700', dot: 'bg-blue-500' },
  nenhum:{ bg: 'bg-gray-50 border-gray-100', badge: 'bg-gray-100 text-gray-600', dot: 'bg-gray-400' },
};

const PORTFOLIO_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444'];

export default function Lacunas() {
  const [filterNivel, setFilterNivel] = useState('');
  const [filterNR, setFilterNR] = useState('');
  const [sortBy, setSortBy] = useState('nivel');
  const [expanded, setExpanded] = useState(null);

  const { data, isLoading } = useQuery({ queryKey: ['comp-lacunas'], queryFn: fetchLacunas });

  const handleExport = async () => {
    try {
      const res = await api.get('/comparativo/export-lacunas', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lacunas_${Date.now()}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('Erro ao exportar');
    }
  };

  if (isLoading) return (
    <div className="flex items-center justify-center h-64 text-gray-400">
      <Loader2 size={20} className="animate-spin mr-2" /> Carregando análise de lacunas...
    </div>
  );

  const portfolios = data?.portfolios || [];
  let rows = data?.data || [];

  if (filterNivel) rows = rows.filter(r => r.nivel_oportunidade === filterNivel);
  if (filterNR)    rows = rows.filter(r => r.nr === filterNR);

  const nrs = [...new Set((data?.data || []).map(r => r.nr).filter(Boolean))].sort();

  const stats = {
    comLacuna: rows.filter(r => r.tem_lacuna).length,
    alta:      rows.filter(r => r.nivel_oportunidade === 'alta').length,
    media:     rows.filter(r => r.nivel_oportunidade === 'media').length,
  };

  return (
    <div className="space-y-6 fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-gray-900 flex items-center gap-2">
            <GitCompare size={22} className="text-violet-600 flex-shrink-0" />
            Análise de Lacunas Comerciais
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            Onde um portfólio tem cobertura e o outro não — {rows.length} combinações analisadas
          </p>
        </div>
        <button
          onClick={handleExport}
          className="flex items-center gap-2 px-4 py-2 bg-gray-800 text-white rounded-lg text-sm font-medium hover:bg-gray-900 transition-all"
        >
          <Download size={16} />
          <span className="hidden sm:inline">Exportar Excel</span>
        </button>
      </div>

      {/* KPIs rápidos */}
      <div className="grid grid-cols-3 gap-4">
        <div className="card p-4 text-center">
          <div className="text-3xl font-bold text-red-600">{stats.comLacuna}</div>
          <div className="text-sm text-gray-500 mt-1">Com lacuna</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-3xl font-bold text-orange-500">{stats.alta}</div>
          <div className="text-sm text-gray-500 mt-1">Oportunidade Alta</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-3xl font-bold text-yellow-500">{stats.media}</div>
          <div className="text-sm text-gray-500 mt-1">Oportunidade Média</div>
        </div>
      </div>

      {/* Filtros */}
      <div className="card p-4 flex flex-wrap gap-3 items-center">
        <select
          value={filterNivel}
          onChange={e => setFilterNivel(e.target.value)}
          className="text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-700 focus:ring-2 focus:ring-brand-500 outline-none"
        >
          <option value="">Todos os níveis</option>
          <option value="alta">Alta</option>
          <option value="media">Média</option>
          <option value="baixa">Baixa</option>
          <option value="nenhum">Nenhum</option>
        </select>
        <select
          value={filterNR}
          onChange={e => setFilterNR(e.target.value)}
          className="text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-700 focus:ring-2 focus:ring-brand-500 outline-none"
        >
          <option value="">Todas as NRs</option>
          {nrs.map(nr => <option key={nr} value={nr}>{nr}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={rows.length > 0 && filterNivel !== 'nenhum'}
            onChange={e => setFilterNivel(e.target.checked ? 'alta' : '')}
            className="rounded"
          />
          Somente com lacuna
        </label>
        <span className="ml-auto text-sm text-gray-400">{rows.length} resultados</span>
      </div>

      {/* Tabela */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="text-left px-4 py-3 text-gray-600 font-semibold">NR</th>
                <th className="text-left px-4 py-3 text-gray-600 font-semibold">Categoria</th>
                <th className="text-left px-4 py-3 text-gray-600 font-semibold hidden md:table-cell">Risco</th>
                {portfolios.map((pf, i) => (
                  <th key={pf.slug} className="text-center px-3 py-3 font-semibold" style={{ color: PORTFOLIO_COLORS[i] }}>
                    {pf.nome}
                  </th>
                ))}
                <th className="text-center px-3 py-3 text-gray-600 font-semibold">Diferença</th>
                <th className="text-center px-3 py-3 text-gray-600 font-semibold">Nível</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => {
                const c = NIVEL_COLORS[row.nivel_oportunidade] || NIVEL_COLORS.nenhum;
                const isExp = expanded === idx;
                return (
                  <>
                    <tr
                      key={idx}
                      onClick={() => setExpanded(isExp ? null : idx)}
                      className={`border-t border-gray-50 cursor-pointer
                        ${row.tem_lacuna ? c.bg : (idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/30')}`}
                    >
                      <td className="px-4 py-2.5 font-semibold text-gray-900">{row.nr}</td>
                      <td className="px-4 py-2.5 text-gray-700">{row.categoria || '—'}</td>
                      <td className="px-4 py-2.5 text-gray-500 text-xs hidden md:table-cell">{row.risco || '—'}</td>
                      {portfolios.map((pf, i) => {
                        const val = row[pf.slug] || 0;
                        return (
                          <td key={pf.slug} className="px-3 py-2.5 text-center">
                            <span className={`font-semibold ${val === 0 ? 'text-red-500' : 'text-gray-900'}`}>
                              {val.toLocaleString('pt-BR')}
                            </span>
                          </td>
                        );
                      })}
                      <td className="px-3 py-2.5 text-center">
                        <span className="font-semibold text-gray-700">{row.diferenca?.toLocaleString('pt-BR')}</span>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${c.badge}`}>
                          {row.nivel_oportunidade?.toUpperCase() || '—'}
                        </span>
                      </td>
                    </tr>
                    {isExp && (
                      <tr key={`exp-${idx}`} className="bg-violet-50">
                        <td colSpan={5 + portfolios.length} className="px-6 py-3">
                          <div className="flex items-start gap-2">
                            <TrendingUp size={14} className="text-violet-600 mt-0.5 flex-shrink-0" />
                            <p className="text-sm text-violet-800">{row.sugestao}</p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                );
              })}
              {rows.length === 0 && (
                <tr><td colSpan={5 + portfolios.length} className="px-4 py-12 text-center text-gray-400">Nenhum resultado encontrado</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
