// @ts-check
/**
 * Mawid scheduler: the public types (Phase 6).
 *
 * JSDoc typedefs only, no code: `npm run build` turns them into `types/types.d.ts`, re-exported
 * from `types/index.d.ts`, so TypeScript and editors see the contract (decision D12: the source
 * stays JavaScript). The contract tests (tests/contract/) check these names against the runtime.
 *
 * @module mawid/types
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */

// ---------- values ----------
/**
 * A host id: a string, or a number such as a database row id (kept as given).
 * @typedef {string|number} Id
 */
/**
 * A date or time: a `Date`, epoch milliseconds, or a wall string `'YYYY-MM-DD'` /
 * `'YYYY-MM-DDTHH:mm'` (clinic time, no time zone). Mawid returns wall strings.
 * @typedef {string|number|Date} DateInput
 */
/** @typedef {'day'|'workweek'|'week'} ViewName */
/** @typedef {'single'|'multi'} ModeName */
/** @typedef {'none'|'loading'|'loaded'|'failed'} DayState */

// ---------- data ----------
/**
 * An appointment. `start_date`, `end_date`, `text` and `resource_id` (dhtmlx names) are accepted
 * on input and mapped. Other fields are kept on the event as they are; `data` holds an object of the host's own.
 * @typedef {Object} MawidEvent
 * @property {Id} id
 * @property {Id} resourceId
 * @property {string} start           wall string
 * @property {string} end             wall string (exclusive)
 * @property {string} [title]
 * @property {string} [status]        e.g. 'scheduled', 'arrived', 'noshow', 'referral'
 * @property {string} [ref]           a reference shown and read out after its label (e.g. a medical record number); without one, neither shows
 * @property {string} [exam]          a second line (e.g. a radiology exam)
 * @property {boolean} [readonly]
 * @property {boolean} [movable]      false: can't be dragged to another time
 * @property {Record<string, any>} [data]
 */
/**
 * Clinic hours, blocks and highlights for one resource.
 * @typedef {Object} Timespan
 * @property {Id} resourceId
 * @property {string} start
 * @property {string} end
 * @property {'available'|'blocked'|'highlight'} [kind]   default 'available'
 * @property {string} [type]          host type, e.g. an appointment type
 * @property {string} [label]
 * @property {string|{r: number, g: number, b: number}} [color]
 * @property {number} [capacity]      places per slot
 */
/**
 * A resource (clinic, room, device).
 * @typedef {Object} Resource
 * @property {Id} id
 * @property {string} [name]
 * @property {string[]} [groups]      group ids
 * @property {string|{r: number, g: number, b: number}} [color]
 * @property {number} [slotMinutes]   slot length; default the `timeStep` option
 * @property {{ perSlot?: number, overbookPerDay?: number, allowOverbook?: boolean }} [capacity]   default 1 per slot, no overbooks; overbookPerDay Infinity = no daily limit (count shown alone)
 * @property {boolean} [readOnly]
 */
/** @typedef {{ id: string, name: string }} ResourceGroup */

// ---------- provider ----------
/**
 * @typedef {Object} ProviderQuery
 * @property {Id[]} resourceIds
 * @property {string} from            wall string, inclusive
 * @property {string} to              wall string, exclusive
 * @property {AbortSignal} signal     aborted when the days leave the screen, at the time limit, or on destroy()
 */
/**
 * @typedef {Object} Change
 * @property {'create'|'move'|'resize'|'update'|'remove'} type
 * @property {MawidEvent|null} event      the new version (null for remove)
 * @property {MawidEvent|null} previous   the old version (null for create)
 */
/**
 * The host's data source. Throw (or reject) to refuse a change: Mawid puts it back. Give the
 * error a `userMessage` for the clerk; `message` is never shown.
 * @typedef {Object} Provider
 * @property {(q: ProviderQuery) => Promise<Array<Partial<MawidEvent>>>} events
 * @property {(q: ProviderQuery) => Promise<Timespan[]>} [timespans]
 * @property {(change: Change) => Promise<Partial<MawidEvent>|void>} [save]   the saved version wins (a new id replaces the temporary one)
 * @property {(event: MawidEvent) => Promise<any>} [remove]
 */

// ---------- options ----------
/**
 * @typedef {Object} LoadingOptions
 * @property {number} [timeout]       ms per attempt, 0 = no limit (default 30000)
 * @property {number} [retry]         tries after a failed load, 0–5 (default 1)
 * @property {number} [retryDelay]    ms before the first retry, growing (default 1000)
 */
