const scene = document.querySelector("#scene");
const cameraLayer = document.querySelector("#camera-layer");
const eyeContainer = document.querySelector("#eye-container");
const cameraButton = document.querySelector("#camera-button");
const cameraButtonLabel = document.querySelector("#camera-button-label");
const cameraStatus = document.querySelector("#camera-status");
const modeStatus = document.querySelector("#mode-status");
const stereoButton = document.querySelector("#stereo-button");
const environmentButton = document.querySelector("#environment-button");
const opacitySlider = document.querySelector("#opacity-slider");
const opacityValue = document.querySelector("#opacity-value");
const windowCount = document.querySelector("#window-count");
const toast = document.querySelector("#toast");
const helpDialog = document.querySelector("#help-dialog");
let cameraStream = null;
let stereoEnabled = false;
let cameraVisible = true;
let toastTimeout;
let nextWindowId = 3;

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

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => toast.classList.remove("is-visible"), 5400);
}

function windowMarkup(item) {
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
    eyeContainer.append(eye);
  }

  updateWindowViews();
  bindWindowControls();
  windowCount.textContent = formatWindowCount(windows.length);
}

function formatWindowCount(count) {
  if (count === 0) return "لا توجد نوافذ";
  if (count === 1) return "نافذة واحدة";
  if (count === 2) return "نافذتان";
  return count < 11 ? `${count} نوافذ` : `${count} نافذة`;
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
  if (!cameraStream) return;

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
    return;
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
  } catch (error) {
    cameraStream = null;
    const message = error.name === "NotAllowedError"
      ? "لم يُسمح بالوصول إلى الكاميرا. امنح Safari إذن الكاميرا من إعدادات الموقع ثم حاول مجدداً."
      : error.name === "NotFoundError"
        ? "لم يتم العثور على كاميرا متاحة على هذا الجهاز."
        : "تعذّر تشغيل الكاميرا. تأكد من HTTPS وأغلق أي تطبيق آخر يستخدم الكاميرا.";
    showToast(message);
    updateCameraControls();
  } finally {
    cameraButton.disabled = false;
  }
}

function stopCamera() {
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
