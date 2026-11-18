import { useCallback, useEffect, useState } from 'react'
import PantallaCarga from '../../../componentes/PantallaCarga'
import { etiquetaEstado, obtenerCampaniaActiva } from '../../../supabase/campania'
import {
  claveSlot,
  eliminarRegalo,
  guardarRegalo,
  listarRegalos,
  SLOTS_REGALO,
} from '../../../supabase/regalos'

function formatearPrecio(valor) {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(valor)
}

export default function SeccionRegalos() {
  const [campania, setCampania] = useState(null)
  const [regalos, setRegalos] = useState(new Map())
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)
  const [slotActivo, setSlotActivo] = useState(null)
  const [nombre, setNombre] = useState('')
  const [precio, setPrecio] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [errorAccion, setErrorAccion] = useState(null)
  const [confirmarBorrado, setConfirmarBorrado] = useState(false)
  const [actualizacion, setActualizacion] = useState(0)

  useEffect(() => {
    let activo = true

    obtenerCampaniaActiva()
      .then(async (campaniaActiva) => {
        if (!activo) return
        if (!campaniaActiva) {
          setCampania(null)
          setRegalos(new Map())
          setCargando(false)
          return
        }

        const datos = await listarRegalos(campaniaActiva.id)
        if (!activo) return
        setCampania(campaniaActiva)
        setRegalos(
          new Map(
            datos.map((regalo) => [
              claveSlot(regalo.rango_edad, regalo.sexo_dirigido),
              regalo,
            ]),
          ),
        )
        setCargando(false)
      })
      .catch(() => {
        if (!activo) return
        setCampania(null)
        setRegalos(new Map())
        setError('No se pudieron cargar los regalos. Intenta nuevamente.')
        setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [actualizacion])

  const cerrarModal = useCallback(() => {
    if (!guardando) setSlotActivo(null)
  }, [guardando])

  useEffect(() => {
    if (!slotActivo) return undefined

    function alPresionarTecla(evento) {
      if (evento.key === 'Escape') cerrarModal()
    }

    window.addEventListener('keydown', alPresionarTecla)
    return () => window.removeEventListener('keydown', alPresionarTecla)
  }, [slotActivo, cerrarModal])

  const enEntregas = campania?.estado === 'ENTREGAS'

  function abrirSlot(slot) {
    const regalo = regalos.get(claveSlot(slot.rangoEdad, slot.sexo))
    setSlotActivo({ slot, regalo })
    setNombre(regalo?.nombre ?? '')
    setPrecio(regalo ? String(regalo.precio) : '')
    setErrorAccion(null)
    setConfirmarBorrado(false)
  }

  async function guardar() {
    if (!slotActivo || !campania) return

    const nombreFinal = nombre.trim()
    const precioFinal = Number(precio)
    if (!nombreFinal) {
      setErrorAccion('Escribe el nombre del regalo.')
      return
    }
    if (!Number.isInteger(precioFinal) || precioFinal < 0) {
      setErrorAccion('El precio debe ser un número entero mayor o igual a cero.')
      return
    }

    setGuardando(true)
    setErrorAccion(null)

    try {
      await guardarRegalo({
        campaniaId: campania.id,
        rangoEdad: slotActivo.slot.rangoEdad,
        sexo: slotActivo.slot.sexo,
        nombre: nombreFinal,
        precio: precioFinal,
      })
      setSlotActivo(null)
      setActualizacion((valor) => valor + 1)
    } catch (errorEnvio) {
      setErrorAccion(
        errorEnvio?.mensaje ?? 'No se pudo guardar el regalo. Intenta otra vez.',
      )
    } finally {
      setGuardando(false)
    }
  }

  async function borrar() {
    if (!slotActivo?.regalo) return

    setGuardando(true)
    setErrorAccion(null)

    try {
      await eliminarRegalo(slotActivo.regalo.id)
      setSlotActivo(null)
      setActualizacion((valor) => valor + 1)
    } catch (errorEnvio) {
      setErrorAccion(
        errorEnvio?.mensaje ?? 'No se pudo quitar el regalo. Intenta otra vez.',
      )
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="text-lg font-bold text-slate-900">Regalos de la campaña</h2>
        <p className="mt-1 text-xs text-slate-500">
          {campania
            ? `${campania.nombre || `Campaña ${campania.anio}`} · ${etiquetaEstado(campania.estado)}`
            : 'No hay ninguna campaña activa.'}
        </p>
      </section>

      {enEntregas && campania && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Durante la fase de entregas no se puede editar ni quitar un regalo ya registrado.
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {cargando ? (
        <PantallaCarga mensaje="Cargando regalos…" />
      ) : !campania ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          No se puede registrar regalos sin una campaña activa.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SLOTS_REGALO.map((slot) => {
            const regalo = regalos.get(claveSlot(slot.rangoEdad, slot.sexo))
            const soloLectura = Boolean(regalo) && enEntregas

            return (
              <button
                key={claveSlot(slot.rangoEdad, slot.sexo)}
                type="button"
                onClick={() => abrirSlot(slot)}
                className="flex min-h-[130px] flex-col rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-red-300 hover:bg-red-50/30"
              >
                <p className="text-sm font-bold text-slate-900">{slot.etiqueta}</p>
                <p className="mt-2 break-words text-sm text-slate-700">
                  {regalo?.nombre || 'Sin registrar'}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-500">
                  {regalo ? formatearPrecio(regalo.precio) : 'Toca para registrar'}
                </p>
                <span
                  className={`mt-auto self-start rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    soloLectura
                      ? 'bg-amber-50 text-amber-800'
                      : regalo
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {soloLectura ? 'Sólo lectura' : regalo ? 'Registrado' : 'Sin registrar'}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {slotActivo && campania && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="regalo-modal-titulo"
        >
          <div
            className="absolute inset-0 bg-slate-900/50"
            onClick={cerrarModal}
            aria-hidden="true"
          />

          <div className="relative max-h-[88vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-h-[85vh] sm:max-w-lg sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-red-700">
                  {slotActivo.regalo ? 'Regalo registrado' : 'Nuevo regalo'}
                </p>
                <h2
                  id="regalo-modal-titulo"
                  className="mt-1 text-xl font-bold text-slate-900"
                >
                  {slotActivo.slot.etiqueta}
                </h2>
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

            {slotActivo.regalo && enEntregas ? (
              <div className="mt-5 space-y-3 rounded-2xl bg-slate-50 p-4">
                <p className="text-sm text-slate-700">
                  <span className="font-semibold">Regalo:</span> {slotActivo.regalo.nombre}
                </p>
                <p className="text-sm text-slate-700">
                  <span className="font-semibold">Precio:</span>{' '}
                  {formatearPrecio(slotActivo.regalo.precio)}
                </p>
                <p className="text-xs text-amber-800">
                  No se puede editar ni quitar mientras la campaña esté en entregas.
                </p>
                <button
                  type="button"
                  onClick={cerrarModal}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Cerrar
                </button>
              </div>
            ) : (
              <form
                className="mt-5 space-y-4"
                onSubmit={(evento) => {
                  evento.preventDefault()
                  guardar()
                }}
              >
                <div>
                  <label
                    htmlFor="nombre-regalo"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Nombre del regalo
                  </label>
                  <input
                    id="nombre-regalo"
                    type="text"
                    value={nombre}
                    onChange={(evento) => setNombre(evento.target.value)}
                    disabled={guardando}
                    placeholder="Ej. Pelota de fútbol"
                    className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100 disabled:opacity-60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="precio-regalo"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Precio (CLP, entero)
                  </label>
                  <input
                    id="precio-regalo"
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={precio}
                    onChange={(evento) => setPrecio(evento.target.value)}
                    disabled={guardando}
                    placeholder="Ej. 5000"
                    className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100 disabled:opacity-60"
                  />
                </div>

                {errorAccion && (
                  <p
                    role="alert"
                    className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                  >
                    {errorAccion}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={guardando}
                  className="w-full rounded-xl bg-red-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {guardando ? 'Guardando…' : slotActivo.regalo ? 'Guardar cambios' : 'Registrar regalo'}
                </button>
              </form>
            )}

            {slotActivo.regalo && !enEntregas && (
              <div className="mt-5 border-t border-slate-200 pt-5">
                {confirmarBorrado ? (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={borrar}
                      disabled={guardando}
                      className="flex-1 rounded-xl bg-red-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-red-800 disabled:opacity-50"
                    >
                      Sí, quitar regalo
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmarBorrado(false)}
                      disabled={guardando}
                      className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmarBorrado(true)}
                    disabled={guardando}
                    className="w-full rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                  >
                    Quitar regalo
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
