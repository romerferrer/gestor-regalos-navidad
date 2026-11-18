import { useEffect, useState } from 'react'
import PantallaCarga from '../../../componentes/PantallaCarga'
import {
  etiquetaEstado,
  obtenerCampaniaActiva,
  obtenerCampaniaActual,
} from '../../../supabase/campania'
import { obtenerEstadisticas } from '../../../supabase/estadisticas'

const formatoEntero = new Intl.NumberFormat('es-CL')
const formatoDecimal = new Intl.NumberFormat('es-CL', {
  maximumFractionDigits: 1,
})
const formatoPrecio = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
})

function TarjetaKpi({ etiqueta, valor, detalle }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {etiqueta}
      </p>
      <p className="mt-2 text-2xl font-bold text-slate-900">{valor}</p>
      {detalle && <p className="mt-1 text-xs text-slate-500">{detalle}</p>}
    </div>
  )
}

function TablaMinima({ columnas, filas }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[240px] text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
            {columnas.map(({ clave, etiqueta }) => (
              <th key={clave} className="py-2 pr-3 font-semibold">
                {etiqueta}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.length === 0 ? (
            <tr>
              <td
                colSpan={columnas.length}
                className="py-3 text-xs text-slate-500"
              >
                Sin datos.
              </td>
            </tr>
          ) : (
            filas.map((fila, indice) => (
              <tr
                key={fila.clave ?? indice}
                className="border-b border-slate-100 last:border-0"
              >
                {columnas.map(({ clave }, posicion) => (
                  <td
                    key={clave}
                    className={`py-2 pr-3 ${
                      posicion === 0
                        ? 'font-medium text-slate-800'
                        : 'text-slate-600'
                    }`}
                  >
                    {fila[clave]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

export default function SeccionEstadisticas() {
  const [campania, setCampania] = useState(null)
  const [stats, setStats] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)
  const [actualizacion, setActualizacion] = useState(0)

  useEffect(() => {
    let activo = true

    async function cargar() {
      const campaniaActiva = await obtenerCampaniaActiva()
      // Si la campaña ya terminó, se muestran las cifras de la última registrada.
      return campaniaActiva ?? (await obtenerCampaniaActual())
    }

    cargar()
      .then(async (campaniaElegida) => {
        if (!activo) return
        if (!campaniaElegida) {
          setCampania(null)
          setStats(null)
          setCargando(false)
          return
        }

        const datos = await obtenerEstadisticas(campaniaElegida.id)
        if (!activo) return
        setCampania(campaniaElegida)
        setStats(datos)
        setCargando(false)
      })
      .catch(() => {
        if (!activo) return
        setError('No se pudieron cargar las estadísticas. Intenta nuevamente.')
        setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [actualizacion])

  const totales = stats?.totales ?? {}
  const cobertura = stats?.cobertura ?? {}
  const costos = stats?.costos ?? {}
  const referencia = stats?.referencia ?? {}
  const porcentaje = Math.min(100, Math.max(0, Number(cobertura.porcentaje) || 0))

  const columnas = [
    { clave: 'detalle', etiqueta: 'Detalle' },
    { clave: 'inscripciones', etiqueta: 'Inscritos' },
    { clave: 'entregas', etiqueta: 'Entregas' },
  ]

  const filasLugar = (stats?.por_lugar ?? []).map((fila) => ({
    clave: `lugar-${fila.lugar_id ?? 'sin'}`,
    detalle: fila.nombre,
    inscripciones: formatoEntero.format(fila.inscripciones ?? 0),
    entregas: formatoEntero.format(fila.entregas ?? 0),
  }))

  const filasSexo = (stats?.por_sexo ?? []).map((fila) => ({
    clave: `sexo-${fila.sexo}`,
    detalle: fila.sexo === 'M' ? 'Niños' : 'Niñas',
    inscripciones: formatoEntero.format(fila.inscripciones ?? 0),
    entregas: formatoEntero.format(fila.entregas ?? 0),
  }))

  const filasRango = (stats?.por_rango ?? []).map((fila) => ({
    clave: `rango-${fila.rango}`,
    detalle: `${(fila.rango ?? '').replace('-', ' a ')} años`,
    inscripciones: formatoEntero.format(fila.inscripciones ?? 0),
    entregas: formatoEntero.format(fila.entregas ?? 0),
  }))

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900">
              Estadísticas de la campaña
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {campania
                ? `${campania.nombre || `Campaña ${campania.anio}`} · ${etiquetaEstado(campania.estado)}`
                : 'Resumen global de la campaña.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setError(null)
              setCargando(true)
              setActualizacion((valor) => valor + 1)
            }}
            disabled={cargando}
            className="shrink-0 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
          >
            Actualizar
          </button>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {cargando ? (
        <PantallaCarga mensaje="Cargando estadísticas…" />
      ) : !campania || !stats ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          Todavía no hay campañas registradas.
        </div>
      ) : (
        <>
          {totales.sin_precio > 0 && (
            <div
              role="status"
              className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
            >
              {totales.sin_precio} inscripción(es) no tienen un precio definido
              para su regalo. No se incluyen en el costo estimado.
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <TarjetaKpi
              etiqueta="Inscripciones válidas"
              valor={formatoEntero.format(totales.vigentes ?? 0)}
              detalle="Confirmadas y entregadas"
            />
            <TarjetaKpi
              etiqueta="Entregas"
              valor={formatoEntero.format(totales.entregas ?? 0)}
              detalle="Registradas en la campaña"
            />
            <TarjetaKpi
              etiqueta="Cobertura"
              valor={`${formatoDecimal.format(cobertura.porcentaje ?? 0)}%`}
              detalle={`${cobertura.entregas ?? 0} de ${cobertura.vigentes ?? 0} entregadas`}
            />
            <TarjetaKpi
              etiqueta="Costo estimado"
              valor={formatoPrecio.format(costos.estimado ?? 0)}
              detalle={`Entregado: ${formatoPrecio.format(costos.entregado ?? 0)}`}
            />
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-sm font-bold text-slate-900">Avance de entregas</p>
            <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-red-600 transition-all"
                style={{ width: `${porcentaje}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {formatoEntero.format(cobertura.entregas ?? 0)} de{' '}
              {formatoEntero.format(cobertura.vigentes ?? 0)} inscripciones válidas
              ya tienen una entrega registrada.
            </p>
          </section>

          <section className="flex flex-wrap gap-2">
            <span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
              {totales.por_confirmar ?? 0} por confirmar
            </span>
            <span className="rounded-full bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800">
              {totales.canceladas ?? 0} canceladas
            </span>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900">
              Referencia histórica
            </h3>
            {referencia.promedio_inscripciones == null ? (
              <p className="mt-2 text-sm text-slate-500">
                Sin datos para estimar
              </p>
            ) : (
              <p className="mt-2 text-sm text-slate-700">
                Promedio de campañas anteriores:{' '}
                <span className="font-bold text-slate-900">
                  {formatoEntero.format(referencia.promedio_inscripciones)}{' '}
                  inscripciones
                </span>
                .
              </p>
            )}
            <p className="mt-1 text-xs text-slate-500">
              Basado en {referencia.campanias ?? 0} campaña(s) completada(s).
            </p>
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div>
              <h3 className="mb-2 text-sm font-bold text-slate-900">
                Por lugar de inscripción
              </h3>
              <TablaMinima columnas={columnas} filas={filasLugar} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-bold text-slate-900">Por sexo</h3>
              <TablaMinima columnas={columnas} filas={filasSexo} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-bold text-slate-900">
                Por rango de edad
              </h3>
              <TablaMinima columnas={columnas} filas={filasRango} />
            </div>
          </section>
        </>
      )}
    </div>
  )
}
