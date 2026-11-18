import { useCallback, useEffect, useMemo, useState } from 'react'
import Icono from '../../../componentes/Icono'
import PantallaCarga from '../../../componentes/PantallaCarga'
import {
  actualizarLugar,
  crearLugar,
  eliminarLugar,
  listarLugares,
} from '../../../supabase/lugares'
import { useSesion } from '../../../supabase/useSesion'

function mensajeDeError(error) {
  const texto = String(error?.message ?? '').toLowerCase()
  if (texto.includes('foreign key') || texto.includes('restrict')) {
    return 'No se puede eliminar el lugar porque tiene encargados, inscripciones o entregas asociados.'
  }
  return 'No se pudo completar la acción. Intenta nuevamente.'
}

export default function SeccionLugares() {
  const { esSuperAdmin } = useSesion()

  const [lugares, setLugares] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)
  const [formulario, setFormulario] = useState(null)
  const [confirmacion, setConfirmacion] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState(null)

  const recargar = useCallback(async () => {
    const datos = await listarLugares()
    setLugares(datos)
  }, [])

  useEffect(() => {
    let activo = true
    listarLugares()
      .then((datos) => {
        if (!activo) return
        setLugares(datos)
        setCargando(false)
      })
      .catch(() => {
        if (!activo) return
        setError('No se pudieron cargar los lugares de inscripción.')
        setCargando(false)
      })
    return () => {
      activo = false
    }
  }, [])

  const grupos = useMemo(() => {
    const agrupados = new Map()
    for (const lugar of lugares) {
      const territorio = lugar.territorio || 'Sin territorio'
      if (!agrupados.has(territorio)) agrupados.set(territorio, [])
      agrupados.get(territorio).push(lugar)
    }
    return [...agrupados.entries()].sort(([a], [b]) =>
      a.localeCompare(b, 'es', { sensitivity: 'base' }),
    )
  }, [lugares])

  const territorios = useMemo(
    () => [...new Set(lugares.map((lugar) => lugar.territorio).filter(Boolean))],
    [lugares],
  )

  function abrirNuevo() {
    setAviso(null)
    setFormulario({ id: null, nombre: '', territorio: '' })
  }

  function abrirEdicion(lugar) {
    setAviso(null)
    setFormulario({
      id: lugar.id,
      nombre: lugar.nombre,
      territorio: lugar.territorio ?? '',
    })
  }

  async function guardar(evento) {
    evento.preventDefault()
    if (!formulario?.nombre.trim() || guardando) return

    setGuardando(true)
    setAviso(null)
    const datos = {
      nombre: formulario.nombre.trim(),
      territorio: formulario.territorio.trim(),
    }

    try {
      if (formulario.id) {
        await actualizarLugar(formulario.id, datos)
      } else {
        await crearLugar(datos)
      }
      await recargar()
      setFormulario(null)
      setAviso({
        tipo: 'exito',
        texto: formulario.id ? 'Lugar actualizado.' : 'Lugar creado.',
      })
    } catch (errorGuardar) {
      setAviso({ tipo: 'error', texto: mensajeDeError(errorGuardar) })
    } finally {
      setGuardando(false)
    }
  }

  async function borrar() {
    if (!confirmacion) return
    setGuardando(true)
    setAviso(null)
    try {
      await eliminarLugar(confirmacion.id)
      await recargar()
      setAviso({ tipo: 'exito', texto: 'Lugar eliminado.' })
    } catch (errorBorrar) {
      setAviso({ tipo: 'error', texto: mensajeDeError(errorBorrar) })
    } finally {
      setConfirmacion(null)
      setGuardando(false)
    }
  }

  if (cargando) {
    return <PantallaCarga mensaje="Consultando los lugares de inscripción…" />
  }

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Lugares de inscripción</h2>
            <p className="mt-1 text-xs text-slate-500">
              {lugares.length} lugar(es) agrupados por territorio.
            </p>
          </div>
          {esSuperAdmin && (
            <button
              type="button"
              onClick={abrirNuevo}
              className="rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-800"
            >
              Nuevo lugar
            </button>
          )}
        </div>

        {!esSuperAdmin && (
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
            Sólo un superadministrador puede crear, editar o eliminar lugares.
          </p>
        )}

        {aviso && (
          <p
            className={`mt-4 rounded-xl px-4 py-3 text-xs font-medium ${
              aviso.tipo === 'error'
                ? 'border border-red-200 bg-red-50 text-red-800'
                : 'border border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
            role="status"
          >
            {aviso.texto}
          </p>
        )}

        {error && (
          <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
            {error}
          </p>
        )}
      </section>

      {formulario && (
        <form
          onSubmit={guardar}
          className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
        >
          <h3 className="text-sm font-bold text-slate-800">
            {formulario.id ? 'Editar lugar' : 'Nuevo lugar'}
          </h3>
          <div>
            <label htmlFor="lugar-nombre" className="text-xs font-medium text-slate-600">
              Nombre
            </label>
            <input
              id="lugar-nombre"
              type="text"
              required
              value={formulario.nombre}
              onChange={(evento) =>
                setFormulario({ ...formulario, nombre: evento.target.value })
              }
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
            />
          </div>
          <div>
            <label htmlFor="lugar-territorio" className="text-xs font-medium text-slate-600">
              Territorio
            </label>
            <input
              id="lugar-territorio"
              type="text"
              list="territorios-conocidos"
              value={formulario.territorio}
              onChange={(evento) =>
                setFormulario({ ...formulario, territorio: evento.target.value })
              }
              placeholder="Opcional"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
            />
            <datalist id="territorios-conocidos">
              {territorios.map((territorio) => (
                <option key={territorio} value={territorio} />
              ))}
            </datalist>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={guardando}
              className="rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-800 disabled:opacity-50"
            >
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
            <button
              type="button"
              onClick={() => setFormulario(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {confirmacion && (
        <div
          className="space-y-3 rounded-3xl border border-red-200 bg-red-50 p-4"
          role="alertdialog"
          aria-labelledby="confirmar-eliminacion"
        >
          <p id="confirmar-eliminacion" className="text-sm text-red-900">
            ¿Eliminar el lugar <strong>{confirmacion.nombre}</strong>? Esta acción no se puede deshacer.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={borrar}
              disabled={guardando}
              className="rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-800 disabled:opacity-50"
            >
              {guardando ? 'Eliminando…' : 'Eliminar'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmacion(null)}
              className="rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {grupos.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          Todavía no hay lugares de inscripción.
        </p>
      ) : (
        grupos.map(([territorio, lugaresDelTerritorio]) => (
          <section
            key={territorio}
            className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
          >
            <div className="flex items-center gap-2">
              <Icono nombre="lugares" className="h-5 w-5 text-red-700" />
              <h3 className="text-sm font-bold text-slate-800">{territorio}</h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                {lugaresDelTerritorio.length}
              </span>
            </div>
            <ul className="mt-3 divide-y divide-slate-100">
              {lugaresDelTerritorio.map((lugar) => (
                <li
                  key={lugar.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {lugar.nombre}
                    </p>
                    <p className="text-[11px] text-slate-400">ID {lugar.id}</p>
                  </div>
                  {esSuperAdmin && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => abrirEdicion(lugar)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAviso(null)
                          setConfirmacion(lugar)
                        }}
                        className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-50"
                      >
                        Eliminar
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  )
}
