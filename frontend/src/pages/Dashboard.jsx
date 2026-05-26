import { useQuery } from '@tanstack/react-query';
import { useState, useEffect, useRef } from 'react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  Package, CheckCircle, XCircle, AlertTriangle, Clock,
  Shield, TrendingUp, Layers, Activity, ArrowRight,
  AlertCircle, BarChart3, Zap
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, RadialBarChart, RadialBar,
} from 'recharts';

const fetchStats        = (p) => api.get('/dashboard/stats',        { params: { portfolio: p } }).then(r => r.data);
const fetchOportunidades = (p) => api.get('/dashboard/oportunidades', { params: { portfolio: p } }).then(r => r.data);

/* ── Animated counter ──────────────────────────────────── */
function AnimatedNumber({ value, duration = 800 }) {
  const [display, setDisplay] = useState(0);
  const rafRef = useRef(null);

  useEffect(() => {
    if (value == null) return;
    const start = performance.now();
    const from = 0;
    const to = Number(value) || 0;
    cancelAnimationFrame(rafRef.current);
    const tick = (now) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (progress < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [value, duration]);

  return <>{display.toLocaleString('pt-BR')}</>;
}

/* ── Skeleton ───────────────────────────────────────────── */
function SkeletonCard() {
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <div className="space-y-2 flex-1">
          <div className="skeleton h-3 w-24 rounded" />
          <div className="skeleton h-8 w-32 rounded" />
          <div className="skeleton h-2.5 w-20 rounded" />
        </div>
        <div className="skeleton w-11 h-11 rounded-xl" />
      </div>
    </div>
  );
}

/* ── KPI Card ───────────────────────────────────────────── */
function KpiCard({ icon: Icon, label, value, sub, accentColor, glowColor, onClick, trend }) {
  return (
    <div
      onClick={onClick}
      className="card relative overflow-hidden transition-all duration-300 p-5 group"
      style={onClick ? { cursor: 'pointer' } : {}}
      onMouseEnter={e => {
        if (!onClick) return;
        e.currentTarget.style.borderColor = `${accentColor}40`;
        e.currentTarget.style.boxShadow = `0 4px 20px rgba(0,0,0,0.5), 0 0 0 1px ${accentColor}20`;
        e.currentTarget.style.transform = 'translateY(-2px)';
      }}
      onMouseLeave={e => {
        e.currentTarget.style.borderColor = '';
        e.currentTarget.style.boxShadow = '';
        e.currentTarget.style.transform = '';
      }}
    >
      {/* Subtle gradient overlay */}
      <div
        className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none rounded-xl"
        style={{ background: `radial-gradient(ellipse at top right, ${accentColor}08 0%, transparent 70%)` }}
      />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-ink-secondary mb-1.5">{label}</p>
          <p className="text-3xl font-bold text-ink-primary leading-none tracking-tight animate-counter">
            {value != null ? <AnimatedNumber value={value} /> : <span className="skeleton h-8 w-24 rounded block" />}
          </p>
          {sub && <p className="text-xs text-ink-muted mt-1.5">{sub}</p>}
          {trend != null && (
            <div className="flex items-center gap-1 mt-2">
              <TrendingUp size={11} style={{ color: trend >= 0 ? '#3FB950' : '#F85149' }} />
              <span className="text-[11px] font-medium" style={{ color: trend >= 0 ? '#3FB950' : '#F85149' }}>
                {trend >= 0 ? '+' : ''}{trend}%
              </span>
            </div>
          )}
        </div>
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 transition-all duration-300 group-hover:scale-110"
          style={{ background: `${accentColor}15`, boxShadow: `0 0 16px ${accentColor}20` }}
        >
          <Icon size={20} style={{ color: accentColor }} />
        </div>
      </div>
    </div>
  );
}

/* ── Custom recharts tooltip ────────────────────────────── */
function DarkTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="card p-3 text-xs" style={{ minWidth: 120, boxShadow: '0 8px 24px rgba(0,0,0,0.6)' }}>
      {label && <p className="text-ink-secondary mb-1.5 font-medium">{label}</p>}
      {payload.map((p, i) => (
        <div key={i} className="flex items-center justify-between gap-4">
          <span className="text-ink-muted">{p.name || 'Total'}</span>
          <span className="font-bold" style={{ color: p.fill || p.color }}>
            {Number(p.value).toLocaleString('pt-BR')}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ── Severity styles ────────────────────────────────────── */
const SEV = {
  critica: { color: '#F85149', bg: 'rgba(248,81,73,0.1)',  border: 'rgba(248,81,73,0.25)',  label: 'CRÍTICO' },
  alta:    { color: '#E3B341', bg: 'rgba(227,179,65,0.1)', border: 'rgba(227,179,65,0.25)', label: 'ALTO' },
  media:   { color: '#D29922', bg: 'rgba(210,153,34,0.1)', border: 'rgba(210,153,34,0.25)', label: 'MÉDIO' },
  baixa:   { color: '#2F81F7', bg: 'rgba(47,129,247,0.1)', border: 'rgba(47,129,247,0.25)', label: 'BAIXO' },
};

const CA_COLORS = { valido: '#3FB950', vencendo: '#E3B341', vencido: '#F85149', sem_ca: '#484F58' };
const CA_LABELS = { valido: 'Válido', vencendo: 'Vencendo', vencido: 'Vencido', sem_ca: 'Sem CA' };

/* ── Dashboard ──────────────────────────────────────────── */
export default function Dashboard() {
  const nav = useNavigate();
  const { selectedPortfolio, selectedPortfolioObj, isComparativo } = useAuth();
  const theme = useTheme();

  const { data: stats, isLoading } = useQuery({
    queryKey: ['dashboard-stats', selectedPortfolio],
    queryFn: () => fetchStats(selectedPortfolio),
    refetchInterval: 60_000,
  });
  const { data: oportunidades } = useQuery({
    queryKey: ['dashboard-oportunidades', selectedPortfolio],
    queryFn: () => fetchOportunidades(selectedPortfolio),
  });

  const { kpis, ca_status, por_familia, por_nr, por_segmento } = stats || {};

  const caData = Object.entries(ca_status || {}).map(([k, v]) => ({
    name: CA_LABELS[k] || k, value: v, color: CA_COLORS[k],
  }));

  const familiaData = (por_familia || []).slice(0, 10).map((f, i) => ({
    name: f.nome.replace('Proteção ', '').replace(' e ', '/').substring(0, 14),
    total: f.total,
    fill: theme.chartPalette[i % theme.chartPalette.length],
  }));

  const nrData = (por_nr || []).slice(0, 8);
  const segData = (por_segmento || []).slice(0, 8);

  const cobertura = kpis ? Math.round((kpis.com_ca / Math.max(kpis.total_produtos, 1)) * 100) : 0;
  const coberturaData = [{ name: 'Cobertura', value: cobertura, fill: theme.accent }];

  const CHART_STYLE = {
    background: 'transparent',
  };
  const GRID_COLOR = 'rgba(240,246,252,0.06)';
  const AXIS_COLOR = '#484F58';

  return (
    <div className="space-y-6 fade-in">
      {/* ── Page header ─────────────────────────────────── */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-lg md:text-xl font-bold text-ink-primary">
            {isComparativo ? 'Modo Comparativo' : 'Dashboard Executivo'}
          </h1>
          <p className="text-ink-secondary text-xs mt-1">
            {isComparativo
              ? 'Selecione um portfólio para análise detalhada'
              : `${selectedPortfolioObj?.nome || 'Portfólio'} — Visão geral do inventário EPI`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isLoading && (
            <span className="flex items-center gap-1.5 text-xs text-ink-muted">
              <Activity size={12} className="animate-pulse" style={{ color: theme.accent }} />
              <span>Atualizando...</span>
            </span>
          )}
        </div>
      </div>

      {/* ── KPIs — Linha 1 ──────────────────────────────── */}
      {isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            icon={Package} label="Total de Produtos"
            value={kpis?.total_produtos}
            sub={`${(kpis?.ativos || 0).toLocaleString('pt-BR')} ativos`}
            accentColor={theme.accent} glowColor={theme.glow}
            onClick={() => nav('/produtos')}
          />
          <KpiCard
            icon={CheckCircle} label="Com Certificado CA"
            value={kpis?.com_ca}
            sub="CAs válidos emitidos"
            accentColor="#3FB950" glowColor="rgba(63,185,80,0.2)"
            onClick={() => nav('/produtos?ca_status=valido')}
          />
          <KpiCard
            icon={AlertTriangle} label="CA Vencendo"
            value={kpis?.vencendo_30_dias || 0}
            sub="próximos 30 dias"
            accentColor="#E3B341" glowColor="rgba(227,179,65,0.2)"
            onClick={() => nav('/oportunidades')}
          />
          <KpiCard
            icon={XCircle} label="Sem Certificado"
            value={kpis?.sem_ca}
            sub="sem CA emitido"
            accentColor="#F85149" glowColor="rgba(248,81,73,0.2)"
            onClick={() => nav('/produtos?ca_status=sem_ca')}
          />
        </div>
      )}

      {/* ── KPIs — Linha 2 ──────────────────────────────── */}
      {!isLoading && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            icon={Activity} label="Produtos Ativos"
            value={kpis?.ativos}
            accentColor="#3FB950"
          />
          <KpiCard
            icon={XCircle} label="Inativos"
            value={kpis?.inativos}
            accentColor="#F85149"
          />
          <KpiCard
            icon={Shield} label="Auto-Classificados"
            value={kpis?.auto_classificados}
            sub="engine de regras IA"
            accentColor="#39D4D0"
          />
          <KpiCard
            icon={TrendingUp} label="Para Venda"
            value={kpis?.produtos_venda}
            accentColor={theme.accent}
            onClick={() => nav('/produtos?prod_venda=S')}
          />
        </div>
      )}

      {/* ── Gráficos principais ─────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Família de risco - Bar chart */}
        <div className="lg:col-span-2 card p-5">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-sm font-semibold text-ink-primary">Distribuição por Família de Risco</h3>
              <p className="text-xs text-ink-muted mt-0.5">Produtos classificados por categoria EPI</p>
            </div>
            <BarChart3 size={16} className="text-ink-muted" />
          </div>
          {isLoading ? (
            <div className="skeleton h-52 rounded-lg" />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={familiaData} margin={{ top: 0, right: 5, left: -25, bottom: 55 }} style={CHART_STYLE}>
                <CartesianGrid strokeDasharray="2 4" stroke={GRID_COLOR} vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: AXIS_COLOR }}
                  angle={-40} textAnchor="end" interval={0}
                  axisLine={false} tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: AXIS_COLOR }}
                  axisLine={false} tickLine={false}
                />
                <Tooltip content={<DarkTooltip />} cursor={{ fill: 'rgba(240,246,252,0.04)' }} />
                <Bar dataKey="total" radius={[3, 3, 0, 0]} maxBarSize={36}>
                  {familiaData.map((f, i) => (
                    <Cell key={i} fill={f.fill} fillOpacity={0.85} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Status CA - Donut + Cobertura */}
        <div className="card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-ink-primary">Status do CA</h3>
              <p className="text-xs text-ink-muted mt-0.5">Certificados de Aprovação</p>
            </div>
          </div>
          {isLoading ? (
            <div className="skeleton h-40 rounded-lg" />
          ) : (
            <>
              <div className="relative flex items-center justify-center">
                <ResponsiveContainer width="100%" height={150}>
                  <PieChart>
                    <Pie
                      data={caData} cx="50%" cy="50%"
                      innerRadius={42} outerRadius={68}
                      paddingAngle={2} dataKey="value"
                      strokeWidth={0}
                    >
                      {caData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} fillOpacity={0.9} />
                      ))}
                    </Pie>
                    <Tooltip content={<DarkTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-xl font-bold text-ink-primary">{cobertura}%</span>
                  <span className="text-[10px] text-ink-muted">cobertura</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5 mt-3">
                {caData.map(d => (
                  <div key={d.name} className="flex items-center gap-1.5 text-[11px] text-ink-secondary">
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: d.color }} />
                    <span className="truncate">{d.name}</span>
                    <span className="font-semibold text-ink-primary ml-auto">
                      {(d.value || 0).toLocaleString('pt-BR')}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── NR e Segmentos ──────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-ink-primary">Cobertura por NR</h3>
              <p className="text-xs text-ink-muted mt-0.5">Normas Regulamentadoras mapeadas</p>
            </div>
          </div>
          {isLoading ? (
            <div className="skeleton h-44 rounded-lg" />
          ) : (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={nrData} layout="vertical" margin={{ left: 5, right: 20, top: 0, bottom: 0 }} style={CHART_STYLE}>
                <CartesianGrid strokeDasharray="2 4" stroke={GRID_COLOR} horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fill: AXIS_COLOR }} axisLine={false} tickLine={false} />
                <YAxis dataKey="codigo" type="category" tick={{ fontSize: 10, fill: AXIS_COLOR }} width={48} axisLine={false} tickLine={false} />
                <Tooltip content={<DarkTooltip />} cursor={{ fill: 'rgba(240,246,252,0.04)' }} />
                <Bar dataKey="total" fill={theme.accent} fillOpacity={0.8} radius={[0, 3, 3, 0]} maxBarSize={16} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-ink-primary">Produtos por Segmento</h3>
              <p className="text-xs text-ink-muted mt-0.5">Setores industriais atendidos</p>
            </div>
          </div>
          {isLoading ? (
            <div className="skeleton h-44 rounded-lg" />
          ) : (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={segData} layout="vertical" margin={{ left: 20, right: 20, top: 0, bottom: 0 }} style={CHART_STYLE}>
                <CartesianGrid strokeDasharray="2 4" stroke={GRID_COLOR} horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fill: AXIS_COLOR }} axisLine={false} tickLine={false} />
                <YAxis dataKey="nome" type="category" tick={{ fontSize: 10, fill: AXIS_COLOR }} width={75} axisLine={false} tickLine={false} />
                <Tooltip content={<DarkTooltip />} cursor={{ fill: 'rgba(240,246,252,0.04)' }} />
                <Bar dataKey="total" fill="#39D4D0" fillOpacity={0.8} radius={[0, 3, 3, 0]} maxBarSize={16} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* ── Oportunidades ───────────────────────────────── */}
      {oportunidades && oportunidades.length > 0 && (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-ink-primary">Oportunidades de Melhoria</h3>
              <p className="text-xs text-ink-muted mt-0.5">Ações recomendadas para conformidade</p>
            </div>
            <button
              onClick={() => nav('/oportunidades')}
              className="btn-ghost text-xs flex items-center gap-1"
              style={{ color: theme.accent }}
            >
              Ver todas <ArrowRight size={12} />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {oportunidades.slice(0, 6).map(op => {
              const s = SEV[op.severidade] || SEV.baixa;
              return (
                <div
                  key={op.tipo}
                  onClick={() => nav(op.acao)}
                  className="p-4 rounded-xl cursor-pointer transition-all duration-200 hover:-translate-y-0.5"
                  style={{
                    background: s.bg,
                    border: `1px solid ${s.border}`,
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.boxShadow = `0 4px 16px ${s.bg}`;
                  }}
                  onMouseLeave={e => { e.currentTarget.style.boxShadow = ''; }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: s.color }}>
                      {s.label}
                    </span>
                    <span className="text-lg font-bold" style={{ color: s.color }}>
                      {op.total.toLocaleString('pt-BR')}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-ink-primary leading-tight">{op.titulo}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
