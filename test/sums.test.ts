/**
 * A phase by sums, against the coffee machine's own readings: the pump's 52 W on top of the milk
 * frothing and the heater, whatever else switched at the same moment.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import type { Sample } from '../src/learn.ts';
import { heldLevels, HindsightSums, ownStep, runsBySums, SUMS_DELAY_MS } from '../src/sums.ts';
import type { SumsEvent } from '../src/sums.ts';

const day = (date: string, readings: [string, number][]): Sample[] =>
  readings.map(([time, watts]) => ({ at: Date.parse(`${date}T${time}+01:00`), watts }));
const seconds = (runs: { from: number; until: number }[]) => runs.map(({ from, until }) => (until - from) / 1000);

// 25.11.2026: a rinse as the milk started, then a coffee of 23 s beside the milk and the heater.
// The rules saw a rinse of 6 s and one of 4.
const coffee = day('2026-11-25', [
  ['08:27:28', 1.9], ['08:27:31', 860.7], ['08:27:32', 1227.8], ['08:27:33', 1225.9], ['08:27:34', 1224.2], ['08:27:35', 914.6],
  ['08:27:36', 19], ['08:27:37', 1.9], ['08:27:41', 1.8], ['08:27:48', 2.8], ['08:27:49', 5.8], ['08:27:50', 8.1],
  ['08:27:51', 7.6], ['08:27:52', 7.3], ['08:27:53', 30.3], ['08:27:54', 319.4], ['08:27:55', 530], ['08:27:57', 546.3],
  ['08:27:58', 547.1], ['08:27:59', 801.7], ['08:28:00', 1754], ['08:28:01', 1761.7], ['08:28:02', 1760.7], ['08:28:03', 1757.6],
  ['08:28:04', 1756.7], ['08:28:05', 1730.7], ['08:28:06', 1704.3], ['08:28:07', 1703.1], ['08:28:08', 1702.7], ['08:28:09', 1702.3],
  ['08:28:10', 1702.6], ['08:28:11', 1703.8], ['08:28:13', 1453.1], ['08:28:14', 507], ['08:28:15', 552.2], ['08:28:16', 554.3],
  ['08:28:17', 554.6], ['08:28:18', 554.9], ['08:28:19', 555.3], ['08:28:20', 555.2], ['08:28:21', 1758.6], ['08:28:22', 1760.3],
  ['08:28:23', 1758.6], ['08:28:24', 1755.5], ['08:28:25', 1755.7], ['08:28:26', 1755.5], ['08:28:27', 1755], ['08:28:28', 1754.8],
  ['08:28:29', 1755.4], ['08:28:31', 1757.3], ['08:28:32', 1757.1], ['08:28:33', 1757.7], ['08:28:34', 1598.4], ['08:28:35', 566.7],
  ['08:28:36', 554.7], ['08:28:37', 553], ['08:28:38', 510.9], ['08:28:39', 501.8], ['08:28:40', 501.4], ['08:28:42', 501.8],
  ['08:28:43', 1266], ['08:28:44', 1705.4],
]);

test('the pump on top of the milk and the heater, by sums: a rinse, then the coffee of 23 s', () => {
  assert.deepEqual(seconds(runsBySums(coffee, 52)), [9, 23]);
});

test("the pump's step, from its own steps beside the milk and the heater", () => {
  const step = ownStep(heldLevels(coffee), 45, 100)!;
  assert.ok(step > 50 && step < 56, String(step));
});

test("the pump's step from rest, before any beside something else", () => {
  const rinse = day('2026-11-25', [['09:00:00', 2], ['09:00:01', 2.1], ['09:00:02', 57], ['09:00:03', 56.5], ['09:00:04', 56.8], ['09:00:09', 2]]);
  assert.equal(Math.round(ownStep(heldLevels(rinse), 45, 100)!), 55);
});

// 17.11.2026: the pump on beside the milk, the heater coming on with it, off beneath it, the heater
// going off as the readings so far end: its moment on the way down is no level beneath.
test('a single reading on the way down is no level the pump stood on', () => {
  const rinse = day('2026-11-17', [
    ['08:17:42', 228.5], ['08:17:43', 468.9], ['08:17:44', 478.1], ['08:17:45', 488.6], ['08:17:46', 489.3], ['08:17:48', 489.7],
    ['08:17:51', 489.7], ['08:17:52', 544.3], ['08:17:53', 544.6], ['08:17:55', 544.1], ['08:17:56', 1087.2], ['08:17:57', 1740],
    ['08:17:58', 1747.5], ['08:17:59', 1752.9], ['08:18:01', 1748.2], ['08:18:02', 1717.7], ['08:18:03', 1694.7], ['08:18:05', 1694.2],
    ['08:18:07', 1691.8], ['08:18:09', 1690.5], ['08:18:10', 1653.7],
  ]);
  assert.deepEqual(seconds(runsBySums(rinse, 54)), [11]);
});

const pump = { name: 'Pumpe', minWatts: 45, maxWatts: 100 };

/** The sums fed reading by reading, as the plugin does, what they tell by then each time. */
function play(sums: HindsightSums, readings: Sample[], until?: number): { at: number; event: SumsEvent }[] {
  const out: { at: number; event: SumsEvent }[] = [];
  for (const { at, watts } of readings) {
    sums.reading(at, watts);
    out.push(...sums.due(at).map((event) => ({ at, event })));
  }
  for (let at = readings.at(-1)!.at + 1000; until !== undefined && at <= until; at += 1000) {
    out.push(...sums.due(at).map((event) => ({ at, event })));
  }
  return out;
}

