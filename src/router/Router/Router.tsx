import { Route, Routes as RouteList, useLocation } from "react-router";
import { useI18n } from "@/i18n";
import { MainLayout } from "@/layouts";
import { ErrorPage } from "@/components";
import { useEffect, useRef } from "react";
import { getPageMeta } from "@/head";
import { findRoute, Routes } from "@/router";
import Blog from "@/pages/Blog/Blog";
import Enseignes from "@/pages/Enseignes/Enseignes";
import Home from "@/pages/Home/Home";
import Legal from "@/pages/Legal/Legal";
import Print from "@/pages/Print/Print";
import Salons from "@/pages/Salons/Salons";
import Web from "@/pages/Web/Web";
import PageErrorBoundary from "../ErrorBoundary/ErrorBoundary";

export default function Router() {
  const { pathname } = useLocation();
  const { locale } = useI18n();
  const route = findRoute(pathname);
  const lastPathname = useRef(pathname);

  useEffect(() => {
    const { title, description } = getPageMeta(route, locale);
    document.documentElement.lang = locale;
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
  }, [locale, route]);

  useEffect(() => {
    if (lastPathname.current === pathname) return;
    globalThis?.scrollTo?.({ top: 0 });
    lastPathname.current = pathname;
  }, [pathname]);

  return (
    <RouteList>
      <Route element={<MainLayout />}>
        <Route element={<PageErrorBoundary />}>
          {/* Pages */}
          <Route path={Routes.Home} element={<Home />} />
          <Route path={Routes.Legal} element={<Legal />} />
          <Route path={Routes.Web} element={<Web />} />
          <Route path={Routes.Print} element={<Print />} />
          <Route path={Routes.Enseignes} element={<Enseignes />} />
          <Route path={Routes.Salons} element={<Salons />} />
          <Route path={Routes.Blog} element={<Blog />} />

          {/* Error 404 */}
          <Route path="*" element={<ErrorPage status={404} />} />
        </Route>
      </Route>
    </RouteList>
  );
}
