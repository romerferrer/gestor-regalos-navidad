import { useEffect, useState } from 'react'
import {
  listarInscripciones,
  obtenerAdultos,
  obtenerPersonas,
  REGISTROS_POR_PAGINA,
} from '../supabase/registros'
import { etiquetaSexo, formatearFechaCorta } from '../utilidades/formatos'
import Icono from './Icono'
import Paginador from './Paginador'

export default function SelectorInscripcion({ esAdmin, lugarId, onSeleccionar }) {
  const [busqueda, setBusqueda] = useState('')
  const [busquedaAplicada, setBusquedaAplicada] = useState('')
  const [pagina, setPagina] = useState(1)
  const [registros, setRegistros] = useState([])
  const [personas, setPersonas] = useState(new Map())
  const [adultos, setAdultos] = useState(new Map())
  const [total, setTotal] = useState(0)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)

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

    listarInscripciones({
      pagina: paginaEfectiva,
      busqueda: busquedaAplicada,
      lugarId,
      esAdmin,
      soloConfirmadas: true,
    })
      .then(async (respuesta) => {
        const idsPersonas = new Set()
        const idsAdultos = new Set()

        for (const inscripcion of respuesta.registros) {
          if (inscripcion.beneficiario?.persona_id) {
            idsPersonas.add(inscripcion.beneficiario.persona_id)
          }
          if (inscripcion.adulto_responsable_id) {
            idsAdultos.add(inscripcion.adulto_responsable_id)
          }
        }

        const mapaAdultos = await obtenerAdultos([...idsAdultos], esAdmin)
        for (const adulto of mapaAdultos.values()) {
          if (adulto?.persona_id) idsPersonas.add(adulto.persona_id)
        }
        const mapaPersonas = await obtenerPersonas([...idsPersonas], esAdmin)

        if (!activo) return
        setRegistros(respuesta.registros)
        setTotal(respuesta.total)
        setPersonas(mapaPersonas)
        setAdultos(mapaAdultos)
        setCargando(false)
      })
      .catch(() => {
        if (!activo) return
        setRegistros([])
        setTotal(0)
        setError('No se pudieron cargar las inscripciones. Intenta nuevamente.')
        setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [paginaEfectiva, busquedaAplicada, lugarId, esAdmin])

  return (
    <div className="space-y-3">
      <div className="relative">
        <Icono
          nombre="buscar"
          className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
        />
        <input
          type="search"
          value={busqueda}
          onChange={(evento) => setBusqueda(evento.target.value)}
          placeholder={esAdmin ? 'Buscar por nombre o RUT/IPE…' : 'Buscar por nombre del niño/a…'}
          className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100"
        />
      </div>

      {cargando ? (
        <div className="flex items-center justify-center gap-3 rounded-2xl bg-white px-4 py-8 text-sm text-slate-500">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-red-200 border-t-red-700" />
          Buscando inscripciones…
        </div>
      ) : error ? (
        <p className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      ) : registros.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          {busquedaAplicada
            ? 'No se encontraron inscripciones confirmadas para esa búsqueda.'
            : 'No hay inscripciones confirmadas pendientes de entrega.'}
        </p>
      ) : (
        <>
          <div className="space-y-2">
            {registros.map((inscripcion) => {
              const nino = personas.get(inscripcion.beneficiario?.persona_id)
              const personaAdulto = adultos.get(inscripcion.adulto_responsable_id)?.persona_id
              const adulto = personas.get(personaAdulto)

              return (
                <button
                  key={inscripcion.id}
                  type="button"
                  onClick={() =>
                    onSeleccionar({
                      inscripcion,
                      nino,
                      adulto,
                      lugar: inscripcion.lugar,
                    })
                  }
                  className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-red-300 hover:bg-red-50/30"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {nino?.nombre || 'Nombre no disponible'}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {inscripcion.beneficiario?.edad != null
                          ? `${inscripcion.beneficiario.edad} años`
                          : 'Edad no registrada'}
                        {' · '}
                        {etiquetaSexo(inscripcion.beneficiario?.sexo)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700">
                      Seleccionar
                    </span>
                  </div>
                  <p className="mt-2 truncate text-xs text-slate-600">
                    <span className="font-medium">Responsable:</span>{' '}
                    {adulto?.nombre || 'Nombre no disponible'}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {inscripcion.lugar?.nombre || 'Sin lugar'} · Inscrito el{' '}
                    {formatearFechaCorta(inscripcion.fecha_inscripcion)}
                  </p>
                </button>
              )
            })}
          </div>

          <Paginador
            pagina={paginaEfectiva}
            totalPaginas={totalPaginas}
            total={total}
            onCambiar={setPagina}
          />
        </>
      )}
    </div>
  )
}