test('a run the rules told short is corrected, once the levels around it are known', () => {
  const sums = new HindsightSums([pump]);
  const at = (time: string) => Date.parse(`2026-11-25T${time}+01:00`);
  // As the rules had it: on from the second reading in, beside the milk.
  const before = coffee.filter((sample) => sample.at < at('08:28:17'));
  play(sums, before);
  sums.rulesStarted('Pumpe', at('08:28:15'));
  play(sums, coffee.filter((sample) => sample.at >= at('08:28:17')));
  // As the rules had it: 4 s, from where the draw came down from the heater.
  sums.rulesEnded('Pumpe', at('08:28:34'), at('08:28:38'), at('08:28:41'));
  assert.deepEqual(sums.due(at('08:28:42')).filter(({ kind }) => kind === 'end'), []);
  assert.deepEqual(sums.due(at('08:28:41') + SUMS_DELAY_MS), [{ kind: 'end', phase: 'Pumpe', seconds: 23, was: 4 }]);
  // Told once.
  assert.deepEqual(sums.due(at('08:29:00')), []);
});

test('a run the sums see as the rules did is left as it was', () => {
  const sums = new HindsightSums([pump]);
  const at = (time: string) => Date.parse(`2026-11-25T${time}+01:00`);
  play(sums, coffee.filter((sample) => sample.at < at('08:28:17')));
  sums.rulesStarted('Pumpe', at('08:28:15'));
  play(sums, coffee.filter((sample) => sample.at >= at('08:28:17')));
  sums.rulesEnded('Pumpe', at('08:28:15'), at('08:28:38'), at('08:28:41'));
  assert.deepEqual(sums.due(at('08:28:50')), []);
});