/**
 * @typedef {Object} PickerOptions
 * @property {boolean} [open]
 * @property {string} [storageKey]    localStorage key for favourites and recent clinics
 * @property {Id[]} [favourites]
 * @property {number} [recentMax]
 * @property {boolean} [overlayBelow]
 * @property {(resource: Resource, date: string) => ({ off?: boolean, badge?: string, meta?: string, link?: string }|null|void)} [info]
 */
/**
 * Everything `create()` and `createEngine()` accept. All optional. Unknown keys and invalid
 * values warn (`E_CONFIG_UNKNOWN`, `E_CONFIG_INVALID`) and are ignored; they never throw.
 * @typedef {Object} MawidOptions
 * @property {string} [locale]                        'en' (default), 'ar', or a registered pack
 * @property {'auto'|'ltr'|'rtl'} [dir]
 * @property {'latn'|'arab'} [digits]
 * @property {false|'secondary'|'primary'} [hijri]
 * @property {number} [hijriAdjust]                  -3 to 3 days
 * @property {ViewName} [view]                        default 'workweek'
 * @property {DateInput} [date]                       default today
 * @property {number} [weekStart]                    0 = Sunday
 * @property {number[]} [workDays]                   default [0,1,2,3,4]
 * @property {number} [firstHour]
 * @property {number} [lastHour]
 * @property {number} [timeStep]                     default slot length, minutes (15)
 * @property {number} [slotHeight]                   px per slot (44)
 * @property {boolean} [enableMultiMode]
 * @property {number} [maxColumns]                   clinics side by side in multi mode (8)
 * @property {string} [capsuleTheme]                 'ticket-stub' (default), 'classic-card', 'transit-line', 'patient-coin'
 * @property {'light'|'dark'} [theme]
 * @property {Record<string, string>|null} [tokens]   brand colours: { accent: '#0B6E4F' } → --mw-accent
 * @property {'veil'|'line'|'none'} [nowStyle]
 * @property {{ move?: boolean, resize?: boolean, create?: boolean }} [drag]
 * @property {boolean} [menuOnClick]
 * @property {boolean} [readonly]
 * @property {((action: string, ctx: any) => boolean)|null} [can]          UI hint; the server decides
 * @property {((event: MawidEvent) => boolean)|null} [countsTowardSlot]
 * @property {'total'|'perSlot'} [rangeRule]
 * @property {'enforce'|'hint'} [capacityMode]      'hint': capacity is shown but never refuses (the server decides); default 'enforce' (0.9.1)
 * @property {((event: MawidEvent) => boolean)|null} [isOverbook]
 * @property {Record<string, Function>|null} [templates]
 * @property {Record<string, Function>|null} [hooks]
 * @property {{ items(ctx: any, defaults: any[]): any[] }|null} [contextMenu]
 * @property {((event: MawidEvent) => any[])|null} [quickActions]
 * @property {Record<string, any>|null} [ui]
 * @property {boolean} [toolbar]                      default true
 * @property {boolean|PickerOptions} [picker]         the clinic panel (default false)
 * @property {Array<{ label: string, color: string|{r: number, g: number, b: number} }>|null} [legend]
 * @property {boolean} [toasts]                       default true
 * @property {'drawer'|'modal'} [appointmentCreationMode]   where ctx.open() of createRequest shows the host's form; default 'drawer' (0.9.1)
 * @property {number} [cacheSize]                    resource-days kept (200)
 * @property {LoadingOptions} [loading]
 * @property {(() => DateInput)|null} [now]           the clinic's clock (tests, other time zones)
 * @property {Resource[]|{ groups?: ResourceGroup[], items: Resource[] }} [resources]   at create() only
 * @property {Provider} [provider]                    at create() only
 * @property {Array<Partial<MawidEvent>>} [events]    at create() only (without a provider)
 * @property {Timespan[]} [timespans]                 at create() only
 * @property {Id|null} [active]                       at create() only: the working clinic
 * @property {((active: Id|null) => Id[])|null} [defaultSelection]   at create() only: the ids shown when multi mode first opens, given the working resource's id
 * @property {boolean|'trace'} [dev]                  at create() only: warnings in the console, setup checks (E_SETUP) and performance measures; 'trace' also logs every event and names the handler that vetoed
 * @property {string} [label]                         create() only: the region's accessible name
 * The snake_case spellings of earlier versions, accepted for good (Mawid reports the camelCase name):
 * @property {'drawer'|'modal'} [appointment_creation_mode]   alias of `appointmentCreationMode`
 * @property {number} [cache_size]   alias of `cacheSize`
 * @property {'enforce'|'hint'} [capacity_mode]   alias of `capacityMode`
 * @property {string} [capsule_theme]   alias of `capsuleTheme`
 * @property {boolean} [enable_multi_mode]   alias of `enableMultiMode`
 * @property {number} [first_hour]   alias of `firstHour`
 * @property {number} [hijri_adjust]   alias of `hijriAdjust`
 * @property {number} [last_hour]   alias of `lastHour`
 * @property {number} [max_columns]   alias of `maxColumns`
 * @property {boolean} [menu_on_click]   alias of `menuOnClick`
 * @property {'veil'|'line'|'none'} [now_style]   alias of `nowStyle`
 * @property {((event: MawidEvent) => any[])|null} [quick_actions]   alias of `quickActions`
 * @property {'total'|'perSlot'} [range_rule]   alias of `rangeRule`
 * @property {number} [slot_height]   alias of `slotHeight`
 * @property {number} [time_step]   alias of `timeStep`
 * @property {number} [week_start]   alias of `weekStart`
 * @property {number[]} [work_days]   alias of `workDays`
 */

