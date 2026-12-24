const body = document.body;
const intro = document.getElementById("site-intro");
const introVideo = document.getElementById("intro-video");
const introName = document.getElementById("intro-name");
const introSkip = document.getElementById("intro-skip");
const progressBar = document.getElementById("intro-progress-bar");
const skipLink = document.querySelector(".skip-link");
const siteHeader = document.getElementById("site-header");
const main = document.getElementById("main");
const landing = document.querySelector(".landing");
const landingMedia = document.getElementById("landing-media");
const landingVideos = [
  document.getElementById("landing-video-a"),
  document.getElementById("landing-video-b"),
].filter(Boolean);
const landingMotionToggle = document.getElementById("landing-motion-toggle");
const reducedMotion = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
const saveData = Boolean(window.navigator?.connection?.saveData);
const isDeepLink = Boolean(window.location.hash && window.location.hash !== "#top");
const INTRO_STORAGE_KEY = "zhenhao-intro-seen-v1";
let introFallbackTimeout;
let introStartupTimeout;
let introNameTimeout;
let introPhase = "idle";

function hasSeenIntro() {
  try {
    return window.localStorage.getItem(INTRO_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function rememberIntro() {
  try {
    window.localStorage.setItem(INTRO_STORAGE_KEY, "true");
  } catch {
    // Storage can be unavailable in privacy modes; the intro still remains skippable.
  }
}

function finishIntro({ moveFocus = false } = {}) {
  if (!body.classList.contains("intro-active")) return;
  window.clearTimeout(introFallbackTimeout);
  window.clearTimeout(introStartupTimeout);
  window.clearTimeout(introNameTimeout);
  introPhase = "complete";
  intro.classList.add("is-complete");
  intro.setAttribute("aria-hidden", "true");
  intro.setAttribute("inert", "");
  body.classList.remove("intro-active");
  siteHeader.removeAttribute("inert");
  main.removeAttribute("inert");
  introVideo.pause();
  startLandingPlayback();
  window.setTimeout(() => {
    intro.hidden = true;
  }, 1150);
  if (moveFocus) requestAnimationFrame(() => main.focus({ preventScroll: true }));
}

function revealIntroName() {
  if (!body.classList.contains("intro-active") || introPhase === "name") return;
  window.clearTimeout(introFallbackTimeout);
  window.clearTimeout(introStartupTimeout);
  introPhase = "name";
  introVideo.pause();
  intro.classList.add("is-name-reveal");
  injectLandingSources();
  introNameTimeout = window.setTimeout(finishIntro, 3200);
}

function scheduleIntroFallback() {
  window.clearTimeout(introFallbackTimeout);
  const remaining = Number.isFinite(introVideo.duration)
    ? Math.max(0, introVideo.duration - introVideo.currentTime) * 1000
    : 14000;
  introFallbackTimeout = window.setTimeout(revealIntroName, Math.max(16000, remaining + 2000));
}

function startIntro() {
  const source = introVideo?.querySelector("source[data-src]");
  if (!intro || !introVideo || !introName || !source) return;

  introPhase = "video";
  rememberIntro();
  body.classList.add("intro-active");
  siteHeader.setAttribute("inert", "");
  main.setAttribute("inert", "");
  intro.hidden = false;
  intro.setAttribute("aria-hidden", "false");
  intro.removeAttribute("inert");
  source.src = source.dataset.src;
  introVideo.load();
  introStartupTimeout = window.setTimeout(revealIntroName, 4500);
  scheduleIntroFallback();

  const playAttempt = introVideo.play();
  if (playAttempt) playAttempt.catch(revealIntroName);
}

skipLink.addEventListener("click", () => finishIntro({ moveFocus: true }));
introSkip.addEventListener("click", () => finishIntro({ moveFocus: true }));
introVideo.addEventListener("ended", revealIntroName);
introVideo.addEventListener("loadedmetadata", () => {
  if (introPhase === "video") scheduleIntroFallback();
});
introVideo.addEventListener("playing", () => window.clearTimeout(introStartupTimeout));
["error", "abort"].forEach((eventName) => introVideo.addEventListener(eventName, revealIntroName));
introVideo.addEventListener("timeupdate", () => {
  if (!introVideo.duration) return;
  progressBar.style.width = `${Math.min(100, (introVideo.currentTime / introVideo.duration) * 100)}%`;
});

if (!reducedMotion && !saveData && !isDeepLink && !hasSeenIntro()) startIntro();

const LANDING_LOOP_START = 0;
const LANDING_PLAYBACK_RATE = 1;
const LANDING_CROSSFADE = 0.55;
const landingPortraitMedia = window.matchMedia?.("(orientation: portrait) and (max-width: 900px)");
const LANDING_PORTRAIT_FOCUS = [
  [0, 1.5, 50],
  [1.5, 2.966667, 50],
  [2.966667, 3.6, 70],
  [3.6, 7.566667, 50],
  [7.566667, 8.133333, 55],
  [8.133333, 8.566667, 72],
  [8.566667, Infinity, 50],
];
let landingActiveVideo = landingVideos[0] || null;
let landingStandbyVideo = landingVideos[1] || null;
let landingMotionEnabled = !reducedMotion && !saveData;
let landingInView = true;
let landingInitialized = false;
let landingCrossfading = false;
let landingAnimationFrame = 0;
let landingSwapTimeout = 0;

function updateLandingMotionToggle() {
  if (!landingMotionToggle) return;
  landingMotionToggle.hidden = false;
  landingMotionToggle.setAttribute("aria-pressed", String(!landingMotionEnabled));
  landingMotionToggle.textContent = landingMotionEnabled ? "Pause background video" : "Play background video";
}

function shouldPlayLanding() {
  return landingMotionEnabled && landingInView && !document.hidden && !body.classList.contains("intro-active");
}

function injectLandingSources() {
  if (landingInitialized) return;
  const introSource = introVideo?.querySelector("source[data-src]")?.dataset.src;
  landingVideos.forEach((video) => {
    const source = video.querySelector("source[data-src]");
    if (!source) return;
    source.dataset.src = source.dataset.src || introSource;
    source.src = source.dataset.src;
    video.poster = introVideo?.getAttribute("poster") || video.poster;
    video.preload = "auto";
    video.defaultPlaybackRate = LANDING_PLAYBACK_RATE;
    video.playbackRate = LANDING_PLAYBACK_RATE;
    video.addEventListener("timeupdate", () => updateLandingVideoFocus(video));
    video.addEventListener("seeked", () => updateLandingVideoFocus(video));
    video.load();
  });
  landingInitialized = true;
}

function updateLandingVideoFocus(video) {
  if (!video) return;
  const portrait = Boolean(landingPortraitMedia?.matches);
  const focus = portrait
    ? LANDING_PORTRAIT_FOCUS.find(([start, end]) => video.currentTime >= start && video.currentTime < end)?.[2] ?? 50
    : 50;
  video.style.setProperty("--landing-focus-x", `${focus}%`);
}

function seekAndPlayLandingVideo(video, time) {
  return new Promise((resolve, reject) => {
    if (!video) {
      reject(new Error("Landing video is unavailable"));
      return;
    }

    const begin = () => {
      try {
        video.currentTime = time;
        video.playbackRate = LANDING_PLAYBACK_RATE;
        updateLandingVideoFocus(video);
        const attempt = video.play();
        if (attempt) attempt.then(resolve).catch(reject);
        else resolve();
      } catch (error) {
        reject(error);
      }
    };

    if (video.readyState >= 1) begin();
    else video.addEventListener("loadedmetadata", begin, { once: true });
  });
}

function stopLandingPlayback() {
  window.cancelAnimationFrame(landingAnimationFrame);
  window.clearTimeout(landingSwapTimeout);
  landingAnimationFrame = 0;
  landingSwapTimeout = 0;
  landingCrossfading = false;
  landingVideos.forEach((video) => video.pause());
  if (landingActiveVideo) landingActiveVideo.classList.add("is-visible");
  if (landingStandbyVideo) landingStandbyVideo.classList.remove("is-visible");
}

function showLandingPoster() {
  stopLandingPlayback();
  landingMotionEnabled = false;
  landing?.classList.add("is-static");
  updateLandingMotionToggle();
}

function beginLandingCrossfade() {
  if (landingCrossfading || !landingActiveVideo || !landingStandbyVideo) return;
  landingCrossfading = true;
  const outgoing = landingActiveVideo;
  const incoming = landingStandbyVideo;

  seekAndPlayLandingVideo(incoming, LANDING_LOOP_START).then(() => {
    if (!shouldPlayLanding()) {
      incoming.pause();
      landingCrossfading = false;
      return;
    }
    incoming.classList.add("is-visible");
    outgoing.classList.remove("is-visible");
    landingSwapTimeout = window.setTimeout(() => {
      outgoing.pause();
      landingActiveVideo = incoming;
      landingStandbyVideo = outgoing;
      landingCrossfading = false;
    }, LANDING_CROSSFADE * 1000);
  }).catch(() => {
    landingCrossfading = false;
    try {
      outgoing.currentTime = LANDING_LOOP_START;
      outgoing.play().catch(showLandingPoster);
    } catch {
      showLandingPoster();
    }
  });
}

function landingLoopEnd(video) {
  return Number.isFinite(video?.duration) && video.duration > 0 ? video.duration : 0;
}

function landingCrossfadePoint(video) {
  return Math.max(LANDING_LOOP_START, landingLoopEnd(video) - LANDING_CROSSFADE * LANDING_PLAYBACK_RATE);
}

function monitorLandingLoop() {
  window.cancelAnimationFrame(landingAnimationFrame);
  const monitor = () => {
    if (!shouldPlayLanding() || !landingActiveVideo) return;
    landingVideos.forEach(updateLandingVideoFocus);
    if (!landingCrossfading && landingLoopEnd(landingActiveVideo) > 0 && landingActiveVideo.currentTime >= landingCrossfadePoint(landingActiveVideo)) {
      beginLandingCrossfade();
    }
    if (!landingCrossfading && landingLoopEnd(landingActiveVideo) > 0 && landingActiveVideo.currentTime >= landingLoopEnd(landingActiveVideo)) {
      landingActiveVideo.currentTime = LANDING_LOOP_START;
    }
    landingAnimationFrame = window.requestAnimationFrame(monitor);
  };
  landingAnimationFrame = window.requestAnimationFrame(monitor);
}

function startLandingPlayback() {
  if (!landing || !landingActiveVideo || !shouldPlayLanding()) return;
  injectLandingSources();
  landing.classList.remove("is-static");
  const currentTime = landingActiveVideo.currentTime;
  const needsReset = !Number.isFinite(currentTime) || currentTime < LANDING_LOOP_START || currentTime >= landingCrossfadePoint(landingActiveVideo);
  const playAttempt = needsReset
    ? seekAndPlayLandingVideo(landingActiveVideo, LANDING_LOOP_START)
    : landingActiveVideo.play();

  Promise.resolve(playAttempt).then(() => {
    if (!shouldPlayLanding()) {
      stopLandingPlayback();
      return;
    }
    monitorLandingLoop();
  }).catch(showLandingPoster);
}

function setLandingMotion(enabled) {
  landingMotionEnabled = enabled;
  updateLandingMotionToggle();
  if (enabled) startLandingPlayback();
  else stopLandingPlayback();
}

if (landing && landingMotionToggle && landingVideos.length === 2) {
  updateLandingMotionToggle();
  if (landingMotionEnabled) startLandingPlayback();
  else landing.classList.add("is-static");

  landingMotionToggle.addEventListener("click", () => setLandingMotion(!landingMotionEnabled));

  if ("IntersectionObserver" in window) {
    const landingObserver = new IntersectionObserver(([entry]) => {
      landingInView = Boolean(entry?.isIntersecting);
      if (landingInView) startLandingPlayback();
      else stopLandingPlayback();
    }, { rootMargin: "12% 0px" });
    landingObserver.observe(landing);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopLandingPlayback();
    else startLandingPlayback();
  });
}

let landingScrollFrame = 0;
function updateLandingTransition() {
  landingScrollFrame = 0;
  if (!landing) return;
  const rect = landing.getBoundingClientRect();
  const progress = Math.min(1, Math.max(0, -rect.top / Math.max(1, rect.height * .78)));
  landingMedia?.style.setProperty("--landing-media-opacity", String(1 - progress * .84));
  landing.style.setProperty("--landing-copy-opacity", String(1 - progress));
  landing.style.setProperty("--landing-copy-shift", `${progress * 18}px`);
  landing.classList.toggle("is-leaving", progress > .72);
  siteHeader?.classList.toggle("is-scrolled", window.scrollY > 24);
}

function queueLandingTransition() {
  if (landingScrollFrame) return;
  landingVideos.forEach(updateLandingVideoFocus);
  landingScrollFrame = window.requestAnimationFrame(updateLandingTransition);
}

updateLandingTransition();
window.addEventListener("scroll", queueLandingTransition, { passive: true });
window.addEventListener("resize", queueLandingTransition);

if ("IntersectionObserver" in window && !reducedMotion) {
  document.documentElement.classList.add("reveal-ready");
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      revealObserver.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -5% 0px" });

  document.querySelectorAll("[data-reveal]").forEach((element) => revealObserver.observe(element));
}

const menuToggle = document.getElementById("menu-toggle");
const siteNav = document.getElementById("site-nav");

function closeMenu() {
  siteNav.classList.remove("is-open");
  menuToggle.setAttribute("aria-expanded", "false");
}

menuToggle.addEventListener("click", () => {
  const open = siteNav.classList.toggle("is-open");
  menuToggle.setAttribute("aria-expanded", String(open));
});
siteNav.querySelectorAll("a").forEach((link) => link.addEventListener("click", closeMenu));
document.addEventListener("click", (event) => {
  if (siteNav.classList.contains("is-open") && !siteHeader.contains(event.target)) closeMenu();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && siteNav.classList.contains("is-open")) {
    closeMenu();
    menuToggle.focus();
  }
});
window.addEventListener("resize", () => {
  if (window.innerWidth > 1080) closeMenu();
});

const guestbookFrame = document.getElementById("guestbook-frame");
const guestbookEmbed = document.getElementById("guestbook-embed");
const guestbookLoading = document.getElementById("guestbook-loading");
if (guestbookFrame) {
  const guestbookOrigin = "https://zhenhao-guestbook.coral-isle-0139.chatgpt.site";
  let guestbookReady = false;
  let guestbookTimeout;
  const requestGuestbookSize = () => {
    guestbookFrame.contentWindow?.postMessage({ type: "zhenhao-guestbook:request-size" }, "*");
  };
  const revealGuestbook = () => {
    if (guestbookReady) return;
    guestbookReady = true;
    window.clearTimeout(guestbookTimeout);
    guestbookFrame.style.opacity = "1";
    guestbookFrame.removeAttribute("inert");
    guestbookFrame.removeAttribute("tabindex");
    guestbookEmbed?.classList.add("is-ready");
    guestbookEmbed?.setAttribute("aria-busy", "false");
    if (guestbookLoading) guestbookLoading.hidden = true;
  };
  window.addEventListener("message", (event) => {
    if (event.origin !== guestbookOrigin || event.source !== guestbookFrame.contentWindow) return;
    if (event.data?.type !== "zhenhao-guestbook:resize" || !Number.isFinite(event.data.height)) return;
    guestbookFrame.style.height = `${Math.max(420, Math.min(6000, event.data.height))}px`;
    if (event.data.ready === true) revealGuestbook();
  });
  guestbookFrame.addEventListener("load", requestGuestbookSize);
  requestGuestbookSize();
  if ("IntersectionObserver" in window) {
    const guestbookObserver = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      if (!guestbookReady) {
        requestGuestbookSize();
        guestbookTimeout = window.setTimeout(() => {
          if (!guestbookReady && guestbookLoading) {
            guestbookLoading.textContent = "The guestbook is taking longer to load. Please use the link below to leave a note.";
            guestbookEmbed?.setAttribute("aria-busy", "false");
          }
        }, 12000);
      }
      guestbookObserver.disconnect();
    }, { rootMargin: "200px" });
    guestbookObserver.observe(guestbookFrame);
  }
}

