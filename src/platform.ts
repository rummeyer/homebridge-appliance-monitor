import { join } from 'node:path';

import type { API, DynamicPlatformPlugin, Logging, PlatformAccessory } from 'homebridge';

import { accessoryName, ApplianceAccessory } from './accessory.ts';
import { chosenEndpoints, describeDevice, meteredDevices } from './bridged.ts';
import type { MeteredDevice } from './bridged.ts';
import {
  currentDevice,
  duplicateNames,
  isChildBridgeProcess,
  showsInHomeKit,
  MATTER_LOG_LEVELS,
  usableDashboardPort,
  usableMqtt,
  TIMED_SENSORS,
  usableIdleFromSeconds,
  usableIdleOnFrom,
  usableMessages,
  usableMinutes,
  usablePhases,
  usablePrice,
  usablePollSeconds,
  pairedWithProblem,
  partOfProblem,
  countsInTotal,
  wholeOf,
  parsePairingCode,
  readingsTopic,
  validateDeviceConfig,
} from './config.ts';
import type { DeviceConfig, MatterLogLevel, ApplianceMonitorPlatformConfig, TimedSensor } from './config.ts';
import { cycleState } from './cycle.ts';
import { Dashboard } from './dashboard.ts';
import type { LiveAppliance } from './dashboard.ts';
import type { CycleState, Transition } from './cycle.ts';
import { EnergyMeter } from './energy.ts';
import type { DeviceEnergy } from './energy.ts';
import { readJson, writeJson } from './json-file.ts';
import type { Learned } from './learn.ts';
import { currentValues, describeNode, endpointTree, MatterController, readActivePower } from './matter.ts';
import type { AttributeReport } from './matter.ts';
import type { PairedNode } from '@project-chip/matter.js/device';
import { FINISHED, phaseKey } from './counts.ts';
import { dataDir } from './data-dir.ts';
import { AFTER_MS, BEFORE_MS, DeviceMonitor } from './monitor.ts';
import { PhaseTracker, RECALL_MS } from './phases.ts';
import { notePrice } from './prices.ts';
import type { PhaseChange } from './phases.ts';
import { activePowerWatts, formatDuration, formatWatts, isActivePower, isOnOff, OFF_WATTS } from './power.ts';
import { fillMessage, MqttPublisher, parseOnline, parseReading, phaseTopic, stateTopics } from './mqtt.ts';
import { PowerRecorder, readSamples } from './recorder.ts';
import { HindsightSums } from './sums.ts';
import type { SumsEvent } from './sums.ts';
import { answer, takeRequests } from './requests.ts';
import type { PluginRequest } from './requests.ts';
import { clearResets, pendingResets } from './resets.ts';
import { NodeRegistry } from './registry.ts';
import { runsOf, usualSeconds, withRun } from './typical.ts';
import { PLATFORM_NAME, PLUGIN_NAME } from './settings.ts';
import { DeviceStore } from './store.ts';

/** How the states are called in the log, matching the sensors' default names. */
const STATE_NAMES: Record<CycleState, string> = { idle: 'Idle', running: 'Running' };

/** How often time is let pass for the monitors, which see no readings while a machine is quiet. */
const TICK_MS = 5000;
/** How often the energy counted so far is written down. */
const SAVE_ENERGY_MS = 5 * 60_000;

interface Appliance {
  device: DeviceConfig;
  monitor: DeviceMonitor;
  /** None for a plug with every sensor turned off, which is only counted. */
  accessory: ApplianceAccessory | undefined;
  energy: EnergyMeter;
  phases: PhaseTracker[];
  /** The last reading taken in, to drop the same one arriving twice. */
  last?: { endpointId: number; value: unknown; at: number };
  /**
   * The last power in watts, to know whether the plug is drawing anything.
   * Nothing for a part while its whole draws nothing; see #unpowered.
   */
  watts?: number;
  /** The last reading as the plug gave it, to go back to once the whole is on again. */
  measured?: { endpointId: number; watts: number | undefined };
  /** Whether the plug's relay was last reported switched off. */
  relayOff?: boolean;
  /** Whether the plug is connected; unknown until it first is, or is not. */
  reachable?: boolean;
  /** Which of Overtime and Idle are on. */
  timed: Partial<Record<TimedSensor, boolean>>;
  /** Since when it has not run, for Idle; see #idleSince. */
  idleSince?: number;
  /**
   * The endpoints whose readings are this appliance's: all of them for a
   * plug of its own, those of the device it chose behind a bridge. Until the
   * node has been read, none for an appliance that chose one; see bridged.ts.
   */
  accept: Set<number> | 'all';
  /** Phases by difference that send messages, told by sums beside the rules: see sums.ts. */
  sums?: HindsightSums;
  /** The sums' steps as last kept in the store. */
  keptSteps?: Record<string, number>;
}

/**
 * Pairs the configured plugs, watches their power draw, and shows each
 * appliance in HomeKit as running or finished.
 */
export class ApplianceMonitorPlatform implements DynamicPlatformPlugin {
  readonly log: Logging;
  readonly config: ApplianceMonitorPlatformConfig;
  readonly api: API;
  readonly #dataPath: string;
  /** Accessories restored from Homebridge's cache, keyed by UUID. */
  readonly #cached = new Map<string, PlatformAccessory>();
  readonly #appliances = new Map<string, Appliance>();
  #controller: MatterController | undefined;
  #recorder: PowerRecorder | undefined;
  #store: DeviceStore | undefined;
  #ticker: NodeJS.Timeout | undefined;
  #energySaver: NodeJS.Timeout | undefined;
  #dashboard: Dashboard | undefined;
  #mqtt: MqttPublisher | undefined;
  /** The first level of every topic, once MQTT is on. */
  #mqttPrefix = '';
  /** The plugs configured and usable, in the order of the settings. */
  #devices: DeviceConfig[] = [];
  /** Set on shutdown, when every plug disconnecting is expected and not worth a line. */
  #stopping = false;
  readonly #pollers: NodeJS.Timeout[] = [];
  /** Energy per plug as last saved, including plugs no longer configured, whose history is kept. */
  #ledger: Record<string, DeviceEnergy> = {};

