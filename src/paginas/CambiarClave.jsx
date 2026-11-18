import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icono from '../componentes/Icono'
import { supabase } from '../supabase/cliente'
import { useSesion } from '../supabase/useSesion'
import { rutaPorRol } from '../utilidades/rutas'

async function mensajeDelError(error) {
  if (error?.data?.mensaje) return error.data.mensaje

  const contexto = error?.context
  if (contexto && typeof contexto.json === 'function') {
    try {
      const cuerpo = await contexto.json()
      if (cuerpo?.mensaje) return cuerpo.mensaje
    } catch {
      // La respuesta no era JSON: se usa el mensaje genérico.
    }
  }
  return 'No se pudo actualizar la contraseña. Inténtalo de nuevo.'
}

export default function CambiarClave() {
  const navegar = useNavigate()
  const { actualizarSesion, cerrarSesion } = useSesion()

  const [claveNueva, setClaveNueva] = useState('')
  const [repeticion, setRepeticion] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)

  async function manejarEnvio(evento) {
    evento.preventDefault()
    setError(null)

    if (claveNueva.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.')
      return
    }
    if (claveNueva !== repeticion) {
      setError('Las contraseñas no coinciden.')
      return
    }

    setGuardando(true)
    try {
      const { data, error: errorFuncion } = await supabase.functions.invoke(
        'gestionar-usuarios',
        {
          body: {
            action: 'cambiar_clave_inicial',
            clave_nueva: claveNueva,
          },
        },
      )

      if (errorFuncion) throw errorFuncion
      if (data && data.ok === false) {
        throw { data }
      }

      // El token local todavía trae el metadata anterior. Se renueva y después
      // se consulta el usuario real al servidor de Auth antes de decidir la ruta.
      await supabase.auth.refreshSession()

      let usuarioActualizado = null
      let perfilActualizado = null
      try {
        const sesionActualizada = await actualizarSesion()
        usuarioActualizado = sesionActualizada.usuario
        perfilActualizado = sesionActualizada.perfil
      } catch {
        // Si no se puede confirmar el usuario, se fuerza un nuevo ingreso.
      }

      if (
        !perfilActualizado ||
        usuarioActualizado?.app_metadata?.must_change_password === true
      ) {
        try {
          await cerrarSesion()
        } catch {
          // Igual se envía al login para que ingrese con la clave nueva.
        }
        navegar('/login', { replace: true, state: { claveActualizada: true } })
        return
      }

      navegar(rutaPorRol(perfilActualizado.rol), { replace: true })
    } catch (errorCambio) {
      setError(await mensajeDelError(errorCambio))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
          <Icono nombre="candado" className="h-6 w-6" />
        </div>

        <h1 className="mt-4 text-xl font-bold text-slate-900">
          Cambia tu contraseña
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Es la primera vez que ingresas. Elige una contraseña nueva de al menos
          8 caracteres para continuar.
        </p>

        <form onSubmit={manejarEnvio} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="clave-nueva"
              className="block text-sm font-semibold text-slate-700"
            >
              Contraseña nueva
            </label>
            <input
              id="clave-nueva"
              type="password"
              autoComplete="new-password"
              required
              value={claveNueva}
              onChange={(evento) => setClaveNueva(evento.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 text-base focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-200"
            />
          </div>

          <div>
            <label
              htmlFor="repeticion-clave"
              className="block text-sm font-semibold text-slate-700"
            >
              Repite la contraseña
            </label>
            <input
              id="repeticion-clave"
              type="password"
              autoComplete="new-password"
              required
              value={repeticion}
              onChange={(evento) => setRepeticion(evento.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 text-base focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-200"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={guardando}
            className="w-full rounded-xl bg-red-700 px-4 py-3.5 text-base font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {guardando ? 'Guardando…' : 'Guardar y continuar'}
          </button>
        </form>

        <button
          type="button"
          onClick={cerrarSesion}
          className="mt-4 w-full rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
        >
          Cerrar sesión
        </button>
      </div>
    </div>
  )
}
