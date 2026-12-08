import { useCallback, useEffect, useState } from 'react'
import PantallaCarga from '../../../componentes/PantallaCarga'
import {
  cambiarEstadoCampania,
  crearCampania,
  listarCampanias,
} from '../../../supabase/campanias'
import { etiquetaEstado } from '../../../supabase/campania'

const ESTADOS_ACTIVOS = new Set(['INSCRIPCIONES', 'ENTREGAS'])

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

export default function SeccionCampanias({ onCambioCampania }) {
  const [campanias, setCampanias] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [exito, setExito] = useState(null)
  const [campaniaSeleccionada, setCampaniaSeleccionada] = useState(null)
  const [estadoNuevo, setEstadoNuevo] = useState(null)
  const [motivo, setMotivo] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [errorAccion, setErrorAccion] = useState(null)
  const [actualizacion, setActualizacion] = useState(0)
  const [modalNueva, setModalNueva] = useState(false)
  const [nombreNueva, setNombreNueva] = useState('')
  const [anioNueva, setAnioNueva] = useState(() =>
    String(new Date().getFullYear()),
  )
  const [observacionesNueva, setObservacionesNueva] = useState('')
  const [creando, setCreando] = useState(false)
  const [errorCreacion, setErrorCreacion] = useState(null)

  const campaniaActiva = campanias.find((campania) =>
    ESTADOS_ACTIVOS.has(campania.estado),
  )

  useEffect(() => {
    let activo = true

    listarCampanias()
      .then((datos) => {
        if (!activo) return
        setCampanias(datos)
        setError(null)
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

  const cerrarNueva = useCallback(() => {
    if (!creando) setModalNueva(false)
  }, [creando])

  useEffect(() => {
    if (!campaniaSeleccionada && !modalNueva) return undefined

    function alPresionarTecla(evento) {
      if (evento.key !== 'Escape') return
      if (modalNueva) {
        cerrarNueva()
      } else {
        cerrarModal()
      }
    }

    window.addEventListener('keydown', alPresionarTecla)
    return () => window.removeEventListener('keydown', alPresionarTecla)
  }, [campaniaSeleccionada, modalNueva, cerrarModal, cerrarNueva])

  function abrirModal(campania) {
    setCampaniaSeleccionada(campania)
    setEstadoNuevo(null)
    setMotivo('')
    setErrorAccion(null)
    setExito(null)
  }

  function abrirNueva() {
    if (campaniaActiva) return
    setErrorCreacion(null)
    setExito(null)
    setModalNueva(true)
  }

  async function crear() {
    const nombre = nombreNueva.trim()
    const anio = Number(anioNueva)

    if (!nombre) {
      setErrorCreacion('Escribe el nombre de la campaña.')
      return
    }

    if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) {
      setErrorCreacion('El año debe ser un número entre 2000 y 2100.')
      return
    }

    setCreando(true)
    setErrorCreacion(null)
    setExito(null)

    try {
      const nueva = await crearCampania({
        nombre,
        anio,
        observaciones: observacionesNueva,
      })

      setModalNueva(false)
      setNombreNueva('')
      setAnioNueva(String(new Date().getFullYear()))
      setObservacionesNueva('')
      setExito(
        `Campaña "${nueva.nombre}" creada. Ya puedes configurar sus regalos.`,
      )
      setActualizacion((valor) => valor + 1)
      onCambioCampania?.()
    } catch (errorEnvio) {
      setErrorCreacion(
        errorEnvio?.mensaje ?? 'No se pudo crear la campaña. Intenta otra vez.',
      )
      if (errorEnvio?.tipo === 'campaniaActiva') {
        setActualizacion((valor) => valor + 1)
      }
    } finally {
      setCreando(false)
    }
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

      const nombreCampania =
        campaniaSeleccionada.nombre || `Campaña ${campaniaSeleccionada.anio}`

      setCampaniaSeleccionada(null)
      setExito(
        `La campaña "${nombreCampania}" pasó a ${etiquetaEstado(estadoNuevo)}.`,
      )
      setActualizacion((valor) => valor + 1)
      onCambioCampania?.()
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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900">Campañas registradas</h2>
            <p className="mt-1 text-xs text-slate-500">
              Consulta el estado de cada campaña y cambia el estado de la vigente.
            </p>
          </div>
          <button
            type="button"
            onClick={abrirNueva}
            disabled={cargando || Boolean(campaniaActiva)}
            title={campaniaActiva ? 'Ya existe una campaña activa' : undefined}
            className="w-full shrink-0 rounded-xl bg-red-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            Nueva campaña
          </button>
        </div>
        {campaniaActiva && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
            Ya hay una campaña activa:{' '}
            <span className="font-bold">
              {campaniaActiva.nombre || `Campaña ${campaniaActiva.anio}`}
            </span>
            . Para crear otra, primero complétala o cancélala.
          </p>
        )}
      </section>

      {exito && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          <span>{exito}</span>
          <button
            type="button"
            onClick={() => setExito(null)}
            aria-label="Cerrar aviso"
            className="text-lg leading-none text-emerald-700"
          >
            ×
          </button>
        </div>
      )}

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

      {modalNueva && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="nueva-campania-titulo"
        >
          <div
            className="absolute inset-0 bg-slate-900/50"
            onClick={cerrarNueva}
            aria-hidden="true"
          />

          <div className="relative max-h-[88vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-h-[85vh] sm:max-w-lg sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wide text-red-700">
                  Nueva campaña
                </p>
                <h2
                  id="nueva-campania-titulo"
                  className="mt-1 text-xl font-bold text-slate-900"
                >
                  Crear campaña
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Se creará en estado “Inscripciones abiertas”. Sólo puede existir
                  una campaña activa a la vez.
                </p>
              </div>
              <button
                type="button"
                onClick={cerrarNueva}
                disabled={creando}
                aria-label="Cerrar"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-xl leading-none text-slate-500 transition hover:bg-slate-100 disabled:opacity-40"
              >
                ×
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="campania-nombre"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Nombre de la campaña
                </label>
                <input
                  id="campania-nombre"
                  type="text"
                  value={nombreNueva}
                  onChange={(evento) => setNombreNueva(evento.target.value)}
                  disabled={creando}
                  maxLength={120}
                  placeholder="Por ejemplo, Navidad 2026"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="campania-anio"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Año
                </label>
                <input
                  id="campania-anio"
                  type="number"
                  inputMode="numeric"
                  min={2000}
                  max={2100}
                  step={1}
                  value={anioNueva}
                  onChange={(evento) => setAnioNueva(evento.target.value)}
                  disabled={creando}
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="campania-observaciones"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Observaciones (opcional)
                </label>
                <textarea
                  id="campania-observaciones"
                  rows={3}
                  value={observacionesNueva}
                  onChange={(evento) =>
                    setObservacionesNueva(evento.target.value)
                  }
                  disabled={creando}
                  maxLength={500}
                  placeholder="Notas internas de la campaña…"
                  className="mt-2 w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100 disabled:opacity-60"
                />
              </div>
            </div>

            {errorCreacion && (
              <p
                role="alert"
                className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
              >
                {errorCreacion}
              </p>
            )}

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={crear}
                disabled={creando || !nombreNueva.trim()}
                className="flex-1 rounded-xl bg-red-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {creando ? 'Creando…' : 'Crear campaña'}
              </button>
              <button
                type="button"
                onClick={cerrarNueva}
                disabled={creando}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
