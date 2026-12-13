import type { ReactNode } from 'react';

interface SectionProps {
  id: string;
  labelledBy: string;
  className?: string;
  children: ReactNode;
}

/** Outer section + container shell shared by the landing-page sections. */
export function Section({ id, labelledBy, className = 'section', children }: SectionProps) {
  return (
    <section className={className} id={id} aria-labelledby={labelledBy} tabIndex={-1}>
      <div className="container">{children}</div>
    </section>
  );
}

interface SectionHeadingProps {
  eyebrow: string;
  title: string;
  titleId: string;
  description?: string;
  aside?: ReactNode;
  row?: boolean;
}

/** Section eyebrow + title (+ optional description or row aside). */
export function SectionHeading({
  eyebrow,
  title,
  titleId,
  description,
  aside,
  row = false,
}: SectionHeadingProps) {
  if (row) {
    return (
      <div className="section-heading section-heading-row">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 id={titleId}>{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        {aside}
      </div>
    );
  }

  return (
    <div className="section-heading">
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={titleId}>{title}</h2>
      {description ? <p>{description}</p> : null}
    </div>
  );
}
