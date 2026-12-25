import { invertMoves, parseSequence } from "./notation"
import { NxnCube } from "./nxn"
import { FACE_ORDER, PUZZLES, type ParsedMove, type PuzzleId } from "./types"

/** Rotations reaching all 24 ways to hold a cube; "" (no rotation) comes first. */
const ORIENTATIONS = ["", "x", "x2", "x'", "z", "z'"].flatMap((tilt) =>
  ["", "y", "y2", "y'"].map((spin) => `${tilt} ${spin}`.trim()),
)

/**
 * How many stickers show that the cube is held the normal way up. Centers
 * settle it on odd cubes. Even cubes have no fixed centers, so count every
 * sticker already on its home face.
 */
function uprightScore(cube: NxnCube): number {
  const { n } = cube
  if (n % 2 === 1) {
    const middle = (n - 1) / 2
    return FACE_ORDER.filter((face) => cube.getSticker(face, middle, middle) === face).length
  }
  return [...cube.toFaceletString()].filter(
    (color, index) => color === FACE_ORDER[Math.floor(index / (n * n))],
  ).length
}

/**
 * Moves that turn a solved puzzle into the case an algorithm solves, held the
 * way you'd hold it to start the algorithm.
 *
 * That is the algorithm's inverse, except that some algorithms finish with the
 * cube rotated (an Aa perm opens with "x" and never undoes it). Undoing one of
 * those from an upright cube would leave the case lying on its side, so the
 * solved cube is first turned the way the algorithm leaves it.
 */
export function caseSetup(algorithm: ParsedMove[], puzzle: PuzzleId): ParsedMove[] {
  const inverse = invertMoves(algorithm)
  const meta = PUZZLES[puzzle]
  if (meta.kind === "pyraminx") return inverse

  let best = inverse
  let bestScore = -1
  for (const orientation of ORIENTATIONS) {
    const setup = [...parseSequence(orientation, puzzle), ...inverse]
    const cube = NxnCube.solved(meta.n)
    cube.applyMoves(setup)
    const score = uprightScore(cube)
    // Strictly greater, so a tie keeps the plain inverse.
    if (score > bestScore) {
      best = setup
      bestScore = score
    }
    if (meta.n % 2 === 1 && score === FACE_ORDER.length) break
  }
  return best
}
