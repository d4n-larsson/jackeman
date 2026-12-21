-- The FIS Nordic World Ski Championships Falun 2027, cross-country (season 2026-27): the 12 races of the
-- official calendar (falun2027.com), preliminary start lists from the World Cup standings, and those
-- standings (FIS, as of 2026-12-13); the same data as import/falun-2027.json.
-- It merges with what a database has: a race whose season and key exist is left as it is, a race that
-- has entries keeps them, and a standings row that exists stays.

-- The tables it fills, as migrations/podium/0001_initial.sql makes them: nothing on a database that set has
-- prepared (it runs first); they let this file be checked on its own.
create table if not exists races (id integer primary key autoincrement, season text not null, key text, name text not null, venue text not null, country text not null, zone text not null, start_ms integer not null, gender text not null, format text not null, technique text not null, status text not null);
create unique index if not exists races_key on races (season, key);
create table if not exists entries (id integer primary key autoincrement, race_id integer not null, name text not null, nation text not null, bib integer, fis_code text);
create table if not exists standings (season text not null, discipline text not null, fis_code text not null, rank integer not null, points integer not null, as_of text not null, primary key (season, discipline, fis_code));
insert or ignore into races (season, key, name, venue, country, zone, start_ms, gender, format, technique, status) values ('2026-27', 'falun27-sprint-w', 'Falun, Women''s Sprint Free', 'Falun', 'SWE', 'Europe/Stockholm', 1803561300000, 'women', 'sprint', 'free', 'scheduled');
insert or ignore into races (season, key, name, venue, country, zone, start_ms, gender, format, technique, status) values ('2026-27', 'falun27-sprint-m', 'Falun, Men''s Sprint Free', 'Falun', 'SWE', 'Europe/Stockholm', 1803561300000, 'men', 'sprint', 'free', 'scheduled');
insert or ignore into races (season, key, name, venue, country, zone, start_ms, gender, format, technique, status) values ('2026-27', 'falun27-skiathlon-m', 'Falun, Men''s Skiathlon 10 km C + 10 km F', 'Falun', 'SWE', 'Europe/Stockholm', 1803733200000, 'men', 'skiathlon', 'both', 'scheduled');
insert or ignore into races (season, key, name, venue, country, zone, start_ms, gender, format, technique, status) values ('2026-27', 'falun27-skiathlon-w', 'Falun, Women''s Skiathlon 10 km C + 10 km F', 'Falun', 'SWE', 'Europe/Stockholm', 1803819600000, 'women', 'skiathlon', 'both', 'scheduled');
insert or ignore into races (season, key, name, venue, country, zone, start_ms, gender, format, technique, status) values ('2026-27', 'falun27-10c-m', 'Falun, Men''s 10 km Classic, Interval Start', 'Falun', 'SWE', 'Europe/Stockholm', 1803989700000, 'men', 'distance', 'classic', 'scheduled');
insert or ignore into races (season, key, name, venue, country, zone, start_ms, gender, format, technique, status) values ('2026-27', 'falun27-10c-w', 'Falun, Women''s 10 km Classic, Interval Start', 'Falun', 'SWE', 'Europe/Stockholm', 1803998700000, 'women', 'distance', 'classic', 'scheduled');
insert or ignore into races (season, key, name, venue, country, zone, start_ms, gender, format, technique, status) values ('2026-27', 'falun27-teamsprint-m', 'Falun, Men''s Team Sprint Classic', 'Falun', 'SWE', 'Europe/Stockholm', 1804079700000, 'men', 'team_sprint', 'classic', 'scheduled');
insert or ignore into races (season, key, name, venue, country, zone, start_ms, gender, format, technique, status) values ('2026-27', 'falun27-teamsprint-w', 'Falun, Women''s Team Sprint Classic', 'Falun', 'SWE', 'Europe/Stockholm', 1804079700000, 'women', 'team_sprint', 'classic', 'scheduled');
insert or ignore into races (season, key, name, venue, country, zone, start_ms, gender, format, technique, status) values ('2026-27', 'falun27-relay-m', 'Falun, Men''s Relay 4 × 7.5 km', 'Falun', 'SWE', 'Europe/Stockholm', 1804162500000, 'men', 'relay', 'both', 'scheduled');
insert or ignore into races (season, key, name, venue, country, zone, start_ms, gender, format, technique, status) values ('2026-27', 'falun27-relay-w', 'Falun, Women''s Relay 4 × 7.5 km', 'Falun', 'SWE', 'Europe/Stockholm', 1804257000000, 'women', 'relay', 'both', 'scheduled');
insert or ignore into races (season, key, name, venue, country, zone, start_ms, gender, format, technique, status) values ('2026-27', 'falun27-50f-m', 'Falun, Men''s Mass Start 50 km Free', 'Falun', 'SWE', 'Europe/Stockholm', 1804329000000, 'men', 'mass_start', 'free', 'scheduled');
insert or ignore into races (season, key, name, venue, country, zone, start_ms, gender, format, technique, status) values ('2026-27', 'falun27-50f-w', 'Falun, Women''s Mass Start 50 km Free', 'Falun', 'SWE', 'Europe/Stockholm', 1804420800000, 'women', 'mass_start', 'free', 'scheduled');
insert into entries (race_id, name, nation, bib, fis_code)
select r.id, v.column2, v.column3, v.column4, v.column5 from races r, (values
  (0, 'Linn Svahn', 'SWE', null, '3506166'),
  (1, 'Gina Del Rio', 'AND', null, '3025003'),
  (2, 'Maja Dahlqvist', 'SWE', null, '3505800'),
  (3, 'Johanna Hagstroem', 'SWE', null, '3506105'),
  (4, 'Helene Ekrheim Haugen', 'NOR', null, '3427704'),
  (5, 'Iris De Martin Pinter', 'ITA', null, '3295512'),
  (6, 'Kristine Stavaas Skistad', 'NOR', null, '3426626'),
  (7, 'Jasmi Joensuu', 'FIN', null, '3185551'),
  (8, 'Sonjaa Schmidt', 'CAN', null, '3105370'),
  (9, 'Moa Ilar', 'SWE', null, '3505998'),
  (10, 'Laura Gimmler', 'GER', null, '3205305'),
  (11, 'Coletta Rydzek', 'GER', null, '3205570'),
  (12, 'Anja Weber', 'SUI', null, '3515319'),
  (13, 'Magdalena Scherz', 'AUT', null, '3055160'),
  (14, 'Federica Cassol', 'ITA', null, '3295408'),
  (15, 'Ingrid Bergene Aabrekk', 'NOR', null, '3427376'),
  (16, 'Tiril Udnes Weng', 'NOR', null, '3426201'),
  (17, 'Victoria Carl', 'GER', null, '3205403'),
  (18, 'Jasmin Kahara', 'FIN', null, '3185828'),
  (19, 'Liliane Gagnon', 'CAN', null, '3105327'),
  (20, 'Hilla Niemela', 'FIN', null, '3185911'),
  (21, 'Nicole Monsorno', 'ITA', null, '3295410'),
  (22, 'Tiia Olkkonen', 'FIN', null, '3185705'),
  (23, 'Hedda Oestberg Amundsen', 'NOR', null, '3426456'),
  (24, 'Theresa Fuerstenberg', 'GER', null, '3427344'),
  (25, 'Caterina Ganz', 'ITA', null, '3295241'),
  (26, 'Frida Karlsson', 'SWE', null, '3506154'),
  (27, 'Jonna Sundling', 'SWE', null, '3505809'),
  (28, 'Julia Kern', 'USA', null, '3535562'),
  (29, 'Nadine Laurent', 'ITA', null, '3295511')
) v
where r.season = '2026-27' and r.key = 'falun27-sprint-w' and not exists (select 1 from entries e where e.race_id = r.id)
order by v.column1;
insert into entries (race_id, name, nation, bib, fis_code)
select r.id, v.column2, v.column3, v.column4, v.column5 from races r, (values
  (0, 'Lars Heggen', 'NOR', null, '8420837'),
  (1, 'Johannes Hoesflot Klaebo', 'NOR', null, '3422819'),
  (2, 'Valerio Grond', 'SUI', null, '3510656'),
  (3, 'Lucas Chanavat', 'FRA', null, '3190323'),
  (4, 'Harald Oestberg Amundsen', 'NOR', null, '3423264'),
  (5, 'Oskar Opstad Vike', 'NOR', null, '8420636'),
  (6, 'Simone Mocellini', 'ITA', null, '3290616'),
  (7, 'Jules Chappaz', 'FRA', null, '3190548'),
  (8, 'Davide Graz', 'ITA', null, '3290712'),
  (9, 'Roman Alder', 'SUI', null, '3510779'),
  (10, 'Jaume Pueyo', 'ESP', null, '3490315'),
  (11, 'Janik Riebli', 'SUI', null, '3510588'),
  (12, 'Gus Schumacher', 'USA', null, '3530882'),
  (13, 'George Ersson', 'SWE', null, '3501842'),
  (14, 'Jan Stoelben', 'GER', null, '3200933'),
  (15, 'Filip Skari', 'NOR', null, '8420935'),
  (16, 'Emil Danielsson', 'SWE', null, '3501871'),
  (17, 'Anton Grahn', 'SWE', null, '3502108'),
  (18, 'Emil Liekari', 'FIN', null, '3181407'),
  (19, 'Jiri Tuz', 'CZE', null, '3150896'),
  (20, 'Martino Carollo', 'ITA', null, '3290904'),
  (21, 'Erik Valnes', 'NOR', null, '3422619'),
  (22, 'Noe Naeff', 'SUI', null, '3510731'),
  (23, 'Edvin Anger', 'SWE', null, '3501976'),
  (24, 'JC Schoonmaker', 'USA', null, '3530910'),
  (25, 'Even Northug', 'NOR', null, '3422477'),
  (26, 'Niilo Moilanen', 'FIN', null, '3181408'),
  (27, 'Isai Naeff', 'SUI', null, '3510784'),
  (28, 'Even Solem Michelsen', 'NOR', null, '3424067'),
  (29, 'Oskar Algotsson', 'SWE', null, '3501955')
) v
where r.season = '2026-27' and r.key = 'falun27-sprint-m' and not exists (select 1 from entries e where e.race_id = r.id)
order by v.column1;
insert into entries (race_id, name, nation, bib, fis_code)
select r.id, v.column2, v.column3, v.column4, v.column5 from races r, (values
  (0, 'Johannes Hoesflot Klaebo', 'NOR', null, '3422819'),
  (1, 'Martin Loewstroem Nyenget', 'NOR', null, '3421154'),
  (2, 'Andreas Fjorden Ree', 'NOR', null, '3424373'),
  (3, 'Emil Iversen', 'NOR', null, '3421320'),
  (4, 'Davide Graz', 'ITA', null, '3290712'),
  (5, 'Lars Heggen', 'NOR', null, '8420837'),
  (6, 'Gus Schumacher', 'USA', null, '3530882'),
  (7, 'Mattis Stenshagen', 'NOR', null, '3422803'),
  (8, 'Antoine Cyr', 'CAN', null, '3100406'),
  (9, 'Theo Schely', 'FRA', null, '3190528'),
  (10, 'Leo Johansson', 'SWE', null, '3501662'),
  (11, 'Martino Carollo', 'ITA', null, '3290904'),
  (12, 'Mathis Desloges', 'FRA', null, '3190634'),
  (13, 'Harald Oestberg Amundsen', 'NOR', null, '3423264'),
  (14, 'Friedrich Moch', 'GER', null, '3200802'),
  (15, 'Elia Barp', 'ITA', null, '3290825'),
  (16, 'Joe Davies', 'GBR', null, '3100438'),
  (17, 'Savelii Korostelev', 'AIN', null, '3484079'),
  (18, 'Andrew Musgrave', 'GBR', null, '3220002'),
  (19, 'Hugo Lapalus', 'FRA', null, '3190529'),
  (20, 'Niko Anttola', 'FIN', null, '3181539'),
  (21, 'Lars Agnar Hjelmeset', 'NOR', null, '3424534'),
  (22, 'Gustaf Berglund', 'SWE', null, '3501587'),
  (23, 'William Poromaa', 'SWE', null, '3501741'),
  (24, 'Even Solem Michelsen', 'NOR', null, '3424067'),
  (25, 'Jiri Tuz', 'CZE', null, '3150896'),
  (26, 'Truls Gisselman', 'SWE', null, '3501819'),
  (27, 'Remi Bourdin', 'FRA', null, '3190614'),
  (28, 'Petteri Koivisto', 'FIN', null, '3181340'),
  (29, 'Simone Dapra', 'ITA', null, '3290600')
) v
where r.season = '2026-27' and r.key = 'falun27-skiathlon-m' and not exists (select 1 from entries e where e.race_id = r.id)
order by v.column1;
insert into entries (race_id, name, nation, bib, fis_code)
select r.id, v.column2, v.column3, v.column4, v.column5 from races r, (values
  (0, 'Linn Svahn', 'SWE', null, '3506166'),
  (1, 'Frida Karlsson', 'SWE', null, '3506154'),
  (2, 'Kristin Austgulen Fosnaes', 'NOR', null, '3426849'),
  (3, 'Ebba Andersson', 'SWE', null, '3505990'),
  (4, 'Moa Ilar', 'SWE', null, '3505998'),
  (5, 'Heidi Weng', 'NOR', null, '3425499'),
  (6, 'Victoria Carl', 'GER', null, '3205403'),
  (7, 'Helen Hoffmann', 'GER', null, '3205728'),
  (8, 'Pia Fink', 'GER', null, '3205407'),
  (9, 'Eva Ingebrigtsen', 'NOR', null, '3427812'),
  (10, 'Caterina Ganz', 'ITA', null, '3295241'),
  (11, 'Anja Weber', 'SUI', null, '3515319'),
  (12, 'Lisa Eriksson', 'SWE', null, '3506428'),
  (13, 'Karoline Groetting', 'NOR', null, '3427029'),
  (14, 'Tiril Udnes Weng', 'NOR', null, '3426201'),
  (15, 'Teresa Stadlober', 'AUT', null, '3055067'),
  (16, 'Natalia Terenteva', 'AIN', null, '3486010'),
  (17, 'Lotta Udnes Weng', 'NOR', null, '3426200'),
  (18, 'Gina Del Rio', 'AND', null, '3025003'),
  (19, 'Julia Kern', 'USA', null, '3535562'),
  (20, 'Katerina Janatova', 'CZE', null, '3155324'),
  (21, 'Johanna Matintalo', 'FIN', null, '3185579'),
  (22, 'Nora Sanness', 'NOR', null, '3426902'),
  (23, 'Dariya Nepryaeva', 'AIN', null, '3487048'),
  (24, 'Alison Mackie', 'CAN', null, '3105479'),
  (25, 'Iris De Martin Pinter', 'ITA', null, '3295512'),
  (26, 'Katharina Hennig Dotzler', 'GER', null, '3205460'),
  (27, 'Vilma Nissinen', 'FIN', null, '3185633'),
  (28, 'Sonjaa Schmidt', 'CAN', null, '3105370'),
  (29, 'Jasmi Joensuu', 'FIN', null, '3185551')
) v
where r.season = '2026-27' and r.key = 'falun27-skiathlon-w' and not exists (select 1 from entries e where e.race_id = r.id)
order by v.column1;
insert into entries (race_id, name, nation, bib, fis_code)
select r.id, v.column2, v.column3, v.column4, v.column5 from races r, (values
  (0, 'Johannes Hoesflot Klaebo', 'NOR', null, '3422819'),
  (1, 'Martin Loewstroem Nyenget', 'NOR', null, '3421154'),
  (2, 'Andreas Fjorden Ree', 'NOR', null, '3424373'),
  (3, 'Emil Iversen', 'NOR', null, '3421320'),
  (4, 'Davide Graz', 'ITA', null, '3290712'),
  (5, 'Lars Heggen', 'NOR', null, '8420837'),
  (6, 'Gus Schumacher', 'USA', null, '3530882'),
  (7, 'Mattis Stenshagen', 'NOR', null, '3422803'),
  (8, 'Antoine Cyr', 'CAN', null, '3100406'),
  (9, 'Theo Schely', 'FRA', null, '3190528'),
  (10, 'Leo Johansson', 'SWE', null, '3501662'),
  (11, 'Martino Carollo', 'ITA', null, '3290904'),
  (12, 'Mathis Desloges', 'FRA', null, '3190634'),
  (13, 'Harald Oestberg Amundsen', 'NOR', null, '3423264'),
  (14, 'Friedrich Moch', 'GER', null, '3200802'),
  (15, 'Elia Barp', 'ITA', null, '3290825'),
  (16, 'Joe Davies', 'GBR', null, '3100438'),
  (17, 'Savelii Korostelev', 'AIN', null, '3484079'),
  (18, 'Andrew Musgrave', 'GBR', null, '3220002'),
  (19, 'Hugo Lapalus', 'FRA', null, '3190529'),
  (20, 'Niko Anttola', 'FIN', null, '3181539'),
  (21, 'Lars Agnar Hjelmeset', 'NOR', null, '3424534'),
  (22, 'Gustaf Berglund', 'SWE', null, '3501587'),
  (23, 'William Poromaa', 'SWE', null, '3501741'),
  (24, 'Even Solem Michelsen', 'NOR', null, '3424067'),
  (25, 'Jiri Tuz', 'CZE', null, '3150896'),
  (26, 'Truls Gisselman', 'SWE', null, '3501819'),
  (27, 'Remi Bourdin', 'FRA', null, '3190614'),
  (28, 'Petteri Koivisto', 'FIN', null, '3181340'),
  (29, 'Simone Dapra', 'ITA', null, '3290600')
) v
where r.season = '2026-27' and r.key = 'falun27-10c-m' and not exists (select 1 from entries e where e.race_id = r.id)
order by v.column1;
insert into entries (race_id, name, nation, bib, fis_code)
select r.id, v.column2, v.column3, v.column4, v.column5 from races r, (values
  (0, 'Linn Svahn', 'SWE', null, '3506166'),
  (1, 'Frida Karlsson', 'SWE', null, '3506154'),
  (2, 'Kristin Austgulen Fosnaes', 'NOR', null, '3426849'),
  (3, 'Ebba Andersson', 'SWE', null, '3505990'),
  (4, 'Moa Ilar', 'SWE', null, '3505998'),
  (5, 'Heidi Weng', 'NOR', null, '3425499'),
  (6, 'Victoria Carl', 'GER', null, '3205403'),
  (7, 'Helen Hoffmann', 'GER', null, '3205728'),
  (8, 'Pia Fink', 'GER', null, '3205407'),
  (9, 'Eva Ingebrigtsen', 'NOR', null, '3427812'),
  (10, 'Caterina Ganz', 'ITA', null, '3295241'),
  (11, 'Anja Weber', 'SUI', null, '3515319'),
  (12, 'Lisa Eriksson', 'SWE', null, '3506428'),
  (13, 'Karoline Groetting', 'NOR', null, '3427029'),
  (14, 'Tiril Udnes Weng', 'NOR', null, '3426201'),
  (15, 'Teresa Stadlober', 'AUT', null, '3055067'),
  (16, 'Natalia Terenteva', 'AIN', null, '3486010'),
  (17, 'Lotta Udnes Weng', 'NOR', null, '3426200'),
  (18, 'Gina Del Rio', 'AND', null, '3025003'),
  (19, 'Julia Kern', 'USA', null, '3535562'),
  (20, 'Katerina Janatova', 'CZE', null, '3155324'),
  (21, 'Johanna Matintalo', 'FIN', null, '3185579'),
  (22, 'Nora Sanness', 'NOR', null, '3426902'),
  (23, 'Dariya Nepryaeva', 'AIN', null, '3487048'),
  (24, 'Alison Mackie', 'CAN', null, '3105479'),
  (25, 'Iris De Martin Pinter', 'ITA', null, '3295512'),
  (26, 'Katharina Hennig Dotzler', 'GER', null, '3205460'),
  (27, 'Vilma Nissinen', 'FIN', null, '3185633'),
  (28, 'Sonjaa Schmidt', 'CAN', null, '3105370'),
  (29, 'Jasmi Joensuu', 'FIN', null, '3185551')
) v
where r.season = '2026-27' and r.key = 'falun27-10c-w' and not exists (select 1 from entries e where e.race_id = r.id)
order by v.column1;
insert into entries (race_id, name, nation, bib, fis_code)
select r.id, v.column2, v.column3, v.column4, v.column5 from races r, (values
  (0, 'Norway', 'NOR', null, null),
  (1, 'Sweden', 'SWE', null, null),
  (2, 'Italy', 'ITA', null, null),
  (3, 'Germany', 'GER', null, null),
  (4, 'Finland', 'FIN', null, null),
  (5, 'France', 'FRA', null, null),
  (6, 'Switzerland', 'SUI', null, null),
  (7, 'United States', 'USA', null, null),
  (8, 'Canada', 'CAN', null, null),
  (9, 'Czechia', 'CZE', null, null)
) v
where r.season = '2026-27' and r.key = 'falun27-teamsprint-m' and not exists (select 1 from entries e where e.race_id = r.id)
order by v.column1;
insert into entries (race_id, name, nation, bib, fis_code)
select r.id, v.column2, v.column3, v.column4, v.column5 from races r, (values
  (0, 'Norway', 'NOR', null, null),
  (1, 'Sweden', 'SWE', null, null),
  (2, 'Italy', 'ITA', null, null),
  (3, 'Germany', 'GER', null, null),
  (4, 'Finland', 'FIN', null, null),
  (5, 'France', 'FRA', null, null),
  (6, 'Switzerland', 'SUI', null, null),
  (7, 'United States', 'USA', null, null),
  (8, 'Canada', 'CAN', null, null),
  (9, 'Czechia', 'CZE', null, null)
) v
where r.season = '2026-27' and r.key = 'falun27-teamsprint-w' and not exists (select 1 from entries e where e.race_id = r.id)
order by v.column1;
insert into entries (race_id, name, nation, bib, fis_code)
select r.id, v.column2, v.column3, v.column4, v.column5 from races r, (values
  (0, 'Norway', 'NOR', null, null),
  (1, 'Sweden', 'SWE', null, null),
  (2, 'Italy', 'ITA', null, null),
  (3, 'Germany', 'GER', null, null),
  (4, 'Finland', 'FIN', null, null),
  (5, 'France', 'FRA', null, null),
  (6, 'Switzerland', 'SUI', null, null),
  (7, 'United States', 'USA', null, null),
  (8, 'Canada', 'CAN', null, null),
  (9, 'Czechia', 'CZE', null, null)
) v
where r.season = '2026-27' and r.key = 'falun27-relay-m' and not exists (select 1 from entries e where e.race_id = r.id)
order by v.column1;
insert into entries (race_id, name, nation, bib, fis_code)
select r.id, v.column2, v.column3, v.column4, v.column5 from races r, (values
  (0, 'Norway', 'NOR', null, null),
  (1, 'Sweden', 'SWE', null, null),
  (2, 'Italy', 'ITA', null, null),
  (3, 'Germany', 'GER', null, null),
  (4, 'Finland', 'FIN', null, null),
  (5, 'France', 'FRA', null, null),
  (6, 'Switzerland', 'SUI', null, null),
  (7, 'United States', 'USA', null, null),
  (8, 'Canada', 'CAN', null, null),
  (9, 'Czechia', 'CZE', null, null)
) v
where r.season = '2026-27' and r.key = 'falun27-relay-w' and not exists (select 1 from entries e where e.race_id = r.id)
order by v.column1;
insert into entries (race_id, name, nation, bib, fis_code)
select r.id, v.column2, v.column3, v.column4, v.column5 from races r, (values
  (0, 'Johannes Hoesflot Klaebo', 'NOR', null, '3422819'),
  (1, 'Martin Loewstroem Nyenget', 'NOR', null, '3421154'),
  (2, 'Andreas Fjorden Ree', 'NOR', null, '3424373'),
  (3, 'Emil Iversen', 'NOR', null, '3421320'),
  (4, 'Davide Graz', 'ITA', null, '3290712'),
  (5, 'Lars Heggen', 'NOR', null, '8420837'),
  (6, 'Gus Schumacher', 'USA', null, '3530882'),
  (7, 'Mattis Stenshagen', 'NOR', null, '3422803'),
  (8, 'Antoine Cyr', 'CAN', null, '3100406'),
  (9, 'Theo Schely', 'FRA', null, '3190528'),
  (10, 'Leo Johansson', 'SWE', null, '3501662'),
  (11, 'Martino Carollo', 'ITA', null, '3290904'),
  (12, 'Mathis Desloges', 'FRA', null, '3190634'),
  (13, 'Harald Oestberg Amundsen', 'NOR', null, '3423264'),
  (14, 'Friedrich Moch', 'GER', null, '3200802'),
  (15, 'Elia Barp', 'ITA', null, '3290825'),
  (16, 'Joe Davies', 'GBR', null, '3100438'),
  (17, 'Savelii Korostelev', 'AIN', null, '3484079'),
  (18, 'Andrew Musgrave', 'GBR', null, '3220002'),
  (19, 'Hugo Lapalus', 'FRA', null, '3190529'),
  (20, 'Niko Anttola', 'FIN', null, '3181539'),
  (21, 'Lars Agnar Hjelmeset', 'NOR', null, '3424534'),
  (22, 'Gustaf Berglund', 'SWE', null, '3501587'),
  (23, 'William Poromaa', 'SWE', null, '3501741'),
  (24, 'Even Solem Michelsen', 'NOR', null, '3424067'),
  (25, 'Jiri Tuz', 'CZE', null, '3150896'),
  (26, 'Truls Gisselman', 'SWE', null, '3501819'),
  (27, 'Remi Bourdin', 'FRA', null, '3190614'),
  (28, 'Petteri Koivisto', 'FIN', null, '3181340'),
  (29, 'Simone Dapra', 'ITA', null, '3290600')
) v
where r.season = '2026-27' and r.key = 'falun27-50f-m' and not exists (select 1 from entries e where e.race_id = r.id)
order by v.column1;
insert into entries (race_id, name, nation, bib, fis_code)
select r.id, v.column2, v.column3, v.column4, v.column5 from races r, (values
  (0, 'Linn Svahn', 'SWE', null, '3506166'),
  (1, 'Frida Karlsson', 'SWE', null, '3506154'),
  (2, 'Kristin Austgulen Fosnaes', 'NOR', null, '3426849'),
  (3, 'Ebba Andersson', 'SWE', null, '3505990'),
  (4, 'Moa Ilar', 'SWE', null, '3505998'),
  (5, 'Heidi Weng', 'NOR', null, '3425499'),
  (6, 'Victoria Carl', 'GER', null, '3205403'),
  (7, 'Helen Hoffmann', 'GER', null, '3205728'),
  (8, 'Pia Fink', 'GER', null, '3205407'),
  (9, 'Eva Ingebrigtsen', 'NOR', null, '3427812'),
  (10, 'Caterina Ganz', 'ITA', null, '3295241'),
  (11, 'Anja Weber', 'SUI', null, '3515319'),
  (12, 'Lisa Eriksson', 'SWE', null, '3506428'),
  (13, 'Karoline Groetting', 'NOR', null, '3427029'),
  (14, 'Tiril Udnes Weng', 'NOR', null, '3426201'),
  (15, 'Teresa Stadlober', 'AUT', null, '3055067'),
  (16, 'Natalia Terenteva', 'AIN', null, '3486010'),
  (17, 'Lotta Udnes Weng', 'NOR', null, '3426200'),
  (18, 'Gina Del Rio', 'AND', null, '3025003'),
  (19, 'Julia Kern', 'USA', null, '3535562'),
  (20, 'Katerina Janatova', 'CZE', null, '3155324'),
  (21, 'Johanna Matintalo', 'FIN', null, '3185579'),
  (22, 'Nora Sanness', 'NOR', null, '3426902'),
  (23, 'Dariya Nepryaeva', 'AIN', null, '3487048'),
  (24, 'Alison Mackie', 'CAN', null, '3105479'),
  (25, 'Iris De Martin Pinter', 'ITA', null, '3295512'),
  (26, 'Katharina Hennig Dotzler', 'GER', null, '3205460'),
  (27, 'Vilma Nissinen', 'FIN', null, '3185633'),
  (28, 'Sonjaa Schmidt', 'CAN', null, '3105370'),
  (29, 'Jasmi Joensuu', 'FIN', null, '3185551')
) v
where r.season = '2026-27' and r.key = 'falun27-50f-w' and not exists (select 1 from entries e where e.race_id = r.id)
order by v.column1;
insert or ignore into standings (season, discipline, fis_code, rank, points, as_of) values
  ('2026-27', 'sprint', '8420837', 1, 306, '2026-12-13'),
  ('2026-27', 'sprint', '3422819', 2, 301, '2026-12-13'),
  ('2026-27', 'sprint', '3510656', 3, 223, '2026-12-13'),
  ('2026-27', 'sprint', '3190323', 4, 204, '2026-12-13'),
  ('2026-27', 'sprint', '3423264', 5, 196, '2026-12-13'),
  ('2026-27', 'sprint', '8420636', 6, 195, '2026-12-13'),
  ('2026-27', 'sprint', '3290616', 7, 187, '2026-12-13'),
  ('2026-27', 'sprint', '3190548', 8, 179, '2026-12-13'),
  ('2026-27', 'sprint', '3290712', 9, 177, '2026-12-13'),
  ('2026-27', 'sprint', '3510779', 10, 168, '2026-12-13'),
  ('2026-27', 'sprint', '3490315', 11, 160, '2026-12-13'),
  ('2026-27', 'sprint', '3510588', 12, 153, '2026-12-13'),
  ('2026-27', 'sprint', '3530882', 13, 147, '2026-12-13'),
  ('2026-27', 'sprint', '3501842', 14, 147, '2026-12-13'),
  ('2026-27', 'sprint', '3200933', 15, 144, '2026-12-13'),
  ('2026-27', 'sprint', '8420935', 16, 141, '2026-12-13'),
  ('2026-27', 'sprint', '3501871', 17, 140, '2026-12-13'),
  ('2026-27', 'sprint', '3502108', 18, 138, '2026-12-13'),
  ('2026-27', 'sprint', '3181407', 19, 126, '2026-12-13'),
  ('2026-27', 'sprint', '3150896', 20, 122, '2026-12-13'),
  ('2026-27', 'sprint', '3290904', 21, 116, '2026-12-13'),
  ('2026-27', 'sprint', '3422619', 22, 97, '2026-12-13'),
  ('2026-27', 'sprint', '3510731', 23, 93, '2026-12-13'),
  ('2026-27', 'sprint', '3501976', 24, 85, '2026-12-13'),
  ('2026-27', 'sprint', '3530910', 25, 83, '2026-12-13'),
  ('2026-27', 'sprint', '3422477', 26, 81, '2026-12-13'),
  ('2026-27', 'sprint', '3181408', 27, 75, '2026-12-13'),
  ('2026-27', 'sprint', '3510784', 28, 70, '2026-12-13'),
  ('2026-27', 'sprint', '3424067', 29, 67, '2026-12-13'),
  ('2026-27', 'sprint', '3501955', 30, 66, '2026-12-13'),
  ('2026-27', 'sprint', '3506166', 1, 340, '2026-12-13'),
  ('2026-27', 'sprint', '3025003', 2, 276, '2026-12-13'),
  ('2026-27', 'sprint', '3505800', 3, 265, '2026-12-13'),
  ('2026-27', 'sprint', '3506105', 4, 234, '2026-12-13'),
  ('2026-27', 'sprint', '3427704', 5, 215, '2026-12-13'),
  ('2026-27', 'sprint', '3295512', 6, 197, '2026-12-13'),
  ('2026-27', 'sprint', '3426626', 7, 182, '2026-12-13'),
  ('2026-27', 'sprint', '3185551', 8, 167, '2026-12-13'),
  ('2026-27', 'sprint', '3105370', 9, 147, '2026-12-13'),
  ('2026-27', 'sprint', '3505998', 10, 132, '2026-12-13'),
  ('2026-27', 'sprint', '3205305', 11, 130, '2026-12-13'),
  ('2026-27', 'sprint', '3205570', 12, 130, '2026-12-13'),
  ('2026-27', 'sprint', '3515319', 13, 127, '2026-12-13'),
  ('2026-27', 'sprint', '3055160', 14, 126, '2026-12-13'),
  ('2026-27', 'sprint', '3295408', 15, 124, '2026-12-13'),
  ('2026-27', 'sprint', '3427376', 16, 120, '2026-12-13'),
  ('2026-27', 'sprint', '3426201', 17, 118, '2026-12-13'),
  ('2026-27', 'sprint', '3205403', 18, 118, '2026-12-13'),
  ('2026-27', 'sprint', '3185828', 19, 117, '2026-12-13'),
  ('2026-27', 'sprint', '3105327', 20, 113, '2026-12-13'),
  ('2026-27', 'sprint', '3185911', 21, 111, '2026-12-13'),
  ('2026-27', 'sprint', '3295410', 22, 111, '2026-12-13'),
  ('2026-27', 'sprint', '3185705', 23, 110, '2026-12-13'),
  ('2026-27', 'sprint', '3426456', 24, 110, '2026-12-13'),
  ('2026-27', 'sprint', '3427344', 25, 104, '2026-12-13'),
  ('2026-27', 'sprint', '3295241', 26, 98, '2026-12-13'),
  ('2026-27', 'sprint', '3506154', 27, 96, '2026-12-13'),
  ('2026-27', 'sprint', '3505809', 28, 95, '2026-12-13'),
  ('2026-27', 'sprint', '3535562', 29, 91, '2026-12-13'),
  ('2026-27', 'sprint', '3295511', 30, 89, '2026-12-13');
