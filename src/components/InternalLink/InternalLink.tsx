import { Button, Link } from "@studio_b04/ds/uikit";
import { useLinkClickHandler } from "react-router";
import type { ComponentProps, MouseEvent } from "react";

type InternalProps<T extends typeof Link | typeof Button> = Omit<ComponentProps<T>, "external" | "href">;
export type InternalLinkProps = (({ as?: "link" } & InternalProps<typeof Link>) | ({ as: "button" } & InternalProps<typeof Button>)) & { href: string };

/**
 * A link to an address of the site, shown as a `Link` (`as="link"`, the default) or as a `Button` (`as="button"`) of the design system, that goes there
 * without reloading the page. It cannot be external: for an external address, use the `Link` or the `Button` of the design system with `external`.
 */
export default function InternalLink(props: InternalLinkProps) {
  const handleClick = useLinkClickHandler<HTMLElement>(props.href);

  const onClick = (event: MouseEvent<HTMLButtonElement & HTMLLinkElement>) => {
    props.onClick?.(event);
    if (!event.defaultPrevented) handleClick(event);
  };

  return props.as === "button" ? <Button {...props} onClick={onClick} /> : <Link {...props} onClick={onClick} />;
}
