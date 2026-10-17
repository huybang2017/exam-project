"""Các ca tích hợp T19-T28: vòng đời phòng thi từ lúc giáo viên tạo đến lúc chấm điểm."""
import uuid
from datetime import timedelta

import pytest

from .conftest import headers, iso, login, make_exam, now_utc


@pytest.fixture
def room(client, teacher):
    """Một đề đã công bố kèm một phòng thi đã mở, trả về dict mô tả."""

    def make(*, shuffle=True, members=None, open_now=True, code=None, start=None, end=None):
        exam = make_exam(client, teacher, n_questions=6)
        now = now_utc()
        body = {
            "name": "Phòng test",
            "code": code or f"P{uuid.uuid4().hex[:6].upper()}",
            "start_time": iso(start or now - timedelta(hours=1)),
            "end_time": iso(end or now + timedelta(days=1)),
            "shuffle": shuffle,
            "member_ids": members or [],
        }
        r = client.post(f"/api/rooms?exam_id={exam['id']}", headers=teacher, json=body)
        assert r.status_code == 201, r.text
        created = r.json()
        if open_now:
            assert client.post(f"/api/rooms/{created['id']}/open", headers=teacher).status_code == 200
        return {**exam, "room": client.get(f"/api/rooms/{created['id']}", headers=teacher).json(),
                "room_id": created["id"], "code": created["code"]}

    return make


def assign(client, teacher, room_id, usernames):
    """Gán SV vào phòng bằng cách tra id qua /api/users/students (giáo viên không có /api/users)."""
    ids = []
    for username in usernames:
        r = client.get("/api/users/students", headers=teacher, params={"q": username})
        assert r.status_code == 200, r.text
        match = next(u["id"] for u in r.json() if u["username"] == username)
        ids.append(match)
    r = client.put(f"/api/rooms/{room_id}/members", headers=teacher, json={"user_ids": ids})
    assert r.status_code == 200, r.text
    return ids


# ------------------------------------------------------------------ giáo viên
def test_T19_teacher_creates_room_for_published_exam(client, teacher, room):
    made = room()
    assert made["room"]["is_open"] is True
    assert made["room"]["exam_id"] == made["id"]
    assert len(made["room"]["code"]) >= 3


def test_T20_room_code_must_be_unique(client, teacher, room):
    made = room(code="TRUNGMA")
    now = now_utc()
    r = client.post(f"/api/rooms?exam_id={made['id']}", headers=teacher, json={
        "name": "Trùng mã", "code": "trungma", "start_time": iso(now), "end_time": iso(now + timedelta(hours=1)),
    })
    assert r.status_code == 409


def test_T21_room_requires_published_exam(client, teacher):
    exam = make_exam(client, teacher, publish=False, n_questions=2)
    now = now_utc()
    r = client.post(f"/api/rooms?exam_id={exam['id']}", headers=teacher, json={
        "name": "P", "code": "CHUACONGBO", "start_time": iso(now), "end_time": iso(now + timedelta(hours=1)),
    })
    assert r.status_code == 409 and "công bố" in r.json()["detail"]


def test_T22_only_teacher_or_admin_sees_room_list(client, teacher, room, new_student):
    room()
    assert client.get("/api/rooms", headers=teacher).status_code == 200
    _, sv = new_student()
    assert client.get("/api/rooms", headers=sv).status_code == 200, "sinh viên xem được nhưng danh sách rỗng"


def test_T23_other_teacher_cannot_touch_room(client, teacher, room):
    made = room()
    async def create():
        from app.domain.entities import ROLE_TEACHER, User
        from app.infrastructure.db.engine import SessionLocal
        from app.infrastructure.db.unit_of_work import SqlAlchemyUnitOfWork
        from app.infrastructure.security.scrypt_hasher import ScryptHasher
        username = f"gv_{uuid.uuid4().hex[:8]}"
        async with SqlAlchemyUnitOfWork(SessionLocal) as uow:
            h = await ScryptHasher().hash("Teacher@123")
            await uow.users.add(User(username, "GV Khác", ROLE_TEACHER, h))
            await uow.commit()
        return username

    other = headers(login(client, client.portal.call(create), "Teacher@123"))
    assert client.get(f"/api/rooms/{made['room_id']}", headers=other).status_code == 403
    assert client.post(f"/api/rooms/{made['room_id']}/close", headers=other).status_code == 403


def test_T24_room_shows_students_and_attempt_state(client, teacher, room, new_student):
    made = room()
    u1, sv1 = new_student()
    assign(client, teacher, made["room_id"], [u1])

    detail = client.get(f"/api/rooms/{made['room_id']}", headers=teacher).json()
    assert [m["username"] for m in detail["members"]] == [u1]
    assert detail["members"][0]["has_attempt"] is False

    r = client.post(f"/api/rooms/{made['room_id']}/attempts", headers=sv1)
    assert r.status_code == 201, r.text
    client.post(f"/api/attempts/{r.json()['id']}/submit", headers=sv1)

    detail = client.get(f"/api/rooms/{made['room_id']}", headers=teacher).json()
    assert detail["members"][0]["has_attempt"] is True
    assert detail["members"][0]["submitted"] is True


