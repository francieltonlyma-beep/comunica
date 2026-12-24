# Modernização incremental do frontend — Comunica

O Comunica continua usando React, Vite, Firebase e Capacitor. Não é uma reescrita nem uma migração de banco de dados.

## Etapa 1 — base TypeScript e módulos compartilhados

- `src/app/entryRoute.ts`: decisão de rota de entrada, sem dependência de React ou Firebase; `src/main.jsx` continua responsável pelos imports sob demanda e montagem.
- `src/app/StatusIndicators.tsx`: componentes de aviso, progresso, ambiente de homologação e carregamento, preservando a aparência e a acessibilidade.
- `tsconfig.json`: verificação estrita dos arquivos TS/TSX escritos no frontend; o código JS/JSX legado não é automaticamente convertido nem verificado como TypeScript. A configuração exclui os arquivos gerados do Data Connect.
- `npm run typecheck`: verifica tipos sem emitir arquivos. Os builds de produção e homologação verificam tipos antes do Vite. O Tailwind procura classes também em TS/TSX.
- Testes de rotas, renderização de estados e CSS devem passar antes da publicação.

## Próximas etapas

1. Extrair navegação, diálogos e estados comuns do aplicativo sem alterar contratos ou permissões.
2. Migrar módulos por responsabilidade: ponto e jornada, gestão de equipe, folha, escalas, compras e comunicação. Preferir separar componentes, regras puras, adaptadores de dados e tipos por domínio.
3. Em cada módulo, reaproveitar testes existentes e criar testes de integração representativos. Tratar dados legados e validação de dados externos separadamente: tipos compile-time não substituem checagens de entrada, regras Firebase, autorização ou testes.
4. Medir tempo de abertura e tamanho de bundles antes e depois de mudanças de carregamento. Não presumir que uma mudança de extensão melhora o desempenho.

Não alterar IDs, schemas, permissões, dados de produção ou caminhos públicos como parte de uma simples refatoração. Usar PRs pequenos e independentes; manter os módulos JS em funcionamento durante a transição. Quando novos módulos forem adicionados, preferir TS/TSX com types explícitos e validação de entradas; ampliar lint TypeScript em etapa própria com dependências compatíveis.
