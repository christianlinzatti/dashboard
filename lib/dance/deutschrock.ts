import { mixamoById } from "./mixamo";

/**
 * Deutschrock tanzt nur, was auf eine Rockbühne gehört: die Rocktänze, freies Tanzen ohne eigenen Stil, Springen, Jubeln, Klatschen. Im
 * großen Katalog gelten Ballett, Salsa, Charleston, Ententanz und Breakdance sonst als „neutral“ und füllten einen guten Teil der Songs.
 */
const EINGEBAUT = new Set(
  "FrontmanDrive RockDrive Stomp PowerHit FestivalBounce TurnPhrase Groove SideGlide CrossStep PivotStep DiagonalStep HeelToe FluidArc"
    .split(" ")
    .map((n) => `Dance_${n}`),
);
const FREI =
  /^(BN_Dance|M2M_Dance(ArmPump|Simple|ReachHip)|CMU_(DanceMoves|JumpHop)|Mixamo_(Dancing_\d|Cheering|Victory|Clapping|StandingClap|Singing|Thankful|Waving|Jump(ing)?(_|$)))/;
const ROCK = /\brock\b|metal|punk/i;
/** Twist und Rock’n’Roll heißen auch Rock, gehören aber in die Fünfziger */
const OLDIE = /twist|rock.?n.?roll|swing/i;

export function rocktanz(id: string): boolean {
  if (EINGEBAUT.has(id)) return true;
  const clip = mixamoById.get(id);
  return !!clip && !OLDIE.test(id) && (!!clip.nurStil || FREI.test(id) || clip.genres.some((g) => ROCK.test(g)));
}
