import {
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionsRelayError,
} from '@supabase/supabase-js'
import { supabase } from './cliente'
import { ErrorEntrega, interpretarErrorEntrega } from './errorEntrega'

export { ErrorEntrega }

async function errorDeFuncion(error) {
  if (error instanceof FunctionsHttpError) {
    let cuerpo = {}
    try {
      cuerpo = await error.context.json()
    } catch {
      cuerpo = {}
    }
    return interpretarErrorEntrega({
      mensajeServidor: typeof cuerpo?.mensaje === 'string' ? cuerpo.mensaje : '',
      codigo: typeof cuerpo?.codigo === 'string' ? cuerpo.codigo : null,
      status: error.context?.status,
    })
  }

  if (error instanceof FunctionsFetchError || error instanceof FunctionsRelayError) {
    return new ErrorEntrega({
      mensaje:
        'No se pudo conectar con el servicio de entregas. Revisa tu conexión e inténtalo otra vez.',
      tipo: 'conexion',
    })
  }

  return new ErrorEntrega({
    mensaje: 'No se pudo registrar la entrega. Intenta otra vez.',
  })
}

export async function registrarEntrega(datos) {
  const { data, error } = await supabase.functions.invoke(
    'registrar-entrega',
    { body: datos },
  )

  if (error) throw await errorDeFuncion(error)
  if (data && data.ok === false) {
    throw interpretarErrorEntrega({
      mensajeServidor: typeof data.mensaje === 'string' ? data.mensaje : '',
      codigo: typeof data.codigo === 'string' ? data.codigo : null,
      status: 200,
    })
  }
  if (!data || data.ok !== true) {
    throw new ErrorEntrega({
      mensaje: 'No se pudo confirmar la entrega. Intenta otra vez.',
    })
  }

  return data
}
