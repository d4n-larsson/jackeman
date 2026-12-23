-- Accounts with a username and password (local.vo) beside Google's: the username in lower case, unique,
-- and the password's hash (never the password). A user who signs in with Google has neither.
alter table users add column login text;
alter table users add column password_hash text;
create unique index users_login on users (login);
-- Failed sign-ins with a password, by username, so guessing is slowed down (local.vo).
create table sign_in_failures (login text not null, at_ms integer not null);
create index sign_in_failures_login on sign_in_failures (login, at_ms);