insert or ignore into standings (season, discipline, fis_code, rank, points, as_of) values
  ('2026-27', 'distance', '3422819', 1, 478, '2026-12-13'),
  ('2026-27', 'distance', '3421154', 2, 410, '2026-12-13'),
  ('2026-27', 'distance', '3424373', 3, 400, '2026-12-13'),
  ('2026-27', 'distance', '3421320', 4, 355, '2026-12-13'),
  ('2026-27', 'distance', '3290712', 5, 309, '2026-12-13'),
  ('2026-27', 'distance', '8420837', 6, 300, '2026-12-13'),
  ('2026-27', 'distance', '3530882', 7, 293, '2026-12-13'),
  ('2026-27', 'distance', '3422803', 8, 283, '2026-12-13'),
  ('2026-27', 'distance', '3100406', 9, 262, '2026-12-13'),
  ('2026-27', 'distance', '3190528', 10, 249, '2026-12-13'),
  ('2026-27', 'distance', '3501662', 11, 233, '2026-12-13'),
  ('2026-27', 'distance', '3290904', 12, 216, '2026-12-13'),
  ('2026-27', 'distance', '3190634', 13, 215, '2026-12-13'),
  ('2026-27', 'distance', '3423264', 14, 213, '2026-12-13'),
  ('2026-27', 'distance', '3200802', 15, 201, '2026-12-13'),
  ('2026-27', 'distance', '3290825', 16, 197, '2026-12-13'),
  ('2026-27', 'distance', '3100438', 17, 192, '2026-12-13'),
  ('2026-27', 'distance', '3484079', 18, 190, '2026-12-13'),
  ('2026-27', 'distance', '3220002', 19, 171, '2026-12-13'),
  ('2026-27', 'distance', '3190529', 20, 169, '2026-12-13'),
  ('2026-27', 'distance', '3181539', 21, 164, '2026-12-13'),
  ('2026-27', 'distance', '3424534', 22, 152, '2026-12-13'),
  ('2026-27', 'distance', '3501587', 23, 149, '2026-12-13'),
  ('2026-27', 'distance', '3501741', 24, 143, '2026-12-13'),
  ('2026-27', 'distance', '3424067', 25, 139, '2026-12-13'),
  ('2026-27', 'distance', '3150896', 26, 136, '2026-12-13'),
  ('2026-27', 'distance', '3501819', 27, 122, '2026-12-13'),
  ('2026-27', 'distance', '3190614', 28, 120, '2026-12-13'),
  ('2026-27', 'distance', '3181340', 29, 119, '2026-12-13'),
  ('2026-27', 'distance', '3290600', 30, 118, '2026-12-13'),
  ('2026-27', 'distance', '3506166', 1, 499, '2026-12-13'),
  ('2026-27', 'distance', '3506154', 2, 408, '2026-12-13'),
  ('2026-27', 'distance', '3426849', 3, 401, '2026-12-13'),
  ('2026-27', 'distance', '3505990', 4, 384, '2026-12-13'),
  ('2026-27', 'distance', '3505998', 5, 383, '2026-12-13'),
  ('2026-27', 'distance', '3425499', 6, 319, '2026-12-13'),
  ('2026-27', 'distance', '3205403', 7, 267, '2026-12-13'),
  ('2026-27', 'distance', '3205728', 8, 262, '2026-12-13'),
  ('2026-27', 'distance', '3205407', 9, 257, '2026-12-13'),
  ('2026-27', 'distance', '3427812', 10, 253, '2026-12-13'),
  ('2026-27', 'distance', '3295241', 11, 251, '2026-12-13'),
  ('2026-27', 'distance', '3515319', 12, 238, '2026-12-13'),
  ('2026-27', 'distance', '3506428', 13, 234, '2026-12-13'),
  ('2026-27', 'distance', '3427029', 14, 226, '2026-12-13'),
  ('2026-27', 'distance', '3426201', 15, 224, '2026-12-13'),
  ('2026-27', 'distance', '3055067', 16, 222, '2026-12-13'),
  ('2026-27', 'distance', '3486010', 17, 196, '2026-12-13'),
  ('2026-27', 'distance', '3426200', 18, 196, '2026-12-13'),
  ('2026-27', 'distance', '3025003', 19, 170, '2026-12-13'),
  ('2026-27', 'distance', '3535562', 20, 163, '2026-12-13'),
  ('2026-27', 'distance', '3155324', 21, 152, '2026-12-13'),
  ('2026-27', 'distance', '3185579', 22, 147, '2026-12-13'),
  ('2026-27', 'distance', '3426902', 23, 147, '2026-12-13'),
  ('2026-27', 'distance', '3487048', 24, 145, '2026-12-13'),
  ('2026-27', 'distance', '3105479', 25, 137, '2026-12-13'),
  ('2026-27', 'distance', '3295512', 26, 136, '2026-12-13'),
  ('2026-27', 'distance', '3205460', 27, 134, '2026-12-13'),
  ('2026-27', 'distance', '3185633', 28, 128, '2026-12-13'),
  ('2026-27', 'distance', '3105370', 29, 127, '2026-12-13'),
  ('2026-27', 'distance', '3185551', 30, 126, '2026-12-13');
