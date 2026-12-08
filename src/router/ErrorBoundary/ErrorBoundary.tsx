import { Component, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router";
import { ErrorPage } from "@/components";

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <ErrorPage status={500} /> : this.props.children;
  }
}

/**
 * Layout route: a rendering error in a page shows the 500 page inside the layout (header and footer
 * stay in place) instead of a blank screen. The error goes away as soon as the page changes.
 */
export default function PageErrorBoundary() {
  const { pathname } = useLocation();

  return (
    <Boundary key={pathname}>
      <Outlet />
    </Boundary>
  );
}
