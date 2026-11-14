import assert from "node:assert/strict";
import { test } from "node:test";
import { createFaceRules, estimateAway, faceStateOf } from "../src/shared/lib/proctor/faceRules.js";
import { V } from "../src/shared/lib/proctor/violationTypes.js";

const feed = (rules, samples) => samples.flatMap((s) => rules.push(s));

test("no_face chỉ phát sau 3 mẫu liên tiếp không thấy mặt", () => {
  const rules = createFaceRules();
  assert.deepEqual(feed(rules, [{ faces: 0 }, { faces: 0 }]), []);
  assert.deepEqual(rules.push({ faces: 0 }), [V.NO_FACE]);
});

test("mỗi đợt kéo dài chỉ phát một lần, và phát lại sau khi trở lại bình thường", () => {
  const rules = createFaceRules();
  const first = feed(rules, Array(6).fill({ faces: 0 }));
  assert.deepEqual(first, [V.NO_FACE]);
  rules.push({ faces: 1 }); // quay lại bình thường
  const second = feed(rules, Array(3).fill({ faces: 0 }));
  assert.deepEqual(second, [V.NO_FACE]);
});

test("một mẫu bình thường xen giữa làm đứt chuỗi", () => {
  const rules = createFaceRules();
  const out = feed(rules, [{ faces: 0 }, { faces: 0 }, { faces: 1 }, { faces: 0 }, { faces: 0 }]);
  assert.deepEqual(out, []);
});

test("multiple_faces phát sau 3 mẫu có nhiều hơn một mặt", () => {
  const rules = createFaceRules();
  assert.deepEqual(feed(rules, [{ faces: 2 }, { faces: 3 }]), []);
  assert.deepEqual(rules.push({ faces: 2 }), [V.MULTIPLE_FACES]);
});

test("face_away cần 4 mẫu và chỉ tính khi có đúng một mặt", () => {
  const rules = createFaceRules();
  assert.deepEqual(feed(rules, Array(3).fill({ faces: 1, away: true })), []);
  assert.deepEqual(rules.push({ faces: 1, away: true }), [V.FACE_AWAY]);

  const other = createFaceRules();
  assert.deepEqual(feed(other, Array(6).fill({ faces: 2, away: true })), [V.MULTIPLE_FACES]);
});

test("ngưỡng tuỳ chỉnh được tôn trọng", () => {
  const rules = createFaceRules({ noFaceSamples: 1 });
  assert.deepEqual(rules.push({ faces: 0 }), [V.NO_FACE]);
});

test("faceStateOf ánh xạ mẫu sang trạng thái hiển thị", () => {
  assert.equal(faceStateOf({ faces: 1 }), "ok");
  assert.equal(faceStateOf({ faces: 0 }), "none");
  assert.equal(faceStateOf({ faces: 2 }), "multiple");
  assert.equal(faceStateOf({ faces: 1, away: true }), "away");
  assert.equal(faceStateOf({ faces: 1, unavailable: true }), "unavailable");
});

test("estimateAway: nhìn thẳng thì không, mũi lệch nhiều thì có", () => {
  const eyes = [{ x: 0.4, y: 0.4 }, { x: 0.6, y: 0.4 }];
  assert.equal(estimateAway([...eyes, { x: 0.5, y: 0.5 }]), false);
  assert.equal(estimateAway([...eyes, { x: 0.68, y: 0.5 }]), true);
});

test("estimateAway: thiếu điểm mốc hoặc hai mắt trùng nhau thì không kết luận", () => {
  assert.equal(estimateAway(undefined), false);
  assert.equal(estimateAway([{ x: 0.5, y: 0.5 }]), false);
  assert.equal(estimateAway([{ x: 0.5, y: 0.4 }, { x: 0.5, y: 0.4 }, { x: 0.9, y: 0.5 }]), false);
});
