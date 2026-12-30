/** GLSL: Laser und Röhren kennen keine blassen Töne – volle Helligkeit, kräftiger als die Farbe des Covers */
export const SATT = /* glsl */ `
          vec3 satt(vec3 c) {
            c /= max(max(c.r, c.g), max(c.b, 0.05));
            float tief = min(c.r, min(c.g, c.b));
            c = (c - 0.85 * tief) / (1.0 - 0.85 * tief);
            return max(c * c, vec3(0.02));
          }`;
