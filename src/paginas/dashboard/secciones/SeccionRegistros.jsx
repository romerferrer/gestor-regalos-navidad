import { useEffect, useState } from 'react'
import DetalleRegistro from '../../../componentes/DetalleRegistro'
import Icono from '../../../componentes/Icono'
import Paginador from '../../../componentes/Paginador'
import PantallaCarga from '../../../componentes/PantallaCarga'
import TarjetaRegistro from '../../../componentes/TarjetaRegistro'
import { etiquetaEstado, useCampania } from '../../../supabase/campania'
import {
  listarEntregas,
  listarInscripciones,
  obtenerAdultos,
  obtenerPersonas,
  obtenerPerfiles,
  REGISTROS_POR_PAGINA,
} from '../../../supabase/registros'
import { useSesion } from '../../../supabase/useSesion'

function Aviso({ children, tono = 'neutro' }) {
  const clases = {
    neutro: 'border-slate-200 bg-white text-slate-600',
    error: 'border-red-200 bg-red-50 text-red-800',
  }
  return (
    <div className={`rounded-2xl border p-4 text-sm ${clases[tono]}`}>{children}</div>
  )
}

export default function SeccionRegistros() {
  const { esAdmin, lugar } = useSesion()
  const { campania, cargando: cargandoCampania, error: errorCampania } = useCampania()

  const [modoAdmin, setModoAdmin] = useState('inscripcion')
  const [pagina, setPagina] = useState(1)
  const [busqueda, setBusqueda] = useState('')
  const [busquedaAplicada, setBusquedaAplicada] = useState('')
  const [registros, setRegistros] = useState([])
  const [personas, setPersonas] = useState(new Map())
  const [adultos, setAdultos] = useState(new Map())
  const [perfiles, setPerfiles] = useState(new Map())
  const [total, setTotal] = useState(0)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)
  const [detalle, setDetalle] = useState(null)

  const faseValida =
    campania?.estado === 'INSCRIPCIONES' || campania?.estado === 'ENTREGAS'
  const modo = esAdmin
    ? modoAdmin
    : campania?.estado === 'ENTREGAS'
      ? 'entrega'
      : 'inscripcion'
  const totalPaginas = Math.max(1, Math.ceil(total / REGISTROS_POR_PAGINA))
  const paginaEfectiva = Math.min(pagina, totalPaginas)

  useEffect(() => {
    const temporizador = setTimeout(() => {
      setBusquedaAplicada(busqueda.trim())
      setPagina(1)
      setCargando(true)
      setError(null)
    }, 300)
    return () => clearTimeout(temporizador)
  }, [busqueda])

  useEffect(() => {
    let activo = true

    if (!faseValida) {
      return undefined
    }

    const argumentos = {
      pagina: paginaEfectiva,
      busqueda: busquedaAplicada,
      lugarId: lugar?.id ?? null,
      esAdmin,
    }
    const consulta =
      modo === 'entrega' ? listarEntregas(argumentos) : listarInscripciones(argumentos)

    consulta
      .then(async (respuesta) => {
        const idsPersonas = new Set()
        const idsAdultos = new Set()
        const idsPerfiles = new Set()

        for (const registro of respuesta.registros) {
          const inscripcion = modo === 'entrega' ? registro.inscripcion : registro
          if (inscripcion?.beneficiario?.persona_id) {
            idsPersonas.add(inscripcion.beneficiario.persona_id)
          }
          if (inscripcion?.adulto_responsable_id) {
            idsAdultos.add(inscripcion.adulto_responsable_id)
          }
          if (inscripcion?.encargado_id) {
            idsPerfiles.add(inscripcion.encargado_id)
          }
          if (modo === 'entrega' && registro.entregado_por) {
            idsPerfiles.add(registro.entregado_por)
          }
        }

        const mapaAdultos = await obtenerAdultos([...idsAdultos], esAdmin)
        for (const adulto of mapaAdultos.values()) {
          if (adulto?.persona_id) idsPersonas.add(adulto.persona_id)
        }

        const mapaPerfiles = await obtenerPerfiles([...idsPerfiles])
        for (const perfil of mapaPerfiles.values()) {
          if (perfil?.persona_id) idsPersonas.add(perfil.persona_id)
        }

        const mapaPersonas = await obtenerPersonas([...idsPersonas], esAdmin)
        if (!activo) return
        setRegistros(respuesta.registros)
        setTotal(respuesta.total)
        setPersonas(mapaPersonas)
        setAdultos(mapaAdultos)
        setPerfiles(mapaPerfiles)
        setCargando(false)
      })
      .catch(() => {
        if (!activo) return
        setRegistros([])
        setTotal(0)
        setPersonas(new Map())
        setAdultos(new Map())
        setPerfiles(new Map())
        setError('No se pudieron cargar los registros. Intenta nuevamente.')
        setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [paginaEfectiva, busquedaAplicada, modo, esAdmin, lugar?.id, faseValida])

  function cambiarModo(nuevoModo) {
    setModoAdmin(nuevoModo)
    setPagina(1)
    setCargando(true)
    setError(null)
    setDetalle(null)
  }

  function cambiarPagina(nuevaPagina) {
    setPagina(nuevaPagina)
    setCargando(true)
    setError(null)
    setDetalle(null)
  }

  if (cargandoCampania) {
    return <PantallaCarga mensaje="Consultando la campaña vigente…" />
  }

  if (errorCampania) {
    return <Aviso tono="error">{errorCampania}</Aviso>
  }

  if (!faseValida) {
    return (
      <Aviso>
        No hay registros para mostrar mientras la campaña esté{' '}
        {etiquetaEstado(campania?.estado).toLowerCase()}.
      </Aviso>
    )
  }

  const placeholder = esAdmin
    ? 'Buscar por nombre o RUT/IPE…'
    : 'Buscar por nombre del niño o niña…'

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {modo === 'entrega' ? 'Entregas registradas' : 'Inscripciones registradas'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {esAdmin
                ? 'Registros de todos los lugares de inscripción.'
                : `Registros de ${lugar?.nombre || 'tu lugar de inscripción'}.`}
            </p>
          </div>

          {esAdmin && campania.estado === 'ENTREGAS' ? (
            <div className="flex rounded-xl bg-slate-100 p-1" role="group" aria-label="Tipo de registro">
              <button
                type="button"
                onClick={() => cambiarModo('inscripcion')}
                aria-pressed={modo === 'inscripcion'}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  modo === 'inscripcion'
                    ? 'bg-white text-red-700 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Inscripciones
              </button>
              <button
                type="button"
                onClick={() => cambiarModo('entrega')}
                aria-pressed={modo === 'entrega'}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  modo === 'entrega'
                    ? 'bg-white text-red-700 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Entregas
              </button>
            </div>
          ) : (
            <span className="rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-600">
              {etiquetaEstado(campania.estado)}
            </span>
          )}
        </div>

        <div className="relative mt-4">
          <Icono
            nombre="buscar"
            className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
            placeholder={placeholder}
            className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100"
          />
        </div>
      </section>

      {cargando ? (
        <PantallaCarga mensaje="Buscando registros…" />
      ) : error ? (
        <Aviso tono="error">{error}</Aviso>
      ) : registros.length === 0 ? (
        <Aviso>
          {busquedaAplicada
            ? 'No se encontraron registros para esa búsqueda.'
            : 'Todavía no hay registros para mostrar.'}
        </Aviso>
      ) : (
        <>
          <div className="space-y-3">
            {registros.map((registro) => (
              <TarjetaRegistro
                key={registro.id}
                registro={registro}
                modo={modo}
                personas={personas}
                adultos={adultos}
                onAbrir={() => setDetalle(registro)}
              />
            ))}
          </div>

          <Paginador
            pagina={paginaEfectiva}
            totalPaginas={totalPaginas}
            total={total}
            onCambiar={cambiarPagina}
          />
        </>
      )}

      {detalle && (
        <DetalleRegistro
          registro={detalle}
          modo={modo}
          personas={personas}
          adultos={adultos}
          perfiles={perfiles}
          esAdmin={esAdmin}
          campaniaNombre={campania.nombre}
          onCerrar={() => setDetalle(null)}
        />
      )}
    </div>
  )
}
