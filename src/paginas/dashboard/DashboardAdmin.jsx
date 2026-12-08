import { useMemo } from 'react'
import LayoutDashboard from '../../componentes/LayoutDashboard'
import { useCampania } from '../../supabase/campania'
import { useSesion } from '../../supabase/useSesion'
import SeccionAuditoria from './secciones/SeccionAuditoria'
import SeccionCampanias from './secciones/SeccionCampanias'
import SeccionInicio from './secciones/SeccionInicio'
import SeccionInscripcionesPorRevisar from './secciones/SeccionInscripcionesPorRevisar'
import SeccionLugares from './secciones/SeccionLugares'
import SeccionRegalos from './secciones/SeccionRegalos'
import SeccionRegistros from './secciones/SeccionRegistros'
import SeccionEstadisticas from './secciones/SeccionEstadisticas'
import SeccionUsuarios from './secciones/SeccionUsuarios'

export default function DashboardAdmin() {
  const { esAdmin, esSuperAdmin } = useSesion()
  const { campania, refrescar: refrescarCampania } = useCampania()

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

    const deAdmin = esAdmin
      ? [
          {
            id: 'estadisticas',
            etiqueta: 'Estadísticas',
            icono: 'estadisticas',
            contenido: <SeccionEstadisticas />,
          },
        ]
      : []

    if (!esSuperAdmin) return [...bases, ...deAdmin]

    return [
      ...bases,
      ...deAdmin,
      {
        id: 'regalos',
        etiqueta: 'Regalos',
        icono: 'regalo',
        contenido: <SeccionRegalos />,
      },
      {
        id: 'campanias',
        etiqueta: 'Campañas',
        icono: 'campania',
        contenido: (
          <SeccionCampanias onCambioCampania={refrescarCampania} />
        ),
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
  }, [esAdmin, esSuperAdmin, etiquetaInicio, refrescarCampania])

  return (
    <LayoutDashboard
      titulo="Panel de administración"
      subtitulo="Vista general de la campaña en todos los lugares de inscripción"
      secciones={secciones}
    />
  )
}
