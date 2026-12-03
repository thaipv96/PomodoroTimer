"""Chromium integration regression tests. Requires Python Playwright and /usr/bin/chromium."""
from pathlib import Path
import json
import re
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / "index.html").read_text(encoding="utf-8")
HTML = re.sub(r'\s*<link[^>]+(?:fonts\.googleapis|fonts\.gstatic|rel="manifest"|rel="icon")[^>]*>', '', HTML)
# Give about:blank test documents a valid base URL for relative Notification icons.
HTML = HTML.replace('<head>', '<head><base href="https://pomodoro.test/">', 1)

INIT_SCRIPT = r'''(() => {
  const data = new Map();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (key) => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key), clear: () => data.clear()
  }});
  window.confirm = () => true;
  window.__now = Date.now();
  const RealDate = Date;
  class MockDate extends RealDate {
    constructor(...args) { super(...(args.length ? args : [window.__now])); }
    static now() { return window.__now; }
  }
  window.Date = MockDate;
  window.__advance = (ms) => { window.__now += ms; };
  window.__audioStarts = [];
  class TestAudioContext {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
    async resume() { this.state = 'running'; }
    createOscillator() { return { type:'sine', frequency:{value:0,setValueAtTime(v){this.value=v;}}, connect(){}, start(t){window.__audioStarts.push(t);}, stop(){} }; }
    createGain() { return { gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}}, connect(){} }; }
  }
  window.AudioContext = TestAudioContext; window.webkitAudioContext = TestAudioContext;
  Object.defineProperty(window, 'isSecureContext', { configurable:true, value:true });
  window.__wakeRequests = 0; window.__wakeReleases = 0;
  Object.defineProperty(navigator, 'wakeLock', { configurable:true, value:{ request:async()=>{
    window.__wakeRequests++;
    return {addEventListener(){},release:async()=>{window.__wakeReleases++;}};
  }}});
})();'''

results = []
errors = []

def check(name, ok, detail=""):
    results.append({"name": name, "passed": bool(ok), "detail": detail})

def click(page, selector):
    # The hosted Chromium policy blocks coordinate/pointer input; DOM click() still
    # dispatches the native click event through the same attached event handlers.
    page.locator(selector).evaluate('(element) => element.click()')

