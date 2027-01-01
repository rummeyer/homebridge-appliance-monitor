import type { PlatformConfig } from 'homebridge';
import { ManualPairingCodeCodec, QrPairingCodeCodec } from '@matter/main/types';

import type { CycleParams } from './cycle.ts';
import { DEFAULT_MIN_SECONDS } from './phases.ts';
import type { PhaseConfig } from './phases.ts';

/** One plug, as configured in Homebridge's config.json. */
export interface DeviceConfig {
  /**
   * What the plug is called in the log and in the recording.
   *
   * Also the key under which the plug's Matter node ID is remembered once it
   * is paired, so renaming a plug means pairing it again.
   */
  name: string;
  /**
   * The setup code the Home app shows under "Turn On Pairing Mode" — eleven
   * digits, with or without the dashes — or an `MT:` QR payload.
   *
   * Only needed until the plug is paired. The Home app keeps the pairing
   * window open for fifteen minutes, so Homebridge has to be restarted with
   * the code in place inside that time.
   */
  pairingCode?: string;
  /**
   * Readings over MQTT instead of a Matter pairing: the topic a plug
   * publishes its power to, a JSON object or a number of watts — a Shelly's
   * own `<id>/status/switch:0`, or what a script on it sends more often.
   * Needs MQTT switched on; a pairing code is then not used.
   */
  mqttTopic?: string;
  /** Where the watts are in a JSON payload, `a.b` for one inside another; `apower`, a Shelly's, if not set. */
  mqttPowerKey?: string;
  /** Where the relay is, true when switched on; `output`, a Shelly's, if not set. */
  mqttRelayKey?: string;
  /**
   * A topic saying whether the plug is connected — true or false, online or
   * offline: a Shelly's `<id>/online`, which the broker sets to false when it
   * goes. Without one it counts as connected from its first reading.
   */
  mqttOnlineTopic?: string;
  /**
   * Another appliance whose pairing this one shares, instead of a pairing
   * code of its own: for a device behind a Matter bridge, which is paired
   * once and carries many devices. See bridged.ts.
   */
  pairedWith?: string;
  /**
   * Which device of a bridge — or channel of a plug with several — this
   * appliance follows: the bridged device's UniqueID, which stays when the
   * bridge renumbers its endpoints. Without it, every reading counts.
   */
  deviceId?: string;
  /** The same by endpoint number, for a device that has no UniqueID. */
  endpoint?: number;
  /**
   * Another appliance whose plug measures this one too: a lamp with a power
   * reading of its own, say, plugged into a metered socket strip. It keeps
   * its own figures, but is left out of every total, where it would
   * otherwise be counted twice.
   */
  partOf?: string;
  /**
   * The icon of its tile in the dashboard's Home look: "tv", "washer",
   * "dryer" and so on, from the list in homebridge-ui/public/icons.js. An
   * outlet if not set, or not one of them. HomeKit is not changed by it.
   */
  icon?: string;
  /** A Running switch in HomeKit, on while the appliance runs. On by default. */
  runningSwitch?: boolean;
  /**
   * How Running is shown: a switch (the default), an occupancy sensor, which
   * reads better for a desk — taken while it draws power, free when not —
   * an outlet, for the outlet's icon, or a faucet, for what runs with water.
   * All only show; tapping changes nothing.
   */
  runningAs?: RunningAs;
  /**
   * An Overtime sensor in HomeKit, which turns on once the appliance has
   * been running this many minutes in one go — a TV on all night, a long
   * day at a desk — and off when it finishes. None if not set.
   */
  overtimeMinutes?: number;
  /**
   * An Idle sensor in HomeKit, which turns on once the appliance has not
   * run for this many minutes, whatever it draws — a PC asleep, a TV in
   * standby, a desk left on overnight — and off when it runs again or the
   * plug's relay is switched off. None if not set.
   */
  idleMinutes?: number;
  /**
   * What Idle counts from instead: the end of the last time this phase
   * ran — 10 minutes after the last coffee drawn, say, for a coffee machine
   * keeping itself warm, which never stops running. Off again when the
   * phase runs again or the plug's relay is switched off.
   */
  idleFrom?: string;
  /**
   * With idleFrom: Idle starts counting only after that phase lasted at least this many
   * seconds — a coffee drawn, not a rinse or the pump at switch-on (2.12.2026: 6 s at
   * switch-on, rinses 7–13 s, a shot about 20 s). Shorter, it does not start the count; one
   * already counting goes on from its end, as after any other phase.
   */
  idleFromSeconds?: number;
  /**
   * MQTT messages sent when one of its phases starts or ends, to any topic:
   * a command to a display, say. Needs MQTT switched on.
   */
  messages?: PhaseMessage[];
  /**
   * Fixed values instead of learned ones, each on its own. Anything left out
   * is learned from the appliance's cycles.
   */
  thresholds?: Partial<CycleParams>;
  /** What the appliance is doing inside a cycle, by power band. See phases.ts. */
  phases?: PhaseConfig[];
  /**
   * Ask the plug for its power this often, in seconds, as well as listening
   * for what it reports. For plugs that report too seldom to see something
   * short; each ask is a message over the network, so only where needed.
   */
  pollSeconds?: number;
}

