import "./style.css";
import type { ApiError, CreateJobRequest, Locale, PrintResult, StickerJob } from "../shared/contracts";
import { RecordingController, type RecordingFailure, type RecordingState } from "./recording";
import { ASR_TIMEOUT_MS } from "../speech/limits";

type Health = {
  mode: string;
  imageProvider: string;
  liveProviders: string;
  asr: { available: boolean; message: string };
  moderation: { available: boolean; message: string };
  printing: { mode: string; physicalOutput: boolean };
  history: string;
};

const translations = {
  en: {
    title: "Your idea, as a sticker.",
    intro: "Say an idea from the library, type it, or pick one below.",
    mode: "OFFLINE DEMO · PRE-GENERATED ART",
    micTitle: "Record a sticker idea",
    micBody: "Record up to 15 seconds. When local speech recognition is configured, this device checks your words. Otherwise the recording is discarded. You can always type instead.",
    transcribing: "Checking your recording on this device…",
    reviewSpeech: "Review and edit your sticker idea",
    confirmSpeech: "Confirm idea and preview",
    speechRefused: "No reviewed idea was recognized. Try “a cat”, or type an idea.",
    speechTimeout: "Speech recognition timed out. Try again or type an idea.",
    speechBusy: "Speech recognition is busy. Try again later or type an idea.",
    speechFailed: "This recording could not be transcribed. Try again or type an idea.",
    speechUnavailable: "Local speech recognition is unavailable. You can type your idea instead.",
    speechFormat: "This recording format is not supported. Use text input instead.",
    language: "Language",
    ideaLabel: "What would you like to see?",
    ideaPlaceholder: "Try “a friendly cat” or “a flower”",
    make: "Make preview",
    ideas: "Try an idea",
    fixtures: ["A cat", "A flower", "A rainbow", "A friendly robot", "An apple", "A star", "A snail", "A sailboat", "A hot air balloon"],
    safety: "Only exact ideas from the reviewed demo library are accepted. Unknown ideas are refused; nothing is sent to an AI service.",
    unavailable: "The local demo service could not be reached. Start the server and try again.",
    busy: "Preparing the reviewed demo image…",
    promptError: "That idea is not in the reviewed offline demo. Choose an idea from the list.",
    previewTitle: "Your sticker preview",
    fixture: "DEMO · PRE-GENERATED",
    previewHint: "This monochrome picture is a reviewed fixture. It was not generated from your text.",
    mockPrint: "Simulate print · mock only",
    cancel: "Cancel idea",
    startOver: "Start over",
    printConfirm: "Run the mock print simulation? No printer will be contacted and no label will be produced.",
    printed: "Mock print complete. No printer was contacted; no physical label was produced.",
    cancelled: "Idea cancelled. Nothing was printed.",
    printError: "The mock print could not be completed. No physical printer is available in this demo.",
    errorTitle: "Could not continue",
    statusReady: "Demo ready",
    statusUnavailable: "Service unavailable",
    reset: "Start a new idea",
    footer: "For supervised adult testing only · live AI disabled",
    cancelRequest: "Cancel request",
    settingsNav: "Settings",
    diagnosticsNav: "Diagnostics",
    startVoice: "Record voice",
    recordingTitle: "Voice capture",
    recordingIdle: "No microphone permission has been requested yet.",
    recordingTime: "Elapsed recording time",
    holdToTalk: "Hold to talk",
    tapStart: "Start recording",
    tapStop: "Stop recording",
    cancelCapture: "Cancel and discard",
    micMeter: "Microphone input level",
    meterNotMeasured: "Level not measured",
    permissionRequest: "Waiting for microphone permission…",
    recordingNow: "Recording · audio stays in memory only",
    micPermissionDenied: "Microphone permission was denied. Allow it in your browser settings, then retry; nothing was saved.",
    micMissing: "No usable microphone was found. Connect or select a browser microphone, then retry.",
    micBusy: "The microphone is busy or unavailable. Close other apps using it and retry.",
    recorderUnsupported: "This browser does not support audio recording. Use the text input instead.",
    recordingFailure: "Recording could not start. No transcript was created; use the text input.",
    recordingDone: "Recording stopped. Transcription is NOT CONFIGURED; the audio was discarded and was not sent anywhere.",
    recordingCancelled: "Recording cancelled. Captured audio was discarded.",
    textFallback: "Text input (no transcript)",
    continueDemo: "Continue to preview",
    requestCancelled: "Request cancelled. No transcript or image was created.",
    printPending: "Mock print request in progress; no physical printer is connected.",
    printRequestCancelled: "Mock print request cancelled. No printer was contacted.",
    settingsTitle: "Settings & first run",
    firstRunTitle: "First-run checks",
    firstRunIntro: "These read-only checks report only what this app can verify. Hardware commissioning has not been performed.",
    adultLocked: "Sign in with the adult PIN to access administrator controls.",
    adultLogin: "Adult sign-in",
    microphone: "Microphone",
    display: "Display & touch",
    printer: "Printer",
    localAsr: "Local speech recognition",
    provider: "Image provider",
    outputSafety: "Image safety moderation",
    notTested: "NOT TESTED",
    notConfigured: "NOT CONFIGURED",
    pinRequired: "PIN required",
    unavailableStatus: "UNAVAILABLE",
    refreshStatus: "Refresh status",
    backHome: "Back to home",
    testMicrophone: "Test microphone",
    diagnosticsTitle: "Diagnostics",
    diagnosticsIntro: "Read-only local app status. Physical hardware and child safety are not validated by this screen.",
    apiStatus: "Local app API",
    apiAvailable: "Available (health endpoint responded)",
    apiUnavailable: "Unavailable (health endpoint did not respond)",
    imageStatus: "Image mode",
    printStatus: "Physical output",
    noPhysicalOutput: "Disabled; no printer was contacted",
    historyStatus: "History",
    adminStatus: "Administrator controls",
    levelUnavailable: "Input level meter is unavailable in this browser.",
    holdHint: "Press and hold, or use the keyboard. Recording stops at 15 seconds.",
    unsupportedAudio: "MediaRecorder is not available here. Text input remains available.",
    maxLengthReached: "15-second limit reached. No transcript is available.",
  },
  de: {
    title: "Deine Idee als Sticker.",
    intro: "Sprich eine Idee aus der Sammlung, tippe sie ein oder wähle eine aus.",
    mode: "OFFLINE-DEMO · VORGEFERTIGTE BILDER",
    micTitle: "Stickeridee aufnehmen",
    micBody: "Nimm bis zu 15 Sekunden auf. Wenn die lokale Spracherkennung eingerichtet ist, prüft dieses Gerät deine Worte. Andernfalls wird die Aufnahme verworfen. Du kannst auch tippen.",
    transcribing: "Aufnahme wird auf diesem Gerät geprüft…",
    reviewSpeech: "Stickeridee prüfen und bearbeiten",
    confirmSpeech: "Idee bestätigen und Vorschau öffnen",
    speechRefused: "Keine geprüfte Idee erkannt. Versuche „eine Katze“ oder tippe eine Idee.",
    speechTimeout: "Die Spracherkennung hat zu lange gedauert. Versuche es erneut oder tippe eine Idee.",
    speechBusy: "Spracherkennung ist beschäftigt. Versuche es später oder tippe eine Idee.",
    speechFailed: "Diese Aufnahme konnte nicht erkannt werden. Versuche es erneut oder tippe eine Idee.",
    speechUnavailable: "Lokale Spracherkennung ist nicht verfügbar. Tippe deine Idee ein.",
    speechFormat: "Dieses Aufnahmeformat wird nicht unterstützt. Tippe deine Idee ein.",
    language: "Sprache",
    ideaLabel: "Was möchtest du sehen?",
    ideaPlaceholder: "Zum Beispiel „eine Katze“ oder „eine Blume“",
    make: "Vorschau erstellen",
    ideas: "Idee ausprobieren",
    fixtures: ["Eine Katze", "Eine Blume", "Ein Regenbogen", "Ein freundlicher Roboter", "Ein Apfel", "Ein Stern", "Eine Schnecke", "Ein Segelboot", "Ein Heißluftballon"],
    safety: "Nur genaue Ideen aus der geprüften Demo-Bibliothek werden angenommen. Andere Ideen werden abgelehnt und nicht an einen KI-Dienst gesendet.",
    unavailable: "Der lokale Demo-Dienst ist nicht erreichbar. Starte den Server und versuche es erneut.",
    busy: "Geprüftes Demo-Bild wird geladen …",
    promptError: "Diese Idee ist nicht in der geprüften Offline-Demo. Wähle eine Idee aus der Liste.",
    previewTitle: "Deine Sticker-Vorschau",
    fixture: "DEMO · VORGEFERTIGT",
    previewHint: "Dieses Schwarz-Weiß-Bild ist eine geprüfte Vorlage. Es wurde nicht aus deinem Text erzeugt.",
    mockPrint: "Druck simulieren · nur Mock",
    cancel: "Idee abbrechen",
    startOver: "Neu beginnen",
    printConfirm: "Drucksimulation starten? Es wird kein Drucker angesprochen und kein Etikett gedruckt.",
    printed: "Drucksimulation abgeschlossen. Kein Drucker wurde angesprochen; es wurde kein Etikett gedruckt.",
    cancelled: "Idee abgebrochen. Es wurde nichts gedruckt.",
    printError: "Die Drucksimulation ist fehlgeschlagen. In dieser Demo ist kein physischer Drucker verfügbar.",
    errorTitle: "Vorgang nicht möglich",
    statusReady: "Demo bereit",
    statusUnavailable: "Dienst nicht verfügbar",
    reset: "Neue Idee starten",
    footer: "Für beaufsichtigte Tests durch Erwachsene · Live-KI deaktiviert",
    cancelRequest: "Anfrage abbrechen",
    settingsNav: "Einstellungen",
    diagnosticsNav: "Diagnose",
    startVoice: "Sprache aufnehmen",
    recordingTitle: "Sprachaufnahme",
    recordingIdle: "Eine Mikrofonberechtigung wurde noch nicht angefragt.",
    recordingTime: "Aufnahmezeit",
    holdToTalk: "Zum Sprechen halten",
    tapStart: "Aufnahme starten",
    tapStop: "Aufnahme stoppen",
    cancelCapture: "Abbrechen und verwerfen",
    micMeter: "Mikrofoneingangspegel",
    meterNotMeasured: "Pegel nicht gemessen",
    permissionRequest: "Warte auf Mikrofonfreigabe …",
    recordingNow: "Aufnahme · Audio bleibt nur im Arbeitsspeicher",
    micPermissionDenied: "Mikrofonfreigabe abgelehnt. Erlaube sie in den Browsereinstellungen und versuche es erneut; nichts wurde gespeichert.",
    micMissing: "Kein verwendbares Mikrofon gefunden. Schließe ein Mikrofon an oder wähle eines im Browser aus.",
    micBusy: "Das Mikrofon ist belegt oder nicht verfügbar. Schließe andere Apps und versuche es erneut.",
    recorderUnsupported: "Dieser Browser unterstützt keine Audioaufnahme. Nutze stattdessen die Texteingabe.",
    recordingFailure: "Aufnahme fehlgeschlagen. Es wurde kein Transkript erstellt; nutze die Texteingabe.",
    recordingDone: "Aufnahme beendet. Transkription ist NICHT KONFIGURIERT; Audio wurde verworfen und nirgendwohin gesendet.",
    recordingCancelled: "Aufnahme abgebrochen. Aufgenommenes Audio wurde verworfen.",
    textFallback: "Texteingabe (kein Transkript)",
    continueDemo: "Mit Vorschau fortfahren",
    requestCancelled: "Anfrage abgebrochen. Es wurden kein Transkript und kein Bild erstellt.",
    printPending: "Mock-Druckanfrage läuft; es ist kein physischer Drucker verbunden.",
    printRequestCancelled: "Mock-Druckanfrage abgebrochen. Kein Drucker wurde angesprochen.",
    settingsTitle: "Einstellungen & erster Start",
    firstRunTitle: "Prüfungen beim ersten Start",
    firstRunIntro: "Diese Nur-Lese-Prüfungen zeigen nur, was die App verifizieren kann. Eine Hardware-Inbetriebnahme fand nicht statt.",
    adultLocked: "Für den Zugriff auf die Verwaltung ist eine Anmeldung mit der Erwachsenen-PIN erforderlich.",
    adultLogin: "Anmeldung für Erwachsene",
    microphone: "Mikrofon",
    display: "Display & Touch",
    printer: "Drucker",
    localAsr: "Lokale Spracherkennung",
    provider: "Bildanbieter",
    outputSafety: "Bildsicherheitsprüfung",
    notTested: "NICHT GETESTET",
    notConfigured: "NICHT KONFIGURIERT",
    pinRequired: "PIN erforderlich",
    unavailableStatus: "NICHT VERFÜGBAR",
    refreshStatus: "Status aktualisieren",
    backHome: "Zurück zur Startseite",
    testMicrophone: "Mikrofon testen",
    diagnosticsTitle: "Diagnose",
    diagnosticsIntro: "Schreibgeschützter lokaler App-Status. Diese Seite bestätigt weder Hardware noch Kindersicherheit.",
    apiStatus: "Lokale App-API",
    apiAvailable: "Verfügbar (Status-Endpunkt antwortet)",
    apiUnavailable: "Nicht verfügbar (Status-Endpunkt antwortet nicht)",
    imageStatus: "Bildmodus",
    printStatus: "Physische Ausgabe",
    noPhysicalOutput: "Deaktiviert; kein Drucker wurde angesprochen",
    historyStatus: "Verlauf",
    adminStatus: "Administratorfunktionen",
    levelUnavailable: "Pegelanzeige ist in diesem Browser nicht verfügbar.",
    holdHint: "Gedrückt halten oder Tastatur verwenden. Die Aufnahme endet nach 15 Sekunden.",
    unsupportedAudio: "MediaRecorder ist hier nicht verfügbar. Texteingabe bleibt möglich.",
    maxLengthReached: "15-Sekunden-Limit erreicht. Es ist kein Transkript verfügbar.",
  },
} satisfies Record<Locale, Record<string, string | string[]>>;

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("Missing application root");

