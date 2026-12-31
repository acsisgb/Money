-- El mejor patio · subasta para dos jugadores
-- Las tablas no tienen ninguna política RLS: nadie puede leerlas ni tocarlas
-- directamente. Todo pasa por las funciones de abajo, que aplican las reglas.

create table public.patio_partidas (
  code     text primary key,
  created  timestamptz not null default now(),
  v        integer not null default 1,          -- sube con cada cambio
  fase     text not null default 'espera',      -- espera | puja | decorar | fin
  dinero0  integer not null,                    -- dinero inicial
  nombres  text[] not null,
  llaves   text[] not null,                     -- hash del token de cada jugador
  dinero   integer[] not null,
  lotes    text[] not null,
  idx      integer not null default 0,          -- lote actual (1..n)
  primero  integer not null default 0,
  precio   integer not null default 0,
  lider    integer,                             -- quién va ganando la puja
  turno    integer,
  paso     integer,                             -- quién se plantó sin que hubiera pujas
  limite   timestamptz,                         -- fin del tiempo del turno
  ultimo   jsonb,                               -- resultado del último lote
  objetos  jsonb not null default '[]',
  listo    boolean[] not null default '{false,false}',
  revancha text
);
alter table public.patio_partidas enable row level security;

create table public.patio_votos (
  code    text not null references public.patio_partidas(code) on delete cascade,
  votante text not null,
  voto    integer not null check (voto in (1, 2)),
  primary key (code, votante)
);
alter table public.patio_votos enable row level security;

revoke all on public.patio_partidas, public.patio_votos from anon, authenticated;

-- ---------- piezas internas ----------

create function public.patio_hash(t text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(coalesce(t, ''), 'UTF8')), 'hex')
$$;

