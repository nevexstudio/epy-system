import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Upload, Clock, CheckCircle, XCircle, AlertTriangle, Loader2, Package } from 'lucide-react';

const fetchLogs = (portfolio) => api.get('/dashboard/stats', { params: { portfolio } }).then(r => r.data.ultimos_imports || []);

const STATUS_ICON = {
  concluido:    <CheckCircle size={14} className="text-green-500" />,
  em_andamento: <Loader2 size={14} className="animate-spin text-blue-500" />,
  erro:         <XCircle size={14} className="text-red-500" />
};

export default function Importacao() {
  const { isAdmin, selectedPortfolio, portfolios, selectedPortfolioObj } = useAuth();
  const [targetPortfolio, setTargetPortfolio] = useState(selectedPortfolio || '');

  const { data: logs, refetch } = useQuery({
    queryKey: ['import-logs', targetPortfolio || selectedPortfolio],
    queryFn: () => fetchLogs(targetPortfolio || selectedPortfolio),
    refetchInterval: 5000
  });

  const portOptions = isAdmin
    ? portfolios
    : [{ slug: selectedPortfolioObj?.slug, nome: selectedPortfolioObj?.nome }];

  const portfolioNome = portOptions.find(p => p.slug === (targetPortfolio || selectedPortfolio))?.nome || 'Portfólio';

  return (
    <div className="space-y-6 fade-in">
      <div>
        <h1 className="text-xl md:text-2xl font-bold text-gray-900">Importação de Produtos</h1>
        <p className="text-gray-500 text-sm mt-1">Importe planilhas Excel por portfólio via linha de comando</p>
      </div>

      {/* Portfólio alvo (admin pode escolher) */}
      {isAdmin && (
        <div className="card p-5">
          <h3 className="text-base font-semibold text-gray-900 mb-3">Portfólio de Destino</h3>
          <div className="flex gap-3">
            {portfolios.map(pf => (
              <button
                key={pf.slug}
                onClick={() => setTargetPortfolio(pf.slug)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border-2 text-sm font-medium transition-all
                  ${targetPortfolio === pf.slug ? 'border-transparent text-white' : 'border-gray-200 text-gray-700 hover:border-gray-300 bg-white'}`}
                style={targetPortfolio === pf.slug ? { backgroundColor: pf.cor_tema } : {}}
              >
                <span
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: targetPortfolio === pf.slug ? 'rgba(255,255,255,0.7)' : pf.cor_tema }}
                />
                {pf.nome}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Instruções de importação */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-3">
            <Upload size={18} className="text-brand-600" />
            <h3 className="text-base font-semibold text-gray-900">Como Importar</h3>
          </div>
          <ol className="space-y-3 text-sm text-gray-600">
            <li className="flex gap-3">
              <span className="w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(47,107,255,0.15)', color: '#4D8DFF' }}>1</span>
              <span>Coloque o arquivo <code className="bg-gray-100 px-1 rounded">.xlsx</code> na pasta <code className="bg-gray-100 px-1 rounded">/import</code> do projeto</span>
            </li>
            <li className="flex gap-3">
              <span className="w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(47,107,255,0.15)', color: '#4D8DFF' }}>2</span>
              <span>Execute o comando abaixo no terminal</span>
            </li>
            <li className="flex gap-3">
              <span className="w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(47,107,255,0.15)', color: '#4D8DFF' }}>3</span>
              <span>Aguarde a conclusão — o log aparece abaixo automaticamente</span>
            </li>
          </ol>
          <div className="mt-4 pt-4 border-t border-gray-100">
            <p className="text-xs font-semibold text-gray-500 mb-2">Formatos suportados (detecção automática):</p>
            <div className="space-y-1 text-xs text-gray-500">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 flex-shrink-0" />
                <span><strong>SP</strong> — coluna <code className="bg-gray-100 px-1 rounded">Código</code> / <code className="bg-gray-100 px-1 rounded">Descrição</code> (Protheus)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-400 flex-shrink-0" />
                <span><strong>Bunzl</strong> — coluna <code className="bg-gray-100 px-1 rounded">SKU</code> / <code className="bg-gray-100 px-1 rounded">Descrição SKU</code> (Export)</span>
              </div>
            </div>
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center gap-2 mb-3">
            <Package size={18} className="text-brand-600" />
            <h3 className="text-base font-semibold text-gray-900">Comandos</h3>
          </div>
          <div className="space-y-3">
            {portOptions.filter(p => p.slug).map(pf => (
              <div key={pf.slug}>
                <p className="text-xs text-gray-500 mb-1 font-medium">{pf.nome}:</p>
                <code className="block bg-gray-900 text-green-400 text-xs p-3 rounded-lg font-mono leading-relaxed">
                  docker compose exec backend npm run import:produtos -- \<br />
                  &nbsp;&nbsp;--portfolio={pf.slug} \<br />
                  &nbsp;&nbsp;--file=/import/{pf.slug}.xlsx
                </code>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Histórico de importações */}
      <div className="card overflow-hidden">
        <div className="p-5 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-base font-semibold text-gray-900">Histórico de Importações</h3>
          <button onClick={() => refetch()} className="text-sm text-brand-600 hover:text-brand-800 font-medium">Atualizar</button>
        </div>
        {!logs || logs.length === 0 ? (
          <div className="p-12 text-center text-gray-400">
            <Clock size={40} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm">Nenhuma importação realizada ainda</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left px-4 py-3 text-gray-600 font-semibold">Arquivo</th>
                <th className="text-left px-4 py-3 text-gray-600 font-semibold hidden sm:table-cell">Portfólio</th>
                <th className="text-center px-3 py-3 text-gray-600 font-semibold">Processados</th>
                <th className="text-center px-3 py-3 text-gray-600 font-semibold">Inseridos</th>
                <th className="text-center px-3 py-3 text-gray-600 font-semibold">Atualizados</th>
                <th className="text-center px-3 py-3 text-gray-600 font-semibold">Erros</th>
                <th className="text-center px-3 py-3 text-gray-600 font-semibold">Status</th>
                <th className="text-left px-4 py-3 text-gray-600 font-semibold hidden md:table-cell">Data</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log, idx) => (
                <tr key={idx} className={`border-t border-gray-50 ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}`}>
                  <td className="px-4 py-2.5 font-medium text-gray-900 max-w-[150px] truncate">{log.arquivo || '—'}</td>
                  <td className="px-4 py-2.5 text-gray-500 text-xs hidden sm:table-cell">{log.portfolio_nome || '—'}</td>
                  <td className="px-3 py-2.5 text-center text-gray-700">{log.processados?.toLocaleString('pt-BR') || 0}</td>
                  <td className="px-3 py-2.5 text-center text-green-600 font-medium">{log.inseridos?.toLocaleString('pt-BR') || 0}</td>
                  <td className="px-3 py-2.5 text-center text-blue-600 font-medium">{log.atualizados?.toLocaleString('pt-BR') || 0}</td>
                  <td className="px-3 py-2.5 text-center text-red-600">{log.erros?.toLocaleString('pt-BR') || 0}</td>
                  <td className="px-3 py-2.5 text-center">
                    <span className="flex items-center justify-center gap-1">
                      {STATUS_ICON[log.status] || null}
                      <span className={`text-xs font-medium ${log.status === 'concluido' ? 'text-green-600' : log.status === 'erro' ? 'text-red-600' : 'text-blue-600'}`}>
                        {log.status}
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-gray-400 hidden md:table-cell">
                    {log.iniciado_em ? new Date(log.iniciado_em).toLocaleString('pt-BR') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
