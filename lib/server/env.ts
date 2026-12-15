/** Serverseitige Konfiguration – nie im Client importieren. */
export function serverEnv() {
  return {
    clientId: process.env.SPOTIFY_CLIENT_ID ?? "",
    clientSecret: process.env.SPOTIFY_CLIENT_SECRET ?? "",
    sessionSecret: process.env.SESSION_SECRET ?? "",
    redirectUri: process.env.SPOTIFY_REDIRECT_URI,
    allowedUsers: (process.env.ALLOWED_SPOTIFY_USERS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  };
}

/**
 * Darf dieses Konto das Dashboard nutzen? Mit `ALLOWED_SPOTIFY_USERS` nur die eingetragenen Konten – auch bestehende
 * Sitzungen, ein gestrichenes Konto ist sofort draußen. Ohne Liste nimmt die Produktion keine neue Anmeldung an
 * (sonst könnte sich jedes Spotify-Konto anmelden); schon angemeldete Geräte bleiben verbunden.
 */
export function userAllowed(uid: string, opts: { newLogin?: boolean } = {}): boolean {
  const list = serverEnv().allowedUsers;
  if (list.length) return list.includes(uid);
  return !(opts.newLogin && process.env.NODE_ENV === "production");
}

/** Produktion ohne Freigabe-Liste: Anmeldung gesperrt (Hinweis auf dem Startbildschirm und in /api/health) */
export function loginLocked(): boolean {
  return process.env.NODE_ENV === "production" && serverEnv().allowedUsers.length === 0;
}

export function isConfigured() {
  const e = serverEnv();
  return Boolean(e.clientId && e.clientSecret && e.sessionSecret.length >= 32);
}
