import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { AlertTriangle, ArrowRight, CheckCircle, Loader2, TrendingUp } from 'lucide-react';

const fetchOportunidades = (portfolio) => api.get('/dashboard/oportunidades', { params: { portfolio } }).then(r => r.data);

const SEV_STYLES = {
  critica: { bar: 'bg-red-500', card: 'border-red-200 bg-red-50', badge: 'bg-red-500', text: 'text-red-700', label: 'CRÍTICO' },
  alta: { bar: 'bg-orange-400', card: 'border-orange-200 bg-orange-50', badge: 'bg-orange-400', text: 'text-orange-700', label: 'ALTO' },
  media: { bar: 'bg-yellow-400', card: 'border-yellow-200 bg-yellow-50', badge: 'bg-yellow-400', text: 'text-yellow-700', label: 'MÉDIO' },
  baixa: { bar: 'bg-blue-400', card: 'border-blue-200 bg-blue-50', badge: 'bg-blue-400', text: 'text-blue-700', label: 'BAIXO' }
};

export default function Oportunidades() {
  const navigate = useNavigate();
  const { selectedPortfolio } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ['oportunidades', selectedPortfolio],
    queryFn: () => fetchOportunidades(selectedPortfolio)
  });

  if (isLoading) return (
    <div className="flex items-center justify-center h-64 text-gray-400">
      <Loader2 size={20} className="animate-spin mr-2" /> Analisando portfólio...
    </div>
  );

  const totalOportunidades = data?.reduce((sum, op) => sum + op.total, 0) || 0;
  const criticas = data?.filter(op => op.severidade === 'critica' && op.total > 0) || [];
  const outras = data?.filter(op => op.severidade !== 'critica' && op.total > 0) || [];

  return (
    <div className="space-y-6 fade-in max-w-4xl">
      <div>
        <h1 className="text-xl md:text-2xl font-bold text-gray-900">Oportunidades de Melhoria</h1>
        <p className="text-gray-500 text-sm mt-1">Identifique lacunas no portfólio e melhore a conformidade</p>
      </div>

      {/* Resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-5">
          <p className="text-xs text-gray-500 font-medium">Total de Oportunidades</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">{totalOportunidades.toLocaleString('pt-BR')}</p>
          <p className="text-xs text-gray-400 mt-1">produtos a revisar</p>
        </div>
        <div className="card p-5 border-red-200 bg-red-50">
          <p className="text-xs text-red-600 font-medium">Críticos</p>
          <p className="text-3xl font-bold text-red-700 mt-1">
            {criticas.reduce((s, op) => s + op.total, 0).toLocaleString('pt-BR')}
          </p>
          <p className="text-xs text-red-500 mt-1">ação imediata requerida</p>
        </div>
        <div className="card p-5 border-green-200 bg-green-50">
          <p className="text-xs text-green-600 font-medium">Tipo de Oportunidade</p>
          <p className="text-3xl font-bold text-green-700 mt-1">{data?.length || 0}</p>
          <p className="text-xs text-green-500 mt-1">categorias identificadas</p>
        </div>
      </div>

      {/* Oportunidades críticas em destaque */}
      {criticas.length > 0 && (
        <div>
          <h2 className="text-base font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <AlertTriangle size={16} className="text-red-500" />
            Ação Imediata Necessária
          </h2>
          <div className="space-y-3">
            {criticas.map(op => {
              const s = SEV_STYLES[op.severidade];
              return (
                <div key={op.tipo} className={`card border p-5 ${s.card}`}>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded text-white ${s.badge}`}>{s.label}</span>
                        <h3 className={`font-semibold text-base ${s.text}`}>{op.titulo}</h3>
                      </div>
                      <p className="text-sm text-gray-600">{op.descricao}</p>
                    </div>
                    <div className="text-right ml-6 flex-shrink-0">
                      <p className={`text-4xl font-bold ${s.text}`}>{op.total.toLocaleString('pt-BR')}</p>
                      <p className="text-xs text-gray-500">produtos</p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between">
                    <div className="flex-1 bg-white/50 rounded-full h-2 mr-4">
                      <div className={`h-2 rounded-full ${s.bar}`} style={{ width: `${Math.min(100, (op.total / totalOportunidades) * 100 * 3)}%` }}></div>
                    </div>
                    <button
                      onClick={() => navigate(op.acao)}
                      className={`flex items-center gap-2 text-sm font-semibold ${s.text} hover:underline`}
                    >
                      Ver produtos <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Outras oportunidades */}
      {outras.length > 0 && (
        <div>
          <h2 className="text-base font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <TrendingUp size={16} className="text-brand-600" />
            Melhorias Recomendadas
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {outras.map(op => {
              const s = SEV_STYLES[op.severidade];
              return (
                <div key={op.tipo} className={`card border p-5 hover:shadow-md transition-shadow cursor-pointer ${s.card}`} onClick={() => navigate(op.acao)}>
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <span className={`text-xs font-bold px-2 py-0.5 rounded text-white ${s.badge} mb-2 inline-block`}>{s.label}</span>
                      <h3 className={`font-semibold ${s.text}`}>{op.titulo}</h3>
                    </div>
                    <p className={`text-3xl font-bold ${s.text}`}>{op.total.toLocaleString('pt-BR')}</p>
                  </div>
                  <p className="text-xs text-gray-600 mb-3">{op.descricao}</p>
                  <div className="flex items-center gap-2 text-xs font-medium text-gray-500 hover:text-gray-700">
                    Ver produtos <ArrowRight size={12} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {data?.every(op => op.total === 0) && (
        <div className="card p-12 text-center">
          <CheckCircle size={48} className="mx-auto text-green-400 mb-3" />
          <p className="text-xl font-semibold text-gray-900">Portfólio em ótimo estado!</p>
          <p className="text-gray-500 mt-2">Nenhuma oportunidade crítica encontrada no momento.</p>
        </div>
      )}
    </div>
  );
}
