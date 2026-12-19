const scene = document.querySelector("#scene");
const cameraLayer = document.querySelector("#camera-layer");
const eyeContainer = document.querySelector("#eye-container");
const cameraButton = document.querySelector("#camera-button");
const cameraButtonLabel = document.querySelector("#camera-button-label");
const cameraStatus = document.querySelector("#camera-status");
const handStatus = document.querySelector("#hand-status");
const modeStatus = document.querySelector("#mode-status");
const stereoButton = document.querySelector("#stereo-button");
const handControlButton = document.querySelector("#hand-control-button");
const handControlLabel = document.querySelector("#hand-control-label");
const environmentButton = document.querySelector("#environment-button");
const opacitySlider = document.querySelector("#opacity-slider");
const opacityValue = document.querySelector("#opacity-value");
const windowCount = document.querySelector("#window-count");
const toast = document.querySelector("#toast");
const helpDialog = document.querySelector("#help-dialog");
const browseDialog = document.querySelector("#browse-dialog");
const browseForm = document.querySelector("#browse-form");
const browseQuery = document.querySelector("#browse-query");
const searchProvider = document.querySelector("#search-provider");
let cameraStream = null;
let trackingVideo = null;
let stereoEnabled = false;
let cameraVisible = true;
let handLandmarker = null;
let handTrackingEnabled = false;
let handFrameRequest = null;
let lastHandDetection = 0;
let missingHandFrames = 0;
let handPinching = false;
let pinchTarget = null;
let smoothedHandPoint = null;
let toastTimeout;
let nextWindowId = 3;

const mediapipeVersion = "0.10.22";
const handModelUrl = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const mediapipeSources = [
  {
    bundle: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${mediapipeVersion}`,
    wasm: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${mediapipeVersion}/wasm`,
  },
  {
    bundle: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${mediapipeVersion}/vision_bundle.mjs`,
    wasm: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${mediapipeVersion}/wasm`,
  },
  {
    bundle: `https://unpkg.com/@mediapipe/tasks-vision@${mediapipeVersion}/vision_bundle.mjs`,
    wasm: `https://unpkg.com/@mediapipe/tasks-vision@${mediapipeVersion}/wasm`,
  },
];
const maxWebWindows = 3;

const windows = [
  {
    id: 1,
    title: "مساحة العمل",
    x: 9,
    y: 23,
    width: 30,
    height: 39,
    accent: "#aa94ff",
    kicker: "نافذة افتراضية",
    heading: "كل شيء<br>في مكانه.",
    description: "اسحب النافذة من شريط العنوان، أو غيّر حجمها من الزاوية.",
    progress: true,
  },
  {
    id: 2,
    title: "حالة التجربة",
    x: 62,
    y: 48,
    width: 27,
    height: 30,
    accent: "#72e3c1",
    kicker: "المشهد الحالي",
    heading: "جاهز <span class=\"window-accent-text\">للانطلاق</span>",
    description: "أضف نوافذ متعددة مع استمرار مشاهدة محيطك.",
    progress: false,
  },
];

function showToast(message, duration = 5400) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => toast.classList.remove("is-visible"), duration);
}

