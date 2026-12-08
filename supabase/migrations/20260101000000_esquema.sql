


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "audit";


ALTER SCHEMA "audit" OWNER TO "postgres";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE TYPE "public"."estado_campania" AS ENUM (
    'INSCRIPCIONES',
    'ENTREGAS',
    'COMPLETADA',
    'CANCELADA'
);


ALTER TYPE "public"."estado_campania" OWNER TO "postgres";


COMMENT ON TYPE "public"."estado_campania" IS 'Estado actual de una campaña. Solo puede haber una campaña sin el estado "COMPLETADA"';



CREATE TYPE "public"."inscripcion_estado" AS ENUM (
    'CONFIRMADA',
    'POR_CONFIRMAR',
    'ENTREGADA',
    'CANCELADA'
);


ALTER TYPE "public"."inscripcion_estado" OWNER TO "postgres";


COMMENT ON TYPE "public"."inscripcion_estado" IS 'Estados posibles de una inscripción';



CREATE TYPE "public"."rango_edad" AS ENUM (
    '0-3',
    '4-7',
    '8-10'
);


ALTER TYPE "public"."rango_edad" OWNER TO "postgres";


COMMENT ON TYPE "public"."rango_edad" IS 'rango de edad para el que está dirigido un regalo';



CREATE TYPE "public"."sexo" AS ENUM (
    'M',
    'F'
);


ALTER TYPE "public"."sexo" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "audit"."bloquear_mutacion"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  RAISE EXCEPTION 'La operación % está prohibida en %.%', TG_OP, TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = '55000';
END;
$$;


