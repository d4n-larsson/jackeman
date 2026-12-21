-- podium's tables as they were when the program moved to migrations. Every statement says "if not
-- exists", so a database made before then takes this file without change and keeps its data.
create table if not exists users (id integer primary key autoincrement, sub text not null unique, email text not null, name text not null, nickname text not null, nick_key text not null unique, created_ms integer not null);
create table if not exists sessions (token_hash text primary key, user_id integer not null, expires_ms integer not null);
create table if not exists races (id integer primary key autoincrement, season text not null, key text, name text not null, venue text not null, country text not null, zone text not null, start_ms integer not null, gender text not null, format text not null, technique text not null, status text not null);
create unique index if not exists races_key on races (season, key);
create table if not exists entries (id integer primary key autoincrement, race_id integer not null, name text not null, nation text not null, bib integer, fis_code text);
create index if not exists entries_race on entries (race_id);
create table if not exists results (race_id integer not null, entry_id integer not null, rank text not null, primary key (race_id, entry_id));
create table if not exists bets (user_id integer not null, race_id integer not null, first integer not null, second integer not null, third integer not null, primary key (user_id, race_id));
create table if not exists teams (id integer primary key autoincrement, name text not null, name_key text not null unique, owner_id integer not null unique, created_ms integer not null);
create table if not exists members (group_id integer not null, user_id integer not null, joined_ms integer not null, primary key (group_id, user_id));
create table if not exists invites (code text primary key, group_id integer not null, expires_ms integer not null);
create table if not exists messages (id integer primary key autoincrement, board text not null, author_id integer, text text not null, at_ms integer not null, deleted integer not null default 0);
create index if not exists messages_board on messages (board, id);
create table if not exists standings (season text not null, discipline text not null, fis_code text not null, rank integer not null, points integer not null, as_of text not null, primary key (season, discipline, fis_code));
create index if not exists messages_author on messages (author_id, at_ms);