// 27.11.2026: the milk, a rinse, the heater; then the pump and the heater on together, the milk
// beside them a moment later, the pump off beneath them both (from 08:17:50). The rules never saw
// it: the clock showed nothing of a rinse of 10 s.
const rinseBeneathMilk = day('2026-11-27', [
  ['08:15:25', 729.9], ['08:15:26', 196.4], ['08:15:27', 469.8], ['08:15:29', 488.5], ['08:15:31', 488.7], ['08:15:32', 489.3],
  ['08:15:33', 489.5], ['08:15:34', 489.8], ['08:15:35', 489.5], ['08:15:36', 489.3], ['08:15:37', 489.2], ['08:15:38', 489.3],
  ['08:15:40', 586.2], ['08:15:41', 1643.6], ['08:15:42', 1708], ['08:15:43', 1708.2], ['08:15:44', 1707.8], ['08:15:45', 1707],
  ['08:15:46', 1706.5], ['08:15:47', 1322.4], ['08:15:48', 513.7], ['08:15:49', 503], ['08:15:50', 501.1], ['08:15:51', 489.5],
  ['08:15:52', 488.9], ['08:15:53', 488.7], ['08:15:54', 489], ['08:15:55', 488.9], ['08:15:56', 488.7], ['08:15:57', 489.2],
  ['08:15:58', 489.1], ['08:15:59', 489], ['08:16:00', 488.9], ['08:16:01', 489.1], ['08:16:03', 489.2], ['08:16:04', 489.1],
  ['08:16:05', 489.4], ['08:16:06', 489.6], ['08:16:07', 1132.1], ['08:16:08', 1709.6], ['08:16:09', 1712.9], ['08:16:10', 1711.1],
  ['08:16:11', 1709.4], ['08:16:12', 1587.1], ['08:16:13', 553.2], ['08:16:14', 502.9], ['08:16:15', 502.7], ['08:16:16', 502.6],
  ['08:16:19', 502.7], ['08:16:20', 502.5], ['08:16:21', 502.1], ['08:16:22', 502.3], ['08:16:23', 502.4], ['08:16:24', 502.2],
  ['08:16:25', 502.1], ['08:16:26', 501.9], ['08:16:27', 502.1], ['08:16:28', 502.3], ['08:16:29', 502], ['08:16:30', 502.3],
  ['08:16:31', 502.6], ['08:16:32', 502.3], ['08:16:33', 502.6], ['08:16:34', 503.4], ['08:16:35', 705], ['08:16:37', 1714.4],
  ['08:16:38', 1714.6], ['08:16:39', 1492.4], ['08:16:40', 1232.6], ['08:16:41', 1231.5], ['08:16:42', 407.7], ['08:16:43', 8.4],
  ['08:16:44', 8.3], ['08:16:45', 8.4], ['08:16:46', 8.3], ['08:16:47', 8.4], ['08:16:51', 26], ['08:16:52', 63.5],
  ['08:16:53', 63.8], ['08:16:55', 63.5], ['08:16:56', 60.8], ['08:16:57', 1231], ['08:16:58', 1287.2], ['08:16:59', 1284.7],
  ['08:17:00', 1281.5], ['08:17:01', 1278.5], ['08:17:02', 1278.6], ['08:17:03', 1225.7], ['08:17:04', 1225.1], ['08:17:05', 1225.2],
  ['08:17:07', 1224.2], ['08:17:08', 1223.2], ['08:17:09', 1223.3], ['08:17:10', 1223.1], ['08:17:11', 1222.5], ['08:17:12', 1222.2],
  ['08:17:13', 1221.6], ['08:17:14', 1018.3], ['08:17:15', 4.9], ['08:17:16', 4.7], ['08:17:17', 4.8], ['08:17:19', 4.7],
  ['08:17:20', 4.8], ['08:17:21', 4.6], ['08:17:22', 4.7], ['08:17:23', 4.9], ['08:17:24', 5], ['08:17:25', 15.8],
  ['08:17:26', 1093], ['08:17:27', 1232.3], ['08:17:28', 1229.2], ['08:17:29', 1228.1], ['08:17:30', 1226.8], ['08:17:31', 1226],
  ['08:17:32', 1111], ['08:17:33', 59.2], ['08:17:34', 4.7], ['08:17:35', 5.1], ['08:17:36', 4.7], ['08:17:38', 4.6],
  ['08:17:39', 5], ['08:17:40', 4.6], ['08:17:41', 4.7], ['08:17:42', 5], ['08:17:43', 4.7], ['08:17:44', 4.8],
  ['08:17:45', 5.1], ['08:17:46', 4.7], ['08:17:47', 5.2], ['08:17:48', 8.1], ['08:17:49', 7.6], ['08:17:50', 977.4],
  ['08:17:51', 1236.6], ['08:17:52', 1289.3], ['08:17:53', 1755.9], ['08:17:54', 1764.6], ['08:17:55', 1764.8], ['08:17:56', 1764.4],
  ['08:17:57', 1734.8], ['08:17:58', 673.7], ['08:17:59', 562.9], ['08:18:00', 549.1], ['08:18:01', 548.7], ['08:18:02', 985.2],
  ['08:18:03', 1744.3], ['08:18:04', 1711.7], ['08:18:05', 1711.1], ['08:18:06', 1711.2], ['08:18:07', 1710.7], ['08:18:08', 1710.2],
  ['08:18:09', 1710.1], ['08:18:10', 1708.6], ['08:18:12', 1707.5], ['08:18:14', 1707.4], ['08:18:15', 974.9], ['08:18:16', 510.3],
  ['08:18:17', 501.3], ['08:18:18', 497.8], ['08:18:19', 498.3], ['08:18:20', 498.5],
]);

