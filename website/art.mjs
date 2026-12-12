// Vector tooling for the gilt cover and the night sky. Repeated motifs share geometry.
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const radial = (n, shape) =>
  repeat(n, (i) => `<g transform="rotate(${(i * 360) / n})">${shape}</g>`);
const rosette = radial(
  12,
  '<path d="M0 -46 Q17 -28 0 -12 Q-17 -28 0 -46Z"/><circle cy="-38" r="2" fill="currentColor"/>',
);
const corners = repeat(
  4,
  (i) =>
    `<g transform="translate(${i % 2 ? 334 : 66} ${i > 1 ? 494 : 66}) scale(${i % 2 ? -1 : 1} ${i > 1 ? -1 : 1})"><path d="M0 128 Q13 90 45 93 Q54 55 93 45 Q90 13 128 0H0Z" fill="#063536" stroke-width="2"/><use href="#flower" transform="translate(30 30) scale(.64)"/><path d="M7 101 Q37 75 13 59 M101 7 Q75 37 59 13"/></g>`,
);
export const cover = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 560" fill="none" stroke="url(#foil)" color="#fada86">
<defs>
<linearGradient id="foil" x2="90%" y2="45%"><stop stop-color="#b07933"/><stop offset=".29" stop-color="#fff5bb"/><stop offset=".59" stop-color="#c9943b"/><stop offset=".9" stop-color="#ffeb9e"/><stop offset="1" stop-color="#aa6929"/></linearGradient>
<linearGradient id="hide" x2=".95" y2=".6"><stop stop-color="#196159"/><stop offset=".55" stop-color="#0b4541"/><stop offset="1" stop-color="#032621"/></linearGradient>
<g id="flower" stroke="#e9be68" stroke-width="1.6">${rosette}<circle r="9"/></g>
<pattern id="repeat" width="48" height="48" patternUnits="userSpaceOnUse"><path stroke="#dbaf60" stroke-width=".8" d="M0 10L10 0H38L48 10V38L38 48H10L0 38ZM0 24L24 0L48 24L24 48Z"/><use href="#flower" transform="translate(24 24) scale(.42)"/></pattern>
<pattern id="vine" width="28" height="28" patternUnits="userSpaceOnUse"><use href="#flower" transform="translate(14 14) scale(.29)"/></pattern>
</defs>
<rect x="2" y="2" width="396" height="556" rx="8" fill="url(#hide)" stroke-width="4"/>
<rect x="13" y="13" width="374" height="534" rx="3" stroke-width="2"/>
<rect x="21" y="21" width="358" height="518" stroke-width="5"/>
<rect x="28" y="28" width="344" height="504" fill="url(#vine)" />
<rect x="56" y="56" width="288" height="448" fill="url(#hide)" stroke-width="4"/>
<rect x="65" y="65" width="270" height="430" fill="url(#repeat)" fill-opacity=".29" stroke-width="2"/>
${corners}
<g transform="translate(200 280)">
${[1, -1].map((s) => `<g transform="scale(1 ${s})"><path fill="#05312d" stroke-width="3" d="M0 208C-10 166 -44 178 -35 141Q-86 143 -75 96L75 96Q86 143 35 141C44 178 10 166 0 208Z"/><use href="#flower" transform="translate(0 145) scale(.65)"/><path d="M0 180L0 199"/></g>`).join("")}
<circle r="116" fill="#063934" stroke-width="5"/>
${radial(24, '<path d="M0 -132Q32 -106 0 -82Q-32 -106 0 -132Z" stroke="#eac67e" stroke-width="1.6"/><path d="M0 -121L5 -109L0 -98L-5 -109Z" fill="#f7cf71" stroke="none"/>')}
<circle r="88" fill="#08332e" stroke-width="4"/><circle r="81" stroke-width="2" stroke-dasharray="2 3"/>
<path d="M-39 49Q0 66 39 49M-39 -49Q0 -66 39 -49" stroke-width="2"/>
</g></svg>`;

export const halo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-320 -320 640 640" fill="none" stroke="#f7d795">
<defs><g id="petal"><path d="M0 -278 Q12 -248 30 -245 L0 -207 L-30 -245 Q-12 -248 0 -278Z M0 -270L13 -242L0 -220L-13 -242Z"/><circle cy="-288" r="2" fill="#ffe89c"/></g></defs>
<circle r="295" stroke-dasharray="1 6" stroke-width="2"/><circle r="281"/><circle r="251"/><circle r="216"/>
<g opacity=".6">${radial(32, '<use href="#petal"/>')}</g>
${radial(8, '<path d="M0 -306L6 -281L0 -265L-6 -281Z" fill="#f2cc75"/>')}
</svg>`;

// Silhouettes fade into atmospheric haze at increasing distances.
export function landscape() {
  let seed = 241;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function ridge(y, amp, shade) {
    let line = "";
    for (let x = 0; x <= 1600; x += 4) {
      const h =
        y +
        amp *
          (0.58 * Math.sin(x / 194 + y) +
            0.28 * Math.cos(x / 87) +
            0.09 * Math.sin(x / 21) +
            0.08 * random()) +
        Math.sin(x / 505) * 78;
      line += `L${x} ${Math.round(h)}`;
    }
    return `<path fill="${shade}" d="M0 480${line}V480Z"/>`;
  }
  const tower =
    '<path d="M-6 0L-4 -105H-8V-110H-4V-148L0 -173L4 -148V-110H8V-105H4L6 0Z"/><path stroke="#eec082" stroke-width="2" d="M-2 -115V-129M2 -115V-129"/>';
  const dome =
    '<path d="M-37 0V-38H-41C-44 -70 -15 -73 0 -94C15 -73 44 -70 41 -38H37V0Z"/><path stroke="#194247" stroke-width="2" d="M0 -90V-107"/>' +
    repeat(
      6,
      (i) =>
        `<rect x="${i * 11 - 29}" y="-28" width="3" height="12" rx="2" fill="#fed392"/>`,
    ) +
    "</g>";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 480" preserveAspectRatio="none">
${ridge(228, 54, "#4c807e")}${ridge(261, 61, "#295e60")}
<g fill="#194247">${[20, 166, 1430, 1570].map((x, i) => `<g transform="translate(${x} 296) scale(${[1.2, 0.9, 0.72, 1.3][i]})">${tower}</g>`).join("")}
${[55, 95, 133, 1470, 1510, 1550].map((x, i) => `<g transform="translate(${x} 299) scale(${i % 3 === 1 ? 1.25 : 0.6})">${dome}`).join("")}
<path d="M0 286H194V370H0ZM1400 283H1600V370H1400Z"/></g>
${ridge(286, 45, "#113a40")}${ridge(319, 56, "#0a2b32")}${ridge(351, 46, "#061f26")}
</svg>`;
}
