-- News headlines about cross-country skiing from Swedish sites' feeds (news.vo): each headline's link,
-- its site, its text and when it was published; the newest are kept.
create table news (url text primary key, source text not null, title text not null, published_ms integer not null);
create index news_published on news (published_ms);
