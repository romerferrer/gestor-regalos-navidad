import { useEffect, useState } from 'react'
import DetalleRegistro from '../../../componentes/DetalleRegistro'
import Icono from '../../../componentes/Icono'
import Paginador from '../../../componentes/Paginador'
import PantallaCarga from '../../../componentes/PantallaCarga'
import TarjetaRegistro from '../../../componentes/TarjetaRegistro'
import { etiquetaEstado, useCampania } from '../../../supabase/campania'
import {
  listarInscripciones,
  obtenerAdultos,
  obtenerPersonas,
  obtenerPerfiles,
  REGISTROS_POR_PAGINA,
} from '../../../supabase/registros'
import { resolverInscripcion } from '../../../supabase/revisiones'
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

export default function SeccionInscripcionesPorRevisar() {
  const { perfil, esSuperAdmin } = useSesion()
  const { campania, cargando: cargandoCampania, error: errorCampania } = useCampania()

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
  const [motivo, setMotivo] = useState('')
  const [resolviendo, setResolviendo] = useState(false)
  const [errorAccion, setErrorAccion] = useState(null)
  const [avisoExito, setAvisoExito] = useState(null)
  const [actualizacion, setActualizacion] = useState(0)

  const faseValida = campania?.estado === 'INSCRIPCIONES'
  const totalPaginas = Math.max(1, Math.ceil(total / REGISTROS_POR_PAGINA))
  const paginaEfectiva = Math.min(pagina, totalPaginas)

  useEffect(() => {
    const temporizador = setTimeout(() => {
      setBusquedaAplicada(busqueda.trim())
      setPagina(1)
      setCargando(true)
      setError(null)
      setAvisoExito(null)
    }, 300)
    return () => clearTimeout(temporizador)
  }, [busqueda])

  useEffect(() => {
    let activo = true

    if (!faseValida || !campania?.id) {
      return undefined
    }

    listarInscripciones({
      pagina: paginaEfectiva,
      busqueda: busquedaAplicada,
      esAdmin: true,
      campaniaId: campania.id,
      estado: 'POR_CONFIRMAR',
    })
      .then(async (respuesta) => {
        const idsPersonas = new Set()
        const idsAdultos = new Set()
        const idsPerfiles = new Set()

        for (const registro of respuesta.registros) {
          if (registro.beneficiario?.persona_id) {
            idsPersonas.add(registro.beneficiario.persona_id)
          }
          if (registro.adulto_responsable_id) {
            idsAdultos.add(registro.adulto_responsable_id)
          }
          if (registro.encargado_id) {
            idsPerfiles.add(registro.encargado_id)
          }
        }

        const mapaAdultos = await obtenerAdultos([...idsAdultos], true)
        for (const adulto of mapaAdultos.values()) {
          if (adulto?.persona_id) idsPersonas.add(adulto.persona_id)
        }

        const mapaPerfiles = await obtenerPerfiles([...idsPerfiles])
        for (const perfilEncontrado of mapaPerfiles.values()) {
          if (perfilEncontrado?.persona_id) idsPersonas.add(perfilEncontrado.persona_id)
        }

        const mapaPersonas = await obtenerPersonas([...idsPersonas], true)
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
        setError('No se pudieron cargar las inscripciones por revisar. Intenta nuevamente.')
        setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [paginaEfectiva, busquedaAplicada, campania?.id, faseValida, actualizacion])

  function esPropia(registro) {
    return !esSuperAdmin && Boolean(perfil?.id) && registro.encargado_id === perfil.id
  }

  function abrirDetalle(registro) {
    setDetalle(registro)
    setMotivo('')
    setErrorAccion(null)
    setAvisoExito(null)
  }

  function cambiarPagina(nuevaPagina) {
    setPagina(nuevaPagina)
    setCargando(true)
    setError(null)
    setAvisoExito(null)
    setDetalle(null)
  }

  async function manejarResolver(resultado) {
    if (!detalle) return

    const motivoFinal = resultado === 'CANCELADA' ? motivo.trim() : null
    if (resultado === 'CANCELADA' && !motivoFinal) {
      setErrorAccion('Escribe el motivo para cancelar la inscripción.')
      return
    }

    setResolviendo(true)
    setErrorAccion(null)

    try {
      await resolverInscripcion({
        inscripcionId: detalle.id,
        resultado,
        motivo: motivoFinal,
      })

      setDetalle(null)
      setMotivo('')
      setCargando(true)
      setError(null)
      setAvisoExito(
        resultado === 'CONFIRMADA'
          ? 'La inscripción fue confirmada correctamente.'
          : 'La inscripción fue cancelada correctamente.',
      )
      setActualizacion((valor) => valor + 1)
    } catch (errorEnvio) {
      setErrorAccion(
        errorEnvio?.mensaje ?? 'No se pudo resolver la inscripción. Intenta otra vez.',
      )
    } finally {
      setResolviendo(false)
    }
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
        La revisión de inscripciones sólo está disponible mientras la campaña está en fase de
        inscripciones. Estado actual: {etiquetaEstado(campania?.estado).toLowerCase()}.
      </Aviso>
    )
  }

  const accionesDetalle = (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        Revisa los datos antes de decidir. La revisión quedará registrada en el sistema.
      </p>

      <label htmlFor="motivo-revision" className="block text-xs font-semibold text-slate-700">
        Motivo de la cancelación
        <span className="ml-1 font-normal text-slate-400">(obligatorio para cancelar)</span>
      </label>
      <textarea
        id="motivo-revision"
        rows={3}
        value={motivo}
        onChange={(evento) => setMotivo(evento.target.value)}
        disabled={resolviendo}
        placeholder="Escribe por qué se cancela la inscripción…"
        className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100 disabled:opacity-60"
      />

      {errorAccion && (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {errorAccion}
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => manejarResolver('CONFIRMADA')}
          disabled={resolviendo}
          className="flex-1 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {resolviendo ? 'Procesando…' : 'Confirmar inscripción'}
        </button>
        <button
          type="button"
          onClick={() => manejarResolver('CANCELADA')}
          disabled={resolviendo || !motivo.trim()}
          className="flex-1 rounded-xl border border-red-200 bg-white px-4 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Cancelar inscripción
        </button>
      </div>

      {!motivo.trim() && (
        <p className="text-[11px] text-slate-400">
          Escribe un motivo para habilitar la cancelación.
        </p>
      )}
    </div>
  )

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="text-lg font-bold text-slate-900">Inscripciones por revisar</h2>
        <p className="mt-1 text-xs text-slate-500">
          Solicitudes enviadas a confirmación. Apruébalas o recházalas indicando el motivo.
        </p>

        <div className="relative mt-4">
          <Icono
            nombre="buscar"
            className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
            placeholder="Buscar por nombre o RUT/IPE…"
            className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100"
          />
        </div>
      </section>

      {avisoExito && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          <span>{avisoExito}</span>
          <button
            type="button"
            onClick={() => setAvisoExito(null)}
            aria-label="Cerrar aviso"
            className="text-lg leading-none text-emerald-700"
          >
            ×
          </button>
        </div>
      )}

      {cargando ? (
        <PantallaCarga mensaje="Buscando inscripciones…" />
      ) : error ? (
        <Aviso tono="error">{error}</Aviso>
      ) : registros.length === 0 ? (
        <Aviso>
          {busquedaAplicada
            ? 'No se encontraron inscripciones por revisar para esa búsqueda.'
            : 'No hay inscripciones pendientes de revisión.'}
        </Aviso>
      ) : (
        <>
          <div className="space-y-3">
            {registros.map((registro) => {
              const propia = esPropia(registro)
              return (
                <TarjetaRegistro
                  key={registro.id}
                  registro={registro}
                  modo="inscripcion"
                  personas={personas}
                  adultos={adultos}
                  deshabilitada={propia}
                  nota={
                    propia
                      ? 'Esta inscripción la registraste tú. Debe revisarla otro administrador.'
                      : null
                  }
                  onAbrir={() => abrirDetalle(registro)}
                />
              )
            })}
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
          modo="inscripcion"
          personas={personas}
          adultos={adultos}
          perfiles={perfiles}
          esAdmin
          campaniaNombre={campania?.nombre}
          acciones={accionesDetalle}
          onCerrar={() => {
            if (!resolviendo) setDetalle(null)
          }}
        />
      )}
    </div>
  )
}
