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
3. Clique em **Deploy** (nenhum comando de build ou `npm install` é necessário).

### Importante sobre Persistência na Vercel (Serverless)
Na Vercel, o sistema de arquivos da função é somente leitura e `/tmp` é temporário (zera quando a instância serverless reinicia após inatividade ou novo deploy).
- **Sem configurar nada extra**: o monolito já sobe e funciona usando `/tmp/patalingo-db.json` (iniciado a partir de `data/patalingo-db.json`).
- **Para persistência permanente gratuita na Vercel**: no painel do projeto na Vercel, vá em **Storage → Marketplace → Upstash Redis** (plano gratuito) e conecte ao projeto. A Vercel cria automaticamente `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` (ou `KV_REST_API_URL` / `KV_REST_API_TOKEN`) e o `api/_lib/db.js` passa a persistir o banco JSON permanentemente sem alterar nenhuma linha de código.

# patalingo_monolict
