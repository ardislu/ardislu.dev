import { marked } from 'marked';
import hljs from 'highlight.js/lib/core';
import plaintext from 'highlight.js/lib/languages/plaintext';
import diff from 'highlight.js/lib/languages/diff';
import json from 'highlight.js/lib/languages/json';
import yaml from 'highlight.js/lib/languages/yaml';
import xml from 'highlight.js/lib/languages/xml';
import css from 'highlight.js/lib/languages/css';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import bash from 'highlight.js/lib/languages/bash';
import powershell from 'highlight.js/lib/languages/powershell';
import { solidity } from 'highlightjs-solidity';

hljs.registerLanguage('plaintext', plaintext);
hljs.registerLanguage('diff', diff);
hljs.registerLanguage('json', json);
hljs.registerLanguage('yml', yaml);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('html', xml);
hljs.registerLanguage('css', css);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('powershell', powershell);
hljs.registerLanguage('solidity', solidity);

const prefixes = {
  TITLE: '# ',
  SUBTITLE: '',
  HEADING_1: '## ',
  HEADING_2: '### ',
  HEADING_3: '#### ',
  NORMAL_TEXT: ''
};

function markdown(doc) {
  let text = '';
  for (const { paragraph } of doc.body.content) {
    const prefix = prefixes[paragraph?.paragraphStyle?.namedStyleType];
    if (prefix === undefined) continue;
    const content = paragraph.elements.map(element => element.textRun?.content).join('');
    text += `${paragraph.bullet ? '- ' : ''}${prefix}${content}`;
  }
  return text;
}

export function buildPostComponent(doc, timestamp) {
  const post = document.createElement('main');
  post.innerHTML = `<article class="post">${marked(markdown(doc))}</article>`;
  post.querySelector('h1')?.insertAdjacentHTML('afterend', `<p class="subtitle">${timestamp}</p>`);
  post.querySelectorAll('pre code').forEach(code => hljs.highlightElement(code));
  return post;
}
