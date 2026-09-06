import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const ACTIVE_ROOM_STORAGE_KEY = "werewolfActiveRoomId";

export default function AppReadySignal({ rememberCurrentRoom = false }: { rememberCurrentRoom?: boolean }) {
  const { pathname, search } = useLocation();
  useEffect(() => {
    try {
      const roomId = new URLSearchParams(search).get("roomId");
      if (rememberCurrentRoom && roomId && (pathname === "/room" || pathname === "/game")) {
        window.sessionStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, roomId);
      } else if (pathname !== "/room" && pathname !== "/game") {
        window.sessionStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
      }
    } catch {
      // The shell remains optional when sessionStorage is unavailable.
    }

    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        document.documentElement.classList.add("app-is-ready");
      });
    });

    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
    };
  }, [rememberCurrentRoom, pathname, search]);

  return null;
}