export const MIN_POLL_SECONDS = 2;

export type RunningAs = 'switch' | 'occupancy' | 'outlet' | 'faucet';
export const RUNNING_AS: readonly RunningAs[] = ['switch', 'occupancy', 'outlet', 'faucet'];

/** Whether the appliance has a Running switch; the earlier sensor setting counts too. */
export const showsRunning = (device: DeviceConfig): boolean => currentDevice(device).runningSwitch !== false;

/**
 * Today's name of a device's setting, and what earlier versions called it.
 * The settings page renames them as it opens (migrate.js, which this
 * matches), so the next Save writes today's; until then both are read.
 */
const DEVICE_KEYS: [string, string[]][] = [
  ['overtimeMinutes', ['leftOnMinutes']], // Left On, 1.7.0
  ['idleMinutes', ['idleOnMinutes']], // Idle On, until 1.12
  ['idleFrom', ['idleOnFrom']],
  ['runningSwitch', ['runningSensor']], // when Running was a sensor
];
const PHASE_KEYS: [string, string[]][] = [
  ['onAfterSeconds', ['minSeconds']],
  ['offAfterSeconds', ['holdSeconds']],
  ['shorterThanSeconds', ['maxSeconds']],
];
/**
 * No longer used: the Finished switch and the sensor before it — Running
 * going off is the appliance finishing — and when Finished went back to Off.
 */
const GONE_DEVICE_KEYS = ['finishedSwitch', 'finishedSensor', 'finishedReset', 'finishedResetMinutes'];
/** Counts as switches, each with what it was called before: by difference over coming down. */
const COUNTS_SWITCHES: [Counts, string[]][] = [
  ['byDifference', ['byDifference', 'offOnDrop', 'offBelow']], // offOnDrop in 1.20, offBelow in 1.18 and 1.19
  ['comingDown', ['onDown', 'rampDown', 'fromAbove']], // rampDown in 1.1.1, fromAbove in 1.1.0
];

/** What a phase counts, as the settings page offers it; see PhaseConfig.onDown and byDifference. */
export type Counts = 'always' | 'comingDown' | 'byDifference';
export const COUNTS: readonly Counts[] = ['always', 'comingDown', 'byDifference'];

type Settings = Record<string, unknown>;

function renamed(settings: Settings, keys: [string, string[]][]): Settings {
  const result = { ...settings };
  for (const [now, before] of keys) {
    for (const old of before) {
      if (old in result) {
        if (result[now] === undefined) {
          result[now] = result[old];
        }
        delete result[old];
      }
    }
  }
  return result;
}

/** A phase as saved, under today's names. */
export function currentPhase(phase: Settings): Settings {
  const result = renamed(phase, PHASE_KEYS);
  const switches = COUNTS_SWITCHES.flatMap(([, keys]) => keys).filter((key) => key in result);
  if (switches.length > 0) {
    if (result.counts === undefined) {
      const on = COUNTS_SWITCHES.find(([, keys]) => keys.some((key) => result[key] === true));
      if (on) {
        result.counts = on[0];
      }
    }
    for (const key of switches) {
      delete result[key];
    }
  }
  return result;
}

