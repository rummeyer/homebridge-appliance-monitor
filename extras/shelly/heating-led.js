// Appliance Monitor: a coffee machine's heating up on a Shelly plug's LED
// ring. Green while a thermometer on it is at PREHEATED or more, red while it
// is not, off while the plug is switched off.
//
// Only the thermometer counts, and only what it has said since the machine was
// switched on: a value from before is no reading, so without one it is red.
//
// Needs MQTT on the Shelly, on the broker the thermometer is published to.

let TEMPERATURE = "deconz/Kaffeemaschine/temperature";
let PREHEATED = 44.8; // as the ShotTimer's Preheated from and a HomeKit automation have it
let RED = [100, 0, 0];
let GREEN = [0, 100, 0];

let temperature = null; // none since switching on
let shown = undefined;

function isOn() {
  return Shelly.getComponentStatus("switch", 0).output === true;
}

// The ring off while the plug is, as the plug shows a colour even with its
// "off" colour black; else following the relay in the colour given.
function setRing(colour) {
  if (shown === colour) {
    return;
  }
  shown = colour;
  if (colour === null) {
    Shelly.call("PLUGS_UI.SetConfig", { config: { leds: { mode: "off" } } });
  } else {
    Shelly.call("PLUGS_UI.SetConfig", { config: { leds: { mode: "switch", colors: { "switch:0": { on: { rgb: colour } } } } } });
  }
}

function show() {
  if (!isOn()) {
    setRing(null);
    return;
  }
  setRing(temperature !== null && temperature >= PREHEATED ? GREEN : RED);
}

MQTT.subscribe(TEMPERATURE, function (topic, message) {
  let value = Number(message);
  if (message !== "" && !isNaN(value) && isOn()) {
    temperature = value;
    show();
  }
});

// Switched on or off: red until the thermometer says otherwise.
Shelly.addStatusHandler(function (event) {
  if (event.component === "switch:0" && event.delta.output !== undefined) {
    temperature = null;
    show();
  }
});

show();