test('a run the rules never see is started by sums once its level is held beside the milk, and ended', () => {
  const sums = new HindsightSums([pump]);
  const told = play(sums, rinseBeneathMilk);
  const at = (time: string) => Date.parse(`2026-11-27T${time}+01:00`);
  const rinse = told.filter(({ at: when }) => when >= at('08:17:50'));
  assert.equal(rinse[0]!.event.kind, 'start');
  assert.ok(rinse[0]!.at <= at('08:17:55'), new Date(rinse[0]!.at).toISOString());
  const end = rinse.find(({ event }) => event.kind === 'end')!;
  assert.deepEqual(end.event, { kind: 'end', phase: 'Pumpe', seconds: 10 });
  assert.equal(rinse.length, 2);
  assert.ok(!sums.holdsStart('Pumpe'));
});

test('a run the rules take on after the sums started it is theirs to end', () => {
  const sums = new HindsightSums([pump]);
  const at = (time: string) => Date.parse(`2026-11-27T${time}+01:00`);
  const rinse = day('2026-11-27', [['08:16:50', 8.4], ['08:16:51', 8.3], ['08:16:52', 63.5], ['08:16:53', 63.8]]);
  const told = play(sums, rinse);
  assert.deepEqual(told.map(({ event }) => event), [{ kind: 'start', phase: 'Pumpe', seconds: 1 }]);
  sums.rulesStarted('Pumpe', at('08:16:52'));
  assert.ok(sums.holdsStart('Pumpe'));
  const after = play(sums, day('2026-11-27', [['08:16:55', 63.5], ['08:17:03', 63.4], ['08:17:04', 8.3], ['08:17:05', 8.4]]));
  sums.rulesEnded('Pumpe', at('08:16:52'), at('08:17:04'), at('08:17:07'));
  assert.ok(!sums.holdsStart('Pumpe'));
  assert.deepEqual([...after, ...play(sums, day('2026-11-27', [['08:17:20', 8.3]]), at('08:17:30'))].map(({ event }) => event), []);
});

test('a run the rules never saw, over before the sums could start it, is told at once', () => {
  // The levels beneath only known afterwards: the sums see it on only in hindsight.
  const sums = new HindsightSums([pump]);
  const at = (time: string) => Date.parse(`2026-11-27T${time}+01:00`);
  const readings = day('2026-11-27', [
    ['08:20:00', 5], ['08:20:01', 5], ['08:20:02', 1290], ['08:20:03', 1289], ['08:20:04', 1288], ['08:20:05', 1288], ['08:20:06', 1287],
    ['08:20:07', 1287], ['08:20:08', 1286], ['08:20:09', 1232], ['08:20:10', 1231], ['08:20:11', 1231], ['08:20:12', 1230], ['08:20:13', 5], ['08:20:14', 5],
  ]);
  const told = play(sums, readings, at('08:20:30'));
  sums.reading(at('08:20:31'), 5);
  const ends = told.filter(({ event }) => event.kind === 'end').map(({ event }) => event);
  assert.deepEqual(ends, [{ kind: 'end', phase: 'Pumpe', seconds: 7, missed: true }]);
});