let locale: Locale = "en";
let health: Health | undefined;
let currentJob: StickerJob | undefined;
let printKey: string | undefined;
let pendingController: AbortController | undefined;
let requestInFlight = false;
let screen: "home" | "settings" | "diagnostics" | "recording" | "transcription" | "preview" = "home";
let activeRecording: RecordingController | undefined;
let cancelSpeech: (() => void) | undefined;
type MicrophoneStatus =
  | "not-tested"
  | "permission-granted"
  | "permission-denied"
  | "missing"
  | "busy"
  | "unsupported"
  | "failed";
let microphoneStatus: MicrophoneStatus = "not-tested";
let displayObservation = "";

function discardSpeech() {
  activeRecording?.cancel();
  cancelSpeech?.();
  if (screen === "transcription") {
    pendingController?.abort();
    renderHome();
  }
}
document.addEventListener("visibilitychange", () => { if (document.hidden) discardSpeech(); });
window.addEventListener("pagehide", discardSpeech);

function text(key: keyof (typeof translations)["en"]): string {
  const value = translations[locale][key];
  return Array.isArray(value) ? value.join(", ") : value;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const replacements: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return replacements[char] ?? char;
  });
}

function setLanguage(next: Locale): void {
  locale = next;
  document.documentElement.lang = next;
  render();
  updateHealthStatus();
}

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as ApiError;
    return body.error?.message || text("unavailable");
  } catch {
    return text("unavailable");
  }
}

