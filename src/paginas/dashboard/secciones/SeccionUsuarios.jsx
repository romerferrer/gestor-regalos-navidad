import { useCallback, useEffect, useMemo, useState } from 'react'
import Icono from '../../../componentes/Icono'
import { listarLugares } from '../../../supabase/lugares'
import {
  crearUsuario,
  ErrorUsuario,
  listarUsuarios,
} from '../../../supabase/usuarios'

const FORMULARIO_VACIO = {
  rut: '',
  email: '',
  clave: '',
  nombre: '',
  rol: 'encargado',
  lugarInscripcionId: '',
}

const ETIQUETA_ROL = {
  encargado: 'Encargado',
  admin: 'Administrador',
  'super-admin': 'Superadministrador',
}

const ORDEN_ROL = { 'super-admin': 0, admin: 1, encargado: 2 }

const CLASE_CAMPO =
  'mt-1 w-full rounded-xl border bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:ring-2 focus:ring-red-100'
const CLASE_PRIMARIO =
  'rounded-xl bg-red-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500'

function claseDeCampo(campoError, campo) {
  return `${CLASE_CAMPO} ${
    campoError === campo ? 'border-red-400' : 'border-slate-200 focus:border-red-400'
  }`
}

function Aviso({ children, tono = 'neutro' }) {
  const clases = {
    neutro: 'border-slate-200 bg-white text-slate-600',
    error: 'border-red-200 bg-red-50 text-red-800',
    exito: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  }
  return (
    <div className={`rounded-2xl border p-4 text-sm ${clases[tono]}`} role="status">
      {children}
    </div>
  )
}

