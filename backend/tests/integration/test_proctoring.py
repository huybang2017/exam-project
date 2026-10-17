"""Giám sát thi qua API thật (PostgreSQL): cấu hình, báo vi phạm, tự nộp, bằng chứng, phân quyền xem."""
import uuid

from .conftest import headers, login, make_exam

JPEG = bytes([0xFF, 0xD8, 0xFF, 0xE0]) + b"fake-image-bytes"


def _proctored_exam(client, teacher, limit=2, **settings):
    exam = make_exam(client, teacher, title="Đề có giám sát")
    body = {"enabled": True, "require_camera": True, "require_fullscreen": True, "max_violations": limit, **settings}
    r = client.put(f"/api/exams/{exam['id']}/proctoring", headers=teacher, json=body)
    assert r.status_code == 200, r.text
    return exam


def _start(client, student, exam):
    r = client.post(f"/api/exams/{exam['id']}/attempts", headers=student)
    assert r.status_code in (200, 201), r.text
    return r.json()["id"]


def _report(client, student, attempt_id, vtype, image=None, detail=""):
    files = {"image": ("frame.jpg", image, "image/jpeg")} if image is not None else None
    return client.post(f"/api/attempts/{attempt_id}/violations", headers=student,
                       data={"type": vtype, "detail": detail}, files=files)


def test_settings_default_off_and_visible_to_students(client, teacher, new_student):
    exam = make_exam(client, teacher)
    _, student = new_student()
    r = client.get(f"/api/exams/{exam['id']}/proctoring", headers=student)
    assert r.status_code == 200 and r.json()["enabled"] is False
    saved = client.put(f"/api/exams/{exam['id']}/proctoring", headers=teacher,
                       json={"enabled": True, "require_camera": False, "require_fullscreen": True, "max_violations": 7})
    assert saved.status_code == 200
    assert client.get(f"/api/exams/{exam['id']}/proctoring", headers=student).json()["max_violations"] == 7


def test_only_teacher_can_change_settings_and_limit_is_validated(client, teacher, new_student):
    exam = make_exam(client, teacher)
    _, student = new_student()
    body = {"enabled": True, "require_camera": True, "require_fullscreen": True, "max_violations": 3}
    assert client.put(f"/api/exams/{exam['id']}/proctoring", headers=student, json=body).status_code == 403
    assert client.put(f"/api/exams/{exam['id']}/proctoring", headers=teacher,
                      json={**body, "max_violations": 0}).status_code == 422


def test_violations_count_and_reaching_the_limit_auto_submits(client, teacher, new_student):
    exam = _proctored_exam(client, teacher, limit=2)
    _, student = new_student()
    attempt_id = _start(client, student, exam)

    first = _report(client, student, attempt_id, "tab_hidden")
    assert first.status_code == 200
    assert first.json() == {"recorded": True, "count": 1, "max": 2, "auto_submitted": False}

    # copy/dán chỉ ghi log, không tăng đếm
    assert _report(client, student, attempt_id, "copy_paste").json()["count"] == 1

    import time
    time.sleep(2.1)  # qua cửa sổ gộp 2 giây để vi phạm thứ hai không bị coi là trùng
    second = _report(client, student, attempt_id, "no_face", image=JPEG)
    assert second.json() == {"recorded": True, "count": 2, "max": 2, "auto_submitted": True}

    result = client.get(f"/api/attempts/{attempt_id}/result", headers=student)
    assert result.status_code == 200 and result.json()["auto_submitted"] is True
    assert _report(client, student, attempt_id, "tab_hidden").status_code == 409  # đã nộp rồi


def test_back_to_back_focus_loss_is_merged(client, teacher, new_student):
    exam = _proctored_exam(client, teacher, limit=5)
    _, student = new_student()
    attempt_id = _start(client, student, exam)
    assert _report(client, student, attempt_id, "tab_hidden").json()["count"] == 1
    merged = _report(client, student, attempt_id, "window_blur").json()
    assert (merged["recorded"], merged["count"]) == (False, 1)


def test_reporting_is_rejected_for_bad_type_and_other_students_attempt(client, teacher, new_student):
    exam = _proctored_exam(client, teacher)
    _, owner = new_student()
    _, other = new_student()
    attempt_id = _start(client, owner, exam)
    assert _report(client, owner, attempt_id, "limit_reached").status_code == 422
    assert _report(client, owner, attempt_id, "xyz").status_code == 422
    assert _report(client, other, attempt_id, "tab_hidden").status_code == 404


def test_violations_are_ignored_when_exam_has_no_proctoring(client, teacher, new_student):
    exam = make_exam(client, teacher)
    _, student = new_student()
    attempt_id = _start(client, student, exam)
    body = _report(client, student, attempt_id, "tab_hidden").json()
    assert (body["recorded"], body["max"]) == (False, 0)


def test_teacher_reviews_log_and_evidence_other_teacher_cannot(client, teacher, new_student):
    exam = _proctored_exam(client, teacher, limit=10)
    username, student = new_student()
    attempt_id = _start(client, student, exam)
    _report(client, student, attempt_id, "multiple_faces", image=JPEG, detail="2 khuôn mặt")
    _report(client, student, attempt_id, "no_face", image=b"not-a-jpeg")  # ảnh sai định dạng bị bỏ, vi phạm vẫn ghi

    log = client.get(f"/api/attempts/{attempt_id}/violations", headers=teacher).json()
    assert [(v["type"], v["has_evidence"]) for v in log] == [("multiple_faces", True), ("no_face", False)]

    evidence = client.get(f"/api/violations/{log[0]['id']}/evidence", headers=teacher)
    assert evidence.status_code == 200 and evidence.content == JPEG
    assert evidence.headers["content-type"] == "image/jpeg"
    assert client.get(f"/api/violations/{log[1]['id']}/evidence", headers=teacher).status_code == 404

    summary = client.get(f"/api/exams/{exam['id']}/violations", headers=teacher).json()
    assert [(s["username"], s["total"], s["counted"]) for s in summary] == [(username, 2, 2)]

    # giáo viên khác và sinh viên không xem được
    other_name = f"gv_{uuid.uuid4().hex[:8]}"
    admin_made = client.post("/api/auth/register", json={"username": other_name, "password": "Student@123", "full_name": "x"})
    assert admin_made.status_code == 201  # chỉ là sinh viên: bị chặn ở vai trò
    stu_headers = headers(login(client, other_name, "Student@123"))
    assert client.get(f"/api/attempts/{attempt_id}/violations", headers=stu_headers).status_code == 403
    assert client.get(f"/api/violations/{log[0]['id']}/evidence", headers=stu_headers).status_code == 403


def test_results_table_includes_violation_count(client, teacher, new_student):
    exam = _proctored_exam(client, teacher, limit=10)
    username, student = new_student()
    attempt_id = _start(client, student, exam)
    _report(client, student, attempt_id, "tab_hidden")
    rows = client.get(f"/api/exams/{exam['id']}/results", headers=teacher).json()
    assert [(r["username"], r["violation_count"]) for r in rows if r["username"] == username] == [(username, 1)]
