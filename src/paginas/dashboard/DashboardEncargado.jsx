import LayoutDashboard from '../../componentes/LayoutDashboard'
import { useCampania } from '../../supabase/campania'
import { useSesion } from '../../supabase/useSesion'
import SeccionInicio from './secciones/SeccionInicio'
import SeccionRegistros from './secciones/SeccionRegistros'

export default function DashboardEncargado() {
  const { lugar } = useSesion()
  const { campania } = useCampania()

  const etiquetaInicio =
    campania?.estado === 'INSCRIPCIONES'
      ? 'Inscribir'
      : campania?.estado === 'ENTREGAS'
        ? 'Entregar'
        : 'Inicio'

  const secciones = [
    {
      id: 'inicio',
      etiqueta: etiquetaInicio,
      icono: 'inicio',
      contenido: <SeccionInicio />,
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