ALTER FUNCTION "audit"."bloquear_mutacion"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "audit"."registrar_cambio"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_before jsonb;
  v_after jsonb;
  v_row_id bigint;
  v_actor_id bigint;
  v_actor_role text;
  v_user_id uuid := auth.uid();
  v_hmac_key text;
  v_column text;
  v_value text;
  v_json jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_after := pg_catalog.to_jsonb(NEW);
    v_row_id := NEW.id;
  ELSIF TG_OP = 'UPDATE' THEN
    v_before := pg_catalog.to_jsonb(OLD);
    v_after := pg_catalog.to_jsonb(NEW);
    IF v_before = v_after THEN
      RETURN NEW;
    END IF;
    v_row_id := NEW.id;
  ELSIF TG_OP = 'DELETE' THEN
    v_before := pg_catalog.to_jsonb(OLD);
    v_row_id := OLD.id;
  ELSE
    RAISE EXCEPTION 'Operación de auditoría no admitida: %', TG_OP USING ERRCODE = '22023';
  END IF;

  IF v_user_id IS NOT NULL THEN
    SELECT p.id, p.rol
      INTO v_actor_id, v_actor_role
      FROM public.perfil_usuario AS p
      WHERE p.user_id = v_user_id
      ORDER BY p.id
      LIMIT 1;
    IF NOT FOUND THEN
      v_actor_id := NULL;
      v_actor_role := NULL;
    END IF;
  END IF;

  IF COALESCE(TG_ARGV[0], '') <> '' THEN
    FOREACH v_column IN ARRAY pg_catalog.string_to_array(TG_ARGV[0], ',') LOOP
      IF v_column <> '' THEN
        IF v_before IS NOT NULL THEN
          v_before := v_before - v_column;
        END IF;
        IF v_after IS NOT NULL THEN
          v_after := v_after - v_column;
        END IF;
      END IF;
    END LOOP;
  END IF;

  IF COALESCE(TG_ARGV[1], '') <> '' THEN
    SELECT ds.decrypted_secret
      INTO v_hmac_key
      FROM vault.decrypted_secrets AS ds
      WHERE ds.name = 'audit_hmac_key'
      LIMIT 1;

    IF NOT FOUND OR v_hmac_key IS NULL OR v_hmac_key = '' THEN
      RAISE EXCEPTION 'Falta la clave audit_hmac_key en Supabase Vault; no se registró el cambio.'
        USING ERRCODE = '55000';
    END IF;

    FOREACH v_column IN ARRAY pg_catalog.string_to_array(TG_ARGV[1], ',') LOOP
      IF v_column <> '' THEN
        IF v_before IS NOT NULL AND v_before ? v_column AND v_before -> v_column <> 'null'::jsonb THEN
          v_value := v_before ->> v_column;
          v_before := pg_catalog.jsonb_set(
            v_before,
            ARRAY[v_column],
            pg_catalog.to_jsonb('hmac-sha256:' || pg_catalog.encode(
              extensions.hmac(
                pg_catalog.convert_to(v_value, 'UTF8'),
                pg_catalog.convert_to(v_hmac_key, 'UTF8'),
                'sha256'
              ),
              'hex'
            )),
            false
          );
        END IF;
        IF v_after IS NOT NULL AND v_after ? v_column AND v_after -> v_column <> 'null'::jsonb THEN
          v_value := v_after ->> v_column;
          v_after := pg_catalog.jsonb_set(
            v_after,
            ARRAY[v_column],
            pg_catalog.to_jsonb('hmac-sha256:' || pg_catalog.encode(
              extensions.hmac(
                pg_catalog.convert_to(v_value, 'UTF8'),
                pg_catalog.convert_to(v_hmac_key, 'UTF8'),
                'sha256'
              ),
              'hex'
            )),
            false
          );
        END IF;
      END IF;
    END LOOP;
  END IF;

  INSERT INTO audit.log (
    nombre_tabla, registro_id, accion, datos_antes, datos_despues, usuario_id, usuario_rol
  ) VALUES (
    TG_TABLE_NAME, v_row_id, TG_OP, v_before, v_after, v_actor_id, v_actor_role
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "audit"."registrar_cambio"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cambiar_estado_campania"("p_campania_id" bigint, "p_estado_nuevo" "text", "p_estado_esperado" "text", "p_motivo" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_profile_count bigint;
  v_profile_id bigint;
  v_role text;
  v_user_deleted_at timestamptz;
  v_user_banned_until timestamptz;
  v_user_is_anonymous boolean;
  v_estado_actual public.estado_campania;
  v_estado_nuevo text := upper(btrim(COALESCE(p_estado_nuevo, '')));
  v_estado_esperado text := upper(btrim(COALESCE(p_estado_esperado, '')));
  v_motivo text := NULLIF(btrim(p_motivo), '');
  v_por_confirmar bigint;
  v_combinaciones_regalo bigint;
  v_campania public.campania%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'NO_AUTORIZADO', DETAIL = 'Se requiere una sesión autenticada.';
  END IF;

  SELECT count(*), min(p.id)
    INTO v_profile_count, v_profile_id
    FROM public.perfil_usuario AS p
    WHERE p.user_id = v_user_id;

  IF v_profile_count <> 1 THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'NO_AUTORIZADO', DETAIL = 'El usuario no tiene un perfil único.';
  END IF;

  SELECT p.rol
    INTO v_role
    FROM public.perfil_usuario AS p
    WHERE p.id = v_profile_id
    FOR SHARE;

  SELECT u.deleted_at, u.banned_until, u.is_anonymous
    INTO v_user_deleted_at, v_user_banned_until, v_user_is_anonymous
    FROM auth.users AS u
    WHERE u.id = v_user_id
    FOR SHARE;

  IF NOT FOUND
     OR v_role IS DISTINCT FROM 'super-admin'
     OR v_user_deleted_at IS NOT NULL
     OR (v_user_banned_until IS NOT NULL AND v_user_banned_until > pg_catalog.now())
     OR COALESCE(v_user_is_anonymous, true) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'NO_AUTORIZADO', DETAIL = 'Se requiere un usuario de Auth activo con rol super-admin.';
  END IF;

  IF p_campania_id IS NULL OR p_campania_id < 1 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'CAMPANIA_NO_ENCONTRADA', DETAIL = 'p_campania_id debe ser un entero positivo.';
  END IF;

  SELECT c.*
    INTO v_campania
    FROM public.campania AS c
    WHERE c.id = p_campania_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'CAMPANIA_NO_ENCONTRADA', DETAIL = 'No existe la campaña indicada.';
  END IF;

  v_estado_actual := v_campania.estado;
  IF v_estado_actual::text IS DISTINCT FROM v_estado_esperado THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'ESTADO_DESACTUALIZADO', DETAIL = 'El estado actual de la campaña no coincide con p_estado_esperado.';
  END IF;

  IF v_estado_nuevo NOT IN ('INSCRIPCIONES', 'ENTREGAS', 'COMPLETADA', 'CANCELADA') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'TRANSICION_NO_PERMITIDA', DETAIL = 'p_estado_nuevo no es un estado de campaña válido.';
  END IF;

  IF v_estado_actual = 'INSCRIPCIONES'::public.estado_campania
     AND v_estado_nuevo = 'ENTREGAS' THEN
    SELECT count(*)
      INTO v_por_confirmar
      FROM public.inscripcion AS i
      WHERE i.campania_id = p_campania_id
        AND i.estado = 'POR_CONFIRMAR'::public.inscripcion_estado;

    IF v_por_confirmar > 0 THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'HAY_POR_CONFIRMAR', DETAIL = 'No se puede iniciar ENTREGAS mientras queden inscripciones POR_CONFIRMAR.';
    END IF;

    SELECT count(*)
      INTO v_combinaciones_regalo
      FROM (VALUES
        ('0-3'::public.rango_edad, 'M'::public.sexo),
        ('0-3'::public.rango_edad, 'F'::public.sexo),
        ('4-7'::public.rango_edad, 'M'::public.sexo),
        ('4-7'::public.rango_edad, 'F'::public.sexo),
        ('8-10'::public.rango_edad, 'M'::public.sexo),
        ('8-10'::public.rango_edad, 'F'::public.sexo)
      ) AS esperado(rango_edad, sexo)
      WHERE EXISTS (
        SELECT 1
        FROM public.tipo_regalo AS tr
        WHERE tr.campania = p_campania_id
          AND tr.rango_edad = esperado.rango_edad
          AND tr.sexo_dirigido = esperado.sexo
      );

    IF v_combinaciones_regalo <> 6 THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'REGALOS_INCOMPLETOS', DETAIL = 'La campaña debe tener un tipo de regalo para cada combinación de rango de edad y sexo.';
    END IF;

  ELSIF v_estado_actual = 'ENTREGAS'::public.estado_campania
        AND v_estado_nuevo = 'COMPLETADA' THEN
    NULL;

  ELSIF v_estado_actual IN ('INSCRIPCIONES'::public.estado_campania, 'ENTREGAS'::public.estado_campania)
        AND v_estado_nuevo = 'CANCELADA' THEN
    IF v_motivo IS NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'MOTIVO_REQUERIDO', DETAIL = 'Debe indicar un motivo para cancelar la campaña.';
    END IF;

  ELSE
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'TRANSICION_NO_PERMITIDA', DETAIL = 'La transición solicitada no está permitida; COMPLETADA y CANCELADA son estados terminales.';
  END IF;

  UPDATE public.campania AS c
    SET estado = v_estado_nuevo::public.estado_campania,
        motivo_cancelacion = CASE
          WHEN v_estado_nuevo = 'CANCELADA' THEN v_motivo
          ELSE c.motivo_cancelacion
        END
    WHERE c.id = p_campania_id
    RETURNING c.* INTO v_campania;

  RETURN pg_catalog.jsonb_build_object(
    'ok', true,
    'campania_id', v_campania.id,
    'estado_anterior', v_estado_actual::text,
    'estado_nuevo', v_campania.estado::text,
    'motivo_cancelacion', v_campania.motivo_cancelacion
  );
END;
$$;


ALTER FUNCTION "public"."cambiar_estado_campania"("p_campania_id" bigint, "p_estado_nuevo" "text", "p_estado_esperado" "text", "p_motivo" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."crear_perfil_empleado"("p_actor_id" "uuid", "p_auth_user_id" "uuid", "p_rut" "text", "p_nombre" "text", "p_rol" "text", "p_lugar_inscripcion_id" bigint) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  v_actor_profile_count integer;
  v_actor_role text;
  v_rut text;
  v_rut_body text;
  v_check_digit text;
  v_expected_check_digit text;
  v_factor integer := 2;
  v_sum integer := 0;
  v_i integer;
  v_persona_id bigint;
  v_perfil_id bigint;
begin
  if p_actor_id is null or p_auth_user_id is null then
    raise exception using errcode = 'P0001', message = 'No se pudo identificar al administrador y al nuevo usuario.';
  end if;
  if p_nombre is null or btrim(p_nombre) = '' then
    raise exception using errcode = 'P0001', message = 'El nombre es obligatorio.';
  end if;
  if p_rol not in ('encargado', 'admin') then
    raise exception using errcode = 'P0001', message = 'Solo se permite crear perfiles encargado o admin; no se permite crear otro super-admin.';
  end if;
  if p_lugar_inscripcion_id is null or not exists (
    select 1 from public.lugar_inscripcion li where li.id = p_lugar_inscripcion_id
  ) then
    raise exception using errcode = 'P0001', message = 'El lugar de inscripción indicado no existe.';
  end if;

  select count(*)::integer, min(p.rol)
    into v_actor_profile_count, v_actor_role
  from public.perfil_usuario p
  where p.user_id = p_actor_id;
  if v_actor_profile_count <> 1 then
    raise exception using errcode = 'P0001', message = 'El usuario solicitante no tiene un perfil único.';
  end if;
  if v_actor_role = 'admin' and p_rol <> 'encargado' then
    raise exception using errcode = 'P0001', message = 'Un admin solo puede crear perfiles encargado.';
  elsif v_actor_role = 'super-admin' and p_rol not in ('encargado', 'admin') then
    raise exception using errcode = 'P0001', message = 'Un super-admin solo puede crear perfiles encargado o admin.';
  elsif v_actor_role not in ('admin', 'super-admin') then
    raise exception using errcode = 'P0001', message = 'Solo un admin o super-admin puede crear usuarios.';
  end if;

  v_rut := upper(regexp_replace(btrim(coalesce(p_rut, '')), '[-. ]', '', 'g'));
  if v_rut !~ '^[0-9]{7,8}[0-9K]$' then
    raise exception using errcode = 'P0001', message = 'El RUT no tiene un formato válido.';
  end if;
  v_rut_body := left(v_rut, length(v_rut) - 1);
  v_check_digit := right(v_rut, 1);
  for v_i in reverse length(v_rut_body)..1 loop
    v_sum := v_sum + substr(v_rut_body, v_i, 1)::integer * v_factor;
    v_factor := case when v_factor = 7 then 2 else v_factor + 1 end;
  end loop;
  v_expected_check_digit := case (11 - (v_sum % 11))
    when 11 then '0'
    when 10 then 'K'
    else (11 - (v_sum % 11))::text
  end;
  if v_check_digit <> v_expected_check_digit then
    raise exception using errcode = 'P0001', message = 'El dígito verificador del RUT no es válido.';
  end if;

  -- Serialize duplicate RUT checks; the unique constraint on persona.identificacion is the final safeguard.
  perform pg_advisory_xact_lock(hashtextextended(v_rut, 0));
  if exists (select 1 from public.persona pe where pe.identificacion = v_rut) then
    raise exception using errcode = 'P0001', message = 'Ya existe una persona con ese RUT.';
  end if;
  if exists (select 1 from public.perfil_usuario pu where pu.user_id = p_auth_user_id) then
    raise exception using errcode = 'P0001', message = 'El usuario Auth ya tiene un perfil asociado.';
  end if;

  insert into public.persona (identificacion, nombre)
  values (v_rut, btrim(p_nombre))
  returning id into v_persona_id;

  insert into public.perfil_usuario (user_id, rol, lugar_inscripcion, persona_id)
  values (p_auth_user_id, p_rol, p_lugar_inscripcion_id, v_persona_id)
  returning id into v_perfil_id;

  return jsonb_build_object(
    'ok', true,
    'mensaje', 'Usuario y perfil creados correctamente.',
    'user_id', p_auth_user_id,
    'perfil_usuario_id', v_perfil_id,
    'persona_id', v_persona_id,
    'rol', p_rol,
    'lugar_inscripcion_id', p_lugar_inscripcion_id
  );
end;
$_$;


ALTER FUNCTION "public"."crear_perfil_empleado"("p_actor_id" "uuid", "p_auth_user_id" "uuid", "p_rut" "text", "p_nombre" "text", "p_rol" "text", "p_lugar_inscripcion_id" bigint) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."es_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select exists (
    select 1 from public.perfil_usuario p
    where p.user_id = auth.uid() and p.rol in ('admin', 'super-admin')
  );
$$;


ALTER FUNCTION "public"."es_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."es_super_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select exists (
    select 1 from public.perfil_usuario p
    where p.user_id = auth.uid() and p.rol = 'super-admin'
  );
$$;


ALTER FUNCTION "public"."es_super_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."exportar_auditoria"("p_desde" timestamp with time zone, "p_hasta" timestamp with time zone, "p_tabla" "text" DEFAULT NULL::"text", "p_registro_id" bigint DEFAULT NULL::bigint, "p_usuario_id" bigint DEFAULT NULL::bigint, "p_limit" integer DEFAULT 1000, "p_offset" integer DEFAULT 0) RETURNS TABLE("id" bigint, "fecha" timestamp with time zone, "nombre_tabla" "text", "registro_id" bigint, "accion" "text", "datos_antes" "jsonb", "datos_despues" "jsonb", "usuario_id" bigint, "usuario_rol" "text", "actor_nombre" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_limit integer := COALESCE(p_limit, 1000);
  v_offset integer := COALESCE(p_offset, 0);
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.perfil_usuario AS p
    JOIN auth.users AS u ON u.id = p.user_id
    WHERE p.user_id = auth.uid()
      AND p.rol IN ('admin', 'super-admin')
      AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until <= pg_catalog.now())
      AND NOT u.is_anonymous
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'NO_AUTORIZADO';
  END IF;

  IF p_desde IS NULL OR p_hasta IS NULL OR p_desde > p_hasta THEN
    RAISE EXCEPTION 'La exportación requiere un rango válido en p_desde y p_hasta.' USING ERRCODE = '22023';
  END IF;
  IF v_limit < 1 OR v_limit > 1000 OR v_offset < 0 THEN
    RAISE EXCEPTION 'p_limit debe estar entre 1 y 1000 y p_offset debe ser >= 0.' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT a.id, a.fecha, a.nombre_tabla, a.registro_id, a.accion,
         a.datos_antes, a.datos_despues, a.usuario_id, a.usuario_rol, a.actor_nombre
  FROM public.leer_auditoria(
    p_desde, p_hasta, p_tabla, p_registro_id, p_usuario_id, v_limit, v_offset
  ) AS a;
END;
$$;


