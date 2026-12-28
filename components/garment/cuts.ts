import type { Product } from "@/lib/types";

type Cloth = "base" | "accent" | "ivory";

interface Piece {
  d: string;
  cloth: Cloth;
  /** Carries the woven motif. */
  printed?: boolean;
  /** Lets the pieces behind show through, for fine drapes. */
  sheer?: boolean;
}

export interface Cut {
  pieces: Piece[];
  /** Zari borders: a wide accent stroke with a fine line inside. */
  borders: string[];
  folds: string[];
  buttons?: [x: number, from: number, to: number, count: number];
}

const SLEEVED_TOP = "M80 40C70 43 58 48 52 60L36 116L52 122L66 88";

const CUTS = {
  saree: {
    pieces: [
      { d: "M80 46C70 49 61 55 57 66L51 92L67 97L74 84V112H126V84L133 97L149 92L143 66C139 55 130 49 120 46C114 60 86 60 80 46Z", cloth: "accent" },
      { d: "M74 106C67 150 58 204 53 242C84 252 118 252 149 242C143 204 134 150 126 106Z", cloth: "base", printed: true },
      { d: "M70 120C92 108 106 82 111 46L130 49C134 88 126 116 130 132C108 144 84 138 70 120Z", cloth: "base", printed: true },
      { d: "M113 45C130 45 141 53 145 72C153 112 159 158 164 208C155 214 146 215 138 212C136 164 131 112 119 72Z", cloth: "base", printed: true },
    ],
    borders: ["M55 233C85 243 117 243 147 233", "M71 119C92 107 105 82 110 47", "M139 201C147 204 155 203 163 198"],
    folds: ["M92 126C88 164 84 204 82 246", "M100 128C99 166 98 206 98 248", "M108 128C110 166 112 206 114 247", "M116 126C121 162 126 202 131 244", "M124 56C134 92 144 146 149 206", "M88 118C104 106 116 82 120 52"],
  },
  lehenga: {
    pieces: [
      { d: "M80 40C71 43 62 48 58 59L51 84L66 90L74 78V100H126V78L134 90L149 84L142 59C138 48 129 43 120 40C114 57 86 57 80 40Z", cloth: "base", printed: true },
      { d: "M76 112H124C132 150 150 200 172 236C126 254 74 254 28 236C50 200 68 150 76 112Z", cloth: "base", printed: true },
      { d: "M118 41C136 46 146 64 146 92C147 140 156 182 166 214L148 220C136 180 130 132 128 92C127 70 124 54 118 41Z", cloth: "accent", sheer: true },
    ],
    borders: ["M32 228C76 245 124 245 168 228", "M76 115H124", "M75 97H125"],
    folds: ["M84 122C76 162 62 204 48 236", "M92 122C87 164 80 206 72 244", "M100 122V248", "M108 122C113 164 120 206 128 244", "M116 122C124 162 138 204 152 236"],
  },
  womensKurta: {
    pieces: [
      { d: "M78 196L74 246H94L99 204L106 246H126L122 196Z", cloth: "ivory" },
      { d: `${SLEEVED_TOP}C68 130 64 168 58 208C84 216 116 216 142 208C136 168 132 130 134 88L148 122L164 116L148 60C142 48 130 43 120 40C113 54 87 54 80 40Z`, cloth: "base", printed: true },
    ],
    borders: ["M59 203C85 211 115 211 141 203", "M38 111L54 117", "M162 111L146 117", "M81 42C88 55 112 55 119 42"],
    folds: ["M76 116C74 150 70 180 67 208", "M124 116C126 150 130 180 133 208", "M88 140C87 168 85 190 84 211", "M112 140C113 168 115 190 116 211"],
    buttons: [100, 60, 92, 4],
  },
  mensKurta: {
    pieces: [
      { d: "M78 192L76 248H95L100 206L105 248H124L122 192Z", cloth: "ivory" },
      { d: "M82 38C70 42 56 46 49 58L33 128L50 133L64 90C66 130 65 166 62 204C86 210 114 210 138 204C135 166 134 130 136 90L150 133L167 128L151 58C144 46 130 42 118 38C110 45 90 45 82 38Z", cloth: "base", printed: true },
      { d: "M83 30C93 35 107 35 117 30L119 41C108 48 92 48 81 41Z", cloth: "base" },
    ],
    borders: ["M35 122L52 127", "M165 122L148 127"],
    folds: ["M76 112C76 146 74 176 72 204", "M124 112C124 146 126 176 128 204", "M100 112V207"],
    buttons: [100, 52, 100, 5],
  },
  anarkali: {
    pieces: [
      { d: `${SLEEVED_TOP}L73 108C62 152 46 200 34 234C76 250 124 250 166 234C154 200 138 152 127 108L134 88L148 122L164 116L148 60C142 48 130 43 120 40C113 56 87 56 80 40Z`, cloth: "base", printed: true },
      { d: "M78 41C62 48 54 68 53 98C52 146 44 186 36 216L52 222C66 180 70 134 71 98C71 74 74 56 82 44Z", cloth: "accent", sheer: true },
    ],
    borders: ["M37 226C78 241 122 241 163 226", "M72 106H128", "M81 42C88 57 112 57 119 42", "M162 111L146 117"],
    folds: ["M84 116C76 158 64 200 54 236", "M94 116C90 160 84 204 80 243", "M106 116C110 160 116 204 120 243", "M116 116C124 158 136 200 146 236"],
  },
  bandhgala: {
    pieces: [
      { d: "M76 164L74 248H96L100 180L104 248H126L124 164Z", cloth: "ivory" },
      { d: "M82 38C68 42 55 47 48 60L34 146L52 150L65 94C67 122 66 148 64 174C86 180 114 180 136 174C134 148 133 122 135 94L148 150L166 146L152 60C145 47 132 42 118 38C110 45 90 45 82 38Z", cloth: "base", printed: true },
      { d: "M83 29C93 34 107 34 117 29L119 41C108 48 92 48 81 41Z", cloth: "base" },
    ],
    borders: ["M82 32C93 37 107 37 118 32"],
    folds: ["M100 48V177", "M78 104C80 130 78 152 77 175", "M122 104C120 130 122 152 123 175"],
    buttons: [100, 58, 150, 6],
  },
  sherwani: {
    pieces: [
      { d: "M80 204L78 248H96L100 214L104 248H122L120 204Z", cloth: "ivory" },
      { d: "M82 38C68 42 55 47 48 60L34 140L52 144L65 94C66 136 62 178 56 218C84 227 116 227 144 218C138 178 134 136 135 94L148 144L166 140L152 60C145 47 132 42 118 38C110 45 90 45 82 38Z", cloth: "base", printed: true },
      { d: "M83 29C93 34 107 34 117 29L119 41C108 48 92 48 81 41Z", cloth: "accent" },
      { d: "M60 47L78 40C72 90 66 144 58 196L42 192C52 144 58 92 60 47Z", cloth: "accent", sheer: true },
    ],
    borders: ["M57 211C85 220 115 220 143 211", "M36 134L54 138", "M164 134L146 138"],
    folds: ["M100 48V224", "M122 104C124 144 130 184 134 220", "M112 130C114 160 118 194 120 222"],
    buttons: [100, 56, 138, 7],
  },
  dupatta: {
    pieces: [
      { d: "M112 44H152C156 104 154 160 160 214L118 220C114 162 116 104 112 44Z", cloth: "base", printed: true, sheer: true },
      { d: "M48 44H130C126 106 132 170 128 232L42 238C46 174 42 108 48 44Z", cloth: "base", printed: true },
    ],
    borders: ["M43 226L128 220", "M43 214L129 208", "M119 208L159 202", "M54 46C50 108 53 172 49 236"],
    folds: ["M66 48C62 110 66 170 62 234", "M82 48C79 110 83 170 79 233", "M98 48C96 110 100 170 97 232", "M114 48C112 110 116 170 113 231", "M140 48C143 104 140 160 145 216"],
  },
} satisfies Record<string, Cut>;

export function cutOf({ kind, for: wearer }: Pick<Product, "kind" | "for">): Cut {
  if (kind === "kurta") return wearer === "men" ? CUTS.mensKurta : CUTS.womensKurta;
  if (kind === "suit") return wearer === "men" ? CUTS.bandhgala : CUTS.anarkali;
  return CUTS[kind];
}
