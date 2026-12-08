import { useCallback, useEffect, useRef, useState } from 'react'
import { BrowserCodeReader, BrowserQRCodeReader } from '@zxing/browser'
import { DecodeHintType } from '@zxing/library'
import { extraerRun } from '../utilidades/qr'

const PISTAS_RAPIDAS = new Map()
const PISTAS_EXHAUSTIVAS = new Map([[DecodeHintType.TRY_HARDER, true]])

// El escaneo se repite en cuanto termina el anterior; este es el objetivo entre
// intentos. Un valor bajo da más oportunidades por segundo.
const INTERVALO_ESCANEO_MS = 60
const TICKS_ANTES_BARRIDO_COMPLETO = 12
const FRACCION_ROI = 0.7
const LADO_ROI = 640
const LADO_BARRIDO_COMPLETO = 800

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
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 30 },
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

async function aplicarEnfoqueContinuo(pista) {
  const capacidades = pista?.getCapabilities?.() ?? {}
  const avanzadas = []

  if (capacidades.focusMode?.includes?.('continuous')) {
    avanzadas.push({ focusMode: 'continuous' })
  }
  if (capacidades.exposureMode?.includes?.('continuous')) {
    avanzadas.push({ exposureMode: 'continuous' })
  }
  if (capacidades.whiteBalanceMode?.includes?.('continuous')) {
    avanzadas.push({ whiteBalanceMode: 'continuous' })
  }

  if (!avanzadas.length) return

  try {
    await pista.applyConstraints({ advanced: avanzadas })
  } catch {
    // Algunos dispositivos no permiten ajustar el enfoque; se continúa igual.
  }
}

function contextoDe(canvas, ancho, alto) {
  if (canvas.width !== ancho) canvas.width = ancho
  if (canvas.height !== alto) canvas.height = alto
  return canvas.getContext('2d', { willReadFrequently: true })
}

function leerRoi(lector, video, canvas) {
  const anchoVideo = video.videoWidth
  const altoVideo = video.videoHeight
  const lado = Math.max(1, Math.floor(Math.min(anchoVideo, altoVideo) * FRACCION_ROI))
  const origenX = Math.floor((anchoVideo - lado) / 2)
  const origenY = Math.floor((altoVideo - lado) / 2)
  const destino = Math.max(1, Math.min(lado, LADO_ROI))
  const contexto = contextoDe(canvas, destino, destino)

  if (!contexto) throw new Error('Sin contexto 2D')

  contexto.drawImage(video, origenX, origenY, lado, lado, 0, 0, destino, destino)
  return lector.decodeFromCanvas(canvas)
}

function leerCompleto(lector, video, canvas) {
  const anchoVideo = video.videoWidth
  const altoVideo = video.videoHeight
  const escala = Math.min(
    1,
    LADO_BARRIDO_COMPLETO / Math.max(anchoVideo, altoVideo),
  )
  const ancho = Math.max(1, Math.round(anchoVideo * escala))
  const alto = Math.max(1, Math.round(altoVideo * escala))
  const contexto = contextoDe(canvas, ancho, alto)

  if (!contexto) throw new Error('Sin contexto 2D')

  contexto.drawImage(video, 0, 0, anchoVideo, altoVideo, 0, 0, ancho, alto)
  return lector.decodeFromCanvas(canvas)
}

function limitar(valor) {
  return Math.min(1, Math.max(0, valor))
}

