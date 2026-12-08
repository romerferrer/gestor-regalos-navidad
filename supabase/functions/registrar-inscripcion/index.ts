const supabaseUrl = Deno.env.get('SUPABASE_URL');
if (!supabaseUrl) throw new Error('SUPABASE_URL is required');
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8'
};
function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders
  });
}
Deno.serve(async (req)=>{
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: corsHeaders
    });
  }
  if (req.method !== 'POST') {
    return jsonResponse({
      ok: false,
      mensaje: 'Método no permitido.'
    }, 405);
  }
  const authorization = req.headers.get('Authorization');
  const apiKey = req.headers.get('apikey');
  if (!authorization?.startsWith('Bearer ') || !apiKey) {
    return jsonResponse({
      ok: false,
      mensaje: 'Se requiere una sesión autenticada.'
    }, 401);
  }
  let payload;
  try {
    payload = await req.json();
  } catch  {
    return jsonResponse({
      ok: false,
      mensaje: 'El cuerpo debe contener JSON válido.'
    }, 400);
  }
  try {
    const rpcResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/registrar_inscripcion`, {
      method: 'POST',
      headers: {
        'Authorization': authorization,
        'apikey': apiKey,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        p_payload: payload
      })
    });
    const responseText = await rpcResponse.text();
    let result;
    try {
      result = responseText ? JSON.parse(responseText) : null;
    } catch  {
      result = {
        mensaje: 'La respuesta de la base de datos no es JSON válido.'
      };
    }
    if (!rpcResponse.ok) {
      const dbError = result && typeof result === 'object' ? result : {};
      const code = typeof dbError.code === 'string' ? dbError.code : 'DATABASE_ERROR';
      const message = typeof dbError.message === 'string' ? dbError.message : 'No se pudo registrar la inscripción.';
      const status = code === 'P0001' ? 400 : rpcResponse.status;
      return jsonResponse({
        ok: false,
        codigo: code,
        mensaje: message
      }, status);
    }
    return jsonResponse(result, 200);
  } catch  {
    return jsonResponse({
      ok: false,
      mensaje: 'No se pudo conectar con el servicio de inscripciones.'
    }, 502);
  }
});
