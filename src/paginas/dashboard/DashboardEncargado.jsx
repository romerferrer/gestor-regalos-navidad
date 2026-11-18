import LayoutDashboard from '../../componentes/LayoutDashboard'
import { useSesion } from '../../supabase/useSesion'
import {
  SeccionInscripcion,
  SeccionRegistros,
} from './secciones/SeccionesPlaceholder'

export default function DashboardEncargado() {
  const { lugar } = useSesion()

  const secciones = [
    {
      id: 'inicio',
      etiqueta: 'Inicio',
      icono: 'inicio',
      contenido: <SeccionInscripcion />,
    },
    {
      id: 'registros',
      etiqueta: 'Registros',
      icono: 'lista',
      contenido: <SeccionRegistros />,
    },
  ]

  return (
    <LayoutDashboard
      titulo="Panel del encargado"
      subtitulo={`Lugar de inscripción: ${lugar?.nombre || 'sin asignar'}`}
      secciones={secciones}
    />
  )
}
