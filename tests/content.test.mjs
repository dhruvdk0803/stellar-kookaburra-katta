import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { IDEAS } from '../src/content/ideas.ts';
import { posts } from '../src/content/posts.ts';

const exists = (path) => existsSync(new URL(`../public${path}`, import.meta.url));

test('every idea has its photo and leads to a product or a range', () => {
  const ideas = IDEAS.flatMap((group) => group.ideas);
  assert.equal(new Set(ideas.map((idea) => idea.photo)).size, ideas.length);
  for (const idea of ideas) {
    assert.ok(exists(`/images/ideas/${idea.photo}.webp`), idea.photo);
    assert.ok(/^[0-9a-f-]{36}$/.test(idea.product ?? '') !== Boolean(idea.range?.to.startsWith('/shop?')), idea.photo);
  }
});

test('blog pictures exist', () => {
  for (const post of Object.values(posts)) assert.ok(exists(post.image), post.image);
});
