const supabaseUrl = Deno.env.get('SUPABASE_URL');
if (!supabaseUrl) throw new Error('SUPABASE_URL is required');
const rawSecretKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
if (!rawSecretKeys) throw new Error('SUPABASE_SECRET_KEYS is required');
let secretKeys;
try {
  secretKeys = JSON.parse(rawSecretKeys);
} catch  {
  throw new Error('SUPABASE_SECRET_KEYS must be valid JSON');
}
const secretKey = secretKeys.default;
if (typeof secretKey !== 'string' || !secretKey) {
  throw new Error('The "default" secret key is required in SUPABASE_SECRET_KEYS');
}
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8'
};
function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders
  });
}
async function readJson(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch  {
    return {
      message: 'Respuesta no JSON del servicio.'
    };
  }
}
function errorMessage(value, fallback) {
  if (value && typeof value === 'object') {
    const record = value;
    if (typeof record.message === 'string') return record.message;
    if (typeof record.msg === 'string') return record.msg;
    if (typeof record.error_description === 'string') return record.error_description;
  }
  return fallback;
}
function getRecord(value) {
  return value && typeof value === 'object' ? value : {};
}
function safeStatus(status) {
  if (status === 401 || status === 403 || status === 404 || status === 409 || status === 422) return status;
  return status >= 400 && status < 500 ? status : 502;
}
async function authUserFromToken(accessToken) {
  const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: secretKey,
      Authorization: `Bearer ${accessToken}`
    }
  });
  const data = await readJson(response);
  if (!response.ok) return null;
  const user = getRecord(data);
  if (typeof user.id !== 'string') return null;
  return {
    id: user.id,
    app_metadata: getRecord(user.app_metadata)
  };
}
async function authAdminRequest(path, method, body) {
  const response = await fetch(`${supabaseUrl}/auth/v1/admin/${path}`, {
    method,
    headers: {
      apikey: secretKey,
      'Content-Type': 'application/json'
    },
    ...body === undefined ? {} : {
      body: JSON.stringify(body)
    }
  });
  return {
    response,
    data: await readJson(response)
  };
}
Deno.serve(async (req)=>{
  if (req.method === 'OPTIONS') return new Response('ok', {
    headers: corsHeaders
  });
  if (req.method !== 'POST') return jsonResponse({
    ok: false,
    mensaje: 'Método no permitido.'
  }, 405);
  const authorization = req.headers.get('Authorization');
  const bearerMatch = authorization?.match(/^Bearer\s+(.+)$/i);
  if (!bearerMatch) return jsonResponse({
    ok: false,
    mensaje: 'Se requiere una sesión autenticada.'
  }, 401);
  const caller = await authUserFromToken(bearerMatch[1]);
  if (!caller) return jsonResponse({
    ok: false,
    mensaje: 'La sesión no es válida o expiró.'
  }, 401);
  let payload;
  try {
    payload = await req.json();
  } catch  {
    return jsonResponse({
      ok: false,
      mensaje: 'El cuerpo debe contener JSON válido.'
    }, 400);
  }
  const input = getRecord(payload);
  if (input.action === 'crear_usuario') {
    const rut = typeof input.rut === 'string' ? input.rut.trim() : '';
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input.clave === 'string' ? input.clave : '';
    const nombre = typeof input.nombre === 'string' ? input.nombre.trim() : '';
    const role = typeof input.rol === 'string' ? input.rol.trim() : '';
    const placeId = input.lugar_inscripcion_id;
    if (!rut || !nombre || !email || !password || !role || !Number.isSafeInteger(placeId) || placeId < 1) {
      return jsonResponse({
        ok: false,
        mensaje: 'Faltan datos obligatorios o lugar_inscripcion_id no es válido.'
      }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({
        ok: false,
        mensaje: 'El correo electrónico no tiene un formato válido.'
      }, 400);
    }
    if (password.length < 8) {
      return jsonResponse({
        ok: false,
        mensaje: 'La clave inicial debe tener al menos 8 caracteres.'
      }, 400);
    }
    if (![
      'encargado',
      'admin'
    ].includes(role)) {
      return jsonResponse({
        ok: false,
        mensaje: 'Solo se permite crear roles encargado o admin; no se permite crear super-admin.'
      }, 400);
    }
    // Read the creator's profile under their JWT. The database RPC rechecks this hierarchy before writing.
    const profileUrl = new URL(`${supabaseUrl}/rest/v1/perfil_usuario`);
    profileUrl.searchParams.set('select', 'id,rol');
    profileUrl.searchParams.set('user_id', `eq.${caller.id}`);
    profileUrl.searchParams.set('limit', '2');
    const profileResponse = await fetch(profileUrl, {
      headers: {
        apikey: secretKey,
        Authorization: authorization
      }
    });
    const profilesData = await readJson(profileResponse);
    if (!profileResponse.ok) {
      return jsonResponse({
        ok: false,
        mensaje: 'No se pudo validar el perfil del solicitante.'
      }, safeStatus(profileResponse.status));
    }
    const profiles = Array.isArray(profilesData) ? profilesData.map(getRecord) : [];
    if (profiles.length !== 1) {
      return jsonResponse({
        ok: false,
        mensaje: 'El solicitante debe tener un perfil único.'
      }, 403);
    }
    const creatorRole = profiles[0].rol;
    if (creatorRole === 'admin' && role !== 'encargado') {
      return jsonResponse({
        ok: false,
        mensaje: 'Un admin solo puede crear encargados.'
      }, 403);
    }
    if (creatorRole === 'super-admin' && ![
      'encargado',
      'admin'
    ].includes(role)) {
      return jsonResponse({
        ok: false,
        mensaje: 'Un super-admin puede crear encargados o admins, no super-admins.'
      }, 403);
    }
    if (![
      'admin',
      'super-admin'
    ].includes(String(creatorRole))) {
      return jsonResponse({
        ok: false,
        mensaje: 'Solo un admin o super-admin puede crear usuarios.'
      }, 403);
    }
    const { response: createResponse, data: createdData } = await authAdminRequest('users', 'POST', {
      email,
      password,
      email_confirm: true,
      app_metadata: {
        must_change_password: true
      }
    });
    if (!createResponse.ok) {
      return jsonResponse({
        ok: false,
        mensaje: errorMessage(createdData, 'Auth no pudo crear la cuenta.')
      }, safeStatus(createResponse.status));
    }
    const created = getRecord(createdData);
    const nestedUser = getRecord(created.user);
    const newAuthUserId = typeof created.id === 'string' ? created.id : nestedUser.id;
    if (typeof newAuthUserId !== 'string') {
      return jsonResponse({
        ok: false,
        mensaje: 'Auth creó la cuenta, pero no devolvió su identificador.'
      }, 502);
    }
    const rpcResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/crear_perfil_empleado`, {
      method: 'POST',
      headers: {
        apikey: secretKey,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        p_actor_id: caller.id,
        p_auth_user_id: newAuthUserId,
        p_rut: rut,
        p_nombre: nombre,
        p_rol: role,
        p_lugar_inscripcion_id: placeId
      })
    });
    const rpcData = await readJson(rpcResponse);
    if (!rpcResponse.ok) {
      const { response: deleteResponse } = await authAdminRequest(`users/${encodeURIComponent(newAuthUserId)}`, 'DELETE');
      if (!deleteResponse.ok) console.error('Auth account cleanup failed after profile creation error.');
      const status = rpcResponse.status === 409 || getRecord(rpcData).code === '23505' ? 409 : safeStatus(rpcResponse.status);
      return jsonResponse({
        ok: false,
        mensaje: errorMessage(rpcData, 'No se pudo crear el perfil; se intentó revertir la cuenta Auth.')
      }, status);
    }
    return jsonResponse({
      ok: true,
      mensaje: 'Usuario creado. Debe cambiar la clave después del primer inicio de sesión.',
      user_id: newAuthUserId,
      perfil: rpcData,
      must_change_password: true
    }, 201);
  }
  if (input.action === 'cambiar_clave_inicial') {
    const newPassword = typeof input.clave_nueva === 'string' ? input.clave_nueva : '';
    if (newPassword.length < 8) {
      return jsonResponse({
        ok: false,
        mensaje: 'La nueva clave debe tener al menos 8 caracteres.'
      }, 400);
    }
    const { response: getResponse, data: accountData } = await authAdminRequest(`users/${encodeURIComponent(caller.id)}`, 'GET');
    if (!getResponse.ok) {
      return jsonResponse({
        ok: false,
        mensaje: 'No se pudo validar el estado de la cuenta.'
      }, safeStatus(getResponse.status));
    }
    const account = getRecord(accountData);
    const currentAppMetadata = getRecord(account.app_metadata);
    if (currentAppMetadata.must_change_password !== true) {
      return jsonResponse({
        ok: false,
        mensaje: 'La cuenta no requiere cambio de clave inicial.'
      }, 409);
    }
    const { response: updateResponse, data: updatedData } = await authAdminRequest(`users/${encodeURIComponent(caller.id)}`, 'PUT', {
      password: newPassword,
      app_metadata: {
        ...currentAppMetadata,
        must_change_password: false,
        password_changed_at: new Date().toISOString()
      }
    });
    if (!updateResponse.ok) {
      return jsonResponse({
        ok: false,
        mensaje: errorMessage(updatedData, 'No se pudo actualizar la clave.')
      }, safeStatus(updateResponse.status));
    }
    return jsonResponse({
      ok: true,
      mensaje: 'Clave inicial actualizada. Actualice la sesión para obtener el nuevo estado de la cuenta.',
      must_change_password: false,
      refresh_session: true
    });
  }
  return jsonResponse({
    ok: false,
    mensaje: 'action debe ser crear_usuario o cambiar_clave_inicial.'
  }, 400);
});
