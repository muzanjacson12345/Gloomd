import { MAP_SYMBOL_LEGEND_ITEMS, TERRAIN_LEGEND_ITEMS } from "../render/terrain-style";
import { ROLE_VISUALS } from "../core/role-visuals";
import { ROUTE_COLOUR_KEY, ROUTE_COLOURS } from "../render/goal-colours";

export type AgentNeed = "hunger" | "thirst" | "energy" | "health";
export interface NeedDisplay { fill: HTMLElement; value: HTMLElement; }

export interface AppShell {
  canvas: HTMLCanvasElement;
  worldTooltip: HTMLElement;
  drawer: HTMLElement;
  drawerTitle: HTMLElement;
  drawerCloseButton: HTMLButtonElement;
  drawerNavButtons: HTMLButtonElement[];
  drawerViews: Record<"people" | "selection" | "world" | "layers" | "settings", HTMLElement>;
  selectionEmptyState: HTMLElement;
  settingsOpenLayoutButton: HTMLButtonElement;
  settingsOpenStorageButton: HTMLButtonElement;
  lifeCycleRateSelect: HTMLSelectElement;
  minimapCanvas: HTMLCanvasElement;
  newWorldButton: HTMLButtonElement;
  activityPanel: HTMLElement;
  workforceDashboard: HTMLElement;
  activityList: HTMLElement;
  activityCount: HTMLElement;
  activityJobs: HTMLElement;
  activityTasks: HTMLElement;
  worldTime: HTMLElement;
  population: HTMLElement;
  deathCount: HTMLElement;
  resourceSummary: HTMLElement;
  stockpileSummary: HTMLElement;
  homeCount: HTMLElement;
  zoomLevel: HTMLElement;
  playButton: HTMLButtonElement;
  speedButtons: HTMLButtonElement[];
  zoomInButton: HTMLButtonElement;
  zoomOutButton: HTMLButtonElement;
  resetViewButton: HTMLButtonElement;
  fitWorldButton: HTMLButtonElement;
  mapKeyToggleButton: HTMLButtonElement;
  mapLegendPanel: HTMLElement;
  closeMapLegendButton: HTMLButtonElement;
  layerButtons: HTMLButtonElement[];
  selectionModeButton: HTMLButtonElement;
  selectionCount: HTMLElement;
  overlayToggleButton: HTMLButtonElement;
  overlayPanel: HTMLElement;
  overlayButtons: HTMLInputElement[];
  hideUiButton: HTMLButtonElement;
  restoreUiButton: HTMLButtonElement;
  layoutToggleButton: HTMLButtonElement;
  layoutPanel: HTMLElement;
  closeLayoutButton: HTMLButtonElement;
  layoutButtons: HTMLInputElement[];
  layoutShowAllButton: HTMLButtonElement;
  layoutMapFocusButton: HTMLButtonElement;
  storageToggleButton: HTMLButtonElement;
  storagePanel: HTMLElement;
  saveNowButton: HTMLButtonElement;
  loadWorldButton: HTMLButtonElement;
  exportWorldButton: HTMLButtonElement;
  importWorldButton: HTMLButtonElement;
  importFileInput: HTMLInputElement;
  saveStatus: HTMLElement;
  eventList: HTMLElement;
  inspector: HTMLElement;
  inspectorName: HTMLElement;
  inspectorAgentContent: HTMLElement;
  inspectorDetails: HTMLElement;
  inspectorMeta: HTMLElement;
  inspectorGoal: HTMLElement;
  inspectorReason: HTMLElement;
  inspectorLocation: HTMLElement;
  inspectorHome: HTMLElement;
  inspectorInventory: HTMLElement;
  inspectorFamily: HTMLElement;
  inspectorMemories: HTMLElement;
  closeInspectorButton: HTMLButtonElement;
  followAgentButton: HTMLButtonElement;
  needs: Record<AgentNeed, NeedDisplay>;
}

