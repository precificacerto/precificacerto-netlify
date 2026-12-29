/**
 * A PRÉ-VISUALIZAÇÃO DO DANFE DO RASCUNHO (dono do produto, 29/12/2026): o leiaute do DANFE retrato do Manual de Orientação do Contribuinte
 * (MOC 7.0, Anexo II — os quadros na ordem: canhoto, emitente e identificação do DANFE, chave, natureza e protocolo, destinatário, fatura,
 * cálculo do imposto, transportador e volumes, produtos, dados adicionais), em A4, fundo branco, com a TARJA "SEM VALOR FISCAL — RASCUNHO".
 * Não é DANFE de nota autorizada: o definitivo vem da API de emissão. Lê só o rascunho montado (nada é recalculado aqui).
 */
import React from 'react'
import type { RascunhoDaNfe } from '@/utils/nfe/rascunho-da-nfe'

export const TARJA_DO_RASCUNHO = 'SEM VALOR FISCAL — RASCUNHO'

const brl = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }))
const qtd = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 4 })
const doc = (v: string | null | undefined) => {
    const d = (v ?? '').replace(/\D/g, '')
    if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
    if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
    return v || '—'
}
const chaveEmGrupos = (c: string | null) => (c ? c.replace(/(\d{4})(?=\d)/g, '$1 ') : '—')

const borda = '1px solid #000'
const caixa: React.CSSProperties = { border: borda, padding: '2px 4px', fontSize: 9, lineHeight: 1.2, overflow: 'hidden' }
const rotulo: React.CSSProperties = { fontSize: 6.5, textTransform: 'uppercase', color: '#000', display: 'block' }
const titulo: React.CSSProperties = { fontSize: 7.5, fontWeight: 700, textTransform: 'uppercase', margin: '4px 0 1px' }

function Campo({ r, v, flex = 1, alinhar }: { r: string; v: React.ReactNode; flex?: number; alinhar?: 'right' }) {
    return <div style={{ ...caixa, flex, textAlign: alinhar }}><span style={rotulo}>{r}</span><span>{v ?? '—'}</span></div>
}
const Linha = ({ children }: { children: React.ReactNode }) => <div style={{ display: 'flex' }}>{children}</div>

