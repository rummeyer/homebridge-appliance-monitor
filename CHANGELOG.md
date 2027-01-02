# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [semantic versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.28.1] – 2027-01-02

### Fixed

- **Shot timer messages** told a wrong length now and then, mostly with the
  milk steaming during or right after a coffee: a heater coming on was taken
  for the pump stopping, something else changing for its start, and the seconds
  were lost in which the milk and the heater came on or went off.

## [1.28.0] – 2027-01-01

### Added

- Running can be shown as a **faucet** (`runningAs: "faucet"`), on while the
  appliance runs, for a washing machine or a dishwasher. Like the outlet, it
  only shows: tapping it switches nothing.

### Changed

- `heating-led.js`: heated from 44.8 °C, not 37.8 °C.
- `heating-led.js`: green only while the thermometer is at that temperature,
  red while it is not or says nothing. It no longer falls back to the heating
  phase, and no longer stays green once it was.

## [1.27.2] – 2026-12-21

### Fixed

- **ShotTimer 5.26: the OFF countdown** came minutes after switching on a warm
  machine, as Overtime counts only once the plugin sees it running. It now
  shows from switching on, as long as Overtime counted the last time, until
  the plugin's own time comes.
- **ShotTimer 5.26: the heating bar** ran ahead of the countdown beside it,
  by the temperature, which rises slower and slower near the end. With a
  countdown, the bar now goes by it.

## [1.27.1] – 2026-12-09

### Fixed

- **A rinse and a coffee drawn while the milk froths** were one run of the
  pump until the machine was switched off: the shot timer at 117 s
  (9.12.2026). The pump stopping as the heater came on over the milk, at what
  heater and milk had drawn before, now ends the rinse; and a coffee whose
  pump ran on in the heater's burst ends as the burst falls, not as it began.

## [1.27.0] â 2026-12-02

### Added

- **Idle only after a long enough run** (`idleFromSeconds`, *… if it
  lasted* in the settings): with *Idle counted from*, only a run of that
  phase at least this long starts the count — a coffee drawn, not a rinse or
  the pump at switch-on. A coffee machine switched off by Idle 5 minutes after
  it heated up, the pump having run 6 s at switch-on (2.12.2026): from the pump
  runs recorded, rinses and switch-on take up to 14 s, coffees from 16 s.

### Fixed

- ShotTimer 5.25: the thermometer goes first, and counts as failed only after
  15 minutes without a reading, heating up too — not after three. A sensor
  sending only now and then was quiet for 7 and 5 minutes as the machine heated
  up, and HEATING ended at 35 °C (2.12.2026). As the plug's LED ring has it.

### Changed

- `heating-led.js`: heated from 37.8 °C, not 38 °C — as ShotTimer's
  *Preheated from* and a HomeKit automation have it.

## [1.26.0] — 2026-12-01

### Added

- ShotTimer 5.24: **Run-out** — how long the pump runs on after the coffee has
  stopped, left off the count and the result. A plug cannot tell it from the
  shot by its draw; set it once by a stopwatch (2 s on the machine here: a shot
  of 20 s showed 22). Plug delay for a plug reporting every second: 1 s.

### Fixed

- **By sums after a restart:** the step a phase adds — the pump's 54 W — is kept
  over a restart of Homebridge, with the device's other learning. Learned anew
  from a reading on the way up, it came out at 17 W, and a coffee drawn beside
  the heater was seen only as the heater went off: the shot timer started 15 s
  late at 18, ran on to 31 and went back to 26 (1.12.2026).
- **By sums, the start:** a run with the phase on top of something else begins
  at a reading of the phase alone just before it — the pump a second on its own
  before the heater came on beside it — not at the first level with both: the
  shot timer no longer starts a few seconds short.

## [1.25.0] — 2026-11-27

### Added

- **By sums, beside the rules: on live, and runs the rules never saw.** A
  phase By difference that sends messages is started by sums as soon as its
  level is held for a second reading on top of the one beneath, where the
  rules do not have it on yet — the pump coming on beside the heater or the
  milk, which the rules see only as it stops, if at all; from rest, a second
  before them. The rules' start for the same run is not sent again; their end
  ends it, or else the sums do once the level beneath has held five seconds.
  A run of 5 s or more the rules never saw is told once it is over, its start
  and end at once. Corrections of a length come within 20 s of its end only:
  later, the levels at the far end of the draw kept are cut off. Over the
  coffee machine's runs of 28.10.–27.11.2026, 12 runs came out right that did
  not before, none the other way (27.11.2026: a rinse of 10 s beneath the milk
  and the heater, not on the clock at all). What the learned model on the
  branch `phase-recognition` did live, without a model: the branch is gone.

## [1.24.0] — 2026-11-25

### Added

- **By difference, looked at again by sums.** A phase By difference that
  sends an end message is looked at again five seconds after it ends: every
  level the draw held in the last four minutes is something on its own or
  that and the phase's step on top — a level a step above another held within
  a minute and a half. Where that sees the run otherwise, its end message goes
  out again with the length by sums: a shot timer showing it takes the later
  one. Nothing is known of what the other levels are; the step is the phase's
  own, from the draw. Over the coffee machine's runs of 11.–25.11.2026, a
  coffee being 20–23 s and a rinse 7–10 s, 51 of 58 as they were, against 46
  by the rules alone (25.11.2026: a coffee of 23 s beside the milk and the
  heater, told as a rinse of 4 s).

### Changed

- ShotTimer 5.23: heating up from cold, the countdown starts from how long
  the machine took before rather than at **Cold preheat**. The clock keeps
  its last twenty warm-ups, from where the temperature started to
  **Preheated from**, and starts at the longest of the last five from within
  3 °C of where it starts now, with three minutes on top, once there are
  three of them; **Cold preheat** at the most and until then. From 21 °C the
  machine took 17 to 38 min, lately around 20; the countdown started at 40
  every morning. Played over the warm-ups since 28.10.2026, it starts nearer
  by 3.4 min on average, too short once, by two minutes.

## [1.23.2] — 2026-11-24

### Changed

- ShotTimer 5.22: heating up, a temperature fallen back below the highest
  it read since switching on lets the countdown say later again, up to
  **Cold preheat**: switched on warm, the group rose to 34.4 °C, fell back
  to 33.4 and crept on, and the countdown stood at 0:00 for seven minutes
  (22.11.2026).
- ShotTimer 5.21: heating up, the countdown is pessimistic — rather HEATED
  a little before it runs out than a 0:00 standing still. The rate slows as
  the group nears 1 °C above **Preheated from**, not 4 °C, with a minute on
  top; **Cold preheat**, which it starts at, is 40 min by default, from 30:
  cold mornings took up to 38. Over the warm-ups since 28.10.2026 it ran out
  early in 28 of 41, by up to eight minutes; now in 2, by half a minute at
  most.

### Fixed

- Dashboard: in Safari the Home look's backdrop covered part of the window
  only, white beside and beneath it — the page's zoom, a fifth smaller, is now
  on the content rather than the root, and the page paints its own ground
  under all.

## [1.23.1] — 2026-11-19

### Fixed

- **Idle counts from when the appliance went quiet,** not from when that had
  lasted long enough to call it finished. A desk with an hour of pauses
  learned waited an hour for Finished and then the hour of its Idle, and
  was switched off by hand first (17.11.2026).

## [1.23.0] — 2026-11-18

### Changed

