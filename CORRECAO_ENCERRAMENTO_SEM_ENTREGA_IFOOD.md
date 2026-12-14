# Regularização de pedidos iFood concluídos sem corrida Rappidex

- Exclusivo do superadministrador (JWT e perfil no banco).
- Exige CON/CONCLUDED já registrado, vínculo correspondente, nenhuma atribuição ou movimentação local, confirmação humana no Gestor e motivo de 10–500 caracteres.
- Usa o histórico local não faturável (`CANCELADO`, inativo) com marcador `ifoodClosedWithoutDelivery`. A interface identifica o encerramento sem entrega. Não altera o estado externo, não gera finalização ou repasse, não altera snapshots de valores e não estorna créditos iFood automaticamente.
- Atualização condicional impede encerramento concorrente; histórico inclui autor, data e motivo.
- Pedidos concluídos externamente não podem receber nova atribuição/liberação/cancelamento. A rotina de recuperação remove flags obsoletas de solicitação pendente quando a conclusão já está registrada, sem concluir nem faturar automaticamente.
- Não abrange pedidos com motoboy, etapas registradas, prova de código ou pendência de estorno. Exigem conferência administrativa separada.
- Após publicar backend e frontend, confirmar a situação no Gestor, localizar o pedido, clicar em Encerrar sem entrega Rappidex, confirmar e informar motivo. Consultar Relatórios > Cancelados / encerrados.
- Antes de publicar: executar build e Jest, validar com banco de homologação e simular atribuição concorrente, eventos CON/CAN e relatórios financeiros. Nenhum registro histórico foi alterado automaticamente por esta PR.