async function checkHealth(): Promise<void> {
  try {
    const response = await fetch("/api/health", { headers: { Accept: "application/json" } });
    health = response.ok ? (await response.json()) as Health : undefined;
  } catch {
    health = undefined;
  }
  if (screen === "settings") renderSettings();
  else if (screen === "diagnostics") renderDiagnostics();
  else updateHealthStatus();
}

function updateHealthStatus(): void {
  const demoStatus = document.querySelector<HTMLElement>("#demo-status");
  const speechStatus = document.querySelector<HTMLElement>("#speech-status");
  if (demoStatus) demoStatus.textContent = health ? text("statusReady") : text("statusUnavailable");
  if (speechStatus) {
    speechStatus.textContent = speechStatusLabel();
  }

  const microphone = document.querySelector<HTMLElement>("#home-microphone-status");
  if (microphone) microphone.textContent = microphoneStatusText();
}

function speechStatusLabel(): string {
  if (!health) return text("notTested");
  return health.asr.available ? (locale === "de" ? "Verfügbar" : "Available") : text("notConfigured");
}

function renderHome(message = ""): void {
  currentJob = undefined;
  printKey = undefined;
  screen = "home";
  const samples = translations[locale].fixtures as string[];
  app!.innerHTML = `
    <main class="shell home">
      <header class="topbar">
        <a class="brand" href="/" aria-label="Sticker Box home"><span class="brand-mark" aria-hidden="true">✳</span> sticker box</a>
        <div class="top-actions">
          <label class="language-picker">${text("language")}
            <select id="language" aria-label="${text("language")}">
              <option value="en" ${locale === "en" ? "selected" : ""}>English</option>
              <option value="de" ${locale === "de" ? "selected" : ""}>Deutsch</option>
            </select>
          </label>
          <button class="button button-quiet" id="open-settings" type="button">${text("settingsNav")}</button>
          <button class="button button-quiet" id="open-diagnostics" type="button">${text("diagnosticsNav")}</button>
        </div>
      </header>
      <section class="studio" aria-labelledby="studio-title">
        <div class="hero-copy">
          <div class="mode-pill"><span class="status-dot"></span>${text("mode")}</div>
          <h1 id="studio-title">${text("title")}</h1>
          <p class="lede">${text("intro")}</p>
          <div class="voice-panel">
            <button class="talk-disc" id="home-hold" type="button" aria-label="${text("holdToTalk")}">
              <span class="mic-symbol" aria-hidden="true"><i></i></span><strong>${text("holdToTalk")}</strong>
            </button>
            <div><strong>${locale === "de" ? "Bis zu 15 Sekunden" : "Up to 15 seconds"}</strong>
            <button class="button button-secondary" id="open-recording" type="button">${text("tapStart")}</button></div>
          </div>
          <p class="home-status"><span id="demo-status">${health ? text("statusReady") : text("statusUnavailable")}</span><span>${text("localAsr")} · <b id="speech-status">${speechStatusLabel()}</b></span></p>
        </div>
        <section class="work-area" aria-labelledby="idea-label">
        <form id="idea-form" class="idea-form">
          <label id="idea-label" for="idea">${text("ideaLabel")}</label>
          <textarea id="idea" name="prompt" maxlength="120" rows="2" placeholder="${text("ideaPlaceholder")}" required autocomplete="off"></textarea>
          <div class="form-actions"><span class="char-count" id="char-count">0 / 120</span><button class="button button-secondary" id="abort-request" type="button" hidden>${text("cancelRequest")}</button><button class="button button-primary" id="make" type="submit">${text("make")} <span aria-hidden="true">→</span></button></div>
          <p id="form-message" class="form-message" role="alert">${escapeHtml(message)}</p>
        </form>
        <div class="ideas">
          <p class="section-label">${text("ideas")}</p>
          <div class="idea-chips">${samples.map((sample) => `<button type="button" class="idea-chip" data-prompt="${escapeHtml(sample)}">${escapeHtml(sample)}</button>`).join("")}</div>
        </div>
        </section>
      </section>
      <footer>${text("footer")}</footer>
    </main>`;

  document.querySelector<HTMLSelectElement>("#language")!.addEventListener("change", (event) => {
    setLanguage((event.currentTarget as HTMLSelectElement).value as Locale);
  });
  document.querySelector<HTMLButtonElement>("#open-settings")!.addEventListener("click", renderSettings);
  document.querySelector<HTMLButtonElement>("#open-diagnostics")!.addEventListener("click", renderDiagnostics);
  document.querySelector<HTMLButtonElement>("#open-recording")!.addEventListener("click", () => {
    renderRecording();
    document.querySelector<HTMLButtonElement>("#toggle-recording")!.click();
  });
  const homeHold = document.querySelector<HTMLButtonElement>("#home-hold")!;
  const startHomeHold = (pointerId?: number, key?: string) => {
    renderRecording();
    document.querySelector<HTMLButtonElement>("#toggle-recording")!.click();
    const controller = activeRecording;
    const cleanup = new AbortController();
    const release = (discard: boolean) => {
      cleanup.abort();
      if (discard) controller?.cancel();
      else controller?.stop();
    };
    const options = { signal: cleanup.signal };
    if (pointerId !== undefined) {
      window.addEventListener("pointerup", e => { if (e.pointerId === pointerId) release(false); }, options);
      window.addEventListener("pointercancel", e => { if (e.pointerId === pointerId) release(true); }, options);
    } else {
      window.addEventListener("keyup", e => { if (e.key === key) { e.preventDefault(); release(false); } }, options);
    }
    window.addEventListener("blur", () => release(true), options);
  };
  homeHold.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    event.preventDefault();
    startHomeHold(event.pointerId);
  });
  homeHold.addEventListener("keydown", event => {
    if (event.repeat || ![" ", "Enter"].includes(event.key)) return;
    event.preventDefault();
    startHomeHold(undefined, event.key);
  });
  const form = document.querySelector<HTMLFormElement>("#idea-form")!;
  const input = document.querySelector<HTMLTextAreaElement>("#idea")!;
  const count = document.querySelector<HTMLSpanElement>("#char-count")!;
  input.addEventListener("input", () => (count.textContent = `${input.value.length} / 120`));
  document.querySelector<HTMLButtonElement>("#abort-request")!.addEventListener("click", () => {
    pendingController?.abort();
  });
  document.querySelectorAll<HTMLButtonElement>("[data-prompt]").forEach((button) => {
    button.addEventListener("click", () => {
      input.value = button.dataset.prompt ?? "";
      count.textContent = `${input.value.length} / 120`;
      input.focus();
    });
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void submitIdea(input.value);
  });
}

