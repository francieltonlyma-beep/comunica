# Modernização do frontend — Comunica

O Comunica continua usando React, Vite, Firebase e Capacitor. Este pacote agrupa as frentes de modernização em uma única publicação, sem reescrever as funcionalidades nem migrar dados.

## Organização implementada

- `src/app/entryRoute.ts`: seleção das rotas públicas; `src/main.jsx` monta o aplicativo e mantém imports sob demanda.
- `src/app/StatusIndicators.tsx`: avisos, progresso, homologação e carregamento, preservando aparência e acessibilidade.
- `src/app/navigationKeys.ts` e `datePresentation.ts`: navegação por teclado e apresentação de datas, verificadas por TypeScript.
- `src/features/`: 17 pontos de apresentação distribuídos entre visão geral, serviços, produtividade, comunicação, talentos, ponto, escala e equipe. A apresentação recebe dados e ações explícitos do workspace; não duplica estado, escrita ou permissões.
- `src/features/lazyViews.jsx`: carrega as apresentações maiores quando a área é aberta, em vez de incluí-las no bundle inicial da aplicação. Ponto, escala, RH/PDI e folha já carregam seus workspaces sob demanda: suas pontes leves continuam síncronas para não acrescentar um segundo carregamento sequencial.
- `src/features/questionnaires.ts` e `scheduleDates.ts`: regras de questionários e datas civis isoladas da interface.
- `src/data/tenantCollections.ts`: construção tipada de referências de coleções por empresa; nenhuma mudança de autenticação, autorização, escrita ou caminhos Firestore.
- `PayrollWorkspace`, `DpiWorkspace`, `IntegraWorkspace`, `PurchaseWorkspace`, `TimePilotWorkspace` e `ScheduleCalendar` continuam sendo módulos especializados, com seus fluxos existentes.

## Verificação

`npm run typecheck` verifica estritamente o código TypeScript novo, sem emitir arquivos; o legado JS/JSX permanece válido sem uma renomeação em massa. Builds de produção e homologação executam a verificação antes do Vite, e o Tailwind procura classes também em TS/TSX. Testes verificam rotas, estilos, acoplamento explícito dos módulos, renderização lazy com dados fictícios e construção das referências por empresa sem conectar aos dados reais. Regras de autorização, IDs, schemas e cálculos operacionais devem continuar protegidos pelos testes existentes.

O tamanho do arquivo principal e do bundle deve ser medido a cada mudança, mas redução do bundle não prova por si só a velocidade em telefone real.

## Evolução contínua

A arquitetura agora permite trabalhar e testar por área sem reler toda a apresentação do aplicativo. Para cada atualização funcional futura, preferir TS/TSX nos componentes novos, migrar regras legadas só com testes e contratos verificados e transferir estado/adaptadores de cada módulo sem alterar permissões. O `App.jsx` ainda concentra a orquestração e parte das rotinas existentes, e os arquivos JS/JSX ainda não foram integralmente convertidos. Verificação de tipos não substitui validações de entrada, autorização no servidor, regras Firebase ou teste em dispositivo real. Evitar impor tipos fictícios ou usar conversões automáticas sem validar contratos.