/** A device's settings under today's names, whatever version saved them; those no longer used left out. */
export function currentDevice<T extends object>(device: T): T {
  if (device === null || typeof device !== 'object') {
    return device;
  }
  const result = renamed(device as Settings, DEVICE_KEYS);
  for (const key of GONE_DEVICE_KEYS) {
    delete result[key];
  }
  const thresholds = result.thresholds;
  if (thresholds && typeof thresholds === 'object' && 'offWatts' in thresholds) {
    const { offWatts: _gone, ...rest } = thresholds as Settings;
    if (Object.keys(rest).length > 0) {
      result.thresholds = rest;
    } else {
      delete result.thresholds;
    }
  }
  if (Array.isArray(result.phases)) {
    result.phases = result.phases.map((phase: unknown) => (phase && typeof phase === 'object' ? currentPhase(phase as Settings) : phase));
  }
  return result as T;
}

/** Whether a device shows anything in HomeKit; one with nothing is only counted. */
export function showsInHomeKit(device: DeviceConfig): boolean {
  return (
    showsRunning(device) ||
    usableMinutes(device, 'overtime').minutes !== undefined ||
    usableMinutes(device, 'idleOn').minutes !== undefined ||
    usablePhases(device).phases.some((phase) => phase.sensor !== false)
  );
}

export type MatterLogLevel = 'debug' | 'info' | 'notice' | 'warn' | 'error';

export interface ApplianceMonitorPlatformConfig extends PlatformConfig {
  devices?: DeviceConfig[];
  /**
   * Write every power reading to a CSV file next to the pairing data.
   * On by default: the state machine that comes next is tuned on a recording
   * of a real wash cycle, and this is where that recording comes from.
   */
  recordPower?: boolean;
  /** How many days of recordings to keep, one file each. */
  recordDays?: number;
  /** How much of matter.js's own logging reaches the Homebridge log. */
  matterLogLevel?: MatterLogLevel;
  /**
   * A read-only page with each appliance's power and statistics, to be
   * opened in a browser without logging in to Homebridge. Off by default.
   */
  dashboard?: boolean;
  /** Its port; DEFAULT_DASHBOARD_PORT if not set. */
  dashboardPort?: number;
  /** Each appliance's state as MQTT topics; see mqtt.ts. Off by default. */
  mqtt?: boolean;
  /** The broker; DEFAULT_MQTT_URL if not set. A login goes in it: mqtt://user:password@host. */
  mqttUrl?: string;
  /** The first level of every topic; DEFAULT_MQTT_PREFIX if not set. */
  mqttPrefix?: string;
  /** Show what electricity cost on the statistics, from the price below. Off by default. */
  pricing?: boolean;
  /** What a kWh costs, in cents: the statistics show what each used cost. */
  centsPerKwh?: number;
  /** The electricity contract's fixed fee per month, for the statistics' total. */
  baseFeePerMonth?: number;
  /** What the prices are in; DEFAULT_CURRENCY if not set. */
  currency?: string;
}

export const DEFAULT_CURRENCY = 'EUR';

/** What electricity costs, for the statistics: see usablePrice. */
export interface Price {
  /** In the currency, per kWh; none if not set. */
  perKwh: number | null;
  /** The fixed fee per month; none if not set. */
  perMonth: number | null;
  currency: string;
}

/** The price as set, or none with pricing off, or neither a price per kWh nor a fee set. */
export function usablePrice(config: Pick<ApplianceMonitorPlatformConfig, 'pricing' | 'centsPerKwh' | 'baseFeePerMonth' | 'currency'>): Price | undefined {
  if (config.pricing !== true) {
    return undefined;
  }
  const amount = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null);
  const cents = amount(config.centsPerKwh);
  const perMonth = amount(config.baseFeePerMonth);
  if (cents === null && perMonth === null) {
    return undefined;
  }
  const currency = typeof config.currency === 'string' && config.currency.trim() ? config.currency.trim() : DEFAULT_CURRENCY;
  return { perKwh: cents === null ? null : cents / 100, perMonth, currency };
}

export const DEFAULT_DASHBOARD_PORT = 8582;

