import { supabase } from './cliente'
import {
  ErrorEstadisticas,
  interpretarErrorEstadisticas,
} from './errorEstadisticas'

export { ErrorEstadisticas }

export async function obtenerEstadisticas(campaniaId) {
  const { data, error } = await supabase.rpc('obtener_estadisticas', {
    p_campania_id: campaniaId,
  })

  if (error) throw interpretarErrorEstadisticas(error)
  if (!data || typeof data !== 'object') {
    throw new ErrorEstadisticas({
      mensaje: 'No se pudieron cargar las estadísticas. Intenta otra vez.',
    })
  }

  return data
}
