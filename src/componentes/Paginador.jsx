import { REGISTROS_POR_PAGINA } from '../supabase/registros'

export default function Paginador({ pagina, totalPaginas, total, onCambiar }) {
  if (total === 0) return null

  const desde = (pagina - 1) * REGISTROS_POR_PAGINA + 1
  const hasta = Math.min(pagina * REGISTROS_POR_PAGINA, total)

  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 sm:flex-row sm:justify-between">
      <p className="text-xs text-slate-500">
        Mostrando {desde}–{hasta} de {total}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onCambiar(pagina - 1)}
          disabled={pagina <= 1}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Anterior
        </button>
        <span className="min-w-[86px] text-center text-xs font-semibold text-slate-700">
          Página {pagina} de {totalPaginas}
        </span>
        <button
          type="button"
          onClick={() => onCambiar(pagina + 1)}
          disabled={pagina >= totalPaginas}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Siguiente
        </button>
      </div>
    </div>
  )
}
