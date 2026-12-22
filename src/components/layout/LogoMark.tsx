import type { SVGProps } from "react";

/** Daily Tally symbol (docs/logo/kit). Decorative: always shown next to the written name. */
export function LogoMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="20 20 216 216" aria-hidden="true" {...props}>
      <path
        fill="currentColor"
        d="M28 28H60V153.4L28 171.88ZM84 28H116V121.07L84 139.55ZM140 28H172V88.74L140 107.22ZM196 28H228V56.41L196 74.88Z"
      />
      <path
        className="fill-primary"
        d="M28 199.59L60 181.12V228H28ZM84 167.26L116 148.78V228H84ZM140 134.93L172 116.45V228H140ZM196 102.6L228 84.12V228H196Z"
      />
    </svg>
  );
}
