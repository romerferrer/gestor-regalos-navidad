export class ErrorUsuario extends Error {
  constructor({ mensaje, tipo = 'general', campo = null, status = null }) {
    super(mensaje)
    this.name = 'ErrorUsuario'
    this.mensaje = mensaje
    this.tipo = tipo
    this.campo = campo
    this.status = status
  }
}

// Textos exactos devueltos por la edge function gestionar-usuarios y por el RPC crear_perfil_empleado.
const MENSAJES_AMIGABLES = {
  'Se requiere una sesión autenticada.': {
    mensaje: 'Tu sesión terminó. Vuelve a iniciar sesión para continuar.',
    tipo: 'sesion',
  },
  'La sesión no es válida o expiró.': {
    mensaje: 'Tu sesión terminó. Vuelve a iniciar sesión para continuar.',
    tipo: 'sesion',
  },
  'El cuerpo debe contener JSON válido.': {
    mensaje: 'Hubo un problema al enviar los datos. Intenta otra vez.',
  },
  'Faltan datos obligatorios o lugar_inscripcion_id no es válido.': {
    mensaje: 'Completa todos los campos y selecciona un lugar de inscripción.',
    tipo: 'datos',
  },
  'El correo electrónico no tiene un formato válido.': {
    mensaje: 'Escribe un correo válido, por ejemplo nombre@ejemplo.cl.',
    tipo: 'correo',
    campo: 'email',
  },
  'La clave inicial debe tener al menos 8 caracteres.': {
    mensaje: 'La clave inicial debe tener al menos 8 caracteres.',
    tipo: 'clave',
    campo: 'clave',
  },
  'Solo se permite crear roles encargado o admin; no se permite crear super-admin.': {
    mensaje: 'No se puede crear un superadministrador. Elige encargado o administrador.',
    tipo: 'rol',
    campo: 'rol',
  },
  'Solo se permite crear perfiles encargado o admin; no se permite crear otro super-admin.': {
    mensaje: 'No se puede crear un superadministrador. Elige encargado o administrador.',
    tipo: 'rol',
    campo: 'rol',
  },
  'No se pudo validar el perfil del solicitante.': {
    mensaje: 'No se pudo validar tu perfil. Vuelve a iniciar sesión e inténtalo otra vez.',
    tipo: 'permisos',
  },
  'El solicitante debe tener un perfil único.': {
    mensaje: 'Tu usuario no tiene un perfil asignado correctamente. Pide ayuda a un administrador.',
    tipo: 'permisos',
  },
  'El usuario solicitante no tiene un perfil único.': {
    mensaje: 'Tu usuario no tiene un perfil asignado correctamente. Pide ayuda a un administrador.',
    tipo: 'permisos',
  },
  'Un admin solo puede crear encargados.': {
    mensaje: 'Un administrador sólo puede crear encargados.',
    tipo: 'permisos',
    campo: 'rol',
  },
  'Un admin solo puede crear perfiles encargado.': {
    mensaje: 'Un administrador sólo puede crear encargados.',
    tipo: 'permisos',
    campo: 'rol',
  },
  'Un super-admin puede crear encargados o admins, no super-admins.': {
    mensaje: 'Sólo puedes crear encargados o administradores, no superadministradores.',
    tipo: 'rol',
    campo: 'rol',
  },
  'Un super-admin solo puede crear perfiles encargado o admin.': {
    mensaje: 'Sólo puedes crear encargados o administradores, no superadministradores.',
    tipo: 'rol',
    campo: 'rol',
  },
  'Solo un admin o super-admin puede crear usuarios.': {
    mensaje: 'Sólo un administrador puede crear usuarios.',
    tipo: 'permisos',
  },
  'Auth no pudo crear la cuenta.': {
    mensaje: 'No se pudo crear la cuenta de acceso. Intenta otra vez.',
  },
  'Auth creó la cuenta, pero no devolvió su identificador.': {
    mensaje: 'No se pudo terminar de crear el usuario. Intenta otra vez.',
  },
  'No se pudo identificar al administrador y al nuevo usuario.': {
    mensaje: 'No se pudo identificar al usuario creador. Vuelve a iniciar sesión.',
    tipo: 'permisos',
  },
  'El nombre es obligatorio.': {
    mensaje: 'Escribe el nombre completo del usuario.',
    tipo: 'datos',
    campo: 'nombre',
  },
  'El lugar de inscripción indicado no existe.': {
    mensaje: 'El lugar seleccionado ya no existe. Elige otro.',
    tipo: 'lugar',
    campo: 'lugar',
  },
  'El RUT no tiene un formato válido.': {
    mensaje: 'El RUT no tiene un formato válido. Ejemplo: 12.345.678-5.',
    tipo: 'rut',
    campo: 'rut',
  },
  'El dígito verificador del RUT no es válido.': {
    mensaje: 'El dígito verificador del RUT no es correcto. Revisa el número.',
    tipo: 'rut',
    campo: 'rut',
  },
  'Ya existe una persona con ese RUT.': {
    mensaje: 'Ya existe un usuario con ese RUT.',
    tipo: 'duplicado',
    campo: 'rut',
  },
  'El usuario Auth ya tiene un perfil asociado.': {
    mensaje: 'Ya existe un usuario con ese correo electrónico.',
    tipo: 'duplicado',
    campo: 'email',
  },
  'No se pudo crear el perfil; se intentó revertir la cuenta Auth.': {
    mensaje: 'No se pudo crear el perfil del usuario. Intenta otra vez.',
  },
  'No se pudo conectar con el servicio de usuarios.': {
    mensaje: 'No se pudo conectar con el servicio de usuarios. Revisa tu conexión e inténtalo otra vez.',
    tipo: 'conexion',
  },
  'action debe ser crear_usuario o cambiar_clave_inicial.': {
    mensaje: 'No se pudo crear el usuario. Intenta otra vez.',
  },
}

