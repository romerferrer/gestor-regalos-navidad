import { supabase } from './cliente'

export async function listarLugares() {
  const { data, error } = await supabase
    .from('lugar_inscripcion')
    .select('id, nombre, territorio, created_at')
    .order('territorio', { ascending: true })
    .order('nombre', { ascending: true })

  if (error) throw error
  return data ?? []
}

export async function crearLugar({ nombre, territorio }) {
  const { data, error } = await supabase
    .from('lugar_inscripcion')
    .insert({ nombre, territorio: territorio || null })
    .select('id, nombre, territorio')
    .single()

  if (error) throw error
  return data
}

export async function actualizarLugar(id, { nombre, territorio }) {
  const { data, error } = await supabase
    .from('lugar_inscripcion')
    .update({ nombre, territorio: territorio || null })
    .eq('id', id)
    .select('id, nombre, territorio')
    .single()

  if (error) throw error
  return data
}

export async function eliminarLugar(id) {
  const { error } = await supabase
    .from('lugar_inscripcion')
    .delete()
    .eq('id', id)

  if (error) throw error
}
