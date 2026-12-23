-- A group's own text (groups.vo): a description, a welcome or its house rules, written by its owner and
-- shown to its members and on its invites. Empty when the owner wrote none.
alter table teams add column description text not null default '';