- **Dashboard: the statistics in colour.** Each period's kWh from green, the
  appliance that used least, to red, the one that used most, by its rank
  among them, through yellow and orange; in each look its own shades — the
  Home look's light ones over the wallpaper. What shows as 0.00 kWh stays
  grey, parts and the total as they were.
- **Settings saved under names that match the settings page.** Idle's
  `idleOnMinutes` and `idleOnFrom` are `idleMinutes` and `idleFrom`; a
  phase's `minSeconds`, `holdSeconds` and `maxSeconds` are
  `onAfterSeconds`, `offAfterSeconds` and `shorterThanSeconds`, and its
  `onDown` and `byDifference` switches one choice, `counts`: `always`,
  `comingDown` or `byDifference`. The earlier names, and those before them,
  are still read; the settings page renames them as it opens, so the next
  Save writes the new ones.
- **ShotTimer 5.20**, from 5.9:
  - Heating up, the countdown starts at **Cold preheat** and only ever gets
    shorter, the rate counting once the thermometer has moved a degree and
    slowing as the group nears 4 °C above **Preheated from**; the bar moves
    by the time too. Past the countdown the machine counts as heated.
  - Heating up, line 2 takes turns every three seconds with how far, how
    long until heated, and when it is switched off once a coffee or a rinse
    has started Idle's count; past the countdown, how long it has been on.
  - **Preheated from** is 40 °C by default, from 38 °C.
  - A thermometer that has risen a degree heating up and then sends nothing
    for three minutes has gone quiet, not after fifteen.
  - **Hide under**, 4 s by default: a pump run shorter than this is not
    shown — the heater switching off through the pump's range.
  - **Shots from**, 10 min by default: heating up from cold, a pump shows
    as a shot only this long before heated at most; the heater switching
    on cold was taken for it.
  - The count stops at the time the plugin says the draw fell below the
    pump's range, less the plug delay, not when the message arrives; a
    result is not a second or two below the count shown, and holds it only
    a second above it.
  - A second end while the result shows decides shot or rinse anew.

### Fixed

- ShotTimer: heating up, the app stopped with a division by zero when two
  readings of the thermometer were whole degrees.
- Coffee machine: a pump seen beside the heater is alone again once the
  draw settles in its band, the heater off — not still beside something,
  all above the band counted as the pump until the draw fell below
  (18.11.2026: a coffee of 22 s, the milk coming on as it stopped, a shot
  of 96 s until the milk ended).
- Coffee machine: a pump beside the milk seen stopping as the heater comes
  on, when the heater lands at what it drew beside the milk before, and
  the pump starting again once the heater is off, is a run of its own
  (17.11.2026: 4 s, the heater, then a coffee of 22 s, a shot of 35 s on
  the clock).
- Phases, by difference: the pump stopping beneath the heater beside the
  milk, the draw back down at the milk once known quiet, ran on until the
  heater went off, not stopping as it came on (14.11.2026: a rinse of about
  7 s taken for a coffee of 16 s). And a phase on before its end was known
  — with byDifference, the time above the band counting — is not counted
  when it ends a draw shorter than **On after**: the coffee taken back
  (14.11.2026, and 4.11.2026: a rinse of 5 s, the heater on over it for
  long after).
- **Coffee machine: a heater burst is not the grinder.** A reading lost in
  the heater's fall left a moment on the way, 890 W say, that was taken for
  a level, and the step down to it for the grinder stopping unseen beneath
  the heater. Such a level now has to be seen held, or be one the heater is
  known to draw alone. In the recordings since 29.10.2026, three grinds
  fewer, all heater bursts; nothing else changes.

## [1.22.4] — 2026-11-08

### Changed

- ShotTimer 5.9: while heating up with a thermometer, the time left counts
  down from **Cold preheat** as switched on, until the rate the group rises
  at says sooner; past it, the rate. At first it hardly rises, and the rate
  alone said hours.

### Fixed

- Coffee machine: a coffee whose pump ran alone only a moment before the
  heater came on beside it starts on the clock at once. The time above the
  pump's range counted only after 2 s alone; settled at a band's size above
  what the heater lately drew alone, the pump runs on beside it now
  (7.11.2026: started 16 s late).
- A phase no longer switches on while the draw falls by no more than its
  range from a level above it: the pump may be stopping beneath it
  (2.11.2026: a rinse of 14 s counted as a coffee).
- Coffee machine: a coffee drawn beside the milk ends where the heater came
  on over it, when the draw comes back down to the milk alone. It ran on
  until the milk stopped (8.11.2026: 23 s taken for 95 s).

## [1.22.3] — 2026-11-06

### Fixed

- Coffee machine: a rinse while the milk froths, the heater going off just
  as the pump stops, is no longer counted as a coffee. The draw fell from
  heater, pump and steam straight to the steam alone, and the pump counted
  on beside the steam until it closed (3.11.2026: a coffee of 69 s). Levels
  held for 10 s with nothing pumping, such as the steam, are remembered now,
  and settling back at one ends the pump.
- Coffee machine: a coffee drawn while the milk froths ends when the pump
  stops, not when the milk does. The draw stepped back down to the steam,
  for a second or a few before the heater came on again, and the pump counted
  on (4.11.2026: a coffee of 21 s counted as 55 s; 5.11.2026: 21 s as 31 s).
  A step down by the pump's size, straight back to the draw the pump started
  beside, ends it now.
- Coffee machine: a coffee started alone, then the heater and the milk on
  beside it, is no longer ended after the hold. The draw stayed above the
  pump's range throughout, and the hold ran from when it first rose there
  (6.11.2026: a coffee of 22 s shown as 4 s). The hold now starts again at
  each new level the draw settles at.
- Coffee machine: a coffee started just as the heater went off beside the
  milk is seen. Its step was lost in the fall, so the level after the burst
  is now compared with the one before it (6.11.2026: a coffee of 23 s not
  counted, only its last 7 s shown).

## [1.22.2] — 2026-11-02

### Changed

- ShotTimer 5.7: the running count holds where it is when the pump stops,
  rather than going back by the plug delay; only the result in green is the
  plugin's exact count. A rinse says RINSE at once, in white until then.
- ShotTimer 5.8: HEATING ends after **Cold preheat** at the latest. Switched
  on warm without a thermometer, it waited for the heating phase to end,
  which the heater keeping the boiler hot every half a minute can hold off
  for hours. A thermometer counts as gone quiet after fifteen minutes
  without a reading, also once it had risen, not only when it had not
  changed since switching on.

### Fixed

- By difference, a rinse whose pump ran alone a moment too short before the
  heater came on beside it, and that ended with the heater alone, was missed
  about every second time, by how the readings fell between seconds: the
  pump's step down beneath the heater now counts it all along there too.

## [1.22.1] — 2026-10-31

### Fixed

- A step down by the pump's size while the heater ran, eight minutes after
  switching on, was taken for a pump that had started unseen: a pump run
  and a coffee of 478 s, which ended the clock's heating display and made
  Idle switch the machine off before the coffee. Such a pump is now no
  longer than two minutes.
- A rinse whose pump was in its range alone just short of two seconds
  before the heater came on beside it went unseen, though its stop beneath
  the heater was: its time from the start counts now (a rinse of 5 s).

## [1.22.0] — 2026-10-29

### Added

- **What electricity costs**, under General: **Pricing** on, **Price per
  kWh** (in cents), **Base fee per month** and **Currency**. The Statistics
  tab and the dashboard show each value's cost after it, and under the
  total the fee's share of each period and the total cost with it; the
  bubble over a row, what its standby costs a year.