function windowMarkup(item) {
  if (item.kind === "web") {
    const title = escapeHtml(item.title);
    const url = escapeHtml(item.url);
    const content = item.embedUrl
      ? `<div class="web-frame"><iframe src="${escapeHtml(item.embedUrl)}" title="${title}" loading="lazy" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-presentation allow-popups-to-escape-sandbox" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`
      : `<div class="web-link-card"><span class="window-kicker">افتح النتائج في Safari</span><strong>${title}</strong><p>${escapeHtml(item.description)}</p></div>`;
    return `
      <article class="virtual-window web-window" data-window-id="${item.id}" aria-label="${title}">
        <header class="window-titlebar" data-drag-handle>
          <i class="window-dot" aria-hidden="true"></i>
          <span class="window-title">${title}</span>
          <button class="window-close" type="button" aria-label="إغلاق ${title}" data-close-window>×</button>
        </header>
        ${content}
        <a class="web-open-link" href="${url}" target="_blank" rel="noopener noreferrer">فتح في Safari ↗</a>
        <div class="resize-handle" data-resize-handle aria-label="تغيير حجم النافذة"></div>
      </article>`;
  }

  const progress = item.progress
    ? '<div class="window-progress" aria-hidden="true"><span></span></div>'
    : "";
  return `
    <article class="virtual-window" data-window-id="${item.id}" aria-label="${item.title}">
      <header class="window-titlebar" data-drag-handle>
        <i class="window-dot" aria-hidden="true"></i>
        <span class="window-title">${item.title}</span>
        <button class="window-close" type="button" aria-label="إغلاق ${item.title}" data-close-window>×</button>
      </header>
      <div class="window-content">
        <p class="window-kicker">${item.kicker}</p>
        <strong>${item.heading}</strong>
        <p>${item.description}</p>
        ${progress}
      </div>
      <div class="resize-handle" data-resize-handle aria-label="تغيير حجم النافذة"></div>
    </article>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function renderWindows() {
  const eyeCount = stereoEnabled ? 2 : 1;
  eyeContainer.replaceChildren();

  for (let index = 0; index < eyeCount; index += 1) {
    const eye = document.createElement("div");
    eye.className = "eye";
    eye.setAttribute("aria-label", stereoEnabled ? (index === 0 ? "العين اليسرى" : "العين اليمنى") : "المشهد");
    const layer = document.createElement("div");
    layer.className = "window-layer";
    layer.innerHTML = windows.map(windowMarkup).join("");
    eye.append(layer);
    const pointer = document.createElement("div");
    pointer.className = "hand-pointer";
    pointer.setAttribute("aria-hidden", "true");
    eye.append(pointer);
    eyeContainer.append(eye);
  }

  updateWindowViews();
  updateHandCursors(smoothedHandPoint, handPinching);
  bindWindowControls();
  windowCount.textContent = formatWindowCount(windows.length);
}

function formatWindowCount(count) {
  if (count === 0) return "لا توجد نوافذ";
  if (count === 1) return "نافذة واحدة";
  if (count === 2) return "نافذتان";
  return count < 11 ? `${count} نوافذ` : `${count} نافذة`;
}

function parseWebUrl(value) {
  const trimmed = value.trim();
  const looksLikeUrl = /^https?:\/\//i.test(trimmed)
    || /^(?:www\.)?[\w-]+(?:\.[\w-]+)+(?:[:/]|$)/i.test(trimmed);
  if (!looksLikeUrl) return null;

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const url = new URL(candidate);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("استخدم رابطاً يبدأ بـ https:// أو http:// فقط.");
  }
  return url;
}

function getEmbedUrl(url) {
  if (url.protocol !== "https:" || url.origin === window.location.origin) return null;

  const host = url.hostname.replace(/^www\./i, "").toLowerCase();
  let videoId = null;

  if (host === "youtu.be") {
    videoId = url.pathname.split("/").filter(Boolean)[0];
  } else if (host === "youtube.com" || host === "m.youtube.com") {
    videoId = url.searchParams.get("v");
    videoId ||= url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)/)?.[1];
  }
  if (videoId && /^[\w-]{11}$/.test(videoId)) {
    return `https://www.youtube-nocookie.com/embed/${videoId}?playsinline=1&controls=1`;
  }

  if (host === "tiktok.com") {
    const tiktokId = url.pathname.match(/\/video\/(\d+)/)?.[1];
    if (tiktokId) {
      return `https://www.tiktok.com/player/v1/${tiktokId}?controls=1&progress_bar=1&play_button=1&volume_control=1&fullscreen_button=1`;
    }
  }

  if (host === "instagram.com") {
    const post = url.pathname.match(/^\/(reel|p|tv)\/([^/]+)/);
    if (post) return `https://www.instagram.com/${post[1]}/${post[2]}/embed/`;
  }

  if (host === "x.com" || host === "twitter.com") {
    const statusId = url.pathname.match(/\/status\/(\d+)/)?.[1];
    if (statusId) return `https://platform.twitter.com/embed/Tweet.html?id=${statusId}`;
  }

  return url.href;
}

