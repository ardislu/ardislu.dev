import { Document as FlexDocument } from 'flexsearch';
import { documentsUrl, parsePost, sheetId, sheetUrl } from './posts.js';

navigator.serviceWorker?.register('/sw.js'); // serviceWorker is disabled on Firefox Private Browsing

/* Global store for homepage metadata and HTML components. */
globalThis.metadata = new Map();
globalThis.components = new Map();

async function fetchContent(url, signal) {
  const response = await fetch(`/api?${url}`, { signal });
  if (!response.ok) throw new Error(`Failed to load blog content (HTTP ${response.status}).`);
  return response.json();
}

async function fetchPostMetadata(signal) {
  const { values } = await fetchContent(sheetUrl, signal);
  const metadata = new Map();
  for (const row of values.reverse()) { // Put newest articles first
    const post = parsePost(row);
    metadata.set(post.path, post);
  }
  return metadata;
}

function postTimestamp({ createdDate, updatedDate }) {
  const time = date => `<time datetime="${date.toISOString()}">${date.toLocaleDateString()}</time>`;
  return createdDate.getTime() === updatedDate.getTime()
    ? time(createdDate)
    : `${time(createdDate)} — Updated ${time(updatedDate)}`;
}

function debounce(fn, wait) {
  let timeoutId;
  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), wait);
  }
}

// Sets grid-row-end for each card based on card content. Required to implement masonry layout.
function setGridRowEnd(home) {
  const writes = [];
  for (const card of home.children) {
    const contentHeight = Array.from(card.children).reduce((acc, cur) => acc + cur.clientHeight, 0);
    const cardHeight = contentHeight + 128; // 6 * 16px gaps + 2 * 16px padding

    // IMPORTANT: do NOT set the styles inside this loop, otherwise there will be a forced CSS reflow on each loop (layout thrashing)
    // because .clientHeight requires the elements to be positioned. Instead, gather the writes and set them all as a batch
    // AFTER all .clientHeight values have been read.
    writes.push({
      card,
      gridRowEnd: `span ${Math.ceil(cardHeight / 16)}`, // 16px grid gap
      maxBlockSize: `${cardHeight}px`
    });
  }

  // Set all styles as a batch, separated from the .clientHeight reads
  for (const { card, gridRowEnd, maxBlockSize } of writes) {
    card.style.gridRowEnd = gridRowEnd;
    card.style.maxBlockSize = maxBlockSize;
  }
}

// Recalculate grid-row-end only if inline size of the home component has changed.
let previousInline = 0;
const observer = new ResizeObserver(debounce(entries => {
  if (previousInline !== entries[0].borderBoxSize[0].inlineSize) {
    previousInline = entries[0].borderBoxSize[0].inlineSize;
    setGridRowEnd(entries[0].target);
  };
}, 100));

/* Constructs the <main> element used on the homepage from the CMS metadata Map object. */
function buildHomeComponent(metadata) {
  const home = document.createElement('main');
  home.classList.add('card-container');

  if (metadata.size === 0) {
    home.insertAdjacentHTML('beforeend', `<p class="message">No results found.</p>`);
    return home;
  }

  for (const [path, post] of metadata) {
    home.insertAdjacentHTML('beforeend',
      `<article class="card">
        <h2>${post.title}</h2>
        <p class="subtitle">${postTimestamp(post)}</p>
        <ul class="tags">${post.tags.map(t => `<li class="tag"><a href="/search?q=${encodeURIComponent(t)}">${t}</a></li>`).join('')}</ul>
        <p>${post.description}</p>
        <p><a href="${path}">${post.linkText}</a></p>
      </article>`);
  }

  observer.disconnect();
  observer.observe(home);

  return home;
}

/* Update document title, <head> tags, and the edit pencil icon for a page. */
function setPageMetadata(values) {
  document.title = values.title;
  document.querySelector('meta[name="description"]').content = values.description;
  document.querySelector('meta[property="og:title"]').content = values.title;
  document.querySelector('meta[property="og:description"]').content = values.description;
  document.querySelector('meta[property="og:url"]').content = `https://ardislu.dev${values.path}`;
  for (const link of document.querySelectorAll('a.edit')) link.href = values.editUrl;
}

