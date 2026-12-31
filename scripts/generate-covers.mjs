/**
 * สร้างภาพปกเกมเป็น SVG ลง public/games/ ด้วยคำสั่ง `node scripts/generate-covers.mjs`
 * แต่ละเกมมี 2 ไฟล์: <slug>.svg (การ์ด) และ <slug>-wide.svg (แบนเนอร์หน้ารายละเอียด)
 * ใช้เลขสุ่มจาก slug จึงได้ไฟล์เดิมทุกครั้งที่รัน
 */
import { mkdirSync, writeFileSync } from "node:fs";

const CARD = { w: 560, h: 350, wide: false };
const WIDE = { w: 1200, h: 320, wide: true };

function createRandom(text) {
  let state = 2166136261;
  for (const char of text) state = Math.imul(state ^ char.codePointAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n = (value) => String(Math.round(value));
const rect = (x, y, w, h, fill, extra = "") =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"${extra}/>`;
const circle = (x, y, r, fill, extra = "") =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"${extra}/>`;
const poly = (points, fill, extra = "") =>
  `<path d="M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z" fill="${fill}"${extra}/>`;
const opacity = (value) => ` opacity="${value}"`;

/** จุดเด่นของภาพ: กลางการ์ด แต่เยื้องขวาในแบนเนอร์ */
const focus = ({ w, wide }) => (wide ? w * 0.62 : w * 0.5);

function stars({ w, h }, random, color = "#FFF4D6") {
  const count = Math.round((w * h) / 5500);
  return Array.from({ length: count }, () =>
    circle(random() * w, random() * h * 0.75, random() < 0.3 ? 2 : 1, color),
  ).join("");
}

function ridge({ w, h }, random, base, height, step, color) {
  const points = [[0, h]];
  for (let x = 0, up = false; x <= w + step; x += step, up = !up) {
    points.push([x, h * base - (up ? h * height * (0.6 + random() * 0.4) : 0)]);
  }
  return poly([...points, [w, h]], color);
}

function cloud(x, y, size, color = "#FFFFFF") {
  return (
    circle(x - size, y, size * 0.6, color) +
    circle(x, y - size * 0.3, size * 0.8, color) +
    circle(x + size, y, size * 0.6, color) +
    rect(x - size, y, size * 2, size * 0.58, color)
  );
}

function pine(x, y, size, color) {
  return poly([[x - size * 0.35, y], [x, y - size], [x + size * 0.35, y]], color);
}

function star4(x, y, r, color) {
  const inner = r * 0.2;
  const points = Array.from({ length: 8 }, (_, index) => {
    const radius = index % 2 === 0 ? r : inner * 1.4;
    const angle = (index * Math.PI) / 4 - Math.PI / 2;
    return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
  });
  return poly(points, color);
}

const scenes = {
  starfall(size, random, [sky, halo, far, near, glow]) {
    const { w, h } = size;
    const x = focus(size) + w * 0.12;
    const y = h * 0.36;
    return (
      rect(0, 0, w, h, sky) +
      circle(x, y, h * 0.56, halo, opacity(0.45)) +
      circle(x, y, h * 0.38, halo) +
      stars(size, random) +
      poly([[x - h * 0.62, 0], [x - h * 0.36, 0], [x, y]], glow, opacity(0.6)) +
      ridge(size, random, 0.92, 0.42, w / 6, far) +
      ridge(size, random, 1, 0.26, w / 5, near) +
      star4(x, y, h * 0.24, glow) +
      star4(x, y, h * 0.13, "#FFFFFF")
    );
  },
  castle(size, random, [sky, wall, shade, grass, accent]) {
    const { w, h } = size;
    const u = h / 20;
    const x = focus(size) - 6 * u;
    const ground = 15 * u;
    const windows = [[1.5, 8], [5.5, 6], [9.5, 8]];
    const tree = (left) =>
      rect(left + u, 11 * u, u * 1.4, 4 * u, "#6B432A") + rect(left - u * 0.3, 8 * u, 4 * u, 4 * u, "#2F7A47");
    return (
      rect(0, 0, w, h, sky) +
      rect(w * 0.76, 2 * u, 4 * u, 4 * u, "#FFE08A") +
      rect(w * 0.76 - u, 3 * u, 6 * u, 2 * u, "#FFE08A") +
      rect(w * 0.07, 3 * u, 6 * u, u, "#FFFFFF") +
      rect(w * 0.07 + u, 2 * u, 3 * u, u, "#FFFFFF") +
      tree(w * 0.08) + tree(w * 0.86) +
      rect(x, 6 * u, 3.6 * u, 9 * u, wall) +
      rect(x + 8.4 * u, 6 * u, 3.6 * u, 9 * u, wall) +
      rect(x + 3 * u, 9 * u, 6 * u, 6 * u, shade) +
      rect(x + 4 * u, 4 * u, 4 * u, 11 * u, wall) +
      [0, 2.4, 4, 6.8, 8.4, 10.8].map((left, index) =>
        rect(x + left * u, (index === 2 || index === 3 ? 3 : 5) * u, 1.2 * u, u, wall)).join("") +
      windows.map(([left, top]) => rect(x + left * u, top * u, u, 2 * u, "#4A2E22")).join("") +
      rect(x + 5 * u, 12 * u, 2 * u, 3 * u, "#4A2E22") +
      rect(x + 5.8 * u, u, 0.3 * u, 3 * u, "#4A2E22") +
      rect(x + 6 * u, u, 2 * u, 1.4 * u, accent) +
      rect(0, ground, w, h - ground, grass) +
      Array.from({ length: Math.ceil(w / (3 * u)) }, (_, index) =>
        rect(index * 3 * u + u, 17 * u, u, u, "#000000", opacity(0.18))).join("")
    );
  },
  sword(size, random, [sky, ring, sun, far, near]) {
    const { w, h } = size;
    const x = focus(size);
    const y = h * 0.46;
    return (
      rect(0, 0, w, h, sky) +
      [0.48, 0.36, 0.24].map((r, index) => circle(x, y, h * r, ring, opacity(0.3 + index * 0.25))).join("") +
      circle(x, y, h * 0.14, sun) +
      stars(size, random) +
      ridge(size, random, 0.9, 0.24, w / 4, far) +
      ridge(size, random, 1, 0.12, w / 5, near) +
      poly([[x - h * 0.025, h * 0.22], [x, h * 0.14], [x + h * 0.025, h * 0.22], [x + h * 0.025, h * 0.64], [x - h * 0.025, h * 0.64]], "#F4EDE4") +
      rect(x - h * 0.1, h * 0.64, h * 0.2, h * 0.025, "#F2B84B") +
      rect(x - h * 0.015, h * 0.66, h * 0.03, h * 0.1, "#5B2A1E") +
      circle(x, h * 0.78, h * 0.022, "#F2B84B")
    );
  },
  island(size, random, [sky, land, rock, roof, sun]) {
    const { w, h } = size;
    const x = focus(size);
    const top = h * 0.56;
    return (
      rect(0, 0, w, h, sky) +
      circle(w * 0.2, h * 0.26, h * 0.12, sun) +
      cloud(w * 0.18, h * 0.8, h * 0.1) + cloud(w * 0.82, h * 0.32, h * 0.07) + cloud(w * 0.9, h * 0.86, h * 0.09) +
      poly([[x - h * 0.34, top], [x + h * 0.34, top], [x + h * 0.14, h * 0.76], [x, h * 0.84], [x - h * 0.16, h * 0.74]], rock) +
      poly([[x - h * 0.36, top], [x + h * 0.36, top], [x + h * 0.28, h * 0.63], [x - h * 0.28, h * 0.63]], land) +
      rect(x - h * 0.22, h * 0.45, h * 0.16, h * 0.11, "#F6E2BE") +
      poly([[x - h * 0.25, h * 0.45], [x - h * 0.14, h * 0.37], [x - h * 0.03, h * 0.45]], roof) +
      poly([[x + h * 0.08, top], [x + h * 0.11, h * 0.24], [x + h * 0.17, h * 0.24], [x + h * 0.2, top]], "#FFFFFF") +
      rect(x + h * 0.09, h * 0.4, h * 0.1, h * 0.05, roof) +
      rect(x + h * 0.11, h * 0.2, h * 0.06, h * 0.05, "#24465C") +
      poly([[x + h * 0.09, h * 0.2], [x + h * 0.14, h * 0.14], [x + h * 0.19, h * 0.2]], roof) +
      cloud(x + h * 0.06, h * 0.96, h * 0.12)
    );
  },
  forest(size, random, [sky, ring, sun, far, near]) {
    const { w, h } = size;
    const x = focus(size);
    const trees = (count, height, color) =>
      Array.from({ length: count }, (_, index) => {
        const left = ((index + 0.3 + random() * 0.4) / count) * w;
        const gap = Math.min(1, Math.abs(left - x) / (h * 0.8));
        return pine(left, h, h * height * (0.35 + gap * 0.65), color);
      }).join("");
    return (
      rect(0, 0, w, h, sky) +
      circle(x, h * 0.58, h * 0.36, ring) + circle(x, h * 0.6, h * 0.24, sun) +
      stars(size, random, "#FFF1D0") +
      trees(Math.round(w / 34), 0.78, far) + trees(Math.round(w / 60), 0.86, near) +
      poly([[x - h * 0.03, h * 0.92], [x, h * 0.78], [x + h * 0.03, h * 0.92]], "#FF6B3D")
    );
  },
  reef(size, random, [sea, ray, sand, a, b, c]) {
    const { w, h } = size;
    const u = h / 14;
    const colors = [a, b, c];
    const columns = Array.from({ length: Math.floor(w / (u * 1.5)) }, (_, index) => {
      const height = (1 + Math.floor(random() * 6)) * u;
      const color = colors[Math.floor(index / 3) % 3];
      if (index % 7 === 3) return "";
      return rect(index * u * 1.5 + u * 0.4, 12 * u - height, u * 1.5, height, color) +
        rect(index * u * 1.5 + u * 0.7, 12.4 * u - height, u * 0.4, u * 0.4, "#FFFFFF", opacity(0.6));
    }).join("");
    const fish = (x, y, color) =>
      rect(x, y, u * 2, u * 1.2, color) + rect(x - u * 0.7, y - u * 0.3, u * 0.7, u * 1.8, color) +
      rect(x + u * 1.4, y + u * 0.3, u * 0.3, u * 0.3, "#0C2B3A");
    return (
      rect(0, 0, w, h, sea) +
      poly([[w * 0.1, 0], [w * 0.28, 0], [w * 0.42, h], [w * 0.14, h]], ray, opacity(0.5)) +
      poly([[w * 0.52, 0], [w * 0.62, 0], [w * 0.8, h], [w * 0.62, h]], ray, opacity(0.5)) +
      columns + rect(0, 12 * u, w, 2 * u, sand) +
      fish(focus(size) - 3 * u, 2.6 * u, b) + fish(focus(size) + u, 4.4 * u, a) + fish(w * 0.2, 3.4 * u, c) +
      circle(focus(size) + 4 * u, 2 * u, 4, "#CDEFF5") + circle(focus(size) + 4.6 * u, 1.2 * u, 3, "#CDEFF5")
    );
  },
  moonTown(size, random, [sky, moon, town, light, accent]) {
    const { w, h } = size;
    const x = focus(size) - h * 0.1;
    let houses = "";
    for (let left = 0; left < w; ) {
      const width = h * (0.18 + random() * 0.14);
      const top = h * (0.68 + random() * 0.1);
      houses += rect(left, top, width + 1, h - top, town);
      if (random() < 0.6) houses += poly([[left - 4, top], [left + width / 2, top - h * 0.1], [left + width + 4, top]], town);
      houses += rect(left + width * 0.25, top + h * 0.08, h * 0.03, h * 0.04, light);
      if (random() < 0.7) houses += rect(left + width * 0.6, top + h * 0.08, h * 0.03, h * 0.04, light);
      left += width;
    }
    return (
      rect(0, 0, w, h, sky) + stars(size, random) +
      circle(x, h * 0.4, h * 0.28, moon) +
      circle(x - h * 0.1, h * 0.33, h * 0.05, "#000000", opacity(0.1)) + circle(x + h * 0.12, h * 0.48, h * 0.07, "#000000", opacity(0.1)) +
      poly([[x + h * 0.02, h * 0.38], [x + h * 0.32, h * 0.4], [x + h * 0.06, h * 0.52]], accent) +
      poly([[x + h * 0.02, h * 0.38], [x + h * 0.18, h * 0.29], [x + h * 0.16, h * 0.39]], "#FFFFFF", opacity(0.7)) +
      houses
    );
  },
  planet(size, random, [sky, land, shade, dome, moon]) {
    const { w, h } = size;
    const x = focus(size);
    return (
      rect(0, 0, w, h, sky) + stars(size, random) +
      circle(x + h * 0.55, h * 0.22, h * 0.09, moon) +
      circle(x, h * 0.96, h * 0.54, land) +
      circle(x - h * 0.2, h * 0.9, h * 0.08, shade) + circle(x + h * 0.24, h * 0.78, h * 0.1, shade) +
      `<path d="M${n(x - h * 0.13)} ${n(h * 0.45)}a${n(h * 0.13)} ${n(h * 0.13)} 0 0 1 ${n(h * 0.26)} 0z" fill="${dome}"/>` +
      pine(x, h * 0.45, h * 0.09, shade) + pine(x - h * 0.32, h * 0.56, h * 0.13, shade) + pine(x + h * 0.32, h * 0.56, h * 0.14, shade) +
      poly([[x - h * 0.5, h * 0.3], [x - h * 0.42, h * 0.14], [x - h * 0.4, h * 0.32]], "#FFFFFF") +
      poly([[x - h * 0.47, h * 0.3], [x - h * 0.42, h * 0.31], [x - h * 0.48, h * 0.4]], "#FFB347")
    );
  },
  city(size, random, [sky, sun, far, near, light]) {
    const { w, h } = size;
    const row = (min, max, color, lit) => {
      let result = "";
      for (let left = 0; left < w; ) {
        const width = h * (0.12 + random() * 0.12);
        const top = h * (min + random() * (max - min));
        result += rect(left, top, width - 3, h - top, color);
        if (lit) {
          for (let y = top + h * 0.05; y < h * 0.94; y += h * 0.09) {
            if (random() < 0.6) result += rect(left + width * 0.2, y, width * 0.45, h * 0.025, light);
          }
        }
        left += width;
      }
      return result;
    };
    return (
      rect(0, 0, w, h, sky) + circle(focus(size), h * 0.44, h * 0.3, sun) +
      [0.46, 0.53, 0.6].map((y) => rect(focus(size) - h * 0.3, h * y, h * 0.6, h * 0.018, sky)).join("") +
      row(0.36, 0.6, far, false) + row(0.55, 0.8, near, true)
    );
  },
  arena(size, random, [sky, floor, line, left, right]) {
    const { w, h } = size;
    const x = focus(size);
    const tower = (cx, color) =>
      poly([[cx - h * 0.09, h * 0.7], [cx - h * 0.05, h * 0.34], [cx + h * 0.05, h * 0.34], [cx + h * 0.09, h * 0.7]], color) +
      poly([[cx - h * 0.06, h * 0.26], [cx, h * 0.12], [cx + h * 0.06, h * 0.26], [cx, h * 0.38]], "#FFFFFF", opacity(0.85));
    return (
      rect(0, 0, w, h, sky) + stars(size, random) +
      poly([[0, h * 0.62], [w, h * 0.62], [w, h], [0, h]], floor) +
      [-0.9, 0, 0.9].map((shift) =>
        poly([[x - 6, h * 0.62], [x + 6, h * 0.62], [x + shift * h + h * 0.12, h], [x + shift * h - h * 0.12, h]], line, opacity(0.55))).join("") +
      tower(x - h * 0.46, left) + tower(x + h * 0.46, right) +
      star4(x, h * 0.44, h * 0.2, line) + circle(x, h * 0.44, h * 0.05, "#FFFFFF")
    );
  },
  desert(size, random, [sky, sun, far, near, dust]) {
    const { w, h } = size;
    const dune = (y, color, shift) =>
      `<path d="M0 ${n(h * y)}Q${n(w * (0.25 + shift))} ${n(h * (y - 0.26))} ${n(w * (0.5 + shift))} ${n(h * y)}T${n(w * 1.1)} ${n(h * (y - 0.05))}V${n(h)}H0Z" fill="${color}"/>`;
    const x = focus(size);
    return (
      rect(0, 0, w, h, sky) + circle(x + h * 0.2, h * 0.34, h * 0.2, sun) +
      [0.2, 0.3, 0.42].map((y, index) => rect(w * (0.08 + index * 0.1), h * y, w * 0.24, h * 0.02, dust, opacity(0.6))).join("") +
      dune(0.72, far, 0.05) + dune(0.88, near, -0.06) +
      rect(x - h * 0.2, h * 0.64, h * 0.32, h * 0.08, "#2B2B3A") + rect(x - h * 0.12, h * 0.57, h * 0.16, h * 0.08, "#2B2B3A") +
      circle(x - h * 0.12, h * 0.73, h * 0.045, "#15151F") + circle(x + h * 0.05, h * 0.73, h * 0.045, "#15151F")
    );
  },
  lotus(size, random, [sky, water, petal, inner, gold]) {
    const { w, h } = size;
    const x = focus(size);
    const petals = (count, length, width, color) =>
      Array.from({ length: count }, (_, index) => {
        const angle = -90 + (index - (count - 1) / 2) * (150 / (count - 1));
        return `<ellipse cx="${n(x + length / 2)}" cy="${n(h * 0.66)}" rx="${n(length / 2)}" ry="${n(width)}" fill="${color}" transform="rotate(${n(angle)} ${n(x)} ${n(h * 0.66)})"/>`;
      }).join("");
    return (
      rect(0, 0, w, h, sky) + circle(x, h * 0.34, h * 0.24, gold, opacity(0.8)) +
      rect(0, h * 0.66, w, h * 0.34, water) +
      petals(7, h * 0.46, h * 0.075, petal) + petals(5, h * 0.34, h * 0.065, inner) +
      [0.12, 0.3, 0.78, 0.92].map((left, index) =>
        `<ellipse cx="${n(w * left)}" cy="${n(h * (0.76 + (index % 2) * 0.12))}" rx="${n(h * 0.14)}" ry="${n(h * 0.035)}" fill="#2F7A5B"/>`).join("") +
      `<ellipse cx="${n(x)}" cy="${n(h * 0.68)}" rx="${n(h * 0.34)}" ry="${n(h * 0.045)}" fill="#2F7A5B"/>`
    );
  },
  gears(size, random, [sky, big, mid, small, accent]) {
    const { w, h } = size;
    const x = focus(size);
    const gear = (cx, cy, r, color) =>
      Array.from({ length: 8 }, (_, index) =>
        `<rect x="${n(cx - r * 0.16)}" y="${n(cy - r * 1.2)}" width="${n(r * 0.32)}" height="${n(r * 2.4)}" fill="${color}" transform="rotate(${index * 22.5} ${n(cx)} ${n(cy)})"/>`).join("") +
      circle(cx, cy, r, color) + circle(cx, cy, r * 0.42, sky);
    return (
      rect(0, 0, w, h, sky) +
      gear(x - h * 0.02, h * 0.5, h * 0.27, big) + gear(x + h * 0.46, h * 0.34, h * 0.15, mid) +
      gear(x - h * 0.5, h * 0.72, h * 0.17, small) + gear(w * 0.06, h * 0.2, h * 0.12, mid) + gear(w * 0.94, h * 0.82, h * 0.16, small) +
      star4(x - h * 0.02, h * 0.5, h * 0.09, accent)
    );
  },
  aurora(size, random, [sky, a, b, far, near]) {
    const { w, h } = size;
    const band = (y, color, bend) =>
      `<path d="M0 ${n(h * y)}Q${n(w * 0.25)} ${n(h * (y - bend))} ${n(w * 0.5)} ${n(h * y)}T${n(w)} ${n(h * (y - 0.04))}" fill="none" stroke="${color}" stroke-width="${n(h * 0.09)}" opacity=".7"/>`;
    return (
      rect(0, 0, w, h, sky) + stars(size, random) + band(0.24, a, 0.18) + band(0.36, b, 0.24) +
      ridge(size, random, 0.92, 0.46, w / 6, far) + ridge(size, random, 1, 0.24, w / 7, near) +
      star4(focus(size), h * 0.3, h * 0.12, "#FFFFFF")
    );
  },
  signal(size, random, [sky, ring, tower, light, near]) {
    const { w, h } = size;
    const x = focus(size);
    return (
      rect(0, 0, w, h, sky) + stars(size, random) +
      [0.42, 0.32, 0.22, 0.12].map((r, index) =>
        `<circle cx="${n(x)}" cy="${n(h * 0.36)}" r="${n(h * r)}" fill="none" stroke="${ring}" stroke-width="4" opacity="${0.35 + index * 0.2}"/>`).join("") +
      poly([[x - h * 0.14, h * 0.92], [x - h * 0.015, h * 0.36], [x + h * 0.015, h * 0.36], [x + h * 0.14, h * 0.92]], tower) +
      [0.56, 0.68, 0.8].map((y) => rect(x - h * 0.12, h * y, h * 0.24, h * 0.014, tower)).join("") +
      circle(x, h * 0.35, h * 0.035, light) + ridge(size, random, 1, 0.16, w / 8, near)
    );
  },
};

/** 8 เกมแรกอิงภาพในดีไซน์ ที่เหลือใช้ฉากร่วมกันแต่คนละชุดสี */
const covers = {
  "starfall-legends": ["starfall", ["#1B1D5C", "#343A94", "#14174A", "#0B0D33", "#FFE09A"]],
  "pixel-kingdom": ["castle", ["#8FD3EB", "#D6BD9F", "#B99E82", "#55A85F", "#D9483B"]],
  "starlight-realm-conqueror": ["sword", ["#571430", "#C8434F", "#FFC47A", "#2E0A22", "#1C0616"]],
  "cloud-harbor": ["island", ["#CFF0EA", "#4F9F8A", "#8A5F48", "#D9543F", "#FFF0C2"]],
  "emberwood-saga": ["forest", ["#F08C3E", "#FFC560", "#FFE6A3", "#B84A1E", "#4A1810"]],
  blockreef: ["reef", ["#0F5C7A", "#2F86A6", "#E2C48D", "#F0647A", "#F2A33C", "#A06BD6"]],
  "moonlit-couriers": ["moonTown", ["#24304F", "#F6E7BE", "#141C36", "#FFD268", "#E0503F"]],
  "tiny-terraform": ["planet", ["#2C1B4D", "#4DB082", "#22684A", "#CFE6FF", "#E59AC4"]],
  "arena-of-tides": ["arena", ["#0C3B5E", "#13678A", "#7FE0E6", "#F2A33C", "#5B8DEF"]],
  "neon-breach": ["city", ["#1A0F3C", "#FF4FA0", "#3A1F73", "#0F0826", "#39E6E6"]],
  "rift-champions": ["arena", ["#2A1245", "#4A2378", "#D39BFF", "#E5536B", "#4FA3F7"]],
  "frontline-zero": ["city", ["#4B5A4A", "#E8B45C", "#36433A", "#1C251F", "#F2C772"]],
  "naga-chronicles": ["lotus", ["#0E4A4A", "#0A3338", "#3FBF8F", "#A8E6B0", "#F2C14E"]],
  "desert-drift": ["desert", ["#F4B26A", "#FFF0C9", "#D9813F", "#A9552B", "#FFE2B0"]],
  "lotus-duel": ["lotus", ["#F9D5E5", "#7FB7D6", "#E86A9C", "#FBB6CE", "#FFE9A8"]],
  "clockwork-valley": ["gears", ["#3B2A20", "#C98B3C", "#8E5F33", "#A9743A", "#FFD98A"]],
  "frostbound-oath": ["sword", ["#123A5C", "#5FA8D6", "#E9F7FF", "#0C2840", "#081A2C"]],
  "orbit-strikers": ["planet", ["#0B1030", "#7A6FF0", "#3D34A8", "#9DE8FF", "#FFB36B"]],
  "jungle-titans": ["forest", ["#2F7D5B", "#8FCB6B", "#E9F2A0", "#1C5A40", "#0C2E22"]],
  "floating-market-tycoon": ["island", ["#FFE3B8", "#5FAE6E", "#9A6A44", "#E0633C", "#FFFFFF"]],
  "velvet-heist": ["moonTown", ["#3A0F2B", "#E9C46A", "#1E0616", "#F4D58D", "#C2255C"]],
  "aurora-tactics": ["aurora", ["#0B1B3A", "#4FE0B0", "#7C8CFF", "#17305C", "#0A1730"]],
  "iron-monsoon": ["gears", ["#1F2E3A", "#7D93A3", "#4F6472", "#5F7686", "#FF9E57"]],
  "paper-dynasty": ["castle", ["#F3E4C6", "#FFFFFF", "#DDD0B8", "#B98E5A", "#C8372D"]],
  "spirit-lanes": ["arena", ["#10322E", "#1C5A50", "#A7F3D0", "#8B7CF6", "#F6C453"]],
  "mushroom-metro": ["castle", ["#CDE8C9", "#F2A6A0", "#D97C78", "#6FA35B", "#FFFFFF"]],
  "crimson-harbor": ["city", ["#5A1420", "#FF9A5C", "#3A0C18", "#1E050C", "#FFD08A"]],
  "garuda-ascent": ["island", ["#FBD9A0", "#D98F2E", "#8C4A2B", "#B5302A", "#FFF7DC"]],
  "sugar-siege": ["castle", ["#FFD6EA", "#FFF1F7", "#F5B5D3", "#8FD6C4", "#E8528F"]],
  "hollow-signal": ["signal", ["#101C2C", "#4FD1C5", "#53647A", "#FF6B6B", "#080F1A"]],
  "canyon-crafters": ["desert", ["#F9CBA0", "#FFF6E0", "#C9653B", "#8A3C26", "#FFFFFF"]],
  "glass-sentinels": ["aurora", ["#E3ECFA", "#9CC9F5", "#C7B6F5", "#8FA9D6", "#5C77AD"]],
};

const directory = new URL("../public/games/", import.meta.url);
mkdirSync(directory, { recursive: true });
for (const [slug, [scene, palette]] of Object.entries(covers)) {
  for (const size of [CARD, WIDE]) {
    const body = scenes[scene](size, createRandom(slug), palette);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size.w} ${size.h}" width="${size.w}" height="${size.h}">${body}</svg>\n`;
    writeFileSync(new URL(`${slug}${size.wide ? "-wide" : ""}.svg`, directory), svg);
  }
}
console.log(`Wrote ${Object.keys(covers).length * 2} covers`);