- **Prices that change**: a changed price holds from the next day. The
  plugin notes each price in `prices.json` and prices each day at the one
  that held then, so energy used before keeps its price; the first price
  holds from the first recording. General lists the prices noted, and a
  red line says when a change is waiting.
- **The statistics sort by a column**, by name from A to begin with: a
  click on its header, the biggest first; again the other way round. An
  appliance's parts stay under it, and the arrow shows on the column
  sorted by only.
- **By difference** tells the pump by its steps between levels: starting
  beside the steam or the heater — a coffee drawn while the milk froths —
  stopping beneath them, or seen only as it stops, having started with
  them. Settled back at what the heater draws alone, the pump has stopped.
- A red sign at **By difference** for a plug that reports too seldom for it,
  as an Eve Energy: the settings page measures how often its readings
  change. The README says to choose **Always** for such a plug, with which
  the shot timer works too.

### Changed

- The dashboard's tiles are in the order of their names, after the total.
- The appliance list in the settings marks only one not paired yet, rather
  than each one paired; a pairing left over by one now read over MQTT does
  not count.
- The MQTT fields' help says what goes in them, and the README's
  screenshots are new.

### Fixed

- A rinse whose pump stopped as the heater came on was counted as a coffee:
  the heater alone after it counted on (a rinse of 6 s taken for a coffee
  of 16).
- A rinse's end was taken back by the heater's first reading passing
  through the pump's range, and the clock counted on (5 s shown as 8).
- A pump that stopped beneath the heater went unseen when the heater went
  off right after, a single reading later (2 s shown as 6).

## [1.21.0] — 2026-10-28

### Changed

- **Counts**, one choice per phase in place of two checkboxes: **Always**,
  **Coming down** (what was *On down*) or **By difference** (what was *Off on
  drop*, `byDifference` in the config) — the two never went together. A
  phase's settings with both on use by difference, and say so.
  `offOnDrop` and `offBelow` are read as `byDifference`.
- The README says what a phase counts in a section of its own, and has new
  screenshots of the Power and Settings tabs.

## [1.20.0] — 2026-10-28

### Changed

- **Off below** is called **Off on drop** (`offOnDrop`), as it now ends a
  phase on any drop: below the range, or above it by about its lower end.
  `offBelow`, as 1.18 and 1.19 called it, is read as it.

### Fixed

- With **Off on drop**, time above the range counts towards "On after" only
  once the draw has been in the range for 2 seconds: a heater warming up
  passes through it in a single reading on its way up, and its burst of a
  few seconds started the coffee machine's Pumpe, and with it the shot
  timer.
- With **Off on drop**, a fall above the range by about the range's lower end
  counts as the end: the pump stopping beneath the heater, which runs on. A
  rinse of 12 seconds with the heater on 8 seconds longer was taken for a
  20-second coffee.
- Settings, Power tab: the phase row keeps its fit with the longer label.

## [1.19.0] — 2026-10-27

### Changed

- A phase's upper end is called **To**, so that a range reads From … To.
- With **Off below**, "On after" also counts the time above the range, from
  the draw entering it until it falls below. It then measures a draw as
  "Shorter than" does: a coffee on after 15 seconds and a rinse shorter than
  15 seconds are one or the other, never both nor neither, whether the heater
  came on beside the pump or not.

### Fixed

- Settings, Power tab: numbers such as 1000 fit their fields again; with Off
  below, the four checkboxes had left them too narrow. The number fields have
  no arrows and are just wide enough, the name takes the rest, and each
  checkbox's label sits closer to it.

## [1.18.0] — 2026-10-27

### Added

- Phases: **Off below** (`offBelow`), for a phase to end after 3 seconds
  below its range rather than after its "off after", which then counts only
  the time above it. A coffee machine's pump with the heater beside it is
  still held on; one stopped at the few watts of keeping warm is off, and a
  rinse a few seconds before the coffee no longer runs into it, so a shot
  timer counts the coffee alone.
- MQTT: `<name>/relay`, `ON` or `OFF`, how the plug's relay is switched, for
  a plug with one once it has said.

### Changed

- A phase not on yet forgets the draw that was making it once the draw has
  been below its range for 3 seconds, rather than for its "off after". On a
  plug that reads every second, a coffee machine flushed a few seconds before
  the coffee, or a single reading in the range as its heater switched off,
  made the coffee's start that much earlier and the coffee that much longer.
- "Shorter than" is from the draw entering the range to it falling below,
  a time above it included, rather than the seconds in the range added up: a
  coffee with the heater beside the pump for half of it was taken for a
  rinse. A short phase is known 3 seconds after it, rather than after its
  "off after".
- `extras/awtrix-ng`, the coffee machine app, 5.2: on the display, and
  holding it, exactly while the machine's plug is switched on, by `relay`;
  the setting **Stay on screen while on** and the coming up for a shot or
  once preheated are gone. Without `relay`, from an earlier plugin, while the
  machine runs, as before.
- `extras/shelly/heating-led.js`: the ring is switched off while the plug is,
  as the plug showed red with its colour for off black.
- `extras/awtrix-ng`, the coffee machine app: the machine is on from its plug
  being switched on, by `relay`, not once the plugin sees it running, which a
  warm machine whose heater comes on for seconds at a time takes minutes to;
  heated, heating up and the OFF time count from then.

## [1.17.0] — 2026-10-26

### Added

- Readings over MQTT, instead of a Matter pairing: an appliance can take
  its watts and relay from a topic a plug publishes to — a number, or JSON
  with them under `apower` and `output`, a Shelly's keys, or keys of its
  own — and whether it is connected from an online topic. For a Shelly
  whose Matter side has no power reading, as the Plug S Gen3's has not.
  `extras/shelly/power-mqtt.js` is a script for the Shelly that sends every
  change within a second, where its own status messages leave out small ones.
  On the settings page, **Readings from** chooses between the appliance's
  own Matter pairing, a bridge's it shares (what **Pairing** was) and an
  MQTT topic; with the topic, nothing of pairing or polling is shown.
- `extras/shelly/heating-led.js`: a coffee machine's heating up on a Shelly
  plug's LED ring — red while it heats up, green once heated, dark while the
  plug is off — from the heating phase and a thermometer, if there is one.

### Changed

- The settings page and the config schema name no plugs by make: what
  they say holds for any plug.

### Fixed

- A new pairing code for an appliance already paired pairs the plug it
  belongs to: a new plug given the old one's name was not paired while the
  old one was known. The old pairing is let go only once the new one works.
  A code for a plug paired here already is that of the one plug no
  appliance has any more — another appliance's old plug, moved over — or,
  with none, the same plug's, as the Home app shows a new code each time.

## [1.16.2] — 2026-10-26

### Added

- MQTT: `<name>/phase/<phase>/until`, while a phase is on, when the draw
  fell below its range, at once rather than after the phase's "off after";
  empty while the draw is in it or above. A display can stop counting a
  coffee as the pump stops.

### Changed

- The dashboard's browser tab in the Home look is titled **Home (Appliance
  Monitor)**, told apart from Apple's Home in a row of tabs.
- Idle counted from a phase (`idleOnFrom`) waits while another of the
  appliance's phases is on, and counts again from when that ends. A coffee
  machine that pumps for a moment as it is switched on was switched off
  while it was still heating up.

