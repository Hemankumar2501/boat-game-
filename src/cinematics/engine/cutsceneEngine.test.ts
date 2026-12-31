import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceCutsceneShot,
  applyEase,
  buildCutsceneSnapshot,
  clampCameraSafe,
  createCutscenePlayer,
  drainCineEvents,
  drainGameEvents,
  getShotStartTime,
  getTotalDuration,
  jumpToShot,
  sampleCutsceneCamera,
  seekCutsceneTime,
  skipCutscene,
  SKIP_HOLD_DURATION_SEC,
  startCutscene,
  stepCutscene,
  updateSkipHold,
} from './cutsceneEngine';
import { OPENING_BELL_CUTSCENE } from '../shots/openingBell';
import type { Cutscene } from './types';

function makeTestCutscene(): Cutscene {
  return {
    id: 'test_scene',
    title: 'Test Scene',
    once: false,
    shots: [
      {
        id: 's1',
        label: 'First',
        duration: 4,
        camera: {
          from: [0, 5, 10],
          to: [0, 5, 20],
          lookFrom: [0, 2, 0],
          lookTo: [0, 3, 0],
          anchor: 'ship',
          fov: [50, 60],
          ease: 'linear',
        },
        line: { who: 'captain', mood: 'smug', text: 'Hold steady!' },
        events: [{ at: 1.5, type: 'sound', data: 'bell' }],
      },
      {
        id: 's2',
        label: 'Second',
        duration: 3,
        waitForInput: true,
        camera: {
          from: [10, 6, 10],
          to: [10, 6, 10],
          lookFrom: [0, 2, 0],
          lookTo: [0, 2, 0],
          anchor: 'ship',
        },
      },
    ],
    onEnd: [
      { type: 'mark_seen', data: { id: 'test_scene' } },
      { type: 'grant_reward', data: { shells: 10 } },
    ],
  };
}

test('skip runs every onEnd event exactly once even halfway through a cutscene', () => {
  const player = createCutscenePlayer();
  const cs = makeTestCutscene();
  startCutscene(player, cs);

  // Advance halfway into shot 1
  for (let i = 0; i < 40; i++) stepCutscene(player, 0.05);
  assert.equal(player.active, true);
  assert.equal(player.shotIndex, 0);

  const onEndEvents = skipCutscene(player);
  assert.equal(player.active, false);
  assert.equal(onEndEvents.length, 2);
  assert.equal(onEndEvents[0].type, 'mark_seen');
  assert.equal(onEndEvents[1].type, 'grant_reward');
  assert.equal(player.seenIds.has('test_scene'), true);

  // Skipping again never double-fires onEnd
  const second = skipCutscene(player);
  assert.equal(second.length, 0);
});

test('holding Esc for 1 second skips and runs every onEnd event', () => {
  const player = createCutscenePlayer();
  startCutscene(player, makeTestCutscene());

  assert.equal(updateSkipHold(player, true, 0.5), false);
  assert.ok(buildCutsceneSnapshot(player).skipHoldProgress >= 0.49);

  // Releasing decays progress without skipping
  assert.equal(updateSkipHold(player, false, 0.1), false);
  assert.ok(buildCutsceneSnapshot(player).skipHoldProgress < 0.5);

  // Holding full duration completes skip and queues all onEnd events
  assert.equal(updateSkipHold(player, true, SKIP_HOLD_DURATION_SEC), true);
  assert.equal(player.active, false);
  const events = drainGameEvents(player);
  assert.equal(events.length, 2);
  assert.equal(events[1].type, 'grant_reward');
});

test('timed shot events fire once and waitForInput pauses until click/Enter', () => {
  const player = createCutscenePlayer();
  startCutscene(player, makeTestCutscene());

  for (let i = 0; i < 35; i++) stepCutscene(player, 0.05); // 1.75s
  const evs1 = drainCineEvents(player);
  assert.equal(evs1.length, 1);
  assert.equal(evs1[0].data, 'bell');

  for (let i = 0; i < 10; i++) stepCutscene(player, 0.05);
  assert.equal(drainCineEvents(player).length, 0);

  // Jump to shot 2 (waitForInput: true)
  jumpToShot(player, 1);
  for (let i = 0; i < 80; i++) stepCutscene(player, 0.05);
  assert.equal(player.active, true);
  assert.equal(player.waitingForInput, true);

  advanceCutsceneShot(player);
  assert.equal(player.active, false);
  assert.equal(drainGameEvents(player).length, 2);
});

test('camera interpolation, seek, and easing match Opening Bell duration', () => {
  assert.equal(getTotalDuration(OPENING_BELL_CUTSCENE), 60);
  assert.equal(getShotStartTime(OPENING_BELL_CUTSCENE, 4), 37);

  const player = createCutscenePlayer();
  startCutscene(player, makeTestCutscene());
  seekCutsceneTime(player, 2.0);
  const cam = sampleCutsceneCamera(player);
  assert.equal(cam.position[2], 15);
  assert.equal(cam.fov, 55);
  assert.ok(Math.abs(applyEase(0.5, 'inOut') - 0.5) < 0.001);
  assert.equal(applyEase(1, 'outExpo'), 1);
});

test('clampCameraSafe keeps camera above waves and outside ship bounding box', () => {
  const out: [number, number, number] = [0, 0, 0];

  // Camera submerged beneath wave height + 1.45 m
  clampCameraSafe(0, -2, 20, 1.5, 0, 0, 0, 0, out);
  assert.ok(out[1] >= 2.95, `Expected y >= 2.95, got ${out[1]}`);

  // Camera placed right inside ship hull center (0, 2, 0)
  clampCameraSafe(0.5, 2.0, 0, 0, 0, 0, 0, 0, out);
  assert.ok(
    Math.abs(out[0]) >= 3.8 || Math.abs(out[2]) >= 10.2 || out[1] >= 11.2,
    `Expected camera pushed outside hull, got [${out.join(', ')}]`,
  );
});