ALTER FUNCTION "public"."exportar_auditoria"("p_desde" timestamp with time zone, "p_hasta" timestamp with time zone, "p_tabla" "text", "p_registro_id" bigint, "p_usuario_id" bigint, "p_limit" integer, "p_offset" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."leer_auditoria"("p_desde" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_hasta" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_tabla" "text" DEFAULT NULL::"text", "p_registro_id" bigint DEFAULT NULL::bigint, "p_usuario_id" bigint DEFAULT NULL::bigint, "p_limit" integer DEFAULT 100, "p_offset" integer DEFAULT 0) RETURNS TABLE("id" bigint, "fecha" timestamp with time zone, "nombre_tabla" "text", "registro_id" bigint, "accion" "text", "datos_antes" "jsonb", "datos_despues" "jsonb", "usuario_id" bigint, "usuario_rol" "text", "actor_nombre" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_limit integer := COALESCE(p_limit, 100);
  v_offset integer := COALESCE(p_offset, 0);
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.perfil_usuario AS p
    JOIN auth.users AS u ON u.id = p.user_id
    WHERE p.user_id = auth.uid()
      AND p.rol IN ('admin', 'super-admin')
      AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until <= pg_catalog.now())
      AND NOT u.is_anonymous
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'NO_AUTORIZADO';
  END IF;

  IF p_desde IS NOT NULL AND p_hasta IS NOT NULL AND p_desde > p_hasta THEN
    RAISE EXCEPTION 'p_desde no puede ser posterior a p_hasta.' USING ERRCODE = '22023';
  END IF;
  IF v_limit < 1 OR v_limit > 1000 OR v_offset < 0 THEN
    RAISE EXCEPTION 'p_limit debe estar entre 1 y 1000 y p_offset debe ser >= 0.' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT l.id, l.fecha, l.nombre_tabla, l.registro_id, l.accion,
         l.datos_antes, l.datos_despues, l.usuario_id, l.usuario_rol,
         pe.nombre AS actor_nombre
  FROM audit.log AS l
  LEFT JOIN public.perfil_usuario AS pu ON pu.id = l.usuario_id
  LEFT JOIN public.persona AS pe ON pe.id = pu.persona_id
  WHERE (p_desde IS NULL OR l.fecha >= p_desde)
    AND (p_hasta IS NULL OR l.fecha <= p_hasta)
    AND (NULLIF(pg_catalog.btrim(p_tabla), '') IS NULL OR l.nombre_tabla = pg_catalog.btrim(p_tabla))
    AND (p_registro_id IS NULL OR l.registro_id = p_registro_id)
    AND (p_usuario_id IS NULL OR l.usuario_id = p_usuario_id)
  ORDER BY l.fecha DESC, l.id DESC
  LIMIT v_limit OFFSET v_offset;
END;
$$;


ALTER FUNCTION "public"."leer_auditoria"("p_desde" timestamp with time zone, "p_hasta" timestamp with time zone, "p_tabla" "text", "p_registro_id" bigint, "p_usuario_id" bigint, "p_limit" integer, "p_offset" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."obtener_estadisticas"("p_campania_id" bigint) RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_user_id uuid := auth.uid();
  v_perfil_count integer;
  v_perfil_id bigint;
  v_rol text;
  v_deleted_at timestamptz;
  v_banned_until timestamptz;
  v_anon boolean;
  v_resultado jsonb;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'NO_AUTORIZADO',
      detail = 'Se requiere una sesión autenticada.';
  end if;

  select count(*)::integer, min(p.id)
    into v_perfil_count, v_perfil_id
  from public.perfil_usuario p
  where p.user_id = v_user_id;

  if v_perfil_count <> 1 then
    raise exception using errcode = '42501', message = 'NO_AUTORIZADO',
      detail = 'El usuario no tiene un perfil único.';
  end if;

  select p.rol into v_rol
  from public.perfil_usuario p
  where p.id = v_perfil_id;

  select u.deleted_at, u.banned_until, u.is_anonymous
    into v_deleted_at, v_banned_until, v_anon
  from auth.users u
  where u.id = v_user_id;

  if not found
     or v_rol not in ('admin', 'super-admin')
     or v_deleted_at is not null
     or (v_banned_until is not null and v_banned_until > pg_catalog.now())
     or coalesce(v_anon, true) then
    raise exception using errcode = '42501', message = 'NO_AUTORIZADO',
      detail = 'Se requiere un perfil de administrador activo.';
  end if;

  if p_campania_id is null or p_campania_id < 1 then
    raise exception using errcode = 'P0001', message = 'CAMPANIA_NO_ENCONTRADA',
      detail = 'p_campania_id debe ser un entero positivo.';
  end if;

  if not exists (select 1 from public.campania c where c.id = p_campania_id) then
    raise exception using errcode = 'P0002', message = 'CAMPANIA_NO_ENCONTRADA',
      detail = 'No existe la campaña indicada.';
  end if;

  with insc as (
    select i.id, i.estado, i.lugar_inscripcion_id, b.sexo,
      case
        when b.edad between 0 and 3 then '0-3'::public.rango_edad
        when b.edad between 4 and 7 then '4-7'::public.rango_edad
        else '8-10'::public.rango_edad
      end as rango
    from public.inscripcion i
    join public.beneficiario b on b.id = i.beneficiario_id
    where i.campania_id = p_campania_id
      and i.estado in (
        'CONFIRMADA'::public.inscripcion_estado,
        'ENTREGADA'::public.inscripcion_estado
      )
  ),
  ent as (
    select e.inscripcion_id
    from public.entrega e
    join insc i on i.id = e.inscripcion_id
  ),
  precios as (
    select i.id, i.estado, coalesce(tr.precio, 0) as precio, (tr.id is null) as sin_precio
    from insc i
    left join public.tipo_regalo tr
      on tr.campania = p_campania_id
     and tr.rango_edad = i.rango
     and tr.sexo_dirigido = i.sexo
  ),
  totales as (
    select
      (select count(*) from insc)::integer as vigentes,
      (select count(*) from ent)::integer as entregas,
      (select count(*) from precios where sin_precio)::integer as sin_precio,
      (select count(*) from public.inscripcion i
        where i.campania_id = p_campania_id
          and i.estado = 'POR_CONFIRMAR'::public.inscripcion_estado)::integer as por_confirmar,
      (select count(*) from public.inscripcion i
        where i.campania_id = p_campania_id
          and i.estado = 'CANCELADA'::public.inscripcion_estado)::integer as canceladas
  ),
  historico as (
    select count(*)::integer as campanias, avg(s.vigentes) as promedio
    from (
      select c.id, count(i.id) as vigentes
      from public.campania c
      left join public.inscripcion i
        on i.campania_id = c.id
       and i.estado in (
         'CONFIRMADA'::public.inscripcion_estado,
         'ENTREGADA'::public.inscripcion_estado
       )
      where c.estado = 'COMPLETADA'::public.estado_campania
      group by c.id
    ) s
  )
  select pg_catalog.jsonb_build_object(
    'campania_id', p_campania_id,
    'totales', pg_catalog.jsonb_build_object(
      'vigentes', t.vigentes,
      'entregas', t.entregas,
      'sin_precio', t.sin_precio,
      'por_confirmar', t.por_confirmar,
      'canceladas', t.canceladas
    ),
    'cobertura', pg_catalog.jsonb_build_object(
      'porcentaje', case
        when t.vigentes = 0 then 0::numeric
        else pg_catalog.round(100::numeric * t.entregas / t.vigentes, 1)
      end,
      'entregas', t.entregas,
      'vigentes', t.vigentes
    ),
    'costos', pg_catalog.jsonb_build_object(
      'estimado', (select coalesce(sum(p.precio), 0) from precios p),
      'entregado', (select coalesce(sum(p.precio), 0) from precios p join ent e on e.inscripcion_id = p.id),
      'moneda', 'CLP'
    ),
    'referencia', pg_catalog.jsonb_build_object(
      'campanias', h.campanias,
      'promedio_inscripciones', case
        when h.campanias >= 2 then pg_catalog.round(h.promedio, 0)::bigint
        else null
      end
    ),
    'por_lugar', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'lugar_id', x.lugar_id,
        'nombre', x.nombre,
        'inscripciones', x.inscripciones,
        'entregas', x.entregas
      ) order by x.nombre)
      from (
        select i.lugar_inscripcion_id as lugar_id,
               coalesce(li.nombre, 'Sin lugar') as nombre,
               count(*)::integer as inscripciones,
               count(e.inscripcion_id)::integer as entregas
        from insc i
        left join public.lugar_inscripcion li on li.id = i.lugar_inscripcion_id
        left join ent e on e.inscripcion_id = i.id
        group by i.lugar_inscripcion_id, li.nombre
      ) x
    ), '[]'::jsonb),
    'por_sexo', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'sexo', x.sexo,
        'inscripciones', x.inscripciones,
        'entregas', x.entregas
      ) order by x.sexo)
      from (
        select i.sexo::text as sexo,
               count(*)::integer as inscripciones,
               count(e.inscripcion_id)::integer as entregas
        from insc i
        left join ent e on e.inscripcion_id = i.id
        group by i.sexo
      ) x
    ), '[]'::jsonb),
    'por_rango', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'rango', x.rango,
        'inscripciones', x.inscripciones,
        'entregas', x.entregas
      ) order by case x.rango when '0-3' then 1 when '4-7' then 2 else 3 end)
      from (
        select i.rango::text as rango,
               count(*)::integer as inscripciones,
               count(e.inscripcion_id)::integer as entregas
        from insc i
        left join ent e on e.inscripcion_id = i.id
        group by i.rango
      ) x
    ), '[]'::jsonb)
  ) into v_resultado
  from totales t
  cross join historico h;

  return v_resultado;
end;
$$;


