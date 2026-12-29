# PataLingo — Monolito Full-Stack para Vercel (1 Repositório)

Frontend PWA + Backend REST API (Node.js Serverless sem dependências externas) + Banco de Dados em arquivo local (`data/patalingo-db.json`), prontos para rodar localmente com 1 comando ou subir na Vercel em um único repositório Git.

## Estrutura do Projeto
- `public/` — Frontend PWA completo (10 cursos, 240 aulas, 239 videoaulas narradas, 244 áudios Opus 48kHz, `config.js` apontando para `/api/v1`)
- `api/index.js` — Backend Serverless (`/api/v1/*`: auth, progresso, telemetria, treinos diários, cães e painel admin)
- `api/_lib/db.js` — Motor de banco em arquivo JSON com suporte automático a persistência permanente na Vercel via Upstash Redis / Vercel KV
- `data/patalingo-db.json` — Banco inicial limpo contendo **apenas o Administrador** (`admin@patalingo.com`, senha inicial `123456`, 0 aulas concluídas, 0 XP, 0 logs)
- `server.js` — Servidor monolítico local (`npm start`)
- `vercel.json` — Configuração de rotas da Vercel

## Rodar Localmente (Banco em Arquivo 100% Persistente)
```bash
npm start
# Acesse http://localhost:3000
```
Todas as alterações (novos alunos, progresso e logs) são gravadas diretamente em `data/patalingo-db.json`.

## Hospedar na Vercel (1 Único Repositório)
1. Suba esta pasta para um repositório no GitHub (todos os arquivos são menores que 2 MiB, sem necessidade de Git LFS).
2. No painel da Vercel, clique em **Add New → Project** e importe o repositório.
3. Mantenha o preset **Other** definido por `framework: null` no `vercel.json` e clique em **Deploy** (não há etapa de build). Assim, `public/` é servido como frontend estático e `api/index.js` é publicado como função. O preset Node pode encaminhar as rotas reescritas ao servidor local e devolver HTML no lugar da API.

### Persistência na Vercel
O arquivo `data/patalingo-db.json` é apenas o banco inicial. O diretório `/tmp` da Vercel não é um banco persistente e não deve guardar cadastros ou progresso de produção.

1. No projeto, acesse **Infrastructure → Storage → Integrations → Create Database** (a navegação pode mudar).
2. Selecione **Upstash → Upstash for Redis**, revise os termos e escolha o plano gratuito, se disponível. O plano tem limites; confira os limites e preços exibidos pelo provedor.
3. Conecte o banco ao ambiente **Production**, com `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` ou `KV_REST_API_URL` e `KV_REST_API_TOKEN`. Não publique os valores dessas variáveis no GitHub.
4. Faça um novo deploy: deployments existentes não recebem variáveis novas automaticamente.
5. Verifique `/api/v1/health`: deve retornar `storage: "vercel-kv-persistent"`. Confirme também a gravação e leitura de um cadastro de teste após um novo deploy.

A inicialização usa o banco inicial somente se a chave Redis ainda não existir. Dados que ficaram no `/tmp` antes da conexão não são migrados automaticamente. Se já houver usuários, exporte esses dados antes de trocar o armazenamento.

Na Vercel, o backend exige Redis configurado. Erros de leitura ou gravação no Redis são retornados como falhas; o sistema não simula sucesso usando armazenamento temporário. Localmente, sem Redis, o arquivo JSON continua funcionando.

O banco é salvo como um único documento JSON. Esta arquitetura ainda exige evolução para transações por registro se houver gravações simultâneas de vários alunos, pois atualizações concorrentes podem sobrescrever mudanças. Redis persistente não substitui backups ou políticas de retenção.

Validação local do armazenamento: `node --test api/_lib/db.test.cjs`.
