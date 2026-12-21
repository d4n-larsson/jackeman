-- A race's course: the loop, its length and laps, the homologation figures (height difference, max climb,
-- total climb) and its profile as distance (km) and height (m) points, JSON.
create table courses (race_id integer primary key, name text not null default '', lap_m integer, laps integer, height_difference_m integer, max_climb_m integer, total_climb_m integer, points text not null default '[]', source text not null default '');
