const ETIQUETAS_ESTADO = {
  CONFIRMADA: 'Confirmada',
  POR_CONFIRMAR: 'Por confirmar',
  ENTREGADA: 'Entregada',
  CANCELADA: 'Cancelada',
}

const TONOS_ESTADO = {
  CONFIRMADA: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  POR_CONFIRMAR: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  ENTREGADA: 'bg-sky-50 text-sky-800 ring-sky-600/20',
  CANCELADA: 'bg-red-50 text-red-800 ring-red-600/20',
}

export function etiquetaEstadoInscripcion(estado) {
  return ETIQUETAS_ESTADO[estado] ?? estado ?? 'Sin estado'
}

export function tonoEstadoInscripcion(estado) {
  return TONOS_ESTADO[estado] ?? 'bg-slate-100 text-slate-700 ring-slate-500/20'
}

export function formatearFecha(valor) {
  if (!valor) return '—'
  const fecha = new Date(valor)
  if (Number.isNaN(fecha.getTime())) return '—'
  return new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(fecha)
}

export function formatearFechaCorta(valor) {
  if (!valor) return '—'
  const fecha = new Date(valor)
  if (Number.isNaN(fecha.getTime())) return '—'
  return new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(fecha)
}

export function etiquetaSexo(sexo) {
  if (sexo === 'M') return 'Masculino'
  if (sexo === 'F') return 'Femenino'
  return '—'
}
