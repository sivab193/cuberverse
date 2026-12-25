import type { Algorithm } from "./schema"

/**
 * The complete F2L set: all 41 ways a corner-edge pair can sit in the last
 * layer or its own (front-right) slot, up to a turn of the top layer.
 *
 * data-integrity.test.ts proves the set is complete, has no repeats, leaves
 * the cross and the other three slots alone, and that every alternative
 * solves the same case as its main algorithm.
 */
interface F2LGroup {
  group: string
  recognition: string
  cases: { algorithm: string; alternatives?: string[]; id?: string }[]
}

const F2L_GROUPS: F2LGroup[] = [
  {
    group: "Cross color facing right",
    recognition:
      "Corner and edge are both on top. Turn U until the corner sits above its slot: its cross-colored sticker faces right.",
    cases: [
      { algorithm: "U' F' U F", alternatives: ["F' U F"] },
      { id: "f2l-2", algorithm: "R U R'" },
      { id: "f2l-3", algorithm: "U' R U' R' U R U R'" },
      { algorithm: "U' R U R' U R U R'", alternatives: ["R U' R' U' R U R'"] },
      { algorithm: "R U' R' U2 F' U' F" },
      { algorithm: "U F' U' F U2 F' U F", alternatives: ["F' U' F U F' U2 F"] },
      { algorithm: "U F' U2 F U2 F' U F", alternatives: ["F' U2 F U F' U2 F"] },
      { algorithm: "R U' R' U R U' R' U2 R U' R'", alternatives: ["F' U2 F U' R U R'"] },
    ],
  },
  {
    group: "Cross color facing front",
    recognition:
      "Corner and edge are both on top. Turn U until the corner sits above its slot: its cross-colored sticker faces you.",
    cases: [
      { id: "f2l-1", algorithm: "U R U' R'", alternatives: ["R U2 R'"] },
      { algorithm: "F' U' F" },
      { algorithm: "U F' U F U' F' U' F", alternatives: ["F' U F U' F' U' F"] },
      { algorithm: "U' R U' R' U F' U' F", alternatives: ["R U' R' U F' U' F"] },
      { algorithm: "U' R U2 R' U F' U' F", alternatives: ["R U2 R' U F' U' F"] },
      { algorithm: "U' R U R' U2 R U' R'", alternatives: ["R U R' U' R U2 R'"] },
      { algorithm: "U' R U2 R' U2 R U' R'", alternatives: ["R U2 R' U' R U2 R'"] },
      { algorithm: "R U R' U2 R U' R' U R U' R'", alternatives: ["F' U F U2 R U R'"] },
    ],
  },
  {
    group: "Cross color facing up",
    recognition:
      "Corner and edge are both on top, and the corner's cross-colored sticker faces up.",
    cases: [
      { algorithm: "R U2 R' U' R U R'" },
      { algorithm: "F' U2 F U F' U' F" },
      { algorithm: "U R U2 R' U R U' R'" },
      { algorithm: "U' F' U2 F U' F' U F" },
      { algorithm: "R U' R' U2 R U R'", alternatives: ["R U R' U R U' R'"] },
      { algorithm: "F' U F U2 F' U' F", alternatives: ["F' U' F U' F' U F"] },
      { algorithm: "U R U' R' U' R U' R' U R U' R'", alternatives: ["U2 R2 U2 R' U' R U' R2"] },
      { algorithm: "F U R U' R' F' R U' R'", alternatives: ["U' F' U F U F' U F U' F' U F"] },
    ],
  },
  {
    group: "Edge already in the slot",
    recognition:
      "The edge is in the front-right slot (possibly flipped) and the corner is on top.",
    cases: [
      { algorithm: "U R U R' U2 R U R'", alternatives: ["R U R' U2 R U R'"] },
      { algorithm: "U F' U' F U' R U R'" },
      { algorithm: "U' R U' R' U2 R U' R'", alternatives: ["U F' U' F U2 F' U' F"] },
      { algorithm: "U' R U R' U F' U' F", alternatives: ["R U R' F R' F' R"] },
      { algorithm: "U R U' R' U R U' R' U R U' R'" },
      { algorithm: "R U' R' U F' U F", alternatives: ["U' R' F R F' R U' R'"] },
    ],
  },
  {
    group: "Corner already in the slot",
    recognition:
      "The corner is in the front-right slot (possibly twisted) and the edge is on top.",
    cases: [
      { algorithm: "U R U' R' F R' F' R", alternatives: ["R U R' U' F' U' F"] },
      { algorithm: "R U' R' U R U' R'", alternatives: ["F' U2 F R U2 R'"] },
      { algorithm: "F' U' F U F' U' F", alternatives: ["R' F R F' U R U' R'"] },
      { algorithm: "R U R' U' R U R'", alternatives: ["F' U F R U R'"] },
      { algorithm: "R U R' U' F R' F' R", alternatives: ["F' U F U' F' U F"] },
      { algorithm: "F' U F R' F R F'" },
    ],
  },
  {
    group: "Both pieces in the slot",
    recognition:
      "Corner and edge are both in the front-right slot, but at least one is the wrong way round.",
    cases: [
      { algorithm: "R U' R' U' R U R' U2 R U' R'", alternatives: ["R U R' U' R U2 R' U' R U R'"] },
      { algorithm: "R U' R' U R U2 R' U R U' R'", alternatives: ["R U R' U2 R U' R' U R U R'"] },
      { algorithm: "R2 U2 F R2 F' U2 R' U R'", alternatives: ["R U R' U2 R U2 R' U F' U' F"] },
      { algorithm: "r U' r' U2 r U r' R U R'", alternatives: ["R U' R' F R U R' U' F' R U' R'"] },
      { algorithm: "R U' R' r U' r' U2 r U r'", alternatives: ["R U' R' F' U F U2 F' U' F"] },
    ],
  },
]

export const f2lAlgorithms: Algorithm[] = F2L_GROUPS.flatMap(({ group, recognition, cases }) =>
  cases.map((item) => ({ ...item, group, recognition })),
).map(({ id, algorithm, alternatives, group, recognition }, index) => ({
  // The first three cases existed before the full set; their ids are kept so
  // saved progress still points at them.
  id: id ?? `f2l-case-${index + 1}`,
  name: `F2L ${index + 1}`,
  cubeType: "3x3",
  method: "CFOP",
  category: "F2L",
  group,
  algorithm,
  alternatives,
  description: "Pair the corner with its edge and insert them into the front-right slot.",
  recognition,
}))
