/** ListenBrainz-Benutzername (leer = kein Konto): dürfen Leerzeichen und Umlaute enthalten; „..“ und „/“ ergäben eine andere Adresse */
export const istKontoName = (name: unknown): name is string =>
  typeof name === "string" && name.length <= 64 && (name === "" || /^(?!\.+$)[^/\\?#\p{Cc}]+$/u.test(name));
