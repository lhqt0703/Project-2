import { lazy, Suspense } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import RouteErrorBoundary from "./components/RouteErrorBoundary";
import Home from "./pages/Home";
import InAppBrowserBlocker from "./components/InAppBrowserBlocker";
import AppReadySignal from "./components/AppReadySignal";

// ponytail: lazy-load non-landing pages so Home stays ultra-lightweight (removes Three.js, OGL, Dev mock, and asset globs)
const Lobby = lazy(() => import("./pages/Lobby"));
const RoomRouter = lazy(() => import("./pages/RoomRouter"));
const Game = lazy(() => import("./pages/Game"));
const RoleSelect = lazy(() => import("./pages/RoleSelect"));
const DevSpawn = lazy(() => import("./pages/dev"));

const isInsideMessengerOrSocialApp = () => {
  const ua = navigator.userAgent || navigator.vendor;
  return /FBAN|FBAV|Instagram|Messenger|FB_IAB|FB4A|FBIOS/i.test(ua);
};

function App() {
  const location = useLocation();
  const query = new URLSearchParams(location.search);
  const forceBlocker = query.get("forceBlocker") === "true";
  const bypass = query.get("bypass") === "true";

  const isBlocked = (isInsideMessengerOrSocialApp() && !bypass) || forceBlocker;
  const waitsForRouteContent = location.pathname === "/game" || location.pathname === "/room";

  if (isBlocked) {
    return (
      <>
        <InAppBrowserBlocker />
        <AppReadySignal />
      </>
    );
  }

  return (
    <>
      <RouteErrorBoundary key={location.pathname + location.search}>
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/lobby" element={<Lobby />} />
            <Route path="/room" element={<RoomRouter />} />
            <Route path="/game" element={<Game />} />
            <Route path="/roleselect" element={<RoleSelect />} />
            <Route path="/dev-spawn" element={<DevSpawn />} />
          </Routes>
        </Suspense>
      </RouteErrorBoundary>
      {!waitsForRouteContent && <AppReadySignal />}
    </>
  );
}

export default App;
