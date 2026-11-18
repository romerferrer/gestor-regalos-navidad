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

export function SeccionInscripcionesPorRevisar() {
  return (
    <TarjetaSeccion
      icono="revision"
      titulo="Inscripciones por revisar"
      descripcion="Revisa las inscripciones pendientes y apruébalas o recházalas con un motivo."
      puntos={[
        'Listar las inscripciones con estado por confirmar.',
        'Aprobar una inscripción.',
        'Rechazar una inscripción indicando el motivo.',
      ]}
      nota="Se conectará con la función resolver_inscripcion y la tabla inscripcion_revision."
    />
  )
}

export function SeccionUsuarios() {
  return (
    <TarjetaSeccion
      icono="usuarios"
      titulo="Gestión de usuarios"
      descripcion="Registra y administra a los encargados y administradores del sistema."
      puntos={[
        'Crear encargados y administradores con su lugar de inscripción.',
        'Desactivar o eliminar cuentas.',
        'Generar la contraseña inicial que debe cambiar el usuario.',
      ]}
      nota="Sección exclusiva de superadministradores. Se conectará con la función gestionar-usuarios."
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
