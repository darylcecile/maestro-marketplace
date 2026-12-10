// src/session.ts
var proc = globalThis.process;
var PLATFORM = proc?.platform ?? "unknown";
var ENV = proc?.env ?? {};
var APP_LOOK = ["apps", "app_snapshot", "app_screenshot"];
function toolAccess(tool2, _input) {
  return APP_LOOK.includes(tool2) || tool2 === "app_menu" ? "read" : "action";
}
var WHOLE_SCREEN = "the whole screen";
function appTarget(tool2, input) {
  if (tool2 === "apps") return void 0;
  const given = input?.app;
  const name = typeof given === "string" ? given.trim() : "";
  if (name) return { key: `app:${name.toLowerCase()}`, name };
  return tool2 === "app_screenshot" ? { key: "screen", name: WHOLE_SCREEN } : void 0;
}
function hasDesktop(platform = PLATFORM, env = ENV) {
  if (platform === "darwin" || platform === "win32") return true;
  if (platform !== "linux") return false;
  return Boolean(env.DISPLAY) && !env.WAYLAND_DISPLAY && env.XDG_SESSION_TYPE !== "wayland";
}

// src/computer.ts
var X = { type: "number", description: "Pixels from the left edge of the last picture" };
var Y = { type: "number", description: "Pixels from the top edge of the last picture" };
var tool = (name, description, properties = {}, required = []) => ({
  name,
  description,
  inputSchema: { type: "object", properties, required },
  ...APP_LOOK.includes(name) ? { annotations: { readOnlyHint: true } } : {}
});
var WORDS = {
  darwin: { machine: "Mac", app: "TextEdit", opener: "Safari", mod: "cmd" },
  win32: { machine: "computer", app: "Notepad", opener: "Notepad", mod: "ctrl" },
  linux: { machine: "computer", app: "gedit", opener: "Firefox", mod: "ctrl" }
};
var wordsFor = (platform) => WORDS[platform] ?? WORDS.linux;
function toolsFor(platform = PLATFORM) {
  const w = wordsFor(platform);
  const APP = { type: "string", description: `The app's name, as apps lists it. Example: ${w.app}` };
  return [
    tool("apps", `List the apps that are running on your owner's ${w.machine}, with their windows. Start here: it shows what is open and what each app is called.`),
    tool("app_open", "Open an app, or bring it to the front when it is already running.", { app: { type: "string", description: `The app's name. Example: ${w.opener}` } }, ["app"]),
    tool(
      "app_snapshot",
      "Read a window of an app as text: an outline of everything in it, with what it says. Every control that can be used has a reference like [ref=e12], for app_press and app_set_text. Take a new one after something has changed.",
      { app: APP, window: { type: "string", description: "Which window, when the app has several: the window's number or a part of the title. Default: the front one" } },
      ["app"]
    ),
    tool("app_press", "Press a control by the control's reference from app_snapshot: a button, a checkbox, a link, a tab, a row of a list.", { app: APP, ref: { type: "string", description: "The reference from app_snapshot. Example: e12" } }, ["app", "ref"]),
    tool(
      "app_set_text",
      "Put text into a text field by the field's reference from app_snapshot. It replaces what the field held. A search or address field acts only on the return key: press it with app_key afterwards.",
      { app: APP, ref: { type: "string", description: "The reference from app_snapshot. Example: e12" }, text: { type: "string", description: "The text the field should hold" } },
      ["app", "ref", "text"]
    ),
    tool(
      "app_menu",
      `Pick an entry from an app's menu bar. Example: path "File > Save". Without path it lists the menus; with the name of a menu it lists what is in it.`,
      { app: APP, path: { type: "string", description: 'Menu names from the menu bar down, separated by " > ". Example: Format > Font > Bold' } },
      ["app"]
    ),
    tool(
      "app_screenshot",
      "Take a picture of an app's window, or of the whole screen when no app is given. For a model that can see pictures; to read text, app_snapshot is better. The answer says how large the picture is: app_click, app_drag and app_scroll take positions in it.",
      { app: APP, window: { type: "string", description: "Which window, when the app has several: the window's number or a part of the title. Default: the front one" }, screen: { type: "number", description: "Without app: which screen, when there are several. Default 1, the main one" } }
    ),
    tool(
      "app_click",
      'Click at a position in the last picture from app_screenshot. count 2 is a double click. button "right" opens the context menu.',
      { app: APP, x: X, y: Y, button: { type: "string", enum: ["left", "right"], description: "Default left" }, count: { type: "number", description: "1, 2 or 3 clicks. Default 1" } },
      ["app", "x", "y"]
    ),
    tool(
      "app_drag",
      "Press the mouse button at one position in the last picture, move to another and let go: to move something, to select, to pull a slider.",
      { app: APP, x: X, y: Y, to_x: { type: "number", description: "Where to let go: pixels from the left edge of the last picture" }, to_y: { type: "number", description: "Where to let go: pixels from the top edge of the last picture" } },
      ["app", "x", "y", "to_x", "to_y"]
    ),
    tool(
      "app_scroll",
      "Turn the scroll wheel over a position in the last picture.",
      { app: APP, x: X, y: Y, direction: { type: "string", enum: ["up", "down", "left", "right"] }, amount: { type: "number", description: "How many lines. Default 5" } },
      ["app", "x", "y", "direction"]
    ),
    tool(
      "app_type",
      "Type text on the keyboard into an app, where the app's cursor is. Put the cursor into the field first (app_press or app_click). A line break in the text presses the return key. The app may correct what is typed, as it does for a person; app_set_text writes exactly.",
      { app: APP, text: { type: "string", description: "The text to type" } },
      ["app", "text"]
    ),
    tool(
      "app_key",
      `Press a key or a shortcut in an app. Examples: "return", "tab", "escape", "down", "${w.mod}+s", "${w.mod}+shift+z". Several, separated by spaces, are pressed one after another.`,
      { app: APP, keys: { type: "string", description: `Example: ${w.mod}+a` } },
      ["app", "keys"]
    )
  ];
}
var TOOLS = toolsFor();
var PICTURE_TOOLS = ["app_screenshot", "app_click", "app_drag", "app_scroll"];
var available = (o, platform = PLATFORM, env = ENV) => hasDesktop(platform, env) || Boolean(o.standIn);
function toolsOffered(o, platform = PLATFORM, env = ENV) {
  if (!available(o, platform, env)) return [];
  return toolsFor(platform).filter((t) => !(o.block ?? []).includes(t.name) && (o.images !== false || !PICTURE_TOOLS.includes(t.name)));
}
var ROLES = {
  AXButton: "button",
  AXCheckBox: "checkbox",
  AXRadioButton: "radio button",
  AXPopUpButton: "pop-up button",
  AXMenuButton: "menu button",
  AXTextField: "text field",
  AXTextArea: "text area",
  AXStaticText: "text",
  AXImage: "image",
  AXLink: "link",
  AXGroup: "group",
  AXScrollArea: "scroll area",
  AXTable: "table",
  AXOutline: "list",
  AXRow: "row",
  AXCell: "cell",
  AXToolbar: "toolbar",
  AXTabGroup: "tabs",
  AXSlider: "slider",
  AXComboBox: "combo box",
  AXHeading: "heading",
  AXWebArea: "web page",
  AXList: "list",
  AXSheet: "dialog",
  AXSplitGroup: "group",
  AXDisclosureTriangle: "disclosure triangle",
  AXMenuItem: "menu entry",
  AXMenu: "menu",
  AXIncrementor: "stepper",
  AXProgressIndicator: "progress bar",
  AXBusyIndicator: "busy indicator",
  AXColorWell: "color well",
  AXDateField: "date field",
  AXPopover: "popover",
  AXWindow: "window"
};
var SUBROLES = {
  AXCloseButton: "close button",
  AXMinimizeButton: "minimize button",
  AXZoomButton: "zoom button",
  AXFullScreenButton: "full screen button",
  AXSearchField: "search field",
  AXSecureTextField: "password field",
  AXTabButton: "tab",
  AXDialog: "dialog",
  AXSystemDialog: "dialog",
  AXToggle: "switch",
  AXSwitch: "switch"
};
function roleName(role = "", subrole = "") {
  return SUBROLES[subrole] ?? ROLES[role] ?? (role.replace(/^AX/, "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase() || "thing");
}
var FLAT = /* @__PURE__ */ new Set(["AXGroup", "AXSplitGroup", "AXScrollArea", "AXLayoutArea", "AXCell", "AXUnknown", "AXGenericElement"]);
var TICKED = /* @__PURE__ */ new Set(["AXCheckBox", "AXRadioButton"]);
var oneLine = (s, max) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max)}\u2026` : t;
};
var quote = (s, max = 200) => `"${oneLine(s, max).replace(/"/g, "'")}"`;
var called = (n) => `${roleName(n.role, n.subrole)}${n.title ? ` ${quote(n.title, 60)}` : ""}`;
function outline(root, limit = 24e3) {
  const visit = (n, parent) => {
    const label = oneLine(n.title || n.desc || (n.role === "AXStaticText" ? String(n.value ?? "") : "") || (n.ref ? n.help ?? "" : ""), 1e5);
    const parts = (n.children ?? []).map((c) => visit(c, label || parent)).filter((lines2) => lines2.length);
    const kids = parts.flat();
    if (n.role === "AXStaticText") {
      const text = String(n.value ?? n.title ?? n.desc ?? "");
      if (!text.trim() || oneLine(text, 1e5) === parent) return kids;
      return text.includes("\n") || text.length > 200 ? ["- text:", ...block(text, n.more), ...kids] : [`- text ${quote(text)}`, ...kids];
    }
    const value = n.value !== void 0 && !TICKED.has(n.role) ? n.value : void 0;
    if (!n.ref && !label && value === void 0) {
      if (FLAT.has(n.role) || parts.length <= 1) return kids;
    }
    const states = [
      ...TICKED.has(n.role) && n.value !== void 0 ? [n.value === 1 ? "checked" : n.value === 2 ? "mixed" : "not checked"] : [],
      ...n.focused ? ["focused"] : [],
      ...n.selected ? ["selected"] : [],
      ...n.disabled && n.ref ? ["disabled"] : [],
      ...n.edit && value === void 0 ? [n.placeholder ? `empty, shows ${quote(n.placeholder, 60)}` : "empty"] : []
    ];
    let head = `- ${roleName(n.role, n.subrole)}${label ? ` ${quote(label)}` : ""}${n.ref ? ` [ref=${n.ref}]` : ""}${states.length ? ` (${states.join(", ")})` : ""}`;
    const long = typeof value === "string" && (value.includes("\n") || value.length > 200);
    if (value !== void 0 && !long && String(value) !== label) head += `: ${typeof value === "string" ? quote(value) : value}`;
    return [long ? `${head}, holds:` : head, ...long ? block(String(value), n.more) : [], ...kids.map((l) => `  ${l}`)];
  };
  const block = (text, more) => [...text.replace(/\n+$/, "").split("\n").map((l) => `    ${l}`), ...more ? [`    [${more} more characters are not shown]`] : []];
  const lines = (root.children ?? []).flatMap((c) => visit(c, oneLine(root.title ?? "", 1e5)));
  let out = "";
  for (let i = 0; i < lines.length; i++) {
    if (out.length + lines[i].length > limit) return `${out}[cut: ${lines.length - i} more lines. The window holds more than fits here; scroll it or open a smaller part, then take a new app_snapshot]`;
    out += `${lines[i]}
`;
  }
  return out.trimEnd() || "(the window is empty)";
}
var MODS = {
  cmd: "cmd",
  command: "cmd",
  meta: "cmd",
  super: "cmd",
  win: "cmd",
  "\u2318": "cmd",
  ctrl: "ctrl",
  control: "ctrl",
  "\u2303": "ctrl",
  alt: "alt",
  option: "alt",
  opt: "alt",
  "\u2325": "alt",
  shift: "shift",
  "\u21E7": "shift",
  fn: "fn"
};
var KEYS = ["return", "tab", "space", "delete", "forwarddelete", "escape", "left", "right", "up", "down", "home", "end", "pageup", "pagedown", "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "f10", "f11", "f12"];
var KEY_ALIASES = {
  enter: "return",
  esc: "escape",
  backspace: "delete",
  del: "forwarddelete",
  arrowleft: "left",
  arrowright: "right",
  arrowup: "up",
  arrowdown: "down",
  pgup: "pageup",
  pgdn: "pagedown",
  pgdown: "pagedown",
  spacebar: "space",
  "\u21B5": "return",
  "\u238B": "escape",
  "\u21E5": "tab",
  "\u232B": "delete"
};
function parseKeys(text) {
  const parts = String(text ?? "").trim().split(/[\s,]+/).filter(Boolean);
  if (!parts.length) throw new Error('Say which key: for example "return", "tab" or "cmd+s".');
  return parts.map((part) => {
    const pieces = part === "+" ? ["+"] : part.endsWith("++") ? [...part.slice(0, -2).split("+"), "+"] : part.split("+");
    const last = pieces.pop() ?? "";
    const mods = pieces.map((m) => {
      const mod = MODS[m.toLowerCase()];
      if (!mod) throw new Error(`"${m}" in "${part}" is not a modifier key. Use cmd, ctrl, alt, shift or fn.`);
      return mod;
    });
    const name = last.toLowerCase().replace(/[-_]/g, "");
    const key = KEY_ALIASES[name] ?? (KEYS.includes(name) ? name : [...last].length === 1 ? last.toLowerCase() : void 0);
    if (!key) throw new Error(`"${last}" is not a key. Use one character, or one of: ${KEYS.join(", ")}. To type text, use app_type.`);
    return { key, mods: [...new Set(mods)] };
  });
}
var windowLine = (w) => `${w.index} ${quote(w.title || "(no title)", 80)}${w.minimized ? " (minimized)" : ""}`;
function pickWindow(windows, want) {
  if (want === void 0 || want === null || String(want).trim() === "") return void 0;
  const text = String(want).trim();
  const found = /^\d+$/.test(text) ? windows.find((w) => w.index === Number(text)) : windows.find((w) => w.title.toLowerCase() === text.toLowerCase()) ?? windows.find((w) => w.title.toLowerCase().includes(text.toLowerCase()));
  if (!found) throw new Error(windows.length ? `There is no window "${text}". The windows are: ${windows.map(windowLine).join(", ")}.` : "The app has no window open.");
  return found;
}
function toScreen(p, px, py) {
  const round = (n) => Math.round(n * 10) / 10;
  return { x: round(p.x + (px + 0.5) * p.w / p.width), y: round(p.y + (py + 0.5) * p.h / p.height) };
}
var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function base64(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = bytes[i] << 16 | (bytes[i + 1] ?? 0) << 8 | (bytes[i + 2] ?? 0);
    out += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (i + 1 < bytes.length ? B64[n >> 6 & 63] : "=") + (i + 2 < bytes.length ? B64[n & 63] : "=");
  }
  return out;
}
function shotBytes(r) {
  if (r.bytes instanceof Uint8Array) return r.bytes;
  if (typeof r.base64 === "string") return r.base64;
  throw new Error("The picture did not arrive. Try app_screenshot once more.");
}
var MAESTRO_APP = /^com\.maestro\.desktop(\.|$)/;
var MAESTRO_PROGRAM = /(^|[\\/])(maestro\.exe|maestro)$/i;
var isSelfApp = (a, self) => (self?.bundle ?? MAESTRO_APP).test(a.bundle ?? "") || (self?.program ?? MAESTRO_PROGRAM).test(a.bundle ?? "");
var answersHere = (a, self) => a.host || isSelfApp(a, self);
var HelperError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.code = code;
  }
};
var BUILDING = "Maestro is building the helper for app control. That happens once and takes about half a minute. Try again in a moment.";
function grantText(kind, host, shown, system = "mac") {
  if (system === "windows") return "Windows did not let Maestro read that app's windows. Nothing was done. Tell your owner, and try again in a moment.";
  if (system === "linux") {
    return "This Linux desktop does not let Maestro read its apps: its accessibility service (AT-SPI) is not running or is switched off. Your owner switches it on once: in a terminal, gsettings set org.gnome.desktop.interface toolkit-accessibility true, then logs out and in again (or at least starts the app again). Nothing was done. Tell your owner this, and try again when they say it is done.";
  }
  const who = host ? `"${host}", the app Maestro runs in` : "the app Maestro runs in (the terminal app Maestro was started from)";
  if (kind === "accessibility") {
    return `macOS does not let Maestro operate apps yet. Your owner has to allow it, once: open System Settings > Privacy & Security > Accessibility and switch on ${who}.${shown ? " macOS has just put a window on their screen that leads there." : ""} Nothing was done. Tell your owner this, and try again when they say it is done.`;
  }
  return `macOS does not let Maestro take pictures of the screen yet. Your owner has to allow it, once: open System Settings > Privacy & Security > Screen & System Audio Recording (on older systems: Screen Recording) and switch on ${who}. macOS then wants that app quit and opened again, so Maestro has to be started again too.${shown ? " macOS has just put a window on their screen that leads there." : ""} Tell your owner this. Until then you can read windows with app_snapshot, which needs no picture.`;
}
function modsFor(system, mods) {
  if (system === "mac") return mods;
  if (mods.includes("fn")) throw new Error(`There is no fn key to press on ${system === "windows" ? "Windows" : "Linux"}. Use ctrl, alt or shift, for example ctrl+s.`);
  return [...new Set(mods.map((m) => m === "cmd" ? "ctrl" : m))];
}
var GLOW_MS = 5500;
var GLOW_NOTICE_TEXT = "Maestro is using your computer";
var GLOW_NOTICE_MS = 2800;
function computer(o, io) {
  let facts;
  let picture;
  const now = io.now ?? Date.now;
  let glowUntil = -Infinity;
  let queue = Promise.resolve();
  const ask = async (cmd, params = {}) => {
    try {
      return await io.request(cmd, params) ?? {};
    } catch (e) {
      const code = e?.code;
      if (code === "building") throw new Error(BUILDING);
      if (code === "ended") glowUntil = -Infinity;
      if (typeof code === "string") throw new HelperError(code, String(e.error ?? e.message ?? ""));
      throw e;
    }
  };
  const stop = () => {
    glowUntil = -Infinity;
  };
  const about = async () => {
    if (!facts) {
      const s = await ask("status");
      facts = { host: s.host ?? void 0, system: s.system === "windows" || s.system === "linux" ? s.system : "mac" };
    }
    return facts;
  };
  const hostApp = async () => (await about()).host;
  const system = async () => (await about()).system;
  const explain = async (e) => {
    if (!(e instanceof HelperError)) return e instanceof Error ? e : new Error(String(e));
    if (e.code === "accessibility" || e.code === "screen") {
      let name;
      let on = "mac";
      try {
        name = (await hostApp())?.name;
        on = await system();
      } catch {
      }
      stop();
      return new Error(grantText(e.code, name, false, on));
    }
    if (e.code === "ended") return new Error(e.message);
    if (e.code === "gone") return new Error("That reference does not exist any more: the window has changed. Take a new app_snapshot and use the references from it.");
    if (e.code === "not_running") return new Error("The app is not running any more. Open it again with app_open.");
    if (e.code === "minimized") return new Error(`That window is put away in the ${await system().catch(() => "mac") === "mac" ? "Dock" : "taskbar (minimized)"}, so there is nothing to take a picture of. Bring the app to the front with app_open first.`);
    if (e.code === "moved") return new Error("Another window came to the front, or lies where the click was to land, so Maestro stopped: nothing more was typed or clicked. Your owner may be using the computer. Look at the app again (app_snapshot or app_screenshot) before you go on.");
    if (e.code === "elevated") return new Error("That app runs as administrator, and Windows does not let a program without those rights click or type in it. Nothing was done. Tell your owner: they can do this step themselves, or start Maestro as administrator.");
    if (e.code === "undescribed") return new Error(`That app does not describe its windows to Maestro: it has no accessibility support, or it was started before the accessibility service.${o.images === false ? "" : " Look at it with app_screenshot and act by position (app_click)."} Starting the app again can help.`);
    return new Error(e.message ? `${e.message[0].toUpperCase()}${e.message.slice(1)}${/[.!?]$/.test(e.message) ? "" : "."}` : "That did not work.");
  };
  const authorize = async (name, args) => {
    const target = appTarget(name, args);
    if (!target) return;
    const access = toolAccess(name, args);
    await ask("authorize", target.key === "screen" ? { screen: Number(args.screen ?? 1) || 1, access } : { app: target.name, access });
  };
  const appName = (args) => {
    const name = typeof args.app === "string" ? args.app.trim() : "";
    if (!name) throw new Error("Say which app: app is the app's name, as apps lists it.");
    return name;
  };
  const find = async (args, acting) => {
    const name = appName(args);
    const a = await ask("find", { app: name });
    if (!a.running) throw new Error(`${name} is not running. Open it with app_open, or look at what is running with apps.`);
    if (acting && answersHere(a, o.self)) throw new Error(`${a.name} is ${a.host ? "the app Maestro itself runs in" : "the Maestro app"}. Maestro does not click, type or press there: that is where your owner answers Maestro's questions. You can look at it (app_snapshot${o.images === false ? "" : ", app_screenshot"}). To run a command, use your own shell.`);
    return a;
  };
  const toFront = async (a, window) => {
    const r = await ask("activate", { pid: a.pid, ...window ? { ref: window } : {} });
    if (!r.front) throw new Error(`${a.name} could not be brought to the front, so nothing was done in it. Another app may be holding the screen (a dialog, a full screen app). Tell your owner.`);
  };
  const glow = (target) => {
    const ms = target.ms ?? GLOW_MS;
    const t = now();
    const fresh = t >= glowUntil;
    glowUntil = Math.max(glowUntil, t + ms);
    return ask("glow", { ...target, ms, ...fresh ? { text: GLOW_NOTICE_TEXT, noticeMs: GLOW_NOTICE_MS } : {} }).catch(() => {
    });
  };
  const landsIn = async (a, at) => {
    const there = await ask("at", at);
    if (there.pid !== void 0 ? there.pid === a.pid : there.wpid === a.pid) return there.pid === a.pid ? there : {};
    const other = there.name ?? there.wname;
    throw new Error(
      other ? `At that position is ${other}, not ${a.name}, so nothing was done. Take a new app_screenshot to see where things are now. To act in ${other}, name it as app.` : `Nothing of ${a.name} is at that position, so nothing was done. Take a new app_screenshot to see where things are now.`
    );
  };
  const place = async (a, x, y, what = "x and y") => {
    if (!picture) throw new Error(`${what} are positions in a picture, and you have not taken one yet. Take one with app_screenshot first. Without pictures, use app_snapshot and app_press.`);
    const px = Number(x);
    const py = Number(y);
    if (!Number.isFinite(px) || !Number.isFinite(py)) throw new Error(`${what} must be numbers: pixels in the last picture, from the top left corner.`);
    if (px < 0 || py < 0 || px >= picture.width || py >= picture.height) throw new Error(`That position is outside the last picture, which is ${picture.width} by ${picture.height} pixels: x goes from 0 to ${picture.width - 1}, y from 0 to ${picture.height - 1}.`);
    if (picture.pid !== void 0 && picture.pid !== a.pid) throw new Error(`The last picture shows ${picture.app}, not ${a.name}. Take a picture of ${a.name} first (app_screenshot), then give positions in that.`);
    let shown = picture;
    if (picture.ref) {
      try {
        const f = await ask("frame", { ref: picture.ref });
        shown = { ...picture, x: f.x + picture.dx, y: f.y + picture.dy };
      } catch {
        throw new Error("The window in the last picture is gone. Take a new app_screenshot.");
      }
    }
    return toScreen(shown, px, py);
  };
  const windowsOf = async (a) => (await ask("windows", { pid: a.pid })).windows ?? [];
  const others = (all, shown) => {
    const rest = all.filter((w) => w.index !== shown?.index);
    return rest.length ? ` Other windows: ${rest.map(windowLine).join(", ")}.` : "";
  };
  const tools2 = {
    async apps() {
      const r = await ask("apps");
      const list = r.apps ?? [];
      const lines = [...list.filter((a) => a.front), ...list.filter((a) => !a.front)].map((a) => {
        const wins = a.windows;
        const marks = [a.front ? "in front" : "", a.host ? "Maestro runs in it" : isSelfApp(a, o.self) ? "the Maestro app" : ""].filter(Boolean).join(", ");
        return `- ${a.name}${marks ? ` (${marks})` : ""}${wins === void 0 ? "" : wins.length ? `: ${wins.length === 1 ? "window" : "windows"} ${wins.map(windowLine).join(", ")}` : ": no window"}`;
      });
      const screens = r.displays ?? [];
      const note = r.accessibility === false ? `

The windows are not listed: ${grantText("accessibility", (await hostApp())?.name, false, await system())}` : "";
      return `Running apps:
${lines.join("\n") || "(none)"}${screens.length > 1 ? `

Screens: ${screens.map((s) => `${s.index} (${s.w} by ${s.h}${s.main ? ", main" : ""})`).join(", ")}` : ""}${note}`;
    },
    async app_open(args) {
      const name = appName(args).replace(/\.app$/i, "");
      if (/[/\\]/.test(name)) throw new Error("Give the app's name, for example Safari, not a path to it.");
      let a;
      try {
        a = await ask("open", { app: name });
      } catch (e) {
        if (e instanceof HelperError && e.code === "not_found") throw new Error(`No app called "${name}" was found on this ${await system() === "mac" ? "Mac" : "computer"}. apps lists what is running.`);
        throw e;
      }
      const was = a.launched ? "was opened" : "was already running";
      try {
        await ask("activate", { pid: a.pid });
      } catch (e) {
        throw new Error(`${a.name} ${was}, but it could not be brought to the front. ${(await explain(e)).message}`);
      }
      if (!answersHere(a, o.self)) await glow({ pid: a.pid });
      const all = await windowsOf(a).catch(() => void 0);
      return `${a.name} ${was} and is in front${a.name.toLowerCase() === name.toLowerCase() ? "" : ` (you asked for "${name}"; in other calls either name works)`}.${all ? ` ${all.length ? `${all.length === 1 ? "Window" : "Windows"}: ${all.map(windowLine).join(", ")}` : "It has no window open"}.` : ""} Read a window with app_snapshot${o.images === false ? "" : ", or look at it with app_screenshot"}.`;
    },
    async app_snapshot(args) {
      const a = await find(args, false);
      const want = pickWindow(await windowsOf(a), args.window);
      const r = await ask("tree", { pid: a.pid, ...want ? { window: want.index } : {} });
      const all = r.windows ?? [];
      if (!r.window || !r.root) return `${a.name} has no window open.${others(all)} The app's menu bar can still be used (app_menu), and app_open brings it to the front.`;
      const shown = r.window;
      return `${a.name}, window ${windowLine(shown)}.${others(all, shown)}
Controls with [ref=...] can be used: app_press presses one, app_set_text writes into a text field.

${outline(r.root)}${r.cut ? "\n[The window holds more controls than are listed here.]" : ""}`;
    },
    async app_press(args) {
      const a = await find(args, true);
      const ref = String(args.ref ?? "").trim().replace(/^\[?ref=|\]$/g, "");
      if (!ref) throw new Error("Say which control: ref is the control's reference from app_snapshot, for example e12.");
      const it = await ask("whose", { ref });
      if (it.pid !== a.pid) throw new Error(`The reference ${ref} is not a control of ${a.name}. Take an app_snapshot of ${a.name} and use a reference from it.`);
      const r = await ask("press", { ref });
      if (!r.done) {
        await toFront(a);
        await landsIn(a, { x: r.x, y: r.y });
        await glow({ pid: a.pid, x: r.x, y: r.y });
        await ask("click", { x: r.x, y: r.y, pid: a.pid });
        return `Clicked the ${called(it)} in ${a.name}. Take a new app_snapshot to see what changed.`;
      }
      return `${r.selected ? "Selected" : "Pressed"} the ${called(it)} in ${a.name}.${r.unsure ? " The app has not answered yet, which often means a dialog has opened." : ""} Take a new app_snapshot to see what changed.`;
    },
    async app_set_text(args) {
      const a = await find(args, true);
      const ref = String(args.ref ?? "").trim().replace(/^\[?ref=|\]$/g, "");
      if (!ref) throw new Error("Say which field: ref is the field's reference from app_snapshot, for example e12.");
      if (typeof args.text !== "string") throw new Error("Say what to write: text is what the field should hold.");
      const it = await ask("whose", { ref });
      if (it.pid !== a.pid) throw new Error(`The reference ${ref} is not a control of ${a.name}. Take an app_snapshot of ${a.name} and use a reference from it.`);
      const r = await ask("set", { ref, text: args.text });
      if (!r.done) {
        await toFront(a);
        await landsIn(a, { x: r.x, y: r.y });
        await glow({ pid: a.pid, x: r.x, y: r.y, ms: Math.max(GLOW_MS, [...args.text].length * 10 + GLOW_MS) });
        await ask("click", { x: r.x, y: r.y, pid: a.pid });
        await ask("key", { key: "a", mods: modsFor(await system(), ["cmd"]), pid: a.pid });
        await ask("type", { text: args.text, pid: a.pid });
      }
      return `The ${called(it)} in ${a.name} now holds ${quote(args.text, 80)}.`;
    },
    async app_menu(args) {
      const names = String(args.path ?? "").split(">").map((s) => s.trim()).filter(Boolean);
      const a = await find(args, false);
      const same = (title, name) => title.replace(/(…|\.\.\.)$/, "").trim().toLowerCase() === name.replace(/(…|\.\.\.)$/, "").trim().toLowerCase();
      const show = (items2) => items2.map((i) => `- ${i.title}${i.mark ? ` (${i.mark === "\u2713" ? "ticked" : i.mark})` : ""}${i.disabled ? " (not available now)" : ""}${i.submenu ? " >" : ""}${i.shortcut ? `   ${i.shortcut}` : ""}`).join("\n");
      const bar = (await ask("menu", { pid: a.pid })).items ?? [];
      let items = await system() === "mac" ? bar.slice(1) : bar;
      if (!names.length) return `The menus of ${a.name}:
${show(items) || "(none)"}
Give path to look into one or to pick an entry. Example: path "File > Save".`;
      await toFront(a);
      let entry;
      for (let i = 0; i < names.length; i++) {
        entry = items.find((x) => same(x.title, names[i]));
        const where = i === 0 ? `the menu bar of ${a.name}` : `"${names.slice(0, i).join(" > ")}"`;
        if (!entry) throw new Error(`There is no "${names[i]}" in ${where}. There is:
${show(items) || "(nothing)"}`);
        if (i < names.length - 1 || entry.submenu) {
          if (!entry.submenu) throw new Error(`"${names.slice(0, i + 1).join(" > ")}" is an entry, not a menu: there is nothing below it.`);
          items = (await ask("menu", { pid: a.pid, ref: entry.ref })).items ?? [];
        }
      }
      if (entry.submenu) return `"${names.join(" > ")}" in ${a.name} holds:
${show(items) || "(nothing)"}`;
      if (entry.disabled) throw new Error(`"${names.join(" > ")}" is not available right now (it is greyed out). Something has to be selected or open first.`);
      await find(args, true);
      await ask("authorize", { app: appName(args), access: "action" });
      await glow({ pid: a.pid });
      const r = await ask("press", { ref: entry.ref });
      return `Picked "${names.join(" > ")}" in ${a.name}.${r.unsure ? " The app has not answered yet, which often means a dialog has opened." : ""}`;
    },
    async app_screenshot(args) {
      const size = { edge: Math.round(Math.max(320, Math.min(4e3, Number(o.imageSize) || 1280))), area: 115e4 };
      let r;
      let what;
      let of = {};
      if (typeof args.app === "string" && args.app.trim()) {
        const a = await find(args, false);
        const all = await windowsOf(a);
        const w = pickWindow(all, args.window) ?? all.find((x) => x.main && !x.minimized) ?? all.find((x) => !x.minimized) ?? all[0];
        if (!w) throw new Error(`${a.name} has no window open, so there is nothing to take a picture of. app_open brings it to the front.`);
        const shoot = () => ask("shot", { ...size, pid: a.pid, ref: w.ref });
        try {
          r = await shoot();
        } catch (e) {
          if (!(e instanceof HelperError) || e.code !== "behind") throw e;
          await toFront(a, w.ref);
          r = await shoot();
        }
        what = `${a.name}, window ${windowLine(w)}${r.more ? ", and what is open over it" : ""}`;
        of = { pid: a.pid, app: a.name, ref: w.ref, dx: r.x - (r.wx ?? r.x), dy: r.y - (r.wy ?? r.y) };
      } else {
        r = await ask("shot", { ...size, ...args.screen !== void 0 ? { display: Number(args.screen) } : {} });
        what = `${WHOLE_SCREEN}${r.displays > 1 ? ` ${r.display} of ${r.displays}` : ""}`;
      }
      const bytes = shotBytes(r);
      picture = { width: r.width, height: r.height, x: r.x, y: r.y, w: r.w, h: r.h, dx: 0, dy: 0, ...of };
      const text = `Picture of ${what}: ${r.width} by ${r.height} pixels. For app_click, app_drag and app_scroll, x and y are pixels in this picture, counted from the top left corner (x from 0 to ${r.width - 1}, y from 0 to ${r.height - 1}).`;
      const data = typeof bytes === "string" ? bytes : base64(bytes);
      return [{ type: "text", text }, { type: "image", data, mimeType: data.startsWith("iVBOR") ? "image/png" : "image/jpeg" }];
    },
    async app_click(args) {
      const a = await find(args, true);
      const at = await place(a, args.x, args.y);
      await toFront(a, picture?.ref);
      const there = await landsIn(a, at);
      const count = Math.max(1, Math.min(3, Math.round(Number(args.count) || 1)));
      const right = args.button === "right";
      await glow({ pid: a.pid, ...at });
      await ask("click", { ...at, count, button: right ? "right" : "left", pid: a.pid });
      return `${right ? "Right-clicked" : count === 2 ? "Double-clicked" : count === 3 ? "Triple-clicked" : "Clicked"}${there.role ? ` the ${called(there)}` : ""} at ${Math.round(Number(args.x))}, ${Math.round(Number(args.y))} in ${a.name}. Take a new app_screenshot to see what changed.`;
    },
    async app_drag(args) {
      const a = await find(args, true);
      const from = await place(a, args.x, args.y);
      const to = await place(a, args.to_x, args.to_y, "to_x and to_y");
      await toFront(a, picture?.ref);
      await landsIn(a, from);
      await landsIn(a, to);
      await glow({ pid: a.pid, ...from });
      await ask("drag", { ...from, x2: to.x, y2: to.y, pid: a.pid });
      return `Dragged from ${Math.round(Number(args.x))}, ${Math.round(Number(args.y))} to ${Math.round(Number(args.to_x))}, ${Math.round(Number(args.to_y))} in ${a.name}. Take a new app_screenshot to see what changed.`;
    },
    async app_scroll(args) {
      const a = await find(args, true);
      const at = await place(a, args.x, args.y);
      const lines = Math.max(1, Math.min(100, Math.round(Number(args.amount) || 5)));
      const turn = { up: { dx: 0, dy: lines }, down: { dx: 0, dy: -lines }, left: { dx: lines, dy: 0 }, right: { dx: -lines, dy: 0 } };
      const d = turn[String(args.direction)];
      if (!d) throw new Error("direction is up, down, left or right.");
      await toFront(a, picture?.ref);
      await landsIn(a, at);
      await glow({ pid: a.pid, ...at });
      await ask("scroll", { ...at, ...d, pid: a.pid });
      return `Scrolled ${args.direction} by ${lines} lines in ${a.name}. Take a new app_screenshot to see where you are.`;
    },
    async app_type(args) {
      const a = await find(args, true);
      if (typeof args.text !== "string" || !args.text) throw new Error("Say what to type: text is the text.");
      await toFront(a);
      await glow({ pid: a.pid, ms: Math.max(GLOW_MS, [...args.text].length * 10 + GLOW_MS) });
      await ask("type", { text: args.text, pid: a.pid });
      return `Typed ${[...args.text].length} characters into ${a.name}.`;
    },
    async app_key(args) {
      const parsed = parseKeys(args.keys);
      const on = await system();
      const keys = parsed.map((k) => ({ ...k, mods: modsFor(on, k.mods) }));
      const a = await find(args, true);
      await toFront(a);
      await glow({ pid: a.pid });
      for (const k of keys) await ask("key", { ...k, pid: a.pid });
      return `Pressed ${keys.map((k) => [...k.mods, k.key].join("+")).join(", then ")} in ${a.name}.`;
    }
  };
  return {
    call(name, args) {
      const run = async () => {
        const fn = tools2[name];
        if (!fn || !toolsOffered(o, "darwin").some((t) => t.name === name)) throw new Error(`The tool ${name} is not available.`);
        try {
          await authorize(name, args ?? {});
          return await fn(args ?? {});
        } catch (e) {
          throw await explain(e);
        }
      };
      const next = queue.then(run, run);
      queue = next.catch(() => {
      });
      return next;
    },
    close: stop
  };
}

