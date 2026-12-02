import { Routes, Route } from 'react-router-dom';
import ProtectedRoute from './auth/ProtectedRoute.jsx';
import LoginPage from './pages/LoginPage.jsx';
import WorkspacePage from './pages/WorkspacePage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

// Three screens: login, the workspace (protected), and "Page not found".
// "/" and "/conversations/:id" share one WorkspacePage so the layout stays put.
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute><WorkspacePage /></ProtectedRoute>}>
        <Route index element={null} />
        <Route path="conversations/:id" element={null} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
