import { useState, useEffect, useCallback } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  PieChart, Pie, Cell
} from 'recharts';
import {
  Brain, TrendingUp, AlertTriangle, Zap, Target, Award, BarChart2,
  ArrowLeftRight, Layers, Tag, Copy, Shield, Download, RefreshCw,
  ChevronLeft, ChevronRight, Search, Filter, CheckCircle, XCircle,
  AlertCircle, Info, TrendingDown, Activity
} from 'lucide-react';
import api from '../api/client';

const TABS = [
  { id: 'overview',      label: 'Visão Executiva',     icon: BarChart2 },
  { id: 'score',         label: 'Score de Maturidade', icon: Award },
  { id: 'heatmap',       label: 'Heatmap NR',          icon: Activity },
  { id: 'sku',           label: 'SKU × SKU',           icon: ArrowLeftRight },
  { id: 'cobertura-nr',  label: 'Cobertura NR',        icon: Target },
  { id: 'cobertura-cat', label: 'Cobertura Categoria', icon: Layers },
  { id: 'marcas',        label: 'Dependência Marca',   icon: Tag },
  { id: 'redundancias',  label: 'Redundâncias',        icon: Copy },
  { id: 'regulatorio',   label: 'Risco Regulatório',   icon: Shield },
  { id: 'insights',      label: 'Insights IA',         icon: Brain },
];

const NIVEL_CONFIG = {
  forte:       { label: 'Forte',       color: 'bg-emerald-500', text: 'text-emerald-700', bg: 'bg-emerald-50',  border: 'border-emerald-200', dot: '🟢' },
  parcial:     { label: 'Parcial',     color: 'bg-amber-400',   text: 'text-amber-700',   bg: 'bg-amber-50',    border: 'border-amber-200',   dot: '🟡' },
  fraco:       { label: 'Fraco',       color: 'bg-red-400',     text: 'text-red-700',     bg: 'bg-red-50',      border: 'border-red-200',     dot: '🔴' },
  inexistente: { label: 'Inexistente', color: 'bg-gray-300',    text: 'text-gray-500',    bg: 'bg-gray-50',     border: 'border-gray-200',    dot: '⚪' },
};

const SCORE_COLORS = ['#6366F1', '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];

function ScoreRing({ score, size = 120, color = '#6366F1' }) {
  const r = (size / 2) - 10;
  const circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  const label = score >= 80 ? 'Excelente' : score >= 60 ? 'Bom' : score >= 40 ? 'Regular' : 'Baixo';
  const labelColor = score >= 80 ? '#10B981' : score >= 60 ? '#3B82F6' : score >= 40 ? '#F59E0B' : '#EF4444';
  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(240,246,252,0.1)" strokeWidth={8} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={8}
          strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" style={{ transition: 'stroke-dasharray 0.8s ease' }} />
      </svg>
      <div className="absolute text-center">
        <div className="text-2xl font-bold text-gray-900">{score}</div>
        <div className="text-xs font-semibold" style={{ color: labelColor }}>{label}</div>
      </div>
    </div>
  );
}

