import { useQuery } from '@tanstack/react-query';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';
import {
  ArrowLeft, Shield, AlertTriangle, CheckCircle, XCircle,
  Tag, Calendar, Package, Layers, FileText, Zap, Users, ExternalLink,
  Copy, Clock
} from 'lucide-react';

const CA_STATUS = {
  valido: { label: 'CA Válido', cls: 'bg-green-50 text-green-700 border-green-200', Icon: CheckCircle },
  vencendo: { label: 'CA Vencendo', cls: 'bg-yellow-50 text-yellow-700 border-yellow-200', Icon: Clock },
  vencido: { label: 'CA Vencido', cls: 'bg-red-50 text-red-700 border-red-200', Icon: XCircle },
  sem_ca: { label: 'Sem CA', cls: 'bg-gray-50 text-gray-600 border-gray-200', Icon: AlertTriangle }
};

function InfoRow({ label, value, mono }) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-gray-50 last:border-0">
      <span className="text-xs text-gray-400 font-medium w-36 flex-shrink-0 mt-0.5">{label}</span>
      <span className={`text-sm text-gray-900 flex-1 ${mono ? 'font-mono' : ''}`}>{value}</span>
    </div>
  );
}

function Section({ title, icon: Icon, children }) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-gray-100">
        {Icon && <Icon size={16} className="text-brand-600" />}
        <h3 className="font-semibold text-gray-900">{title}</h3>
      </div>
      {children}
    </div>
  );
}