function addWebWindow(title, url, embedUrl, description) {
  if (windows.filter((item) => item.kind === "web").length >= maxWebWindows) {
    showToast(`للحفاظ على أداء iPhone، أغلق إحدى نوافذ الويب قبل إضافة أخرى (الحد ${maxWebWindows}).`);
    return false;
  }

  const offset = (windows.filter((item) => item.kind === "web").length % 3) * 4;
  windows.push({
    id: nextWindowId,
    kind: "web",
    title,
    url: url.href,
    embedUrl,
    description,
    x: 18 + offset,
    y: 17 + offset,
    width: 58,
    height: 62,
    accent: "#72e3c1",
  });
  nextWindowId += 1;
  renderWindows();
  return true;
}

function updateWindowViews() {
  for (const item of windows) {
    for (const element of eyeContainer.querySelectorAll(`[data-window-id="${item.id}"]`)) {
      element.style.left = `${item.x}%`;
      element.style.top = `${item.y}%`;
      element.style.width = `${item.width}%`;
      element.style.height = `${item.height}%`;
      element.style.setProperty("--window-accent", item.accent);
    }
  }
}

function bindWindowControls() {
  for (const element of eyeContainer.querySelectorAll(".virtual-window")) {
    const id = Number(element.dataset.windowId);
    const item = windows.find((windowItem) => windowItem.id === id);
    const eye = element.closest(".eye");
    const titlebar = element.querySelector("[data-drag-handle]");
    const resizeHandle = element.querySelector("[data-resize-handle]");
    const closeButton = element.querySelector("[data-close-window]");

    titlebar.addEventListener("pointerdown", (event) => {
      if (event.target.closest("[data-close-window]")) return;
      beginWindowGesture(event, item, eye, "move");
    });

    resizeHandle.addEventListener("pointerdown", (event) => {
      beginWindowGesture(event, item, eye, "resize");
    });

    closeButton.addEventListener("click", () => {
      const index = windows.findIndex((windowItem) => windowItem.id === id);
      if (index !== -1) windows.splice(index, 1);
      renderWindows();
    });
  }
}

function beginWindowGesture(event, item, eye, gesture) {
  if (event.button !== undefined && event.button !== 0) return;
  event.preventDefault();
  const startX = event.clientX;
  const startY = event.clientY;
  const bounds = eye.getBoundingClientRect();
  const start = { x: item.x, y: item.y, width: item.width, height: item.height };
  const move = (moveEvent) => {
    if (gesture === "move") {
      item.x = clamp(start.x + ((moveEvent.clientX - startX) / bounds.width) * 100, 0, 96 - item.width);
      item.y = clamp(start.y + ((moveEvent.clientY - startY) / bounds.height) * 100, 0, 96 - item.height);
    } else {
      item.width = clamp(start.width + ((moveEvent.clientX - startX) / bounds.width) * 100, 18, 96 - item.x);
      item.height = clamp(start.height + ((moveEvent.clientY - startY) / bounds.height) * 100, 18, 96 - item.y);
    }
    updateWindowViews();
  };
  const end = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
  };

  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end, { once: true });
  window.addEventListener("pointercancel", end, { once: true });
}

function clamp(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), maximum);
}

function updateHandCursors(point, pinching) {
  for (const cursor of eyeContainer.querySelectorAll(".hand-pointer")) {
    cursor.classList.toggle("is-visible", point !== null);
    cursor.classList.toggle("is-pinching", pinching);
    if (point) {
      cursor.style.left = `${point.x * 100}%`;
      cursor.style.top = `${point.y * 100}%`;
    }
  }
}

