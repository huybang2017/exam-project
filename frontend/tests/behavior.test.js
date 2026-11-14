import assert from "node:assert/strict";
import { test } from "node:test";
import { extractBehavior, faceBox, gazeFromBlendshapes, handsNearFace } from "../src/shared/lib/proctor/behaviorFeatures.js";
import { createBehaviorRules, instantBehavior } from "../src/shared/lib/proctor/behaviorRules.js";
import { faceStateOf } from "../src/shared/lib/proctor/faceRules.js";
import { startFaceMonitor } from "../src/shared/lib/proctor/faceMonitor.js";
import { BEHAVIOR_TYPES, V } from "../src/shared/lib/proctor/violationTypes.js";

const cat = (obj) => Object.entries(obj).map(([categoryName, score]) => ({ categoryName, score }));
const FACE = [{ x: 0.4, y: 0.3 }, { x: 0.6, y: 0.3 }, { x: 0.4, y: 0.7 }, { x: 0.6, y: 0.7 }]; // mặt 0.2 x 0.4
const handAt = (x, y) => Array.from({ length: 21 }, (_, i) => ({ x: x + (i % 5) * 0.005, y: y + Math.floor(i / 5) * 0.005 }));

// ---------------------------------------------------------------- đặc trưng
test("nhìn thẳng: gaze và down gần 0", () => {
  const b = gazeFromBlendshapes(cat({ eyeLookOutLeft: 0.02, eyeLookInRight: 0.03, eyeLookDownLeft: 0.1, eyeLookDownRight: 0.1 }));
  assert.ok(b.gaze < 0.1 && b.down < 0.2);
});

test("nhìn sang phải hoặc trái đều cho gaze cao (mắt trái 'in' + mắt phải 'out' và ngược lại)", () => {
  const right = gazeFromBlendshapes(cat({ eyeLookInLeft: 0.8, eyeLookOutRight: 0.8 }));
  const left = gazeFromBlendshapes(cat({ eyeLookOutLeft: 0.8, eyeLookInRight: 0.8 }));
  assert.ok(right.gaze > 0.7 && left.gaze > 0.7);
});

test("nhìn xuống cho down cao; thiếu blendshape thì là 0", () => {
  assert.ok(gazeFromBlendshapes(cat({ eyeLookDownLeft: 0.9, eyeLookDownRight: 0.7 })).down > 0.7);
  assert.deepEqual(gazeFromBlendshapes(undefined), { gaze: 0, down: 0 });
});

test("faceBox nới theo tỉ lệ và không có điểm thì null", () => {
  const box = faceBox(FACE, 0.25);
  assert.ok(Math.abs(box.x0 - 0.35) < 1e-9 && Math.abs(box.y1 - 0.8) < 1e-9);
  assert.equal(faceBox([]), null);
});

test("tay che miệng (trong khung mặt) là gần mặt; tay ở góc khung hình thì không", () => {
  assert.equal(handsNearFace([handAt(0.45, 0.55)], FACE), true);
  assert.equal(handsNearFace([handAt(0.85, 0.9)], FACE), false);
  assert.equal(handsNearFace([], FACE), false);
  assert.equal(handsNearFace([handAt(0.45, 0.55)], undefined), false);
});

test("extractBehavior gộp các mô hình và chịu được mô hình chưa sẵn sàng", () => {
  const b = extractBehavior({
    blendshapes: cat({ eyeLookInLeft: 0.9, eyeLookOutRight: 0.9 }),
    faceLandmarks: FACE,
    hands: [handAt(0.45, 0.55)],
  });
  assert.ok(b.gaze > 0.8);
  assert.equal(b.hands, 1);
  assert.equal(b.handNearFace, true);
  assert.deepEqual(extractBehavior(), { gaze: 0, down: 0, hands: 0, handNearFace: false });
});

// ---------------------------------------------------------------- luật
const still = { gaze: 0, down: 0, hands: 0, handNearFace: false };
const feed = (rules, samples) => samples.flatMap((s) => rules.push(s));

test("nhìn sang bên cần 4 mẫu liên tiếp mới ghi nhận gaze_away, chỉ một lần mỗi đợt", () => {
  const rules = createBehaviorRules();
  assert.deepEqual(feed(rules, Array(3).fill({ ...still, gaze: 0.8 })), []);
  assert.deepEqual(rules.push({ ...still, gaze: 0.8 }), [V.GAZE_AWAY]);
  assert.deepEqual(feed(rules, Array(5).fill({ ...still, gaze: 0.8 })), []);
});

