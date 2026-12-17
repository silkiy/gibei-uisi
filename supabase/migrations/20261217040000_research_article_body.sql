begin;

-- Additive: existing research records remain valid and are not rewritten.
-- NULL deliberately means no full article; never invent content from a summary.
alter table public.research
  add column article_body text,
  add constraint research_article_body_valid check (
    article_body is null
    or (
      char_length(article_body) <= 50000
      and article_body ~ '[^[:space:]]'
    )
  );

comment on column public.research.article_body is
  'Optional plain-text article, at most 50000 characters. Render as escaped text, never raw HTML.';

-- Existing row-level policies/grants continue to govern this column.
-- Rollback is data-destructive and requires an article export first:
-- ALTER TABLE public.research DROP COLUMN article_body;
-- See docs/publication-articles-migration.md; do not apply rollback to user data.
commit;
