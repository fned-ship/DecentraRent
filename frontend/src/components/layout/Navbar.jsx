import { useState } from 'react'
import { Link, NavLink } from 'react-router'
import Button from '../ui/Button.jsx'

const mainLinks = [
  { to: '/', label: 'Home', end: true },
  { to: '/properties', label: 'Properties' },
  { to: '/agreements', label: 'My Agreements' },
]

const roleLinks = [
  { to: '/owner', label: 'Owner', dot: 'bg-emerald-500' },
  { to: '/tenant', label: 'Tenant', dot: 'bg-sky-500' },
]

function linkClass({ isActive }) {
  return `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
  }`
}

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600">
        <svg viewBox="0 0 32 32" className="h-5 w-5" aria-hidden="true">
          <path d="M16 7 6 15h3v9h14v-9h3L16 7Zm-2 17v-6h4v6h-4Z" fill="#fff" />
        </svg>
      </span>
      <span className="text-lg font-bold tracking-tight text-slate-900">DecentraRent</span>
    </Link>
  )
}

function WalletButton() {
  // Placeholder: wired to the wallet service in Task 5.
  return (
    <Button size="sm" disabled title="Wallet connection is added in Task 5">
      Connect Wallet
    </Button>
  )
}

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-8">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {mainLinks.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={linkClass}>
                {l.label}
              </NavLink>
            ))}
            <span className="mx-2 h-5 w-px bg-slate-200" aria-hidden="true" />
            {roleLinks.map((l) => (
              <NavLink key={l.to} to={l.to} className={linkClass}>
                <span className={`h-2 w-2 rounded-full ${l.dot}`} aria-hidden="true" />
                {l.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <WalletButton />
          <button
            type="button"
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
            aria-label="Toggle menu"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-slate-200 bg-white px-4 py-3 md:hidden" aria-label="Mobile">
          <div className="flex flex-col gap-1">
            {mainLinks.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={linkClass} onClick={close}>
                {l.label}
              </NavLink>
            ))}
            {roleLinks.map((l) => (
              <NavLink key={l.to} to={l.to} className={linkClass} onClick={close}>
                <span className={`h-2 w-2 rounded-full ${l.dot}`} aria-hidden="true" />
                {l.label} dashboard
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </header>
  )
}