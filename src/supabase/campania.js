import { useCallback, useEffect, useState } from 'react'
import { supabase } from './cliente'

const ETIQUETAS_ESTADO = {
  INSCRIPCIONES: 'Inscripciones abiertas',
  ENTREGAS: 'Entregas en curso',
  COMPLETADA: 'Completada',
  CANCELADA: 'Cancelada',
}

export function etiquetaEstado(estado) {
  return ETIQUETAS_ESTADO[estado] ?? 'Sin campaña'
}

export async function obtenerCampaniaActual() {
  const { data, error } = await supabase
    .from('campania')
    .select('id, nombre, anio, estado, created_at')
    .order('anio', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw error
  return data
}

export async function obtenerCampaniaActiva() {
  const { data, error } = await supabase
    .from('campania')
    .select('id, nombre, anio, estado')
    .in('estado', ['INSCRIPCIONES', 'ENTREGAS'])
    .order('anio', { ascending: false })
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw error
  return data
}

export function useCampania() {
  const [campania, setCampania] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)
  const [revision, setRevision] = useState(0)

  const refrescar = useCallback(() => {
    setCargando(true)
    setError(null)
    setRevision((valor) => valor + 1)
  }, [])

  useEffect(() => {
    let activo = true

    obtenerCampaniaActual()
      .then((datos) => {
        if (!activo) return
        setCampania(datos)
        setError(null)
        setCargando(false)
      })
      .catch(() => {
        if (!activo) return
        setError('No se pudo cargar el estado de la campaña.')
        setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [revision])

  return { campania, cargando, error, refrescar }
}
