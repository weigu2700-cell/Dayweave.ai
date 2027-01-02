export const brandAccent = "#14675d";
export const palette = {
  家务: "#3e9b7d", 采购: "#db9145", 孩子: "#916dcf", 出游: "#538bcf", 其他: "#9297a8",
} as const;

export const light = {
  "surface": "#fff",
  "ink": "#272931",
  "muted": "#59657a",
  "line": "#e4e8f0",
  "accent-fill": "#5155c4",
  "accent-light": "#b8bcff",
  "calendar-line": "#eef1f6",
  "calendar-purple": "#5641b2",
  "calendar-green": "#087460",
  "calendar-amber": "#a34d11",
  "calendar-blue": "#2268ad",
  "calendar-rose": "#a83e79",
  "calendar-stripe": "#49477535",
  "conflict-stripe": "#ce253549",
  "conflict-bg": "#ffe1df"
} as const;

export const dark = {
  ...light,
  "surface": "#1b2231",
  "ink": "#edf0fa",
  "muted": "#b1bdd1",
  "line": "#394359",
  "calendar-line": "#30394e",
  "calendar-purple": "#beb3ff",
  "calendar-green": "#74dbc1",
  "calendar-amber": "#ffc080",
  "calendar-blue": "#8fcaff",
  "calendar-rose": "#ffa6d4",
  "calendar-stripe": "#dae1ff3d",
  "conflict-stripe": "#ff889752",
  "conflict-bg": "#591f2e"
} satisfies Record<keyof typeof light, string>;
