import type { PdfFont } from "@/models/pdfExport.model";

export type LetterFontQuartet = {
  regular: string;
  bold: string;
  italic: string;
  boldItalic: string;
};

// Standard-14 Helvetica/Times/Courier only encode WinAnsi and drop Cyrillic
// glyphs, so cover letters (which are exported in English and Ukrainian) use
// bundled DejaVu families instead. The three PDF font choices map to the
// sans / serif / mono DejaVu equivalents. DejaVu Sans has no oblique file in
// our bundle, so its italic slot falls back to the regular/bold face.
export const LETTER_FONT_QUARTETS: Record<PdfFont, LetterFontQuartet> = {
  helvetica: {
    regular: "DejaVuSans",
    bold: "DejaVuSans-Bold",
    italic: "DejaVuSans",
    boldItalic: "DejaVuSans-Bold",
  },
  times: {
    regular: "DejaVuSerif",
    bold: "DejaVuSerif-Bold",
    italic: "DejaVuSerif",
    boldItalic: "DejaVuSerif-Bold",
  },
  courier: {
    regular: "DejaVuSansMono",
    bold: "DejaVuSansMono-Bold",
    italic: "DejaVuSansMono-Oblique",
    boldItalic: "DejaVuSansMono-BoldOblique",
  },
};

export const LETTER_FONT_FILES = [
  { family: "DejaVuSans", src: "/fonts/DejaVuSans.ttf" },
  { family: "DejaVuSans-Bold", src: "/fonts/DejaVuSans-Bold.ttf" },
  { family: "DejaVuSerif", src: "/fonts/DejaVuSerif.ttf" },
  { family: "DejaVuSerif-Bold", src: "/fonts/DejaVuSerif-Bold.ttf" },
  { family: "DejaVuSansMono", src: "/fonts/DejaVuSansMono.ttf" },
  { family: "DejaVuSansMono-Bold", src: "/fonts/DejaVuSansMono-Bold.ttf" },
  { family: "DejaVuSansMono-Oblique", src: "/fonts/DejaVuSansMono-Oblique.ttf" },
  {
    family: "DejaVuSansMono-BoldOblique",
    src: "/fonts/DejaVuSansMono-BoldOblique.ttf",
  },
] as const;

type FontRegistrar = {
  register: (font: { family: string; src: string }) => void;
};

let registeredFonts: FontRegistrar | null = null;

// Dynamic import of @react-pdf/renderer happens inside the export dialog, so
// font registration is lazy too: no PDF renderer reaches the initial bundle.
export function registerCoverLetterFonts(Font: FontRegistrar): void {
  if (registeredFonts === Font) return;
  // @react-pdf only fetches a font over the network when src is an absolute
  // URL; a bare "/fonts/..." is treated as a local filesystem path. Resolve
  // it against the page origin so the browser downloads the bundled file.
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "";
  for (const font of LETTER_FONT_FILES) {
    Font.register({ family: font.family, src: `${origin}${font.src}` });
  }
  registeredFonts = Font;
}
