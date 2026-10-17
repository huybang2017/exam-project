import { Navigate, Route, Routes } from "react-router-dom";
import ExamsPage from "../pages/ExamsPage.jsx";
import HistoryPage from "../pages/HistoryPage.jsx";
import LoginPage from "../pages/LoginPage.jsx";
import ProfilePage from "../pages/ProfilePage.jsx";
import ResultPage from "../pages/ResultPage.jsx";
import ResultsPage from "../pages/ResultsPage.jsx";
import TakeExamPage from "../pages/TakeExamPage.jsx";
import UsersPage from "../pages/UsersPage.jsx";
import QuestionBankPage from "../features/questions/QuestionBankPage.jsx";
import RoomDetailPage from "../features/rooms/RoomDetailPage.jsx";
import RoomsPage from "../features/rooms/RoomsPage.jsx";
import AppLayout from "./AppLayout.jsx";
import ProtectedRoute from "./ProtectedRoute.jsx";

const TEACHING_ROLES = ["teacher", "admin"];

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<ExamsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="attempts/:attemptId/result" element={<ResultPage />} />
          {/* Phòng thi: giáo viên quản lý, sinh viên vào bằng mã - hai trang tự đổi giao diện theo vai trò */}
          <Route path="rooms" element={<RoomsPage />} />
          <Route path="rooms/:roomId" element={<RoomDetailPage />} />

          <Route element={<ProtectedRoute roles={["student"]} />}>
            <Route path="exams/:examId/take" element={<TakeExamPage />} />
            <Route path="history" element={<HistoryPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={TEACHING_ROLES} />}>
            <Route path="exams/:examId/results" element={<ResultsPage />} />
            <Route path="questions" element={<QuestionBankPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={["admin"]} />}>
            <Route path="users" element={<UsersPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}