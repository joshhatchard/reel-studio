/** Where Reel Studio lives. Set VITE_REELSTUDIO_URL at build time to override. */
export const REELSTUDIO_URL: string =
  import.meta.env.VITE_REELSTUDIO_URL || `${location.protocol}//${location.hostname}:8765/`
