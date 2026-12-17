import type { ComponentPropsWithoutRef } from "react";
import { Link } from "react-router";

type ButtonProps = ComponentPropsWithoutRef<"button"> & {
  variant?: "primary" | "secondary";
};

export default function Button({ variant = "primary", type = "button", className, ...props }: ButtonProps) {
  const style = variant === "secondary" ? "babi-secondary" : "babi-primary";
  return <button {...props} type={type} className={className ? `${style} ${className}` : style} />;
}


type ButtonLinkProps = ComponentPropsWithoutRef<typeof Link> & {
  variant?: "primary" | "secondary";
};

export function ButtonLink({ variant = "primary", className, ...props }: ButtonLinkProps) {
  const style = variant === "secondary" ? "babi-secondary" : "babi-primary";
  return <Link {...props} className={className ? `${style} ${className}` : style} />;
}