// A step learned before a restart is kept; one outside the band is not taken.
test('steps kept over a restart', () => {
  const sums = new HindsightSums([{ name: 'Pumpe', minWatts: 45, maxWatts: 100 }], { Pumpe: 53.6, Other: 10 });
  assert.deepEqual(sums.steps(), { Pumpe: 53.6 });
  assert.deepEqual(new HindsightSums([{ name: 'Pumpe', minWatts: 45, maxWatts: 100 }], { Pumpe: 17 }).steps(), {});
});

// 1.12.2026, 09:27: the pump a second on its own at 57 W, then the heater beside it; after a
// restart, with the step kept, the clock starts at 4 s, from the pump's own reading.
test('a coffee beside the heater told from the pump alone before it', () => {
  const day = Date.parse('2026-12-01T09:26:00+01:00');
  const at = (s: number) => day + s * 1000;
  const sums = new HindsightSums([{ name: 'Pumpe', minWatts: 45, maxWatts: 100 }], { Pumpe: 54 });
  const readings: [number, number][] = [
    [54, 1238.7], [55, 1237.9], [56, 1236], [57, 1235.7], [58, 1235.2], [59, 1233.8], [60, 1050.2], [61, 37.5],
    [62, 2.1], [63, 2], [65, 1.9], [67, 2], [68, 1.9], [71, 17.7], [72, 56.7], [73, 531.6], [75, 1291.5], [76, 1296.4],
  ];
  const told: { kind: string; seconds: number; at: number }[] = [];
  for (const [s, w] of readings) {
    sums.reading(at(s), w);
    for (const e of sums.due(at(s))) told.push({ kind: e.kind, seconds: e.seconds, at: s });
  }
  const start = told.find((e) => e.kind === 'start');
  assert.ok(start, JSON.stringify(told));
  assert.equal(start.at, 76);
  assert.equal(start.seconds, 4);
});

// 16.12.2026: the heater off and the milk on as the coffee ended.
test('a run goes on to the last reading with the phase on top of the next level', () => {
  const readings = day('2026-12-16', [
    ['08:38:16', 2], ['08:38:17', 1.9], ['08:38:23', 2], ['08:38:25', 2.1], ['08:38:26', 140.5], ['08:38:27', 1234.5],
    ['08:38:28', 1233.1], ['08:38:29', 1231.4], ['08:38:30', 1229.8], ['08:38:31', 1046], ['08:38:32', 37.3], ['08:38:33', 2],
    ['08:38:35', 1.9], ['08:38:38', 2], ['08:38:40', 1.9], ['08:38:41', 2], ['08:38:42', 1.9], ['08:38:43', 2],
    ['08:38:44', 2.1], ['08:38:45', 2], ['08:38:47', 19.7], ['08:38:48', 57.4], ['08:38:49', 57.8], ['08:38:50', 57.7],
    ['08:38:51', 57.4], ['08:38:52', 336.6], ['08:38:53', 1269.5], ['08:38:54', 1288.5], ['08:38:55', 1285.4], ['08:38:56', 1281.7],
    ['08:38:57', 1281.3], ['08:38:58', 1281.2], ['08:38:59', 1284.8], ['08:39:00', 1283.4], ['08:39:01', 1282.1], ['08:39:02', 1280.1],
    ['08:39:03', 1570.1], ['08:39:04', 1030.5], ['08:39:05', 549.8], ['08:39:06', 488.6], ['08:39:07', 487.7], ['08:39:08', 487.9],
    ['08:39:11', 488.4], ['08:39:12', 489.2], ['08:39:13', 489.8], ['08:39:14', 1686.7], ['08:39:15', 1703.9], ['08:39:16', 1707.9],
    ['08:39:17', 1706.5], ['08:39:18', 1704.4], ['08:39:19', 1703.3], ['08:39:20', 1704.9], ['08:39:21', 501.8], ['08:39:22', 501],
    ['08:39:23', 493.9], ['08:39:24', 492.4], ['08:39:25', 492.2],
  ]);
  assert.deepEqual(seconds(runsBySums(readings, 55)), [18]);
});