ALTER FUNCTION "public"."obtener_estadisticas"("p_campania_id" bigint) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."registrar_entrega"("p_payload" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  v_user_id uuid;
  v_profile_count integer;
  v_perfil_id bigint;
  v_lugar_usuario bigint;
  v_rol text;
  v_es_admin boolean;
  v_inscripcion_text text;
  v_inscripcion_numeric numeric;
  v_inscripcion_id bigint;
  v_adulto_responsable_id bigint;
  v_campania_id bigint;
  v_estado_inscripcion public.inscripcion_estado;
  v_estado_campania public.estado_campania;
  v_asume_encargado boolean;
  v_lugar_inscripcion bigint;
  v_recibio_encargado boolean;
  v_observaciones text;
  v_ident_escaneada text;
  v_ident_adulto_bd text;
  v_lugar_entrega_text text;
  v_lugar_entrega_id bigint;
  v_entrega_id bigint;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'Se requiere una sesión autenticada.';
  end if;

  select count(*)::integer, min(p.id)
    into v_profile_count, v_perfil_id
  from public.perfil_usuario p
  where p.user_id = v_user_id;
  if v_profile_count <> 1 then
    raise exception using errcode = 'P0001', message = 'El usuario no tiene un perfil de encargado único.';
  end if;

  select p.lugar_inscripcion, p.rol
    into v_lugar_usuario, v_rol
  from public.perfil_usuario p
  where p.id = v_perfil_id;
  v_es_admin := coalesce(v_rol in ('admin', 'super-admin'), false);

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'El cuerpo debe ser un objeto JSON.';
  end if;

  v_inscripcion_text := nullif(btrim(p_payload ->> 'id_inscripcion'), '');
  if v_inscripcion_text is null or v_inscripcion_text !~ '^[0-9]+$' then
    raise exception using errcode = 'P0001', message = 'id_inscripcion debe ser un entero positivo.';
  end if;
  v_inscripcion_numeric := v_inscripcion_text::numeric;
  if v_inscripcion_numeric < 1 or v_inscripcion_numeric > 9223372036854775807 then
    raise exception using errcode = 'P0001', message = 'id_inscripcion está fuera del rango permitido.';
  end if;
  v_inscripcion_id := v_inscripcion_numeric::bigint;

  if coalesce(jsonb_typeof(p_payload -> 'recibio_encargado'), 'null') <> 'boolean' then
    raise exception using errcode = 'P0001', message = 'recibio_encargado debe ser true o false.';
  end if;
  v_recibio_encargado := (p_payload ->> 'recibio_encargado')::boolean;
  v_observaciones := nullif(btrim(p_payload ->> 'observaciones'), '');
  if v_recibio_encargado and v_observaciones is null then
    raise exception using errcode = 'P0001', message = 'Las observaciones son obligatorias cuando recibió el encargado.';
  end if;

  -- The scanned RUN is only required when the responsible adult receives the gift.
  v_ident_escaneada := nullif(btrim(p_payload ->> 'identificacion_adulto'), '');
  if not v_recibio_encargado then
    if v_ident_escaneada is null then
      raise exception using errcode = 'P0001', message = 'Se requiere la identificación del adulto responsable.';
    end if;
    if upper(regexp_replace(v_ident_escaneada, '[[:space:].]', '', 'g')) !~ '^[0-9]{7,8}-[0-9K]$' then
      raise exception using errcode = 'P0001', message = 'La identificación del adulto responsable no es válida.';
    end if;
  end if;

  -- Serialize all delivery attempts for this registration.
  select i.campania_id, i.estado, i.asume_encargado, i.lugar_inscripcion_id, i.adulto_responsable_id
    into v_campania_id, v_estado_inscripcion, v_asume_encargado, v_lugar_inscripcion, v_adulto_responsable_id
  from public.inscripcion i
  where i.id = v_inscripcion_id
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'No existe la inscripción indicada.';
  end if;
  if v_estado_inscripcion <> 'CONFIRMADA'::public.inscripcion_estado then
    raise exception using errcode = 'P0001', message = 'Solo se pueden entregar inscripciones en estado CONFIRMADA.';
  end if;

  -- Hold the campaign row to prevent its state changing during this transaction.
  select c.estado into v_estado_campania
  from public.campania c
  where c.id = v_campania_id
  for share;
  if not found or v_estado_campania <> 'ENTREGAS'::public.estado_campania then
    raise exception using errcode = 'P0001', message = 'La campaña de esta inscripción no está en estado ENTREGAS.';
  end if;

  if exists (
    select 1 from public.entrega e where e.inscripcion_id = v_inscripcion_id
  ) then
    raise exception using errcode = 'P0001', message = 'Esta inscripción ya tiene una entrega registrada.';
  end if;

  -- When the responsible adult receives the gift, the scanned RUN must match
  -- the adult linked to the selected inscription. It is never stored or returned.
  if not v_recibio_encargado then
    select pe.identificacion into v_ident_adulto_bd
    from public.adulto_responsable ar
    join public.persona pe on pe.id = ar.persona_id
    where ar.id = v_adulto_responsable_id;

    if v_ident_adulto_bd is null
       or upper(regexp_replace(v_ident_adulto_bd, '[[:space:].]', '', 'g'))
          <> upper(regexp_replace(v_ident_escaneada, '[[:space:].]', '', 'g')) then
      raise exception using errcode = 'P0001', message = 'La identificación escaneada no corresponde al adulto responsable de la inscripción.';
    end if;
  end if;

  v_lugar_entrega_text := nullif(btrim(p_payload ->> 'lugar_entrega_id'), '');
  if v_es_admin then
    if v_lugar_entrega_text is not null then
      if v_lugar_entrega_text !~ '^[0-9]+$' then
        raise exception using errcode = 'P0001', message = 'lugar_entrega_id debe ser un entero positivo.';
      end if;
      if v_lugar_entrega_text::numeric < 1 or v_lugar_entrega_text::numeric > 9223372036854775807 then
        raise exception using errcode = 'P0001', message = 'lugar_entrega_id está fuera del rango permitido.';
      end if;
      v_lugar_entrega_id := v_lugar_entrega_text::bigint;
      if not exists (
        select 1 from public.lugar_inscripcion li where li.id = v_lugar_entrega_id
      ) then
        raise exception using errcode = 'P0001', message = 'El lugar de entrega indicado no existe.';
      end if;
    else
      v_lugar_entrega_id := v_lugar_usuario;
    end if;
    if v_lugar_entrega_id is null then
      raise exception using errcode = 'P0001', message = 'Indique lugar_entrega_id o asigne un lugar al perfil administrador.';
    end if;
  else
    if v_lugar_entrega_text is not null and v_lugar_entrega_text !~ '^[0-9]+$' then
      raise exception using errcode = 'P0001', message = 'lugar_entrega_id debe ser un entero positivo.';
    end if;
    if v_lugar_inscripcion is null or v_lugar_usuario is distinct from v_lugar_inscripcion then
      raise exception using errcode = 'P0001', message = 'La entrega debe realizarla un encargado del mismo lugar de inscripción.';
    end if;
    if v_lugar_entrega_text is not null and v_lugar_entrega_text::numeric <> v_lugar_usuario then
      raise exception using errcode = 'P0001', message = 'El lugar de entrega debe coincidir con el lugar asignado al encargado.';
    end if;
    v_lugar_entrega_id := v_lugar_usuario;
  end if;

  -- All callers must be authenticated employees with a profile. Such profiles act as encargados;
  -- admin/super-admin also bypass the same-location restriction above.
  insert into public.entrega (
    inscripcion_id, entregado_por, lugar_entrega, recibio_encargado, observaciones
  ) values (
    v_inscripcion_id, v_perfil_id, v_lugar_entrega_id, v_recibio_encargado, v_observaciones
  ) returning id into v_entrega_id;

  update public.inscripcion
  set estado = 'ENTREGADA'::public.inscripcion_estado,
      fecha_hora_entrega = now()
  where id = v_inscripcion_id;

  return jsonb_build_object(
    'ok', true,
    'mensaje', 'Entrega registrada correctamente.',
    'entrega_id', v_entrega_id,
    'inscripcion_id', v_inscripcion_id,
    'estado', 'ENTREGADA',
    'recibio_encargado', v_recibio_encargado,
    'lugar_entrega_id', v_lugar_entrega_id,
    'entregado_por', v_perfil_id
  );
end;
$_$;


ALTER FUNCTION "public"."registrar_entrega"("p_payload" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."registrar_inscripcion"("p_payload" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  v_user_id uuid;
  v_profile_count integer;
  v_encargado_id bigint;
  v_encargado_persona_id bigint;
  v_lugar_id bigint;
  v_encargado_identificacion text;
  v_campaign_count integer;
  v_campaign_id bigint;
  v_beneficiario_json jsonb;
  v_adulto_json jsonb;
  v_ident_beneficiario text;
  v_nombre_beneficiario text;
  v_edad_text text;
  v_edad smallint;
  v_sexo_text text;
  v_sexo public.sexo;
  v_ident_adulto text;
  v_nombre_adulto text;
  v_contacto text;
  v_justificacion text;
  v_asume_encargado boolean;
  v_persona_beneficiario_id bigint;
  v_beneficiario_id bigint;
  v_persona_adulto_id bigint;
  v_adulto_id bigint;
  v_duplicada boolean;
  v_estado public.inscripcion_estado;
  v_inscripcion_id bigint;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'Se requiere una sesión autenticada.';
  end if;

  select count(*)::integer, min(p.id)
    into v_profile_count, v_encargado_id
  from public.perfil_usuario p
  where p.user_id = v_user_id;
  if v_profile_count <> 1 then
    raise exception using errcode = 'P0001', message = 'El usuario no tiene un perfil de encargado único.';
  end if;

  select p.persona_id, p.lugar_inscripcion, pe.identificacion
    into v_encargado_persona_id, v_lugar_id, v_encargado_identificacion
  from public.perfil_usuario p
  join public.persona pe on pe.id = p.persona_id
  where p.id = v_encargado_id;
  if v_lugar_id is null then
    raise exception using errcode = 'P0001', message = 'El perfil del encargado no tiene lugar de inscripción asignado.';
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'El cuerpo debe ser un objeto JSON.';
  end if;
  v_beneficiario_json := p_payload -> 'beneficiario';
  v_adulto_json := p_payload -> 'adulto_responsable';
  if coalesce(jsonb_typeof(v_beneficiario_json), 'null') <> 'object'
     or coalesce(jsonb_typeof(v_adulto_json), 'null') <> 'object' then
    raise exception using errcode = 'P0001', message = 'Se requieren los objetos beneficiario y adulto_responsable.';
  end if;

  v_ident_beneficiario := nullif(btrim(v_beneficiario_json ->> 'identificacion'), '');
  v_nombre_beneficiario := nullif(btrim(v_beneficiario_json ->> 'nombre'), '');
  v_edad_text := nullif(btrim(v_beneficiario_json ->> 'edad'), '');
  v_sexo_text := upper(nullif(btrim(v_beneficiario_json ->> 'sexo'), ''));
  v_ident_adulto := nullif(btrim(v_adulto_json ->> 'identificacion'), '');
  v_nombre_adulto := nullif(btrim(v_adulto_json ->> 'nombre'), '');
  v_contacto := nullif(btrim(v_adulto_json ->> 'contacto'), '');
  v_justificacion := nullif(btrim(p_payload ->> 'justificacion'), '');

  if v_ident_beneficiario is null or v_nombre_beneficiario is null then
    raise exception using errcode = 'P0001', message = 'La identificación y el nombre del beneficiario son obligatorios.';
  end if;
  if v_edad_text is null or v_edad_text !~ '^[0-9]{1,2}$' then
    raise exception using errcode = 'P0001', message = 'La edad debe ser un número entero entre 0 y 10.';
  end if;
  v_edad := v_edad_text::smallint;
  if v_edad < 0 or v_edad > 10 then
    raise exception using errcode = 'P0001', message = 'Solo se permiten beneficiarios de 0 a 10 años.';
  end if;
  if v_sexo_text is null or v_sexo_text not in ('M', 'F') then
    raise exception using errcode = 'P0001', message = 'El sexo debe ser M o F.';
  end if;
  v_sexo := v_sexo_text::public.sexo;
  if v_ident_adulto is null or v_nombre_adulto is null or v_contacto is null then
    raise exception using errcode = 'P0001', message = 'La identificación, el nombre y el contacto del adulto responsable son obligatorios.';
  end if;

  -- Lock active registration campaign rows and enforce the stated single-campaign invariant.
  perform c.id
  from public.campania c
  where c.estado = 'INSCRIPCIONES'::public.estado_campania
  order by c.id
  for share;
  select count(*)::integer, min(c.id)
    into v_campaign_count, v_campaign_id
  from public.campania c
  where c.estado = 'INSCRIPCIONES'::public.estado_campania;
  if v_campaign_count = 0 then
    raise exception using errcode = 'P0001', message = 'No hay una campaña abierta para inscripciones.';
  elsif v_campaign_count > 1 then
    raise exception using errcode = 'P0001', message = 'Hay más de una campaña en estado INSCRIPCIONES; contacte al administrador.';
  end if;

  v_asume_encargado := v_ident_adulto = btrim(v_encargado_identificacion);

  -- Resolve or create the beneficiary person and beneficiary record without overwriting existing data.
  insert into public.persona (identificacion, nombre)
  values (v_ident_beneficiario, v_nombre_beneficiario)
  on conflict (identificacion) do nothing;
  select pe.id into v_persona_beneficiario_id
  from public.persona pe
  where pe.identificacion = v_ident_beneficiario;
  if v_persona_beneficiario_id is null then
    raise exception using errcode = 'P0001', message = 'No se pudo resolver la persona beneficiaria.';
  end if;

  insert into public.beneficiario (persona_id, edad, sexo)
  values (v_persona_beneficiario_id, v_edad, v_sexo)
  on conflict (persona_id) do nothing;
  select b.id into v_beneficiario_id
  from public.beneficiario b
  where b.persona_id = v_persona_beneficiario_id;

  insert into public.persona (identificacion, nombre)
  values (v_ident_adulto, v_nombre_adulto)
  on conflict (identificacion) do nothing;
  select pe.id into v_persona_adulto_id
  from public.persona pe
  where pe.identificacion = v_ident_adulto;
  if v_persona_adulto_id is null then
    raise exception using errcode = 'P0001', message = 'No se pudo resolver la persona adulta responsable.';
  end if;

  insert into public.adulto_responsable (persona_id, contacto)
  values (v_persona_adulto_id, v_contacto)
  on conflict (persona_id) do nothing;
  select a.id into v_adulto_id
  from public.adulto_responsable a
  where a.persona_id = v_persona_adulto_id;

  -- Serialize attempts for this beneficiary and campaign to prevent concurrent duplicate bypass.
  perform pg_advisory_xact_lock(hashtextextended(v_campaign_id::text || ':' || v_beneficiario_id::text, 0));
  select exists (
    select 1
    from public.inscripcion i
    where i.campania_id = v_campaign_id
      and i.beneficiario_id = v_beneficiario_id
      and i.estado <> 'CANCELADA'::public.inscripcion_estado
  ) into v_duplicada;

  if v_duplicada and v_justificacion is null then
    raise exception using errcode = 'P0001', message = 'La inscripción está duplicada en esta campaña; debe proporcionar una justificación.';
  end if;

  if v_duplicada then
    v_estado := 'POR_CONFIRMAR'::public.inscripcion_estado;
  else
    v_estado := 'CONFIRMADA'::public.inscripcion_estado;
  end if;

  insert into public.inscripcion (
    campania_id, beneficiario_id, encargado_id, adulto_responsable_id,
    asume_encargado, estado, observaciones, lugar_inscripcion_id
  ) values (
    v_campaign_id, v_beneficiario_id, v_encargado_id, v_adulto_id,
    v_asume_encargado, v_estado, case when v_duplicada then v_justificacion else null end,
    v_lugar_id
  ) returning id into v_inscripcion_id;

  return jsonb_build_object(
    'ok', true,
    'mensaje', case when v_duplicada
      then 'Inscripción duplicada registrada y enviada por confirmar.'
      else 'Inscripción registrada correctamente.' end,
    'inscripcion_id', v_inscripcion_id,
    'campania_id', v_campaign_id,
    'beneficiario_id', v_beneficiario_id,
    'estado', v_estado::text,
    'duplicada', v_duplicada,
    'asume_encargado', v_asume_encargado,
    'lugar_inscripcion_id', v_lugar_id
  );
end;
$_$;


ALTER FUNCTION "public"."registrar_inscripcion"("p_payload" "jsonb") OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."inscripcion_revision" (
    "id" bigint NOT NULL,
    "inscripcion_id" bigint NOT NULL,
    "admin_id" bigint NOT NULL,
    "resultado" "public"."inscripcion_estado" DEFAULT 'CONFIRMADA'::"public"."inscripcion_estado" NOT NULL,
    "fecha" timestamp with time zone DEFAULT "now"() NOT NULL,
    "motivo" "text"
);


ALTER TABLE "public"."inscripcion_revision" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."resolver_inscripcion"("p_inscripcion_id" bigint, "p_resultado" "text", "p_motivo" "text" DEFAULT NULL::"text") RETURNS "public"."inscripcion_revision"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_auth_user_id uuid := auth.uid();
  v_actor_profile_id bigint;
  v_actor_profile_count bigint;
  v_actor_role text;
  v_resultado public.inscripcion_estado;
  v_current_campaign_count bigint;
  v_current_campaign_id bigint;
  v_campaign public.campania%ROWTYPE;
  v_inscripcion public.inscripcion%ROWTYPE;
  v_revision public.inscripcion_revision%ROWTYPE;
  v_motivo text := NULLIF(btrim(p_motivo), '');
BEGIN
  IF v_auth_user_id IS NULL THEN
    RAISE EXCEPTION 'Se requiere una sesión autenticada.' USING ERRCODE = '28000';
  END IF;

  IF p_inscripcion_id IS NULL OR p_inscripcion_id < 1 THEN
    RAISE EXCEPTION 'inscripcion_id debe ser un entero positivo.' USING ERRCODE = '22023';
  END IF;

  IF upper(btrim(COALESCE(p_resultado, ''))) NOT IN ('CONFIRMADA', 'CANCELADA') THEN
    RAISE EXCEPTION 'resultado debe ser CONFIRMADA o CANCELADA.' USING ERRCODE = '22023';
  END IF;
  v_resultado := upper(btrim(p_resultado))::public.inscripcion_estado;

  IF v_resultado = 'CANCELADA'::public.inscripcion_estado AND v_motivo IS NULL THEN
    RAISE EXCEPTION 'motivo es obligatorio para cancelar una inscripción.' USING ERRCODE = '22023';
  END IF;

  SELECT count(*), min(p.id), min(p.rol)
    INTO v_actor_profile_count, v_actor_profile_id, v_actor_role
    FROM public.perfil_usuario AS p
    WHERE p.user_id = v_auth_user_id;

  IF v_actor_profile_count <> 1 THEN
    RAISE EXCEPTION 'El usuario debe tener exactamente un perfil.' USING ERRCODE = '42501';
  END IF;

  IF v_actor_role NOT IN ('admin', 'super-admin') THEN
    RAISE EXCEPTION 'Solo admin o super-admin puede resolver inscripciones.' USING ERRCODE = '42501';
  END IF;

  SELECT count(*), min(c.id)
    INTO v_current_campaign_count, v_current_campaign_id
    FROM public.campania AS c
    WHERE c.estado NOT IN (
      'COMPLETADA'::public.estado_campania,
      'CANCELADA'::public.estado_campania
    );

  IF v_current_campaign_count <> 1 THEN
    RAISE EXCEPTION 'Debe existir exactamente una campaña no completada ni cancelada para resolver inscripciones.' USING ERRCODE = '55000';
  END IF;

  SELECT c.*
    INTO v_campaign
    FROM public.campania AS c
    WHERE c.id = v_current_campaign_id
    FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No se pudo bloquear la campaña actual.' USING ERRCODE = '55000';
  END IF;

  IF v_campaign.estado <> 'INSCRIPCIONES'::public.estado_campania THEN
    RAISE EXCEPTION 'La campaña actual no está en fase INSCRIPCIONES.' USING ERRCODE = '55000';
  END IF;

  SELECT i.*
    INTO v_inscripcion
    FROM public.inscripcion AS i
    WHERE i.id = p_inscripcion_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No existe la inscripción indicada.' USING ERRCODE = 'P0002';
  END IF;

  IF v_inscripcion.campania_id <> v_campaign.id THEN
    RAISE EXCEPTION 'La inscripción no pertenece a la campaña actual.' USING ERRCODE = '55000';
  END IF;

  IF v_inscripcion.estado <> 'POR_CONFIRMAR'::public.inscripcion_estado THEN
    RAISE EXCEPTION 'Solo se pueden resolver inscripciones con estado POR_CONFIRMAR.' USING ERRCODE = '55000';
  END IF;

  IF v_inscripcion.encargado_id = v_actor_profile_id AND v_actor_role <> 'super-admin' THEN
    RAISE EXCEPTION 'Quien creó la inscripción no puede resolverla, salvo que sea super-admin.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.inscripcion
    SET estado = v_resultado
    WHERE id = p_inscripcion_id;

  INSERT INTO public.inscripcion_revision (inscripcion_id, admin_id, resultado, motivo)
    VALUES (p_inscripcion_id, v_actor_profile_id, v_resultado, v_motivo)
    RETURNING * INTO v_revision;

  RETURN v_revision;
END;
$$;


ALTER FUNCTION "public"."resolver_inscripcion"("p_inscripcion_id" bigint, "p_resultado" "text", "p_motivo" "text") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "audit"."log" (
    "id" bigint NOT NULL,
    "fecha" timestamp with time zone DEFAULT "now"() NOT NULL,
    "nombre_tabla" "text" NOT NULL,
    "registro_id" bigint NOT NULL,
    "accion" "text" NOT NULL,
    "datos_antes" "jsonb",
    "datos_despues" "jsonb",
    "usuario_id" bigint,
    "usuario_rol" "text",
    CONSTRAINT "log_accion_check" CHECK (("accion" = ANY (ARRAY['INSERT'::"text", 'UPDATE'::"text", 'DELETE'::"text"])))
);


ALTER TABLE "audit"."log" OWNER TO "postgres";


ALTER TABLE "audit"."log" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "audit"."log_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."adulto_responsable" (
    "id" bigint NOT NULL,
    "contacto" "text" NOT NULL,
    "persona_id" bigint NOT NULL
);


ALTER TABLE "public"."adulto_responsable" OWNER TO "postgres";


ALTER TABLE "public"."adulto_responsable" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."adulto_responsable_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."beneficiario" (
    "id" bigint NOT NULL,
    "edad" smallint NOT NULL,
    "sexo" "public"."sexo" NOT NULL,
    "persona_id" bigint NOT NULL
);


ALTER TABLE "public"."beneficiario" OWNER TO "postgres";


ALTER TABLE "public"."beneficiario" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."beneficiario_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."campania" (
    "id" bigint NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "nombre" "text" NOT NULL,
    "anio" smallint NOT NULL,
    "observaciones" "text" NOT NULL,
    "estado" "public"."estado_campania" DEFAULT 'INSCRIPCIONES'::"public"."estado_campania" NOT NULL,
    "motivo_cancelacion" "text"
);


