export function jsonFeed(posts) {
  const feed = {
    version: 'https://jsonfeed.org/version/1.1',
    title: 'ardislu.dev',
    home_page_url: 'https://ardislu.dev/',
    feed_url: 'https://ardislu.dev/feed.json',
    description: 'Notes on web development, crypto, self-hosting, and tech in general.',
    icon: 'https://ardislu.dev/logo.svg',
    favicon: 'https://ardislu.dev/logo.svg',
    authors: [{ name: 'Ardis Lu', url: 'mailto:ardis@ardislu.dev' }],
    language: 'en-US',
    items: posts.map(post => ({
      id: `urn:google:${post.id}`,
      url: post.url,
      title: post.title,
      content_html: post.summary,
      date_published: post.createdDate.toISOString(),
      date_modified: post.updatedDate.toISOString(),
      tags: post.tags
    }))
  };

  return Response.json(feed, { headers: { 'Content-Type': 'application/feed+json' } });
}