export default function ProdutoDetalhe() {
  const { id } = useParams();
  const navigate = useNavigate();

  const { data: produto, isLoading, error } = useQuery({
    queryKey: ['produto', id],
    queryFn: () => api.get(`/produtos/${id}`).then(r => r.data),
    staleTime: 60_000
  });

  if (isLoading) return (
    <div className="space-y-4">
      <div className="h-8 bg-gray-200 rounded w-48 animate-pulse"></div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1,2,3].map(i => <div key={i} className="card p-5 h-48 animate-pulse bg-gray-50"></div>)}
      </div>
    </div>
  );

  if (error || !produto) return (
    <div className="card p-12 text-center">
      <Package size={40} className="mx-auto text-gray-300 mb-3" />
      <p className="text-gray-600 font-medium">Produto não encontrado</p>
      <button onClick={() => navigate('/produtos')} className="btn-primary mt-4">Voltar</button>
    </div>
  );

  const caInfo = CA_STATUS[produto.ca_status] || CA_STATUS.sem_ca;
  const CaIcon = caInfo.Icon;

  return (
    <div className="space-y-5 fade-in max-w-6xl">
      {/* Header */}
      <div className="flex flex-wrap items-start gap-3">
        <button onClick={() => navigate(-1)} className="btn-secondary mt-1 flex-shrink-0">
          <ArrowLeft size={15} />
        </button>
        <div className="flex-1 min-w-0">
          <span className="inline-block font-mono text-sm font-bold px-3 py-1 rounded-lg mb-2" style={{ color: '#4D8DFF', background: 'rgba(47,107,255,0.12)' }}>
            {produto.sku}
          </span>
          <h1 className="text-lg md:text-xl font-bold text-gray-900 leading-snug">{produto.descricao}</h1>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border rounded-full ${caInfo.cls}`}>
              <CaIcon size={13} />
              {caInfo.label}
            </span>
            {produto.familia_risco_nome && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-gray-100 text-gray-700 rounded-full">
                <span className="w-2 h-2 rounded-full" style={{ background: produto.familia_cor }}></span>
                {produto.familia_risco_nome}
              </span>
            )}
            {!produto.ativo && <span className="badge-red">Inativo</span>}
          </div>
        </div>
        <button
          onClick={() => { navigator.clipboard.writeText(produto.sku); }}
          className="btn-secondary text-xs flex-shrink-0" title="Copiar SKU"
        >
          <Copy size={14} /> <span className="hidden sm:inline">Copiar SKU</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Coluna 1: Técnico */}
        <div className="lg:col-span-2 space-y-5">
          <Section title="Informações Técnicas" icon={Package}>
            <InfoRow label="SKU / Código" value={produto.sku} mono />
            <InfoRow label="Descrição" value={produto.descricao} />
            <InfoRow label="Tipo" value={produto.tipo} />
            <InfoRow label="Cod. Linha" value={produto.cod_linha} />
            <InfoRow label="Marca" value={produto.marca_codigo} />
            <InfoRow label="Origem" value={produto.origem} />
            <InfoRow label="Qtd. Embalagem" value={produto.qtd_embalagem} />
            <InfoRow label="Prazo Entrega" value={produto.prazo_entrega ? `${produto.prazo_entrega} dias` : null} />
            <InfoRow label="Peso Líquido" value={produto.peso_liquido > 0 ? `${produto.peso_liquido} kg` : null} />
            <InfoRow label="Garantia" value={produto.garantia} />
            <InfoRow label="Prod. Venda" value={produto.prod_venda === 'S' ? 'Sim' : 'Não'} />
          </Section>

          {/* CA / Conformidade */}
          <Section title="Certificado de Aprovação (CA)" icon={Shield}>
            <div className={`p-4 rounded-lg border mb-4 ${caInfo.cls}`}>
              <div className="flex items-center gap-2 mb-1">
                <CaIcon size={16} />
                <span className="font-semibold">{caInfo.label}</span>
              </div>
              {produto.ca && (
                <p className="text-sm">Número do CA: <strong className="font-mono">{produto.ca}</strong></p>
              )}
              {produto.validade_ca && (
                <p className="text-sm mt-1">
                  Validade: <strong>{new Date(produto.validade_ca).toLocaleDateString('pt-BR')}</strong>
                </p>
              )}
            </div>
          </Section>

          {/* NRs */}
          {produto.nrs?.length > 0 && (
            <Section title="Normas Regulamentadoras (NRs)" icon={FileText}>
              <div className="flex flex-wrap gap-2">
                {produto.nrs.map(nr => (
                  <div key={nr.codigo} className="px-3 py-2 rounded-lg border text-sm" style={nr.is_principal ? { background: 'rgba(47,107,255,0.1)', borderColor: 'rgba(47,107,255,0.3)', color: '#C9D1D9' } : { background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.09)', color: '#C9D1D9' }}>
                    <span className="font-bold">{nr.codigo}</span>
                    {nr.is_principal && <span className="ml-2 text-xs opacity-70">(Principal)</span>}
                    <p className="text-xs mt-0.5 opacity-70">{nr.nome}</p>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {/* Riscos */}
          {produto.riscos?.length > 0 && (
            <Section title="Riscos Controlados" icon={AlertTriangle}>
              <div className="flex flex-wrap gap-2">
                {produto.riscos.map(r => (
                  <span key={r.codigo} className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${r.is_principal ? 'bg-orange-50 border-orange-200 text-orange-800' : 'bg-gray-50 border-gray-200 text-gray-700'}`}>
                    {r.nome} <span className="opacity-50">({r.tipo})</span>
                  </span>
                ))}
              </div>
            </Section>
          )}

          {/* Observações */}
          {(produto.observacao || produto.observacao_interna) && (
            <Section title="Observações" icon={FileText}>
              {produto.observacao && (
                <div className="mb-3">
                  <p className="text-xs font-medium text-gray-500 mb-1">Observação</p>
                  <p className="text-sm text-gray-700 bg-gray-50 p-3 rounded-lg">{produto.observacao}</p>
                </div>
              )}
              {produto.observacao_interna && (
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Observação Interna</p>
                  <p className="text-sm text-gray-700 bg-gray-50 p-3 rounded-lg">{produto.observacao_interna}</p>
                </div>
              )}
            </Section>
          )}
        </div>

        {/* Coluna 2: Classificação + Comercial */}
        <div className="space-y-5">
          {/* Classificação */}
          <Section title="Classificação Inteligente" icon={Layers}>
            <div className="space-y-3">
              {produto.familia_risco_nome && (
                <div className="p-3 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-500 mb-1">Família de Risco</p>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full" style={{ background: produto.familia_cor }}></span>
                    <span className="text-sm font-medium text-gray-900">{produto.familia_risco_nome}</span>
                  </div>
                </div>
              )}
              {produto.nr_principal_codigo && (
                <div className="p-3 rounded-lg" style={{ background: 'rgba(47,107,255,0.08)', border: '1px solid rgba(47,107,255,0.2)' }}>
                  <p className="text-xs mb-1" style={{ color: '#4D8DFF' }}>NR Principal</p>
                  <p className="text-sm font-bold" style={{ color: '#E6EDF3' }}>{produto.nr_principal_codigo}</p>
                  <p className="text-xs mt-0.5" style={{ color: '#8B949E' }}>{produto.nr_principal_nome}</p>
                </div>
              )}
              {produto.segmento_nome && (
                <div className="p-3 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-500 mb-1">Segmento Principal</p>
                  <p className="text-sm font-medium text-gray-900">{produto.segmento_nome}</p>
                </div>
              )}
              {produto.confianca_classificacao > 0 && (
                <div className="p-3 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-500 mb-2">Confiança da Classificação</p>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 bg-gray-200 rounded-full h-2">
                      <div className="h-2 rounded-full transition-all" style={{
                        width: `${produto.confianca_classificacao}%`,
                        background: produto.confianca_classificacao >= 80 ? '#22C55E' : produto.confianca_classificacao >= 50 ? '#F59E0B' : '#EF4444'
                      }}></div>
                    </div>
                    <span className="text-xs font-bold text-gray-700">{produto.confianca_classificacao}%</span>
                  </div>
                </div>
              )}
            </div>
          </Section>

          {/* Segmentos */}
          {produto.segmentos?.length > 0 && (
            <Section title="Segmentos de Aplicação" icon={Users}>
              <div className="flex flex-wrap gap-2">
                {produto.segmentos.map(s => (
                  <span key={s.codigo} className="px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded text-xs font-medium">
                    {s.nome}
                  </span>
                ))}
              </div>
            </Section>
          )}

          {/* Aplicação e Argumento */}
          {produto.aplicacao && (
            <Section title="Aplicação Prática" icon={Zap}>
              <p className="text-sm text-gray-700 leading-relaxed">{produto.aplicacao}</p>
            </Section>
          )}

          {produto.argumento_comercial && (
            <Section title="Argumento Comercial" icon={Tag}>
              <p className="text-sm text-gray-700 leading-relaxed">{produto.argumento_comercial}</p>
            </Section>
          )}

          {/* Calendário CA */}
          {produto.validade_ca && (
            <div className={`p-4 rounded-xl border ${
              produto.ca_status === 'vencido' ? 'bg-red-50 border-red-200' :
              produto.ca_status === 'vencendo' ? 'bg-yellow-50 border-yellow-200' : 'bg-green-50 border-green-200'
            }`}>
              <div className="flex items-center gap-2 mb-2">
                <Calendar size={15} className={
                  produto.ca_status === 'vencido' ? 'text-red-600' :
                  produto.ca_status === 'vencendo' ? 'text-yellow-600' : 'text-green-600'
                } />
                <span className="text-xs font-semibold uppercase tracking-wide text-gray-600">Validade do CA</span>
              </div>
              <p className="text-lg font-bold text-gray-900">
                {new Date(produto.validade_ca).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}
              </p>
            </div>
          )}
        </div>
      </div>

    </div>
  );
}
