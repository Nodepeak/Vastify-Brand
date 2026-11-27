const logoIds = ["v-symbool", "woordmerk"];
const stage = document.querySelector(".stage");
const artwork = document.querySelector(".artwork");
const marks = [...document.querySelectorAll("[data-mark]")];
const logoButtons = [...document.querySelectorAll("[data-logo]")];
const title = document.querySelector("#style-title");
const position = document.querySelector("#style-position");
const palette = document.querySelector("#palette");
const gallery = document.querySelector("#gallery");
const grid = document.querySelector("#style-grid");
const notice = document.querySelector("#status");
const shareDialog = document.querySelector("#share-dialog");
const shareUrl = document.querySelector("#share-url");
const skipStyle = document.querySelector("#skip-style");
const restoreStyles = document.querySelector("#restore-styles");
const sessionKey = "vastify-skipped-styles";
const skippedStyles = readSkippedStyles();

let styleIndex = -1;
let activeLogo;
let artRequest = 0;
let noticeTimeout;
let galleryButtons = [];
const backgroundImages = new Map();
const styleNumber = (number) => String(number).padStart(2, "0");

function readSkippedStyles() {
  try {
    const stored = JSON.parse(sessionStorage.getItem(sessionKey));
    if (Array.isArray(stored)) {
      const ids = styles.map((style) => style.id).filter((id) => stored.includes(id));
      if (ids.length < styles.length) return new Set(ids);
    }
  } catch {
    // The lineup can still be changed in memory when session storage is unavailable.
  }
  return new Set();
}

function saveSkippedStyles() {
  try {
    sessionStorage.setItem(sessionKey, JSON.stringify([...skippedStyles]));
  } catch {
    // The current tab can continue with the in-memory selection.
  }
}

function lineup() {
  return styles.map((_, index) => index).filter((index) => !skippedStyles.has(styles[index].id));
}

function updateLineup() {
  const indexes = lineup();
  position.textContent = `${styleNumber(indexes.indexOf(styleIndex) + 1)} / ${styleNumber(indexes.length)}`;
  skipStyle.disabled = indexes.length === 1;
  restoreStyles.hidden = skippedStyles.size === 0;
  galleryButtons.forEach((button, index) => {
    const order = indexes.indexOf(index);
    button.hidden = order === -1;
    button.setAttribute("aria-current", String(index === styleIndex));
    button.querySelector(".style-tile-number").textContent = styleNumber(order + 1);
  });
}

function backgroundImage(style) {
  if (!backgroundImages.has(style.id)) {
    const image = new Image();
    image.alt = "";
    image.src = style.background;
    const ready = image.decode().catch((error) => {
      backgroundImages.delete(style.id);
      throw error;
    });
    backgroundImages.set(style.id, { image, ready });
  }
  return backgroundImages.get(style.id);
}

async function displayArtwork(style, opening) {
  const request = ++artRequest;
  try {
    const { image, ready } = backgroundImage(style);
    await ready;
    if (request !== artRequest) return;

    const frame = document.createElement("div");
    frame.className = `art ${opening ? "entering" : "changing"}`;
    frame.style.setProperty("--artwork", `url("${style.background}")`);
    frame.append(image.cloneNode());
    const previous = artwork.lastElementChild;
    artwork.replaceChildren(...(previous ? [previous, frame] : [frame]));
    const discardPrevious = () => {
      if (frame.parentNode === artwork) previous?.remove();
    };
    frame.addEventListener("animationend", discardPrevious, { once: true });
    setTimeout(discardPrevious, 400);

    if (stage.hasAttribute("data-loading")) {
      document.querySelector(".marks").classList.add("entering");
      stage.removeAttribute("data-loading");
    }
    stage.dataset.style = style.id;

    const indexes = lineup();
    const current = indexes.indexOf(styleIndex);
    for (const offset of [-1, 1]) {
      const neighbor = styles[indexes[(current + offset + indexes.length) % indexes.length]];
      backgroundImage(neighbor).ready.catch(() => {});
    }
  } catch {
    if (request !== artRequest) return;
    artwork.replaceChildren();
    delete stage.dataset.style;
    stage.removeAttribute("data-loading");
    showNotice("De achtergrond kon niet worden geladen.");
  }
}

function readSelection() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const index = styles.findIndex((style) => style.id === hash.get("stijl"));
  const logo = hash.get("logo");
  if (index >= 0 && skippedStyles.delete(styles[index].id)) {
    saveSkippedStyles();
  }
  return [index >= 0 ? index : lineup()[0], logoIds.includes(logo) ? logo : logoIds[0]];
}