ALTER TABLE "public"."campania" OWNER TO "postgres";


COMMENT ON TABLE "public"."campania" IS 'Campaña anual, ciclo completo de inscripciones y entrega de regalos';



ALTER TABLE "public"."campania" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."campania_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."entrega" (
    "id" bigint NOT NULL,
    "fecha" timestamp with time zone DEFAULT "now"() NOT NULL,
    "inscripcion_id" bigint NOT NULL,
    "entregado_por" bigint NOT NULL,
    "lugar_entrega" bigint NOT NULL,
    "recibio_encargado" boolean DEFAULT false NOT NULL,
    "observaciones" "text"
);


ALTER TABLE "public"."entrega" OWNER TO "postgres";


ALTER TABLE "public"."entrega" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."entrega_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."inscripcion" (
    "id" bigint NOT NULL,
    "campania_id" bigint NOT NULL,
    "beneficiario_id" bigint NOT NULL,
    "fecha_inscripcion" timestamp with time zone DEFAULT "now"() NOT NULL,
    "fecha_hora_entrega" timestamp with time zone,
    "encargado_id" bigint NOT NULL,
    "estado" "public"."inscripcion_estado" DEFAULT 'CONFIRMADA'::"public"."inscripcion_estado" NOT NULL,
    "adulto_responsable_id" bigint NOT NULL,
    "asume_encargado" boolean DEFAULT false NOT NULL,
    "observaciones" "text",
    "lugar_inscripcion_id" bigint
);