/* Create the flexsearch index for searching. */
function buildFlexIndex(metadata) {
  const index = new FlexDocument({
    index: ['title', 'description', 'tags', 'path'],
    store: ['path'],
    tokenize: 'full'
  });

  for (const post of metadata.values()) index.add(post);

  return index;
}

/* Wrapper to search the flexsearch index and return a filtered metadata map. */
function search(str) {
  const index = globalThis.flexIndex;
  const search = index.search(str, { enrich: true });
  const paths = new Set(search.map(j => j.result.map(k => k.doc.path)).flat());
  const filteredMetadata = new Map();
  for (const path of paths) {
    filteredMetadata.set(path, globalThis.metadata.get(path));
  }
  return filteredMetadata;
}
globalThis.search = search;

function showSearch(query) {
  const filteredMetadata = search(query);
  const filteredHome = buildHomeComponent(filteredMetadata);

  // Highlight instances of query in the text nodes of filteredHome
  const walker = document.createTreeWalker(filteredHome, NodeFilter.SHOW_TEXT);
  let node;
  const ranges = [];
  while (node = walker.nextNode()) {
    const start = node.nodeValue.toLowerCase().indexOf(query.toLowerCase());
    if (start === -1) {
      continue;
    }
    const range = new Range();
    range.setStart(node, start);
    range.setEnd(node, start + query.length);
    ranges.push(range);
  }
  if (CSS.highlights !== undefined) {
    const highlight = new Highlight(...ranges);
    CSS.highlights.set('search', highlight);
  }

  document.querySelector('main').replaceWith(filteredHome);
}

/* On search submit, replace <main> with the search results. */
document.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  const query = new FormData(event.target).get('query');
  const url = new URL('/search', location.origin);
  url.searchParams.set('q', query);
  route(url.href);
});

/* Focus the search input on '/' or Ctrl + k. */
document.addEventListener('keydown', event => {
  const search = document.querySelector('input');
  const ctrlOrMetaPressed = event.ctrlKey || event.metaKey;
  const isSlash = event.key === '/' && !ctrlOrMetaPressed;
  const isCtrlK = event.key === 'k' && ctrlOrMetaPressed;
  const isTextField = ['TEXTAREA', 'INPUT'].includes(event.target.tagName);
  if ((isSlash || isCtrlK) && !isTextField && document.activeElement !== search) {
    event.preventDefault();
    search.focus();
  }
});

/* Enable pressing spacebar to click <a> links. */
document.addEventListener('keydown', e => {
  if (e.code === 'Space' && e.target?.tagName === 'A') {
    e.preventDefault();
    e.target.click();
  }
});

/* Implement "skip to main" button */
document.querySelector('#skip-to-main').addEventListener('click', e => {
  e.preventDefault();
  e.stopPropagation(); // Block bubbling up to document-wide click handler for client-side routing
  document.querySelector('main').querySelector('a')?.focus(); // Assumes first focusable element is always <a>
});

let navigation;

async function showPage() {
  navigation?.abort();
  navigation = new AbortController();
  const { signal } = navigation;
  try {
    await renderPage(location.pathname, signal);
  } catch (error) {
    if (signal.aborted) return;
    console.error(error);
    const main = document.createElement('main');
    main.innerHTML = '<p class="message" role="alert">Could not load this page. <button>Try again</button></p>';
    main.querySelector('button').addEventListener('click', showPage);
    document.querySelector('main').replaceWith(main);
  }
}