// 17.12.2026: the milk and the heater coming on, one after the other, as the coffee began.
test('a run begins with the phase alone, though two others come on over it', () => {
  const readings = day('2026-12-17', [
    ['09:08:30', 2.1], ['09:08:31', 1245], ['09:08:33', 1246.1], ['09:08:34', 1244.5], ['09:08:35', 1242.3], ['09:08:36', 1099.2],
    ['09:08:37', 48.5], ['09:08:38', 2], ['09:08:52', 3.4], ['09:08:53', 4], ['09:08:54', 8.2], ['09:08:55', 8.1],
    ['09:08:56', 43], ['09:08:57', 64.2], ['09:08:58', 223.9], ['09:08:59', 537.5], ['09:09:00', 564.3], ['09:09:01', 1649.8],
    ['09:09:02', 1780.4], ['09:09:03', 1779.9], ['09:09:04', 1778.7], ['09:09:06', 1776.5], ['09:09:07', 1772.9], ['09:09:08', 1772.4],
    ['09:09:09', 1771.7], ['09:09:10', 1771], ['09:09:11', 1771.2], ['09:09:12', 1658.1], ['09:09:13', 555.1], ['09:09:14', 548.7],
    ['09:09:15', 547.2], ['09:09:16', 547], ['09:09:17', 547.9], ['09:09:18', 547.6], ['09:09:19', 548.1], ['09:09:21', 548.4],
    ['09:09:22', 1071.5], ['09:09:23', 1722.8], ['09:09:24', 1728.3], ['09:09:25', 1726.8], ['09:09:26', 1723.7], ['09:09:27', 1724],
    ['09:09:28', 1723.3], ['09:09:29', 1431.8], ['09:09:30', 503.5], ['09:09:31', 497], ['09:09:33', 497.3], ['09:09:34', 497.4],
    ['09:09:35', 497], ['09:09:36', 497.6], ['09:09:37', 497.4], ['09:09:39', 496.8], ['09:09:40', 497.2], ['09:09:42', 497.4],
    ['09:09:43', 496.8], ['09:09:44', 497.1], ['09:09:45', 497.2],
  ]);
  assert.deepEqual(seconds(runsBySums(readings, 55)), [27]);
});

// 21.12.2026: 1316 W for a moment as the heater went off and the milk came on.
test('a single reading before a level held without the phase is no start', () => {
  const readings = day('2026-12-21', [
    ['12:31:50', 2], ['12:31:52', 1.9], ['12:31:53', 2], ['12:31:57', 2.1], ['12:31:58', 2], ['12:31:59', 1.9],
    ['12:32:01', 2.1], ['12:32:02', 2], ['12:32:06', 3], ['12:32:07', 3.3], ['12:32:08', 3.6], ['12:32:09', 785.2],
    ['12:32:10', 1271.4], ['12:32:11', 1270.9], ['12:32:12', 1266.7], ['12:32:13', 1316], ['12:32:14', 1021.6], ['12:32:15', 488],
    ['12:32:16', 487.8], ['12:32:17', 531.2], ['12:32:18', 543.4], ['12:32:19', 543.5], ['12:32:20', 543.4], ['12:32:21', 543.3],
    ['12:32:22', 542.9], ['12:32:23', 542.6], ['12:32:24', 662.3], ['12:32:25', 1782.7], ['12:32:26', 1791.4], ['12:32:27', 1792.7],
    ['12:32:28', 1790.7], ['12:32:29', 1788.8], ['12:32:30', 1788.5], ['12:32:32', 1788.6], ['12:32:33', 1638.8], ['12:32:34', 599],
    ['12:32:35', 553.7], ['12:32:36', 541.7], ['12:32:37', 540.8], ['12:32:38', 540.9], ['12:32:39', 541], ['12:32:40', 541.4],
    ['12:32:41', 541.2], ['12:32:42', 536.4], ['12:32:43', 491.6], ['12:32:44', 1725.3], ['12:32:45', 1735.7], ['12:32:46', 1742.3],
    ['12:32:47', 1738.8], ['12:32:48', 1737.8], ['12:32:49', 1737.6], ['12:32:50', 568.1], ['12:32:51', 501.9], ['12:32:52', 493.5],
    ['12:32:53', 492.9], ['12:32:54', 492.8],
  ]);
  assert.deepEqual(seconds(runsBySums(readings, 55)), [26]);
});
