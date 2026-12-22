import { dots } from "./dots"
import { inks } from "./ink"
import { lines } from "./line"
import { papers } from "./paper"
import { solids } from "./solid"
import { stones } from "./stone"
import type { IconSet } from "./types"

export type { IconName, IconProps, IconSet } from "./types"
export const iconSets = { dots, line: lines, solid: solids, ink: inks, paper: papers, stone: stones } satisfies Record<string, IconSet>
export type IconSetName = keyof typeof iconSets
