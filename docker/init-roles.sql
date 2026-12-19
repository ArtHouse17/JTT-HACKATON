\getenv app_password DB_PASSWORD
\getenv migration_password MIGRATION_DB_PASSWORD

CREATE ROLE krug_app LOGIN PASSWORD :'app_password';
CREATE ROLE krug_migrator LOGIN PASSWORD :'migration_password';

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO krug_migrator;
GRANT USAGE ON SCHEMA public TO krug_app;
