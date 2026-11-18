export class ErrorEstadisticas extends Error {
  constructor({ mensaje, codigo = null, tipo = 'servidor' }) {
    super(mensaje)
    this.name = 'ErrorEstadisticas'
    this.mensaje = mensaje
    this.codigo = codigo
    this.tipo = tipo
  }
}

const MENSAJES_POR_CODIGO = {
  NO_AUTORIZADO: 'Sólo un administrador puede ver las estadísticas de la campaña.',
  CAMPANIA_NO_ENCONTRADA: 'La campaña ya no existe. Actualiza la lista.',
}

const MENSAJE_SESION = 'Tu sesión terminó. Vuelve a iniciar sesión para continuar.'

export function interpretarErrorEstadisticas(error = {}) {
  const codigoPostgres = typeof error.code === 'string' ? error.code : null
  const mensajeServidor = typeof error.message === 'string' ? error.message : ''
  const detalle = typeof error.details === 'string' ? error.details : ''
  const texto = `${mensajeServidor} ${detalle}`

  const codigo =
    codigoPostgres === '42501' || mensajeServidor.includes('NO_AUTORIZADO')
      ? 'NO_AUTORIZADO'
      : codigoPostgres === 'P0002' ||
          mensajeServidor.includes('CAMPANIA_NO_ENCONTRADA')
        ? 'CAMPANIA_NO_ENCONTRADA'
        : null

  const esSesion = error.status === 401 || texto.includes('sesión')
  const mensaje = esSesion
    ? MENSAJE_SESION
    : (codigo && MENSAJES_POR_CODIGO[codigo]) ||
      'No se pudieron cargar las estadísticas. Intenta otra vez.'

  const tipo = esSesion
    ? 'sesion'
    : codigo === 'NO_AUTORIZADO'
      ? 'permisos'
      : codigo === 'CAMPANIA_NO_ENCONTRADA'
        ? 'noEncontrada'
        : 'servidor'

  return new ErrorEstadisticas({ mensaje, codigo: codigo ?? codigoPostgres, tipo })
}
