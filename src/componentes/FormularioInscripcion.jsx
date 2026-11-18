import { useCallback, useState } from 'react'
import { ErrorInscripcion, registrarInscripcion } from '../supabase/inscripciones'
import { useSesion } from '../supabase/useSesion'
import EscannerQr from './EscannerQr'

const ESTADO_INICIAL = {
  adulto: { identificacion: '', nombre: '', contacto: '' },
  beneficiario: { identificacion: '', nombre: '', edad: 0, sexo: '' },
  justificacion: '',
}

const ETIQUETAS_PASO = ['Adulto responsable', 'Niño/a', 'Revisión']

const OPCIONES_SEXO = [
  { valor: 'M', texto: 'Niño' },
  { valor: 'F', texto: 'Niña' },
]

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
    <ol className="flex items-center gap-2" aria-label="Avance de la inscripción">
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

function TarjetaResumen({ titulo, onEditar, children }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900">{titulo}</h3>
        <button
          type="button"
          onClick={onEditar}
          className="rounded-lg px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
        >
          Editar
        </button>
      </div>
      <dl className="mt-2">{children}</dl>
    </section>
  )
}

function ConfirmacionInscripcion({ formulario, resultado, onReiniciar }) {
  const pendiente = resultado.estado === 'POR_CONFIRMAR'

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
      <h2 className="mt-4 text-xl font-bold text-slate-900">Inscripción guardada</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
        {resultado.mensaje || 'La inscripción se guardó correctamente.'}
      </p>

      <dl className="mx-auto mt-5 max-w-md rounded-2xl bg-slate-50 px-4 text-left">
        <FilaResumen
          etiqueta="Estado"
          valor={pendiente ? 'Pendiente de confirmación' : 'Confirmada'}
        />
        <FilaResumen etiqueta="Niño/a" valor={formulario.beneficiario.nombre.trim()} />
        <FilaResumen
          etiqueta="RUT o IPE"
          valor={formulario.beneficiario.identificacion.trim()}
        />
      </dl>

      {pendiente && (
        <div className="mt-4 text-left">
          <Aviso tono="exito">
            La justificación quedó registrada. Un administrador revisará la inscripción.
          </Aviso>
        </div>
      )}

      <button type="button" onClick={onReiniciar} className={`${CLASE_PRIMARIO} mt-6`}>
        Inscribir a otro niño/a
      </button>
    </section>
  )
}

