import assert from 'node:assert/strict';
import { getCategoryFormCopy, getCategoryFormPreset } from '../src/lib/categoryFormConfig';
import {
  MAX_IMAGE_SIZE_BYTES,
  MAX_VIDEO_SIZE_BYTES,
  validateMediaFile,
} from '../src/lib/mediaStorage';
import {
  CINEMA_FINALE_COPY,
  INTRO_SFX_CUES,
  INTRO_TIMELINE_BEATS,
  INTRO_TOTAL_DURATION_SEC,
  getActiveAct,
} from '../src/data/introTimeline';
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

runTest('30-second cinematic intro timeline has synchronized EN/HI subtitles, SFX cues, and exact finale copy', () => {
  assert.equal(INTRO_TOTAL_DURATION_SEC, 30);
  assert.equal(INTRO_TIMELINE_BEATS.length, 5);
  assert.equal(getActiveAct(1), 'ignition');
  assert.equal(getActiveAct(8), 'earth');
  assert.equal(getActiveAct(18), 'logo');
  assert.equal(getActiveAct(27), 'finale');

  for (const beat of INTRO_TIMELINE_BEATS) {
    assert.ok(beat.startSec >= 0 && beat.endSec <= 30);
    assert.ok(beat.en.subtitle.length > 10);
    assert.ok(beat.en.narration.length > 20);
    assert.ok(beat.hi.subtitle.length > 10);
    assert.ok(beat.hi.narration.length > 20);
  }
  for (const cue of INTRO_SFX_CUES) {
    assert.ok(cue.timeSec > 0 && cue.timeSec < 30);
  }

  assert.equal(CINEMA_FINALE_COPY.en.brandLine, 'PIONYX – SMART PIONEER EXCHANGE');
  assert.equal(CINEMA_FINALE_COPY.en.headline, 'EVERY NEED. EVERY OFFER. EVERY OPPORTUNITY.');
  assert.equal(CINEMA_FINALE_COPY.en.subheadline, 'ONE GLOBAL MARKETPLACE FOR EVERYONE.');
});

runTest('Pi-only mode and Pi Testnet / Mainnet lock remain strictly enforced', () => {
  assert.deepEqual(SUPPORTED_CURRENCIES, ['PI']);
  assert.equal(DEFAULT_PAYMENT_PROVIDERS_STATUS.piOnlyMode, true);
  assert.equal(DEFAULT_PAYMENT_PROVIDERS_STATUS.livePaymentsApproved, false);
  assert.equal(DEFAULT_PAYMENT_PROVIDERS_STATUS.providers.PI.sandbox, true);
});

console.log(`\nAll ${passed} PIONYX upgrade verification tests passed.`);
