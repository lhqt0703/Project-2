import { useEffect, useState } from "react";
import scissorMasterCompanionAsset from "../assets/C Kéo thủ.avif";
import "./ScissorRevealOverlay.css";

interface ScissorRevealOverlayProps {
  visible: boolean;
  isSelf: boolean;
  playerFrameHeightPx: number;
}

export default function ScissorRevealOverlay({
  visible,
  isSelf,
  playerFrameHeightPx,
}: ScissorRevealOverlayProps) {
  const [mounted, setMounted] = useState(visible);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    let firstFrame: number | null = null;
    let secondFrame: number | null = null;
    let timer: number | null = null;

    if (visible) {
      setMounted(true);
      firstFrame = window.requestAnimationFrame(() => {
        secondFrame = window.requestAnimationFrame(() => {
          setEntered(true);
        });
      });
    } else {
      setEntered(false);
      timer = window.setTimeout(() => {
        setMounted(false);
      }, 420);
    }

    return () => {
      if (firstFrame !== null) window.cancelAnimationFrame(firstFrame);
      if (secondFrame !== null) window.cancelAnimationFrame(secondFrame);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [visible]);

  if (!mounted) return null;

  return (
    <div
      className={`scissor-reveal-overlay ${isSelf ? "is-self" : "is-other"} ${entered ? "is-entered" : ""}`}
      style={{ height: `${playerFrameHeightPx}px` }}
      aria-hidden="true"
    >
      <img
        className="scissor-reveal-overlay__img"
        src={scissorMasterCompanionAsset}
        alt="Kéo thủ"
      />
    </div>
  );
}
