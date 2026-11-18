import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Icono from '../componentes/Icono'
import PantallaCarga from '../componentes/PantallaCarga'
import { useSesion } from '../supabase/useSesion'
import { rutaPorRol } from '../utilidades/rutas'

function mensajeDelError(error) {
  const texto = String(error?.message ?? '').toLowerCase()

  if (texto.includes('invalid login credentials')) {
    return 'El correo o la contraseña son incorrectos.'
  }
  if (texto.includes('email not confirmed')) {
    return 'Tu correo todavía no está confirmado.'
  }
  if (texto.includes('too many requests') || texto.includes('rate limit')) {
    return 'Hubo demasiados intentos. Espera un momento y vuelve a intentarlo.'
  }
  return 'No se pudo iniciar sesión. Revisa tus datos e inténtalo de nuevo.'
}

export default function Login() {
  const navegar = useNavigate()
  const ubicacion = useLocation()
  const {
    usuario,
    rol,
    cargando,
    errorPerfil,
    debeCambiarClave,
    iniciarSesion,
  } = useSesion()

  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [mostrarClave, setMostrarClave] = useState(false)
  const [ingresando, setIngresando] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (cargando || !usuario || errorPerfil) return
    navegar(debeCambiarClave ? '/cambiar-clave' : rutaPorRol(rol), {
      replace: true,
    })
  }, [cargando, usuario, errorPerfil, debeCambiarClave, rol, navegar])

  async function manejarEnvio(evento) {
    evento.preventDefault()
    setError(null)

    if (!correo.trim() || !clave) {
      setError('Ingresa tu correo y tu contraseña.')
      return
    }

    setIngresando(true)
    try {
      const {
        usuario: usuarioSesion,
        perfil: perfilSesion,
        mensajeError,
      } = await iniciarSesion(correo.trim(), clave)

      if (!perfilSesion) {
        setError(
          mensajeError ??
            'Tu usuario no tiene un perfil asignado. Pide ayuda a un administrador.',
        )
        return
      }

      navegar(
        usuarioSesion.app_metadata?.must_change_password
          ? '/cambiar-clave'
          : rutaPorRol(perfilSesion.rol),
        { replace: true },
      )
    } catch (errorIngreso) {
      setError(mensajeDelError(errorIngreso))
    } finally {
      setIngresando(false)
    }
  }

  if (cargando) return <PantallaCarga mensaje="Preparando el acceso…" />

  return (
    <div className="flex min-h-svh items-center justify-center bg-gradient-to-b from-red-50 via-white to-emerald-50 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-red-700 text-white shadow-lg shadow-red-900/20">
            <Icono nombre="arbol" className="h-9 w-9" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
            Regalos de Navidad
          </h1>
          <p className="mt-1 text-sm font-medium text-red-700">San Joaquín</p>
        </div>

        {ubicacion.state?.claveActualizada && (
          <p
            role="status"
            className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            Contraseña actualizada correctamente. Ingresa con tu nueva contraseña.
          </p>
        )}

        <form
          onSubmit={manejarEnvio}
          className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
        >
          <h2 className="text-lg font-bold text-slate-900">Iniciar sesión</h2>
          <p className="mt-1 text-sm text-slate-600">
            Acceso exclusivo para funcionarios municipales y juntas vecinales.
          </p>

          <div className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="correo"
                className="block text-sm font-semibold text-slate-700"
              >
                Correo electrónico
              </label>
              <input
                id="correo"
                type="email"
                autoComplete="username"
                required
                value={correo}
                onChange={(evento) => setCorreo(evento.target.value)}
                placeholder="nombre@correo.cl"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-200"
              />
            </div>

            <div>
              <label
                htmlFor="clave"
                className="block text-sm font-semibold text-slate-700"
              >
                Contraseña
              </label>
              <div className="relative mt-1.5">
                <input
                  id="clave"
                  type={mostrarClave ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={clave}
                  onChange={(evento) => setClave(evento.target.value)}
                  placeholder="Tu contraseña"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 pr-12 text-base text-slate-900 placeholder:text-slate-400 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-200"
                />
                <button
                  type="button"
                  onClick={() => setMostrarClave((visible) => !visible)}
                  aria-label={mostrarClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500 hover:text-slate-800"
                >
                  <Icono nombre="ojo" className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={ingresando}
            className="mt-6 w-full rounded-xl bg-red-700 px-4 py-3.5 text-base font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {ingresando ? 'Ingresando…' : 'Ingresar'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs leading-relaxed text-slate-500">
          Si tienes problemas para ingresar, contacta al encargado de tu junta
          vecinal o al municipio.
        </p>
      </div>
    </div>
  )
}
