export default function Card({ className = '', children, ...props }) {
  return (
    <div
      className={`rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200 ${className}`}
      {...props}
    >
      {children}
    </div>
  )
}