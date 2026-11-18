import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import PantallaAviso from './componentes/PantallaAviso'
import PantallaCarga from './componentes/PantallaCarga'
import RutaPrivada from './componentes/RutaPrivada'
import CambiarClave from './paginas/CambiarClave'
import Login from './paginas/Login'
import DashboardAdmin from './paginas/dashboard/DashboardAdmin'
import DashboardEncargado from './paginas/dashboard/DashboardEncargado'
import { SesionProvider } from './supabase/sesion'
import { useSesion } from './supabase/useSesion'
import { rutaPorRol } from './utilidades/rutas'

function RedireccionPorRol() {
  const { usuario, rol, cargando, errorPerfil, debeCambiarClave } = useSesion()

  if (cargando) return <PantallaCarga />
  if (!usuario) return <Navigate to="/login" replace />
  if (errorPerfil) {
    return (
      <PantallaAviso
        titulo="No pudimos identificar tu perfil"
        mensaje={errorPerfil}
      />
    )
  }
  if (debeCambiarClave) return <Navigate to="/cambiar-clave" replace />
  return <Navigate to={rutaPorRol(rol)} replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <SesionProvider>
        <Routes>
          <Route path="/login" element={<Login />} />

          <Route
            path="/cambiar-clave"
            element={
              <RutaPrivada permitirCambioClave>
                <CambiarClave />
              </RutaPrivada>
            }
          />

          <Route
            path="/encargado"
            element={
              <RutaPrivada rolesPermitidos={['encargado']}>
                <DashboardEncargado />
              </RutaPrivada>
            }
          />

          <Route
            path="/admin"
            element={
              <RutaPrivada rolesPermitidos={['admin', 'super-admin']}>
                <DashboardAdmin />
              </RutaPrivada>
            }
          />

          <Route path="/" element={<RedireccionPorRol />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </SesionProvider>
    </BrowserRouter>
  )
}