function microphoneStatusText(): string {
  const statuses: Record<MicrophoneStatus, string> = {
    "not-tested": text("notTested"),
    "permission-granted": locale === "de" ? "Browserzugriff erlaubt" : "Browser permission granted",
    "permission-denied": locale === "de" ? "NICHT VERFÜGBAR · Zugriff abgelehnt" : "UNAVAILABLE · permission denied",
    missing: locale === "de" ? "NICHT VERFÜGBAR · kein Mikrofon" : "UNAVAILABLE · microphone missing",
    busy: locale === "de" ? "NICHT VERFÜGBAR · Mikrofon belegt" : "UNAVAILABLE · microphone busy",
    unsupported: locale === "de" ? "NICHT VERFÜGBAR · Browseraufnahme fehlt" : "UNAVAILABLE · recorder unsupported",
    failed: text("unavailableStatus"),
  };
  return statuses[microphoneStatus];
}

function setupRow(title: string, status: string, detail: string): string {
  return `<article class="setup-row"><div><strong>${escapeHtml(title)}</strong><p>${escapeHtml(detail)}</p></div><span class="state-label">${escapeHtml(status)}</span></article>`;
}

function renderSettings(): void {
  screen = "settings";
  app!.innerHTML = `
    <main class="shell">
      <header class="topbar">
        <a class="brand" href="/" aria-label="Sticker Box home"><span class="brand-mark" aria-hidden="true">✳</span> sticker box</a>
        <div class="top-actions">
          <button class="button button-quiet" id="settings-diagnostics" type="button">${text("diagnosticsNav")}</button>
          <button class="button button-quiet" id="settings-home" type="button">${text("backHome")}</button>
        </div>
      </header>
      <section class="surface-page">
        <div class="mode-pill"><span class="status-dot"></span>${text("mode")}</div>
        <h1>${text("settingsTitle")}</h1>
        <p class="lede">${text("firstRunIntro")}</p>
        <section class="surface-card" aria-labelledby="first-run-heading">
          <div class="surface-heading">
            <div><p class="eyebrow">${text("firstRunTitle")}</p><h2 id="first-run-heading">${health ? text("apiAvailable") : text("apiUnavailable")}</h2></div>
            <button class="button button-secondary" id="refresh-settings" type="button">${text("refreshStatus")}</button>
          </div>
          <div class="setup-list">
            ${setupRow(text("microphone"), microphoneStatusText(), text("micBody"))}
            ${setupRow(text("display"), displayObservation || text("notTested"), `${innerWidth} × ${innerHeight} CSS px`)}
            ${setupRow(text("printer"), text("notTested"), locale === "de" ? "Kein Druckertest ausgeführt; physische Ausgabe bleibt deaktiviert." : "No printer test was run; physical output remains disabled.")}
            ${setupRow(text("localAsr"), speechStatusLabel(), health?.asr.message ?? text("unavailableStatus"))}
            ${setupRow(text("provider"), "MOCK · LIVE DISABLED", locale === "de" ? "Nur geprüfte Offline-Vorlagen; keine Anbieter-Zugangsdaten konfiguriert." : "Reviewed offline fixtures only; no provider credentials configured.")}
            ${setupRow(text("outputSafety"), text("unavailableStatus"), health?.moderation.message ?? text("unavailableStatus"))}
          </div>
          <div class="surface-actions"><button class="button button-secondary" id="settings-test-mic" type="button">${text("testMicrophone")}</button>
            <button class="button button-secondary" id="test-display" type="button">${locale === "de" ? "Eingabe testen" : "Test display input"}</button>
          </div><div id="display-targets" hidden></div>
        </section>
        <aside class="locked-notice" role="note"><p>${text("adultLocked")}</p><a href="/adult.html">${text("adultLogin")}</a></aside>
      </section>
      <footer>${text("footer")}</footer>
    </main>`;
  document.querySelector<HTMLButtonElement>("#settings-home")!.addEventListener("click", () => renderHome());
  document.querySelector<HTMLButtonElement>("#settings-diagnostics")!.addEventListener("click", renderDiagnostics);
  document.querySelector<HTMLButtonElement>("#refresh-settings")!.addEventListener("click", () => void checkHealth());
  document.querySelector<HTMLButtonElement>("#settings-test-mic")!.addEventListener("click", renderRecording);
  document.querySelector<HTMLButtonElement>("#test-display")!.addEventListener("click", () => {
    const area = document.querySelector<HTMLElement>("#display-targets")!;
    area.hidden = false;
    area.replaceChildren();
    const types = new Set<string>();
    for (let n = 1; n <= 4; n++) {
      const target = document.createElement("button");
      target.type = "button";
      target.className = "button button-secondary";
      target.textContent = `${locale === "de" ? "Ziel" : "Target"} ${n}`;
      target.addEventListener("click", e => {
        const type = e instanceof PointerEvent && e.pointerType ? e.pointerType : "keyboard";
        types.add(type);
        target.disabled = true;
        if (area.querySelector("button:enabled")) return;
        displayObservation = (locale === "de" ? "4 Eingaben erfasst · " : "4 targets activated · ") + [...types].join(", ");
        renderSettings();
      });
      area.append(target);
    }
    area.querySelector("button")!.focus();
  });
}

