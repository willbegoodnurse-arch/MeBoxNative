import { classifyComposerText, systemMessageForType } from './messageComposer';

const noteIntent = classifyComposerText('buy milk');

if (noteIntent.type !== 'note') {
  throw new Error('Expected plain text to be classified as a note');
}

if (noteIntent.value !== 'buy milk') {
  throw new Error('Expected plain text value to be trimmed and preserved');
}

const httpsIntent = classifyComposerText(' https://docs.expo.dev ');

if (httpsIntent.type !== 'link') {
  throw new Error('Expected http URLs to be classified as links');
}

if (httpsIntent.value !== 'https://docs.expo.dev') {
  throw new Error('Expected URL value to be trimmed');
}

const wwwIntent = classifyComposerText('www.example.com/page');

if (wwwIntent.type !== 'link') {
  throw new Error('Expected www URLs to be classified as links');
}

if (systemMessageForType('note') !== 'Note saved') {
  throw new Error('Expected note confirmation copy');
}

if (systemMessageForType('link') !== 'Link saved') {
  throw new Error('Expected link confirmation copy');
}
