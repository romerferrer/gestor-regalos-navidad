import { useEffect, useMemo, useState } from 'react'
import {
  etiquetaTabla,
  exportarAuditoria,
  listarAuditoria,
  TABLAS_AUDITADAS,
} from '../../../supabase/auditoria'
import { obtenerCampaniaActual } from '../../../supabase/campania'
import { listarUsuarios } from '../../../supabase/usuarios'

const TAMANO_PAGINA = 20
const TAMANO_EXPORTACION = 1000
const MAX_FILAS_EXPORTACION = 20000
const MAX_PAGINAS_EXPORTACION = 20
const INICIO_DE_LOS_TIEMPOS = '1970-01-01T00:00:00.000Z'
const LIMITE_CELDA_EXCEL = 32000
const LIMITE_VISTA_JSON = 2500

const formatoEntero = new Intl.NumberFormat('es-CL')
const formatoFechaHora = new Intl.DateTimeFormat('es-CL', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

const COLORES_ACCION = {
  INSERT: 'bg-emerald-50 text-emerald-700',
  UPDATE: 'bg-amber-50 text-amber-800',
  DELETE: 'bg-red-50 text-red-700',
}

const COLUMNAS_EXCEL = [
  {
    header: { value: 'ID', fontWeight: 'bold' },
    cell: (log) => ({ value: Number(log.id) }),
    width: 8,
  },
  {
    header: { value: 'Fecha (UTC)', fontWeight: 'bold' },
    cell: (log) => ({ value: fechaIso(log.fecha), type: String }),
    width: 24,
  },
  {
    header: { value: 'Tabla', fontWeight: 'bold' },
    cell: (log) => ({ value: etiquetaTabla(log.nombre_tabla), type: String }),
    width: 24,
  },
  {
    header: { value: 'Registro', fontWeight: 'bold' },
    cell: (log) => ({ value: log.registro_id == null ? '' : Number(log.registro_id) }),
    width: 10,
  },
  {
    header: { value: 'Acción', fontWeight: 'bold' },
    cell: (log) => ({ value: log.accion ?? '', type: String }),
    width: 12,
  },
  {
    header: { value: 'Usuario', fontWeight: 'bold' },
    cell: (log) => ({
      value:
        log.usuario_id == null
          ? 'Sistema'
          : `${log.actor_nombre || `Usuario #${log.usuario_id}`} (#${log.usuario_id})`,
      type: String,
    }),
    width: 28,
  },
  {
    header: { value: 'Rol', fontWeight: 'bold' },
    cell: (log) => ({
      value: log.usuario_id == null ? 'Sistema' : log.usuario_rol ?? 'Sin rol',
      type: String,
    }),
    width: 16,
  },
  {
    header: { value: 'Datos antes', fontWeight: 'bold' },
    cell: (log) => ({ value: jsonParaCelda(log.datos_antes), type: String }),
    width: 60,
  },
  {
    header: { value: 'Datos después', fontWeight: 'bold' },
    cell: (log) => ({ value: jsonParaCelda(log.datos_despues), type: String }),
    width: 60,
  },
]

function fechaInputAISO(valor, finDelDia = false) {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null
  const [anio, mes, dia] = valor.split('-').map(Number)
  const fecha = finDelDia
    ? new Date(anio, mes - 1, dia, 23, 59, 59, 999)
    : new Date(anio, mes - 1, dia, 0, 0, 0, 0)
  return fecha.toISOString()
}

function isoAFechaInput(valor) {
  if (!valor) return ''
  const fecha = new Date(valor)
  if (Number.isNaN(fecha.getTime())) return ''
  const anio = fecha.getFullYear()
  const mes = String(fecha.getMonth() + 1).padStart(2, '0')
  const dia = String(fecha.getDate()).padStart(2, '0')
  return `${anio}-${mes}-${dia}`
}

function fechaIso(valor) {
  if (!valor) return ''
  const fecha = new Date(valor)
  return Number.isNaN(fecha.getTime()) ? '' : fecha.toISOString()
}

function formatearFecha(valor) {
  if (!valor) return '—'
  const fecha = new Date(valor)
  return Number.isNaN(fecha.getTime()) ? '—' : formatoFechaHora.format(fecha)
}

function textoJson(valor, limite) {
  if (valor == null) return ''
  let texto
  try {
    texto = typeof valor === 'string' ? valor : JSON.stringify(valor, null, 2)
  } catch {
    texto = String(valor)
  }
  texto = texto ?? ''
  if (texto.length <= limite) return texto
  return `${texto.slice(0, limite)}\n… contenido recortado`
}

function jsonParaCelda(valor) {
  if (valor == null) return ''
  let texto
  try {
    texto = typeof valor === 'string' ? valor : JSON.stringify(valor)
  } catch {
    texto = String(valor)
  }
  texto = texto ?? ''
  if (texto.length <= LIMITE_CELDA_EXCEL) return texto
  return `${texto.slice(0, LIMITE_CELDA_EXCEL - 20)} … [recortado]`
}

function jsonParaVista(valor) {
  return textoJson(valor, LIMITE_VISTA_JSON)
}

function etiquetaActor(log) {
  if (log.usuario_id == null) return 'Sistema'
  return log.actor_nombre || `Usuario #${log.usuario_id}`
}

function etiquetaRol(log) {
  if (log.usuario_id == null) return 'Acción del sistema'
  return log.usuario_rol || 'Sin rol registrado'
}

function DetalleJson({ titulo, contenido }) {
  const texto = jsonParaVista(contenido)

  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
        {titulo}
      </p>
      {texto ? (
        <pre className="mt-1 max-h-48 overflow-auto rounded-xl bg-white p-3 text-[11px] leading-relaxed text-slate-700 ring-1 ring-slate-200">
          {texto}
        </pre>
      ) : (
        <p className="mt-1 text-xs text-slate-500">Sin datos.</p>
      )}
    </div>
  )
}