function renderDiagnostics(): void {
  screen = "diagnostics";
  app!.innerHTML = `
    <main class="shell">
      <header class="topbar">
        <a class="brand" href="/" aria-label="Sticker Box home"><span class="brand-mark" aria-hidden="true">✳</span> sticker box</a>
        <div class="top-actions">
          <button class="button button-quiet" id="diagnostics-settings" type="button">${text("settingsNav")}</button>
          <button class="button button-quiet" id="diagnostics-home" type="button">${text("backHome")}</button>
        </div>
      </header>
      <section class="surface-page">
        <div class="mode-pill"><span class="status-dot"></span>${text("mode")}</div>
        <h1>${text("diagnosticsTitle")}</h1>
        <p class="lede">${text("diagnosticsIntro")}</p>
        <section class="surface-card" aria-label="${text("diagnosticsTitle")}">
          <div class="surface-heading">
            <div><p class="eyebrow">${text("apiStatus")}</p><h2>${health ? text("apiAvailable") : text("apiUnavailable")}</h2></div>
            <button class="button button-secondary" id="refresh-diagnostics" type="button">${text("refreshStatus")}</button>
          </div>
          <div class="setup-list">
            ${setupRow(text("microphone"), microphoneStatusText(), text("micBody"))}
            ${setupRow(text("display"), displayObservation || text("notTested"), `${innerWidth} × ${innerHeight} CSS px`)}
            ${setupRow(text("printer"), text("notTested"), text("noPhysicalOutput"))}
            ${setupRow(text("localAsr"), speechStatusLabel(), health?.asr.message ?? text("unavailableStatus"))}
            ${setupRow(text("imageStatus"), "MOCK · OFFLINE", locale === "de" ? "Nur geprüfte, vorgefertigte Vorlagen; keine Live-Anfragen." : "Reviewed pre-generated fixtures only; no live requests.")}
            ${setupRow(text("outputSafety"), text("unavailableStatus"), health?.moderation.message ?? text("unavailableStatus"))}
            ${setupRow(text("printStatus"), text("noPhysicalOutput"), health?.printing.mode ?? text("unavailableStatus"))}
            ${setupRow(text("historyStatus"), locale === "de" ? "Standardmäßig aus" : "Off by default", text("adultLocked"))}
            ${setupRow(text("adminStatus"), text("pinRequired"), text("adultLogin"))}
          </div>
        </section>
        <p class="safety-note"><span aria-hidden="true">ⓘ</span> ${text("adultLocked")}</p>
      </section>
      <footer>${text("footer")}</footer>
    </main>`;
  document.querySelector<HTMLButtonElement>("#diagnostics-home")!.addEventListener("click", () => renderHome());
  document.querySelector<HTMLButtonElement>("#diagnostics-settings")!.addEventListener("click", renderSettings);
  document.querySelector<HTMLButtonElement>("#refresh-diagnostics")!.addEventListener("click", () => void checkHealth());
}

function recordingFailureMessage(failure?: RecordingFailure): string {
  if (failure === "permission-denied") return text("micPermissionDenied");
  if (failure === "microphone-missing") return text("micMissing");
  if (failure === "microphone-busy") return text("micBusy");
  if (failure === "recorder-unsupported") return text("recorderUnsupported");
  return text("recordingFailure");
}

function startLevelMeter(stream: MediaStream): () => void {
  const meter = document.querySelector<HTMLElement>("#level-meter");
  const fill = document.querySelector<HTMLElement>("#level-fill");
  const status = document.querySelector<HTMLElement>("#meter-status");
  if (!meter || !fill || !status) return () => undefined;
  if (typeof window.AudioContext !== "function") {
    status.textContent = text("levelUnavailable");
    meter.setAttribute("aria-valuenow", "0");
    return () => undefined;
  }

  let context: AudioContext;
  let frame = 0;
  try {
    context = new window.AudioContext();
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    status.textContent = text("meterNotMeasured");
    const measure = () => {
      if (!meter.isConnected) return;
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) {
        const normalized = (sample - 128) / 128;
        sum += normalized * normalized;
      }
      const level = Math.min(100, Math.round(Math.sqrt(sum / samples.length) * 260));
      meter.setAttribute("aria-valuenow", String(level));
      fill.style.width = `${level}%`;
      status.textContent = `${text("micMeter")}: ${level}%`;
      frame = requestAnimationFrame(measure);
    };
    if (context.state === "suspended") {
      status.textContent = text("levelUnavailable");
      void context.resume().then(() => {
        if (context.state === "running" && meter.isConnected) {
          status.textContent = text("meterNotMeasured");
          frame = requestAnimationFrame(measure);
        }
      }).catch(() => {
        if (meter.isConnected) status.textContent = text("levelUnavailable");
      });
    } else {
      frame = requestAnimationFrame(measure);
    }
    return () => {
      cancelAnimationFrame(frame);
      source.disconnect();
      analyser.disconnect();
      void context.close().catch(() => undefined);
    };
  } catch {
    status.textContent = text("levelUnavailable");
    meter.setAttribute("aria-valuenow", "0");
    return () => undefined;
  }
}