const emailContact = document.getElementById("email-contact");
const emailContactDialog = document.getElementById("email-contact-dialog");
const emailCopyStatus = document.getElementById("email-copy-status");
if (emailContact && emailContactDialog) {
  emailContact.addEventListener("click", (event) => {
    if (typeof emailContactDialog.showModal !== "function") return;
    event.preventDefault();
    emailCopyStatus.textContent = "";
    emailContactDialog.showModal();
  });
  emailContactDialog.addEventListener("close", () => emailContact.focus());
  emailContactDialog.addEventListener("click", (event) => {
    if (event.target !== emailContactDialog) return;
    const bounds = emailContactDialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) emailContactDialog.close();
  });
  document.getElementById("copy-contact-email").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText("zhenhao0704@gmail.com");
      emailCopyStatus.textContent = "Email address copied.";
    } catch {
      emailCopyStatus.textContent = "Select the email address above to copy it.";
    }
  });
}

const videoDialog = document.getElementById("video-dialog");
const videoFrame = document.getElementById("video-frame");
const teaserPlayer = document.getElementById("teaser-player");
const videoTitle = document.getElementById("video-dialog-title");
const videoExternal = document.getElementById("video-external");
const dialogClose = document.getElementById("dialog-close");
let activeVideoTrigger = null;