async function renderPage(path, signal) {
  const isHome = path === '/' || path === '/home';
  const isIndex = isHome || path === '/search';
  const skeleton = isIndex ? 'cards-skeleton' : 'article-skeleton';
  document.querySelector('main').replaceWith(globalThis.components.get(skeleton));

  const query = new URLSearchParams(location.search).get('q') ?? '';
  document.querySelector('form').elements.query.value = query;

  // Let HTTP freshness govern the homepage and check new links before showing a 404.
  if (!globalThis.flexIndex || isHome || (!isIndex && !globalThis.metadata.has(path))) {
    const metadata = await fetchPostMetadata(signal);
    if (signal.aborted) return;
    globalThis.metadata = metadata;
    globalThis.flexIndex = buildFlexIndex(metadata);
  }

  if (isIndex) {
    setPageMetadata({
      title: 'ardislu.dev',
      description: 'Notes on web development, crypto, self-hosting, and tech in general.',
      path,
      editUrl: `https://docs.google.com/spreadsheets/d/${sheetId}/edit`
    });

    if (path === '/search' && query) showSearch(query);
    else document.querySelector('main').replaceWith(buildHomeComponent(globalThis.metadata));
    setGridRowEnd(document.querySelector('main'));
    return;
  }

  const post = globalThis.metadata.get(path);
  if (!post) {
    // This route must return a real 404 to avoid loading the SPA again.
    location.replace('/errors/NotFound');
    return;
  }

  setPageMetadata({
    title: post.title,
    description: post.description,
    path,
    editUrl: `https://docs.google.com/document/d/${post.id}/edit`
  });

  const [doc, { buildPostComponent }] = await Promise.all([
    fetchContent(documentsUrl + post.id, signal),
    import('./article.js')
  ]);
  if (!signal.aborted) document.querySelector('main').replaceWith(buildPostComponent(doc, postTimestamp(post)));
}

/* Implement client-side routing. Handles redirect logic. */
function route(href) {
  const url = new URL(href);

  // If the new page is equal to the current page, don't do anything
  if (location.href === url.href) {
    return;
  }
  // Redirect as expected for outside hosts or feeds
  else if (location.origin !== url.origin || ['/atom.xml', '/feed.json'].includes(url.pathname)) {
    location.href = href;
    return;
  }
  // For all other routes, use client-side routing
  else {
    history.pushState({}, '', url);
    showPage();
    // Leave scroll restoration on back/forward to the browser.
    scroll(0, 0);
  }
}

/* Set event handlers for client-side routing. */
globalThis.addEventListener('popstate', showPage);
document.addEventListener('click', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) {
    return; // Use default behavior if any keyboard modifier is applied to the click or it's a special link
  }

  const anchor = e.target.closest('a');
  if (anchor) {
    e.preventDefault();
    route(anchor.href);
  }
});

/* DevTools console help message. */
const ascii =
`┌──────────────────────────────────────────────────────────┐
│                    _       _            _                │
│                   | (_)   | |          | |               │
│       ____ ____ __| |_ ___| |_   _   __| | _____  __     │
│      / _  |  __/ _  | | __| | | | | / _  |/ __| |/ /     │
│     | |_| | | | |_| | |__ | | |_| || |_| |  __| V /      │
│     |_____|_| |_____|_|___|_|_____(_)____|____|__/       │
│                                                          │
│        ardislu.dev: a personal technical blog.           │
└──────────────────────────────────────────────────────────┘`;
function help() {
  console.log(
    ascii.match(/.{60}/g).map(l => l.match(/.{6}/g).map(c => `%c${c}`).join('')).join('\n'),
    ...new Array(100).fill().map((_, i) => `color: hsl(${(i * 36) % 360}deg, 50%, 50%)`)
  );
  console.log('%cPoking around? Here are some globals that might be helpful:', 'font-weight: bold');
  console.table({
    'help()': 'Print this message.',
    'search(str)': 'Search the metadata.',
    'metadata': 'Map of blog post metadata by path.',
    'components': 'Map object containing live HTML elements of all the components used for the site.'
  });
}
globalThis.help = help;

globalThis.components.set('header', document.querySelector('header'));

/* Create the skeleton loaders. */
const cardsSkeleton = document.createElement('main');
cardsSkeleton.classList.add('card-container');
cardsSkeleton.insertAdjacentHTML('beforeend',
  `<article class="card">
    ${'<div class="skeleton-line"></div>'.repeat(5)}
  </article>`.repeat(30));
globalThis.components.set('cards-skeleton', cardsSkeleton);

const articleSkeleton = document.createElement('main');
articleSkeleton.insertAdjacentHTML('beforeend',
  `<article class="post">
    ${'<div class="skeleton-line"></div>'.repeat(25)}
  </article>`);
globalThis.components.set('article-skeleton', articleSkeleton);

/* Inject obfuscated email. To block low-effort scraping. */
const addr = document.querySelector('address > a');
addr.href = atob('bWFpbHRvOmFyZGlzQGFyZGlzbHUuZGV2');
addr.textContent = atob('YXJkaXNAYXJkaXNsdS5kZXY=');

help();
showPage(); // To support direct links to articles

// TODO: arrow key accessibility
