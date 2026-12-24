import { useEffect, useRef } from "react";

/**
 * `current` is false once the screen is gone. React Router lets a screen navigate after it unmounts, so an answer
 * that arrives late would pull the person out of whatever they opened in the meantime.
 */
export function useAlive() {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return alive;
}
