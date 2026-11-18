import {
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionsRelayError,
} from '@supabase/supabase-js'
import { supabase } from './cliente'
import { ErrorUsuario, interpretarErrorUsuario } from './errorUsuario'

export { ErrorUsuario }

export async function listarUsuarios() {
  const { data, error } = await supabase
    .from('perfil_usuario')
    .select(
      'id, user_id, rol, lugar_inscripcion, persona_id, persona:persona(id, nombre, identificacion), lugar:lugar_inscripcion(id, nombre, territorio)',
    )
    .order('id', { ascending: true })

  if (error) throw error

  return (data ?? []).map((perfil) => ({
    id: perfil.id,
    rol: perfil.rol,
    nombre: perfil.persona?.nombre ?? '',
    rut: perfil.persona?.identificacion ?? '',
    lugarId: perfil.lugar_inscripcion,
    lugarNombre: perfil.lugar?.nombre ?? '',
    territorio: perfil.lugar?.territorio ?? '',
  }))
}

async function errorDeFuncion(error) {
  if (error instanceof FunctionsHttpError) {
    let cuerpo = {}
    try {
      cuerpo = await error.context.json()
    } catch {
      cuerpo = {}
    }
    return interpretarErrorUsuario({
      mensajeServidor: typeof cuerpo?.mensaje === 'string' ? cuerpo.mensaje : '',
      status: error.context?.status,
    })
  }

  if (error instanceof FunctionsFetchError || error instanceof FunctionsRelayError) {
    return new ErrorUsuario({
      mensaje:
        'No se pudo conectar con el servicio de usuarios. Revisa tu conexión e inténtalo otra vez.',
      tipo: 'conexion',
    })
  }

  return new ErrorUsuario({
    mensaje: 'No se pudo crear el usuario. Intenta otra vez.',
  })
}

export async function crearUsuario({
  rut,
  email,
  clave,
  nombre,
  rol,
  lugarInscripcionId,
}) {
  if (!lugarInscripcionId) {
    throw new ErrorUsuario({
      mensaje: 'Selecciona un lugar de inscripción.',
      tipo: 'datos',
      campo: 'lugar',
    })
  }

  const { data, error } = await supabase.functions.invoke('gestionar-usuarios', {
    body: {
      action: 'crear_usuario',
      rut,
      email,
      clave,
      nombre,
      rol,
      lugar_inscripcion_id: Number(lugarInscripcionId),
    },
  })

  if (error) throw await errorDeFuncion(error)

  if (data && data.ok === false) {
    throw interpretarErrorUsuario({
      mensajeServidor: typeof data.mensaje === 'string' ? data.mensaje : '',
      status: 200,
    })
  }

  if (!data || data.ok !== true) {
    throw new ErrorUsuario({
      mensaje: 'No se pudo confirmar la creación del usuario. Intenta otra vez.',
    })
  }

  return data
}
