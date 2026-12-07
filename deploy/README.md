# Deploy: hub e fronts na Cloudflare, APIs das demos no Lightsail

```
<domínio>                  → Cloudflare Pages    PortfolioHub         (GitHub Actions)
barbershop.<domínio>       → Cloudflare Workers  front do BarberShop  (Workers Builds, pelo Git)
pharmacy.<domínio>         → Cloudflare Workers  front da farmácia    (Workers Builds, pelo Git)
barbershop-api.<domínio>   → Tunnel → Lightsail: barbershop-api:8080 (+ Redis)
pharmacy-api.<domínio>     → Tunnel → Lightsail: pharmacy-api:80
```

Só as duas APIs precisam de um processo rodando, e ficam numa instância
pequena do Lightsail, sem nenhuma porta HTTP aberta: o `cloudflared` sai da
instância até a Cloudflare e traz as requisições de volta. Todo o resto é
arquivo estático servido da borda da Cloudflare: o hub no Pages, os fronts das
demos como Workers só de arquivos estáticos (*static assets*), sem código de
servidor.

Troque `<domínio>` pelo domínio do portfólio em todos os passos. Tudo fica sob
**ele**: os cookies de sessão das demos (`bs_token` do BarberShop, `SameSite=Lax`;
o refresh token da farmácia, `SameSite=Strict`) só viajam entre hub, front e API
se os três forem o mesmo *site*, e subdomínios de um domínio são o mesmo site.
Em `*.pages.dev` ou `*.workers.dev`, dentro do iframe do hub, eles virariam cookies de terceiros e
seriam bloqueados. Os subdomínios das APIs são `barbershop-api.`, e não
`api.barbershop.`, porque o certificado gratuito da Cloudflare cobre só um nível.

**Uma instância só para as demos, separada da FarmaVilmo.** A produção da
farmácia tem dados reais. As demos têm logins de admin públicos, e qualquer
visitante pode usá-los. Numa instância à parte, nada do que acontecer numa demo
chega perto daqueles dados. Também ganham um túnel próprio.

A ordem é a destas seções: cada uma deixa pronto o que a próxima pede.

---

## Custo esperado