function select(index, logo, opening = false) {
  const style = styles[index];
  if (index !== styleIndex) {
    styleIndex = index;
    title.textContent = style.title;
    updateLineup();
    palette.setAttribute("aria-label", `Kleurpalet ${style.colors.join(", ")}`);
    palette.replaceChildren(...style.colors.map((color) => {
      const swatch = document.createElement("span");
      swatch.className = "swatch";
      swatch.style.backgroundColor = color;
      swatch.title = color;
      return swatch;
    }));
    displayArtwork(style, opening);
  }
  if (logo !== activeLogo) {
    const switching = activeLogo !== undefined;
    activeLogo = logo;
    for (const mark of marks) {
      const selected = mark.dataset.mark === logo;
      mark.hidden = !selected;
      mark.classList.toggle("switching", switching && selected);
    }
    for (const button of logoButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.logo === logo));
    }
  }

  const hash = `#stijl=${style.id}&logo=${activeLogo}`;
  if (location.hash !== hash) history.replaceState(null, "", hash);
}

function openGallery() {
  if (!galleryButtons.length) {
    galleryButtons = styles.map((style, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "style-tile";
      const image = new Image();
      image.alt = "";
      image.loading = "lazy";
      image.src = style.background;
      const caption = document.createElement("span");
      caption.className = "style-tile-caption";
      const number = document.createElement("span");
      number.className = "style-tile-number";
      number.setAttribute("aria-hidden", "true");
      caption.append(number, style.title);
      button.append(image, caption);
      button.addEventListener("click", (event) => {
        select(index, activeLogo);
        gallery.close();
        focusStageAfterPointerClick(event);
      });
      return button;
    });
    grid.append(...galleryButtons);
  }

  updateLineup();
  gallery.showModal();
  galleryButtons[styleIndex].focus();
}

function showNotice(message) {
  clearTimeout(noticeTimeout);
  notice.textContent = message;
  noticeTimeout = setTimeout(() => { notice.textContent = ""; }, 3400);
}

function copyWithSelection(url) {
  const previousFocus = document.activeElement;
  const input = document.createElement("textarea");
  input.className = "copy-helper";
  input.value = url;
  input.readOnly = true;
  document.body.append(input);
  input.select();

  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    input.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

async function shareCombination() {
  const url = location.href;
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    if (!copyWithSelection(url)) {
      shareUrl.value = url;
      shareDialog.showModal();
      shareUrl.select();
      return;
    }
  }
  showNotice(location.protocol === "file:" ? "Lokale link gekopieerd" : "Link gekopieerd");
}

function step(delta) {
  const indexes = lineup();
  const current = indexes.indexOf(styleIndex);
  select(indexes[(current + delta + indexes.length) % indexes.length], activeLogo);
}

function focusStageAfterPointerClick(event) {
  if (event.detail > 0) stage.focus({ preventScroll: true });
}

document.querySelector("#previous").addEventListener("click", (event) => {
  step(-1);
  focusStageAfterPointerClick(event);
});
document.querySelector("#next").addEventListener("click", (event) => {
  step(1);
  focusStageAfterPointerClick(event);
});
for (const button of logoButtons) {
  button.addEventListener("click", (event) => {
    select(styleIndex, button.dataset.logo);
    focusStageAfterPointerClick(event);
  });
}
document.querySelector("#open-gallery").addEventListener("click", openGallery);
skipStyle.addEventListener("click", (event) => {
  const indexes = lineup();
  if (indexes.length === 1) return;
  const skipped = styles[styleIndex];
  const next = indexes[(indexes.indexOf(styleIndex) + 1) % indexes.length];
  skippedStyles.add(skipped.id);
  saveSkippedStyles();
  select(next, activeLogo);
  if (skipStyle.disabled) stage.focus({ preventScroll: true });
  else focusStageAfterPointerClick(event);
  showNotice(`${skipped.title} overgeslagen`);
});
restoreStyles.addEventListener("click", () => {
  skippedStyles.clear();
  saveSkippedStyles();
  updateLineup();
  galleryButtons[styleIndex].focus();
});
document.querySelector("#share").addEventListener("click", (event) => {
  focusStageAfterPointerClick(event);
  shareCombination();
});
addEventListener("hashchange", () => select(...readSelection()));

document.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      gallery.open || shareDialog.open || event.target.isContentEditable ||
      event.target.matches("input, textarea, select")) return;

  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    step(event.key === "ArrowLeft" ? -1 : 1);
  } else if (event.key === "ArrowUp" || event.key === "ArrowDown" ||
             (event.code === "Space" && !event.target.closest("button"))) {
    event.preventDefault();
    if (!event.repeat) select(styleIndex, logoIds.find((logo) => logo !== activeLogo));
  }
});

select(...readSelection(), true);
