import { useContext, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { PackNode, type Axis } from '../motion/pack';
import { FillContext, PackContext } from './context';

export interface StackProps {
  children: ReactNode;
  /** Share of the room in the stack around it. Default 1. */
  grow?: number;
  /** Height in px: the blocks inside divide it. For a scrolling screen. */
  height?: number;
  /** Distance between blocks, px. Default 6. */
  gap?: number;
  className?: string;
  style?: CSSProperties;
  role?: string;
  onKeyDown?(event: KeyboardEvent<HTMLElement>): void;
  'aria-label'?: string;
}

function usePack(axis: Axis) {
  const el = useRef<HTMLDivElement>(null);
  const up = useContext(PackContext);
  const [node] = useState(() => new PackNode(axis));
  useLayoutEffect(() => (el.current ? node.attach(el.current, up) : undefined), [node, up]);
  useLayoutEffect(() => node.plan());
  return { el, node };
}

function Pack({ axis, children, grow = 1, height, gap, className, style, ...rest }: StackProps & { axis: Axis }) {
  const { el, node } = usePack(axis);
  const fills = useContext(FillContext) || height !== undefined;
  return (
    <PackContext value={node}>
      <FillContext value={fills}>
        <div
          ref={el}
          className={`${axis === 'x' ? 'k-line' : 'k-stack'} ${className ?? ''}`}
          data-fill={fills || undefined}
          style={{ '--grow': grow, ...(height !== undefined && { flex: 'none', height }), ...(gap !== undefined && { gap }), ...style } as CSSProperties}
          {...rest}
        >
          {children}
        </div>
      </FillContext>
    </PackContext>
  );
}

/** Blocks one under another. They share the height: when one grows, the others give way. */
export const Stack = (props: StackProps) => <Pack axis="y" {...props} />;
/** Blocks side by side. */
export const Line = (props: StackProps) => <Pack axis="x" {...props} />;