function mapHandPointToScene(point) {
  const eye = eyeContainer.firstElementChild;
  if (!eye || !trackingVideo?.videoWidth || !trackingVideo.videoHeight) return null;

  const bounds = eye.getBoundingClientRect();
  const scale = Math.max(bounds.width / trackingVideo.videoWidth, bounds.height / trackingVideo.videoHeight);
  const renderedWidth = trackingVideo.videoWidth * scale;
  const renderedHeight = trackingVideo.videoHeight * scale;
  const cropX = (renderedWidth - bounds.width) / 2;
  const cropY = (renderedHeight - bounds.height) / 2;

  return {
    x: clamp((point.x * renderedWidth - cropX) / bounds.width, 0, 1),
    y: clamp((point.y * renderedHeight - cropY) / bounds.height, 0, 1),
  };
}

function findHandGestureTarget(point) {
  const x = point.x * 100;
  const y = point.y * 100;
  const eyeWidth = scene.clientWidth / (stereoEnabled ? 2 : 1);
  const titleHeight = clamp((40 / scene.clientHeight) * 100, 4, 12);
  const resizeWidth = clamp((28 / eyeWidth) * 100, 5, 18);
  const resizeHeight = clamp((28 / scene.clientHeight) * 100, 4, 14);

  for (const item of [...windows].reverse()) {
    const inside = x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height;
    if (!inside) continue;

    const resizeCorner = x >= item.x + item.width - resizeWidth && y >= item.y + item.height - resizeHeight;
    if (resizeCorner) {
      return { id: item.id, mode: "resize", startX: x, startY: y, x: item.x, y: item.y, width: item.width, height: item.height };
    }
    if (y <= item.y + titleHeight) {
      return { id: item.id, mode: "move", startX: x, startY: y, x: item.x, y: item.y, width: item.width, height: item.height };
    }
  }
  return null;
}

function applyHandGesture(point) {
  if (!pinchTarget) return;
  const item = windows.find((windowItem) => windowItem.id === pinchTarget.id);
  if (!item) {
    pinchTarget = null;
    return;
  }

  const x = point.x * 100;
  const y = point.y * 100;
  if (pinchTarget.mode === "move") {
    item.x = clamp(pinchTarget.x + x - pinchTarget.startX, 0, 96 - item.width);
    item.y = clamp(pinchTarget.y + y - pinchTarget.startY, 0, 96 - item.height);
  } else {
    item.width = clamp(pinchTarget.width + x - pinchTarget.startX, 18, 96 - item.x);
    item.height = clamp(pinchTarget.height + y - pinchTarget.startY, 18, 96 - item.y);
  }
  updateWindowViews();
}

function processHandLandmarks(landmarks) {
  if (!landmarks?.length) {
    missingHandFrames += 1;
    updateHandCursors(null, false);
    handStatus.textContent = "أظهر يدك أمام الكاميرا";
    if (missingHandFrames > 4) {
      handPinching = false;
      pinchTarget = null;
      smoothedHandPoint = null;
    }
    return;
  }

  missingHandFrames = 0;
  const indexTip = landmarks[8];
  const thumbTip = landmarks[4];
  const point = mapHandPointToScene(indexTip);
  if (!point) return;
  smoothedHandPoint = smoothedHandPoint
    ? { x: smoothedHandPoint.x * 0.65 + point.x * 0.35, y: smoothedHandPoint.y * 0.65 + point.y * 0.35 }
    : point;

  const sourceScale = Math.max(trackingVideo.videoWidth, trackingVideo.videoHeight);
  const pinchDistance = Math.hypot(
    (thumbTip.x - indexTip.x) * trackingVideo.videoWidth,
    (thumbTip.y - indexTip.y) * trackingVideo.videoHeight,
  ) / sourceScale;
  const isPinching = handPinching ? pinchDistance < 0.075 : pinchDistance < 0.055;

  if (isPinching && !handPinching) pinchTarget = findHandGestureTarget(smoothedHandPoint);
  handPinching = isPinching;
  if (handPinching) applyHandGesture(smoothedHandPoint);

  updateHandCursors(smoothedHandPoint, handPinching);
  handStatus.textContent = handPinching
    ? (pinchTarget ? "تمسك النافذة" : "أفلت، ثم اقرص شريط العنوان أو الزاوية")
    : "وجّه السبابة واقرص للتحريك";
}

