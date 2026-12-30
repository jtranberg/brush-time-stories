import { useEffect, useState } from "react";
import Accounts from "./Accounts";
import Notice from "./Notice";
import AdminApp from "./AdminApp";
import Home from "./Home";
import BrushHelp from "./BrushHelp";
import StoryPlayer from "./StoryPlayer";
import Login from "./pages/Login";
import Register from "./pages/Register";
import { getCurrentUser } from "./utils/userAuth";

export default function App() {
  return <>
    <Routes />
    <footer style={{ textAlign: "center", padding: "1rem", background: "white", color: "#15334b" }}>
      <a href="/privacy">Privacy</a> · <a href="/terms">Reader and publisher terms</a>
    </footer>
  </>;
}

function Routes() {
  const path = window.location.pathname;
  const [sessionStatus, setSessionStatus] = useState("checking");

  const notice = ["/privacy", "/terms"].includes(path);
  const recovery = ["/forgot-password", "/reset-password"].includes(path);
  const isPublicRoute = notice || recovery || path === "/login" || path === "/register";
  const isAdminRoute = path.startsWith("/admin") || path === "/publisher";

  useEffect(() => {
    if (isPublicRoute || isAdminRoute) {
      return;
    }

    let cancelled = false;

    getCurrentUser()
      .then((user) => {
        if (!cancelled) {
          setSessionStatus(user ? "authenticated" : "unauthenticated");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSessionStatus("unauthenticated");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isPublicRoute, isAdminRoute]);

  if (notice) return <Notice />;
  if (recovery) return <Accounts />;
  if (path === "/login") {
    return <Login />;
  }

  if (path === "/register") {
    return <Register />;
  }

  if (isAdminRoute) {
    return <AdminApp />;
  }

  if (sessionStatus === "checking") {
    return (
      <main className="user-auth-page">
        <section className="user-auth-card">
          <p>Checking your session...</p>
        </section>
      </main>
    );
  }

  if (sessionStatus === "unauthenticated") {
    return <Login />;
  }

  if (path.startsWith("/story/")) {
    return <><StoryPlayer /><BrushHelp /></>;
  }

  return <><Home /><BrushHelp /></>;
}
