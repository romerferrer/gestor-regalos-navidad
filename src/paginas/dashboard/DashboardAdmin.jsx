import { useMemo } from 'react'
import LayoutDashboard from '../../componentes/LayoutDashboard'
import { useCampania } from '../../supabase/campania'
import { useSesion } from '../../supabase/useSesion'
import {
  SeccionAuditoria,
  SeccionEstadisticas,
} from './secciones/SeccionesPlaceholder'
import SeccionCampanias from './secciones/SeccionCampanias'
import SeccionInicio from './secciones/SeccionInicio'
import SeccionInscripcionesPorRevisar from './secciones/SeccionInscripcionesPorRevisar'
import SeccionLugares from './secciones/SeccionLugares'
import SeccionRegistros from './secciones/SeccionRegistros'
import SeccionUsuarios from './secciones/SeccionUsuarios'

export default function DashboardAdmin() {
  const { esSuperAdmin } = useSesion()
  const { campania } = useCampania()

  const etiquetaInicio =
    campania?.estado === 'INSCRIPCIONES'
      ? 'Inscribir'
      : campania?.estado === 'ENTREGAS'
        ? 'Entregar'
        : 'Inicio'

  const secciones = useMemo(() => {
    const bases = [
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
      {
        id: 'estadisticas',
        etiqueta: 'Estadísticas',
        icono: 'estadisticas',
        contenido: <SeccionEstadisticas />,
      },
      {
        id: 'lugares',
        etiqueta: 'Lugares',
        icono: 'lugares',
        contenido: <SeccionLugares />,
      },
      {
        id: 'revision',
        etiqueta: 'Por revisar',
        icono: 'revision',
        contenido: <SeccionInscripcionesPorRevisar />,
      },
    ]

    if (!esSuperAdmin) return bases

    return [
      ...bases,
      {
        id: 'campanias',
        etiqueta: 'Campañas',
        icono: 'campania',
        contenido: <SeccionCampanias />,
      },
      {
        id: 'usuarios',
        etiqueta: 'Usuarios',
        icono: 'usuarios',
        contenido: <SeccionUsuarios />,
      },
      {
        id: 'auditoria',
        etiqueta: 'Auditoría',
        icono: 'auditoria',
        contenido: <SeccionAuditoria />,
      },
    ]
  }, [esSuperAdmin, etiquetaInicio])

  return (
    <LayoutDashboard
      titulo="Panel de administración"
      subtitulo="Vista general de la campaña en todos los lugares de inscripción"
      secciones={secciones}
    />
  )
}
