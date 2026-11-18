import { useEffect, useRef, useState } from 'react'
import { BrowserCodeReader, BrowserQRCodeReader } from '@zxing/browser'
import { DecodeHintType } from '@zxing/library'
import { extraerRun } from '../utilidades/qr'

const PISTAS_QR = new Map([[DecodeHintType.TRY_HARDER, true]])

function mensajeDeCamara(error) {
  const nombre = error?.name ?? ''
  if (nombre === 'NotAllowedError' || nombre === 'PermissionDeniedError') {
    return 'La cámara está bloqueada. Permite el acceso a la cámara en tu navegador y vuelve a intentarlo.'
  }
  if (nombre === 'NotFoundError' || nombre === 'DevicesNotFoundError') {
    return 'No se encontró una cámara disponible en este dispositivo.'
  }
  if (nombre === 'NotReadableError' || nombre === 'TrackStartError') {
    return 'La cámara está ocupada por otra aplicación. Ciérrala y vuelve a intentarlo.'
  }
  return 'No se pudo iniciar la cámara. Revisa los permisos y vuelve a intentarlo.'
}

function restriccionesDeVideo(dispositivo) {
  const video = {
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    focusMode: { ideal: 'continuous' },
    exposureMode: { ideal: 'continuous' },
    whiteBalanceMode: { ideal: 'continuous' },
  }

  if (dispositivo?.deviceId) {
    video.deviceId = { exact: dispositivo.deviceId }
  } else {
    video.facingMode = 'environment'
  }

  return { audio: false, video }
}

async function aplicarEnfoqueContinuo(controles) {
  try {
    await controles?.streamVideoConstraintsApply?.({
      focusMode: 'continuous',
      exposureMode: 'continuous',
      whiteBalanceMode: 'continuous',
    })
  } catch {
    // Algunos dispositivos no permiten ajustar el enfoque; se continúa igual.
  }
}