export default function EscannerQr({
  onDetectado,
  onCancelar,
  etiquetaPaso = 'Paso 1 · Documento del adulto',
}) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const dispositivosRef = useRef([])
  const detectadoRef = useRef(false)
  const onDetectadoRef = useRef(onDetectado)

  const [dispositivos, setDispositivos] = useState([])
  const [indice, setIndice] = useState(null)
  const [intento, setIntento] = useState(0)
  const [error, setError] = useState(null)
  const [tieneLinterna, setTieneLinterna] = useState(false)
  const [linternaEncendida, setLinternaEncendida] = useState(false)

  useEffect(() => {
    onDetectadoRef.current = onDetectado
  }, [onDetectado])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return undefined

    const listaDispositivos = dispositivosRef.current
    const dispositivo =
      indice == null || !listaDispositivos.length
        ? null
        : listaDispositivos[indice % listaDispositivos.length]

    let activo = true
    let detenido = false
    let stream = null
    let temporizador = null
    let detectorNativo = null
    let lectorRapido = null
    let lectorExhaustivo = null
    let canvasRoi = null
    let canvasCompleto = null
    let tick = 0

    detectadoRef.current = false

    function detener() {
      detenido = true
      if (temporizador != null) {
        clearTimeout(temporizador)
        temporizador = null
      }
      if (stream) {
        stream.getTracks().forEach((pista) => pista.stop())
        stream = null
      }
      streamRef.current = null
      if (video) video.srcObject = null
    }

    function prepararZxing() {
      if (lectorRapido) return
      lectorRapido = new BrowserQRCodeReader(PISTAS_RAPIDAS)
      lectorExhaustivo = new BrowserQRCodeReader(PISTAS_EXHAUSTIVAS)
      canvasRoi = document.createElement('canvas')
      canvasCompleto = document.createElement('canvas')
    }

    function prepararDetectorNativo() {
      if (typeof window.BarcodeDetector !== 'function') return null
      try {
        return new window.BarcodeDetector({ formats: ['qr_code'] })
      } catch {
        return null
      }
    }

    function programar(ms) {
      if (detenido) return
      temporizador = setTimeout(ciclo, ms)
    }

    function manejarTexto(texto) {
      if (!texto) return false
      if (detectadoRef.current) return true

      const run = extraerRun(texto)
      if (!run) {
        setError('El código no contiene un RUN válido. Apunta al QR del documento.')
        return false
      }

      detectadoRef.current = true
      detener()
      setError(null)
      onDetectadoRef.current?.(run)
      return true
    }

    async function ciclo() {
      temporizador = null
      if (detenido || detectadoRef.current) return
      if (document.hidden) {
        programar(300)
        return
      }
      if (!video || video.readyState < 2 || !video.videoWidth) {
        programar(INTERVALO_ESCANEO_MS)
        return
      }

      const inicio = performance.now()
      let texto = null

      if (detectorNativo) {
        try {
          const codigos = await detectorNativo.detect(video)
          const elegido =
            codigos?.find((codigo) => extraerRun(codigo.rawValue)) ?? codigos?.[0]
          texto = elegido?.rawValue ?? null
        } catch {
          // Si el detector nativo falla (o no está disponible en este
          // dispositivo), se continúa con ZXing.
          detectorNativo = null
          prepararZxing()
        }

        if (detenido || detectadoRef.current) return
      }

      if (!detectorNativo) {
        prepararZxing()
        const completo = tick % TICKS_ANTES_BARRIDO_COMPLETO === 0
        try {
          const resultado = completo
            ? leerCompleto(lectorExhaustivo, video, canvasCompleto)
            : leerRoi(lectorRapido, video, canvasRoi)
          texto = resultado?.getText() ?? null
        } catch {
          // NotFoundException es lo normal mientras no hay un QR en el cuadro.
          texto = null
        }
      }

      tick += 1

      if (texto && manejarTexto(texto)) return
      if (!activo || detenido) return

      const transcurrido = performance.now() - inicio
      programar(Math.max(15, INTERVALO_ESCANEO_MS - transcurrido))
    }

    async function iniciar() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(
          'Este navegador no permite usar la cámara aquí. Abre la página con HTTPS e inténtalo otra vez.',
        )
        return
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia(
          restriccionesDeVideo(dispositivo),
        )

        if (!activo) {
          stream.getTracks().forEach((pista) => pista.stop())
          return
        }

        streamRef.current = stream
        video.srcObject = stream
        video.setAttribute('playsinline', 'true')
        await video.play()

        if (!activo) {
          detener()
          return
        }

        const pista = stream.getVideoTracks()[0]
        const capacidades = pista?.getCapabilities?.() ?? {}
        setTieneLinterna(Boolean(capacidades.torch))
        await aplicarEnfoqueContinuo(pista)

        detectorNativo = prepararDetectorNativo()

        BrowserCodeReader.listVideoInputDevices()
          .then((lista) => {
            if (!activo) return
            dispositivosRef.current = lista
            setDispositivos(lista)
          })
          .catch(() => {})

        ciclo()
      } catch (errorCamara) {
        if (activo) setError(mensajeDeCamara(errorCamara))
      }
    }

    iniciar()

    return () => {
      activo = false
      detener()
    }
  }, [intento, indice])

  function reiniciar() {
    detectadoRef.current = false
    setError(null)
    setTieneLinterna(false)
    setLinternaEncendida(false)
  }

  function reintentar() {
    reiniciar()
    setIntento((valor) => valor + 1)
  }

  function cambiarCamara() {
    if (dispositivos.length < 2) return
    reiniciar()
    setIndice((actual) => {
      if (actual != null) return (actual + 1) % dispositivos.length
      const indiceTrasera = dispositivos.findIndex((d) =>
        /back|rear|traser/i.test(d.label),
      )
      const base = indiceTrasera >= 0 ? indiceTrasera : 0
      return (base + 1) % dispositivos.length
    })
  }

  const enfocarEnPunto = useCallback(async (evento) => {
    const pista = streamRef.current?.getVideoTracks?.()[0]
    const video = videoRef.current
    if (!pista || !video || !video.videoWidth || !video.videoHeight) return

    const capacidades = pista.getCapabilities?.() ?? {}
    const rect = video.getBoundingClientRect()
    if (!rect.width || !rect.height) return

    // La vista usa object-cover: se traduce el toque a coordenadas del cuadro.
    const escala = Math.max(
      rect.width / video.videoWidth,
      rect.height / video.videoHeight,
    )
    const anchoVisible = video.videoWidth * escala
    const altoVisible = video.videoHeight * escala
    const x = limitar(
      (evento.clientX - rect.left - (rect.width - anchoVisible) / 2) / anchoVisible,
    )
    const y = limitar(
      (evento.clientY - rect.top - (rect.height - altoVisible) / 2) / altoVisible,
    )

    const avanzadas = []
    if (capacidades.pointsOfInterest) {
      avanzadas.push({ pointsOfInterest: [{ x, y }] })
    }
    if (capacidades.focusMode?.includes?.('continuous')) {
      avanzadas.push({ focusMode: 'continuous' })
    }
    if (!avanzadas.length) return

    try {
      await pista.applyConstraints({ advanced: avanzadas })
    } catch {
      // El dispositivo no admite punto de enfoque; no se muestra error.
    }
  }, [])

  async function alternarLinterna() {
    const pista = streamRef.current?.getVideoTracks?.()[0]
    if (!pista) return

    const encender = !linternaEncendida
    try {
      await pista.applyConstraints({ advanced: [{ torch: encender }] })
      setLinternaEncendida(encender)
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
        resultado = await new BrowserQRCodeReader(
          PISTAS_EXHAUSTIVAS,
        ).decodeFromImageUrl(direccion)
      } finally {
        URL.revokeObjectURL(direccion)
      }

      const run = extraerRun(resultado.getText())
      if (!run) {
        setError('La foto no contiene un RUN válido. Toma otra foto del QR del documento.')
        return
      }

      detectadoRef.current = true
      onDetectadoRef.current?.(run)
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
          Apunta al QR y toca la pantalla para enfocar. El recuadro es sólo una guía:
          no tiene que llenarlo.
        </p>
      </div>

      <div className="relative mx-4 flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-3xl bg-black">
        <video
          ref={videoRef}
          playsInline
          muted
          onPointerDown={enfocarEnPunto}
          className="h-full w-full touch-manipulation object-cover"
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
              onClick={cambiarCamara}
              className="rounded-xl bg-white/15 px-4 py-3 text-sm font-semibold"
            >
              Cambiar cámara
            </button>
          )}
          {error && (
            <button
              type="button"
              onClick={reintentar}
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
