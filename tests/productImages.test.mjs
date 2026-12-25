import assert from 'node:assert/strict';
import test from 'node:test';
import { getProductImages, getProductPrimaryImage, getSavedVariantImage, getThumbnail, getVariantDisplayImage } from '../src/lib/productImages.ts';

test('new gallery image wins over a legacy primary image and old variant image', () => {
  const product = {
    images: ['https://example.test/new.jpg'],
    image_url: 'https://example.test/old.jpg',
    variants: [{ image: 'https://example.test/old.jpg', is_default: true }],
  };
  assert.equal(getProductPrimaryImage(product), 'https://example.test/new.jpg');
  assert.deepEqual(getProductImages(product), ['https://example.test/new.jpg']);
});

test('legacy image and placeholder remain available when no gallery exists', () => {
  assert.deepEqual(getProductImages({ image_url: '/legacy.jpg' }), ['/legacy.jpg']);
  assert.deepEqual(getProductImages({ images: ['', null] }), ['/placeholder.svg']);
});

test('removed gallery image cannot remain attached to a saved option', () => {
  assert.equal(getSavedVariantImage('/old.jpg', ['/new.jpg']), undefined);
  assert.equal(getSavedVariantImage('/new.jpg', ['/new.jpg']), '/new.jpg');
});

test('a shared imported option photo does not replace the current product photo', () => {
  const options = [{ image: '/old-generic.jpg' }, { image: '/old-generic.jpg' }];
  assert.equal(getVariantDisplayImage(options[1], options, '/new-product.jpg'), '/new-product.jpg');
});

test('a distinct photo for a selected option still appears', () => {
  const options = [{ image: '/small.jpg' }, { image: '/large.jpg' }];
  assert.equal(getVariantDisplayImage(options[1], options, '/product.jpg'), '/large.jpg');
  assert.equal(getVariantDisplayImage({ image: '/only-photo.jpg' }, [{ image: '/only-photo.jpg' }], '/placeholder.svg'), '/only-photo.jpg');
});

test('small copies are used only for our own product photos', () => {
  assert.equal(getThumbnail('/images/products/acrylic/rm-6123-dasru.png'), '/images/thumbs/products/acrylic/rm-6123-dasru.webp');
  assert.equal(getThumbnail('/images/ebco/ebco-10a.jpg'), '/images/thumbs/ebco/ebco-10a.webp');
  assert.equal(getThumbnail('/media/products/a1.webp'), '/media/products/a1.thumb.webp');
  assert.equal(getThumbnail('/placeholder.svg'), '/placeholder.svg');
  assert.equal(getThumbnail('https://havells.com/media/a.jpg'), 'https://havells.com/media/a.jpg');
});
