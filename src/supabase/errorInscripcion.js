export class ErrorInscripcion extends Error {
  constructor({ mensaje, paso = null, tipo = 'general', codigo = null, duplicada = false }) {
    super(mensaje)
    this.name = 'ErrorInscripcion'
    this.mensaje = mensaje
    this.paso = paso
    this.tipo = tipo
    this.codigo = codigo
    this.duplicada = duplicada
  }
}

const MENSAJES_AMIGABLES = {
  'La inscripción está duplicada en esta campaña; debe proporcionar una justificación.':
    'Este niño/a ya tiene una inscripción en la campaña. Escribe el motivo en la justificación para enviarla a confirmación.',
  'La edad debe ser un número entero entre 0 y 10.':
    'Revisa la edad: debe ser un número entre 0 y 10 años.',
  'Solo se permiten beneficiarios de 0 a 10 años.':
    'Sólo se pueden inscribir niños y niñas de 0 a 10 años.',
  'El sexo debe ser M o F.': 'Selecciona niño o niña para continuar.',
  'La identificación y el nombre del beneficiario son obligatorios.':
    'Faltan la identificación o el nombre del niño/a.',
  'La identificación, el nombre y el contacto del adulto responsable son obligatorios.':
    'Faltan datos del adulto responsable. Revisa el QR, el nombre y el contacto.',
  'No hay una campaña abierta para inscripciones.':
    'No hay una campaña abierta para inscripciones en este momento.',
  'Hay más de una campaña en estado INSCRIPCIONES; contacte al administrador.':
    'Hay un problema con la campaña. Pide ayuda a un administrador.',
  'El usuario no tiene un perfil de encargado único.':
    'Tu usuario no tiene un perfil asignado correctamente. Pide ayuda a un administrador.',
  'El perfil del encargado no tiene lugar de inscripción asignado.':
    'Tu perfil no tiene un lugar de inscripción asignado. Pide ayuda a un administrador.',
  'Se requiere una sesión autenticada.':
    'Tu sesión terminó. Vuelve a iniciar sesión para continuar.',
  'El cuerpo debe contener JSON válido.':
    'Hubo un problema al enviar los datos. Intenta otra vez.',
  'Se requieren los objetos beneficiario y adulto_responsable.':
    'Faltan datos de la inscripción. Intenta otra vez.',
  'No se pudo resolver la persona beneficiaria.':
    'No se pudo guardar los datos del niño/a. Intenta otra vez.',
  'No se pudo resolver la persona adulta responsable.':
    'No se pudo guardar los datos del adulto responsable. Intenta otra vez.',
}

function pasoDelMensaje(mensaje) {
  if (mensaje.includes('duplicada')) return 3
  if (mensaje.includes('adulto responsable') || mensaje.includes('encargado')) return 1
  if (
    mensaje.includes('beneficiario') ||
    mensaje.includes('Edad') ||
    mensaje.includes('edad') ||
    mensaje.includes('sexo')
  ) {
    return 2
  }
  return null
}

function tipoDelMensaje(mensaje, status) {
  if (status === 401 || mensaje.includes('sesión')) return 'sesion'
  if (status === 502 || mensaje.includes('conectar')) return 'conexion'
  if (mensaje.includes('campaña')) return 'campania'
  return 'servidor'
}

export function interpretarErrorServidor({ mensajeServidor, codigo, status }) {
  const texto = typeof mensajeServidor === 'string' ? mensajeServidor : ''
  const mensaje =
    MENSAJES_AMIGABLES[texto] ??
    (texto || 'No se pudo registrar la inscripción. Intenta otra vez.')

  return new ErrorInscripcion({
    mensaje,
    paso: pasoDelMensaje(texto),
    tipo: tipoDelMensaje(texto, status),
    codigo,
    duplicada: texto.includes('duplicada'),
  })
}