export function createAppShell(root: HTMLElement): AppShell {
  root.innerHTML = `
    <section class="world-app" aria-label="GLOOMD living world">
      <canvas class="world-map" id="world-map" aria-label="Top-down living world map"></canvas>
      <div id="world-hover-tooltip" class="world-hover-tooltip" role="status" aria-live="polite" hidden></div>
      <header class="top-hud">
        <div class="brand-lockup"><span class="brand-glyph">G</span><span class="brand-name">GLOOMD</span><span class="brand-subtitle">LIVING WORLD / 001</span></div>
        <div class="world-readouts">
          <div class="readout"><span class="readout-label">WORLD TIME</span><strong id="world-time">DAY 01 · 06:00</strong></div>
          <div class="readout"><span class="readout-label">INHABITANTS</span><strong id="population">30</strong></div>
          <div class="readout homes-readout"><span class="readout-label">HOMES</span><strong id="home-count">00</strong></div>
        </div>
        <div class="header-actions">
          <button id="layout-toggle" class="quiet-button layout-open-button" type="button" aria-expanded="false">DISPLAY</button>
          <button id="storage-toggle" class="quiet-button" type="button" aria-expanded="false">WORLD SAVE</button>
          <button id="hide-ui" class="quiet-button" type="button" title="Hide interface">HIDE UI</button>
          <button id="new-world" class="new-world-button" type="button">＋ &nbsp; NEW WORLD</button>
        </div>
      </header>
      <nav class="world-rail" aria-label="World navigation">
        <div class="drawer-nav" aria-label="World views">
          <button class="drawer-nav-button is-active" type="button" data-drawer-view="people" aria-pressed="true" title="Inhabitants"><span aria-hidden="true">◉</span><small>INHABITANTS</small></button>
          <button class="drawer-nav-button" type="button" data-drawer-view="selection" aria-pressed="false" title="Selected inhabitant or object"><span aria-hidden="true">⌖</span><small>SELECT</small></button>
          <button class="drawer-nav-button" type="button" data-drawer-view="world" aria-pressed="false" title="World overview"><span aria-hidden="true">◎</span><small>WORLD</small></button>
          <button class="drawer-nav-button" type="button" data-drawer-view="layers" aria-pressed="false" title="Map layers"><span aria-hidden="true">▦</span><small>LAYERS</small></button>
          <button class="drawer-nav-button" type="button" data-drawer-view="settings" aria-pressed="false" title="Settings and saves"><span aria-hidden="true">⚙</span><small>SETTINGS</small></button>
        </div>
          <div class="map-tools" aria-label="Map view and selection controls">
            <button class="icon-button" id="zoom-out" type="button" aria-label="Zoom out">−</button>
            <span id="zoom-level" class="zoom-level">1.0×</span>
            <button class="icon-button" id="zoom-in" type="button" aria-label="Zoom in">+</button>
            <span class="tool-separator"></span>
            <button class="icon-button home-button" id="reset-view" type="button" aria-label="Focus starting settlement" title="Focus settlement">⌂</button>
            <button class="icon-button fit-world-button" id="fit-world" type="button" aria-label="Fit whole world" title="Fit whole world">▣</button>
            <span class="tool-separator"></span>
            <button id="select-people" class="map-mode-button" type="button" aria-pressed="false">SELECT INHABITANTS</button>
            <button id="overlay-toggle" class="map-mode-button" type="button" aria-expanded="false">OBSERVE</button>
            <button id="map-key-toggle" class="map-mode-button" type="button" aria-expanded="false">MAP KEY</button>
          </div>

      </nav>
      <aside id="world-drawer" class="world-drawer" aria-label="World information drawer">
        <div class="drawer-heading">
          <div><span>WORLD OBSERVER</span><strong id="drawer-title">Inhabitants & activity</strong></div>
          <button id="drawer-close" class="close-button" type="button" aria-label="Close world drawer">×</button>
        </div>
        <section class="drawer-view is-active" data-drawer-panel="people" aria-label="Inhabitants and activity">
          <aside class="activity-panel" id="activity-panel" aria-label="Live inhabitant activities">
            <div class="activity-heading">
              <div><span>INHABITANTS</span><strong>Settlement activity</strong></div>
              <span id="activity-count" class="activity-count">00 ALIVE</span>
            </div>
            <div class="activity-job-summary" aria-label="Current job distribution">
              <span>OCCUPATIONS</span><strong id="activity-jobs">NO ACTIVE JOBS</strong><span>DOING NOW</span><strong id="activity-tasks">NO CURRENT ACTIVITIES</strong>
            </div>
            <section id="workforce-dashboard" class="workforce-dashboard" aria-label="Workforce and farmer condition dashboard"></section>
            <ul id="activity-list" class="activity-list"><li class="empty-event">Gathering the settlement…</li></ul>
          </aside>

        </section>
        <section class="drawer-view" data-drawer-panel="selection" aria-label="Selected inhabitant or world object" hidden>
          <div id="selection-empty" class="drawer-empty-state">Select an inhabitant, resource, building or tile to inspect it.</div>
          <aside class="agent-inspector" id="agent-inspector" aria-label="Selected inhabitant" hidden>
            <div class="inspector-topline"><span>WORLD INSPECTOR</span><button id="close-inspector" class="close-button" type="button" aria-label="Close profile">×</button></div>
            <div id="inspector-agent-content" class="inspector-agent-content">
            <div class="agent-heading"><div><h2 id="inspector-name">Ari</h2><p id="inspector-meta">AGE 24 · FORAGER</p></div></div>
            <div class="inspector-status"><span>DOING NOW</span><strong id="inspector-goal">Exploring</strong></div>
            <div class="inspector-status"><span>WHY</span><strong id="inspector-reason">Choosing a useful task</strong></div>
            <div class="inspector-status"><span>LOCATION</span><strong id="inspector-location">—</strong></div>
            <div class="inspector-status"><span>HOME</span><strong id="inspector-home">NONE</strong></div>
            <div class="needs-heading">CONDITION</div>
            <div class="need-row"><div><span>HUNGER</span><strong id="need-hunger-value">—</strong></div><div class="need-track"><i id="need-hunger"></i></div></div>
            <div class="need-row"><div><span>THIRST</span><strong id="need-thirst-value">—</strong></div><div class="need-track"><i id="need-thirst"></i></div></div>
            <div class="need-row"><div><span>ENERGY</span><strong id="need-energy-value">—</strong></div><div class="need-track"><i id="need-energy"></i></div></div>
            <div class="need-row"><div><span>HEALTH</span><strong id="need-health-value">—</strong></div><div class="need-track"><i id="need-health"></i></div></div>
            <div class="inventory-line"><span>INVENTORY</span><strong id="inspector-inventory">—</strong></div>
            <section id="inspector-family" class="inspector-detail-list inspector-family-panel" aria-label="Life and family" hidden></section>
            <section class="inspector-memories" aria-label="Recent personal memories">
              <div class="inspector-memory-heading">RECENT MEMORIES</div>
              <ul id="inspector-memories" class="inspector-memory-list"><li class="inspector-memory-empty">No recorded experiences yet.</li></ul>
            </section>
            <div class="inspector-actions"><button id="follow-agent" class="follow-button" type="button">FOLLOW</button></div>
          </div>
          <div id="inspector-details" class="inspector-detail-list" hidden></div>
          </aside>

        </section>
        <section class="drawer-view" data-drawer-panel="world" aria-label="World overview" hidden>
          <div class="world-overview">
            <div class="world-overview-heading"><span>SETTLEMENT SNAPSHOT</span><strong>World at a glance</strong></div>
            <div class="world-overview-stat"><span>DEATHS</span><strong id="death-count">00</strong></div>
            <div class="world-overview-stat"><span>STORED GOODS</span><strong id="stockpile-summary">WOOD 00 · STONE 00</strong></div>
            <div class="world-overview-stat"><span>NATURAL RESOURCES</span><strong id="resource-summary">FOOD — · FISH — · WOOD — · STONE —</strong></div>
            <p>These totals describe current world state. Select a resource on the map to inspect its remaining quantity and recovery.</p>
            <section class="event-feed" aria-label="Recent world events">
              <div class="feed-heading"><span>FIELD NOTES</span><span class="live-indicator">● LIVE</span></div>
              <ul id="event-list" class="event-list"><li class="empty-event">The world is waking up.</li></ul>
            </section>
            <div class="minimap-wrap">
              <div class="minimap-heading"><span>WORLD MAP</span><small>CLICK TO REPOSITION</small></div>
              <canvas id="minimap" class="minimap" width="180" height="120" aria-label="World minimap; click to move the camera"></canvas>
            </div>
          </div>
        </section>
        <section class="drawer-view drawer-layers-view" data-drawer-panel="layers" aria-label="Map layers and observation" hidden>
          <aside id="overlay-panel" class="overlay-panel" aria-label="Observation overlays" hidden>
            <div class="overlay-panel-heading"><span>OBSERVATION LAYERS</span><span id="selection-count">0 SELECTED</span></div>
            <label class="overlay-option"><input type="checkbox" data-overlay="routes"> <span>Planned routes</span></label>
            <label class="overlay-option"><input type="checkbox" data-overlay="trails"> <span>Recent travel trails</span></label>
            <label class="overlay-option"><input type="checkbox" data-overlay="vision"> <span>Line of sight</span></label>
            <label class="overlay-option"><input type="checkbox" data-overlay="targets"> <span>Destinations</span></label>
            <p class="overlay-note">The task colour stays the same. The line pattern shows what the inhabitant is doing relative to its destination.</p>
            <div class="route-style-key" aria-label="Meaning of route line styles">
              <div class="route-style-item"><i class="line-style-swatch is-solid"></i><span><strong>SOLID ARROW</strong> Immediate next movement step</span></div>
              <div class="route-style-item"><i class="line-style-swatch is-dashed"></i><span><strong>DASHED</strong> Full planned walkable route around obstacles</span></div>
              <div class="route-style-item"><i class="line-style-swatch is-dotted"></i><span><strong>DOTTED</strong> Recent path already travelled</span></div>
            </div>
            <div class="route-colour-key" aria-label="Route and destination colour key">
              <span class="route-colour-key-heading">TASK COLOURS</span>
              <div class="route-colour-key-grid">
                    ${ROUTE_COLOUR_KEY.map((item) => `<span class="route-colour-key-item"><i style="background:${ROUTE_COLOURS[item.group]}"></i>${item.label}</span>`).join("")}
              </div>
            </div>
            <div class="overlay-knowledge-key" aria-label="Map knowledge colours">
              <span class="route-colour-key-heading">MAP KNOWLEDGE</span>
              <div class="knowledge-key-row"><i class="knowledge-swatch is-unknown"></i><span><strong>NO TINT</strong> Unknown — the terrain stays visible</span></div>
              <div class="knowledge-key-row"><i class="knowledge-swatch is-personal"></i><span><strong>AMBER</strong> Private notes — at least one inhabitant has seen it</span></div>
              <div class="knowledge-key-row"><i class="knowledge-swatch is-shared"></i><span><strong>GREEN</strong> Shared map — recorded for the settlement</span></div>
              <p class="overlay-note">Amber and green are light tints, not solid tiles, so you can see the terrain underneath. Amber is private knowledge; it is not automatically known by everyone. Nearby inhabitants who can see one another may exchange notes, and discoveries are published to the settlement map when an inhabitant returns within one tile of the stockpile.</p>
            </div>
          </aside>

          <aside id="map-legend" class="map-legend" aria-label="Map key" hidden>
            <div class="map-legend-heading">
              <div><span>FIELD GUIDE</span><strong>MAP KEY</strong></div>
              <button id="close-map-legend" class="close-button" type="button" aria-label="Close map key">×</button>
            </div>
            <section class="map-legend-section">
              <span class="map-legend-label">GEOGRAPHY</span>
              <div class="map-legend-grid">
                    ${TERRAIN_LEGEND_ITEMS.map((item) => `<span class="map-legend-item"><i class="map-legend-swatch" style="background:${item.color}"></i><span>${item.label}</span></span>`).join("")}
              </div>
              <p class="map-legend-note">Grassland shades change with local moisture. Hills and mountains vary with elevation.</p>
            </section>
            <section class="map-legend-section">
              <span class="map-legend-label">RESOURCES & PLACES</span>
              <div class="map-legend-grid">
                    ${MAP_SYMBOL_LEGEND_ITEMS.map((item) => `<span class="map-legend-item"><i class="map-legend-swatch ${item.shape === "dot" ? "is-dot" : "is-square"}" style="background:${item.color}"></i><span>${item.label}</span></span>`).join("")}
              </div>
            </section>
            <section class="map-legend-section">
              <span class="map-legend-label">OCCUPATION TOOLS</span>
              <div class="map-legend-role-grid">
                    ${Object.entries(ROLE_VISUALS)
                      .filter(([role]) => role !== "generalist")
                      .map(([, visual]) => `<span class="map-legend-role-item"><strong>${visual.label}</strong><span>${visual.toolLabel}</span></span>`)
                      .join("")}
              </div>
              <p class="map-legend-note">Inhabitants appear as compact rounded life-form tokens. The Inhabitants view shows each organism's occupation and current task.</p>
            </section>
            <section class="map-legend-section">
              <span class="map-legend-label">MAP KNOWLEDGE</span>
              <div class="map-legend-grid">
                    <span class="map-legend-item"><i class="map-legend-swatch is-unknown"></i><span>UNKNOWN · NO TINT</span></span>
                    <span class="map-legend-item"><i class="map-legend-swatch" style="background:#b08445"></i><span>PERSONAL NOTES</span></span>
                    <span class="map-legend-item"><i class="map-legend-swatch" style="background:#5b825d"></i><span>SHARED MAP</span></span>
              </div>
              <p class="map-legend-note">Unmarked terrain is unknown. Amber is a subtle personal discovery tint; green is a subtle shared-map tint. Both leave the terrain visible underneath. Nearby inhabitants who can see one another may exchange notes; an inhabitant publishes its notes to the settlement map when it returns within one tile of the stockpile.</p>
            </section>
          </aside>

          <nav class="layer-tools" aria-label="Visible map layers">
            <button class="layer-button is-active" data-layer="terrain" type="button" aria-pressed="true">LAND</button>
            <button class="layer-button is-active" data-layer="knowledge" type="button" aria-pressed="true" title="No tint = unknown; amber = private notes; green = shared settlement map">KNOWLEDGE</button>
            <button class="layer-button is-active" data-layer="resources" type="button" aria-pressed="true">RESOURCES</button>
            <button class="layer-button is-active" data-layer="agents" type="button" aria-pressed="true">INHABITANTS</button>
            <button class="layer-button is-active" data-layer="buildings" type="button" aria-pressed="true">HOMES</button>
            <button class="layer-button is-active" data-layer="stockpile" type="button" aria-pressed="true">STOCKPILE</button>
            <button class="layer-button is-active" data-layer="farms" type="button" aria-pressed="true" title="Show or hide cultivated fields">FARMS</button>
            <button class="layer-button" data-layer="resourceDensity" type="button" aria-pressed="false" title="Remaining natural resource quantities">RESOURCE HEAT</button>
            <button class="layer-button" data-layer="activities" type="button" aria-pressed="false" title="Current inhabitant tasks across the map">ACTIVITY</button>
          </nav>

        </section>
        <section class="drawer-view drawer-settings-view" data-drawer-panel="settings" aria-label="Interface settings and world saves" hidden>
          <div class="settings-overview">
            <span>WORLD CONTROL</span>
            <p>Adjust what is visible, or manage this world locally on your device.</p>
            <label class="lifecycle-control-row" for="life-cycle-rate"><span><strong>LIFE CYCLE</strong><small>Ageing &amp; family progression</small></span><select id="life-cycle-rate" aria-describedby="life-cycle-hint"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label>
            <p id="life-cycle-hint" class="lifecycle-control-hint">Separate from simulation speed. Does not change hunger, crops or work.</p>
            <button id="settings-open-layout" type="button">DISPLAY SETTINGS <span aria-hidden="true">→</span></button>
            <button id="settings-open-storage" type="button">WORLD SAVE &amp; LOAD <span aria-hidden="true">→</span></button>
          </div>
          <aside id="layout-panel" class="layout-panel" aria-label="Interface display controls" hidden>
            <div class="layout-panel-heading">
              <div><span>INTERFACE CONTROL</span><strong>Choose what stays visible</strong></div>
              <button id="close-layout" class="close-button" type="button" aria-label="Close display controls">×</button>
            </div>
            <div class="layout-preset-row">
              <button id="layout-show-all" type="button">SHOW ALL</button>
              <button id="layout-map-focus" type="button">MAP FOCUS</button>
            </div>
            <div class="layout-options">
              <section>
                    <span class="layout-options-heading">MAP & CONTROLS</span>
                    <label class="layout-option"><input type="checkbox" data-ui-option="mapTools" checked><span>Navigation tools</span></label>
                    <label class="layout-option"><input type="checkbox" data-ui-option="mapLayers" checked><span>Map layer buttons</span></label>
                    <label class="layout-option"><input type="checkbox" data-ui-option="minimap" checked><span>Minimap</span></label>
                    <label class="layout-option"><input type="checkbox" data-ui-option="playback" checked><span>Playback controls</span></label>
                    <label class="layout-option"><input type="checkbox" data-ui-option="mapHint" checked><span>Map instructions</span></label>
              </section>
              <section>
                    <span class="layout-options-heading">WORLD PANELS</span>
                    <label class="layout-option"><input type="checkbox" data-ui-option="stats" checked><span>World statistics</span></label>
                    <label class="layout-option"><input type="checkbox" data-ui-option="activity" checked><span>Inhabitants & activity</span></label>
                    <label class="layout-option"><input type="checkbox" data-ui-option="events" checked><span>Field notes</span></label>
                    <label class="layout-option"><input type="checkbox" data-ui-option="inspector" checked><span>Inhabitant inspector</span></label>
              </section>
            </div>
            <p class="layout-panel-note">These are display settings only. Hiding a panel never pauses the simulation.</p>
          </aside>
          <aside id="storage-panel" class="storage-panel" aria-label="World save controls" hidden>
            <div class="storage-heading"><span>WORLD DATA</span><span>LOCAL</span></div>
            <div class="storage-actions">
              <button id="save-now" type="button">SAVE NOW</button>
              <button id="load-world" type="button">LOAD LAST SAVE</button>
              <button id="export-world" type="button">EXPORT FILE</button>
              <button id="import-world" type="button">IMPORT FILE</button>
            </div>
            <div id="save-status" class="save-status" aria-live="polite">Autosave is ready.</div>
            <input id="import-world-file" type="file" accept=".json,application/json" hidden />
          </aside>

        </section>
      </aside>
      <nav class="playback-controls" aria-label="Simulation playback">
        <button class="play-button" id="play-toggle" type="button">Ⅱ &nbsp; PAUSE</button>
        <span class="playback-separator"></span><span class="speed-label">SPEED</span>
        <button class="speed-button is-active" data-speed="1" type="button" aria-pressed="true">1×</button>
        <button class="speed-button" data-speed="2" type="button" aria-pressed="false">2×</button>
        <button class="speed-button" data-speed="4" type="button" aria-pressed="false">4×</button>
      </nav>
      <button id="restore-ui" class="restore-ui-button" type="button" hidden>SHOW INTERFACE</button>
      <div class="map-hint">DRAG TO PAN <span>·</span> SCROLL TO ZOOM <span>·</span> CLICK AN INHABITANT TO INSPECT <span>·</span> SELECT INHABITANTS TO BOX-SELECT</div>
    </section>
  `;

  const required = <T extends Element>(selector: string): T => {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`GLOOMD interface element is missing: ${selector}`);
    return element;
  };

  return {
    canvas: required<HTMLCanvasElement>("#world-map"),
    worldTooltip: required("#world-hover-tooltip"),
    drawer: required("#world-drawer"),
    drawerTitle: required("#drawer-title"),
    drawerCloseButton: required<HTMLButtonElement>("#drawer-close"),
    drawerNavButtons: Array.from(root.querySelectorAll<HTMLButtonElement>("[data-drawer-view]")),
    drawerViews: {
      people: required('[data-drawer-panel="people"]'),
      selection: required('[data-drawer-panel="selection"]'),
      world: required('[data-drawer-panel="world"]'),
      layers: required('[data-drawer-panel="layers"]'),
      settings: required('[data-drawer-panel="settings"]')
    },
    selectionEmptyState: required("#selection-empty"),
    settingsOpenLayoutButton: required<HTMLButtonElement>("#settings-open-layout"),
    settingsOpenStorageButton: required<HTMLButtonElement>("#settings-open-storage"),
    lifeCycleRateSelect: required<HTMLSelectElement>("#life-cycle-rate"),
    minimapCanvas: required<HTMLCanvasElement>("#minimap"),
    newWorldButton: required<HTMLButtonElement>("#new-world"),
    activityPanel: required("#activity-panel"),
    workforceDashboard: required("#workforce-dashboard"),
    activityList: required("#activity-list"),
    activityCount: required("#activity-count"),
    activityJobs: required("#activity-jobs"),
    activityTasks: required("#activity-tasks"),
    worldTime: required("#world-time"),
    population: required("#population"),
    deathCount: required("#death-count"),
    resourceSummary: required("#resource-summary"),
    stockpileSummary: required("#stockpile-summary"),
    homeCount: required("#home-count"),
    zoomLevel: required("#zoom-level"),
    playButton: required<HTMLButtonElement>("#play-toggle"),
    speedButtons: Array.from(root.querySelectorAll<HTMLButtonElement>("[data-speed]")),
    zoomInButton: required<HTMLButtonElement>("#zoom-in"),
    zoomOutButton: required<HTMLButtonElement>("#zoom-out"),
    resetViewButton: required<HTMLButtonElement>("#reset-view"),
    fitWorldButton: required<HTMLButtonElement>("#fit-world"),
    mapKeyToggleButton: required<HTMLButtonElement>("#map-key-toggle"),
    mapLegendPanel: required("#map-legend"),
    closeMapLegendButton: required<HTMLButtonElement>("#close-map-legend"),
    layerButtons: Array.from(root.querySelectorAll<HTMLButtonElement>("[data-layer]")),
    selectionModeButton: required<HTMLButtonElement>("#select-people"),
    selectionCount: required("#selection-count"),
    overlayToggleButton: required<HTMLButtonElement>("#overlay-toggle"),
    overlayPanel: required("#overlay-panel"),
    overlayButtons: Array.from(root.querySelectorAll<HTMLInputElement>("[data-overlay]")),
    hideUiButton: required<HTMLButtonElement>("#hide-ui"),
    restoreUiButton: required<HTMLButtonElement>("#restore-ui"),
    layoutToggleButton: required<HTMLButtonElement>("#layout-toggle"),
    layoutPanel: required("#layout-panel"),
    closeLayoutButton: required<HTMLButtonElement>("#close-layout"),
    layoutButtons: Array.from(root.querySelectorAll<HTMLInputElement>("[data-ui-option]")),
    layoutShowAllButton: required<HTMLButtonElement>("#layout-show-all"),
    layoutMapFocusButton: required<HTMLButtonElement>("#layout-map-focus"),
    storageToggleButton: required<HTMLButtonElement>("#storage-toggle"),
    storagePanel: required("#storage-panel"),
    saveNowButton: required<HTMLButtonElement>("#save-now"),
    loadWorldButton: required<HTMLButtonElement>("#load-world"),
    exportWorldButton: required<HTMLButtonElement>("#export-world"),
    importWorldButton: required<HTMLButtonElement>("#import-world"),
    importFileInput: required<HTMLInputElement>("#import-world-file"),
    saveStatus: required("#save-status"),
    eventList: required("#event-list"),
    inspector: required("#agent-inspector"),
    inspectorName: required("#inspector-name"),
    inspectorAgentContent: required("#inspector-agent-content"),
    inspectorDetails: required("#inspector-details"),
    inspectorMeta: required("#inspector-meta"),
    inspectorGoal: required("#inspector-goal"),
    inspectorReason: required("#inspector-reason"),
    inspectorLocation: required("#inspector-location"),
    inspectorHome: required("#inspector-home"),
    inspectorInventory: required("#inspector-inventory"),
    inspectorFamily: required("#inspector-family"),
    inspectorMemories: required("#inspector-memories"),
    closeInspectorButton: required<HTMLButtonElement>("#close-inspector"),
    followAgentButton: required<HTMLButtonElement>("#follow-agent"),
    needs: {
      hunger: { fill: required("#need-hunger"), value: required("#need-hunger-value") },
      thirst: { fill: required("#need-thirst"), value: required("#need-thirst-value") },
      energy: { fill: required("#need-energy"), value: required("#need-energy-value") },
      health: { fill: required("#need-health"), value: required("#need-health-value") }
    }
  };
}
