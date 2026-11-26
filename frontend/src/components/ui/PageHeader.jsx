import Badge from './Badge.jsx'

const roleLabels = { owner: 'Property Owner', tenant: 'Tenant' }

export default function PageHeader({ title, description, role, actions }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {role && (
          <Badge tone={role} className="mb-3">
            {roleLabels[role]}
          </Badge>
        )}
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-slate-600">{description}</p>}
      </div>
      {actions && <div className="flex gap-3">{actions}</div>}
    </div>
  )
}