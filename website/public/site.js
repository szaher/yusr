const arabic = document.documentElement.lang === "ar";
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const menu = document.querySelector("nav");
const toggle = document.querySelector("button");
function setMenu(open) {
  menu.classList.toggle("open", open);
  toggle.setAttribute("aria-expanded", String(open));
}
document.addEventListener("click", (event) => {
  setMenu(
    event.target instanceof Node &&
      toggle.contains(event.target) &&
      !menu.classList.contains("open"),
  );
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.classList.contains("open")) {
    setMenu(false);
    toggle.focus();
  }
});
const sliders = Array.from(document.querySelectorAll("input"));
const number = new Intl.NumberFormat(arabic ? "ar-EG" : "en", {
  maximumFractionDigits: 1,
});
function updatePlan() {
  const [lines, days] = sliders.map((slider) => {
    const value = slider.valueAsNumber;
    slider.parentElement.querySelector("b").textContent = number.format(value);
    return value;
  });
  const pages = (lines * days * 4) / 15;
  document.querySelector("output").value = arabic
    ? `عدد الصفحات في أربعة أسابيع: ${number.format(pages)}`
    : `${number.format(pages)} pages in four weeks`;
}
sliders.forEach((slider) => slider.addEventListener("input", updatePlan));
updatePlan();

const scene = document.querySelector(".scene");
const book = /** @type {HTMLElement} */ (document.querySelector(".mushaf"));
scene.addEventListener("pointermove", (event) => {
  if (
    motion.matches ||
    !(event instanceof PointerEvent) ||
    event.pointerType === "touch"
  )
    return;
  const bounds = scene.getBoundingClientRect();
  book.style.setProperty(
    "--x",
    24 - (16 * (event.clientY - bounds.top)) / bounds.height + "deg",
  );
  book.style.setProperty(
    "--y",
    -44 + (34 * (event.clientX - bounds.left)) / bounds.width + "deg",
  );
});
function resetBook() {
  book.style.removeProperty("--x");
  book.style.removeProperty("--y");
}
scene.addEventListener("pointerleave", resetBook);
motion.addEventListener("change", resetBook);

// Draw the sky once per resize, with a denser field of gold dust near the book.
const sky = document.querySelector("canvas");
function paintSky() {
  const ctx = sky.getContext("2d");
  if (!ctx) return;
  const scale = Math.min(devicePixelRatio, 2);
  const { width, height } = sky.getBoundingClientRect();
  sky.width = width * scale;
  sky.height = height * scale;
  ctx.scale(scale, scale);
  const area = scene.getBoundingClientRect();
  const top = area.top - sky.getBoundingClientRect().top;
  let seed = 127;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < width * 0.55 + 220; i++) {
    const angle = random() * Math.PI * 2;
    const radius = (0.34 + random() * 0.24) * area.width;
    const x =
      i < 220
        ? area.left + area.width / 2 + radius * Math.cos(angle)
        : random() * width;
    const y =
      i < 220
        ? top + area.height / 2 + radius * Math.sin(angle)
        : random() * height;
    const size = random() ** 4 * 1.35 + 0.3;
    ctx.globalAlpha = (0.2 + random() * 0.8) * (i < 220 ? 1 : 0.5);
    ctx.fillStyle = i < 220 ? "#ffdc8c" : "#f5ffed";
    ctx.shadowColor = "#fcd071";
    ctx.shadowBlur = size > 1 ? 6 : 0;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    if (size > 1.45 && i < 220) {
      ctx.fillRect(x - 0.4, y - 6, 0.8, 12);
      ctx.fillRect(x - 4, y - 0.4, 8, 0.8);
    }
  }
}
new ResizeObserver(paintSky).observe(sky);