function DistintivoRol({ rol }) {
  const clases = {
    encargado: 'bg-slate-100 text-slate-700',
    admin: 'bg-red-50 text-red-700',
    'super-admin': 'bg-purple-50 text-purple-700',
  }
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
        clases[rol] ?? clases.encargado
      }`}
    >
      {ETIQUETA_ROL[rol] ?? rol}
    </span>
  )
}

export default function SeccionUsuarios() {
  const [usuarios, setUsuarios] = useState([])
  const [lugares, setLugares] = useState([])
  const [cargando, setCargando] = useState(true)
  const [errorCarga, setErrorCarga] = useState(null)
  const [formularioAbierto, setFormularioAbierto] = useState(false)
  const [formulario, setFormulario] = useState(FORMULARIO_VACIO)
  const [campoError, setCampoError] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState(null)
  const [busqueda, setBusqueda] = useState('')

  const recargar = useCallback(async () => {
    const datos = await listarUsuarios()
    setUsuarios(datos)
  }, [])

  useEffect(() => {
    let activo = true
    Promise.all([listarUsuarios(), listarLugares()])
      .then(([listaUsuarios, listaLugares]) => {
        if (!activo) return
        setUsuarios(listaUsuarios)
        setLugares(listaLugares)
        setCargando(false)
      })
      .catch(() => {
        if (!activo) return
        setErrorCarga('No se pudieron cargar los usuarios. Intenta nuevamente.')
        setCargando(false)
      })
    return () => {
      activo = false
    }
  }, [])

  const lugaresAgrupados = useMemo(() => {
    const grupos = new Map()
    for (const lugar of lugares) {
      const territorio = lugar.territorio || 'Sin territorio'
      if (!grupos.has(territorio)) grupos.set(territorio, [])
      grupos.get(territorio).push(lugar)
    }
    return [...grupos.entries()].sort(([a], [b]) =>
      a.localeCompare(b, 'es', { sensitivity: 'base' }),
    )
  }, [lugares])

  const usuariosVisibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase()
    const filtrados = texto
      ? usuarios.filter((usuario) =>
          `${usuario.nombre} ${usuario.rut} ${usuario.lugarNombre}`
            .toLowerCase()
            .includes(texto),
        )
      : usuarios

    return [...filtrados].sort((a, b) => {
      const diferencia = (ORDEN_ROL[a.rol] ?? 9) - (ORDEN_ROL[b.rol] ?? 9)
      if (diferencia !== 0) return diferencia
      return a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
    })
  }, [usuarios, busqueda])

  function actualizarCampo(campo, valor) {
    setFormulario((anterior) => ({ ...anterior, [campo]: valor }))
    setCampoError(null)
  }

  function abrirFormulario() {
    setFormulario(FORMULARIO_VACIO)
    setCampoError(null)
    setAviso(null)
    setFormularioAbierto(true)
  }

  async function guardar(evento) {
    evento.preventDefault()
    if (guardando) return

    setGuardando(true)
    setAviso(null)
    setCampoError(null)

    try {
      const respuesta = await crearUsuario({
        rut: formulario.rut.trim(),
        email: formulario.email.trim(),
        clave: formulario.clave,
        nombre: formulario.nombre.trim(),
        rol: formulario.rol,
        lugarInscripcionId: formulario.lugarInscripcionId,
      })
      let listaDesactualizada = false
      try {
        await recargar()
      } catch {
        listaDesactualizada = true
      }
      setFormularioAbierto(false)
      setFormulario(FORMULARIO_VACIO)
      const mensajeBase =
        respuesta?.mensaje ??
        'Usuario creado. Debe cambiar la clave después del primer inicio de sesión.'
      setAviso({
        tipo: 'exito',
        texto: listaDesactualizada
          ? `${mensajeBase} La lista no se pudo actualizar; vuelve a entrar a la sección para verlo.`
          : mensajeBase,
      })
    } catch (error) {
      const fallo = error instanceof ErrorUsuario ? error : null
      setAviso({
        tipo: 'error',
        texto: fallo?.mensaje ?? 'No se pudo crear el usuario. Intenta otra vez.',
      })
      setCampoError(fallo?.campo ?? null)
    } finally {
      setGuardando(false)
    }
  }

  if (cargando) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        Consultando los usuarios…
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Usuarios del sistema</h2>
            <p className="mt-1 text-xs text-slate-500">
              {usuarios.length} usuario(s) registrado(s).
            </p>
          </div>
          <button
            type="button"
            onClick={abrirFormulario}
            className="rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-800"
          >
            Nuevo usuario
          </button>
        </div>

        {aviso && (
          <div className="mt-4">
            <Aviso tono={aviso.tipo === 'error' ? 'error' : 'exito'}>
              {aviso.texto}
            </Aviso>
          </div>
        )}

        {errorCarga && (
          <div className="mt-4">
            <Aviso tono="error">{errorCarga}</Aviso>
          </div>
        )}

        <div className="relative mt-4">
          <Icono
            nombre="buscar"
            className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
            placeholder="Buscar por nombre, RUT o lugar…"
            className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100"
          />
        </div>
      </section>

      {formularioAbierto && (
        <form
          onSubmit={guardar}
          className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
        >
          <h3 className="text-sm font-bold text-slate-800">Nuevo usuario</h3>

          <div>
            <label htmlFor="usuario-nombre" className="text-xs font-medium text-slate-600">
              Nombre completo
            </label>
            <input
              id="usuario-nombre"
              type="text"
              required
              autoComplete="name"
              value={formulario.nombre}
              onChange={(evento) => actualizarCampo('nombre', evento.target.value)}
              placeholder="Nombre Apellido"
              className={claseDeCampo(campoError, 'nombre')}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="usuario-rut" className="text-xs font-medium text-slate-600">
                RUT
              </label>
              <input
                id="usuario-rut"
                type="text"
                required
                value={formulario.rut}
                onChange={(evento) => actualizarCampo('rut', evento.target.value)}
                placeholder="12.345.678-5"
                className={claseDeCampo(campoError, 'rut')}
              />
            </div>
            <div>
              <label htmlFor="usuario-email" className="text-xs font-medium text-slate-600">
                Correo electrónico
              </label>
              <input
                id="usuario-email"
                type="email"
                required
                autoComplete="email"
                value={formulario.email}
                onChange={(evento) => actualizarCampo('email', evento.target.value)}
                placeholder="empleado@ejemplo.cl"
                className={claseDeCampo(campoError, 'email')}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="usuario-rol" className="text-xs font-medium text-slate-600">
                Rol
              </label>
              <select
                id="usuario-rol"
                value={formulario.rol}
                onChange={(evento) => actualizarCampo('rol', evento.target.value)}
                className={claseDeCampo(campoError, 'rol')}
              >
                <option value="encargado">Encargado</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
            <div>
              <label htmlFor="usuario-lugar" className="text-xs font-medium text-slate-600">
                Lugar de inscripción
              </label>
              <select
                id="usuario-lugar"
                required
                value={formulario.lugarInscripcionId}
                onChange={(evento) => actualizarCampo('lugarInscripcionId', evento.target.value)}
                className={claseDeCampo(campoError, 'lugar')}
              >
                <option value="">Selecciona un lugar</option>
                {lugaresAgrupados.map(([territorio, lugaresDelTerritorio]) => (
                  <optgroup key={territorio} label={territorio}>
                    {lugaresDelTerritorio.map((lugar) => (
                      <option key={lugar.id} value={lugar.id}>
                        {lugar.nombre}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="usuario-clave" className="text-xs font-medium text-slate-600">
              Clave inicial
            </label>
            <input
              id="usuario-clave"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={formulario.clave}
              onChange={(evento) => actualizarCampo('clave', evento.target.value)}
              placeholder="Mínimo 8 caracteres"
              className={claseDeCampo(campoError, 'clave')}
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
              Anota esta clave para entregársela al usuario. Él deberá cambiarla al ingresar.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button type="submit" disabled={guardando} className={CLASE_PRIMARIO}>
              {guardando ? 'Creando…' : 'Crear usuario'}
            </button>
            <button
              type="button"
              onClick={() => setFormularioAbierto(false)}
              disabled={guardando}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {errorCarga ? null : usuariosVisibles.length === 0 ? (
        <Aviso>
          {busqueda.trim()
            ? 'No se encontraron usuarios para esa búsqueda.'
            : 'Todavía no hay usuarios registrados.'}
        </Aviso>
      ) : (
        <section className="space-y-3">
          {usuariosVisibles.map((usuario) => (
            <article
              key={usuario.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {usuario.nombre || 'Sin nombre'}
                  </p>
                  <p className="mt-0.5 text-xs tracking-wide text-slate-500">
                    {usuario.rut || 'Sin RUT'}
                  </p>
                </div>
                <DistintivoRol rol={usuario.rol} />
              </div>
              <div className="mt-3 flex items-start gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                <Icono nombre="lugares" className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                <span>
                  {usuario.lugarNombre || 'Lugar no disponible'}
                  {usuario.territorio && (
                    <span className="text-slate-400"> · {usuario.territorio}</span>
                  )}
                </span>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  )
}
