# Desvinculação logística iFood / Menu Flow

- Quando a integração iFood é explicitamente desativada ou o merchant removido, o reconciliador periódico arquiva apenas corridas sem atribuição, movimentação, operação remota pendente ou evidência externa de despacho. Quando somente o Menu Flow é desligado, limita-se aos pedidos comprovadamente originados pelo PDV.
- Registro inativo no histórico (CANCELADO local), com marcador, data e motivo próprios. Mantém o vínculo único, sem cancelar o pedido no iFood, finalizar corrida ou gerar repasse. Créditos anteriormente consumidos não são estornados automaticamente; requerem conferência do financeiro.
- A resposta autenticada DESVINCULADO é exclusiva de um registro arquivado confirmado. A ausência de vínculo ou falha HTTP não autoriza a transferência. Pedidos atribuídos mantêm seu fluxo.
- A API aceita ISOLATE_TEST para pedido oficial de teste ou merchant explicitamente configurado. Pedidos oficiais de teste são ignorados na importação; a lista IFOOD_HOMOLOGATION_MERCHANT_IDS é opcional e deve conter exclusivamente lojas de homologação. Não use o nome dos produtos para identificar testes.
- Publicar este backend antes da PR Menu Flow correspondente. Em ambiente de homologação, conferir a loja desativada, pedidos livres/aguardando liberação, o relatório, a concorrência com atribuição, eventos repetidos, reativação da integração e o despacho pelo PDV. A reconciliação é em lotes; não mexe em pedidos já atribuídos.
- Não houve alteração de variáveis em produção, banco, merge ou deploy.
