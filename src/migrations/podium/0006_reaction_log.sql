-- When each user last changed a reaction, for the rate limit (30 a minute); rows older than a minute go.
create table reaction_log (user_id integer not null, at_ms integer not null);
create index reaction_log_user on reaction_log (user_id, at_ms);
