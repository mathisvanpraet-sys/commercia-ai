-- Saves a public contact message. Does not delete rows, tables, or accounts.
-- Visitors cannot read the messages. Only this function can insert one.

create or replace function public.submit_contact_message(
  p_name text,
  p_email text,
  p_message text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_name is null or char_length(btrim(p_name)) < 2 or char_length(p_name) > 80 then
    raise exception 'invalid name';
  end if;
  if p_email is null
     or char_length(btrim(p_email)) > 200
     or btrim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'invalid email';
  end if;
  if p_message is null or char_length(btrim(p_message)) < 10 or char_length(p_message) > 1000 then
    raise exception 'invalid message';
  end if;

  insert into public.contact_messages (name, email, message)
  values (btrim(p_name), btrim(p_email), btrim(p_message));
end;
$$;

revoke all on function public.submit_contact_message(text, text, text) from public;
grant execute on function public.submit_contact_message(text, text, text) to anon, authenticated;
