-- The live standings count for the longshots (worldcup.vo): FIS's standings name each skier by competitor
-- id, its results pages give the FIS code beside it. The races are read again to collect them.
delete from wc_results;
delete from wc_races;
delete from wc_done_events;
alter table wc_standings add column competitor_id integer not null default 0;
create table wc_codes (competitor_id integer primary key, fis_code text not null);