### Fixed

- A cycle running across a restart of Homebridge keeps the time its draw
  rose, as `<name>/since` and Overtime count from, rather than starting
  over a minute later from when running had become clear.

- A phase ends where the draw fell below its range: the `{duration}` and
  `{seconds}` of its end, and when Idle counts from. Not where it last left
  the range, as a coffee machine's heater beside the pump for the last
  seconds, above the pump's range, made a 50 s coffee 36 s; nor where it
  rose above it again, as the heater coming on after the pump had stopped
  made a 20 s coffee 36 s and a 5 s rinse 18.

- `extras/awtrix-ng`, not part of the package — the coffee machine app, 3.4
  to 5.1:
  - While it heats up, line 2 shows how far, from the temperature it was
    switched on at to **Preheated from**, as a bar like the one AWTRIX NG
    boots with or as a percentage (**Heating up as**), taking turns with
    how long until then at the rate of the last five minutes; a heat
    exchanger's group hardly rises at first. Once heated it stays so when a
    reading dips below. A thermometer that still reads what it did at
    switching on fifteen minutes later counts as gone quiet, as a Zigbee sensor
    fallen off its network, and the app goes on as without one.
  - Without a thermometer, a machine switched on after being off for **Cold
    after** (45 minutes) is heated once it has been on for **Cold preheat**
    (30 minutes), counting down to it, as the boiler is hot long before the
    group; one switched on sooner, once the heating phase has ended.
  - Reloaded, as by an update or a restart of the clock, the app carries on
    from the temperature the machine was switched on at, kept in the
    clock's store, rather than heating up again from the current one.
  - A rinse no longer ends the heating up, as a pump a moment long when the
    machine is switched on did; a coffee made while heating up shows the
    time until it is switched off below its result.
  - While the machine is in use, OFF stands still at Idle's full time rather
    than showing Overtime's, an hour away; once the time is up, OFF alone
    rather than a 0:00 that stands still.
  - **Pump off below** is gone: the shot's count stops when the plugin says
    the draw fell below the pump phase's range, and runs on if it comes back
    into it. The heater coming on after the pump no longer starts it again.
  - With **Stay on screen while on**, the app comes up as the machine is
    switched on rather than at its turn in the rotation, and without the
    setting once it is preheated. Brought up with nothing to show yet, after
    a reload say, it waits a second for the machine's topics rather than
    flashing the next app; after reconnecting, a switch-on time that came
    just before its state is kept rather than shown as 0:00.
  - On a TC001, install `ShotTimer.tc001.be`, made by `tc001.py`: a copy
    without comments, help texts and the 16 × 16 cup, as `ShotTimer.be` has
    grown past the 24 KB a TC001 takes for a script.
  - 4.0 and 4.1, a setting for every topic, are gone again: they asked for
    more subscriptions than AWTRIX NG holds for an app. After them, set the
    settings again where yours differ from the defaults.

## [1.16.1] — 2026-10-21

### Changed

- The README links to the coffee machine app for AWTRIX NG on the AWTRIX
  Hub.
- `extras/awtrix-ng`, not part of the package: the app runs on a 32×8
  TC001 too, a coffee made while heating up ends the heating up, it uses
  less memory, and the two shot timer MQTT messages are optional — without
  them the pump phase starts and ends the shot.

## [1.16.0] — 2026-10-20

### Added

- MQTT messages of your own: sent to any topic when a phase starts or ends,
  with the appliance, the phase and how long it lasted filled in — a
  notification on a pixel clock, say. Set up on the **Power** tab, below the
  phases.
- MQTT topics for counting down on a display: `<name>/since`, when the
  state began, and `<name>/overtime/at` and `<name>/idle/at`, when those
  turn on, all in Unix seconds.
- `extras/awtrix-ng`: an app for an AWTRIX NG clock showing a coffee
  machine — heating up, time on, time until it is switched off, and a shot
  timer.

### Changed

- Verified by Homebridge; the README says so.
- MQTT's three fields are on a line of their own under **General** in the
  settings, below the dashboard's.

### Fixed

- A plug renamed in the settings is no longer lost: as long as its pairing
  code is still there, it keeps its pairing, statistics and what was learned
  under the new name. Before, it tried to pair again and failed, as the plug
  was paired already. `nodes.json` now remembers each plug's pairing code.
- An appliance's cached accessory is renamed with `updateDisplayName`,
  as Homebridge means it to be.

## [1.15.0] — 2026-10-18

### Added

- **MQTT.** Each appliance's state, published to a broker such as Mosquitto,
  retained and only when it changes: `<prefix>/<name>/state`, `watts`,
  `reachable`, `phase/<phase>`, `overtime` and `idle`, and
  `<prefix>/status` online or offline. Off by default; **MQTT**, **MQTT
  broker** and **MQTT topic prefix** under **General** in the settings. Only
  publishes: nothing sent to it changes anything. See the README's MQTT
  section.

## [1.14.1] — 2026-10-18

### Changed

- The README's configuration table and the code's comments describe Idle
  as 1.14.0 counts it: from not running, whatever the plug draws.
- One threshold for a plug drawing nothing, shared by everything that
  needs it; nothing changes in what it does.

## [1.14.0] — 2026-10-18

### Changed

- **Idle** counts from when the appliance stops running, whatever it
  draws: a TV in a standby that reads 0 W is idle too, where 0.5 W or less
  used to count as off and stopped it. It goes off when the appliance runs
  again or the plug's relay is switched off, so an automation switching
  the plug off on Idle does so once. Counted from the end of a phase, it
  likewise keeps counting once the appliance has switched itself off.

## [1.13.1] — 2026-10-18

### Changed

- The dashboard keeps the plug picked for the power chart for the next
  visit, as it does the time, in the same browser; all plugs again if that
  plug is gone.
- New README screenshots of the settings and the dashboard, as of 1.13.0.

## [1.13.0] — 2026-10-18

### Changed

- The **Idle On** sensor is now called **Idle**, and its fields **Idle
  after** and **Idle counted from**. A sensor still called "… Idle On" in
  the Home app is renamed on start and keeps its automations; one renamed
  there keeps its name. The config keys stay `idleOnMinutes` and
  `idleOnFrom`.

### Fixed

- A plug that is unreachable, or has its relay switched off, no longer keeps
  a phase on: it counts as out of every range, and the phase ends after its
  hold. A standby phase from 0 W stayed on while the plug was gone, or
  switched off and reporting 0 W.
- The relay's state is read on connecting, not only on its next change.
- An unreachable appliance's dashboard tile shows – rather than what it
  drew last.

## [1.12.3] — 2026-10-17

### Changed

- New README screenshots of the dashboard in all three looks and of the
  settings, as of 1.12.2.

## [1.12.2] — 2026-10-17

### Fixed

- **Outlet** was missing from the Icon list in the settings; it is the
  first entry again, above the groups.
- The Icon field is always under the name: for an appliance sharing a
  bridge's pairing, the Device field now takes the pairing code's place
  next to Pairing.

## [1.12.1] — 2026-10-17

### Changed

- New README screenshots: the dashboard's Home look with the appliance
  icons, and the settings with the Icon list and Idle On's new hint.

## [1.12.0] — 2026-10-17

### Added

