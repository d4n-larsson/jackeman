-- A headline an admin has hidden (news.vo): kept, so the next read of its feed does not bring it back, but
-- not shown on Home.
alter table news add column hidden integer not null default 0;
