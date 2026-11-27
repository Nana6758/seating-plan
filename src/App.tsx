import SeatingEditor from "./pages/SeatingEditor";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";

import Login from "./pages/login";
import Signup from "./pages/signup";
import ImportStudents from "./pages/ImportStudents";

import "./App.css";

function ProtectedRoute() {
  const location = useLocation();

  const accessToken = sessionStorage.getItem("access_token");

  if (!accessToken) {
    return (
      <Navigate
        to="/"
        replace
        state={{
          message: "Please sign in to access your seating workspace.",
          from: location,
        }}
      />
    );
  }

  return <Outlet />;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public pages */}
        <Route path="/" element={<Login />} />
        <Route path="/signup" element={<Signup />} />

        {/* Protected pages */}
        <Route element={<ProtectedRoute />}>
          <Route path="/signed-in" element={<ImportStudents />} />
          <Route path="/import-students" element={<ImportStudents />} />
          <Route path="/seating-editor" element={<SeatingEditor />} />
        </Route>

        {/* Unknown URLs */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
