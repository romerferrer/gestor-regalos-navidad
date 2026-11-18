import { useMemo } from 'react'
import LayoutDashboard from '../../componentes/LayoutDashboard'
import { useSesion } from '../../supabase/useSesion'
import {
  SeccionAuditoria,
  SeccionEstadisticas,
  SeccionInscripcionesPorRevisar,
  SeccionUsuarios,
} from './secciones/SeccionesPlaceholder'
import SeccionInscripcion from './secciones/SeccionInscripcion'
import SeccionLugares from './secciones/SeccionLugares'
import SeccionRegistros from './secciones/SeccionRegistros'

export default function DashboardAdmin() {
  const { esSuperAdmin } = useSesion()

  const secciones = useMemo(() => {
    const bases = [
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
  }, [esSuperAdmin])

  return (
    <LayoutDashboard
      titulo="Panel de administración"
      subtitulo="Vista general de la campaña en todos los lugares de inscripción"
      secciones={secciones}
    />
  )
}
