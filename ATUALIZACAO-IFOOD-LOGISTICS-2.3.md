# Rappidex iFood Logistics 2.3 — liberação operacional e recuperação

Base: Rappidex-iFood-Logistics-2.2.3-troca-administrativa.zip.

## Fluxo
- Mantém as etapas físicas e a validação do código solicitada pelo evento DDCR. Não transforma DDCR em prova de chegada nem HTTP 202 em prova de código validado.
- A resposta autenticada de `verifyDeliveryCode` HTTP 200 com `status: VERIFIED` ou confirmação booleana explícita (`valid`/`verified` verdadeira, sem indicadores negativos ou status conflitante) permite registrar `ifoodCodeVerifiedAt`, `ifoodCodeVerificationState=VERIFIED` e `ifoodOperationallyReleased=true`. Quando presente, o orderId deve corresponder ao pedido. Exige etapas locais, motoboy e tarifa válidos. Reserva da operação e persistência condicionadas ao estado atual.
- O pedido deixa os atribuídos do motoboy, libera sua vaga no limite de entregas simultâneas e deixa de contar no seletor de carga dos motoboys (caminhos otimizado e legado). Continua visível ao administrador/lojista, sem mudar para FINALIZADO, sem data de conclusão e sem contabilizar repasse. Após CON/CONCLUDED externo, o fluxo terminal existente valida etapas e tarifa, finaliza e libera o repasse conforme regras vigentes. O histórico terminal volta a exibir o pedido. A conclusão e a liberação não são operações financeiras novas.
- Resposta HTTP 202, HTTP 200 sem confirmação positiva, 204 vazio, erros ambíguos e mensagens de código já verificado sem prova conclusiva mantêm a entrega pendente. Código explicitamente inválido permite nova tentativa. A validação não é repetida cegamente. Pedidos sem código solicitado continuam seguindo a confirmação externa. Não há garantia de prazo de conclusão do iFood.
- A transferência administrativa de 2.2.3 permanece disponível nas etapas permitidas; após reserva de finalização, a troca continua bloqueada. O entregador externo pode permanecer o original: não existe nova operação de reatribuição externa neste pacote. O alerta de identidade não é removido sem evidência.

## Recuperação e diagnóstico
- Aproveita eventos logísticos explícitos já registrados antes da reserva da etapa, desde que vinculados ao mesmo pedido/merchant, verificados e dentro do marco temporal do registro. Exige a etapa física local correspondente. Eventos DSP genéricos não são evidência de atribuição, coleta física ou chegada ao destino. Mantém a regra anterior de reconciliação da ação dispatch já solicitada quando há estado DSP externo. Não cria timestamps físicos.
- Consulta terminal também para entregas chegadas ao destino com flag de chegada externa pendente. Considera estados logísticos explícitos presentes em campos de status separados, valida IDs retornados quando presentes e não aceita resposta com terminais contraditórios. Reaproveita a leitura de chegada autenticada na validação do código.
- Limpa ações já confirmadas; não sobrescreve operações incertas sem timestamp ou com ação incompatível. Exibe diagnóstico categorizado e status HTTP da última movimentação na conciliação, sem gravar o código do cliente. Avisa na conciliação quando a confirmação final após verificação passa de 5 minutos. Não envia push nem WhatsApp por esse alerta.
- Mantém rotina de recuperação interna existente (15 segundos), polling conforme configuração existente (recomendado 30 segundos), lotes e retentativas controladas. Não força POST quando o estado oficial não pode ser comprovado. Se a API não disponibiliza o estado necessário ou não há evento, a pendência ainda pode exigir ação administrativa.
- Preserva regras de crédito, estorno, taxas, repasses, ranking, Menu Flow e MotoPRO. Não executa correção financeira histórica automática. Não altera a regra excepcional preexistente de finalização local do Super Admin.

## Implantação e rollback
1. Faça backup do MongoDB e valide `npm ci`/`npm run build` no backend e frontend. Atualize o backend primeiro e depois o frontend.
2. Variável opcional `IFOOD_OPERATIONAL_RELEASE=false` impede novas liberações operacionais; por padrão, a função está habilitada. Não retroage marcadores existentes. Não é necessário criar variáveis nem migrar manualmente o MongoDB.
3. Em ambiente de teste, confirme uma entrega com código incorreto, depois correto. Confira a resposta real da API: se for HTTP 200 VERIFIED, o motoboy deve sair dos atribuídos, receber vaga nova e o administrador manter a pendência até CON. Teste HTTP 202 e perda de rede, sem liberação antecipada. Confira o histórico e repasse somente após CON. Teste cancelamento, troca antes de coleta e transferência física permitida, entregas Menu Flow e manuais.
4. Acompanhe os pedidos 2036/2277 na conciliação; os estados reais não foram consultados nesta entrega. Não altere status ou financeiro manualmente apenas para esconder o alerta.
5. Para rollback, desabilite novas liberações e prefira concluir/conciliar as entregas operacionais pendentes antes de voltar à 2.2.3; a versão anterior desconhece o marcador e poderá reexibir entregas em andamento. Não remova marcadores nem modifique registros financeiros indiscriminadamente.

## Validação e limites
151 testes offline do backend (incluindo 16 novos cenários e contrato semântico isolado do TS2339 anterior), 20 testes offline de frontend, 205 fontes TS/TSX transpiladas sem erros sintáticos. Suíte histórica obsoleta V7 não incluída. Dependências ausentes: `nest build` não iniciou (nest não encontrado); `tsc && vite build` não concluiu (React, router e demais módulos ausentes). Sem homologação API real, MongoDB de produção ou deploy. Os testes simulam serviços e persistência; não demonstram SLA do iFood.

Referências oficiais consultadas:
- https://developer.ifood.com.br/es-CO/docs/food/guides/modules/logistics/endpoints (verifyDeliveryCode: HTTP 200 VERIFIED)
- https://developer.ifood.com.br/en-US/docs/food/guides/modules/logistics/introduction (202 assíncrono, sequência, códigos de erro)
- https://developer.ifood.com.br/en-US/docs/food/guides/modules/order/events (eventos logísticos)
