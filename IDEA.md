# PortfolioHub

Um hub central de portfólio onde recrutadores podem explorar, entender e **testar ao vivo** os projetos do desenvolvedor — tudo em um único lugar.

> **Estado em 07/12/2026:** **no ar em https://eduardohaporthub.com.** O hub está no Cloudflare Pages, publicado pelo GitHub Actions a cada push na `main`; os fronts das duas demos são Workers na Cloudflare (`barbershop.` e `pharmacy.`), e as APIs rodam num Lightsail de 1 GB atrás de um Cloudflare Tunnel (`barbershop-api.` e `pharmacy-api.`). Ver [Hosting](#hosting--lightsail--cloudflare); o passo a passo está em [`deploy/README.md`](deploy/README.md). Os dois projetos com backend — **BarberShop** e **Pharmacy Storefront** — têm versão de demo (EF Core InMemory, seed com dados realistas, reset automático, logins públicos), cada uma em seu próprio repositório público, com screenshots no hub e rodando **ao vivo dentro do hub**. A simulação local da topologia de produção (`local-prod/`: um domínio, subdomínios, proxy no lugar do Tunnel) continua servindo para testar antes de publicar. Os projetos estão em duas categorias — **Em produção** (só link para o site real: a farmácia FarmaVilmo e o Kulumi) e **Desenvolvimento & portfólio** (demos testáveis no hub) —, todas as demos abrem em inglês, e uma suíte E2E (`e2e/`) testa o hub e as duas demos através dele, também contra produção. O HospitalityApp aparece como projeto em desenvolvimento (só a ideia, sem demo). Perfil com nome, cargo, foto, formação, habilidades, contatos e localização (Auckland, visto pós-estudo até agosto de 2028); o começo da bio ainda é o texto genérico do modelo.

---

## Conceito

O recrutador acessa o PortfolioHub, vê os projetos em cards e escolhe um. A página do projeto mostra, **no topo**, o projeto rodando de verdade dentro de uma janela embedada (iframe), e **logo abaixo** um read-me: o que o projeto faz, casos de uso, tecnologias, restrições conhecidas, screenshots/GIFs/vídeo e links para produção e código-fonte.

O objetivo é eliminar a fricção: em vez de clonar, rodar ou procurar deploys espalhados, o recrutador testa e entende o projeto direto no hub.

---

## Fluxo do Usuário

```
Landing Page
  ├─ Hero → "Browse Projects" / "About me"  (rolagem animada, passa pelas seções)
  ├─ About (bio, links, skills)
  └─ Grid de cards de projetos
       └─ Clica em um projeto
            └─ Página do projeto (rolagem única, header fixo)
                 ├─ Live demo  → janela com iframe + status (só se houver deploy)
                 └─ Read me
                      ├─ Descrição
                      ├─ Galeria (imagens, GIFs, vídeo)
                      ├─ What it does / Use cases
                      ├─ Technologies
                      ├─ Restrictions
                      └─ Links → "Check out in production", GitHub ou "Source is private"
```

---

## Funcionalidades

**Landing**
- ✅ Hero, About e grid de projetos
- ✅ Links internos rolam até a seção em vez de pular (duração proporcional à distância, ~1,2s até Projects). Interrompe se o usuário rolar; respeita `prefers-reduced-motion`
- ✅ Cards com thumbnail real ou empty state "No preview yet"
- ✅ Duas categorias: **In production** primeiro (o card inteiro é um link para o site real, em nova aba, sem página nem embed — ninguém mexe nos dados de um negócio real pelo hub) e **Development & portfolio** (página do projeto com demo embedada e read-me)

**Página do projeto**
- ✅ Live demo em janela com indicador de status (Connecting / Live / Offline) e link "Open ↗" permanente
- ✅ Pre-flight de alcançabilidade antes de montar o iframe — projeto fora do ar mostra "Demo unavailable" com "Try again", nunca a página de erro do navegador
- ✅ O iframe só é montado depois do pre-flight, nunca no HTML do servidor: no HTML estático ele começava a carregar antes da hidratação, e uma demo rápida disparava `load` antes de o React escutar — a janela ficava em "Connecting" até o timeout marcá-la como Offline
- ✅ Read-me com descrição, destaques, casos de uso, tecnologias, restrições e links
- ✅ Galeria com imagens, GIFs e vídeo; navegação por setas, teclado e thumbnails
- ✅ "Check out in production" quando há deploy próprio; selo "Source is private" quando o código é fechado
- ✅ Sem demo configurada → a página começa direto no read-me, sem janela vazia

