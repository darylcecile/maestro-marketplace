/**
 * In-page library. It is serialized with String(pageLib) and evaluated by the host in an
 * isolated world, so it must stay self-contained: no references to module scope or imports.
 */
export function pageLib() {
  const STABLE_ATTRIBUTES = ['data-testid', 'data-test', 'name', 'aria-label']
  const PICK_ATTRIBUTES = ['id', 'class', 'name', 'type', 'href', 'role', 'aria-label', 'placeholder', 'data-testid']
  const CONTROLS = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[contenteditable=""],[contenteditable=true],[tabindex]:not([tabindex="-1"]),[role]:not([role=none]):not([role=presentation]):not([role=generic])'
  const CONTAINERS = 'main,nav,header,footer,aside,form,dialog,table'
  const LANDMARKS = `h1,h2,h3,h4,h5,h6,img[alt],${CONTAINERS}`
  const NOT_TEXT = 'script,style,noscript,template,option'
  const CLICKABLE = 'a[href],button,summary,[role=button],[role=link],[role=menuitem],[role=tab],[role=option]'
  const IMPLICIT_ROLES: Record<string, string> = {
    button: 'button', summary: 'button', select: 'combobox', textarea: 'textbox', img: 'img', option: 'option',
    h1: 'heading', h2: 'heading', h3: 'heading', h4: 'heading', h5: 'heading', h6: 'heading',
    nav: 'navigation', main: 'main', form: 'form', dialog: 'dialog', table: 'table', ul: 'list', ol: 'list', li: 'listitem',
    header: 'banner', footer: 'contentinfo', aside: 'complementary', p: 'paragraph',
  }
  const INPUT_ROLES: Record<string, string> = {
    checkbox: 'checkbox', radio: 'radio', button: 'button', submit: 'button', reset: 'button', image: 'button',
    range: 'slider', number: 'spinbutton', search: 'searchbox',
  }
  const MAX_ELEMENTS = 150

  const clip = (value: string | null | undefined, max: number) => {
    const text = (value ?? '').replace(/\s+/g, ' ').trim()
    return text.length > max ? `${text.slice(0, max - 1)}…` : text
  }
  const round = (rect: DOMRect | { x: number; y: number; width: number; height: number }) =>
    ({ x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) })
  const tagOf = (el: Element) => el.localName

  function isUnique(selector: string, el: Element) {
    try {
      const found = document.querySelectorAll(selector)
      return found.length === 1 && found[0] === el
    } catch {
      return false
    }
  }

  function ownSelector(el: Element) {
    const tag = CSS.escape(tagOf(el))
    if (el.id && isUnique(`#${CSS.escape(el.id)}`, el)) return `#${CSS.escape(el.id)}`
    for (const attribute of STABLE_ATTRIBUTES) {
      const value = el.getAttribute(attribute)
      const selector = `${tag}[${attribute}="${CSS.escape(value ?? '')}"]`
      if (value && isUnique(selector, el)) return selector
    }
    return isUnique(tag, el) ? tag : null
  }

  function pathStep(el: Element) {
    const tag = tagOf(el)
    const siblings = el.parentElement ? [...el.parentElement.children].filter(child => tagOf(child) === tag) : [el]
    return siblings.length > 1 ? `${CSS.escape(tag)}:nth-of-type(${siblings.indexOf(el) + 1})` : CSS.escape(tag)
  }

  function locatorOf(el: Element) {
    const path: string[] = []
    for (let node: Element | null = el; node; node = node.parentElement) {
      const own = ownSelector(node)
      if (own) return [own, ...path].join(' > ')
      path.unshift(pathStep(node))
    }
    return path.join(' > ')
  }

  function find(locator: string) {
    let el: Element | null
    try {
      el = document.querySelector(locator)
    } catch {
      throw new Error(`Invalid locator: ${locator}`)
    }
    if (!el) throw new Error(`No element matches locator: ${locator}. Take a new snapshot.`)
    return el
  }

  function roleOf(el: Element) {
    const explicit = el.getAttribute('role')?.trim().split(/\s+/)[0]
    if (explicit) return explicit
    const tag = tagOf(el)
    if (tag === 'a') return el.hasAttribute('href') ? 'link' : ''
    if (tag === 'input') return INPUT_ROLES[(el as HTMLInputElement).type] ?? 'textbox'
    return IMPLICIT_ROLES[tag] ?? ''
  }

  function nameOf(el: Element) {
    const ids = el.getAttribute('aria-labelledby')?.split(/\s+/) ?? []
    const labelledBy = ids.map(id => document.getElementById(id)?.textContent ?? '').join(' ')
    const labels = [...((el as HTMLInputElement).labels ?? [])].map(label => label.innerText).join(' ')
    const buttonValue = /^(submit|reset|button)$/.test((el as HTMLInputElement).type) ? (el as HTMLInputElement).value : ''
    const candidates = [el.getAttribute('aria-label'), labelledBy, labels, el.getAttribute('alt'), el.getAttribute('title'),
      el.getAttribute('placeholder'), buttonValue, el.matches(CONTAINERS) ? '' : (el as HTMLElement).innerText]
    return clip(candidates.find(candidate => candidate?.trim()), 80)
  }

  function isVisible(el: Element) {
    const rect = el.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return false
    return el.checkVisibility?.({ visibilityProperty: true }) ?? true
  }

  function inViewport(rect: DOMRect) {
    return rect.bottom > 0 && rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth
  }

  const hasOwnText = (el: Element) => [...el.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())

  // A text block owns text directly, unlike inline children that continue their parent's text.
  const isTextBlock = (el: Element) =>
    hasOwnText(el) && !(el.parentElement && hasOwnText(el.parentElement)) && !el.matches(NOT_TEXT) && !el.closest(CLICKABLE)

  const isListed = (el: Element) => el.matches(CONTROLS) || el.matches(LANDMARKS) || isTextBlock(el)

  function stateOf(el: Element) {
    const field = el as HTMLInputElement
    const state: Record<string, unknown> = {}
    if (/^(input|textarea|select)$/.test(tagOf(el)) && !/^(checkbox|radio|submit|reset|button|image)$/.test(field.type)) {
      state.value = field.type === 'password' && field.value ? '••••' : clip(field.value, 80)
    }
    if (/^(checkbox|radio)$/.test(field.type)) state.checked = field.checked
    if (field.disabled) state.disabled = true
    return state
  }

  function describe(el: Element) {
    const { x, y, width, height } = round(el.getBoundingClientRect())
    const name = nameOf(el)
    return { locator: locatorOf(el), role: roleOf(el) || tagOf(el), ...(name && { name }), ...stateOf(el), rect: [x, y, width, height] }
  }

  function snapshot() {
    const root = document.body ?? document.documentElement
    const candidates = [...root.querySelectorAll('*')].filter(el => isListed(el) && isVisible(el))
    const onScreen = candidates.filter(el => inViewport(el.getBoundingClientRect()))
    const scroller = document.scrollingElement ?? document.documentElement
    return {
      url: location.href,
      title: document.title,
      viewport: { width: innerWidth, height: innerHeight },
      scroll: { x: Math.round(scrollX), y: Math.round(scrollY), maxY: Math.max(0, scroller.scrollHeight - innerHeight) },
      elements: onScreen.slice(0, MAX_ELEMENTS).map(describe),
      omitted: Math.max(0, onScreen.length - MAX_ELEMENTS),
      offscreen: candidates.length - onScreen.length,
      focused: document.activeElement && document.activeElement !== document.body ? locatorOf(document.activeElement) : null,
    }
  }

  function visibleRect(locator: string) {
    const el = find(locator)
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
    if (!isVisible(el)) throw new Error(`Element is not visible: ${locator}`)
    const rect = el.getBoundingClientRect()
    const x = Math.max(0, rect.left), y = Math.max(0, rect.top)
    const width = Math.min(innerWidth, rect.right) - x, height = Math.min(innerHeight, rect.bottom) - y
    if (width <= 0 || height <= 0) throw new Error(`Element is outside the viewport: ${locator}`)
    return { el, rect: round({ x, y, width, height }) }
  }

  function point(locator: string) {
    const { el, rect } = visibleRect(locator)
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2
    const hit = document.elementFromPoint(x, y)
    if (hit && !el.contains(hit)) throw new Error(`Element ${locator} is covered by ${locatorOf(hit)}`)
    return { x, y }
  }

  function selectContents(locator: string) {
    const el = find(locator) as HTMLInputElement
    if (typeof el.select === 'function') el.select()
    else getSelection()?.selectAllChildren(el)
    return true
  }

  function pickedElement(el: Element) {
    const attributes: Record<string, string> = {}
    for (const name of PICK_ATTRIBUTES) {
      const value = el.getAttribute(name)
      if (value) attributes[name] = clip(value, 200)
    }
    const role = roleOf(el), name = nameOf(el), text = clip((el as HTMLElement).innerText, 200)
    return {
      kind: 'element', rect: round(el.getBoundingClientRect()), locator: locatorOf(el), tag: tagOf(el),
      ...(role && { role }), ...(name && { name }), ...(text && text !== name && { text }),
      ...(Object.keys(attributes).length && { attributes }),
    }
  }

  function pick() {
    (globalThis as any).__maestroPickCancel?.()
    return new Promise(resolve => {
      const box = document.createElement('div')
      box.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;display:none;border:2px solid #2f81f7;background:rgba(47,129,247,.15);border-radius:2px'
      const cursor = document.createElement('style')
      cursor.textContent = '*{cursor:crosshair!important;user-select:none!important}'
      document.documentElement.append(box, cursor)
      let start: { x: number; y: number } | null = null, area: DOMRect | null = null, done = false

      const show = (rect: { x: number; y: number; width: number; height: number } | null) => {
        box.style.display = rect ? 'block' : 'none'
        if (rect) Object.assign(box.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` })
      }
      const block = (event: Event) => { event.preventDefault(); event.stopImmediatePropagation() }
      const dragRect = (event: PointerEvent) => {
        const width = Math.abs(event.clientX - start!.x), height = Math.abs(event.clientY - start!.y)
        return width > 4 || height > 4 ? new DOMRect(Math.min(event.clientX, start!.x), Math.min(event.clientY, start!.y), width, height) : null
      }
      const selectionAt = (event: PointerEvent) => {
        if (area) return { kind: 'area', rect: round(area) }
        const el = document.elementFromPoint(event.clientX, event.clientY)
        return el ? pickedElement(el) : null
      }

      const handlers: Record<string, (event: any) => void> = {
        pointermove(event: PointerEvent) {
          block(event)
          if (start) area = dragRect(event) ?? area
          show(area ?? (start ? null : document.elementFromPoint(event.clientX, event.clientY)?.getBoundingClientRect() ?? null))
        },
        pointerdown(event: PointerEvent) {
          block(event)
          if (event.button === 0) start = { x: event.clientX, y: event.clientY }
        },
        pointerup(event: PointerEvent) {
          block(event)
          if (start) finish(selectionAt(event))
        },
        keydown(event: KeyboardEvent) {
          block(event)
          if (event.key === 'Escape') finish(null)
        },
      }
      const blocked = ['mousedown', 'mouseup', 'mousemove', 'click', 'dblclick', 'auxclick', 'contextmenu', 'dragstart', 'selectstart', 'keyup', 'keypress']
      const listen = (add: boolean) => {
        const toggle = (type: string, handler: (event: any) => void) =>
          add ? window.addEventListener(type, handler, true) : window.removeEventListener(type, handler, true)
        for (const [type, handler] of Object.entries(handlers)) toggle(type, handler)
        for (const type of blocked) toggle(type, block)
      }

      function finish(result: unknown) {
        if (done) return
        done = true
        box.remove()
        cursor.remove()
        delete (globalThis as any).__maestroPickCancel
        // The click that follows pointerup is still in flight; keep blocking it for one task.
        setTimeout(() => { listen(false); resolve(result) }, 0)
      }

      ;(globalThis as any).__maestroPickCancel = () => finish(null)
      listen(true)
    })
  }

  const guard = <A, R>(fn: (arg: A) => R) => (arg: A) => {
    try {
      return fn(arg)
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) }
    }
  }

  return { snapshot: guard(snapshot), point: guard(point), rect: guard((locator: string) => visibleRect(locator).rect), select: guard(selectContents), pick }
}

export type PageMethod = 'snapshot' | 'point' | 'rect' | 'select'

const library = String(pageLib)

export const pageSource = (method: PageMethod) => `(arg) => (${library})().${method}(arg)`

export const pickerSource = `() => (${library})().pick()`