ALTER TABLE "public"."inscripcion" OWNER TO "postgres";


ALTER TABLE "public"."inscripcion" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."inscripcion_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



ALTER TABLE "public"."inscripcion_revision" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."inscripcion_revision_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."lugar_inscripcion" (
    "id" bigint NOT NULL,
    "nombre" "text" NOT NULL,
    "territorio" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."lugar_inscripcion" OWNER TO "postgres";


ALTER TABLE "public"."lugar_inscripcion" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."junta_vecinal_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."perfil_usuario" (
    "id" bigint NOT NULL,
    "user_id" "uuid" NOT NULL,
    "rol" "text" NOT NULL,
    "lugar_inscripcion" bigint DEFAULT '1'::bigint NOT NULL,
    "persona_id" bigint NOT NULL
);


ALTER TABLE "public"."perfil_usuario" OWNER TO "postgres";


COMMENT ON COLUMN "public"."perfil_usuario"."lugar_inscripcion" IS 'Lugar de inscripción al que pertenece el usuario';



ALTER TABLE "public"."perfil_usuario" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."perfil_usuario_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."persona" (
    "id" bigint NOT NULL,
    "identificacion" "text" NOT NULL,
    "nombre" "text" NOT NULL
);


ALTER TABLE "public"."persona" OWNER TO "postgres";


COMMENT ON COLUMN "public"."persona"."identificacion" IS '[SENSITIVE]';



ALTER TABLE "public"."persona" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."persona_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE OR REPLACE VIEW "public"."persona_nombres" WITH ("security_barrier"='true', "security_invoker"='on') AS
 SELECT "id",
    "nombre"
   FROM "public"."persona";


ALTER VIEW "public"."persona_nombres" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tipo_regalo" (
    "id" bigint NOT NULL,
    "campania" bigint NOT NULL,
    "nombre" "text" NOT NULL,
    "precio" integer NOT NULL,
    "rango_edad" "public"."rango_edad" NOT NULL,
    "sexo_dirigido" "public"."sexo" NOT NULL
);


ALTER TABLE "public"."tipo_regalo" OWNER TO "postgres";


ALTER TABLE "public"."tipo_regalo" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."tipo_juguete_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



ALTER TABLE ONLY "audit"."log"
    ADD CONSTRAINT "log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."adulto_responsable"
    ADD CONSTRAINT "adulto_responsable_persona_id_key" UNIQUE ("persona_id");



ALTER TABLE ONLY "public"."adulto_responsable"
    ADD CONSTRAINT "adulto_responsable_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."beneficiario"
    ADD CONSTRAINT "beneficiario_persona_id_key" UNIQUE ("persona_id");



ALTER TABLE ONLY "public"."beneficiario"
    ADD CONSTRAINT "beneficiario_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."campania"
    ADD CONSTRAINT "campania_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."entrega"
    ADD CONSTRAINT "entrega_inscripcion_id_key" UNIQUE ("inscripcion_id");



ALTER TABLE ONLY "public"."entrega"
    ADD CONSTRAINT "entrega_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."inscripcion"
    ADD CONSTRAINT "inscripcion_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."inscripcion_revision"
    ADD CONSTRAINT "inscripcion_revision_inscripcion_id_key" UNIQUE ("inscripcion_id");



ALTER TABLE ONLY "public"."inscripcion_revision"
    ADD CONSTRAINT "inscripcion_revision_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."lugar_inscripcion"
    ADD CONSTRAINT "junta_vecinal_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."perfil_usuario"
    ADD CONSTRAINT "perfil_usuario_persona_id_key" UNIQUE ("persona_id");



ALTER TABLE ONLY "public"."perfil_usuario"
    ADD CONSTRAINT "perfil_usuario_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."persona"
    ADD CONSTRAINT "persona_identificacion_key" UNIQUE ("identificacion");



ALTER TABLE ONLY "public"."persona"
    ADD CONSTRAINT "persona_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tipo_regalo"
    ADD CONSTRAINT "tipo_juguete_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tipo_regalo"
    ADD CONSTRAINT "tipo_regalo_campania_rango_sexo_key" UNIQUE ("campania", "rango_edad", "sexo_dirigido");



CREATE INDEX "audit_log_fecha_idx" ON "audit"."log" USING "btree" ("fecha");



CREATE INDEX "audit_log_nombre_tabla_registro_id_idx" ON "audit"."log" USING "btree" ("nombre_tabla", "registro_id");



CREATE INDEX "audit_log_usuario_id_idx" ON "audit"."log" USING "btree" ("usuario_id");



CREATE UNIQUE INDEX "campania_una_no_completada_idx" ON "public"."campania" USING "btree" ((true)) WHERE ("estado" <> ALL (ARRAY['COMPLETADA'::"public"."estado_campania", 'CANCELADA'::"public"."estado_campania"]));



CREATE INDEX "inscripcion_campania_beneficiario_idx" ON "public"."inscripcion" USING "btree" ("campania_id", "beneficiario_id");



