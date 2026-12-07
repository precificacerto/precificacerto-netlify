import React, { ReactNode, useEffect, useRef, useState, useCallback, lazy, Suspense } from 'react'
import Head from 'next/head'
import { APP_TITLE } from '@/constants/page-titles'
import { Nav } from './nav.component'
import { useAuth } from '@/hooks/use-auth.hook'
import { PERMISSIONS } from '@/shared/enums/permissions'
import { TrialBanner } from '../trial-banner.component'
import { MenuOutlined } from '@ant-design/icons'
import { useDevice } from '@/contexts/device.context'
import { MobileShell } from './mobile-shell.component'
import type { MenuProps } from 'antd'

const ChooseCalcModal = lazy(() =>
  import('../choose-calc-modal.component').then(m => ({ default: m.ChooseCalcModal }))
)

/** Quanto o mouse fica na borda antes de abrir (evita abrir ao passar de raspão) e quanto espera depois de sair do menu para fechar. */
export const ATRASO_DA_BORDA_MS = 120
export const ATRASO_DE_FECHAR_MS = 250

type Props = {
  children: ReactNode
  showAside?: boolean
  title?: string
  tabTitle?: string
  subtitle?: string
  mobileShowBack?: boolean
  mobilePrimaryAction?: ReactNode
  mobileMenuItems?: MenuProps['items']
  mobileFab?: ReactNode
}

const Layout = ({
  children,
  showAside = true,
  title,
  tabTitle,
  subtitle,
  mobileShowBack,
  mobilePrimaryAction,
  mobileMenuItems,
  mobileFab,
}: Props) => {
  const [showCalcModal, setShowCalcModal] = useState<boolean>(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { currentUser } = useAuth()
  const { isMobile, isTablet } = useDevice()
  const useMobileShell = isMobile || isTablet

  // 07/12/2026 (dono do produto): no computador o menu da esquerda fica OCULTO e a tela inteira é da página. Ele aparece quando o
  // mouse encosta na borda esquerda (some quando o mouse sai dele) ou quando a pessoa clica no botão do menu (fica até fechar:
  // clicar fora, Esc ou o botão de novo). `sidebarOpen` é o aberto pelo botão; `pelaBorda`, o aberto pelo mouse.
  const [pelaBorda, setPelaBorda] = useState(false)
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null)
  const adiar = useCallback((fn: () => void, ms: number) => {
    if (espera.current) clearTimeout(espera.current)
    espera.current = setTimeout(fn, ms)
  }, [])
  const encostouNaBorda = useCallback(() => adiar(() => setPelaBorda(true), ATRASO_DA_BORDA_MS), [adiar])
  const saiuDaBorda = useCallback(() => { if (espera.current) clearTimeout(espera.current) }, [])
  const entrouNoMenu = useCallback(() => { if (espera.current) clearTimeout(espera.current) }, [])
  const saiuDoMenu = useCallback(() => adiar(() => setPelaBorda(false), ATRASO_DE_FECHAR_MS), [adiar])
  const menuAberto = sidebarOpen || pelaBorda

  const closeSidebar = useCallback(() => { setSidebarOpen(false); setPelaBorda(false) }, [])

  useEffect(() => {
    if (!menuAberto) return
    const aoTeclar = (e: KeyboardEvent) => { if (e.key === 'Escape') closeSidebar() }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [menuAberto, closeSidebar])

  useEffect(() => () => { if (espera.current) clearTimeout(espera.current) }, [])

  useEffect(() => {
    if (
      !currentUser ||
      currentUser.is_super_admin ||
      currentUser.permissions.find((permission) => permission === PERMISSIONS.REPRESENTATIVE)
    )
      return

    if (
      currentUser.calcType === undefined ||
      currentUser.monthlyWorkloadInMinutes === undefined ||
      currentUser.unitMeasure === undefined ||
      currentUser.numProductiveSectorEmployee === undefined ||
      currentUser.numComercialSectorEmployee === undefined ||
      currentUser.numAdministrativeSectorEmployee === undefined
    ) {
      setShowCalcModal(true)
    } else {
      setShowCalcModal(false)
    }
  }, [currentUser])

  const metaDescription = subtitle || 'Precifica Certo - Plataforma de gestão e precificação inteligente para seu negócio'

  const head = (
    <Head>
      <title>{`${title || tabTitle} | ${APP_TITLE}`}</title>
      <meta name="description" content={metaDescription} />
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      <link rel="icon" href="/favicon.ico" />
    </Head>
  )

  const calcModal = showCalcModal && (
    <Suspense fallback={null}>
      <ChooseCalcModal open={showCalcModal} handleShowModal={(value) => setShowCalcModal(value)} />
    </Suspense>
  )

  if (useMobileShell && showAside) {
    return (
      <>
        {head}
        <TrialBanner />
        <MobileShell
          title={title}
          subtitle={subtitle}
          showBack={mobileShowBack}
          primaryAction={mobilePrimaryAction}
          menuItems={mobileMenuItems}
          fab={mobileFab}
        >
          {children}
        </MobileShell>
        {calcModal}
      </>
    )
  }

  return (
    <>
      {head}

      <div className="app-layout app-layout--menu-oculto">
        {/* Sidebar overlay (mobile) */}
        {showAside && (
          <div
            className={`sidebar-overlay${sidebarOpen ? ' active' : ''}`}
            onClick={closeSidebar}
          />
        )}

        {/* A borda esquerda: encostar o mouse abre o menu */}
        {showAside && !menuAberto && (
          <div className="menu-borda-esquerda" data-testid="menu-borda-esquerda" onMouseEnter={encostouNaBorda} onMouseLeave={saiuDaBorda} aria-hidden="true" />
        )}

        {/* Sidebar */}
        {showAside && (
          <div
            className={menuAberto ? 'app-sidebar-wrapper open' : 'app-sidebar-wrapper'}
            data-testid="menu-lateral"
            onMouseEnter={entrouNoMenu}
            onMouseLeave={saiuDoMenu}
          >
            <Nav />
          </div>
        )}

        {/* Main Content */}
        <div className="app-main">
          <TrialBanner />
          <div className="app-content">
            {/* Mobile menu button */}
            {showAside && (
              <button
                className="mobile-menu-btn"
                onClick={() => (menuAberto ? closeSidebar() : setSidebarOpen(true))}
                aria-label={menuAberto ? 'Fechar menu' : 'Abrir menu'}
                aria-expanded={menuAberto}
              >
                <MenuOutlined style={{ fontSize: 22 }} />
              </button>
            )}

            {/* Page Header */}
            {title && (
              <div className="page-header">
                <div className="page-header-row">
                  <div>
                    <h1>{title}</h1>
                    {subtitle && <p className="page-header-subtitle">{subtitle}</p>}
                  </div>
                </div>
              </div>
            )}

            {/* Page Content */}
            <main id="main-content">{children}</main>
          </div>
        </div>
      </div>

      {calcModal}
    </>
  )
}

export { Layout }
