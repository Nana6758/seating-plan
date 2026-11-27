import { useEffect, useState } from "react";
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

import { verifyToken, refreshAccessToken } from "./services/auth";

import "./App.css";

function ProtectedRoute() {
  const location = useLocation();

  const [isChecking, setIsChecking] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    let active = true;

    async function checkAuthentication() {
      // First, check whether the access token is valid.
      const validToken = await verifyToken();

      if (validToken) {
        if (active) {
          setIsAuthenticated(true);
          setIsChecking(false);
        }
        return;
      }

      // If the access token has expired, try to refresh it.
      const refreshed = await refreshAccessToken();

      if (active) {
        setIsAuthenticated(refreshed);
        setIsChecking(false);
      }
    }

    checkAuthentication();

    return () => {
      active = false;
    };
  }, []);

  if (isChecking) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <p>Checking your session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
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