function scheduleHandDetection() {
  if (!handTrackingEnabled) return;
  const now = performance.now();
  if (trackingVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && now - lastHandDetection >= 80) {
    lastHandDetection = now;
    try {
      const result = handLandmarker.detectForVideo(trackingVideo, now);
      processHandLandmarks(result.landmarks?.[0]);
    } catch (error) {
      stopHandTracking();
      showToast(`توقف تتبع اليد: ${error.message || "تعذر تحليل صورة الكاميرا."}`);
      return;
    }
  }
  handFrameRequest = window.requestAnimationFrame(scheduleHandDetection);
}

async function createHandLandmarkerFromSource(source) {
  const { FilesetResolver, HandLandmarker } = await import(source.bundle);
  const vision = await FilesetResolver.forVisionTasks(source.wasm);
  const modelOptions = {
    baseOptions: { modelAssetPath: handModelUrl, delegate: "GPU" },
    runningMode: "VIDEO",
    numHands: 1,
  };
  try {
    return await HandLandmarker.createFromOptions(vision, modelOptions);
  } catch {
    modelOptions.baseOptions.delegate = "CPU";
    return HandLandmarker.createFromOptions(vision, modelOptions);
  }
}

async function createHandLandmarker() {
  let lastError;
  for (const source of mediapipeSources) {
    try {
      return await createHandLandmarkerFromSource(source);
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`تعذر تنزيل مكتبة أو نموذج تتبع اليد من الإنترنت. ${lastError?.message || ""}`);
}

function stopHandTracking() {
  if (handFrameRequest !== null) window.cancelAnimationFrame(handFrameRequest);
  handFrameRequest = null;
  handTrackingEnabled = false;
  handPinching = false;
  pinchTarget = null;
  smoothedHandPoint = null;
  trackingVideo = null;
  handLandmarker?.close();
  handLandmarker = null;
  updateHandCursors(null, false);
  handControlButton.classList.remove("is-active");
  handControlButton.setAttribute("aria-pressed", "false");
  handControlLabel.textContent = "تحكم باليد";
  handStatus.classList.remove("is-active");
  handStatus.textContent = "اليد: متوقفة";
}

function bindCameraVideos() {
  for (const video of cameraLayer.querySelectorAll("video")) {
    video.srcObject = cameraStream;
    video.play().catch(() => {
      showToast("تعذّر تشغيل معاينة الكاميرا. تحقّق من إذن المتصفح ثم أعد المحاولة.");
    });
  }
}

function renderCamera() {
  cameraLayer.replaceChildren();
  if (!cameraStream) {
    trackingVideo = null;
    return;
  }

  const videoCount = stereoEnabled ? 2 : 1;
  for (let index = 0; index < videoCount; index += 1) {
    const video = document.createElement("video");
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("aria-label", "معاينة الكاميرا الخلفية");
    video.style.position = "absolute";
    video.style.insetBlock = "0";
    video.style.left = stereoEnabled ? `${index * 50}%` : "0";
    video.style.width = stereoEnabled ? "50%" : "100%";
    cameraLayer.append(video);
  }
  bindCameraVideos();
  if (handTrackingEnabled) trackingVideo = cameraLayer.querySelector("video");
}

function updateCameraControls() {
  const isOn = cameraStream !== null;
  cameraButton.classList.toggle("is-active", isOn);
  cameraButtonLabel.textContent = isOn ? "إيقاف الكاميرا" : "تشغيل الكاميرا";
  cameraStatus.classList.toggle("is-live", isOn);
  cameraStatus.lastChild.textContent = isOn ? " الكاميرا تعمل" : " الكاميرا متوقفة";
  environmentButton.textContent = cameraVisible ? "إخفاء الكاميرا" : "إظهار الكاميرا";
  environmentButton.disabled = !isOn;
  cameraLayer.style.opacity = cameraVisible && isOn ? "1" : "0";
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    showToast("المتصفح لا يدعم الكاميرا هنا. افتح الموقع عبر HTTPS في Safari حديث.");
    return false;
  }

  cameraButton.disabled = true;
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
    });
    cameraVisible = true;
    renderCamera();
    updateCameraControls();
    return true;
  } catch (error) {
    cameraStream = null;
    const message = error.name === "NotAllowedError"
      ? "لم يُسمح بالوصول إلى الكاميرا. امنح Safari إذن الكاميرا من إعدادات الموقع ثم حاول مجدداً."
      : error.name === "NotFoundError"
        ? "لم يتم العثور على كاميرا متاحة على هذا الجهاز."
        : "تعذّر تشغيل الكاميرا. تأكد من HTTPS وأغلق أي تطبيق آخر يستخدم الكاميرا.";
    showToast(message);
    updateCameraControls();
    return false;
  } finally {
    cameraButton.disabled = false;
  }
}

