const palettes = [
  'from-sky-400 to-indigo-500',
  'from-emerald-400 to-teal-600',
  'from-amber-300 to-orange-500',
  'from-rose-400 to-purple-500',
  'from-cyan-400 to-blue-600',
  'from-lime-400 to-emerald-600',
]

export default function PropertyImage({ id = 0, src, alt = '', className = 'h-48', children }) {
  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-linear-to-br ${palettes[Number(id) % palettes.length]} ${className}`}
    >
      {src ? <img src={src} alt={alt} className="absolute inset-0 h-full w-full object-cover" /> : (
        <svg viewBox="0 0 32 32" className="h-16 w-16 text-white/70" aria-hidden="true">
          <path d="M16 7 6 15h3v9h14v-9h3L16 7Zm-2 17v-6h4v6h-4Z" fill="currentColor" />
        </svg>
      )}
      {children}
    </div>
  )
}
