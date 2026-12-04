/**
 * Os modelos de referência do contrato de compra e venda (transcritos dos contratos da De Paula de 01/12/2026; versão 2 de
 * 04/12/2026, documento `MODELO_Contrato_Compra_e_Venda_De_Paula` do projeto). Um texto só, com o que muda entre a
 * INDÚSTRIA (Esquadrias De Paula: fabrica) e a REVENDA (De Paula Comércio: compra do fornecedor e instala).
 *
 * O texto da revenda é proposta e depende de revisão jurídica. Cada empresa pode trocar o modelo pelo próprio arquivo.
 */
export type NaturezaDoContrato = 'industria' | 'revenda'

export function modeloDeReferencia(natureza: NaturezaDoContrato): string {
    const ind = natureza === 'industria'
    const x = (industria: string, revenda: string) => (ind ? industria : revenda)
    return `CONTRATO DE COMPRA E VENDA

{{EMPRESA_RAZAO_SOCIAL}}, regularmente inscrita no CNPJ sob nº {{EMPRESA_CNPJ}}, com sede à {{EMPRESA_ENDERECO}}, {{EMPRESA_EMAIL}}, doravante denominado de VENDEDOR, e {{COMPRADORES}}, com a obra no endereço: {{OBRA_ENDERECO}}, doravante denominado neste contrato de COMPRADOR, resolvem celebrar o presente contrato de compra e venda, nos termos das cláusulas abaixo descritas:

1. DO OBJETO
O objeto do presente contrato consiste na compra e venda dos produtos descritos na seguinte proposta comercial: {{PROPOSTA_NUMERO}}, a qual passa a integrar o presente contrato para todos os fins.
A proposta acima relacionada foi encaminhada ao Comprador em {{PROPOSTA_DATA_ENVIO}}, por intermédio de {{RESPONSAVEL_COMERCIAL}}.
1.1. Serão fornecidos ao Comprador os seguintes produtos:
{{LISTA_DE_PRODUTOS}}
As características, dimensões, especificações técnicas, acabamentos e demais condições dos produtos são aquelas constantes nas respectivas propostas comerciais, que integram o presente contrato.${x('', `
1.2. Os produtos são fabricados por terceiros e revendidos pelo Vendedor, que também realizará a respectiva instalação, nos termos deste contrato.`)}

2. DO PREÇO
2.1. O preço total dos produtos objeto deste contrato é de R$ {{VALOR_TOTAL}} ({{VALOR_TOTAL_EXTENSO}}), {{CLAUSULA_PAGAMENTO}}
2.2. O Comprador concorda em efetuar o pagamento do Preço de acordo com os termos estabelecidos neste contrato. O não cumprimento dos prazos de pagamento sujeitará o Comprador a juros de mora de 0,20% ao dia sobre o valor em atraso e multa mensal de 2% sobre o valor da parcela.
2.3. Caso o comprador não efetue o pagamento integral do valor acordado no vencimento estipulado no presente contrato, o vendedor fica autorizado a realizar a negativação do comprador junto aos órgãos de proteção ao crédito, após 10 dias de atraso.
2.4. Na hipótese de atraso no pagamento do preço pelo Comprador, o Vendedor poderá suspender a entrega dos produtos até que o pagamento seja regularizado.
2.5. Em caso de atraso no pagamento do preço ou qualquer de suas parcelas pelo Comprador por mais de 30 dias, o Vendedor notificará o comprador para quitação imediata do eventual débito, concedendo 2 (dois) dias úteis para o pagamento, sob pena de rescisão automática deste contrato por infração contratual, a ser observado o escalonamento das penalidades previstas na cláusula de rescisão, sem prejuízo de cobrar os valores devidos.
2.6. O Vendedor se reserva o direito de aplicar eventual penalidade ou consequência contratual em caso de inadimplemento de qualquer cláusula deste contrato, sem prejuízo de restar caracterizada a "supressio", em decorrência da boa fé objetiva.

3. DA MEDIÇÃO
3.1. As medições informadas pelo Comprador para a obtenção do respectivo orçamento serão obrigatoriamente revalidadas in loco pelo Vendedor, juntamente com o Comprador ou qualquer outra pessoa autorizada por este, a partir do momento em que todos os vãos estiverem ${x('com reboco concluído, reenquadrados, com pingadeiras e soleiras instaladas', 'com reboco concluído, requadrados e com o piso definido ou instalado')}.
3.2. O local, a frequência e o método das medições serão acordados entre as partes e registrados em um relatório adicional, denominado de "Protocolo de Medição e Instalação".

4. DA ENTREGA
4.1. A entrega dos produtos será realizada sob a responsabilidade do Vendedor, sem custos adicionais ao Comprador, e ocorrerá em até 45 dias a partir da data do "Protocolo de Medição e Instalação" final, havendo como destino o local em que os produtos serão instalados, com exceção da hipótese da cláusula "4.3".
{{#SINAL}}4.1.1. Quando o pagamento do sinal descrito na cláusula "2.1" ocorrer em data posterior à data do "Protocolo de Medição e Instalação", o prazo de 45 dias descrito na cláusula "4.1" iniciará a partir da efetiva data do pagamento do sinal.
{{/SINAL}}4.1.2. O Vendedor enviará comunicação oficial ao Comprador quando os produtos ${x('finalizarem a etapa de fabricação', 'forem recebidos do fornecedor e conferidos')} e estiverem aptos à respectiva entrega.
4.2. Caso o Comprador preveja a impossibilidade de recebimento dos produtos previamente agendados, este deverá informar o Vendedor por escrito, com antecedência de 2 (dois) dias, sob pena de arcar com os custos de logística e frete.
4.3. Na hipótese de o Comprador não autorizar a entrega dos produtos por motivo de atraso na respectiva obra, impossibilitando a instalação, o Vendedor concederá a título gratuito um prazo suplementar de 30 dias de armazenamento dos respectivos produtos em seu próprio depósito e, após esse prazo, repassará mensalmente os custos de armazenamento suplementar ao Comprador.
{{#PAGAMENTO_NA_ENTREGA}}4.3.1. Quando o pagamento descrito na cláusula "2.1" for atrelado à data da entrega ou da instalação, e esta não ocorrer por motivo de atraso na obra, eventual tolerância quanto à respectiva entrega não afetará o decurso do prazo de pagamento, que para todos os fins considerar-se-á a partir de 45 dias após a data de medição do "Protocolo de Medição e Instalação".
{{/PAGAMENTO_NA_ENTREGA}}4.4. Caso o Vendedor preveja algum atraso na entrega dos produtos, deverá informar prontamente o Comprador por escrito, indicando o motivo do atraso e a nova data estimada de entrega.
4.5. Caso a entrega seja impossibilitada devido a eventos de força maior, como desastres naturais, greves, ações governamentais, ${x('', 'atraso ou descontinuidade de fornecimento por parte do fabricante, ')}ou quaisquer outros eventos fora do controle do Vendedor, o prazo de entrega será prorrogado por um período igual ao tempo de duração desses eventos.
4.6. Em nenhuma circunstância o Vendedor será responsável por danos indiretos, consequenciais ou punitivos decorrentes de atraso na entrega, a menos que esses danos sejam causados por conduta intencional ou mediante negligência grave do Vendedor.

5. DA INSTALAÇÃO
5.1. A instalação dos produtos adquiridos no presente contrato será realizada exclusivamente pelo Vendedor, sem acréscimo no preço ajustado neste contrato.
5.2. No ato da instalação, na hipótese de as medidas dos vãos¹ estarem em desacordo com as medidas finais do "Protocolo de Medição e Instalação", ${x('sendo necessária a realização de adequações industriais nos produtos, os custos acessórios de adequação ou correção', 'sendo necessária a adequação, correção ou substituição de produtos de acordo com as novas especificações, os respectivos custos')} correrão exclusivamente por conta do Comprador.
5.2.1. Ocorrendo a hipótese da cláusula 5.2, o Vendedor não executará o corte de paredes, abertura ou adequação de vãos, sendo o Comprador o único responsável quanto à execução e ao pagamento dos custos adicionais.
5.3. O Comprador concorda em fornecer acesso adequado ao local de instalação, incluindo espaço adequado, energia elétrica, conexões e quaisquer outras necessidades técnicas exigidas para a instalação dos produtos.
5.4. O Vendedor fará todos os esforços razoáveis para concluir a instalação dos produtos a partir da efetiva data de entrega. No entanto, não será responsável por atrasos na instalação devido a circunstâncias imprevistas, tais como condições climáticas adversas, falta de acesso adequado, falta de energia ou qualquer outro motivo que impossibilite a execução momentânea do serviço.
5.5. Em ato contínuo à conclusão da instalação, o Comprador deverá inspecionar a integridade e o perfeito funcionamento dos produtos instalados, manifestando sua ciência quanto a eles ou eventuais inconformidades no formulário Termo de Entrega.
5.5.1. Finalizada a instalação, o Vendedor fará o registro fotográfico e/ou videográfico dos itens instalados e o disponibilizará ao Comprador.
5.6. Após a manifestação do Comprador quanto à ciência de conformidade no Termo de Entrega, eventuais avarias ${x('nas esquadrias ou perfis, decorrentes de remoção de marco ou perfil', 'nos produtos, decorrentes de remoção de folha, batente ou guarnição')} para passagem e instalação de móveis ou qualquer objeto terão os custos de adequação ou correção exclusivamente sob a inteira responsabilidade do Comprador.
5.7. O Vendedor fornecerá, através do "Termo de Garantia e Manutenção", todas as instruções de uso e manutenção dos produtos instalados. O Comprador concorda em seguir essas instruções para garantir o bom funcionamento e a durabilidade dos produtos.
5.8. Caso ocorra algum problema ou falha nos produtos instalados dentro do período de garantia, o Comprador deverá entrar em contato imediatamente com o Vendedor, relatando o problema e solicitando assistência. O Vendedor se reserva o direito de reparar ou substituir os produtos defeituosos de acordo com os termos da garantia.
¹ Vãos: para os efeitos deste contrato, consideram-se vãos as medidas necessárias para a instalação ${x('das esquadrias', 'dos produtos')}, em acordo com as medidas do Protocolo de Medição e Instalação.

6. DA GARANTIA E CONSERVAÇÃO
6.1. ${x('O Vendedor garante que o produto vendido ao Comprador está livre de defeitos de fabricação e que os materiais empregados estão em total acordo com o padrão de qualidade da empresa.', 'Os produtos contam com a garantia do respectivo fabricante contra defeitos de fabricação, e o Vendedor garante a instalação por ele executada. O Vendedor intermediará junto ao fabricante qualquer reclamação de garantia dos produtos.')}
6.2. A garantia dos produtos estará estritamente condicionada às recomendações ${x('do Fabricante', 'do fabricante e do Vendedor')}, descritas no Termo de Garantia e Conservação, que será disponibilizado e explicado ao Comprador após a conclusão da instalação dos produtos.

7. DA RESCISÃO
7.1. Em caso de resilição contratual sem justa causa pelo Comprador, este deverá pagar ao Vendedor uma penalidade, a título de indenização pelos danos e prejuízos causados, na seguinte proporção:
7.1.1. ocorrendo após a assinatura deste contrato até a primeira medição: multa de 10% sobre o valor total deste contrato;
7.1.2. ocorrendo após a medição final até ${x('o início da fabricação das esquadrias', 'a confirmação do pedido junto ao fornecedor')}: multa de 20% sobre o valor total deste contrato;
7.1.3. ocorrendo após ${x('o início da fabricação das esquadrias', 'a confirmação do pedido junto ao fornecedor')} até a entrega efetiva: multa de 50% sobre o valor total deste contrato.
7.2. A parte que desejar rescindir este contrato unilateralmente deverá notificar a outra parte por escrito, com aviso de recebimento, informando sua intenção, seus eventuais motivos e a data da efetiva rescisão.
7.3. O pagamento da penalidade prevista na cláusula 7.1 deverá ser efetuado pela parte responsável pela rescisão no prazo de 1 (um) dia útil, contado da data da efetiva rescisão.
7.4. O Vendedor prejudicado pela rescisão imotivada poderá abater eventuais valores já recebidos, em relação ao percentual da penalidade a ser aplicado.

8. DISPOSIÇÕES FINAIS
8.1. As partes se comprometem a resolver qualquer questão que envolver este contrato mediante negociação direta, de forma não litigiosa e, não sendo possível a resolução consensual, elegem o Foro da Comarca de Novo Hamburgo.
8.2. Na hipótese de qualquer notificação, ou em eventual disputa relacionada a qualquer disposição deste contrato, as partes reconhecem expressamente a possibilidade de serem intimadas ou citadas judicialmente por meio eletrônico (e-mail ou aplicativo de mensagem "WhatsApp"), renunciando a qualquer objeção quanto a tal forma de intimação ou citação.

E, por estarem assim justos e contratados, as partes assinam o presente contrato eletronicamente{{#TESTEMUNHAS}}, juntamente com duas testemunhas{{/TESTEMUNHAS}}.

{{CIDADE}}, {{DATA_EXTENSO}}.

Signatários:
{{EMPRESA_RAZAO_SOCIAL}}
{{TITULAR_NOME}}
`
}
