export default function Container({ className = '', children }) {
  return (
    <div className={`mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 ${className}`}>
      {children}
    </div>
  )
}