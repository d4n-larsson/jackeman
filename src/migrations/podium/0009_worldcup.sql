-- The FIS World Cup as fis-ski.com shows it (worldcup.vo): the races with official results and their top
-- ten, the cup standings per gender (rows in overall order), and the events whose races are all done.
create table wc_races (race_id integer primary key, season text not null, place text not null, title text not null, start text not null);
create table wc_results (race_id integer not null, rank integer not null, name text not null, nation text not null, fis_code text not null, time text not null);
create index wc_results_race on wc_results (race_id);
create table wc_standings (season text not null, gender text not null, name text not null, nation text not null, overall integer, overall_points integer not null, distance integer, distance_points integer not null, sprint integer, sprint_points integer not null, as_of text not null);
create table wc_done_events (event_id integer primary key);
