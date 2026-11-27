# PortfolioHub

Um hub central de portfólio onde recrutadores podem explorar, entender e **testar ao vivo** os projetos do desenvolvedor — tudo em um único lugar.

---

## Conceito

O recrutador acessa o PortfolioHub, visualiza os projetos disponíveis em cards, escolhe um para explorar, e é levado a uma página dedicada onde o projeto é **carregado via iframe** para interação real. Cada projeto tem uma descrição, stack tecnológica, e link para o repositório no GitHub.

O objetivo é eliminar a fricção: em vez de o recrutador ter que clonar, rodar ou procurar deploys espalhados, ele testa direto no hub.

---

## Fluxo do Usuário

```
Landing Page
  └─ Grid de cards de projetos
       └─ Clica em um projeto
            └─ Página do projeto
                 ├─ Descrição, stack, link GitHub
                 └─ Iframe → projeto rodando no VPS
```

---

## Funcionalidades Core

- **Home/Landing page**: apresentação do desenvolvedor + grid de projetos
- **Card de projeto**: nome, descrição curta, stack, thumbnail/screenshot, botão "Testar"
- **Página do projeto**: descrição detalhada, stack completa, link GitHub, iframe do projeto rodando
- **Navegação**: botão voltar para a home
- **Responsividade**: funcional em desktop (foco do recrutador) e mobile

---

## Tech Stack (PortfolioHub)

**Runtime**: Node.js  
**Framework**: Next.js (React)  
**Estilização**: Tailwind CSS  
**Design**: Dark/Tech — fundo escuro, tipografia limpa, cor de acento (verde neon, azul elétrico ou ciano)  
**Container**: Docker (consistente com os demais projetos)

> Next.js escolhido sobre Nuxt.js por peso no mercado de AU/NZ (React dominante em vagas). Vue/Nuxt já está demonstrado no BarberShop-Front.

---

## Hosting — VPS Hetzner CX32

**Decisão:** VPS único para hospedar o PortfolioHub e todos os projetos embedados.

**Por quê VPS:**
- Um servidor fixo (~$9/mês) suporta N projetos sem custo adicional por projeto
- Processos persistentes — sem cold start, sem sleep
- Docker Compose por projeto, nginx como reverse proxy central
- SSL gratuito com Let's Encrypt

**Servidor escolhido:** Hetzner CX32
| Spec | Valor |
|------|-------|
| vCPU | 4 |
| RAM | 8GB |
| Storage | 80GB SSD |
| Bandwidth | 20TB/mês |
| Preço | ~€8,49/mês (~$9) |

---

## Arquitetura no VPS

```
Hetzner CX32
  │
  ├── nginx (porta 80/443) ← reverse proxy + SSL (Let's Encrypt)
  │
  ├── portfoliohub          → portfoliohub.com
  ├── barbershop-front      → barbershop.portfoliohub.com
  ├── barbershop-api        → api.barbershop.portfoliohub.com
  └── [projeto-N]-...       → [projeto].portfoliohub.com
```

Cada projeto tem seu próprio `docker-compose.yml` e é exposto via subdomínio. O nginx roteia pelo domínio e termina o SSL.

---

## Estratégia de Dados para Demo

Projetos com banco de dados (ex: BarberShop com SQL Server) utilizarão **EF Core InMemory** no ambiente de portfólio:

- Sem container de banco de dados → menos RAM consumida no VPS
- Dados pré-populados com seed ao iniciar
- Reset automático a cada redeploy — recrutadores não veem dados uns dos outros
- A arquitetura .NET (Clean Architecture, EF Core, JWT, Redis) permanece visível e funcional

> Alteração planejada no BarberShop: trocar `SQL Server` por `InMemory` e `Redis` por `IMemoryCache` no perfil de ambiente `Portfolio`. O projeto original não será afetado.

---

## Projetos no Hub

| Projeto | Frontend | Backend | Storage (demo) |
|---------|----------|---------|----------------|
| BarberShop | Nuxt.js (Vue) | .NET API (C#) | EF Core InMemory |
| *(outros a definir)* | | | |

---

## Repositório

- Nome: `PortfolioHub`
- GitHub: `github.com/[username]/PortfolioHub`
- Visibilidade: público

---

## Próximos Passos

1. ~~Escolher framework~~ → **Next.js**
2. Criar estrutura do projeto com Docker
3. Configurar nginx como reverse proxy
4. Implementar Home + página de projeto (iframe)
5. Adaptar BarberShop para InMemory (ambiente portfolio)
6. Fazer deploy no VPS e validar iframe funcionando
7. Iterar design e adicionar mais projetos
