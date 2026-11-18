// El QR del documento trae una URL del tipo:
// https://portal.sidiv.registrocivil.cl/docstatus?RUN=26421038-0&...
export function extraerRun(textoQr) {
  if (!textoQr) return null

  let valor = null
  try {
    const parametros = new URL(textoQr.trim()).searchParams
    for (const [clave, contenido] of parametros) {
      if (clave.toUpperCase() === 'RUN') {
        valor = contenido
        break
      }
    }
  } catch {
    const coincidencia = textoQr.match(/(?:^|[?&])RUN=([^&#\s]+)/i)
    valor = coincidencia?.[1] ?? null
  }

  if (!valor) return null

  let run
  try {
    run = decodeURIComponent(valor)
  } catch {
    run = valor
  }

  const normalizado = run.replace(/[.\s]/g, '').trim().toUpperCase()
  return /^\d{7,8}-[\dK]$/.test(normalizado) ? normalizado : null
}
