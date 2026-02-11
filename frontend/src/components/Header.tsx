import { Link, useLocation } from 'react-router-dom'
import { WalletConnect } from './WalletConnect'

export function Header() {
  const location = useLocation()

  const navLinks = [
    { path: '/', label: 'Markets' },
    { path: '/create', label: 'Create' },
    { path: '/my-bets', label: 'My Bets' },
  ]

  return (
    <header className="border-b border-[var(--fusionx-border)] bg-[var(--fusionx-bg-card)]">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 bg-[var(--fusionx-primary)] rounded-lg flex items-center justify-center font-bold text-black text-sm">
            FX
          </div>
          <span className="text-xl font-bold text-[var(--fusionx-text)] hidden sm:block">FusionX</span>
        </Link>

        {/* Navigation - hidden on very small screens */}
        <nav className="flex items-center gap-3 sm:gap-6">
          {navLinks.map(({ path, label }) => (
            <Link
              key={path}
              to={path}
              className={`text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                location.pathname === path
                  ? 'text-[var(--fusionx-primary)]'
                  : 'text-[var(--fusionx-text-secondary)] hover:text-[var(--fusionx-text)]'
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>

        {/* Wallet */}
        <div className="shrink-0">
          <WalletConnect />
        </div>
      </div>
    </header>
  )
}
