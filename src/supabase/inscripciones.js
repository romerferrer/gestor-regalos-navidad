import {
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionsRelayError,
} from '@supabase/supabase-js'
import { supabase } from './cliente'
import { ErrorInscripcion, interpretarErrorServidor } from './errorInscripcion'

export { ErrorInscripcion }

async function errorDeFuncion(error) {
  if (error instanceof FunctionsHttpError) {
    let cuerpo = {}
    try {
      cuerpo = await error.context.json()
    } catch {
      cuerpo = {}
    }
    return interpretarErrorServidor({
      mensajeServidor: typeof cuerpo?.mensaje === 'string' ? cuerpo.mensaje : '',
      codigo: typeof cuerpo?.codigo === 'string' ? cuerpo.codigo : null,
      status: error.context?.status,
    })
  }

  if (error instanceof FunctionsFetchError || error instanceof FunctionsRelayError) {
    return new ErrorInscripcion({
      mensaje:
        'No se pudo conectar con el servicio de inscripciones. Revisa tu conexión e inténtalo otra vez.',
      tipo: 'conexion',
    })
  }

  return new ErrorInscripcion({
    mensaje: 'No se pudo registrar la inscripción. Intenta otra vez.',
  })
}

export async function registrarInscripcion(datos) {
  const { data, error } = await supabase.functions.invoke(
    'registrar-inscripcion',
    { body: datos },
  )

  if (error) throw await errorDeFuncion(error)
  if (data && data.ok === false) {
    throw interpretarErrorServidor({
      mensajeServidor: typeof data.mensaje === 'string' ? data.mensaje : '',
      codigo: typeof data.codigo === 'string' ? data.codigo : null,
      status: 200,
    })
  }
  if (!data || data.ok !== true) {
    throw new ErrorInscripcion({
      mensaje: 'No se pudo confirmar la inscripción. Intenta otra vez.',
    })
  }

  return data
}
