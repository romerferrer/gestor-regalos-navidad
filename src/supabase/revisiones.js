import {
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionsRelayError,
} from '@supabase/supabase-js'
import { supabase } from './cliente'
import { ErrorRevision, interpretarErrorRevision } from './errorRevision'

export { ErrorRevision }

async function errorDeFuncion(error) {
  if (error instanceof FunctionsHttpError) {
    let cuerpo = {}
    try {
      cuerpo = await error.context.json()
    } catch {
      cuerpo = {}
    }
    return interpretarErrorRevision({
      mensajeServidor: typeof cuerpo?.mensaje === 'string' ? cuerpo.mensaje : '',
      codigo: typeof cuerpo?.codigo === 'string' ? cuerpo.codigo : null,
      status: error.context?.status,
    })
  }

  if (error instanceof FunctionsFetchError || error instanceof FunctionsRelayError) {
    return new ErrorRevision({
      mensaje:
        'No se pudo conectar con el servicio de revisiones. Revisa tu conexión e inténtalo otra vez.',
      tipo: 'conexion',
    })
  }

  return new ErrorRevision({
    mensaje: 'No se pudo resolver la inscripción. Intenta otra vez.',
  })
}

export async function resolverInscripcion({ inscripcionId, resultado, motivo = null }) {
  const { data, error } = await supabase.functions.invoke('resolver-inscripcion', {
    body: {
      inscripcion_id: inscripcionId,
      resultado,
      motivo,
    },
  })

  if (error) throw await errorDeFuncion(error)

  if (data && data.ok === false) {
    throw interpretarErrorRevision({
      mensajeServidor: typeof data.mensaje === 'string' ? data.mensaje : '',
      codigo: typeof data.codigo === 'string' ? data.codigo : null,
      status: 200,
    })
  }

  if (!data || data.ok !== true) {
    throw new ErrorRevision({
      mensaje: 'No se pudo confirmar la revisión. Intenta otra vez.',
    })
  }

  return data.revision
}
