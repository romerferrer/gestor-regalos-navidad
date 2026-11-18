import { useCallback, useEffect, useState } from 'react'
import PantallaCarga from '../../../componentes/PantallaCarga'
import { cambiarEstadoCampania, listarCampanias } from '../../../supabase/campanias'
import { etiquetaEstado } from '../../../supabase/campania'

const TRANSICIONES = {
  INSCRIPCIONES: ['ENTREGAS', 'CANCELADA'],
  ENTREGAS: ['COMPLETADA', 'CANCELADA'],
  COMPLETADA: [],
  CANCELADA: [],
}

const TONOS_ESTADO = {
  INSCRIPCIONES: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  ENTREGAS: 'bg-sky-50 text-sky-800 ring-sky-600/20',
  COMPLETADA: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  CANCELADA: 'bg-red-50 text-red-800 ring-red-600/20',
}

export default function SeccionCampanias() {
  const [campanias, setCampanias] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [campaniaSeleccionada, setCampaniaSeleccionada] = useState(null)
  const [estadoNuevo, setEstadoNuevo] = useState(null)
  const [motivo, setMotivo] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [errorAccion, setErrorAccion] = useState(null)
  const [actualizacion, setActualizacion] = useState(0)

  useEffect(() => {
    let activo = true

    listarCampanias()
      .then((datos) => {
        if (!activo) return
        setCampanias(datos)
        setCargando(false)
      })
      .catch(() => {
        if (!activo) return
        setCampanias([])
        setError('No se pudieron cargar las campañas. Intenta nuevamente.')
        setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [actualizacion])

  const cerrarModal = useCallback(() => {
    if (!guardando) setCampaniaSeleccionada(null)
  }, [guardando])

  useEffect(() => {
    if (!campaniaSeleccionada) return undefined

    function alPresionarTecla(evento) {
      if (evento.key === 'Escape') cerrarModal()
    }

    window.addEventListener('keydown', alPresionarTecla)
    return () => window.removeEventListener('keydown', alPresionarTecla)
  }, [campaniaSeleccionada, cerrarModal])

  function abrirModal(campania) {
    setCampaniaSeleccionada(campania)
    setEstadoNuevo(null)
    setMotivo('')
    setErrorAccion(null)
  }

  async function confirmar() {
    if (!campaniaSeleccionada || !estadoNuevo) return

    const motivoFinal = estadoNuevo === 'CANCELADA' ? motivo.trim() : null
    if (estadoNuevo === 'CANCELADA' && !motivoFinal) {
      setErrorAccion('Escribe el motivo para cancelar la campaña.')
      return
    }

    setGuardando(true)
    setErrorAccion(null)

    try {
      await cambiarEstadoCampania({
        campaniaId: campaniaSeleccionada.id,
        estadoNuevo,
        estadoEsperado: campaniaSeleccionada.estado,
        motivo: motivoFinal,
      })

      // La fase de la campaña condiciona otras secciones, así que se recarga todo.
      window.location.reload()
    } catch (errorEnvio) {
      if (errorEnvio?.codigo === 'ESTADO_DESACTUALIZADO' || errorEnvio?.tipo === 'desactualizado') {
        setCampaniaSeleccionada(null)
        setError(null)
        setCargando(true)
        setAviso(errorEnvio.mensaje)
        setActualizacion((valor) => valor + 1)
      } else {
        setErrorAccion(
          errorEnvio?.mensaje ?? 'No se pudo cambiar el estado de la campaña. Intenta otra vez.',
        )
      }
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="text-lg font-bold text-slate-900">Campañas registradas</h2>
        <p className="mt-1 text-xs text-slate-500">
          Consulta el estado de cada campaña y cambia el estado de la vigente.
        </p>
      </section>

      {aviso && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800"
        >
          <span>{aviso}</span>
          <button
            type="button"
            onClick={() => setAviso(null)}
            aria-label="Cerrar aviso"
            className="text-lg leading-none text-amber-700"
          >
            ×
          </button>
        </div>
      )}

      {cargando ? (
        <PantallaCarga mensaje="Cargando campañas…" />
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      ) : campanias.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          Todavía no hay campañas registradas.
        </div>
      ) : (
        <div className="space-y-3">
          {campanias.map((campania) => {
            const destinos = TRANSICIONES[campania.estado] ?? []

            return (
              <section
                key={campania.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {campania.nombre || `Campaña ${campania.anio}`}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{campania.anio}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${
                      TONOS_ESTADO[campania.estado] ??
                      'bg-slate-100 text-slate-700 ring-slate-500/20'
                    }`}
                  >
                    {etiquetaEstado(campania.estado)}
                  </span>
                </div>

                {campania.estado === 'CANCELADA' && campania.motivo_cancelacion && (
                  <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-800">
                    <span className="font-semibold">Motivo:</span>{' '}
                    {campania.motivo_cancelacion}
                  </p>
                )}

                {destinos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => abrirModal(campania)}
                    className="mt-4 w-full rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-50 sm:w-auto"
                  >
                    Cambiar estado
                  </button>
                )}
              </section>
            )
          })}
        </div>
      )}

      {campaniaSeleccionada && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="campania-modal-titulo"
        >
          <div
            className="absolute inset-0 bg-slate-900/50"
            onClick={cerrarModal}
            aria-hidden="true"
          />

          <div className="relative max-h-[88vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-h-[85vh] sm:max-w-lg sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wide text-red-700">
                  Cambiar estado
                </p>
                <h2
                  id="campania-modal-titulo"
                  className="mt-1 truncate text-xl font-bold text-slate-900"
                >
                  {campaniaSeleccionada.nombre || `Campaña ${campaniaSeleccionada.anio}`}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Estado actual: {etiquetaEstado(campaniaSeleccionada.estado)}
                </p>
              </div>
              <button
                type="button"
                onClick={cerrarModal}
                disabled={guardando}
                aria-label="Cerrar"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-xl leading-none text-slate-500 transition hover:bg-slate-100 disabled:opacity-40"
              >
                ×
              </button>
            </div>

            <p className="mt-5 text-xs font-semibold text-slate-700">Nuevo estado</p>
            <div className="mt-2 space-y-2">
              {(TRANSICIONES[campaniaSeleccionada.estado] ?? []).map((destino) => (
                <button
                  key={destino}
                  type="button"
                  onClick={() => {
                    setEstadoNuevo(destino)
                    setErrorAccion(null)
                  }}
                  disabled={guardando}
                  className={`w-full rounded-xl border px-4 py-3 text-left text-sm font-semibold transition disabled:opacity-50 ${
                    estadoNuevo === destino
                      ? 'border-red-500 bg-red-50 text-red-800 ring-2 ring-red-100'
                      : 'border-slate-200 text-slate-700 hover:border-red-300 hover:bg-red-50/40'
                  }`}
                >
                  {etiquetaEstado(destino)}
                </button>
              ))}
            </div>

            {estadoNuevo === 'CANCELADA' && (
              <div className="mt-4">
                <label
                  htmlFor="motivo-cancelacion-campania"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Motivo de la cancelación
                </label>
                <textarea
                  id="motivo-cancelacion-campania"
                  rows={3}
                  value={motivo}
                  onChange={(evento) => setMotivo(evento.target.value)}
                  disabled={guardando}
                  placeholder="Escribe por qué se cancela la campaña…"
                  className="mt-2 w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100 disabled:opacity-60"
                />
              </div>
            )}

            {errorAccion && (
              <p
                role="alert"
                className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
              >
                {errorAccion}
              </p>
            )}

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={confirmar}
                disabled={guardando || !estadoNuevo}
                className="flex-1 rounded-xl bg-red-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {guardando ? 'Guardando…' : 'Confirmar cambio'}
              </button>
              <button
                type="button"
                onClick={cerrarModal}
                disabled={guardando}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
              >
                Volver
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
