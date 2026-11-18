import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from './cliente'
import { ContextoSesion } from './contextoSesion'

// Lee el perfil del usuario y el lugar al que pertenece.
// No se consulta la tabla persona: allí está el RUT y no debe exponerse en pantallas generales.
async function leerPerfil(usuario) {
  const { data: perfil, error } = await supabase
    .from('perfil_usuario')
    .select('id, rol, lugar_inscripcion')
    .eq('user_id', usuario.id)
    .maybeSingle()

  if (error) throw error
  if (!perfil) return null

  let lugar = null
  if (perfil.lugar_inscripcion) {
    const respuestaLugar = await supabase
      .from('lugar_inscripcion')
      .select('id, nombre, territorio')
      .eq('id', perfil.lugar_inscripcion)
      .maybeSingle()
    if (!respuestaLugar.error) lugar = respuestaLugar.data
  }

  return { ...perfil, lugar }
}

export function SesionProvider({ children }) {
  const [usuario, setUsuario] = useState(null)
  const [perfil, setPerfil] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [errorPerfil, setErrorPerfil] = useState(null)

  const sincronizar = useCallback(async (sesion, usuarioForzado = null) => {
    const usuarioActual = usuarioForzado ?? sesion?.user ?? null
    setUsuario(usuarioActual)

    if (!usuarioActual) {
      setPerfil(null)
      setErrorPerfil(null)
      return { usuario: null, perfil: null, mensajeError: null }
    }

    try {
      const perfilEncontrado = await leerPerfil(usuarioActual)
      if (!perfilEncontrado) {
        const mensajeError =
          'Tu usuario no tiene un perfil asignado. Pide a un administrador que te asocie a un lugar de inscripción.'
        setPerfil(null)
        setErrorPerfil(mensajeError)
        return { usuario: usuarioActual, perfil: null, mensajeError }
      }
      setPerfil(perfilEncontrado)
      setErrorPerfil(null)
      return { usuario: usuarioActual, perfil: perfilEncontrado, mensajeError: null }
    } catch {
      const mensajeError =
        'No se pudo cargar tu perfil. Intenta recargando la página.'
      setPerfil(null)
      setErrorPerfil(mensajeError)
      return { usuario: usuarioActual, perfil: null, mensajeError }
    }
  }, [])

  useEffect(() => {
    let activo = true

    async function inicializar() {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!activo) return
      await sincronizar(session)
      setCargando(false)
    }

    inicializar()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_evento, sesion) => {
      if (activo) sincronizar(sesion)
    })

    return () => {
      activo = false
      subscription.unsubscribe()
    }
  }, [sincronizar])

  const iniciarSesion = useCallback(
    async (correo, clave) => {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: correo,
        password: clave,
      })
      if (error) throw error
      const { perfil: perfilCargado, mensajeError } = await sincronizar(
        data.session,
      )
      return { usuario: data.user, perfil: perfilCargado, mensajeError }
    },
    [sincronizar],
  )

  const recargar = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession()
    return sincronizar(session)
  }, [sincronizar])

  // getUser() consulta el servidor de Auth, a diferencia de getSession() que lee
  // la sesión guardada en el navegador. Tras cambiar la clave inicial, el usuario
  // local puede conservar must_change_password en true y el guard de rutas vuelve
  // a mandar al formulario aunque Auth ya haya actualizado el metadata.
  const actualizarSesion = useCallback(async () => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser()
    if (error) throw error

    const {
      data: { session },
    } = await supabase.auth.getSession()
    return sincronizar(session, user)
  }, [sincronizar])

  const cerrarSesion = useCallback(async () => {
    await supabase.auth.signOut()
  }, [])

  const valor = useMemo(
    () => ({
      usuario,
      perfil,
      lugar: perfil?.lugar ?? null,
      rol: perfil?.rol ?? null,
      esAdmin: perfil?.rol === 'admin' || perfil?.rol === 'super-admin',
      esSuperAdmin: perfil?.rol === 'super-admin',
      debeCambiarClave: usuario?.app_metadata?.must_change_password === true,
      cargando,
      errorPerfil,
      iniciarSesion,
      recargar,
      actualizarSesion,
      cerrarSesion,
    }),
    [
      usuario,
      perfil,
      cargando,
      errorPerfil,
      iniciarSesion,
      recargar,
      actualizarSesion,
      cerrarSesion,
    ],
  )

  return (
    <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>
  )
}
