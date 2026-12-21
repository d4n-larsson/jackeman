-- Reactions to chat messages: one row per user, message and emoji, in the order they were given.
create table reactions (message_id integer not null, user_id integer not null, emoji text not null, at_ms integer not null, primary key (message_id, user_id, emoji));
create index reactions_user on reactions (user_id);