function updateRecordingControls(state: RecordingState, failure?: RecordingFailure): void {
  const status = document.querySelector<HTMLElement>("#recording-status");
  const startStop = document.querySelector<HTMLButtonElement>("#toggle-recording");
  if (status) {
    if (state === "requesting") status.textContent = text("permissionRequest");
    else if (state === "recording") status.textContent = text("recordingNow");
    else if (state === "cancelled") status.textContent = text("recordingCancelled");
    else if (state === "error") status.textContent = recordingFailureMessage(failure);
  }
  if (startStop) {
    startStop.textContent = state === "recording" ? text("tapStop") : text("tapStart");
    startStop.disabled = state === "requesting";
  }
  document.querySelector<HTMLElement>(".recording-indicator")?.classList.toggle("active", state === "recording");
  document.querySelector<HTMLButtonElement>("#hold-to-talk")?.setAttribute(
    "aria-pressed",
    state === "recording" ? "true" : "false",
  );
}

function renderRecording(): void {
  cancelSpeech?.();
  screen = "recording";
  const captureAudio = health?.asr.available === true;
  let reachedLimit = false;
  app!.innerHTML = `
    <main class="shell">
      <header class="topbar">
        <a class="brand" href="/" aria-label="Sticker Box home"><span class="brand-mark" aria-hidden="true">✳</span> sticker box</a>
        <button class="button button-quiet" id="recording-home" type="button">${text("backHome")}</button>
      </header>
      <section class="surface-page recording-page">
        <div class="mode-pill"><span class="status-dot"></span>${text("recordingTitle")} · ${text("mode")}</div>
        <h1>${text("recordingTitle")}</h1>
        <p class="lede">${text("holdHint")}</p>
        <div class="recording-card">
          <div class="recording-indicator" aria-hidden="true"><span></span></div>
          <p id="recording-status" role="status">${text("recordingIdle")}</p>
          <label>${text("microphone")} <select id="recording-microphone">
            <option value="">${locale === "de" ? "Systemstandard" : "System default"}</option>
          </select></label>
          <p class="elapsed" id="elapsed-time" role="timer" aria-label="${text("recordingTime")}" aria-live="polite">0.0 / 15.0 s</p>
          <div class="meter-label"><span>${text("micMeter")}</span><span id="meter-status">${text("meterNotMeasured")}</span></div>
          <div id="level-meter" class="level-meter" role="meter" aria-label="${text("micMeter")}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="level-fill"></span></div>
          <div class="recording-controls">
            <button class="button button-primary hold-button" id="hold-to-talk" type="button" aria-pressed="false">${text("holdToTalk")}</button>
            <button class="button button-secondary" id="toggle-recording" type="button">${text("tapStart")}</button>
            <button class="button button-quiet" id="cancel-recording" type="button">${text("cancelCapture")}</button>
          </div>
          <p class="form-message" id="recording-note" role="status">${text("micBody")}</p>
        </div>
      </section>
      <footer>${text("footer")}</footer>
    </main>`;

  let elapsedBase = 0;
  let meterClose: (() => void) | undefined;
  const elapsed = document.querySelector<HTMLElement>("#elapsed-time")!;
  const microphone = document.querySelector<HTMLSelectElement>("#recording-microphone")!;
  const listMicrophones = async () => {
    try {
      const inputs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "audioinput" && d.deviceId);
      if (!microphone.isConnected) return;
      const selected = microphone.value;
      microphone.length = 1;
      inputs.forEach((device, i) => microphone.add(new Option(device.label || `${text("microphone")} ${i + 1}`, device.deviceId)));
      microphone.value = selected;
    } catch { /* The system default does not require enumeration. */ }
  };
  void listMicrophones();
  const controller = new RecordingController({
    captureAudio,
    onState: (state, failure, audio) => {
      updateRecordingControls(state, failure);
      microphone.disabled = state === "recording" || state === "requesting";
      if (state === "requesting") {
        activeRecording = controller;
        reachedLimit = false;
        elapsedBase = 0;
        elapsed.textContent = "0.0 / 15.0 s";
      }
      if (state === "recording") microphoneStatus = "permission-granted";
      if (state === "error") {
        microphoneStatus = failure === "permission-denied" ? "permission-denied"
          : failure === "microphone-missing" ? "missing"
            : failure === "microphone-busy" ? "busy"
              : failure === "recorder-unsupported" ? "unsupported" : "failed";
      }
      if (state === "cancelled") {
        const note = document.querySelector<HTMLElement>("#recording-note");
        if (note) note.textContent = text("recordingCancelled");
      }
      if (state === "completed") {
        microphoneStatus = "permission-granted";
        activeRecording = undefined;
        if (audio) void recognizeRecording(audio);
        else renderTranscription(captureAudio ? text("speechFailed") : reachedLimit ? text("maxLengthReached") : text("recordingDone"));
      }
      if (state === "cancelled" || state === "error") activeRecording = undefined;
    },
    onElapsed: (value) => {
      elapsedBase = value;
      elapsed.textContent = `${(value / 1000).toFixed(1)} / 15.0 s`;
    },
    onLimitReached: () => {
      reachedLimit = true;
      const note = document.querySelector<HTMLElement>("#recording-note");
      if (note && !captureAudio) note.textContent = text("maxLengthReached");
    },
    onStreamReady: (stream) => {
      void listMicrophones();
      meterClose = startLevelMeter(stream);
    },
    onStreamEnd: () => {
      meterClose?.();
      meterClose = undefined;
      const fill = document.querySelector<HTMLElement>("#level-fill");
      if (fill) fill.style.width = "0%";
      elapsed.textContent = `${(elapsedBase / 1000).toFixed(1)} / 15.0 s`;
    },
  });
  const startOrStop = () => {
    if (controller.currentState === "recording") controller.stop();
    else if (controller.currentState !== "requesting") void controller.start(microphone.value);
  };
  const hold = document.querySelector<HTMLButtonElement>("#hold-to-talk")!;
  let holdActive = false;
  const finishHold = (cancel = false) => {
    if (!holdActive) return;
    holdActive = false;
    if (cancel) controller.cancel();
    else controller.stop();
  };
  hold.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || holdActive) return;
    event.preventDefault();
    holdActive = true;
    try {
      hold.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is optional; the global release handlers remain active.
    }
    startOrStop();
  });
  hold.addEventListener("pointerup", () => finishHold(false));
  hold.addEventListener("pointercancel", () => finishHold(true));
  hold.addEventListener("lostpointercapture", () => finishHold(true));
  hold.addEventListener("keydown", (event) => {
    if ((event.key === " " || event.key === "Enter") && !event.repeat) {
      event.preventDefault();
      holdActive = true;
      startOrStop();
    }
  });
  hold.addEventListener("keyup", (event) => {
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      finishHold(false);
    }
  });
  hold.addEventListener("blur", () => finishHold(true));
  document.querySelector<HTMLButtonElement>("#toggle-recording")!.addEventListener("click", startOrStop);
  document.querySelector<HTMLButtonElement>("#cancel-recording")!.addEventListener("click", () => {
    controller.cancel();
    renderHome(text("recordingCancelled"));
  });
  document.querySelector<HTMLButtonElement>("#recording-home")!.addEventListener("click", () => {
    controller.cancel();
    renderHome(text("recordingCancelled"));
  });
}

