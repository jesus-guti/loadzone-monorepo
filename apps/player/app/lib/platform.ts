const IOS_USER_AGENT_PATTERN = /iPad|iPhone|iPod/;

export function isIos(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  const isDesktopModeIpad =
    navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1;
  return (
    isDesktopModeIpad ||
    (IOS_USER_AGENT_PATTERN.test(navigator.userAgent) &&
      !("MSStream" in window && window.MSStream))
  );
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in window.navigator && window.navigator.standalone === true)
  );
}