// ---------- results ----------
/**
 * @typedef {Object} Column
 * @property {string} key             'YYYY-MM-DD~resourceId'
 * @property {string} day
 * @property {Id} resourceId
 */
/**
 * The verdict for booking [from, to) (create, move and resize use the same one).
 * @typedef {Object} Verdict
 * @property {boolean} ok
 * @property {string} [reason]        when not ok: 'full', 'blocked', 'past', 'notLoaded', 'loadFailed', ...
 * @property {boolean} overbook
 * @property {Array<{ start: string, end: string, [k: string]: any }>} segs
 */
/** @typedef {{ resourceId: Id, day: string, error: any }} LoadFailure */

// ---------- UI ----------
/**
 * @typedef {Object} ToastOptions
 * @property {''|'ok'|'bad'|'warn'} [tone]
 * @property {number} [timeout]       ms; 0 keeps it until dismissed
 * @property {boolean} [announce]     read it out (default true)
 * @property {{ label: string, run: () => void }} [action]
 */
/**
 * @typedef {Object} DrawerAction
 * @property {string} [id]
 * @property {string} label
 * @property {boolean} [primary]
 * @property {boolean} [danger]
 * @property {boolean} [disabled]
 * @property {(handle: DrawerHandle) => any} [run]   without run, the drawer closes with reason = id
 */
/**
 * @typedef {Object} DrawerOptions
 * @property {string} title
 * @property {Node|((body: HTMLElement, handle: DrawerHandle) => void)} [content]
 * @property {DrawerAction[]} [actions]
 * @property {string} [width]
 * @property {(reason?: string) => void} [onClose]
 * @property {'drawer'|'modal'} [presentation]   default: 'drawer', or `appointmentCreationMode` for purpose 'create' (0.9.1)
 * @property {string} [purpose]                  'create' for an appointment-creation form (ctx.open() of createRequest sets it)
 * @property {boolean} [confirmDiscard]          ask before closing with unsaved changes (default true)
 */
/**
 * @typedef {Object} DrawerHandle
 * @property {HTMLElement} el
 * @property {HTMLElement} body
 * @property {(reason?: string) => void} close        'close', 'escape', 'scrim' and 'cancel' ask first when the form has unsaved changes
 * @property {(title: string) => void} [setTitle]
 * @property {(on: boolean) => void} [setBusy]
 * @property {(on: boolean) => void} [setDirty]      mark the form changed (typing does it by itself) or saved
 * @property {boolean} [isDirty]
 * @property {'drawer'|'modal'} [presentation]
 * @property {boolean} [isOpen]
 */
/**
 * What `createRequest` passes: the range or slot the user chose to book.
 * @typedef {Object} CreateRequestContext
 * @property {Id} resourceId
 * @property {string} day                 'YYYY-MM-DD'
 * @property {string} start               wall time 'YYYY-MM-DDTHH:mm'
 * @property {string} end
 * @property {number} slots
 * @property {boolean} overbook
 * @property {any} verdict
 * @property {() => void} close           remove the draft (call it when the host's own form closes)
 * @property {(form: DrawerOptions) => DrawerHandle} open   show the host's form in the creation surface (`appointmentCreationMode`); closing it removes the draft (0.9.1)
 */