async function recognizeRecording(audio: Blob) {
  const controller = new AbortController();
  const headers = { "x-recording-id": crypto.randomUUID(), "x-recording-language": locale };
  const cancel = () => {
    cancelSpeech = undefined;
    controller.abort();
    void fetch("/api/asr", { method: "DELETE", headers, keepalive: true }).catch(() => undefined);
  };
  cancelSpeech = cancel;
  const timer = setTimeout(() => {
    if (cancelSpeech !== cancel) return;
    cancel();
    renderTranscription(text("speechTimeout"));
  }, ASR_TIMEOUT_MS + 3000);
  renderTranscription(text("transcribing"), "", true);
  try {
    const response = await fetch("/api/asr", { method: "POST", headers, body: audio, signal: controller.signal });
    const body = await response.json();
    if (cancelSpeech !== cancel) return;
    if (!response.ok || typeof body.transcript !== "string" || !body.transcript || body.transcript.length > 120) {
      renderTranscription(text(response.status === 504 ? "speechTimeout" : response.status === 429 ? "speechBusy"
        : response.status === 415 ? "speechFormat" : body.error?.code === "asr_unavailable" ? "speechUnavailable"
        : body.error?.code === "asr_not_reviewed" ? "speechRefused" : "speechFailed"));
      return;
    }
    const time = typeof body.elapsedMs === "number" ? ` (${(body.elapsedMs / 1000).toFixed(1)} s)` : "";
    renderTranscription(text("reviewSpeech") + time, body.transcript);
  } catch {
    if (cancelSpeech === cancel) renderTranscription(text("speechFailed"));
  } finally {
    clearTimeout(timer);
    if (cancelSpeech === cancel) cancelSpeech = undefined;
  }
}

function renderTranscription(message: string, transcript = "", busy = false): void {
  screen = "transcription";
  app!.innerHTML = `
    <main class="shell">
      <header class="topbar">
        <a class="brand" href="/" aria-label="Sticker Box home"><span class="brand-mark" aria-hidden="true">✳</span> sticker box</a>
        <button class="button button-quiet" id="transcription-home" type="button">${text("backHome")}</button>
      </header>
      <section class="surface-page">
        <div class="mode-pill"><span class="status-dot"></span>${text("mode")}</div>
        <h1>${text(busy ? "transcribing" : transcript ? "reviewSpeech" : "textFallback")}</h1>
        <div class="locked-notice" role="status"><strong>${escapeHtml(message)}</strong><p>${text("micBody")}</p></div>
        <form id="fallback-form" class="idea-form fallback-form">
          <label for="fallback-idea">${text(transcript ? "reviewSpeech" : "textFallback")}</label>
          <textarea id="fallback-idea" maxlength="120" rows="2" placeholder="${text("ideaPlaceholder")}" required autocomplete="off"></textarea>
          <div class="form-actions"><span class="char-count">MAX 120</span><button class="button button-secondary" id="abort-fallback" type="button" hidden>${text("cancelRequest")}</button><button class="button button-primary" id="fallback-submit" type="submit">${text(transcript ? "confirmSpeech" : "continueDemo")} <span aria-hidden="true">→</span></button></div>
          <p id="fallback-message" class="form-message" role="alert"></p>
        </form>
        <div class="surface-actions"><button class="button button-secondary" id="record-again" type="button">${text("startVoice")}</button></div>
      </section>
      <footer>${text("footer")}</footer>
    </main>`;
  document.querySelector<HTMLButtonElement>("#transcription-home")!.addEventListener("click", () => {
    cancelSpeech?.();
    renderHome();
  });
  document.querySelector<HTMLButtonElement>("#record-again")!.addEventListener("click", renderRecording);
  if (busy) {
    document.querySelector("#fallback-form")!.remove();
    document.querySelector("#transcription-home")!.textContent = text("cancelRequest");
    return;
  }
  document.querySelector<HTMLTextAreaElement>("#fallback-idea")!.value = transcript;
  document.querySelector<HTMLButtonElement>("#abort-fallback")!.addEventListener("click", () => pendingController?.abort());
  document.querySelector<HTMLFormElement>("#fallback-form")!.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = document.querySelector<HTMLTextAreaElement>("#fallback-idea")!;
    void submitIdea(input.value, "#fallback-submit", "#fallback-message", "#abort-fallback");
  });
}

function renderPreview(job: StickerJob, message = ""): void {
  screen = "preview";
  currentJob = job;
  const cancelled = job.status === "cancelled";
  const mocked = job.status === "mocked";
  const image = !cancelled && !mocked;
  app!.innerHTML = `
    <main class="shell">
      <header class="topbar">
        <a class="brand" href="/" aria-label="Sticker Box home"><span class="brand-mark" aria-hidden="true">✳</span> sticker box</a>
        <button class="button button-quiet" id="start-over" type="button">${text("startOver")}</button>
      </header>
      <section class="preview-layout">
        <div class="preview-copy">
          <div class="mode-pill"><span class="status-dot"></span>${text("mode")}</div>
          <p class="eyebrow">${text("previewTitle")}</p>
          <h1>${escapeHtml(job.fixture.title)}</h1>
          <p class="lede">${image ? (locale === "de" ? "Simuliertes Etikett · 50 × 50 mm · 203 dpi" : "Demo label · 50 × 50 mm · 203 dpi") : escapeHtml(message || (cancelled ? text("cancelled") : text("printed")))}</p>
          <div class="preview-actions">
            ${image ? `<button class="button button-primary" id="mock-print" type="button" disabled>${text("mockPrint")}</button>` : ""}
            ${image ? `<a class="button button-quiet" href="/adult.html#${encodeURIComponent(job.id)}">${locale === "de" ? "Druckvorschau für Erwachsene" : "Adult printer preview"}</a>` : ""}
            ${image ? `<button class="button button-secondary" id="abort-print" type="button" hidden>${text("cancelRequest")}</button>` : ""}
            ${image ? `<button class="button button-secondary" id="cancel-job" type="button">${text("cancel")}</button>` : ""}
            ${image ? "" : `<button class="button button-secondary" id="start-again" type="button">${text("reset")}</button>`}
          </div>
          <p class="form-message" role="status">${image ? escapeHtml(message) : ""}</p>
        </div>
        <div class="art-card">
          ${image ? `<img class="sticker-art" src="${escapeHtml(job.fixture.previewUrl)}" alt="${escapeHtml(job.fixture.title)}" />` : `<div class="result-state"><span aria-hidden="true">${cancelled ? "↶" : "✓"}</span></div>`}
          <span class="art-caption">${text("fixture")}</span>
        </div>
      </section>
      <footer>${text("footer")}</footer>
    </main>`;

  const raster = document.querySelector<HTMLImageElement>(".sticker-art");
  const mockPrint = document.querySelector<HTMLButtonElement>("#mock-print");
  if (raster && mockPrint) {
    const ready = () => { mockPrint.disabled = raster.naturalWidth === 0; };
    raster.addEventListener("load", ready);
    raster.addEventListener("error", () => {
      mockPrint.disabled = true;
      document.querySelector<HTMLElement>(".preview-copy .form-message")!.textContent = text("unavailable");
    });
    if (raster.complete) ready();
  }
  document.querySelector<HTMLButtonElement>("#start-over")?.addEventListener("click", async () => {
    if (image) {
      await cancelJob(job);
      if (currentJob?.status !== "cancelled") return;
    }
    renderHome();
  });
  document.querySelector<HTMLButtonElement>("#start-again")?.addEventListener("click", () => renderHome());
  document.querySelector<HTMLButtonElement>("#mock-print")?.addEventListener("click", () => void simulatePrint(job));
  document.querySelector<HTMLButtonElement>("#cancel-job")?.addEventListener("click", () => void cancelJob(job));
  document.querySelector<HTMLButtonElement>("#abort-print")?.addEventListener("click", () => pendingController?.abort());
}

