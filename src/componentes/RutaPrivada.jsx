import { Navigate } from 'react-router-dom'
import { useSesion } from '../supabase/useSesion'
import { rutaPorRol } from '../utilidades/rutas'
import PantallaAviso from './PantallaAviso'
import PantallaCarga from './PantallaCarga'

export default function RutaPrivada({
  rolesPermitidos,
  permitirCambioClave = false,
  children,
}) {
  const { usuario, perfil, rol, cargando, errorPerfil, debeCambiarClave } =
    useSesion()

  if (cargando || (usuario && !perfil && !errorPerfil)) {
    return <PantallaCarga />
  }
  if (!usuario) return <Navigate to="/login" replace />
  if (errorPerfil) {
    return (
      <PantallaAviso
        titulo="No pudimos identificar tu perfil"
        mensaje={errorPerfil}
      />
    )
  }

  if (permitirCambioClave) {
    if (!debeCambiarClave) return <Navigate to={rutaPorRol(rol)} replace />
  } else if (debeCambiarClave) {
    return <Navigate to="/cambiar-clave" replace />
  }

  if (rolesPermitidos && !rolesPermitidos.includes(rol)) {
    return <Navigate to={rutaPorRol(rol)} replace />
  }

  return children
}
