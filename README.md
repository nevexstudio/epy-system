# EPI System — Plataforma Multiportfólio SST

Sistema web corporativo para gestão inteligente de múltiplos portfólios de produtos EPI/SST. Analisa portfólios de forma separada e comparativa, com isolamento total de dados por portfólio, controle de Certificados de Aprovação (CA) e mapeamento por Normas Regulamentadoras (NR).

---

## Tecnologias

**Backend**
- Node.js 20
- Express 4
- PostgreSQL 16
- JWT (jsonwebtoken)
- ExcelJS — importação de planilhas `.xlsx`

**Frontend**
- React 18 + Vite
- Tailwind CSS
- TanStack Query
- Recharts — gráficos e dashboards
- React Router DOM

**Infra**
- Docker Compose
- Nginx (proxy reverso + security headers)

---

## Como rodar

### Pré-requisitos

- Docker e Docker Compose instalados

### 1. Variáveis de ambiente

```bash
cp .env.example .env
# Editar .env com os valores reais
```

### 2. Subir com Docker

```bash
docker compose up -d --build
```

O frontend fica disponível em `http://localhost:3005` (porta mapeada para `127.0.0.1:3005`). Em produção, configure o Nginx externo apontando para essa porta.

### Outros comandos úteis

```bash
docker compose logs -f backend         # logs do backend em tempo real
docker compose logs -f frontend        # logs do frontend
docker compose restart backend         # reiniciar somente o backend
docker compose down                    # parar todos os containers
docker compose down -v                 # parar e remover volumes (reset completo do banco)
```

### Sem Docker (desenvolvimento local)

**Backend:**
```bash
cd backend
npm install
# Necessário: PostgreSQL rodando localmente e DATABASE_URL configurada
npm run dev
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```

---

## Importação de Produtos

Coloque as planilhas `.xlsx` na pasta `import/` e execute:

```bash
# Importar para o portfólio Bunzl
docker compose exec backend npm run import:produtos -- \
  --portfolio=bunzl \
  --file=/import/nome_planilha.xlsx

# Importar para o portfólio SP
docker compose exec backend npm run import:produtos -- \
  --portfolio=sp \
  --file=/import/nome_planilha.xlsx
```

**Regras:**
- `--portfolio` é obrigatório
- Unicidade de produto: `(portfolio_id, sku)` — o mesmo SKU pode existir em portfólios diferentes sem conflito
- Dados de um portfólio nunca sobrescrevem o outro

---

## Variáveis de Ambiente

Copiar `.env.example` para `.env` e preencher:

| Variável | Obrigatória | Descrição |
|---|---|---|
| `POSTGRES_DB` | Sim | Nome do banco PostgreSQL |
| `POSTGRES_USER` | Sim | Usuário do PostgreSQL |
| `POSTGRES_PASSWORD` | Sim | Senha do PostgreSQL |
| `JWT_SECRET` | Sim | Chave JWT — mínimo 32 caracteres aleatórios |
| `JWT_EXPIRES_IN` | Não | Expiração do token (padrão: `8h`) |
| `CORS_ORIGIN` | Sim | URL pública do servidor (ex: `http://IP` ou `https://dominio.com`) |
| `SEED_PASS_BUNZL` | Não | Senha do usuário Bunzl no seed inicial |
| `SEED_PASS_SP` | Não | Senha do usuário SP no seed inicial |
| `SEED_PASS_ADMIN` | Não | Senha do usuário admin no seed inicial |

---

## Perfis de Acesso

| Perfil | Permissões |
|---|---|
| `portfolio_user` | Acessa apenas o portfólio associado (Dashboard, Produtos, Mapa NR, Risco, Oportunidades) |
| `analyst_admin` | Acessa todos os portfólios + Comparativo + Lacunas + Exportação Excel |

**Segurança:** para `portfolio_user`, o parâmetro `?portfolio=` é ignorado — o backend sempre usa o portfólio gravado no JWT.

