import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Shield, Package, ChevronRight, Loader2, AlertTriangle } from 'lucide-react';

const RISK_ICONS = {
  quimico: '⚗️', fisico: '🔊', biologico: '🦠', ergonomico: '🏗️', acidente: '⚠️'
};

const TIPO_COLORS = {
  quimico: 'bg-purple-50 border-purple-200 text-purple-700',
  fisico: 'bg-blue-50 border-blue-200 text-blue-700',
  biologico: 'bg-green-50 border-green-200 text-green-700',
  ergonomico: 'bg-yellow-50 border-yellow-200 text-yellow-700',
  acidente: 'bg-red-50 border-red-200 text-red-700'
};

const CA_STATUS_BADGE = {
  valido: 'badge-green', vencendo: 'badge-yellow', vencido: 'badge-red', sem_ca: 'badge-gray'
};
const CA_STATUS_LABEL = { valido: 'Válido', vencendo: 'Vencendo', vencido: 'Vencido', sem_ca: 'Sem CA' };

export default function MapaRisco() {
  const navigate = useNavigate();
  const { selectedPortfolio } = useAuth();
  const [selected, setSelected] = useState(null);
  const [page, setPage] = useState(1);

  const { data: riscos, isLoading } = useQuery({
    queryKey: ['riscos', selectedPortfolio],
    queryFn: () => api.get('/riscos', { params: { portfolio: selectedPortfolio } }).then(r => r.data)
  });

  const { data: detalhe, isLoading: loadingDetalhe } = useQuery({
    queryKey: ['risco-detalhe', selected, page, selectedPortfolio],
    queryFn: () => api.get(`/riscos/${selected}/detalhe`, { params: { page, limit: 20, portfolio: selectedPortfolio } }).then(r => r.data),
    enabled: !!selected,
    keepPreviousData: true
  });

  if (isLoading) return (
    <div className="flex items-center justify-center h-64 text-gray-400">
      <Loader2 size={20} className="animate-spin mr-2" /> Carregando mapa de riscos...
    </div>
  );

  // Agrupar por tipo
  const byTipo = (riscos || []).reduce((acc, r) => {
    const tipo = r.tipo || 'acidente';
    if (!acc[tipo]) acc[tipo] = [];
    acc[tipo].push(r);
    return acc;
  }, {});

  return (
    <div className="space-y-5 fade-in">
      <div>
        <h1 className="text-xl md:text-2xl font-bold text-gray-900">Mapa de Risco</h1>
        <p className="text-gray-500 text-sm mt-1">Visualize produtos por tipo de risco ocupacional controlado</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        {/* Lista de riscos agrupados */}
        <div className="card overflow-hidden">
          <div className="p-4 border-b border-gray-100 bg-gray-50">
            <h3 className="font-semibold text-gray-900 text-sm">Riscos Ocupacionais</h3>
          </div>
          <div className="overflow-y-auto max-h-[600px]">
            {Object.entries(byTipo).map(([tipo, items]) => (
              <div key={tipo}>
                <div className={`px-4 py-2 text-xs font-bold uppercase tracking-wider border-b ${TIPO_COLORS[tipo] || 'bg-gray-50 text-gray-500'}`}>
                  {RISK_ICONS[tipo]} {tipo}
                </div>
                {items.map(r => (
                  <button
                    key={r.id}
                    onClick={() => { setSelected(r.codigo); setPage(1); }}
                    className={`w-full flex items-center justify-between px-4 py-3 border-b border-gray-50 text-left transition-all ${selected === r.codigo ? 'border-l-2 border-l-[#2F81F7]' : 'hover:bg-white/5'}`}
                    style={selected === r.codigo ? { background: 'rgba(47,129,247,0.08)' } : {}}
                  >
                    <span className={`text-sm font-medium ${selected === r.codigo ? 'text-[#4D8DFF]' : 'text-gray-100'}`}>{r.nome}</span>
                    <span className="text-xs font-semibold text-gray-500">{parseInt(r.total_produtos).toLocaleString('pt-BR')}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Detalhe */}
        <div className="lg:col-span-3 space-y-4">
          {!selected ? (
            <div className="card p-12 text-center text-gray-400">
              <AlertTriangle size={48} className="mx-auto mb-3 opacity-30" />
              <p className="font-medium">Selecione um risco para visualizar</p>
            </div>
          ) : loadingDetalhe ? (
            <div className="card p-12 text-center"><Loader2 size={24} className="animate-spin mx-auto" /></div>
          ) : detalhe ? (
            <>
              {/* Header */}
              <div className={`card p-5 border-2 ${TIPO_COLORS[detalhe.risco.tipo] || 'bg-gray-50 border-gray-200'}`}>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-2xl">{RISK_ICONS[detalhe.risco.tipo]}</span>
                      <h2 className="text-xl font-bold">{detalhe.risco.nome}</h2>
                    </div>
                    <p className="text-sm opacity-70 capitalize">Tipo: {detalhe.risco.tipo}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-3xl font-bold">{detalhe.pagination?.total?.toLocaleString('pt-BR')}</p>
                    <p className="text-xs opacity-60">produtos</p>
                  </div>
                </div>
              </div>

              {/* NRs / Famílias / Segmentos */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="card p-4">
                  <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">NRs Relacionadas</h4>
                  <div className="space-y-1.5">
                    {detalhe.nrs.map(nr => (
                      <div key={nr.codigo} className="flex items-center justify-between text-xs">
                        <span className="badge badge-blue">{nr.codigo}</span>
                        <span className="font-semibold text-gray-700">{parseInt(nr.total).toLocaleString('pt-BR')}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="card p-4">
                  <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Famílias de EPI</h4>
                  <div className="space-y-1.5">
                    {detalhe.familias.slice(0, 6).map(f => (
                      <div key={f.nome} className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full" style={{ background: f.cor_hex }}></span>
                          {f.nome.replace('Proteção ', '')}
                        </span>
                        <span className="font-semibold">{parseInt(f.total).toLocaleString('pt-BR')}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="card p-4">
                  <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Segmentos</h4>
                  <div className="space-y-1.5">
                    {detalhe.segmentos.slice(0, 6).map(s => (
                      <div key={s.nome} className="flex items-center justify-between text-xs">
                        <span className="text-gray-700 truncate">{s.nome}</span>
                        <span className="font-semibold">{parseInt(s.total).toLocaleString('pt-BR')}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Produtos */}
              <div className="card overflow-hidden">
                <div className="px-5 py-3 border-b bg-gray-50 flex justify-between items-center">
                  <h4 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                    <Package size={15} /> Produtos que controlam este risco
                  </h4>
                </div>
                <div className="divide-y divide-gray-50">
                  {detalhe.produtos.map(p => (
                    <div
                      key={p.id}
                      onClick={() => navigate(`/produtos/${p.id}`)}
                      className="flex items-center gap-4 px-5 py-3 hover:bg-white/5 cursor-pointer group transition-all"
                    >
                      <span className="font-mono text-xs font-bold px-2 py-1 rounded w-28 flex-shrink-0" style={{ color: '#4D8DFF', background: 'rgba(47,107,255,0.12)' }}>{p.sku}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-gray-900 truncate">{p.descricao}</p>
                        {p.familia_risco && (
                          <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                            <span className="w-2 h-2 rounded-full" style={{ background: p.cor_hex }}></span>
                            {p.familia_risco}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`badge text-xs ${CA_STATUS_BADGE[p.ca_status] || 'badge-gray'}`}>
                          {CA_STATUS_LABEL[p.ca_status]}
                        </span>
                        <ChevronRight size={14} className="text-gray-300 group-hover:text-brand-500" />
                      </div>
                    </div>
                  ))}
                </div>
                {detalhe.pagination?.pages > 1 && (
                  <div className="flex items-center justify-between px-5 py-3 border-t bg-gray-50">
                    <span className="text-xs text-gray-500">Página {page} de {detalhe.pagination.pages}</span>
                    <div className="flex gap-2">
                      <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="btn-secondary px-3 py-1 text-xs disabled:opacity-40">Anterior</button>
                      <button onClick={() => setPage(p => p + 1)} disabled={page >= detalhe.pagination.pages} className="btn-secondary px-3 py-1 text-xs disabled:opacity-40">Próximo</button>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
