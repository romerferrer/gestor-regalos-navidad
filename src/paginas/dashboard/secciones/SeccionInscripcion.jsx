import FormularioInscripcion from '../../../componentes/FormularioInscripcion'
import Icono from '../../../componentes/Icono'
import PantallaCarga from '../../../componentes/PantallaCarga'
import { etiquetaEstado, useCampania } from '../../../supabase/campania'

const DESCRIPCIONES_FASE = {
  ENTREGAS:
    'La campaña está en la fase de entregas. No se pueden registrar nuevas inscripciones en este momento.',
  COMPLETADA:
    'La campaña ya fue completada. No se pueden registrar nuevas inscripciones.',
  CANCELADA:
    'La campaña fue cancelada. No se pueden registrar nuevas inscripciones.',
}

function TarjetaInformativa({ titulo, descripcion, puntos = [] }) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-700">
          <Icono nombre="inicio" className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900 sm:text-xl">{titulo}</h2>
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
    </section>
  )
}

export default function SeccionInscripcion() {
  const { campania, cargando, error } = useCampania()

  if (cargando) {
    return <PantallaCarga mensaje="Consultando la campaña vigente…" />
  }

  if (error) {
    return (
      <TarjetaInformativa
        titulo="No se pudo consultar la campaña"
        descripcion={error}
      />
    )
  }

  if (!campania) {
    return (
      <TarjetaInformativa
        titulo="Todavía no hay una campaña vigente"
        descripcion="Cuando se cree la campaña anual, aquí aparecerá la inscripción de niños y niñas."
      />
    )
  }

  const encabezado = (
    <div className="rounded-2xl bg-gradient-to-br from-red-700 to-red-900 p-5 text-white shadow-sm">
      <p className="text-xs font-medium text-red-100">
        {campania.nombre || 'Campaña anual'} · {campania.anio}
      </p>
      <p className="mt-1 text-xl font-bold">{etiquetaEstado(campania.estado)}</p>
    </div>
  )

  if (campania.estado !== 'INSCRIPCIONES') {
    return (
      <div className="space-y-4">
        {encabezado}
        <TarjetaInformativa
          titulo="Las inscripciones no están abiertas"
          descripcion={
            DESCRIPCIONES_FASE[campania.estado] ??
            'En este momento no se pueden registrar inscripciones.'
          }
          puntos={[
            'Las inscripciones se abren cuando el superadministrador cambia la campaña a la fase correspondiente.',
          ]}
        />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {encabezado}
      <FormularioInscripcion />
    </div>
  )
}
