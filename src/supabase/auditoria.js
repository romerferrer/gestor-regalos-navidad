import { supabase } from './cliente'
import { ErrorAuditoria, interpretarErrorAuditoria } from './errorAuditoria'

export { ErrorAuditoria }

export const TABLAS_AUDITADAS = [
  { valor: 'adulto_responsable', etiqueta: 'Adultos responsables' },
  { valor: 'beneficiario', etiqueta: 'Beneficiarios' },
  { valor: 'campania', etiqueta: 'Campañas' },
  { valor: 'entrega', etiqueta: 'Entregas' },
  { valor: 'inscripcion', etiqueta: 'Inscripciones' },
  { valor: 'inscripcion_revision', etiqueta: 'Revisiones de inscripción' },
  { valor: 'lugar_inscripcion', etiqueta: 'Lugares de inscripción' },
  { valor: 'perfil_usuario', etiqueta: 'Usuarios' },
  { valor: 'persona', etiqueta: 'Personas' },
  { valor: 'tipo_regalo', etiqueta: 'Regalos' },
]

export function etiquetaTabla(nombre) {
  if (!nombre) return 'Tabla desconocida'
  return TABLAS_AUDITADAS.find((tabla) => tabla.valor === nombre)?.etiqueta ?? nombre
}

export async function listarAuditoria({
  desde = null,
  hasta = null,
  tabla = null,
  registroId = null,
  usuarioId = null,
  limite = 21,
  offset = 0,
} = {}) {
  const { data, error } = await supabase.rpc('leer_auditoria', {
    p_desde: desde ?? null,
    p_hasta: hasta ?? null,
    p_tabla: tabla || null,
    p_registro_id: registroId ?? null,
    p_usuario_id: usuarioId ?? null,
    p_limit: limite,
    p_offset: offset,
  })

  if (error) throw interpretarErrorAuditoria(error, 'listar')
  return data ?? []
}

export async function exportarAuditoria({
  desde,
  hasta,
  tabla = null,
  registroId = null,
  usuarioId = null,
  limite = 1000,
  offset = 0,
}) {
  if (!desde || !hasta) {
    throw new ErrorAuditoria({
      mensaje: 'Selecciona un rango de fechas para exportar.',
      tipo: 'filtros',
    })
  }

  const { data, error } = await supabase.rpc('exportar_auditoria', {
    p_desde: desde,
    p_hasta: hasta,
    p_tabla: tabla || null,
    p_registro_id: registroId ?? null,
    p_usuario_id: usuarioId ?? null,
    p_limit: limite,
    p_offset: offset,
  })

  if (error) throw interpretarErrorAuditoria(error, 'exportar')
  return data ?? []
}
