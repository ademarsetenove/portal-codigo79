# Portal Código 79

Portal de apoio à mentoria e consultoria Código 79 para donos de restaurante.

- `index.html`: o portal inteiro (HTML, CSS e JS num arquivo só).
- `vendor/supabase.js`: biblioteca do Supabase (v2.120.0), servida junto com o site.
- `supabase/functions/`: funções do servidor
  - `primeiro-acesso`: valida CNPJ + código C79 e cria a senha do dono.
  - `cotacao-publica`: link do fornecedor (ver itens e mandar preços).

## Modo real
O modo real (login no Supabase e dados online) liga sozinho quando o site roda no Vercel
(`*.vercel.app` ou domínio com "codigo79"), ou com `?real=1` na URL.
Fora disso o arquivo continua funcionando como protótipo, com dados no navegador.
