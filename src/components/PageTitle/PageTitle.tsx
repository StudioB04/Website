import { type HTMLAttributes } from "react";
import clsx from "clsx";

interface PageTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  title: string;
}

export default function PageTitle({ title, className, ...props }: PageTitleProps) {
  return (
    <h1 tabIndex={-1} {...props} className={clsx("text-title-sm font-bold @xl/main:text-title-md @3xl/main:text-title-lg", className)}>
      {title}
    </h1>
  );
}