export default function SeccionAuditoria() {
  const [campania, setCampania] = useState(null)
  const [usuarios, setUsuarios] = useState([])
  const [errorUsuarios, setErrorUsuarios] = useState(false)
  const [filtros, setFiltros] = useState({
    desde: '',
    hasta: '',
    tabla: '',
    usuarioId: '',
  })
  const [desdeCampania, setDesdeCampania] = useState(false)
  const [logs, setLogs] = useState([])
  const [hayMas, setHayMas] = useState(false)
  const [siguienteOffset, setSiguienteOffset] = useState(0)
  const [expandido, setExpandido] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [cargandoMas, setCargandoMas] = useState(false)
  const [error, setError] = useState(null)
  const [actualizacion, setActualizacion] = useState(0)
  const [exportando, setExportando] = useState(false)
  const [progreso, setProgreso] = useState('')
  const [errorExportacion, setErrorExportacion] = useState(null)

  useEffect(() => {
    let activo = true

    Promise.allSettled([obtenerCampaniaActual(), listarUsuarios()]).then(
      ([campaniaResultado, usuariosResultado]) => {
        if (!activo) return
        if (campaniaResultado.status === 'fulfilled') {
          setCampania(campaniaResultado.value)
        }
        if (usuariosResultado.status === 'fulfilled') {
          setUsuarios(usuariosResultado.value)
        } else {
          setErrorUsuarios(true)
        }
      },
    )

    return () => {
      activo = false
    }
  }, [])

  const fechaCampania = desdeCampania ? campania?.created_at ?? null : null

  const filtrosServidor = useMemo(
    () => ({
      desde: fechaCampania
        ? fechaCampania
        : fechaInputAISO(filtros.desde),
      hasta: fechaInputAISO(filtros.hasta, true),
      tabla: filtros.tabla || null,
      registroId: null,
      usuarioId: filtros.usuarioId ? Number(filtros.usuarioId) : null,
    }),
    [
      filtros.desde,
      filtros.hasta,
      filtros.tabla,
      filtros.usuarioId,
      fechaCampania,
    ],
  )

  const desdeComparable = fechaCampania
    ? isoAFechaInput(fechaCampania)
    : filtros.desde
  const rangoInvalido = Boolean(
    desdeComparable && filtros.hasta && desdeComparable > filtros.hasta,
  )

  useEffect(() => {
    if (rangoInvalido) return undefined
    let activo = true

    listarAuditoria({
      ...filtrosServidor,
      limite: TAMANO_PAGINA + 1,
      offset: 0,
    })
      .then((filas) => {
        if (!activo) return
        const hayMasFilas = filas.length > TAMANO_PAGINA
        setLogs(filas.slice(0, TAMANO_PAGINA))
        setHayMas(hayMasFilas)
        setSiguienteOffset(hayMasFilas ? TAMANO_PAGINA : 0)
        setExpandido(null)
        setError(null)
        setCargando(false)
      })
      .catch((errorServidor) => {
        if (!activo) return
        setLogs([])
        setHayMas(false)
        setError(
          errorServidor?.mensaje ??
            'No se pudieron cargar los registros de auditoría. Intenta otra vez.',
        )
        setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [filtrosServidor, actualizacion, rangoInvalido])

  function limpiarMensajesExportacion() {
    setProgreso('')
    setErrorExportacion(null)
  }

  function alCambiarFiltro(cambio) {
    const siguiente = { ...filtros, ...cambio }
    const desde = fechaCampania ? isoAFechaInput(fechaCampania) : siguiente.desde
    setError(null)
    limpiarMensajesExportacion()
    if (!desde || !siguiente.hasta || desde <= siguiente.hasta) {
      setCargando(true)
    }
    setFiltros(siguiente)
  }

  function alternarDesdeCampania() {
    const nuevoEstado = !desdeCampania
    const desde = nuevoEstado
      ? campania?.created_at
        ? isoAFechaInput(campania.created_at)
        : ''
      : filtros.desde
    setError(null)
    limpiarMensajesExportacion()
    if (!desde || !filtros.hasta || desde <= filtros.hasta) {
      setCargando(true)
    }
    setDesdeCampania(nuevoEstado)
  }

  function limpiarFiltros() {
    setError(null)
    limpiarMensajesExportacion()
    setCargando(true)
    setFiltros({ desde: '', hasta: '', tabla: '', usuarioId: '' })
    setDesdeCampania(false)
  }

  function actualizar() {
    setError(null)
    limpiarMensajesExportacion()
    setCargando(true)
    setActualizacion((valor) => valor + 1)
  }

  async function cargarMas() {
    if (!hayMas || cargandoMas) return
    setCargandoMas(true)
    setError(null)

    try {
      const filas = await listarAuditoria({
        ...filtrosServidor,
        limite: TAMANO_PAGINA + 1,
        offset: siguienteOffset,
      })
      const hayMasFilas = filas.length > TAMANO_PAGINA
      setLogs((anteriores) => [...anteriores, ...filas.slice(0, TAMANO_PAGINA)])
      setHayMas(hayMasFilas)
      setSiguienteOffset(siguienteOffset + TAMANO_PAGINA)
    } catch (errorServidor) {
      setError(
        errorServidor?.mensaje ?? 'No se pudieron cargar más registros. Intenta otra vez.',
      )
    } finally {
      setCargandoMas(false)
    }
  }

  async function exportarExcel() {
    if (exportando) return
    setExportando(true)
    setErrorExportacion(null)
    setProgreso('Preparando la exportación…')

    try {
      const { default: writeExcelFile } = await import('write-excel-file/browser')
      // Se congela el límite superior para que el conjunto no cambie durante la exportación.
      const hasta = new Date().toISOString()
      const desde = filtrosServidor.desde ?? INICIO_DE_LOS_TIEMPOS
      const filas = []
      let offset = 0
      let limiteAlcanzado = false

      for (let pagina = 0; pagina < MAX_PAGINAS_EXPORTACION; pagina += 1) {
        const lote = await exportarAuditoria({
          ...filtrosServidor,
          desde,
          hasta,
          limite: TAMANO_EXPORTACION,
          offset,
        })
        filas.push(...lote)
        setProgreso(`${formatoEntero.format(filas.length)} registros recuperados…`)

        if (lote.length < TAMANO_EXPORTACION) break
        offset += TAMANO_EXPORTACION
        if (filas.length >= MAX_FILAS_EXPORTACION) {
          limiteAlcanzado = true
          break
        }
      }

      if (filas.length === 0) {
        setErrorExportacion('No hay registros para exportar con los filtros elegidos.')
        setProgreso('')
        return
      }

      const nombreArchivo = `auditoria_${new Date().toISOString().slice(0, 10)}.xlsx`
      await writeExcelFile(filas, { columns: COLUMNAS_EXCEL }).toFile(nombreArchivo)

      setProgreso(
        `Archivo generado con ${formatoEntero.format(filas.length)} registros.` +
          (limiteAlcanzado
            ? ' Se alcanzó el límite de 20.000; acota el rango para incluir el resto.'
            : ''),
      )
    } catch (errorExport) {
      setErrorExportacion(
        errorExport?.mensaje ?? 'No se pudo generar el archivo. Intenta otra vez.',
      )
      setProgreso('')
    } finally {
      setExportando(false)
    }
  }

  const hayFiltros =
    Boolean(filtros.desde || filtros.hasta || filtros.tabla || filtros.usuarioId) ||
    desdeCampania

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900">Historial de auditoría</h2>
            <p className="mt-1 text-xs text-slate-500">
              Registro de los cambios realizados en el sistema, de más reciente a más antiguo.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={actualizar}
              disabled={cargando || exportando || rangoInvalido}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
            >
              Actualizar
            </button>
            <button
              type="button"
              onClick={exportarExcel}
              disabled={exportando || rangoInvalido}
              className="rounded-xl bg-red-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {exportando ? 'Exportando…' : 'Exportar Excel'}
            </button>
          </div>
        </div>

        {progreso && (
          <p role="status" className="mt-3 text-xs font-medium text-slate-600">
            {progreso}
          </p>
        )}
        {errorExportacion && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
          >
            {errorExportacion}
          </p>
        )}
        <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
          El archivo exportado es confidencial: las observaciones pueden contener datos
          personales. Compártelo sólo con la auditoría externa.
        </p>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="auditoria-desde"
              className="block text-xs font-semibold text-slate-700"
            >
              Desde
            </label>
            <input
              id="auditoria-desde"
              type="date"
              value={
                desdeCampania ? isoAFechaInput(campania?.created_at) : filtros.desde
              }
              onChange={(evento) => alCambiarFiltro({ desde: evento.target.value })}
              disabled={desdeCampania || exportando}
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100 disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>
          <div>
            <label
              htmlFor="auditoria-hasta"
              className="block text-xs font-semibold text-slate-700"
            >
              Hasta
            </label>
            <input
              id="auditoria-hasta"
              type="date"
              value={filtros.hasta}
              onChange={(evento) => alCambiarFiltro({ hasta: evento.target.value })}
              disabled={exportando}
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100 disabled:opacity-60"
            />
          </div>
          <div>
            <label
              htmlFor="auditoria-tabla"
              className="block text-xs font-semibold text-slate-700"
            >
              Tabla
            </label>
            <select
              id="auditoria-tabla"
              value={filtros.tabla}
              onChange={(evento) => alCambiarFiltro({ tabla: evento.target.value })}
              disabled={exportando}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100 disabled:opacity-60"
            >
              <option value="">Todas las tablas</option>
              {TABLAS_AUDITADAS.map((tabla) => (
                <option key={tabla.valor} value={tabla.valor}>
                  {tabla.etiqueta}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="auditoria-usuario"
              className="block text-xs font-semibold text-slate-700"
            >
              Usuario
            </label>
            <select
              id="auditoria-usuario"
              value={filtros.usuarioId}
              onChange={(evento) => alCambiarFiltro({ usuarioId: evento.target.value })}
              disabled={exportando}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100 disabled:opacity-60"
            >
              <option value="">Todos los usuarios</option>
              {usuarios.map((usuario) => (
                <option key={usuario.id} value={String(usuario.id)}>
                  {usuario.nombre || `Usuario #${usuario.id}`} · {usuario.rol}
                </option>
              ))}
            </select>
            {errorUsuarios && (
              <p className="mt-1 text-[11px] text-amber-700">
                No se pudo cargar la lista de usuarios.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={alternarDesdeCampania}
            aria-pressed={desdeCampania}
            disabled={exportando}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
              desdeCampania
                ? 'bg-red-700 text-white'
                : 'border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Desde la campaña
          </button>
          {hayFiltros && (
            <button
              type="button"
              onClick={limpiarFiltros}
              disabled={exportando}
              className="rounded-full px-3 py-1.5 text-xs font-semibold text-slate-600 underline underline-offset-2 transition hover:text-slate-900 disabled:opacity-50"
            >
              Limpiar filtros
            </button>
          )}
        </div>
        {desdeCampania && (
          <p className="text-[11px] text-slate-500">
            {campania?.created_at
              ? `Incluye cambios desde el inicio de ${campania.nombre || `la campaña ${campania.anio}`} (${formatearFecha(campania.created_at)}).`
              : 'Cargando la fecha de inicio de la campaña…'}
          </p>
        )}
        {rangoInvalido && (
          <p
            role="alert"
            className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800"
          >
            La fecha «Desde» no puede ser posterior a la fecha «Hasta».
          </p>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {cargando ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          Cargando registros de auditoría…
        </div>
      ) : rangoInvalido ? null : logs.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          No hay registros con los filtros elegidos.
        </div>
      ) : (
        <>
          <p className="px-1 text-xs text-slate-500">
            {formatoEntero.format(logs.length)} registro(s) cargado(s)
          </p>

          <div className="space-y-2">
            {logs.map((log) => {
              const abierto = expandido === log.id
              return (
                <div
                  key={log.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => setExpandido(abierto ? null : log.id)}
                    aria-expanded={abierto}
                    className="w-full p-4 text-left transition hover:bg-slate-50"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          COLORES_ACCION[log.accion] ?? 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {log.accion ?? 'CAMBIO'}
                      </span>
                      <time className="text-right text-[11px] text-slate-500">
                        {formatearFecha(log.fecha)}
                      </time>
                    </div>
                    <p className="mt-2 break-words text-sm font-bold text-slate-900">
                      {etiquetaTabla(log.nombre_tabla)}
                      {log.registro_id != null && (
                        <span className="font-medium text-slate-500">
                          {' '}
                          · #{log.registro_id}
                        </span>
                      )}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      <span className="font-semibold">{etiquetaActor(log)}</span> ·{' '}
                      {etiquetaRol(log)}
                    </p>
                    <p className="mt-2 text-[11px] font-medium text-red-700">
                      {abierto ? 'Ocultar detalles' : 'Ver detalles'}
                    </p>
                  </button>

                  {abierto && (
                    <div className="space-y-3 border-t border-slate-200 bg-slate-50 p-4">
                      <DetalleJson titulo="Datos antes" contenido={log.datos_antes} />
                      <DetalleJson titulo="Datos después" contenido={log.datos_despues} />
                      <p className="text-[11px] text-slate-500">
                        Registro de auditoría #{log.id}
                      </p>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {hayMas && (
            <button
              type="button"
              onClick={cargarMas}
              disabled={cargandoMas || exportando}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {cargandoMas ? 'Cargando…' : 'Cargar más'}
            </button>
          )}
        </>
      )}
    </div>
  )
}
