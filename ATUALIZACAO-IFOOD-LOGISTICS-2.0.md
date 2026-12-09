# Rappidex — iFood Logistics 2.0

Base: Rappidex-status-Menu-Flow.zip. Alterações restritas à integração iFood e consistência dos créditos compartilhados. As regras de tarifa, retenção administrativa e repasse não foram modificadas. Nenhuma alteração no código do Menu Flow.

## Alterações
- Eventos persistidos antes do ACK; importação malsucedida permanece pendente e é reavaliada. Vínculos órfãos ou divergentes não são considerados importação bem-sucedida. Eventos CARF/CRF reconhecidos.
- Consumo/estorno por pedido: alteração atômica de saldo e marcador de idempotência no mesmo documento de empresa. Histórico existente é respeitado; nova auditoria pode ser recuperada após falha. O estorno pendente de cancelamento é reprocessado.
- Em produção, merchant sem vínculo explícito não utiliza a empresa padrão. Mapeamentos explícitos legados só são aceitos para empresa ativa e habilitada. Rotas de debug desabilitadas em produção.
- Para novas entregas iFood, a fila persistida na entrega envia assignDriver, goingToOrigin, arrivedAtOrigin, dispatch e arrivedAtDestination na ordem. Lease no Mongo protege a concorrência. HTTP 202 fica aguardando evento autenticado do merchant e com horário compatível. HTTP 200/204 são tratados como confirmação síncrona. Sem resposta conclusiva, a operação fica pendente; não é reenviada cegamente. Retentativa de 401/429; renovação de token em 401. Status físico e externo separados.
- Cancelamento local fica pendente até confirmação CAN/CANCELLED. Falhas explícitas mantêm a entrega ativa. Conclusão exige confirmação externa e etapas físicas e repasse válidos. Não presume sucesso pela ocorrência de palavras como already/finished em erros. Código DDCR reconhecido; frontend permite solicitar conclusão mesmo sem código quando já concluído externamente. Exceção administrativa preexistente de conclusão manual pelo Super Admin preservada.
- Cards mostram ações pendentes ou sem confirmação. Não há novo painel central de conciliação nesta entrega.

## Implantação segura
1. Backup MongoDB e versão anterior. Conferir índices existentes e vínculos (npm run diagnose:mongo é diagnóstico legado; analisar resultado antes de qualquer correção). Não executar versões antiga e nova do backend simultaneamente, porque a antiga não respeita os novos marcadores de créditos.
2. Conferir IFOOD_CLIENT_ID/IFOOD_CLIENT_SECRET, perfil de autenticação, merchants ativos, NODE_ENV=production. IFOOD_TARGET_SHOPKEEPER_ID não é fallback em produção. Remover filtros restritivos IFOOD_POLLING_TYPES/IFOOD_POLLING_GROUPS caso existam, para receber eventos de confirmação, cancelamento e código. Preservar excludeHeartbeat=true. Se usar polling, manter IFOOD_POLLING_ENABLED=true. Se usar webhook, conferir assinatura e recebimento efetivo.
3. Atualizar backend e frontend. IFOOD_CONFIRMED_WORKFLOW=true é padrão para novos pedidos. Campos novos opcionais no Mongo, sem migração obrigatória nesta versão. Entregas já existentes mantêm o fluxo de movimentos legado; regras de cancelamento e finalização reforçadas também para elas. Não trocar motoboy já vinculado em andamento no novo fluxo sem conciliar a atribuição externa.
4. Fazer build e homologar com conta de teste iFood: CFM, importação, saldo, liberação, atribuição, chegada, coleta, destino, código incorreto/correto, conclusão e cancelamento aceito/recusado. Confirmar o status externo, não apenas a tela local. Conferir comportamento de pedidos Menu Flow e manuais.
5. Em caso de status incerto, conferir pedido no painel iFood e logs. Não repetir uma ação sem verificar se foi executada. Se necessário, suspender novos imports até a conciliação.

## Testes executados
Com Node e TypeScript, serviços carregados via transpileModule e dependências simuladas:
- `node --test scripts/qa-ifood-v2.cjs scripts/qa-ifood-logistics-hotfix.cjs scripts/qa-menuflow-integration.cjs scripts/qa-menuflow-status-sync.cjs scripts/qa-financial-dashboard-v12.cjs` : 41/41 (13 novos).
- Frontend `node --test scripts-qa-delivery-performance.cjs`: 17/17.
- `node --test scripts/qa-offline.cjs`: 13/26. As mesmas 13 falhas foram reproduzidas na base original, com os mesmos nomes. Total executado 84: 71 aprovados, 13 reprovações preexistentes.
- 202 arquivos TS/TSX em src do backend e frontend verificados sintaticamente, sem erros de transpilation. Isso não substitui typecheck, build ou testes Jest.

## Limitações / rollback
- Instalação de dependências não concluída (cache npm incompleto, tentativa de rede expirou). Build, Jest completo, APIs reais, concorrência real MongoDB e homologação não executados. Os testes de atomicidade usam repositório simulado.
- Estados ambíguos permanecem pendentes para conciliação. Eventos antigos não são reprocessados ilimitadamente. Não há saneamento automático de divergências históricas, créditos órfãos sem entrega, ou correção das 13 falhas da suíte antiga de tarifas/cadastros. Auditoria recuperada pode registrar saldo no momento da recuperação. Marcadores por pedido crescem no documento da empresa; monitorar tamanho e planejar ledger transacional separado para grande escala.
- IFOOD_CONFIRMED_WORKFLOW=false desativa o fluxo novo apenas para novos pedidos; não converte pedidos já gravados. Para rollback completo, suspender entrada de pedidos, reconciliar ações pendentes e saldo, preservar backup, e só então voltar ao ZIP original. Não remover marcadores nem restaurar snapshot antigo de créditos sobre operações posteriores.
