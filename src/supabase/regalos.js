import { supabase } from './cliente'
import { ErrorRegalo, interpretarErrorRegalo } from './errorRegalo'

export { ErrorRegalo }

export const SLOTS_REGALO = [
  { rangoEdad: '0-3', sexo: 'M', etiqueta: '0 a 3 años · Niños' },
  { rangoEdad: '0-3', sexo: 'F', etiqueta: '0 a 3 años · Niñas' },
  { rangoEdad: '4-7', sexo: 'M', etiqueta: '4 a 7 años · Niños' },
  { rangoEdad: '4-7', sexo: 'F', etiqueta: '4 a 7 años · Niñas' },
  { rangoEdad: '8-10', sexo: 'M', etiqueta: '8 a 10 años · Niños' },
  { rangoEdad: '8-10', sexo: 'F', etiqueta: '8 a 10 años · Niñas' },
]

export function claveSlot(rangoEdad, sexo) {
  return `${rangoEdad}|${sexo}`
}

export async function listarRegalos(campaniaId) {
  const { data, error } = await supabase
    .from('tipo_regalo')
    .select('id, campania, nombre, precio, rango_edad, sexo_dirigido')
    .eq('campania', campaniaId)
    .order('rango_edad')
    .order('sexo_dirigido')

  if (error) throw interpretarErrorRegalo(error, 'listar')
  return data ?? []
}

export async function guardarRegalo({ campaniaId, rangoEdad, sexo, nombre, precio }) {
  const { error } = await supabase.from('tipo_regalo').upsert(
    {
      campania: campaniaId,
      nombre: nombre.trim(),
      precio,
      rango_edad: rangoEdad,
      sexo_dirigido: sexo,
    },
    { onConflict: 'campania,rango_edad,sexo_dirigido' },
  )

  if (error) throw interpretarErrorRegalo(error, 'guardar')
}

export async function eliminarRegalo(id) {
  const { error } = await supabase.from('tipo_regalo').delete().eq('id', id)
  if (error) throw interpretarErrorRegalo(error, 'eliminar')
}