---

## Estrutura do Projeto

```
epi-system/
├── backend/
│   ├── src/
│   │   ├── database/
│   │   │   ├── migrations/       # SQLs aplicados em ordem no primeiro startup
│   │   │   ├── connection.js     # Pool de conexão PostgreSQL
│   │   │   └── migrate.js        # Runner de migrations
│   │   ├── routes/               # Endpoints da API REST
│   │   ├── middleware/           # Auth JWT, portfolio guard
│   │   ├── scripts/              # Import XLSX, seed, update CA
│   │   └── utils/                # Classificadores de produtos
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── pages/                # Telas do sistema
│   │   ├── components/           # Layout, ThemeToggle
│   │   ├── context/              # AuthContext, ThemeContext
│   │   └── api/client.js         # Axios configurado
│   ├── nginx.conf                # Nginx interno do container
│   ├── Dockerfile
│   └── package.json
├── _deploy/                      # Configs Nginx para VPS
│   ├── epi-ip.nginx              # Vhost com allowlist de IPs
│   └── epi-rate-limits.conf      # Zones de rate limit (contexto http{})
├── import/                       # Planilhas de importação (não versionado)
├── .env.example                  # Modelo das variáveis de ambiente
├── docker-compose.yml
├── epi-system.nginx.conf         # Nginx externo completo para VPS
└── allow-ip.sh                   # Script para gerenciar IPs na allowlist
```

---

## API Endpoints

```
POST  /api/auth/login
GET   /api/auth/me

GET   /api/portfolios
GET   /api/dashboard/stats?portfolio=<slug>
GET   /api/dashboard/oportunidades?portfolio=<slug>

GET   /api/produtos?portfolio=<slug>
GET   /api/produtos/export?portfolio=<slug>
GET   /api/normas?portfolio=<slug>
GET   /api/normas/:codigo/detalhe?portfolio=<slug>
GET   /api/riscos?portfolio=<slug>

GET   /api/comparativo/stats           (analyst_admin)
GET   /api/comparativo/por-nr          (analyst_admin)
GET   /api/comparativo/por-familia     (analyst_admin)
GET   /api/comparativo/por-risco       (analyst_admin)
GET   /api/comparativo/lacunas         (analyst_admin)
GET   /api/comparativo/export-lacunas  (analyst_admin)
```

---

## Banco de Dados

```
portfolios (id, slug, nome, cor_tema)
  ├── produtos (portfolio_id, sku, ...)     UNIQUE(portfolio_id, sku)
  ├── usuarios (portfolio_id, role, ...)
  └── logs_importacao (portfolio_id, ...)
```

As migrations em `backend/src/database/migrations/` são aplicadas automaticamente pelo PostgreSQL no primeiro `docker compose up -d --build`.

---

## Observações

**Portas:**
- Frontend: `127.0.0.1:3005:80` (não exposto diretamente na internet)
- PostgreSQL e backend: apenas na rede interna Docker (não expõem porta ao host)

**Deploy em VPS:**
1. Copiar `epi-system.nginx.conf` para `/etc/nginx/sites-available/epi-system`
2. Copiar `_deploy/epi-rate-limits.conf` para `/etc/nginx/conf.d/epi-rate-limits.conf`
3. Editar os IPs autorizados na seção `allow` do nginx
4. Ativar o site: `sudo ln -s /etc/nginx/sites-available/epi-system /etc/nginx/sites-enabled/`
5. `sudo nginx -t && sudo systemctl reload nginx`

**Gerenciamento de IPs permitidos via script:**
```bash
sudo ./allow-ip.sh 1.2.3.4 "descrição"   # adicionar IP
sudo ./allow-ip.sh --list                 # listar IPs liberados atualmente
```

**Pasta `import/`:**
- Mapeada como volume no container do backend (`./import:/app/import`)
- Planilhas `.xlsx` e `.csv` não são versionadas (cobertas pelo `.gitignore`)
