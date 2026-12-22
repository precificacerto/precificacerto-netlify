/**
 * 20261222000100 (22/12/2026): as 73 linhas do catálogo cujos códigos estão nos motores e ainda usavam a figura do WVetro passam à figura refeita
 * pelo gerador do sistema (tipologias/proprio-aluminio/), e o caminho WVetro fica guardado. Nada é apagado.
 */
import fs from 'fs'
import path from 'path'
import { avaliarMigracao } from '../../../scripts/migracoes/portao'
import { figuraPropria } from '@/lib/atendimentos-ia/desenho-do-catalogo'

const ARQUIVO = '20261222000100_figuras_refeitas_dos_motores.sql'
const SQL = fs.readFileSync(path.join(__dirname, '../../../supabase/migrations', ARQUIVO), 'utf8')
const MAPA = [...SQL.matchAll(/\('([0-9a-f-]{36})'::uuid, '([^']*)', '([^']*)'\)/g)].map((m) => ({ id: m[1], antigo: m[2], novo: m[3] }))

describe('a migração das figuras refeitas dos motores', () => {
    it('passa no portão, sem DROP, DELETE nem TRUNCATE', () => {
        expect(avaliarMigracao(ARQUIVO, SQL)).toEqual([])
        expect(SQL.replace(/--.*$/gm, '')).not.toMatch(/\b(DROP|DELETE|TRUNCATE)\b/i)
    })
    it('73 linhas, ids únicos; o novo é sempre figura própria e cabe na CHECK; o antigo nunca é', () => {
        expect(MAPA).toHaveLength(73)
        expect(new Set(MAPA.map((m) => m.id)).size).toBe(73)
        const FORMA = /^tipologias\/[a-z0-9]+(-[a-z0-9]+)*\/[^/]+$/
        expect(MAPA.filter((m) => !FORMA.test(m.novo) || !figuraPropria(m.novo))).toEqual([])
        expect(MAPA.filter((m) => figuraPropria(m.antigo))).toEqual([])
    })
    it('a BL40-PC201 do levantamento 43 (o logo W nos itens 2 e 3) está no mapa', () => {
        expect(MAPA.find((m) => m.novo.includes('/BL40-PC201__'))?.antigo).toBe('tipologias/aluminio/00001__ESQ_058.jpg')
    })
    it('guarda o caminho WVetro antes de trocar, e confere o Storage', () => {
        expect(SQL.indexOf('INSERT INTO public.orcamentista_tipologia_desenho_wvetro')).toBeLessThan(SQL.indexOf('UPDATE public.orcamentista_tipologia_desenho d'))
        expect(SQL).toMatch(/FROM storage\.objects o WHERE o\.bucket_id = 'atendimentos-ia'/)
    })
})
