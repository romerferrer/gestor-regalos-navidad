import { useCallback, useEffect, useState } from 'react'
import { ErrorEntrega, registrarEntrega } from '../supabase/entregas'
import { listarLugares } from '../supabase/lugares'
import { useSesion } from '../supabase/useSesion'
import { etiquetaSexo, formatearFecha } from '../utilidades/formatos'
import EscannerQr from './EscannerQr'
import SelectorInscripcion from './SelectorInscripcion'

const ETIQUETAS_PASO = ['Elegir inscripción', 'Confirmar entrega']

const CLASE_CAMPO =
  'mt-1 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-red-400 focus:ring-2 focus:ring-red-100'
const CLASE_PRIMARIO =
  'w-full rounded-xl bg-red-700 px-4 py-4 text-base font-bold text-white shadow-sm transition hover:bg-red-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none'
const CLASE_SECUNDARIO =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50'

function Aviso({ children, tono = 'neutro', rol }) {
  const clases = {
    neutro: 'border-slate-200 bg-slate-50 text-slate-600',
    error: 'border-red-200 bg-red-50 text-red-800',
    exito: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  }
  return (
    <div
      role={rol}
      className={`rounded-2xl border p-4 text-sm leading-relaxed ${clases[tono]}`}
    >
      {children}
    </div>
  )
}

