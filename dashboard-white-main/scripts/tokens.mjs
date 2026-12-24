// Gera app/tokens.css a partir dos tokens. Uso: npm run tokens [-- caminho/tokens.json]
// Com um caminho, também atualiza a cópia em design/tokens.json.
import { readFileSync, writeFileSync } from "node:fs";

const copy = new URL("../design/tokens.json", import.meta.url);
const raw = readFileSync(process.argv[2] ?? copy, "utf8");
const t = JSON.parse(raw);
if (process.argv[2]) writeFileSync(copy, raw);

const { dark, ...light } = t.color;
for (const k of Object.keys(light)) if (!dark[k]) throw new Error(`Falta a cor "${k}" no modo escuro`);

const vars = (o) => Object.entries(o).map(([k, v]) => `  --c-${k}: ${v};`).join("\n");
const vidro = (o) => [...Object.entries(o).map(([k, v]) => `  --glass-${k}: ${v};`), `  --glass-blur: ${t.glass.blur}px;`].join("\n");
const theme = [
  "--color-*: initial;",
  ...Object.keys(light).map((k) => `--color-${k}: var(--c-${k});`),
  `--font-sans: ${t.font.sans};`,
  "--text-*: initial;",
  ...Object.entries(t.type).flatMap(([k, v]) => [`--text-${k}: ${v.size / 16}rem;`, `--text-${k}--line-height: ${v.line / 16}rem;`]),
  "--radius-*: initial;",
  ...Object.entries(t.radius).map(([k, v]) => `--radius-${k}: ${v}px;`),
  "--shadow-*: initial;",
  ...Object.entries(t.shadow).map(([k, v]) => `--shadow-${k}: ${v};`),
  `--ease-out: ${t.motion.ease};`,
  `--default-transition-duration: ${t.motion.fast};`,
  `--default-transition-timing-function: ${t.motion.ease};`,
];
const css = `/* Gerado por scripts/tokens.mjs. Não edite à mão. */
:root {
  color-scheme: light;
${vars(light)}
${vidro(t.glass.light)}
  --sidebar: ${t.layout.sidebar}px;
  --header: ${t.layout.header}px;
  --content: ${t.layout.content}px;
}

[data-theme="dark"] {
  color-scheme: dark;
${vars(dark)}
${vidro(t.glass.dark)}
}

@theme inline {
${theme.map((l) => "  " + l).join("\n")}
}
`;
writeFileSync(new URL("../app/tokens.css", import.meta.url), css);
console.log(`tokens.css gerado: ${Object.keys(light).length} cores, claro e escuro`);
