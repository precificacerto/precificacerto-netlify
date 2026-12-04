/**
 * Atendimentos I.A. — o TÍTULO do prompt base do produto. O TEXTO saiu do código (PO, 04/12/2026, pedido 0135): mora no CATÁLOGO DE AGENTES
 * (agente BASE, aba Agentes do super admin; `catalogo-de-agentes.ts` lê) e é o mesmo para toda empresa. Este arquivo é lido pela tela: nada de servidor aqui.
 *
 * Histórico do texto: nasceu aqui em 03/11/2026 ("a regra do produto no código") e a personalidade entrou no mesmo dia ("a conversa sai do modo
 * formulário"); a migração 20261204001300 o semeou no catálogo sem mudar um byte, e o portão
 * `atendimentos-ia-catalogo-de-agentes-semente.test.ts` o confere contra a fixture dos testes.
 */
export const TITULO_DO_PROMPT_BASE = 'Prompt base do produto'
