import { describe, expect, it } from "vitest"
import { algorithms, CUBE_TYPE_TO_PUZZLE } from "@/lib/algorithms"
import { FACE_ORDER, NxnCube, PyraminxPuzzle, caseSetup, invertMoves, parseSequence } from "@/lib/puzzle"

/**
 * The algorithms page draws every case from the algorithm's inverse (see
 * components/case-diagram.tsx). These lock down the sticker reading that
 * diagram relies on, and that no shipped algorithm can break the page.
 */
describe("case diagrams", () => {
  it("reads U as clockwise-from-above: F's top row goes to L", () => {
    const cube = NxnCube.solved(3)
    cube.applyMoves(parseSequence("U", "333"))
    expect(cube.getSticker("L", 0, 0)).toBe("F")
    expect(cube.getSticker("B", 0, 0)).toBe("L")
    expect(cube.getSticker("R", 0, 0)).toBe("B")
    expect(cube.getSticker("F", 0, 0)).toBe("R")
  })

  it("reads the U grid as row 0 = back, col 0 = left", () => {
    const cube = NxnCube.solved(3)
    cube.applyMoves(parseSequence("F", "333"))
    // F turns clockwise from the front, so L feeds U's front row (row 2).
    expect(cube.getSticker("U", 2, 0)).toBe("L")
    expect(cube.getSticker("U", 2, 2)).toBe("L")
    expect(cube.getSticker("U", 0, 0)).toBe("U")
  })

  it("puts Sune's case on the U face: centre, four edges, one corner", () => {
    const cube = NxnCube.solved(3)
    cube.applyMoves(invertMoves(parseSequence("R U R' U R U2 R'", "333")))
    const up = Array.from({ length: 9 }, (_, i) => cube.getSticker("U", Math.floor(i / 3), i % 3))
    expect(up.filter((color) => color === "U")).toHaveLength(6)
  })

  it("holds every 3x3 case upright, even if the algorithm ends with the cube rotated", () => {
    for (const algo of algorithms.filter((a) => a.cubeType === "3x3")) {
      for (const alg of [algo.algorithm, ...(algo.alternatives ?? [])]) {
        const cube = NxnCube.solved(3)
        const moves = parseSequence(alg, "333")
        cube.applyMoves(caseSetup(moves, "333"))
        for (const face of FACE_ORDER) {
          expect(cube.getSticker(face, 1, 1), `${algo.id}: "${alg}"`).toBe(face)
        }
        cube.applyMoves(moves)
        expect(cube.isSolved(), `${algo.id}: "${alg}"`).toBe(true)
      }
    }
  })

  it("draws an Aa perm as three corners to cycle, with the top face solved", () => {
    const cube = NxnCube.solved(3)
    cube.applyMoves(caseSetup(parseSequence("x L2 D2 L' U' L D2 L' U L'", "333"), "333"))
    expect(cube.toFaceletString().slice(0, 9)).toBe("UUUUUUUUU")
  })

  it("builds a case for every shipped algorithm", () => {
    for (const algo of algorithms) {
      const puzzle = CUBE_TYPE_TO_PUZZLE[algo.cubeType]
      expect(() => {
        const moves = caseSetup(parseSequence(algo.algorithm, puzzle), puzzle)
        if (puzzle === "pyraminx") {
          PyraminxPuzzle.solved().applyMoves(moves)
        } else {
          NxnCube.solved(Number(algo.cubeType[0])).applyMoves(moves)
        }
      }, `${algo.id} (${algo.algorithm})`).not.toThrow()
    }
  })
})