/**
 * The dashboard's port, or none when it is off, and why there is none if one
 * was asked for. On when switched on — or, as 1.2.0 had no switch, when only
 * a port is set. A port that is no port turns it off rather than costing the
 * plugin.
 */
export function usableDashboardPort(config: ApplianceMonitorPlatformConfig): { port: number | undefined; problem?: string } {
  const { dashboard, dashboardPort } = config;
  const portSet = dashboardPort !== undefined && dashboardPort !== null;
  if (!(dashboard ?? portSet)) {
    return { port: undefined };
  }
  if (!portSet) {
    return { port: DEFAULT_DASHBOARD_PORT };
  }
  if (!Number.isInteger(dashboardPort) || dashboardPort < 1 || dashboardPort > 65535) {
    return { port: undefined, problem: `dashboardPort ${String(dashboardPort)} is not a port from 1 to 65535; no dashboard` };
  }
  return { port: dashboardPort };
}

export const DEFAULT_MQTT_URL = 'mqtt://localhost:1883';
export const DEFAULT_MQTT_PREFIX = 'appliance-monitor';

/**
 * The broker and the topics' prefix, or none when MQTT is off, and why there
 * is none if it was asked for. As with the dashboard, a setting that cannot
 * work turns MQTT off rather than costing the plugin.
 */
