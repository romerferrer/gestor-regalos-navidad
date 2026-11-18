export class ErrorRevision extends Error {
  constructor({ mensaje, tipo = 'general', codigo = null }) {
    super(mensaje)
    this.name = 'ErrorRevision'
    this.mensaje = mensaje
    this.tipo = tipo
    this.codigo = codigo
  }
}

const MENSAJES_AMIGABLES = {
  'Se requiere una sesión autenticada.':
    'Tu sesión terminó. Vuelve a iniciar sesión para continuar.',
  'El cuerpo debe contener JSON válido.':
    'Hubo un problema al enviar los datos. Intenta otra vez.',
  'inscripcion_id debe ser un entero positivo.':
    'La inscripción seleccionada no es válida. Actualiza la lista e inténtalo otra vez.',
  'resultado debe ser CONFIRMADA o CANCELADA.':
    'No se pudo identificar la acción solicitada. Intenta otra vez.',
  'motivo es obligatorio para cancelar una inscripción.':
    'Escribe el motivo para cancelar la inscripción.',
  'El usuario debe tener exactamente un perfil.':
    'Tu usuario no tiene un perfil asignado correctamente. Pide ayuda a un administrador.',
  'Solo admin o super-admin puede resolver inscripciones.':
    'Sólo los administradores pueden revisar inscripciones.',
  'Debe existir exactamente una campaña no completada ni cancelada para resolver inscripciones.':
    'No hay una campaña válida para revisar inscripciones. Contacta al administrador.',
  'No se pudo bloquear la campaña actual.':
    'No se pudo acceder a la campaña actual. Intenta otra vez.',
  'La campaña actual no está en fase INSCRIPCIONES.':
    'La campaña debe estar en fase de inscripciones para revisar solicitudes.',
  'No existe la inscripción indicada.':
    'La inscripción ya no existe. Actualiza la lista e inténtalo otra vez.',
  'La inscripción no pertenece a la campaña actual.':
    'Esa inscripción no pertenece a la campaña actual.',
  'Solo se pueden resolver inscripciones con estado POR_CONFIRMAR.':
    'Esa inscripción ya fue revisada. Actualiza la lista.',
  'Quien creó la inscripción no puede resolverla, salvo que sea super-admin.':
    'No puedes revisar una inscripción que registraste tú. Debe hacerlo otro administrador.',
  'No fue posible comunicarse con la base de datos.':
    'No se pudo conectar con el servicio de revisiones. Revisa tu conexión e inténtalo otra vez.',
  'Método no permitido.': 'No se pudo resolver la inscripción. Intenta otra vez.',
}

function tipoDelMensaje(mensaje, status) {
  const texto = mensaje
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

  if (status === 401 || texto.includes('sesion')) return 'sesion'
  if (status === 502 || texto.includes('comunicarse')) return 'conexion'
  if (
    texto.includes('perfil') ||
    texto.includes('solo admin') ||
    texto.includes('quien creo')
  ) {
    return 'permisos'
  }
  if (texto.includes('campana')) return 'campania'
  if (texto.includes('inscripcion')) return 'estado'
  return 'servidor'
}

export function interpretarErrorRevision({ mensajeServidor, codigo, status }) {
  const texto = typeof mensajeServidor === 'string' ? mensajeServidor : ''
  const mensaje =
    MENSAJES_AMIGABLES[texto] ?? (texto || 'No se pudo resolver la inscripción. Intenta otra vez.')

  return new ErrorRevision({
    mensaje,
    tipo: tipoDelMensaje(texto, status),
    codigo,
  })
}
