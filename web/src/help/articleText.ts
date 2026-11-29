// The help centre's addresses, an article's "Updated 3 days ago" and the
// Markdown its Copy button makes (docs/help-centre.md). Pure and importing
// nothing, so the website (through help.ts) and the phone app
// (mobile/src/app/(app)/help/article/[slug].tsx, read by Metro) word and
// build them the same.

// Where the help centre lives on danitex's own address.
export const helpBase = '/schools/help';
export const articlePath = (slug: string) => `${helpBase}/${slug}`;
export const collectionPath = (slug: string) => `${helpBase}/c/${slug}`;

// "Updated today", "Updated 3 days ago", "Updated 2 months ago": when an
// article's text last changed, as a reader weighs it. `updated` is a day
// (2026-11-04); `now` is the reader's clock.
export function updatedAgo(updated: string, now: Date): string {
  const day = Date.parse(`${updated.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(day)) return '';
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const days = Math.max(0, Math.round((today - day) / 86_400_000));
  if (days === 0) return 'Updated today';
  if (days === 1) return 'Updated yesterday';
  if (days < 14) return `Updated ${days} days ago`;
  if (days < 60) return `Updated ${Math.round(days / 7)} weeks ago`;
  if (days < 730) return `Updated ${Math.round(days / 30)} months ago`;
  return `Updated ${Math.round(days / 365)} years ago`;
}

export interface ArticleText {
  slug: string;
  title: string;
  summary: string;
  body: string;
}

// The article as Markdown for an AI assistant (Copy): its title, its
// summary, where it came from, then the text with every link to another
// help article made whole, so it still works pasted elsewhere.
export function articleMarkdown(a: ArticleText, origin: string): string {
  const site = origin.replace(/\/$/, '');
  const body = a.body
    .replace(/\]\((\/schools\/help\/[^)\s]*)\)/g, (_, path: string) => `](${site}${path})`)
    .replace(/(!\[[^\]]*\])\(pictures\/([^)\s]+)\)/g, (_, alt: string, name: string) => `${alt}(${site}${picturesBase}/${name})`);
  return `# ${a.title}\n\n${a.summary}\n\nSource: ${site}${articlePath(a.slug)}\n\n${body.trim()}\n`;
}

// Where the API serves the articles' pictures.
export const picturesBase = '/api/v1/help/pictures';
