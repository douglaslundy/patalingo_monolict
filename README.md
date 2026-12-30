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
3. Mantenha o preset **Other** (`framework: null` em `vercel.json`) e clique em **Deploy**. Não há etapa de build. Um push para a branch de produção do projeto conectado aciona um novo deployment.

### Importante sobre Persistência na Vercel (Serverless)
Na Vercel, o sistema de arquivos da função é somente leitura e `/tmp` é temporário (zera quando a instância serverless reinicia após inatividade ou novo deploy).
- Na Vercel, o backend exige Redis configurado. Conecte um Upstash Redis ao ambiente Production e configure `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` (ou `KV_REST_API_URL` e `KV_REST_API_TOKEN`). Depois faça novo deploy. O projeto não informa sucesso usando um arquivo temporário quando o Redis falha.
- Não publique os valores dessas variáveis. O endpoint `/api/v1/health` deve informar `storage: "vercel-kv-persistent"`. Dados antigos de `/tmp` não são migrados automaticamente.
- O armazenamento é um documento JSON com bloqueio de gravações concorrentes, inclusive entre funções Vercel. Backups e limites do serviço precisam ser administrados separadamente.

## Perfil, tema e cartão de saúde (v6)

- “Meus Dados” grava nome, e-mail, CPF, senha opcional e tema em `PUT /api/v1/me`. O modal fecha pelo botão de fechar, sem descartar a edição ao clicar fora.
- A conta é restaurada por `GET /api/v1/me`; a preferência de tema também é mantida no navegador para evitar o clarão no F5.
- Na aba **Meu Cão**, cada cachorro tem seu próprio cartão com vacinas, vermífugos, coleiras e antiparasitários, data da aplicação, intervalo, próxima data, lote, veterinário e observações. Há edição e exclusão dos registros.
- As pesagens têm data e peso em kg. Pesos registrados nas aplicações também entram no gráfico. O cadastro do cão cria uma pesagem na data atual; históricos antigos não são inventados. O último peso por data atualiza o cálculo nutricional.
- Cães, cartões e pesagens são persistidos dentro de `user.progress.dogs` por `PUT /api/v1/me/progress`, isolados pela sessão da conta. Cães anteriormente locais são migrados do cache da mesma conta quando ainda não existem no progresso remoto.
- Uma cópia local de alterações pendentes permite repetir a sincronização após falha de rede. O cartão distingue gravação na conta de alteração apenas local. A confirmação de gravação depende da resposta da API.
- O catálogo em `public/health-catalog.js` contém referências dos fabricantes consultadas em 30/12/2026, com links exibidos no próprio cartão. Ao selecionar um produto, o intervalo e a próxima data são preenchidos automaticamente. As vacinas com doses iniciais usam o intervalo específico da etapa selecionada; o reforço usa o intervalo regular. O campo continua ajustável conforme prescrição.
- O botão **Cadastrar produto** permite salvar categoria, nome/apresentação, marca e intervalo, além do intervalo inicial para vacinas. Os produtos pessoais ficam em `user.progress.healthProducts`, disponíveis para todos os cães da mesma conta e restaurados ao entrar em outro navegador. O cadastro de um produto durante uma aplicação preserva a data e observações já preenchidas.
- O botão **Gerar PDF** baixa um documento do cão selecionado com dados do animal e tutor, todas as aplicações das quatro categorias, lotes, veterinário/CRMV, observações, próximas datas e gráfico/histórico de peso, independentemente do filtro da tela. A geração ocorre no navegador, sem envio para serviços externos. Alterações pendentes de sincronização são identificadas no documento. O PDF é um registro pessoal, não um comprovante veterinário assinado.
- O PDF usa jsPDF com cópia local em `public/vendor/` e licença MIT preservada. Após atualizar a dependência, atualize também a cópia distribuída de `node_modules/jspdf/dist/jspdf.umd.min.js` e sua licença.
- Intervalo de reaplicação não é validade da embalagem, garantia de imunidade, nem dose prescrita. Confirme as informações da apresentação utilizada.
- O service worker busca o aplicativo pela rede antes do cache e nunca armazena respostas da API.

## Verificação

```bash
npm install
npm test
npx playwright install chromium
npm run test:e2e
```

Os testes de navegador usam um servidor na porta 3106 e banco separado em `.test-data/`, ignorado pelo Git. Não alteram o banco do projeto. Em Windows com Chrome instalado, usam esse navegador; nos demais ambientes, usam o Chromium do Playwright.
