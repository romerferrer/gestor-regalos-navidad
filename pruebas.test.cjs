// Pruebas de sistema. Corren contra Supabase LOCAL (nunca producción).
// Requiere .env.test con SUPABASE_URL y SUPABASE_ANON_KEY, y estos dos
// usuarios ya creados a mano en Studio local (con rol en perfil_usuario):
const ENCARGADO = 'encargado@prueba.cl';
const ADMIN = 'admin@prueba.cl';
const CLAVE = 'PruebaClave123!';

const { createClient } = require('@supabase/supabase-js');

const URL = 'http://127.0.0.1:54321';
const ANON = 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';

// Inicia sesión y devuelve el cliente y el token (JWT) del usuario
async function login(email) {
  const cliente = createClient(URL, ANON);
  const { data, error } = await cliente.auth.signInWithPassword({ email, password: CLAVE });
  if (error) throw error;
  return { cliente, token: data.session.access_token };
}

// Llama a una edge function.
async function llamar(funcion, body, cliente) {
  const { data, error } = await cliente.functions.invoke(funcion, { body });
  const status = error?.context?.status ?? 200;
  const json = error ? await error.context.json().catch(() => null) : data;
  console.log(`  ENTRADA: ${JSON.stringify(body)}\n  RESPUESTA: HTTP ${status} ${JSON.stringify(json)}`);
  return { status, body: json };
}

// Inscripción con datos únicos para poder repetir la prueba sin duplicados
function inscripcion() {
  const n = Date.now();
  return {
    beneficiario: { identificacion: `B-${n}`, nombre: 'Niño de Prueba', edad: 7, sexo: 'M' },
    adulto_responsable: { identificacion: `A-${n}`, nombre: 'Adulto de Prueba', contacto: '+56912345678' },
  };
}

let encargado, admin;

beforeAll(async () => {
  encargado = await login(ENCARGADO);
  admin = await login(ADMIN);
});

// FUNCIONAL
test('F-01: un encargado puede registrar una inscripción válida', async () => {
  const resp = await llamar('registrar-inscripcion', inscripcion(), encargado.cliente);
  expect([200, 201]).toContain(resp.status);
});

// SEGURIDAD
test('S-01: sin sesión no se puede registrar una inscripción', async () => {
  const resp = await llamar('registrar-inscripcion', inscripcion(), createClient(URL, ANON));
  expect(resp.status).toBe(401);
});

test('S-03: un encargado no puede crear usuarios', async () => {
  const body = {
    action: 'crear_usuario',
    rut: '12.345.678-5',
    email: 'intruso@prueba.cl',
    clave: 'ClaveInicialSegura123!',
    nombre: 'Intruso',
    rol: 'encargado',
    lugar_inscripcion_id: 1,
  };
  const resp = await llamar('gestionar-usuarios', body, encargado.cliente);
  expect(resp.status).toBe(403);
});

test('S-04: un usuario anónimo no puede leer las tablas (RLS)', async () => {
  const anonimo = createClient(URL, ANON);
  for (const tabla of ['inscripcion', 'beneficiario', 'adulto_responsable', 'persona', 'perfil_usuario', 'entrega']) {
    const { data } = await anonimo.from(tabla).select('*');
    console.log(`  ${tabla}: ${data?.length ?? 0} filas visibles`);
    expect(data ?? []).toHaveLength(0);
  }
});

// INTEGRACIÓN: edge function -> base de datos -> auditoría
test('I-01: una inscripción queda registrada en exportar_auditoria', async () => {
  const desde = new Date().toISOString();

  const resp = await llamar('registrar-inscripcion', inscripcion(), encargado.cliente);

  const { data, error } = await admin.cliente.rpc('exportar_auditoria', {
    p_desde: desde,
    p_hasta: new Date(Date.now() + 60000).toISOString(),
  });
  console.log(`  AUDITORÍA desde ${desde}: ${JSON.stringify(data)}`);

  expect(error).toBeNull();
  const fila = data.find((f) => f.nombre_tabla === 'inscripcion');
  expect(fila).toBeDefined();
  expect(fila.usuario_rol).toBe('encargado');
});