- **Icon** per appliance, under its name in the settings (`icon`): what
  its tile shows in the dashboard's Home look instead of an outlet. 64 to
  pick from, in groups — washing machine, dryer, TV, coffee machine, desk
  lamp, computer, car charger and more — from Material Symbols (Apache
  License 2.0), in the same filled, rounded look. HomeKit is not changed by
  it.

## [1.11.2] — 2026-10-17

### Fixed

- The hint under **Idle on after** said "On standby this long", which was
  wrong for an appliance counted from the end of a phase. It now says what
  Idle On counts: "This long after the end of Bezug", or "On this long
  without running".

### Changed

- The README tells how to switch an appliance off with a Home app
  automation on Idle On or Overtime.

## [1.11.1] — 2026-10-17

### Changed

- New Statistics screenshot in the README, with the bubble as of 1.11.0.

## [1.11.0] — 2026-10-17

### Changed

- The bubble over a row in the energy tables is grouped under two
  headings: **Last cycle** with its Energy, Running and Finished (a dash
  for each until the first cycle), and **Overall** with Estimated
  duration, Count and Standby.
- **Usual running time** is now **Estimated duration**, without "by how it
  starts" after a washing machine's lengths per programme.

### Added

- Where cycle lengths are all over the place, Estimated duration shows
  their median ("median 45 min, lengths vary") instead of nothing. Before
  the second cycle it says "still learning · 1 of 2 cycles".

## [1.10.2] — 2026-10-15

### Changed

- The bubble over a row in the energy tables is wider, so a washing
  machine's usual running times by programme fit on one line; on a narrow
  screen its values wrap instead of running off the edge.

## [1.10.1] — 2026-10-15

### Changed

- On the settings page, Idle On's two fields have a line of their own
  under In HomeKit, in the same columns as the fields above.

## [1.10.0] — 2026-10-15

### Added

- **Idle on counted from** a phase (`idleOnFrom`): Idle On turns on that
  many minutes after the phase last ended, while the plug still draws
  power, and off when the phase runs again or the plug draws nothing — 10
  minutes after the last coffee, for a coffee machine that keeps itself
  warm and so never stops running.

## [1.9.0] — 2026-10-15

### Added

- **Programmes told apart by how they start**: each cycle's first ten
  minutes are kept with its length, and from a running cycle's third
  minute on, the time left on the dashboard comes only from the cycles that
  started alike. A washing machine on quick and long programmes, which had
  no usual running time before, has one per programme; the Statistics tab
  lists them. The last 20 cycles are kept, up from 10.

## [1.8.1] — 2026-10-15

### Fixed

- Dates and times on the settings page and the dashboard are in English,
  like all their texts, with a 24-hour clock ("Thu 07:21"), whatever the
  browser's language; they followed the browser before ("Do., 07:21").

## [1.8.0] — 2026-10-15

### Added

- **Idle On**: an occupancy sensor, on once an appliance has drawn power
  for `idleOnMinutes` without running — left on standby — and off when it
  runs again or draws nothing. Marked on the dashboard as well.

### Changed

- Left On is now called **Overtime** (`overtimeMinutes`), as it is about
  running too long. `leftOnMinutes` is still read, and an existing Left On
  sensor becomes Overtime and keeps its automations.
- Shorter hints for these fields in the settings; the README explains them.

## [1.7.1] — 2026-10-15

### Fixed

- A part counted standby while the appliance it is part of was running,
  so a desk lamp could show standby while the desk, which measures it
  too, showed none. A part now counts standby only while its whole is
  not running either.

## [1.7.0] — 2026-10-15

### Changed

- The energy tables are narrower: last cycle, count and standby are no
  longer columns but in a bubble, shown on pointing anywhere in an
  appliance's row or tapping it, together with the usual running time. The columns left are the ones that add up to a total.
- A period no appliance has a figure for yet — Last Year, in the first
  year — is left out of the energy tables until one has.

### Added

- **Standby** in the statistics, on the Statistics tab and the dashboard:
  the share of what each appliance used while it was not running, and what
  that comes to in a year, worked out from the last 30 days. Counted from
  this version on.
- **Time left** on the dashboard: for an appliance whose cycles usually take
  about as long, its running tile says how long it has left, from the last
  ten cycles.
- **Left On** (`leftOnMinutes`): an occupancy sensor in HomeKit, on once the
  appliance has been running this many minutes in one go, and off when it
  finishes — for a notification about a TV on all night. Set under **In
  HomeKit** on the settings page; marked on the dashboard too.

## [1.6.4] — 2026-10-14

### Changed

- New README screenshots: the settings page with Part of, the Statistics tab
  and the dashboard with parts indented in italics under their appliance.

## [1.6.3] — 2026-10-14

### Changed

- **Part of** on the settings page offers *None* rather than a longer text
  that its field cut off.

## [1.6.2] — 2026-10-14

### Changed

- Running's **Not shown** on the settings page now says what it means: *Not
  in HomeKit — still on the dashboard*, which keeps its tile either way.
- The energy tables list each appliance's parts right under it, indented
  and in italics, and several parts by name; the note *part of …, not in
  the total* under their names is gone.

### Fixed

- The Statistics tab on the settings page counted parts in the total too.

## [1.6.1] — 2026-10-14

### Changed

- **Part of**: while the appliance it is part of is switched off or draws
  nothing, the part draws nothing too — on its tile, in its curve, its
  energy and its cycles — even if its own meter still reports a few tenths
  of a watt. Once the whole draws again, the part's own reading counts.

## [1.6.0] — 2026-10-14

### Added

- **Part of**: an appliance whose plug is measured by another one too — a
  lamp reporting its own watts, plugged into a metered socket strip — keeps
  its own row and tile but stays out of the total in the statistics, the
  Total tile and the Total chart, so it is not counted twice (`partOf`).

## [1.5.0] — 2026-10-14

### Added

- Matter bridges, and plugs with several channels: an appliance follows one
  device of the node (`deviceId`, its UniqueID, or `endpoint`), and further
  appliances share the bridge's pairing (`pairedWith`) instead of pairing it
  again. The log lists what measures power behind a pairing; the settings
  page offers it to choose from. Asked for, and tested with
  homebridge-shelly-matter, in #2.

## [1.4.6] — 2026-10-14

### Changed

- The Home look is titled **Home**, in the page and the browser tab, rather
  than "Zuhause": everything else on the page is English.
- New dashboard screenshots in the README.

## [1.4.5] — 2026-10-14

### Changed

- The Home look's phases are white on the chart, which reads better on its
  browns than black; on a running tile, white itself, they are dark grey.

## [1.4.4] — 2026-10-14

### Changed

- The Statistics tab of the settings page is headed **Energy**, as on the
  dashboard, instead of "Energy and counts".
- In the dashboard's Home look the phases are black, in the tiles and on
  the chart, rather than in colours that hardly read on its browns.

## [1.4.3] — 2026-10-14

### Changed

- The Statistics tab of the settings page leaves out the marks ¹ and * and
  their notes too, and "Saved every five minutes": the README says how a
  period a plug joined partway through is counted.

## [1.4.2] — 2026-10-14

### Changed

- The dashboard's statistics leave out the marks ¹ and *, whose notes it no
  longer shows. The settings page keeps both.

## [1.4.1] — 2026-10-14

### Changed

- Running is the accessory's primary service: shown as one tile in the Home
  app, an appliance takes the icon of its Running switch, outlet or sensor,
  not of a phase switch.

## [1.4.0] — 2026-10-14

### Added