export default function FormularioInscripcion() {
  const { cerrarSesion } = useSesion()

  const [formulario, setFormulario] = useState(ESTADO_INICIAL)
  const [paso, setPaso] = useState(1)
  const [escaneando, setEscaneando] = useState(false)
  const [justificacionObligatoria, setJustificacionObligatoria] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [mensajeError, setMensajeError] = useState(null)
  const [tipoError, setTipoError] = useState(null)
  const [resultado, setResultado] = useState(null)

  const { adulto, beneficiario, justificacion } = formulario

  const adultoCompleto = Boolean(
    adulto.identificacion.trim() && adulto.nombre.trim() && adulto.contacto.trim(),
  )
  const beneficiarioCompleto = Boolean(
    beneficiario.identificacion.trim() && beneficiario.nombre.trim() && beneficiario.sexo,
  )
  const puedeGuardar =
    !enviando && (!justificacionObligatoria || Boolean(justificacion.trim()))

  const manejarQrDetectado = useCallback((run) => {
    setFormulario((actual) => ({
      ...actual,
      adulto: { ...actual.adulto, identificacion: run },
    }))
    setEscaneando(false)
    setMensajeError(null)
    setTipoError(null)
  }, [])

  function actualizarCampo(seccion, campo, valor) {
    setFormulario((actual) => ({
      ...actual,
      [seccion]: { ...actual[seccion], [campo]: valor },
    }))
  }

  function actualizarJustificacion(valor) {
    setFormulario((actual) => ({ ...actual, justificacion: valor }))
  }

  function cambiarEdad(delta) {
    setFormulario((actual) => ({
      ...actual,
      beneficiario: {
        ...actual.beneficiario,
        edad: Math.min(10, Math.max(0, actual.beneficiario.edad + delta)),
      },
    }))
  }

  function irAPaso(destino) {
    setPaso(destino)
    setMensajeError(null)
    setTipoError(null)
  }

  function reiniciar() {
    setFormulario(ESTADO_INICIAL)
    setPaso(1)
    setEscaneando(false)
    setJustificacionObligatoria(false)
    setEnviando(false)
    setMensajeError(null)
    setTipoError(null)
    setResultado(null)
  }

  async function guardar() {
    if (!adultoCompleto || !beneficiarioCompleto || !puedeGuardar) return

    setEnviando(true)
    setMensajeError(null)
    setTipoError(null)

    const datos = {
      beneficiario: {
        identificacion: beneficiario.identificacion.trim(),
        nombre: beneficiario.nombre.trim(),
        edad: Number(beneficiario.edad),
        sexo: beneficiario.sexo,
      },
      adulto_responsable: {
        identificacion: adulto.identificacion.trim(),
        nombre: adulto.nombre.trim(),
        contacto: adulto.contacto.trim(),
      },
    }
    const motivo = justificacion.trim()
    if (motivo) datos.justificacion = motivo

    try {
      const respuesta = await registrarInscripcion(datos)
      setResultado(respuesta)
      setJustificacionObligatoria(false)
    } catch (error) {
      const fallo = error instanceof ErrorInscripcion ? error : null
      setMensajeError(
        fallo?.mensaje ?? 'No se pudo registrar la inscripción. Intenta otra vez.',
      )
      setTipoError(fallo?.tipo ?? 'general')
      if (fallo?.duplicada) setJustificacionObligatoria(true)
      if (fallo?.paso) setPaso(fallo.paso)
    } finally {
      setEnviando(false)
    }
  }

  if (resultado) {
    return (
      <ConfirmacionInscripcion
        formulario={formulario}
        resultado={resultado}
        onReiniciar={reiniciar}
      />
    )
  }

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <IndicadorPasos paso={paso} />
        <h2 className="mt-5 text-lg font-bold text-slate-900">
          {paso === 1
            ? 'Datos del adulto responsable'
            : paso === 2
              ? 'Datos del niño o niña'
              : 'Revisa la inscripción'}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          {paso === 1
            ? 'Escanea el QR del documento y completa el nombre y un contacto.'
            : paso === 2
              ? 'Ingresa los datos del beneficiario. Sólo se aceptan niños y niñas de 0 a 10 años.'
              : 'Comprueba que los datos estén bien antes de guardar.'}
        </p>
      </section>

      {mensajeError && (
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

      {paso === 1 && (
        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="rounded-2xl bg-red-50 p-4">
            <p className="text-sm font-bold text-red-900">1. Identificación del adulto</p>
            <p className="mt-1 text-xs leading-relaxed text-red-800">
              La identificación se obtiene sólo escaneando el código QR del documento. No
              se escribe a mano.
            </p>

            {adulto.identificacion ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-slate-500">
                    RUN leído
                  </p>
                  <p className="text-lg font-bold tracking-wide text-slate-900">
                    {adulto.identificacion}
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
          </div>

          <Campo id="adulto-nombre" etiqueta="Nombre del adulto responsable">
            <input
              id="adulto-nombre"
              type="text"
              autoComplete="name"
              value={adulto.nombre}
              onChange={(evento) =>
                actualizarCampo('adulto', 'nombre', evento.target.value)
              }
              placeholder="Ej.: María González"
              className={CLASE_CAMPO}
            />
          </Campo>

          <Campo
            id="adulto-contacto"
            etiqueta="Teléfono o contacto"
            pista="Puede ser un teléfono, correo o la forma de ubicar al adulto."
          >
            <input
              id="adulto-contacto"
              type="text"
              inputMode="tel"
              value={adulto.contacto}
              onChange={(evento) =>
                actualizarCampo('adulto', 'contacto', evento.target.value)
              }
              placeholder="Ej.: 9 1234 5678"
              className={CLASE_CAMPO}
            />
          </Campo>

          <button
            type="button"
            onClick={() => irAPaso(2)}
            disabled={!adultoCompleto}
            className={CLASE_PRIMARIO}
          >
            Continuar con los datos del niño/a
          </button>
          {!adultoCompleto && (
            <p className="text-center text-xs text-slate-500">
              Escanea el QR y completa el nombre y el contacto para continuar.
            </p>
          )}
        </section>
      )}

      {paso === 2 && (
        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <Campo
            id="beneficiario-identificacion"
            etiqueta="RUT o IPE del niño/a"
            pista="Escribe el número tal como aparece en su documento."
          >
            <input
              id="beneficiario-identificacion"
              type="text"
              autoComplete="off"
              value={beneficiario.identificacion}
              onChange={(evento) =>
                actualizarCampo('beneficiario', 'identificacion', evento.target.value)
              }
              placeholder="Ej.: 12.345.678-9"
              className={CLASE_CAMPO}
            />
          </Campo>

          <Campo id="beneficiario-nombre" etiqueta="Nombre del niño o niña">
            <input
              id="beneficiario-nombre"
              type="text"
              autoComplete="off"
              value={beneficiario.nombre}
              onChange={(evento) =>
                actualizarCampo('beneficiario', 'nombre', evento.target.value)
              }
              placeholder="Ej.: Juan Pérez"
              className={CLASE_CAMPO}
            />
          </Campo>

          <div>
            <p className="block text-sm font-semibold text-slate-800">Edad</p>
            <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-2">
              <button
                type="button"
                onClick={() => cambiarEdad(-1)}
                disabled={beneficiario.edad <= 0}
                aria-label="Quitar un año"
                className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-2xl font-bold text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
              >
                −
              </button>
              <div className="text-center">
                <p aria-live="polite" className="text-3xl font-bold text-slate-900">
                  {beneficiario.edad}
                </p>
                <p className="text-xs text-slate-500">años</p>
              </div>
              <button
                type="button"
                onClick={() => cambiarEdad(1)}
                disabled={beneficiario.edad >= 10}
                aria-label="Agregar un año"
                className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-2xl font-bold text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
              >
                +
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Usa los botones para indicar la edad (de 0 a 10 años).
            </p>
          </div>

          <div>
            <p id="etiqueta-sexo" className="block text-sm font-semibold text-slate-800">
              Sexo
            </p>
            <div
              className="mt-2 grid grid-cols-2 gap-3"
              role="group"
              aria-labelledby="etiqueta-sexo"
            >
              {OPCIONES_SEXO.map((opcion) => (
                <button
                  key={opcion.valor}
                  type="button"
                  onClick={() => actualizarCampo('beneficiario', 'sexo', opcion.valor)}
                  aria-pressed={beneficiario.sexo === opcion.valor}
                  className={`rounded-xl border px-4 py-4 text-base font-bold transition ${
                    beneficiario.sexo === opcion.valor
                      ? 'border-red-700 bg-red-700 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-red-300 hover:bg-red-50'
                  }`}
                >
                  {opcion.texto}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => irAPaso(1)}
              className={CLASE_SECUNDARIO}
            >
              Atrás
            </button>
            <button
              type="button"
              onClick={() => irAPaso(3)}
              disabled={!beneficiarioCompleto}
              className={CLASE_PRIMARIO}
            >
              Revisar inscripción
            </button>
          </div>
        </section>
      )}

      {paso === 3 && (
        <>
          <TarjetaResumen titulo="Adulto responsable" onEditar={() => irAPaso(1)}>
            <FilaResumen etiqueta="RUN (QR)" valor={adulto.identificacion.trim()} />
            <FilaResumen etiqueta="Nombre" valor={adulto.nombre.trim()} />
            <FilaResumen etiqueta="Contacto" valor={adulto.contacto.trim()} />
          </TarjetaResumen>

          <TarjetaResumen titulo="Niño/a" onEditar={() => irAPaso(2)}>
            <FilaResumen
              etiqueta="RUT o IPE"
              valor={beneficiario.identificacion.trim()}
            />
            <FilaResumen etiqueta="Nombre" valor={beneficiario.nombre.trim()} />
            <FilaResumen etiqueta="Edad" valor={`${beneficiario.edad} años`} />
            <FilaResumen
              etiqueta="Sexo"
              valor={beneficiario.sexo === 'M' ? 'Niño' : 'Niña'}
            />
          </TarjetaResumen>

          <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <Campo
              id="justificacion"
              etiqueta={
                justificacionObligatoria
                  ? 'Justificación (obligatoria)'
                  : 'Justificación (opcional)'
              }
              pista="Sólo si la inscripción ya existe: explica el motivo, por ejemplo, un cambio de lugar de inscripción."
            >
              <textarea
                id="justificacion"
                rows={3}
                value={justificacion}
                onChange={(evento) => actualizarJustificacion(evento.target.value)}
                placeholder="Escribe aquí el motivo…"
                className={`${CLASE_CAMPO} resize-y`}
              />
            </Campo>
            {justificacionObligatoria && (
              <p className="mt-2 text-xs font-semibold text-red-700">
                Esta inscripción ya estaba registrada. Necesitamos el motivo para enviarla
                a confirmación.
              </p>
            )}
          </section>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => irAPaso(2)}
              className={CLASE_SECUNDARIO}
            >
              Atrás
            </button>
            <button
              type="button"
              onClick={guardar}
              disabled={!puedeGuardar}
              className={CLASE_PRIMARIO}
            >
              {enviando
                ? 'Guardando…'
                : justificacionObligatoria
                  ? 'Enviar para confirmación'
                  : 'Guardar inscripción'}
            </button>
          </div>
        </>
      )}

      {escaneando && (
        <EscannerQr
          onDetectado={manejarQrDetectado}
          onCancelar={() => setEscaneando(false)}
        />
      )}
    </div>
  )
}