// src/index.ts
var instructions = `The computer-use extension operates native apps on the owner's real desktop, in the owner's session, through Maestro's helper. Nothing runs in a virtual machine and nothing is recorded.
Start with apps. Read a window with app_snapshot and act on its [ref=...] references (app_press, app_set_text, app_menu); take a new snapshot after anything changes. When the app has no usable outline, look with app_screenshot and act by position (app_click, app_drag, app_scroll) in that last picture. app_type and app_key send keys to the named app only.
Each app needs the owner's approval for this run, and a whole-screen picture needs its own. When the owner refuses, stop and tell them; do not try another way to click or type. Maestro itself is never operated, only looked at.
Calls run one at a time. Screenshots return to you only; they are not saved.`;
var NAMES = toolsFor(PLATFORM).map((t) => t.name);
var configuration = {
  title: "Computer use",
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      images: { type: "boolean", title: "Screenshots and positions", description: "Offer app_screenshot, app_click, app_drag and app_scroll. Turn off for a model that cannot see pictures." },
      imageSize: { type: "integer", minimum: 320, maximum: 4e3, title: "Screenshot size", description: "Longer side of a screenshot in pixels (at most 1.15 megapixels)." },
      block: { type: "array", uniqueItems: true, items: { type: "string", enum: NAMES }, title: "Blocked tools", description: "Tools the agent may not use." }
    }
  },
  defaults: { images: true, imageSize: 1280, block: [] }
};
function optionsOf(value) {
  const v = value ?? {};
  const size = Number(v.imageSize);
  return {
    images: v.images !== false,
    imageSize: Number.isFinite(size) ? Math.round(Math.max(320, Math.min(4e3, size))) : 1280,
    block: Array.isArray(v.block) ? v.block.filter((n) => typeof n === "string" && NAMES.includes(n)) : []
  };
}
var runs = /* @__PURE__ */ new Map();
var MAX_RUNS = 16;
function session(extension, options) {
  const key = `${extension.task.id}:${extension.extensionId}:${extension.task.runId ?? ""}`;
  let run = runs.get(key);
  if (!run) {
    const made = { host: extension, options: { ...options }, tools: void 0 };
    made.tools = computer(made.options, { request: (command, args) => made.host.desktop.request({ command, args }) });
    run = made;
    runs.set(key, run);
    for (const old of runs.keys()) if (runs.size > MAX_RUNS && old !== key) runs.delete(old);
  }
  run.host = extension;
  Object.assign(run.options, options);
  return run;
}
function toResult(result) {
  if (typeof result === "string") return { resultType: "success", textResultForLlm: result };
  const text = result.filter((c) => c.type === "text").map((c) => c.text).join("\n");
  const images = result.filter((c) => c.type === "image");
  return { resultType: "success", textResultForLlm: text, binaryResultsForLlm: images.map((i) => ({ type: "image", data: i.data, mimeType: i.mimeType, description: "Screenshot" })) };
}
var LOOKS = [...APP_LOOK, "app_menu"];
var tools = toolsFor(PLATFORM).map((t) => ({
  name: t.name,
  description: t.description,
  permission: LOOKS.includes(t.name) ? "read" : "write",
  readOnly: LOOKS.includes(t.name),
  parameters: { ...t.inputSchema, additionalProperties: false },
  async execute(input, host) {
    if (!host.extension) throw new Error("Computer use is available only to a task worker with desktop access.");
    host.signal.throwIfAborted();
    const options = optionsOf(await host.extension.configuration.get());
    if (!enabled(t.name, options)) throw new Error(`The owner has turned off ${t.name} in the Computer use settings.`);
    return toResult(await session(host.extension, options).tools.call(t.name, input));
  }
}));
function enabled(name, options) {
  return !options.block?.includes(name) && (options.images !== false || !PICTURE_TOOLS.includes(name));
}
var runtime = {
  rpc: {},
  toolEnabled: (name, configuration2) => enabled(name, optionsOf(configuration2))
};
export {
  configuration,
  instructions,
  runtime,
  tools
};
