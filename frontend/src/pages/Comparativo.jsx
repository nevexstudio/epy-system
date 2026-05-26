import { useQuery } from '@tanstack/react-query';
import api from '../api/client';
import { useNavigate } from 'react-router-dom';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Legend, RadarChart, Radar, PolarGrid, PolarAngleAxis
} from 'recharts';
import { Package, Shield, CheckCircle, XCircle, AlertTriangle, BarChart2, Loader2, Download, GitCompare } from 'lucide-react';

const fetchStats     = () => api.get('/comparativo/stats').then(r => r.data);
const fetchPorNR     = () => api.get('/comparativo/por-nr').then(r => r.data);
const fetchPorFamilia= () => api.get('/comparativo/por-familia').then(r => r.data);
const fetchPorRisco  = () => api.get('/comparativo/por-risco').then(r => r.data);

const PORTFOLIO_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444'];

function StatCard({ label, valueA, valueB, portfolios, icon: Icon, color = 'blue' }) {
  const colorsA = { blue: 'bg-blue-50 text-blue-600', green: 'bg-emerald-50 text-emerald-600', red: 'bg-red-50 text-red-600', yellow: 'bg-yellow-50 text-yellow-600', gray: 'bg-gray-100 text-gray-500' };
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 mb-3">
        <div className={`p-2 rounded-lg ${colorsA[color]}`}><Icon size={16} /></div>
        <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {portfolios.map((pf, i) => (
          <div key={pf.slug} className="text-center p-2 rounded-lg bg-gray-50">
            <div className="text-xs font-medium mb-1 truncate" style={{ color: PORTFOLIO_COLORS[i] }}>{pf.nome}</div>
            <div className="text-2xl font-bold text-gray-900">{(i === 0 ? valueA : valueB)?.toLocaleString('pt-BR') ?? '—'}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Comparativo() {
  const navigate = useNavigate();
  const { data: stats, isLoading: loadingStats } = useQuery({ queryKey: ['comp-stats'], queryFn: fetchStats });
  const { data: nrData,  isLoading: loadingNR }  = useQuery({ queryKey: ['comp-nr'],    queryFn: fetchPorNR });
  const { data: famData, isLoading: loadingFam }  = useQuery({ queryKey: ['comp-fam'],   queryFn: fetchPorFamilia });
  const { data: riskData }                        = useQuery({ queryKey: ['comp-risk'],  queryFn: fetchPorRisco });

  if (loadingStats) return (
    <div className="flex items-center justify-center h-64 text-gray-400">
      <Loader2 size={20} className="animate-spin mr-2" /> Carregando comparativo...
    </div>
  );

  const portfolios = stats?.map(s => s.portfolio) || [];

  return (
    <div className="space-y-6 fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-gray-900 flex items-center gap-2">
            <BarChart2 size={22} className="text-violet-600 flex-shrink-0" />
            Dashboard Comparativo
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            {portfolios.map(p => p.nome).join(' × ')} — visão lado a lado
          </p>
        </div>
        <button
          onClick={() => navigate('/comparativo/lacunas')}
          className="flex items-center gap-2 px-4 py-2 bg-violet-600 text-white rounded-lg text-sm font-medium hover:bg-violet-700 transition-all"
        >
          <GitCompare size={16} />
          <span className="hidden sm:inline">Análise de Lacunas</span>
        </button>
      </div>

      {/* Cards resumo */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Total de Produtos" valueA={stats[0]?.total} valueB={stats[1]?.total} portfolios={portfolios} icon={Package} color="blue" />
          <StatCard label="NRs Cobertas"      valueA={stats[0]?.nrs_cobertas} valueB={stats[1]?.nrs_cobertas} portfolios={portfolios} icon={Shield} color="green" />
          <StatCard label="Produtos com CA"   valueA={stats[0]?.com_ca} valueB={stats[1]?.com_ca} portfolios={portfolios} icon={CheckCircle} color="green" />
          <StatCard label="Produtos sem CA"   valueA={stats[0]?.sem_ca} valueB={stats[1]?.sem_ca} portfolios={portfolios} icon={XCircle} color="gray" />
          <StatCard label="CA Vencido"        valueA={stats[0]?.ca_vencido} valueB={stats[1]?.ca_vencido} portfolios={portfolios} icon={AlertTriangle} color="red" />
          <StatCard label="CA Vencendo"       valueA={stats[0]?.ca_vencendo} valueB={stats[1]?.ca_vencendo} portfolios={portfolios} icon={AlertTriangle} color="yellow" />
        </div>
      )}

      {/* Gráficos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Por NR */}
        <div className="card p-5">
          <h3 className="text-base font-semibold text-gray-900 mb-4">Produtos por NR</h3>
          {loadingNR ? <div className="h-64 flex items-center justify-center text-gray-400"><Loader2 size={18} className="animate-spin" /></div> : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={(nrData?.data || []).slice(0, 12)} layout="vertical" margin={{ left: 10, right: 10, top: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="nr" type="category" tick={{ fontSize: 10 }} width={45} />
                <Tooltip />
                <Legend />
                {portfolios.map((pf, i) => (
                  <Bar key={pf.slug} dataKey={pf.slug} name={pf.nome} fill={PORTFOLIO_COLORS[i]} radius={[0, 3, 3, 0]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Por Família */}
        <div className="card p-5">
          <h3 className="text-base font-semibold text-gray-900 mb-4">Produtos por Família de Risco</h3>
          {loadingFam ? <div className="h-64 flex items-center justify-center text-gray-400"><Loader2 size={18} className="animate-spin" /></div> : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={(famData?.data || []).slice(0, 10)} margin={{ top: 0, right: 10, left: -20, bottom: 60 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" />
                <XAxis dataKey="familia" tick={{ fontSize: 10, fill: '#6B7280' }} angle={-35} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                {portfolios.map((pf, i) => (
                  <Bar key={pf.slug} dataKey={pf.slug} name={pf.nome} fill={PORTFOLIO_COLORS[i]} radius={[3, 3, 0, 0]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Por Risco */}
        {riskData && (
          <div className="card p-5 lg:col-span-2">
            <h3 className="text-base font-semibold text-gray-900 mb-4">Produtos por Risco Controlado</h3>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={(riskData?.data || []).slice(0, 12)} layout="vertical" margin={{ left: 10, right: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="risco" type="category" tick={{ fontSize: 10 }} width={140} />
                <Tooltip />
                <Legend />
                {portfolios.map((pf, i) => (
                  <Bar key={pf.slug} dataKey={pf.slug} name={pf.nome} fill={PORTFOLIO_COLORS[i]} radius={[0, 3, 3, 0]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Tabela cobertura NR */}
      {nrData && (
        <div className="card overflow-hidden">
          <div className="p-5 border-b border-gray-100">
            <h3 className="text-base font-semibold text-gray-900">Cobertura por NR — Matriz Comparativa</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="text-left px-4 py-3 text-gray-600 font-semibold">NR</th>
                  {portfolios.map((pf, i) => (
                    <th key={pf.slug} className="text-center px-4 py-3 font-semibold" style={{ color: PORTFOLIO_COLORS[i] }}>{pf.nome}</th>
                  ))}
                  <th className="text-center px-4 py-3 text-gray-600 font-semibold">Lacuna?</th>
                </tr>
              </thead>
              <tbody>
                {(nrData.data || []).map((row, idx) => {
                  const values = portfolios.map(pf => row[pf.slug] || 0);
                  const hasGap = values.some(v => v === 0);
                  return (
                    <tr key={row.nr} className={`border-t border-gray-50 ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}`}>
                      <td className="px-4 py-2.5">
                        <span className="font-semibold text-gray-900">{row.nr}</span>
                        <span className="text-gray-400 text-xs ml-2 hidden sm:inline">{row.nome?.replace(row.nr, '').trim().slice(0, 40)}</span>
                      </td>
                      {portfolios.map((pf, i) => (
                        <td key={pf.slug} className="px-4 py-2.5 text-center">
                          <span className={`font-semibold ${row[pf.slug] > 0 ? 'text-gray-900' : 'text-red-400'}`}>
                            {(row[pf.slug] || 0).toLocaleString('pt-BR')}
                          </span>
                        </td>
                      ))}
                      <td className="px-4 py-2.5 text-center">
                        {hasGap
                          ? <span className="text-xs font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">Lacuna</span>
                          : <span className="text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded-full">OK</span>
                        }
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
