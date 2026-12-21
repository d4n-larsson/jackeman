-- Skiers' facts and photos, by FIS code: what a skier's card shows beside the entries of a race.
create table skiers (fis_code text primary key, birth_date text, club text, wc_wins integer, wc_podiums integer, wch_gold integer, wch_silver integer, wch_bronze integer, oly_gold integer, oly_silver integer, oly_bronze integer, as_of text not null default '');
create table photos (fis_code text primary key, image blob not null, credit text not null, source_url text not null, updated_ms integer not null);
create table seeds (name text primary key, applied_ms integer not null);
