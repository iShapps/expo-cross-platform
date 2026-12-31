import React from "react";
import { SvgXml } from "react-native-svg";

const XML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 768.19 768.19"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="53.89" y1="53.9" x2="716.12" y2="716.13"><stop offset="0" stop-color="#70C601"/><stop offset="1" stop-color="#00A896"/></linearGradient></defs><path fill="url(#g)" fill-rule="evenodd" d="M384.09 0c212.09,0 384.1,172 384.1,384.1 0,212.09 -172,384.09 -384.09,384.09 -212.09,0 -384.1,-172 -384.1,-384.09 0,-212.09 172,-384.1 384.1,-384.1l-0 0zm0 176.98c-114.36,0 -207.11,92.75 -207.11,207.12 0,114.37 92.75,207.11 207.12,207.11 114.37,0 207.11,-92.75 207.11,-207.11 0,-114.37 -92.75,-207.12 -207.11,-207.12l-0 0z"/><path fill="#00A896" d="M384.09 229.96c14.39,88.38 65.77,139.76 154.14,154.14 -88.38,14.39 -139.76,65.77 -154.14,154.14 -14.39,-88.38 -65.77,-139.76 -154.14,-154.14 88.38,-14.39 139.76,-65.77 154.14,-154.14z"/></svg>`;

/** iShappsAI's logo: shown wherever iShappsAI speaks, so its replies never pass for a person's. */
export function IshappsAiLogo({ size = 16 }: { size?: number }) {
  return <SvgXml xml={XML} width={size} height={size} accessibilityLabel="iShappsAI" />;
}