  // Plain fields rather than parameter properties, so that Node can run this
  // file directly — which is how the tests load it.
  constructor(log: Logging, config: ApplianceMonitorPlatformConfig, api: API) {
    this.log = log;
    this.config = config;
    this.api = api;
    this.#dataPath = dataDir(api.user.storagePath());
    this.api.on('didFinishLaunching', () => {
      this.#start().catch((error: unknown) => {
        this.log.error(`Could not start the Matter controller: ${message(error)}`);
      });
    });
    this.api.on('shutdown', () => {
      this.#stopping = true;
      clearInterval(this.#ticker);
      for (const poller of this.#pollers) {
        clearInterval(poller);
      }
      clearInterval(this.#energySaver);
      this.#dashboard?.close();
      void this.#mqtt?.close();
      this.#saveEnergy();
      this.#controller?.stop().catch((error: unknown) => {
        this.log.debug(`Could not stop the Matter controller cleanly: ${message(error)}`);
      });
    });
  }

  /**
   * Runs what a timer or a Matter event calls for. An error thrown there — a
   * full disk when saving, say — would otherwise go uncaught and end the
   * child bridge; here it is logged, and the next reading carries on.
   */
  #safely(what: string, run: () => void): void {
    try {
      run();
    } catch (error) {
      this.log.error(`${what}: ${message(error)}`);
    }
  }

  /** Homebridge replays cached accessories here before `didFinishLaunching`. */
  configureAccessory(accessory: PlatformAccessory): void {
    this.#cached.set(accessory.UUID, accessory);
  }

  async #start(): Promise<void> {
    const devices = this.#validDevices();
    this.#devices = devices;
    this.#prune(devices);
    if (devices.length === 0) {
      this.log.warn('No plugs configured — nothing to do. Add one under "devices".');
      return;
    }

    if (!isChildBridgeProcess()) {
      this.log.warn(
        'Not running as a child bridge. matter.js keeps process-wide state, and Homebridge 2 ' +
          'can load matter.js itself, so run this plugin as a child bridge.',
      );
    }

    const level = MATTER_LOG_LEVELS.includes(this.config.matterLogLevel as MatterLogLevel)
      ? (this.config.matterLogLevel as MatterLogLevel)
      : 'warn';
    const controller = new MatterController(this.log, join(this.#dataPath, 'matter'), level);
    await controller.start();
    this.#controller = controller;

    // A price changed in the settings holds from tomorrow; what was used before keeps its own.
    const price = usablePrice(this.config);
    if (price) {
      try {
        const noted = notePrice(this.#dataPath, price);
        if (noted) {
          this.log.info(`Price ${noted.perKwh === null ? 'none' : `${Math.round(noted.perKwh * 10000) / 100} cents`} per kWh, `
            + `base fee ${noted.perMonth ?? 'none'} ${noted.currency} per month, from ${noted.from}`);
        }
      } catch (error) {
        this.log.warn(`Could not note the price: ${message(error)}`);
      }
    }

    if (this.config.recordPower !== false) {
      const days = Number.isInteger(this.config.recordDays) && this.config.recordDays! > 0 ? this.config.recordDays : undefined;
      this.#recorder = new PowerRecorder(join(this.#dataPath, 'power'), days);
      this.log.debug(`Recording power readings to ${this.#recorder.dir}`);
    }
    this.#store = new DeviceStore(join(this.#dataPath, 'devices.json'));
    const ledger = readJson(this.#energyPath);
    this.#ledger = ledger !== null && typeof ledger === 'object' ? (ledger as Record<string, DeviceEnergy>) : {};
    this.#ticker = setInterval(() => {
      const now = Date.now();
      this.#safely('Resetting statistics', () => this.#reset(now));
      for (const request of takeRequests(this.#dataPath)) {
        this.#safely(`${request.name}: ${request.action}`, () => this.#onRequest(request, now));
      }
      for (const appliance of this.#appliances.values()) {
        this.#safely(appliance.device.name, () => {
          appliance.monitor.tick(now);
          appliance.energy.tick(now);
          this.#checkTimed(appliance, now);
          for (const tracker of appliance.phases) {
            this.#onPhase(appliance, tracker, tracker.tick(now));
          }
          this.#tellBySums(appliance, now);
          this.#publish(appliance);
        });
      }
    }, TICK_MS);
    this.#energySaver = setInterval(() => this.#saveEnergy(), SAVE_ENERGY_MS);
    await this.#startDashboard();
    this.#startMqtt();
    for (const device of devices.filter((each) => readingsTopic(each))) {
      this.#safely(device.name, () => this.#listen(device));
    }

    const registry = new NodeRegistry(join(this.#dataPath, 'nodes.json'));
    // One after the other: commissioning several plugs at once would open
    // several PASE sessions over the same border router for no gain. An
    // appliance paired with another comes along with that one: behind a
    // bridge, which is paired once.
    for (const device of devices.filter((each) => !each.pairedWith && !readingsTopic(each))) {
      if (this.#stopping) {
        return;
      }
      const sharing = devices.filter(({ pairedWith }) => pairedWith?.trim() === device.name);
      try {
        await this.#setUp(controller, registry, device, sharing);
      } catch (error) {
        this.log.error(`${[device, ...sharing].map(({ name }) => name).join(', ')}: ${message(error)}`);
      }
    }
    if (!this.#stopping) {
      this.#reportStrays(controller, registry);
    }
  }

  #validDevices(): DeviceConfig[] {
    const valid: DeviceConfig[] = [];
    const mqttOn = usableMqtt(this.config).url !== undefined;
    for (const [index, saved] of (this.config.devices ?? []).entries()) {
      // Under today's names, whatever version saved them; see currentDevice.
      const device = currentDevice(saved);
      const problems = validateDeviceConfig(device, index);
      if (problems.length === 0 && readingsTopic(device) && !mqttOn) {
        problems.push(`"${device.name.trim()}" takes its readings over MQTT, which is not switched on`);
      }
      for (const problem of problems) {
        this.log.error(`Ignoring plug: ${problem}`);
      }
      if (problems.length === 0) {
        const named = { ...device, name: device.name.trim() };
        const { phases, problems: phaseProblems } = usablePhases(named);
        for (const problem of phaseProblems) {
          this.log.warn(`Ignoring phase: ${problem}`);
        }
        const { pollSeconds, problem } = usablePollSeconds(named);
        if (problem) {
          this.log.warn(problem);
        }
        const { minutes: overtimeMinutes, problem: overtimeProblem } = usableMinutes(named, 'overtime');
        const { minutes: idleMinutes, problem: idleOnProblem } = usableMinutes(named, 'idleOn');
        const { from: idleFrom, problem: fromProblem } = usableIdleOnFrom(named, phases);
        const { seconds: idleFromSeconds, problem: fromSecondsProblem } = usableIdleFromSeconds(named);
        const { messages, problems: messageProblems } = usableMessages(named, phases, mqttOn);
        for (const problem of [overtimeProblem, idleOnProblem, fromProblem, fromSecondsProblem, ...messageProblems].filter(Boolean)) {
          this.log.warn(problem!);
        }
        valid.push({ ...named, phases, pollSeconds, overtimeMinutes, idleMinutes, idleFrom, idleFromSeconds: idleFrom === undefined ? undefined : idleFromSeconds, messages });
      }
    }
    for (const name of duplicateNames(valid)) {
      this.log.error(`More than one plug is called "${name}"; only the first is used.`);
    }
    const unique = valid.filter((device, index) => valid.findIndex(({ name }) => name === device.name) === index);
    const usable = unique.filter((device) => {
      const problem = pairedWithProblem(device, unique);
      if (problem) {
        this.log.error(`Ignoring plug: ${problem}`);
      }
      return !problem;
    });
    // Not a reason to drop the plug: it is then counted in the totals, as it
    // was before the setting existed.
    for (const device of usable) {
      const problem = partOfProblem(device, usable);
      if (problem) {
        this.log.warn(`${problem}, so it is counted in the totals.`);
      }
    }
    return usable;
  }

  async #setUp(controller: MatterController, registry: NodeRegistry, device: DeviceConfig, sharing: DeviceConfig[] = []): Promise<void> {
    // While shutting down, the closing controller reports every node as
    // unknown; forgetting the pairings then would orphan the plugs.
    if (this.#stopping) {
      return;
    }
    if (device.pairingCode) {
      this.#takeOverRename(registry, device.name, device.pairingCode);
      registry.learnPairingCode(device.name, device.pairingCode);
    }
    let nodeId = registry.get(device.name);
    if (nodeId !== undefined && !controller.isCommissioned(nodeId)) {
      this.log.warn(`${device.name}: was paired as node ${nodeId}, but the controller no longer knows it.`);
      registry.delete(device.name);
      nodeId = undefined;
    }

    // Another code for a plug already paired: a new plug under the old one's
    // name. The old one is let go only once the new one is paired, so that a
    // code that fails costs nothing.
    if (nodeId !== undefined && device.pairingCode && registry.pairedWithOtherCode(device.name, device.pairingCode)) {
      const pairing = parsePairingCode(device.pairingCode);
      try {
        this.log.info(`${device.name}: a new pairing code — pairing the plug it belongs to…`);
        const old = nodeId;
        nodeId = await controller.commission(pairing!);
        registry.set(device.name, nodeId, device.pairingCode);
        this.#store?.update(device.name, { described: false });
        this.log.info(`${device.name}: paired as node ${nodeId}, instead of node ${old}`);
      } catch (error) {
        // A plug paired here already: one that no appliance has any more —
        // another appliance's old plug, moved over — if there is just one
        // such. If there is none, it is this plug, as the Home app shows
        // another code each time pairing mode is turned on.
        const unclaimed = this.#unclaimed(controller, registry);
        if (/already commissioned/i.test(message(error)) && unclaimed.length <= 1) {
          const old = nodeId;
          nodeId = unclaimed[0] ?? nodeId;
          registry.set(device.name, nodeId, device.pairingCode);
          if (nodeId === old) {
            this.log.info(`${device.name}: the new pairing code is the same plug's, node ${nodeId}`);
          } else {
            this.#store?.update(device.name, { described: false });
            this.log.info(`${device.name}: the new pairing code is node ${nodeId}'s, paired before and no appliance's; instead of node ${old}`);
          }
        } else {
          this.log.warn(
            `${device.name}: a new pairing code, but pairing with it failed: ${message(error)}. Staying with node ${nodeId}; ` +
              'to stay with it for good, put its old code back or remove the code.',
          );
        }
      }
    }

    if (nodeId === undefined) {
      const pairing = device.pairingCode ? parsePairingCode(device.pairingCode) : undefined;
      if (!pairing) {
        this.log.warn(
          `${device.name}: not paired yet. In the Home app, open the plug's settings, choose ` +
            '"Turn On Pairing Mode", put the code in the config, and restart within 15 minutes.',
        );
        return;
      }
      this.log.info(`${device.name}: pairing — this can take a minute…`);
      try {
        nodeId = await controller.commission(pairing);
      } catch (error) {
        throw new Error(
          `pairing failed: ${message(error)}. Is the pairing window still open (15 minutes), ` +
            'and, for a device on Thread, does this machine have a route to the Thread network (see the README)?',
        );
      }
      registry.set(device.name, nodeId, device.pairingCode);
      this.log.info(`${device.name}: paired as node ${nodeId}. Keep the pairing code in the config, and the plug can be renamed later.`);
    }

    const appliances = [device, ...sharing].map((each) => this.#appliance(each));
    const names = appliances.map(({ device: { name } }) => name).join(', ');
    const store = this.#store!;
    const introduced = new Set<Appliance>();
    let reachable: boolean | undefined;
    await controller.connect(nodeId, {
      onState: (state) => this.#safely(names, () => {
        const connected = state === 'Connected';
        // Only a change worth knowing about: lost after having been there, or
        // back after being lost. The steps in between (reconnecting,
        // waiting for discovery) and the start-up connect are left out.
        if (!this.#stopping && reachable !== undefined && connected !== reachable) {
          if (connected) {
            this.log.info(`${names}: reachable again`);
          } else if (state === 'Disconnected') {
            this.log.warn(`${names}: unreachable`);
          }
        }
        if (connected || state === 'Disconnected') {
          reachable = connected;
          for (const appliance of appliances) {
            appliance.reachable = connected;
            if (!connected) {
              this.#nothingDrawn(appliance, Date.now());
            }
            this.#publish(appliance);
          }
        }
      }),
      onReady: (node) => this.#safely(names, () => {
        // Which device behind a bridge is whose: found again on every
        // connection, as a bridge may have renumbered its endpoints.
        const metered = meteredDevices(endpointTree(node));
        this.#saveMetered(device.name, metered);
        // Everything the plug offers, once: when it is new.
        if (!store.get(device.name).described) {
          for (const line of describeNode(node)) {
            this.log.info(`${device.name}:   ${line}`);
          }
          store.update(device.name, { described: true });
        }
        // A device reports changes only, so without this nothing would be
        // known until the first change after every (re)connection.
        const current = currentValues(node);
        for (const appliance of appliances) {
          this.#safely(appliance.device.name, () => {
            this.#choose(appliance, metered, !introduced.has(appliance));
            for (const report of current) {
              this.#onAttribute(appliance, report);
            }
            if (introduced.has(appliance)) {
              return;
            }
            introduced.add(appliance);
            appliance.accessory?.setInfo(node.basicInformation ?? {});
            const { accept } = appliance;
            const watts = current
              .filter(({ clusterId, attributeId }) => isActivePower(clusterId, attributeId))
              .filter(({ endpointId }) => accept === 'all' || accept.has(endpointId))
              .map(({ value }) => activePowerWatts(value))
              .find((value) => value !== undefined);
            const { name, pollSeconds } = appliance.device;
            this.log.info(
              [
                `${name}: ${node.basicInformation?.productName ?? 'connected'}`,
                formatWatts(watts),
                STATE_NAMES[appliance.monitor.state],
                this.#learnedSummary(appliance),
                ...(pollSeconds ? [`asked every ${pollSeconds} s`] : []),
              ].join(', '),
            );
            if (pollSeconds) {
              this.#poll(appliance, node, pollSeconds);
            }
          });
        }
      }),
      onAttribute: (report) => {
        for (const appliance of appliances) {
          this.#safely(appliance.device.name, () => this.#onAttribute(appliance, report));
        }
      },
    });
  }

  /**
   * Which endpoints an appliance takes its readings from, and a word in the
   * log where that needs one: a device chosen that is not there, or several
   * measuring and none chosen. Told once per start, not on every reconnect.
   */
  #choose(appliance: Appliance, metered: MeteredDevice[], tell: boolean): void {
    const { device } = appliance;
    appliance.accept = chosenEndpoints(metered, device);
    if (!tell) {
      return;
    }
    const list = metered.map(describeDevice).join('; ');
    if (appliance.accept !== 'all') {
      const chosen = metered.find(({ endpoints }) => [...endpoints].some((number) => (appliance.accept as Set<number>).has(number)));
      if (chosen) {
        this.log.info(`${device.name}: follows ${describeDevice(chosen)}`);
      } else {
        this.log.warn(
          `${device.name}: ${device.deviceId ? `no device with id ${device.deviceId}` : `no endpoint ${device.endpoint}`} ` +
            `measures power here, so nothing is counted. There are: ${list || 'none'}.`,
        );
      }
    } else if (metered.length > 1) {
      this.log.warn(
        `${device.name}: ${metered.length} devices measure power here, and all of them count as one appliance. ` +
          `Choose one on the settings page, or set deviceId: ${list}.`,
      );
    }
  }

  /**
   * A plug renamed in the config is not known by its new name, but by its
   * pairing code if that is still there: it keeps its pairing, statistics and
   * what was learned. The power recordings stay under the old name.
   */
  #takeOverRename(registry: NodeRegistry, name: string, pairingCode: string): void {
    const old = registry.nameFor(pairingCode);
    if (registry.get(name) !== undefined || old === undefined || this.#devices.some((device) => device.name === old)) {
      return;
    }
    registry.rename(old, name);
    this.#store?.rename(old, name);
    if (old in this.#ledger) {
      this.#ledger[name] = this.#ledger[old]!;
      delete this.#ledger[old];
      this.#saveEnergy(true);
    }
    const path = join(this.#dataPath, 'endpoints.json');
    const metered = readJson(path) as Record<string, MeteredDevice[]> | null;
    if (metered?.[old]) {
      metered[name] = metered[old];
      delete metered[old];
      writeJson(path, metered);
    }
    this.log.info(`${name}: renamed from ${old}, which was paired with the same code`);
  }

  /** What measures power behind each pairing, for the settings page to choose from; see bridged.ts. */
  #saveMetered(owner: string, metered: MeteredDevice[]): void {
    const path = join(this.#dataPath, 'endpoints.json');
    const all = (readJson(path) as Record<string, MeteredDevice[]> | null) ?? {};
    if (JSON.stringify(all[owner]) === JSON.stringify(metered)) {
      return;
    }
    all[owner] = metered;
    writeJson(path, all);
  }

  /**
   * Asks the plug for its power every few seconds. One ask at a time: on a
   * slow Thread hop a read can take longer than the interval, and asks would
   * pile up. Failures are expected while the plug is unreachable and only go
   * to the debug log.
   *
   * Not while it draws nothing: an appliance that is switched off has nothing
   * short to catch, and the plug reports it being switched on by itself —
   * within a minute even for an Eve, which is fine for something that then
   * heats for minutes. That leaves the asking to the hours it is on.
   */
  #poll(appliance: Appliance, node: PairedNode, seconds: number): void {
    let busy = false;
    const timer = setInterval(() => {
      if (busy || this.#stopping || !node.isConnected) {
        return;
      }
      if (appliance.watts !== undefined && appliance.watts <= OFF_WATTS) {
        return;
      }
      busy = true;
      readActivePower(node, appliance.accept === 'all' ? undefined : appliance.accept)
        .then((reports) => {
          for (const report of reports) {
            this.#safely(appliance.device.name, () => this.#onAttribute(appliance, report));
          }
        })
        .catch((error: unknown) => {
          // Shutting down fails the ask in flight; that is no news.
          if (!this.#stopping) {
            this.log.debug(`${appliance.device.name}: could not ask for power: ${message(error)}`);
          }
        })
        .finally(() => {
          busy = false;
        });
    }, seconds * 1000);
    this.#pollers.push(timer);
  }

  /** The read-only page, if it is switched on; see dashboard.ts. Without it the plugin runs on. */
  async #startDashboard(): Promise<void> {
    const { port, problem } = usableDashboardPort(this.config);
    if (problem) {
      this.log.warn(problem);
    }
    if (port === undefined || this.#stopping) {
      return;
    }
    const dashboard = new Dashboard({
      dataPath: this.#dataPath,
      devices: () => this.#devices,
      price: () => usablePrice(this.config),
      live: () => this.#live(),
    });
    try {
      await dashboard.listen(port);
    } catch (error) {
      this.log.error(`Could not open the dashboard on port ${port}: ${message(error)}`);
      return;
    }
    this.#dashboard = dashboard;
    this.log.info(`Dashboard on port ${port}, read only: http://<this machine>:${port}/`);
  }

  /** What each appliance is doing now, for the dashboard. */
  #live(): LiveAppliance[] {
    const now = Date.now();
    return this.#devices.map((device) => this.#liveOf(device, now));
  }

  /** What one appliance is doing now, for the dashboard and MQTT. */
  #liveOf(device: DeviceConfig, now: number): LiveAppliance {
    const { name } = device;
    const partOf = countsInTotal(device, this.#devices) ? {} : { partOf: device.partOf!.trim() };
    // The page knows the icons, and shows an outlet for one it does not.
    const icon = typeof device.icon === 'string' && device.icon ? { icon: device.icon } : {};
    const appliance = this.#appliances.get(name);
    if (!appliance) {
      return { name, paired: false, phases: [], ...partOf, ...icon };
    }
    const { monitor } = appliance;
    const record = this.#store?.get(name) ?? {};
    const cycle = monitor.progress(now);
    const typical = usualSeconds(runsOf(record), cycle && monitor.startOf(cycle.startedAt, now));
    return {
      ...partOf,
      ...icon,
      name,
      paired: true,
      reachable: appliance.reachable,
      ...(appliance.relayOff === undefined ? {} : { relay: !appliance.relayOff }),
      watts: appliance.watts,
      at: appliance.last?.at,
      state: monitor.state,
      since: record.since,
      phases: appliance.phases.filter(({ active }) => active).map(({ name: phase }) => phase),
      phasesUntil: Object.fromEntries(appliance.phases.flatMap(({ name: phase, until }) => (until === undefined ? [] : [[phase, until]]))),
      cycle,
      ...(typical === undefined ? {} : { typicalSeconds: typical }),
      ...(appliance.timed.overtime ? { overtime: true } : {}),
      ...(appliance.timed.idleOn ? { idleOn: true } : {}),
      // As #checkTimed counts them.
      ...(device.overtimeMinutes !== undefined && cycle ? { overtimeAt: cycle.startedAt + device.overtimeMinutes * 60_000 } : {}),
      ...(device.idleMinutes !== undefined && appliance.idleSince !== undefined && !(device.idleFrom !== undefined && this.#idleHeld(appliance))
        ? { idleOnAt: appliance.idleSince + device.idleMinutes * 60_000 }
        : {}),
    };
  }

  /** Each appliance's state as MQTT topics, if it is switched on; see mqtt.ts. Without it the plugin runs on. */
  #startMqtt(): void {
    const { url, prefix, problem } = usableMqtt(this.config);
    if (problem) {
      this.log.warn(problem);
    }
    if (url === undefined || prefix === undefined || this.#stopping) {
      return;
    }
    this.#mqtt = new MqttPublisher(this.log, url, prefix);
    this.#mqttPrefix = prefix;
  }

  /** Sends what changed about the appliance; called wherever something may have. */
  #publish(appliance: Appliance): void {
    if (this.#mqtt) {
      this.#mqtt.publish(stateTopics(this.#mqttPrefix, appliance.device, this.#liveOf(appliance.device, Date.now())));
    }
  }

  /** "learning", or "learned from 3 cycles". */
  #learnedSummary({ device }: Appliance): string {
    const { learned, cycles } = this.#store?.get(device.name) ?? {};
    if (!learned) {
      return 'learning';
    }
    const count = cycles ?? 1;
    return `learned from ${count} cycle${count === 1 ? '' : 's'}`;
  }

  /** The HomeKit accessory and the monitor for one plug, created once it is paired. */
  #appliance(device: DeviceConfig): Appliance {
    const store = this.#store!;
    const record = store.get(device.name);
    const initial =
      record.state !== undefined && record.since !== undefined
        ? {
            state: cycleState(record.state),
            since: record.since,
            startedAt: record.cycleStartedAt,
            wattHours: record.cycleWattHours,
            peakWatts: record.cyclePeakWatts,
          }
        : undefined;

    let handle: ApplianceAccessory | undefined;
    if (showsInHomeKit(device)) {
      const uuid = this.#uuid(device.name);
      let accessory = this.#cached.get(uuid);
      if (accessory) {
        accessory.updateDisplayName(accessoryName(device));
      } else {
        accessory = new this.api.platformAccessory(accessoryName(device), uuid);
        this.api.registerPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, [accessory]);
        this.#cached.set(uuid, accessory);
      }
      handle = new ApplianceAccessory(this.api, accessory, device, initial?.state ?? 'idle');
      this.api.updatePlatformAccessories([accessory]);
    }

    const monitor = new DeviceMonitor(
      {
        overrides: device.thresholds,
        learned: record.learned,
        cycles: record.cycles,
        initial,
        standbyWatts: record.standbyWatts,
      },
      {
        transition: (transition) => this.#onTransition(device, handle, transition),
        learned: (learned, cycles) => {
          store.update(device.name, { learned, cycles });
          this.#logLearned(device, learned, cycles);
        },
        standby: (standbyWatts, runWatts) => {
          store.update(device.name, { standbyWatts });
          this.log.info(
            `${device.name}: standby at ${formatWatts(standbyWatts)} — running above ${formatWatts(runWatts)} ` +
              'until a cycle has been learned',
          );
        },
        resumed: (pauseSeconds) =>
          this.log.warn(
            `${device.name}: running again after ${formatDuration(pauseSeconds)} — that was a pause, ` +
              'not the end. Learning it, so that it is not mistaken for the end again.',
          ),
      },
    );

    const energy = new EnergyMeter(this.#ledger[device.name]);
    const appliance = {
      device,
      monitor,
      accessory: handle,
      energy,
      phases: this.#phaseTrackers(device),
      // Nothing yet for one that chose a device, until the node says where it is.
      accept: device.deviceId || device.endpoint !== undefined ? new Set<number>() : 'all' as const,
      timed: {},
      idleSince: record.idleSince,
      sums: this.#bySums(device, record.sumsSteps),
    };
    this.#appliances.set(device.name, appliance);
    this.#tellRunning(Date.now());
    return appliance;
  }

  /**
   * A phase only from above has to know where the draw came from, which the
   * recording tells across a restart: a washing machine resting at 3 W is
   * not told again that it is being loaded.
   */
  #phaseTrackers(device: DeviceConfig): PhaseTracker[] {
    const trackers = (device.phases ?? []).map((phase) => new PhaseTracker(phase));
    if (this.#recorder && device.phases?.some(({ onDown }) => onDown)) {
      const now = Date.now();
      const samples = readSamples(this.#recorder.dir, device.name, now - RECALL_MS, now);
      for (const tracker of trackers) {
        tracker.recall(samples);
      }
    }
    return trackers;
  }

  #onAttribute(appliance: Appliance, report: AttributeReport): void {
    // Behind a bridge, the other devices' readings and switches are theirs.
    if (appliance.accept !== 'all' && !appliance.accept.has(report.endpointId)) {
      return;
    }
    if (isOnOff(report.clusterId, report.attributeId)) {
      this.#onRelay(appliance, typeof report.value === 'boolean' ? report.value : undefined);
      return;
    }
    if (!isActivePower(report.clusterId, report.attributeId)) {
      return;
    }
    const now = Date.now();
    // A value read on purpose can also come back as a reported change; the
    // second one is not a new reading.
    const { last } = appliance;
    if (last && last.endpointId === report.endpointId && last.value === report.value && now - last.at < 1500) {
      return;
    }
    appliance.last = { endpointId: report.endpointId, value: report.value, at: now };
    appliance.measured = { endpointId: report.endpointId, watts: activePowerWatts(report.value) };
    this.#take(appliance, now);
  }

  /** The plug's relay switched on or off, or reported without saying which. */
  #onRelay(appliance: Appliance, on: boolean | undefined): void {
    if (on !== undefined) {
      appliance.relayOff = !on;
    }
    if (appliance.relayOff) {
      this.#nothingDrawn(appliance, Date.now());
    }
    // A plug with a relay switched off: whatever ran there has finished.
    if (on === false && appliance.monitor.state === 'running') {
      this.log.debug(`${appliance.device.name}: plug switched off`);
      appliance.monitor.switchedOff(Date.now());
    }
    this.#passOn(appliance, Date.now());
    this.#publish(appliance);
  }

  /**
   * An appliance whose plug publishes its readings over MQTT: nothing to
   * pair, only listening. A plug that sends every second sends the same
   * often; only a change is a new reading, as a Matter plug reports only
   * changes, so the recording does not grow by a line a second.
   */
  #listen(device: DeviceConfig): void {
    const mqtt = this.#mqtt;
    const topic = readingsTopic(device);
    if (!mqtt || !topic) {
      return;
    }
    const appliance = this.#appliance(device);
    const { name, mqttOnlineTopic } = device;
    let introduced = false;
    mqtt.listen(topic, (payload) => this.#safely(name, () => {
      const { watts, on } = parseReading(payload, device.mqttPowerKey, device.mqttRelayKey);
      if (watts === undefined && on === undefined) {
        return;
      }
      if (appliance.reachable === undefined && !mqttOnlineTopic) {
        appliance.reachable = true;
      }
      if (on !== undefined && (appliance.relayOff === undefined || on === appliance.relayOff)) {
        this.#onRelay(appliance, on);
      }
      if (watts === undefined) {
        return;
      }
      const now = Date.now();
      if (appliance.measured?.watts !== watts) {
        appliance.last = { endpointId: 0, value: watts, at: now };
        appliance.measured = { endpointId: 0, watts };
        this.#take(appliance, now);
      }
      if (!introduced) {
        introduced = true;
        this.log.info(
          [`${name}: readings from ${topic}`, formatWatts(watts), STATE_NAMES[appliance.monitor.state], this.#learnedSummary(appliance)].join(', '),
        );
      }
    }));
    if (mqttOnlineTopic) {
      mqtt.listen(mqttOnlineTopic.trim(), (payload) => this.#safely(name, () => {
        const connected = parseOnline(payload);
        if (connected === undefined || connected === appliance.reachable) {
          return;
        }
        // As for a Matter plug: only a change after it was first known.
        if (appliance.reachable !== undefined && !this.#stopping) {
          if (connected) {
            this.log.info(`${name}: reachable again`);
          } else {
            this.log.warn(`${name}: unreachable`);
          }
        }
        appliance.reachable = connected;
        if (!connected) {
          this.#nothingDrawn(appliance, Date.now());
        }
        this.#publish(appliance);
      }));
    }
  }

  /**
   * Takes in the plug's last reading — as nothing while it is part of
   * another appliance that draws nothing, as it cannot then draw anything
   * itself: a lamp behind a socket strip switched off, whose own meter may
   * still report its last few tenths of a watt.
   */
  #take(appliance: Appliance, now: number): void {
    const { device, monitor, measured } = appliance;
    if (!measured) {
      return;
    }
    const watts = measured.watts !== undefined && this.#unpowered(appliance) ? 0 : measured.watts;
    if (watts !== undefined) {
      appliance.watts = watts;
    }
    this.#recorder?.record(device.name, measured.endpointId, watts);
    monitor.reading(now, watts);
    appliance.energy.reading(now, watts);
    if (appliance.relayOff || appliance.reachable === false) {
      this.#nothingDrawn(appliance, now);
    } else {
      for (const tracker of appliance.phases) {
        this.#onPhase(appliance, tracker, tracker.reading(now, watts));
      }
    }
    appliance.sums?.reading(now, appliance.relayOff ? 0 : watts ?? 0);
    this.#tellBySums(appliance, now);
    this.#passOn(appliance, now);
    this.#publish(appliance);
  }

  /**
   * The plug is unreachable, or its relay is off: whatever it reports, a
   * standby phase from 0 W is not on, as nothing can be drawn or nothing is
   * known to be.
   */
  #nothingDrawn(appliance: Appliance, now: number): void {
    for (const tracker of appliance.phases) {
      this.#onPhase(appliance, tracker, tracker.none(now));
    }
  }

  /** Whether the appliance this one is part of is switched off or draws nothing. */
  #unpowered(appliance: Appliance): boolean {
    const whole = wholeOf(appliance.device, this.#devices);
    const of = whole === undefined ? undefined : this.#appliances.get(whole);
    return of !== undefined && (of.relayOff === true || (of.watts !== undefined && of.watts <= OFF_WATTS));
  }

  /**
   * Whether what an appliance's plug draws now is standby or not: not while
   * it runs, nor while what it is part of runs — its draw is in that one's
   * running then, so a part's standby stays within its whole's.
   */
  #runsWithin(appliance: Appliance): boolean {
    const seen = new Set<string>();
    for (let at: Appliance | undefined = appliance; at && !seen.has(at.device.name); ) {
      if (at.monitor.state === 'running') {
        return true;
      }
      seen.add(at.device.name);
      const whole = wholeOf(at.device, this.#devices);
      at = whole === undefined ? undefined : this.#appliances.get(whole);
    }
    return false;
  }

  /** Tells every meter whether its appliance counts as running, on any change of state. */
  #tellRunning(at: number): void {
    for (const appliance of this.#appliances.values()) {
      appliance.energy.running(at, this.#runsWithin(appliance));
    }
  }

  /** Tells the parts of an appliance when it goes off or on again. */
  #passOn(whole: Appliance, now: number): void {
    for (const part of this.#appliances.values()) {
      if (wholeOf(part.device, this.#devices) !== whole.device.name || part.measured?.watts === undefined) {
        continue;
      }
      const unpowered = this.#unpowered(part);
      if (part.watts === (unpowered ? 0 : part.measured.watts)) {
        continue;
      }
      if (unpowered && part.monitor.state === 'running') {
        part.monitor.switchedOff(now);
      }
      this.#safely(part.device.name, () => this.#take(part, now));
    }
  }

  /**
   * Overtime: on once the appliance has been running for its overtimeMinutes
   * in one go, off when it finishes. Idle: on once it has not run for its
   * idleMinutes, off when it runs again or its relay is switched off.
   * Looked at on every tick, as nothing else happens while a TV runs on all
   * night.
   */
  #checkTimed(appliance: Appliance, now: number): void {
    this.#setTimed(appliance, 'overtime', now, appliance.monitor.progress(now)?.startedAt, 'running');
    if (appliance.device.idleMinutes !== undefined) {
      const { idleFrom } = appliance.device;
      const doing = idleFrom === undefined ? 'not running' : `on, no ${idleFrom}`;
      this.#setTimed(appliance, 'idleOn', now, this.#idleSince(appliance, now), doing);
    }
  }

  /**
   * Since when the appliance has not run — or, with idleFrom, since that
   * phase last ended — kept over a restart. Whatever it draws: a TV in a
   * standby that reads 0 W has not run either. A part does not count while
   * its whole runs: what it draws then is in that one's running. Over once
   * the plug's relay is switched off, so that switching it off by
   * automation is done once; left as it was while nothing is known.
   */
  #idleSince(appliance: Appliance, now: number): number | undefined {
    const { device, watts, reachable, relayOff } = appliance;
    if (relayOff) {
      this.#setIdleSince(appliance, undefined);
      return undefined;
    }
    if (watts === undefined || reachable === false) {
      return appliance.idleSince;
    }
    if (device.idleFrom !== undefined) {
      // Started by the phase ending, and over when it starts again, in #onPhase;
      // held while another phase is on, as heating up after the pump ran at switch-on.
      return this.#idleHeld(appliance) ? undefined : appliance.idleSince;
    }
    const idle = !this.#runsWithin(appliance);
    this.#setIdleSince(appliance, idle ? appliance.idleSince ?? now : undefined);
    return appliance.idleSince;
  }

  /** Another phase than the one Idle counts from is on: it is in use, whatever ran before. */
  #idleHeld(appliance: Appliance): boolean {
    const { idleFrom, idleFromSeconds } = appliance.device;
    // With idleFromSeconds, that phase holds the count too: it runs, it is in use.
    return appliance.phases.some((tracker) => tracker.active && (idleFromSeconds !== undefined || tracker.name.trim() !== idleFrom));
  }

  #setIdleSince(appliance: Appliance, since: number | undefined): void {
    if (since !== appliance.idleSince) {
      appliance.idleSince = since;
      this.#store?.update(appliance.device.name, { idleSince: since });
    }
  }

  #setTimed(appliance: Appliance, sensor: TimedSensor, now: number, since: number | undefined, doing: string): void {
    const { device } = appliance;
    const minutes = device[TIMED_SENSORS[sensor].key];
    if (minutes === undefined) {
      return;
    }
    const on = since !== undefined && now - since >= minutes * 60_000;
    if (on === (appliance.timed[sensor] ?? false)) {
      return;
    }
    appliance.timed[sensor] = on;
    appliance.accessory?.setTimed(sensor, on);
    if (on) {
      this.log.info(`${device.name}: ${doing} for ${formatDuration((now - since!) / 1000)} — ${TIMED_SENSORS[sensor].label}`);
    }
  }

  #onPhase(appliance: Appliance, tracker: PhaseTracker, change: PhaseChange | undefined): void {
    if (!change) {
      return;
    }
    const { device } = appliance;
    // Idle counting from this phase: from when it ends, not while it lasts.
    if (device.idleMinutes !== undefined && device.idleFrom !== undefined && !appliance.relayOff) {
      if (device.idleFrom === tracker.name.trim() && device.idleFromSeconds !== undefined) {
        // Only a long enough run starts the count; a short one goes on from its end, as any phase.
        // While it runs, the count is held, not cleared: a rinse after a coffee leaves it going.
        const lasted = (change.until ?? change.at) - (change.from ?? change.since ?? change.at);
        if (!change.active || change.short) {
          if (lasted >= device.idleFromSeconds * 1000) {
            this.#setIdleSince(appliance, change.at);
          } else if (appliance.idleSince !== undefined) {
            this.#setIdleSince(appliance, Math.max(appliance.idleSince, change.at));
          }
        }
      } else if (device.idleFrom === tracker.name.trim()) {
        this.#setIdleSince(appliance, change.active && !change.short ? undefined : change.at);
      } else if (appliance.idleSince !== undefined && (!change.active || change.short)) {
        // Another phase over: the count starts again from its end.
        this.#setIdleSince(appliance, Math.max(appliance.idleSince, change.at));
      }
    }
    // A start the sums told already is not told again: a shot timer would count from later.
    this.#sendMessages(device, tracker.name, change, appliance.sums?.holdsStart(tracker.name) ?? false);
    if (appliance.sums && change.from !== undefined) {
      if (change.active && !change.short) {
        appliance.sums.rulesStarted(tracker.name, change.from);
      } else {
        appliance.sums.rulesEnded(tracker.name, change.from, change.until ?? change.at, change.at, !change.shortOfOn);
      }
    }
    if (change.short) {
      appliance.accessory?.phaseHappened(tracker.name);
      this.#mqtt?.pulse(phaseTopic(this.#mqttPrefix, device.name, tracker.name));
      this.#store?.increment(device.name, phaseKey(tracker.name), change.at);
      this.log.info(`${device.name}: ${tracker.name}, ${formatDuration((change.inBandMs ?? 0) / 1000)} in range`);
      return;
    }
    appliance.accessory?.setPhase(tracker.name, change.active);
    if (change.active) {
      this.log.info(`${device.name}: ${tracker.name}`);
    } else {
      const lasted = change.since === undefined ? '' : ` after ${formatDuration((change.at - change.since) / 1000)}`;
      if (change.shortOfOn) {
        // Known too short once it ended: not the phase after all.
        this.log.info(`${device.name}: ${tracker.name} ended${lasted} — only ${formatDuration((change.until! - change.from!) / 1000)}, not counted`);
      } else {
        this.#store?.increment(device.name, phaseKey(tracker.name), change.at);
        this.log.info(`${device.name}: ${tracker.name} ended${lasted}`);
      }
    }
  }

  /** The sums beside the rules, for the phases by difference that send messages: see sums.ts. */
  #bySums(device: DeviceConfig, steps?: Record<string, number>): HindsightSums | undefined {
    const phases = (device.phases ?? []).filter(({ name, byDifference }) => byDifference &&
      (device.messages ?? []).some((message) => message.phase === name.trim()));
    return phases.length > 0 ? new HindsightSums(phases, steps) : undefined;
  }

  /**
   * What the sums tell beside the rules: a run started live the rules do not see yet, its end,
   * a run the rules never saw, started and ended at once, and a length corrected — its end
   * message again, which a display showing the length takes over the earlier one.
   */
  #tellBySums(appliance: Appliance, now: number): void {
    const { device, sums } = appliance;
    if (!sums) {
      return;
    }
    const events = sums.due(now);
    // The steps learned, kept for a restart: only when one changed.
    const steps = sums.steps();
    if (JSON.stringify(steps) !== JSON.stringify(appliance.keptSteps ?? {})) {
      appliance.keptSteps = steps;
      this.#store?.update(device.name, { sumsSteps: steps });
    }
    for (const event of events) {
      this.#logBySums(device, event);
      const name = event.phase.trim();
      const moments: ('start' | 'end')[] = event.kind === 'start' ? ['start'] : event.missed ? ['start', 'end'] : ['end'];
      for (const when of moments) {
        for (const message of (device.messages ?? []).filter((m) => m.phase === name && m.when === when)) {
          this.#mqtt?.send(message.topic, fillMessage(message.payload ?? '', { appliance: device.name, phase: name, seconds: event.seconds }));
        }
      }
    }
  }

  #logBySums(device: DeviceConfig, event: SumsEvent): void {
    const what = `${device.name}: ${event.phase.trim()}`;
    if (event.kind === 'start') {
      this.log.info(`${what} by sums, on top of what ran ${formatDuration(event.seconds)} ago`);
    } else if (event.missed) {
      this.log.info(`${what} ${formatDuration(event.seconds)} by sums, not seen by the rules`);
    } else if (event.was !== undefined) {
      this.log.info(`${what} ${formatDuration(event.seconds)} by sums, was ${formatDuration(event.was)}`);
    } else {
      this.log.info(`${what} ended by sums after ${formatDuration(event.seconds)}`);
    }
  }

  /**
   * The appliance's own MQTT messages for this phase starting or ending. A
   * short phase, known only once it is over, starts and ends at once.
   */
  #sendMessages(device: DeviceConfig, phase: string, change: PhaseChange, startedBySums: boolean): void {
    if (!this.#mqtt || !device.messages?.length) {
      return;
    }
    const name = phase.trim();
    const from = change.from ?? change.since ?? change.at;
    const ended = change.until ?? change.at;
    const moments: ['start' | 'end', number][] = change.short
      ? [['start', ended - from], ['end', ended - from]]
      : [[change.active ? 'start' : 'end', (change.active ? change.at : ended) - from]];
    for (const [when, ms] of moments.filter(([when]) => when === 'end' || !startedBySums)) {
      for (const message of device.messages.filter((m) => m.phase === name && m.when === when)) {
        this.#mqtt.send(message.topic, fillMessage(message.payload ?? '', { appliance: device.name, phase: name, seconds: ms / 1000 }));
      }
    }
  }

  get #energyPath(): string {
    return join(this.#dataPath, 'energy.json');
  }

  /** Writes what each plug has used, for the Statistics tab of the settings page. */
  #saveEnergy(always = false): void {
    if (this.#appliances.size === 0 && !always) {
      return;
    }
    const now = Date.now();
    for (const { device, energy, monitor } of this.#appliances.values()) {
      energy.tick(now);
      energy.prune(now);
      this.#ledger[device.name] = energy.record;
      // And what a running cycle has used so far, for its line in the log
      // when it finishes after a restart.
      const progress = monitor.progress(now);
      if (progress) {
        this.#safely(device.name, () =>
          this.#store?.update(device.name, { cycleWattHours: progress.wattHours, cyclePeakWatts: progress.peakWatts }));
      }
    }
    try {
      writeJson(this.#energyPath, this.#ledger);
    } catch (error) {
      this.log.warn(`Could not save the energy statistics: ${message(error)}`);
    }
  }

  /** Does what the settings page asked for, and answers it; see requests.ts. */
  #onRequest(request: PluginRequest, now: number): void {
    const { name } = request;
    const reply = (ok: boolean, text: string) => answer(this.#dataPath, request.id, { ok, message: text });
    const appliance = this.#appliances.get(name);
    if (!appliance) {
      reply(false, `${name} is not running here yet: is it paired?`);
      return;
    }
    if (request.action === 'forget') {
      appliance.monitor.forget(now);
      this.#store?.update(name, { learned: undefined, cycles: undefined, standbyWatts: undefined, runs: [] });
      this.log.info(`${name}: forgot what was learned — learning again from the next cycle`);
      reply(true, 'Forgotten. It learns again from the next cycle.');
      return;
    }
    if (!this.#recorder) {
      reply(false, 'Turn on "Record power readings" first: learning needs the recording.');
      return;
    }
    const samples = readSamples(this.#recorder.dir, name, request.from - BEFORE_MS, request.to + AFTER_MS);
    const learned = appliance.monitor.learnFromMarked(samples, { startedAt: request.from, endedAt: request.to }, now);
    if (!learned) {
      reply(false, 'Nothing to learn there: the draw never went well above where the appliance rests.');
      return;
    }
    this.log.info(`${name}: that was learned from a cycle marked on the Power tab`);
    // What is used now: a threshold fixed in the settings wins over a learned one.
    const { runWatts, finishSeconds } = appliance.monitor.params;
    reply(true, `Running above ${formatWatts(runWatts)}, finished after ${formatDuration(finishSeconds)} below it.`);
  }

  /** Resets the statistics the settings page asked to; see resets.ts. */
  #reset(now: number): void {
    const names = pendingResets(this.#dataPath);
    if (names.length === 0) {
      return;
    }
    for (const name of names) {
      this.#appliances.get(name)?.energy.reset(now);
      delete this.#ledger[name];
      const record = this.#store?.get(name);
      if (record?.counts || record?.lastCycle) {
        this.#store!.update(name, { counts: undefined, lastCycle: undefined });
      }
      this.log.info(`${name}: statistics reset`);
    }
    this.#saveEnergy(true);
    clearResets(this.#dataPath);
  }

  #onTransition(device: DeviceConfig, accessory: ApplianceAccessory | undefined, transition: Transition): void {
    accessory?.update(transition.to);
    const appliance = this.#appliances.get(device.name);
    this.#tellRunning(transition.at);
    if (appliance) {
      const { cycle } = transition;
      if (cycle && !cycle.switchedOff && device.idleMinutes !== undefined && device.idleFrom === undefined && !this.#runsWithin(appliance)) {
        // Not running since it went quiet, not since that was long enough to call it finished:
        // a desk quiet for its hour of pauses before Finished then waited another hour for
        // Idle, and was switched off by hand first (17.11.2026).
        this.#setIdleSince(appliance, cycle.startedAt + cycle.seconds * 1000);
      }
      this.#checkTimed(appliance, transition.at);
    }
    this.#store?.update(device.name, {
      state: transition.to,
      since: transition.at,
      cycleStartedAt: transition.to === 'running' ? (transition.startedAt ?? transition.at) : undefined,
      cycleWattHours: undefined,
      cyclePeakWatts: undefined,
    });

    const { cycle } = transition;
    if (cycle) {
      this.#store?.increment(device.name, FINISHED, transition.at);
      this.#store?.update(device.name, {
        lastCycle: { startedAt: cycle.startedAt, endedAt: transition.at, seconds: cycle.seconds, wattHours: cycle.wattHours },
        runs: withRun(runsOf(this.#store.get(device.name)), {
          seconds: cycle.seconds,
          ...this.#startOf(appliance, cycle.startedAt, cycle.startedAt + cycle.seconds * 1000),
        }),
      });
      this.log.info(
        `${device.name}: Finished${cycle.switchedOff ? ' (switched off)' : ''} — ran ${formatDuration(cycle.seconds)}, ` +
          `${(cycle.wattHours / 1000).toFixed(2)} kWh, peak ${formatWatts(cycle.peakWatts)}`,
      );
    } else {
      this.log.info(`${device.name}: ${STATE_NAMES[transition.to]}`);
    }
  }

  /** A finished cycle's first minutes, if the readings reach back to its start. */
  #startOf(appliance: Appliance | undefined, startedAt: number, endedAt: number): { start?: number[] } {
    const start = appliance?.monitor.startOf(startedAt, endedAt);
    return start && start.length > 0 ? { start } : {};
  }

  #logLearned(device: DeviceConfig, learned: Learned, cycles: number): void {
    const { runWatts, finishSeconds } = learned.params;
    this.log.info(
      `${device.name}: learned from ${cycles} cycle${cycles === 1 ? '' : 's'} — running above ${formatWatts(runWatts)} ` +
        `(it rests at ${formatWatts(learned.restWatts)}), finished after ${formatDuration(finishSeconds)} of quiet ` +
        `(longest pause ${formatDuration(learned.longestPauseSeconds)}).`,
    );
  }

  #uuid(name: string): string {
    return this.api.hap.uuid.generate(`${PLUGIN_NAME}:${name}`);
  }

  /** Drops accessories whose plug was removed from config.json, or shows nothing any more. */
  #prune(devices: DeviceConfig[]): void {
    const wanted = new Set(devices.filter(showsInHomeKit).map(({ name }) => this.#uuid(name)));
    const stale = [...this.#cached.entries()].filter(([uuid]) => !wanted.has(uuid));
    if (stale.length === 0) {
      return;
    }
    this.log.info(`Removing ${stale.length} accessory/accessories no longer in the config`);
    this.api.unregisterPlatformAccessories(
      PLUGIN_NAME,
      PLATFORM_NAME,
      stale.map(([, accessory]) => accessory),
    );
    for (const [uuid] of stale) {
      this.#cached.delete(uuid);
    }
  }

  /** Nodes on the fabric that no configured appliance claims. */
  #unclaimed(controller: MatterController, registry: NodeRegistry): bigint[] {
    const names = new Set(this.#devices.map(({ name }) => name));
    const claimed = new Set(
      registry
        .entries()
        .filter(([name]) => names.has(name))
        .map(([, id]) => id),
    );
    return controller.commissionedNodes().filter((id) => !claimed.has(id));
  }

  /** Nodes on the fabric that no configured plug claims — usually a renamed plug. */
  #reportStrays(controller: MatterController, registry: NodeRegistry): void {
    const strays = this.#unclaimed(controller, registry);
    if (strays.length > 0) {
      this.log.warn(
        `Paired but not configured: node ${strays.join(', ')}. A plug that was renamed ` +
          'or removed from the config stays paired until it is removed in the Home app.',
      );
    }
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