function stopCamera() {
  stopHandTracking();
  if (cameraStream) {
    for (const track of cameraStream.getTracks()) track.stop();
    cameraStream = null;
  }
  cameraLayer.replaceChildren();
  cameraVisible = true;
  updateCameraControls();
}

document.querySelector("#camera-button").addEventListener("click", () => {
  if (cameraStream) stopCamera();
  else void startCamera();
});

handControlButton.addEventListener("click", async () => {
  if (handTrackingEnabled) {
    stopHandTracking();
    return;
  }

  handControlButton.disabled = true;
  handStatus.textContent = "جارٍ تحميل تتبع اليد...";
  try {
    if (!cameraStream && !(await startCamera())) {
      handStatus.classList.remove("is-active");
      handStatus.textContent = "تعذر تشغيل الكاميرا";
      return;
    }
    handLandmarker = await createHandLandmarker();
    if (!cameraStream) throw new Error("انقطع اتصال الكاميرا.");
    trackingVideo = cameraLayer.querySelector("video");
    if (!trackingVideo) throw new Error("لم يتم العثور على معاينة الكاميرا.");
    await trackingVideo.play();
    handTrackingEnabled = true;
    handControlButton.classList.add("is-active");
    handControlButton.setAttribute("aria-pressed", "true");
    handControlLabel.textContent = "إيقاف تحكم اليد";
    handStatus.classList.add("is-active");
    handStatus.textContent = "أظهر يدك أمام الكاميرا";
    handFrameRequest = window.requestAnimationFrame(scheduleHandDetection);
  } catch (error) {
    handLandmarker?.close();
    handLandmarker = null;
    handStatus.classList.remove("is-active");
    handStatus.textContent = "تعذر تشغيل تتبع اليد";
    showToast(`تعذر تشغيل تتبع اليد. تحقق من اتصال الإنترنت وإذن الكاميرا. ${error.message || ""}`, 12000);
  } finally {
    handControlButton.disabled = false;
  }
});

document.querySelector("#add-window-button").addEventListener("click", () => {
  const offset = (windows.length % 5) * 3;
  windows.push({
    id: nextWindowId,
    title: `نافذة ${nextWindowId - 1}`,
    x: clamp(25 + offset, 0, 58),
    y: clamp(20 + offset, 0, 55),
    width: 29,
    height: 30,
    accent: nextWindowId % 2 ? "#72e3c1" : "#ffad82",
    kicker: "نافذة افتراضية",
    heading: "مساحتك،<br>بلا حدود.",
    description: "اسحب هذه النافذة أو غيّر حجمها كما تريد.",
    progress: false,
  });
  nextWindowId += 1;
  renderWindows();
});

document.querySelector("#browse-button").addEventListener("click", () => {
  if (typeof browseDialog.showModal === "function") {
    browseDialog.showModal();
    browseQuery.focus();
  } else {
    showToast("استخدم Safari حديثاً لفتح نافذة البحث والمواقع.");
  }
});

document.querySelector("#browse-close").addEventListener("click", () => browseDialog.close());

browseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const query = browseQuery.value.trim();
  if (!query) {
    showToast("اكتب كلمات البحث أو الصق رابطاً أولاً.");
    browseQuery.focus();
    return;
  }

  try {
    const url = parseWebUrl(query);
    if (url) {
      const embedUrl = getEmbedUrl(url);
      addWebWindow(url.hostname.replace(/^www\./i, ""), url, embedUrl, "إذا منع الموقع التضمين، افتحه مباشرة في Safari.");
    } else {
      const encodedQuery = encodeURIComponent(query);
      const provider = searchProvider.value;
      const searchUrl = provider === "youtube"
        ? new URL(`https://www.youtube.com/results?search_query=${encodedQuery}`)
        : provider === "tiktok"
          ? new URL(`https://www.tiktok.com/search?q=${encodedQuery}`)
          : new URL(`https://www.google.com/search?q=${encodedQuery}`);
      window.open(searchUrl.href, "_blank", "noopener,noreferrer");
      addWebWindow(`بحث: ${query.slice(0, 30)}`, searchUrl, null, "فتح نتائج البحث في تبويب Safari جديد.");
    }
    browseDialog.close();
  } catch (error) {
    showToast(error.message || "تعذر فتح هذا الرابط.");
  }
});

stereoButton.addEventListener("click", () => {
  stereoEnabled = !stereoEnabled;
  scene.classList.toggle("is-stereo", stereoEnabled);
  stereoButton.setAttribute("aria-pressed", String(stereoEnabled));
  modeStatus.textContent = stereoEnabled ? "عرض مقسوم — يمين / يسار" : "عرض عادي";
  renderWindows();
  renderCamera();
});

environmentButton.addEventListener("click", () => {
  if (!cameraStream) {
    showToast("شغّل الكاميرا أولاً لتتمكن من إخفائها مع إبقاء النوافذ الافتراضية.");
    return;
  }
  cameraVisible = !cameraVisible;
  updateCameraControls();
});

opacitySlider.addEventListener("input", () => {
  const opacity = Number(opacitySlider.value);
  document.documentElement.style.setProperty("--panel-opacity", String(opacity / 100));
  opacityValue.value = `${opacity}%`;
});

document.querySelector("#fullscreen-button").addEventListener("click", async () => {
  if (document.fullscreenElement) {
    await document.exitFullscreen();
    return;
  }

  if (document.documentElement.requestFullscreen) {
    try {
      await document.documentElement.requestFullscreen();
      return;
    } catch {
      // Fall back to an edge-to-edge layout when the browser blocks native fullscreen.
    }
  }

  setImmersiveMode(true);
});

function setImmersiveMode(enabled) {
  document.body.classList.toggle("is-immersive", enabled);
  if (!enabled) document.body.classList.remove("immersive-controls-hidden");
  document.querySelector("#fullscreen-button").setAttribute("aria-pressed", String(enabled));
  document.querySelector("#fullscreen-button-label").textContent = enabled
    ? "إنهاء ملء الشاشة"
    : " ملء الشاشة";
  document.querySelector("#immersive-controls-button").textContent = "إخفاء الأدوات";
  document.querySelector("#immersive-controls-button").hidden = !enabled;
  document.querySelector("#immersive-exit-button").hidden = !enabled;
}

document.addEventListener("fullscreenchange", () => {
  setImmersiveMode(Boolean(document.fullscreenElement));
});

document.querySelector("#immersive-exit-button").addEventListener("click", async () => {
  if (document.fullscreenElement) {
    await document.exitFullscreen();
  } else {
    setImmersiveMode(false);
  }
});

document.querySelector("#immersive-controls-button").addEventListener("click", (event) => {
  const hidden = document.body.classList.toggle("immersive-controls-hidden");
  event.currentTarget.textContent = hidden ? "إظهار الأدوات" : "إخفاء الأدوات";
});

document.querySelector("#help-button").addEventListener("click", () => {
  if (typeof helpDialog.showModal === "function") helpDialog.showModal();
  else showToast("استخدم Safari حديثاً على اتصال HTTPS، وامنح إذن الكاميرا عند الطلب.");
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && cameraStream) stopCamera();
});

window.addEventListener("pagehide", stopCamera);

renderWindows();
renderCamera();
updateCameraControls();
