import { supabase } from './cliente'

export const REGISTROS_POR_PAGINA = 10

function limpiarTexto(texto) {
  return String(texto ?? '')
    .trim()
    .replace(/[%,()\\,]/g, '')
}

function normalizarDocumento(texto) {
  return limpiarTexto(texto).replace(/[-.\s]/g, '').toUpperCase()
}

// Resuelve los ids de personas que coinciden con la búsqueda.
// El encargado consulta una vista sin identificación; el admin consulta la tabla completa.
async function buscarIdsPersonas(busqueda, esAdmin) {
  const texto = limpiarTexto(busqueda)
  if (!texto) return []

  let consulta
  if (esAdmin) {
    const documento = normalizarDocumento(texto)
    consulta = supabase
      .from('persona')
      .select('id')
      .or(
        `nombre.ilike.%${texto}%,identificacion.ilike.%${texto}%,identificacion.ilike.%${documento}%`,
      )
  } else {
    consulta = supabase
      .from('persona_nombres')
      .select('id')
      .ilike('nombre', `%${texto}%`)
  }

  const { data, error } = await consulta
  if (error) throw error
  return (data ?? []).map((persona) => persona.id)
}

// Del nombre (o RUT/IPE en admin) llegamos a los ids de inscripción.
async function buscarIdsInscripciones({ busqueda, esAdmin, lugarId }) {
  const idsPersonas = await buscarIdsPersonas(busqueda, esAdmin)
  if (!idsPersonas.length) return []

  const [respuestaBeneficiarios, respuestaAdultos] = await Promise.all([
    supabase.from('beneficiario').select('id').in('persona_id', idsPersonas),
    supabase
      .from('adulto_responsable')
      .select('id')
      .in('persona_id', idsPersonas),
  ])
  if (respuestaBeneficiarios.error) throw respuestaBeneficiarios.error
  if (respuestaAdultos.error) throw respuestaAdultos.error

  const condiciones = []
  const idsBeneficiarios = (respuestaBeneficiarios.data ?? []).map((fila) => fila.id)
  const idsAdultos = (respuestaAdultos.data ?? []).map((fila) => fila.id)

  if (idsBeneficiarios.length) {
    condiciones.push(`beneficiario_id.in.(${idsBeneficiarios.join(',')})`)
  }
  if (idsAdultos.length) {
    condiciones.push(`adulto_responsable_id.in.(${idsAdultos.join(',')})`)
  }
  if (!condiciones.length) return []

  let consulta = supabase
    .from('inscripcion')
    .select('id')
    .or(condiciones.join(','))

  if (!esAdmin && lugarId) {
    consulta = consulta.eq('lugar_inscripcion_id', lugarId)
  }

  const { data, error } = await consulta
  if (error) throw error
  return (data ?? []).map((inscripcion) => inscripcion.id)
}

export async function listarInscripciones({
  pagina = 1,
  busqueda = '',
  lugarId = null,
  esAdmin = false,
  soloConfirmadas = false,
  estado = null,
  campaniaId = null,
}) {
  const desde = (pagina - 1) * REGISTROS_POR_PAGINA
  const hasta = desde + REGISTROS_POR_PAGINA - 1

  let consulta = supabase
    .from('inscripcion')
    .select(
      `id,campania_id,beneficiario_id,fecha_inscripcion,fecha_hora_entrega,encargado_id,estado,adulto_responsable_id,asume_encargado,observaciones,lugar_inscripcion_id,beneficiario:beneficiario!inner(id,edad,sexo,persona_id),lugar:lugar_inscripcion(id,nombre,territorio)`,
      { count: 'exact' },
    )
    .order('fecha_inscripcion', { ascending: false })
    .range(desde, hasta)

  if (!esAdmin && lugarId) {
    consulta = consulta.eq('lugar_inscripcion_id', lugarId)
  }

  // Para entregas sólo se pueden mostrar inscripciones confirmadas.
  // `estado` es el filtro general; `soloConfirmadas` se mantiene por compatibilidad.
  const estadoFiltro = estado ?? (soloConfirmadas ? 'CONFIRMADA' : null)
  if (estadoFiltro) {
    consulta = consulta.eq('estado', estadoFiltro)
  }
  if (campaniaId) {
    consulta = consulta.eq('campania_id', campaniaId)
  }

  if (busqueda.trim()) {
    const ids = await buscarIdsInscripciones({ busqueda, esAdmin, lugarId })
    if (!ids.length) return { registros: [], total: 0 }
    consulta = consulta.in('id', ids)
  }

  const { data, error, count } = await consulta
  if (error) throw error
  return { registros: data ?? [], total: count ?? 0 }
}

export async function listarEntregas({
  pagina = 1,
  busqueda = '',
  lugarId = null,
  esAdmin = false,
}) {
  const desde = (pagina - 1) * REGISTROS_POR_PAGINA
  const hasta = desde + REGISTROS_POR_PAGINA - 1

  let consulta = supabase
    .from('entrega')
    .select(
      `id,fecha,inscripcion_id,entregado_por,lugar_entrega,recibio_encargado,observaciones,lugar:lugar_inscripcion(id,nombre,territorio),inscripcion:inscripcion!inner(id,estado,fecha_inscripcion,fecha_hora_entrega,beneficiario_id,adulto_responsable_id,lugar_inscripcion_id,asume_encargado,observaciones,lugar:lugar_inscripcion(id,nombre,territorio),beneficiario:beneficiario!inner(id,edad,sexo,persona_id))`,
      { count: 'exact' },
    )
    .order('fecha', { ascending: false })
    .range(desde, hasta)

  if (!esAdmin && lugarId) {
    consulta = consulta.eq('lugar_entrega', lugarId)
  }

  if (busqueda.trim()) {
    const idsInscripciones = await buscarIdsInscripciones({
      busqueda,
      esAdmin,
      lugarId,
    })
    if (!idsInscripciones.length) return { registros: [], total: 0 }
    consulta = consulta.in('inscripcion_id', idsInscripciones)
  }

  const { data, error, count } = await consulta
  if (error) throw error
  return { registros: data ?? [], total: count ?? 0 }
}

export async function obtenerPersonas(ids, esAdmin = false) {
  if (!ids.length) return new Map()

  const tabla = esAdmin ? 'persona' : 'persona_nombres'
  const columnas = esAdmin ? 'id, nombre, identificacion' : 'id, nombre'

  const { data, error } = await supabase.from(tabla).select(columnas).in('id', ids)
  if (error) throw error
  return new Map((data ?? []).map((persona) => [persona.id, persona]))
}

export async function obtenerPerfiles(ids) {
  if (!ids.length) return new Map()

  const { data, error } = await supabase
    .from('perfil_usuario')
    .select('id, persona_id, user_id')
    .in('id', ids)

  if (error) throw error
  return new Map((data ?? []).map((perfil) => [perfil.id, perfil]))
}

// inscripcion.adulto_responsable_id no tiene llave foránea, así que se resuelve por separado.
export async function obtenerAdultos(ids, esAdmin = false) {
  if (!ids.length) return new Map()

  const columnas = esAdmin ? 'id, persona_id, contacto' : 'id, persona_id'
  const { data, error } = await supabase
    .from('adulto_responsable')
    .select(columnas)
    .in('id', ids)

  if (error) throw error
  return new Map((data ?? []).map((adulto) => [adulto.id, adulto]))
}
