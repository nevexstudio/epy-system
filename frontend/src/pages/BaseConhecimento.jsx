import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import {
  BookOpen, Search, Zap, Shield, Users, Tag, MessageSquare,
  ChevronRight, Loader2, RefreshCw, CheckCircle, AlertCircle,
  Link, FileText, Brain, Package
} from 'lucide-react';

const CRIT_COLORS = {
  1: 'bg-green-100 text-green-700', 2: 'bg-blue-100 text-blue-700',
  3: 'bg-yellow-100 text-yellow-700', 4: 'bg-red-100 text-red-700'
};
const CRIT_LABEL = { 1: 'Baixo', 2: 'Médio', 3: 'Alto', 4: 'Crítico' };

const TIPO_ARGUMENTO = {
  geral: 'bg-gray-100 text-gray-700',
  tecnico: 'bg-blue-100 text-blue-800',
  comercial: 'bg-amber-100 text-amber-800',
  legal: 'bg-red-100 text-red-800'
};

export default function BaseConhecimento() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [selectedNR, setSelectedNR] = useState(null);
  const [testDesc, setTestDesc] = useState('');
  const [testResult, setTestResult] = useState(null);
  const [testLoading, setTestLoading] = useState(false);
  const [search, setSearch] = useState('');

  const { data: nrs, isLoading } = useQuery({
    queryKey: ['conhecimento-nrs'],
    queryFn: () => api.get('/conhecimento/nr').then(r => r.data),
    staleTime: 300_000
  });

  const { data: stats } = useQuery({
    queryKey: ['conhecimento-stats'],
    queryFn: () => api.get('/conhecimento/stats').then(r => r.data),
    staleTime: 60_000
  });

  const { data: detalhe, isLoading: loadingDetalhe } = useQuery({
    queryKey: ['conhecimento-nr', selectedNR],
    queryFn: () => api.get(`/conhecimento/nr/${selectedNR}`).then(r => r.data),
    enabled: !!selectedNR, staleTime: 300_000
  });

  const reclassLote = useMutation({
    mutationFn: () => api.post('/conhecimento/reclassificar-lote', { limite: 200, confianca_maxima: 60 }),
    onSuccess: (d) => {
      alert(`Re-classificados: ${d.data.reclassificados} produtos com sucesso!`);
      qc.invalidateQueries(['dashboard-stats']);
    }
  });

  const testarClassificador = async () => {
    if (!testDesc.trim()) return;
    setTestLoading(true);
    setTestResult(null);
    try {
      const { data } = await api.post('/conhecimento/classificar', { descricao: testDesc, sku: 'TESTE' });
      setTestResult(data);
    } catch { setTestResult({ erro: 'Falha ao classificar' }); }
    finally { setTestLoading(false); }
  };

  const filtered = (nrs || []).filter(nr =>
    !search || nr.codigo.includes(search.toUpperCase()) ||
    nr.nome?.toLowerCase().includes(search.toLowerCase()) ||
    nr.titulo_curto?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5 fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Brain size={22} className="text-brand-600 flex-shrink-0" />
            Base de Conhecimento Regulatória
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            NRs 01–38 estruturadas como banco de conhecimento semântico para classificação inteligente de produtos
          </p>
        </div>
        <button
          onClick={() => reclassLote.mutate()}
          disabled={reclassLote.isPending}
          className="btn-accent"
        >
          {reclassLote.isPending ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
          Re-classificar Lote
        </button>
      </div>

      {/* Stats do banco de conhecimento */}
      {stats && (
        <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
          {[
            { label: 'NRs com contexto', value: stats.nrs_com_contexto, icon: BookOpen },
            { label: 'Palavras-chave', value: stats.palavras_chave, icon: Search },
            { label: 'Vínculos NR×Família', value: stats.vinculos_familia, icon: Link },
            { label: 'Relações NR×NR', value: stats.relacoes_nr, icon: ChevronRight },
            { label: 'Aplicações', value: stats.aplicacoes_documentadas, icon: Zap },
            { label: 'Argumentos Comerciais', value: stats.argumentos_comerciais, icon: MessageSquare }
          ].map(({ label, value, icon: Icon }) => (
            <div key={label} className="card p-4 text-center">
              <Icon size={18} className="text-brand-600 mx-auto mb-1" />
              <p className="text-2xl font-bold text-gray-900">{value}</p>
              <p className="text-xs text-gray-500 mt-0.5">{label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Classificador interativo */}
      <div className="card p-5" style={{ borderColor: 'rgba(47,129,247,0.2)' }}>
        <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
          <Zap size={16} className="text-accent-500" />
          Testar Classificador Híbrido
        </h3>
        <div className="flex gap-3">
          <input
            className="input flex-1"
            placeholder='Ex: LUVA NITRILICA QUIMICA DESCARTAVEL CX 100 UN'
            value={testDesc}
            onChange={e => setTestDesc(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && testarClassificador()}
          />
          <button onClick={testarClassificador} disabled={testLoading} className="btn-primary px-6">
            {testLoading ? <Loader2 size={15} className="animate-spin" /> : <Brain size={15} />}
            Classificar
          </button>
        </div>
        {testResult && (
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-white p-3 rounded-lg border">
              <p className="text-xs text-gray-500 mb-1">Família de Risco</p>
              <p className="font-semibold text-gray-900">{testResult.familia || '—'}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border">
              <p className="text-xs text-gray-500 mb-1">NR Principal</p>
              <p className="font-bold" style={{ color: '#4D8DFF' }}>{testResult.nr_principal || '—'}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border">
              <p className="text-xs text-gray-500 mb-1">Confiança</p>
              <div className="flex items-center gap-2">
                <div className="flex-1 bg-gray-200 rounded-full h-2">
                  <div className="h-2 rounded-full" style={{
                    width: `${testResult.confianca}%`,
                    background: testResult.confianca >= 80 ? '#22C55E' : testResult.confianca >= 50 ? '#F59E0B' : '#EF4444'
                  }}></div>
                </div>
                <span className="text-sm font-bold">{testResult.confianca}%</span>
              </div>
            </div>
            <div className="bg-white p-3 rounded-lg border">
              <p className="text-xs text-gray-500 mb-1">NRs Relacionadas</p>
              <div className="flex flex-wrap gap-1">
                {(testResult.nrs || []).map(nr => (
                  <span key={nr} className="badge badge-blue text-xs">{nr}</span>
                ))}
              </div>
            </div>
            {testResult.aplicacao && (
              <div className="bg-white p-3 rounded-lg border md:col-span-2">
                <p className="text-xs text-gray-500 mb-1">Aplicação Prática</p>
                <p className="text-sm text-gray-700">{testResult.aplicacao}</p>
              </div>
            )}
            {testResult.argumento && (
              <div className="bg-white p-3 rounded-lg border md:col-span-2">
                <p className="text-xs text-gray-500 mb-1">Argumento Comercial</p>
                <p className="text-sm text-gray-700">{testResult.argumento}</p>
              </div>
            )}
            {testResult.keywords_matched?.length > 0 && (
              <div className="bg-white p-3 rounded-lg border md:col-span-4">
                <p className="text-xs text-gray-500 mb-1">Palavras-chave identificadas</p>
                <div className="flex flex-wrap gap-1.5">
                  {testResult.keywords_matched.map(kw => (
                    <span key={kw} className="px-2 py-0.5 bg-green-50 text-green-700 border border-green-200 rounded text-xs font-medium">
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {testResult.segmentos?.length > 0 && (
              <div className="bg-white p-3 rounded-lg border md:col-span-2">
                <p className="text-xs text-gray-500 mb-1">Segmentos Identificados</p>
                <div className="flex flex-wrap gap-1">
                  {testResult.segmentos.map(s => (
                    <span key={s} className="badge badge-blue text-xs">{s}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Browser de NRs */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        {/* Lista NRs */}
        <div className="card overflow-hidden">
          <div className="p-3 border-b bg-gray-50">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                className="input pl-8 text-xs"
                placeholder="Buscar NR..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="overflow-y-auto max-h-[560px]">
            {isLoading ? (
              <div className="p-4 text-center"><Loader2 size={18} className="animate-spin mx-auto text-gray-400" /></div>
            ) : filtered.map(nr => (
              <button
                key={nr.id}
                onClick={() => setSelectedNR(nr.codigo)}
                className={`w-full flex items-start gap-2 px-3 py-2.5 border-b border-gray-50 text-left transition-all ${selectedNR === nr.codigo ? 'border-l-2 border-l-[#2F81F7]' : 'hover:bg-white/5'}`}
                style={selectedNR === nr.codigo ? { background: 'rgba(47,129,247,0.08)' } : {}}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`text-xs font-bold ${selectedNR === nr.codigo ? 'text-[#4D8DFF]' : 'text-gray-100'}`}>{nr.codigo}</span>
                    {nr.epi_obrigatorio && <Shield size={10} className="text-brand-500" title="EPI obrigatório" />}
                    {nr.ca_obrigatorio && <CheckCircle size={10} className="text-green-500" title="CA obrigatório" />}
                  </div>
                  {nr.titulo_curto && <p className="text-xs text-gray-500 truncate mt-0.5">{nr.titulo_curto}</p>}
                </div>
                <div className="text-right flex-shrink-0">
                  {nr.grau_criticidade && (
                    <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${CRIT_COLORS[nr.grau_criticidade]}`}>
                      {CRIT_LABEL[nr.grau_criticidade]}
                    </span>
                  )}
                  <p className="text-xs text-gray-400 mt-0.5">{parseInt(nr.total_produtos).toLocaleString('pt-BR')}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Detalhe NR */}
        <div className="lg:col-span-3 space-y-4">
          {!selectedNR ? (
            <div className="card p-12 text-center text-gray-400">
              <BookOpen size={48} className="mx-auto mb-3 opacity-30" />
              <p className="font-medium">Selecione uma NR para ver o conhecimento completo</p>
              <p className="text-sm mt-1">Contexto, palavras-chave, famílias, segmentos, aplicações e argumentos</p>
            </div>
          ) : loadingDetalhe ? (
            <div className="card p-12 text-center"><Loader2 size={24} className="animate-spin mx-auto text-gray-400" /></div>
          ) : detalhe ? (
            <>
              {/* Header NR */}
              <div className="card p-5 bg-gradient-to-br from-brand-800 to-brand-900 text-white">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-2xl font-bold">{detalhe.norma.codigo}</h2>
                    <p className="text-brand-200 text-sm mt-1">{detalhe.norma.nome}</p>
                    {detalhe.conhecimento?.objetivo && (
                      <p className="text-brand-300 text-xs mt-2 max-w-2xl">{detalhe.conhecimento.objetivo}</p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    {detalhe.conhecimento?.epi_obrigatorio && (
                      <span className="flex items-center gap-1 text-xs bg-white/20 px-2 py-1 rounded"><Shield size={11} /> EPI obrigatório</span>
                    )}
                    {detalhe.conhecimento?.ca_obrigatorio && (
                      <span className="flex items-center gap-1 text-xs bg-accent-400/80 px-2 py-1 rounded"><CheckCircle size={11} /> CA obrigatório</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Contexto */}
              {detalhe.conhecimento?.contexto_geral && (
                <div className="card p-4">
                  <h4 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <FileText size={14} className="text-brand-600" /> Contexto Regulatório
                  </h4>
                  <p className="text-sm text-gray-700 leading-relaxed">{detalhe.conhecimento.contexto_geral}</p>
                  {detalhe.conhecimento.quem_se_aplica && (
                    <p className="text-xs text-gray-500 mt-2 bg-gray-50 p-2 rounded"><strong>Aplica-se a:</strong> {detalhe.conhecimento.quem_se_aplica}</p>
                  )}
                </div>
              )}

              {/* Grid: Famílias + Segmentos + Riscos */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="card p-4">
                  <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                    <Shield size={12} /> Famílias de EPI
                  </h4>
                  <div className="space-y-2">
                    {detalhe.familias.map(f => (
                      <div key={f.codigo} className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs text-gray-700">
                          <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: f.cor_hex }}></span>
                          {f.nome.replace('Proteção ', '').replace(' e ', '/')}
                        </div>
                        <div className="w-16 bg-gray-100 rounded-full h-1.5">
                          <div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${f.forca}%` }}></div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card p-4">
                  <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                    <Users size={12} /> Segmentos
                  </h4>
                  <div className="space-y-1.5">
                    {detalhe.segmentos.slice(0, 8).map(s => (
                      <div key={s.codigo} className="flex items-center justify-between text-xs">
                        <span className="text-gray-700 truncate">{s.nome}</span>
                        <span className="text-gray-400 text-xs">{s.relevancia}%</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card p-4">
                  <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3 flex items-center gap-1.5">
                    <AlertCircle size={12} /> Riscos Mitigados
                  </h4>
                  <div className="space-y-1.5">
                    {detalhe.riscos.map(r => (
                      <div key={r.codigo} className="text-xs">
                        <span className="font-medium text-gray-800">{r.nome}</span>
                        <span className="text-gray-400 ml-1 capitalize">({r.tipo})</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Palavras-chave */}
              {detalhe.palavras_chave?.length > 0 && (
                <div className="card p-4">
                  <h4 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    <Search size={14} className="text-brand-600" /> Palavras-chave Semânticas
                    <span className="text-xs text-gray-400 font-normal">({detalhe.palavras_chave.length} termos)</span>
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {detalhe.palavras_chave.map(kw => (
                      <span
                        key={kw.palavra}
                        className="px-2 py-1 rounded text-xs font-medium border"
                        style={{
                          background: kw.peso >= 90 ? '#EFF6FF' : kw.peso >= 70 ? '#F0FDF4' : '#F9FAFB',
                          borderColor: kw.peso >= 90 ? '#BFDBFE' : kw.peso >= 70 ? '#BBF7D0' : '#E5E7EB',
                          color: kw.peso >= 90 ? '#1D4ED8' : kw.peso >= 70 ? '#15803D' : '#4B5563'
                        }}
                        title={kw.contexto}
                      >
                        {kw.palavra}
                        <span className="ml-1 opacity-50 text-xs">{kw.peso}</span>
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-4 mt-2 text-xs text-gray-400">
                    <span className="flex items-center gap-1"><span className="w-3 h-3 bg-blue-100 border border-blue-200 rounded inline-block"></span> Alta relevância (90+)</span>
                    <span className="flex items-center gap-1"><span className="w-3 h-3 bg-green-100 border border-green-200 rounded inline-block"></span> Média (70+)</span>
                    <span className="flex items-center gap-1"><span className="w-3 h-3 bg-gray-100 border border-gray-200 rounded inline-block"></span> Geral</span>
                  </div>
                </div>
              )}

              {/* Aplicações */}
              {detalhe.aplicacoes?.length > 0 && (
                <div className="card p-4">
                  <h4 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    <Zap size={14} className="text-accent-500" /> Aplicações Práticas
                  </h4>
                  <div className="space-y-3">
                    {detalhe.aplicacoes.map((ap, i) => (
                      <div key={i} className="bg-gray-50 rounded-lg p-3 border border-gray-100">
                        <p className="text-xs font-bold mb-1" style={{ color: '#4D8DFF' }}>{ap.titulo}</p>
                        <p className="text-xs text-gray-700">{ap.descricao}</p>
                        {ap.exemplo_produto && (
                          <p className="text-xs text-gray-500 mt-1.5 flex items-center gap-1">
                            <Package size={11} /> Produtos: <span className="font-medium">{ap.exemplo_produto}</span>
                          </p>
                        )}
                        {ap.exemplo_atividade && (
                          <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1">
                            <Zap size={11} /> Atividades: <span className="font-medium">{ap.exemplo_atividade}</span>
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Argumentos */}
              {detalhe.argumentos?.length > 0 && (
                <div className="card p-4">
                  <h4 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    <MessageSquare size={14} className="text-green-600" /> Argumentos Comerciais
                  </h4>
                  <div className="space-y-3">
                    {detalhe.argumentos.map((arg, i) => (
                      <div key={i} className="bg-gray-50 rounded-lg p-3 border border-gray-100">
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className={`badge text-xs ${TIPO_ARGUMENTO[arg.tipo] || 'badge-gray'}`}>{arg.tipo}</span>
                          {arg.familia_nome && <span className="text-xs text-gray-500">{arg.familia_nome}</span>}
                          {arg.segmento_nome && <span className="text-xs text-gray-500">• {arg.segmento_nome}</span>}
                        </div>
                        <p className="text-xs text-gray-700 leading-relaxed">{arg.argumento}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Relações com outras NRs */}
              {detalhe.relacoes?.length > 0 && (
                <div className="card p-4">
                  <h4 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    <Link size={14} className="text-brand-600" /> NRs Relacionadas
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {detalhe.relacoes.map(r => (
                      <button
                        key={r.nr_relacionada}
                        onClick={() => setSelectedNR(r.nr_relacionada)}
                        className="flex items-center gap-2 px-3 py-2 hover:bg-white/5 border border-gray-200 rounded-lg text-left transition-all group"
                      >
                        <span className="text-sm font-bold" style={{ color: '#4D8DFF' }}>{r.nr_relacionada}</span>
                        <span className="text-xs text-gray-500 capitalize">{r.tipo_relacao}</span>
                        <ChevronRight size={12} className="text-gray-300 group-hover:text-brand-500" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Ver produtos desta NR */}
              <div className="flex gap-3">
                <button
                  onClick={() => navigate(`/mapa-nr`)}
                  className="btn-secondary"
                >
                  <Package size={15} /> Ver Produtos no Mapa NR
                </button>
                <button
                  onClick={() => navigate(`/busca-semantica?nr=${selectedNR}`)}
                  className="btn-primary"
                >
                  <Search size={15} /> Busca Semântica por {selectedNR}
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
