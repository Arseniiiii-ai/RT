import * as THREE from "three";

/** HTML labels pinned to 3D positions. Crisp text, real DOM, easy to style. */
export function createLabels(container, camera) {
  const items = new Map();
  const v = new THREE.Vector3();

  function set(key, { html, className, anchor, visible }) {
    let item = items.get(key);
    if (!item) {
      const el = document.createElement("div");
      el.className = `lbl ${className || ""}`;
      container.appendChild(el);
      item = { el, html: null, className: className || "", visible: () => true };
      items.set(key, item);
    }
    if (className !== undefined && className !== item.className) {
      item.el.className = `lbl ${className}${item.shown ? " on" : ""}`;
      item.className = className;
    }
    if (html !== undefined && html !== item.html) {
      item.el.innerHTML = html;
      item.html = html;
    }
    if (anchor) item.anchor = anchor;
    if (visible) item.visible = visible;
    return item;
  }

  // Size comes from the stage's ResizeObserver, so update() never forces layout.
  let w = 1;
  let h = 1;
  function setSize(width, height) {
    w = width;
    h = height;
  }

  function update() {
    for (const item of items.values()) {
      let show = item.anchor && item.visible();
      if (show) {
        item.anchor(v);
        const z = 1000 - Math.round(v.distanceTo(camera.position));
        v.project(camera);
        show = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15;
        if (show) {
          const x = Math.round(((v.x + 1) / 2) * w);
          const y = Math.round(((1 - v.y) / 2) * h);
          if (x !== item.x || y !== item.y) {
            item.el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
            item.x = x;
            item.y = y;
          }
          if (z !== item.z) {
            item.el.style.zIndex = String(z);
            item.z = z;
          }
        }
      }
      if (item.shown !== show) {
        item.el.classList.toggle("on", Boolean(show));
        item.shown = show;
      }
    }
  }

  return { set, setSize, update };
}