- Running can be shown as an **outlet** (`runningAs: "outlet"`), on and in
  use while the appliance runs, for the outlet's icon in the Home app. Like
  the switch it only shows: tapping it switches nothing.

## [1.3.2] — 2026-10-14

### Changed

- The dashboard's statistics have no notes below them; what ¹ and * mean is
  in the README.

## [1.3.1] — 2026-10-14

### Changed

- The dashboard is drawn a fifth smaller, as if zoomed out twice, except on
  a phone.
- Its statistics are headed **Energy** instead of "Energy and counts".

## [1.3.0] — 2026-10-14

### Added

- The dashboard's power chart can show all plugs together: **Total** is the
  first in the list, and its tile can be clicked like the others.
- A third look for the dashboard, **Home**, after Apple's Home app: square
  glass tiles on a warm wallpaper, an outlet's icon in yellow, a white tile
  for what is running, the title *Zuhause* and a house as the tab's icon.
  All plugs together are called **Electricity** there, as in the Home app.

### Changed

- The dashboard opens in the Home look, on all plugs together and the last
  6 hours. Its button goes round Home, light and dark; following the system
  is left to a page without JavaScript.
- The Power tab of the settings page opens on "Last 6 hours".
- The dashboard's tiles are all the same size.

## [1.2.3] — 2026-10-07

### Changed

- New dashboard screenshots in the README, with the version and the round
  theme icon.

## [1.2.2] — 2026-10-07

### Added

- The dashboard shows the version of the plugin running.
- The settings page links to the dashboard while it is switched on, under
  **General**: `http://` with this machine's address on the network and the
  port.

## [1.2.1] — 2026-10-07

### Added

- **Dashboard** is now switched on and off with a checkbox of its own
  (`dashboard`), on port 8582 unless **Dashboard port** says otherwise. A
  config from 1.2.0 with only a port keeps its dashboard on.

## [1.2.0] — 2026-10-07

### Added

