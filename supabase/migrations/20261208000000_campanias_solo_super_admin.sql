-- Las campañas sólo pueden ser creadas por un super-administrador.
-- La política permisiva existente permite a los admin leer las campañas,
-- pero esta política restrictiva impide que puedan insertarlas.
drop policy if exists "Solo super-admin crea campanias" on public.campania;

create policy "Solo super-admin crea campanias"
  on public.campania
  as restrictive
  for insert
  to authenticated
  with check (public.es_super_admin());