document.querySelectorAll("[data-video-id]").forEach((button) => {
  button.addEventListener("click", () => {
    const title = button.dataset.videoTitle || "Film";
    activeVideoTrigger = button;
    videoTitle.textContent = title;
    videoFrame.hidden = false;
    teaserPlayer.hidden = true;
    videoExternal.hidden = false;
    videoFrame.title = title;
    videoFrame.src = `https://www.youtube.com/embed/${button.dataset.videoId}?autoplay=1&rel=0`;
    videoExternal.href = `https://www.youtube.com/watch?v=${button.dataset.videoId}`;
    videoDialog.showModal();
  });
});

document.querySelectorAll("[data-video-src]").forEach((button) => {
  button.addEventListener("click", () => {
    activeVideoTrigger = button;
    videoTitle.textContent = button.dataset.videoTitle;
    videoFrame.hidden = true;
    videoExternal.hidden = true;
    teaserPlayer.hidden = false;
    teaserPlayer.poster = button.dataset.videoPoster || "";
    teaserPlayer.src = button.dataset.videoSrc;
    videoDialog.showModal();
    teaserPlayer.play().catch(() => { /* Native controls remain available. */ });
  });
});

function closeVideo() {
  teaserPlayer.pause();
  teaserPlayer.removeAttribute("src");
  teaserPlayer.load();
  videoFrame.src = "";
  videoExternal.href = "https://www.youtube.com/";
  if (videoDialog.open) videoDialog.close();
}

