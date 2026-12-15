# Portal Código 79

Portal de apoio à mentoria e consultoria Código 79 para donos de restaurante.

- `index.html`: o portal inteiro (HTML, CSS e JS num arquivo só).
- `vendor/supabase.js`: biblioteca do Supabase (v2.120.0), servida junto com o site.
- `supabase/functions/`: funções do servidor
  - `primeiro-acesso`: valida CNPJ + código C79 e cria a senha do dono.
  - `cotacao-publica`: link do fornecedor (ver itens e mandar preços).
  - `esocial`: ficha da equipe e FGTS de cada mês pelo eSocial (Gestão de pessoas, aba Ficha e FGTS). Roda de hora em hora (pg_cron `esocial-sync`) e pelo botão Buscar agora. Respeita o limite de 10 consultas por dia por empresa.
- `api/esocial-ponte.js`: função do Vercel (Node) que assina e envia os pedidos ao eSocial com o certificado A1 da Código 79. Fica no Vercel porque o eSocial pede o certificado por renegociação TLS, que o Supabase não faz. Segredos no Vercel: `ESOCIAL_PFX_B64`, `ESOCIAL_PFX_SENHA`, `ESOCIAL_PONTE_SEGREDO`; no Supabase: `ESOCIAL_PONTE_SEGREDO` (o mesmo valor).

## Modo real
O modo real (login no Supabase e dados online) liga sozinho quando o site roda no Vercel
(`*.vercel.app` ou domínio com "codigo79"), ou com `?real=1` na URL.
Fora disso o arquivo continua funcionando como protótipo, com dados no navegador.

## KDS Sete9 Cozinhas (`sete9cozinhas/`)
Tela de cozinha (KDS) da Sete9 Cozinhas, para o domínio sete9cozinhas.com.br.
- `sete9cozinhas/index.html`: o KDS inteiro num arquivo só. Liga o modo real sozinho em `sete9cozinhas.com.br`, `*.vercel.app` ou com `?real=1`; fora disso roda com pedidos de demonstração.
- `supabase/functions/kds`: login por cozinha, configuração compartilhada entre os tablets, pedidos abertos do Cardápio Web por loja e o andamento dos pedidos. Usa as tabelas `kds_*` (só a função lê e grava).
- No Vercel: projeto próprio apontando para este repositório com Root Directory `sete9cozinhas`.
