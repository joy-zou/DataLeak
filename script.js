const defaultSettings = {
  mapLocation: false,
  accountPrivacy: true,
  connectedApps: true,
  searchHistory: true,
  contacts: false,
  adPreferences: true,
  loggedInLocations: true,
};

const settingsByInput = [
  ["mapLocation", "contacts", "loggedInLocations"],
  ["accountPrivacy", "connectedApps"],
  ["searchHistory", "adPreferences"],
];

const settingNodes = [...document.querySelectorAll(".setting-node")];
const routeNodes = Object.fromEntries(
  Object.keys(defaultSettings).map((setting) => [
    setting,
    {
      inputRoute: document.getElementById(`route-${setting}-input`),
      outputRoute: document.getElementById(`route-${setting}-output`),
      inputStream: document.getElementById(`stream-input-${setting}`),
      outputStream: document.getElementById(`stream-output-${setting}`),
      node: document.querySelector(`[data-setting="${setting}"]`),
    },
  ]),
);

const diagram = document.getElementById("flow-diagram");
const settingOrder = [
  "contacts",
  "loggedInLocations",
  "mapLocation",
  "accountPrivacy",
  "connectedApps",
  "searchHistory",
  "adPreferences",
];
const firstAccessor = diagram.querySelector(".accessor-node");
for (const setting of settingOrder) {
  const node = diagram.querySelector(`[data-setting="${setting}"]`);
  const group = node.closest(".setting-with-popover") || node;
  diagram.insertBefore(group, firstAccessor);
}
const accessorOrder = ["platform", "all-users", "selected-users", "third-parties"];
const flowStateNode = diagram.querySelector(".flow-state");
for (const accessor of accessorOrder) {
  diagram.insertBefore(diagram.querySelector(`[data-accessor="${accessor}"]`), flowStateNode);
}
const accessorNodes = Object.fromEntries(
  [...diagram.querySelectorAll(".accessor-node")].map((node) => [node.dataset.accessor, node]),
);
const playButton = document.getElementById("play-button");
const playLabel = document.getElementById("play-label");
const scoreLevels = document.getElementById("score-levels");
const enabledCount = document.getElementById("enabled-count");
const audienceControls = [...document.querySelectorAll(".audience-popover")];
const audienceOptions = [...document.querySelectorAll(".audience-option")];
const diagramScroll = document.querySelector(".diagram-scroll");
const diagramLabelRail = document.querySelector(".diagram-label-rail");

let settings = { ...defaultSettings };
let audiences = { mapLocation: "none" };
let isRunning = false;

function alignDiagramLabels() {
  diagramLabelRail.style.height = `${diagramScroll.clientHeight}px`;
}

function updateScore() {
  const enabled = Object.values(settings).filter(Boolean).length;
  const lockedByInput = settingsByInput.map(
    (inputSettings) => inputSettings.filter((setting) => !settings[setting]).length,
  );
  const allInputsProtected = lockedByInput.every((count) => count > 0);
  const totalLocked = lockedByInput.reduce((total, count) => total + count, 0);
  const level = !allInputsProtected ? "low" : totalLocked === settingsByInput.length ? "medium" : "high";

  enabledCount.textContent = String(enabled);
  scoreLevels.dataset.level = level;
  scoreLevels.setAttribute("aria-label", `Privacy score: ${level}`);
  document.querySelectorAll(".score-levels span").forEach((item) => {
    item.classList.toggle("is-current", item.id === `score-${level}`);
  });
  document.querySelector(".settings-count").setAttribute(
    "aria-label",
    `${enabled} of ${Object.keys(settings).length} privacy settings unlocked`,
  );
}

function syncAudiencePaths() {
  const outputPaths = {
    mapLocation:
      audiences.mapLocation === "all"
        ? "M430 305 L430 323 C430 378 435 423 445 463 L450 493"
        : "M430 305 L430 323 C430 378 520 403 620 453 L750 493",
    accountPrivacy:
      settings.accountPrivacy
        ? "M595 305 L595 323 C595 383 515 413 480 463 L450 493"
        : "M595 305 L595 323 C595 383 685 413 720 463 L750 493",
  };

  for (const [setting, outputPath] of Object.entries(outputPaths)) {
    const path = routeNodes[setting];
    path.outputRoute.setAttribute("d", outputPath);
    path.outputStream.setAttribute("d", outputPath);
  }
}

function syncAudienceOptions() {
  for (const control of audienceControls) {
    for (const option of control.querySelectorAll(".audience-option")) {
      const selected = option.dataset.audience === audiences[control.dataset.audienceSetting];
      option.classList.toggle("is-selected", selected);
      option.setAttribute("aria-checked", String(selected));
      const label = {
        none: "No users",
        selected: "Selected users",
        all: "All users",
      }[option.dataset.audience];
      option.setAttribute("aria-label", `${label}, ${selected ? "on" : "off"}.`);
    }
  }
}

