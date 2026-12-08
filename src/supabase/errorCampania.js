export class ErrorCampania extends Error {
  constructor({ mensaje, tipo = 'servidor', codigo = null }) {
    super(mensaje)
    this.name = 'ErrorCampania'
    this.mensaje = mensaje
    this.tipo = tipo
    this.codigo = codigo
  }
}

const MENSAJES_POR_CODIGO = {
  NO_AUTORIZADO: 'Sólo un superadministrador puede cambiar el estado de las campañas.',
  CAMPANIA_NO_ENCONTRADA: 'La campaña ya no existe. Actualiza la lista.',
  MOTIVO_REQUERIDO: 'Escribe el motivo para cancelar la campaña.',
  HAY_POR_CONFIRMAR:
    'No se puede iniciar entregas mientras queden inscripciones por revisar.',
  REGALOS_INCOMPLETOS:
    'La campaña aún no tiene los tipos de regalo necesarios para iniciar entregas.',
  TRANSICION_NO_PERMITIDA: 'Esa transición de estado no está permitida.',
  ESTADO_DESACTUALIZADO:
    'El estado de la campaña cambió. Actualiza la lista e inténtalo otra vez.',
  JSON_INVALIDO: 'Hubo un problema al enviar los datos. Intenta otra vez.',
  METODO_NO_PERMITIDO: 'No se pudo cambiar el estado de la campaña. Intenta otra vez.',
  ERROR_INTERNO: 'No se pudo cambiar el estado de la campaña. Intenta otra vez.',
  ERROR_SERVIDOR:
    'No se pudo conectar con el servicio de campañas. Revisa tu conexión e inténtalo otra vez.',
  CAMPANIA_ACTIVA_EXISTENTE:
    'Ya existe una campaña activa. Debes completarla o cancelarla antes de crear una nueva.',
  DATOS_INVALIDOS: 'Revisa los datos de la campaña e inténtalo otra vez.',
}

const MENSAJES_CREACION = {
  NO_AUTORIZADO: 'Sólo un superadministrador puede crear campañas.',
  DATOS_INVALIDOS: 'Revisa el nombre y el año de la campaña e inténtalo otra vez.',
}

const CODIGOS_POR_MENSAJE = {
  'Se requiere una sesión autenticada.': 'NO_AUTORIZADO',
  'El cuerpo debe ser JSON válido.': 'JSON_INVALIDO',
  'p_campania_id debe ser un entero positivo.': 'CAMPANIA_NO_ENCONTRADA',
  'p_estado_nuevo no es un estado válido.': 'TRANSICION_NO_PERMITIDA',
  'Debe indicar p_estado_esperado.': 'ESTADO_DESACTUALIZADO',
  'Indique un motivo para cancelar la campaña.': 'MOTIVO_REQUERIDO',
  'El usuario no tiene un perfil único.': 'NO_AUTORIZADO',
  'Se requiere un usuario de Auth activo con rol super-admin.': 'NO_AUTORIZADO',
  'No existe la campaña indicada.': 'CAMPANIA_NO_ENCONTRADA',
  'El estado actual de la campaña no coincide con p_estado_esperado.':
    'ESTADO_DESACTUALIZADO',
  'p_estado_nuevo no es un estado de campaña válido.': 'TRANSICION_NO_PERMITIDA',
  'No se puede iniciar ENTREGAS mientras queden inscripciones POR_CONFIRMAR.':
    'HAY_POR_CONFIRMAR',
  'La campaña debe tener un tipo de regalo para cada combinación de rango de edad y sexo.':
    'REGALOS_INCOMPLETOS',
  'Debe indicar un motivo para cancelar la campaña.': 'MOTIVO_REQUERIDO',
  'La transición solicitada no está permitida; COMPLETADA y CANCELADA son estados terminales.':
    'TRANSICION_NO_PERMITIDA',
  'No fue posible comunicarse con la base de datos.': 'ERROR_SERVIDOR',
  'No se pudo cambiar el estado de la campaña.': 'ERROR_INTERNO',
}

const MENSAJE_SESION = 'Tu sesión terminó. Vuelve a iniciar sesión para continuar.'

