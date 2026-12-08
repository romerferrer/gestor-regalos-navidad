import {
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionsRelayError,
} from '@supabase/supabase-js'
import { supabase } from './cliente'
import {
  ErrorCampania,
  interpretarErrorCampania,
  interpretarErrorCreacionCampania,
} from './errorCampania'

export { ErrorCampania }

// El backend garantiza que sólo exista una campaña activa; este listado es informativo.
export async function listarCampanias() {
  const { data, error } = await supabase
    .from('campania')
    .select('id, nombre, anio, estado, motivo_cancelacion')
    .order('anio', { ascending: false })
    .order('id', { ascending: false })

  if (error) throw error
  return data ?? []
}

export async function crearCampania({ nombre, anio, observaciones = '' }) {
  const nombreLimpio = typeof nombre === 'string' ? nombre.trim() : ''
  const anioNumerico = Number(anio)

  if (!nombreLimpio) {
    throw new ErrorCampania({
      mensaje: 'Escribe el nombre de la campaña.',
      tipo: 'validacion',
      codigo: 'DATOS_INVALIDOS',
    })
  }

  if (!Number.isInteger(anioNumerico) || anioNumerico < 2000 || anioNumerico > 2100) {
    throw new ErrorCampania({
      mensaje: 'El año debe ser un número entre 2000 y 2100.',
      tipo: 'validacion',
      codigo: 'DATOS_INVALIDOS',
    })
  }

  const { data, error } = await supabase
    .from('campania')
    .insert({
      nombre: nombreLimpio,
      anio: anioNumerico,
      observaciones:
        typeof observaciones === 'string' ? observaciones.trim() : '',
    })
    .select('id, nombre, anio, estado, motivo_cancelacion, created_at')
    .single()

  if (error) throw interpretarErrorCreacionCampania(error)

  if (!data) {
    throw new ErrorCampania({
      mensaje: 'No se pudo crear la campaña. Intenta otra vez.',
    })
  }

  return data
}

async function errorDeFuncion(error) {
  if (error instanceof FunctionsHttpError) {
    let cuerpo = {}
    try {
      cuerpo = await error.context.json()
    } catch {
      cuerpo = {}
    }
    return interpretarErrorCampania({
      codigo: typeof cuerpo?.codigo === 'string' ? cuerpo.codigo : null,
      mensajeServidor: typeof cuerpo?.mensaje === 'string' ? cuerpo.mensaje : '',
      status: error.context?.status,
    })
  }

  if (error instanceof FunctionsFetchError || error instanceof FunctionsRelayError) {
    return new ErrorCampania({
      mensaje:
        'No se pudo conectar con el servicio de campañas. Revisa tu conexión e inténtalo otra vez.',
      tipo: 'conexion',
    })
  }

  return new ErrorCampania({
    mensaje: 'No se pudo cambiar el estado de la campaña. Intenta otra vez.',
  })
}

export async function cambiarEstadoCampania({
  campaniaId,
  estadoNuevo,
  estadoEsperado,
  motivo = null,
}) {
  const { data, error } = await supabase.functions.invoke('cambiar-estado-campania', {
    body: {
      p_campania_id: campaniaId,
      p_estado_nuevo: estadoNuevo,
      p_estado_esperado: estadoEsperado,
      p_motivo: motivo,
    },
  })

  if (error) throw await errorDeFuncion(error)

  if (data && data.ok === false) {
    throw interpretarErrorCampania({
      codigo: typeof data.codigo === 'string' ? data.codigo : null,
      mensajeServidor: typeof data.mensaje === 'string' ? data.mensaje : '',
      status: 200,
    })
  }

  if (!data || data.ok !== true) {
    throw new ErrorCampania({
      mensaje: 'No se pudo confirmar el cambio de estado. Intenta otra vez.',
    })
  }

  return data.resultado
}
