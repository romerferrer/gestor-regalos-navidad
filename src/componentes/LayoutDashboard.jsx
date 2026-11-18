import { useState } from 'react'
import { useSesion } from '../supabase/useSesion'
import { etiquetaRol } from '../utilidades/rutas'
import Icono from './Icono'

export default function LayoutDashboard({ titulo, subtitulo, secciones }) {
  const [idActiva, setIdActiva] = useState(secciones[0]?.id)
  const { rol, lugar, usuario, cerrarSesion } = useSesion()
  const activa = secciones.find((seccion) => seccion.id === idActiva) ?? secciones[0]

  return (
    <div className="min-h-svh bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-700 text-white">
              <Icono nombre="arbol" className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">
                Regalos de Navidad
              </p>
              <p className="truncate text-xs text-slate-500">San Joaquín</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="hidden rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 sm:inline">
              {etiquetaRol(rol)}
            </span>
            <button
              type="button"
              onClick={cerrarSesion}
              aria-label="Cerrar sesión"
              className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
            >
              <Icono nombre="salir" className="h-5 w-5" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-6xl gap-6 px-4 pb-28 pt-6 sm:px-6 md:pb-12">
        <aside className="hidden w-60 shrink-0 md:block">
          <nav className="sticky top-24 space-y-1" aria-label="Secciones del panel">
            {secciones.map((seccion) => (
              <button
                key={seccion.id}
                type="button"
                onClick={() => setIdActiva(seccion.id)}
                aria-current={activa.id === seccion.id ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition ${
                  activa.id === seccion.id
                    ? 'bg-red-700 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-white hover:text-slate-900'
                }`}
              >
                <Icono nombre={seccion.icono} className="h-5 w-5 shrink-0" />
                <span>{seccion.etiqueta}</span>
              </button>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 flex-1">
          <div className="mb-6">
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {titulo}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {subtitulo}
              {lugar?.nombre ? ` · ${lugar.nombre}` : ''}
            </p>
          </div>

          {activa?.contenido}
        </main>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden"
        aria-label="Secciones del panel"
      >
        <div className="sin-barra mx-auto flex max-w-6xl gap-1 overflow-x-auto px-2 py-2">
          {secciones.map((seccion) => (
            <button
              key={seccion.id}
              type="button"
              onClick={() => setIdActiva(seccion.id)}
              aria-current={activa.id === seccion.id ? 'page' : undefined}
              className={`flex min-w-[88px] shrink-0 flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition ${
                activa.id === seccion.id
                  ? 'bg-red-50 text-red-800'
                  : 'text-slate-500 hover:bg-slate-50'
              }`}
            >
              <Icono nombre={seccion.icono} className="h-5 w-5" />
              <span className="text-center leading-tight">{seccion.etiqueta}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