dialogClose.addEventListener("click", closeVideo);
videoDialog.addEventListener("click", (event) => {
  if (event.target === videoDialog) closeVideo();
});
videoDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeVideo();
});
videoDialog.addEventListener("close", () => {
  activeVideoTrigger?.focus();
  activeVideoTrigger = null;
});

const galleryDialog = document.getElementById("gallery-dialog");
const galleryTitle = document.getElementById("gallery-title");
const galleryDescription = document.getElementById("gallery-description");
const galleryCount = document.getElementById("gallery-count");
const galleryGrid = document.getElementById("gallery-grid");
const galleryClose = document.getElementById("gallery-close");
const galleryViewer = document.getElementById("gallery-viewer");
const viewerBack = document.getElementById("viewer-back");
const viewerCloseGallery = document.getElementById("viewer-close-gallery");
const viewerImage = document.getElementById("viewer-image");
const viewerCaption = document.getElementById("viewer-caption");
const viewerPosition = document.getElementById("viewer-position");
const viewerPrevious = document.getElementById("viewer-previous");
const viewerNext = document.getElementById("viewer-next");
const galleries = window.PORTFOLIO_GALLERIES || {};
let activeGalleryTrigger = null;
let activeGallery = null;
let activeImageIndex = 0;
let activeThumbnail = null;