**Geral**
- ✅ Páginas 404 e de erro no tema
- ✅ Favicon, OpenGraph e Twitter card (preview ao compartilhar o link)
- ✅ Tema dark consistente, inclusive barras de rolagem e ícones em SVG (setas Unicode viravam emoji no Windows)
- ✅ Responsivo — verificado em 375px sem overflow horizontal
- ✅ Valores pessoais e de deploy configuráveis via `.env`

---

## Tech Stack (PortfolioHub)

| Camada | Escolha |
|--------|---------|
| Framework | Next.js 15 (App Router), todas as páginas geradas estaticamente |
| UI | React 19, TypeScript 5 |
| Estilização | Tailwind CSS 3.4 |
| Design | Dark/Tech — fundo `zinc-950`, acento verde neon `#00ff88`; texto na fonte do sistema (a pilha `sans` padrão do Tailwind) e Geist Mono, a única webfont, nos rótulos (`font-mono`) |
| Build | Export estático (`output: "export"`) em `out/` — sem servidor em produção |
| Hospedagem | Cloudflare Pages (cabeçalhos em `public/_headers`) |
| Container (local) | Docker multi-stage: build em `node:22-alpine`, servido por `caddy:2.10-alpine` igual ao Pages — rotas limpas, `404.html`, mesmos cabeçalhos (`docker/Caddyfile`); imagem ~90MB |
| CI/CD | GitHub Actions — ver [CI/CD](#cicd) |

> Next.js escolhido sobre Nuxt.js por peso no mercado de AU/NZ (React dominante em vagas). Vue/Nuxt já está demonstrado no BarberShop.

**Estrutura do código**

```
src/
  app/                 páginas (home, /projects/[slug], 404, erro), layout, favicon
  components/          Hero, About, cards, ProjectFrame (demo), ProjectReadme, MediaGallery, ScrollLink
  config/site.ts       único ponto que lê o .env
  data/projects.ts     conteúdo de cada projeto
public/media/<slug>/   screenshots, GIFs e vídeos de cada projeto
```

---

## Rodando localmente

```bash
cp .env.example .env        # e preencha
docker compose up -d --build
# http://localhost:3010   (porta configurável via PORTFOLIOHUB_PORT)
```

Para ver as demos dentro do hub, suba cada uma no seu repositório (detalhes no README de demo de cada um):

| Demo | Repositório | Comando | Site | API |
|------|-------------|---------|------|-----|
| BarberShop | `BarberShop-Demo` | `docker compose -f docker-compose.demo.yml up -d --build` | http://localhost:8180 | http://localhost:5180/swagger |
| Pharmacy | `Pharmacy-System-Demo` | `docker compose -f docker-compose.demo.yml up -d --build` | http://localhost:8190 | http://localhost:5190/swagger |

As duas já liberam o hub local (`frame-ancestors 'self' http://localhost:3010`).

**Simulação de produção (`local-prod/`):** um Caddy faz o papel do Cloudflare Tunnel e publica tudo em subdomínios de `portfolio.localhost:8088` — hub em http://portfolio.localhost:8088, demos em `barbershop.`/`pharmacy.` e APIs em `barbershop-api.`/`pharmacy-api.`. Os navegadores resolvem `*.localhost` sozinhos, então não há arquivo hosts. Serve para testar antes do deploy o que só quebra com domínios reais: cookies entre subdomínios, CORS, `frame-ancestors` e as URLs de API gravadas nos builds estáticos. Passo a passo em [`local-prod/README.md`](local-prod/README.md).

## Configuração (`.env`)

Tudo que ainda precisa ser decidido fica no `.env`; o `.env.example` documenta cada chave. O que já foi decidido (como os links do GitHub de cada projeto) fica fixo em `src/data/projects.ts`.

- **Identidade** (`NEXT_PUBLIC_OWNER_NAME`, `_ROLE`, `_BIO`, `_PHOTO`) — mostram placeholder visível enquanto vazias
- **Links** (`NEXT_PUBLIC_OWNER_GITHUB_URL`, `_LINKEDIN_URL`, `_EMAIL`) — ficam ocultos enquanto vazios
- **Deploy** (`NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_BARBERSHOP_LIVE_URL`, `NEXT_PUBLIC_PHARMACY_LIVE_URL`) — URL da demo vazia esconde a janela de demo

Pontos importantes:
- Os valores são **gravados no HTML durante o build**. Depois de editar o `.env`, é preciso `docker compose up -d --build` — reiniciar o container não basta.
- URL malformada (ex.: sem `https://`) **quebra o build** com uma mensagem indicando a chave.
- O `.env` entra na imagem Docker. Tudo nele vira HTML público de qualquer forma — **nunca guardar segredos nele**.

## Adicionando um projeto

1. Nova entrada em `src/data/projects.ts`: em `projects` se for uma demo testável no hub (`slug`, `name`, descrições, `stack`, `highlights`, `useCases`, `restrictions`, `media`, `githubUrl`), ou em `productionSites` se for um produto no ar que o hub só linka (`name`, `shortDescription`, `stack`, `url`, `thumbnail`). Um projeto ainda sem demo entra em `projects` com `status: "in-development"`, que põe o selo "In development" no card e na página. Nos dois tipos, `details` preenche o painel que abre no hover do card (no celular, num botão "Stack & details"): a stack por camada — hospedagem incluída — e pontos curtos sobre como o projeto é feito, só com fatos do código do próprio projeto
2. Mídia em `public/media/<slug>/` — GIFs são servidos sem reprocessamento para manter a animação
3. URL da demo (`liveUrl`), que depende do deploy → chave nova no `.env` + leitura em `projectLinks` (`src/config/site.ts`)
4. A demo precisa permitir o iframe do hub (ver requisitos em [Hosting](#hosting--lightsail--cloudflare))

---

## Hosting — Lightsail + Cloudflare

**Decisão (06/12/2026), no ar desde 07/12/2026; o passo a passo está em [`deploy/README.md`](deploy/README.md).** O Lightsail substitui o EC2 x86 do plano de 28/11/2026 com a mesma ideia (uma VM x86 pequena só com as APIs, atrás do Tunnel), mas com preço fixo e IPv4 incluído no pacote; a FarmaVilmo já roda lá. O plano de 28/11 tinha substituído a VPS Hetzner CX32 com nginx + Let's Encrypt: só as duas APIs precisam de processo rodando, e todo o resto é arquivo estático.

| Peça | Onde | Por quê |
|------|------|---------|
| PortfolioHub + fronts das demos | Cloudflare, plano gratuito: o hub no Pages, os fronts das demos como Workers só de arquivos estáticos | Arquivos estáticos na CDN: sem servidor, sem cold start, HTTPS automático. O hub sai pelo GitHub Actions; os fronts das demos, pelo Workers Builds a partir do Git (06/12/2026: o painel da Cloudflare só cria projetos com build pelo Git como Worker) |
| APIs do BarberShop (+ um Redis pequeno) e do Pharmacy (sem Redis) | Uma instância Lightsail de 1 GB (x86), **separada da FarmaVilmo** | Consumo medido cabe com folga. Separada porque a produção da farmácia tem dados reais, e as demos têm logins de admin públicos |
| Entrada das APIs | Cloudflare Tunnel (`cloudflared` na instância) | Nenhuma porta HTTP aberta: o firewall do Lightsail só deixa a SSH; o HTTPS termina na Cloudflare |
| Domínio | Um só, com DNS na Cloudflare | Ver "Por que um domínio só" abaixo |

**Subdomínios**

```
<domínio>                  → PortfolioHub              (Cloudflare, estático)
www.<domínio>              → 301 para <domínio>       (Redirect Rule da zona)
barbershop.<domínio>       → front do BarberShop       (Cloudflare, estático)
barbershop-api.<domínio>   → Tunnel → barbershop-api:8080   (Lightsail)
pharmacy.<domínio>         → front do Pharmacy         (Cloudflare, estático)
pharmacy-api.<domínio>     → Tunnel → pharmacy-api:80       (Lightsail)
```

- **Por que o `www` só redireciona (07/12/2026):** sem registro no DNS, quem digitava `www.` recebia "servidor não encontrado". Houve um relato assim, no Safari do iPhone. Servir o hub também em `www.` deixaria as janelas das demos em branco: o `frame-ancestors` dos fronts aceita só `https://<domínio>`. Por isso o `www.` responde com um 301 para o domínio raiz, mantendo o caminho. Junto, o *Always Use HTTPS* da zona passou a mandar os fronts e as APIs para `https://`; antes, eles respondiam também em `http://`.
- **Por que `barbershop-api.` e não `api.barbershop.`:** o certificado gratuito da Cloudflare (Universal SSL) cobre o domínio e **um** nível de subdomínio; dois níveis exigem certificado pago.
- **Por que um domínio só:** os cookies de sessão — `bs_token` do BarberShop (`SameSite=Lax`) e o refresh token do Pharmacy (`SameSite=Strict`) — só viajam se hub, front e API forem o mesmo *site*. Subdomínios de um mesmo domínio são o mesmo site. Já `*.pages.dev` (e `*.workers.dev`) é um sufixo público: cada projeto lá seria um site diferente, e os cookies dentro do iframe do hub virariam third-party (bloqueados).

**Dimensionamento (medido localmente, 28/11/2026)**

| Container | Memória |
|-----------|---------|
| BarberShop API | 86–121 MiB |
| Pharmacy API | 76–118 MiB |
| Redis do BarberShop | ~7 MiB (teto de 32 MB, sem persistência); o Pharmacy não usa mais Redis |
| **Total das duas stacks** | **≈ 170–260 MiB** |

Somando `cloudflared`, Docker e o sistema, cabe em 1 GB, com 2 GB de swap de margem (o `deploy/demos/bootstrap.sh` cria). **Nunca compilar no servidor:** as imagens `linux/amd64` são publicadas no GHCR a cada push em `main` e podem ser baixadas sem login:
- `ghcr.io/eduardohanacleto/barbershop-demo-api`
- `ghcr.io/eduardohanacleto/pharmacy-demo-backend`

**Custo estimado:** instância Lightsail de 1 GB, *dual-stack* (com IPv4, necessário para baixar as imagens do GHCR), ~US$ 7/mês com o tráfego incluído no pacote (conferir na página de preços). Sem IP estático nem snapshots: nada entra na instância a não ser a SSH do painel, e nela não há dado a guardar. Cloudflare: US$ 0. **Total ≈ US$ 7/mês**, mais o domínio.

**Requisitos para um projeto poder ser embedado no hub:**
- Enviar `Content-Security-Policy: frame-ancestors https://<domínio do hub>` e **não** enviar `X-Frame-Options: DENY`/`SAMEORIGIN`. Nas duas demos, o build estático gera um arquivo `_headers` (Cloudflare) a partir de `DEMO_FRAME_ANCESTORS`. Um projeto que recusa o iframe carrega como caixa branca, e isso não é detectável de dentro do hub — por isso existe o link "Open ↗" permanente.
- Ser servido em **HTTPS**. Com o hub em HTTPS, um demo em HTTP é bloqueado como conteúdo misto (aparece como Offline).

**Variáveis de produção**

| Onde | Variáveis |
|------|-----------|
| Lightsail — as duas APIs (`/opt/portfolio-demos/.env`, ao lado de [`deploy/demos/docker-compose.yml`](deploy/demos/docker-compose.yml)) | `DOMAIN`, `BARBERSHOP_JWT_KEY`, `PHARMACY_JWT_KEY`, `CLOUDFLARE_TUNNEL_TOKEN`. O compose monta o resto a partir do domínio: CORS (BarberShop: o front e o hub; Pharmacy: o front), as URLs públicas (inclusive a base das URLs de imagem do Pharmacy) e `CF-Connecting-IP` como o IP do visitante |
| Cloudflare — front BarberShop | Worker `barbershop-demo` (Workers Builds pelo Git): root `frontend`, build `npx -y npm@11.13.0 ci && npm run generate:demo`, deploy `npx wrangler deploy` (pasta e fallback de SPA no `frontend/wrangler.jsonc`); variáveis de build `SKIP_DEPENDENCY_INSTALL=1` (o lockfile exige npm 11 e a imagem da Cloudflare traz npm 10), `NODE_VERSION=22`, `NUXT_PUBLIC_API_BASE=https://barbershop-api.<domínio>`, `DEMO_FRAME_ANCESTORS='self' https://<domínio>` |
| Cloudflare — front Pharmacy | Worker `pharmacy-demo` (Workers Builds pelo Git): root `frontend`, build `npm run build`, deploy `npx wrangler deploy` (pasta e fallback de SPA no `frontend/wrangler.toml`); variáveis de build `NODE_VERSION=22`, `VITE_DEMO_MODE=true`, `VITE_API_BASE_URL=https://pharmacy-api.<domínio>`, `VITE_ENABLED_LOCALES=en-NZ,pt-BR`, `DEMO_FRAME_ANCESTORS='self' https://<domínio>` |
| Cloudflare — PortfolioHub | Deploy pelo GitHub Actions (`deploy.yml`), com variáveis do repositório no lugar do `.env` — lista em [CI/CD](#cicd) |

As chaves JWT ficam só no `.env` da instância (fora do git), uma por API: se as duas compartilhassem a mesma chave, um token emitido por uma seria aceito pela outra.

> **Hub já em export estático (05/12/2026):** `output: "export"` gera `out/`, que o `deploy.yml` publica no Pages. Rota desconhecida cai no `404.html` com status 404 (`dynamicParams = false` em `/projects/[slug]`), e os cabeçalhos que o Next não pode mais mandar ficam em `public/_headers`.

---

## CI/CD

Mesmo desenho do Pharmacy-System: `release.yml` encadeia CI e deploy a cada push em `main`, o deploy é um workflow reutilizável que também roda à mão (rollback) e fica **pulado, não falho,** enquanto a Cloudflare não estiver configurada. Toda action está fixada por SHA, nas mesmas versões dos workflows do Pharmacy-System.

```
pull request ──▶ ci.yml
push em main ──▶ release.yml: ci.yml ──▶ deploy.yml: Cloudflare Pages ──▶ smoke test no site no ar
à mão ─────────▶ deploy.yml (commit de main → rollback) · e2e-production.yml (suíte completa)
```

| Workflow | Quando | O que faz |
|----------|--------|-----------|
| `ci.yml` | todo PR; chamado pelo release | **build**: lint, tipos (inclusive os specs E2E), export estático e checagem de que `out/` tem as páginas, o 404 e o `_headers`. **hub**: constrói a imagem Docker (o export atrás do Caddy) e roda `npm run test:e2e:hub` — todo teste E2E que não depende das demos — no desktop, no Pixel 7 e no iPhone 13 mini. Valores de exemplo (`example.com`) no `.env` do build, nunca os dados reais |
| `release.yml` | push em `main` | CI e, se passar, deploy. Releases entram em fila, nunca se cancelam |
| `deploy.yml` | chamado pelo release; ou à mão com o SHA de um commit de `main` | Build com as variáveis do repositório, `wrangler pages deploy` na branch de produção, confere que o site responde e roda o smoke test (`test:e2e:hub`) contra o site no ar — cabeçalhos da Cloudflare incluídos. Rodar com um commit antigo **é o rollback** |
| `e2e-production.yml` | à mão | A suíte inteira (hub + demos, `npm run test:e2e`) contra produção. Fora do release porque entra nas demos e mexe nos dados delas (cada teste apaga o que criou, e as demos resetam a cada 6 h), e as demos têm deploy próprio |

**Testes que precisam das demos** levam a tag `@demos` (`barbershop.spec.ts` e `pharmacy.spec.ts` inteiros, mais o embed e o idioma em `hub.spec.ts` e as demos no celular em `mobile.spec.ts`). `npm run test:e2e:hub` roda o resto: grupos, links, páginas de projeto, cabeçalho, 404 e cabeçalhos de segurança.

**Configuração única (antes do primeiro deploy)**

1. Domínio com DNS na Cloudflare (Próximos Passos, item 9).
2. Projeto do Pages, tipo Direct Upload: `npx wrangler pages project create` (nome, ex. `portfoliohub`; branch de produção `main`). Em *Custom domains*, ligar o domínio raiz.
3. Token da Cloudflare: *Account API tokens → Create Token → Custom token*, permissão **Account · Cloudflare Pages · Edit** e nada mais.
4. GitHub → *Settings → Environments*: criar `production` (de preferência restrito à branch `main`) com o secret `CLOUDFLARE_API_TOKEN`.
5. GitHub → *Settings → Secrets and variables → Actions → Variables* (do repositório). Todas são públicas por natureza — vão parar no HTML:

| Variável | Valor |
|----------|-------|
| `CLOUDFLARE_ACCOUNT_ID` | ID da conta Cloudflare |
| `SITE_URL` | `https://<domínio>` — https, sem barra no fim |
| `BARBERSHOP_LIVE_URL` / `PHARMACY_LIVE_URL` | `https://barbershop.<domínio>` / `https://pharmacy.<domínio>` |
| `OWNER_NAME`, `OWNER_ROLE`, `OWNER_BIO`, `OWNER_PHOTO` | Identidade (vazias mostram placeholder). A foto já está no repositório: `OWNER_PHOTO=/media/owner/photo.jpg` |
| `OWNER_GITHUB_URL`, `OWNER_LINKEDIN_URL`, `OWNER_EMAIL` | Os três links do cabeçalho — o smoke test exige os três |
| `BARBERSHOP_API_URL` / `PHARMACY_API_URL` | Só para o `e2e-production.yml`: `https://barbershop-api.<domínio>` / `https://pharmacy-api.<domínio>` |
| `PAGES_PROJECT` | Nome do projeto do Pages. **É o interruptor do deploy: definir por último** |

O `.env` local continua sendo só para rodar na máquina; o deploy não lê o `.env`, lê essas variáveis.

---

## Demos dos projetos

Cada projeto com backend ganhou um **repositório de demo público**, separado do original: a versão de portfólio vive ali, e o projeto original continua intacto.

| | BarberShop | Pharmacy Storefront |
|---|---|---|
| Repositório | [`BarberShop-Demo`](https://github.com/EduardoHAnacleto/BarberShop-Demo) — API na raiz + front Nuxt em `frontend/` | [`Pharmacy-System-Demo`](https://github.com/EduardoHAnacleto/Pharmacy-System-Demo) — `backend/` + `frontend/` |
| Banco | EF Core InMemory (sem SQL Server) | EF Core InMemory (sem MySQL nem migrator) |
| Integridade | `InMemoryIntegrityInterceptor` recria FKs, cascatas e índices únicos do `schema.sql` (inclusive o filtrado: uma reserva ativa por barbeiro e horário); trava de agenda por barbeiro em processo, no lugar do `sp_getapplock` | — |
| Versão do original | `fix/code-review-2026-08` da API e do front (sincronizado em 30/11/2026) | `claude/cloudflare-ec2` (sincronizado em 30/11/2026): Cloudflare Pages + R2 + Tunnel, Lightsail, i18n completo |
| Redis | Mantido, pequeno (32 MB, sem persistência), esvaziado a cada reset | Nenhum: o original saiu do Redis ao ir para a Cloudflare; o cache de leitura é em memória e esvaziado a cada reset |
| Reset | A cada 6 h e no restart | A cada 6 h e no restart |
| Login de demo | `admin@barbershop.com` / `Admin@123`, `carlos@barbershop.com` / `Worker@123`, `client@barbershop.com` / `Client@123` | `demo` / `portfolio-demo` |
| Docs | `PORTFOLIO_DEMO.md` e `frontend/PORTFOLIO_DEMO.md` | `README_DEMO.md` |

**Como funciona**
- Perfil `ASPNETCORE_ENVIRONMENT=Portfolio`; Development e Production se comportam como antes.
- **Reset sem janela vazia:** cada reset popula um banco InMemory **novo, com nome único**, e só então troca o banco ativo. Requisições em andamento terminam no antigo, que é descartado minutos depois. Ninguém vê a loja vazia ou pela metade.
- **Sessões estáveis:** com a chave JWT fixa, os logins de demo continuam logados entre resets e restarts. No BarberShop, o id e o security stamp das contas de demo são semeados sempre iguais.
- Os logins de demo são compartilhados: não podem ser editados, apagados nem bloqueados por tentativas erradas. No BarberShop, o logout de um visitante não derruba a sessão dos outros.
- E-mail nunca é enviado (só logado); Google sign-in desligado; o WhatsApp do Pharmacy usa número fictício.
- Os fronts de demo são **SPAs estáticos** (Nuxt com `ssr: false` e `nuxt generate`; Vite build): cabem no plano gratuito da Cloudflare sem rodar código no servidor.

> No BarberShop o Redis pequeno ficou: custa ~7 MiB e mantém a arquitetura demonstrada igual à real. O Pharmacy acompanha o original, que trocou o Redis por cache em memória quando a Cloudflare passou a absorver as leituras públicas.
>
> O original do Pharmacy proíbe ser embedado (`frame-ancestors 'none'` no `_headers` do Pages). O build de demo reescreve só essa regra para liberar o hub, e falha se ela mudar de lugar.

**Origem e sincronização**
- Os repositórios de demo nasceram como *worktrees* dos originais (branch `portfolio-demo`, publicada como `main` do repo de demo) e guardam o histórico completo.
- O front do BarberShop entrou em `frontend/` via `git subtree`, também com histórico.
- Para trazer mudanças dos originais: `git pull <repo original> main` e, no BarberShop, `git subtree pull --prefix=frontend <BarberShop-Front> main`. Os comandos exatos estão nos docs de demo. Mudanças em auth, Swagger, forwarded headers ou na validação de agendamento podem conflitar com o código do modo Portfolio.

---

## Projetos no Hub

**In production** — o card leva direto ao site real; sem página, sem embed.

| Projeto | Stack | Link | Código |
|---------|-------|------|--------|
| Kulumi | .NET 9 (monolito modular) + Nuxt 3 + Expo, PostgreSQL, Redis | https://kulumi.app | privado |
| Pharmacy Storefront (FarmaVilmo, loja real) | Vue 3 + ASP.NET Core 9, MySQL 8.4, Cloudflare Pages + R2, Lightsail | https://www.farmavilmo.com (também no botão "Production" da página da demo) | a loja: privado · o produto white-label: público |

**Development & portfolio** — página com demo embedada e read-me.

| Projeto | Stack | Read-me | Demo ao vivo | Código |
|---------|-------|---------|--------------|--------|
| BarberShop | Nuxt.js + .NET API (C#) | ✅ completo, 3 screenshots | ✅ no ar (`barbershop.<domínio>`) · ✅ local (topologia de produção) | público — `BarberShop-Demo` |
| Pharmacy Storefront (demo) | Vue 3 + ASP.NET Core 9 | ✅ completo, 3 screenshots | ✅ no ar (`pharmacy.<domínio>`) · ✅ local (topologia de produção) | público — `Pharmacy-System-Demo` |
| PortfolioHub | Next.js | ✅ com galeria (4 screenshots + GIF) | — o hub não embeda a si mesmo | público |
| HospitalityApp | .NET (monolito modular) + Nuxt + Expo, PostgreSQL, Redis | ✅ a ideia e como está sendo construído; selo "In development" | — ainda não há demo | privado |

HospitalityApp (`status: "in-development"`) ocupa a vaga do antigo placeholder Project Three: o card e a página mostram o selo "In development", e sem `liveUrl` a página não tem janela de demo. Quando houver demo, basta remover o `status` e preencher a demo.

**Idioma:** todas as demos abrem em inglês, inclusive para um navegador em português (BarberShop: sem detecção de idioma no build de demo; Pharmacy: `VITE_ENABLED_LOCALES=en-NZ,pt-BR` no build e `Localization:EnabledLocales` igual na API — o mecanismo do próprio original). O seletor de idioma de cada app continua oferecendo PT.

**Testes E2E (`e2e/`, Playwright):** testam o hub e as duas demos **através da janela embedada do hub**, como o recrutador usa — então cobrem também framing, CORS, cookies entre subdomínios e as URLs de API dos builds. Rodam contra o portfólio já no ar: por padrão a topologia local (`local-prod/`); depois do deploy, `HUB_URL=https://<domínio> npm run test:e2e`. Detalhes e regras (dados compartilhados, rate limit de login) em [`e2e/README.md`](e2e/README.md).

---

## Repositório

- GitHub: [`github.com/EduardoHAnacleto/PortfolioHub`](https://github.com/EduardoHAnacleto/PortfolioHub)
- Visibilidade: público
- Branch principal: `main`

---

## Próximos Passos

1. ~~Escolher framework~~ → **Next.js**
2. ~~Criar estrutura do projeto com Docker~~ → multi-stage, compose com healthcheck (hoje: export estático atrás do Caddy)
3. ~~Implementar Home + página de projeto~~ → com demo embedada, read-me e galeria
4. ~~Criar o perfil `Portfolio` no BarberShop~~ → InMemory + Redis pequeno, reset atômico, logins de demo
5. ~~Publicar as demos~~ → `BarberShop-Demo` e `Pharmacy-System-Demo`, públicos (28/11/2026); Pharmacy entrou no hub no lugar do Project Two
6. Preencher o `.env`: nome, cargo e bio (foto, GitHub, LinkedIn e email já preenchidos no `.env` local — repetir no do deploy). Formação e habilidades ficam no código (`src/components/About.tsx`)
7. ~~Screenshots do BarberShop e do Pharmacy~~ (30/11/2026); ~~Project Three~~ → HospitalityApp, em desenvolvimento (05/12/2026)
8. ~~Export estático do hub~~ e ~~CI/CD~~ (05/12/2026) → ~~configuração única da Cloudflare e do GitHub~~ (07/12/2026), em [CI/CD](#cicd)
9. ~~Registrar o domínio e colocar o DNS na Cloudflare~~ → `eduardohaporthub.com`
10. ~~Lightsail de 1 GB com o `deploy/demos/bootstrap.sh`, o `.env` e `docker compose up -d`~~ (07/12/2026): as duas APIs, o Redis do BarberShop e o `cloudflared` com os dois hostnames de API
11. ~~Cloudflare: o projeto do Pages do hub e os Workers dos dois fronts de demo~~ (07/12/2026), com as variáveis da tabela acima e os subdomínios
12. Validar em produção: ~~iframe, logins, cookies e links~~ (07/12/2026: cada teste da suíte E2E passou contra produção, no desktop e nos dois celulares, e todo link do hub responde); falta ver o reset de 6 h acontecer
13. Iterar design e adicionar mais projetos

**Pendências técnicas conhecidas**
- Suporte a vídeo na galeria implementado, mas nunca testado com um arquivo real
- Os testes das demos (`@demos`) só rodam à mão (`e2e-production.yml`), porque mexem nos dados delas. Uma rodada interrompida no meio deixa ofertas `Offer e2e …` na vitrine da farmácia até o reset, e a rodada seguinte falha no teste do carrinho ([`deploy/README.md`](deploy/README.md), seção 7)
- Antes de o JavaScript carregar (conexões muito lentas), os links da landing pulam em vez de rolar — comportamento de fallback esperado
- Demos: o upgrade dos pacotes com vulnerabilidade alta foi adiado; os refresh tokens do Pharmacy não sobrevivem a um reset (o admin precisa entrar de novo)
- Pharmacy demo: o `og:image` do `index.html` é relativo (`/og-image.jpg`), e quem gera a prévia de um link compartilhado (WhatsApp, LinkedIn) espera uma URL absoluta
