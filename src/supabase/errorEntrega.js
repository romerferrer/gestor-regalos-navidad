export class ErrorEntrega extends Error {
  constructor({ mensaje, paso = null, tipo = 'general', codigo = null }) {
    super(mensaje)
    this.name = 'ErrorEntrega'
    this.mensaje = mensaje
    this.paso = paso
    this.tipo = tipo
    this.codigo = codigo
  }
}

const MENSAJES_AMIGABLES = {
  'Se requiere una sesión autenticada.':
    'Tu sesión terminó. Vuelve a iniciar sesión para continuar.',
  'El usuario no tiene un perfil de encargado único.':
    'Tu usuario no tiene un perfil asignado correctamente. Pide ayuda a un administrador.',
  'El cuerpo debe ser un objeto JSON.':
    'Hubo un problema al enviar los datos. Intenta otra vez.',
  'El cuerpo debe contener JSON válido.':
    'Hubo un problema al enviar los datos. Intenta otra vez.',
  'id_inscripcion debe ser un entero positivo.':
    'La inscripción seleccionada no es válida. Búscala nuevamente.',
  'id_inscripcion está fuera del rango permitido.':
    'La inscripción seleccionada no es válida. Búscala nuevamente.',
  'recibio_encargado debe ser true o false.':
    'Indica quién recibió el regalo para continuar.',
  'Las observaciones son obligatorias cuando recibió el encargado.':
    'Escribe el motivo por el cual recibiste tú el regalo.',
  'Se requiere la identificación del adulto responsable.':
    'Escanea el QR del documento del adulto responsable para continuar.',
  'La identificación del adulto responsable no es válida.':
    'El QR entregó una identificación que no es válida. Escanea el documento nuevamente.',
  'La identificación escaneada no corresponde al adulto responsable de la inscripción.':
    'El documento escaneado no corresponde al adulto responsable de esta inscripción. Revisa la inscripción o escanea el documento correcto.',
  'No existe la inscripción indicada.':
    'La inscripción ya no existe. Búscala nuevamente.',
  'Solo se pueden entregar inscripciones en estado CONFIRMADA.':
    'Esa inscripción no está confirmada, por lo que no se puede entregar. Elige otra.',
  'La campaña de esta inscripción no está en estado ENTREGAS.':
    'La campaña aún no está en fase de entregas. No se puede registrar la entrega.',
  'Esta inscripción ya tiene una entrega registrada.':
    'Esa inscripción ya tiene una entrega registrada. Elige otra.',
  'lugar_entrega_id debe ser un entero positivo.':
    'Revisa el lugar de entrega seleccionado.',
  'lugar_entrega_id está fuera del rango permitido.':
    'Revisa el lugar de entrega seleccionado.',
  'El lugar de entrega indicado no existe.':
    'El lugar de entrega seleccionado ya no existe. Elige otro.',
  'Indique lugar_entrega_id o asigne un lugar al perfil administrador.':
    'Selecciona el lugar donde se realizó la entrega.',
  'La entrega debe realizarla un encargado del mismo lugar de inscripción.':
    'Sólo puedes entregar regalos de tu lugar de inscripción.',
  'El lugar de entrega debe coincidir con el lugar asignado al encargado.':
    'El lugar de entrega debe ser el mismo que tiene asignado tu perfil.',
  'No se pudo conectar con el servicio de entregas.':
    'No se pudo conectar con el servicio de entregas. Revisa tu conexión e inténtalo otra vez.',
  'Método no permitido.': 'No se pudo registrar la entrega. Intenta otra vez.',
}

function pasoDelMensaje(mensaje) {
  if (
    mensaje.includes('id_inscripcion') ||
    mensaje.includes('No existe la inscripción') ||
    mensaje.includes('estado CONFIRMADA') ||
    mensaje.includes('ya tiene una entrega')
  ) {
    return 1
  }
  if (
    mensaje.includes('recibio_encargado') ||
    mensaje.includes('observaciones') ||
    mensaje.includes('identificación') ||
    mensaje.includes('lugar_entrega_id') ||
    mensaje.includes('lugar de entrega') ||
    mensaje.includes('mismo lugar de inscripción')
  ) {
    return 2
  }
  return null
}

function tipoDelMensaje(mensaje, status) {
  if (status === 401 || mensaje.includes('sesión')) return 'sesion'
  if (status === 502 || mensaje.includes('conectar')) return 'conexion'
  if (mensaje.includes('identificación')) return 'identidad'
  if (mensaje.includes('campaña')) return 'campania'
  if (mensaje.includes('perfil')) return 'perfil'
  if (mensaje.includes('mismo lugar') || mensaje.includes('coincidir')) return 'permisos'
  return 'servidor'
}

export function interpretarErrorEntrega({ mensajeServidor, codigo, status }) {
  const texto = typeof mensajeServidor === 'string' ? mensajeServidor : ''
  const mensaje =
    MENSAJES_AMIGABLES[texto] ??
    (texto || 'No se pudo registrar la entrega. Intenta otra vez.')

  return new ErrorEntrega({
    mensaje,
    paso: pasoDelMensaje(texto),
    tipo: tipoDelMensaje(texto, status),
    codigo,
  })
}