function KpiCard({ label, value, sub, color = '#6366F1', icon: Icon }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 flex items-start gap-4 hover:shadow-md transition-shadow">
      <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0" style={{ backgroundColor: color + '20' }}>
        <Icon size={20} style={{ color }} />
      </div>
      <div>
        <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">{label}</p>
        <p className="text-2xl font-bold text-gray-900 mt-0.5">{value}</p>
        {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

function NivelBadge({ nivel }) {
  const cfg = NIVEL_CONFIG[nivel] || NIVEL_CONFIG.inexistente;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${cfg.text} ${cfg.bg} border ${cfg.border}`}>
      {cfg.dot} {cfg.label}
    </span>
  );
}

function SectionHeader({ title, sub }) {
  return (
    <div className="mb-6">
      <h2 className="text-xl font-bold text-gray-900">{title}</h2>
      {sub && <p className="text-sm text-gray-500 mt-1">{sub}</p>}
    </div>
  );
}

function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center h-64">
      <div className="text-center">
        <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm text-gray-500">Analisando portfólios...</p>
      </div>
    </div>
  );
}

function ErrorMsg({ msg, onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center h-64 text-center">
      <AlertTriangle size={40} className="text-red-400 mb-3" />
      <p className="text-gray-600 mb-4">{msg || 'Erro ao carregar dados.'}</p>
      {onRetry && <button onClick={onRetry} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700">Tentar novamente</button>}
    </div>
  );
}

// ── Tab: Visão Executiva ───────────────────────────────────────────────────────
function TabOverview() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/inteligencia/overview').then(r => setData(r.data)).catch(() => setData(null)).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;
  if (!data) return <ErrorMsg msg="Erro ao carregar visão executiva." />;

  const { portfolios, scores, heatmap, categorias, resumo } = data;

  const barData = categorias.slice(0, 12).map(c => {
    const obj = { name: c.nome.replace('Proteção ', '').substring(0, 18) };
    portfolios.forEach(pf => { obj[pf.nome] = c[pf.slug] || 0; });
    return obj;
  });

  return (
    <div className="space-y-8">
      <SectionHeader title="Visão Executiva de Portfólio" sub="Comparativo estratégico entre portfólios — visão gerencial consolidada" />

      {/* KPIs Gerais */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard label="NRs Analisadas" value={resumo.total_nrs_analisadas} icon={Target} color="#6366F1" sub="normas cobertas" />
        <KpiCard label="Categorias" value={resumo.total_categorias} icon={Layers} color="#3B82F6" sub="famílias de risco" />
        <KpiCard label="Gaps Detectados" value={resumo.gaps_detectados} icon={AlertTriangle} color="#EF4444" sub="categorias descobertas" />
        {scores[0] && <KpiCard label={`Score ${scores[0].portfolio.nome}`} value={`${scores[0].score.score_total}/100`} icon={Award} color={scores[0].portfolio.cor_tema} sub="maturidade geral" />}
      </div>

      {/* Scores lado a lado */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {scores.map(s => (
          <div key={s.portfolio.id} className="bg-white border border-gray-200 rounded-xl p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: s.portfolio.cor_tema }} />
              <h3 className="font-bold text-gray-900 text-lg">{s.portfolio.nome}</h3>
              <span className="ml-auto text-2xl font-bold text-gray-900">{s.score.score_total}<span className="text-sm text-gray-400">/100</span></span>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              {[
                { label: 'Cobertura NR', val: s.score.score_cobertura_nr, max: 25 },
                { label: 'Produtos', val: s.score.score_volume_produtos, max: 20 },
                { label: 'CA Valid.', val: s.score.score_regularidade_ca, max: 15 },
                { label: 'Marcas', val: s.score.score_diversidade_marcas, max: 15 },
                { label: 'Categorias', val: s.score.score_cobertura_categorias, max: 15 },
                { label: 'Regulat.', val: s.score.score_saude_regulatoria, max: 10 },
              ].map(item => (
                <div key={item.label} className="bg-gray-50 rounded-lg p-2">
                  <div className="text-xs text-gray-500 mb-1">{item.label}</div>
                  <div className="text-lg font-bold" style={{ color: s.portfolio.cor_tema }}>{item.val}</div>
                  <div className="text-xs text-gray-400">/{item.max}</div>
                  <div className="mt-1 h-1 rounded-full bg-gray-200 overflow-hidden">
                    <div className="h-full rounded-full transition-all" style={{ width: `${item.val / item.max * 100}%`, backgroundColor: s.portfolio.cor_tema }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Gráfico de cobertura por categoria */}
      <div className="bg-white border border-gray-200 rounded-xl p-6">
        <h3 className="font-bold text-gray-900 mb-4">Cobertura por Categoria (Top 12)</h3>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={barData} margin={{ top: 5, right: 20, left: 0, bottom: 60 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(240,246,252,0.06)" />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#7D8590' }} angle={-35} textAnchor="end" interval={0} />
            <YAxis tick={{ fontSize: 11, fill: '#7D8590' }} />
            <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid rgba(240,246,252,0.12)', fontSize: 12, background: '#22272E', color: '#E6EDF3' }} />
            <Legend wrapperStyle={{ fontSize: 12, paddingTop: 16 }} />
            {portfolios.map((pf, i) => (
              <Bar key={pf.slug} dataKey={pf.nome} fill={pf.cor_tema} radius={[3, 3, 0, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Heatmap rápido (top 15 NRs) */}
      <div className="bg-white border border-gray-200 rounded-xl p-6">
        <h3 className="font-bold text-gray-900 mb-4">Heatmap NR — Força de Cobertura</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left py-2 px-3 text-gray-500 font-semibold w-24">NR</th>
                {portfolios.map(pf => (
                  <th key={pf.slug} className="py-2 px-4 text-gray-700 font-semibold" style={{ color: pf.cor_tema }}>{pf.nome}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {heatmap.slice(0, 15).map((row, i) => (
                <tr key={row.nr} className={i % 2 === 0 ? 'bg-gray-50/50' : ''}>
                  <td className="py-2 px-3 font-semibold text-gray-800">{row.nr}</td>
                  {portfolios.map(pf => {
                    const val = row[pf.slug] || 0;
                    const nivel = val === 0 ? 'inexistente' : val <= 10 ? 'fraco' : val <= 50 ? 'parcial' : 'forte';
                    const cfg = NIVEL_CONFIG[nivel];
                    return (
                      <td key={pf.slug} className="py-2 px-4 text-center">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${cfg.text} ${cfg.bg}`}>
                          {cfg.dot} {val > 0 ? val.toLocaleString() : 'Nenhum'}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── Tab: Score de Maturidade ───────────────────────────────────────────────────
function TabScore() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/inteligencia/score').then(r => setData(r.data)).catch(() => setData(null)).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;
  if (!data) return <ErrorMsg msg="Erro ao calcular scores." />;

  const radarData = [
    { subject: 'Cobertura NR', max: 25 },
    { subject: 'Volume', max: 20 },
    { subject: 'CA', max: 15 },
    { subject: 'Marcas', max: 15 },
    { subject: 'Categorias', max: 15 },
    { subject: 'Regulatório', max: 10 },
  ].map(item => {
    const r = { subject: item.subject };
    data.forEach(d => { r[d.portfolio.nome] = Math.round((
      item.subject === 'Cobertura NR'  ? d.score_cobertura_nr :
      item.subject === 'Volume'        ? d.score_volume_produtos :
      item.subject === 'CA'            ? d.score_regularidade_ca :
      item.subject === 'Marcas'        ? d.score_diversidade_marcas :
      item.subject === 'Categorias'    ? d.score_cobertura_categorias :
      d.score_saude_regulatoria
    ) / item.max * 100); });
    return r;
  });

  return (
    <div className="space-y-8">
      <SectionHeader title="Score de Maturidade de Portfólio" sub="Avaliação multidimensional baseada em 6 critérios técnicos e comerciais" />

      {/* Rings de score */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {data.map(d => (
          <div key={d.portfolio.id} className="bg-white border border-gray-200 rounded-xl p-6 flex flex-col items-center gap-6">
            <div className="flex items-center gap-3 self-start w-full">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: d.portfolio.cor_tema }} />
              <h3 className="font-bold text-gray-900 text-lg">{d.portfolio.nome}</h3>
            </div>
            <ScoreRing score={d.score_total} size={150} color={d.portfolio.cor_tema} />
            <div className="w-full space-y-2.5">
              {[
                { key: 'score_cobertura_nr', label: 'Cobertura NR', max: 25 },
                { key: 'score_volume_produtos', label: 'Volume de Produtos', max: 20 },
                { key: 'score_regularidade_ca', label: 'Regularidade CA', max: 15 },
                { key: 'score_diversidade_marcas', label: 'Diversidade de Marcas', max: 15 },
                { key: 'score_cobertura_categorias', label: 'Cobertura Categorias', max: 15 },
                { key: 'score_saude_regulatoria', label: 'Saúde Regulatória', max: 10 },
              ].map(item => (
                <div key={item.key} className="flex items-center gap-3">
                  <span className="text-xs text-gray-500 w-36 flex-shrink-0">{item.label}</span>
                  <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all" style={{ width: `${d[item.key] / item.max * 100}%`, backgroundColor: d.portfolio.cor_tema }} />
                  </div>
                  <span className="text-xs font-semibold text-gray-700 w-12 text-right">{d[item.key]}/{item.max}</span>
                </div>
              ))}
            </div>
            <div className="w-full pt-3 border-t border-gray-100 grid grid-cols-3 gap-3 text-center">
              <div><p className="text-xs text-gray-400">Total SKUs</p><p className="font-bold text-gray-800">{d.meta.total?.toLocaleString()}</p></div>
              <div><p className="text-xs text-gray-400">NRs cobertas</p><p className="font-bold text-gray-800">{d.meta.nr_count}</p></div>
              <div><p className="text-xs text-gray-400">Marcas</p><p className="font-bold text-gray-800">{d.meta.marca_count}</p></div>
            </div>
          </div>
        ))}
      </div>

      {/* Radar comparativo */}
      {data.length >= 2 && (
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          <h3 className="font-bold text-gray-900 mb-4">Comparativo Radar — 6 Dimensões (% do máximo)</h3>
          <ResponsiveContainer width="100%" height={340}>
            <RadarChart data={radarData}>
              <PolarGrid stroke="rgba(240,246,252,0.1)" />
              <PolarAngleAxis dataKey="subject" tick={{ fontSize: 12, fill: '#7D8590' }} />
              <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 10 }} />
              {data.map((d, i) => (
                <Radar key={d.portfolio.slug} name={d.portfolio.nome} dataKey={d.portfolio.nome}
                  stroke={d.portfolio.cor_tema} fill={d.portfolio.cor_tema} fillOpacity={0.15} strokeWidth={2} />
              ))}
              <Legend />
              <Tooltip formatter={(v) => `${v}%`} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

// ── Tab: Heatmap NR ────────────────────────────────────────────────────────────
function TabHeatmap() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/inteligencia/heatmap').then(r => setData(r.data)).catch(() => setData(null)).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;
  if (!data) return <ErrorMsg msg="Erro ao carregar heatmap." />;

  const { portfolios, data: rows } = data;

  return (
    <div className="space-y-6">
      <SectionHeader title="Heatmap de Cobertura NR" sub="Força de cobertura por norma regulamentadora em cada portfólio" />

      {/* Legenda */}
      <div className="flex items-center gap-4 flex-wrap">
        {Object.entries(NIVEL_CONFIG).map(([k, v]) => (
          <span key={k} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold ${v.text} ${v.bg} border ${v.border}`}>
            {v.dot} {v.label}
          </span>
        ))}
        <span className="text-xs text-gray-400 ml-2">Forte: &gt;50 SKUs | Parcial: 11-50 | Fraco: 1-10 | Inexistente: 0</span>
      </div>

      {/* Grid heatmap */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-900 text-white">
              <tr>
                <th className="text-left py-3 px-4 font-semibold w-28">NR</th>
                <th className="text-left py-3 px-4 font-semibold flex-1">Nome</th>
                {portfolios.map(pf => (
                  <th key={pf.slug} className="py-3 px-6 font-semibold text-center" style={{ color: pf.cor_tema }}>{pf.nome}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row.nr} className={`border-b border-gray-50 ${i % 2 === 0 ? 'bg-white' : 'bg-gray-50/40'} hover:bg-indigo-50/30 transition-colors`}>
                  <td className="py-3 px-4 font-bold text-gray-800">{row.nr}</td>
                  <td className="py-3 px-4 text-gray-600 text-xs max-w-xs truncate">{row.nome}</td>
                  {portfolios.map(pf => {
                    const info = row.portfolios[pf.slug] || { total: 0, nivel: 'inexistente' };
                    const cfg  = NIVEL_CONFIG[info.nivel];
                    return (
                      <td key={pf.slug} className="py-3 px-4 text-center">
                        <div className={`inline-flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-lg ${cfg.bg} border ${cfg.border}`}>
                          <span className="text-base">{cfg.dot}</span>
                          <span className={`text-xs font-bold ${cfg.text}`}>{info.total > 0 ? info.total.toLocaleString() : '—'}</span>
                          {info.total > 0 && <span className={`text-xs ${cfg.text} opacity-75`}>{info.marcas > 0 ? `${info.marcas} marca${info.marcas > 1 ? 's' : ''}` : ''}</span>}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── Tab: SKU × SKU ─────────────────────────────────────────────────────────────
const CATEGORIAS_EPI = [
  'Luvas', 'Botas', 'Calçados', 'Capacetes', 'Óculos', 'Protetor Auricular',
  'Respirador', 'Máscara', 'Cinto', 'Trava-Queda', 'Roupa', 'Avental',
  'Mangote', 'Perneira', 'Colete', 'Proteção Facial', 'Proteção Auditiva',
  'Proteção Respiratória', 'Proteção dos Pés', 'Proteção das Mãos',
  'Proteção da Cabeça', 'Proteção dos Olhos', 'Proteção do Tronco',
];

function TabSkuSku() {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [page, setPage] = useState(1);
  const [categorias, setCategorias] = useState([]);
  const [filters, setFilters] = useState({ nr: '', score_min: 0, status: 'todos', cat: '' });
  const [applied, setApplied] = useState({ nr: '', score_min: 0, status: 'todos', cat: '' });

  const fetchStatus = useCallback(() => {
    api.get('/inteligencia/sku-sku/status').then(r => {
      setStatus(r.data);
      if (r.data.calculando) setTimeout(fetchStatus, 3000);
      else if (calculating) { setCalculating(false); fetchData(1, applied); }
    }).catch(() => {});
  }, [calculating, applied]);

  const fetchData = useCallback((p = 1, f = applied) => {
    setLoading(true);
    const params = { page: p, limit: 50 };
    if (f.nr)              params.nr = f.nr;
    if (f.score_min)       params.score_min = f.score_min;
    if (f.status !== 'todos') params.status = f.status;
    if (f.cat)             params.cat = f.cat;
    api.get('/inteligencia/sku-sku', { params })
      .then(r => { setData(r.data); setPage(p); })
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [applied]);

  useEffect(() => {
    fetchStatus();
    fetchData(1, applied);
    api.get('/inteligencia/cobertura-categoria')
      .then(r => setCategorias((r.data?.data || []).map(c => c.nome)))
      .catch(() => {});
  }, []);

  const apply = () => { setApplied(filters); fetchData(1, filters); };

  const handleCalcular = async () => {
    setCalculating(true);
    try {
      await api.post('/inteligencia/calcular-equivalencias');
      setTimeout(fetchStatus, 2000);
    } catch { setCalculating(false); }
  };

  const statusColors = { equivalente: 'bg-emerald-100 text-emerald-700', similar: 'bg-amber-100 text-amber-700', relacionado: 'bg-blue-100 text-blue-700' };
  const caStatusLabel = { valido: { txt: 'Válido', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }, vencido: { txt: 'Vencido', cls: 'bg-red-50 text-red-700 border-red-200' }, vencendo: { txt: 'Vencendo', cls: 'bg-amber-50 text-amber-700 border-amber-200' }, sem_ca: { txt: 'Sem CA', cls: 'bg-gray-50 text-gray-400 border-gray-200' } };

  const portfolios = data?.portfolios || [];
  const pf1 = portfolios[0];
  const pf2 = portfolios[1];
  const totalPages = data ? Math.ceil(data.total / 50) : 0;

  const catOptions = categorias.length > 0 ? categorias : CATEGORIAS_EPI;

  return (
    <div className="space-y-6">
      <SectionHeader title="Comparativo SKU × SKU" sub="Pareamento inteligente entre portfólios — score combina similaridade de descrição (70%) + CA (30%)" />

      {/* Legenda de score */}
      <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 flex flex-wrap gap-4 text-xs text-indigo-700">
        <span className="font-semibold">Composição do score:</span>
        <span>📝 Descrição: até 70 pts</span>
        <span>🏷️ Mesmo CA: +30 pts</span>
        <span>🏷️ Ambos têm CA (diferentes): +5 pts</span>
        <span className="ml-auto text-indigo-500">≥65 Equivalente · 35-64 Similar · &lt;35 Relacionado</span>
      </div>

      {/* Status e botão calcular */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex items-center gap-3 flex-wrap">
          {status?.calculando ? (
            <div className="flex items-center gap-2 text-indigo-600 text-sm font-semibold">
              <RefreshCw size={14} className="animate-spin" /> Calculando equivalências... (aguarde 1-3 min)
            </div>
          ) : status?.total_calculado > 0 ? (
            <div className="flex items-center gap-2 text-emerald-600 text-sm font-semibold">
              <CheckCircle size={14} /> {status.total_calculado?.toLocaleString()} pares calculados
            </div>
          ) : (
            <div className="flex items-center gap-2 text-amber-600 text-sm">
              <AlertCircle size={14} /> Nenhum cálculo realizado ainda
            </div>
          )}
        </div>
        <button onClick={handleCalcular} disabled={calculating || status?.calculando}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60 transition-all">
          {calculating || status?.calculando ? <><RefreshCw size={13} className="animate-spin" /> Calculando...</> : <><Zap size={13} /> Calcular Equivalências</>}
        </button>
      </div>

      {/* Filtros */}
      {data && !data.sem_cache && (
      <div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs text-gray-500 font-semibold mb-1">Categoria EPI</label>
          <select className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-indigo-300 focus:outline-none min-w-[160px]"
            value={filters.cat} onChange={e => setFilters(f => ({ ...f, cat: e.target.value }))}>
            <option value="">Todas as categorias</option>
            {catOptions.map(c => <option key={c} value={c}>{c.replace('Proteção d', 'Prot. d').replace('Proteção ', '')}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500 font-semibold mb-1">NR</label>
          <select className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-indigo-300 focus:outline-none"
            value={filters.nr} onChange={e => setFilters(f => ({ ...f, nr: e.target.value }))}>
            <option value="">Todas as NRs</option>
            {['NR-6','NR-9','NR-10','NR-12','NR-15','NR-18','NR-20','NR-23','NR-29','NR-31','NR-32','NR-33','NR-34','NR-35','NR-36'].map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500 font-semibold mb-1">Score mínimo</label>
          <select className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-indigo-300 focus:outline-none"
            value={filters.score_min} onChange={e => setFilters(f => ({ ...f, score_min: parseInt(e.target.value) }))}>
            <option value={0}>Qualquer score</option>
            <option value={30}>≥ 30</option>
            <option value={50}>≥ 50</option>
            <option value={65}>≥ 65 (Equivalente)</option>
            <option value={80}>≥ 80 (Alta equiv.)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500 font-semibold mb-1">Status</label>
          <select className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-indigo-300 focus:outline-none"
            value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}>
            <option value="todos">Todos</option>
            <option value="equivalente">Equivalente (≥65)</option>
            <option value="similar">Similar (35-64)</option>
            <option value="relacionado">Relacionado (&lt;35)</option>
          </select>
        </div>
        <button onClick={apply} className="flex items-center gap-2 px-4 py-1.5 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700 transition-colors">
          <Filter size={14} /> Filtrar
        </button>
        {data && <span className="text-xs text-gray-400 ml-2">{data.total?.toLocaleString()} pares</span>}
      </div>
      )}

      {loading ? <LoadingSpinner /> : data?.sem_cache ? (
        <div className="flex flex-col items-center justify-center h-64 text-center bg-white border border-dashed border-indigo-300 rounded-xl p-8">
          <ArrowLeftRight size={40} className="text-indigo-400 mb-4" />
          <h3 className="font-bold text-gray-800 text-lg mb-2">Comparativo SKU × SKU não calculado</h3>
          <p className="text-sm text-gray-500 max-w-sm mb-4">Clique em <strong>"Calcular Equivalências"</strong> para gerar o pareamento com score baseado em descrição + CA. O processo roda em background e leva 1-3 minutos.</p>
          <button onClick={handleCalcular} disabled={calculating}
            className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60">
            <Zap size={14} /> {calculating ? 'Calculando...' : 'Calcular Equivalências Agora'}
          </button>
        </div>
      ) : data?.data?.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-48 text-gray-400">
          <Search size={36} className="mb-3" />
          <p>Nenhum par encontrado com os filtros selecionados.</p>
        </div>
      ) : (
        <>
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead style={{ background: '#0D1117', borderBottom: '1px solid rgba(240,246,252,0.08)' }}>
                  <tr>
                    <th className="text-left py-3 px-3 font-semibold w-28" style={{ color: '#484F58' }}>Categoria</th>
                    <th className="text-left py-3 px-3 font-semibold w-16" style={{ color: '#484F58' }}>NR</th>
                    {pf1 && <th className="text-left py-3 px-4 font-semibold" style={{ color: pf1.cor_tema }}>{pf1.nome}</th>}
                    {pf2 && <th className="text-left py-3 px-4 font-semibold" style={{ color: pf2.cor_tema }}>{pf2.nome}</th>}
                    <th className="text-center py-3 px-3 font-semibold w-20" style={{ color: '#484F58' }}>Score</th>
                    <th className="text-center py-3 px-3 font-semibold w-24" style={{ color: '#484F58' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.data?.map((row, i) => {
                    const sameCA = row.ca_a && row.ca_b && row.ca_a === row.ca_b;
                    return (
                    <tr key={i} className="transition-colors" style={{ borderBottom: '1px solid rgba(240,246,252,0.05)' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(47,129,247,0.04)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                      <td className="py-3 px-3">
                        {row.categoria_cor ? (
                          <div style={{
                            display: 'inline-flex',
                            flexDirection: 'column',
                            alignItems: 'flex-start',
                            gap: 4,
                          }}>
                            <div style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              padding: '4px 8px',
                              borderRadius: '8px',
                              background: row.categoria_cor + '18',
                              border: `1px solid ${row.categoria_cor}35`,
                            }}>
                              <span style={{
                                width: 6, height: 6,
                                borderRadius: '50%',
                                backgroundColor: row.categoria_cor,
                                boxShadow: `0 0 5px ${row.categoria_cor}99`,
                                flexShrink: 0,
                              }} />
                              <span style={{
                                fontSize: 10,
                                fontWeight: 700,
                                color: row.categoria_cor,
                                letterSpacing: '0.04em',
                                lineHeight: 1,
                                whiteSpace: 'nowrap',
                              }}>
                                {row.categoria?.replace('Proteção d', 'Prot. d').replace('Proteção ', '').substring(0, 16)}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <span style={{ color: '#484F58', fontSize: 11 }}>—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-bold text-gray-700">{row.nr_codigo || '—'}</td>
                      {/* Col A (Bunzl) */}
                      <td className="py-3 px-4 max-w-xs">
                        {row.sku_a ? (
                          <div className="space-y-0.5">
                            <p className="font-mono font-bold text-gray-700">{row.sku_a}</p>
                            <p className="text-gray-600 line-clamp-2 leading-tight">{row.desc_a}</p>
                            {row.marca_a && <p className="text-gray-400">{row.marca_a}</p>}
                            {row.ca_a ? (
                              <div className="flex items-center gap-1">
                                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-xs font-semibold ${caStatusLabel[row.ca_status_a]?.cls || 'bg-gray-50 text-gray-400 border-gray-200'}`}>
                                  CA {row.ca_a}
                                  {row.ca_status_a && <span className="opacity-75">· {caStatusLabel[row.ca_status_a]?.txt}</span>}
                                </span>
                                {sameCA && <span className="text-indigo-600 font-bold text-xs">≡ mesmo CA</span>}
                              </div>
                            ) : (
                              <span className="text-gray-400 text-xs">Sem CA</span>
                            )}
                          </div>
                        ) : <span className="text-red-400 font-semibold">— GAP —</span>}
                      </td>
                      {/* Col B (SP) */}
                      <td className="py-3 px-4 max-w-xs">
                        {row.sku_b ? (
                          <div className="space-y-0.5">
                            <p className="font-mono font-bold text-gray-700">{row.sku_b}</p>
                            <p className="text-gray-600 line-clamp-2 leading-tight">{row.desc_b}</p>
                            {row.marca_b && <p className="text-gray-400">{row.marca_b}</p>}
                            {row.ca_b ? (
                              <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-xs font-semibold ${caStatusLabel[row.ca_status_b]?.cls || 'bg-gray-50 text-gray-400 border-gray-200'}`}>
                                CA {row.ca_b}
                                {row.ca_status_b && <span className="opacity-75">· {caStatusLabel[row.ca_status_b]?.txt}</span>}
                              </span>
                            ) : (
                              <span className="text-gray-400 text-xs">Sem CA</span>
                            )}
                          </div>
                        ) : <span className="text-red-400 font-semibold">— GAP —</span>}
                      </td>
                      {/* Score */}
                      <td className="py-3 px-3 text-center">
                        <div className="flex flex-col items-center gap-0.5">
                          <div className="w-11 h-11 rounded-full border-2 flex items-center justify-center font-bold text-xs"
                            style={{ borderColor: row.score >= 65 ? '#10B981' : row.score >= 35 ? '#F59E0B' : '#6B7280',
                                     color: row.score >= 65 ? '#10B981' : row.score >= 35 ? '#F59E0B' : '#6B7280' }}>
                            {row.score}
                          </div>
                          {sameCA && <span className="text-indigo-500 text-xs font-semibold">+CA</span>}
                        </div>
                      </td>
                      {/* Status */}
                      <td className="py-3 px-3 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${statusColors[row.status] || 'bg-gray-100 text-gray-600'}`}>
                          {row.status === 'equivalente' ? 'Equivalente' : row.status === 'similar' ? 'Similar' : 'Relacionado'}
                        </span>
                      </td>
                    </tr>
                  )})}
                </tbody>
              </table>
            </div>
          </div>

          {/* Paginação */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <button onClick={() => fetchData(page - 1)} disabled={page <= 1}
                className="btn-secondary flex items-center gap-1 px-3 py-1.5 text-sm disabled:opacity-40">
                <ChevronLeft size={14} /> Anterior
              </button>
              <span className="text-sm" style={{ color: '#7D8590' }}>Página {page} de {totalPages}</span>
              <button onClick={() => fetchData(page + 1)} disabled={page >= totalPages}
                className="btn-secondary flex items-center gap-1 px-3 py-1.5 text-sm disabled:opacity-40">
                Próxima <ChevronRight size={14} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Tab: Cobertura NR ──────────────────────────────────────────────────────────
function TabCoberturaRR() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/inteligencia/cobertura-nr').then(r => setData(r.data)).catch(() => setData(null)).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;
  if (!data) return <ErrorMsg msg="Erro ao carregar cobertura NR." />;

  const { portfolios, data: rows } = data;
  const maxVal = Math.max(...rows.flatMap(r => portfolios.map(pf => r.portfolios[pf.slug]?.total || 0)));

  return (
    <div className="space-y-6">
      <SectionHeader title="Cobertura Detalhada por NR" sub="Profundidade de linha, marcas e categorias por norma regulamentadora" />

      <div className="space-y-3">
        {rows.map(row => {
          const hasGap = portfolios.some(pf => (row.portfolios[pf.slug]?.total || 0) === 0);
          return (
            <div key={row.nr} className={`bg-white border rounded-xl p-4 ${hasGap ? 'border-red-200' : 'border-gray-200'}`}>
              <div className="flex items-start gap-4">
                <div className="flex-shrink-0 w-16 text-center">
                  <div className="font-bold text-gray-900 text-sm">{row.nr}</div>
                  {hasGap && <div className="text-xs text-red-500 font-semibold mt-0.5">GAP</div>}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-gray-500 mb-3 truncate">{row.nome}</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {portfolios.map(pf => {
                      const info = row.portfolios[pf.slug] || { total: 0, nivel: 'inexistente' };
                      const pct  = maxVal > 0 ? (info.total / maxVal * 100) : 0;
                      const cfg  = NIVEL_CONFIG[info.nivel];
                      return (
                        <div key={pf.slug}>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-semibold" style={{ color: pf.cor_tema }}>{pf.nome}</span>
                            <div className="flex items-center gap-2">
                              <NivelBadge nivel={info.nivel} />
                              <span className="text-xs font-bold text-gray-700">{info.total.toLocaleString()} SKUs</span>
                            </div>
                          </div>
                          <div className="h-2 bg-gray-100 rounded-full overflow-hidden mb-1">
                            <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: pf.cor_tema }} />
                          </div>
                          {info.total > 0 && (
                            <div className="flex gap-3 text-xs text-gray-400">
                              <span>{info.marcas} marca{info.marcas !== 1 ? 's' : ''}</span>
                              <span>{info.categorias} categoria{info.categorias !== 1 ? 's' : ''}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Tab: Cobertura Categoria ───────────────────────────────────────────────────
function TabCoberturaCategoria() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/inteligencia/cobertura-categoria').then(r => setData(r.data)).catch(() => setData(null)).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;
  if (!data) return <ErrorMsg msg="Erro ao carregar cobertura de categoria." />;

  const { portfolios, data: rows } = data;
  const barData = rows.map(r => {
    const obj = { name: r.nome.replace('Proteção ', '').substring(0, 22), cor: r.cor };
    portfolios.forEach(pf => { obj[pf.nome] = r.portfolios[pf.slug]?.total || 0; });
    return obj;
  });

  return (
    <div className="space-y-8">
      <SectionHeader title="Cobertura por Categoria / Família de Risco" sub="Distribuição de SKUs por família de proteção em cada portfólio" />

      <div className="bg-white border border-gray-200 rounded-xl p-6">
        <ResponsiveContainer width="100%" height={360}>
          <BarChart data={barData} layout="vertical" margin={{ top: 5, right: 30, left: 120, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(240,246,252,0.06)" />
            <XAxis type="number" tick={{ fontSize: 11 }} />
            <YAxis dataKey="name" type="category" tick={{ fontSize: 11, fill: '#8B949E' }} width={115} />
            <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid rgba(240,246,252,0.12)', fontSize: 12, background: '#22272E', color: '#E6EDF3' }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {portfolios.map(pf => (
              <Bar key={pf.slug} dataKey={pf.nome} fill={pf.cor_tema} radius={[0, 3, 3, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Tabela detalhada */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left py-3 px-4 text-gray-500 font-semibold">Categoria</th>
              {portfolios.map(pf => (
                <th key={pf.slug} className="py-3 px-4 font-semibold text-center" style={{ color: pf.cor_tema }}>{pf.nome}</th>
              ))}
              <th className="py-3 px-4 text-gray-500 font-semibold text-center">Diferença</th>
              <th className="py-3 px-4 text-gray-500 font-semibold text-center">Gap?</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const totais = portfolios.map(pf => row.portfolios[pf.slug]?.total || 0);
              const diff   = Math.max(...totais) - Math.min(...totais);
              const hasGap = totais.some(t => t === 0);
              return (
                <tr key={row.id} className={`border-b border-gray-50 ${i%2===0?'bg-white':'bg-gray-50/30'}`}>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: row.cor }} />
                      <span className="font-medium text-gray-800">{row.nome}</span>
                    </div>
                  </td>
                  {portfolios.map(pf => (
                    <td key={pf.slug} className="py-3 px-4 text-center">
                      <span className="font-bold text-gray-700">{(row.portfolios[pf.slug]?.total || 0).toLocaleString()}</span>
                      {row.portfolios[pf.slug]?.marcas > 0 && (
                        <p className="text-xs text-gray-400">{row.portfolios[pf.slug].marcas} marca{row.portfolios[pf.slug].marcas !== 1 ? 's' : ''}</p>
                      )}
                    </td>
                  ))}
                  <td className="py-3 px-4 text-center font-semibold text-gray-600">{diff.toLocaleString()}</td>
                  <td className="py-3 px-4 text-center">
                    {hasGap
                      ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-red-600 border border-red-200"><XCircle size={10} /> GAP</span>
                      : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-600 border border-emerald-200"><CheckCircle size={10} /> OK</span>
                    }
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Tab: Dependência de Marca ──────────────────────────────────────────────────
function TabMarcas() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/inteligencia/marcas').then(r => setData(r.data)).catch(() => setData(null)).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;
  if (!data) return <ErrorMsg msg="Erro ao carregar dependência de marca." />;

  const { portfolios, data: marcas, dependencias } = data;

  const pieData = portfolios.map(pf => ({
    pf,
    pie: marcas.slice(0, 8).map(m => ({ name: m.marca, value: m.portfolios[pf.slug]?.total || 0 })).filter(d => d.value > 0)
  }));
  const PIE_COLORS = ['#6366F1','#3B82F6','#10B981','#F59E0B','#EF4444','#8B5CF6','#06B6D4','#EC4899'];

  return (
    <div className="space-y-8">
      <SectionHeader title="Dependência e Concentração de Marcas" sub="Análise de concentração de portfólio por fabricante" />

      {/* Alertas de concentração */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {portfolios.map(pf => {
          const dep = dependencias[pf.slug];
          return (
            <div key={pf.slug} className={`border rounded-xl p-4 ${dep?.concentracao > 60 ? 'border-red-200 bg-red-50' : dep?.concentracao > 40 ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50'}`}>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: pf.cor_tema }} />
                <span className="font-bold text-gray-900">{pf.nome}</span>
                <span className={`ml-auto text-sm font-bold ${dep?.concentracao > 60 ? 'text-red-600' : dep?.concentracao > 40 ? 'text-amber-600' : 'text-emerald-600'}`}>
                  Top 3 = {dep?.concentracao?.toFixed(0)}%
                </span>
              </div>
              {dep?.concentracao > 40 && (
                <p className={`text-xs mb-2 ${dep?.concentracao > 60 ? 'text-red-600' : 'text-amber-600'}`}>
                  ⚠ {dep?.concentracao > 60 ? 'Alta concentração' : 'Concentração moderada'} — risco de dependência
                </p>
              )}
              <div className="space-y-1">
                {dep?.top3?.filter(t => t.pct > 0).map(t => (
                  <div key={t.marca} className="flex items-center gap-2 text-xs">
                    <span className="text-gray-600 flex-1 truncate">{t.marca}</span>
                    <div className="w-24 h-1.5 bg-white/50 rounded-full overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${Math.min(t.pct, 100)}%`, backgroundColor: pf.cor_tema }} />
                    </div>
                    <span className="font-bold text-gray-700 w-10 text-right">{t.pct}%</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Pies de distribuição */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {pieData.map(({ pf, pie }) => (
          <div key={pf.slug} className="bg-white border border-gray-200 rounded-xl p-6">
            <h3 className="font-bold text-gray-900 mb-4" style={{ color: pf.cor_tema }}>{pf.nome} — Top 8 Marcas</h3>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={pie} cx="50%" cy="50%" innerRadius={55} outerRadius={90} paddingAngle={2} dataKey="value">
                  {pie.map((_, idx) => <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v, n) => [v.toLocaleString(), n]} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        ))}
      </div>

      {/* Tabela comparativa de marcas */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left py-3 px-4 text-gray-500 font-semibold">Marca</th>
                {portfolios.map(pf => (
                  <th key={pf.slug} className="py-3 px-4 text-center font-semibold" style={{ color: pf.cor_tema }}>{pf.nome}</th>
                ))}
                <th className="py-3 px-4 text-gray-500 font-semibold text-center">Presença</th>
              </tr>
            </thead>
            <tbody>
              {marcas.slice(0, 30).map((m, i) => {
                const emAmbos = portfolios.every(pf => (m.portfolios[pf.slug]?.total || 0) > 0);
                const soNum1  = (m.portfolios[portfolios[0]?.slug]?.total || 0) > 0 && (m.portfolios[portfolios[1]?.slug]?.total || 0) === 0;
                return (
                  <tr key={m.marca} className={`border-b border-gray-50 ${i%2===0?'bg-white':'bg-gray-50/30'}`}>
                    <td className="py-2.5 px-4 font-medium text-gray-800">{m.marca}</td>
                    {portfolios.map(pf => (
                      <td key={pf.slug} className="py-2.5 px-4 text-center">
                        <div className="font-bold text-gray-700">{(m.portfolios[pf.slug]?.total || 0).toLocaleString()}</div>
                        <div className="text-xs text-gray-400">{m.portfolios[pf.slug]?.percentual || 0}%</div>
                      </td>
                    ))}
                    <td className="py-2.5 px-4 text-center">
                      {emAmbos
                        ? <span className="text-xs bg-emerald-50 text-emerald-600 border border-emerald-200 px-2 py-0.5 rounded-full">Ambos</span>
                        : soNum1
                        ? <span className="text-xs bg-blue-50 text-blue-600 border border-blue-200 px-2 py-0.5 rounded-full">{portfolios[0]?.nome} only</span>
                        : <span className="text-xs bg-amber-50 text-amber-600 border border-amber-200 px-2 py-0.5 rounded-full">{portfolios[1]?.nome} only</span>
                      }
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── Tab: Redundâncias ──────────────────────────────────────────────────────────
function TabRedundancias() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [pfSlug, setPfSlug] = useState(null);
  const [page, setPage] = useState(1);
  const [portfolios, setPortfolios] = useState([]);

  const fetchData = useCallback((slug, p = 1) => {
    if (!slug) return;
    setLoading(true);
    api.get('/inteligencia/redundancias', { params: { portfolio: slug, page: p, limit: 50 } })
      .then(r => { setData(r.data); setPortfolios(r.data.portfolios || []); setPage(p); })
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    api.get('/inteligencia/overview').then(r => {
      const pfs = r.data.portfolios;
      if (pfs?.length) { setPortfolios(pfs); setPfSlug(pfs[0].slug); fetchData(pfs[0].slug); }
    }).catch(() => {});
  }, []);

  const changePf = (slug) => { setPfSlug(slug); fetchData(slug, 1); };
  const totalPages = data ? Math.ceil(data.total / 50) : 0;

  const handleCalcular = async () => {
    if (!pfSlug) return;
    setCalculating(true);
    try {
      await api.post('/inteligencia/calcular-redundancias', { portfolio: pfSlug });
      setTimeout(() => { setCalculating(false); fetchData(pfSlug, 1); }, 5000);
    } catch { setCalculating(false); }
  };

  return (
    <div className="space-y-6">
      <SectionHeader title="Análise de Redundâncias" sub="Produtos funcionalmente similares dentro do mesmo portfólio (score ≥ 65%)" />

      <div className="flex items-center gap-3">
        {portfolios.map(pf => (
          <button key={pf.slug} onClick={() => changePf(pf.slug)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all border ${pfSlug === pf.slug ? 'text-white border-transparent' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
            style={pfSlug === pf.slug ? { backgroundColor: portfolios.find(p=>p.slug===pf.slug)?.cor_tema, borderColor: portfolios.find(p=>p.slug===pf.slug)?.cor_tema } : {}}>
            {pf.nome}
          </button>
        ))}
        <button onClick={handleCalcular} disabled={calculating || loading}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60 transition-all">
          {calculating ? <><RefreshCw size={13} className="animate-spin" /> Calculando...</> : <><Zap size={13} /> Calcular Completo</>}
        </button>
        {data && <span className="text-sm text-gray-400 ml-1">{data.total?.toLocaleString()} pares {data.from_cache ? '(cache)' : '(rápido)'}</span>}
      </div>

      {loading ? <LoadingSpinner /> : !data?.data?.length ? (
        <div className="flex flex-col items-center justify-center h-48 text-gray-400">
          <CheckCircle size={40} className="mb-3 text-emerald-400" />
          <p className="font-semibold text-emerald-600">Nenhuma redundância crítica encontrada!</p>
          <p className="text-sm mt-1">Portfólio com boa diversidade de linha.</p>
        </div>
      ) : (
        <>
          {data.total > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
              <AlertCircle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm text-amber-700">
                  Foram identificados <strong>{data.total}</strong> pares com similaridade ≥ 65% em <strong>{data.portfolio_ativo?.nome}</strong>.
                  {!data.from_cache && <span className="text-amber-600"> Análise parcial (famílias pequenas). Clique em <strong>"Calcular Completo"</strong> para análise completa em background.</span>}
                  {data.from_cache && <span className="text-amber-600"> Resultado completo do último cálculo.</span>}
                </p>
              </div>
            </div>
          )}
          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left py-3 px-4 text-gray-500 font-semibold">Produto A</th>
                  <th className="text-left py-3 px-4 text-gray-500 font-semibold">Produto B</th>
                  <th className="text-left py-3 px-4 text-gray-500 font-semibold w-28">Categoria</th>
                  <th className="text-center py-3 px-4 text-gray-500 font-semibold w-20">Score</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((row, i) => (
                  <tr key={i} className={`border-b border-gray-50 ${i%2===0?'bg-white':'bg-gray-50/30'}`}>
                    <td className="py-3 px-4">
                      <p className="font-mono font-bold text-gray-700">{row.sku_a}</p>
                      <p className="text-gray-600 line-clamp-2">{row.desc_a}</p>
                      {row.marca_a && <p className="text-gray-400">{row.marca_a}</p>}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-mono font-bold text-gray-700">{row.sku_b}</p>
                      <p className="text-gray-600 line-clamp-2">{row.desc_b}</p>
                      {row.marca_b && <p className="text-gray-400">{row.marca_b}</p>}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-block px-2 py-0.5 rounded text-xs font-medium text-white" style={{ backgroundColor: row.categoria_cor || '#6B7280' }}>
                        {row.categoria?.replace('Proteção ', '').substring(0, 16)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="text-sm font-bold text-amber-600">{row.score}%</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <button onClick={() => fetch(pfSlug, page-1)} disabled={page<=1} className="flex items-center gap-1 px-3 py-1.5 border border-gray-200 rounded-lg text-sm disabled:opacity-40 hover:bg-gray-50"><ChevronLeft size={14}/> Anterior</button>
              <span className="text-sm text-gray-500">Página {page} de {totalPages}</span>
              <button onClick={() => fetch(pfSlug, page+1)} disabled={page>=totalPages} className="flex items-center gap-1 px-3 py-1.5 border border-gray-200 rounded-lg text-sm disabled:opacity-40 hover:bg-gray-50">Próxima <ChevronRight size={14}/></button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Tab: Gaps ──────────────────────────────────────────────────────────────────
function TabGaps() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/inteligencia/gaps').then(r => setData(r.data)).catch(() => setData(null)).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;
  if (!data) return <ErrorMsg msg="Erro ao carregar gaps." />;

  const { portfolios, gap_categorias, gap_nrs } = data;

  return (
    <div className="space-y-8">
      <SectionHeader title="Gaps e Oportunidades Comerciais" sub="Categorias e NRs com ausência total ou cobertura assimétrica entre portfólios" />

      {/* Gaps por Categoria */}
      <div>
        <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2"><Layers size={18} className="text-indigo-600" /> Gaps por Categoria ({gap_categorias.length})</h3>
        {gap_categorias.length === 0
          ? <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-emerald-700 text-sm"><CheckCircle size={16} className="inline mr-2"/>Sem gaps de categoria — cobertura completa em todos os portfólios.</div>
          : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {gap_categorias.map(cat => (
                <div key={cat.categoria} className="bg-white border border-red-200 rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: cat.cor || '#EF4444' }} />
                    <span className="font-semibold text-gray-900 text-sm">{cat.categoria}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {portfolios.map(pf => {
                      const val = cat[pf.slug] || 0;
                      return (
                        <div key={pf.slug} className={`rounded-lg p-2.5 text-center ${val === 0 ? 'bg-red-50 border border-red-200' : 'bg-gray-50'}`}>
                          <p className="text-xs font-semibold mb-1" style={{ color: pf.cor_tema }}>{pf.nome}</p>
                          <p className={`text-xl font-bold ${val === 0 ? 'text-red-500' : 'text-gray-800'}`}>{val === 0 ? '—' : val.toLocaleString()}</p>
                          {val === 0 && <p className="text-xs text-red-500 font-semibold">AUSENTE</p>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )
        }
      </div>

      {/* Gaps por NR */}
      <div>
        <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2"><Target size={18} className="text-red-500" /> Gaps por NR ({gap_nrs.length})</h3>
        {gap_nrs.length === 0
          ? <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-emerald-700 text-sm"><CheckCircle size={16} className="inline mr-2"/>Sem gaps de NR.</div>
          : (
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left py-3 px-4 text-gray-500 font-semibold w-20">NR</th>
                    <th className="text-left py-3 px-4 text-gray-500 font-semibold">Nome</th>
                    {portfolios.map(pf => <th key={pf.slug} className="py-3 px-4 text-center font-semibold" style={{ color: pf.cor_tema }}>{pf.nome}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {gap_nrs.map((row, i) => (
                    <tr key={row.nr} className={`border-b border-gray-50 ${i%2===0?'bg-white':'bg-gray-50/30'}`}>
                      <td className="py-3 px-4 font-bold text-gray-700">{row.nr}</td>
                      <td className="py-3 px-4 text-gray-600 text-xs">{row.nome}</td>
                      {portfolios.map(pf => {
                        const val = row[pf.slug] || 0;
                        return (
                          <td key={pf.slug} className="py-3 px-4 text-center">
                            {val === 0
                              ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-red-600 border border-red-200"><XCircle size={10}/> GAP</span>
                              : <span className="font-bold text-gray-700">{val.toLocaleString()}</span>
                            }
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </div>
    </div>
  );
}

// ── Tab: Risco Regulatório ─────────────────────────────────────────────────────
function TabRegulatorio() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/inteligencia/risco-regulatorio').then(r => setData(r.data)).catch(() => setData(null)).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;
  if (!data) return <ErrorMsg msg="Erro ao carregar risco regulatório." />;

  const problemaLabels = {
    sem_ca:          { label: 'Sem CA', icon: XCircle, color: '#EF4444' },
    ca_vencido:      { label: 'CA Vencido', icon: AlertTriangle, color: '#DC2626' },
    ca_vencendo:     { label: 'CA Vencendo', icon: AlertCircle, color: '#F59E0B' },
    sem_nr:          { label: 'Sem NR', icon: Target, color: '#F97316' },
    sem_categoria:   { label: 'Sem Categoria', icon: Layers, color: '#8B5CF6' },
    baixa_confianca: { label: 'Baixa Confiança', icon: Info, color: '#6B7280' },
  };

  return (
    <div className="space-y-8">
      <SectionHeader title="Análise de Risco Regulatório" sub="Produtos com problemas de conformidade, CA, NR e classificação" />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {data.map(pf => (
          <div key={pf.portfolio.id} className="bg-white border border-gray-200 rounded-xl p-6">
            <div className="flex items-center gap-2 mb-5">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: pf.portfolio.cor_tema }} />
              <h3 className="font-bold text-gray-900 text-lg">{pf.portfolio.nome}</h3>
              <span className="ml-auto text-xs text-gray-400">{pf.total.toLocaleString()} SKUs total</span>
            </div>
            <div className="space-y-3">
              {Object.entries(pf.problemas).map(([k, v]) => {
                const cfg = problemaLabels[k];
                const Icon = cfg.icon;
                const risk = v.pct > 20 ? 'alta' : v.pct > 10 ? 'media' : v.pct > 0 ? 'baixa' : 'nenhum';
                return (
                  <div key={k} className={`flex items-center gap-3 p-3 rounded-lg ${risk === 'alta' ? 'bg-red-50 border border-red-200' : risk === 'media' ? 'bg-amber-50 border border-amber-200' : 'bg-gray-50'}`}>
                    <Icon size={16} style={{ color: cfg.color }} className="flex-shrink-0" />
                    <span className="text-sm text-gray-700 flex-1">{cfg.label}</span>
                    <span className="font-bold text-gray-800">{v.qty.toLocaleString()}</span>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${risk === 'alta' ? 'bg-red-100 text-red-700' : risk === 'media' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-500'}`}>
                      {v.pct}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Tab: Insights IA ───────────────────────────────────────────────────────────
function TabInsights() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('todos');

  useEffect(() => {
    api.get('/inteligencia/insights').then(r => setData(r.data)).catch(() => setData(null)).finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;
  if (!data) return <ErrorMsg msg="Erro ao gerar insights." />;

  const { portfolios, data: insights } = data;

  const tipoConfig = {
    gap:          { label: 'Gap',          color: '#EF4444', bg: 'bg-red-50',      border: 'border-red-200',     icon: TrendingDown },
    oportunidade: { label: 'Oportunidade', color: '#10B981', bg: 'bg-emerald-50',  border: 'border-emerald-200', icon: TrendingUp },
    alerta:       { label: 'Alerta',       color: '#F59E0B', bg: 'bg-amber-50',    border: 'border-amber-200',   icon: AlertTriangle },
    redundancia:  { label: 'Redundância',  color: '#8B5CF6', bg: 'bg-purple-50',   border: 'border-purple-200',  icon: Copy },
    dependencia:  { label: 'Dependência',  color: '#F97316', bg: 'bg-orange-50',   border: 'border-orange-200',  icon: Tag },
    forca:        { label: 'Força',        color: '#3B82F6', bg: 'bg-blue-50',     border: 'border-blue-200',    icon: Zap },
  };

  const prioCfg = {
    critica: { label: 'Crítica', cls: 'bg-red-100 text-red-700 border-red-300' },
    alta:    { label: 'Alta',    cls: 'bg-orange-100 text-orange-700 border-orange-300' },
    media:   { label: 'Média',   cls: 'bg-yellow-100 text-yellow-700 border-yellow-300' },
    baixa:   { label: 'Info',    cls: 'bg-gray-100 text-gray-600 border-gray-200' },
  };

  const tipos = ['todos', ...new Set(insights.map(i => i.tipo))];
  const filtered = filter === 'todos' ? insights : insights.filter(i => i.tipo === filter);

  return (
    <div className="space-y-6">
      <SectionHeader title="Insights Automáticos de Portfólio" sub={`${insights.length} insights gerados automaticamente a partir dos dados de portfólio`} />

      {/* Contadores por tipo */}
      <div className="flex flex-wrap gap-2">
        {tipos.map(tipo => {
          const cfg = tipoConfig[tipo];
          const count = tipo === 'todos' ? insights.length : insights.filter(i => i.tipo === tipo).length;
          return (
            <button key={tipo} onClick={() => setFilter(tipo)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all
                ${filter === tipo ? 'text-white border-transparent shadow-sm' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
              style={filter === tipo ? { backgroundColor: cfg?.color || '#6366F1' } : {}}>
              {tipo === 'todos' ? 'Todos' : cfg?.label || tipo} <span className="font-bold">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Cards de insights */}
      <div className="space-y-3">
        {filtered.map((insight, i) => {
          const tc = tipoConfig[insight.tipo] || tipoConfig.forca;
          const pc = prioCfg[insight.prioridade] || prioCfg.baixa;
          const Icon = tc.icon;
          return (
            <div key={i} className={`${tc.bg} border ${tc.border} rounded-xl p-4 flex gap-4`}>
              <div className="flex-shrink-0 mt-0.5">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/70">
                  <Icon size={16} style={{ color: tc.color }} />
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className={`text-xs font-bold border px-2 py-0.5 rounded-full ${pc.cls}`}>{pc.label}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full font-semibold text-white" style={{ backgroundColor: insight.portfolio_cor || tc.color }}>
                    {insight.portfolio}
                  </span>
                  <span className="text-xs text-gray-400">{tc.label}</span>
                </div>
                <p className="font-bold text-gray-900 text-sm">{insight.titulo}</p>
                <p className="text-sm text-gray-600 mt-0.5">{insight.descricao}</p>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="text-center py-12 text-gray-400">
            <Info size={36} className="mx-auto mb-3" />
            <p>Nenhum insight do tipo selecionado.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Componente Principal ───────────────────────────────────────────────────────
export default function Inteligencia() {
  const [activeTab, setActiveTab] = useState('overview');
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await api.get('/inteligencia/export', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `inteligencia_portfolio_${Date.now()}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Erro ao exportar', e);
    } finally {
      setExporting(false);
    }
  };

  const tabComponents = {
    overview:      <TabOverview />,
    score:         <TabScore />,
    heatmap:       <TabHeatmap />,
    sku:           <TabSkuSku />,
    'cobertura-nr': <TabCoberturaRR />,
    'cobertura-cat': <TabCoberturaCategoria />,
    marcas:        <TabMarcas />,
    redundancias:  <TabRedundancias />,
    regulatorio:   <TabRegulatorio />,
    insights:      <TabInsights />,
  };

  return (
    <div className="space-y-0">
      {/* Header executivo */}
      <div className="rounded-xl p-6 mb-6" style={{ background: 'linear-gradient(135deg, #161B22 0%, #1C2128 100%)', border: '1px solid rgba(240,246,252,0.09)' }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 bg-indigo-500 rounded-xl flex items-center justify-center flex-shrink-0">
                <Brain size={22} className="text-white" />
              </div>
              <div>
                <h1 className="text-xl md:text-2xl font-bold">Inteligência de Portfólio</h1>
                <p className="text-gray-400 text-sm">Plataforma corporativa de análise estratégica SST</p>
              </div>
            </div>
          </div>
          <button onClick={handleExport} disabled={exporting}
            className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 border border-white/20 text-white rounded-lg text-sm font-semibold transition-all disabled:opacity-60">
            {exporting ? <RefreshCw size={14} className="animate-spin" /> : <Download size={14} />}
            <span className="hidden sm:inline">Exportar Excel</span>
          </button>
        </div>
      </div>

      {/* Tabs de navegação */}
      <div className="card mb-6 overflow-hidden">
        <div className="overflow-x-auto">
          <div className="flex min-w-max" style={{ borderBottom: '1px solid rgba(240,246,252,0.07)' }}>
            {TABS.map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                  className="flex items-center gap-2 px-4 py-3.5 text-xs font-semibold transition-all border-b-2 whitespace-nowrap"
                  style={isActive
                    ? { borderColor: '#818CF8', color: '#818CF8', background: 'rgba(99,102,241,0.07)' }
                    : { borderColor: 'transparent', color: '#7D8590' }}
                  onMouseEnter={e => { if (!isActive) { e.currentTarget.style.color = '#C9D1D9'; e.currentTarget.style.background = 'rgba(240,246,252,0.04)'; }}}
                  onMouseLeave={e => { if (!isActive) { e.currentTarget.style.color = '#7D8590'; e.currentTarget.style.background = 'transparent'; }}}
                >
                  <Icon size={14} />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Conteúdo da aba */}
      <div className="min-h-96">
        {tabComponents[activeTab]}
      </div>
    </div>
  );
}