function syncAccessorStates() {
  const connected = {
    platform: settings.contacts || settings.loggedInLocations || settings.searchHistory,
    "all-users": settings.accountPrivacy || (settings.mapLocation && audiences.mapLocation === "all"),
    "selected-users": !settings.accountPrivacy || (settings.mapLocation && audiences.mapLocation === "selected"),
    "third-parties": settings.connectedApps || settings.adPreferences,
  };

  for (const [accessor, isConnected] of Object.entries(connected)) {
    accessorNodes[accessor].classList.toggle("is-connected", isConnected);
  }
}

function updateFlow() {
  for (const [setting, elements] of Object.entries(routeNodes)) {
    const isOpen = settings[setting];
    elements.node.classList.toggle("is-open", isOpen);
    elements.node.classList.toggle("is-locked", !isOpen);
    const audience =
      setting === "mapLocation"
        ? audiences.mapLocation
        : setting === "accountPrivacy"
          ? isOpen
            ? "all"
            : "selected"
          : "";
    const audienceLabel =
      audience === "selected"
        ? "selected users"
        : audience === "all"
          ? "all users"
          : audience === "none"
            ? "no users"
            : "";
    const sharingDetails = audienceLabel ? ` Sharing with ${audienceLabel}.` : "";
    if (setting === "mapLocation") {
      elements.node.setAttribute(
        "aria-label",
        `${settingLabel(setting)}.${sharingDetails} Use the popup switches to change recipients.`,
      );
    } else if (setting === "loggedInLocations") {
      elements.node.setAttribute("aria-label", `${settingLabel(setting)}, always unlocked.`);
    } else {
      elements.node.setAttribute("aria-pressed", String(isOpen));
      elements.node.setAttribute(
        "aria-label",
        `${settingLabel(setting)}, ${isOpen ? "unlocked" : "locked"}.${sharingDetails} Click to ${
          isOpen ? "lock" : "unlock"
        }.`,
      );
    }

    const hasOutput = setting === "accountPrivacy" || isOpen;
    elements.outputRoute.classList.toggle("is-removed", !hasOutput);
    elements.inputStream.classList.toggle("is-flowing", isRunning);
    elements.outputStream.classList.toggle("is-flowing", isRunning && hasOutput);
  }

  syncAudiencePaths();
  syncAudienceOptions();
  syncAccessorStates();
  updateScore();
  diagram.classList.toggle("is-running", isRunning);
  playButton.setAttribute("aria-pressed", String(isRunning));
  playLabel.textContent = isRunning ? "PAUSE" : "PLAY";
  playButton.querySelector("svg").innerHTML = isRunning
    ? '<path d="M6.5 4.5h2.7v11H6.5zm4.3 0h2.7v11h-2.7z" />'
    : '<path d="m7 4.5 9 5.5-9 5.5z" />';
  playButton.querySelector("svg").classList.toggle("pause-icon", isRunning);
}

function settingLabel(setting) {
  return {
    mapLocation: "User location for map",
    accountPrivacy: "Account privacy",
    connectedApps: "Connected across apps",
    searchHistory: "Search history",
    contacts: "Contacts",
    adPreferences: "Ad preferences",
    loggedInLocations: "Logged-in locations",
  }[setting];
}

function toggleSetting(node) {
  const setting = node.dataset.setting;
  settings[setting] = !settings[setting];
  if (setting === "mapLocation") {
    audiences.mapLocation = settings.mapLocation ? "selected" : "none";
  }
  updateFlow();
}

function toggleAudience(option) {
  const control = option.closest(".audience-popover");
  const setting = control.dataset.audienceSetting;
  if (option.dataset.audience === "none" || audiences[setting] === option.dataset.audience) {
    audiences[setting] = "none";
    settings[setting] = false;
  } else {
    audiences[setting] = option.dataset.audience;
    settings[setting] = true;
  }
  updateFlow();
}

for (const node of settingNodes) {
  if (node.dataset.setting === "mapLocation" || node.dataset.setting === "loggedInLocations") {
    continue;
  }
  node.addEventListener("click", () => toggleSetting(node));
  node.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleSetting(node);
    }
  });
}

for (const option of audienceOptions) {
  option.addEventListener("click", () => toggleAudience(option));
  option.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleAudience(option);
    }
  });
}

playButton.addEventListener("click", () => {
  isRunning = !isRunning;
  updateFlow();
});

document.getElementById("reset-button").addEventListener("click", () => {
  settings = { ...defaultSettings };
  audiences = { mapLocation: "none" };
  isRunning = false;
  updateFlow();
});

window.addEventListener("resize", alignDiagramLabels);
alignDiagramLabels();
updateFlow();
