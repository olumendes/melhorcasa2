# Melhor Casa

Carteira para corretores, imobiliárias pequenas e quem acompanha imóvel da Caixa. Os anúncios entram por cadastro ou planilha. Cada conta só vê os próprios dados. A assinatura é um plano de R$ 79/mês, com 14 dias de teste, e o pagamento fica na Hotmart.

O produto não coleta anúncio de portal. ZAP, OLX e afins ficaram de fora de propósito: os termos desses sites não permitem robô.

## Rodar neste computador

É preciso Node.js 22 ou mais novo.

```bash
npm install
npm run dev
```

Abra http://localhost:8081.

Um cadastro novo fica **pendente** e não entra na ferramenta. A tela pede o acesso no WhatsApp do Luan. Quem está em `ADMIN_EMAILS` (e o e-mail `oluanmendes@gmail.com`, mesmo sem a variável) vê o painel Acessos para iniciar o teste de 14 dias, ativar o plano ou bloquear.

Na primeira vez o servidor cria `data/melhor-casa.sqlite` (fora do Git) e uma conta de demonstração já liberada, só neste modo de desenvolvimento:

| Quem | E-mail | Senha |
| --- | --- | --- |
| Corretora | demo@melhorcasa.app | demonstracao |
| Cliente dela | marina@clientes.melhorcasa.app | marina123 |

A senha da demonstração só aparece na tela de login quando o site está em localhost. Não ligue `SEED_DEMO` em produção. Para recomeçar do zero, apague a pasta `data/` e suba o servidor de novo.

Também dá para criar outra conta em “Começar teste”. Ela nasce pendente, pede o acesso no WhatsApp e não vê a carteira da demonstração.

Comandos:

```bash
npm test
npm run typecheck
npm run build
npm start
```

`npm start` sobe o build de produção na porta 3000, com o mesmo banco local. Ele não cria a conta de demonstração, a menos que `SEED_DEMO=true`.

## O que dá para fazer

- Cadastrar imóvel, importar CSV ou Excel (vírgula ou ponto e vírgula) e exportar Excel.
- Marcar destaque, ordenar a prioridade e ver a nota de encaixe no perfil do cliente.
- Modo Match: destaque do corretor + curtida do cliente.
- Curtidas e rejeitadas por pessoa.
- Leilões da Caixa pela lista que você baixa no site de venda de imóveis da Caixa e importa aqui. Os cartões “exemplo” são fictícios.
- Alertas de perfil e de match.
- Cofrinho com estimativa de entrada. Os percentuais são uma conta de planejamento, não a alíquota oficial da cidade.
- Pedido de demonstração na página inicial.

Planilhas de exemplo: `/exemplos/carteira-exemplo.csv` e `/exemplos/lista-caixa-exemplo.csv`.

## Variáveis de ambiente

Copie `.env.example` para `.env`. O Vite lê esse arquivo no `npm run dev` e não manda o hottok para o navegador.

| Variável | Onde | Para que serve |
| --- | --- | --- |
| `HOTMART_CHECKOUT_URL` | servidor e Pages | Link público de pagamento. Aparece em Preços e na Conta. |
| `HOTMART_HOTTOK` | só no servidor | Segredo do webhook. Sem ele, `/api/webhooks/hotmart` responde 503. |
| `HOTMART_PRODUCT_ID` | servidor | Opcional. Ignora evento de outro produto. |
| `ADMIN_EMAILS` | servidor | Outros e-mails que liberam cadastros, separados por vírgula. `oluanmendes@gmail.com` entra sempre. No `npm run dev`, a conta de demonstração também é admin. |
| `WHATSAPP_ACCESS_NUMBER` | servidor | Número do WhatsApp do pedido de acesso, só dígitos. Padrão `5531988131611`. |
| `SEED_DEMO` | servidor | Só para um banco de teste. Não use no site público. |

