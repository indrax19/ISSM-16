export interface CertificateTextSegment {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

const TAG_PATTERN = /(<\/?[biu]>)/;

export const hasCertificateFormatting = (text: string) => /<\/?[biu]>/.test(text);

export function parseCertificateText(text: string): CertificateTextSegment[] {
  const state = { bold: false, italic: false, underline: false };
  const segments: CertificateTextSegment[] = [];

  for (const token of text.split(TAG_PATTERN)) {
    const tag = token.match(/^<(\/?)([biu])>$/);
    if (tag) {
      const isOpen = tag[1] !== "/";
      if (tag[2] === "b") state.bold = isOpen;
      if (tag[2] === "i") state.italic = isOpen;
      if (tag[2] === "u") state.underline = isOpen;
    } else if (token) {
      segments.push({ text: token, ...state });
    }
  }

  return segments;
}
