import TarjetaSeccion from '../../../componentes/TarjetaSeccion'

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