| Peça | Custo |
|---|---|
| Lightsail, 1 GB, **com IPv4** (*dual-stack*) | cerca de US$ 7/mês; confira na [página de preços](https://aws.amazon.com/lightsail/pricing) |
| Cloudflare: Pages, Workers (só arquivos estáticos), Tunnel, DNS, certificados | gratuitos |
| GitHub Actions e GHCR | gratuitos (repositórios públicos) |
| Domínio | o preço do registro; na Cloudflare Registrar, o preço de custo |

**Não use o plano só IPv6**, mesmo mais barato: o GHCR ainda não responde por
IPv6, e a instância não conseguiria baixar as imagens.

O consumo medido das duas stacks fica em 170–260 MiB (as duas APIs, o Redis do
BarberShop e o `cloudflared`), então 1 GB sobra, com 2 GB de swap de margem. O
Lightsail só tem instâncias x86, e as imagens já saem `linux/amd64`: nada é
compilado no servidor.

Não precisa de IP estático nem de snapshots: ninguém se conecta à instância a
não ser você pelo SSH do painel, e nela não há dado nenhum a guardar. As demos
recomeçam do zero a cada 6 horas e a cada restart. O único arquivo que não está
no git é o `.env`; guarde os valores dele no seu gerenciador de senhas.

---

## 0. Antes de começar

- Este diretório (`deploy/demos/`) precisa estar na `main` do PortfolioHub: a
  instância baixa o script e o compose de lá.
- A `main` do Pharmacy-System-Demo precisa ter o `frontend/wrangler.toml` sem
  `pages_build_output_dir` (seção 5 explica).
- As imagens das APIs já estão publicadas e públicas:
  `ghcr.io/eduardohanacleto/barbershop-demo-api` e
  `ghcr.io/eduardohanacleto/pharmacy-demo-backend`. Cada push na `main` de uma
  demo publica uma nova (`latest` e `sha-<curto>`).

---

## 1. O domínio na Cloudflare

Se ainda não tem o domínio: **Domain Registration › Register Domains**, no painel
da Cloudflare. Se já tem em outro registrador: **Add a domain** e troque os
nameservers lá pelos dois que a Cloudflare mostrar. Espere o status ficar
**Active** antes de seguir.

Pages, Workers e Tunnel usam certificados da própria Cloudflare; o único ajuste
em SSL/TLS é ligar **SSL/TLS › Edge Certificates › Always Use HTTPS**. Sem ele,
o Pages manda o hub para `https://` sozinho, mas os fronts das demos e as APIs
respondem também em `http://`, sem criptografia. E o cookie de sessão da
farmácia, que é `Secure` e `SameSite=Strict`, não acompanha uma página aberta
em `http://pharmacy.` chamando `https://pharmacy-api.`: com esquemas
diferentes, os dois endereços já não são o mesmo *site* para o navegador.

---

## 2. O Tunnel

1. **Networking › Tunnels › Create a tunnel**, tipo *cloudflared*, nome
   `portfolio-demos`.
2. Na tela de instalação, escolha **Docker** e copie só o **token**: o valor
   longo depois de `--token`. Não rode o comando mostrado; o compose da
   instância roda o `cloudflared`. O token é a credencial inteira do túnel:
   ele vai para o `.env` da instância e para mais nenhum lugar.
3. No túnel, **Routes › Add route › Published application**, duas vezes:

   | Subdomain | Domain | Service URL |
   |---|---|---|
   | `barbershop-api` | `<domínio>` | `http://barbershop-api:8080` |
   | `pharmacy-api` | `<domínio>` | `http://pharmacy-api:80` |

   O painel cria os registros DNS sozinho. As URLs usam os nomes dos serviços
   no [`demos/docker-compose.yml`](demos/docker-compose.yml), que o `cloudflared`
   alcança pela rede interna do Docker.

O túnel aparece como *Inactive* até a instância subir o `cloudflared` (seção 4).

---

## 3. A instância no Lightsail

No console do Lightsail, **Create instance**:

- **Region:** Sydney (`ap-southeast-2`). Cada clique numa demo vai até a API,
  sem cache na borda, então a distância pesa. Sydney é a região mais perto da
  Nova Zelândia e da Austrália.
- **Platform:** Linux/Unix · **Blueprint:** *OS Only* › **Ubuntu 24.04 LTS**
- **Launch script** (*Add launch script*):

  ```bash
  #!/bin/bash
  curl -fsSL https://raw.githubusercontent.com/EduardoHAnacleto/PortfolioHub/main/deploy/demos/bootstrap.sh | bash
  ```

  O [`bootstrap.sh`](demos/bootstrap.sh) instala o Docker pelo repositório
  oficial, cria 2 GB de swap, liga as atualizações de segurança automáticas
  (com reboot às 15:00 UTC, de madrugada na Nova Zelândia, quando o kernel
  pede), deixa o SSH só com chave e cria `/opt/portfolio-demos` com o compose e
  um `.env` vazio. Não sobe as demos: isso espera o `.env`. Pode ser rodado de
  novo sem estragar nada, e nunca mexe num `.env` preenchido.
- **SSH key:** a padrão da região serve; você vai entrar pelo navegador.
- **Plan:** *Dual-stack* (com IPv4), **1 GB**.
- **Name:** `portfolio-demos`.

Depois que ela estiver *Running*, em **Networking**:

- **IPv4 Firewall:** apague a regra **HTTP (80)** e mantenha a **SSH (22)**. As
  APIs não recebem nada de fora a não ser pelo túnel. Se quiser fechar mais,
  edite a SSH, marque *Restrict to IP address* e deixe liberado o SSH pelo
  navegador do Lightsail (*Lightsail browser SSH/RDP*); nenhum outro sistema
  entra na instância.
- **IPv6 Firewall:** o mesmo.

---

## 4. O `.env` e a primeira subida

Entre pelo botão **Connect using SSH** do painel. Confira que o bootstrap
terminou:

```bash
sudo tail -n 3 /var/log/cloud-init-output.log
```

A última linha começa com `Next: fill in /opt/portfolio-demos/.env`. Se ainda
não aparece, espere um ou dois minutos.

Gere as duas chaves JWT, uma de cada vez (cada API tem a sua: um token assinado
por uma não pode abrir a outra):

```bash
openssl rand -base64 64 | tr -d '\n'; echo
```

E preencha o `.env`:

```bash
nano /opt/portfolio-demos/.env
```

| Chave | Valor |
|---|---|
| `DOMAIN` | o domínio, sem `https://` nem barra: `exemplo.com` |
| `BARBERSHOP_JWT_KEY` | a primeira chave gerada |
| `PHARMACY_JWT_KEY` | a segunda |
| `CLOUDFLARE_TUNNEL_TOKEN` | o token da seção 2 |

As outras duas linhas (`*_API_IMAGE`) ficam vazias. O arquivo é seu, com modo
600, e nunca vai para o git.

Suba as demos:

```bash
cd /opt/portfolio-demos
docker compose pull
docker compose up -d
docker compose ps
```

Em cerca de um minuto, os três serviços com healthcheck aparecem `healthy`, e o
túnel fica **Healthy** no painel da Cloudflare. Se o `docker` reclamar de
permissão, feche a janela do SSH e abra outra: o usuário entrou no grupo
`docker` durante o bootstrap, e só uma sessão nova enxerga isso.

Da sua máquina:

```powershell
curl.exe -s https://barbershop-api.<domínio>/health
curl.exe -s https://pharmacy-api.<domínio>/health/ready
```

As duas respondem `Healthy`.

---

## 5. Os fronts das demos como Workers

Cada front é um Worker só de arquivos estáticos (*static assets*), construído
pelo Workers Builds a partir do repositório da demo a cada push na `main`. Não
há token nem workflow para configurar. O que o `wrangler deploy` publica, e como
(a pasta, e o fallback de SPA que manda `index.html` para links profundos como
`/admin/workers`), está no arquivo de configuração de cada repositório:
`frontend/wrangler.jsonc` no BarberShop, `frontend/wrangler.toml` na farmácia.

Para cada um: **Workers & Pages › Create application › Import a repository**.
Na primeira vez, autorize o app da Cloudflare no GitHub só para os dois
repositórios de demo. Escolha o repositório e preencha as tabelas abaixo. O
diretório raiz fica em *Advanced settings* (às vezes aparece como *Path*).

**As variáveis são de build, não do Worker.** O Worker tem dois lugares com
nomes parecidos, e só um serve aqui:

- **Settings › Build › Build variables and secrets**: as que o comando de build
  enxerga. **As das tabelas vão aqui.**
- **Settings › Variables and Secrets**: as do Worker em execução. Um front só
  de arquivos estáticos não as usa. Salvar uma cria uma versão nova do Worker,
  mas o build nunca as vê.

Se o formulário de criação não oferecer variáveis, crie o Worker assim mesmo,
adicione-as em **Settings › Build** e rode o build de novo (como, em *Nos
dois*, abaixo). Esse primeiro build sem variáveis não serve para nada:

- no BarberShop, ele falha já na instalação (o erro está explicado abaixo);
- na farmácia, ele passa, mas gera a loja comum: sem modo demo, chamando a API
  no próprio endereço do front e recusando ser embutida no hub.

**O nome do Worker tem que ser exatamente o `name` do arquivo de configuração**
(`barbershop-demo`, `pharmacy-demo`); com outro nome o build falha com *The name
in your Wrangler configuration file … must match the name of your Worker*. Um
Worker criado antes com outro nome: apague-o (**Settings › Delete**) e crie de
novo.

Depois do primeiro deploy, ligue o subdomínio em **Settings › Domains & Routes ›
Add › Custom domain**. A Cloudflare cria o registro DNS sozinha.

### BarberShop (`BarberShop-Demo`)

| Campo | Valor |
|---|---|
| Project name | `barbershop-demo` |
| Build command | `npx -y npm@11.13.0 ci && npm run generate:demo` |
| Deploy command | `npx wrangler deploy` (o padrão) |
| Root directory / Path | `frontend` |

| Variável de build | Valor |
|---|---|
| `NODE_VERSION` | `22` |
| `SKIP_DEPENDENCY_INSTALL` | `1` |
| `NUXT_PUBLIC_API_BASE` | `https://barbershop-api.<domínio>` |
| `DEMO_FRAME_ANCESTORS` | `'self' https://<domínio>` |

Custom domain: `barbershop.<domínio>`.

O lockfile do front exige o npm 11, e a imagem de build da Cloudflare traz o
10, por isso a instalação automática fica desligada
(`SKIP_DEPENDENCY_INSTALL`) e o comando de build instala com o npm 11
(detalhes em `frontend/PORTFOLIO_DEMO.md` do repositório). Um log que para em
`npm error Missing: commander@13.1.0 from lock file`, logo na instalação, quer
dizer que ela rodou com o npm 10: `SKIP_DEPENDENCY_INSTALL` e `NODE_VERSION`
não estão nas variáveis **de build**. O script do build fixa o preset estático
do Nuxt: sem isso, ele detecta o Workers Builds e gera uma configuração de
servidor que o `wrangler deploy` seguiria no lugar do `wrangler.jsonc`.

### Farmácia (`Pharmacy-System-Demo`)

| Campo | Valor |
|---|---|
| Project name | `pharmacy-demo` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` (o padrão) |
| Root directory / Path | `frontend` |

| Variável de build | Valor |
|---|---|
| `NODE_VERSION` | `22` |
| `VITE_DEMO_MODE` | `true` |
| `VITE_API_BASE_URL` | `https://pharmacy-api.<domínio>` |
| `VITE_ENABLED_LOCALES` | `en-NZ,pt-BR` |
| `DEMO_FRAME_ANCESTORS` | `'self' https://<domínio>` |

Custom domain: `pharmacy.<domínio>`.

O nome `pharmacy-demo` é de propósito: o projeto da loja real se chama
`storefront`, e um nome é único na conta.

### Nos dois

- `DEMO_FRAME_ANCESTORS` é o que deixa o hub, e só ele, embutir a demo: o build
  escreve essa lista no `_headers` como `frame-ancestors`, e o Worker aplica o
  `_headers` como o Pages aplicava. Sem ela, a demo aparece como uma caixa
  branca dentro do hub.
- As variáveis entram no build, não no navegador em tempo de execução: depois
  de mudar uma, construa de novo. Em **Deployments › View build history**
  (no fim da página), abra os três pontos do último build e escolha **Retry
  build**. O retry usa as configurações de agora. Isso é mais garantido que um
  commit vazio, que neste deploy não disparou build nenhum.
- Confira os valores no log, letra por letra. Um domínio digitado errado gera
  um build verde e um front que não acha a API nem abre no hub. O build do
  BarberShop imprime o que usou:

  ```
  [generate:demo] API: https://barbershop-api.<domínio>
  [generate:demo] frame-ancestors: 'self' https://<domínio>
  ```

  O da farmácia não imprime nada. Confira o resultado no ar (fim desta seção).
- O log certo termina com `npx wrangler deploy` lendo os arquivos da pasta de
  saída (`Read … files from the assets directory`). *Could not detect a
  directory containing static files* quer dizer que o diretório raiz não está
  em `frontend`.
- Opcional: em **Settings › Build › Build watch paths**, incluir só
  `frontend/*`, para um push só na API não reconstruir o front. Em **Branch
  control**, as builds de branches que não são a `main` geram só versões de
  preview; desligue-as se não quiser.

Confira: `https://barbershop.<domínio>` e `https://pharmacy.<domínio>` abrem a
demo em inglês, um link profundo recarregado (por exemplo `/admin`) não dá 404,
e o login de demo de cada uma funciona. E que só o hub pode embutir cada front:

```powershell
curl.exe -sI https://pharmacy.<domínio>/ | findstr /i "frame-ancestors x-frame-options"
```

A resposta tem `frame-ancestors 'self' https://<domínio>` e nenhum
`X-Frame-Options`. Com o mesmo comando no `barbershop.<domínio>`, o resultado é
igual.

---

## 6. O hub

O hub é publicado pelo GitHub Actions do próprio repositório
([`release.yml`](../.github/workflows/release.yml) →
[`deploy.yml`](../.github/workflows/deploy.yml)), não pelo build do Pages: o CI
roda antes, e depois do deploy um teste confere o site no ar. Até a variável
`PAGES_PROJECT` existir, o deploy fica *pulado*, não falho.

1. **O projeto do Pages**, do tipo Direct Upload, na sua máquina:

   ```powershell
   npx --yes wrangler@4.168.0 login
   npx --yes wrangler@4.168.0 pages project create portfoliohub --production-branch main
   ```

   Depois, no painel, **Workers & Pages › portfoliohub › Custom domains**:
   `<domínio>` (o domínio raiz). Se o `portfoliohub` não aparecer na lista de
   **Workers & Pages** (aqui ela mostrava só os dois Workers), abra o projeto
   direto em `https://dash.cloudflare.com/<account-id>/pages/view/portfoliohub`.
   Enquanto o domínio não estiver ligado, com o certificado emitido, ele
   responde **522**, e o passo *Check the site answers* do deploy falha. Ligue o
   domínio antes do primeiro deploy (passo 5), ou rode o deploy de novo depois.
2. **O token do deploy:** **My Profile › API Tokens › Create Token › Custom
   token**, permissão **Account › Cloudflare Pages › Edit** e nada mais.
3. **GitHub › PortfolioHub › Settings › Environments:** crie `production`
   (restrito à branch `main`) com o secret `CLOUDFLARE_API_TOKEN` = o token do
   passo 2.
4. **Settings › Secrets and variables › Actions › Variables**, na aba
   **Repository variables**, não no environment `production`. O `if:` que liga
   o deploy e o job do smoke test não leem variáveis de environment: com elas
   lá, o deploy fica *pulado*. Todas são públicas por natureza: vão parar no
   HTML.

   | Variável | Valor |
   |---|---|
   | `CLOUDFLARE_ACCOUNT_ID` | o Account ID da conta (o `wrangler whoami` mostra, e o painel também, na página da conta) |
   | `SITE_URL` | `https://<domínio>`, sem barra no fim |
   | `BARBERSHOP_LIVE_URL` | `https://barbershop.<domínio>` |
   | `PHARMACY_LIVE_URL` | `https://pharmacy.<domínio>` |
   | `OWNER_NAME` | `Eduardo H. Anacleto` |
   | `OWNER_ROLE` | opcional: vazio usa "Software Engineer and Data Scientist" |
   | `OWNER_BIO` | o texto da bio, igual ao do `.env` local |
   | `OWNER_PHOTO` | `/media/owner/photo.jpg` |
   | `OWNER_GITHUB_URL`, `OWNER_LINKEDIN_URL`, `OWNER_EMAIL` | os três links do cabeçalho, iguais aos do `.env` local; o teste pós-deploy exige os três |
   | `BARBERSHOP_API_URL` | `https://barbershop-api.<domínio>` (só para a suíte E2E contra produção) |
   | `PHARMACY_API_URL` | `https://pharmacy-api.<domínio>` (idem) |
   | `PAGES_PROJECT` | `portfoliohub`. **É o interruptor do deploy: defina por último** |

5. **O primeiro deploy:** **Actions › Deploy › Run workflow**, com o SHA
   completo (40 caracteres) do último commit da `main`. Na lista de commits do
   GitHub, o botão de copiar ao lado de cada commit copia o SHA inteiro. Na sua
   máquina:

   ```powershell
   git fetch origin
   git rev-parse origin/main
   ```

   Daí em diante, todo push na `main` publica sozinho.

**O `www`.** Sem nada configurado, `www.<domínio>` nem existe no DNS, e o
navegador diz que o endereço não foi encontrado. Ele deve **redirecionar** para
o domínio raiz, não servir o hub também: as demos só aceitam ser abertas dentro
de `https://<domínio>` (o `frame-ancestors` dos fronts), então em `www.` as
janelas das demos ficariam em branco. Na zona do domínio:

1. **DNS › Records › Add record:** tipo `AAAA`, nome `www`, IPv6 `100::`, proxy
   **ligado** (nuvem laranja). O endereço não leva a lugar nenhum de propósito:
   o registro só existe para a requisição chegar à Cloudflare, que responde com
   o redirecionamento antes de procurar qualquer servidor. O certificado
   universal da zona já cobre `www.`.
2. **Rules › Create rule › Redirect Rule**, nome `www para o domínio raiz`:

   | Campo | Valor |
   |---|---|
   | *When incoming requests match* | **Wildcard pattern**, *Request URL* `http*://www.<domínio>/*` |
   | *Target URL* | `https://<domínio>/${2}` |
   | *Status code* | `301` |
   | *Preserve query string* | ligado |

   O `http*` pega `http://` e `https://`, então a regra funciona mesmo com o
   *Always Use HTTPS* desligado. Com ele ligado, o `http://www.` continua indo
   direto para `https://<domínio>`, num salto só. `${2}` é o caminho, o segundo `*`:
   `www.<domínio>/projects/pharmacy` cai na mesma página do domínio raiz. Os
   `${n}` contam os `*` do *Request URL* da esquerda para a direita: escrito com
   `https://`, ele tem um `*` só, o caminho vira `${1}`, e o `${2}` é recusado
   com *Out of bounds replacement reference*.

---

## 7. Conferir tudo junto

- `https://<domínio>` abre o hub, e as páginas do BarberShop e da farmácia
  mostram a demo funcionando dentro da janela, com login.
- O `www` e o `http://` redirecionam. Cada linha mostra onde o endereço termina,
  depois de seguir os redirecionamentos: tem de ser `200` num `https://` sem
  `www`, com o caminho e o `?a=1` preservados:

  ```powershell
  foreach ($u in "http://www.<domínio>/projects/pharmacy?a=1", "https://www.<domínio>/", "http://pharmacy.<domínio>/", "http://barbershop-api.<domínio>/api/demo") { curl.exe -sL -o NUL -w "%{http_code} $u -> %{url_effective}`n" $u }
  ```
- A suíte E2E inteira contra produção: **Actions › E2E (production) › Run
  workflow**. Ela entra nas demos através do hub, como um recrutador: framing,
  CORS, cookies entre subdomínios e as URLs de API dos builds. Ou da sua
  máquina:

  ```powershell
  $env:HUB_URL = "https://<domínio>"
  $env:BARBERSHOP_API_URL = "https://barbershop-api.<domínio>"
  $env:PHARMACY_API_URL = "https://pharmacy-api.<domínio>"
  npm run test:e2e
  ```

  O login da farmácia tem limite de 10 por 5 minutos por IP: rodar a suíte
  várias vezes seguidas esbarra nele.

  Cada teste apaga o que criou, mas só se chegar ao fim. Uma rodada
  interrompida (a rede caiu, um Ctrl+C) deixa na vitrine da farmácia as ofertas
  `Offer e2e …` que criou. A rodada seguinte falha no teste do carrinho, que
  encontra duas ofertas com o mesmo nome. Arquive-as no admin da farmácia
  (login de demo) ou espere o reset de 6 horas.

---

## 8. No dia a dia

### Atualizar as APIs

Um push na `main` de uma demo publica a imagem nova, e o Workers Builds
reconstrói o front sozinho. A API só muda quando você manda, pelo SSH do painel:

```bash
cd /opt/portfolio-demos
docker compose pull
docker compose up -d
```

O compose recria só o serviço cuja imagem mudou. A demo volta ao estado
semeado, como em qualquer restart, e os logins de demo continuam valendo,
porque as chaves JWT são fixas.

### Voltar a uma versão anterior de uma API

No `.env`, aponte a imagem para a tag daquele commit (a aba **Packages** do
repositório da demo lista as tags `sha-<curto>`):

```bash
BARBERSHOP_API_IMAGE=ghcr.io/eduardohanacleto/barbershop-demo-api:sha-1a2b3c4
```

e rode `docker compose up -d`. Esvazie a linha para voltar a seguir a `main`.
No Worker de um front, **Deployments › (uma versão antiga) › Rollback** faz o
mesmo. O hub volta com **Actions › Deploy › Run workflow** e o SHA de um commit
antigo da `main`.

### Ver o que está rodando

```bash
cd /opt/portfolio-demos
docker compose ps
docker compose logs --tail 50 barbershop-api   # ou pharmacy-api, cloudflared
free -m                                        # memória e swap
```

### Mudou o compose no repositório

O bootstrap baixa a versão nova e deixa o `.env` como está:

```bash
curl -fsSL https://raw.githubusercontent.com/EduardoHAnacleto/PortfolioHub/main/deploy/demos/bootstrap.sh | sudo bash
cd /opt/portfolio-demos && docker compose up -d
```

### Trocar uma chave JWT ou o token do túnel

Gere o valor novo, troque no `.env` e rode `docker compose up -d`. Uma chave
JWT nova desloga quem estava logado naquela demo. Se o token do túnel vazar,
renove-o na página do túnel no painel. Se não achar a opção, apague o túnel e
crie outro pela seção 2, com as mesmas duas rotas. Em qualquer caso, o token
antigo para de valer.

### Atualizações do servidor

As de segurança são automáticas, com reboot às 15:00 UTC quando precisam, e os
containers voltam sozinhos. Para uma versão nova do Ubuntu, crie uma instância
nova pelo mesmo caminho e apague a antiga: nada nela precisa ser migrado além
do `.env`.
