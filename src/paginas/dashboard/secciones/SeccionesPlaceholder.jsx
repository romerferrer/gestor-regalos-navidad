import TarjetaSeccion from '../../../componentes/TarjetaSeccion'

export function SeccionEstadisticas() {
  return (
    <TarjetaSeccion
      icono="estadisticas"
      titulo="Estadísticas de la campaña"
      descripcion="Resume el avance de la campaña anual en toda la comuna."
      puntos={[
        'Total de inscripciones y total de entregas.',
        'Inscripciones y entregas por lugar de inscripción.',
        'Inscripciones pendientes de revisión.',
        'Avance agrupado por territorio.',
      ]}
      nota="Los indicadores se armarán con consultas agregadas a la campaña vigente."
    />
  )
}

export function SeccionAuditoria() {
  return (
    <TarjetaSeccion
      icono="auditoria"
      titulo="Auditoría"
      descripcion="Consulta el historial de cambios registrados en el sistema."
      puntos={[
        'Filtrar por fecha, tabla, registro o usuario.',
        'Ver la acción realizada y los datos antes y después.',
        'Identificar quién realizó cada cambio.',
      ]}
      nota="Sección exclusiva de superadministradores. Se conectará con la función leer_auditoria."
    />
  )
}