export default function EscannerQr({
  onDetectado,
  onCancelar,
  etiquetaPaso = 'Paso 1 · Documento del adulto',
}) {
  const videoRef = useRef(null)
  const controlsRef = useRef(null)
  const detectadoRef = useRef(false)

  const [dispositivos, setDispositivos] = useState([])
  const [indice, setIndice] = useState(null)
  const [intento, setIntento] = useState(0)
  const [error, setError] = useState(null)
  const [tieneLinterna, setTieneLinterna] = useState(false)
  const [linternaEncendida, setLinternaEncendida] = useState(false)

  useEffect(() => {
    let activo = true
    BrowserCodeReader.listVideoInputDevices()
      .then((lista) => {
        if (activo) setDispositivos(lista)
      })
      .catch(() => {
        if (activo) setError('No se pudo acceder a la lista de cámaras del dispositivo.')
      })
    return () => {
      activo = false
    }
  }, [])

  const indiceEfectivo = dispositivos.length
    ? indice == null
      ? Math.max(0, dispositivos.findIndex((d) => /back|rear|traser/i.test(d.label)))
      : indice % dispositivos.length
    : 0

  useEffect(() => {
    if (!dispositivos.length || !videoRef.current) return undefined

    let activo = true
    detectadoRef.current = false
    setError(null)
    setTieneLinterna(false)
    setLinternaEncendida(false)

    const lector = new BrowserQRCodeReader(PISTAS_QR)
    const dispositivo = dispositivos[indiceEfectivo]

    lector
      .decodeFromConstraints(
        restriccionesDeVideo(dispositivo),
        videoRef.current,
        (resultado, errorLectura, controlesLectura) => {
          if (!activo || detectadoRef.current || !resultado) return

          const run = extraerRun(resultado.getText())
          if (!run) {
            setError('El código no contiene un RUN válido. Apunta al QR del documento.')
            return
          }

          detectadoRef.current = true
          const controles = controlsRef.current ?? controlesLectura
          controles.stop?.()
          controlsRef.current = null
          setError(null)
          onDetectado(run)
        },
      )
      .then(async (controles) => {
        if (!activo) {
          controles.stop?.()
          return
        }
        controlsRef.current = controles
        setTieneLinterna(typeof controles.switchTorch === 'function')
        await aplicarEnfoqueContinuo(controles)
      })
      .catch((errorCamara) => {
        if (activo) setError(mensajeDeCamara(errorCamara))
      })

    return () => {
      activo = false
      controlsRef.current?.stop?.()
      controlsRef.current = null
    }
  }, [dispositivos, indiceEfectivo, intento, onDetectado])

  async function alternarLinterna() {
    try {
      await controlsRef.current?.switchTorch()
      setLinternaEncendida((valor) => !valor)
    } catch {
      setError('No se pudo encender la linterna en este dispositivo.')
    }
  }

  async function escanearFoto(evento) {
    const archivo = evento.target.files?.[0]
    evento.target.value = ''
    if (!archivo) return

    setError(null)
    try {
      const direccion = URL.createObjectURL(archivo)
      let resultado
      try {
        resultado = await new BrowserQRCodeReader(PISTAS_QR).decodeFromImageUrl(direccion)
      } finally {
        URL.revokeObjectURL(direccion)
      }

      const run = extraerRun(resultado.getText())
      if (!run) {
        setError('La foto no contiene un RUN válido. Toma otra foto del QR del documento.')
        return
      }

      detectadoRef.current = true
      controlsRef.current?.stop?.()
      controlsRef.current = null
      onDetectado(run)
    } catch {
      setError(
        'No se pudo leer el QR en la foto. Toma otra con buena luz o usa la cámara en vivo.',
      )
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-slate-950 text-white">
      <div className="px-5 pb-3 pt-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-wide text-red-300">
          {etiquetaPaso}
        </p>
        <h2 className="mt-1 text-xl font-bold">Escanea el código QR</h2>
        <p className="mt-1 text-sm text-slate-300">
          Mantén el QR visible y muévelo despacio. El recuadro es sólo una guía: no
          tiene que llenarlo.
        </p>
      </div>

      <div className="relative mx-4 flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-3xl bg-black">
        <video
          ref={videoRef}
          playsInline
          muted
          className="h-full w-full object-cover"
          aria-label="Vista previa de la cámara para escanear el QR"
        />
        <div className="pointer-events-none absolute inset-x-12 top-1/2 aspect-square max-h-[55%] -translate-y-1/2 rounded-3xl border-4 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <span className="flex items-center gap-2 rounded-full bg-black/65 px-3 py-2 text-xs font-medium">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            Buscando código QR…
          </span>
        </div>
      </div>

      <div className="space-y-3 px-4 py-5">
        {error && (
          <p
            className="rounded-2xl border border-red-400/40 bg-red-500/15 px-4 py-3 text-center text-sm text-red-100"
            role="alert"
          >
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-center gap-2">
          <label
            htmlFor="foto-qr"
            className="cursor-pointer rounded-xl bg-white px-4 py-3 text-sm font-bold text-slate-900"
          >
            Tomar foto del QR
          </label>
          <input
            id="foto-qr"
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={escanearFoto}
          />
          {tieneLinterna && (
            <button
              type="button"
              onClick={alternarLinterna}
              className="rounded-xl bg-white/15 px-4 py-3 text-sm font-semibold"
            >
              {linternaEncendida ? 'Apagar linterna' : 'Encender linterna'}
            </button>
          )}
          {dispositivos.length > 1 && (
            <button
              type="button"
              onClick={() => setIndice((indiceEfectivo + 1) % dispositivos.length)}
              className="rounded-xl bg-white/15 px-4 py-3 text-sm font-semibold"
            >
              Cambiar cámara
            </button>
          )}
          {error && (
            <button
              type="button"
              onClick={() => setIntento((valor) => valor + 1)}
              className="rounded-xl bg-white px-4 py-3 text-sm font-bold text-slate-900"
            >
              Reintentar
            </button>
          )}
        </div>

        <p className="text-center text-xs text-slate-400">
          Si el QR es muy pequeño, usa «Tomar foto del QR» y enfoca tocando la pantalla.
        </p>

        <button
          type="button"
          onClick={onCancelar}
          className="w-full rounded-xl border border-white/30 px-4 py-4 text-base font-semibold"
        >
          Cancelar
        </button>
      </div>
    </div>
  )
}