/**
 * @typedef {Object} PickerApi
 * @property {() => void} open
 * @property {() => void} close
 * @property {() => void} toggle
 * @property {() => void} focusSearch
 * @property {() => boolean} isOpen
 * @property {() => Id[]} favourites
 */

// ---------- events ----------
/**
 * Event name → listener arguments. Before-events (`before...`) may return `false` or a Promise
 * of `false` to veto. `on()` returns a function that removes the listener.
 * @typedef {Object} MawidEventMap
 * @property {[ctx: any]} beforeEventCreate
 * @property {[event: MawidEvent, target: { resourceId: Id, start: string, end: string, patch?: Record<string, any> }]} beforeEventMove
 * @property {[event: MawidEvent, range: { start: string, end: string }]} beforeEventResize
 * @property {[event: MawidEvent]} beforeEventRemove
 * @property {[change: { from: string, to: string }]} beforeDateChange
 * @property {[change: { from: ViewName, to: ViewName }]} beforeViewChange
 * @property {[query: { resourceIds: Id[], from: string, to: string }]} beforeLoad
 * @property {[event: MawidEvent, previous: null]} eventCreate
 * @property {[event: MawidEvent, previous: MawidEvent]} eventMove
 * @property {[event: MawidEvent, previous: MawidEvent]} eventResize
 * @property {[event: MawidEvent, previous: MawidEvent]} eventUpdate
 * @property {[event: MawidEvent, previous: MawidEvent]} eventRemove
 * @property {[ctx: any]} eventClick
 * @property {[ctx: any]} eventDblClick
 * @property {[ctx: any]} slotClick
 * @property {[ctx: any]} slotDblClick
 * @property {[ctx: any]} contextMenu
 * @property {[ctx: CreateRequestContext & Record<string, any>]} createRequest
 * @property {[event: MawidEvent, ctx: any]} editRequest
 * @property {[item: any, ctx: any]} menuClick
 * @property {[action: any, event: MawidEvent]} quickAction
 * @property {[info: { action: string, reason: string, message: string, [k: string]: any }]} refused
 * @property {[info: any]} gestureStart
 * @property {[info: any]} gestureEnd
 * @property {[info: { id: Id, pending: boolean }]} pendingChange
 * @property {[info: { change: Change, error: any, defaultPrevented: boolean, preventDefault(): void }]} commitError
 * @property {[info: { resourceIds: Id[], from: string, to: string, events: number, keys: string[] }]} load
 * @property {[info: { resourceIds: Id[], from: string, to: string, error: any, keys: string[], defaultPrevented: boolean, preventDefault(): void }]} loadError
 * @property {[loading: boolean]} loadingChange
 * @property {[change: { days: string[], resources?: boolean, [k: string]: any }]} dataChange
 * @property {[date: string, previous: string]} dateChange
 * @property {[view: ViewName, previous: ViewName]} viewChange
 * @property {[state: any, previous: any]} modeChange
 * @property {[active: Id|null, previous: Id|null]} resourceChange
 * @property {[]} resourcesChange
 * @property {[selection: Id[], previous: Id[]]} selectionChange
 * @property {[changed: string[]]} configChange
 * @property {[warning: { code: string, message: string, cause?: any, skipped?: Array<{ error: any, input: any }>, query?: any }]} warning  `skipped` and `query`: invalid provider records left out of a load (E_EVENT_INVALID, 0.9.2)
 * @property {[handle: DrawerHandle]} drawerOpen
 * @property {[handle: DrawerHandle, reason?: string]} drawerClose
 * @property {[open: boolean]} pickerToggle
 * @property {[favourites: Id[]]} favouritesChange
 * @property {[]} destroy
 */
/**
 * @template {keyof MawidEventMap} K
 * @typedef {(...args: MawidEventMap[K]) => (void|boolean|Promise<void|boolean>)} Listener
 */

