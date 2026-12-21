-- A course's segments: the loops a race is skied on, in order, each with its length, laps (when known) and
-- technique, JSON. They draw the race's diagram where no height profile is published.
create table course_segments (race_id integer primary key, segments text not null default '[]');
