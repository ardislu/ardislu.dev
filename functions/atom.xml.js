function escapeXml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

export function atomFeed(posts) {
  const entries = posts.map(post => `<entry>
    <id>urn:google:${escapeXml(post.id)}</id>
    <title>${escapeXml(post.title)}</title>
    ${post.tags.map(tag => `<category term="${escapeXml(tag)}"/>`).join('')}
    <summary type="html">${escapeXml(post.summary)}</summary>
    <link href="${escapeXml(post.url)}"/>
    <published>${post.createdDate.toISOString()}</published>
    <updated>${post.updatedDate.toISOString()}</updated>
  </entry>`);

  const feed = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:opensearch="http://a9.com/-/spec/opensearch/1.1/">

  <id>https://ardislu.dev/</id>
  <title>ardislu.dev</title>
  <subtitle>Notes on web development, crypto, self-hosting, and tech in general.</subtitle>
  <author>
    <name>Ardis Lu</name>
    <email>ardis@ardislu.dev</email>
  </author>
  <link href="https://ardislu.dev/"/>
  <link rel="self" href="https://ardislu.dev/atom.xml"/>
  <link rel="search" href="https://ardislu.dev/opensearch.osdx" type="application/opensearchdescription+xml" title="ardislu.dev"/>
  <updated>${new Date(Math.max(...posts.map(post => post.updatedDate))).toISOString()}</updated>

  ${entries.join('\n  ')}

</feed>`;

  return new Response(feed, { headers: { 'Content-Type': 'application/atom+xml' } });
}