function tipoDelError(codigo, texto, status) {
  if (status === 401 || codigo === 'NO_AUTORIZADO' && texto.includes('sesión')) {
    return 'sesion'
  }
  if (codigo === 'ERROR_SERVIDOR' || status === 502) return 'conexion'
  if (codigo === 'ESTADO_DESACTUALIZADO') return 'desactualizado'
  if (codigo === 'CAMPANIA_ACTIVA_EXISTENTE') return 'campaniaActiva'
  if (codigo === 'NO_AUTORIZADO') return 'permisos'
  if (codigo === 'CAMPANIA_NO_ENCONTRADA') return 'noEncontrada'
  if (codigo === 'MOTIVO_REQUERIDO') return 'motivo'
  if (codigo === 'DATOS_INVALIDOS') return 'validacion'
  if (
    codigo === 'HAY_POR_CONFIRMAR' ||
    codigo === 'REGALOS_INCOMPLETOS' ||
    codigo === 'TRANSICION_NO_PERMITIDA'
  ) {
    return 'requisitos'
  }
  return 'servidor'
}

export function interpretarErrorCampania({
  codigo,
  mensajeServidor,
  status,
  accion = 'cambiar',
}) {
  const texto = typeof mensajeServidor === 'string' ? mensajeServidor : ''
  const codigoResuelto =
    codigo && MENSAJES_POR_CODIGO[codigo] ? codigo : CODIGOS_POR_MENSAJE[texto] ?? null
  const mensajes = accion === 'crear' ? MENSAJES_CREACION : MENSAJES_POR_CODIGO

  let mensaje =
    (codigoResuelto &&
      (mensajes[codigoResuelto] ?? MENSAJES_POR_CODIGO[codigoResuelto])) ||
    texto ||
    (accion === 'crear'
      ? 'No se pudo crear la campaña. Intenta otra vez.'
      : 'No se pudo cambiar el estado de la campaña. Intenta otra vez.')

  if (status === 401 || texto.includes('sesión')) mensaje = MENSAJE_SESION

  return new ErrorCampania({
    mensaje,
    tipo: tipoDelError(codigoResuelto, texto, status),
    codigo: codigoResuelto ?? codigo ?? null,
  })
}

function textoDeError(error) {
  const mensaje = typeof error?.message === 'string' ? error.message : ''
  const detalle = typeof error?.details === 'string' ? error.details : ''
  return `${mensaje} ${detalle}`.trim()
}

export function interpretarErrorCreacionCampania(error) {
  const codigo = typeof error?.code === 'string' ? error.code : null
  const texto = textoDeError(error)

  if (codigo === '23505' && texto.includes('campania_una_no_completada_idx')) {
    return interpretarErrorCampania({
      codigo: 'CAMPANIA_ACTIVA_EXISTENTE',
      mensajeServidor: '',
      status: 409,
      accion: 'crear',
    })
  }

  if (codigo === '42501' || texto.includes('row-level security')) {
    return interpretarErrorCampania({
      codigo: 'NO_AUTORIZADO',
      mensajeServidor: '',
      status: 403,
      accion: 'crear',
    })
  }

  if (['23502', '23514', '22P02', '22001', '22003'].includes(codigo)) {
    return interpretarErrorCampania({
      codigo: 'DATOS_INVALIDOS',
      mensajeServidor: '',
      status: 400,
      accion: 'crear',
    })
  }

  if (codigo === 'PGRST301' || /jwt|sesión|session/i.test(texto)) {
    return interpretarErrorCampania({
      codigo: 'NO_AUTORIZADO',
      mensajeServidor: MENSAJE_SESION,
      status: 401,
      accion: 'crear',
    })
  }

  if (/failed to fetch|fetch failed|network|networkerror/i.test(texto)) {
    return new ErrorCampania({
      mensaje:
        'No se pudo conectar con el servicio de campañas. Revisa tu conexión e inténtalo otra vez.',
      tipo: 'conexion',
    })
  }

  return new ErrorCampania({
    mensaje: 'No se pudo crear la campaña. Intenta otra vez.',
  })
}
