-- The race's id at fis-ski.com (fisresults.vo), found from the calendar or set by an admin: its results
-- are read from that race's page for an admin to check and save.
alter table races add column fis_race_id integer;