// Auth y PostgREST pueden devolver mensajes en inglés o con distinta redacción.
const REGLAS = [
  {
    prueba: /already registered|user already exists|already exists/i,
    resultado: {
      mensaje: 'Ya existe un usuario con ese correo electrónico.',
      tipo: 'duplicado',
      campo: 'email',
    },
  },
  {
    prueba: /unable to validate email|invalid email|email.*(invalid|not valid)/i,
    resultado: {
      mensaje: 'Escribe un correo válido, por ejemplo nombre@ejemplo.cl.',
      tipo: 'correo',
      campo: 'email',
    },
  },
  {
    prueba: /weak password|password.*(too short|at least|weak)/i,
    resultado: {
      mensaje: 'La clave inicial debe tener al menos 8 caracteres.',
      tipo: 'clave',
      campo: 'clave',
    },
  },
  {
    prueba: /rate limit|too many requests/i,
    resultado: {
      mensaje: 'Se hicieron muchos intentos seguidos. Espera un momento y vuelve a intentarlo.',
      tipo: 'general',
    },
  },
]

function interpretarPorReglas(texto) {
  for (const regla of REGLAS) {
    if (regla.prueba.test(texto)) return regla.resultado
  }
  return null
}

export function interpretarErrorUsuario({ mensajeServidor, status = null }) {
  const texto = typeof mensajeServidor === 'string' ? mensajeServidor : ''
  const conocido = MENSAJES_AMIGABLES[texto] ?? interpretarPorReglas(texto)

  if (conocido) {
    return new ErrorUsuario({
      mensaje: conocido.mensaje,
      tipo: conocido.tipo ?? 'general',
      campo: conocido.campo ?? null,
      status,
    })
  }

  if (status === 401) {
    return new ErrorUsuario({
      mensaje: 'Tu sesión terminó. Vuelve a iniciar sesión para continuar.',
      tipo: 'sesion',
      status,
    })
  }
  if (status === 403) {
    return new ErrorUsuario({
      mensaje: 'No tienes permiso para crear usuarios.',
      tipo: 'permisos',
      status,
    })
  }
  if (status === 409) {
    return new ErrorUsuario({
      mensaje: 'Ya existe un usuario con esos datos. Revisa el RUT y el correo.',
      tipo: 'duplicado',
      status,
    })
  }

  return new ErrorUsuario({
    mensaje: texto || 'No se pudo crear el usuario. Intenta otra vez.',
    status,
  })
}