- **Dashboard**: with **Dashboard port** (`dashboardPort`) set, the plugin
  serves a read-only web page — no Homebridge login — with a tile per
  appliance (its power now, running for how long, the cycle so far, its
  phases), a Total tile, the power chart and the statistics. It updates
  itself, and has a light, dark and system switch. Nothing can be changed
  there. See [Dashboard](README.md#dashboard).

### Changed

- The Power and Statistics tabs and the dashboard share one implementation
  of the chart data, the statistics table and the chart's pointer.

## [1.1.3] — 2026-10-07

### Fixed

- A phase called "Milchschaum" fits its name field on the Power tab again,
  and "1000" its number field; both had been cut off since 1.1.1.

### Changed

- New screenshots in the README, with **On down**.

## [1.1.2] — 2026-10-07

### Changed

- The phase option is called **On down** now, on the settings page and in
  the config (`onDown`). A phase that still has `rampDown` (1.1.1) or
  `fromAbove` (1.1.0) keeps working, and the settings page writes it as
  `onDown` once the option is changed there.
- The checkboxes of a phase are spaced evenly.

## [1.1.1] — 2026-10-07

### Changed

- The phase option from 1.1.0 is called **Ramp down**, on the settings page
  (shorter than "From above") and in the config (`rampDown`). A phase that
  still has `fromAbove` keeps working, and the settings page writes it as
  `rampDown` once the option is changed there.
- The × that removes a phase is smaller, so that a phase's line fits the
  Homebridge window again.

## [1.1.0] — 2026-10-07

### Added

- **From above** per phase (`fromAbove`): the phase counts only when the
  draw falls into its range, not when it rises into it. A washing machine
  that has finished rests at the same few watts as one just switched on to
  be loaded; now only the first turns the phase on. After a restart the
  plugin reads the last 12 hours of the recording to know where the draw
  came from; with nothing there, the phase counts. The chart on the Power
  tab shows the phase the same way.

## [1.0.3] — 2026-10-07

### Changed

- `package.json` names `supports-hap` among its keywords, as Homebridge asks
  of a plugin up for verification. Nothing changes in how the plugin works.

## [1.0.2] — 2026-10-07

### Fixed

- A restart while the plugin was still connecting to its plugs no longer
  makes it forget the plugs it had not reached yet. They stayed paired but
  got no readings until they were paired again.

## [1.0.1] — 2026-10-06

### Fixed

- A **Polling interval** under 2 seconds no longer stops the plug from being
  watched at all: the plugin asks every 2 seconds instead and says so in the
  log. The Settings tab shows under the field that 2 is the least.

## [1.0.0] — 2026-10-06

The first stable release. Nothing changes in how the plugin works or in its
config, so an update from 0.18 needs no steps.

### Removed

- Moving the data folder from `outlet-monitor/`, the plugin's name while it
  was being tried out, to `appliance-monitor/`. Every setup since 0.6 has
  been moved already. (matter.js still keeps the fabric under the earlier
  name, so that plugs paired then stay paired.)

### Changed

- README for people setting the plugin up: requirements, a new
  **Installation** section and pairing come first, before how it works in
  detail; how to turn on the child bridge; that the plugs need to be in Apple
  Home first; a **Troubleshooting** section; the part-year example on the
  Statistics tab put right; **Forget** instead of editing `devices.json` by
  hand.
- Tidied the settings page and its backend: one helper for the buttons that
  ask SURE?, one for reading the plugin's files, one for waiting on the
  plugin; the running level before learning is worked out in one place.

## [0.18.4] — 2026-10-05

### Fixed

- The phases under the chart on the Power tab fit the width the Homebridge UI
  gives them: the headings line up with their fields, names like
  "Milchschaum" and the empty **Below** are no longer cut off, and **Switch**
  and **Count** sit side by side. An empty **Below** reads "none", on the
  Settings tab too.

### Changed

- README: the plugin also listens to the On/Off cluster of a plug with a
  relay; where learned values and the **Count** checkbox are; how the finish
  time follows from the longest pause. New screenshots of all three tabs.

## [0.18.3] — 2026-10-05

### Changed

- The Statistics tab shows a week or a month a plug was added in partway
  through, from the day it was added, marked ¹ like a part of a year. Until now
  those stayed empty until a whole one had been counted.

## [0.18.2] — 2026-10-03

### Changed

- The section on the Settings tab reads **More: Polling, Phases & Thresholds**.

### Fixed

- The button that removes a phase shows a drawn cross, now in its middle in
  the Homebridge UI too; the "×" before sat where the font put it.

## [0.18.1] — 2026-10-03

### Changed

- On the Settings tab the phases are under **More**, with polling and the
  thresholds, each under its own heading.
- **Forget what was learned** is now just **Forget**, under Thresholds, as a
  smaller button; the README says what it forgets and what it keeps.

### Fixed

- The × that removes a phase sits in the middle of its button, which is as
  high as the fields beside it.

## [0.18.0] — 2026-10-03

### Changed

- Phases are edited on the Power tab only, below the chart, as the list the
  Settings tab had: one line per phase, × to remove one, **+ Add phase** for
  an empty line. A green level marker adds a line with its range. The chart
  follows a change a moment later.
- The Settings tab lists the phases in a table, to read.
- The **New phase** form on the Power tab is gone.

## [0.17.0] — 2026-10-03

### Changed

- The Power tab updates itself while it is open: every 5 seconds, or every
  30 seconds when it shows more than a day. It holds still while a stretch
  is marked. The **Reload** button is gone.

## [0.16.1] — 2026-10-02

### Changed

- **Forget what was learned** shows only when something has been learned.
- A click on the Power chart removes the marked stretch, and with it
  **Learn from this cycle**.
- New screenshots in the README, and the README covers the learned values
  shown in the settings. The dark screenshots are the light ones for now.

## [0.16.0] — 2026-10-02

### Added

- **Learn from this cycle** on the Power tab: drag across a whole cycle and
  the plugin learns from it at once, as from one it saw itself, instead of
  waiting for a first cycle with the slow defaults.
- **Forget what was learned** under More in the settings, to start again
  from the defaults.
- The empty threshold fields show the value in use and where it comes from:
  `38.4 learned`, `20.6 standby`, `60 default`; below them, how many cycles
  it was learned from.

### Changed

- On the Power tab, a phase is made by clicking a level marker only; dragging
  across the chart now marks a cycle to learn from. The two have panels of
  their own. Pointing at a marker shows no time line, and pressing on one
  starts no drag. Dragging no longer selects the text around the chart.
- Learning from a cycle that ends with nothing drawn after it — switched off
  at the plug — no longer takes 0 W for standby and puts the running level
  at 2 W. Standby is then taken from the highest steady low level inside the
  cycle (a computer asleep over lunch), or the running level stays as it is.
  For a cycle marked by hand, the reading before it is not taken for standby
  either, since the marked start is never exact.

## [0.15.1] — 2026-10-02

### Changed

- One **Reset data** button below the Statistics table instead of one per
  row: click it, tick the appliances to reset, click **Reset selected**, then
  **SURE?**. Left alone, it goes back with nothing ticked.
- The Statistics table has a proper header. The only tooltip left is on Last
  Cycle: when it finished and how long it ran. Its text is no longer
  greyed out by the Homebridge UI's table style.

## [0.15.0] — 2026-10-01

### Added

- **Last Cycle** on the Statistics tab: what each appliance used in its last
  cycle, from running to finished. Point at it for when it finished and how
  long it ran. Reset data empties it too.

## [0.14.2] — 2026-10-01

### Changed

- The thresholds under More read as two sentences to fill in: **Running**
  when above … W for at least … s, **Finished** when below that for … s.
  Empty fields show what applies instead in faint italics, so they are not
  taken for values.

## [0.14.1] — 2026-10-01

### Fixed

- A cycle running across a restart of Homebridge kept its start, but its
  energy and peak began again from nothing, so the "Finished" line in the log
  showed only what it used after the restart. Both are now saved with the
  state, every five minutes and on shutdown.

## [0.14.0] — 2026-10-01

### Added

- **Standby is found before anything is learned.** An appliance resting
  above the 5 W default running level, a computer at 9 W say, never finished
  and so never learned. Now the lowest level held steady for ten minutes (up
  to 25 W, and only once the appliance has drawn three times that) is taken
  as standby, and running starts at twice that until a cycle is learned.
- **A plug switched off ends the cycle at once**, on plugs with a relay such
  as the Eve Energy, without waiting out the quiet. Meters without a relay
  (Shelly Plug PM Gen3) finish by the quiet as before.

### Removed

- The **Off** state and its off level (`thresholds.offWatts`). It told an
  appliance switched off from one finished and on standby, which nothing in
  HomeKit showed; Running off was the same for both. An appliance is now
  running or not: when it finishes it is idle until it starts again. A phase
  tells apart what a machine does after it has finished, such as a display
  staying on. An `offWatts` in the config is ignored, and dropped when the
  settings page saves.

### Changed

- "Getting notified" in the README: notifications for an occupancy sensor,
  and an automation for a Running switch, such as a "Dryer is finished"
  message through homebridge-pushover-notification.
- Under More, "Ask for power every" is now **Polling interval**, on a line
  of its own, and the thresholds are a small table: **Running** (power above,
  for at least) and **Finished** (quiet for), each with a short hint.

## [0.13.0] — 2026-10-01

### Added

- **Reset data** on the Statistics tab, per appliance: empties its energy and
  its count, which start again from then. Click twice to confirm.

### Changed

- Shorter help texts on the settings page; the details are in the README.
- The Power tab opens on "Last 12 hours" instead of "Last 6 hours".

## [0.12.1] — 2026-10-01

### Added

- "Last 12 hours" on the Power tab.

## [0.12.0] — 2026-10-01

### Changed

- The appliance lists on Settings and Power are the same size, so switching
  tabs does not jump.

### Removed

- `finishedReset` and `finishedResetMinutes`, no longer offered since 0.9.0:
  with nothing in HomeKit telling Finished from Off, they only decided when
  the log said Off. Finished now always goes back to Off when the appliance
  is switched off, as it did by default. The settings page drops the old keys
  when it saves.

## [0.11.3] — 2026-10-01

### Changed

- Settings and Power stay on the same appliance: switching tabs opens the
  other on the one just picked.

## [0.11.2] — 2026-10-01

### Fixed

- An error while handling a reading or a tick — a full disk when saving, say —
  is logged instead of ending the child bridge. So is a failure to stop the
  Matter controller on shutdown, and a data folder from the plugin's earlier
  name that cannot be moved.

## [0.11.1] — 2026-10-01

### Fixed

- On the power chart, phases in the same range (a coffee and a rinse) have their
  names side by side instead of on top of each other.

### Changed

- The **Curve** tab is called **Power**: what it shows, next to Statistics.
- New screenshots in the README, which is brought up to date, and the
  settings say that the statistics do not depend on how many days of
  recordings are kept.

## [0.11.0] — 2026-10-01

### Added

- Running can be shown as an **occupancy sensor** instead of a switch, per
  appliance (`runningAs: "occupancy"`): a desk is taken while it draws power,
  free when not. Changing it replaces the switch or sensor in HomeKit.

## [0.10.3] — 2026-10-01

### Changed

- Phase switches are named after the phase alone, "Bezug" rather than
  "Kaffeemaschine Bezug", since they sit inside "Kaffeemaschine Monitor".
  Running keeps the appliance's name. A phase switch still called by the
  former default is renamed; one renamed in the Home app is left alone.

## [0.10.2] — 2026-10-01

### Changed

- Deleting an appliance on the settings page asks on the button itself: the
  first click turns it into **SURE?**, the second deletes. Left alone, it is
  Delete again after five seconds.

## [0.10.1] — 2026-10-01

### Changed

- The accessory is called after the appliance followed by "Monitor" —
  "Kaffeemaschine Monitor" — to tell it apart from the plug's own accessory.

## [0.10.0] — 2026-10-01

### Added

- **Shorter than** per phase (`maxSeconds`): only draws shorter than this
  are the phase, to tell apart what draws the same power for different
  times — a coffee machine's rinse from a coffee. Such a phase goes on for a
  moment once the draw is over, when its length is known. The
  Curve tab shows it where the draw was.

### Removed

- The **Finished** switch. Running goes off only when the appliance finishes,
  so "when Running turns off" says the same, without a second switch. The
  Finished switch leaves the Home app on the first start of this version;
  automations hung on it have to be set up again on "Running turns off".
  Finished cycles are still counted on the Statistics tab.

### Fixed

- No more "could not ask for power" lines in the debug log when Homebridge
  shuts down.

## [0.9.0] — 2026-10-01

### Changed

- Each appliance is one accessory with switches instead of sensors, to hang
  automations on: Running on while it runs, a switch per phase on while the
  phase lasts, and Finished on for a moment when it finishes, then off by
  itself. A switch tapped in the Home app is put back straight away, since the
  plugin only measures. The sensors of earlier versions are removed; their
  settings (`runningSensor`, `finishedSensor`) still count, as
  `runningSwitch` and `finishedSwitch`.
- Finished going back to Off is no longer a setting, since Finished is now a
  moment in HomeKit.

## [0.8.0] — 2026-10-01

### Changed

- The Settings tab is the plugin's own form: pick an appliance from a list —
  sorted, paired ones ticked — and see only its settings, with its phases one
  row each. "+ Add" starts a new one with a name to change, "Delete" asks
  first. Only what differs from the default is written to the config.
- The Curve tab opens on the last six hours.
- The README shows the Settings, Curve and Statistics tabs, in light and dark.

## [0.7.0] — 2026-10-01

### Added

- The Statistics tab counts how often each appliance finished, or how often
  a phase ticked "Count in statistics" happened — coffees drawn rather than
  mornings the machine was on. All of them are counted all along, so ticking
  another phase loses nothing.
- An icon, and the usual badges at the top of the README.

## [0.6.1] — 2026-10-01

### Changed

- The Curve tab lists the plugs in alphabetical order.

## [0.6.0] — 2026-10-01

The first published version.

### Added

**Plugs**

- Pairs Matter plugs and power meters as a second controller, next to Apple
  Home, with the setup code from the Home app — over Thread or Wi-Fi, with no
  Bluetooth and no extra service to run. Tried with the Eve Energy (Thread) and
  the Shelly Plug PM Gen3 (Wi-Fi).
- Reads power from the standard Electrical Power Measurement cluster, which
  is where the Home app reads it; nothing vendor-specific.
- Asks a plug for its power every few seconds (`pollSeconds`), for plugs that
  report too seldom to see something short — the Eve Energy reports once a
  minute, a coffee runs through in half of one. A plug that draws nothing is
  not asked.

**Off, Running, Finished**

- Each appliance is Off, Running or Finished, shown in HomeKit as an
  occupancy sensor (Running) and a contact sensor that opens (Finished). Both
  can be turned off, and are renamed in the Home app.
- No thresholds to set: the plugin learns each appliance's resting level,
  running level, longest pause and off level from its first cycle, and
  refines them with every cycle after. A cycle that ended too early is caught
  when the machine runs again, and its pause learned.
- Finished goes back to Off when the appliance is switched off, after a set
  time, or when it runs again.
- Any threshold can be fixed in the settings instead of learned.
- The state survives a restart.

**Phases**

- Ranges of power an appliance works in — heating, spinning, a coffee or milk
  being frothed — each with an optional occupancy sensor. A phase may be open
  at the top ("1000 W and up"), and ends only once the draw has been out of
  range for a while, so a heater switched by a thermostat is one phase.

**Settings page**

- Curve tab: a plug's recorded power over the last hour to two weeks, the
  levels it dwells at, its phases each in a colour, and a bar per phase
  showing when it was on. Click a level, or drag across what the appliance
  did, to add it as a phase. Pointing at the chart shows the time and the
  reading.
- Statistics tab: the energy each plug used today, last week, last month and
  last year, with the total. Today counts from the first reading of the day;
  a week or a month is shown once it has been counted for all of it; a year
  once it is over, marked if the plug joined partway through.

**And**

- A plug with every sensor turned off is not in HomeKit, and is still
  counted in the statistics.
- Readings are recorded to a file per day under `appliance-monitor/power/`,
  kept for 14 days by default (`recordDays`).
- A short log: one line per plug on start, what a plug offers once when it is
  paired, then only what changes.

[Unreleased]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.25.0...HEAD
[1.25.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.24.0...v1.25.0
[1.24.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.23.2...v1.24.0
[1.23.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.23.1...v1.23.2
[1.23.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.23.0...v1.23.1
[1.23.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.22.4...v1.23.0
[1.22.4]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.22.3...v1.22.4
[1.22.3]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.22.2...v1.22.3
[1.22.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.22.1...v1.22.2
[1.22.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.22.0...v1.22.1
[1.22.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.21.0...v1.22.0
[1.21.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.20.0...v1.21.0
[1.20.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.19.0...v1.20.0
[1.19.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.18.0...v1.19.0
[1.18.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.17.0...v1.18.0
[1.17.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.16.2...v1.17.0
[1.16.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.16.1...v1.16.2
[1.16.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.16.0...v1.16.1
[1.16.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.15.0...v1.16.0
[1.15.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.14.1...v1.15.0
[1.14.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.14.0...v1.14.1
[1.14.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.13.1...v1.14.0
[1.13.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.13.0...v1.13.1
[1.13.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.12.3...v1.13.0
[1.12.3]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.12.2...v1.12.3
[1.12.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.12.1...v1.12.2
[1.12.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.12.0...v1.12.1
[1.12.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.11.2...v1.12.0
[1.11.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.11.1...v1.11.2
[1.11.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.11.0...v1.11.1
[1.11.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.10.2...v1.11.0
[1.10.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.10.1...v1.10.2
[1.10.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.10.0...v1.10.1
[1.10.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.8.1...v1.9.0
[1.8.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.8.0...v1.8.1
[1.8.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.7.1...v1.8.0
[1.7.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.7.0...v1.7.1
[1.7.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.6.4...v1.7.0
[1.6.4]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.6.3...v1.6.4
[1.6.3]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.6.2...v1.6.3
[1.6.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.6.1...v1.6.2
[1.6.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.4.6...v1.5.0
[1.4.6]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.4.5...v1.4.6
[1.4.5]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.4.4...v1.4.5
[1.4.4]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.4.3...v1.4.4
[1.4.3]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.4.2...v1.4.3
[1.4.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.4.1...v1.4.2
[1.4.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.3.2...v1.4.0
[1.3.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.3.1...v1.3.2
[1.3.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.2.3...v1.3.0
[1.2.3]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.2.2...v1.2.3
[1.2.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.1.3...v1.2.0
[1.1.3]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.1.2...v1.1.3
[1.1.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.0.3...v1.1.0
[1.0.3]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.0.2...v1.0.3
[1.0.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.18.4...v1.0.0
[0.18.4]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.18.3...v0.18.4
[0.18.3]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.18.2...v0.18.3
[0.18.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.18.1...v0.18.2
[0.18.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.18.0...v0.18.1
[0.18.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.17.0...v0.18.0
[0.17.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.16.1...v0.17.0
[0.16.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.16.0...v0.16.1
[0.16.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.15.1...v0.16.0
[0.15.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.15.0...v0.15.1
[0.15.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.14.2...v0.15.0
[0.14.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.14.1...v0.14.2
[0.14.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.14.0...v0.14.1
[0.14.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.13.0...v0.14.0
[0.13.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.12.1...v0.13.0
[0.12.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.12.0...v0.12.1
[0.12.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.11.3...v0.12.0
[0.11.3]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.11.2...v0.11.3
[0.11.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.11.1...v0.11.2
[0.11.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.11.0...v0.11.1
[0.11.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.10.3...v0.11.0
[0.10.3]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.10.2...v0.10.3
[0.10.2]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.10.1...v0.10.2
[0.10.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.10.0...v0.10.1
[0.10.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.6.1...v0.7.0
[0.6.1]: https://github.com/rummeyer/homebridge-appliance-monitor/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/rummeyer/homebridge-appliance-monitor/releases/tag/v0.6.0
