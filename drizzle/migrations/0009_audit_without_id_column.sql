CREATE OR REPLACE FUNCTION public.write_audit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r record;
begin
  if tg_op='DELETE' then r:=old; else r:=new; end if;
  insert into audit_log(school_id,user_id,action,entity,entity_id)
  values (case when tg_table_name='schools' then r.id else (to_jsonb(r)->>'school_id')::uuid end, auth.uid(), lower(tg_op), tg_table_name, coalesce(to_jsonb(r)->>'id', to_jsonb(r)->>'school_id'));
  return r;
end $function$;