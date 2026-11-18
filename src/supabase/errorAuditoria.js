export class ErrorAuditoria extends Error {
  constructor({ mensaje, codigo = null, tipo = 'servidor' }) {
    super(mensaje)
    this.name = 'ErrorAuditoria'
    this.mensaje = mensaje
    this.codigo = codigo
    this.tipo = tipo
  }
}

const MENSAJES_POR_CODIGO = {
  '42501': 'No tienes permiso para consultar la auditoría del sistema.',
  '22023': 'Revisa los filtros: el rango de fechas o los parámetros no son válidos.',
}

const MENSAJES_POR_ACCION = {
  listar: 'No se pudieron cargar los registros de auditoría. Intenta otra vez.',
  exportar: 'No se pudo preparar la exportación. Intenta otra vez.',
}

const MENSAJE_SESION = 'Tu sesión terminó. Vuelve a iniciar sesión para continuar.'

function tipoDelError(codigo, esSesion) {
  if (esSesion) return 'sesion'
  if (codigo === '42501') return 'permisos'
  if (codigo === '22023') return 'filtros'
  return 'servidor'
}

export function interpretarErrorAuditoria(error = {}, accion = 'listar') {
  const codigo = typeof error?.code === 'string' ? error.code : null
  const mensajeServidor =
    typeof error?.message === 'string' ? error.message : ''
  const esSesion =
    error?.status === 401 || mensajeServidor.toLowerCase().includes('jwt')
  const mensajePorDefecto =
    MENSAJES_POR_ACCION[accion] ?? MENSAJES_POR_ACCION.listar

  return new ErrorAuditoria({
    mensaje: esSesion
      ? MENSAJE_SESION
      : (codigo && MENSAJES_POR_CODIGO[codigo]) || mensajePorDefecto,
    codigo,
    tipo: tipoDelError(codigo, esSesion),
  })
}