function applyNativeResolutionLimit(image) {
  const setLimit = () => {
    if (!image.naturalWidth || !image.naturalHeight) return;
    image.style.setProperty("--native-width", `${image.naturalWidth}px`);
    image.style.setProperty("--native-height", `${image.naturalHeight}px`);
  };

  if (image.complete) setLimit();
  else image.addEventListener("load", setLimit, { once: true });
}

function renderViewer(index) {
  if (!activeGallery?.items.length) return;
  activeImageIndex = (index + activeGallery.items.length) % activeGallery.items.length;
  const item = activeGallery.items[activeImageIndex];
  viewerImage.style.removeProperty("--native-width");
  viewerImage.style.removeProperty("--native-height");
  viewerImage.width = item.width;
  viewerImage.height = item.height;
  viewerImage.src = item.src;
  viewerImage.alt = item.alt;
  applyNativeResolutionLimit(viewerImage);
  viewerCaption.textContent = item.alt;
  viewerPosition.textContent = `${activeImageIndex + 1} of ${activeGallery.items.length}`;
}

function openViewer(index, thumbnail) {
  activeThumbnail = thumbnail;
  renderViewer(index);
  galleryViewer.hidden = false;
  galleryViewer.setAttribute("aria-hidden", "false");
  galleryGrid.setAttribute("inert", "");
  viewerBack.focus();
}

