-- 002_character_name_not_unique.sql — two brand-new accounts on one server must both be able to
-- create their character (T5b: every new account starts from exactly the same state, including the
-- same default character name).
--
-- The mock has no character-name step at account creation: the client creates the character and the
-- player renames it later in game (work/TASKS_NEXT.md TJ step 2). With UNIQUE (server_id, name) the
-- second new account on a server failed to create a character ("Không tải được nhân vật"), because
-- every account starts with the same default name. Unique display names are a real-game rename rule,
-- not a creation-time one; they belong to the rename handler (no name column uniqueness needed here).
ALTER TABLE characters DROP CONSTRAINT IF EXISTS characters_server_id_name_key;
