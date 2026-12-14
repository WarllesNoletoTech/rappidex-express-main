# Revisão comunicação Rappidex / iFood
Base: 3ac3268ec10c20a1932f5c8ae6936e57c8c558cb.
- Causa: CONCLUDED só alterava o status externo para entregas sem todos os passos do motoboy; recuperação consultava somente finalizações/cancelamentos pendentes ou etapas finais.
- Correção: CON/CONCLUDED de fonte oficial ou leitura positiva fecha pedidos aguardando liberação/livres sem atribuição ou movimento. Reusa o histórico não faturável existente (status interno CANCELADO + ifoodClosedWithoutDelivery, rótulo concluído no iFood sem corrida). Não altera tarifa, repasse, crédito, nem cancela o pedido no iFood. Atribuídos sem prova de conclusão física continuam para conciliação; entrega real concluída com etapas e repasse válido usa o fluxo normal.
- Recuperação periódica inclui pedidos livres/aguardando liberação e registros com estado terminal externo. Prioriza eventos verificados persistidos; consulta API como fallback, com limites, sem POST de despacho/finalização.
- Replays oficiais podem reparar eventos antigos sem origem verificada; não duplicar eventos. Eventos de empresas diferentes e conclusões/cancelamentos contraditórios não autorizam nova ação.
- Transferência de motoboy preserva controle administrativo, confirmação de transferência física e histórico de identidade. Não repete assignDriver. Remove alerta permanente do card, mantém divergência de identidade no painel de conciliação e tenta avisar novo motoboy. Resposta do servidor prevalece sobre status anterior na interface.
- Auditoria distingue encerramento sem corrida de cancelamento externo; não indica falsamente repasse faltante para essa situação.
- Mantém fluxo comercial e Menu Flow sem alterações de credenciais. Não força finalização de entrega atribuída inconsistente. Não muda política global de IFOOD_WORKFLOW_MODE nem regras de crédito.
- Referência: https://developer.ifood.com.br/en-US/docs/food/guides/modules/logistics/introduction ; https://developer.ifood.com.br/en-US/docs/food/guides/modules/order/events .
- Revisão/testes integrados obrigatórios antes de publicar; nenhum dado real foi alterado por esta PR.

## Validação executada
Compilação isolada `tsc --strict --target es2020 --module commonjs` do helper ifood-terminal-policy.ts, blob Git 2f52179eadf7b8147a36b3068d8712aec64d563d. Seis testes independentes Node passaram (fila, atribuição/movimentação, códigos, identidade/proveniência, conflito terminal e DSP). Não confundir com suíte Jest do projeto: os novos testes de serviço, replay, troca e builds completos não foram executados; git ls-remote falhou por DNS do ambiente. Validar também MongoDB e eventos reais antes do merge. Sem novas variáveis, sem deploy.
