import Icono from './Icono'

export default function TarjetaSeccion({
  icono,
  titulo,
  descripcion,
  puntos = [],
  nota,
}) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-700">
          <Icono nombre={icono} className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900 sm:text-xl">{titulo}</h2>
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-800">
              Próximamente
            </span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{descripcion}</p>
        </div>
      </div>

      {puntos.length > 0 && (
        <ul className="mt-5 space-y-2 border-t border-slate-100 pt-5">
          {puntos.map((punto) => (
            <li key={punto} className="flex items-start gap-2 text-sm text-slate-700">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
              <span>{punto}</span>
            </li>
          ))}
        </ul>
      )}

      {nota && (
        <p className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-500">
          {nota}
        </p>
      )}
    </section>
  )
}