No Cloudflare Pages, as mesmas chaves ficam em Settings → Variables and Secrets. `HOTMART_HOTTOK` deve ser secret. As outras podem ser texto simples. Não grave esses valores no código.

## Hotmart, sem CNPJ

A Hotmart permite cadastro de pessoa física. O fluxo previsto:

1. A pessoa cria a conta no Melhor Casa. Ela fica pendente e pede acesso no WhatsApp.
2. O admin libera o teste de 14 dias ou ativa o plano. Se ela pagar na Hotmart com o mesmo e-mail, o webhook também ativa a conta.
3. A Hotmart envia um POST para `https://SEU-DOMINIO/api/webhooks/hotmart` com o cabeçalho `X-HOTMART-HOTTOK`.
4. `PURCHASE_APPROVED`, `PURCHASE_COMPLETE` e `SUBSCRIPTION_RENEWAL` marcam a conta como ativa.
5. `PURCHASE_CANCELED`, `PURCHASE_REFUNDED`, `PURCHASE_CHARGEBACK`, `PURCHASE_PROTEST` e `SUBSCRIPTION_CANCELLATION` cancelam o acesso.
6. `PURCHASE_DELAYED` e `PURCHASE_OVERDUE` deixam a conta em atraso, também sem acesso à carteira.
7. Se o pagamento chegar antes do cadastro, o status fica guardado e vale quando o e-mail se registrar.

No painel da Hotmart, cadastre a URL do webhook na versão 2.0 e copie o hottok para `HOTMART_HOTTOK`. Se você preencher `HOTMART_PRODUCT_ID`, use o id numérico do produto.

O Melhor Casa não cobra cartão. Ele só reage ao aviso da Hotmart.

## Publicar no Cloudflare Pages + D1

Isto ainda não foi publicado. Se o projeto `melhorcasa` já publica o branch `main` sozinho, um merge sobe para o ar. Confira o projeto antes de juntar.

1. `npx wrangler login`
2. `npx wrangler d1 create melhor-casa`
3. Troque `database_id` em `wrangler.toml` pelo id que o comando mostrar. O binding precisa se chamar `DB`.
4. No Pages, aponte o repositório para este projeto (ou use o que já existe).
   - Comando de build: `npm run build:client`
   - Pasta de saída: `dist/spa`
   - Node: 22 (`NODE_VERSION=22`, se o painel pedir)
5. A pasta `functions/` na raiz vira a API. O arquivo `public/_redirects` manda as outras rotas para o `index.html`.
6. Grave as variáveis da tabela acima. Não defina `SEED_DEMO`.
7. O banco vazio cria as tabelas na primeira visita. Não há passo manual de SQL. O binding `DB` é lido em cada requisição, tanto no D1 quanto no SQLite de Durable Object do Worker de teste. Fotos enviadas pelo corretor ficam nesse banco, em pedaços, sem R2. Uma URL http(s) também serve.

Deploy manual, quando você quiser:

```bash
npm run build:client
npx wrangler pages deploy dist/spa
```

O `npm run dev` não usa o D1. Ele usa SQLite no disco, com a mesma API.

## O que saiu

- Coleta de ZAP, OLX e outros portais, inclusive os scripts Python e o túnel temporário.
- Login que guardava a senha no navegador.
- O título “Hello world project”.
- O arquivo `.env` que estava no Git, com a variável `VITE_PUBLIC_BUILDER_KEY`. O valor antigo continua no histórico. Vale revogar essa chave na Builder, se a conta ainda existir. Ela não é mais usada.
- A função Netlify e o `netlify.toml`, que só existiam para falar com o servidor de coleta.

## Pendências

- Checkout real da Hotmart depende do link e do hottok, que só o dono configura.
- O pedido de demonstração fica no banco. Não há envio de e-mail.
- A lista da Caixa não é baixada sozinha. A importação do arquivo oficial é o caminho permitido.
- ITBI e cartório no Cofrinho são estimativa.
- Não houve deploy desta versão.