export function usableMqtt(config: ApplianceMonitorPlatformConfig): { url?: string; prefix?: string; problem?: string } {
  if (config.mqtt !== true) {
    return {};
  }
  const url = typeof config.mqttUrl === 'string' && config.mqttUrl.trim() ? config.mqttUrl.trim() : DEFAULT_MQTT_URL;
  if (!/^(mqtts?|wss?):\/\/[^/\s]+/.test(url)) {
    // Not repeated: it may hold a password.
    return { problem: 'mqttUrl is no broker address like mqtt://host:1883; no MQTT' };
  }
  const prefix = typeof config.mqttPrefix === 'string' && config.mqttPrefix.trim() ? config.mqttPrefix.trim().replace(/\/+$/, '') : DEFAULT_MQTT_PREFIX;
  if (/[+#\0]/.test(prefix) || prefix.startsWith('/')) {
    return { problem: `mqttPrefix ${prefix} has a wildcard or starts with /; no MQTT` };
  }
  return { url, prefix };
}

export const MATTER_LOG_LEVELS: readonly MatterLogLevel[] = ['debug', 'info', 'notice', 'warn', 'error'];

/** What a pairing code tells the controller: whom to look for, and the secret. */
export interface PairingData {
  passcode: number;
  identifier: { shortDiscriminator: number } | { longDiscriminator: number };
}

/**
 * Reads the code the Home app shows, or a QR payload.
 *
 * Returns undefined for anything that is not a valid code — the codecs check
 * the check digit and reject the trivial passcodes, so a typo is caught here
 * rather than after half a minute of discovery.
 */
export function parsePairingCode(code: string): PairingData | undefined {
  const trimmed = code.trim();
  try {
    if (/^MT:/i.test(trimmed)) {
      const [data] = QrPairingCodeCodec.decode(trimmed.toUpperCase());
      if (!data) {
        return undefined;
      }
      return { passcode: data.passcode, identifier: { longDiscriminator: data.discriminator } };
    }

    const digits = trimmed.replace(/[\s-]/g, '');
    if (!/^(\d{11}|\d{21})$/.test(digits)) {
      return undefined;
    }
    const data = ManualPairingCodeCodec.decode(digits);
    if (data.shortDiscriminator === undefined) {
      return undefined;
    }
    return { passcode: data.passcode, identifier: { shortDiscriminator: data.shortDiscriminator } };
  } catch {
    return undefined;
  }
}

/** A topic to listen to: one exactly, so no wildcards, and none starting with "/". */
const isTopic = (topic: unknown): boolean => typeof topic === 'string' && topic.trim() !== '' && !/[+#\0]/.test(topic) && !topic.trim().startsWith('/');

/** The topic an appliance's readings come from over MQTT, if they do. */
export const readingsTopic = (device: DeviceConfig): string | undefined =>
  typeof device.mqttTopic === 'string' && device.mqttTopic.trim() ? device.mqttTopic.trim() : undefined;

/** Returns a message per problem, or none when the device can be used. */
export function validateDeviceConfig(device: unknown, index: number): string[] {
  if (device === null || typeof device !== 'object') {
    return [`devices[${index}] is not an object`];
  }
  const { name, pairingCode, thresholds, runningAs, pairedWith, deviceId, endpoint, mqttTopic, mqttOnlineTopic, mqttPowerKey, mqttRelayKey } =
    device as Partial<DeviceConfig>;
  const label = typeof name === 'string' && name.trim() ? `"${name}"` : `devices[${index}]`;
  const problems: string[] = [];

  if (typeof name !== 'string' || name.trim() === '') {
    problems.push(`${label} has no name`);
  }
  if (pairingCode !== undefined && pairingCode !== '') {
    if (typeof pairingCode !== 'string' || parsePairingCode(pairingCode) === undefined) {
      problems.push(`${label} has a pairing code that is not a valid Matter setup code`);
    }
  }
  for (const [key, topic] of [['mqttTopic', mqttTopic], ['mqttOnlineTopic', mqttOnlineTopic]] as const) {
    if (topic !== undefined && topic !== null && topic !== '' && !isTopic(topic)) {
      problems.push(`${label} has an ${key} that is no MQTT topic: no wildcards, not starting with /`);
    }
  }
  for (const [key, value] of [['mqttPowerKey', mqttPowerKey], ['mqttRelayKey', mqttRelayKey]] as const) {
    if (value !== undefined && value !== null && typeof value !== 'string') {
      problems.push(`${label} has an ${key} that is not text`);
    }
  }
  if (pairedWith !== undefined && pairedWith !== null && (typeof pairedWith !== 'string' || !pairedWith.trim())) {
    problems.push(`${label} has a pairedWith that is no appliance name`);
  }
  if (deviceId !== undefined && deviceId !== null && typeof deviceId !== 'string') {
    problems.push(`${label} has a deviceId that is not text`);
  }
  if (endpoint !== undefined && endpoint !== null && (!Number.isInteger(endpoint) || endpoint < 0)) {
    problems.push(`${label} has an endpoint that is not an endpoint number`);
  }
  if (runningAs !== undefined && runningAs !== null && !RUNNING_AS.includes(runningAs)) {
    problems.push(`${label} has an unknown runningAs "${String(runningAs)}"`);
  }
  if (thresholds !== undefined && thresholds !== null) {
    for (const [key, value] of Object.entries(thresholds)) {
      if (value !== undefined && value !== null && (typeof value !== 'number' || !(value >= 0))) {
        problems.push(`${label} has a threshold ${key} that is not a number of 0 or more`);
      }
    }
  }
  return problems;
}

/**
 * How often to ask the plug, and why that differs from the config if it
 * does. Too short an interval is lengthened to the shortest allowed rather
 * than costing the whole plug, as a typo in the settings would otherwise
 * stop it being watched at all; one that is not a number means only
 * listening.
 */
export function usablePollSeconds(device: DeviceConfig): { pollSeconds: number | undefined; problem?: string } {
  const { name, pollSeconds } = device;
  if (pollSeconds === undefined || pollSeconds === null) {
    return { pollSeconds: undefined };
  }
  if (typeof pollSeconds !== 'number' || !Number.isFinite(pollSeconds)) {
    return { pollSeconds: undefined, problem: `"${name}" has a pollSeconds that is not a number; only listening` };
  }
  if (pollSeconds < MIN_POLL_SECONDS) {
    return {
      pollSeconds: MIN_POLL_SECONDS,
      problem: `"${name}" has pollSeconds ${pollSeconds}; asking every ${MIN_POLL_SECONDS} s, the shortest allowed`,
    };
  }
  return { pollSeconds };
}

/**
 * The phase Idle counts from, if one is set and is one of the
 * appliance's phases, and why not if it was set but is not.
 */
export function usableIdleOnFrom(device: DeviceConfig, phases: PhaseConfig[]): { from: string | undefined; problem?: string } {
  const { name, idleFrom } = currentDevice(device);
  if (idleFrom === undefined || idleFrom === null || idleFrom === '') {
    return { from: undefined };
  }
  const from = typeof idleFrom === 'string' ? idleFrom.trim() : '';
  if (!phases.some((phase) => phase.name.trim() === from)) {
    return { from: undefined, problem: `"${name}" has an idleFrom that is none of its phases; Idle counts from when it stops running` };
  }
  return { from };
}

/** The least length of the idleFrom phase that starts Idle counting, if set and usable. */
export function usableIdleFromSeconds(device: DeviceConfig): { seconds: number | undefined; problem?: string } {
  const { name, idleFromSeconds } = device;
  if (idleFromSeconds === undefined || idleFromSeconds === null || (idleFromSeconds as unknown) === '') {
    return { seconds: undefined };
  }
  const seconds = Number(idleFromSeconds);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return { seconds: undefined, problem: `"${name}" has an idleFromSeconds that is not a number above 0; any length counts` };
  }
  return { seconds };
}

export interface PhaseMessage {
  /** One of the appliance's phases, by name. */
  phase: string;
  when: 'start' | 'end';
  topic: string;
  /** Sent as written, with {appliance}, {phase}, {duration} and {seconds} filled in; see fillMessage in mqtt.ts. */
  payload?: string;
}

/**
 * The MQTT messages of a device that can be sent, and why any others
 * cannot. A message that is wrong costs that message; an empty line, as the
 * settings page may save one, is skipped without a word.
 */
export function usableMessages(device: DeviceConfig, phases: PhaseConfig[], mqtt: boolean): { messages: PhaseMessage[]; problems: string[] } {
  const messages: PhaseMessage[] = [];
  const problems: string[] = [];
  const list: unknown = device.messages;
  if (list === undefined || list === null) {
    return { messages, problems };
  }
  if (!Array.isArray(list)) {
    return { messages, problems: [`"${device.name}" has messages that are not a list`] };
  }
  for (const [index, entry] of list.entries()) {
    const { phase, when, topic, payload } = (entry ?? {}) as Partial<Record<keyof PhaseMessage, unknown>>;
    const name = typeof phase === 'string' ? phase.trim() : '';
    const to = typeof topic === 'string' ? topic.trim() : '';
    if (!to && (payload === undefined || payload === null || payload === '')) {
      continue;
    }
    const what = `"${device.name}" message ${index + 1}${to ? ` to ${to}` : ''}`;
    const wrong: string[] = [];
    if (!phases.some((p) => p.name.trim() === name)) {
      wrong.push(name ? `is for ${name}, which is none of its phases` : 'has no phase');
    }
    if (when !== 'start' && when !== 'end') {
      wrong.push('is sent neither at the start nor at the end');
    }
    if (!to) {
      wrong.push('has no topic');
    } else if (/[+#\0]/.test(to)) {
      wrong.push('has a wildcard in its topic');
    }
    if (payload !== undefined && payload !== null && typeof payload !== 'string') {
      wrong.push('has a payload that is not text');
    }
    if (wrong.length > 0) {
      problems.push(`${what} ${wrong.join(', and ')}`);
      continue;
    }
    messages.push({ phase: name, when: when as PhaseMessage['when'], topic: to, ...(typeof payload === 'string' ? { payload } : {}) });
  }
  if (messages.length > 0 && !mqtt) {
    problems.push(`"${device.name}" has MQTT messages, but MQTT is off; none are sent`);
    return { messages: [], problems };
  }
  return { messages, problems };
}

/** The sensors that turn on after a time: running too long, or not running for long. */
export type TimedSensor = 'overtime' | 'idleOn';

export const TIMED_SENSORS: Record<TimedSensor, { key: 'overtimeMinutes' | 'idleMinutes'; label: string }> = {
  overtime: { key: 'overtimeMinutes', label: 'Overtime' },
  idleOn: { key: 'idleMinutes', label: 'Idle' },
};

/**
 * After how many minutes the sensor turns on, if it is wanted, and why not
 * if it was set but is no number of minutes. Wrong costs only the sensor,
 * not the plug.
 */
export function usableMinutes(device: DeviceConfig, sensor: TimedSensor): { minutes: number | undefined; problem?: string } {
  const { key, label } = TIMED_SENSORS[sensor];
  const minutes = currentDevice(device)[key];
  if (minutes === undefined || minutes === null) {
    return { minutes: undefined };
  }
  if (typeof minutes !== 'number' || !(minutes > 0) || !Number.isFinite(minutes)) {
    return { minutes: undefined, problem: `"${device.name}" has an ${key} that is not a number above 0; no ${label} sensor` };
  }
  return { minutes };
}

/**
 * The phases of a device that can be used, and why any others cannot.
 *
 * Checked apart from the device, because a phase that is wrong should cost
 * that phase, not the whole plug. And an entry with neither a name nor a
 * range is skipped without a word: the settings page offers an empty phase
 * under every plug, and may save it as it is.
 */
export function usablePhases(device: DeviceConfig): { phases: PhaseConfig[]; problems: string[] } {
  const phases: PhaseConfig[] = [];
  const problems: string[] = [];
  const list: unknown = device.phases;
  if (list === undefined || list === null) {
    return { phases, problems };
  }
  if (!Array.isArray(list)) {
    return { phases, problems: [`"${device.name}" has phases that are not a list`] };
  }
  const seen = new Set<string>();
  for (const [index, entry] of list.entries()) {
    // As saved, under today's names, and as the phase trackers have them.
    const { onAfterSeconds, offAfterSeconds, shorterThanSeconds, counts, ...rest } =
      currentPhase(entry && typeof entry === 'object' ? (entry as Settings) : {}) as Partial<PhaseConfig> & Settings;
    const phase: Partial<PhaseConfig> = {
      ...rest,
      minSeconds: onAfterSeconds as number | undefined,
      holdSeconds: offAfterSeconds as number | undefined,
      maxSeconds: shorterThanSeconds as number | undefined,
      ...(counts === 'comingDown' ? { onDown: true } : {}),
      ...(counts === 'byDifference' ? { byDifference: true } : {}),
    };
    const name = typeof phase.name === 'string' ? phase.name.trim() : '';
    const { minWatts, maxWatts } = phase;
    const hasRange = (minWatts !== undefined && minWatts !== null) || (maxWatts !== undefined && maxWatts !== null);
    if (!name && !hasRange) {
      continue;
    }
    const what = `"${device.name}" phase ${name ? `"${name}"` : index + 1}`;
    const wrong: string[] = [];
    if (!name) {
      wrong.push('has no name');
    } else if (seen.has(name)) {
      wrong.push('is there twice');
    }
    const open = maxWatts === undefined || maxWatts === null;
    if (typeof minWatts !== 'number' || !(minWatts >= 0)) {
      wrong.push('needs a "from" of 0 W or more');
    } else if (!open && !(typeof maxWatts === 'number' && maxWatts > minWatts)) {
      wrong.push('needs its "to" to be more than its "from", or empty for no upper end');
    }
    for (const [key, saved] of [['minSeconds', 'onAfterSeconds'], ['holdSeconds', 'offAfterSeconds']] as const) {
      const value = phase[key];
      if (value !== undefined && value !== null && (typeof value !== 'number' || !(value >= 0))) {
        wrong.push(`has an ${saved} that is not a number of 0 or more`);
      }
    }
    const { maxSeconds } = phase;
    if (maxSeconds !== undefined && maxSeconds !== null) {
      if (typeof maxSeconds !== 'number' || !(maxSeconds > 0)) {
        wrong.push('has a shorterThanSeconds that is not a number above 0');
      } else if (maxSeconds <= (typeof phase.minSeconds === 'number' ? phase.minSeconds : DEFAULT_MIN_SECONDS)) {
        wrong.push('needs its "shorter than" to be more than its "on after", or it never happens');
      }
    }
    const { count } = phase;
    if (count !== undefined && count !== null && typeof count !== 'boolean') {
      wrong.push('has a count that is not on or off');
    }
    if (counts !== undefined && counts !== null && !COUNTS.includes(counts as Counts)) {
      wrong.push(`has a counts that is none of ${COUNTS.join(', ')}`);
    }
    if (wrong.length > 0) {
      problems.push(`${what} ${wrong.join(', and ')}`);
      continue;
    }
    seen.add(name);
    phases.push({
      ...phase,
      name,
      minWatts: minWatts!,
      maxWatts: typeof maxWatts === 'number' ? maxWatts : undefined,
      // Empty number fields arrive as null; those mean the default.
      minSeconds: typeof phase.minSeconds === 'number' ? phase.minSeconds : undefined,
      holdSeconds: typeof phase.holdSeconds === 'number' ? phase.holdSeconds : undefined,
      maxSeconds: typeof maxSeconds === 'number' ? maxSeconds : undefined,
    });
  }
  return { phases, problems };
}

/** Names must be unique: they are what a paired plug is remembered by. */
/**
 * Why an appliance cannot share the pairing it names, or nothing when it can:
 * the other has to be configured, and to have a pairing of its own.
 */
export function pairedWithProblem(device: DeviceConfig, devices: DeviceConfig[]): string | undefined {
  const { name, pairedWith } = device;
  if (pairedWith === undefined || pairedWith === null) {
    return undefined;
  }
  const owner = devices.find((other) => other.name === pairedWith.trim());
  if (!owner || owner === device) {
    return `"${name}" is paired with "${pairedWith}", which is no other appliance here`;
  }
  if (owner.pairedWith) {
    return `"${name}" is paired with "${pairedWith}", which is itself paired with "${owner.pairedWith}"; name that one instead`;
  }
  if (readingsTopic(owner)) {
    return `"${name}" is paired with "${pairedWith}", whose readings come over MQTT rather than from a pairing`;
  }
  return undefined;
}

/**
 * What is wrong with an appliance's partOf, if anything: it has to name
 * another appliance here, and following it on must not lead back round.
 */
export function partOfProblem(device: DeviceConfig, devices: DeviceConfig[]): string | undefined {
  const { name, partOf } = device;
  if (partOf === undefined || partOf === null || partOf === '') {
    return undefined;
  }
  if (typeof partOf !== 'string') {
    return `"${name}" has a partOf that is no appliance name`;
  }
  const seen = new Set<DeviceConfig>([device]);
  for (let current = device; typeof current.partOf === 'string' && current.partOf.trim(); ) {
    const whole = devices.find((other) => other.name === current.partOf!.trim());
    if (!whole || whole === current) {
      return current === device
        ? `"${name}" is part of "${partOf}", which is no other appliance here`
        : undefined;
    }
    if (seen.has(whole)) {
      return `"${name}" is part of "${partOf}", which leads back round to "${whole.name}"`;
    }
    seen.add(whole);
    current = whole;
  }
  return undefined;
}

/** The appliance whose plug measures this one too, if its partOf holds. */
export function wholeOf(device: DeviceConfig, devices: DeviceConfig[]): string | undefined {
  if (typeof device.partOf !== 'string' || !device.partOf.trim() || partOfProblem(device, devices) !== undefined) {
    return undefined;
  }
  return device.partOf.trim();
}

/**
 * The appliances with each one's parts right after it, by name, and how
 * deep each sits: a lamp in a strip in a room meter is two below the room.
 * Otherwise in the order given.
 */
export function withParts<T extends DeviceConfig>(devices: T[]): { device: T; depth: number }[] {
  const ordered: { device: T; depth: number }[] = [];
  const add = (device: T, depth: number): void => {
    ordered.push({ device, depth });
    devices
      .filter((part) => wholeOf(part, devices) === device.name)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }))
      .forEach((part) => add(part, depth + 1));
  };
  for (const device of devices) {
    if (wholeOf(device, devices) === undefined) {
      add(device, 0);
    }
  }
  return ordered;
}

/** Whether an appliance counts in the totals: not when another plug measures it too. */
export function countsInTotal(device: DeviceConfig, devices: DeviceConfig[]): boolean {
  return wholeOf(device, devices) === undefined;
}

export function duplicateNames(devices: DeviceConfig[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const { name } of devices) {
    if (seen.has(name)) {
      duplicates.add(name);
    }
    seen.add(name);
  }
  return [...duplicates];
}

/**
 * Whether this process is a Homebridge child bridge.
 *
 * Homebridge strips `_bridge` from the config it hands a child bridge, so the
 * config cannot tell. The process title can: a child bridge is renamed to
 * `homebridge: <plugin name>`, the main process is plain `homebridge`.
 */
export const isChildBridgeProcess = (title: string = process.title): boolean => title.startsWith('homebridge: ');
