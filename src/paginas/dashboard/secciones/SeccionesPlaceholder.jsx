import TarjetaSeccion from '../../../componentes/TarjetaSeccion'
import PantallaCarga from '../../../componentes/PantallaCarga'
import Icono from '../../../componentes/Icono'
import { etiquetaEstado, useCampania } from '../../../supabase/campania'
import { useSesion } from '../../../supabase/useSesion'

export function SeccionInscripcion() {
  const { campania, cargando, error } = useCampania()

  if (cargando) {
    return <PantallaCarga mensaje="Consultando la campaña vigente…" />
  }

  if (error) {
    return (
      <TarjetaSeccion
        icono="inicio"
        titulo="No se pudo consultar la campaña"
        descripcion={error}
      />
    )
  }

  if (!campania) {
    return (
      <TarjetaSeccion
        icono="inicio"
        titulo="Todavía no hay una campaña vigente"
        descripcion="Cuando se cree la campaña anual, aquí aparecerá la acción correspondiente a la fase en curso."
        puntos={[
          'Fase 1: inscripción de niños y niñas.',
          'Fase 2: registro de la entrega de regalos.',
        ]}
      />
    )
  }

  const esInscripcion = campania.estado === 'INSCRIPCIONES'
  const esEntrega = campania.estado === 'ENTREGAS'

  let titulo = `Campaña ${etiquetaEstado(campania.estado).toLowerCase()}`
  let descripcion = 'En este momento no hay acciones disponibles para esta campaña.'
  let puntos = [
    'El superadministrador puede cambiar el estado desde el panel de administración.',
  ]

  if (esInscripcion) {
    titulo = 'Inscripción de regalos'
    descripcion =
      'Escanea el código QR del documento del adulto responsable y completa manualmente los datos del niño o niña.'
    puntos = [
      'Escanear el QR del documento de identidad del adulto responsable.',
      'Ingresar los datos del beneficiario y del adulto responsable.',
      'Revisar los datos antes de guardar la inscripción.',
    ]
  } else if (esEntrega) {
    titulo = 'Registro de entregas'
    descripcion = 'Busca la inscripción y registra la entrega del regalo.'
    puntos = [
      'Buscar al niño o niña por nombre.',
      'Confirmar la entrega y quién la realizó.',
      'La entrega quedará asociada al lugar correspondiente.',
    ]
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-br from-red-700 to-red-900 p-5 text-white shadow-sm">
        <p className="text-xs font-medium text-red-100">
          {campania.nombre || 'Campaña anual'} · {campania.anio}
        </p>
        <p className="mt-1 text-xl font-bold">
          {etiquetaEstado(campania.estado)}
        </p>
      </div>

      <TarjetaSeccion
        icono={esEntrega ? 'revision' : 'inicio'}
        titulo={titulo}
        descripcion={descripcion}
        puntos={puntos}
        nota="Esta sección se conectará más adelante con las funciones de registrar inscripción y registrar entrega."
      />
    </div>
  )
}

export function SeccionRegistros() {
  const { esAdmin, lugar } = useSesion()

  return (
    <div className="space-y-4">
      <TarjetaSeccion
        icono="lista"
        titulo={esAdmin ? 'Inscripciones y entregas' : 'Mis inscripciones'}
        descripcion={
          esAdmin
            ? 'Aquí podrás revisar todos los registros de todos los lugares de inscripción.'
            : `Aquí podrás revisar los registros de ${lugar?.nombre || 'tu lugar de inscripción'}.`
        }
        puntos={[
          'Buscar por nombre del niño o niña.',
          'Filtrar por inscripciones, entregas o estado.',
          'Ver el detalle sin exponer RUT ni datos de contacto.',
        ]}
        nota="El buscador y la lista real se conectarán en la siguiente etapa."
      />

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800">Vista previa</h3>
        <div className="relative mt-3">
          <Icono
            nombre="buscar"
            className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            disabled
            placeholder="Buscar por nombre del niño o niña…"
            className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm text-slate-500"
          />
        </div>

        <ul className="mt-3 divide-y divide-slate-100">
          {[
            ['Camila', '6 años', 'Confirmada'],
            ['Tomás', '8 años', 'Entregada'],
            ['Antonia', '4 años', 'Por revisar'],
          ].map(([nombre, edad, estado]) => (
            <li key={nombre} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-800">{nombre}</p>
                <p className="text-xs text-slate-500">{edad}</p>
              </div>
              <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                {estado}
              </span>
            </li>
          ))}
        </ul>

        <p className="mt-3 text-xs text-slate-400">
          Ejemplo ilustrativo. No se muestran RUT ni información de contacto.
        </p>
      </section>
    </div>
  )
}

export function SeccionEstadisticas() {
  return (
    <TarjetaSeccion
      icono="estadisticas"
      titulo="Estadísticas de la campaña"
      descripcion="Resume el avance de la campaña anual en toda la comuna."
      puntos={[
        'Total de inscripciones y total de entregas.',
        'Inscripciones y entregas por lugar de inscripción.',
        'Inscripciones pendientes de revisión.',
        'Avance agrupado por territorio.',
      ]}
      nota="Los indicadores se armarán con consultas agregadas a la campaña vigente."
    />
  )
}

export function SeccionLugares() {
  return (
    <TarjetaSeccion
      icono="lugares"
      titulo="Lugares de inscripción"
      descripcion="Administra los lugares donde se inscriben y entregan los regalos, agrupados por territorio."
      puntos={[
        'Ver los lugares agrupados por territorio.',
        'Crear, editar y eliminar lugares de inscripción.',
        'Asociar encargados a cada lugar.',
      ]}
      nota="Se conectará con la tabla lugar_inscripcion y sus políticas por rol."
    />
  )
}

export function SeccionInscripcionesPorRevisar() {
  return (
    <TarjetaSeccion
      icono="revision"
      titulo="Inscripciones por revisar"
      descripcion="Revisa las inscripciones pendientes y apruébalas o recházalas con un motivo."
      puntos={[
        'Listar las inscripciones con estado por confirmar.',
        'Aprobar una inscripción.',
        'Rechazar una inscripción indicando el motivo.',
      ]}
      nota="Se conectará con la función resolver_inscripcion y la tabla inscripcion_revision."
    />
  )
}

export function SeccionUsuarios() {
  return (
    <TarjetaSeccion
      icono="usuarios"
      titulo="Gestión de usuarios"
      descripcion="Registra y administra a los encargados y administradores del sistema."
      puntos={[
        'Crear encargados y administradores con su lugar de inscripción.',
        'Desactivar o eliminar cuentas.',
        'Generar la contraseña inicial que debe cambiar el usuario.',
      ]}
      nota="Sección exclusiva de superadministradores. Se conectará con la función gestionar-usuarios."
    />
  )
}

export function SeccionAuditoria() {
  return (
    <TarjetaSeccion
      icono="auditoria"
      titulo="Auditoría"
      descripcion="Consulta el historial de cambios registrados en el sistema."
      puntos={[
        'Filtrar por fecha, tabla, registro o usuario.',
        'Ver la acción realizada y los datos antes y después.',
        'Identificar quién realizó cada cambio.',
      ]}
      nota="Sección exclusiva de superadministradores. Se conectará con la función leer_auditoria."
    />
  )
}
