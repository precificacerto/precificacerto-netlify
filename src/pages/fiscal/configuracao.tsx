import { useEffect } from 'react'
import { useRouter } from 'next/router'

/** 04/12/2026 (dono do produto): a configuração fiscal mudou para Configurações › Notas fiscais. A rota antiga leva para lá. */
export default function FiscalConfiguracao(): null {
    const router = useRouter()
    useEffect(() => { router.replace('/configuracoes?tab=notas-fiscais') }, [router])
    return null
}