async function submitIdea(
  prompt: string,
  submitSelector = "#make",
  messageSelector = "#form-message",
  abortSelector = "#abort-request",
): Promise<void> {
  if (requestInFlight) return;
  const submitButton = document.querySelector<HTMLButtonElement>(submitSelector);
  const message = document.querySelector<HTMLParagraphElement>(messageSelector);
  const abortButton = document.querySelector<HTMLButtonElement>(abortSelector);
  const submitLabel = submitButton?.textContent ?? text("make");
  const navigationButtons = [...document.querySelectorAll<HTMLButtonElement>(
    "#open-settings, #open-diagnostics, #home-hold, #open-recording, #transcription-home, #record-again",
  )];
  const normalized = prompt.trim();
  if (!normalized) {
    message!.textContent = text("promptError");
    return;
  }

  requestInFlight = true;
  const controller = new AbortController();
  pendingController = controller;
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = text("busy");
  }
  if (abortButton) abortButton.hidden = false;
  for (const button of navigationButtons) button.disabled = true;
  if (message) message.textContent = "";
  const payload: CreateJobRequest = {
    requestId: crypto.randomUUID(),
    prompt: normalized,
    locale,
  };
  try {
    const response = await fetch("/api/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) {
      if (response.status === 422) {
        const input = document.querySelector<HTMLTextAreaElement>("#idea, #fallback-idea");
        if (input) input.value = "";
        const count = document.querySelector("#char-count");
        if (count) count.textContent = "0 / 120";
      }
      message!.textContent = response.status === 422 ? text("promptError") : await readError(response);
      return;
    }
    const job = (await response.json()) as StickerJob;
    if (controller.signal.aborted || !submitButton?.isConnected) return;
    renderPreview(job);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      if (message?.isConnected) message.textContent = text("requestCancelled");
      return;
    }
    if (message?.isConnected) message.textContent = text("unavailable");
  } finally {
    requestInFlight = false;
    pendingController = undefined;
    if (submitButton?.isConnected) {
      submitButton.disabled = false;
      submitButton.textContent = submitLabel;
    }
    if (abortButton?.isConnected) abortButton.hidden = true;
    for (const button of navigationButtons) {
      if (button.isConnected) button.disabled = false;
    }
  }
}

async function cancelJob(job: StickerJob): Promise<void> {
  try {
    const response = await fetch(`/api/jobs/${encodeURIComponent(job.id)}/cancel`, { method: "POST" });
    if (!response.ok) throw new Error("cancel");
    renderPreview((await response.json()) as StickerJob, text("cancelled"));
  } catch {
    renderPreview(job, text("unavailable"));
  }
}

async function simulatePrint(job: StickerJob): Promise<void> {
  if (pendingController) return;
  if (!window.confirm(text("printConfirm"))) return;
  const button = document.querySelector<HTMLButtonElement>("#mock-print");
  const abortButton = document.querySelector<HTMLButtonElement>("#abort-print");
  const cancelJobButton = document.querySelector<HTMLButtonElement>("#cancel-job");
  const message = document.querySelector<HTMLElement>(".preview-copy .form-message");
  const controller = new AbortController();
  pendingController = controller;
  if (button) {
    button.disabled = true;
    button.textContent = text("busy");
  }
  if (cancelJobButton) cancelJobButton.disabled = true;
  document.querySelector<HTMLButtonElement>("#start-over")!.disabled = true;
  if (abortButton) abortButton.hidden = false;
  if (message) message.textContent = text("printPending");
  try {
    const response = await fetch(`/api/jobs/${encodeURIComponent(job.id)}/print`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idempotencyKey: printKey ??= crypto.randomUUID() }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(await readError(response));
    const result = (await response.json()) as PrintResult;
    if (result.physicalOutput !== false || result.status !== "mocked") throw new Error("unexpected-print-mode");
    renderPreview({ ...job, status: "mocked", fixture: { ...job.fixture, previewUrl: "" } }, `${text("printed")} ${result.mockPrintId}`);
  } catch (error) {
    try {
      const response = await fetch(`/api/jobs/${encodeURIComponent(job.id)}`, { signal: AbortSignal.timeout(3000) });
      if (response.ok) {
        const actual = await response.json() as StickerJob;
        if (actual.status !== "preview") { renderPreview(actual); return; }
      }
    } catch { /* The same idempotency key is retained if the adult retries. */ }
    renderPreview(job, error instanceof Error && error.name === "AbortError"
      ? text("printRequestCancelled") : error instanceof Error && error.message.includes("limit") ? error.message : text("printError"));
  } finally {
    if (pendingController === controller) pendingController = undefined;
  }
}

function render(): void {
  if (currentJob && (currentJob.status === "cancelled" || currentJob.status === "mocked")) {
    renderPreview(currentJob);
    return;
  }
  renderHome();
}

render();
void checkHealth();
