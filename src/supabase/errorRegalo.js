export class ErrorRegalo extends Error {
  constructor({ mensaje, codigo = null, tipo = 'servidor' }) {
    super(mensaje)
    this.name = 'ErrorRegalo'
    this.mensaje = mensaje
    this.codigo = codigo
    this.tipo = tipo
  }
}

const MENSAJES_POR_CODIGO = {
  '42501': 'No tienes permiso para modificar los regalos de esta campaña.',
  '23505': 'Ese espacio ya tiene un regalo registrado. Actualiza la lista e inténtalo otra vez.',
  '23503': 'La campaña indicada ya no existe. Actualiza la lista.',
  '22P02': 'Los datos del regalo no son válidos.',
}

function tipoDelError(codigo) {
  if (codigo === '42501') return 'permisos'
  if (codigo === '23505') return 'duplicado'
  if (codigo === '23503') return 'campania'
  return 'servidor'
}

export function interpretarErrorRegalo(error, accion = 'guardar') {
  const codigo = typeof error?.code === 'string' ? error.code : null
  const mensajesPorAccion = {
    eliminar: 'No se pudo quitar el regalo. Intenta otra vez.',
    listar: 'No se pudieron cargar los regalos. Intenta otra vez.',
    guardar: 'No se pudo guardar el regalo. Intenta otra vez.',
  }
  const mensajePorDefecto = mensajesPorAccion[accion] ?? mensajesPorAccion.guardar

  return new ErrorRegalo({
    mensaje: (codigo && MENSAJES_POR_CODIGO[codigo]) || mensajePorDefecto,
    codigo,
    tipo: tipoDelError(codigo),
  })
}
