# @name    ShotTimer
# @desc    Coffee machine from Appliance Monitor: heating up, running time, time until it switches off, and a shot timer
# @author  Oliver Rummeyer
# @version 5.26
# Source and setup: https://github.com/rummeyer/homebridge-appliance-monitor/tree/main/extras/awtrix-ng
# @config  base   text   "Appliance topic"  default="appliance-monitor/Kaffeemaschine" help="Appliance Monitor's topic prefix and the machine's name"
# @config  shot   text   "Shot topic"       default="shot-timer" help="Where the shot's start and end messages come; empty: the pump phase starts and ends it"
# @config  pump   text   "Pump phase"       default="Pumpe" help="Stops the count as its draw falls below; with no shot topic, also starts and ends the shot"
# @config  after  number "Pump on after"    default=1 min=0 max=60 unit=s help="The pump phase's on after"
# @config  heat   text   "Heating phase"    default="Aufheizen" help="The phase while the machine heats up"
# @config  rinse  text   "Rinse phase"      default="Spülen" help="A pump run that is this phase shows as RINSE"
# @config  rinsemax number "Rinse under"    default=15 min=0 max=60 unit=s help="Shorter runs show as RINSE as soon as the pump stops; 0: only the rinse phase says so"
# @config  blip   number "Hide under"       default=4 min=0 max=15 unit=s help="Shorter runs are not shown at all: the heater switching off, its draw read as the pump for a moment; 0: all shown"
# @config  lead   number "Plug delay"       default=5 min=0 max=30 unit=s help="How much later the plug reports the pump than it starts; 0 for a plug that reports at once"
# @config  runout number "Run-out"          default=0 min=0 max=10 unit=s help="How long the pump runs on after the coffee has stopped, at a draw the plug cannot tell from the shot's: left off the count and the result; 0: the pump's whole run"
# @config  temp   text   "Temperature topic" default="deconz/Kaffeemaschine/temperature" help="A thermometer on the machine; empty: heated once the heating phase ends"
# @config  ready  number "Preheated from"   default=40 min=0 max=100 unit=°C help="Heated from this temperature"
# @config  heatas select "Heating up as"    default=bar options=bar,percent help="How far it has heated up: a bar as on the boot screen, or a percentage"
# @config  cold   number "Cold after"       default=45 min=0 max=1440 unit=min help="No thermometer: off this long, it heats for Cold preheat; else until the heating phase ends, Cold preheat at the most"
# @config  coldpre number "Cold preheat"    default=40 min=0 max=120 unit=min help="How long a cold machine heats up: without a thermometer, any at the most; with one, the countdown it starts with until it has seen three warm-ups from about the same temperature, made shorter, never longer, once the thermometer moves"
# @config  early  number "Shots from"       default=10 min=0 max=120 unit=min help="Heating up from cold, a pump only shows as a shot this long before heated at most: earlier, the heater switching on was taken for it; 0: always"
# @config  hold   number "Show result for"  default=20 min=1 max=600 unit=s
# @config  done   color  "Result"           default=#30D158
# @config  hot    color  "Heating"          default=#FF8C00
# @config  red    color  "Heated"           default=#FF3B30
import math