function closeViewer({ restoreFocus = true } = {}) {
  if (galleryViewer.hidden) return;
  galleryViewer.hidden = true;
  galleryViewer.setAttribute("aria-hidden", "true");
  galleryGrid.removeAttribute("inert");
  viewerImage.removeAttribute("src");
  if (restoreFocus) activeThumbnail?.focus();
}

function openGallery(trigger, key) {
  const gallery = galleries[key];
  if (!gallery) return;
  activeGalleryTrigger = trigger;
  activeGallery = gallery;
  galleryTitle.textContent = gallery.title;
  galleryDescription.textContent = gallery.description;
  galleryCount.textContent = `${gallery.items.length} photographs`;
  galleryGrid.replaceChildren();

  const fragment = document.createDocumentFragment();
  gallery.items.forEach((item, index) => {
    const button = document.createElement("button");
    const image = document.createElement("img");
    button.type = "button";
    button.className = "gallery-thumb";
    button.setAttribute("aria-label", `View ${item.alt}`);
    image.src = item.thumb || item.src;
    image.alt = item.alt;
    image.width = item.width;
    image.height = item.height;
    image.loading = index < 8 ? "eager" : "lazy";
    image.decoding = "async";
    button.append(image);
    button.addEventListener("click", () => openViewer(index, button));
    fragment.append(button);
  });

  galleryGrid.append(fragment);
  galleryDialog.showModal();
}

document.querySelectorAll("[data-gallery]").forEach((button) => {
  button.addEventListener("click", () => openGallery(button, button.dataset.gallery));
});

galleryClose.addEventListener("click", () => galleryDialog.close());
viewerCloseGallery.addEventListener("click", () => {
  closeViewer({ restoreFocus: false });
  galleryDialog.close();
});
viewerBack.addEventListener("click", closeViewer);
viewerPrevious.addEventListener("click", () => renderViewer(activeImageIndex - 1));
viewerNext.addEventListener("click", () => renderViewer(activeImageIndex + 1));

galleryDialog.addEventListener("cancel", (event) => {
  if (!galleryViewer.hidden) {
    event.preventDefault();
    closeViewer();
  }
});
galleryDialog.addEventListener("close", () => {
  closeViewer({ restoreFocus: false });
  galleryGrid.replaceChildren();
  activeGallery = null;
  activeGalleryTrigger?.focus();
  activeGalleryTrigger = null;
});
document.addEventListener("keydown", (event) => {
  if (!galleryDialog.open || galleryViewer.hidden) return;
  if (event.key === "ArrowLeft") renderViewer(activeImageIndex - 1);
  if (event.key === "ArrowRight") renderViewer(activeImageIndex + 1);
});

