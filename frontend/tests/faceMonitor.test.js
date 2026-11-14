import assert from "node:assert/strict";
import { test } from "node:test";
import { startFaceMonitor } from "../src/shared/lib/proctor/faceMonitor.js";
import { V } from "../src/shared/lib/proctor/violationTypes.js";

// Dùng đồng hồ giả để chạy vòng lấy mẫu mà không cần chờ thật.
function setup(t, { detector, readyState = 4, graceMs = 5000 }) {
  t.mock.timers.enable({ apis: ["setInterval", "Date"] });
  const violations = [];
  const stop = startFaceMonitor({
    video: { readyState },
    detector,
    onViolation: (type) => violations.push(type),
    intervalMs: 1000,
    graceMs,
  });
  return { violations, stop };
}

test("bỏ qua mọi mẫu trong thời gian ân hạn", (t) => {
  const { violations, stop } = setup(t, { detector: () => ({ faces: 0 }) });
  t.mock.timers.tick(4000);
  assert.deepEqual(violations, []);
  stop();
});

test("sau ân hạn, 3 mẫu không thấy mặt phát no_face đúng một lần", (t) => {
  const { violations, stop } = setup(t, { detector: () => ({ faces: 0 }) });
  t.mock.timers.tick(5000); // hết ân hạn (mẫu thứ 5 vẫn nằm trong 5000ms nên bị bỏ)
  t.mock.timers.tick(3000);
  t.mock.timers.tick(3000);
  assert.deepEqual(violations, [V.NO_FACE]);
  stop();
});

test("video chưa có khung hình thì không lấy mẫu", (t) => {
  let calls = 0;
  const { violations, stop } = setup(t, {
    readyState: 1,
    graceMs: 0,
    detector: () => {
      calls += 1;
      return { faces: 0 };
    },
  });
  t.mock.timers.tick(10_000);
  assert.equal(calls, 0);
  assert.deepEqual(violations, []);
  stop();
});

test("detector ném lỗi thì bỏ qua mẫu đó và vòng lặp vẫn chạy", (t) => {
  let calls = 0;
  const { violations, stop } = setup(t, {
    graceMs: 0,
    detector: () => {
      calls += 1;
      if (calls === 1) throw new Error("boom");
      return { faces: 2 };
    },
  });
  t.mock.timers.tick(4000);
  assert.ok(calls >= 4);
  assert.deepEqual(violations, [V.MULTIPLE_FACES]);
  stop();
});

test("onSample nhận mẫu ngay cả trong thời gian ân hạn, nhưng chưa tính vi phạm", (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "Date"] });
  const samples = [];
  const violations = [];
  const stop = startFaceMonitor({
    video: { readyState: 4 },
    detector: () => ({ faces: 0 }),
    onViolation: (type) => violations.push(type),
    onSample: (s) => samples.push(s),
    intervalMs: 1000,
    graceMs: 5000,
  });
  t.mock.timers.tick(3000);
  assert.equal(samples.length, 3);
  assert.deepEqual(violations, []);
  stop();
});

test("video có thể là hàm: luôn lấy phần tử mới nhất", (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "Date"] });
  let current = { readyState: 0, tag: "cũ" };
  const seen = [];
  const stop = startFaceMonitor({
    video: () => current,
    detector: (el) => {
      seen.push(el.tag);
      return { faces: 1 };
    },
    onViolation: () => {},
    intervalMs: 1000,
    graceMs: 0,
  });
  t.mock.timers.tick(1000); // phần tử cũ chưa sẵn sàng -> bỏ qua
  current = { readyState: 4, tag: "mới" }; // <video> bị dựng lại
  t.mock.timers.tick(2000);
  assert.deepEqual(seen, ["mới", "mới"]);
  stop();
});

test("hàm dừng chặn mọi mẫu sau đó", (t) => {
  let calls = 0;
  const { stop } = setup(t, {
    graceMs: 0,
    detector: () => {
      calls += 1;
      return { faces: 1 };
    },
  });
  t.mock.timers.tick(2000);
  const before = calls;
  stop();
  t.mock.timers.tick(5000);
  assert.equal(calls, before);
});
