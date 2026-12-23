import type { CSSProperties } from 'react';

import { ICON_PATHS, type IconName } from './icon-paths';

export type { IconName };

interface Props {
  name: IconName;
  size?: number;
  /** Any CSS colour; defaults to the current text colour. */
  color?: string;
  style?: CSSProperties;
  className?: string;
  title?: string;
}

/** Semantic icon set (Material Symbols Rounded, filled) as inline SVG. */
export function Icon({ name, size = 22, color, style, className, title }: Props) {
  return (
    <svg
      viewBox="0 -960 960 960"
      width={size}
      height={size}
      fill={color ?? 'currentColor'}
      style={{ flexShrink: 0, display: 'block', ...style }}
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title ? <title>{title}</title> : null}
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