function IndicadorPasos({ paso }) {
  return (
    <ol className="flex items-center gap-2" aria-label="Avance de la entrega">
      {ETIQUETAS_PASO.map((etiqueta, indice) => {
        const numero = indice + 1
        const actual = numero === paso
        const completado = numero < paso
        return (
          <li key={etiqueta} className="flex min-w-0 flex-1 flex-col gap-1">
            <div
              className={`h-1.5 rounded-full ${
                completado
                  ? 'bg-emerald-500'
                  : actual
                    ? 'bg-red-700'
                    : 'bg-slate-200'
              }`}
            />
            <span
              className={`truncate text-[11px] font-semibold ${
                actual
                  ? 'text-red-700'
                  : completado
                    ? 'text-emerald-700'
                    : 'text-slate-400'
              }`}
            >
              {numero}. {etiqueta}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function Campo({ id, etiqueta, pista, children }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-slate-800">
        {etiqueta}
      </label>
      {children}
      {pista && <p className="mt-1.5 text-xs text-slate-500">{pista}</p>}
    </div>
  )
}

function FilaResumen({ etiqueta, valor }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 py-2.5 last:border-0">
      <dt className="text-xs font-medium text-slate-500">{etiqueta}</dt>
      <dd className="max-w-[65%] break-words text-right text-sm font-semibold text-slate-900">
        {valor || '—'}
      </dd>
    </div>
  )
}

function ConfirmacionEntrega({ seleccionado, resultado, lugares, onReiniciar }) {
  const lugar = lugares.find((item) => item.id === resultado.lugar_entrega_id)

  return (
    <section className="rounded-3xl border border-emerald-200 bg-white p-6 text-center shadow-sm sm:p-8">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-7 w-7"
          aria-hidden="true"
        >
          <path d="m5 13 4 4L19 7" />
        </svg>
      </div>
      <h2 className="mt-4 text-xl font-bold text-slate-900">Entrega registrada</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
        {resultado.mensaje || 'La entrega se registró correctamente.'}
      </p>

      <dl className="mx-auto mt-5 max-w-md rounded-2xl bg-slate-50 px-4 text-left">
        <FilaResumen etiqueta="Niño/a" valor={seleccionado?.nino?.nombre} />
        <FilaResumen etiqueta="Estado" valor="Entregada" />
        <FilaResumen
          etiqueta="Recibió"
          valor={
            resultado.recibio_encargado
              ? 'El encargado asumió la responsabilidad'
              : 'El adulto responsable'
          }
        />
        <FilaResumen
          etiqueta="Lugar de entrega"
          valor={lugar?.nombre || seleccionado?.lugar?.nombre}
        />
      </dl>

      <button type="button" onClick={onReiniciar} className={`${CLASE_PRIMARIO} mt-6`}>
        Registrar otra entrega
      </button>
    </section>
  )
}

export default function FormularioEntrega() {
  const { esAdmin, lugar, cerrarSesion } = useSesion()

  const [paso, setPaso] = useState(1)
  const [seleccionado, setSeleccionado] = useState(null)
  const [recibioEncargado, setRecibioEncargado] = useState(false)
  const [escaneando, setEscaneando] = useState(false)
  const [runAdulto, setRunAdulto] = useState(null)
  const [errorRun, setErrorRun] = useState(false)
  const [observaciones, setObservaciones] = useState('')
  const [lugarEntregaId, setLugarEntregaId] = useState('')
  const [lugares, setLugares] = useState([])
  const [lugaresListos, setLugaresListos] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [mensajeError, setMensajeError] = useState(null)
  const [tipoError, setTipoError] = useState(null)
  const [resultado, setResultado] = useState(null)

  const cargandoLugares = esAdmin && !lugaresListos

  useEffect(() => {
    if (!esAdmin) return undefined

    let activo = true
    listarLugares()
      .then((datos) => {
        if (activo) setLugares(datos)
      })
      .catch(() => {
        if (activo) setLugares([])
      })
      .finally(() => {
        if (activo) setLugaresListos(true)
      })

    return () => {
      activo = false
    }
  }, [esAdmin])

  const manejarSeleccion = useCallback((datos) => {
    setSeleccionado(datos)
    setRecibioEncargado(false)
    setEscaneando(false)
    setRunAdulto(null)
    setErrorRun(false)
    setObservaciones('')
    setLugarEntregaId('')
    setMensajeError(null)
    setTipoError(null)
    setPaso(2)
  }, [])

  const manejarQrDetectado = useCallback((run) => {
    setRunAdulto(run)
    setEscaneando(false)
    setErrorRun(false)
    setMensajeError(null)
    setTipoError(null)
  }, [])

  function cambiarReceptor(valor) {
    setRecibioEncargado(valor)
    setErrorRun(false)
    setMensajeError(null)
    setTipoError(null)
    if (valor) setRunAdulto(null)
  }

  function volverALista() {
    setPaso(1)
    setEscaneando(false)
    setRunAdulto(null)
    setErrorRun(false)
    setMensajeError(null)
    setTipoError(null)
  }

  function reiniciar() {
    setPaso(1)
    setSeleccionado(null)
    setRecibioEncargado(false)
    setEscaneando(false)
    setRunAdulto(null)
    setErrorRun(false)
    setObservaciones('')
    setLugarEntregaId('')
    setEnviando(false)
    setMensajeError(null)
    setTipoError(null)
    setResultado(null)
  }

  const motivo = observaciones.trim()
  const lugarAdminListo = !esAdmin || Boolean(lugar?.id) || Boolean(lugarEntregaId)
  const puedeGuardar =
    Boolean(seleccionado) &&
    !enviando &&
    (!recibioEncargado || Boolean(motivo)) &&
    (recibioEncargado || Boolean(runAdulto)) &&
    lugarAdminListo

  async function guardar() {
    if (!puedeGuardar) return

    setEnviando(true)
    setMensajeError(null)
    setTipoError(null)
    setErrorRun(false)

    const datos = {
      id_inscripcion: seleccionado.inscripcion.id,
      recibio_encargado: recibioEncargado,
    }
    if (motivo) datos.observaciones = motivo
    if (!recibioEncargado) datos.identificacion_adulto = runAdulto
    if (esAdmin && lugarEntregaId) {
      datos.lugar_entrega_id = Number(lugarEntregaId)
    }

    try {
      const respuesta = await registrarEntrega(datos)
      setResultado(respuesta)
    } catch (error) {
      const fallo = error instanceof ErrorEntrega ? error : null
      setMensajeError(
        fallo?.mensaje ?? 'No se pudo registrar la entrega. Intenta otra vez.',
      )
      setTipoError(fallo?.tipo ?? 'general')
      setErrorRun(fallo?.tipo === 'identidad')
      if (fallo?.paso === 1) {
        setSeleccionado(null)
        setPaso(1)
      } else if (fallo?.paso === 2) {
        setPaso(2)
      }
    } finally {
      setEnviando(false)
    }
  }

  if (resultado) {
    return (
      <ConfirmacionEntrega
        seleccionado={seleccionado}
        resultado={resultado}
        lugares={lugares}
        onReiniciar={reiniciar}
      />
    )
  }

  const inscripcion = seleccionado?.inscripcion

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <IndicadorPasos paso={paso} />
        <h2 className="mt-5 text-lg font-bold text-slate-900">
          {paso === 1 ? 'Busca la inscripción' : 'Confirma la entrega'}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          {paso === 1
            ? 'Encuentra al niño o niña al que se le entregará el regalo.'
            : 'Revisa los datos e indica quién recibió el regalo.'}
        </p>
      </section>

      {mensajeError && !errorRun && (
        <div className="space-y-2">
          <Aviso tono="error" rol="alert">
            {mensajeError}
          </Aviso>
          {tipoError === 'sesion' && (
            <button type="button" onClick={cerrarSesion} className={CLASE_SECUNDARIO}>
              Volver a iniciar sesión
            </button>
          )}
        </div>
      )}

      {paso === 1 ? (
        <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <Aviso>
            Busca por nombre {esAdmin ? 'o por RUT/IPE' : 'del niño o niña'} y selecciona
            la inscripción confirmada. Solo aparecen las que todavía no tienen entrega.
          </Aviso>
          <SelectorInscripcion
            esAdmin={esAdmin}
            lugarId={lugar?.id ?? null}
            onSeleccionar={manejarSeleccion}
          />
        </section>
      ) : (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">Inscripción seleccionada</h3>
              <button
                type="button"
                onClick={volverALista}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                Cambiar
              </button>
            </div>
            <dl className="mt-2">
              <FilaResumen etiqueta="Niño/a" valor={seleccionado?.nino?.nombre} />
              <FilaResumen
                etiqueta="Edad y sexo"
                valor={`${inscripcion?.beneficiario?.edad ?? '—'} años · ${etiquetaSexo(inscripcion?.beneficiario?.sexo)}`}
              />
              <FilaResumen
                etiqueta="Adulto responsable"
                valor={seleccionado?.adulto?.nombre}
              />
              <FilaResumen etiqueta="Lugar" valor={seleccionado?.lugar?.nombre} />
              <FilaResumen
                etiqueta="Fecha de inscripción"
                valor={formatearFecha(inscripcion?.fecha_inscripcion)}
              />
            </dl>
            {inscripcion?.asume_encargado && (
              <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
                En esta inscripción el encargado y el adulto responsable son la misma
                persona. Elige la opción que corresponda de todas formas.
              </p>
            )}
          </section>

          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div>
              <p id="pregunta-receptor" className="text-sm font-semibold text-slate-800">
                ¿Quién recibió el regalo?
              </p>
              <div
                className="mt-2 grid gap-3 sm:grid-cols-2"
                role="group"
                aria-labelledby="pregunta-receptor"
              >
                <button
                  type="button"
                  onClick={() => cambiarReceptor(false)}
                  aria-pressed={!recibioEncargado}
                  className={`rounded-xl border px-4 py-4 text-left text-sm font-semibold transition ${
                    !recibioEncargado
                      ? 'border-red-700 bg-red-700 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-red-300 hover:bg-red-50'
                  }`}
                >
                  Lo recibió el adulto responsable
                </button>
                <button
                  type="button"
                  onClick={() => cambiarReceptor(true)}
                  aria-pressed={recibioEncargado}
                  className={`rounded-xl border px-4 py-4 text-left text-sm font-semibold transition ${
                    recibioEncargado
                      ? 'border-red-700 bg-red-700 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-red-300 hover:bg-red-50'
                  }`}
                >
                  Yo asumo la responsabilidad de la entrega
                </button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                {recibioEncargado
                  ? 'No necesitas escanear el documento, pero debes indicar el motivo.'
                  : 'Necesitas escanear el documento del adulto responsable antes de guardar.'}
              </p>

              {!recibioEncargado && (
                <div
                  className={`mt-3 rounded-2xl border p-4 ${
                    errorRun
                      ? 'border-red-300 bg-red-50'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-800">
                    Verificación del adulto responsable
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Escanea el QR del documento para confirmar que el adulto responsable
                    está presente. La inscripción se busca por nombre.
                  </p>

                  {runAdulto ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase text-slate-500">
                          RUN leído
                        </p>
                        <p className="text-lg font-bold tracking-wide text-slate-900">
                          {runAdulto}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEscaneando(true)}
                        className="rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
                      >
                        Escanear de nuevo
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEscaneando(true)}
                      className={`${CLASE_PRIMARIO} mt-3`}
                    >
                      Escanear QR del documento
                    </button>
                  )}

                  {errorRun && mensajeError && (
                    <p
                      role="alert"
                      className="mt-3 rounded-xl bg-red-100 px-3 py-2 text-sm font-semibold text-red-800"
                    >
                      {mensajeError}
                    </p>
                  )}
                </div>
              )}
            </div>

            <Campo
              id="observaciones-entrega"
              etiqueta={
                recibioEncargado ? 'Motivo (obligatorio)' : 'Observaciones (opcional)'
              }
              pista={
                recibioEncargado
                  ? 'Explica por qué recibiste tú el regalo.'
                  : 'Puedes agregar un detalle si lo necesitas.'
              }
            >
              <textarea
                id="observaciones-entrega"
                rows={3}
                value={observaciones}
                onChange={(evento) => setObservaciones(evento.target.value)}
                placeholder="Escribe aquí un detalle…"
                className={`${CLASE_CAMPO} resize-y`}
              />
            </Campo>

            {esAdmin && (
              <Campo
                id="lugar-entrega"
                etiqueta="Lugar donde se realizó la entrega"
                pista="Si no eliges otro, se usará el lugar asignado a tu perfil."
              >
                <select
                  id="lugar-entrega"
                  value={lugarEntregaId}
                  onChange={(evento) => setLugarEntregaId(evento.target.value)}
                  className={CLASE_CAMPO}
                >
                  <option value="">
                    Usar mi lugar asignado{lugar?.nombre ? ` (${lugar.nombre})` : ''}
                  </option>
                  {lugares.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nombre}
                      {item.territorio ? ` · ${item.territorio}` : ''}
                    </option>
                  ))}
                </select>
                {cargandoLugares && (
                  <p className="mt-1.5 text-xs text-slate-500">Cargando lugares…</p>
                )}
                {!lugar?.id && !lugarEntregaId && (
                  <p className="mt-1.5 text-xs font-semibold text-red-700">
                    Tu perfil no tiene lugar asignado. Selecciona un lugar para continuar.
                  </p>
                )}
              </Campo>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={volverALista}
                className={CLASE_SECUNDARIO}
              >
                Elegir otra inscripción
              </button>
              <button
                type="button"
                onClick={guardar}
                disabled={!puedeGuardar}
                className={CLASE_PRIMARIO}
              >
                {enviando ? 'Guardando…' : 'Guardar entrega'}
              </button>
            </div>

            {recibioEncargado && !motivo && (
              <p className="text-center text-xs text-slate-500">
                Escribe el motivo para poder guardar la entrega.
              </p>
            )}
            {!recibioEncargado && !runAdulto && (
              <p className="text-center text-xs text-slate-500">
                Escanea el documento del adulto responsable para poder guardar.
              </p>
            )}
          </section>
        </>
      )}

      {escaneando && (
        <EscannerQr
          etiquetaPaso="Verificación · Documento del adulto"
          onDetectado={manejarQrDetectado}
          onCancelar={() => setEscaneando(false)}
        />
      )}
    </div>
  )
}
