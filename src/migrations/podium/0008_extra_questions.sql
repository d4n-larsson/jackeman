-- The extra questions: a bet's best Swede (an entry id, null when not picked), and each user's answers to
-- a season's championship questions (each null when not answered).
alter table bets add column swede integer;
create table season_bets (user_id integer not null, season text not null, golds text, swe_medals integer, nation text, primary key (user_id, season));