create function public.patio_nombre(t text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  t := left(trim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g')), 12);
  if t = '' then raise exception 'Escribe tu nombre'; end if;
  return t;
end $$;

create function public.patio_sortear(n integer) returns text[]
language sql volatile set search_path = '' as $$
  select array_agg(o order by random()) from (
    select unnest(array['cesped', 'piscina']) as o
    union all
    (select o from unnest(array['arbol','palmera','flores','barbacoa','tumbonas','mesa',
      'casita','columpio','cama','porteria','perro','fuente','luces','hamaca','camino',
      'huerto','canasta','gnomo']) as o order by random() limit n - 2)
  ) s
$$;

create function public.patio_codigo() returns text
language plpgsql volatile set search_path = '' as $$
declare c text; letras text := 'ABCDEFGHJKMNPQRSTUVWXYZ';
begin
  loop
    select string_agg(substr(letras, 1 + floor(random() * 23)::int, 1), '') into c
      from generate_series(1, 4);
    exit when not exists (select 1 from public.patio_partidas where code = c);
  end loop;
  return c;
end $$;

create function public.patio_nuevo_lote(p public.patio_partidas) returns public.patio_partidas
language plpgsql set search_path = '' as $$
begin
  p.idx := p.idx + 1; p.precio := 0; p.lider := null; p.paso := null;
  if p.idx > cardinality(p.lotes) or (p.dinero[1] = 0 and p.dinero[2] = 0) then
    p.fase := 'decorar'; p.turno := null; p.limite := now() + interval '120 seconds';
    return p;
  end if;
  p.turno := (p.primero + p.idx) % 2 + 1;
  if p.dinero[p.turno] = 0 then p.paso := p.turno; p.turno := 3 - p.turno; end if;
  -- 4 s de cortesía para ver el resultado anterior
  p.limite := now() + interval '29 seconds';
  return p;
end $$;

create function public.patio_cerrar(p public.patio_partidas, ganador integer) returns public.patio_partidas
language plpgsql set search_path = '' as $$
begin
  p.ultimo := jsonb_build_object('n', p.idx, 'o', p.lotes[p.idx], 'g', ganador, 'e', p.precio);
  if ganador > 0 then
    p.dinero[ganador] := p.dinero[ganador] - p.precio;
    p.objetos := p.objetos || jsonb_build_object('o', p.lotes[p.idx], 'j', ganador, 'e', p.precio);
  end if;
  return public.patio_nuevo_lote(p);
end $$;

create function public.patio_pasar(p public.patio_partidas) returns public.patio_partidas
language plpgsql set search_path = '' as $$
declare otro integer := 3 - p.turno;
begin
  if p.lider is not null then return public.patio_cerrar(p, p.lider); end if;
  if p.paso is null and p.dinero[otro] > 0 then
    p.paso := p.turno; p.turno := otro; p.limite := now() + interval '25 seconds';
    return p;
  end if;
  return public.patio_cerrar(p, 0);
end $$;

create function public.patio_guardar(p public.patio_partidas) returns void
language sql set search_path = '' as $$
  update public.patio_partidas set v = v + 1, fase = p.fase, nombres = p.nombres, llaves = p.llaves,
    dinero = p.dinero, idx = p.idx, precio = p.precio, lider = p.lider, turno = p.turno, paso = p.paso,
    limite = p.limite, ultimo = p.ultimo, objetos = p.objetos, listo = p.listo, revancha = p.revancha
  where code = p.code
$$;

-- Bloquea la sala y comprueba quién llama
create function public.patio_abrir(c text, token text) returns public.patio_partidas
language plpgsql set search_path = '' as $$
declare p public.patio_partidas;
begin
  select * into p from public.patio_partidas where code = upper(c) for update;
  if p.code is null then raise exception 'Esa partida no existe'; end if;
  if not public.patio_hash(token) = any (p.llaves) then raise exception 'No juegas en esta partida'; end if;
  return p;
end $$;

-- ---------- funciones que usa la web ----------

create function public.patio_crear(nombre text, euros integer, n integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c text := public.patio_codigo(); t text := gen_random_uuid()::text;
begin
  if euros not in (20, 50, 100, 200) or n not in (8, 12, 16) then raise exception 'Partida no válida'; end if;
  delete from public.patio_partidas where created < now() - interval '30 days';
  insert into public.patio_partidas (code, dinero0, nombres, llaves, dinero, lotes, primero)
  values (c, euros, array[public.patio_nombre(nombre)], array[public.patio_hash(t)],
          array[euros, euros], public.patio_sortear(n), floor(random() * 2)::int);
  return jsonb_build_object('code', c, 'token', t, 'yo', 1);
end $$;

create function public.patio_unirse(c text, nombre text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.patio_partidas; t text := gen_random_uuid()::text;
begin
  select * into p from public.patio_partidas where code = upper(c) for update;
  if p.code is null then raise exception 'Esa partida no existe'; end if;
  if p.fase <> 'espera' then raise exception 'Esa partida ya está completa'; end if;
  p.nombres[2] := public.patio_nombre(nombre);
  if lower(p.nombres[1]) = lower(p.nombres[2]) then raise exception 'Ese nombre ya está cogido'; end if;
  p.llaves[2] := public.patio_hash(t);
  p.fase := 'puja';
  perform public.patio_guardar(public.patio_nuevo_lote(p));
  return jsonb_build_object('code', p.code, 'token', t, 'yo', 2);
end $$;

-- Devuelve null si no ha cambiado nada desde la versión que ya tiene el móvil
create function public.patio_estado(c text, ver integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.patio_partidas; votos jsonb;
begin
  select * into p from public.patio_partidas where code = upper(c);
  if p.code is null then raise exception 'Esa partida no existe'; end if;

  if p.fase in ('puja', 'decorar') and p.limite < now() - interval '1 second' then
    select * into p from public.patio_partidas where code = upper(c) for update;
    if p.fase in ('puja', 'decorar') and p.limite < now() - interval '1 second' then
      if p.fase = 'puja' then p := public.patio_pasar(p); else p.fase := 'fin'; p.limite := null; end if;
      perform public.patio_guardar(p);
      p.v := p.v + 1;
    end if;
  end if;

  if p.v = ver then return null; end if;
  select jsonb_build_array(count(*) filter (where voto = 1), count(*) filter (where voto = 2))
    into votos from public.patio_votos where code = p.code;
  return jsonb_build_object('code', p.code, 'v', p.v, 'fase', p.fase, 'dinero0', p.dinero0,
    'nombres', to_jsonb(p.nombres), 'dinero', to_jsonb(p.dinero), 'total', cardinality(p.lotes),
    'idx', p.idx, 'lote', case when p.fase = 'puja' then p.lotes[p.idx] end,
    'precio', p.precio, 'lider', p.lider, 'turno', p.turno, 'paso', p.paso,
    'ms', greatest(0, floor(extract(epoch from p.limite - now()) * 1000)),
    'ultimo', p.ultimo, 'objetos', p.objetos, 'listo', to_jsonb(p.listo),
    'votos', votos, 'revancha', p.revancha);
end $$;

create function public.patio_pujar(c text, token text, lote integer, euros integer) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.patio_partidas; yo integer;
begin
  p := public.patio_abrir(c, token);
  yo := array_position(p.llaves, public.patio_hash(token));
  if p.fase <> 'puja' or p.idx <> lote or p.turno <> yo then raise exception 'No es tu turno'; end if;
  if euros is null or euros <= p.precio then raise exception 'Tienes que ofrecer más'; end if;
  if euros > p.dinero[yo] then raise exception 'No te llega el dinero'; end if;
  p.precio := euros; p.lider := yo;
  if p.paso is not null or p.dinero[3 - yo] <= euros then
    p := public.patio_cerrar(p, yo);
  else
    p.turno := 3 - yo; p.limite := now() + interval '25 seconds';
  end if;
  perform public.patio_guardar(p);
end $$;

create function public.patio_plantarse(c text, token text, lote integer) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.patio_partidas; yo integer;
begin
  p := public.patio_abrir(c, token);
  yo := array_position(p.llaves, public.patio_hash(token));
  if p.fase <> 'puja' or p.idx <> lote or p.turno <> yo then raise exception 'No es tu turno'; end if;
  perform public.patio_guardar(public.patio_pasar(p));
end $$;

create function public.patio_colocar(c text, token text, objeto text, x real, z real, r integer) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.patio_partidas; yo integer;
begin
  p := public.patio_abrir(c, token);
  yo := array_position(p.llaves, public.patio_hash(token));
  if p.fase not in ('puja', 'decorar') then raise exception 'El patio ya está terminado'; end if;
  if x is null or z is null or r is null or abs(x) > 6 or abs(z) > 5 then raise exception 'Fuera del patio'; end if;
  select jsonb_agg(case when e->>'o' = objeto and (e->>'j')::int = yo
      then e || jsonb_build_object('x', round(x::numeric, 2), 'z', round(z::numeric, 2), 'r', abs(r) % 4)
      else e end order by k)
    into p.objetos from jsonb_array_elements(p.objetos) with ordinality as t(e, k);
  p.objetos := coalesce(p.objetos, '[]');
  perform public.patio_guardar(p);
end $$;

create function public.patio_listo(c text, token text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.patio_partidas; yo integer;
begin
  p := public.patio_abrir(c, token);
  yo := array_position(p.llaves, public.patio_hash(token));
  if p.fase <> 'decorar' then return; end if;
  p.listo[yo] := true;
  if p.listo[1] and p.listo[2] then p.fase := 'fin'; p.limite := null; end if;
  perform public.patio_guardar(p);
end $$;

create function public.patio_votar(c text, votante text, token text, voto integer) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.patio_partidas;
begin
  select * into p from public.patio_partidas where code = upper(c) for update;
  if p.code is null or p.fase <> 'fin' then raise exception 'Todavía no se puede votar'; end if;
  if public.patio_hash(token) = any (p.llaves) then raise exception 'Los jugadores no votan'; end if;
  if length(coalesce(votante, '')) not between 16 and 64 then raise exception 'Voto no válido'; end if;
  insert into public.patio_votos as t (code, votante, voto) values (p.code, patio_votar.votante, patio_votar.voto)
    on conflict on constraint patio_votos_pkey do update set voto = excluded.voto;
  perform public.patio_guardar(p);
end $$;

-- Sala nueva con los mismos jugadores (conservan su token)
create function public.patio_revancha(c text, token text) returns text
language plpgsql security definer set search_path = '' as $$
declare p public.patio_partidas; q public.patio_partidas; yo integer;
begin
  p := public.patio_abrir(c, token);
  yo := array_position(p.llaves, public.patio_hash(token));
  if p.fase <> 'fin' then raise exception 'La partida no ha terminado'; end if;
  if p.revancha is not null then return p.revancha; end if;
  insert into public.patio_partidas (code, dinero0, nombres, llaves, dinero, lotes, primero, fase)
  values (public.patio_codigo(), p.dinero0, p.nombres, p.llaves, array[p.dinero0, p.dinero0],
          public.patio_sortear(cardinality(p.lotes)), 1 - p.primero, 'puja')
  returning * into q;
  perform public.patio_guardar(public.patio_nuevo_lote(q));
  p.revancha := q.code;
  perform public.patio_guardar(p);
  return q.code;
end $$;

-- ---------- permisos: solo las funciones públicas ----------
revoke execute on function
  public.patio_hash(text), public.patio_nombre(text), public.patio_sortear(integer), public.patio_codigo(),
  public.patio_nuevo_lote(public.patio_partidas), public.patio_cerrar(public.patio_partidas, integer),
  public.patio_pasar(public.patio_partidas), public.patio_guardar(public.patio_partidas),
  public.patio_abrir(text, text)
from public, anon, authenticated;

grant execute on function
  public.patio_crear(text, integer, integer), public.patio_unirse(text, text), public.patio_estado(text, integer),
  public.patio_pujar(text, text, integer, integer), public.patio_plantarse(text, text, integer),
  public.patio_colocar(text, text, text, real, real, integer), public.patio_listo(text, text),
  public.patio_votar(text, text, text, integer), public.patio_revancha(text, text)
to anon;
