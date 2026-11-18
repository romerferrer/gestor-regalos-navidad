import LayoutDashboard from '../../componentes/LayoutDashboard'
import { useSesion } from '../../supabase/useSesion'
import SeccionInscripcion from './secciones/SeccionInscripcion'
import SeccionRegistros from './secciones/SeccionRegistros'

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
