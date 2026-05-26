-- ============================================================
-- EPI System — Migration 002
-- Base de Conhecimento Regulatória: NRs 01–38
-- Extraída da apresentação oficial de SST
-- ============================================================

-- ── Contexto semântico de cada NR ────────────────────────────
CREATE TABLE IF NOT EXISTS nr_conhecimento (
  id SERIAL PRIMARY KEY,
  norma_id INTEGER REFERENCES normas_nr(id) ON DELETE CASCADE,
  codigo VARCHAR(20) NOT NULL,
  titulo_curto VARCHAR(150),
  objetivo TEXT,
  contexto_geral TEXT,
  quem_se_aplica TEXT,         -- setores, tamanho empresa, função
  obrigatoriedades TEXT,       -- o que a NR exige
  epi_obrigatorio BOOLEAN DEFAULT FALSE,
  ca_obrigatorio BOOLEAN DEFAULT FALSE,
  revogada BOOLEAN DEFAULT FALSE,
  grau_criticidade INTEGER DEFAULT 3, -- 1=baixo 2=médio 3=alto 4=crítico
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── Palavras-chave por NR com peso semântico ─────────────────
CREATE TABLE IF NOT EXISTS nr_palavras_chave (
  id SERIAL PRIMARY KEY,
  norma_id INTEGER REFERENCES normas_nr(id) ON DELETE CASCADE,
  palavra VARCHAR(100) NOT NULL,
  peso INTEGER DEFAULT 10,          -- 1–100 (maior = mais relevante)
  tipo VARCHAR(30) DEFAULT 'produto', -- produto | risco | atividade | setor
  contexto VARCHAR(200)
);

-- ── NR × Família de risco (com força do vínculo) ─────────────
CREATE TABLE IF NOT EXISTS nr_familias (
  id SERIAL PRIMARY KEY,
  norma_id INTEGER REFERENCES normas_nr(id) ON DELETE CASCADE,
  familia_id INTEGER REFERENCES familias_risco(id) ON DELETE CASCADE,
  forca INTEGER DEFAULT 80,   -- 1–100 (100 = familia principal da NR)
  UNIQUE(norma_id, familia_id)
);

-- ── NR × Risco (riscos que a NR mitiga) ──────────────────────
CREATE TABLE IF NOT EXISTS nr_riscos_mitigados (
  id SERIAL PRIMARY KEY,
  norma_id INTEGER REFERENCES normas_nr(id) ON DELETE CASCADE,
  risco_id INTEGER REFERENCES riscos(id) ON DELETE CASCADE,
  descricao_mitigacao TEXT,
  UNIQUE(norma_id, risco_id)
);

-- ── NR × Segmento de mercado ─────────────────────────────────
CREATE TABLE IF NOT EXISTS nr_segmentos_aplicacao (
  id SERIAL PRIMARY KEY,
  norma_id INTEGER REFERENCES normas_nr(id) ON DELETE CASCADE,
  segmento_id INTEGER REFERENCES segmentos(id) ON DELETE CASCADE,
  relevancia INTEGER DEFAULT 80, -- 1–100
  UNIQUE(norma_id, segmento_id)
);

-- ── Aplicações práticas por NR ───────────────────────────────
CREATE TABLE IF NOT EXISTS nr_aplicacoes (
  id SERIAL PRIMARY KEY,
  norma_id INTEGER REFERENCES normas_nr(id) ON DELETE CASCADE,
  titulo VARCHAR(200) NOT NULL,
  descricao TEXT,
  exemplo_produto TEXT,        -- ex: "Respirador PFF2"
  exemplo_atividade TEXT,      -- ex: "Jateamento de areia"
  ordem INTEGER DEFAULT 0
);

-- ── Templates de argumento comercial por NR ──────────────────
CREATE TABLE IF NOT EXISTS nr_argumentos (
  id SERIAL PRIMARY KEY,
  norma_id INTEGER REFERENCES normas_nr(id) ON DELETE CASCADE,
  familia_id INTEGER REFERENCES familias_risco(id),   -- opcional: argumento por família
  segmento_id INTEGER REFERENCES segmentos(id),        -- opcional: argumento por segmento
  argumento TEXT NOT NULL,
  tipo VARCHAR(30) DEFAULT 'geral', -- geral | tecnico | comercial | legal
  ordem INTEGER DEFAULT 0
);

-- ── Relações entre NRs (hierarquia / complementaridade) ──────
CREATE TABLE IF NOT EXISTS nr_relacoes (
  id SERIAL PRIMARY KEY,
  norma_origem_id INTEGER REFERENCES normas_nr(id),
  norma_destino_id INTEGER REFERENCES normas_nr(id),
  tipo_relacao VARCHAR(30), -- complementa | exige | sobrepoe | relacionada
  descricao TEXT,
  UNIQUE(norma_origem_id, norma_destino_id)
);

-- ── Índices ───────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_nr_palavras_norma ON nr_palavras_chave(norma_id);
CREATE INDEX IF NOT EXISTS idx_nr_palavras_palavra ON nr_palavras_chave USING gin(palavra gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_nr_familias_norma ON nr_familias(norma_id);
CREATE INDEX IF NOT EXISTS idx_nr_familias_familia ON nr_familias(familia_id);
CREATE INDEX IF NOT EXISTS idx_nr_segmentos_norma ON nr_segmentos_aplicacao(norma_id);
CREATE INDEX IF NOT EXISTS idx_nr_argumentos_norma ON nr_argumentos(norma_id);
CREATE INDEX IF NOT EXISTS idx_nr_aplicacoes_norma ON nr_aplicacoes(norma_id);

-- ============================================================
-- DADOS: BASE DE CONHECIMENTO COMPLETA DAS NRs
-- Fonte: Apresentação "NR's 01 à 38 - Conceito, aplicação e
--        atualizações para profissionais de SST"
-- ============================================================

-- ─────────────────────────────────────────────────────────────
-- nr_conhecimento
-- ─────────────────────────────────────────────────────────────
INSERT INTO nr_conhecimento
  (norma_id, codigo, titulo_curto, objetivo, contexto_geral, quem_se_aplica, obrigatoriedades, epi_obrigatorio, ca_obrigatorio, grau_criticidade)
SELECT n.id, n.codigo, v.titulo_curto, v.objetivo, v.contexto_geral, v.quem_se_aplica, v.obrigatoriedades, v.epi_obrigatorio, v.ca_obrigatorio, v.grau_criticidade
FROM normas_nr n
JOIN (VALUES
  ('NR-1',  'Disposições Gerais e GRO',
   'Estabelecer direitos e deveres de empregadores e trabalhadores em segurança do trabalho. Define o Gerenciamento de Riscos Ocupacionais (GRO) e o Programa de Gerenciamento de Riscos (PGR).',
   'Norma-mãe do sistema de SST. Todos os empregadores devem ter PGR documentado com inventário de riscos e plano de ação. Processo contínuo de identificação, avaliação e controle de riscos.',
   'Todos os empregadores e trabalhadores regidos pela CLT.',
   'Elaborar e manter atualizado o PGR; identificar, avaliar e controlar riscos; garantir participação dos trabalhadores.',
   FALSE, FALSE, 3),

  ('NR-3',  'Risco Grave e Iminente',
   'Estabelecer procedimentos para embargo ou interdição de estabelecimentos com risco grave e iminente de acidente.',
   'Auditores do trabalho podem embargar máquinas ou interditar setores quando há risco imediato de lesão grave ou fatal. O empregador tem responsabilidade de eliminar o risco antes da liberação.',
   'Todos os empregadores e locais de trabalho.',
   'Eliminação imediata do risco; comunicação à autoridade; não retornar ao trabalho até regularização.',
   FALSE, FALSE, 4),

  ('NR-4',  'SESMT',
   'Definir a composição obrigatória do Serviço Especializado em Engenharia de Segurança e em Medicina do Trabalho.',
   'Empresas com mais de 50 funcionários (dependendo do grau de risco) devem manter SESMT com Técnico de Segurança, Engenheiro de Segurança, Médico do Trabalho e Enfermeiro do Trabalho.',
   'Empresas com 50+ funcionários conforme grau de risco da atividade econômica.',
   'Manter equipe SESMT dimensionada conforme tabela; elaborar PPRA; realizar inspeções de segurança.',
   FALSE, FALSE, 3),

  ('NR-5',  'CIPA',
   'Regular a Comissão Interna de Prevenção de Acidentes, formada por representantes dos empregados e empregador.',
   'A CIPA identifica riscos, propõe medidas preventivas e realiza inspeções periódicas de segurança. Membros eleitos têm estabilidade de emprego. Mandato de 1 ano.',
   'Empresas com 20+ funcionários (varia por setor e grau de risco).',
   'Realizar eleição de cipeiros; documentar atas; realizar SIPAT anual; investigar acidentes.',
   FALSE, FALSE, 2),

  ('NR-6',  'EPI — Equipamento de Proteção Individual',
   'Estabelecer obrigatoriedade do fornecimento gratuito de EPIs adequados aos riscos. Todo EPI deve ter CA — Certificado de Aprovação emitido pelo Ministério do Trabalho.',
   'A NR-6 é a norma central para EPIs. O empregador deve fornecer, treinar, exigir uso e substituir EPIs quando necessário. O trabalhador deve usar corretamente e conservar. O CA é obrigatório e deve estar dentro da validade.',
   'Todos os empregadores onde há risco que não pode ser eliminado ou controlado por medidas coletivas.',
   'Fornecer EPI com CA válido; treinar trabalhadores; exigir uso; manter registro de fornecimento; substituir quando danificado.',
   TRUE, TRUE, 4),

  ('NR-7',  'PCMSO',
   'Estabelecer o Programa de Controle Médico de Saúde Ocupacional com exames admissionais, periódicos e demissionais.',
   'O PCMSO é elaborado pelo médico do trabalho com base nos riscos mapeados. Inclui exames admissionais, periódicos, de retorno ao trabalho e demissionais. Relatório anual obrigatório.',
   'Todos os empregadores e instituições que admitam trabalhadores como empregados.',
   'Elaborar PCMSO anualmente; realizar exames obrigatórios; emitir ASO; relatório anual.',
   FALSE, FALSE, 3),

  ('NR-9',  'Riscos Ambientais / PPRA',
   'Estabelecer a obrigação de identificar, avaliar e controlar riscos físicos, químicos e biológicos nos ambientes de trabalho.',
   'Engloba riscos físicos (ruído, vibrações, temperaturas extremas, pressões anormais, radiações), riscos químicos (poeiras, fumos, névoas, vapores, gases) e riscos biológicos (bactérias, vírus, fungos). Antes chamado de PPRA, integrado ao PGR pela NR-1.',
   'Todos os empregadores que possuam trabalhadores como empregados.',
   'Identificar e avaliar riscos ambientais; implementar medidas de controle; monitorar exposições; documentar.',
   TRUE, TRUE, 3),

  ('NR-10', 'Segurança em Eletricidade',
   'Garantir segurança dos trabalhadores que atuam em instalações elétricas e serviços com eletricidade.',
   'Abrange todas as fases: geração, transmissão, distribuição e consumo. Exige treinamento NR-10 obrigatório. Uso de EPIs específicos para proteção elétrica: luvas isolantes, calçado dielétrico, capacete classe B, detector de tensão.',
   'Todos que trabalham em instalações elétricas de qualquer tensão: eletricistas, técnicos, engenheiros.',
   'Treinamento NR-10 periódico; uso de EPIs dielétricos com CA; procedimentos de bloqueio (LOTO); sinalização.',
   TRUE, TRUE, 4),

  ('NR-11', 'Movimentação de Materiais',
   'Estabelecer requisitos para transporte, movimentação, armazenagem e manuseio seguro de materiais.',
   'Engloba empilhadeiras, guindastes, transportadores, empilhamento de materiais e movimentação manual. Limite de peso manual: 60 kg para homens e menor para mulheres. Operadores de empilhadeira devem ser habilitados.',
   'Empresas com atividades de movimentação e transporte de materiais e cargas.',
   'Habilitar operadores; manter equipamentos; sinalizar áreas; respeitar limites de peso.',
   TRUE, TRUE, 3),

  ('NR-12', 'Máquinas e Equipamentos',
   'Prevenir acidentes graves em máquinas e equipamentos industriais através de proteções e dispositivos de segurança.',
   'Uma das normas mais detalhadas. Exige proteções fixas e móveis em partes perigosas, paradas de emergência, procedimentos de bloqueio durante manutenção (LOTO), manuais em português. Toda máquina nova ou usada deve estar em conformidade.',
   'Fabricantes, importadores, vendedores e usuários de máquinas e equipamentos.',
   'Instalar proteções; implantar LOTO; treinar operadores; manter registros de manutenção; sinalizar.',
   TRUE, TRUE, 4),

  ('NR-13', 'Caldeiras e Vasos de Pressão',
   'Estabelecer requisitos para operação segura de caldeiras, vasos de pressão e tubulações.',
   'Exige inspeções periódicas por profissional habilitado (Inspetor de Equipamentos), registro de segurança, prontuário e plano de manutenção. Categorias de pressão definem intervalos de inspeção.',
   'Empresas que operam caldeiras, vasos de pressão, tubulações e recipientes de pressão.',
   'Manter registro de segurança; realizar inspeções; ter operador habilitado; plano de manutenção.',
   TRUE, TRUE, 4),

  ('NR-14', 'Fornos Industriais',
   'Estabelecer requisitos mínimos para proteção dos trabalhadores que operam fornos industriais.',
   'Fornos devem ter construção sólida e resistente ao fogo, ventilação adequada para gases e vapores, isolamento térmico eficiente, EPIs específicos e sinalização de segurança.',
   'Empresas com fornos industriais: siderurgia, cerâmica, vidro, fundição, panificação industrial.',
   'Fornecer EPIs térmicos; ventilação adequada; treinamento de operadores; manutenção preventiva.',
   TRUE, TRUE, 3),

  ('NR-15', 'Atividades e Operações Insalubres',
   'Definir as atividades insalubres e os limites de tolerância, garantindo adicional de insalubridade.',
   'Agentes físicos: ruído, calor, frio, vibrações, pressões hiperbáricas, radiações. Agentes químicos: substâncias absorvidas pelo organismo. Agentes biológicos: microrganismos patogênicos. Graus: mínimo (10%), médio (20%), máximo (40%) do salário mínimo.',
   'Trabalhadores expostos a agentes físicos, químicos ou biológicos acima dos limites de tolerância.',
   'Caracterizar insalubridade; pagar adicional; implementar controles; usar EPIs adequados com CA.',
   TRUE, TRUE, 4),

  ('NR-16', 'Atividades Perigosas',
   'Definir atividades perigosas com exposição a inflamáveis, explosivos, energia elétrica ou radiações ionizantes.',
   'Garante adicional de periculosidade de 30% sobre o salário-base. A eliminação do risco por medidas de proteção coletiva descaracteriza a periculosidade. Inclui vigilantes e motociclistas profissionais.',
   'Trabalhadores expostos a inflamáveis, explosivos, eletricidade, radiações ionizantes, vigilantes, motociclistas.',
   'Caracterizar periculosidade; pagar adicional; implementar medidas de proteção coletiva.',
   TRUE, TRUE, 4),

  ('NR-17', 'Ergonomia',
   'Adaptar condições de trabalho às características psicofisiológicas dos trabalhadores para máximo conforto e eficiência.',
   'Abrange mobiliário adaptado às características antropométricas, posturas que não causem fadiga, organização do trabalho que minimize esforços. Inclui trabalho em teleatendimento, digitação e postos informatizados.',
   'Todos os empregadores, com foco em trabalhos que exigem esforço físico, posturas inadequadas ou repetitividade.',
   'Adaptar postos de trabalho; limitar peso a ser levantado; garantir pausas; avaliação ergonômica.',
   FALSE, FALSE, 2),

  ('NR-18', 'Construção Civil',
   'Estabelecer diretrizes de segurança para atividades da construção civil (PCMAT).',
   'Exige o PCMAT (Programa de Condições e Meio Ambiente de Trabalho na Construção Civil). Áreas de vivência com instalações sanitárias, vestiários e refeitórios. Proteções coletivas obrigatórias: redes, guarda-corpos, rodapés.',
   'Construtoras, empreiteiras e toda empresa executando obra de construção civil.',
   'Elaborar PCMAT; instalar proteções coletivas; áreas de vivência; sinalização; CIPA de obra.',
   TRUE, TRUE, 4),

  ('NR-19', 'Explosivos',
   'Estabelecer regras rígidas para armazenagem, manuseio e transporte de materiais explosivos.',
   'Exige licenciamento pelo Exército Brasileiro. Depósitos com distâncias mínimas de segurança. Sinalização específica. Transporte regulamentado. Treinamento especializado obrigatório.',
   'Empresas de mineração, pedreiras, obras e construção que usam explosivos.',
   'Licenciamento; depósitos seguros; treinamento específico; transporte regulamentado.',
   TRUE, TRUE, 4),

  ('NR-20', 'Inflamáveis e Combustíveis',
   'Estabelecer requisitos para segurança e saúde no trabalho com inflamáveis e combustíveis.',
   'Classificação em classes I a IV conforme volume armazenado e risco. Capacitações específicas com carga horária definida. Requisitos para tanques, tubulações e válvulas. Plano de resposta a emergências.',
   'Postos de combustível, refinarias, empresas que armazenam ou manuseiam inflamáveis.',
   'Capacitação por classe; instalações adequadas; plano de emergência; EPIs anti-estática.',
   TRUE, TRUE, 4),

  ('NR-21', 'Trabalho a Céu Aberto',
   'Estabelecer medidas de proteção para trabalhadores expostos a condições climáticas adversas.',
   'Inclui abrigos contra intempéries, proteção contra insolação, radiação UV, água potável, EPIs para condições climáticas e proteção contra animais peçonhentos. Afeta trabalhadores rurais, construção civil e manutenção.',
   'Trabalhadores rurais, construção civil, mineração, manutenção de redes, agricultura.',
   'Fornecer abrigos; proteção UV; água potável; EPIs climáticos; proteção contra animais.',
   TRUE, TRUE, 2),

  ('NR-22', 'Mineração',
   'Estabelecer requisitos de segurança para atividades de mineração subterrânea e a céu aberto.',
   'Minas subterrâneas: ventilação, sustentação e vias de acesso. Lavras a céu aberto: estabilidade de taludes, drenagem e sinalização. Monitoramento de gases, poeiras e estabilidade geológica.',
   'Empresas de mineração, extração mineral, pedreiras e garimpos.',
   'Ventilação; sustentação; controle de gases e poeiras; treinamento; EPIs específicos.',
   TRUE, TRUE, 4),

  ('NR-23', 'Proteção Contra Incêndios',
   'Estabelecer medidas de prevenção e combate a incêndios nos locais de trabalho.',
   'Extintores adequados ao tipo de fogo em quantidade suficiente. Sistemas de alarme e detecção. Treinamento de brigada de emergência. Deve ser aplicada em conjunto com normas do Corpo de Bombeiros local.',
   'Todos os estabelecimentos de trabalho.',
   'Extintores adequados; brigada treinada; plano de evacuação; sinalização de emergência.',
   TRUE, FALSE, 3),

  ('NR-24', 'Conforto nos Locais de Trabalho',
   'Estabelecer condições mínimas de conforto sanitário e social para trabalhadores.',
   'Instalações sanitárias adequadas e separadas por sexo. Refeitórios limpos e ventilados. Alojamentos com condições de habitabilidade. Cozinhas quando há preparo de alimentos.',
   'Todos os empregadores, especialmente obras, indústrias e atividades rurais.',
   'Banheiros por sexo; refeitório; bebedouros; vestiários; local para guarda de pertences.',
   FALSE, FALSE, 1),

  ('NR-25', 'Resíduos Industriais',
   'Estabelecer diretrizes para tratamento e destinação de resíduos industriais gerados nos locais de trabalho.',
   'Classificação por grau de risco. Armazenamento temporário seguro. Transporte em embalagens específicas. Tratamento antes da disposição final. Documentação e rastreabilidade obrigatórias.',
   'Empresas que geram resíduos industriais: químicas, metalmecânicas, hospitais, laboratórios.',
   'Classificar resíduos; PGRS; armazenamento correto; destinação licenciada; EPIs no manuseio.',
   TRUE, TRUE, 3),

  ('NR-26', 'Sinalização de Segurança',
   'Estabelecer o sistema de cores e sinalizações para segurança nos locais de trabalho.',
   'Amarelo: alerta, cuidado, áreas e materiais com potencial risco. Azul: obrigação, ações de segurança, uso obrigatório de EPIs. Verde: segurança, rotas de fuga, equipamentos de socorro. Vermelho: proibição, combate a incêndio, alarmes.',
   'Todos os estabelecimentos de trabalho.',
   'Sinalizar máquinas; demarcar áreas; indicar rotas de fuga; sinalizar uso obrigatório de EPI.',
   FALSE, FALSE, 2),

  ('NR-29', 'Trabalho Portuário',
   'Estabelecer diretrizes de segurança para trabalhadores em operações portuárias.',
   'Trabalho em altura em bordos de navios, movimentação de cargas pesadas, operação de guindastes e empilhadeiras, transporte de produtos perigosos, trabalho em espaços confinados (porões). SESSTP obrigatório.',
   'Trabalhadores portuários: estivadores, conferentes, vigias, operadores de guindaste.',
   'SESSTP; treinamentos específicos; EPIs para cada operação; procedimentos de emergência.',
   TRUE, TRUE, 4),

  ('NR-30', 'Aquaviários',
   'Estabelecer requisitos de segurança para trabalhadores em embarcações e plataformas marítimas.',
   'Requisitos para navios, barcos e plataformas. Planos de contingência e equipamentos de salvamento. Atendimento médico a bordo, medicamentos e evacuação em casos graves.',
   'Aquaviários: marinheiros, pescadores, trabalhadores em embarcações.',
   'Equipamentos de salvatagem; plano de abandono; atendimento médico; EPIs náuticos.',
   TRUE, TRUE, 3),

  ('NR-31', 'Agricultura e Agronegócio',
   'Estabelecer diretrizes para segurança e saúde no trabalho rural.',
   'Manuseio seguro de agrotóxicos e fertilizantes. Segurança no uso de maquinário agrícola. Proteção em atividades florestais. Instalações rurais adequadas. Capacitação contra acidentes com animais peçonhentos.',
   'Empregadores rurais, empresas agrícolas, agroindústrias, cooperativas rurais.',
   'EPI para agrotóxicos; treinamento em maquinário; proteção contra animais; alojamentos rurais.',
   TRUE, TRUE, 3),

  ('NR-32', 'Saúde',
   'Estabelecer requisitos de segurança para trabalhadores em serviços de saúde, com foco em riscos biológicos.',
   'Foco em riscos biológicos: contato com agentes infecciosos, sangue, secreções. Inclui hospitais, clínicas, laboratórios, farmácias, hemocentros e serviços de remoção de cadáveres.',
   'Hospitais, clínicas, laboratórios, farmácias, hemocentros, funerárias.',
   'EPIs de proteção biológica; vacinação; protocolos de exposição; descarte correto de perfurocortantes.',
   TRUE, TRUE, 4),

  ('NR-33', 'Espaços Confinados',
   'Estabelecer requisitos para trabalho em espaços não projetados para ocupação humana contínua.',
   'Espaços com aberturas limitadas, ventilação deficiente e atmosfera potencialmente perigosa: tanques, silos, reatores, fossas, galerias. Exige permissão de trabalho (PT), vigia capacitado, resgate planejado e monitoramento atmosférico.',
   'Empresas que realizam trabalho em tanques, silos, reatores, galerias, fossas e espaços similares.',
   'Permissão de trabalho; vigia; detector de gases; treinamento; plano de resgate; EPIs específicos.',
   TRUE, TRUE, 4),

  ('NR-34', 'Naval',
   'Estabelecer condições de segurança para atividades de construção e reparação naval.',
   'Abrange estaleiros e empresas de construção, reparação e desmonte naval. Inclui trabalho em altura, espaços confinados (porões de navios), galvanoplastia, soldagem e trabalho em superfícies aquáticas.',
   'Estaleiros, estaleiros de reparação naval, diques secos e molhados.',
   'EPIs para cada operação; trabalho em espaços confinados; proteção contra queda; soldagem segura.',
   TRUE, TRUE, 4),

  ('NR-35', 'Trabalho em Altura',
   'Estabelecer requisitos para trabalho em altura — qualquer atividade acima de 2 metros do nível inferior.',
   'Obrigatório para qualquer atividade acima de 2 metros. Exige sistema de proteção contra quedas (SPIQ): cinto/cinturão paraquedista, talabarte, trava-quedas, linha de vida, ancoragem. Treinamento periódico obrigatório. Permissão de trabalho para alturas críticas.',
   'Todos os empregadores que executam atividades a mais de 2 metros de altura.',
   'SPIQ completo com CA; treinamento periódico; permissão de trabalho; plano de resgate.',
   TRUE, TRUE, 4),

  ('NR-36', 'Carnes e Derivados',
   'Estabelecer requisitos de segurança para trabalhadores em abatedouros e frigoríficos.',
   'Proteção contra riscos de corte (facas, serras), ambiente frio (temperatura baixa), ergonomia (movimentos repetitivos) e riscos biológicos (contato com animais e sangue).',
   'Abatedouros, frigoríficos, processadores de carnes, aves, pescados.',
   'EPIs de corte; proteção contra frio; pausa térmicas; ergonomia; proteção biológica.',
   TRUE, TRUE, 3),

  ('NR-37', 'Plataformas de Petróleo',
   'Estabelecer requisitos para segurança e saúde no trabalho em plataformas offshore.',
   'Gerenciamento de riscos específicos de plataforma: explosão, incêndio, queda ao mar, work at height. Planos de resposta a emergências e evacuação em alto mar. Equipamentos de proteção especializados.',
   'Trabalhadores em plataformas offshore de petróleo e gás.',
   'Plano de emergência; equipamentos de abandono; EPIs específicos; treinamento de sobrevivência.',
   TRUE, TRUE, 4),

  ('NR-38', 'Limpeza Urbana e Resíduos Sólidos',
   'Norma mais recente (2023). Estabelecer requisitos para trabalhadores de limpeza urbana e coleta de resíduos.',
   'Proteção para coletores de lixo, varrição, capina e roçagem. Segurança em aterros sanitários. Transporte e manuseio de resíduos. EPIs específicos para cada função.',
   'Empresas de limpeza urbana, coleta de lixo, aterros sanitários, varrição e capina.',
   'EPIs específicos; proteção contra perfurocortantes; calçado de segurança; vestimenta de alta visibilidade.',
   TRUE, TRUE, 3)
) AS v(codigo, titulo_curto, objetivo, contexto_geral, quem_se_aplica, obrigatoriedades, epi_obrigatorio, ca_obrigatorio, grau_criticidade)
ON n.codigo = v.codigo
ON CONFLICT DO NOTHING;

-- ─────────────────────────────────────────────────────────────
-- nr_palavras_chave — banco semântico completo
-- ─────────────────────────────────────────────────────────────
INSERT INTO nr_palavras_chave (norma_id, palavra, peso, tipo, contexto)
SELECT n.id, v.palavra, v.peso, v.tipo, v.contexto
FROM normas_nr n
JOIN (VALUES
  -- NR-6 (EPI geral)
  ('NR-6','EPI',100,'produto','Qualquer equipamento de proteção individual'),
  ('NR-6','CA',100,'produto','Certificado de Aprovação do MTE'),
  ('NR-6','CERTIFICADO DE APROVAÇÃO',100,'produto','Documento oficial do EPI'),
  ('NR-6','PROTEÇÃO INDIVIDUAL',90,'produto','Proteção de trabalhador individual'),

  -- NR-6 × Respiratória
  ('NR-6','PFF1',100,'produto','Peça filtrante para partículas grau 1'),
  ('NR-6','PFF2',100,'produto','Peça filtrante para partículas grau 2 - mais comum'),
  ('NR-6','PFF3',100,'produto','Peça filtrante para partículas grau 3 - alta eficiência'),
  ('NR-6','RESPIRADOR',100,'produto','Aparelho de proteção respiratória'),
  ('NR-6','SEMIMASCARA',95,'produto','Peça semifacial filtrante'),
  ('NR-6','MASCARA RESPIRATÓRIA',95,'produto','Proteção completa de vias aéreas'),
  ('NR-6','FILTRO RESPIRATÓRIO',95,'produto','Cartucho ou filtro para respirador'),
  ('NR-6','CARTUCHO FILTRO',90,'produto','Cartucho para respirador reutilizável'),
  ('NR-6','FILTRO HEPA',90,'produto','Alta eficiência para partículas'),
  ('NR-6','FILTRO P100',90,'produto','Filtro de alta eficiência NIOSH'),
  ('NR-6','FILTRO QUÍMICO',90,'produto','Proteção contra gases e vapores'),
  ('NR-6','FILTRO ORGÂNICO',85,'produto','Proteção contra vapores orgânicos'),
  ('NR-6','FILTRO COMBINADO',85,'produto','Partículas + gases'),
  ('NR-6','PEÇA FACIAL',80,'produto','Peça facial inteira ou parcial'),
  ('NR-6','CAPUZ DE PROTEÇÃO',75,'produto','Proteção de cabeça e pescoço'),
  ('NR-6','MASCARA DE SOLDA',85,'produto','Proteção facial para soldagem'),

  -- NR-6 × Mãos
  ('NR-6','LUVA',100,'produto','Proteção das mãos e punhos'),
  ('NR-6','LUVAS',100,'produto','Par de luvas de proteção'),
  ('NR-6','MANGOTE',90,'produto','Proteção do antebraço'),
  ('NR-6','LUVA NITRILICA',95,'produto','Proteção contra químicos'),
  ('NR-6','LUVA LATEX',90,'produto','Descartável ou uso geral'),
  ('NR-6','LUVA VINIL',85,'produto','Descartável leve'),
  ('NR-6','LUVA NEOPRENE',90,'produto','Química pesada'),
  ('NR-6','LUVA ANTI-CORTE',90,'produto','Proteção contra cortes e lacerações'),
  ('NR-6','LUVA ANTICORTE',90,'produto','Proteção contra cortes'),
  ('NR-6','LUVA MALHA DE AÇO',95,'produto','Proteção máxima contra cortes'),
  ('NR-6','LUVA ANTI-IMPACTO',90,'produto','Absorção de impacto nas mãos'),
  ('NR-6','LUVA ANTIIMPACTO',90,'produto','Absorção de impacto'),
  ('NR-6','LUVA SOLDADOR',90,'produto','Proteção para soldagem'),
  ('NR-6','LUVA VAQUETA',85,'produto','Couro para calor e abrasão'),
  ('NR-6','LUVA RASPADA',80,'produto','Couro para uso geral'),
  ('NR-6','LUVA RASPA',80,'produto','Couro bovino para trabalho geral'),
  ('NR-6','LUVA CROMO',80,'produto','Couro cromado resistente'),
  ('NR-6','LUVA PVC',85,'produto','Proteção química e manuseio'),
  ('NR-6','MANICOTE',85,'produto','Proteção braço/antebraço'),

  -- NR-6 × Visual/Facial
  ('NR-6','ÓCULOS',100,'produto','Proteção ocular'),
  ('NR-6','OCULOS',100,'produto','Proteção ocular'),
  ('NR-6','FACE SHIELD',95,'produto','Proteção facial completa'),
  ('NR-6','PROTETOR FACIAL',95,'produto','Escudo de proteção facial'),
  ('NR-6','VISEIRA',90,'produto','Proteção facial em viseira'),
  ('NR-6','ESCUDO FACIAL',90,'produto','Proteção total do rosto'),
  ('NR-6','LENTE DE PROTEÇÃO',85,'produto','Lente para óculos de segurança'),
  ('NR-6','ÓCULOS AMPLA VISÃO',95,'produto','Proteção total com vedação'),
  ('NR-6','OCULOS AMPLA VISAO',95,'produto','Óculos com vedação total'),
  ('NR-6','SOBREPOSTO',80,'produto','Óculos que sobrepõe aos de grau'),

  -- NR-6 × Auditiva
  ('NR-6','PROTETOR AUDITIVO',100,'produto','Proteção da audição'),
  ('NR-6','ABAFADOR',95,'produto','Protetor tipo concha'),
  ('NR-6','CONCHA AUDITIVA',95,'produto','Protetor tipo concha'),
  ('NR-6','PLUG AUDITIVO',90,'produto','Protetor tipo inserção'),
  ('NR-6','EARPLUG',90,'produto','Protetor auricular de inserção'),
  ('NR-6','EARMUFF',90,'produto','Protetor auricular tipo concha'),
  ('NR-6','ESPUMA AUDITIVA',85,'produto','Plug descartável de espuma'),
  ('NR-6','PROTEÇÃO AUDITIVA',95,'produto','Sistema de proteção auditiva'),

  -- NR-6 × Cabeça
  ('NR-6','CAPACETE',100,'produto','Proteção craniana'),
  ('NR-6','CAPUZ',85,'produto','Proteção de cabeça e pescoço'),
  ('NR-6','TOUCA',80,'produto','Proteção da cabeça'),
  ('NR-6','BALACLAVA',80,'produto','Proteção da cabeça e face'),
  ('NR-6','JUGULAR',70,'produto','Acessório de fixação do capacete'),
  ('NR-6','CARNEIRA',70,'produto','Interior do capacete'),

  -- NR-6 × Pés/Pernas
  ('NR-6','BOTINA',100,'produto','Calçado de segurança coturno'),
  ('NR-6','BOTA',95,'produto','Calçado de cano alto'),
  ('NR-6','SAPATO SEGURANÇA',90,'produto','Calçado de segurança sem cano'),
  ('NR-6','CALÇADO SEGURANÇA',90,'produto','EPI para pés'),
  ('NR-6','CALCADO SEGURANCA',90,'produto','EPI para pés'),
  ('NR-6','POLAINA',85,'produto','Proteção da perna'),
  ('NR-6','PERNEIRA',85,'produto','Proteção da perna e canela'),
  ('NR-6','BIQUEIRA',80,'produto','Biqueira metálica ou composite'),

  -- NR-6 × Corpo/Tronco
  ('NR-6','AVENTAL',90,'produto','Proteção do tronco'),
  ('NR-6','MACACÃO',85,'produto','Vestimenta de corpo inteiro'),
  ('NR-6','MACACAO',85,'produto','Macacão de proteção'),
  ('NR-6','JALECO',80,'produto','Proteção do tronco e braços'),
  ('NR-6','VESTIMENTA',80,'produto','Roupa de proteção'),
  ('NR-6','CALÇA',70,'produto','Calça de proteção'),
  ('NR-6','CAMISA',70,'produto','Camisa de proteção'),
  ('NR-6','BRIM',70,'produto','Tecido robusto para EPI'),
  ('NR-6','IMPERMEÁVEL',85,'produto','Proteção contra umidade'),
  ('NR-6','IMPERMEAVEL',85,'produto','Proteção contra chuva'),
  ('NR-6','CAPA CHUVA',80,'produto','Proteção contra precipitação'),
  ('NR-6','COLETE',75,'produto','Colete de proteção'),

  -- NR-10 (Eletricidade)
  ('NR-10','LUVA BORRACHA',100,'produto','Luva isolante para eletricidade'),
  ('NR-10','LUVA ISOLANTE',100,'produto','Isolamento elétrico para mãos'),
  ('NR-10','LUVA DIELÉTRICA',100,'produto','Proteção contra choque elétrico'),
  ('NR-10','CALÇADO DIELÉTRICO',100,'produto','Calçado isolante elétrico'),
  ('NR-10','BOTINA DIELÉTRICA',100,'produto','Bota isolante para elétrica'),
  ('NR-10','TAPETE DIELÉTRICO',95,'produto','Isolamento no piso'),
  ('NR-10','DETECTOR TENSÃO',95,'produto','Detector de presença de tensão'),
  ('NR-10','DETECTOR DE TENSÃO',95,'produto','Verificador de tensão'),
  ('NR-10','BASTÃO',85,'produto','Bastão de manobra ou teste'),
  ('NR-10','ATERRAMENTO',85,'produto','Equipamento de aterramento temporário'),
  ('NR-10','MANGA ISOLANTE',90,'produto','Proteção do braço contra choque'),
  ('NR-10','MANGA PROTETORA ELÉTRICA',90,'produto','Manga isolante para eletricistas'),
  ('NR-10','ARCO ELÉTRICO',90,'risco','Risco de arco elétrico - proteção especial'),
  ('NR-10','CLASSE 00',85,'produto','Luva isolante até 500V'),
  ('NR-10','CLASSE 0',85,'produto','Luva isolante até 1000V'),
  ('NR-10','CLASSE 1',85,'produto','Luva isolante até 7500V'),
  ('NR-10','CLASSE 2',85,'produto','Luva isolante até 17000V'),
  ('NR-10','CLASSE 3',85,'produto','Luva isolante até 26500V'),
  ('NR-10','CLASSE 4',85,'produto','Luva isolante até 36000V'),
  ('NR-10','ELETRICIDADE',80,'risco','Risco elétrico geral'),
  ('NR-10','ELÉTRICO',80,'risco','Relacionado à eletricidade'),
  ('NR-10','ELETRICO',80,'risco','Relacionado à eletricidade'),
  ('NR-10','DIELÉTRICO',85,'produto','Material isolante elétrico'),
  ('NR-10','DIELETRICO',85,'produto','Isolante elétrico'),
  ('NR-10','ISOLANTE',80,'produto','Material com propriedade isolante'),

  -- NR-35 (Altura)
  ('NR-35','TALABARTE',100,'produto','Talabarte de posicionamento ou retenção'),
  ('NR-35','TRAVA-QUEDAS',100,'produto','Dispositivo retrátil trava-quedas'),
  ('NR-35','TRAVAQUEDAS',100,'produto','Trava-quedas retrátil'),
  ('NR-35','TRAVA QUEDAS',100,'produto','Dispositivo anti-queda'),
  ('NR-35','CINTURÃO',100,'produto','Cinturão de segurança para altura'),
  ('NR-35','CINTURAO',100,'produto','Cinturão paraquedista'),
  ('NR-35','PARAQUEDISTA',95,'produto','Cinto paraquedista para altura'),
  ('NR-35','LINHA DE VIDA',95,'produto','Sistema de linha de vida horizontal/vertical'),
  ('NR-35','ANCORAGEM',90,'produto','Ponto de ancoragem para linha de vida'),
  ('NR-35','MOSQUETÃO',85,'produto','Conector de fixação'),
  ('NR-35','MOSQUETAO',85,'produto','Conector metálico'),
  ('NR-35','ABSORVEDOR ENERGIA',90,'produto','Absorvedor de impacto de queda'),
  ('NR-35','DESCENSOR',85,'produto','Dispositivo de descida controlada'),
  ('NR-35','ASCENSOR',85,'produto','Dispositivo de subida'),
  ('NR-35','BLOQUEADOR',85,'produto','Bloqueador de corda'),
  ('NR-35','CORDA',80,'produto','Corda de segurança'),
  ('NR-35','TRABALHO EM ALTURA',90,'atividade','Qualquer atividade acima de 2m'),
  ('NR-35','ALTURA',80,'atividade','Risco de queda em altura'),
  ('NR-35','QUEDA',80,'risco','Risco de queda'),
  ('NR-35','ARGOLA',75,'produto','Argola de ancoragem'),
  ('NR-35','PROTEÇÃO QUEDA',90,'produto','Sistema de proteção contra queda'),
  ('NR-35','SPIQ',85,'produto','Sistema de Proteção Individual contra Quedas'),

  -- NR-15 (Insalubridade)
  ('NR-15','INSALUBRIDADE',90,'risco','Exposição a agentes insalubres'),
  ('NR-15','RUÍDO',85,'risco','Exposição a níveis de ruído acima do limite'),
  ('NR-15','POEIRA',85,'risco','Poeiras minerais e orgânicas'),
  ('NR-15','VIBRAÇÃO',80,'risco','Exposição a vibração de mãos/braços ou corpo'),
  ('NR-15','CALOR',80,'risco','Exposição a altas temperaturas'),
  ('NR-15','FRIO',75,'risco','Exposição a baixas temperaturas'),
  ('NR-15','RADIAÇÃO',75,'risco','Radiação ionizante ou não-ionizante'),
  ('NR-15','NÉVOA',75,'risco','Névoas de óleos ou solventes'),
  ('NR-15','GÁS',80,'risco','Exposição a gases tóxicos'),
  ('NR-15','GAS',80,'risco','Gases no ambiente de trabalho'),
  ('NR-15','VAPOR',80,'risco','Vapores de solventes e químicos'),
  ('NR-15','FUMO',80,'risco','Fumos metálicos na soldagem'),
  ('NR-15','AGENTE BIOLÓGICO',80,'risco','Exposição a agentes biológicos'),
  ('NR-15','BIOLOGICO',75,'risco','Risco biológico'),

  -- NR-26 (Sinalização)
  ('NR-26','COLETE REFLETIVO',100,'produto','Colete de alta visibilidade'),
  ('NR-26','COLETE SINALIZADOR',100,'produto','Colete de sinalização'),
  ('NR-26','REFLETIVO',90,'produto','Material refletivo para visibilidade'),
  ('NR-26','ALTA VISIBILIDADE',90,'produto','Alta visibilidade diurna e noturna'),
  ('NR-26','FITA REFLETIVA',85,'produto','Fita de sinalização refletiva'),
  ('NR-26','SINALIZAÇÃO',80,'produto','Equipamento de sinalização'),
  ('NR-26','CONE',80,'produto','Cone de sinalização'),
  ('NR-26','PLACA SEGURANÇA',80,'produto','Placa de sinalização de segurança'),

  -- NR-18 (Construção Civil)
  ('NR-18','CONSTRUÇÃO CIVIL',90,'setor','Atividade de construção civil'),
  ('NR-18','CONSTRUCAO CIVIL',90,'setor','Atividade de construção civil'),
  ('NR-18','OBRA',85,'atividade','Obra de construção civil'),
  ('NR-18','PCMAT',85,'atividade','Programa de Condições da Construção Civil'),
  ('NR-18','ANDAIME',90,'produto','Andaime para trabalho em altura na construção'),
  ('NR-18','GUARDA-CORPO',85,'produto','Proteção coletiva contra queda'),
  ('NR-18','RODAPÉ',80,'produto','Rodapé de segurança'),
  ('NR-18','REDE DE PROTEÇÃO',85,'produto','Rede para proteção coletiva'),

  -- NR-33 (Espaços Confinados)
  ('NR-33','ESPAÇO CONFINADO',100,'atividade','Trabalho em espaço confinado'),
  ('NR-33','ESPACO CONFINADO',100,'atividade','Tanques, silos, galerias'),
  ('NR-33','PERMISSÃO DE TRABALHO',90,'atividade','PT obrigatória para espaço confinado'),
  ('NR-33','DETECTOR GÁS',95,'produto','Detector de atmosfera perigosa'),
  ('NR-33','DETECTOR DE GÁS',95,'produto','Monitor de atmosfera'),
  ('NR-33','MONITOR GÁS',90,'produto','Monitoramento contínuo de gases'),
  ('NR-33','VENTILADOR EXAUSTOR',85,'produto','Ventilação forçada de espaço confinado'),
  ('NR-33','TRÍPODE',85,'produto','Sistema de içamento para resgate'),
  ('NR-33','SILO',75,'atividade','Trabalho em silo'),
  ('NR-33','TANQUE',70,'atividade','Trabalho em tanque'),
  ('NR-33','GALERIA',70,'atividade','Trabalho em galeria'),

  -- NR-32 (Saúde)
  ('NR-32','BIOLÓGICO',90,'risco','Risco biológico em saúde'),
  ('NR-32','HOSPITALAR',85,'setor','Setor hospitalar'),
  ('NR-32','PERFUROCORTANTE',90,'risco','Risco de corte com objeto contaminado'),
  ('NR-32','AGULHA',80,'produto','Agulha descartável'),
  ('NR-32','LUVA PROCEDIMENTO',95,'produto','Luva para procedimentos médicos'),
  ('NR-32','LUVA CIRÚRGICA',95,'produto','Luva estéril cirúrgica'),
  ('NR-32','LUVA CIRURGICA',95,'produto','Luva cirúrgica estéril'),
  ('NR-32','JALECO HOSPITALAR',90,'produto','Jaleco para área hospitalar'),
  ('NR-32','AVENTAL DESCARTÁVEL',85,'produto','Avental para procedimentos'),
  ('NR-32','AVENTAL DESCARTAVEL',85,'produto','Proteção hospitalar'),
  ('NR-32','ÓCULOS DE PROTEÇÃO BIOLÓGICA',90,'produto','Proteção contra respingos biológicos'),

  -- NR-20 (Inflamáveis)
  ('NR-20','INFLAMÁVEL',90,'risco','Risco de inflamabilidade'),
  ('NR-20','INFLAMAVEL',90,'risco','Material com ponto de fulgor baixo'),
  ('NR-20','ANTIESTÁTICO',90,'produto','Proteção contra descarga eletrostática'),
  ('NR-20','ANTIESTÀTICO',90,'produto','Proteção antiestática'),
  ('NR-20','ANTIESTATICO',90,'produto','Antiestático'),
  ('NR-20','COMBUSTÍVEL',80,'risco','Líquido combustível'),
  ('NR-20','COMBUSTIVEL',80,'risco','Combustível líquido'),
  ('NR-20','ATEX',90,'produto','Equipamento em atmosferas explosivas'),
  ('NR-20','ZONA CLASSIFICADA',80,'atividade','Área com atmosfera explosiva'),

  -- NR-22 (Mineração)
  ('NR-22','MINERAÇÃO',90,'setor','Atividade de mineração'),
  ('NR-22','MINERACAO',90,'setor','Extração mineral'),
  ('NR-22','POEIRA MINERAL',90,'risco','Silicose e pneumoconiose'),
  ('NR-22','SÍLICA',90,'risco','Poeira de sílica livre - silicose'),
  ('NR-22','SILICA',90,'risco','Poeira de sílica cristalina'),
  ('NR-22','MINERIO',80,'produto','Minério e extração'),
  ('NR-22','BRITAGEM',80,'atividade','Britagem de rochas'),

  -- NR-31 (Agricultura)
  ('NR-31','AGROTÓXICO',100,'produto','EPI para aplicação de agrotóxico'),
  ('NR-31','AGROTOXICO',100,'produto','Proteção contra agrotóxico'),
  ('NR-31','HERBICIDA',90,'produto','Proteção para aplicação de herbicida'),
  ('NR-31','PESTICIDA',90,'produto','Proteção para pesticidas'),
  ('NR-31','RURAL',80,'setor','Atividade rural e agrícola'),
  ('NR-31','AGRICULTURA',80,'setor','Setor agrícola'),
  ('NR-31','PLANTIO',70,'atividade','Atividade de plantio'),
  ('NR-31','COLHEITA',70,'atividade','Atividade de colheita'),

  -- NR-9 (Químico geral)
  ('NR-9','QUÍMICO',85,'risco','Agente químico ocupacional'),
  ('NR-9','QUIMICO',85,'risco','Risco químico geral'),
  ('NR-9','SOLVENTE',85,'risco','Exposição a solventes'),
  ('NR-9','ÁCIDO',85,'risco','Trabalho com ácidos'),
  ('NR-9','ACIDO',85,'risco','Ácido corrosivo'),
  ('NR-9','CORROSIVO',80,'risco','Produto corrosivo'),
  ('NR-9','TOXICIDADE',75,'risco','Produto tóxico'),
  ('NR-9','NÉVOA DE ÓLEO',80,'risco','Névoas de óleos solúveis'),
  ('NR-9','FUMO METÁLICO',80,'risco','Fumo de soldagem e fundição'),
  ('NR-9','FUMO METALICO',80,'risco','Fumos metálicos')

) AS v(codigo, palavra, peso, tipo, contexto)
ON n.codigo = v.codigo
ON CONFLICT DO NOTHING;

-- ─────────────────────────────────────────────────────────────
-- nr_familias — vínculo NR × família de risco
-- ─────────────────────────────────────────────────────────────
INSERT INTO nr_familias (norma_id, familia_id, forca)
SELECT n.id, f.id, v.forca
FROM normas_nr n
JOIN (VALUES
  ('NR-6',  'respiratoria',   100),
  ('NR-6',  'maos',           100),
  ('NR-6',  'visual_facial',  100),
  ('NR-6',  'auditiva',       100),
  ('NR-6',  'cabeca',         100),
  ('NR-6',  'pes_pernas',     100),
  ('NR-6',  'corpo_tronco',   100),
  ('NR-6',  'soldagem',        90),
  ('NR-6',  'sinalizacao',     80),
  ('NR-10', 'eletrica',       100),
  ('NR-10', 'maos',            90),
  ('NR-10', 'cabeca',          80),
  ('NR-15', 'respiratoria',   100),
  ('NR-15', 'auditiva',        95),
  ('NR-15', 'corpo_tronco',    80),
  ('NR-15', 'pes_pernas',      70),
  ('NR-35', 'altura',         100),
  ('NR-18', 'altura',          95),
  ('NR-18', 'cabeca',          90),
  ('NR-18', 'pes_pernas',      85),
  ('NR-18', 'visual_facial',   80),
  ('NR-33', 'respiratoria',   100),
  ('NR-33', 'eletrica',        80),
  ('NR-32', 'maos',            95),
  ('NR-32', 'corpo_tronco',    90),
  ('NR-32', 'visual_facial',   85),
  ('NR-32', 'respiratoria',    85),
  ('NR-9',  'respiratoria',    95),
  ('NR-9',  'quimica',        100),
  ('NR-9',  'corpo_tronco',    85),
  ('NR-20', 'quimica',         90),
  ('NR-20', 'eletrica',        70),
  ('NR-26', 'sinalizacao',    100),
  ('NR-22', 'respiratoria',   100),
  ('NR-31', 'quimica',         95),
  ('NR-31', 'respiratoria',    90),
  ('NR-31', 'maos',            85),
  ('NR-36', 'maos',           100),
  ('NR-36', 'corpo_tronco',    90),
  ('NR-34', 'soldagem',        95),
  ('NR-34', 'altura',          90)
) AS v(nr_codigo, familia_codigo, forca) ON n.codigo = v.nr_codigo
JOIN familias_risco f ON f.codigo = v.familia_codigo
ON CONFLICT (norma_id, familia_id) DO UPDATE SET forca = EXCLUDED.forca;

-- ─────────────────────────────────────────────────────────────
-- nr_segmentos_aplicacao — NR × segmento de mercado
-- ─────────────────────────────────────────────────────────────
INSERT INTO nr_segmentos_aplicacao (norma_id, segmento_id, relevancia)
SELECT n.id, s.id, v.relevancia
FROM normas_nr n
JOIN (VALUES
  ('NR-6',  'industria',        100),
  ('NR-6',  'construcao',       100),
  ('NR-6',  'petroleo_gas',     100),
  ('NR-6',  'mineracao',        100),
  ('NR-6',  'saude',             95),
  ('NR-6',  'alimentos',         90),
  ('NR-6',  'quimico',           95),
  ('NR-6',  'agricultura',       90),
  ('NR-6',  'metal_mecanico',    95),
  ('NR-6',  'logistica',         85),
  ('NR-6',  'automotivo',        90),
  ('NR-10', 'eletrico',         100),
  ('NR-10', 'industria',         90),
  ('NR-10', 'construcao',        90),
  ('NR-10', 'petroleo_gas',      85),
  ('NR-15', 'industria',        100),
  ('NR-15', 'mineracao',        100),
  ('NR-15', 'metal_mecanico',   100),
  ('NR-15', 'quimico',           95),
  ('NR-15', 'construcao',        90),
  ('NR-35', 'construcao',       100),
  ('NR-35', 'petroleo_gas',     100),
  ('NR-35', 'industria',         95),
  ('NR-35', 'naval',             90),
  ('NR-35', 'metal_mecanico',    85),
  ('NR-35', 'eletrico',          85),
  ('NR-18', 'construcao',       100),
  ('NR-33', 'petroleo_gas',     100),
  ('NR-33', 'quimico',           95),
  ('NR-33', 'industria',         90),
  ('NR-33', 'mineracao',         90),
  ('NR-32', 'saude',            100),
  ('NR-9',  'quimico',          100),
  ('NR-9',  'industria',         90),
  ('NR-9',  'mineracao',         90),
  ('NR-9',  'metal_mecanico',    85),
  ('NR-20', 'petroleo_gas',     100),
  ('NR-20', 'quimico',           95),
  ('NR-22', 'mineracao',        100),
  ('NR-26', 'construcao',        95),
  ('NR-26', 'logistica',         95),
  ('NR-26', 'industria',         85),
  ('NR-31', 'agricultura',      100),
  ('NR-34', 'naval',            100),
  ('NR-37', 'petroleo_gas',     100),
  ('NR-36', 'alimentos',        100)
) AS v(nr_codigo, seg_codigo, relevancia) ON n.codigo = v.nr_codigo
JOIN segmentos s ON s.codigo = v.seg_codigo
ON CONFLICT (norma_id, segmento_id) DO UPDATE SET relevancia = EXCLUDED.relevancia;

-- ─────────────────────────────────────────────────────────────
-- nr_riscos_mitigados — NR × riscos que ela controla
-- ─────────────────────────────────────────────────────────────
INSERT INTO nr_riscos_mitigados (norma_id, risco_id, descricao_mitigacao)
SELECT n.id, r.id, v.mitigacao
FROM normas_nr n
JOIN (VALUES
  ('NR-6',  'queda_altura',  'EPIs de proteção contra quedas em altura'),
  ('NR-6',  'impacto',       'EPIs de proteção contra impacto e esmagamento'),
  ('NR-6',  'corte',         'EPIs de proteção contra corte e perfuração'),
  ('NR-6',  'ruido',         'Protetores auditivos reduzem exposição ao ruído'),
  ('NR-6',  'quimica',       'EPIs de proteção química'),
  ('NR-6',  'poeira',        'Respiradores filtram poeiras e particulados'),
  ('NR-6',  'gases_vapores', 'Respiradores com cartuchos filtram gases'),
  ('NR-6',  'projecao',      'Óculos e protetores faciais contra projeção'),
  ('NR-6',  'biologico',     'EPIs de proteção biológica'),
  ('NR-10', 'eletricidade',  'EPIs dielétricos protegem contra choque elétrico'),
  ('NR-15', 'ruido',         'Limites de tolerância ao ruído e proteção auditiva'),
  ('NR-15', 'calor',         'Limites de IBUTG e EPIs térmicos'),
  ('NR-15', 'frio',          'Proteção contra frio em câmaras e trabalho externo'),
  ('NR-15', 'quimica',       'Limites de tolerância a agentes químicos'),
  ('NR-15', 'poeira',        'Limites de concentração de poeiras'),
  ('NR-15', 'biologico',     'Medidas de controle de agentes biológicos'),
  ('NR-35', 'queda_altura',  'Sistema de proteção individual contra quedas (SPIQ)'),
  ('NR-33', 'gases_vapores', 'Monitoramento e controle de atmosfera em espaços confinados'),
  ('NR-32', 'biologico',     'Proteção de trabalhadores da saúde contra agentes biológicos'),
  ('NR-9',  'quimica',       'Identificação e controle de agentes químicos'),
  ('NR-9',  'poeira',        'Avaliação e controle de poeiras'),
  ('NR-9',  'gases_vapores', 'Monitoramento de gases e vapores'),
  ('NR-9',  'ruido',         'Avaliação do risco de ruído'),
  ('NR-26', 'impacto',       'Sinalização de áreas de risco de impacto'),
  ('NR-22', 'poeira',        'Controle de poeiras em mineração - silicose'),
  ('NR-31', 'quimica',       'Proteção contra agrotóxicos e fertilizantes'),
  ('NR-23', 'incendio',      'Prevenção e combate a incêndios'),
  ('NR-20', 'incendio',      'Controle de inflamáveis e combustíveis')
) AS v(nr_codigo, risco_codigo, mitigacao) ON n.codigo = v.nr_codigo
JOIN riscos r ON r.codigo = v.risco_codigo
ON CONFLICT (norma_id, risco_id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────
-- nr_aplicacoes — aplicações práticas por NR
-- ─────────────────────────────────────────────────────────────
INSERT INTO nr_aplicacoes (norma_id, titulo, descricao, exemplo_produto, exemplo_atividade, ordem)
SELECT n.id, v.titulo, v.descricao, v.exemplo_produto, v.exemplo_atividade, v.ordem
FROM normas_nr n
JOIN (VALUES
  ('NR-6',  'Proteção Respiratória',  'Filtragem de poeiras, fumos, vapores e gases tóxicos no ambiente de trabalho.',  'Respirador PFF2, Semimáscara com cartucho orgânico',  'Jateamento de areia, pintura com spray, soldagem', 1),
  ('NR-6',  'Proteção de Mãos',       'Barreira física entre as mãos do trabalhador e agentes de risco mecânicos e químicos.', 'Luva nitrilica 6 mils, Luva malha de aço, Luva vaqueta', 'Manuseio de produtos químicos, corte de peças metálicas', 2),
  ('NR-6',  'Proteção Ocular',        'Prevenção de lesões oculares por projeção de partículas, respingos e radiações.', 'Óculos ampla visão, Face shield 8 polegadas', 'Esmerilhamento, solda elétrica, manuseio de ácidos', 3),
  ('NR-6',  'Proteção Auditiva',      'Redução da exposição ao ruído para prevenir perda auditiva induzida por ruído (PAIR).', 'Protetor auditivo tipo espuma SNR 33dB, Concha auditiva NRR 25', 'Operação de prensa, britagem, compressores', 4),
  ('NR-6',  'Proteção da Cabeça',     'Prevenção de lesões cranianas por impacto, penetração ou eletricidade.', 'Capacete classe B branco com jugular', 'Obras, indústria com risco de queda de objetos', 5),
  ('NR-10', 'Proteção Dielétrica',    'Isolamento elétrico do trabalhador para prevenção de choques e arco elétrico.', 'Luva de borracha classe 2, Botina dielétrica 1000V', 'Manutenção em painéis elétricos, linhas energizadas', 1),
  ('NR-10', 'Detecção de Tensão',     'Verificação prévia da presença de tensão antes de qualquer intervenção elétrica.', 'Detector de tensão não-contato 1000V', 'Antes de qualquer serviço elétrico', 2),
  ('NR-35', 'Sistema Anticaída',      'Proteção individual contra queda em atividades realizadas acima de 2 metros.', 'Cinto paraquedista + talabarte Y duplo + trava-quedas retrátil', 'Montagem de estruturas, telhados, linhas de transmissão', 1),
  ('NR-35', 'Linha de Vida',          'Sistema de ancoragem horizontal para deslocamento em altura com proteção contínua.', 'Linha de vida cabo aço 12mm + absorsores de energia', 'Trabalho em fachadas, telhados inclinados', 2),
  ('NR-33', 'Monitoramento Atmosférico', 'Verificação de O2, CO, H2S e gases explosivos antes e durante entrada em espaço confinado.', 'Detector multigás 4 gases com alarme sonoro e vibratório', 'Trabalho em tanques, silos, fossas, caixas d água', 1),
  ('NR-33', 'Resgate em Espaço Confinado', 'Plano de resgate e equipamentos para retirada de trabalhador incapacitado.', 'Trípode de resgate + talha manual + sistema anticaída', 'Operações em espaços confinados de difícil acesso', 2),
  ('NR-32', 'Proteção Biológica',     'Barreira física contra agentes biológicos: vírus, bactérias, sangue e secreções.', 'Luva procedimento nitrílica, Óculos com proteção lateral, Avental descartável', 'Coleta de sangue, cirurgia, limpeza hospitalar', 1),
  ('NR-22', 'Controle de Poeiras Minerais', 'Proteção das vias aéreas contra sílica livre e outras poeiras minerais que causam silicose.', 'Semimáscara PFF3 com proteção contra sílica', 'Britagem, mineração subterrânea, jateamento', 1),
  ('NR-26', 'Alta Visibilidade',      'Garantir que trabalhadores sejam vistos por operadores de máquinas e veículos.', 'Colete refletivo classe 2 laranja, Camiseta manga longa refletiva', 'Obras rodoviárias, logística, aeroportos', 1),
  ('NR-31', 'Proteção contra Agrotóxicos', 'Barreira química completa para aplicação de defensivos agrícolas.', 'Macacão tyvek, Luva PVC, Botas PVC, Respirador com filtro pesticidas', 'Pulverização de lavouras, preparo de caldas', 1)
) AS v(nr_codigo, titulo, descricao, exemplo_produto, exemplo_atividade, ordem)
ON n.codigo = v.nr_codigo
ON CONFLICT DO NOTHING;

-- ─────────────────────────────────────────────────────────────
-- nr_argumentos — argumentos comerciais por NR e família
-- ─────────────────────────────────────────────────────────────
INSERT INTO nr_argumentos (norma_id, familia_id, argumento, tipo, ordem)
SELECT n.id, f.id, v.argumento, v.tipo, v.ordem
FROM normas_nr n
JOIN (VALUES
  -- NR-6 genérico
  ('NR-6', NULL, 'Conformidade com a NR-6 exige CA válido. Produto com Certificado de Aprovação emitido pelo Ministério do Trabalho, dentro da validade. Evita autuações de R$613,00 a R$6.148,00 por trabalhador desprotegido.', 'legal', 1),
  ('NR-6', NULL, 'O empregador tem responsabilidade legal de fornecer EPI adequado, gratuitamente, com CA válido. A não conformidade gera responsabilidade civil e criminal em caso de acidente.', 'legal', 2),

  -- NR-6 × Respiratória
  ('NR-6', 'respiratoria', 'Respiradores adequados previnem silicose, asbestose e outras doenças pulmonares irreversíveis. O custo médio de tratamento de uma doença respiratória ocupacional supera R$200 mil — o EPI certo protege o trabalhador e o orçamento da empresa.', 'comercial', 1),
  ('NR-6', 'respiratoria', 'Conformidade com NR-6, NR-9 e NR-15. CA válido e seleção correta de filtro conforme agente: P1/P2/P3 para partículas, ABEK para gases orgânicos, P100 para fumos metálicos.', 'tecnico', 2),
  ('NR-6', 'respiratoria', 'Proteção respiratória adequada é a última barreira entre o trabalhador e agentes causadores de doenças irreversíveis. Nossos respiradores atendem às normas ABNT e possuem CA emitido pelo MTE.', 'tecnico', 3),

  -- NR-6 × Mãos
  ('NR-6', 'maos', 'Lesões nas mãos são o acidente de trabalho mais frequente no Brasil, com mais de 150 mil CATs por ano. Luvas adequadas reduzem em até 80% o risco de cortes e contato com químicos.', 'comercial', 1),
  ('NR-6', 'maos', 'Seleção correta por tipo de risco: nitrílica para químicos, malha de aço para corte, vaqueta para abrasão, borracha para elétrica. Especificamos conforme sua atividade — conformidade NR-6 garantida.', 'tecnico', 2),

  -- NR-6 × Visual/Facial
  ('NR-6', 'visual_facial', 'A perda de visão por acidente de trabalho é irreversível. Óculos e protetores faciais com CA NR-6 previnem lesões por projeção de partículas, respingos químicos e radiação UV em esmerilhamento e soldagem.', 'comercial', 1),

  -- NR-6 × Auditiva
  ('NR-6', 'auditiva', 'A Perda Auditiva Induzida por Ruído (PAIR) é a doença ocupacional mais comum no Brasil. Protetores auditivos com SNR/NRR adequado ao nível de ruído da atividade, em conformidade com NR-6 e NR-15.', 'comercial', 1),
  ('NR-6', 'auditiva', 'Exposição acima de 85 dB(A) por 8 horas exige proteção auditiva obrigatória (NR-15). Nossos protetores são testados conforme ABNT e possuem CA válido, com atenuação comprovada por laudo laboratorial.', 'tecnico', 2),

  -- NR-10
  ('NR-10', 'eletrica', 'Acidente com eletricidade causa morte em mais de 30% dos casos. EPIs dielétricos com CA válido são obrigatórios pela NR-10 para qualquer trabalho em instalações energizadas. Classe do EPI deve corresponder à tensão máxima de trabalho.', 'comercial', 1),
  ('NR-10', 'eletrica', 'NR-10 exige EPIs dielétricos testados periodicamente. Luvas de borracha devem ser testadas a cada 6 meses. Fornecemos laudo de teste e rastreabilidade completa por lote.', 'legal', 2),
  ('NR-10', 'eletrica', 'Conformidade NR-10: luva classe adequada à tensão, calçado dielétrico, capacete classe B, detector de tensão não-contato. Kit completo com CA para equipe de manutenção elétrica.', 'tecnico', 3),

  -- NR-35
  ('NR-35', 'altura', 'Queda em altura é a principal causa de morte por acidente de trabalho no Brasil. Sistema de proteção individual contra quedas (SPIQ) obrigatório pela NR-35 para qualquer atividade acima de 2 metros.', 'comercial', 1),
  ('NR-35', 'altura', 'Sistema completo NR-35: cinto paraquedista + talabarte Y duplo com absorvedor de energia + trava-quedas retrátil + ancoragem. CA válido em todos os componentes. Rastreabilidade por numeração individual.', 'tecnico', 2),
  ('NR-35', 'altura', 'Responsabilidade civil do empregador em acidentes por queda é objetiva. O custo de um acidente fatal supera R$500 mil entre indenização, multas e processos. Investimento em SPIQ completo é a proteção certa.', 'legal', 3),

  -- NR-33
  ('NR-33', NULL, 'Trabalho em espaço confinado sem equipamentos adequados é condição de risco grave e iminente (NR-3). Detector multigás, trípode de resgate e EPIs específicos são obrigatórios antes da entrada. A NR-33 exige permissão de trabalho documentada.', 'legal', 1),

  -- NR-32
  ('NR-32', NULL, 'Trabalhadores de saúde têm risco 3x maior de doenças infecciosas. Luvas, aventais, óculos e respiradores com CA previnem contaminação por HIV, hepatite B/C e outros agentes biológicos. Conformidade NR-32 obrigatória.', 'comercial', 1),

  -- NR-22
  ('NR-22', 'respiratoria', 'Silicose é uma doença incurável causada pela inalação de sílica livre. Respiradores PFF3 ou semimáscara com filtro P3 são obrigatórios em atividades de britagem, mineração e jateamento. Conformidade NR-22 e NR-15.', 'comercial', 1),

  -- NR-26
  ('NR-26', 'sinalizacao', 'Trabalhadores sem equipamento de alta visibilidade têm risco 4x maior de serem atropelados por veículos industriais. Coletes e vestimentas refletivas conformes à NR-26 e ABNT NBR 15292 são obrigatórios em áreas com tráfego de veículos.', 'comercial', 1),

  -- NR-31
  ('NR-31', 'quimica', 'A intoxicação por agrotóxicos causa 300 mil casos anuais no Brasil. EPI completo para aplicação de defensivos: respirador com filtro pesticidas, macacão impermeável, botas PVC e luvas PVC. Exigência NR-31 e legislação de agrotóxicos.', 'comercial', 1)
) AS v(nr_codigo, familia_codigo, argumento, tipo, ordem) ON n.codigo = v.nr_codigo
LEFT JOIN familias_risco f ON f.codigo = v.familia_codigo
ON CONFLICT DO NOTHING;

-- ─────────────────────────────────────────────────────────────
-- nr_relacoes — vínculos entre NRs
-- ─────────────────────────────────────────────────────────────
INSERT INTO nr_relacoes (norma_origem_id, norma_destino_id, tipo_relacao, descricao)
SELECT n1.id, n2.id, v.tipo, v.descricao
FROM normas_nr n1
JOIN (VALUES
  ('NR-6',  'NR-15', 'complementa', 'NR-15 define os riscos que demandam EPI da NR-6'),
  ('NR-6',  'NR-9',  'complementa', 'NR-9 mapeia os riscos químicos que a NR-6 deve controlar'),
  ('NR-6',  'NR-35', 'complementa', 'NR-35 detalha os EPIs contra queda que a NR-6 prevê'),
  ('NR-6',  'NR-10', 'complementa', 'NR-10 detalha EPIs dielétricos para eletricistas'),
  ('NR-6',  'NR-32', 'complementa', 'NR-32 detalha EPIs biológicos para saúde'),
  ('NR-35', 'NR-18', 'relacionada', 'Construção civil exige NR-35 para trabalho em altura'),
  ('NR-33', 'NR-35', 'relacionada', 'Espaços confinados frequentemente envolvem trabalho em altura'),
  ('NR-15', 'NR-9',  'complementa', 'NR-9 estabelece o monitoramento que NR-15 exige'),
  ('NR-10', 'NR-12', 'relacionada', 'Máquinas energizadas: NR-12 e NR-10 se aplicam conjuntamente'),
  ('NR-20', 'NR-16', 'complementa', 'Inflamáveis caracterizam periculosidade pela NR-16'),
  ('NR-22', 'NR-15', 'relacionada', 'Mineração expõe a insalubridade por poeiras minerais'),
  ('NR-31', 'NR-15', 'relacionada', 'Agrotóxicos podem caracterizar insalubridade NR-15'),
  ('NR-32', 'NR-15', 'relacionada', 'Agentes biológicos podem caracterizar insalubridade'),
  ('NR-37', 'NR-35', 'relacionada', 'Plataformas têm trabalho em altura: NR-35 se aplica'),
  ('NR-37', 'NR-33', 'relacionada', 'Plataformas têm espaços confinados: NR-33 se aplica')
) AS v(nr_origem, nr_destino, tipo, descricao) ON n1.codigo = v.nr_origem
JOIN normas_nr n2 ON n2.codigo = v.nr_destino
ON CONFLICT (norma_origem_id, norma_destino_id) DO NOTHING;

DO $$ BEGIN RAISE NOTICE 'Base de Conhecimento NR carregada com sucesso!'; END $$;