export function DanfeDoRascunho({ r, chave }: { r: RascunhoDaNfe; chave: string | null }) {
    const e = r.emit
    const d = r.dest
    const t = r.total
    return (
        <div data-danfe-rascunho style={{ position: 'relative', width: '210mm', minHeight: '297mm', padding: '7mm', background: '#fff', color: '#000', fontFamily: 'Arial, Helvetica, sans-serif', boxSizing: 'border-box', margin: '0 auto' }}>
            <div data-tarja aria-label={TARJA_DO_RASCUNHO} style={{ position: 'absolute', top: '40%', left: 0, right: 0, textAlign: 'center', transform: 'rotate(-30deg)', fontSize: 44, fontWeight: 800, color: 'rgba(200,0,0,0.22)', pointerEvents: 'none', zIndex: 2, letterSpacing: 2 }}>{TARJA_DO_RASCUNHO}</div>
            <div style={{ border: '2px solid #c00', color: '#c00', textAlign: 'center', fontWeight: 700, fontSize: 11, padding: 2, marginBottom: 4 }}>{TARJA_DO_RASCUNHO} · não autorizado pela SEFAZ · o DANFE definitivo vem da API de emissão</div>

            {/* canhoto */}
            <Linha>
                <Campo flex={5} r="Recebemos de" v={`${e.razaoSocial ?? '—'} os produtos constantes da nota fiscal indicada ao lado`} />
                <div style={{ ...caixa, flex: 1.2, textAlign: 'center' }}><b style={{ fontSize: 12 }}>NF-e</b><div>Nº {r.ide.nNF ?? '—'}</div><div>Série {r.ide.serie ?? '—'}</div></div>
            </Linha>
            <Linha><Campo r="Data de recebimento" v=" " /><Campo flex={4} r="Identificação e assinatura do recebedor" v=" " /></Linha>
            <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }} />

            {/* emitente, DANFE, chave */}
            <Linha>
                <div style={{ ...caixa, flex: 3 }}>
                    <div style={{ fontSize: 12, fontWeight: 700 }}>{e.razaoSocial ?? '—'}</div>
                    <div>{[e.logradouro, e.numero, e.complemento].filter(Boolean).join(', ')}</div>
                    <div>{[e.bairro, e.cep].filter(Boolean).join(' · ')}</div>
                    <div>{[e.municipio, e.uf].filter(Boolean).join(' - ')}{e.fone ? ` · Fone ${e.fone}` : ''}</div>
                </div>
                <div style={{ ...caixa, flex: 1.4, textAlign: 'center' }}>
                    <div style={{ fontSize: 14, fontWeight: 800 }}>DANFE</div>
                    <div style={{ fontSize: 7 }}>Documento Auxiliar da Nota Fiscal Eletrônica</div>
                    <div style={{ marginTop: 2 }}>0 - Entrada · 1 - Saída <b style={{ border: borda, padding: '0 4px', marginLeft: 4 }}>{r.ide.tpNF}</b></div>
                    <div style={{ fontWeight: 700 }}>Nº {r.ide.nNF ?? '—'}</div><div>Série {r.ide.serie ?? '—'} · Folha 1/1</div>
                </div>
                <div style={{ ...caixa, flex: 3 }}>
                    <div style={{ height: 34, border: '1px dashed #999', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 8, color: '#666' }}>código de barras da chave (na nota autorizada)</div>
                    <span style={rotulo}>Chave de acesso</span><div style={{ fontWeight: 700, letterSpacing: 0.5 }}>{chaveEmGrupos(chave)}</div>
                    <div style={{ fontSize: 7.5, marginTop: 2 }}>Rascunho: a chave e o número definitivos são os da autorização.</div>
                </div>
            </Linha>
            <Linha><Campo flex={3} r="Natureza da operação" v={r.ide.natOp} /><Campo flex={3} r="Protocolo de autorização de uso" v="— (rascunho, não transmitido)" /></Linha>
            <Linha><Campo r="Inscrição estadual" v={e.ie} /><Campo r="Inscrição estadual do subst. trib." v=" " /><Campo r="CNPJ" v={doc(e.cnpj)} /></Linha>

            <div style={titulo}>Destinatário / remetente</div>
            <Linha><Campo flex={3} r="Nome / razão social" v={d?.nome} /><Campo flex={1.4} r="CNPJ / CPF" v={doc(d?.documento)} /><Campo r="Data da emissão" v="—" /></Linha>
            <Linha><Campo flex={2.4} r="Endereço" v={d ? [d.logradouro, d.numero, d.complemento].filter(Boolean).join(', ') : null} /><Campo flex={1.4} r="Bairro / distrito" v={d?.bairro} /><Campo r="CEP" v={d?.cep} /><Campo r="Data da saída" v="—" /></Linha>
            <Linha><Campo flex={2} r="Município" v={d?.municipio} /><Campo flex={0.5} r="UF" v={d?.uf} /><Campo r="Fone / fax" v=" " /><Campo r="Inscrição estadual" v={d?.indIEDestFinal === 1 ? d?.ie : d?.indIEDestFinal === 2 ? 'ISENTO' : ' '} /><Campo r="Hora da saída" v="—" /></Linha>

            {r.cobr && <>
                <div style={titulo}>Fatura / duplicatas</div>
                <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                    {r.cobr.dup.map((x) => <div key={x.nDup} style={{ ...caixa, width: '24%' }}>Nº {x.nDup} · Venc. {x.dVenc.split('-').reverse().join('/')} · R$ {brl(x.vDup)}</div>)}
                </div>
            </>}

            <div style={titulo}>Cálculo do imposto</div>
            <Linha>
                <Campo r="Base de cálc. do ICMS" v={brl(t.vBC)} alinhar="right" /><Campo r="Valor do ICMS" v={brl(t.vICMS)} alinhar="right" /><Campo r="Base de cálc. ICMS S.T." v={brl(0)} alinhar="right" />
                <Campo r="Valor do ICMS subst." v={brl(0)} alinhar="right" /><Campo r="V. total dos produtos" v={brl(t.vProd)} alinhar="right" />
            </Linha>
            <Linha>
                <Campo r="Valor do frete" v={brl(t.vFrete)} alinhar="right" /><Campo r="Valor do seguro" v={brl(0)} alinhar="right" /><Campo r="Desconto" v={brl(t.vDesc)} alinhar="right" />
                <Campo r="Outras despesas" v={brl(t.vOutro)} alinhar="right" /><Campo r="Valor do IPI" v={brl(t.vIPI)} alinhar="right" /><Campo r="V. total da nota" v={<b>{brl(t.vNF)}</b>} alinhar="right" />
            </Linha>
            {t.vIBS !== null && <Linha><Campo r="Base do IBS/CBS" v={brl(t.vBCIBSCBS)} alinhar="right" /><Campo r="Valor do IBS" v={brl(t.vIBS)} alinhar="right" /><Campo r="Valor da CBS" v={brl(t.vCBS)} alinhar="right" /></Linha>}

            <div style={titulo}>Transportador / volumes transportados</div>
            <Linha>
                <Campo flex={2.4} r="Nome / razão social" v={r.transp.transportadora?.nome} />
                <Campo flex={1.4} r="Frete por conta" v={r.transp.modFrete === null ? '—' : `${r.transp.modFrete} - ${['Remetente (CIF)', 'Destinatário (FOB)', 'Terceiros', 'Próprio remetente', 'Próprio destinatário'][r.transp.modFrete] ?? 'Sem frete'}`} />
                <Campo r="CNPJ / CPF" v={doc(r.transp.transportadora?.documento)} />
            </Linha>
            <Linha><Campo r="Quantidade" v={r.transp.volumes?.quantidade ?? ' '} /><Campo r="Peso bruto" v={r.transp.volumes?.pesoBruto ?? ' '} /><Campo r="Peso líquido" v={r.transp.volumes?.pesoLiquido ?? ' '} /></Linha>

            <div style={titulo}>Dados dos produtos / serviços</div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 7.5 }}>
                <thead>
                    <tr>{['Código', 'Descrição do produto / serviço', 'NCM/SH', 'CST', 'CFOP', 'UN', 'Qtd.', 'V. unit.', 'V. total', 'BC ICMS', 'V. ICMS', 'V. IPI', 'Alíq. ICMS', 'Alíq. IPI'].map((h) => <th key={h} style={{ border: borda, padding: 2, fontWeight: 700, textAlign: 'left' }}>{h}</th>)}</tr>
                </thead>
                <tbody>
                    {r.itens.map((i) => {
                        const icms = i.icms
                        const cst = icms ? `${icms.orig}${icms.grupo === 'ICMSSN102' ? icms.csosn : icms.cst}` : '—'
                        const ipi = i.ipi && i.ipi.grupo === 'IPITrib' ? i.ipi : null
                        return (
                            <tr key={i.nItem}>
                                <td style={{ border: borda, padding: 2 }}>{i.cProd}</td><td style={{ border: borda, padding: 2 }}>{i.xProd}</td><td style={{ border: borda, padding: 2 }}>{i.ncm ?? '—'}</td>
                                <td style={{ border: borda, padding: 2 }}>{cst}</td><td style={{ border: borda, padding: 2 }}>{i.cfop ?? '—'}</td><td style={{ border: borda, padding: 2 }}>{i.uCom ?? '—'}</td>
                                <td style={{ border: borda, padding: 2, textAlign: 'right' }}>{qtd(i.qCom)}</td><td style={{ border: borda, padding: 2, textAlign: 'right' }}>{brl(i.vUnCom)}</td>
                                <td style={{ border: borda, padding: 2, textAlign: 'right' }}>{brl(i.vProd)}</td>
                                <td style={{ border: borda, padding: 2, textAlign: 'right' }}>{icms?.grupo === 'ICMS00' ? brl(icms.vBC) : '—'}</td>
                                <td style={{ border: borda, padding: 2, textAlign: 'right' }}>{icms?.grupo === 'ICMS00' ? brl(icms.vICMS) : '—'}</td>
                                <td style={{ border: borda, padding: 2, textAlign: 'right' }}>{ipi ? brl(ipi.vIPI) : '—'}</td>
                                <td style={{ border: borda, padding: 2, textAlign: 'right' }}>{icms?.grupo === 'ICMS00' ? pct(icms.pICMS) : '—'}</td>
                                <td style={{ border: borda, padding: 2, textAlign: 'right' }}>{ipi ? pct(ipi.pIPI) : '—'}</td>
                            </tr>
                        )
                    })}
                </tbody>
            </table>

            <div style={titulo}>Dados adicionais</div>
            <Linha>
                <div style={{ ...caixa, flex: 3, minHeight: 60 }}><span style={rotulo}>Informações complementares</span>{r.infCpl ?? ' '}{r.venda.codigo ? <div>Venda {r.venda.codigo}</div> : null}</div>
                <div style={{ ...caixa, flex: 2, minHeight: 60 }}><span style={rotulo}>Reservado ao fisco</span></div>
            </Linha>
        </div>
    )
}