// Both certificate rows and the single-laurel viewer share the same looping controls.
document.querySelectorAll(".film-awards, .film-laurels").forEach((section) => {
  const laurels = section.classList.contains("film-laurels");
  const track = section.querySelector(laurels ? ".laurel-track" : ".film-awards-grid");
  const controls = laurels ? section : section.querySelector(".film-awards-controls");
  const status = section.querySelector(".laurel-position");
  if (!track || !controls || track.children.length < 2) return;

  const cards = Array.from(track.children);
  const [previous, next] = controls.querySelectorAll("button");
  const mobile = window.matchMedia("(max-width: 620px)");
  const desktopCount = laurels ? 1 : Math.min(3, cards.length);
  track.style.setProperty("--award-count", desktopCount);
  const copyCard = (card) => card.cloneNode(true);
  // Keep enough copies on both sides for a full desktop row across either seam.
  const leading = cards.slice(-desktopCount).map(copyCard);
  const trailing = cards.slice(0, desktopCount).map(copyCard);
  track.prepend(...leading);
  track.append(...trailing);
  const slides = [...leading, ...cards, ...trailing];
  const first = leading.length;
  const last = first + cards.length - 1;
  let settleTimer;
  let touching = false;
  let pending;
  let current = first;

  function position(index) {
    return track.scrollLeft + slides[index].getBoundingClientRect().left - track.getBoundingClientRect().left;
  }

  function scrollToSlide(index, behavior = "instant") {
    track.scrollTo({ left: position(index), behavior });
  }

  function visibleCount() {
    return mobile.matches ? 1 : desktopCount;
  }

  function closestSlide() {
    let closest = 0;
    for (let index = 1; index <= slides.length - visibleCount(); index++) {
      if (Math.abs(position(index) - track.scrollLeft) < Math.abs(position(closest) - track.scrollLeft)) {
        closest = index;
      }
    }
    return closest;
  }

  function normalize(index) {
    if (index < first) return index + cards.length;
    if (index > last) return index - cards.length;
    return index;
  }

  function updateVisible(index) {
    const count = visibleCount();
    if (status) {
      const label = slides[index].querySelector("img").alt;
      const message = `${index - first + 1} / ${cards.length} · ${label}`;
      if (status.textContent !== message) status.textContent = message;
      if (track.contains(document.activeElement) && !slides[index].contains(document.activeElement)) {
        slides[index].inert = false;
        slides[index].querySelector("a").focus({ preventScroll: true });
      }
    }
    // A certificate shown across the seam remains a usable link even when it is a copy.
    slides.forEach((slide, i) => {
      slide.inert = i < index || i >= index + count;
    });
  }

  function settle() {
    if (touching) return;
    const closest = closestSlide();
    current = normalize(closest);
    pending = undefined;
    if (current !== closest) scrollToSlide(current);
    updateVisible(current);
  }

  function move(direction) {
    const displayed = pending ?? closestSlide();
    const start = normalize(displayed);
    if (pending !== undefined || start !== displayed) scrollToSlide(start);
    pending = start + direction;
    scrollToSlide(pending, reducedMotion ? "instant" : "smooth");
    if (reducedMotion) settle();
  }

  previous.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));
  if ("onscrollend" in track) {
    track.addEventListener("scrollend", settle);
  } else {
    function settleAfterScroll() {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, 150);
    }
    track.addEventListener("scroll", settleAfterScroll, { passive: true });
    track.addEventListener("touchstart", () => { touching = true; }, { passive: true });
    ["touchend", "touchcancel"].forEach((event) => {
      track.addEventListener(event, () => {
        touching = false;
        settleAfterScroll();
      }, { passive: true });
    });
  }

  mobile.addEventListener("change", () => {
    pending = undefined;
    scrollToSlide(current);
    updateVisible(current);
  });
  scrollToSlide(current);
  updateVisible(current);
  if (laurels) {
    previous.hidden = next.hidden = false;
    section.addEventListener("keydown", (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      move(event.key === "ArrowLeft" ? -1 : 1);
    });
  } else {
    controls.hidden = false;
  }
});

document.querySelectorAll(".poster-carousel").forEach((carousel) => {
  const posters = [...carousel.querySelectorAll("img")];
  const controls = carousel.querySelector(".poster-controls");
  const count = carousel.querySelector(".poster-count");
  let current = 0;
  function changePoster(step) {
    posters[current].hidden = true;
    current = (current + step + posters.length) % posters.length;
    posters[current].hidden = false;
    count.textContent = `${current + 1} / ${posters.length}`;
  }
  carousel.querySelector(".poster-arrow--prev").addEventListener("click", () => changePoster(-1));
  carousel.querySelector(".poster-arrow--next").addEventListener("click", () => changePoster(1));
  let touchStart = null;
  carousel.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "touch" || event.target.closest("button")) return;
    touchStart = { x: event.clientX, y: event.clientY };
    carousel.setPointerCapture(event.pointerId);
  });
  carousel.addEventListener("pointerup", (event) => {
    if (!touchStart) return;
    const dx = event.clientX - touchStart.x;
    const dy = event.clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) changePoster(dx < 0 ? 1 : -1);
  });
  carousel.addEventListener("pointercancel", () => { touchStart = null; });
  controls.hidden = false;
});
