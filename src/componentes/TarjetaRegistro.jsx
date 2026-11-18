import {
  etiquetaEstadoInscripcion,
  etiquetaSexo,
  formatearFecha,
  tonoEstadoInscripcion,
} from '../utilidades/formatos'

export default function TarjetaRegistro({
  registro,
  modo,
  personas,
  adultos,
  onAbrir,
  deshabilitada = false,
  nota = null,
}) {
  const inscripcion = modo === 'entrega' ? registro.inscripcion : registro
  const nino = personas.get(inscripcion?.beneficiario?.persona_id)
  const personaAdulto = adultos.get(inscripcion?.adulto_responsable_id)?.persona_id
  const adulto = personas.get(personaAdulto)
  const estado = inscripcion?.estado
  const lugar = registro.lugar
  const fecha = modo === 'entrega' ? registro.fecha : inscripcion?.fecha_inscripcion

  return (
    <button
      type="button"
      onClick={onAbrir}
      disabled={deshabilitada}
      aria-disabled={deshabilitada}
      className={`w-full rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition ${
        deshabilitada
          ? 'cursor-not-allowed opacity-70'
          : 'hover:border-red-300 hover:bg-red-50/30'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-slate-900">
            {nino?.nombre || 'Nombre no disponible'}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {inscripcion?.beneficiario?.edad != null
              ? `${inscripcion.beneficiario.edad} años`
              : 'Edad no registrada'}
            {' · '}
            {etiquetaSexo(inscripcion?.beneficiario?.sexo)}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${tonoEstadoInscripcion(
            estado,
          )}`}
        >
          {etiquetaEstadoInscripcion(estado)}
        </span>
      </div>

      <p className="mt-2 truncate text-xs text-slate-600">
        <span className="font-medium">Responsable:</span>{' '}
        {adulto?.nombre || 'Nombre no disponible'}
      </p>

      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
        <span>
          {modo === 'entrega' ? 'Entrega' : 'Inscripción'}: {formatearFecha(fecha)}
        </span>
        <span>{lugar?.nombre || 'Sin lugar'}</span>
        {inscripcion?.asume_encargado && (
          <span className="font-medium text-amber-700">Asume encargado</span>
        )}
        {modo === 'entrega' && (
          <span>
            Recibió encargado: {registro.recibio_encargado ? 'Sí' : 'No'}
          </span>
        )}
      </div>

      {nota && (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
          {nota}
        </p>
      )}
    </button>
  )
}
