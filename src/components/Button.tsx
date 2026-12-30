import type { ButtonHTMLAttributes } from "react";
import { icons } from "../icons";
type Glyph = keyof typeof icons;
export function Icon({ name }: { name: Glyph }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: icons[name] }}
    />
  );
}
type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: Glyph;
  label: string;
  action?: string;
  visible?: boolean;
};
export function Button({
  icon,
  label,
  visible,
  action,
  children,
  ...props
}: Props) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-action={action}
      {...props}
    >
      {icon && <Icon name={icon} />}
      {visible && label}
      {children}
    </button>
  );
}
export function Line(props: Props) {
  return <Button {...props} className="menu-line" visible />;
}