class ShotTimer
  var start_topic, end_topic, state_topic, since_topic, heat_topic, idle_topic, over_topic
  var rinse_topic, rinsed, rinse_s   # rinse_s: Rinse under, in seconds
  var blip_s       # Hide under, in seconds
  var pump_topic, until_topic   # the pump phase, and where the plugin says its draw fell below its range
  var by_phase, on_after        # no shot messages: the pump phase starts and ends the shot; its on after
  var temp_topic, ready, temp   # the temperature, nil until one came
  var approach     # how far above Preheated from the group heads as it warms: its rate's end, in °C
  var temp0        # the temperature when it was switched on, the heating up's 0 %; nil while off
  var temp0_s, temp_s   # Unix seconds of temp0 and of the latest reading
  var heat_done    # the heating phase has ended since it was switched on: heated from warm, without a thermometer
  var pumped       # a coffee has been made since it was switched on: in use, not heating up any more
  var warm         # the thermometer has said heated since it was switched on, whatever it says now
  var hist         # [Unix seconds, temperature] of the readings since it was switched on
  var eta          # Unix seconds heated, as the countdown says: sooner only, unless it fell back; nil before one
  var cold         # switched on after being off for Cold after, or for how long not known
  var cold_s, coldpre_s   # Cold after and Cold preheat, in seconds
  var pre_s        # how long this switching on takes to heat up from cold, by the warm-ups seen before
  var early_s      # Shots from, in seconds before heated
  var lead_ms, hold_ms
  var runout_ms    # Run-out: how long the pump runs on after the coffee, left off the count
  var relay_topic  # the plug's relay, as Appliance Monitor tells it
  var plug_on      # the plug is switched on: on the display the whole time; nil until told
  var cup          # x, y, red, green, blue of each pixel of the cup and saucer, a byte each
  var x0           # where the text starts: past the 16×16 cup, or the 8×8 one 8 rows high
  var done, hot, red, white, grey, warn
  var shot         # "idle", "run" or "done"
  var t0           # now_ms() when the pump started
  var stopped      # now_ms() when the plugin said the pump stopped, or nil
  var final_s      # the plugin's own count at the end
  var running      # the machine is on: its plug switched on, or without word of that, running
  var known        # a state has come at all; the first is the retained one, not a change
  var since_s      # Unix seconds it has been in its state since, 0 if not known
  var since_ms     # now_ms() when the since came
  var heating      # the heating phase is on
  var idle_at, over_at   # Unix seconds Idle / Overtime turn on, 0 for none
  var idle_len     # how long Idle counts, in whole minutes' seconds, from the last idle at; 0 if not known
  var over_len     # how long Overtime counts from switching on, in whole minutes' seconds, as seen last; nil if not
  var built        # the second the lines were built for
  var shown        # the shot's seconds the lines were built for
  var line1, line2 # lists of [text, colour], or nil; line 2 empty for the bar
  var bar          # how far heating up is, 0 to 100, while line 2 is the bar; else nil
  var as_bar       # heating up as a bar rather than a percentage
  var timer_id
  var wait_id      # a moment's grace on being shown with nothing yet
  var visible      # on the display now

  def init()
    var base = store.get("base")
    var shot = store.get("shot")
    self.start_topic = shot + "/start"
    self.end_topic = shot + "/end"
    self.pump_topic = base + "/phase/" + store.get("pump")
    self.until_topic = self.pump_topic + "/until"
    self.by_phase = shot == ""
    self.on_after = store.get("after")
    self.state_topic = base + "/state"
    self.since_topic = base + "/since"
    self.heat_topic = base + "/phase/" + store.get("heat")
    self.idle_topic = base + "/idle/at"
    self.over_topic = base + "/overtime/at"
    self.rinse_topic = base + "/phase/" + store.get("rinse")
    self.rinse_s = store.get("rinsemax") == nil ? 15 : int(store.get("rinsemax"))
    self.blip_s = store.get("blip") == nil ? 4 : int(store.get("blip"))
    self.rinsed = false
    self.temp_topic = store.get("temp")
    self.ready = store.get("ready")
    self.approach = 1.0
    self.temp = nil
    self.temp0 = nil
    self.temp0_s = 0
    self.temp_s = 0
    self.heat_done = false
    self.pumped = false
    self.warm = false
    self.hist = []
    self.eta = nil
    self.cold = true
    self.relay_topic = base + "/relay"
    self.plug_on = nil
    self.cold_s = int(store.get("cold") * 60)
    self.coldpre_s = int(store.get("coldpre") * 60)
    self.pre_s = self.coldpre_s
    self.early_s = int(store.get("early") * 60)
    self.lead_ms = int(store.get("lead") * 1000)
    # Not there on a clock set up before 5.24: none.
    self.runout_ms = store.get("runout") == nil ? 0 : int(store.get("runout") * 1000)
    self.hold_ms = int(store.get("hold") * 1000)
    self.as_bar = store.get("heatas") != "percent"
    self.bar = nil
    # A white cup with coffee and crema, seen from a little above, on a saucer; 8 rows high, as on
    # the TC001, the cup of LaMetric icon 14199, its steam drawn here.
    self.x0 = height() > 8 ? 17 : 9
    self.cup = bytes(height() <= 8 ?
      "0003FCFAFC0103A4726C0203A4726C0303A4726C0403A4726C0503FCFAFC0603FCFAFC0703FCFAFC0004FCFAFC0104FCFAFC"
      "0204FCFAFC0304FCFAFC0404FCFAFC0504FCFAFC0704FCFAFC0005FCFAFC0105FCFAFC0205FCFAFC0305FCFAFC0405FCFAFC"
      "0505FCFAFC0605FCFAFC0705FCFAFC0106FCFAFC0206FCFAFC0306FCFAFC0406FCFAFC0207FCFAFC0307FCFAFC" :
      "04036E6E6E0503E6E6E60603E6E6E60703E6E6E60803E6E6E60903E6E6E60A03E6E6E60B036E6E6E02046E6E6E0304E6E6E6"
      "04046E341205046E341206046E341207046E341208046E341209046E34120A046E34120B046E34120C04E6E6E60D046E6E6E"
      "0205E6E6E603056E341204056E3412050595501E060595501E0705C88A4E080595501E090595501E0A056E34120B056E3412"
      "0C056E34120D05E6E6E60206FFFFFF0306E6E6E604066E341205066E3412060695501E070695501E080695501E09066E3412"
      "0A066E34120B066E34120C06E6E6E60D06E6E6E60E06E6E6E60207FFFFFF0307E6E6E60407E6E6E60507E6E6E60607E6E6E6"
      "0707E6E6E60807E6E6E60907E6E6E60A07E6E6E60B07E6E6E60C07E6E6E60D07A8A8A80F07E6E6E60208FFFFFF0308E6E6E6"
      "0408E6E6E60508E6E6E60608E6E6E60708E6E6E60808E6E6E60908E6E6E60A08E6E6E60B08E6E6E60C08E6E6E60D08A8A8A8"
      "0F08E6E6E60209FFFFFF0309E6E6E60409E6E6E60509E6E6E60609E6E6E60709E6E6E60809E6E6E60909E6E6E60A09E6E6E6"
      "0B09E6E6E60C09A8A8A80D09E6E6E60E09E6E6E6030AFFFFFF040AE6E6E6050AE6E6E6060AE6E6E6070AE6E6E6080AE6E6E6"
      "090AE6E6E60A0AE6E6E60B0AA8A8A80C0AA8A8A8040BA8A8A8050BE6E6E6060BE6E6E6070BE6E6E6080BE6E6E6090BE6E6E6"
      "0A0BA8A8A80B0BA8A8A8020CA6A6A6030CA6A6A6040C2A2A2A050C2A2A2A060C2A2A2A070C2A2A2A080C2A2A2A090C2A2A2A"
      "0A0C2A2A2A0B0C2A2A2A0C0CA6A6A60D0CA6A6A6010DA6A6A6020DA6A6A6030DA6A6A6040DA6A6A6050DA6A6A6060DA6A6A6"
      "070DA6A6A6080DA6A6A6090DA6A6A60A0DA6A6A60B0DA6A6A60C0DA6A6A60D0DA6A6A60E0DA6A6A6020E5C5C5C030E5C5C5C"
      "040E5C5C5C050E5C5C5C060E5C5C5C070E5C5C5C080E5C5C5C090E5C5C5C0A0E5C5C5C0B0E5C5C5C0C0E5C5C5C0D0E5C5C5C")
    self.done = store.get("done")
    self.hot = store.get("hot")
    self.red = store.get("red")
    self.white = settings.get("textColor")
    if self.white == nil
      self.white = 0xFFFFFF
    end
    self.grey = 0x808080
    self.warn = 0xFFD60A
    self.shot = "idle"
    self.t0 = 0
    self.stopped = nil
    self.final_s = 0
    self.running = false
    self.known = false
    self.since_s = 0
    self.since_ms = 0
    self.heating = false
    self.idle_at = 0
    self.idle_len = 0
    self.over_len = store.get("overlen")
    self.over_at = 0
    self.built = -1
    self.shown = -1
    self.line1 = nil
    self.line2 = nil
    self.timer_id = nil
    self.wait_id = nil
    self.visible = false
  end

  # Four subscriptions: an app may hold eight, and the rest are dropped without a word.
  def setup()
    if !self.by_phase
      mqtt.subscribe(self.start_topic, / t, p -> self.started(num(p, 0)))
      mqtt.subscribe(self.end_topic, / t, p -> self.ended(num(p, 0)))
    end
    mqtt.subscribe(store.get("base") + "/#", / t, p -> self.machine(t, p))
    if self.temp_topic != ""
      mqtt.subscribe(self.temp_topic, / t, p -> self.temperature(num(p)))
    end
  end

  def temperature(v)
    if v != nil
      # A whole degree comes as a whole number, and two of them made the rate's division one of
      # whole numbers: 3 degrees in 334 s, 0 a second, and the countdown divided by it
      # (18.11.2026, 32 °C and then 35 °C). Reals only.
      v = real(v)
      self.temp = v
      self.temp_s = epoch_ms() / 1000
      # Switched on before the first reading came: that one is where it started.
      if self.running && self.temp0 == nil
        self.temp0 = v
        self.temp0_s = self.temp_s
        self.estimate()
        self.keep()
      end
      # For the rate it rises at, while it heats up.
      if self.running && !self.warm
        self.hist.push([self.temp_s, v])
        if size(self.hist) > 120
          self.hist.remove(0)
        end
      end
      if self.running && v >= self.ready && !self.warm
        self.warm = true
        self.learn()
        self.keep()
      end
      self.built = -1
    end
  end

  # The thermometer tells: it has read something, and while on, something new within fifteen
  # minutes. It goes first; the heating phase is only for when it has failed. One that has gone
  # quiet — a Zigbee sensor fallen off its network — would hold it at HEATING for good; then it
  # is as without one. Quiet for minutes is not failed, rising or not: a sensor that sends only
  # now and then said nothing for 7 and 5 minutes heating up from 28 °C, and three minutes
  # quiet, taken for failed, ended HEATING at 35 °C (2.12.2026). Fifteen minutes, as the plug's
  # LED ring has it (18.11.2026: nothing from 36.8 °C for a quarter of an hour).
  def thermo()
    if self.temp == nil
      return false
    end
    if !self.running
      return true
    end
    var on = self.since_s > 0 ? self.since_s : self.temp0_s
    var last = self.temp_s > on ? self.temp_s : on
    return epoch_ms() / 1000 - last < 900
  end

  # Preheated: warm enough where there is a thermometer, and still when a reading dips below.
  # Without one, a heat exchanger's boiler is hot long before its group: once it has been on for
  # Cold preheat; from warm, once the heating phase has ended if that is sooner. It need not
  # end: the heater keeping the boiler hot every half a minute can hold it on for hours.
  # A thermometer gone quiet as it rose: heated once the countdown is up, and kept so when it
  # comes back with a reading below, rather than heating up again.
  def heated()
    if self.warm
      return true
    end
    if self.thermo()
      return self.temp >= self.ready
    end
    var unix = epoch_ms() / 1000
    if self.temp != nil && self.temp0 != nil && self.running
      var at = self.eta != nil ? self.eta : (self.since_s > 0 ? self.since_s + self.pre_s : nil)
      if at != nil && unix >= at
        self.warm = true
        self.keep()
        return true
      end
    end
    return (self.since_s > 0 && unix - self.since_s >= self.coldpre_s) ||
      (!self.cold && self.heat_done)
  end

  # Heating up: until warm enough where the thermometer tells, else while the heating phase is on;
  # not once a coffee has been made, when its OFF countdown matters more, nor while it is shown.
  def warming()
    return self.running && !self.pumped && !(self.shot == "done" && !self.rinsed) &&
      !self.heated() && (self.thermo() || self.heating || self.cold)
  end

  def machine(t, p)
    if t == self.until_topic
      # Stopped where the draw fell below the pump's range, as the plugin tells at once rather than
      # after the phase's off after, and running on if it comes back into it. The heater beside
      # the pump, above the range, counts on; the heater alone after it does not start it again.
      if self.shot == "run"
        # Stopped where it says, less the plug's delay as the start is, not when it is told: that
        # comes a reading or two later (11.11.2026: 15 s shown of a 10 s rinse). Never before the
        # count's start, nor after now. The plugin's own count at the end is the result.
        var until = num(p, 0)
        if until <= 0
          self.stopped = nil
        elif self.stopped == nil
          var now = now_ms()
          # And less the run-out: the pump running on after the coffee is not the shot
          # (28.11.2026: 20 s by a stopwatch, the pump 22 s, its last 2 at 56 W).
          var at = now - (epoch_ms() / 1000 - until) * 1000 - self.lead_ms - self.runout_ms
          self.stopped = at > now ? now : (at < self.t0 ? self.t0 : at)
        end
      end
    elif t == self.relay_topic
      # The one rule: on the display while the plug is switched on, off it once it is not. The
      # machine is on from then, not once the plugin has seen it running, which a warm machine
      # whose heater comes on for a few seconds at a time takes minutes to.
      var on = p == "ON"
      if on != self.plug_on
        # Switched now, not the retained state on connecting, which says nothing of when.
        var live = self.plug_on != nil
        self.plug_on = on
        if on != self.running
          self.switched(on, live ? epoch_ms() / 1000 : 0, live)
          self.recall()
        end
        if on
          self.come()
        elif self.shot == "idle"
          self.leave()
        end
      end
    elif self.plug_on != nil && (t == self.state_topic || t == self.since_topic)
      # Told by the relay: the plugin's running and since are not the machine's on.
    elif t == self.state_topic
      var running = p == "running"
      if running != self.running
        # The since that came before is the old state's, and the new one follows right after; but
        # on connecting again the retained ones come in any order, and one a moment before is new.
        var old = self.known && now_ms() - self.since_ms > 2000
        self.switched(running, old ? 0 : self.since_s, old)
        # Without word of the relay: on the display while it runs, once its since has come, as
        # there is nothing to show before; here if it came first, else as it comes.
        if self.running && self.since_s > 0
          self.come()
        elif !self.running && self.shot == "idle"
          self.leave()
        end
      end
      self.recall()
      self.known = true
    elif t == self.since_topic
      self.since_s = num(p, 0)
      self.since_ms = now_ms()
      self.recall()
      self.keep()
      if self.running && self.since_s > 0
        self.come()
      end
    elif t == self.heat_topic
      var on = p == "ON"
      # The first heating of the morning; a reheat later is not "heating up".
      if self.heating && !on && self.running && !self.heat_done
        self.heat_done = true
        self.keep()
      end
      self.heating = on
    elif t == self.pump_topic && self.by_phase
      # The phase is on after its on after, and goes off its off after late: the result is
      # what the clock counted, frozen when the draw fell.
      if p == "ON" && self.shot != "run"
        self.started(self.on_after)
      elif p == "OFF" && self.shot == "run"
        # The pump's whole run, as the plugin would tell it: ended takes the run-out off once.
        self.ended(((self.stopped != nil ? self.stopped + self.runout_ms : now_ms()) - self.t0) / 1000.0)
      end
    elif t == self.rinse_topic
      # A rinse is known once it is over: as the pump's end comes, just before or after.
      if p == "ON" && self.shot != "idle"
        self.rinsed = true
      end
    elif t == self.idle_topic
      self.idle_at = num(p, 0)
      # Sent when the phase it counts from has ended, a little after the pump stopped, and the
      # clocks a moment apart: to the nearest minute. The longest since it was switched on, as a
      # retained one may be partly counted down.
      var left = (self.idle_at - epoch_ms() / 1000 + 30) / 60 * 60
      if left > self.idle_len
        self.idle_len = left
      end
    elif t == self.over_topic
      self.over_at = num(p, 0)
      # Overtime counts once the plugin sees it running, which a warm machine takes minutes to
      # (10.12.2026: switched on at 9:05:15, running at 9:07:51, counted from 9:05:21). How long it
      # counts from switching on, kept for the next time: shown from then, not minutes later.
      var unix = epoch_ms() / 1000
      if self.plug_on && self.since_s > 0 && self.over_at > self.since_s && unix - self.since_s < 900
        var len = (self.over_at - self.since_s + 30) / 60 * 60
        if len != self.over_len
          self.over_len = len
          store.set("overlen", len)
        end
      end
    end
    self.built = -1
  end

  # Switched on or off: what was known of the last time is gone. `at` is when, in Unix seconds, 0
  # if not known; `fresh`, whether the since before it says when it was switched the other way.
  def switched(on, at, fresh)
    # Off long enough to have cooled down, by the old since; not known, as cold.
    self.cold = !(fresh && self.since_s > 0 && epoch_ms() / 1000 - self.since_s < self.cold_s)
    self.running = on
    self.since_s = at
    self.hist = []
    self.eta = nil
    self.heat_done = false
    self.pumped = false
    self.temp0 = on ? self.temp : nil
    self.warm = on && self.temp != nil && self.temp >= self.ready
    self.idle_len = 0
    self.temp0_s = epoch_ms() / 1000
    self.estimate()
  end

  # Heated from cold, as the thermometer said: how long it took from where it started, kept on the
  # clock, the last twenty. Not one the countdown ended without it, nor one started warm already,
  # nor one of a few minutes from cold, a reading gone wrong (31.10.2026: 0.9 min from 23.2 °C).
  def learn()
    if !self.cold || self.since_s <= 0 || self.temp0 == nil || self.temp0 > self.ready - 1
      return
    end
    var took = self.temp_s - self.since_s
    if took < 300 || took > 7200
      return
    end
    var heats = store.get("heats")
    if heats == nil
      heats = []
    end
    if size(heats) > 0 && heats[size(heats) - 1][0] == self.since_s
      return
    end
    heats.push([self.since_s, self.temp0, took])
    while size(heats) > 20
      heats.remove(0)
    end
    store.set("heats", heats)
  end

  # How long heating up from cold will take, as the countdown starts: by the last five warm-ups
  # from within 3 °C of where it starts now, the longest and three minutes on top, once there are
  # three of them; Cold preheat at the most, and before. It can only get shorter, so rather long
  # than short. The same machine took 17 to 38 min from 21 °C, 13 to 28 from 26 °C. Played over
  # the cold warm-ups of 28.10.–24.11.2026, it started 3.4 min nearer on average than Cold
  # preheat's 40, and too short once, by two minutes; the longest but one was short seven times,
  # by up to seven and a half.
  def estimate()
    self.pre_s = self.coldpre_s
    var heats = store.get("heats")
    if heats == nil || self.temp0 == nil || self.temp0 >= self.ready
      return
    end
    var longest = 0
    var n = 0
    var i = size(heats) - 1
    while i >= 0 && n < 5
      var h = heats[i]
      var d = h[1] - self.temp0
      if d <= 3 && d >= -3
        n += 1
        if h[2] > longest
          longest = h[2]
        end
      end
      i -= 1
    end
    if n >= 3 && longest + 180 < self.pre_s
      self.pre_s = longest + 180
    end
  end

  # What is known of this switching on, kept on the clock by its since: the temperature it started
  # at, whether it came on cold, has been warm, heated or made a coffee. Reloaded, as by an update
  # or a restart, the app picks up where it was rather than heating up again from now.
  def keep()
    if self.running && self.since_s > 0
      store.set("on", [self.since_s, self.temp0, self.temp0_s, self.cold, self.warm, self.heat_done, self.pumped, self.eta])
    end
  end

  def recall()
    var k = store.get("on")
    if k == nil || size(k) < 7
      return
    end
    # The plug found on, on connecting: when it was switched on is what was kept, if lately.
    if self.running && self.since_s == 0 && self.plug_on && epoch_ms() / 1000 - k[0] < 21600
      self.since_s = k[0]
    end
    if self.running && self.since_s > 0 && k[0] == self.since_s
      self.temp0 = k[1]
      self.temp0_s = k[2]
      self.cold = k[3]
      self.warm = k[4] || self.warm
      self.heat_done = k[5] || self.heat_done
      self.pumped = k[6] || self.pumped
      self.estimate()
      if size(k) > 7 && k[7] != nil && (self.eta == nil || k[7] < self.eta)
        self.eta = k[7]
      end
      self.built = -1
    end
  end

  # Heating up from cold, how long until heated as the countdown says, in seconds; nil once
  # heated, from warm, or not known.
  def to_heat()
    if !self.running || !self.cold || self.heated()
      return nil
    end
    var at = self.eta
    if at == nil && self.since_s > 0
      at = self.since_s + self.pre_s
    end
    return at == nil ? nil : at - epoch_ms() / 1000
  end

  # The pump has been in its range for `seconds` already when the plugin knows. Not a shot more
  # than Shots from before heated from cold: nobody draws one that early, a thirsty one five
  # minutes before at most, and the heater switching on cold, drawing more than it did warm, was
  # taken for the pump beside it (15.11.2026: a shot of 16 s on the clock as it was switched on).
  def started(seconds)
    var left = self.to_heat()
    if self.early_s > 0 && left != nil && left > self.early_s
      return
    end
    timer.cancel(self.timer_id)
    self.t0 = now_ms() - int(seconds * 1000) - self.lead_ms
    self.stopped = nil
    self.rinsed = false
    self.shot = "run"
    self.built = -1
    rotation.show()
    rotation.pause()
  end

  def ended(seconds)
    if self.shot == "idle"
      return
    end
    # A second end while the result shows: the plugin's model correcting the rules' count, as of
    # a coffee whose start the heater hid (10.11.2026: 14 s, a rinse, then 25). Shot or rinse
    # by its length now, whatever the rules took it for.
    var again = self.shot == "done"
    var pumped = int(seconds + 0.5)
    # The plugin counts the pump's whole run; the shot is that less the run-out.
    self.final_s = pumped - self.runout_ms / 1000
    if self.final_s < 0
      self.final_s = 0
    end
    # Shorter than Hide under: no run of the pump, the heater switching off through its range
    # (17.11.2026: with an on after of 2 s, about one a day). Gone, not shown as a result. By the
    # pump's run, the run-out with it.
    if !again && pumped < self.blip_s
      self.rinsed = true
      timer.cancel(self.timer_id)
      self.finish()
      return
    end
    # Not a second below the count it showed: that stopped where the plug's reading said, to the
    # second, and the plugin's own count rounds otherwise (13.11.2026: 23s, then SHOT 22s). Two
    # below is a start counted early, not rounding: the plugin's count holds (15.11.2026: a shot
    # of 21 s, started by the model a second early, the plug's delay on top, held at 23s).
    # A later correction by the model is the plugin's say, up or down.
    if !again && self.shown != nil && self.shown > self.final_s && self.shown - self.final_s <= 1
      self.final_s = self.shown
    end
    # Shorter than Rinse under, a rinse, as the plugin's own rinse phase has it; too short for
    # that phase's on after, a rinse all the same.
    if again
      self.rinsed = self.final_s < self.rinse_s
    elif self.final_s < self.rinse_s
      self.rinsed = true
    end
    self.shot = "done"
    self.built = -1
    rotation.show()
    rotation.pause()
    timer.cancel(self.timer_id)
    self.timer_id = timer.after(self.hold_ms, / -> self.finish())
  end

  def finish()
    # A coffee ends the heating up, a rinse does not: some machines pump a moment as they are
    # switched on. Which it was is known by now. Nor does a shot before the machine is heated:
    # nobody draws an espresso from a cold machine, and a boiler filling beneath the heater may
    # look like one (31.10.2026: eight minutes into heating up, the heating display ended).
    if !self.rinsed && !self.pumped && self.heated()
      self.pumped = true
      self.keep()
    end
    self.shot = "idle"
    self.stopped = nil
    self.timer_id = nil
    self.built = -1
    if !self.on()
      self.leave()
    end
  end

  # Never stuck if the end got lost, as it is not retained: a shot is over in half a minute, a
  # lungo in a minute, and its end comes the pump phase's off after later.
  def loop()
    if self.shot == "run" && now_ms() - self.t0 > 90000
      self.finish()
    end
  end

  # Whether the machine is on: its plug switched on, or without word of the relay, running.
  def on()
    return self.plug_on != nil ? self.plug_on : self.running && self.since_s > 0
  end

  # On the display, and held there.
  def come()
    rotation.show()
    rotation.pause()
  end

  # Off the display, and any hold of it let go: nothing left to show.
  def leave()
    rotation.resume()
    if self.visible
      rotation.next()
    end
  end

  # Brought up while there is nothing to show — a hold from before, or by hand: on to the next,
  # but not at once. Just loaded or reconnected, the machine's retained topics come a moment
  # later, and leaving before them flashes the next app for half a second.
  def on_show()
    self.visible = true
    if !self.should_show()
      timer.cancel(self.wait_id)
      self.wait_id = timer.after(1000, / -> self.waited())
    end
  end

  def waited()
    self.wait_id = nil
    if self.visible && !self.should_show()
      self.leave()
    end
  end

  def on_hide()
    self.visible = false
  end

  def should_show()
    return self.shot != "idle" || self.on()
  end

  def clock(s)
    if s < 0
      s = 0
    end
    var m = s / 60
    if m >= 60
      return str(m / 60) + ":" + (m % 60 < 10 ? "0" : "") + str(m % 60) + "h"
    end
    return str(m) + ":" + (s % 60 < 10 ? "0" : "") + str(s % 60)
  end

  # A label and a value on one line, or the value alone where both do not fit.
  def pair(label, value, color)
    var both = [[label + " ", self.grey], [value, color]]
    return text_width(both) <= width() - self.x0 ? both : [[value, color]]
  end

  # Seconds as a shot reads them: "23s", from a minute on "1:05".
  def secs(s)
    return s < 60 ? str(s) + "s" : self.clock(s)
  end

  # The two lines, built when a second has passed or the shot has counted on,
  # rather than every frame.
  def build(now)
    var unix = epoch_ms() / 1000
    var shot_s = -1
    if self.shot == "run"
      shot_s = ((self.stopped != nil ? self.stopped : now) - self.t0) / 1000
    end
    # Stopped short of Hide under: not shown, as if it had not started, until its end drops it.
    # By the pump's run: the count stopped the run-out earlier.
    var blip = self.stopped != nil && shot_s + self.runout_ms / 1000 < self.blip_s
    var run = self.shot == "run" && !blip
    if unix == self.built && shot_s == self.shown
      return
    end
    self.built = unix
    self.shown = shot_s
    self.bar = nil
    if !self.on() && (self.shot == "idle" || blip)
      self.line1 = nil
      self.line2 = nil
      return
    end
    var on_s = self.since_s > 0 ? unix - self.since_s : 0
    var heating = self.warming()
    # Line 1: the shot while it runs and a while after, else heating up, else
    # every three seconds the other one of how long it has been on and how long
    # heating took.
    if run
      # Stopped short of Rinse under: a rinse, said at once rather than when the plugin knows;
      # in the result's colour only once it is the plugin's count.
      var rinse = self.stopped != nil && shot_s < self.rinse_s
      self.line1 = self.pair(rinse ? "RINSE" : "SHOT", self.secs(shot_s), self.white)
    elif self.shot == "done"
      self.line1 = self.pair(self.rinsed ? "RINSE" : "SHOT", self.secs(self.final_s), self.done)
    elif heating
      self.line1 = [["HEATING", self.hot]]
    elif self.heated() && (unix / 3) % 2 == 1
      self.line1 = [["HEATED", self.red]]
    else
      self.line1 = self.pair("ON", self.clock(on_s), self.white)
    end
    # Line 2: while heating up, how far, from the temperature it was switched
    # on at as 0 % to Preheated from as 100 %, every three seconds the other
    # one of that and how long until then; without a thermometer, from cold
    # how long until Cold preheat is up, else how long it has been on. Else
    # when it is switched off, by whichever comes first, Idle standing still
    # at its full time while it is held. One from before it was switched on
    # is stale.
    if heating
      if self.thermo() && self.temp0 != nil && self.ready > self.temp0
        var pct = int((self.temp - self.temp0) * 100 / (self.ready - self.temp0))
        pct = pct < 0 ? 0 : (pct > 100 ? 100 : pct)
        # At the rate of the last five minutes: a heat exchanger's group hardly rises at first.
        var from_v = real(self.temp0)
        var from_s = self.temp0_s
        for r : self.hist
          if r[0] <= self.temp_s - 300 && r[0] >= from_s
            from_s = r[0]
            from_v = r[1]
          end
        end
        # Cold preheat from switching on: the boiler heats inside first, and the thermometer
        # outside notices only some fifteen minutes in. Once it moves, a degree up from where it
        # started, the rate may make the countdown shorter, never longer: a countdown jumping
        # back up by minutes as it runs out is worse than one waiting at its end (13.11.2026).
        # Past it, the bar alone, until it is warm.
        var rise = self.temp - from_v
        var at = self.eta
        var cap = self.since_s > 0 ? self.since_s + self.pre_s : nil
        if at == nil
          at = cap
        end
        # Fallen back below the highest it read since switching on: what said sooner said it of a
        # rise that did not last, and the countdown may say later again, Cold preheat at the most.
        # Switched on warm, it rose to 34.4 °C, fell back to 33.4 and crept on: the countdown
        # stood at 0:00 from 11:13, heated at 11:20 (22.11.2026).
        var peak = self.temp0
        for r : self.hist
          if r[1] > peak
            peak = r[1]
          end
        end
        var fell = self.temp < peak - 0.15
        if fell && cap != nil
          at = cap
        end
        if at != nil && self.temp - self.temp0 >= 1 && rise > 0 && self.temp_s > from_s
          # Not at the rate it rises now all the way: the group warms as anything towards a
          # hotter one, the slower the nearer — 0.8 °C a minute at 30 °C, 0.4 at 36 (13.11.2026).
          # As heading for Approach above Preheated from, the rate falling with the distance
          # left to it. In a straight line the countdown ran out three minutes early as a rule,
          # the bar's last tick standing still for them (thirteen cold mornings, 29.10.–13.11.2026).
          # Pessimistic, as it can only get shorter: heading for 1 °C above, and a minute on top.
          # Heading for 4 °C, it still ran out early in 28 of 41 warm-ups, up to two minutes, and
          # Cold preheat at 30 minutes in six, up to eight; now in 2 of 41, by half a minute at
          # most, the temperature coming every half a minute (28.10.–21.11.2026).
          var top = self.ready + self.approach
          var mid = (self.temp + from_v) / 2.0
          var k = rise / real(self.temp_s - from_s) / (top - mid)
          if k > 0
            var by_rate = self.temp_s + int(math.log((top - self.temp) / (top - self.ready)) / k) + 60
            if by_rate < at
              at = by_rate
            end
          end
        end
        if at != self.eta
          self.eta = at
          self.keep()
        end
        if at == nil
          at = 0
        end
        # How far by the countdown where there is one, as the clock beside it says: a heat
        # exchanger's group hardly rises at first, and the temperature alone stands still for
        # minutes (11.11.2026: 2 % after 6 min of Cold preheat's 30); nearing the end it rises
        # slower and slower, the bar far ahead of the clock by the temperature (10.12.2026).
        # Past the countdown 99 %.
        if self.since_s > 0 && at > self.since_s
          var by_time = unix >= at ? 99 : (unix - self.since_s) * 100 / (at - self.since_s)
          pct = by_time > 99 ? 99 : (by_time < 0 ? 0 : by_time)
        end
        # Every three seconds the next of: how far, how long until heated while there is some
        # left, and when it is switched off once a coffee or a rinse has started Idle's count.
        # Not a 0:00 that stands still when it rises slower than so far; past the countdown and
        # nothing else to tell, how long it has been on, rather than the bar alone at its last
        # tick for as long as the thermometer keeps quiet (18.11.2026: a quarter of an hour).
        var views = [nil]
        if at > unix
          views.push([[self.clock(at - unix), self.white]])
        end
        var off = self.idle_line(unix)
        if off != nil
          views.push(off)
        end
        if size(views) == 1
          views.push(self.pair("ON", self.clock(on_s), self.white))
        end
        var view = views[(unix / 3) % size(views)]
        if view != nil
          self.line2 = view
        elif self.as_bar
          self.bar = pct
          self.line2 = []
        else
          self.line2 = [[str(pct) + "%", self.white]]
        end
      else
        # How long until preheated from cold, else how long it has been on; taking turns with
        # when it is switched off once Idle counts.
        var left = self.cold && self.since_s > 0 ? self.since_s + self.coldpre_s - unix : -1
        var first = left >= 0 ? [[self.clock(left), self.white]] : [[self.clock(on_s), self.white]]
        var off = self.idle_line(unix)
        self.line2 = off != nil && (unix / 3) % 2 == 1 ? off : first
      end
      return
    end
    self.line2 = self.off_line(unix)
  end

  # Idle's countdown to switching off, once a pump run has started it; nil before. Heating up,
  # a coffee does not end it, but the plug goes off five minutes after all the same.
  def idle_line(unix)
    if self.idle_at > self.since_s || (self.idle_at == 0 && self.idle_len > 0)
      return self.off_line(unix)
    end
    return nil
  end

  # When it is switched off, by whichever comes first, Idle standing still at its full time while
  # it is held; nil if neither is known.
  def off_line(unix)
    var off = 0
    if self.idle_at > self.since_s
      off = self.idle_at
    elif self.idle_at == 0 && self.idle_len > 0
      # Held while it is in use, and counted again in full once that is over: the full time,
      # standing still, not Overtime's an hour away.
      off = unix + self.idle_len
    end
    var over = self.over_at
    # Not counting yet, the plug just switched on: as the last time, until the plugin says.
    if over <= self.since_s && self.plug_on && self.since_s > 0 && self.over_len != nil
      over = self.since_s + self.over_len
    end
    if over > self.since_s && (off == 0 || over < off)
      off = over
    end
    var left = off - unix
    if off == 0
      return nil
    elif left <= 0
      # Due, and the plug not off yet: a moment as a rule, longer when the pump ran just in time
      # and the count starts again. Not a 0:00 that stands still.
      return [["OFF", self.warn]]
    end
    return self.pair("OFF", self.clock(left), left < 60 ? self.warn : self.white)
  end

  def draw()
    clear()
    var now = now_ms()
    self.build(now)
    var heating = self.shot != "run" && self.warming()
    var b = self.cup
    var i = 0
    var n = size(b)
    while i < n
      pixel(b[i], b[i + 1], (b[i + 2] << 16) | (b[i + 3] << 8) | b[i + 4])
      i += 5
    end
    # Heat waves while heating up, steam while it is hot or the pump runs: three wisps over the big
    # cup, two over the small one, where the icon has them.
    if heating || self.stopped == nil
      var step = now / (heating ? 120 : 200)
      var c = heating ? self.hot : 0x9A9A9A
      var big = height() > 8
      for k : 0 .. (big ? 2 : 1)
        for y : 0 .. 2
          pixel((big ? 4 + 3 * k : 1 + 3 * k) + ((y + step + k) % 4 < 2 ? 0 : 1), y, c)
        end
      end
    end
    if height() > 8
      if self.line1 != nil
        text(17, 6, self.line1)
      end
      if self.bar != nil
        self.draw_bar(9)
      elif self.line2 != nil
        text(17, 14, self.line2)
      end
      return
    end
    # 8 rows high, one line beside the cup: the shot alone, else the two lines taking turns every
    # 4 s, the one sliding down out of sight and the other coming up from the bottom.
    var line = self.line1
    var second = false
    var off = 0
    if self.shot == "idle" && self.line1 != nil && self.line2 != nil
      var p = now % 4000
      if (now / 4000) % 2 == 1
        line = self.line2
        second = true
      end
      if p > 3600
        off = (p - 3600) * 9 / 400
      elif p < 400
        off = 8 - p * 8 / 400
      end
    end
    if second && self.bar != nil
      self.draw_bar(1 + off)
    elif line != nil
      text(self.x0 + max(0, (width() - self.x0 - text_width(line) + 1) / 2), 6 + off, line)
    end
  end

  # How far heating up is, as AWTRIX NG's boot screen loads: blocks two wide and four high beside
  # the cup, on the line below `top`'s baseline, whole ones lit for how far it has come and the
  # next one blinking while it fills; the ones still to come dim, so that the bar shows how far
  # it goes.
  def draw_bar(top)
    var room = width() - self.x0
    var n = (room + 1) / 3
    var start = self.x0 + (room - (n * 3 - 1)) / 2
    var full = self.bar * n / 100
    var h = self.hot
    var dim = ((h >> 16 & 0xFF) * 3 / 8 << 16) | ((h >> 8 & 0xFF) * 3 / 8 << 8) | (h & 0xFF) * 3 / 8
    var blink = (now_ms() / 500) % 2 == 1
    var k = 0
    while k < n
      var c = k < full ? h : (k == full && blink ? self.white : dim)
      for y : top + 1 .. top + 4
        pixel(start + k * 3, y, c)
        pixel(start + k * 3 + 1, y, c)
      end
      k += 1
    end
  end
end
return ShotTimer()
