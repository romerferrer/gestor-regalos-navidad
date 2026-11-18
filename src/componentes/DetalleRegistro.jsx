import { useEffect } from 'react'
import {
  etiquetaEstadoInscripcion,
  etiquetaSexo,
  formatearFecha,
} from '../utilidades/formatos'

function Grupo({ titulo, children }) {
  return (
    <section className="mt-5">
      <h3 className="text-[11px] font-bold uppercase tracking-wide text-red-700">
        {titulo}
      </h3>
      <dl className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</dl>
    </section>
  )
}

function Campo({ etiqueta, valor }) {
  const texto = valor == null || valor === '' ? '—' : valor
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium text-slate-400">{etiqueta}</dt>
      <dd className="mt-0.5 break-words text-sm text-slate-800">{texto}</dd>
    </div>
  )
}

function siNo(valor) {
  return valor ? 'Sí' : 'No'
}

export default function DetalleRegistro({
  registro,
  modo,
  personas,
  adultos,
  perfiles,
  esAdmin,
  campaniaNombre,
  acciones = null,
  onCerrar,
}) {
  useEffect(() => {
    function alPresionarTecla(evento) {
      if (evento.key === 'Escape') onCerrar()
    }
    window.addEventListener('keydown', alPresionarTecla)
    return () => window.removeEventListener('keydown', alPresionarTecla)
  }, [onCerrar])

  const entrega = modo === 'entrega' ? registro : null
  const inscripcion = entrega ? registro.inscripcion : registro
  const nino = personas.get(inscripcion?.beneficiario?.persona_id)
  const adultoRegistro = adultos.get(inscripcion?.adulto_responsable_id)
  const adulto = personas.get(adultoRegistro?.persona_id)
  const perfilEncargado = perfiles.get(inscripcion?.encargado_id)
  const encargado = personas.get(perfilEncargado?.persona_id)
  const perfilEntrega = perfiles.get(entrega?.entregado_por)
  const entregadoPor = personas.get(perfilEntrega?.persona_id)
  const lugarEntrega = entrega?.lugar
  const lugarInscripcion = entrega ? inscripcion?.lugar : registro?.lugar

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detalle-titulo"
    >
      <div
        className="absolute inset-0 bg-slate-900/50"
        onClick={onCerrar}
        aria-hidden="true"
      />

      <div className="relative max-h-[88vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-h-[85vh] sm:max-w-xl sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-red-700">
              {entrega ? 'Detalle de la entrega' : 'Detalle de la inscripción'}
            </p>
            <h2 id="detalle-titulo" className="mt-1 truncate text-xl font-bold text-slate-900">
              {nino?.nombre || 'Registro sin nombre'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar detalle"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-xl leading-none text-slate-500 transition hover:bg-slate-100"
          >
            ×
          </button>
        </div>

        <Grupo titulo="Niño/a">
          <Campo etiqueta="Nombre" valor={nino?.nombre} />
          <Campo etiqueta="Edad" valor={inscripcion?.beneficiario?.edad} />
          <Campo etiqueta="Sexo" valor={etiquetaSexo(inscripcion?.beneficiario?.sexo)} />
          {esAdmin && <Campo etiqueta="RUT o IPE" valor={nino?.identificacion} />}
        </Grupo>

        <Grupo titulo="Adulto responsable">
          <Campo etiqueta="Nombre" valor={adulto?.nombre} />
          {esAdmin && (
            <>
              <Campo etiqueta="Contacto" valor={adultoRegistro?.contacto} />
              <Campo etiqueta="RUT o IPE" valor={adulto?.identificacion} />
            </>
          )}
        </Grupo>

        <Grupo titulo="Inscripción">
          <Campo etiqueta="Campaña" valor={campaniaNombre} />
          <Campo
            etiqueta="Fecha de inscripción"
            valor={formatearFecha(inscripcion?.fecha_inscripcion)}
          />
          <Campo
            etiqueta="Fecha y hora de entrega"
            valor={formatearFecha(inscripcion?.fecha_hora_entrega)}
          />
          <Campo
            etiqueta="Estado"
            valor={etiquetaEstadoInscripcion(inscripcion?.estado)}
          />
          <Campo etiqueta="Asume encargado" valor={siNo(inscripcion?.asume_encargado)} />
          <Campo etiqueta="Lugar de inscripción" valor={lugarInscripcion?.nombre} />
          <Campo etiqueta="Registrada por" valor={encargado?.nombre} />
          <Campo etiqueta="Observaciones" valor={inscripcion?.observaciones} />
        </Grupo>

        {entrega && (
          <Grupo titulo="Entrega">
            <Campo etiqueta="Fecha" valor={formatearFecha(entrega.fecha)} />
            <Campo etiqueta="Lugar de entrega" valor={lugarEntrega?.nombre} />
            <Campo etiqueta="Entregado por" valor={entregadoPor?.nombre} />
            <Campo etiqueta="Recibió encargado" valor={siNo(entrega.recibio_encargado)} />
            <Campo etiqueta="Observaciones" valor={entrega.observaciones} />
          </Grupo>
        )}

        {acciones && <div className="mt-6 border-t border-slate-200 pt-5">{acciones}</div>}
      </div>
    </div>
  )
}
