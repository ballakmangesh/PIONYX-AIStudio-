import assert from 'node:assert/strict';
import { getCategoryFormCopy, getCategoryFormPreset } from '../src/lib/categoryFormConfig';
import {
  MAX_IMAGE_SIZE_BYTES,
  MAX_VIDEO_SIZE_BYTES,
  validateMediaFile,
} from '../src/lib/mediaStorage';
import { INTRO_STORYBOARD_SCENES } from '../src/data/introStoryboard';
import { SUPPORTED_CURRENCIES } from '../src/types/pionyx';
import { DEFAULT_PAYMENT_PROVIDERS_STATUS } from '../src/lib/piSdk';

let passed = 0;

function runTest(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

runTest('Separate NEED and OFFER forms return distinct prompts per category (EN & HI)', () => {
  const needHomeEn = getCategoryFormCopy('Home Services & Daily Repairs', 'NEED', 'en');
  const offerHomeEn = getCategoryFormCopy('Home Services & Daily Repairs', 'OFFER', 'en');
  assert.notEqual(needHomeEn.titleLabel, offerHomeEn.titleLabel);
  assert.match(needHomeEn.priceLabel.toLowerCase(), /budget/);
  assert.match(offerHomeEn.priceLabel.toLowerCase(), /rate|price/);

  const needAgriHi = getCategoryFormCopy('Agriculture & Farming', 'NEED', 'hi');
  const offerAgriHi = getCategoryFormCopy('Agriculture & Farming', 'OFFER', 'hi');
  assert.notEqual(needAgriHi.titleLabel, offerAgriHi.titleLabel);
  assert.ok(needAgriHi.priceLabel.includes('बजट'));
  assert.ok(offerAgriHi.priceLabel.includes('कीमत'));
});

runTest('Category presets assign smart default units for major sectors & custom categories', () => {
  assert.equal(getCategoryFormPreset('Home Services & Daily Repairs').defaultUnit, 'visits');
  assert.equal(getCategoryFormPreset('Construction & Civil Work').defaultUnit, 'sq.ft');
  assert.equal(getCategoryFormPreset('Agriculture & Farming').defaultUnit, 'quintals');
  assert.equal(getCategoryFormPreset('Jobs, Manpower & Workers').defaultUnit, 'workers');
  assert.equal(getCategoryFormPreset('Custom Drone Repair').defaultUnit, 'units');
});

runTest('Media validator accepts photos & videos and enforces size/MIME safety limits', () => {
  const goodPhoto = validateMediaFile({ type: 'image/jpeg', size: 1024 * 500, name: 'site.jpg' });
  assert.equal(goodPhoto.valid, true);
  assert.equal(goodPhoto.kind, 'image');

  const goodVideo = validateMediaFile({ type: 'video/mp4', size: 1024 * 1024 * 8, name: 'demo.mp4' });
  assert.equal(goodVideo.valid, true);
  assert.equal(goodVideo.kind, 'video');

  const oversizedPhoto = validateMediaFile({
    type: 'image/png',
    size: MAX_IMAGE_SIZE_BYTES + 1,
    name: 'huge.png',
  });
  assert.equal(oversizedPhoto.valid, false);

  const oversizedVideo = validateMediaFile({
    type: 'video/mp4',
    size: MAX_VIDEO_SIZE_BYTES + 1,
    name: 'huge.mp4',
  });
  assert.equal(oversizedVideo.valid, false);

  const unsupported = validateMediaFile({
    type: 'application/octet-stream',
    size: 512,
    name: 'malware.bin',
  });
  assert.equal(unsupported.valid, false);
});

runTest('Intro video storyboard provides English and Hindi subtitles & narration for all scenes', () => {
  assert.equal(INTRO_STORYBOARD_SCENES.length, 6);
  for (const scene of INTRO_STORYBOARD_SCENES) {
    assert.ok(scene.en.subtitle.length > 10, `Missing EN subtitle in ${scene.id}`);
    assert.ok(scene.en.narration.length > 20, `Missing EN narration in ${scene.id}`);
    assert.ok(scene.hi.subtitle.length > 10, `Missing HI subtitle in ${scene.id}`);
    assert.ok(scene.hi.narration.length > 20, `Missing HI narration in ${scene.id}`);
  }
});

runTest('Pi-only mode and Pi Testnet / Mainnet lock remain strictly enforced', () => {
  assert.deepEqual(SUPPORTED_CURRENCIES, ['PI']);
  assert.equal(DEFAULT_PAYMENT_PROVIDERS_STATUS.piOnlyMode, true);
  assert.equal(DEFAULT_PAYMENT_PROVIDERS_STATUS.livePaymentsApproved, false);
  assert.equal(DEFAULT_PAYMENT_PROVIDERS_STATUS.providers.PI.sandbox, true);
});

console.log(`\nAll ${passed} PIONYX upgrade verification tests passed.`);
