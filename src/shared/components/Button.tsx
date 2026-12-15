import type { ComponentPropsWithoutRef } from "react";

type ButtonProps = ComponentPropsWithoutRef<"button"> & {
  variant?: "primary" | "secondary";
};

export default function Button({ variant = "primary", type = "button", className, ...props }: ButtonProps) {
  const style = variant === "secondary" ? "babi-secondary" : "babi-primary";
  return <button {...props} type={type} className={className ? `${style} ${className}` : style} />;
}
