import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Map, Package, ChevronRight, Shield, Users, Loader2 } from 'lucide-react';

const fetchNormas = (portfolio) => api.get('/normas', { params: { portfolio } }).then(r => r.data);
const fetchNormaDetalhe = (codigo, page, portfolio) => api.get(`/normas/${codigo}/detalhe`, { params: { page, limit: 20, portfolio } }).then(r => r.data);

export default function MapaNR() {
  const navigate = useNavigate();
  const { selectedPortfolio, selectedPortfolioObj } = useAuth();
  const [selectedNR, setSelectedNR] = useState(null);
  const [page, setPage] = useState(1);

  const { data: normas, isLoading } = useQuery({
    queryKey: ['normas', selectedPortfolio],
    queryFn: () => fetchNormas(selectedPortfolio)
  });
  const { data: detalhe, isLoading: loadingDetalhe } = useQuery({
    queryKey: ['norma-detalhe', selectedNR, page, selectedPortfolio],
    queryFn: () => fetchNormaDetalhe(selectedNR, page, selectedPortfolio),
    enabled: !!selectedNR,
    keepPreviousData: true
  });

  const CA_STATUS_BADGE = { valido: 'badge-green', vencendo: 'badge-yellow', vencido: 'badge-red', sem_ca: 'badge-gray' };
  const CA_STATUS_LABEL = { valido: 'Válido', vencendo: 'Vencendo', vencido: 'Vencido', sem_ca: 'Sem CA' };

  if (isLoading) return (
    <div className="flex items-center justify-center h-64 text-gray-400">
      <Loader2 size={20} className="animate-spin mr-2" /> Carregando mapa de NRs...
    </div>
  );

  return (
    <div className="space-y-5 fade-in">
      <div>
        <h1 className="text-xl md:text-2xl font-bold text-gray-900">Mapa por NR</h1>
        <p className="text-gray-500 text-sm mt-1">Navegue pelo portfólio organizado por Norma Regulamentadora</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        {/* Lista NRs */}
        <div className="card overflow-hidden">
          <div className="p-4 border-b border-gray-100 bg-gray-50">
            <h3 className="font-semibold text-gray-900 text-sm">Normas Regulamentadoras</h3>
            <p className="text-xs text-gray-500 mt-0.5">{normas?.length} NRs com produtos</p>
          </div>
          <div className="overflow-y-auto max-h-[600px]">
            {normas?.map(nr => (
              <button
                key={nr.id}
                onClick={() => { setSelectedNR(nr.codigo); setPage(1); }}
                className={`w-full flex items-center justify-between px-4 py-3 border-b border-gray-50 text-left transition-all ${selectedNR === nr.codigo ? 'border-l-2 border-l-[#2F81F7]' : 'hover:bg-white/5'}`}
                style={selectedNR === nr.codigo ? { background: 'rgba(47,129,247,0.08)' } : {}}
              >
                <div>
                  <p className={`text-sm font-bold ${selectedNR === nr.codigo ? 'text-[#4D8DFF]' : 'text-gray-100'}`}>{nr.codigo}</p>
                  <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{nr.nome.replace(nr.codigo, '').trim()}</p>
                </div>
                <div className="text-right flex-shrink-0 ml-2">
                  <span className="text-xs font-semibold text-gray-600">{parseInt(nr.total_produtos).toLocaleString('pt-BR')}</span>
                  <p className="text-xs text-gray-400">produtos</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Detalhe NR */}
        <div className="lg:col-span-3 space-y-4">
          {!selectedNR ? (
            <div className="card p-12 text-center text-gray-400">
              <Map size={48} className="mx-auto mb-3 opacity-30" />
              <p className="font-medium">Selecione uma NR para visualizar o mapa</p>
              <p className="text-sm mt-1">Clique em qualquer NR na lista ao lado</p>
            </div>
          ) : loadingDetalhe ? (
            <div className="card p-12 text-center text-gray-400">
              <Loader2 size={24} className="animate-spin mx-auto mb-2" />
              <p className="text-sm">Carregando...</p>
            </div>
          ) : detalhe ? (
            <>
              {/* NR Header */}
              <div className="card p-5 bg-gradient-to-br from-brand-800 to-brand-900 text-white">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-2xl font-bold">{detalhe.norma.codigo}</h2>
                    <p className="text-brand-200 text-sm mt-1">{detalhe.norma.nome}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-3xl font-bold text-accent-400">{detalhe.total_produtos.toLocaleString('pt-BR')}</p>
                    <p className="text-brand-300 text-xs">produtos vinculados</p>
                  </div>
                </div>
              </div>

              {/* Família, Segmentos, Riscos */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="card p-4">
                  <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                    <Shield size={13} /> Famílias de Risco
                  </h4>
                  <div className="space-y-2">
                    {detalhe.familias.slice(0, 6).map(f => (
                      <div key={f.nome} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full" style={{ background: f.cor_hex }}></span>
                          <span className="text-gray-700 truncate max-w-[120px]">{f.nome.replace('Proteção ', '')}</span>
                        </div>
                        <span className="font-semibold text-gray-900">{parseInt(f.total).toLocaleString('pt-BR')}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card p-4">
                  <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                    <Users size={13} /> Segmentos
                  </h4>
                  <div className="space-y-2">
                    {detalhe.segmentos.slice(0, 6).map(s => (
                      <div key={s.nome} className="flex items-center justify-between text-xs">
                        <span className="text-gray-700 truncate">{s.nome}</span>
                        <span className="font-semibold text-gray-900">{parseInt(s.total).toLocaleString('pt-BR')}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card p-4">
                  <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Riscos Relacionados</h4>
                  <div className="space-y-2">
                    {detalhe.riscos.slice(0, 6).map(r => (
                      <div key={r.nome} className="flex items-center justify-between text-xs">
                        <span className="text-gray-700 truncate">{r.nome}</span>
                        <span className="font-semibold text-gray-900">{parseInt(r.total).toLocaleString('pt-BR')}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Produtos */}
              <div className="card overflow-hidden">
                <div className="px-5 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                    <Package size={15} /> Produtos desta NR
                  </h4>
                  <span className="text-xs text-gray-500">{detalhe.total_produtos.toLocaleString('pt-BR')} total</span>
                </div>
                <div className="divide-y divide-gray-50">
                  {detalhe.produtos.map(p => (
                    <div
                      key={p.id}
                      onClick={() => navigate(`/produtos/${p.id}`)}
                      className="flex items-center gap-4 px-5 py-3 hover:bg-white/5 cursor-pointer transition-all group"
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
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {p.ca && <span className="text-xs font-mono text-gray-400">CA {p.ca}</span>}
                        <span className={`badge text-xs ${CA_STATUS_BADGE[p.ca_status] || 'badge-gray'}`}>
                          {CA_STATUS_LABEL[p.ca_status]}
                        </span>
                        <ChevronRight size={14} className="text-gray-300 group-hover:text-brand-500" />
                      </div>
                    </div>
                  ))}
                </div>
                {/* Paginação */}
                {detalhe.pagination?.pages > 1 && (
                  <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100 bg-gray-50">
                    <span className="text-xs text-gray-500">Página {page} de {detalhe.pagination.pages}</span>
                    <div className="flex gap-2">
                      <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Anterior</button>
                      <button onClick={() => setPage(p => p + 1)} disabled={page >= detalhe.pagination.pages} className="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Próximo</button>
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
