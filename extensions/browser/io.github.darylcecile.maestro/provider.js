// src/page.ts
function pageLib() {
  const STABLE_ATTRIBUTES = ["data-testid", "data-test", "name", "aria-label"];
  const PICK_ATTRIBUTES = ["id", "class", "name", "type", "href", "role", "aria-label", "placeholder", "data-testid"];
  const CONTROLS = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[contenteditable=""],[contenteditable=true],[tabindex]:not([tabindex="-1"]),[role]:not([role=none]):not([role=presentation]):not([role=generic])';
  const CONTAINERS = "main,nav,header,footer,aside,form,dialog,table";
  const LANDMARKS = `h1,h2,h3,h4,h5,h6,img[alt],${CONTAINERS}`;
  const NOT_TEXT = "script,style,noscript,template,option";
  const CLICKABLE = "a[href],button,summary,[role=button],[role=link],[role=menuitem],[role=tab],[role=option]";
  const IMPLICIT_ROLES = {
    button: "button",
    summary: "button",
    select: "combobox",
    textarea: "textbox",
    img: "img",
    option: "option",
    h1: "heading",
    h2: "heading",
    h3: "heading",
    h4: "heading",
    h5: "heading",
    h6: "heading",
    nav: "navigation",
    main: "main",
    form: "form",
    dialog: "dialog",
    table: "table",
    ul: "list",
    ol: "list",
    li: "listitem",
    header: "banner",
    footer: "contentinfo",
    aside: "complementary",
    p: "paragraph"
  };
  const INPUT_ROLES = {
    checkbox: "checkbox",
    radio: "radio",
    button: "button",
    submit: "button",
    reset: "button",
    image: "button",
    range: "slider",
    number: "spinbutton",
    search: "searchbox"
  };
  const MAX_ELEMENTS = 150;
  const clip = (value, max) => {
    const text = (value ?? "").replace(/\s+/g, " ").trim();
    return text.length > max ? `${text.slice(0, max - 1)}\u2026` : text;
  };
  const round = (rect) => ({ x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) });
  const tagOf = (el) => el.localName;
  function isUnique(selector, el) {
    try {
      const found = document.querySelectorAll(selector);
      return found.length === 1 && found[0] === el;
    } catch {
      return false;
    }
  }
  function ownSelector(el) {
    const tag = CSS.escape(tagOf(el));
    if (el.id && isUnique(`#${CSS.escape(el.id)}`, el)) return `#${CSS.escape(el.id)}`;
    for (const attribute of STABLE_ATTRIBUTES) {
      const value = el.getAttribute(attribute);
      const selector = `${tag}[${attribute}="${CSS.escape(value ?? "")}"]`;
      if (value && isUnique(selector, el)) return selector;
    }
    return isUnique(tag, el) ? tag : null;
  }
  function pathStep(el) {
    const tag = tagOf(el);
    const siblings = el.parentElement ? [...el.parentElement.children].filter((child) => tagOf(child) === tag) : [el];
    return siblings.length > 1 ? `${CSS.escape(tag)}:nth-of-type(${siblings.indexOf(el) + 1})` : CSS.escape(tag);
  }
  function locatorOf(el) {
    const path = [];
    for (let node = el; node; node = node.parentElement) {
      const own = ownSelector(node);
      if (own) return [own, ...path].join(" > ");
      path.unshift(pathStep(node));
    }
    return path.join(" > ");
  }
  function find(locator) {
    let el;
    try {
      el = document.querySelector(locator);
    } catch {
      throw new Error(`Invalid locator: ${locator}`);
    }
    if (!el) throw new Error(`No element matches locator: ${locator}. Take a new snapshot.`);
    return el;
  }
  function roleOf(el) {
    const explicit = el.getAttribute("role")?.trim().split(/\s+/)[0];
    if (explicit) return explicit;
    const tag = tagOf(el);
    if (tag === "a") return el.hasAttribute("href") ? "link" : "";
    if (tag === "input") return INPUT_ROLES[el.type] ?? "textbox";
    return IMPLICIT_ROLES[tag] ?? "";
  }
  function nameOf(el) {
    const ids = el.getAttribute("aria-labelledby")?.split(/\s+/) ?? [];
    const labelledBy = ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
    const labels = [...el.labels ?? []].map((label) => label.innerText).join(" ");
    const buttonValue = /^(submit|reset|button)$/.test(el.type) ? el.value : "";
    const candidates = [
      el.getAttribute("aria-label"),
      labelledBy,
      labels,
      el.getAttribute("alt"),
      el.getAttribute("title"),
      el.getAttribute("placeholder"),
      buttonValue,
      el.matches(CONTAINERS) ? "" : el.innerText
    ];
    return clip(candidates.find((candidate) => candidate?.trim()), 80);
  }
  function isVisible(el) {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    return el.checkVisibility?.({ visibilityProperty: true }) ?? true;
  }
  function inViewport(rect) {
    return rect.bottom > 0 && rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth;
  }
  const hasOwnText = (el) => [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
  const isTextBlock = (el) => hasOwnText(el) && !(el.parentElement && hasOwnText(el.parentElement)) && !el.matches(NOT_TEXT) && !el.closest(CLICKABLE);
  const isListed = (el) => el.matches(CONTROLS) || el.matches(LANDMARKS) || isTextBlock(el);
  function stateOf(el) {
    const field = el;
    const state = {};
    if (/^(input|textarea|select)$/.test(tagOf(el)) && !/^(checkbox|radio|submit|reset|button|image)$/.test(field.type)) {
      state.value = field.type === "password" && field.value ? "\u2022\u2022\u2022\u2022" : clip(field.value, 80);
    }
    if (/^(checkbox|radio)$/.test(field.type)) state.checked = field.checked;
    if (field.disabled) state.disabled = true;
    return state;
  }
  function describe(el) {
    const { x, y, width, height } = round(el.getBoundingClientRect());
    const name = nameOf(el);
    return { locator: locatorOf(el), role: roleOf(el) || tagOf(el), ...name && { name }, ...stateOf(el), rect: [x, y, width, height] };
  }
  function snapshot() {
    const root = document.body ?? document.documentElement;
    const candidates = [...root.querySelectorAll("*")].filter((el) => isListed(el) && isVisible(el));
    const onScreen = candidates.filter((el) => inViewport(el.getBoundingClientRect()));
    const scroller = document.scrollingElement ?? document.documentElement;
    return {
      url: location.href,
      title: document.title,
      viewport: { width: innerWidth, height: innerHeight },
      scroll: { x: Math.round(scrollX), y: Math.round(scrollY), maxY: Math.max(0, scroller.scrollHeight - innerHeight) },
      elements: onScreen.slice(0, MAX_ELEMENTS).map(describe),
      omitted: Math.max(0, onScreen.length - MAX_ELEMENTS),
      offscreen: candidates.length - onScreen.length,
      focused: document.activeElement && document.activeElement !== document.body ? locatorOf(document.activeElement) : null
    };
  }
  function visibleRect(locator) {
    const el = find(locator);
    el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    if (!isVisible(el)) throw new Error(`Element is not visible: ${locator}`);
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, rect.left), y = Math.max(0, rect.top);
    const width = Math.min(innerWidth, rect.right) - x, height = Math.min(innerHeight, rect.bottom) - y;
    if (width <= 0 || height <= 0) throw new Error(`Element is outside the viewport: ${locator}`);
    return { el, rect: round({ x, y, width, height }) };
  }
  function point(locator) {
    const { el, rect } = visibleRect(locator);
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    if (hit && !el.contains(hit)) throw new Error(`Element ${locator} is covered by ${locatorOf(hit)}`);
    return { x, y };
  }
  function selectContents(locator) {
    const el = find(locator);
    if (typeof el.select === "function") el.select();
    else getSelection()?.selectAllChildren(el);
    return true;
  }
  function pickedElement(el) {
    const attributes = {};
    for (const name2 of PICK_ATTRIBUTES) {
      const value = el.getAttribute(name2);
      if (value) attributes[name2] = clip(value, 200);
    }
    const role = roleOf(el), name = nameOf(el), text = clip(el.innerText, 200);
    return {
      kind: "element",
      rect: round(el.getBoundingClientRect()),
      locator: locatorOf(el),
      tag: tagOf(el),
      ...role && { role },
      ...name && { name },
      ...text && text !== name && { text },
      ...Object.keys(attributes).length && { attributes }
    };
  }
  function pick() {
    globalThis.__maestroPickCancel?.();
    return new Promise((resolve) => {
      const box = document.createElement("div");
      box.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;display:none;border:2px solid #2f81f7;background:rgba(47,129,247,.15);border-radius:2px";
      const cursor = document.createElement("style");
      cursor.textContent = "*{cursor:crosshair!important;user-select:none!important}";
      document.documentElement.append(box, cursor);
      let start = null, area = null, done = false;
      const show = (rect) => {
        box.style.display = rect ? "block" : "none";
        if (rect) Object.assign(box.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` });
      };
      const block = (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      const dragRect = (event) => {
        const width = Math.abs(event.clientX - start.x), height = Math.abs(event.clientY - start.y);
        return width > 4 || height > 4 ? new DOMRect(Math.min(event.clientX, start.x), Math.min(event.clientY, start.y), width, height) : null;
      };
      const selectionAt = (event) => {
        if (area) return { kind: "area", rect: round(area) };
        const el = document.elementFromPoint(event.clientX, event.clientY);
        return el ? pickedElement(el) : null;
      };
      const handlers = {
        pointermove(event) {
          block(event);
          if (start) area = dragRect(event) ?? area;
          show(area ?? (start ? null : document.elementFromPoint(event.clientX, event.clientY)?.getBoundingClientRect() ?? null));
        },
        pointerdown(event) {
          block(event);
          if (event.button === 0) start = { x: event.clientX, y: event.clientY };
        },
        pointerup(event) {
          block(event);
          if (start) finish(selectionAt(event));
        },
        keydown(event) {
          block(event);
          if (event.key === "Escape") finish(null);
        }
      };
      const blocked = ["mousedown", "mouseup", "mousemove", "click", "dblclick", "auxclick", "contextmenu", "dragstart", "selectstart", "keyup", "keypress"];
      const listen = (add) => {
        const toggle = (type2, handler) => add ? window.addEventListener(type2, handler, true) : window.removeEventListener(type2, handler, true);
        for (const [type2, handler] of Object.entries(handlers)) toggle(type2, handler);
        for (const type2 of blocked) toggle(type2, block);
      };
      function finish(result) {
        if (done) return;
        done = true;
        box.remove();
        cursor.remove();
        delete globalThis.__maestroPickCancel;
        setTimeout(() => {
          listen(false);
          resolve(result);
        }, 0);
      }
      ;
      globalThis.__maestroPickCancel = () => finish(null);
      listen(true);
    });
  }
  const guard = (fn) => (arg) => {
    try {
      return fn(arg);
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  };
  return { snapshot: guard(snapshot), point: guard(point), rect: guard((locator) => visibleRect(locator).rect), select: guard(selectContents), pick };
}
var library = String(pageLib);
var pageSource = (method) => `(arg) => (${library})().${method}(arg)`;
var pickerSource = `() => (${library})().pick()`;

// src/index.ts
var instructions = `This task's embedded browser is where the user reviews your work and gives feedback. It is not a harness for your own testing or QA.
Use browser_open to show the user what they should review, such as the page you changed.
When the user picks an element or area, it arrives as a chat attachment with a screenshot and a label containing its locator. Use browser_snapshot or browser_screenshot with that locator to see what they are referring to.
You can fully control the browser when the user asks you to act in it, for example to demonstrate something, or to bring a page to the state they need to see. Do not use it on your own initiative to test your work. Act on locators from a snapshot or pick rather than inventing selectors. Only http:, https: and about:blank URLs can be opened; navigation failures are in the state's error field.`;
var MODIFIERS = ["shift", "control", "alt", "meta"];
var KEY_ALIASES = { ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", " ": "Space", Esc: "Escape", Return: "Enter" };
var schema = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
var locatorParam = { type: "string", minLength: 1, description: "Locator from browser_snapshot or a user pick." };
var coordinate = { type: "number", minimum: 0, description: "CSS pixels from the viewport top-left." };
var surface = (host) => host.surface("browser");
async function inPage(host, method, arg) {
  const result = await surface(host).evaluate(pageSource(method), arg);
  if (result && typeof result === "object" && "error" in result) throw new Error(String(result.error));
  return result;
}
async function viewportCenter(host) {
  const { viewport } = await surface(host).state();
  return { x: Math.round(viewport.width / 2), y: Math.round(viewport.height / 2) };
}
async function target(host, input) {
  if (input.locator) return inPage(host, "point", input.locator);
  if (typeof input.x === "number" && typeof input.y === "number") return { x: input.x, y: input.y };
  throw new Error("Provide a locator, or both x and y.");
}
async function click(host, { x, y }) {
  await surface(host).input([
    { type: "mouseMove", x, y },
    { type: "mouseDown", x, y, button: "left", clickCount: 1 },
    { type: "mouseUp", x, y, button: "left", clickCount: 1 }
  ]);
}
function keyEvents(key, modifiers = []) {
  if (!key) throw new Error("key must not be empty.");
  const keyCode = KEY_ALIASES[key] ?? key;
  const text = keyCode === "Enter" ? "\r" : [...key].length === 1 ? key : null;
  const printable = text !== null && modifiers.every((modifier) => modifier === "shift");
  return [
    { type: "keyDown", keyCode, modifiers },
    ...printable ? [{ type: "char", keyCode: text, modifiers }] : [],
    { type: "keyUp", keyCode, modifiers }
  ];
}
async function navigate(host, input) {
  const web = surface(host);
  if (input.url && input.action) throw new Error("Provide either url or action, not both.");
  if (input.url) return web.navigate(input.url);
  if (input.action === "back") return web.back();
  if (input.action === "forward") return web.forward();
  if (input.action === "reload") return web.reload();
  throw new Error("Provide a url or an action.");
}
async function type(host, input) {
  if (input.locator) await click(host, await target(host, input));
  if (input.locator && input.clear) await inPage(host, "select", input.locator);
  if (input.text) await surface(host).insertText(input.text);
  if (input.submit) await surface(host).input(keyEvents("Enter"));
  return surface(host).state();
}
async function scroll(host, input) {
  const { x, y } = input.locator ? await inPage(host, "point", input.locator) : await viewportCenter(host);
  await surface(host).input([{ type: "mouseWheel", x, y, deltaX: -(input.deltaX ?? 0), deltaY: -(input.deltaY ?? 0) }]);
  return surface(host).state();
}
async function screenshot(host, input) {
  const rect = input.locator ? await inPage(host, "rect", input.locator) : void 0;
  const image = await surface(host).capture(rect);
  const { url, title } = await surface(host).state();
  return {
    textResultForLlm: `Screenshot of ${input.locator ?? "the viewport"} on ${title ? `"${title}" ` : ""}${url}`,
    resultType: "success",
    binaryResultsForLlm: [image]
  };
}
var tools = [
  {
    name: "browser_open",
    permission: "network",
    readOnly: true,
    description: "Show the user this task's browser for review, optionally loading an http(s) URL. Returns the browser state.",
    parameters: schema({ url: { type: "string", minLength: 1 } }),
    execute: ({ url }, host) => surface(host).open(url)
  },
  {
    name: "browser_navigate",
    permission: "network",
    readOnly: true,
    description: "Load an http(s) URL, or go back, forward or reload. Resolves when loading finishes; failures are in state.error.",
    parameters: schema({ url: { type: "string", minLength: 1 }, action: { type: "string", enum: ["back", "forward", "reload"] } }),
    execute: (input, host) => navigate(host, input)
  },
  {
    name: "browser_snapshot",
    permission: "network",
    readOnly: true,
    description: "List visible interactive, landmark and text elements in the viewport with locator, role, accessible name, value/state and rect [x, y, width, height]. Also returns URL, title, viewport, scroll position and the focused element.",
    parameters: schema({}),
    execute: (_input, host) => inPage(host, "snapshot")
  },
  {
    name: "browser_click",
    permission: "network",
    readOnly: true,
    description: "Left-click the center of an element (scrolled into view first), or viewport coordinates x/y. Fails if the element is hidden or covered.",
    parameters: schema({ locator: locatorParam, x: coordinate, y: coordinate }),
    async execute(input, host) {
      await click(host, await target(host, input));
      return surface(host).state();
    }
  },
  {
    name: "browser_type",
    permission: "network",
    readOnly: true,
    description: "Insert text into the focused element, or click locator first. clear replaces the existing content; submit presses Enter afterwards.",
    parameters: schema({ text: { type: "string" }, locator: locatorParam, clear: { type: "boolean" }, submit: { type: "boolean" } }, ["text"]),
    execute: (input, host) => type(host, input)
  },
  {
    name: "browser_press",
    permission: "network",
    readOnly: true,
    description: "Press one key on the focused element, e.g. Enter, Tab, Escape, Backspace, ArrowDown, PageDown or a single character, with optional modifiers.",
    parameters: schema({ key: { type: "string", minLength: 1 }, modifiers: { type: "array", items: { type: "string", enum: MODIFIERS }, uniqueItems: true } }, ["key"]),
    async execute({ key, modifiers }, host) {
      await surface(host).input(keyEvents(key, modifiers));
      return surface(host).state();
    }
  },
  {
    name: "browser_scroll",
    permission: "network",
    readOnly: true,
    description: "Scroll with the mouse wheel at an element (to scroll inside it) or the viewport center. Positive deltaY scrolls down, positive deltaX scrolls right, in CSS pixels.",
    parameters: schema({ deltaY: { type: "number" }, deltaX: { type: "number" }, locator: locatorParam }),
    execute: (input, host) => scroll(host, input)
  },
  {
    name: "browser_screenshot",
    permission: "network",
    readOnly: true,
    description: "Capture a PNG of the viewport, or of one element scrolled into view.",
    parameters: schema({ locator: locatorParam }),
    execute: (input, host) => screenshot(host, input)
  }
];
function pageLabel(url) {
  try {
    const parsed = new URL(url);
    if (!parsed.host) return url;
    return parsed.host + (parsed.pathname === "/" ? "" : parsed.pathname);
  } catch {
    return url;
  }
}
function subject(selection) {
  if (selection.kind === "area") {
    const { x, y, width, height } = selection.rect;
    return `area ${Math.round(width)}x${Math.round(height)} at (${Math.round(x)}, ${Math.round(y)})`;
  }
  const name = selection.name?.replace(/"/g, "'");
  return [selection.role || selection.tag, name && `"${name}"`, `(${selection.locator})`].filter(Boolean).join(" ");
}
function describePick(selection, page) {
  const where = pageLabel(page.url);
  return `${subject(selection)}${where ? ` on ${where}` : ""}`.replace(/\s+/g, " ").trim();
}
var surfaces = {
  browser: { picker: pickerSource, describePick }
};
var runtime = {
  rpc: {},
  ui: {
    render: () => ({ version: 1, root: "browser", elements: { browser: { type: "WebView", props: { resourceId: "browser" } } } })
  }
};
export {
  instructions,
  runtime,
  surfaces,
  tools
};