CREATE OR REPLACE TRIGGER "audit_log_no_truncate" BEFORE TRUNCATE ON "audit"."log" FOR EACH STATEMENT EXECUTE FUNCTION "audit"."bloquear_mutacion"();



CREATE OR REPLACE TRIGGER "audit_log_no_update_delete" BEFORE DELETE OR UPDATE ON "audit"."log" FOR EACH ROW EXECUTE FUNCTION "audit"."bloquear_mutacion"();



CREATE OR REPLACE TRIGGER "audit_adulto_responsable_cambio" AFTER INSERT OR DELETE OR UPDATE ON "public"."adulto_responsable" FOR EACH ROW EXECUTE FUNCTION "audit"."registrar_cambio"('contacto', '');



CREATE OR REPLACE TRIGGER "audit_adulto_responsable_no_truncate" BEFORE TRUNCATE ON "public"."adulto_responsable" FOR EACH STATEMENT EXECUTE FUNCTION "audit"."bloquear_mutacion"();



CREATE OR REPLACE TRIGGER "audit_beneficiario_cambio" AFTER INSERT OR DELETE OR UPDATE ON "public"."beneficiario" FOR EACH ROW EXECUTE FUNCTION "audit"."registrar_cambio"('', '');



CREATE OR REPLACE TRIGGER "audit_beneficiario_no_truncate" BEFORE TRUNCATE ON "public"."beneficiario" FOR EACH STATEMENT EXECUTE FUNCTION "audit"."bloquear_mutacion"();



CREATE OR REPLACE TRIGGER "audit_campania_cambio" AFTER INSERT OR DELETE OR UPDATE ON "public"."campania" FOR EACH ROW EXECUTE FUNCTION "audit"."registrar_cambio"('', '');



CREATE OR REPLACE TRIGGER "audit_campania_no_truncate" BEFORE TRUNCATE ON "public"."campania" FOR EACH STATEMENT EXECUTE FUNCTION "audit"."bloquear_mutacion"();



CREATE OR REPLACE TRIGGER "audit_entrega_cambio" AFTER INSERT OR DELETE OR UPDATE ON "public"."entrega" FOR EACH ROW EXECUTE FUNCTION "audit"."registrar_cambio"('', '');



CREATE OR REPLACE TRIGGER "audit_entrega_no_truncate" BEFORE TRUNCATE ON "public"."entrega" FOR EACH STATEMENT EXECUTE FUNCTION "audit"."bloquear_mutacion"();



CREATE OR REPLACE TRIGGER "audit_inscripcion_cambio" AFTER INSERT OR DELETE OR UPDATE ON "public"."inscripcion" FOR EACH ROW EXECUTE FUNCTION "audit"."registrar_cambio"('', '');



CREATE OR REPLACE TRIGGER "audit_inscripcion_no_truncate" BEFORE TRUNCATE ON "public"."inscripcion" FOR EACH STATEMENT EXECUTE FUNCTION "audit"."bloquear_mutacion"();



CREATE OR REPLACE TRIGGER "audit_inscripcion_revision_cambio" AFTER INSERT OR DELETE OR UPDATE ON "public"."inscripcion_revision" FOR EACH ROW EXECUTE FUNCTION "audit"."registrar_cambio"('', '');



CREATE OR REPLACE TRIGGER "audit_inscripcion_revision_no_truncate" BEFORE TRUNCATE ON "public"."inscripcion_revision" FOR EACH STATEMENT EXECUTE FUNCTION "audit"."bloquear_mutacion"();



CREATE OR REPLACE TRIGGER "audit_lugar_inscripcion_cambio" AFTER INSERT OR DELETE OR UPDATE ON "public"."lugar_inscripcion" FOR EACH ROW EXECUTE FUNCTION "audit"."registrar_cambio"('', '');



CREATE OR REPLACE TRIGGER "audit_lugar_inscripcion_no_truncate" BEFORE TRUNCATE ON "public"."lugar_inscripcion" FOR EACH STATEMENT EXECUTE FUNCTION "audit"."bloquear_mutacion"();



CREATE OR REPLACE TRIGGER "audit_perfil_usuario_cambio" AFTER INSERT OR DELETE OR UPDATE ON "public"."perfil_usuario" FOR EACH ROW EXECUTE FUNCTION "audit"."registrar_cambio"('', '');



CREATE OR REPLACE TRIGGER "audit_perfil_usuario_no_truncate" BEFORE TRUNCATE ON "public"."perfil_usuario" FOR EACH STATEMENT EXECUTE FUNCTION "audit"."bloquear_mutacion"();



CREATE OR REPLACE TRIGGER "audit_persona_cambio" AFTER INSERT OR DELETE OR UPDATE ON "public"."persona" FOR EACH ROW EXECUTE FUNCTION "audit"."registrar_cambio"('nombre', 'identificacion');



CREATE OR REPLACE TRIGGER "audit_persona_no_truncate" BEFORE TRUNCATE ON "public"."persona" FOR EACH STATEMENT EXECUTE FUNCTION "audit"."bloquear_mutacion"();



CREATE OR REPLACE TRIGGER "audit_tipo_regalo_cambio" AFTER INSERT OR DELETE OR UPDATE ON "public"."tipo_regalo" FOR EACH ROW EXECUTE FUNCTION "audit"."registrar_cambio"('', '');



CREATE OR REPLACE TRIGGER "audit_tipo_regalo_no_truncate" BEFORE TRUNCATE ON "public"."tipo_regalo" FOR EACH STATEMENT EXECUTE FUNCTION "audit"."bloquear_mutacion"();



ALTER TABLE ONLY "public"."adulto_responsable"
    ADD CONSTRAINT "adulto_responsable_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "public"."persona"("id") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."beneficiario"
    ADD CONSTRAINT "beneficiario_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "public"."persona"("id") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."entrega"
    ADD CONSTRAINT "entrega_entregado_por_fkey" FOREIGN KEY ("entregado_por") REFERENCES "public"."perfil_usuario"("id") ON UPDATE CASCADE;



ALTER TABLE ONLY "public"."entrega"
    ADD CONSTRAINT "entrega_inscripcion_id_fkey" FOREIGN KEY ("inscripcion_id") REFERENCES "public"."inscripcion"("id") ON UPDATE CASCADE;



ALTER TABLE ONLY "public"."entrega"
    ADD CONSTRAINT "entrega_lugar_entrega_fkey" FOREIGN KEY ("lugar_entrega") REFERENCES "public"."lugar_inscripcion"("id") ON UPDATE CASCADE;



ALTER TABLE ONLY "public"."inscripcion"
    ADD CONSTRAINT "inscripcion_beneficiario_fkey" FOREIGN KEY ("beneficiario_id") REFERENCES "public"."beneficiario"("id") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."inscripcion"
    ADD CONSTRAINT "inscripcion_campania_fkey" FOREIGN KEY ("campania_id") REFERENCES "public"."campania"("id") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."inscripcion"
    ADD CONSTRAINT "inscripcion_encargado_fkey" FOREIGN KEY ("encargado_id") REFERENCES "public"."perfil_usuario"("id") ON UPDATE CASCADE;



ALTER TABLE ONLY "public"."inscripcion"
    ADD CONSTRAINT "inscripcion_lugar_inscripcion_id_fkey" FOREIGN KEY ("lugar_inscripcion_id") REFERENCES "public"."lugar_inscripcion"("id");



ALTER TABLE ONLY "public"."inscripcion_revision"
    ADD CONSTRAINT "inscripcion_revision_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "public"."perfil_usuario"("id") ON UPDATE CASCADE;



ALTER TABLE ONLY "public"."inscripcion_revision"
    ADD CONSTRAINT "inscripcion_revision_inscripcion_id_fkey" FOREIGN KEY ("inscripcion_id") REFERENCES "public"."inscripcion"("id") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."perfil_usuario"
    ADD CONSTRAINT "perfil_usuario_lugar_inscripcion_fkey" FOREIGN KEY ("lugar_inscripcion") REFERENCES "public"."lugar_inscripcion"("id") ON UPDATE CASCADE ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."perfil_usuario"
    ADD CONSTRAINT "perfil_usuario_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "public"."persona"("id") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."perfil_usuario"
    ADD CONSTRAINT "perfil_usuario_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."tipo_regalo"
    ADD CONSTRAINT "tipo_juguete_campania_fkey" FOREIGN KEY ("campania") REFERENCES "public"."campania"("id") ON UPDATE CASCADE;



ALTER TABLE "audit"."log" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "Acceso total para super-admin" ON "public"."lugar_inscripcion" TO "authenticated" USING ("public"."es_super_admin"()) WITH CHECK ("public"."es_super_admin"());



CREATE POLICY "Acceso total para super-admin" ON "public"."perfil_usuario" TO "authenticated" USING ("public"."es_super_admin"()) WITH CHECK ("public"."es_super_admin"());



CREATE POLICY "Consultar entregas según rol" ON "public"."entrega" FOR SELECT TO "authenticated" USING (("public"."es_admin"() OR ("lugar_entrega" = ( SELECT "pu"."lugar_inscripcion"
   FROM "public"."perfil_usuario" "pu"
  WHERE ("pu"."user_id" = "auth"."uid"())
 LIMIT 1))));



CREATE POLICY "Consultar inscripciones según rol" ON "public"."inscripcion" FOR SELECT TO "authenticated" USING (("public"."es_admin"() OR ("lugar_inscripcion_id" = ( SELECT "pu"."lugar_inscripcion"
   FROM "public"."perfil_usuario" "pu"
  WHERE ("pu"."user_id" = "auth"."uid"())
 LIMIT 1))));



CREATE POLICY "Enable access to admins" ON "public"."campania" TO "authenticated" USING ("public"."es_admin"()) WITH CHECK ("public"."es_admin"());



