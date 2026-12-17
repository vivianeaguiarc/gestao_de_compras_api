-- No máximo 4 usuários comuns ativos (RN-021). Usuários desativados não contam.
-- A trava (advisory lock) faz requisições simultâneas esperarem a anterior
-- terminar, para que a contagem sempre veja o usuário recém-gravado.
CREATE FUNCTION "users_enforce_active_limit"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  active_count integer;
BEGIN
  -- Só interessa quem passa a ser um usuário comum ativo.
  IF NEW.role <> 'USER' OR NOT NEW.is_active THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.role = 'USER' AND OLD.is_active THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('users_active_limit'));

  SELECT count(*) INTO active_count
  FROM "users"
  WHERE "role" = 'USER' AND "is_active" AND "id" <> NEW.id;

  IF active_count >= 4 THEN
    RAISE EXCEPTION 'users_active_limit: no máximo 4 usuários comuns ativos'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "users_enforce_active_limit"
BEFORE INSERT OR UPDATE OF "is_active", "role" ON "users"
FOR EACH ROW EXECUTE FUNCTION "users_enforce_active_limit"();
