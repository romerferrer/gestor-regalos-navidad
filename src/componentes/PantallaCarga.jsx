export default function PantallaCarga({ mensaje = 'Cargando…' }) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 bg-slate-50 px-6 text-center">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-red-200 border-t-red-700" />
      <p className="text-sm font-medium text-slate-600">{mensaje}</p>
    </div>
  )
}
