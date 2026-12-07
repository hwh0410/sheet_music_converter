import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { JSDOM } from "jsdom";

const html = fs.readFileSync(new URL("../rhythm-tour.html", import.meta.url), "utf8");
const source = fs.readFileSync(new URL("../assets/rhythm-tour.js", import.meta.url), "utf8");

function createDemo({ reducedMotion = false } = {}) {
  const dom = new JSDOM(html, {
    url: "https://example.test/rhythm-tour.html",
    runScripts: "outside-only",
    pretendToBeVisual: true,
  });
  const win = dom.window;
  const jobs = new Map();
  let jobId = 0;
  win.setTimeout = (cb) => { const id = ++jobId; jobs.set(id, cb); return id; };
  win.clearTimeout = (id) => jobs.delete(id);
  win.requestAnimationFrame = (cb) => { cb(); return 0; };
  win.matchMedia = () => ({ matches: reducedMotion, addListener() {}, removeListener() {} });
  win.IntersectionObserver = class {
    observe() {}
    disconnect() {}
  };
  win.eval(source);
  const doc = win.document;
  const root = doc.getElementById("rhythm-tour");
  const click = (selector) => {
    const el = doc.querySelector(selector);
    assert.ok(el, `Missing control: ${selector}`);
    el.click();
  };
  const drain = (max = 8) => {
    for (let i = 0; i < max && jobs.size; i++) {
      const [id, cb] = jobs.entries().next().value;
      jobs.delete(id);
      cb();
    }
  };
  const close = () => { jobs.clear(); win.close(); };
  return { doc, root, click, drain, jobs, close };
}

test("automatic demonstration ends in stationary practice with original task notes", () => {
  const x = createDemo();
  try {
    assert.equal(x.root.dataset.phase, "demo");
    x.drain(2); // animated operation, then transition into hands-on practice
    assert.equal(x.root.dataset.phase, "practice");
    assert.equal(x.doc.querySelector("[data-rt-pitch]").value, "D5");
    assert.equal(x.jobs.size, 0, "No demo timer may remain active while practicing");
  } finally { x.close(); }
});

test("changing pitch in practice is not reset and does not auto-advance", () => {
  const x = createDemo({ reducedMotion: true });
  try {
    x.click('[data-rt-chapter="edit"]');
    assert.equal(x.root.dataset.phase, "practice");
    x.doc.querySelector("[data-rt-pitch]").value = "E5";
    x.click('[data-rt-action="apply"]');
    assert.match(x.doc.querySelector("[data-rt-feedback]").textContent, /正確|修改成功/);
    assert.equal(x.doc.querySelector("[data-rt-progress]").textContent, "3 / 14");
    assert.equal(x.doc.querySelector("[data-rt-pitch]").value, "E5");
    x.drain();
    assert.equal(x.doc.querySelector("[data-rt-pitch]").value, "E5", "No background resets");
  } finally { x.close(); }
});

test("free edit mode preserves notes when moving among chapters", () => {
  const x = createDemo({ reducedMotion: true });
  try {
    x.click('[data-rt-chapter="edit"]');
    x.click('[data-rt-mode="free"]');
    x.doc.querySelector("[data-rt-pitch]").value = "E5";
    x.click('[data-rt-action="apply"]');
    x.click('[data-rt-chapter="advanced"]');
    assert.equal(x.root.dataset.phase, "free");
    assert.equal(x.doc.querySelector("[data-rt-pitch]").value, "E5");
    assert.equal(x.jobs.size, 0);
  } finally { x.close(); }
});

test("replaying a demo discards only simulation copy and re-enters practice", () => {
  const x = createDemo({ reducedMotion: true });
  try {
    x.click('[data-rt-chapter="edit"]');
    x.doc.querySelector("[data-rt-pitch]").value = "E5";
    x.click('[data-rt-action="apply"]');
    x.click('[data-rt-play]');
    assert.equal(x.root.dataset.phase, "demo");
    x.drain(2);
    assert.equal(x.root.dataset.phase, "practice");
    assert.equal(x.doc.querySelector("[data-rt-pitch]").value, "D5");
    assert.equal(x.jobs.size, 0);
  } finally { x.close(); }
});
