// Devuelve la página de inicio que le corresponde a cada rol.
export function rutaPorRol(rol) {
  if (rol === 'encargado') return '/encargado'
  if (rol === 'admin' || rol === 'super-admin') return '/admin'
  return '/login'
}

export function etiquetaRol(rol) {
  if (rol === 'encargado') return 'Encargado'
  if (rol === 'admin') return 'Administrador'
  if (rol === 'super-admin') return 'Superadministrador'
  return 'Sin rol asignado'
}