CREATE POLICY "Enable insert for authenticated users only" ON "public"."beneficiario" FOR INSERT TO "authenticated" WITH CHECK (true);



CREATE POLICY "Enable read access for all users" ON "public"."beneficiario" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Enable read access for all users" ON "public"."lugar_inscripcion" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Enable read access for all users" ON "public"."perfil_usuario" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Permitir actualizar niños" ON "public"."beneficiario" FOR UPDATE TO "authenticated" USING (true);



CREATE POLICY "Permitir actualizar tutores" ON "public"."adulto_responsable" FOR UPDATE TO "authenticated" USING (true);



CREATE POLICY "Permitir consultar campaña a usuarios autenticados" ON "public"."campania" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Permitir consultar niños" ON "public"."beneficiario" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Permitir consultar regalos a usuarios autenticados" ON "public"."tipo_regalo" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Permitir consultar tutores" ON "public"."adulto_responsable" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Permitir guardar inscripciones" ON "public"."inscripcion" FOR INSERT TO "authenticated" WITH CHECK (true);



CREATE POLICY "Permitir guardar tutores" ON "public"."adulto_responsable" FOR INSERT TO "authenticated" WITH CHECK (true);



CREATE POLICY "Super-admin puede editar regalos fuera de entregas" ON "public"."tipo_regalo" FOR UPDATE TO "authenticated" USING (("public"."es_super_admin"() AND (EXISTS ( SELECT 1
   FROM "public"."campania" "c"
  WHERE (("c"."id" = "tipo_regalo"."campania") AND ("c"."estado" <> 'ENTREGAS'::"public"."estado_campania")))))) WITH CHECK (("public"."es_super_admin"() AND (EXISTS ( SELECT 1
   FROM "public"."campania" "c"
  WHERE (("c"."id" = "tipo_regalo"."campania") AND ("c"."estado" <> 'ENTREGAS'::"public"."estado_campania"))))));



CREATE POLICY "Super-admin puede quitar regalos fuera de entregas" ON "public"."tipo_regalo" FOR DELETE TO "authenticated" USING (("public"."es_super_admin"() AND (EXISTS ( SELECT 1
   FROM "public"."campania" "c"
  WHERE (("c"."id" = "tipo_regalo"."campania") AND ("c"."estado" <> 'ENTREGAS'::"public"."estado_campania"))))));



CREATE POLICY "Super-admin puede registrar regalos" ON "public"."tipo_regalo" FOR INSERT TO "authenticated" WITH CHECK ("public"."es_super_admin"());



CREATE POLICY "Ver personas solo administradores" ON "public"."persona" FOR SELECT TO "authenticated" USING ("public"."es_admin"());



ALTER TABLE "public"."adulto_responsable" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."beneficiario" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."campania" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."entrega" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."inscripcion" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."inscripcion_revision" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."lugar_inscripcion" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."perfil_usuario" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."persona" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tipo_regalo" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



REVOKE ALL ON FUNCTION "audit"."bloquear_mutacion"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "audit"."registrar_cambio"() FROM PUBLIC;






















































































































































REVOKE ALL ON FUNCTION "public"."cambiar_estado_campania"("p_campania_id" bigint, "p_estado_nuevo" "text", "p_estado_esperado" "text", "p_motivo" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cambiar_estado_campania"("p_campania_id" bigint, "p_estado_nuevo" "text", "p_estado_esperado" "text", "p_motivo" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."cambiar_estado_campania"("p_campania_id" bigint, "p_estado_nuevo" "text", "p_estado_esperado" "text", "p_motivo" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."crear_perfil_empleado"("p_actor_id" "uuid", "p_auth_user_id" "uuid", "p_rut" "text", "p_nombre" "text", "p_rol" "text", "p_lugar_inscripcion_id" bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."crear_perfil_empleado"("p_actor_id" "uuid", "p_auth_user_id" "uuid", "p_rut" "text", "p_nombre" "text", "p_rol" "text", "p_lugar_inscripcion_id" bigint) TO "service_role";



REVOKE ALL ON FUNCTION "public"."es_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."es_admin"() TO "anon";
GRANT ALL ON FUNCTION "public"."es_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."es_admin"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."es_super_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."es_super_admin"() TO "anon";
GRANT ALL ON FUNCTION "public"."es_super_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."es_super_admin"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."exportar_auditoria"("p_desde" timestamp with time zone, "p_hasta" timestamp with time zone, "p_tabla" "text", "p_registro_id" bigint, "p_usuario_id" bigint, "p_limit" integer, "p_offset" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."exportar_auditoria"("p_desde" timestamp with time zone, "p_hasta" timestamp with time zone, "p_tabla" "text", "p_registro_id" bigint, "p_usuario_id" bigint, "p_limit" integer, "p_offset" integer) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."leer_auditoria"("p_desde" timestamp with time zone, "p_hasta" timestamp with time zone, "p_tabla" "text", "p_registro_id" bigint, "p_usuario_id" bigint, "p_limit" integer, "p_offset" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."leer_auditoria"("p_desde" timestamp with time zone, "p_hasta" timestamp with time zone, "p_tabla" "text", "p_registro_id" bigint, "p_usuario_id" bigint, "p_limit" integer, "p_offset" integer) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."obtener_estadisticas"("p_campania_id" bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."obtener_estadisticas"("p_campania_id" bigint) TO "anon";
GRANT ALL ON FUNCTION "public"."obtener_estadisticas"("p_campania_id" bigint) TO "authenticated";
GRANT ALL ON FUNCTION "public"."obtener_estadisticas"("p_campania_id" bigint) TO "service_role";



REVOKE ALL ON FUNCTION "public"."registrar_entrega"("p_payload" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."registrar_entrega"("p_payload" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."registrar_entrega"("p_payload" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."registrar_inscripcion"("p_payload" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."registrar_inscripcion"("p_payload" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."registrar_inscripcion"("p_payload" "jsonb") TO "service_role";



GRANT ALL ON TABLE "public"."inscripcion_revision" TO "anon";
GRANT ALL ON TABLE "public"."inscripcion_revision" TO "authenticated";
GRANT ALL ON TABLE "public"."inscripcion_revision" TO "service_role";



REVOKE ALL ON FUNCTION "public"."resolver_inscripcion"("p_inscripcion_id" bigint, "p_resultado" "text", "p_motivo" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."resolver_inscripcion"("p_inscripcion_id" bigint, "p_resultado" "text", "p_motivo" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."resolver_inscripcion"("p_inscripcion_id" bigint, "p_resultado" "text", "p_motivo" "text") TO "authenticated";


















GRANT ALL ON TABLE "public"."adulto_responsable" TO "anon";
GRANT ALL ON TABLE "public"."adulto_responsable" TO "authenticated";
GRANT ALL ON TABLE "public"."adulto_responsable" TO "service_role";



GRANT ALL ON TABLE "public"."beneficiario" TO "anon";
GRANT ALL ON TABLE "public"."beneficiario" TO "authenticated";
GRANT ALL ON TABLE "public"."beneficiario" TO "service_role";



GRANT SELECT,INSERT,DELETE ON TABLE "public"."campania" TO "anon";
GRANT SELECT,INSERT,DELETE ON TABLE "public"."campania" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."campania" TO "service_role";



GRANT ALL ON TABLE "public"."entrega" TO "anon";
GRANT ALL ON TABLE "public"."entrega" TO "authenticated";
GRANT ALL ON TABLE "public"."entrega" TO "service_role";



GRANT SELECT,USAGE ON SEQUENCE "public"."entrega_id_seq" TO "anon";
GRANT SELECT,USAGE ON SEQUENCE "public"."entrega_id_seq" TO "authenticated";
GRANT SELECT,USAGE ON SEQUENCE "public"."entrega_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."inscripcion" TO "anon";
GRANT ALL ON TABLE "public"."inscripcion" TO "authenticated";
GRANT ALL ON TABLE "public"."inscripcion" TO "service_role";



GRANT SELECT,USAGE ON SEQUENCE "public"."inscripcion_revision_id_seq" TO "anon";
GRANT SELECT,USAGE ON SEQUENCE "public"."inscripcion_revision_id_seq" TO "authenticated";
GRANT SELECT,USAGE ON SEQUENCE "public"."inscripcion_revision_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."lugar_inscripcion" TO "anon";
GRANT ALL ON TABLE "public"."lugar_inscripcion" TO "authenticated";
GRANT ALL ON TABLE "public"."lugar_inscripcion" TO "service_role";



GRANT ALL ON TABLE "public"."perfil_usuario" TO "anon";
GRANT ALL ON TABLE "public"."perfil_usuario" TO "authenticated";
GRANT ALL ON TABLE "public"."perfil_usuario" TO "service_role";



GRANT ALL ON TABLE "public"."persona" TO "anon";
GRANT ALL ON TABLE "public"."persona" TO "authenticated";
GRANT ALL ON TABLE "public"."persona" TO "service_role";



GRANT SELECT,USAGE ON SEQUENCE "public"."persona_id_seq" TO "anon";
GRANT SELECT,USAGE ON SEQUENCE "public"."persona_id_seq" TO "authenticated";
GRANT SELECT,USAGE ON SEQUENCE "public"."persona_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."persona_nombres" TO "anon";
GRANT ALL ON TABLE "public"."persona_nombres" TO "authenticated";
GRANT ALL ON TABLE "public"."persona_nombres" TO "service_role";



GRANT ALL ON TABLE "public"."tipo_regalo" TO "anon";
GRANT ALL ON TABLE "public"."tipo_regalo" TO "authenticated";
GRANT ALL ON TABLE "public"."tipo_regalo" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT SELECT,USAGE ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT SELECT,USAGE ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT SELECT,USAGE ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































