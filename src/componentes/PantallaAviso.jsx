import { useSesion } from '../supabase/useSesion'
import Icono from './Icono'

export default function PantallaAviso({ titulo, mensaje }) {
  const { cerrarSesion } = useSesion()

  return (
    <div className="flex min-h-svh items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
          <Icono nombre="candado" className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">{titulo}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{mensaje}</p>
        <button
          type="button"
          onClick={cerrarSesion}
          className="mt-6 w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          Cerrar sesión
        </button>
      </div>
    </div>
  )
}
