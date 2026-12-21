-- When each user last changed their nickname: at most once a day, so nobody can keep taking on others' names.
alter table users add column nick_changed_ms integer not null default 0;