def new_page(context):
    page = context.new_page()
    page.set_default_timeout(5000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: errors.append("console:" + message.text) if message.type == "error" and "fonts.googleapis.com" not in message.text and "fonts.gstatic.com" not in message.text else None)
    page.set_content(HTML, wait_until="domcontentloaded", timeout=10000)
    page.wait_for_timeout(80)
    return page

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True, executable_path="/usr/bin/chromium", args=["--no-sandbox", "--disable-dev-shm-usage", "--no-zygote", "--single-process"])
    context = browser.new_context(viewport={"width":1365,"height":900}, accept_downloads=True)
    context.add_init_script(INIT_SCRIPT)

    # Main workflow and settings.
    page = new_page(context)
    check("Clean start defaults to Focus and Light", page.locator("#timer-label").inner_text() == "Tập trung" and page.locator("html").get_attribute("data-theme") == "light")
    for mode, label in [("shortBreak","Nghỉ ngắn"),("longBreak","Nghỉ dài"),("focus","Tập trung")]:
        click(page, f'#mode-selector [data-mode="{mode}"]')
        check(f"Click selects {label}", page.locator("#timer-label").inner_text() == label)
    click(page, "#start-button"); check("Start click starts timer", json.loads(page.evaluate('localStorage.getItem("pomodoro-timer-v1")'))["status"] == "running")
    click(page, "#start-button"); check("Pause click pauses timer", json.loads(page.evaluate('localStorage.getItem("pomodoro-timer-v1")'))["status"] == "paused")
    click(page, "#start-button"); check("Resume click resumes timer", json.loads(page.evaluate('localStorage.getItem("pomodoro-timer-v1")'))["status"] == "running")
    click(page, "#reset-button"); check("Reset click returns to idle", json.loads(page.evaluate('localStorage.getItem("pomodoro-timer-v1")'))["status"] == "idle")

    # The in-app selftest exercises cycle progression and the 4/4 display.

    # Confirmation cancellation must not mutate active sessions; confirmed actions must.
    confirm = new_page(context)
    click(confirm, "#start-button")
    confirm.evaluate("window.confirm=()=>false")
    click(confirm, "#reset-button")
    state = json.loads(confirm.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("Cancelling Reset confirmation leaves active timer intact", state["status"] == "running" and json.loads(confirm.evaluate('localStorage.getItem("pomodoro-sessions-v1")') or '[]') == [])
    click(confirm, "#skip-button")
    state = json.loads(confirm.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("Cancelling Skip confirmation leaves active timer intact", state["status"] == "running" and json.loads(confirm.evaluate('localStorage.getItem("pomodoro-sessions-v1")') or '[]') == [])
    confirm.evaluate("window.confirm=()=>true")
    click(confirm, "#reset-button")
    state = json.loads(confirm.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    history = json.loads(confirm.evaluate('localStorage.getItem("pomodoro-sessions-v1")') or '[]')
    check("Confirmed Reset records an active session as cancelled", state["status"] == "idle" and history[0]["status"] == "cancelled")
    click(confirm, "#start-button")
    click(confirm, "#skip-button")
    state = json.loads(confirm.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    history = json.loads(confirm.evaluate('localStorage.getItem("pomodoro-sessions-v1")') or '[]')
    check("Confirmed Skip records a session as skipped and selects Short Break", state["mode"] == "shortBreak" and history[0]["status"] == "skipped")

    # The settings overlay closes only when the backdrop itself is clicked.
    backdrop = new_page(context)
    click(backdrop, "#settings-button")
    backdrop.locator(".settings-panel").evaluate("el=>el.click()")
    check("Clicking inside settings panel does not close the dialog", backdrop.locator("#settings-title").count() == 1)
    click(backdrop, ".modal-backdrop")
    check("Clicking settings backdrop closes the dialog", backdrop.locator("#settings-root").inner_html() == "")

    # Expiry race: each user action arriving after endTime must commit completion first.
    for action, expected_mode in [("reset","shortBreak"),("skip","shortBreak"),("switch","longBreak")]:
        pg = new_page(context)
        click(pg, "#start-button")
        pg.evaluate("""() => {
          const timer=JSON.parse(localStorage.getItem('pomodoro-timer-v1'));
          window.__advance(timer.endTime-Date.now()+1);
        }""")
        if action == "reset": click(pg, "#reset-button")
        elif action == "skip": click(pg, "#skip-button")
        else: click(pg, '#mode-selector [data-mode="longBreak"]')
        state = json.loads(pg.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
        history = json.loads(pg.evaluate('localStorage.getItem("pomodoro-sessions-v1")') or '[]')
        check(f"Expired timer before {action} is recorded as completed", bool(history) and history[0]["status"] == "completed" and state["mode"] == expected_mode, json.dumps({"state":state,"history":history[:1]}))

    # The next interval/tick handles overdue timers normally after BFCache restoration.
    life = new_page(context)
    click(life, "#start-button")
    life.evaluate("window.dispatchEvent(new Event('pagehide')); window.dispatchEvent(new Event('pageshow'))")
    life.evaluate("""() => { const timer=JSON.parse(localStorage.getItem('pomodoro-timer-v1')); window.__advance(timer.endTime-Date.now()+1); }""")
    life.wait_for_timeout(1100)
    life_state = json.loads(life.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("pageshow revives timer loop after BFCache restore", life_state["mode"] == "shortBreak" and life_state["status"] == "idle", json.dumps(life_state))

    # Keyboard activation semantics.
    kb = new_page(context)
    kb.locator("#start-button").focus(); kb.keyboard.press("Space")
    check("Space on focused Start button performs native Start", json.loads(kb.evaluate('localStorage.getItem("pomodoro-timer-v1")'))["status"] == "running")
    kb.locator("#reset-button").focus(); kb.keyboard.press("Space")
    state = json.loads(kb.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("Space on focused Reset button resets instead of invoking global Start", state["status"] == "idle" and state["mode"] == "focus")
    click(kb, "#start-button"); kb.locator("#skip-button").focus(); kb.keyboard.press("Space")
    state = json.loads(kb.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    history = json.loads(kb.evaluate('localStorage.getItem("pomodoro-sessions-v1")') or '[]')
    check("Space on focused Skip button skips the session", state["mode"] == "shortBreak" and history[0]["status"] == "skipped")

    # Settings keyboard behavior, focus restoration and selector persistence.
    modal = new_page(context)
    click(modal, "#settings-button")
    modal.locator('[data-setting="focusDuration"]').focus()
    modal.keyboard.press("Escape")
    check("Escape closes settings while a number input has focus", modal.locator("#settings-root").inner_html() == "")
    check("Closing settings restores focus to the Settings opener", modal.evaluate("document.activeElement.id") == "settings-button")
    click(modal, "#settings-button")
    modal.locator('[data-setting="language"]').focus(); modal.locator('[data-setting="language"]').select_option("en")
    active_after_language = modal.evaluate("({tag:document.activeElement.tagName,id:document.activeElement.id,setting:document.activeElement.dataset.setting})")
    check("Language re-render keeps focus on the selected field", active_after_language.get("setting") == "language", json.dumps(active_after_language))
    # Focus trap wraps both directions.
    modal.locator('.settings-panel button[data-action="close-settings"]').focus(); modal.keyboard.press("Shift+Tab")
    check("Shift+Tab wraps from first modal control to last", modal.evaluate("document.activeElement.dataset.action") == "defaults")
    modal.keyboard.press("Tab")
    check("Tab wraps from last modal control to first", modal.evaluate("document.activeElement.dataset.action") == "close-settings")

    # Invalid timer and session backup data is normalized/rejected.
    data = new_page(context)
    click(data, "#settings-button")
    valid_sessions = [{"id":"bad","mode":"focus","startTime":None,"endTime":None,"plannedDuration":0,"actualDuration":0,"status":"completed"}]
    invalid_backup = {"schemaVersion":1,"settings":{},"timer":{"mode":"focus","status":"completed"},"sessions":valid_sessions}
    invalid_file = json.dumps(invalid_backup)
    data.evaluate("""(raw) => {
      const file=new File([raw],'bad-backup.json',{type:'application/json'});
      const input=document.querySelector('#import-file');
      const transfer=new DataTransfer(); transfer.items.add(file); input.files=transfer.files;
      input.dispatchEvent(new Event('change',{bubbles:true}));
    }""", invalid_file)
    data.wait_for_timeout(50)
    check("Malformed backup does not overwrite existing state", len(json.loads(data.evaluate('localStorage.getItem("pomodoro-sessions-v1")') or '[]')) == 0)

    # Feature integration: themes, separate sound presets, Wake Lock.
    feature = new_page(context)
    click(feature, "#theme-button")
    check("Theme toggle reaches pure-black AMOLED", feature.evaluate("document.documentElement.dataset.theme==='dark' && getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()==='#000'"))
    click(feature, "#settings-button")
    feature.locator("#focus-start-sound").select_option("crystal")
    feature.locator("#break-start-sound").select_option("water-drop")
    feature.locator('[data-setting="keepScreenOn"]').evaluate("element => { element.checked=true; element.dispatchEvent(new Event('change',{bubbles:true})); }")
    feature.wait_for_timeout(50)
    saved = json.loads(feature.evaluate('localStorage.getItem("pomodoro-settings-v1")'))
    check("Sound choices persist independently", saved["focusStartSound"] == "crystal" and saved["breakStartSound"] == "water-drop")
    check("Keep-screen-on toggle requests Wake Lock", saved["keepScreenOn"] and feature.evaluate("window.__wakeRequests") >= 1)

    # Full sound configuration and preview matrix: ten presets are independently
    # selectable for Focus and Break, persisted, and each preview schedules audio.
    sounds = new_page(context)
    click(sounds, "#settings-button")
    focus_select = sounds.locator("#focus-start-sound")
    break_select = sounds.locator("#break-start-sound")
    expected_note_counts = {
        "gentle-chime": 2, "digital-ping": 2, "double-bell": 2,
        "marimba": 3, "rising-chime": 3, "falling-chime": 3,
        "water-drop": 2, "crystal": 3, "soft-pulse": 3, "calm-chord": 3,
    }
    sound_ids = list(expected_note_counts)
    check("Both sound selectors expose exactly ten presets", focus_select.locator("option").count() == 10 and break_select.locator("option").count() == 10)
    for sound_id, note_count in expected_note_counts.items():
        focus_select.select_option(sound_id)
        before = sounds.evaluate("window.__audioStarts.length")
        click(sounds, '[data-action="preview-focus-sound"]')
        sounds.wait_for_timeout(5)
        after = sounds.evaluate("window.__audioStarts.length")
        check(f"Focus preset {sound_id} is selectable, saved and previewed", sounds.evaluate('JSON.parse(localStorage.getItem("pomodoro-settings-v1")).focusStartSound') == sound_id and after - before == note_count, f"audio notes: {after-before}, expected {note_count}")
    for sound_id, note_count in expected_note_counts.items():
        break_select.select_option(sound_id)
        before = sounds.evaluate("window.__audioStarts.length")
        click(sounds, '[data-action="preview-break-sound"]')
        sounds.wait_for_timeout(5)
        after = sounds.evaluate("window.__audioStarts.length")
        check(f"Break preset {sound_id} is selectable, saved and previewed", sounds.evaluate('JSON.parse(localStorage.getItem("pomodoro-settings-v1")).breakStartSound') == sound_id and after - before == note_count, f"audio notes: {after-before}, expected {note_count}")
    click(sounds, '.settings-panel [data-action="close-settings"]')

    # A chosen Focus sound plays once for a new focus session; Pause/Resume do not
    # replay it. Short and long breaks use the separate shared Break sound.
    sound_flow = new_page(context)
    click(sound_flow, "#settings-button")
    sound_flow.locator("#focus-start-sound").select_option("crystal")
    sound_flow.locator("#break-start-sound").select_option("water-drop")
    click(sound_flow, '.settings-panel [data-action="close-settings"]')
    click(sound_flow, "#start-button")
    sound_flow.wait_for_timeout(10)
    start_count = sound_flow.evaluate("window.__audioStarts.length")
    check("Starting a new Focus session plays selected Focus sound", start_count == 3)
    click(sound_flow, "#start-button")
    count_paused = sound_flow.evaluate("window.__audioStarts.length")
    click(sound_flow, "#start-button")
    count_resumed = sound_flow.evaluate("window.__audioStarts.length")
    check("Pause and Resume do not replay session-start sound", count_paused == start_count and count_resumed == start_count)
    click(sound_flow, '#mode-selector [data-mode="shortBreak"]')
    click(sound_flow, "#start-button")
    sound_flow.wait_for_timeout(10)
    short_count = sound_flow.evaluate("window.__audioStarts.length")
    check("Starting Short Break plays selected Break sound", short_count == start_count + 2)
    click(sound_flow, '#mode-selector [data-mode="longBreak"]')
    click(sound_flow, "#start-button")
    sound_flow.wait_for_timeout(10)
    long_count = sound_flow.evaluate("window.__audioStarts.length")
    check("Starting Long Break uses the same selected Break sound", long_count == short_count + 2)

    # Auto-start must use the correct sound when a Focus session completes.
    auto_sound = new_page(context)
    click(auto_sound, "#settings-button")
    auto_sound.locator('[data-setting="focusDuration"]').fill("1")
    auto_sound.locator('[data-setting="shortBreakDuration"]').fill("1")
    auto_sound.locator('[data-setting="autoStartBreak"]').evaluate("el => { el.checked=true; el.dispatchEvent(new Event('change',{bubbles:true})); }")
    auto_sound.locator("#break-start-sound").select_option("water-drop")
    click(auto_sound, '.settings-panel [data-action="close-settings"]')
    click(auto_sound, "#start-button")
    auto_sound.wait_for_timeout(10)
    focus_notes = auto_sound.evaluate("window.__audioStarts.length")
    auto_sound.evaluate("() => { const timer=JSON.parse(localStorage.getItem('pomodoro-timer-v1')); window.__advance(timer.endTime-Date.now()+1); document.dispatchEvent(new Event('visibilitychange')); }")
    auto_sound.wait_for_timeout(30)
    auto_state = json.loads(auto_sound.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    auto_notes = auto_sound.evaluate("window.__audioStarts.length")
    check("Auto-started Short Break plays Break sound after Focus completes", auto_state["mode"] == "shortBreak" and auto_state["status"] == "running" and auto_notes == focus_notes + 2, json.dumps({"state":auto_state,"notes":auto_notes,"focusNotes":focus_notes}))

    # Sound toggle suppresses both manual and automatic session-start sounds.
    muted = new_page(context)
    click(muted, "#settings-button")
    muted.locator('[data-setting="soundEnabled"]').evaluate("el => { el.checked=false; el.dispatchEvent(new Event('change',{bubbles:true})); }")
    click(muted, '.settings-panel [data-action="close-settings"]')
    click(muted, "#start-button")
    muted.wait_for_timeout(10)
    check("Disabling session-start sound silences new sessions", muted.evaluate("window.__audioStarts.length") == 0)

    # Backup export/import, cancellation, clear-history, and restore-default actions.
    backup = new_page(context)
    click(backup, "#settings-button")
    with backup.expect_download(timeout=5000) as download_info:
            backup.locator('[data-action="export"]').evaluate("el => el.click()")
    download = download_info.value
    download_path = download.path()
    exported = json.loads(Path(download_path).read_text(encoding="utf-8"))
    check("Export action downloads a schema-versioned JSON backup", exported.get("schemaVersion") == 1 and exported.get("settings",{}).get("theme") == "light")
    valid_backup = {
        "schemaVersion":1,"appVersion":"1.4.0","exportedAt":"2026-12-03T00:00:00.000Z",
        "settings":{"theme":"dark","language":"en","focusDuration":30,"shortBreakDuration":6,"longBreakDuration":18,"longBreakInterval":4},
        "timer":{"mode":"shortBreak","status":"idle","remainingMs":360000,"endTime":None,"completedFocusCount":2,"sessionId":None,"startedAt":None,"plannedDurationMs":360000},
        "sessions":[{"id":"imported-session-1","mode":"focus","startTime":1764720000000,"endTime":1764721500000,"plannedDuration":1500000,"actualDuration":1500000,"status":"completed"}]
    }
    backup.evaluate("(raw) => { const file=new File([JSON.stringify(raw)],'valid.json',{type:'application/json'}); const input=document.querySelector('#import-file'); const dt=new DataTransfer(); dt.items.add(file); input.files=dt.files; input.dispatchEvent(new Event('change',{bubbles:true})); }", valid_backup)
    backup.wait_for_timeout(80)
    imported_state = json.loads(backup.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    imported_settings = json.loads(backup.evaluate('localStorage.getItem("pomodoro-settings-v1")'))
    imported_sessions = json.loads(backup.evaluate('localStorage.getItem("pomodoro-sessions-v1")'))
    check("Valid backup imports timer, settings and session history", imported_state["mode"] == "shortBreak" and imported_settings["theme"] == "dark" and imported_settings["focusDuration"] == 30 and len(imported_sessions) == 1, json.dumps({"timer":imported_state,"settings":imported_settings,"sessions":imported_sessions}))
    backup.evaluate("window.confirm=()=>false")
    cancelled_backup = {**valid_backup,"settings":{**valid_backup["settings"],"theme":"light"}}
    backup.evaluate("(raw) => { const file=new File([JSON.stringify(raw)],'cancelled.json',{type:'application/json'}); const input=document.querySelector('#import-file'); const dt=new DataTransfer(); dt.items.add(file); input.files=dt.files; input.dispatchEvent(new Event('change',{bubbles:true})); }", cancelled_backup)
    backup.wait_for_timeout(30)
    check("Cancelling backup import leaves the current settings untouched", json.loads(backup.evaluate('localStorage.getItem("pomodoro-settings-v1")'))["theme"] == "dark")
    backup.evaluate("window.confirm=()=>true")
    backup.locator(".settings-panel").evaluate("el => el.scrollTop=el.scrollHeight")
    backup.locator('[data-action="clear"]').evaluate("el => el.click()")
    check("Clear-history action removes stored sessions", json.loads(backup.evaluate('localStorage.getItem("pomodoro-sessions-v1")')) == [] and "empty-state" in backup.locator("#history-content").get_attribute("class"))
    # Change a setting, then restore defaults and verify default theme and durations.
    backup.locator('[data-setting="theme"]').select_option("light")
    backup.locator('[data-action="defaults"]').evaluate("el => el.click()")
    restored = json.loads(backup.evaluate('localStorage.getItem("pomodoro-settings-v1")'))
    check("Restore defaults resets all preferences", restored["theme"] == "light" and restored["language"] == "vi" and restored["focusDuration"] == 25 and restored["keepScreenOn"] is False)

    # Focus-only mode contains only the timer, name, cycle progress and controls;
    # Escape exits and mobile layouts must not overflow horizontally.
    focus_view = new_page(context)
    click(focus_view, "#focus-button")
    view = focus_view.evaluate("""() => ({focus:document.querySelector('#app').classList.contains('focus-only'),topbar:getComputedStyle(document.querySelector('#topbar')).display,insights:getComputedStyle(document.querySelector('#insights')).display,heading:getComputedStyle(document.querySelector('.timer-heading')).display,footer:getComputedStyle(document.querySelector('.timer-footer')).display,clock:!!document.querySelector('#timer-digits'),label:!!document.querySelector('#timer-label'),progress:!!document.querySelector('#session-count'),controls:[...document.querySelectorAll('.timer-controls button')].map(x=>x.id)})""")
    check("Focus-only mode hides secondary UI but retains clock, session, progress and 3 controls", view["focus"] and view["topbar"] == "none" and view["insights"] == "none" and view["heading"] == "none" and view["footer"] == "none" and view["clock"] and view["label"] and view["progress"] and view["controls"] == ["reset-button","start-button","skip-button"], json.dumps(view))
    focus_view.keyboard.press("Escape")
    check("Escape exits distraction-free mode", not focus_view.locator("#app").evaluate("el=>el.classList.contains('focus-only')"))
    focus_view.set_viewport_size({"width":320,"height":640})
    click(focus_view, "#settings-button")
    focus_view.wait_for_timeout(30)
    overflow = focus_view.evaluate("({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,panel:document.querySelector('.settings-panel').scrollWidth,client:document.querySelector('.settings-panel').clientWidth})")
    check("Settings panel fits narrow 320px mobile viewport without horizontal overflow", overflow["scroll"] <= overflow["width"] and overflow["panel"] <= overflow["client"], json.dumps(overflow))

    # Wake Lock lifecycle: enabling, disabling, visibility loss/return and no API support.
    wake = new_page(context)
    click(wake, "#settings-button")
    wake.locator('[data-setting="keepScreenOn"]').evaluate("el => { el.checked=true; el.dispatchEvent(new Event('change',{bubbles:true})); }")
    wake.wait_for_timeout(20)
    enabled_requests = wake.evaluate("window.__wakeRequests")
    wake.locator('[data-setting="keepScreenOn"]').evaluate("el => { el.checked=false; el.dispatchEvent(new Event('change',{bubbles:true})); }")
    wake.wait_for_timeout(20)
    check("Wake Lock can be released when keep-screen-on is disabled", enabled_requests >= 1 and wake.evaluate("window.__wakeReleases") >= 1 and json.loads(wake.evaluate('localStorage.getItem("pomodoro-settings-v1")'))["keepScreenOn"] is False)
    wake.locator('[data-setting="keepScreenOn"]').evaluate("el => { el.checked=true; el.dispatchEvent(new Event('change',{bubbles:true})); }")
    wake.wait_for_timeout(20)
    wake.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    check("Visible page retains or reacquires Wake Lock", wake.evaluate("window.__wakeRequests") >= 2)
    unsupported = new_page(context)
    unsupported.evaluate("Object.defineProperty(navigator,'wakeLock',{configurable:true,value:undefined})")
    click(unsupported, "#settings-button")
    unsupported.locator('[data-setting="keepScreenOn"]').evaluate("el => { el.checked=true; el.dispatchEvent(new Event('change',{bubbles:true})); }")
    unsupported.wait_for_timeout(30)
    check("Unsupported Wake Lock API leaves option safely disabled", json.loads(unsupported.evaluate('localStorage.getItem("pomodoro-settings-v1")'))["keepScreenOn"] is False)

    # Keyboard shortcuts, language labels and live timer display.
    shortcuts = new_page(context)
    shortcuts.evaluate("document.activeElement.blur()")
    shortcuts.keyboard.press("2")
    check("Keyboard shortcut 2 selects Short Break", shortcuts.locator("#timer-label").inner_text() == "Nghỉ ngắn")
    shortcuts.keyboard.press("3")
    check("Keyboard shortcut 3 selects Long Break", shortcuts.locator("#timer-label").inner_text() == "Nghỉ dài")
    shortcuts.keyboard.press("1")
    check("Keyboard shortcut 1 selects Focus", shortcuts.locator("#timer-label").inner_text() == "Tập trung")
    shortcuts.keyboard.press("t")
    check("Keyboard shortcut t toggles theme", shortcuts.evaluate("document.documentElement.dataset.theme") == "dark")
    click(shortcuts, "#settings-button")
    shortcuts.locator('[data-setting="language"]').select_option("en")
    check("Mode labels and action text update in English", shortcuts.locator('#mode-selector [data-mode="shortBreak"]').inner_text() == "Short Break" and shortcuts.locator("#start-button").inner_text() == "Start")
    shortcuts.keyboard.press("Escape")
    shortcuts.evaluate("document.activeElement.blur()")
    shortcuts.keyboard.press("Space")
    check("Global Space shortcut starts timer when page, not a button, has focus", json.loads(shortcuts.evaluate('localStorage.getItem("pomodoro-timer-v1")'))["status"] == "running")

    # A storage implementation that throws (private/file contexts) must still allow
    # the app to start and keep a coherent in-memory timer for this page lifetime.
    storage_fallback = new_page(context)
    storage_fallback.evaluate("""() => { Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem(){throw new Error('storage blocked')},setItem(){throw new Error('storage blocked')}}}); }""")
    click(storage_fallback, "#start-button")
    check("Blocked localStorage gracefully falls back to in-memory state", storage_fallback.locator("#start-button").inner_text().strip() == "Tạm dừng" and storage_fallback.locator("#timer-label").inner_text() == "Tập trung")

    # Persistence across reopening, absolute-deadline accuracy and settings bounds.
    persistence = new_page(context)
    click(persistence, "#theme-button")
    click(persistence, "#start-button")
    persistence.evaluate("window.__advance(15000); document.dispatchEvent(new Event('visibilitychange'))")
    check("Timer derives remaining time from its absolute deadline", persistence.locator("#timer-digits").inner_text() == "24:45")
    persistence.set_content(HTML, wait_until="domcontentloaded")
    persistence.wait_for_timeout(40)
    saved_after_reopen = json.loads(persistence.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("Theme and running timer restore after app is reopened", persistence.evaluate("document.documentElement.dataset.theme") == "dark" and saved_after_reopen["status"] == "running" and persistence.locator("#timer-digits").inner_text() == "24:45")

    bounds = new_page(context)
    click(bounds, "#settings-button")
    def set_number(setting, value):
        bounds.locator(f'[data-setting="{setting}"]').evaluate("(el,value)=>{el.value=String(value);el.dispatchEvent(new Event('change',{bubbles:true}));}", value)
    set_number("focusDuration", 0)
    check("Focus duration clamps to its minimum", json.loads(bounds.evaluate('localStorage.getItem("pomodoro-settings-v1")'))["focusDuration"] == 1)
    set_number("focusDuration", 181)
    check("Focus duration clamps to its maximum", json.loads(bounds.evaluate('localStorage.getItem("pomodoro-settings-v1")'))["focusDuration"] == 180)
    set_number("shortBreakDuration", 99)
    check("Short-break duration clamps to its maximum", json.loads(bounds.evaluate('localStorage.getItem("pomodoro-settings-v1")'))["shortBreakDuration"] == 60)
    set_number("longBreakDuration", 0)
    check("Long-break duration clamps to its minimum", json.loads(bounds.evaluate('localStorage.getItem("pomodoro-settings-v1")'))["longBreakDuration"] == 1)
    set_number("longBreakInterval", 99)
    check("Long-break interval clamps to its maximum", json.loads(bounds.evaluate('localStorage.getItem("pomodoro-settings-v1")'))["longBreakInterval"] == 12)
    set_number("longBreakInterval", 1)
    check("Long-break interval clamps to its minimum", json.loads(bounds.evaluate('localStorage.getItem("pomodoro-settings-v1")'))["longBreakInterval"] == 2)
    click(bounds, '.settings-panel [data-action="close-settings"]')

    # Changing future duration settings while a timer is active must not alter the
    # current session; Reset then prepares a timer using the newly selected duration.
    active_settings = new_page(context)
    click(active_settings, "#start-button")
    before_active = json.loads(active_settings.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    click(active_settings, "#settings-button")
    active_settings.locator('[data-setting="focusDuration"]').evaluate("el=>{el.value='10';el.dispatchEvent(new Event('change',{bubbles:true}));}")
    unchanged_active = json.loads(active_settings.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("Changing duration settings does not shorten an active session", unchanged_active["plannedDurationMs"] == before_active["plannedDurationMs"] and unchanged_active["endTime"] == before_active["endTime"])
    click(active_settings, '.settings-panel [data-action="close-settings"]')
    click(active_settings, "#reset-button")
    reset_timer = json.loads(active_settings.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("Reset applies the new duration to the next session", reset_timer["status"] == "idle" and reset_timer["remainingMs"] == 10*60*1000)

    # Full four-focus cycle: every transition preserves the count and only the
    # fourth completed focus schedules a Long Break (4/4), which then resets to 1/4.
    cycle = new_page(context)
    click(cycle, "#settings-button")
    cycle.locator('[data-setting="focusDuration"]').evaluate("el=>{el.value='1';el.dispatchEvent(new Event('change',{bubbles:true}));}")
    cycle.locator('[data-setting="shortBreakDuration"]').evaluate("el=>{el.value='1';el.dispatchEvent(new Event('change',{bubbles:true}));}")
    click(cycle, '.settings-panel [data-action="close-settings"]')
    def finish_timer(target_page):
        click(target_page, "#start-button")
        target_page.evaluate("() => { const t=JSON.parse(localStorage.getItem('pomodoro-timer-v1')); window.__advance(t.endTime-Date.now()+1); document.dispatchEvent(new Event('visibilitychange')); }")
        target_page.wait_for_timeout(8)
    finish_timer(cycle)
    state = json.loads(cycle.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("Cycle step 1: first Focus completes into Short Break at 1/4", state["mode"] == "shortBreak" and state["completedFocusCount"] == 1 and cycle.locator("#session-count").inner_text().endswith("1 / 4"))
    finish_timer(cycle)
    state = json.loads(cycle.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("Cycle step 2: Short Break returns to Focus at 2/4", state["mode"] == "focus" and state["completedFocusCount"] == 1 and cycle.locator("#session-count").inner_text().endswith("2 / 4"))
    finish_timer(cycle)
    state = json.loads(cycle.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("Cycle step 3: second Focus completes into Short Break at 2/4", state["mode"] == "shortBreak" and state["completedFocusCount"] == 2 and cycle.locator("#session-count").inner_text().endswith("2 / 4"))
    finish_timer(cycle)
    state = json.loads(cycle.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("Cycle step 4: second Short Break returns to Focus at 3/4", state["mode"] == "focus" and state["completedFocusCount"] == 2 and cycle.locator("#session-count").inner_text().endswith("3 / 4"))
    finish_timer(cycle)
    state = json.loads(cycle.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("Cycle step 5: third Focus completes into Short Break at 3/4", state["mode"] == "shortBreak" and state["completedFocusCount"] == 3 and cycle.locator("#session-count").inner_text().endswith("3 / 4"))
    finish_timer(cycle)
    state = json.loads(cycle.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("Cycle step 6: third Short Break returns to Focus at 4/4", state["mode"] == "focus" and state["completedFocusCount"] == 3 and cycle.locator("#session-count").inner_text().endswith("4 / 4"))
    finish_timer(cycle)
    state = json.loads(cycle.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("Cycle step 7: fourth Focus selects Long Break and displays 4/4", state["mode"] == "longBreak" and state["completedFocusCount"] == 4 and cycle.locator("#session-count").inner_text().endswith("4 / 4"))
    finish_timer(cycle)
    state = json.loads(cycle.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("Cycle step 8: Long Break returns to Focus and starts a new 1/4 cycle", state["mode"] == "focus" and state["completedFocusCount"] == 4 and cycle.locator("#session-count").inner_text().endswith("1 / 4"))

    # Automatic focus start after a completed break is independent of the
    # auto-start-break preference and plays the Focus sound only once.
    auto_focus = new_page(context)
    click(auto_focus, "#settings-button")
    auto_focus.locator('[data-setting="focusDuration"]').evaluate("el=>{el.value='1';el.dispatchEvent(new Event('change',{bubbles:true}));}")
    auto_focus.locator('[data-setting="shortBreakDuration"]').evaluate("el=>{el.value='1';el.dispatchEvent(new Event('change',{bubbles:true}));}")
    auto_focus.locator('[data-setting="autoStartFocus"]').evaluate("el=>{el.checked=true;el.dispatchEvent(new Event('change',{bubbles:true}));}")
    click(auto_focus, '.settings-panel [data-action="close-settings"]')
    click(auto_focus, '#mode-selector [data-mode="shortBreak"]')
    click(auto_focus, "#start-button")
    auto_focus.evaluate("() => { const t=JSON.parse(localStorage.getItem('pomodoro-timer-v1')); window.__advance(t.endTime-Date.now()+1); document.dispatchEvent(new Event('visibilitychange')); }")
    auto_focus.wait_for_timeout(20)
    auto_focus_state=json.loads(auto_focus.evaluate('localStorage.getItem("pomodoro-timer-v1")'))
    check("Auto-start-focus starts Focus after a completed break", auto_focus_state["mode"] == "focus" and auto_focus_state["status"] == "running" and auto_focus_state["sessionId"] is not None)

    # Browser notifications are requested safely and only emitted when granted.
    notifications = new_page(context)
    notifications.evaluate("""() => {
      window.__notifications=[];
      class MockNotification { constructor(title,options){window.__notifications.push({title,options});} }
      MockNotification.permission='default';
      MockNotification.requestPermission=async()=>{MockNotification.permission='granted';return 'granted';};
      window.Notification=MockNotification;
    }""")
    click(notifications, "#settings-button")
    notifications.locator('[data-setting="focusDuration"]').evaluate("el=>{el.value='1';el.dispatchEvent(new Event('change',{bubbles:true}));}")
    notifications.locator('[data-setting="notificationEnabled"]').evaluate("el=>{el.checked=true;el.dispatchEvent(new Event('change',{bubbles:true}));}")
    notifications.wait_for_timeout(30)
    click(notifications, '.settings-panel [data-action="close-settings"]')
    click(notifications, "#start-button")
    notifications.evaluate("() => { const t=JSON.parse(localStorage.getItem('pomodoro-timer-v1')); window.__advance(t.endTime-Date.now()+1); document.dispatchEvent(new Event('visibilitychange')); }")
    notifications.wait_for_timeout(20)
    check("Granted notification permission produces one completion notification", notifications.evaluate("window.__notifications.length") == 1 and notifications.evaluate("window.__notifications[0].title") == "Pomodoro", json.dumps({"notifications":notifications.evaluate("window.__notifications"),"permission":notifications.evaluate("window.Notification.permission"),"settings":json.loads(notifications.evaluate('localStorage.getItem("pomodoro-settings-v1")')),"timer":json.loads(notifications.evaluate('localStorage.getItem("pomodoro-timer-v1")'))}))

    denied = new_page(context)
    denied.evaluate("""() => { class MockNotification {}; MockNotification.permission='default'; MockNotification.requestPermission=async()=> 'denied'; window.Notification=MockNotification; }""")
    click(denied, "#settings-button")
    denied.locator('[data-setting="notificationEnabled"]').evaluate("el=>{el.checked=true;el.dispatchEvent(new Event('change',{bubbles:true}));}")
    denied.wait_for_timeout(30)
    check("Denied notification permission safely resets the setting", json.loads(denied.evaluate('localStorage.getItem("pomodoro-settings-v1")'))["notificationEnabled"] is False)

    # Built-in selftest.
    selftest = new_page(context)
    selftest.set_content(HTML.replace("if (new URLSearchParams(location.search).has('selftest')) {", "if (true) {"), wait_until="domcontentloaded")
    selftest.wait_for_selector("#selftest-result", timeout=10000)
    passed = int(selftest.locator("#selftest-result").get_attribute("data-passed"))
    total = int(selftest.locator("#selftest-result").get_attribute("data-total"))
    check("Built-in app self-tests all pass", passed == total, f"{passed}/{total}: {selftest.locator('#selftest-result').inner_text()}")

    check("No uncaught JavaScript errors", len(errors) == 0, json.dumps(errors))
    browser.close()

# The same self-contained HTML was loaded and interacted with via set_content above.
# The hosted Chromium policy blocks both file:// and localhost navigation, so those URL
# paths are intentionally not claimed as verified in this environment.

passed = sum(item["passed"] for item in results)
report = {"version":"1.4.0","passed":passed,"total":len(results),"results":results}
report_path = ROOT / "BROWSER-TEST-RESULT.json"
report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps(report, ensure_ascii=False, indent=2))
if passed != len(results):
    raise SystemExit(1)