test("sau khi ghi nhận có thời gian nghỉ: cùng hành vi không lặp lại dồn dập", () => {
  const rules = createBehaviorRules({ cooldownSamples: 12 });
  const gaze = { ...still, gaze: 0.8 };
  const first = feed(rules, Array(4).fill(gaze));
  const flicker = feed(rules, [still, ...Array(4).fill(gaze), still, ...Array(4).fill(gaze)]); // trong thời gian nghỉ
  assert.deepEqual(first, [V.GAZE_AWAY]);
  assert.deepEqual(flicker, []);
  const later = feed(rules, [...Array(12).fill(still), ...Array(4).fill(gaze)]); // hết thời gian nghỉ
  assert.deepEqual(later, [V.GAZE_AWAY]);
});

test("tay gần mặt (2 mẫu) và tay trong khung (3 mẫu) là hai hành vi khác nhau, không trùng", () => {
  const near = createBehaviorRules();
  assert.deepEqual(feed(near, Array(2).fill({ ...still, hands: 1, handNearFace: true })), [V.HAND_NEAR_FACE]);
  const inView = createBehaviorRules();
  assert.deepEqual(feed(inView, Array(2).fill({ ...still, hands: 1 })), []);
  assert.deepEqual(inView.push({ ...still, hands: 1 }), [V.HAND_IN_VIEW]);
});

test("cúi nhìn xuống cần 4 mẫu", () => {
  const rules = createBehaviorRules();
  assert.deepEqual(feed(rules, Array(4).fill({ ...still, down: 0.9 })), [V.LOOKING_DOWN]);
});

test("mọi hành vi AI đều thuộc BEHAVIOR_TYPES (không phải vi phạm)", () => {
  for (const t of [V.GAZE_AWAY, V.LOOKING_DOWN, V.HAND_IN_VIEW, V.HAND_NEAR_FACE, V.FACE_AWAY]) assert.ok(BEHAVIOR_TYPES.has(t), t);
  for (const t of [V.NO_FACE, V.MULTIPLE_FACES, V.TAB_HIDDEN, V.CAMERA_LOST]) assert.ok(!BEHAVIOR_TYPES.has(t), t);
});

test("chỉ báo tức thời và faceStateOf theo thứ tự ưu tiên", () => {
  assert.equal(instantBehavior({ ...still, handNearFace: true, hands: 1, down: 0.9 }), "hand_near");
  assert.equal(instantBehavior({ ...still, down: 0.9, gaze: 0.9 }), "down");
  assert.equal(instantBehavior(undefined), null);
  assert.equal(faceStateOf({ faces: 1, behavior: { ...still, gaze: 0.9 } }), "gaze");
  assert.equal(faceStateOf({ faces: 1, away: true, behavior: still }), "away");
  assert.equal(faceStateOf({ faces: 2, behavior: { ...still, hands: 1 } }), "multiple");
});

// ---------------------------------------------------------------- vòng lấy mẫu
test("faceMonitor: hành vi chỉ được báo sau ân hạn và chỉ khi thấy đúng một mặt", (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "Date"] });
  const faces = 1;
  const out = [];
  const stop = startFaceMonitor({
    video: { readyState: 4 },
    detector: () => ({ faces, behavior: { ...still, gaze: 0.9 } }),
    onViolation: (type) => out.push(type),
    intervalMs: 1000,
    graceMs: 3000,
  });
  t.mock.timers.tick(3000); // hết ân hạn tại mẫu thứ 3 (chưa ghi gì)
  assert.deepEqual(out, []);
  t.mock.timers.tick(4000); // 4 mẫu nhìn sang bên liên tiếp
  assert.deepEqual(out, [V.GAZE_AWAY]);
  stop();
});

test("faceMonitor: không có mặt thì không xét hành vi (chỉ no_face)", (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "Date"] });
  const out = [];
  const stop = startFaceMonitor({
    video: { readyState: 4 },
    detector: () => ({ faces: 0, behavior: { ...still, hands: 1, handNearFace: true } }),
    onViolation: (type) => out.push(type),
    intervalMs: 1000,
    graceMs: 0,
  });
  t.mock.timers.tick(5000);
  assert.deepEqual(out, [V.NO_FACE]);
  stop();
});