def test_T25_room_results_and_csv(client, teacher, room, new_student):
    made = room()
    u1, sv1 = new_student()
    assign(client, teacher, made["room_id"], [u1])
    attempt = client.post(f"/api/rooms/{made['room_id']}/attempts", headers=sv1).json()
    client.post(f"/api/attempts/{attempt['id']}/submit", headers=sv1)

    rows = client.get(f"/api/rooms/{made['room_id']}/results", headers=teacher)
    assert rows.status_code == 200 and [r["username"] for r in rows.json()] == [u1]

    csv = client.get(f"/api/rooms/{made['room_id']}/results.csv", headers=teacher)
    assert csv.status_code == 200 and u1 in csv.text


def test_T26_teacher_can_delete_room(client, teacher, room):
    made = room()
    assert client.delete(f"/api/rooms/{made['room_id']}", headers=teacher).status_code == 204
    assert client.get(f"/api/rooms/{made['room_id']}", headers=teacher).status_code == 404


# ------------------------------------------------------------------ sinh viên
def test_T27_student_joins_room_by_code(client, teacher, room, new_student):
    made = room(members=[])
    username, sv = new_student()

    joined = client.post("/api/rooms/join", headers=sv, json={"code": made["code"].lower()})
    assert joined.status_code == 200 and joined.json()["id"] == made["room_id"]

    # Vào lại lần hai vẫn được và không tạo bản ghi thừa
    assert client.post("/api/rooms/join", headers=sv, json={"code": made["code"]}).status_code == 200
    detail = client.get(f"/api/rooms/{made['room_id']}", headers=teacher).json()
    assert [m["username"] for m in detail["members"]] == [username]


def test_T28_room_shuffles_questions_per_student(client, teacher, room, new_student):
    made = room(shuffle=True)
    names = [new_student() for _ in range(3)]
    assign(client, teacher, made["room_id"], [n for n, _ in names])

    orders = []
    for _, sv in names:
        started = client.post(f"/api/rooms/{made['room_id']}/attempts", headers=sv)
        assert started.status_code == 201, started.text
        orders.append([q["id"] for q in started.json()["questions"]])

    same_set = all(sorted(o) == sorted(orders[0]) for o in orders)
    assert same_set, "mọi thí sinh vẫn thi đúng bộ câu hỏi của đề"
    assert len({tuple(o) for o in orders}) > 1, "thứ tự phải khác nhau giữa các thí sinh"

    # Vào lại bài phải giữ nguyên thứ tự đã đảo
    my_attempts = client.get("/api/attempts", headers=names[0][1]).json()
    detail = client.get(f"/api/attempts/{my_attempts[0]['id']}", headers=names[0][1])
    assert [q["id"] for q in detail.json()["questions"]] == orders[0]


def test_T29_closed_room_blocks_new_student_but_not_ongoing(client, teacher, room, new_student):
    made = room()
    _, sv1 = new_student()
    _, sv2 = new_student()
    assign(client, teacher, made["room_id"], [])

    client.post("/api/rooms/join", headers=sv1, json={"code": made["code"]})
    client.post("/api/rooms/join", headers=sv2, json={"code": made["code"]})
    started = client.post(f"/api/rooms/{made['room_id']}/attempts", headers=sv1)
    assert started.status_code == 201

    assert client.post(f"/api/rooms/{made['room_id']}/close", headers=teacher).status_code == 200
    assert client.post(f"/api/rooms/{made['room_id']}/attempts", headers=sv2).status_code == 403

    again = client.post(f"/api/rooms/{made['room_id']}/attempts", headers=sv1)
    assert again.status_code == 200 and again.json()["id"] == started.json()["id"]


def test_T30_non_member_cannot_start_in_room(client, teacher, room, new_student):
    made = room()
    _, sv = new_student()  # không được gán vào phòng
    assert client.post(f"/api/rooms/{made['room_id']}/attempts", headers=sv).status_code == 403


def test_T31_room_without_shuffle_keeps_exam_order(client, teacher, room, new_student):
    made = room(shuffle=False)
    _, sv = new_student()
    assign(client, teacher, made["room_id"], [])
    client.post("/api/rooms/join", headers=sv, json={"code": made["code"]})
    started = client.post(f"/api/rooms/{made['room_id']}/attempts", headers=sv).json()
    assert [q["id"] for q in started["questions"]] == [q["id"] for q in made["questions"]]


def test_T32_review_after_submit_reveals_correct_answers(client, teacher, room, new_student):
    made = room()
    _, sv = new_student()
    assign(client, teacher, made["room_id"], [])
    client.post("/api/rooms/join", headers=sv, json={"code": made["code"]})

    started = client.post(f"/api/rooms/{made['room_id']}/attempts", headers=sv).json()
    assert client.get(f"/api/attempts/{started['id']}/review", headers=sv).status_code == 409, "chưa nộp thì chưa xem được"

    answers = [{"question_id": q["id"], "choice_id": q["choices"][0]["id"]} for q in started["questions"]]
    client.put(f"/api/attempts/{started['id']}/answers", headers=sv, json={"answers": answers})
    client.post(f"/api/attempts/{started['id']}/submit", headers=sv)

    review = client.get(f"/api/attempts/{started['id']}/review", headers=sv)
    assert review.status_code == 200, review.text
    body = review.json()
    assert len(body["questions"]) == 6
    assert all(sum(c["is_correct"] for c in q["choices"]) == 1 for q in body["questions"])
    assert all(sum(c["chosen"] for c in q["choices"]) == 1 for q in body["questions"])
    assert all(any(c["chosen"] for c in q["choices"]) for q in body["questions"])