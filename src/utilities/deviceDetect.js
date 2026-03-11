export function isMobile() {
  const userAgent =
    navigator.userAgent ||
    navigator.vendor ||
    window.opera

  if (/android/i.test(userAgent)) return true

  if (/iPad|iPhone|iPod/.test(userAgent) && !window.MSStream)
    return true

  return false
}