// ---------- instances ----------
/**
 * The headless engine (`createEngine()`): data, rules, navigation and events, no DOM.
 * @typedef {Object} MawidEngine
 * @property {string} version
 * @property {(key: keyof MawidOptions) => any} get
 * @property {(patch: MawidOptions) => string[]} set                  returns the names that changed (camelCase)
 * @property {() => string} now
 * @property {string} date                                             the current day (read-only)
 * @property {ViewName} view
 * @property {{ from: string, to: string, days: string[] }} range
 * @property {() => Column[]} columns
 * @property {(date: DateInput) => Promise<boolean>} setDate          false when a before-event vetoed
 * @property {(view: ViewName) => Promise<boolean>} setView
 * @property {() => Promise<boolean>} next
 * @property {() => Promise<boolean>} prev
 * @property {() => Promise<boolean>} today
 * @property {ModeName} mode
 * @property {(mode: ModeName) => void} setMode
 * @property {{ get(id: Id): MawidEvent|null, query(q?: { resourceId?: Id, from?: DateInput, to?: DateInput }): MawidEvent[], add(event: Partial<MawidEvent>): Promise<MawidEvent>, update(id: Id, patch: Partial<MawidEvent>): Promise<MawidEvent>, remove(id: Id): Promise<MawidEvent>, isPending(id: Id): boolean }} events
 * @property {{ set(input: Resource[]|{ groups?: ResourceGroup[], items: Resource[] }): void, get(id: Id): Resource|null, list(): Resource[], groups(): ResourceGroup[], update(id: Id, patch: Partial<Resource>): Resource, readonly active: Id|null, selection(): Id[], isFull(): boolean, setActive(id: Id): void, select(ids: Id[]): void, toggle(id: Id): void }} resources
 * @property {{ set(resourceId: Id, day: DateInput, spans: Array<Partial<Timespan>>): void, add(span: Timespan): any, remove(what: any): any, query(q?: any): Timespan[] }} timespans
 * @property {boolean} isLoading
 * @property {() => Promise<void>} ready                               resolves when the screen's days loaded or failed
 * @property {(q?: { resourceId?: Id, resourceIds?: Id[], from?: DateInput, to?: DateInput }) => Promise<void>} refresh
 * @property {() => Promise<void>} reload
 * @property {() => Promise<void>} retry                               load the failed days on screen again
 * @property {(resourceId: Id, day: DateInput) => DayState} dayState
 * @property {() => LoadFailure[]} failures
 * @property {(resourceId: Id, at: DateInput, o?: { excludeId?: Id }) => any} capacity
 * @property {(resourceId: Id, from: DateInput, to: DateInput, o?: { excludeId?: Id }) => Verdict} check
 * @property {(resourceId: Id, at: DateInput, minutes: number, o?: { maxDistance?: number }) => string|null} findFree
 * @property {(resourceId: Id, at: DateInput, o?: any) => any} dayInput
 * @property {(resourceId: Id) => any} rules
 * @property {(action: string, ctx?: any) => boolean} can
 * @property {<K extends keyof MawidEventMap>(name: K, fn: Listener<K>) => () => void} on
 * @property {<K extends keyof MawidEventMap>(name: K, fn: Listener<K>) => () => void} once
 * @property {<K extends keyof MawidEventMap>(name: K, fn: Listener<K>) => void} off
 * @property {(name: string, ...args: any[]) => void} emit
 * @property {(name: string, ...args: any[]) => Promise<boolean>} ask
 * @property {(name: string) => boolean} listens
 * @property {<T>(fn: () => T) => T} batch
 * @property {(plugin: { install(cal: any, options?: any): void|(() => void) }, options?: any) => any} use
 * @property {() => { mode: ModeName, date: string, view: ViewName, range: any, active: Id|null, selection: Id[], isLoading: boolean }} getState
 * @property {boolean} isDestroyed
 * @property {() => void} destroy
 */
/**
 * What `create()` returns: the engine plus the view, gestures and shell.
 * @typedef {Object} MawidUi
 * @property {HTMLElement} el                                          the `.mawid` element
 * @property {() => void} render
 * @property {() => void} flush                                        draw pending changes now
 * @property {{ capsules: number, columns: number, frames: number }} viewStats
 * @property {(target: { eventId?: Id, resourceId?: Id, start?: DateInput }, at?: { x: number, y: number }) => boolean} openMenu
 * @property {() => void} closePopups
 * @property {() => void} cancelGesture
 * @property {(ev: Event) => any} getActionData
 * @property {(time: string|number) => void} scrollToTime
 * @property {(id: Id) => Promise<boolean>} focus
 * @property {() => ({ resourceId: Id, start: string, end: string }|null)} nextFree
 * @property {(text: string, options?: ToastOptions) => { close(): void, el: HTMLElement }} toast
 * @property {{ open(o: DrawerOptions): DrawerHandle, close(reason?: string): void, readonly isOpen: boolean, readonly current: DrawerHandle|null }} drawer
 * @property {PickerApi|null} picker                                   null when the clinic panel is off
 * @property {() => void} openDatePicker
 */
/** @typedef {MawidEngine & MawidUi} MawidInstance */

export {};
